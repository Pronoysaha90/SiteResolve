import { Router } from "express";
import type { AuditCategory, OrgStatus, InvoiceStatus } from "@prisma/client";
import { prisma } from "../db.js";
import {
  availToUi,
  channelToUi,
  formatStamp,
  optimizeUrlIfCloudinary,
  payerToUi,
  priorityToUi,
  purchaseStatusToUi,
  roleToUi,
  statusToUi,
  uiToAvail,
  uiToChannel,
  uiToPayer,
  uiToPriority,
  uiToPurchaseStatus,
  uiToStatus,
  uiToUserStatus,
  userStatusToUi,
} from "../mappers.js";
import { hashPassword, requireAuth } from "../security.js";

export const stateRouter = Router();

/**
 * Builds the role-scoped, tenant-isolated snapshot directly from PostgreSQL.
 * - Residents see ONLY their own tickets and NEVER see internal staff notes (`isInternal`).
 * - Technicians see ONLY tickets assigned to them.
 * - Building-scoped records are derived strictly from the authenticated user's org/building.
 */
async function buildSnapshot(userId: string) {
  const me = await prisma.user.findUniqueOrThrow({
    where: { id: userId },
    include: { organization: true },
  });

  const isResident = me.role === "RESIDENT";
  const isTech = me.role === "TECHNICIAN";
  const isSuper = me.role === "SUPER_ADMIN";

  const ticketWhere = isResident
    ? { residentId: me.id }
    : isTech
      ? { assignedTechId: me.id }
      : isSuper
        ? {}
        : { building: { organizationId: me.organizationId } };

  const [
    ticketsRaw,
    residentsRaw,
    techsRaw,
    budgetsRaw,
    noticesRaw,
    buildingsRaw,
    orgsRaw,
    plansRaw,
    invoicesRaw,
    auditRaw,
  ] = await Promise.all([
    prisma.ticket.findMany({
      where: ticketWhere,
      orderBy: { createdAt: "desc" },
      include: {
        media: true,
        updates: { orderBy: { createdAt: "asc" } },
      },
    }),
    prisma.user.findMany({
      where: isSuper
        ? { role: "RESIDENT" }
        : { role: "RESIDENT", organizationId: me.organizationId },
      orderBy: { createdAt: "desc" },
      include: { documents: true },
    }),
    prisma.user.findMany({
      where: isSuper
        ? { role: "TECHNICIAN" }
        : { role: "TECHNICIAN", organizationId: me.organizationId },
      orderBy: { createdAt: "asc" },
      include: { techProfile: true },
    }),
    prisma.purchaseRequest.findMany({
      where: isResident
        ? { ticket: { residentId: me.id } }
        : isTech
          ? { OR: [{ requestedById: me.id }, { ticket: { assignedTechId: me.id } }] }
          : isSuper
            ? {}
            : { ticket: { building: { organizationId: me.organizationId } } },
      orderBy: { createdAt: "desc" },
      include: { items: true, ticket: { select: { code: true } } },
    }),
    prisma.notice.findMany({
      where: isSuper
        ? {}
        : {
            OR: [
              { buildingId: null },
              { building: { organizationId: me.organizationId } },
            ],
          },
      orderBy: { createdAt: "desc" },
      include: { media: true, reads: true, author: { select: { name: true } } },
    }),
    prisma.building.findMany({
      where: isSuper ? {} : { organizationId: me.organizationId },
      orderBy: { createdAt: "asc" },
    }),
    prisma.organization.findMany({ orderBy: { createdAt: "asc" } }),
    prisma.subscriptionPlan.findMany({ orderBy: { priceBdt: "asc" } }),
    prisma.invoice.findMany({
      where: isSuper ? {} : { organizationId: me.organizationId },
      orderBy: { createdAt: "desc" },
      include: { organization: { select: { name: true } } },
    }),
    prisma.auditLog.findMany({
      where: isSuper
        ? {}
        : isResident || isTech
          ? { actorId: me.id }
          : { organizationId: me.organizationId },
      orderBy: { createdAt: "desc" },
      take: 100,
    }),
  ]);

  const state = {
    tickets: ticketsRaw.map((t) => ({
      id: t.code,
      buildingId: t.buildingId,
      title: t.title,
      description: t.description,
      resident: t.residentId,
      unit: t.unitLabel,
      category: t.category,
      priority: priorityToUi[t.priority],
      status: statusToUi[t.status],
      tech: t.assignedTechId ?? "",
      preferred: t.preferredSlot,
      entryPermission: t.entryPermission,
      progress: t.progress,
      createdAt: formatStamp(t.createdAt),
      safetyFlag: t.safetyFlag,
      aiTriage:
        t.aiSummary && t.aiPriority
          ? {
              category: t.aiCategory ?? t.category,
              priority: priorityToUi[t.aiPriority],
              summary: t.aiSummary,
              safetyFlag: t.safetyFlag,
              confidence: t.aiConfidence ?? 0,
            }
          : undefined,
      overrideReason: t.overrideReason ?? undefined,
      rejectReason: t.rejectReason ?? undefined,
      reopenReason: t.reopenReason ?? undefined,
      rating: t.rating ?? undefined,
      ratingNote: t.ratingNote ?? undefined,
      updates: t.updates
        .filter((u) => (isResident ? !u.isInternal : true))
        .map((u) => ({
          at: formatStamp(u.createdAt),
          by: u.authorName,
          role: u.authorRole ? roleToUi[u.authorRole] : undefined,
          text: u.text,
          internal: u.isInternal,
        })),
      files: t.media.map((m) => ({
        id: m.id,
        name: m.originalName,
        type: m.resourceType === "VIDEO" ? "video" : "image",
        url: optimizeUrlIfCloudinary(m.url),
        kind: m.kind.toLowerCase(),
        size: m.sizeBytes,
      })),
    })),
    residents: residentsRaw.map((r) => ({
      id: r.id,
      name: r.name,
      email: r.email,
      phone: r.phone ?? "",
      unit: r.unitLabel ?? "",
      buildingId: r.buildingId ?? undefined,
      status: userStatusToUi[r.status],
      rejectReason: r.rejectReason ?? undefined,
      idDoc: r.documents.find((d) => d.docType === "NID")?.originalName,
      agreementDoc: r.documents.find((d) => d.docType === "RENTAL_AGREEMENT")?.originalName,
      joinedAt: r.createdAt.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" }),
      avatarUrl: r.avatarUrl ?? undefined,
    })),
    techs: techsRaw.map((t) => ({
      id: t.id,
      name: t.name,
      email: t.email,
      phone: t.phone ?? "",
      skills: t.techProfile?.skills ?? ["General"],
      unit: (t.techProfile?.skills ?? ["General"]).join(", "),
      status: t.techProfile ? availToUi[t.techProfile.availability] : "Free",
      rating: t.techProfile?.ratingAvg ?? 4.7,
      completedJobs: t.techProfile?.completedJobs ?? 0,
      buildingExp: t.techProfile?.buildingExpIds ?? [],
      avatarUrl: t.avatarUrl ?? undefined,
    })),
    budgets: budgetsRaw.map((b) => ({
      id: b.code,
      ticket: b.ticket.code,
      requestedBy: undefined,
      status: purchaseStatusToUi[b.status],
      payer: payerToUi[b.payer],
      items: b.items.map((it) => ({ name: it.name, qty: it.qty, price: it.unitPriceBdt })),
      labor: b.laborBdt,
      memoRef: b.memoRef ?? undefined,
      receiptRef: b.receiptRef ?? undefined,
      paid: b.isPaid,
      at: formatStamp(b.createdAt),
    })),
    notices: noticesRaw.map((n) => ({
      id: n.id,
      title: n.title,
      body: n.body,
      at: formatStamp(n.createdAt),
      channel: channelToUi[n.channel],
      targets: n.targets,
      read: n.reads.map((r) => r.userId),
      author: n.author?.name,
      media: n.media.map((m) => ({
        id: m.id,
        name: m.originalName,
        type: m.resourceType === "VIDEO" ? "video" : "image",
        url: optimizeUrlIfCloudinary(m.url),
        kind: "notice",
        size: m.sizeBytes,
      })),
    })),
    buildings: buildingsRaw.map((b) => ({
      id: b.id,
      name: b.name,
      code: b.code,
      address: b.address ?? undefined,
      floors: b.floors,
      units: b.totalUnits,
      orgId: b.organizationId,
    })),
    orgs: orgsRaw.map((o) => ({
      id: o.id,
      name: o.name,
      code: o.code,
      manager: o.managerName ?? undefined,
      units: o.unitsCount,
      status: o.status === "TRIAL" ? "Trial" : o.status === "SUSPENDED" ? "Suspended" : "Active",
    })),
    plans: plansRaw.map((p) => ({
      id: p.id,
      name: p.name,
      price: p.priceBdt,
      maxUnits: p.maxUnits ?? undefined,
      status: p.isActive ? "Active" : "Inactive",
    })),
    invoices: invoicesRaw.map((i) => ({
      id: i.invoiceNo,
      org: i.organization.name,
      plan: i.planName,
      amount: i.amountBdt,
      period: i.period,
      status: i.status === "PAID" ? "Paid" : i.status === "OVERDUE" ? "Overdue" : "Pending",
    })),
    platformNotices: [],
    audit: auditRaw.map((a) => ({
      id: a.id,
      at: formatStamp(a.createdAt),
      by: a.actorName,
      text: a.actionText,
      category: a.category.toLowerCase(),
    })),
  };

  return {
    revision: Date.now(),
    user: {
      id: me.id,
      org: me.organizationId,
      role: roleToUi[me.role],
      profile: me.id,
      name: me.name,
      email: me.email,
      organization: me.organization.name,
      phone: me.phone ?? undefined,
      avatarUrl: me.avatarUrl ?? undefined,
    },
    state,
  };
}

