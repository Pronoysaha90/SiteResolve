import { Router } from "express";
import { z } from "zod";
import { config } from "../config.js";
import { prisma } from "../db.js";
import { roleToUi } from "../mappers.js";
import {
  authRateLimit,
  clearAuthCookies,
  generateRefreshToken,
  hashPassword,
  hashToken,
  requireAuth,
  setAuthCookies,
  signAccessToken,
  verifyPassword,
} from "../security.js";

export const authRouter = Router();

const loginSchema = z.object({
  email: z.string().trim().email(),
  password: z.string().min(1),
});

const signupSchema = z.object({
  buildingCode: z.string().trim().min(2),
  name: z.string().trim().min(2).max(120),
  phone: z.string().trim().min(6).max(30),
  email: z.string().trim().email(),
  unit: z.string().trim().min(1).max(30),
  password: z.string().min(6).max(128).optional(),
  idDoc: z.string().max(260).optional(),
  agreementDoc: z.string().max(260).optional(),
});

const passwordSchema = z.object({
  currentPassword: z.string().min(1),
  newPassword: z.string().min(8).max(128),
});

async function handleLogin(req: Parameters<Parameters<typeof authRouter.post>[1]>[0], res: Parameters<Parameters<typeof authRouter.post>[1]>[1]) {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Please enter a valid email and password." });
    return;
  }

  const email = parsed.data.email.toLowerCase();
  const user = await prisma.user.findUnique({
    where: { email },
    include: { organization: { select: { name: true } } },
  });

  if (!user || !verifyPassword(parsed.data.password, user.passwordHash)) {
    res.status(401).json({ error: "Invalid email or password" });
    return;
  }

  if (user.status === "PENDING") {
    res.status(403).json({ error: "Your account is awaiting manager approval." });
    return;
  }
  if (user.status === "REJECTED" || user.status === "INACTIVE") {
    res.status(403).json({ error: "This account is currently inactive." });
    return;
  }

  const payload = {
    sub: user.id,
    role: user.role,
    orgId: user.organizationId,
    buildingId: user.buildingId,
    email: user.email,
    name: user.name,
  };
  const accessToken = signAccessToken(payload);
  const refreshToken = generateRefreshToken();
  const expiresAt = new Date(Date.now() + config.refreshTtlDays * 24 * 60 * 60 * 1000);

  await prisma.refreshSession.create({
    data: {
      userId: user.id,
      tokenHash: hashToken(refreshToken),
      expiresAt,
    },
  });

  setAuthCookies(res, accessToken, refreshToken);
  res.json({
    ok: true,
    accessToken,
    user: {
      id: user.id,
      org: user.organizationId,
      role: roleToUi[user.role],
      profile: user.id,
      name: user.name,
      email: user.email,
      organization: user.organization.name,
      phone: user.phone ?? undefined,
      avatarUrl: user.avatarUrl ?? undefined,
    },
  });
}

async function handleSignup(req: Parameters<Parameters<typeof authRouter.post>[1]>[0], res: Parameters<Parameters<typeof authRouter.post>[1]>[1]) {
  const parsed = signupSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Please fill out all required signup fields." });
    return;
  }

  const code = parsed.data.buildingCode.toUpperCase();
  const building = await prisma.building.findUnique({ where: { code } });
  if (!building) {
    res.status(400).json({ error: "Invalid Building Code. Ask your manager for a valid code." });
    return;
  }

  const email = parsed.data.email.toLowerCase();
  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) {
    res.status(409).json({ error: "An account with this email already exists." });
    return;
  }

  const tempPassword = parsed.data.password ?? process.env.SR_DEMO_PASSWORD ?? "SiteResolve2026";
  const created = await prisma.user.create({
    data: {
      organizationId: building.organizationId,
      buildingId: building.id,
      name: parsed.data.name,
      email,
      phone: parsed.data.phone,
      unitLabel: parsed.data.unit,
      passwordHash: hashPassword(tempPassword),
      role: "RESIDENT",
      status: "PENDING",
    },
  });

  await prisma.auditLog.create({
    data: {
      organizationId: building.organizationId,
      buildingId: building.id,
      actorId: created.id,
      actorName: created.name,
      category: "RESIDENT",
      entityId: created.id,
      actionText: `New resident signup (${created.unitLabel}, ${building.name}) awaiting approval.`,
    },
  });

  res.status(201).json({
    ok: true,
    resident: {
      id: created.id,
      name: created.name,
      email: created.email,
      phone: created.phone ?? "",
      unit: created.unitLabel ?? "",
      buildingId: building.id,
      status: "Pending",
      idDoc: parsed.data.idDoc,
      agreementDoc: parsed.data.agreementDoc,
    },
  });
}

