import cookieParser from "cookie-parser";
import cors from "cors";
import express from "express";
import type { NextFunction, Request, Response } from "express";
import helmet from "helmet";
import { config } from "./config.js";
import { apiRouter } from "./routes/api.js";
import { authRouter } from "./routes/auth.js";
import { stateRouter } from "./routes/state.js";

const app = express();

// Core HTTP security middleware
app.use(helmet());
app.use(
  cors({
    origin: config.corsOrigin,
    credentials: true,
  }),
);
app.use(cookieParser());
app.use(express.json({ limit: "4mb" }));

// Health check — NEVER query PostgreSQL here (keeps Neon 0.25 CU asleep!)
app.get("/health", (_req, res) => {
  res.json({ ok: true, service: "siteresolve-api", uptime: Math.round(process.uptime()) });
});

// Mount API routes
app.use("/api", authRouter);
app.use("/api", stateRouter);
app.use("/api", apiRouter);

// 404 handler for unknown API routes
app.use("/api", (_req, res) => {
  res.status(404).json({ error: "API route not found" });
});

// Centralized error handler (never leaks stack traces in prod)
app.use((err: Error, _req: Request, res: Response, _next: NextFunction) => {
  void _next;
  console.error("[SiteResolve API Error]", err.message);
  if (res.headersSent) return;
  res.status(500).json({
    error: config.isProd ? "Internal server error" : err.message || "Internal server error",
  });
});

app.listen(config.port, () => {
  console.log(`SiteResolve API listening on http://localhost:${config.port}`);
  console.log(`Health check: http://localhost:${config.port}/health`);
});
