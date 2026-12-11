param(
    [switch]$Preview,
    [switch]$SkipChecks,
    [string]$ProjectName = "fc-ultimate-football"
)

$ErrorActionPreference = "Stop"
$RepoRoot = Split-Path -Parent $PSScriptRoot
Set-Location $RepoRoot

Write-Host "=== FC Ultimate 27 — Automated Vercel Deployment ===" -ForegroundColor Cyan

if (-not $SkipChecks) {
    Write-Host "[1/4] Checking Django backend..." -ForegroundColor Yellow
    $py = Join-Path $RepoRoot "backend\.venv\Scripts\python.exe"
    if (Test-Path $py) {
        & $py (Join-Path $RepoRoot "backend\manage.py") check
        if ($LASTEXITCODE -ne 0) { throw "Django check failed." }
    } else {
        Write-Warning "Local backend\.venv not found; skipping local Django check."
    }

    Write-Host "[2/4] Building React Vite frontend..." -ForegroundColor Yellow
    Push-Location (Join-Path $RepoRoot "frontend")
    try {
        npm run build
        if ($LASTEXITCODE -ne 0) { throw "Frontend build failed." }
    } finally {
        Pop-Location
    }
}

Write-Host "[3/4] Ensuring Vercel CLI is available..." -ForegroundColor Yellow
$vercelCmd = Get-Command vercel -ErrorAction SilentlyContinue
if (-not $vercelCmd) {
    Write-Host "Vercel CLI not found globally. Installing vercel via npm..." -ForegroundColor Gray
    npm install -g vercel
    if ($LASTEXITCODE -ne 0) { throw "Failed to install Vercel CLI." }
}

$token = $env:VERCEL_TOKEN
if (-not $token) {
    $whoami = vercel whoami 2>$null
    if ($LASTEXITCODE -ne 0) {
        Write-Host "Not signed into Vercel CLI yet. Launching browser login..." -ForegroundColor Yellow
        vercel login
        if ($LASTEXITCODE -ne 0) { throw "Vercel login cancelled or failed." }
    } else {
        Write-Host "Authenticated as Vercel user: $whoami" -ForegroundColor Green
    }
}

if (-not (Test-Path (Join-Path $RepoRoot ".vercel\project.json"))) {
    Write-Host "Linking repository to Vercel project '$ProjectName'..." -ForegroundColor Yellow
    if ($token) {
        vercel link --yes --project $ProjectName --token $token
    } else {
        vercel link --yes --project $ProjectName
    }
}

Write-Host "[4/4] Deploying to Vercel ($(if ($Preview) { 'Preview' } else { 'Production' }))..." -ForegroundColor Yellow
$deployArgs = @("deploy", "--yes")
if (-not $Preview) {
    $deployArgs += "--prod"
}
if ($token) {
    $deployArgs += @("--token", $token)
}

& vercel @deployArgs
if ($LASTEXITCODE -ne 0) { throw "Vercel deployment failed." }

Write-Host "`nDeployment finished successfully!" -ForegroundColor Green
