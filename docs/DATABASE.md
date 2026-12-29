# SiteResolve Database Guide (Local PostgreSQL → Neon Live + Cloudinary)

## 1. Two-Database Workflow (Best Practice)
- **Local PC PostgreSQL 18 (`localhost:5432`)** — Daily coding, migrations, testing, seed resets. Zero Neon CU usage!
- **Neon PostgreSQL (`0.25 CU` max)** — Only for live/staging deployment. Keep your own Neon credentials in `.env` (never commit `.env` or share secrets).

See [ERD.md](file:///c:/Users/Pronoy/SiteResolve/prisma/ERD.md) for the full visual Entity-Relationship Diagram.

---

## 2. One-Command Local Setup (PC-তে চালান)

PostgreSQL 18 is already installed and running at `C:\Program Files\PostgreSQL\18\bin`.

```powershell
npm run db:setup:local
```

This script:
1. Creates `.env` from `.env.example` (if missing)
2. Asks for your local `postgres` password securely (not echoed)
3. Creates database `siteresolve` if it doesn't exist
4. Writes `DATABASE_URL` and `DIRECT_URL` to `.env`
5. Runs `prisma generate` → `prisma migrate dev --name init` → `seed` → `db:verify`

### Useful npm Scripts
| Command | Purpose |
|---|---|
| `npm run db:validate` | Validate `prisma/schema.prisma` |
| `npm run db:generate` | Regenerate Prisma Client |
| `npm run db:migrate` | Create & apply new migration on local DB |
| `npm run db:seed` | Run idempotent seed (2 buildings, 40 flats, 30 residents, 10 techs, 62 tickets) |
| `npm run db:verify` | Print live row counts for all tables |
| `npm run db:studio` | Open Prisma Studio in browser to view/edit data |
| `npm run db:backup` | Save compressed `pg_dump` backup into `backups/` |
| `npm run db:push:neon` | Safely deploy migrations (and optional seed/backup) to Neon |

---

## 3. Pushing Local DB → Real Neon DB

1. Create a free project on [neon.tech](https://neon.tech) and set **Compute max size = `0.25 CU`**.
2. Copy the **Direct** (non-pooler) connection string.
3. Run:
   ```powershell
   # Schema only (recommended for clean live DB):
   npm run db:push:neon

   # Schema + demo seed data:
   powershell -ExecutionPolicy Bypass -File scripts/db-push-to-neon.ps1 -Seed

   # Schema + restore a local pg_dump backup:
   npm run db:backup
   powershell -ExecutionPolicy Bypass -File scripts/db-push-to-neon.ps1 -RestoreFile backups/siteresolve-YYYYMMDD-HHmm.dump
   ```
4. In your live server `.env`, set **`DATABASE_URL`** to the **Pooled (`-pooler`)** URL with `?sslmode=require&pgbouncer=true`!

---

## 4. Neon Free-Tier Rules (25+ days comfortably)
- Max compute **`0.25 CU`**.
- App uses **`-pooler`** URL (`DATABASE_URL`); migrations & `pg_dump` use **`DIRECT_URL`**.
- **No polling / cron / uptime ping** — fetch notifications on page load or manual Refresh click.
- **`GET /health`** must NOT query the database.
- Weekly backup with `npm run db:backup`.

---

## 5. Cloudinary Media Rules
PostgreSQL stores **ONLY** `url`, `publicId`, `resourceType`, `deliveryType`, `mimeType`, `sizeBytes`, and `originalName`.

| Asset | Folder | Delivery Type | Limit |
|---|---|---|---|
| Ticket photos | `siteresolve/tickets` | `upload` | 5 MB / photo, max 3 |
| Ticket videos | `siteresolve/tickets/videos` | `upload` | 25 MB / video |
| Notice media | `siteresolve/notices` | `upload` | 5 MB / photo |
| Profile avatars | `siteresolve/avatars` | `upload` | 2 MB / photo |
| **NID / Rental Agreement** | `siteresolve/private/docs` | **`authenticated`** | **Signed URL only** |
| **Purchase Receipts** | `siteresolve/private/receipts` | **`authenticated`** | Signed URL only |

Helper code: [server/cloudinary.ts](file:///c:/Users/Pronoy/SiteResolve/server/cloudinary.ts).
