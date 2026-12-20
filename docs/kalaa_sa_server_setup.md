# Kalaa (`كلأ`) — Deploying `api.kalaa.sa` Remote OTA & Fleet Cloud Server

**Target Time:** ~15 minutes on a fresh Ubuntu VPS (`1 vCPU / 512 MB–1 GB RAM`)  
**Stack:** FastAPI Fleet Hub (`software/backend`) + SQLite (`/data/kalaa.db`) + Caddy (automatic Let's Encrypt HTTPS) + GitHub OTA Fallback

---

## How Remote Updates Work Across Customer Wi-Fi Networks

Customer Kalaa units sit behind different home and café routers (private NATs). You **never** need VPNs, port forwarding, or customer router access—every unit uses an **outbound-only pull model** over HTTPS:

```mermaid
flowchart LR
    ESP["Kalaa ESP32<br/>(Customer Wi-Fi)"] -->|"1. Every 5 min (HTTPS GET)<br/>/api/v1/ota/manifest.json?device_id=..."| API["https://api.kalaa.sa<br/>(Caddy + FastAPI Hub)"]
    ESP -->|"2. Telemetry & Alerts (POST)<br/>X-Device-Key auth"| API
    ESP -.->|"3. Automatic Fallback<br/>(if api.kalaa.sa unreachable)"| GH["GitHub Raw OTA<br/>docs/ota/manifest.json"]
    FOUNDER["Founder Laptop / Browser"] -->|"publish_release.ps1<br/>or /admin Web Upload"| API
```

1. **5-Minute Manifest Poll:** Every 5 minutes (or immediately on `POST /api/cloud/sync`), each ESP32 sends an outbound HTTPS `GET` to:
   `https://api.kalaa.sa/api/v1/ota/manifest.json?device_id=<device_id>`
2. **Staged Canary Targeting:** Because `device_id` is passed in the query string, `api.kalaa.sa` can serve a new release exclusively to your bench board (`kalaa-unit-01`) before rolling it out to all customer units.
3. **Pump Safety & Semver Guard:** The ESP32 refuses to update while any dosing pump is active (`isAnyDosing()`) and uses upgrade-only semver comparison (`isNewerVersion`) so dev builds are never accidentally downgraded. When a newer `fs_version` or `fw_version` is detected, it flashes `littlefs.bin` (strictly `983,040` bytes / `960 KB`) and/or `firmware.bin` (`<= 1,572,864` bytes / `1.5 MB`) over HTTPS and reboots cleanly.
4. **Zero-Stranding GitHub Fallback:** If `api.kalaa.sa` is down, unconfigured, or returns an error, the firmware automatically falls back to `https://raw.githubusercontent.com/baaboud55/Hydroponics_monitor/main/docs/ota/manifest.json` (and LittleFS auto-recovery) so no customer unit is ever stranded.

---

## Step 1 — DNS Setup for `kalaa.sa` (2 Minutes)

In your domain registrar or Cloudflare DNS panel for `kalaa.sa`, add:

| Type | Name / Host | Target / Value | Proxy / TTL | Purpose |
| :--- | :--- | :--- | :--- | :--- |
| **`A`** | **`api`** (`api.kalaa.sa`) | `<YOUR_SERVER_IP>` | **DNS Only (Gray Cloud)** · `300s` | Primary Fleet API, `/admin`, Telemetry & OTA server |
| `A` *(optional)* | `@` (`kalaa.sa`) | `185.199.108.153` *(x4 GitHub Pages IPs)* or `<YOUR_SERVER_IP>` | Auto | Marketing landing page / brochure |
| `CNAME` *(optional)* | `www` (`www.kalaa.sa`) | `baaboud55.github.io` *(or `kalaa.sa`)* | Auto | `www` redirect |

> [!IMPORTANT]
> Keep `api.kalaa.sa` on **DNS Only** (not orange-cloud proxied) during initial setup and open ports **`80/tcp`** and **`443/tcp`** on your VPS firewall so Caddy can issue and renew Let's Encrypt TLS certificates automatically.

Verify DNS from your laptop or VPS before starting Docker:

```powershell
nslookup api.kalaa.sa
```

---

## Step 2 — 3-Minute Server Launch with Docker + Automatic SSL

SSH into your Ubuntu server (`ssh root@<YOUR_SERVER_IP>`), install Docker if not present, and launch the stack (`Caddyfile` + `docker-compose.yml` inside `software/backend/`):

```bash
# 1. Open HTTP/HTTPS firewall ports
sudo ufw allow 80,443/tcp

# 2. Clone repository and enter backend directory
git clone https://github.com/baaboud55/Hydroponics_monitor.git
cd Hydroponics_monitor/software/backend

# 3. Create .env from template
cp .env.example .env

# 4. Generate a strong ADMIN_API_KEY (copy the output)
python3 -c "import secrets; print(secrets.token_urlsafe(32))"
```

Edit `.env` (`nano .env`) and set these required production values:

```env
ADMIN_API_KEY=<PASTE_YOUR_GENERATED_SECRET>
PUBLIC_BASE_URL=https://api.kalaa.sa
DATABASE_PATH=/data/kalaa.db

# Optional (recommended for instant Riyadh ops alerts)
TELEGRAM_BOT_TOKEN=<YOUR_BOT_TOKEN>
TELEGRAM_CHAT_ID=<YOUR_CHAT_ID>

SIMULATION_ENABLED=false
LOG_LEVEL=INFO
```

Start the backend + Caddy reverse proxy in detached mode:

```bash
docker compose up -d --build
```

Verify TLS + API health in 10 seconds:

```bash
docker compose ps
curl https://api.kalaa.sa/health
curl https://api.kalaa.sa/api/v1/ota/manifest.json
```

Expected `/health` output:
`{"status":"ok","service":"kalaa-cloud-fleet-hub","mqtt_enabled":false}`

---

## Step 3 — Provisioning Each Customer Unit Before Delivery

Perform this once per unit on your Riyadh QA bench while the ESP32 is connected to your local Wi-Fi (`http://hydromonitor.local` or its DHCP IP):

1. Open **`https://api.kalaa.sa/admin`** in your browser and unlock with your `ADMIN_API_KEY`.
2. Click **"+ Provision New Unit"**.
3. Fill in the unit details:
   - **Device ID:** e.g. `kalaa-unit-01` (`2–64` chars: letters, digits, `. _ -`)
   - **Customer Name:** e.g. `Sarah Al-Qahtani — Al-Olaya`
   - **Subscription Tier:** `Home — 169 SAR/mo`, `Business — 450 SAR/mo`, or `Pilot — 169 SAR/mo`
   - **Next Refill Date** & optional alert thresholds (`pH 5.5–6.5`, `EC 1.0–2.4`)
4. Click **"Register & Generate Key"**. Confirm **Cloud Hub URL for ESP32** is `https://api.kalaa.sa`.
5. Copy the auto-generated **PowerShell** (or **curl**) one-liner from the modal and run it on your bench laptop. It writes `cloud_url`, `device_id`, and the one-time `device_key` (`kalaa_...`) permanently into the ESP32's NVS flash via `POST /api/cloud/config`:

```powershell
# Example PowerShell one-liner generated by /admin
Invoke-RestMethod -Method Post -Uri "http://hydromonitor.local/api/cloud/config" `
  -ContentType "application/json" `
  -Body '{"cloud_url":"https://api.kalaa.sa","device_id":"kalaa-unit-01","device_key":"kalaa_<ONE_TIME_KEY>"}'
```

6. Force an immediate cloud check-in and confirm the unit flips from **Never Seen** to **Online** in `https://api.kalaa.sa/admin`:

```powershell
Invoke-RestMethod -Method Post -Uri "http://hydromonitor.local/api/cloud/sync"
```

7. **Before Boxing for Customer:** Click **Reset WiFi** in the local dashboard (`POST /api/system/reset_wifi`) so the customer can join `HydroMisc-Setup` and enter their own Wi-Fi.
   > **Note:** **Reset WiFi** erases *only* Wi-Fi credentials—`cloud_url`, `device_id`, `device_key`, and all probe/pump calibrations remain safely stored in NVS. Do **not** run **Factory Reset** unless you intend to re-provision and re-calibrate.

---

## Step 4 — Pushing Remote Updates to All Customers (Two Ways)

### Way A — One-Command CLI (`publish_release.ps1`) *(Recommended)*

`publish_release.ps1` bumps the semver version, builds the React frontend + `littlefs.bin` (enforcing the exact `983,040`-byte `0xF0000` partition guard), compiles `firmware.bin` (`<= 1,572,864` bytes), flashes any local bench board on `hydromonitor.local`, uploads to `https://api.kalaa.sa`, and pushes the GitHub fallback copy.

**1. Safe Canary Release (Bench / Unit #1 Only):**

```powershell
.\publish_release.ps1 -KalaaSaUrl https://api.kalaa.sa -AdminKey "<YOUR_ADMIN_KEY>" -TargetDeviceId kalaa-unit-01
```

Wait up to 5 minutes (or trigger `/api/cloud/sync` on `kalaa-unit-01`) and verify the new `FW / UI` version appears in `https://api.kalaa.sa/admin` with healthy readings.

**2. Fleet-Wide Production Rollout (All Customer Units):**

```powershell
.\publish_release.ps1 -KalaaSaUrl https://api.kalaa.sa -AdminKey "<YOUR_ADMIN_KEY>"
```

*(Optional flags: `-SkipFrontend` for firmware-only patches; `-Version 2.1.0` to pin a specific version; or set `$env:KALAA_ADMIN_KEY` once per session to omit `-AdminKey`.)*

### Way B — Web Browser Upload (`/admin`)

For quick hotfixes without running the PowerShell script:

1. Open **`https://api.kalaa.sa/admin`** and unlock with `ADMIN_API_KEY`.
2. Open the **OTA Release Upload** panel.
3. Enter the new **`fw_version`** and **`fs_version`** (must be strictly higher semver than currently deployed, e.g. `2.0.11`).
4. *(Optional)* Enter a **`Target Device ID`** (e.g. `kalaa-unit-01`) for a Canary test; leave blank to push to all units.
5. Select **`firmware.bin`** (from `firmware/.pio/build/esp32dev/firmware.bin`) and **`littlefs.bin`** (`983,040` bytes), then click **Upload**.
6. Every online customer unit picks up the update automatically within **5 minutes**.

---

## Quick Troubleshooting

| Symptom | Fix |
| :--- | :--- |
| **`401 Unauthorized` on `/admin` or CLI upload** | Confirm `ADMIN_API_KEY` in `software/backend/.env` matches the key you entered, then run `docker compose restart`. |
| **SSL certificate not issuing on `api.kalaa.sa`** | Check `nslookup api.kalaa.sa` resolves to `<YOUR_SERVER_IP>`, Cloudflare proxy is **DNS Only**, and ports `80`/`443` are open (`ufw status`). |
| **`littlefs.bin` rejected (`!= 983040` bytes)** | Never upload an unpadded UI bundle—always build via `python -m platformio run --target buildfs` (`publish_release.ps1` verifies `983,040` bytes automatically). |
| **Unit stays `Never Seen` after provisioning** | Ensure `cloud_url` has no trailing slash (`https://api.kalaa.sa`), confirm `2.4 GHz` Wi-Fi internet access, and run `POST http://hydromonitor.local/api/cloud/sync`. |
