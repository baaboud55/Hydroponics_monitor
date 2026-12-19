$ErrorActionPreference = "Stop"
$RepoRoot = $PSScriptRoot
Set-Location $RepoRoot

# Locate git executable (system PATH or GitHub Desktop embedded git)
$GitExe = "git"
if (-not (Get-Command "git" -ErrorAction SilentlyContinue)) {
    $GhDesktopGit = Get-ChildItem "$env:LOCALAPPDATA\GitHubDesktop\app-*\resources\app\git\cmd\git.exe" -ErrorAction SilentlyContinue | Select-Object -Last 1
    if ($GhDesktopGit) {
        $GitExe = $GhDesktopGit.FullName
    } else {
        throw "Git executable not found in PATH or GitHub Desktop."
    }
}

$ManifestPath = Join-Path $RepoRoot "docs\ota\manifest.json"
$manifest = Get-Content $ManifestPath -Raw | ConvertFrom-Json

$newHarvestId = [int]$manifest.harvest_id + 1
$manifest.harvest_id = $newHarvestId
$manifest | ConvertTo-Json -Depth 4 | Set-Content -Path $ManifestPath

Write-Host "=== Triggering On-Demand Telemetry Harvest #$newHarvestId ===" -ForegroundColor Cyan
& $GitExe add "docs/ota/manifest.json"
& $GitExe commit -m "chore(telemetry): request on-demand data harvest #$newHarvestId"
& $GitExe push origin main

Write-Host "`nHarvest request #$newHarvestId is LIVE on GitHub!" -ForegroundColor Green
Write-Host "On its next check-in (within 5 minutes), the ESP32 will post a full snapshot to:"
Write-Host "https://github.com/baaboud55/Hydroponics_monitor/issues" -ForegroundColor Yellow
