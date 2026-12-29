import { Router } from "express";
import { config } from "../config.js";
import { uploadImageToCloudinary, uploadPhotos } from "../cloudinary.js";
import { prisma } from "../db.js";
import { statusToUi, uiToStatus } from "../mappers.js";
import { requireAuth, requireRole } from "../security.js";

export const apiRouter = Router();

/* ==================== TICKETS REST ==================== */

apiRouter.get("/tickets", requireAuth, async (req, res, next) => {
  try {
    const auth = req.auth!;
    const where =
      auth.role === "RESIDENT"
        ? { residentId: auth.sub }
        : auth.role === "TECHNICIAN"
          ? { assignedTechId: auth.sub }
          : auth.role === "SUPER_ADMIN"
            ? {}
            : { building: { organizationId: auth.orgId } };

    const statusParam = typeof req.query.status === "string" ? req.query.status : undefined;
    const tickets = await prisma.ticket.findMany({
      where: {
        ...where,
        ...(statusParam && statusParam !== "All" ? { status: uiToStatus(statusParam) } : {}),
      },
      orderBy: { createdAt: "desc" },
      include: {
        media: true,
        updates: {
          where: auth.role === "RESIDENT" ? { isInternal: false } : undefined,
          orderBy: { createdAt: "asc" },
        },
      },
    });
    res.json(tickets);
  } catch (err) {
    next(err);
  }
});

/** AI-ready Top-3 technician scorer (Plan Section 5: 40/30/20/10 weights) */
apiRouter.get(
  "/tickets/:id/suggestions",
  requireAuth,
  requireRole("COORDINATOR", "MANAGER", "SUPER_ADMIN"),
  async (req, res, next) => {
    try {
      const idOrCode = String(req.params.id);
      const ticket = await prisma.ticket.findFirst({
        where: { OR: [{ id: idOrCode }, { code: idOrCode }] },
      });
      if (!ticket) {
        res.status(404).json({ error: "Ticket not found" });
        return;
      }

      const profiles = await prisma.technicianProfile.findMany({
        where: { availability: { not: "OFF_DUTY" } },
        include: { user: { select: { id: true, name: true, phone: true, avatarUrl: true } } },
      });

      const activeCounts = await prisma.ticket.groupBy({
        by: ["assignedTechId"],
        where: {
          assignedTechId: { not: null },
          status: { notIn: ["CLOSED", "REJECTED", "COMPLETED", "VERIFIED"] },
        },
        _count: { _all: true },
      });
      const countMap = new Map(activeCounts.map((c) => [c.assignedTechId!, c._count._all]));

      const catKey = ticket.category.toLowerCase().split(" ")[0];
      const ranked = profiles
        .map((p) => {
          const skillHit = p.skills.some((s) => s.toLowerCase().includes(catKey));
          const activeJobs = countMap.get(p.userId) ?? 0;
          const expHit = p.buildingExpIds.includes(ticket.buildingId);
          const score = Math.min(
            100,
            (skillHit ? 40 : 12) +
              Math.max(0, 30 - activeJobs * 10) +
              Math.round((p.ratingAvg / 5) * 20) +
              (expHit ? 10 : 4),
          );
          return {
            techId: p.userId,
            name: p.user.name,
            availability: p.availability,
            rating: p.ratingAvg,
            activeJobs,
            score,
            reason: `${skillHit ? `${ticket.category} match` : "Generalist"} · ${activeJobs} active · ${p.ratingAvg.toFixed(1)}★${expHit ? " · building exp" : ""}`,
          };
        })
        .sort((a, b) => b.score - a.score || a.activeJobs - b.activeJobs)
        .slice(0, 3);

      res.json({ ticketCode: ticket.code, suggestions: ranked });
    } catch (err) {
      next(err);
    }
  },
);

/* ==================== REAL POSTGRES ANALYTICS ==================== */

apiRouter.get("/analytics", requireAuth, async (req, res, next) => {
  try {
    const auth = req.auth!;
    const where =
      auth.role === "RESIDENT"
        ? { residentId: auth.sub }
        : auth.role === "TECHNICIAN"
          ? { assignedTechId: auth.sub }
          : auth.role === "SUPER_ADMIN"
            ? {}
            : { building: { organizationId: auth.orgId } };

    const [byStatus, byCategory, total, paidSum] = await Promise.all([
      prisma.ticket.groupBy({ by: ["status"], where, _count: { _all: true } }),
      prisma.ticket.groupBy({ by: ["category"], where, _count: { _all: true } }),
      prisma.ticket.count({ where }),
      prisma.purchaseRequest.aggregate({
        where: { isPaid: true },
        _sum: { laborBdt: true },
      }),
    ]);

    res.json({
      total,
      byStatus: byStatus.map((row) => ({ status: statusToUi[row.status], count: row._count._all })),
      byCategory: byCategory
        .map((row) => ({ category: row.category, count: row._count._all }))
        .sort((a, b) => b.count - a.count),
      paidLaborBdt: paidSum._sum.laborBdt ?? 0,
    });
  } catch (err) {
    next(err);
  }
});

/* ==================== AUDIT LOG ==================== */

apiRouter.get(
  "/audit",
  requireAuth,
  requireRole("SUPER_ADMIN", "MANAGER", "COORDINATOR"),
  async (req, res, next) => {
    try {
      const logs = await prisma.auditLog.findMany({
        where: req.auth!.role === "SUPER_ADMIN" ? {} : { organizationId: req.auth!.orgId },
        orderBy: { createdAt: "desc" },
        take: 100,
      });
      res.json(logs);
    } catch (err) {
      next(err);
    }
  },
);

/* ==================== CLOUDINARY PHOTO UPLOAD ==================== */

apiRouter.post("/upload/photos", requireAuth, uploadPhotos.array("photos", 3), async (req, res, next) => {
  try {
    if (!config.cloudinaryConfigured) {
      res.status(503).json({
        error: "Cloudinary is not configured yet. Add CLOUDINARY_URL in .env to enable live uploads.",
      });
      return;
    }
    const files = (req.files as Express.Multer.File[] | undefined) ?? [];
    if (!files.length) {
      res.status(400).json({ error: "No valid image files provided (jpeg/png/webp, max 5MB)." });
      return;
    }
    const uploaded = await Promise.all(
      files.map((file) => uploadImageToCloudinary(file.buffer, "siteresolve/tickets")),
    );
    res.status(201).json({ files: uploaded });
  } catch (err) {
    next(err);
  }
});
