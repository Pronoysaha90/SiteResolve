import { PrismaClient } from "@prisma/client";

declare global {
  var __siteresolvePrisma: PrismaClient | undefined;
}

export const prisma =
  globalThis.__siteresolvePrisma ??
  new PrismaClient({
    log: process.env.NODE_ENV === "development" ? ["error", "warn"] : ["error"],
  });

if (process.env.NODE_ENV !== "production") {
  globalThis.__siteresolvePrisma = prisma;
}
