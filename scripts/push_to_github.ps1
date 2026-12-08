param(
    [string]$RepoName = "fc-ultimate-football",
    [ValidateSet("public", "private")]
    [string]$Visibility = "public"
)

$ErrorActionPreference = "Stop"
Set-Location (Split-Path -Parent $PSScriptRoot)

if (-not (Test-Path ".git")) {
    git init -b main
}

git add -A
$status = git status --porcelain
if ($status) {
    git commit -m "FC Ultimate 27: 3D football game with React, Three.js, Django, Voice AI, Cup/League & Multiplayer"
}

# Option 1: GitHub CLI if installed & authenticated
$gh = Get-Command gh -ErrorAction SilentlyContinue
if ($gh) {
    gh auth status | Out-Null
    if ($LASTEXITCODE -eq 0) {
        gh repo create $RepoName --$Visibility --source=. --remote=origin --push
        exit $LASTEXITCODE
    }
}

# Option 2: GitHub REST API using GITHUB_TOKEN (prompt if not set)
$token = $env:GITHUB_TOKEN
if (-not $token) {
    $sec = Read-Host "Enter your GitHub Personal Access Token (repo scope) to create '$RepoName' and push" -AsSecureString
    $ptr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($sec)
    $token = [Runtime.InteropServices.Marshal]::PtrToStringAuto($ptr)
}

if (-not $token) {
    throw "No GitHub token provided. Set `$env:GITHUB_TOKEN or install GitHub CLI (`gh auth login`)."
}

$headers = @{
    Authorization = "Bearer $token"
    Accept        = "application/vnd.github+json"
    "User-Agent"  = "fc-ultimate-push-script"
}
$body = @{
    name    = $RepoName
    private = ($Visibility -eq "private")
} | ConvertTo-Json

$repo = Invoke-RestMethod -Uri "https://api.github.com/user/repos" -Method Post -Headers $headers -Body $body -ContentType "application/json"
Write-Host "Created repository: $($repo.html_url)"

$existingOrigin = git remote get-url origin 2>$null
if ($existingOrigin) {
    git remote set-url origin $repo.clone_url
} else {
    git remote add origin $repo.clone_url
}

git push -u origin main
Write-Host "Successfully pushed to $($repo.html_url)"
