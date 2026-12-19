param(
    [string]$Version = "",
    [string]$LocalIp = "hydromonitor.local",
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

Write-Host "=== Building & Deploying Release v$Version ===" -ForegroundColor Cyan

# 1. Stamp version into firmware/src/main.cpp
Write-Host "`n[1/5] Stamping version $Version into firmware/src/main.cpp..."
$mainCpp = Get-Content $MainCppPath -Raw
$mainCpp = $mainCpp -replace '#define FIRMWARE_VERSION "[^"]+"', "#define FIRMWARE_VERSION `"$Version`""
$mainCpp = $mainCpp -replace 'String currentFsVersion = "[^"]+";', "String currentFsVersion = `"$Version`";"
Set-Content -Path $MainCppPath -Value $mainCpp -NoNewline

# 2. Build Frontend + LittleFS if not skipped
if (-not $SkipFrontend) {
    Write-Host "`n[2/5] Building React Frontend..."
    Push-Location (Join-Path $RepoRoot "software\frontend")
    cmd.exe /c npm run build
    if ($LASTEXITCODE -ne 0) { Pop-Location; throw "Frontend npm run build failed!" }
    Pop-Location

    Write-Host "`n[3/5] Packaging LittleFS binary (strictly 960KB layout)..."
    if (Test-Path $FsBinPath) { Remove-Item $FsBinPath -Force }
    Push-Location (Join-Path $RepoRoot "firmware")
    python -m platformio run --target buildfs
    if ($LASTEXITCODE -ne 0) { Pop-Location; throw "PlatformIO buildfs failed!" }
    Pop-Location

    # Strict Partition Size Guard for LittleFS
    if (-not (Test-Path $FsBinPath)) {
        throw "SAFETY ABORT: littlefs.bin was not generated!"
    }
    $fsActualSize = (Get-Item $FsBinPath).Length
    if ($fsActualSize -ne $EXPECTED_FS_BYTES) {
        throw "SAFETY ABORT: littlefs.bin size is $fsActualSize bytes, expected strictly $EXPECTED_FS_BYTES bytes (960KB)! Refusing to flash to prevent memory corruption."
    }
    Write-Host "  [OK] littlefs.bin verified: $fsActualSize bytes (matches 0xF0000 partition)." -ForegroundColor Green
} else {
    Write-Host "`n[2/5 & 3/5] Skipping Frontend & LittleFS build (-SkipFrontend specified)..."
}

# 3. Compile Firmware binary
Write-Host "`n[4/5] Compiling ESP32 Firmware binary..."
if (Test-Path $FwBinPath) { Remove-Item $FwBinPath -Force }
Push-Location (Join-Path $RepoRoot "firmware")
python -m platformio run
if ($LASTEXITCODE -ne 0) { Pop-Location; throw "PlatformIO firmware build failed!" }
Pop-Location

# Strict Partition Size Guard for Firmware
if (-not (Test-Path $FwBinPath)) {
    throw "SAFETY ABORT: firmware.bin was not generated!"
}
$fwActualSize = (Get-Item $FwBinPath).Length
if ($fwActualSize -gt $MAX_FW_BYTES -or $fwActualSize -lt 100000) {
    throw "SAFETY ABORT: firmware.bin size ($fwActualSize bytes) is out of safe bounds (max $MAX_FW_BYTES bytes)!"
}
Write-Host "  [OK] firmware.bin verified: $fwActualSize bytes (fits within 0x180000 partition)." -ForegroundColor Green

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
$manifest | ConvertTo-Json -Depth 4 | Set-Content -Path $ManifestPath

# 5. Instant Local Flash if Dev Board is on the same WiFi
Write-Host "`n[5/5] Checking if local dev board ($LocalIp) is reachable for instant flash..."
$localReachable = $false
try {
    $resp = Invoke-WebRequest -Uri "http://$LocalIp/api/state" -TimeoutSec 2 -UseBasicParsing -ErrorAction Stop
    if ($resp.StatusCode -eq 200) { $localReachable = $true }
} catch {}

if ($localReachable) {
    Write-Host "  Local board detected at $LocalIp! Flashing directly over HTTP (~8s)..." -ForegroundColor Cyan
    if (-not $SkipFrontend) {
        Write-Host "  -> Uploading littlefs.bin (960KB)..."
        curl.exe --max-time 25 -F "update=@$FsBinPath" "http://$LocalIp/api/flash_fs"
        Write-Host "`n  Waiting 6s for board to reboot after UI flash..."
        Start-Sleep -Seconds 6
    }
    Write-Host "  -> Uploading firmware.bin..."
    curl.exe --max-time 25 -F "update=@$FwBinPath" "http://$LocalIp/api/flash_fw"
    Write-Host "`n  [OK] Local dev board updated instantly!" -ForegroundColor Green
} else {
    Write-Host "  Local board not detected at $LocalIp (skipping direct local flash)." -ForegroundColor Yellow
}

# 6. Push to GitHub for Remote Customer Devices
if (-not $NoPush -and -not $LocalOnly) {
    Write-Host "`nPushing OTA release v$Version to GitHub for remote devices..."
    & $GitExe add "docs/ota/manifest.json" "docs/ota/firmware.bin" "docs/ota/littlefs.bin" "firmware/src/main.cpp"
    & $GitExe commit -m "chore(ota): publish remote release v$Version"
    & $GitExe push origin main
    Write-Host "`n=== Release v$Version is LIVE on GitHub! ===" -ForegroundColor Green
}
