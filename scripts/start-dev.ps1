$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $PSScriptRoot

function Find-Docker {
    if (Get-Command docker -ErrorAction SilentlyContinue) { return "docker" }
    $p = "C:\Program Files\Docker\Docker\resources\bin\docker.exe"
    if (Test-Path $p) { return $p }
    return $null
}

$docker = Find-Docker
if (-not $docker) {
    Write-Host "Docker introuvable. Installez Docker Desktop, redémarrez le PC, puis relancez ce script."
    Write-Host "Sans Docker : PostgreSQL + LiveKit ne démarrent pas => ERR_CONNECTION_REFUSED sur localhost:3000"
    exit 1
}

Set-Location $Root
& $docker compose up -d
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

Start-Sleep -Seconds 4
Set-Location "$Root\backend"
if (-not (Test-Path .env)) { Copy-Item .env.example .env }

npx prisma migrate deploy
npm run seed
Write-Host "API : http://localhost:3000/health"
npm run start:dev