async function handleLogout(req: Parameters<Parameters<typeof authRouter.post>[1]>[0], res: Parameters<Parameters<typeof authRouter.post>[1]>[1]) {
  const refreshCookie = req.cookies?.[config.refreshCookieName] as string | undefined;
  if (refreshCookie) {
    await prisma.refreshSession.updateMany({
      where: { tokenHash: hashToken(refreshCookie), revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }
  clearAuthCookies(res);
  res.json({ ok: true });
}

// Mount at BOTH /api/* (existing frontend compatibility) and /api/auth/* (REST standard)
authRouter.post("/login", authRateLimit(25, 60_000), handleLogin);
authRouter.post("/auth/login", authRateLimit(25, 60_000), handleLogin);

authRouter.post("/signup", authRateLimit(15, 60_000), handleSignup);
authRouter.post("/auth/signup", authRateLimit(15, 60_000), handleSignup);

authRouter.post("/logout", handleLogout);
authRouter.post("/auth/logout", handleLogout);

authRouter.post("/auth/refresh", async (req, res) => {
  const refreshCookie = req.cookies?.[config.refreshCookieName] as string | undefined;
  if (!refreshCookie) {
    res.status(401).json({ error: "Refresh token missing" });
    return;
  }

  const session = await prisma.refreshSession.findUnique({
    where: { tokenHash: hashToken(refreshCookie) },
    include: { user: true },
  });

  if (!session || session.revokedAt || session.expiresAt < new Date()) {
    clearAuthCookies(res);
    res.status(401).json({ error: "Refresh session expired" });
    return;
  }

  const payload = {
    sub: session.user.id,
    role: session.user.role,
    orgId: session.user.organizationId,
    buildingId: session.user.buildingId,
    email: session.user.email,
    name: session.user.name,
  };
  const nextAccess = signAccessToken(payload);
  const nextRefresh = generateRefreshToken();

  await prisma.$transaction([
    prisma.refreshSession.update({ where: { id: session.id }, data: { revokedAt: new Date() } }),
    prisma.refreshSession.create({
      data: {
        userId: session.user.id,
        tokenHash: hashToken(nextRefresh),
        expiresAt: new Date(Date.now() + config.refreshTtlDays * 24 * 60 * 60 * 1000),
      },
    }),
  ]);

  setAuthCookies(res, nextAccess, nextRefresh);
  res.json({ ok: true, accessToken: nextAccess });
});

authRouter.get("/auth/me", requireAuth, async (req, res) => {
  const user = await prisma.user.findUnique({
    where: { id: req.auth!.sub },
    include: { organization: { select: { name: true } } },
  });
  if (!user) {
    res.status(404).json({ error: "User not found" });
    return;
  }
  res.json({
    id: user.id,
    org: user.organizationId,
    role: roleToUi[user.role],
    profile: user.id,
    name: user.name,
    email: user.email,
    organization: user.organization.name,
    phone: user.phone ?? undefined,
    avatarUrl: user.avatarUrl ?? undefined,
  });
});

authRouter.patch("/auth/password", requireAuth, async (req, res) => {
  const parsed = passwordSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "New password must be at least 8 characters." });
    return;
  }
  const user = await prisma.user.findUnique({ where: { id: req.auth!.sub } });
  if (!user || !verifyPassword(parsed.data.currentPassword, user.passwordHash)) {
    res.status(401).json({ error: "Current password is incorrect." });
    return;
  }
  await prisma.user.update({
    where: { id: user.id },
    data: { passwordHash: hashPassword(parsed.data.newPassword) },
  });
  res.json({ ok: true });
});
