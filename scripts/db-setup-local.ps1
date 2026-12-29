# SiteResolve — Local PostgreSQL 18 Setup Script
# Creates `siteresolve` DB locally, updates `.env` (if needed), migrates & seeds.
# Usage:  powershell -ExecutionPolicy Bypass -File scripts/db-setup-local.ps1

$ErrorActionPreference = "Stop"

$pgBin = "C:\Program Files\PostgreSQL\18\bin"
if (-not (Test-Path $pgBin)) {
  $found = Get-ChildItem -Path "C:\Program Files\PostgreSQL" -Directory -ErrorAction SilentlyContinue |
    Sort-Object Name -Descending |
    ForEach-Object { Join-Path $_.FullName "bin" } |
    Where-Object { Test-Path (Join-Path $_ "psql.exe") } |
    Select-Object -First 1
  if ($found) { $pgBin = $found }
}

if (-not (Test-Path (Join-Path $pgBin "psql.exe"))) {
  Write-Error "PostgreSQL binaries not found. Install PostgreSQL or add psql.exe to PATH."
}

$psql = Join-Path $pgBin "psql.exe"
$envPath = Join-Path $PSScriptRoot "..\.env"
$examplePath = Join-Path $PSScriptRoot "..\.env.example"

if (-not (Test-Path $envPath)) {
  Copy-Item $examplePath $envPath
  Write-Host "Created .env from .env.example." -ForegroundColor Green
}

Write-Host "`nPostgreSQL binaries: $pgBin" -ForegroundColor Cyan
$pgPass = Read-Host "Enter your local PostgreSQL 'postgres' password" -AsSecureString
$bstr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($pgPass)
$plainPass = [Runtime.InteropServices.Marshal]::PtrToStringAuto($bstr)
[Runtime.InteropServices.Marshal]::ZeroFreeBSTR($bstr)

$encodedPass = [Uri]::EscapeDataString($plainPass)
$localUrl = "postgresql://postgres:${encodedPass}@localhost:5432/siteresolve?schema=public"

# Test connection & create siteresolve database if missing
$env:PGPASSWORD = $plainPass
try {
  $exists = & $psql -h localhost -p 5432 -U postgres -d postgres -tAc "SELECT 1 FROM pg_database WHERE datname='siteresolve';"
  if ($LASTEXITCODE -ne 0) {
    Write-Host "`nPostgreSQL authentication failed!" -ForegroundColor Red
    Write-Host "Make sure you entered the exact 'postgres' password set during PostgreSQL 18 installation." -ForegroundColor Yellow
    Write-Host "If you forgot it, reset the password in pgAdmin or via PostgreSQL's official password reset steps, then run 'npm run db:setup:local' again." -ForegroundColor Yellow
    exit 1
  }
  if (("$exists").Trim() -ne "1") {
    Write-Host "Creating local database 'siteresolve'..." -ForegroundColor Yellow
    & $psql -h localhost -p 5432 -U postgres -d postgres -c "CREATE DATABASE siteresolve;" | Out-Null
    if ($LASTEXITCODE -ne 0) {
      Write-Error "Failed to create database 'siteresolve'."
    }
  } else {
    Write-Host "Local database 'siteresolve' already exists." -ForegroundColor Green
  }
} finally {
  Remove-Item Env:PGPASSWORD -ErrorAction SilentlyContinue
}

# Write local DATABASE_URL & DIRECT_URL into .env (keeping all other keys intact)
$envContent = Get-Content $envPath -Raw
$envContent = [regex]::Replace($envContent, '(?m)^DATABASE_URL=.*$', "DATABASE_URL=`"$localUrl`"")
$envContent = [regex]::Replace($envContent, '(?m)^DIRECT_URL=.*$', "DIRECT_URL=`"$localUrl`"")
Set-Content -Path $envPath -Value $envContent -NoNewline

Write-Host "Updated .env to point to LOCAL PostgreSQL." -ForegroundColor Green
Write-Host "`nRunning Prisma generate + migrate + seed..." -ForegroundColor Cyan

npx prisma generate
npx prisma migrate dev --name init
npx tsx --env-file=.env prisma/seed.ts
npx tsx --env-file=.env scripts/db-verify.ts

Write-Host "`nLocal database is ready! Run 'npm run db:studio' to browse tables." -ForegroundColor Green
