import crypto from "node:crypto";
import type { NextFunction, Request, Response } from "express";
import jwt from "jsonwebtoken";
import type { Role } from "@prisma/client";
import { config } from "./config.js";

export type AuthPayload = {
  sub: string;
  role: Role;
  orgId: string;
  buildingId: string | null;
  email: string;
  name: string;
};

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      auth?: AuthPayload;
    }
  }
}

/* ==================== PASSWORD HASHING (scrypt) ==================== */

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, salt, 64).toString("hex");
  return `scrypt:${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(":");
  if (parts.length !== 3 || parts[0] !== "scrypt") return false;
  const [, salt, expectedHex] = parts;
  const derived = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(expectedHex, "hex");
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

/* ==================== TOKENS & COOKIES ==================== */

export function signAccessToken(payload: AuthPayload): string {
  return jwt.sign(payload, config.jwtAccessSecret, { expiresIn: config.accessTtl });
}

export function generateRefreshToken(): string {
  return crypto.randomBytes(40).toString("hex");
}

export function hashToken(token: string): string {
  return crypto.createHash("sha256").update(token).digest("hex");
}

export function setAuthCookies(res: Response, accessToken: string, refreshToken: string) {
  const base = {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: config.isProd,
    path: "/",
  };
  res.cookie(config.accessCookieName, accessToken, { ...base, maxAge: 15 * 60 * 1000 });
  res.cookie(config.refreshCookieName, refreshToken, {
    ...base,
    maxAge: config.refreshTtlDays * 24 * 60 * 60 * 1000,
  });
}

export function clearAuthCookies(res: Response) {
  res.clearCookie(config.accessCookieName, { path: "/" });
  res.clearCookie(config.refreshCookieName, { path: "/" });
}

/* ==================== AUTH & ROLE MIDDLEWARE ==================== */

export function requireAuth(req: Request, res: Response, next: NextFunction) {
  const header = req.headers.authorization;
  const bearer = header?.startsWith("Bearer ") ? header.slice(7).trim() : undefined;
  const cookieToken = req.cookies?.[config.accessCookieName] as string | undefined;
  const token = bearer || cookieToken;

  if (!token) {
    res.status(401).json({ error: "Sign in required" });
    return;
  }

  try {
    const decoded = jwt.verify(token, config.jwtAccessSecret) as AuthPayload;
    req.auth = decoded;
    next();
  } catch {
    res.status(401).json({ error: "Session expired. Please sign in again." });
  }
}

export function requireRole(...allowed: Role[]) {
  return (req: Request, res: Response, next: NextFunction) => {
    if (!req.auth) {
      res.status(401).json({ error: "Sign in required" });
      return;
    }
    if (!allowed.includes(req.auth.role)) {
      res.status(403).json({ error: "You do not have permission for this action." });
      return;
    }
    next();
  };
}

/* ==================== LIGHTWEIGHT RATE LIMITER ==================== */

const attempts = new Map<string, { count: number; resetAt: number }>();

export function authRateLimit(max = 25, windowMs = 60_000) {
  return (req: Request, res: Response, next: NextFunction) => {
    const key = `${req.ip}:${req.path}`;
    const now = Date.now();
    const record = attempts.get(key);
    if (!record || record.resetAt < now) {
      attempts.set(key, { count: 1, resetAt: now + windowMs });
      next();
      return;
    }
    record.count += 1;
    if (record.count > max) {
      res.status(429).json({ error: "Too many attempts. Please try again in a minute." });
      return;
    }
    next();
  };
}
