$ErrorActionPreference = "Stop"
$RepoRoot = $PSScriptRoot
Set-Location $RepoRoot

$EXPECTED_FS_BYTES = 983040   # Strictly 0xF0000 (960 KB) from custom_partitions.csv
$FsBinPath = Join-Path $RepoRoot "firmware\.pio\build\esp32dev\littlefs.bin"

Write-Host "=== Hydromonitor Dashboard Auto-Updater ===" -ForegroundColor Cyan

Write-Host "`n[1/3] Building Frontend with Vite..."
Push-Location (Join-Path $RepoRoot "software\frontend")
cmd.exe /c npm run build
if ($LASTEXITCODE -ne 0) { Pop-Location; throw "Frontend npm run build failed!" }
Pop-Location

Write-Host "`n[2/3] Building LittleFS binary (strictly 960KB layout)..."
if (Test-Path $FsBinPath) { Remove-Item $FsBinPath -Force }
Push-Location (Join-Path $RepoRoot "firmware")
python -m platformio run --target buildfs
if ($LASTEXITCODE -ne 0) { Pop-Location; throw "PlatformIO buildfs failed!" }
Pop-Location

if (-not (Test-Path $FsBinPath)) {
    throw "SAFETY ABORT: littlefs.bin was not generated!"
}
$fsActualSize = (Get-Item $FsBinPath).Length
if ($fsActualSize -ne $EXPECTED_FS_BYTES) {
    throw "SAFETY ABORT: littlefs.bin size is $fsActualSize bytes, expected strictly $EXPECTED_FS_BYTES bytes (960KB)! Refusing to upload."
}
Write-Host "  [OK] littlefs.bin verified: $fsActualSize bytes." -ForegroundColor Green

Write-Host "`n[3/3] Uploading to ESP32 (hydromonitor.local)..."
curl.exe --max-time 25 -F "update=@$FsBinPath" "http://hydromonitor.local/api/flash_fs"

Write-Host "`n=== Update Complete! ESP32 is rebooting... ===" -ForegroundColor Green