stateRouter.get("/state", requireAuth, async (req, res, next) => {
  try {
    res.json(await buildSnapshot(req.auth!.sub));
  } catch (err) {
    next(err);
  }
});

type StateChange = {
  collection: string;
  id: string;
  value?: Record<string, unknown> | null;
  op?: "upsert" | "delete";
};

stateRouter.post("/state", requireAuth, async (req, res, next) => {
  try {
    const auth = req.auth!;
    const changes = (req.body?.changes ?? []) as StateChange[];
    const isStaff = auth.role !== "RESIDENT";
    const isAdminOrManager = auth.role === "SUPER_ADMIN" || auth.role === "MANAGER";

    for (const change of changes) {
      const { collection, id, value, op } = change;
      const isDelete = op === "delete" || value === null;

      /* ---------------- TICKETS ---------------- */
      if (collection === "tickets") {
        if (isDelete) {
          if (auth.role === "RESIDENT") {
            await prisma.ticket.deleteMany({
              where: { code: id, residentId: auth.sub, status: "SUBMITTED" },
            });
          } else if (isAdminOrManager || auth.role === "COORDINATOR") {
            await prisma.ticket.deleteMany({ where: { code: id } });
          }
          continue;
        }
        if (!value) continue;

        const existing = await prisma.ticket.findUnique({ where: { code: id } });
        if (!existing) {
          const fallbackBuilding =
            (typeof value.buildingId === "string" && value.buildingId) ||
            auth.buildingId ||
            (await prisma.building.findFirst({ where: { organizationId: auth.orgId } }))?.id;
          if (!fallbackBuilding) continue;

          // SECURITY RULE: Residents NEVER set priority directly
          const safePriority =
            auth.role === "RESIDENT"
              ? "PENDING_AI_TRIAGE"
              : uiToPriority(String(value.priority ?? "Pending AI triage"));

          const created = await prisma.ticket.create({
            data: {
              code: id,
              buildingId: fallbackBuilding,
              unitLabel: String(value.unit ?? "Common area"),
              residentId: auth.role === "RESIDENT" ? auth.sub : String(value.resident || auth.sub),
              title: String(value.title ?? "Untitled request"),
              description: String(value.description ?? ""),
              category: String(value.category ?? "General"),
              priority: safePriority,
              status: "SUBMITTED",
              preferredSlot: String(value.preferred ?? "Anytime"),
              entryPermission: value.entryPermission !== false,
              progress: 0,
              safetyFlag: Boolean(value.safetyFlag),
            },
          });

          const updates = Array.isArray(value.updates) ? (value.updates as { text?: string; by?: string; internal?: boolean }[]) : [];
          if (updates.length > 0) {
            await prisma.ticketUpdate.create({
              data: {
                ticketId: created.id,
                authorId: auth.sub,
                authorName: auth.name,
                authorRole: auth.role,
                text: String(updates[0].text ?? "Request submitted."),
                isInternal: false,
              },
            });
          }
        } else {
          // Verify resident ownership before update
          if (auth.role === "RESIDENT" && existing.residentId !== auth.sub) continue;

          const nextStatus = value.status ? uiToStatus(String(value.status)) : existing.status;
          const nextPriority =
            isStaff && value.priority ? uiToPriority(String(value.priority)) : existing.priority;

          await prisma.ticket.update({
            where: { id: existing.id },
            data: {
              category: value.category ? String(value.category) : existing.category,
              priority: nextPriority,
              status: nextStatus,
              assignedTechId: value.tech ? String(value.tech) : existing.assignedTechId,
              progress: typeof value.progress === "number" ? value.progress : existing.progress,
              overrideReason: typeof value.overrideReason === "string" ? value.overrideReason : existing.overrideReason,
              rejectReason: typeof value.rejectReason === "string" ? value.rejectReason : existing.rejectReason,
              reopenReason: typeof value.reopenReason === "string" ? value.reopenReason : existing.reopenReason,
              rating: typeof value.rating === "number" ? value.rating : existing.rating,
              closedAt: nextStatus === "CLOSED" ? new Date() : existing.closedAt,
            },
          });

          // Persist any newly appended update message
          if (Array.isArray(value.updates)) {
            const dbCount = await prisma.ticketUpdate.count({ where: { ticketId: existing.id } });
            const incoming = value.updates as { text?: string; internal?: boolean }[];
            if (incoming.length > dbCount) {
              const added = incoming.slice(dbCount);
              for (const u of added) {
                if (!u.text) continue;
                await prisma.ticketUpdate.create({
                  data: {
                    ticketId: existing.id,
                    authorId: auth.sub,
                    authorName: auth.name,
                    authorRole: auth.role,
                    text: String(u.text),
                    isInternal: isStaff ? Boolean(u.internal) : false,
                  },
                });
              }
            }
          }
        }
        continue;
      }

      /* ---------------- RESIDENTS ---------------- */
      if (collection === "residents" && isAdminOrManager) {
        if (isDelete) {
          await prisma.user.deleteMany({ where: { id, role: "RESIDENT" } });
          continue;
        }
        if (!value) continue;
        const existing = await prisma.user.findUnique({ where: { id } });
        if (existing) {
          await prisma.user.update({
            where: { id },
            data: {
              name: String(value.name ?? existing.name),
              phone: typeof value.phone === "string" ? value.phone : existing.phone,
              unitLabel: typeof value.unit === "string" ? value.unit : existing.unitLabel,
              buildingId: typeof value.buildingId === "string" ? value.buildingId : existing.buildingId,
              status: uiToUserStatus(String(value.status ?? "Approved")),
              rejectReason: typeof value.rejectReason === "string" ? value.rejectReason : existing.rejectReason,
              avatarUrl: typeof value.avatarUrl === "string" ? value.avatarUrl : value.avatarUrl === undefined ? existing.avatarUrl : null,
            },
          });
        } else if (typeof value.email === "string" && value.email) {
          await prisma.user.create({
            data: {
              id,
              organizationId: auth.orgId,
              buildingId: typeof value.buildingId === "string" ? value.buildingId : auth.buildingId,
              name: String(value.name ?? "Resident"),
              email: value.email.toLowerCase(),
              phone: typeof value.phone === "string" ? value.phone : null,
              unitLabel: typeof value.unit === "string" ? value.unit : null,
              passwordHash: hashPassword(process.env.SR_DEMO_PASSWORD ?? "SiteResolve2026"),
              role: "RESIDENT",
              status: uiToUserStatus(String(value.status ?? "Approved")),
            },
          });
        }
        continue;
      }

      /* ---------------- TECHNICIANS ---------------- */
      if (collection === "techs" && (isAdminOrManager || auth.role === "COORDINATOR")) {
        if (isDelete) {
          await prisma.user.deleteMany({ where: { id, role: "TECHNICIAN" } });
          continue;
        }
        if (!value) continue;
        const existing = await prisma.user.findUnique({ where: { id }, include: { techProfile: true } });
        const skills = Array.isArray(value.skills)
          ? value.skills.map(String)
          : typeof value.unit === "string"
            ? value.unit.split(",").map((s) => s.trim()).filter(Boolean)
            : ["General"];

        if (existing) {
          await prisma.user.update({
            where: { id },
            data: {
              name: String(value.name ?? existing.name),
              phone: typeof value.phone === "string" ? value.phone : existing.phone,
            },
          });
          await prisma.technicianProfile.upsert({
            where: { userId: id },
            update: {
              skills,
              availability: uiToAvail(String(value.status ?? "Free")),
            },
            create: {
              userId: id,
              skills,
              availability: uiToAvail(String(value.status ?? "Free")),
            },
          });
        } else {
          const email =
            typeof value.email === "string" && value.email
              ? value.email.toLowerCase()
              : `${id.toLowerCase()}@siteresolve.test`;
          const created = await prisma.user.create({
            data: {
              id,
              organizationId: auth.orgId,
              buildingId: auth.buildingId,
              name: String(value.name ?? "Technician"),
              email,
              phone: typeof value.phone === "string" ? value.phone : null,
              passwordHash: hashPassword(process.env.SR_DEMO_PASSWORD ?? "SiteResolve2026"),
              role: "TECHNICIAN",
              status: "APPROVED",
            },
          });
          await prisma.technicianProfile.create({
            data: {
              userId: created.id,
              skills,
              availability: uiToAvail(String(value.status ?? "Free")),
            },
          });
        }
        continue;
      }

      /* ---------------- BUILDINGS ---------------- */
      if (collection === "buildings" && isAdminOrManager) {
        if (isDelete) {
          await prisma.building.deleteMany({ where: { id } });
          continue;
        }
        if (!value) continue;
        await prisma.building.upsert({
          where: { id },
          update: {
            name: String(value.name ?? "Building"),
            code: String(value.code ?? id).toUpperCase(),
            address: typeof value.address === "string" ? value.address : null,
            floors: Number(value.floors ?? 1),
            totalUnits: Number(value.units ?? 0),
          },
          create: {
            id,
            organizationId: auth.orgId,
            name: String(value.name ?? "Building"),
            code: String(value.code ?? `SR-${id.slice(-5)}`).toUpperCase(),
            address: typeof value.address === "string" ? value.address : null,
            floors: Number(value.floors ?? 1),
            totalUnits: Number(value.units ?? 0),
          },
        });
        continue;
      }

      /* ---------------- PURCHASE MEMOS ---------------- */
      if (collection === "budgets") {
        if (isDelete && isStaff) {
          await prisma.purchaseRequest.deleteMany({ where: { code: id } });
          continue;
        }
        if (!value) continue;
        const existing = await prisma.purchaseRequest.findUnique({ where: { code: id } });
        if (existing) {
          await prisma.purchaseRequest.update({
            where: { id: existing.id },
            data: {
              status: uiToPurchaseStatus(String(value.status ?? "Submitted")),
              payer: uiToPayer(String(value.payer ?? "Unassigned")),
              isPaid: Boolean(value.paid),
              paidAt: value.paid ? new Date() : existing.paidAt,
              receiptRef: typeof value.receiptRef === "string" ? value.receiptRef : existing.receiptRef,
            },
          });
        } else if (isStaff) {
          const ticket = await prisma.ticket.findUnique({ where: { code: String(value.ticket ?? "") } });
          if (!ticket) continue;
          const items = Array.isArray(value.items)
            ? (value.items as { name?: string; qty?: number; price?: number }[])
            : [];
          await prisma.purchaseRequest.create({
            data: {
              code: id,
              ticketId: ticket.id,
              requestedById: auth.sub,
              status: uiToPurchaseStatus(String(value.status ?? "Submitted")),
              payer: uiToPayer(String(value.payer ?? "Unassigned")),
              laborBdt: Number(value.labor ?? 0),
              memoRef: typeof value.memoRef === "string" ? value.memoRef : null,
              isPaid: Boolean(value.paid),
              items: {
                create: items.map((it) => ({
                  name: String(it.name ?? "Part"),
                  qty: Number(it.qty ?? 1),
                  unitPriceBdt: Number(it.price ?? 0),
                })),
              },
            },
          });
        }
        continue;
      }

      /* ---------------- NOTICES ---------------- */
      if (collection === "notices") {
        if (isDelete && isStaff) {
          await prisma.notice.deleteMany({ where: { id } });
          continue;
        }
        if (!value) continue;
        const existing = await prisma.notice.findUnique({ where: { id } });
        if (existing) {
          if (Array.isArray(value.read) && value.read.includes(auth.sub)) {
            await prisma.noticeRead.upsert({
              where: { noticeId_userId: { noticeId: id, userId: auth.sub } },
              update: {},
              create: { noticeId: id, userId: auth.sub },
            });
          }
        } else if (isStaff) {
          await prisma.notice.create({
            data: {
              id,
              buildingId: auth.buildingId,
              authorId: auth.sub,
              title: String(value.title ?? "Notice"),
              body: String(value.body ?? ""),
              channel: uiToChannel(String(value.channel ?? "In-app")),
              targets: Array.isArray(value.targets) ? value.targets.map(String) : ["All residents"],
            },
          });
        }
        continue;
      }

      /* ---------------- ORGANIZATIONS / PLANS / INVOICES (SUPER ADMIN) ---------------- */
      if (collection === "orgs" && auth.role === "SUPER_ADMIN") {
        if (isDelete) {
          await prisma.organization.deleteMany({ where: { id } });
          continue;
        }
        if (!value) continue;
        const rawStatus = String(value.status ?? "Active").toUpperCase();
        const status: OrgStatus = rawStatus === "TRIAL" ? "TRIAL" : rawStatus === "SUSPENDED" ? "SUSPENDED" : "ACTIVE";
        await prisma.organization.upsert({
          where: { id },
          update: {
            name: String(value.name ?? "Org"),
            managerName: typeof value.manager === "string" ? value.manager : null,
            unitsCount: Number(value.units ?? 0),
            status,
          },
          create: {
            id,
            code: String(value.code ?? `ORG-${Date.now().toString(36).slice(-4).toUpperCase()}`),
            name: String(value.name ?? "Org"),
            managerName: typeof value.manager === "string" ? value.manager : null,
            unitsCount: Number(value.units ?? 0),
            status,
          },
        });
        continue;
      }

      if (collection === "plans" && auth.role === "SUPER_ADMIN") {
        if (isDelete) {
          await prisma.subscriptionPlan.deleteMany({ where: { id } });
          continue;
        }
        if (!value) continue;
        await prisma.subscriptionPlan.upsert({
          where: { id },
          update: {
            name: String(value.name ?? "Plan"),
            priceBdt: Number(value.price ?? 0),
            maxUnits: value.maxUnits ? Number(value.maxUnits) : null,
            isActive: String(value.status ?? "Active") !== "Inactive",
          },
          create: {
            id,
            name: String(value.name ?? "Plan"),
            priceBdt: Number(value.price ?? 0),
            maxUnits: value.maxUnits ? Number(value.maxUnits) : null,
            isActive: String(value.status ?? "Active") !== "Inactive",
          },
        });
        continue;
      }

      if (collection === "invoices" && auth.role === "SUPER_ADMIN") {
        if (isDelete) {
          await prisma.invoice.deleteMany({ where: { invoiceNo: id } });
          continue;
        }
        if (!value) continue;
        const existing = await prisma.invoice.findUnique({ where: { invoiceNo: id } });
        const rawStatus = String(value.status ?? "Pending").toUpperCase();
        const status: InvoiceStatus = rawStatus === "PAID" ? "PAID" : rawStatus === "OVERDUE" ? "OVERDUE" : "PENDING";
        if (existing) {
          await prisma.invoice.update({
            where: { id: existing.id },
            data: { status, paidAt: status === "PAID" ? new Date() : existing.paidAt },
          });
        } else {
          const org = await prisma.organization.findFirst({ where: { name: String(value.org ?? "") } });
          if (org) {
            await prisma.invoice.create({
              data: {
                invoiceNo: id,
                organizationId: org.id,
                planName: String(value.plan ?? "Business"),
                amountBdt: Number(value.amount ?? 0),
                period: String(value.period ?? "Jan 2027"),
                status,
              },
            });
          }
        }
        continue;
      }

      /* ---------------- AUDIT LOG ---------------- */
      if (collection === "audit" && value && !isDelete) {
        const catRaw = String(value.category ?? "TICKET").toUpperCase();
        const validCats: AuditCategory[] = ["TICKET", "RESIDENT", "BUILDING", "PURCHASE", "TEAM", "PLATFORM", "NOTICE", "SYSTEM"];
        const category: AuditCategory = validCats.includes(catRaw as AuditCategory) ? (catRaw as AuditCategory) : "TICKET";
        await prisma.auditLog.create({
          data: {
            organizationId: auth.orgId,
            buildingId: auth.buildingId,
            actorId: auth.sub,
            actorName: auth.name,
            category,
            actionText: String(value.text ?? "Activity logged"),
          },
        });
      }
    }

    res.json(await buildSnapshot(auth.sub));
  } catch (err) {
    next(err);
  }
});
