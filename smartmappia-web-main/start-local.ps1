# Smart Mappia — One-command Local Docker Startup & Data Seeder (Windows PowerShell)
# Supports both Docker Desktop (Windows) and native Docker inside WSL2 Ubuntu.
# Usage:
#   cd smartmappia-web-main
#   .\start-local.ps1
$ErrorActionPreference = 'Stop'
Set-Location $PSScriptRoot

$useWsl = $false
$wslDir = '/mnt/' + ($PSScriptRoot.Substring(0, 1).ToLower()) + ($PSScriptRoot.Substring(2) -replace '\\', '/')

function Invoke-DockerCompose {
  param([string]$ArgsString)
  if ($useWsl) {
    wsl -d Ubuntu -- bash -lc "cd '$wslDir' && docker compose $ArgsString"
  } else {
    Invoke-Expression "docker compose $ArgsString"
  }
}

Write-Host '1. Checking Docker Engine...' -ForegroundColor Cyan
$winVer = docker info --format '{{.ServerVersion}}' 2>$null
if ($LASTEXITCODE -eq 0 -and $winVer) {
  Write-Host "   Windows Docker Desktop ($winVer) is running." -ForegroundColor Green
} else {
  $wslVer = wsl -d Ubuntu -- bash -lc "docker info --format '{{.ServerVersion}}'" 2>$null
  if ($LASTEXITCODE -eq 0 -and $wslVer) {
    $useWsl = $true
    Write-Host "   WSL2 Ubuntu Docker Engine ($wslVer) is running." -ForegroundColor Green
  } else {
    Write-Host 'No running Docker Engine found (neither Docker Desktop nor WSL Ubuntu docker).' -ForegroundColor Red
    Write-Host 'Start Docker Desktop or run: wsl -d Ubuntu -- sudo service docker start' -ForegroundColor Yellow
    exit 1
  }
}

Write-Host '2. Building and starting Docker Compose stack (Postgres, Redis, MinIO, Realtime, Migrate, API, Frontend)...' -ForegroundColor Cyan
Invoke-DockerCompose 'up -d --build'
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

Write-Host '3. Waiting for API health check on http://127.0.0.1:4001/api/health ...' -ForegroundColor Cyan
$ready = $false
for ($i = 0; $i -lt 30; $i++) {
  try {
    $res = Invoke-WebRequest -UseBasicParsing -Uri 'http://127.0.0.1:4001/api/health' -TimeoutSec 3
    if ($res.StatusCode -eq 200) { $ready = $true; break }
  } catch {}
  Start-Sleep -Seconds 2
}
if (-not $ready) {
  Write-Host 'API did not become healthy in time. Inspect logs with: docker compose logs -f api' -ForegroundColor Yellow
  exit 1
}

Write-Host '4. Setting up MinIO object-storage buckets...' -ForegroundColor Cyan
Invoke-DockerCompose 'exec -T api npm run setup:buckets'

Write-Host '5. Seeding complete local demo data (Admin, Driver, Merchants, Restaurants, Stores, Customers, Live Ride)...' -ForegroundColor Cyan
Invoke-DockerCompose 'exec -T api npm run seed:local'

Write-Host ''
Write-Host 'Smart Mappia is LIVE locally!' -ForegroundColor Green
Write-Host '  Web App            : http://localhost:8085' -ForegroundColor White
Write-Host '  Android App View   : http://localhost:8085/?view=android' -ForegroundColor White
Write-Host '  API Health         : http://127.0.0.1:4001/api/health' -ForegroundColor White
Write-Host '  Admin Login        : admin@smartmappia.com' -ForegroundColor White
Write-Host '  Driver Login       : driver1@smartmappia.com' -ForegroundColor White
Write-Host '  Food Merchant      : merchant.food@smartmappia.com' -ForegroundColor White
Write-Host '  Shop Merchant      : merchant.shop@smartmappia.com' -ForegroundColor White
Write-Host '  Customer Login     : demo.customer1@smartmappia.com' -ForegroundColor White
Write-Host '  Password           : printed by step 5 above, new on every run' -ForegroundColor White
