# Kalaa (كلأ) — Living Company Master Execution Roadmap

**Purpose:** Shared execution plan for the Chief of Staff and all 7 departments. Every time **Run Standup** is triggered in Kalaa CEO HQ, agents read this plan + the SQLite `backlog` (`manage_backlog`), execute the highest-priority unblocked **`[AUTO]`** tasks, mark them `done`, and surface **`[CEO]`** gates only when physical action or spending is required.

**Locked Commercial Baseline (`dec-006-p4c`):**
- **Kalaa Box** *(controller only)*: **`1,500 SAR`** direct (`1,699 SAR` partner) · Parts Cost `~958–1,005 SAR`
- **Kalaa Full Kit** *(box + grow structure + lights)*: **`2,490 SAR`** · Parts Cost `~1,525–1,715 SAR`
- **Kalaa Business** *(commercial café/office/school)*: **`3,900 SAR`** (+ `450 SAR/mo` Ex-VAT)
- **Optional Refills:** **`0 SAR/mo`** (BYO) · **`29 SAR/mo`** (Nutrients Only) · **`49 SAR/mo`** (Nutrients + Pods)

---

## Phase 1 — Ship Customer #1 (`Kalaa Box — 1,500 SAR`)

### `[AUTO]` Unblocked Digital Work (Agents Execute Automatically)
1. **Sync Public Website (`docs/index.html`):** Update prices (`1,500 / 2,490 / 3,900 SAR` + optional `0 / 29 / 49 SAR/mo`), replace any old abbreviations, and remove unverified claims (`IP65`, `2 weeks zero-touch`). *(Dept: `growth_sales`)*
2. **Printable Customer Quickstart Card (`docs/kalaa_quickstart_card.html`):** 1-page bilingual AR/EN box insert (`Kalaa-Setup / kalaa1234`, RO water rule, probe care, WhatsApp `+966 50 778 9789`). *(Dept: `growth_sales`)*
3. **5-Minute Customer Onboarding Video Script (`docs/kalaa_onboarding_video_script.md`):** Simple Arabic walkthrough for unboxing, Wi-Fi pairing, and first fill so support calls stay near zero. *(Dept: `growth_sales`)*
4. **Local Backend & Firmware Verification Pass:** Verify firmware `v2.1.2` compile + `983,040 B` LittleFS build + FastAPI automated test suite locally so Customer #1 gets the latest P0 fixes. *(Dept: `hardware_firmware` / `fleet_ops`)*

### `[CEO]` Physical & Spending Gates (Only CEO Can Unblock)
- **Riyadh Shopping & Bench Check** ([kalaa_ceo_physical_checklist.md](file:///d:/Github/Hydromonitor/docs/kalaa_ceo_physical_checklist.md)): `130–160 SAR` core run, wire NC float on `DCR1`, verify Pump #3 acid-safe tube & `32 SAR` SASO brick.
- **Enclosure Print & 48h Wet Test:** Print Monolith v6.1 on Bambu Lab A1 + run 48-hour wet QA soak.
- **Server Host Choice (`dec-003`):** Confirm whether `kalaa.sa` is a Linux VPS (Docker) or shared hosting (Local Desk PC + free Cloudflare Tunnel).

---

## Phase 2 — Sell Remaining Batch 1 (`Units #2–#5`) & Fund Batch 2 (`7,569+ SAR`)

### `[AUTO]` Unblocked Digital Work
5. **Kalaa Business (`3,900 SAR`) 1-Page Café & School Pitch Deck (`docs/kalaa_business_pitch.html`):** Clean AR/EN visual one-pager ready for the 15 Riyadh cafés & 6 schools already found by Market Scout. *(Dept: `growth_sales`)*
6. **Batch 1 Cash-Bridge & Profit Tracker (`docs/kalaa_batch1_pnl_tracker.csv`):** Live unit-by-unit tracker monitoring revenue, parts cost, profit, and cash accumulated toward the `7,569 SAR` Batch 2 board order. *(Dept: `supply_chain_finance`)*
7. **TST Metals Ready-to-Send RFQ Email Draft (`docs/kalaa_tst_metals_rfq_email.md`):** Bilingual email + parts table referencing all 5 verified `.dxf` files in `hardware/enclosure/tst_metals/` (ready to send once `dec-008-4wt` is approved). *(Dept: `supply_chain_finance`)*
8. **Wave 2 KSA Lead Hunt:** Expand verified Riyadh/Jeddah/Dammam leads (cafés, Haraj retrofit sellers, hydroponic influencers) in `docs/kalaa_ksa_social_leads.md`. *(Dept: `market_scout`)*

### `[CEO]` External & Cash Gates
- Publish `Kalaa Box` Haraj & WhatsApp launch copy ([kalaa_box_launch_copy.md](file:///d:/Github/Hydromonitor/docs/kalaa_box_launch_copy.md)) once 48h wet test passes.
- Close Units #1–#4 (aim for ≥1 `Kalaa Business` unit to self-fund Batch 2) and lend Unit #5 to Fahad Al-Zayed after Unit #1 passes 14 days smoothly.

---

## Phase 3 — Launch `Kalaa Full Kit` (`2,490 SAR`) & Recurring Refills (`29 / 49 SAR/mo`)

### `[AUTO]` Unblocked Digital Work
9. **Printable Waterproof Bottle Labels (`docs/kalaa_bottle_labels.html`):** A4 sticker sheet (AR/EN) for Part A, Part B, and pH Down (`12.5%` acid safety icon + dosing ratio + QR to `kalaa.sa`). *(Dept: `industrial_design` / `agronomy_chemistry`)*
10. **Monthly Refill Fulfillment SOP (`docs/kalaa_refill_fulfillment_sop.md`):** Exact mixing, bottling, CRC capping, Riyadh courier handoff, and `/admin` refill reminder workflow. *(Dept: `agronomy_chemistry`)*

### `[CEO]` Physical & Spending Gates
- Approve `dec-008-4wt` (Rolling Rack vs. Vertical Tower vs. Dual-Line Pilot) and authorize 1 TST Metals prototype.
- Buy `~850 SAR` Riyadh raw salts before turning on paid `29 / 49 SAR/mo` subscriptions.

---

## Phase 4 — Scale to Batch 2 (`50–100 Units`, `< 500 SAR` Controller Parts Cost)

### `[AUTO]` Unblocked Digital Work
11. **Batch 2 Rev 2 Board & OEM RFQ Packet (`docs/kalaa_batch2_rfq_packet.md`):** JLCPCB Basic Parts BOM audit (`< 110 SAR` landed @ Qty 100) + ready-to-send quotes for Boqu/Yinmik probes, Kamoer PharMed BPT pumps, and Fuhua/Mean Well IECEE CB power bricks. *(Dept: `hardware_firmware` / `supply_chain_finance`)*
12. **Saudi Compliance Preparation Pack (`docs/kalaa_ksa_compliance_checklist.md`):** Exact document checklist for CST Type Approval (`ESP32-S3-WROOM-1`), SASO IECEE Recognition, and SABER PCoC/SCoC. *(Dept: `supply_chain_finance`)*

### `[CEO]` Scaling Gate
- Authorize 5-board Rev 2 EVT prototype order once ≥3 Batch 1 units run cleanly for 30 days in customer homes.
