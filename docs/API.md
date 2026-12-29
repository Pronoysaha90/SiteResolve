# SiteResolve Backend API Reference

Base URL (local dev): `http://localhost:4000` (proxied cleanly via Vite at `http://localhost:5173/api`).

## Security Built-In
- `helmet` security headers & credentialed `cors`
- `scrypt` password hashing with timing-safe verification
- Short-lived JWT Access Token (`15m`) + rotating httpOnly Refresh Token (`7d`, hashed in `RefreshSession` table)
- Auth rate limiting on `/api/login` and `/api/signup`
- Role guards (`SUPER_ADMIN`, `MANAGER`, `COORDINATOR`, `TECHNICIAN`, `RESIDENT`)
- `buildingId` / `organizationId` tenant isolation derived from auth token (never trusted from client body)
- Residents NEVER set ticket priority (`PENDING_AI_TRIAGE` enforced server-side) and NEVER receive `isInternal: true` staff notes
- `/health` never queries PostgreSQL (keeps Neon `0.25 CU` free tier asleep!)

## Endpoints

| Method | Path | Auth | Purpose |
|---|---|---|---|
| `GET` | `/health` | Public | Health check (no DB query) |
| `POST` | `/api/login` (or `/api/auth/login`) | Public | Sign in, sets httpOnly cookies & returns `accessToken` |
| `POST` | `/api/signup` (or `/api/auth/signup`) | Public | Resident signup using `buildingCode` → creates `PENDING` user |
| `POST` | `/api/logout` (or `/api/auth/logout`) | Public | Revokes refresh session & clears cookies |
| `POST` | `/api/auth/refresh` | Cookie | Rotates refresh token & issues fresh access token |
| `GET` | `/api/auth/me` | Auth | Current authenticated user profile |
| `PATCH` | `/api/auth/password` | Auth | Change password (verifies current password) |
| `GET` | `/api/state` | Auth | Role-scoped & tenant-isolated snapshot from PostgreSQL |
| `POST` | `/api/state` | Auth | Persists frontend CRUD mutations to PostgreSQL |
| `GET` | `/api/tickets` | Auth | Role-scoped ticket list (`?status=`) |
| `GET` | `/api/tickets/:id/suggestions` | Staff | AI-ready Top-3 technician scorer (`40/30/20/10`) |
| `GET` | `/api/analytics` | Auth | Real PostgreSQL aggregations (status/category/paid labor) |
| `GET` | `/api/audit` | Staff | Recent audit log entries |
| `POST` | `/api/upload/photos` | Auth | Cloudinary upload (`photos`, max 3, 5MB each) |
