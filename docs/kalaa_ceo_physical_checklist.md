# Kalaa (كلأ) — 1-Page CEO Riyadh Shopping & Bench Gate Checklist

**Goal:** Unblock all **4 physical launch gates** for **Kalaa Box** (`1,500 SAR`) in **45 minutes in Riyadh + 15 minutes at the bench**.  
**Total Cash Needed:** **`130–160 SAR` core** (`295 SAR` max with optional tomato bloom + extra LED bar) · **Cloud Host:** **`0 SAR`**.

---

## 1. 45-Minute Riyadh Shopping Run (Gate 1 — Nutrients, Calibration & Spares)

| # | Item | Exact Qty | Store / Area in Riyadh | Est. SAR | Done |
| :-: | :--- | :--- | :--- | :---: | :-: |
| 1 | **Nabtah A (Red) + Nabtah Green B1 (Leafy)** — 2-part clear mineral liquid *(skip `Nabtah Home`, 4 L jugs & `pH Up`)* | `1 L + 1 L` | **Nabtah** *(same order / pickup)* | **80** | [ ] |
| 2 | **Pre-Diluted `10–15%` Phosphoric Acid (`H₃PO₄`) pH Down** — child-safe cap *(NO citric acid, NO `75–85%` raw acid)* | `1 × 250 mL` | **Taj Agri (`tajagri.sa`)** or **Al-Aziziyah / Salam St** | **30** | [ ] |
| 3 | **Liquid Calibration Sachets** — `pH 7.00`, `pH 4.01`, `EC 1.413 mS/cm` (`20 mL` foil liquid only; *NO dry powder*) | `2 sets` *(6 pcs)* | **Taj Agri** or **Al-Aziziyah / Salam St** *(or Noon)* | **20** | [ ] |
| 4 | **NC Polypropylene Float Switch** — *skip if already inside your `239 SAR` sensor box* (Normally-Closed when submerged) | `1 pc` *(or 5)* | **MechaStore KSA** *(or Al-Malaz electronics)* | **15** | [ ] |
| 5 | **Low-TDS / RO Water** — `EC < 0.25 mS/cm` *(skip if using home RO tap; stops live `EC 3.50 / pH 8.25` tap burn)* | `2 × 5-gal` | Any Riyadh grocery / home RO tap | **15** | [ ] |
| — | **CORE RUN TOTAL** *(Unblocks calibration, trial reset & 48h wet test today)* | — | *Only **`130 SAR`** if float & RO water already on hand* | **160** | — |
| 6 | *Optional:* **Nabtah Pink B2 (Fruiting)** — hold unopened until tomato blooms in a separate tank | `1 L` | **Nabtah** *(bundle with Row 1 to save delivery)* | **+40** | [ ] |
| 7 | *Optional:* **`4000K` IP65 LED Grow Bar** — *existing `MDA-2835` works flat at `25–30 cm`; buy only to light full/lower tier* | `1 bar` *(60–100 cm)* | **Al-Malaz / Al-Batha Lighting Souq** *(Omar bin Al-Khattab St)* | **+95** | [ ] |
| — | **FULL TRIP TOTAL** *(All Core + Optional Items)* | — | *Batch 1 bridge only — buy `~850 SAR` raw salts before paid `49 SAR/mo` club* | **295 SAR** | — |

---

## 2. 15-Minute Bench Hardware Check (Gate 2 — 4 Mandatory Pre-Ship Checks)

- [ ] **1. Wire NC Float Switch (`DCR1`) & Temp Probes (`DCR0` / `GPIO 17`):** Live board currently reads `279.5 kΩ` open on `DCR1` and `0 °C`. Wire NC float (`< 500 Ω` submerged) **before** flashing `v2.2.0` so dry-run protection does not lock out pumps. *(Confirm main pump draws `≤ 0.5 A` or uses an external relay.)*
- [ ] **2. Verify Pump #3 (`pH Down`) Acid-Safe Tubing:** Visually inspect all 5 Batch 1 units — Pump #3 **must** have **opaque beige/cream PharMed BPT or Santoprene tubing** *(never translucent silicone, which splits in 3–6 weeks under phosphoric acid)*.
- [ ] **3. Verify `32 SAR` Power Brick Safety Mark:** Check all 5 Batch 1 `12 V 5 A` bricks for a genuine **SASO / IECEE CB (`IEC 62368-1`)** mark + fused UK Type-G Saudi cord (`BS 1363`, `230 V / 60 Hz`) before any customer handover.
- [ ] **4. Ready & Start 48-Hour Wet Test:** Flush trial tank with **RO water** (`EC < 0.25`), lower pipe drain so only `2–5 mm` wets cup bottoms, hang existing `MDA-2835` grow light **flat at `25–30 cm`** (`14–16 h/day`), calibrate `pH 7.00 / 4.01` & `EC 1.413`, flash **`v2.2.0`** (`Herbs Mix` preset + `1 L` bottle size), and start the **48-hour leak & dosing soak** *(can start on plain RO water immediately)*.

---

## 3. 3-Minute Receipts & Bambu Lab A1 Print Check (Gate 3 — Parts Cost & Enclosure)

- [ ] **Verify 3 Batch 1 Receipts** *(locks final **Kalaa Box** `1,500 SAR` & **Kalaa Full Kit** `2,490 SAR` Profit)*:
  - `239 SAR` sensor receipt includes `AM2301` (`~20 SAR`) + NC float (`~14 SAR`)? `[ ] Yes` / `[ ] No (+34 SAR)`
  - `[ ______ SAR ]` 3× dosing pumps + main pump + PharMed tubing *(est. `~181–210 SAR/unit`)*
  - `[ ______ SAR ]` Filament + magnets + bolts *(est. `~50–80 SAR/unit`)* · `[ ______ SAR ]` Rack/NFT/tank/LEDs *(TST Metals target `≤ 520–710 SAR/unit`)*
- [ ] **Start Bambu Lab A1 Print (`278.68 g`, `12h 01m`):** Wash Textured PEI plate with dish soap, load **Bambu Lab PLA Marble** (`0.4 mm` nozzle), open [`Kalaa_Monolith_v6_PLA_Marble_Under300g_A1.3mf`](file:///d:/Github/Hydromonitor/hardware/enclosure/batch1_monolith/Kalaa_Monolith_v6_PLA_Marble_Under300g_A1.3mf), and print **Plates 1 → 3** one at a time. *(Fit-check mockup only — print customer **Kalaa Box** units in **Matte White PETG or ASA**.)*

---

## 4. 1-Line Cloud Host Check (Gate 4 — `api.kalaa.sa` at `0 SAR`)

- [ ] **Confirm `kalaa.sa` Host Type (`ssh user@kalaa.sa` + `docker --version`):** **Linux VPS (SSH + Docker works)** → add DNS `A` record `api.kalaa.sa` (DNS Only) & run `docker compose up -d --build` in `software/backend/` **OR** **Shared Hosting (cPanel only)** → run `software/backend/` on your **Local Desk PC + free Cloudflare Tunnel (`cloudflared`)** mapped to `api.kalaa.sa`. *(ESP32 local dosing keeps running even if the cloud server is offline.)*
