import "dotenv/config";

export const config = {
  port: Number(process.env.PORT ?? 4000),
  corsOrigin: process.env.CORS_ORIGIN ?? "http://localhost:5173",
  isProd: process.env.NODE_ENV === "production",
  jwtAccessSecret:
    process.env.JWT_ACCESS_SECRET && process.env.JWT_ACCESS_SECRET !== "replace-with-strong-random-32byte-hex"
      ? process.env.JWT_ACCESS_SECRET
      : "dev-only-access-secret-change-in-production-2026",
  jwtRefreshSecret:
    process.env.JWT_REFRESH_SECRET && process.env.JWT_REFRESH_SECRET !== "replace-with-another-strong-random-32byte-hex"
      ? process.env.JWT_REFRESH_SECRET
      : "dev-only-refresh-secret-change-in-production-2026",
  accessCookieName: "siteresolve_access",
  refreshCookieName: "siteresolve_refresh",
  accessTtl: "15m" as const,
  refreshTtlDays: 7,
  cloudinaryConfigured: Boolean(process.env.CLOUDINARY_URL && !process.env.CLOUDINARY_URL.includes("API_KEY")),
};
