# SiteResolve — PostgreSQL Backup Script (works for Local PC or Neon)
# Reads DIRECT_URL from .env (non-pooler URL required for pg_dump)
# Usage:  powershell -ExecutionPolicy Bypass -File scripts/db-backup.ps1

$ErrorActionPreference = "Stop"

$pgBin = "C:\Program Files\PostgreSQL\18\bin"
if (-not (Test-Path (Join-Path $pgBin "pg_dump.exe"))) {
  $found = Get-Command pg_dump -ErrorAction SilentlyContinue
  if ($found) { $pgBin = Split-Path $found.Source -Parent }
  else { Write-Error "pg_dump.exe not found." }
}

$envPath = Join-Path $PSScriptRoot "..\.env"
if (-not (Test-Path $envPath)) { Write-Error ".env file not found. Run scripts/db-setup-local.ps1 first." }

$directLine = Get-Content $envPath | Where-Object { $_ -match '^DIRECT_URL=' } | Select-Object -First 1
if (-not $directLine) { Write-Error "DIRECT_URL missing in .env." }
$directUrl = $directLine.Substring("DIRECT_URL=".Length).Trim().Trim('"').Trim("'")

# Strip Prisma-only `?schema=public` query param because pg_dump doesn't accept it
$cleanUrl = $directUrl -replace '(\?|&)schema=[^&]*', '' -replace '\?$', ''

$backupDir = Join-Path $PSScriptRoot "..\backups"
New-Item -ItemType Directory -Force -Path $backupDir | Out-Null
$stamp = Get-Date -Format "yyyyMMdd-HHmm"
$outFile = Join-Path $backupDir "siteresolve-$stamp.dump"

Write-Host "Creating compressed backup -> $outFile" -ForegroundColor Cyan
& (Join-Path $pgBin "pg_dump.exe") "$cleanUrl" -Fc --no-owner --no-acl -f "$outFile"
if ($LASTEXITCODE -ne 0) { Write-Error "pg_dump failed (exit $LASTEXITCODE)." }

$sizeKb = [Math]::Round((Get-Item $outFile).Length / 1KB, 1)
Write-Host "Backup complete ($sizeKb KB): $outFile" -ForegroundColor Green
