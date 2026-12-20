param(
    [string]$Version = "",
    [string]$LocalIp = "hydromonitor.local",
    [string]$KalaaSaUrl = "",
    [string]$AdminKey = $env:KALAA_ADMIN_KEY,
    [string]$TargetDeviceId = "",
    [switch]$SkipFrontend = $false,
    [switch]$LocalOnly = $false,
    [switch]$NoPush = $false
)

$ErrorActionPreference = "Stop"
$RepoRoot = $PSScriptRoot
Set-Location $RepoRoot

$EXPECTED_FS_BYTES = 983040   # Strictly 0xF0000 (960 KB) from custom_partitions.csv
$MAX_FW_BYTES      = 1572864  # Strictly 0x180000 (1.5 MB) from custom_partitions.csv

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
$MainCppPath  = Join-Path $RepoRoot "firmware\src\main.cpp"
$FwBinPath    = Join-Path $RepoRoot "firmware\.pio\build\esp32dev\firmware.bin"
$FsBinPath    = Join-Path $RepoRoot "firmware\.pio\build\esp32dev\littlefs.bin"

$manifest = Get-Content $ManifestPath -Raw | ConvertFrom-Json

if ([string]::IsNullOrWhiteSpace($Version)) {
    $parts = $manifest.fw_version.Split('.')
    $patch = [int]$parts[2] + 1
    $Version = "$($parts[0]).$($parts[1]).$patch"
}

Write-Host "=== Kalaa Batch 1 Release Pipeline: v$Version ===" -ForegroundColor Cyan

# 1. Stamp version into firmware/src/main.cpp
Write-Host "`n[1/6] Stamping version $Version into firmware/src/main.cpp..."
$mainCpp = Get-Content $MainCppPath -Raw
$mainCpp = $mainCpp -replace '#define FIRMWARE_VERSION "[^"]+"', "#define FIRMWARE_VERSION `"$Version`""
$mainCpp = $mainCpp -replace 'String currentFsVersion = "[^"]+";', "String currentFsVersion = `"$Version`";"
Set-Content -Path $MainCppPath -Value $mainCpp -NoNewline

# 2. Build Frontend + LittleFS if not skipped
if (-not $SkipFrontend) {
    Write-Host "`n[2/6] Building Kalaa React Frontend (ESP32 + GitHub Pages)..."
    Push-Location (Join-Path $RepoRoot "software\frontend")
    cmd.exe /c npm run build
    if ($LASTEXITCODE -ne 0) { Pop-Location; throw "Frontend npm run build failed!" }
    cmd.exe /c npx vite build --config vite.config.ghpages.js
    if ($LASTEXITCODE -ne 0) { Pop-Location; throw "GitHub Pages vite build failed!" }
    Pop-Location

    if (-not (Test-Path (Join-Path $RepoRoot "firmware\data\index.html"))) {
        throw "SAFETY ABORT: Uncompressed firmware/data/index.html is missing!"
    }

    Write-Host "`n[3/6] Packaging LittleFS binary (strictly 960KB / 983040 bytes)..."
    if (Test-Path $FsBinPath) { Remove-Item $FsBinPath -Force }
    Push-Location (Join-Path $RepoRoot "firmware")
    python -m platformio run --target buildfs
    if ($LASTEXITCODE -ne 0) { Pop-Location; throw "PlatformIO buildfs failed!" }
    Pop-Location

    if (-not (Test-Path $FsBinPath)) { throw "SAFETY ABORT: littlefs.bin was not generated!" }
    $fsActualSize = (Get-Item $FsBinPath).Length
    if ($fsActualSize -ne $EXPECTED_FS_BYTES) {
        throw "SAFETY ABORT: littlefs.bin size is $fsActualSize bytes, expected strictly $EXPECTED_FS_BYTES bytes (960KB)!"
    }
    Write-Host "  [OK] littlefs.bin verified: $fsActualSize bytes." -ForegroundColor Green
} else {
    Write-Host "`n[2/6 & 3/6] Skipping Frontend & LittleFS build (-SkipFrontend specified)..."
}

# 3. Compile Firmware binary
Write-Host "`n[4/6] Compiling ESP32 Firmware binary..."
if (Test-Path $FwBinPath) { Remove-Item $FwBinPath -Force }
Push-Location (Join-Path $RepoRoot "firmware")
python -m platformio run
if ($LASTEXITCODE -ne 0) { Pop-Location; throw "PlatformIO firmware build failed!" }
Pop-Location

if (-not (Test-Path $FwBinPath)) { throw "SAFETY ABORT: firmware.bin was not generated!" }
$fwActualSize = (Get-Item $FwBinPath).Length
if ($fwActualSize -gt $MAX_FW_BYTES -or $fwActualSize -lt 100000) {
    throw "SAFETY ABORT: firmware.bin size ($fwActualSize bytes) is out of safe bounds (max $MAX_FW_BYTES bytes)!"
}
Write-Host "  [OK] firmware.bin verified: $fwActualSize bytes." -ForegroundColor Green

