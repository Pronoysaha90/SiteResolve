# SiteResolve — Deploy Local Schema (& Optional Data Backup) to Real Neon DB
# Usage:
#   powershell -ExecutionPolicy Bypass -File scripts/db-push-to-neon.ps1
#   powershell -ExecutionPolicy Bypass -File scripts/db-push-to-neon.ps1 -Seed
#   powershell -ExecutionPolicy Bypass -File scripts/db-push-to-neon.ps1 -RestoreFile backups/siteresolve-20261229-1630.dump

param(
  [switch]$Seed,
  [string]$RestoreFile = ""
)

$ErrorActionPreference = "Stop"

Write-Host "=== SiteResolve: Push Local DB to Neon ===" -ForegroundColor Cyan
Write-Host "Paste your Neon DIRECT (non-pooler) URL from Neon Console." -ForegroundColor Yellow
$neonDirect = Read-Host "Neon DIRECT_URL"
if (-not $neonDirect -or $neonDirect -match '-pooler') {
  Write-Warning "Use the NON-pooler DIRECT_URL for migrations and pg_restore (without '-pooler')."
}

$env:DATABASE_URL = $neonDirect
$env:DIRECT_URL = $neonDirect

try {
  Write-Host "`n1) Applying committed Prisma migrations to Neon..." -ForegroundColor Cyan
  npx prisma migrate deploy
  if ($LASTEXITCODE -ne 0) { Write-Error "prisma migrate deploy failed." }

  if ($RestoreFile) {
    $confirm = Read-Host "Type YES to restore '$RestoreFile' into Neon (may overwrite matching data)"
    if ($confirm -eq "YES") {
      $pgRestore = "C:\Program Files\PostgreSQL\18\bin\pg_restore.exe"
      if (-not (Test-Path $pgRestore)) { $pgRestore = (Get-Command pg_restore).Source }
      $cleanUrl = $neonDirect -replace '(\?|&)schema=[^&]*', '' -replace '\?$', ''
      & $pgRestore -d "$cleanUrl" --data-only --disable-triggers --no-owner --no-acl "$RestoreFile"
      Write-Host "Data restored into Neon." -ForegroundColor Green
    } else {
      Write-Host "Skipped data restore." -ForegroundColor Yellow
    }
  } elseif ($Seed) {
    Write-Host "`n2) Seeding demo data into Neon (idempotent upsert)..." -ForegroundColor Cyan
    npx tsx prisma/seed.ts
  }

  Write-Host "`n3) Verifying Neon row counts..." -ForegroundColor Cyan
  npx tsx scripts/db-verify.ts
  Write-Host "`nDone! Remember: in production app .env, set DATABASE_URL to the POOLED (-pooler) Neon URL." -ForegroundColor Green
} finally {
  Remove-Item Env:DATABASE_URL -ErrorAction SilentlyContinue
  Remove-Item Env:DIRECT_URL -ErrorAction SilentlyContinue
}
