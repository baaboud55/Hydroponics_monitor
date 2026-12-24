# Kalaa (كلأ) — 4-Department Parallel Sprint Completion Log

*Full details archived from Chief of Staff & all 4 parallel workstreams (0 SAR spent, nothing flashed/deployed yet, zero external messages sent).*

## 1. Completed Across 4 Departments in Parallel
- **Hardware & Firmware:** Fixed all 4 P0 bugs in code — Wi-Fi no longer hangs after power outages, float switch is now fail-safe when unplugged, pumps won't dose while water is stagnant or bottles are empty, and daily dose limits survive reboots. Fixed UI labels (`Kalaa-Setup` / `kalaa1234`, `Batch 1 Non-Isolated`, `OK / LOW`). Compiles clean (`81.8%` flash; `332/332` AR/EN keys match).
- **Cloud Fleet & Ops:** Removed oversized `littlefs.bin` (`1.44 MB` → exact `983 KB`) and cleared stale `OTA_FW_VERSION` overrides. Added per-customer Arabic/English Telegram alerts plus heat (`24°C` warn / `26°C` crit), broken temp-probe, and low/empty bottle alerts (`13/13` tests passing).
- **Growth, Brand & Docs:** Updated all 7 core docs (brochure, Pilot Agreement, GTM kit, Quickstart/BOM, Print Guide, QA Protocol, Server Setup) — clearly separated **Box Only (`1,499 SAR`)** vs **Full Kit (`2,290 SAR`)**, added Bluelab/Growee & DIY comparisons, removed `"IP65"` / `"2 weeks zero-touch"` overclaims, and aligned `Kalaa-Setup / kalaa1234`.
- **Market & Lead Scout:** Saved read-only Wave 1 shortlist of **10 verified targets** (`docs/kalaa_ksa_leads_wave1_shortlist.md`, zero DMs sent). Top 3 ready once QA passes: **Modern Agri Tecs** (Riyadh Haraj partner), **`abdullahdahham`** (Riyadh `2,900 SAR` RDWC seller), and **Fahad Al-Zayed** (hold Unit #5 loaner until Unit #1 passes Day 14). Corrected Report #1: `masartech.com.sa` is ERP/training (not hydro); `tajagri.sa` is a real KSA hydro retailer.

## 2. Plain-English Explanation of Hybrid `kalaa.sa` + Local Desk PC (`dec-003`)
- Live customer server runs on your existing `kalaa.sa` host (`api.kalaa.sa`) for alerts and OTA updates; your local desk PC runs a private copy solely to test updates on your bench unit first.
- Every Kalaa box runs dosing and safety controls 100% locally (with GitHub OTA fallback) — customers' plants stay completely safe even if `api.kalaa.sa` or your desk PC goes down.

## 3. Next Bench Steps Before Shipping Unit #1
1. Finish Unit #1 enclosure print, confirm Pump #3 uses acid-safe tubing (`PharMed BPT`/`Santoprene`), and verify whether `AM2301`/float (`~34 SAR`) are inside the `239 SAR` sensor receipt.
2. Rebuild today's fixed firmware/UI into `firmware/data` & `docs/ota/`, flash Unit #1, verify float unplug = `0`, and run the **48-hour bench soak**.
3. Run optional live Browser outreach sweep on X/TikTok/YouTube/Haraj only after QA passes.

## 4. Open CEO Yes/No Items
- **`dec-005-mcr`:** Pick Option 1–4.
- **`dec-003`:** Confirm whether existing `kalaa.sa` host is a Linux VPS (Docker) or shared hosting (use local PC + free Cloudflare Tunnel).
- **3 small cleanups:** (a) B2B monthly service cost (`130` vs `195 SAR/mo`); (b) Business `3,900 SAR` Month 1 free or billed at handover; (c) OK to update public `docs/index.html` to match the new brochure.