# 4. Copy binaries to docs/ota/ and update manifest.json
$OtaDir = Join-Path $RepoRoot "docs\ota"
if (-not (Test-Path $OtaDir)) { New-Item -ItemType Directory -Path $OtaDir | Out-Null }

Copy-Item $FwBinPath (Join-Path $OtaDir "firmware.bin") -Force
if (Test-Path $FsBinPath) {
    Copy-Item $FsBinPath (Join-Path $OtaDir "littlefs.bin") -Force
}

$manifest.fw_version = $Version
if (-not $SkipFrontend) {
    $manifest.fs_version = $Version
}
$manifest | Add-Member -NotePropertyName "fs_size" -NotePropertyValue $EXPECTED_FS_BYTES -Force
$manifest | ConvertTo-Json -Depth 4 | Set-Content -Path $ManifestPath

# 5. Instant Local Flash if Dev Board is reachable
Write-Host "`n[5/6] Checking if local dev board ($LocalIp) is reachable..."
$localReachable = $false
try {
    $resp = Invoke-WebRequest -Uri "http://$LocalIp/api/state" -TimeoutSec 2 -UseBasicParsing -ErrorAction Stop
    if ($resp.StatusCode -eq 200) { $localReachable = $true }
} catch {}

if ($localReachable) {
    Write-Host "  Local board detected at $LocalIp! Flashing directly over HTTP..." -ForegroundColor Cyan
    Write-Host "  -> Uploading firmware.bin..."
    curl.exe --max-time 30 -sS -F "update=@$FwBinPath" "http://$LocalIp/api/flash_fw"
    Write-Host "`n  Waiting 6s for board to reboot after firmware flash..."
    Start-Sleep -Seconds 6
    if (-not $SkipFrontend) {
        Write-Host "  -> Uploading littlefs.bin (983,040 bytes)..."
        curl.exe --max-time 30 -sS -F "update=@$FsBinPath" "http://$LocalIp/api/flash_fs"
    }
    Write-Host "`n  [OK] Local dev board updated to v$Version!" -ForegroundColor Green
} else {
    Write-Host "  Local board not detected at $LocalIp (skipping direct local flash)." -ForegroundColor Yellow
}

# 6. Upload to Kalaa.sa Production OTA Server (if configured)
if (-not [string]::IsNullOrWhiteSpace($KalaaSaUrl) -and -not $LocalOnly) {
    if ([string]::IsNullOrWhiteSpace($AdminKey)) {
        throw "ADMIN KEY REQUIRED: Pass -AdminKey <key> or set env:KALAA_ADMIN_KEY when using -KalaaSaUrl."
    }
    $uploadEndpoint = "$($KalaaSaUrl.TrimEnd('/'))/api/v1/admin/ota/upload"
    Write-Host "`n[6/6] Uploading OTA release v$Version to $uploadEndpoint..." -ForegroundColor Cyan
    $curlArgs = @(
        "--max-time", "60", "-sS", "-f",
        "-H", "X-Admin-Key: $AdminKey",
        "-F", "fw_version=$Version",
        "-F", "fs_version=$($manifest.fs_version)",
        "-F", "firmware_bin=@$FwBinPath"
    )
    if (-not $SkipFrontend -and (Test-Path $FsBinPath)) {
        $curlArgs += @("-F", "littlefs_bin=@$FsBinPath")
    }
    if (-not [string]::IsNullOrWhiteSpace($TargetDeviceId)) {
        Write-Host "  -> Staged CANARY target: $TargetDeviceId" -ForegroundColor Yellow
        $curlArgs += @("-F", "target_device_id=$TargetDeviceId")
    }
    $curlArgs += $uploadEndpoint
    & curl.exe @curlArgs
    if ($LASTEXITCODE -ne 0) { throw "Upload to $uploadEndpoint failed!" }
    Write-Host "`n  [OK] Release v$Version is LIVE on $KalaaSaUrl!" -ForegroundColor Green
}

# 7. Push fallback OTA + docs to GitHub
if (-not $NoPush -and -not $LocalOnly) {
    Write-Host "`nPushing fallback OTA release v$Version to GitHub (master + main)..."
    & $GitExe add "docs/ota/manifest.json" "docs/ota/firmware.bin" "docs/ota/littlefs.bin" "docs/app/" "firmware/src/main.cpp" "firmware/data/"
    & $GitExe commit -m "chore(ota): publish Kalaa release v$Version"
    & $GitExe push origin master
    & $GitExe push origin HEAD:main
    Write-Host "`n=== Release v$Version is LIVE across Kalaa Fleet! ===" -ForegroundColor Green
}
