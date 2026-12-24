# Kalaa (كلأ) — End-to-End Procurement, Supply Chain & Sourcing Playbook (KSA & Global)
**دليل المشتريات وسلاسل الإمداد والتوريد المحلي والعالمي — كلأ (الدفعة الأولى 5–20 وحدة والدفعة الثانية 50–100 وحدة)**

> [!IMPORTANT]
> **Procurement Mandate & Financial Baseline:**
> - **Reference Exchange Rate:** `1.00 USD = 3.75 SAR` (pegged).
> - **Batch 1 (`5 units` — Exact Verified Founder Receipts):**
>   - **Hydromisc PCBA (`5 units`):** `1,635 SAR` (`327.00 SAR/unit`) + **Customs & VAT:** `544 SAR` (`108.80 SAR/unit`) = **`2,179 SAR` total (`435.80 SAR/unit` landed)**.
>   - **Sensors per Unit (pH + EC + Temp):** **`239.00 SAR/unit`** (`1,195 SAR` for 5).
>   - **Power Supply per Unit:** **`32.00 SAR/unit`** (`160 SAR` for 5).
>   - **Subtotal Verified Core Electronics + Sensors + PSU:** **`706.80 SAR/unit`** (`3,534 SAR` for all 5 units — **`-118.20 SAR/unit` lower** than initial estimate!).
>   - Adding 3× dosing pumps (`~145 SAR`), main pump (`~36 SAR`), Monolith v6.1 PETG/ABS enclosure (`~50 SAR`), and calibration sachets (`~6 SAR`) brings **Batch 1 Controller Core COGS to `~944 SAR/unit`** (vs `1,095 SAR` old estimate).
> - **Batch 2 (`50–100 units` — High-Margin Scale):** Transitions to **Kalaa Rev 2 Turnkey PCBA** via JLCPCB + LCSC (**`< 110 SAR/unit` landed at Qty 100**; **`~128 SAR/unit` landed at Qty 50**), Shenzhen OEM double-junction sensors, Kamoer/JiHPump dosing heads, and bulk Saudi agricultural/packaging inputs.
> - **Tax Note:** All unit costs below are shown **Ex-VAT (CIF + 5% Duty where applicable)** for true COGS comparison (since 15% KSA VAT is recoverable once VAT-registered); Section 6 details exact **cash-at-customs (Duty + 15% VAT + courier brokerage)** budgeting.

---

## 1. PCB & PCBA Manufacturing Strategy (Cutting 460 SAR → < 110 SAR)

### 1.1 Turnkey SMT Vendor Comparison for Saudi Arabia

| Evaluation Factor | **JLCPCB + LCSC** *(Recommended Primary)* | **PCBWay** *(Backup / Complex Box-Build)* | **NextPCB (HQOnline)** *(Secondary Quote)* |
| :--- | :--- | :--- | :--- |
| **4-Layer FR4 + SMT Pricing (Qty 50–100)** | **Lowest (-25% to -35%)**; unbeatable Basic Parts library | Higher SMT setup fees (`$30+` base + per-line fees) | Competitive at Qty 100+, slightly higher at Qty 5–20 |
| **Component Sourcing** | Native **LCSC** integration (live stock, instant BOM match) | Consigned or DigiKey/Mouser/local sourcing (slower quoting) | HQOnline integration (smaller catalog than LCSC) |
| **Turnaround (Fab + SMT)** | **4–6 business days** (Standard 4-layer Economic/Standard) | **7–10 business days** (manual BOM review delays) | **6–9 business days** |
| **Shipping to Riyadh / Jeddah** | **DHL Express** (4–6 days) or **Aramex/SF** (6–8 days) | DHL Express / FedEx (4–6 days) | DHL Express / Aramex (5–7 days) |
| **Total Door-to-Door Lead Time** | **9–12 calendar days** | **12–17 calendar days** | **12–16 calendar days** |
| **Best Use Case for Kalaa** | **Batch 2 Rev 2 PCBA (Qty 50–100)** & rapid prototypes | Custom CNC aluminum faceplates + IP65 box-build quotes | Price-check leverage on Qty 100+ production runs |

---

### 1.2 Concrete Cost-Down Tactics (How We Hit `< 110 SAR`)

1. **Enforce 90%+ JLCPCB "Basic Parts" Library (Zero Feeder Fees):**
   - JLCPCB charges **$3.00 USD (`11.25 SAR`) per unique Extended Part** for reel loading on every SMT run. On a 45-line BOM, careless part selection adds `~$90–$120` in feeder fees alone!
   - **Rule for KiCad BOM:** Use **JLCPCB Basic Parts** for 100% of resistors (`0603`), capacitors (`0603`/`0805`), `SS34`/`SS54` Schottky diodes, `AO3400A` MOSFETs, `AMS1117-3.3`, `USBLC6-2SC6`, `74AHCT125`, `100 nF`/`22 µF` MLCCs, and status LEDs. Reserve **Extended Parts** strictly for critical AFE/MCU silicon (`ESP32-S3-WROOM-1-N16R8`, `ADS1115IDGSR`, `ISO1540DR`, `B0505S-1WR3`, `LMC6482`, `TPS54302`).
2. **Pre-Buy Key Silicon on LCSC & Lock Stock (Global Consignment / JLC Parts Library):**
   - Directly verify stock & price tiers on **LCSC.com** (and pre-reserve into your JLCPCB Private Parts Library if stock dips below 500 pcs) for:
     - **`ESP32-S3-WROOM-1-N16R8`** (Espressif Systems, LCSC `C2913202`): ~$3.40–$3.80 at Qty 50–100 (**12.75–14.25 SAR**). *Fallback if OOS:* `ESP32-S3-WROOM-1-N8R8` or `N8`.
     - **`ADS1115IDGSR`** (Texas Instruments, VSSOP-10, LCSC `C37593`): ~$1.60–$2.10 at Qty 50–100 (**6.00–7.88 SAR**). *Cheap Trap Warning:* Never substitute unbranded cloned `ADS1115` chips from Taobao/AliExpress (`$0.50`)—many are remarked `ADS1015` 12-bit chips! Buy **TI authentic** from LCSC only.
     - **`ISO1540DR`** (TI Bidirectional I2C Isolator, SOIC-8, LCSC `C181629`): ~$1.45–$1.85 (**5.44–6.94 SAR**). *Alternative:* **`ADuM1250ARZ`** (Analog Devices) or **`CA-IS3020S`** (Chipanalog, LCSC `C428749`, pin-compatible ~50% cheaper at ~$0.75 if validated on Batch 2 EVT).
     - **`B0505S-1WR3`** (MORNSUN 5V-to-5V 1.5kV Isolated DC-DC, LCSC `C141428` / `C382829`): ~$0.95–$1.20 (**3.56–4.50 SAR**).
3. **V-Cut Panelization (`2×2` or `2×3` Panel with Mouse-Bites / Breakaway Rails):**
   - Board size is `100 × 85 mm` (`< 100 × 100 mm` sweet spot). Panelizing `2×2` (`200 × 170 mm` + 5 mm tooling rails with fiducials) reduces JLCPCB stencil/handling overhead per PCB and cuts **pick-and-place + depaneling time** for your Riyadh assembly bench.
   - *Tip:* Use **V-score** along straight edges and **tab-routing (mouse-bites)** only if BNC/USB-C connectors overhang the PCB edge.
4. **Through-Hole Consolidation (Cut Hand-Soldering Labor):**
   - Use **SMD versions** of BNC edge/vertical connectors (if available with mechanical anchor legs) or **JLCPCB Economic PCBA + Wave/Selective Soldering**—otherwise keep only the 2× BNC jacks + 2× 5A screw/pluggable headers as through-hole and solder on a 15-second Riyadh jig.
5. **Lead-Free HASL vs. ENIG:**
   - **Batch 2 Target:** Choose **Lead-Free HASL (RoHS)** (`$0` adder vs `+$15–$25` for ENIG) for 100-unit cost savings **unless** fine-pitch `0.5 mm` QFN/VSSOP (`ADS1115IDGSR` is `0.5 mm` pitch) shows bridging in EVT—if so, spend the `~0.75 SAR/board` for **ENIG** (gold pads) to guarantee >99.5% AOI yield and superior pH guard-ring insulation resistance.

---

### 1.3 PCBA Price Curve in SAR: Qty 5 vs. Qty 50 vs. Qty 100
*(Aligned with [`kalaa_rev2_hardware_spec.md`](file:///d:/Github/Hydromonitor/docs/kalaa_rev2_hardware_spec.md#L103-L118); `1 USD = 3.75 SAR`, 4-layer `100×85 mm` Lead-Free HASL/ENIG, JLCPCB Standard Turnkey SMT)*

| Cost Line Item | **Qty 5 (EVT Prototype)** | **Qty 50 (Batch 2A)** | **Qty 100 (Batch 2B Target)** | Notes |
| :--- | :---: | :---: | :---: | :--- |
| **4-Layer Bare PCB (`100×85 mm`)** | 33.75 SAR (`$9.00`) | 9.75 SAR (`$2.60`) | **7.88 SAR (`$2.10`)** | 4-layer setup fee amortizes sharply at Qty 50+ |
| **MCU (`ESP32-S3-WROOM-1-N16R8`)** | 16.50 SAR (`$4.40`) | 14.25 SAR (`$3.80`) | **13.50 SAR (`$3.60`)** | LCSC direct reel break at Qty 50/100 |
| **Power & 8× Output Stage** | 24.00 SAR (`$6.40`) | 20.63 SAR (`$5.50`) | **19.13 SAR (`$5.10`)** | `TPS54302`, `AP2112K`, `AO3400A`, `AOD4184A`, `SS34/54`, TVS, PTCs |
| **Isolated pH/EC AFE (`ADS1115`, `ISO1540`, `B0505S`, `LMC6482`)** | 31.50 SAR (`$8.40`) | 27.38 SAR (`$7.30`) | **25.50 SAR (`$6.80`)** | Includes `REF3020`, `TS5A3159`, 2× BNC |
| **Connectors & Passives** | 14.25 SAR (`$3.80`) | 11.63 SAR (`$3.10`) | **10.88 SAR (`$2.90`)** | USB-C, JST-XH, keyed headers, buttons |
| **JLCPCB SMT Setup + Stencil + Assembly** | 67.50 SAR (`$18.00`) | 22.50 SAR (`$6.00`) | **16.88 SAR (`$4.50`)** | `$30` stencil + `$8` setup + `$3/ext part` amortizes |
| **EX-FACTORY PCBA TOTAL** | **187.50 SAR (`$50.00`)** | **106.14 SAR (`$28.30`)** | **93.75 SAR (`$25.00`)** | Compare vs Batch 1 Hydromisc: **460.00 SAR** |
| **DHL Freight + 5% Customs Duty Buffer (~15%)** | +38.00 SAR *(flat min)* | +18.00 SAR | **+14.05 SAR** | Air courier scales down per kg at Qty 50–100 |
| **LANDED PCBA COST IN RIYADH (Ex-VAT)** | **225.50 SAR** | **124.14 SAR** | **107.80 SAR (< 110 SAR)** | **Meets `< 110 SAR` target at Qty 100 (-76.6% vs Batch 1)** |

---

## 2. Sensors & Probes Sourcing (Reliable OEMs vs. Cheap Traps)

> [!CAUTION]
> **The `$5` Blue/Clear Single-Junction pH Probe Trap:**
> Never buy `$4–$7` hobbyist single-junction plastic pH probes (e.g., generic `PH-4502C` kit probes with translucent blue/clear tips) for Kalaa units. In continuous 24/7 hydroponic immersion, nutrient salts (`Ca²⁺`, `NO₃⁻`, `K⁺`, `SO₄²⁻`) diffuse backward through the single porous ceramic frit, poisoning the `Ag/AgCl` reference wire and depleting the thin gel electrolyte—causing **irreversible `±0.8–1.5 pH` drift and total probe death within 25–45 days**.

### 2.1 pH Probes (Continuous Immersion Industrial Grade)

| Tier / Batch | Exact Model / OEM | Where to Buy | Unit Price (SAR) | Key Spec & Why It Works |
| :--- | :--- | :--- | :---: | :--- |
| **Batch 1 (Fast Launch, Qty 5–20)** | **DFRobot `SEN0169-V2` (Industrial pH Probe)** or **`SEN0161-V2`** *(probe only or kit)* | **DFRobot Official Store**, **DigiKey / Mouser**, or **Najd Electronics / MechaStore KSA** (if stocked) | **115–165 SAR** (`SEN0169-V2` industrial) / **75–95 SAR** (`SEN0161-V2`) | **Double-junction PTFE annular diaphragm**, `2+ m` shielded BNC cable, `0–60°C`, designed for continuous immersion (`6–12+ months` life) |
| **Batch 1 Benchmark / Lab Reference** | **Atlas Scientific Lab Grade / Consumer pH Probe** *(for Riyadh QA bench + B2B flagship)* | **Atlas Scientific Direct** or **Mouser** | **280–340 SAR** | Used on your Riyadh QA calibration bench alongside Bluelab/Hanna meter |
| **Batch 2 (OEM Scale, Qty 50–100)** | **Custom Double-Junction PTFE Industrial BNC pH Probe** (`PG13.5` or `3/4" NPT` threaded body, `3m` coaxial BNC, **KCl storage cap**) | **Vetted Shenzhen/Shanghai OEMs on Alibaba:**<br>1. **Shanghai Boqu Instrument Co., Ltd.** (`boquinstrument.en.alibaba.com`)<br>2. **Shenzhen Yinmik Electronic Tech** (`yinmik.en.alibaba.com`)<br>3. **Suzhou Holves / Sino-Inst** | **48–68 SAR** (`$12.80–$18.00` FOB @ MOQ 50) | **Mandatory OEM Spec Sheet:** Double-junction `Ag/AgCl` gel reference, annular PTFE liquid junction (anti-clogging), glass bulb resistance `< 250 MΩ`, `RG58` low-noise shielded cable + waterproof BNC boot, `0–60°C` |

### 2.2 EC Probes (K=1.0 Industrial Conductivity)

- **Critical Requirement:** **K = 1.0 cell constant** (ideal for `0.2–5.0 mS/cm` hydroponic nutrient range) with **Graphite** or **316L Stainless / Platinized Titanium** electrodes + **integrated `10 kΩ` NTC thermistor** (or paired external `DS18B20` for ATC).
- **Avoid Cheap Trap:** Unplated brass or cheap nickel-plated two-prong probes (`<$5`) corrode and pit under AC excitation within weeks, shifting the `K` constant by `>20%`.
- **Batch 1 (Qty 5–20):** **DFRobot `DFR0300` (K=1.0 Gravity EC Probe)** or **Yinmik / Boqu `K=1.0` Graphite/316L BNC EC Probe** via AliExpress/Alibaba Express (`75–115 SAR`).
- **Batch 2 (Qty 50–100):** **Shanghai Boqu (`DDG-1.0` / `EC-1.0` series)** or **Shenzhen Yinmik** `K=1.0` Graphite/316L ABS-body BNC probe with `PG13.5` mount + `3m` shielded cable (**`38–55 SAR`** FOB @ MOQ 50).

### 2.3 Calibration Buffer Sachets (Bulk Sourcing)
Aligned with [`kalaa_quickstart_and_refill_bom.md`](file:///d:/Github/Hydromonitor/docs/kalaa_quickstart_and_refill_bom.md#L53) (`11.00 SAR` mini-kit) and [`kalaa_qa_protocol.md`](file:///d:/Github/Hydromonitor/docs/kalaa_qa_protocol.md#L84-L107):
- **Source:** **Shenzhen Yinmik / Biobase / Yieryi** on Alibaba (`20 ml` foil-sealed liquid single-use sachets—**do NOT use dry calibration powders** for customers, as tap water mixing errors ruin accuracy!).
- **Exact Mix:** `pH 7.00` (green), `pH 4.01` (red), `pH 10.01` (blue, for QA bench), and `EC 1.413 mS/cm` (`1413 µS/cm`, 20 ml foil sachets).
- **MOQ Pricing:** Qty 100–500 sachets = **`1.10–1.50 SAR/sachet`** (`$0.30–$0.40`). Also keep **500 ml Hanna Instruments (`HI7004`, `HI7007`, `HI7031`)** bottles on your Riyadh QA bench (available from **Saudi laboratory suppliers in Riyadh/Jeddah** such as **Gulf Bio Analytical / Al-Jeel Medical / Labtech KSA**).

### 2.4 Temperature, Air Humidity & Fail-Safe Water Level Sensors

| Sensor | Exact Spec to Order | Recommended Source | Batch 1 (SAR) | Batch 2 Qty-50 (SAR) | Critical QA / Trap Warning |
| :--- | :--- | :--- | :---: | :---: | :--- |
| **Water Temp (`DS18B20`)** | Genuine Dallas/Analog Devices `DS18B20` in **316L (or sealed 304) stainless sleeve** (`6×50 mm`), **double-walled epoxy + heat-shrink boot**, `2m` PVC/silicone cable, 3-pin keyed pigtail | **LCSC / Mouser** (or Alibaba **Shenzhen E-Design / Songle** verified **authentic Maxim/ADI** chip—request ROM ID `28-xx` test!) | **14–18 SAR** | **8–11 SAR** | **Trap:** `$1` AliExpress probes often use fake `DS18B20` clones that fail parasitic/fast timing or leak water at the crimp after 30 days. Spec **resin-potted + adhesive heat-shrink**! |
| **Air Temp & Humidity (`SHT31` / `DHT21`)** | **Batch 1:** `DHT21 (AM2301)` waterproof housing (3-wire)<br>**Batch 2:** **`SHT31-DIS`** I2C module in sintered PTFE dust/splash filter cap | **LCSC / DFRobot / AliExpress OEM** (`SHT31` I2C probe shell from **Sensirion/OEM Shenzhen** on Alibaba) | **18–24 SAR** (`AM2301`) | **14–19 SAR** (`SHT31` PTFE shell) | `DHT21` drifts at >85% RH; **`SHT31`** with PTFE filter cap holds `±2% RH` accuracy inside humid grow canopies |
| **Water-Level Float Switch** | **Food-grade PP (Polypropylene)** horizontal or vertical float switch, **Normally-Closed (NC) fail-safe** (magnet closes reed when submerged; **opens** when water drops or wire breaks → `waterLevel = 0`) | **Alibaba (`Anhui Qiaoli` / `Dongguan Elecall` PP Liquid Level Switch)** or **MechaStore KSA** | **12–16 SAR** | **6–8.50 SAR** | **Mandatory Polarity:** Wire **NC when float is UP (submerged)** so a chewed/unplugged wire triggers dry-run pump lockout immediately! Never use PVC/metal floats (rust/leaching). |

---

## 3. Pumps, Tubing & Power Supply Sourcing

### 3.1 Peristaltic Dosing Pumps (3× per Unit: Nutrient A, Nutrient B, pH Down)

- **Recommended OEMs (Alibaba / 1688 Direct):**
  1. **Kamoer Fluid Tech (Shanghai) Co., Ltd.** (`kamoer.en.alibaba.com` / `1688.com` official flagship):
     - **Batch 1:** **`Kamoer NKP-DC-S10B`** or **`KCP-DC`** 12V DC brushed motor peristaltic pump (`~35–60 ml/min`, snap-fit head for 10-second tube swaps).
     - **Batch 2 (Qty 50–100):** **`Kamoer NKP-DC-S10B`** (or **`Kamoer EDLP`** / **`KLP`**) with **pre-crimped 2-pin keyed JST-VH / GX12-2 pigtail** and OEM Kalaa sticker.
  2. **Chongqing JiHPump (JiHPump Peristaltic Pump Co., Ltd.):**
     - **Model:** **`JiHPump 102K / 200K / BT100-12V`** planetary-gear 12V DC peristaltic head (`~30–50 ml/min`, very quiet, zero slip).
- **CRITICAL CHEMICAL COMPATIBILITY SPEC (Do Not Skip!):**
  - **Pump #1 (Nutrient A) & Pump #2 (Nutrient B):** **`2.0 × 4.0 mm` (or `2.5 × 4.5 mm`) Platinum-Cured Silicone** tubing (`12–18 months` service life, zero chemical degradation from mineral NPK/Calcium Nitrate).
  - **Pump #3 (pH Down — Phosphoric Acid / Citric Buffer):** **MUST specify `Santoprene` or `Saint-Gobain PharMed BPT` tubing!**
  - *Cheap Trap Warning:* Standard silicone tubing swells, turns sticky/cloudy, and splits lengthwise within **3–6 weeks** when exposed to `10–30%` phosphoric acid pH Down—causing acid leaks onto electronics! Demand **PharMed BPT** or **Santoprene** pre-installed in every Pump #3 head (`+$1.50–$2.50/pump` adder—worth every halala).
- **Pricing:**
  - **Batch 1 (Qty 5–20):** **42–55 SAR/pump** (126–165 SAR per 3-pump set).
  - **Batch 2 (Qty 50–100):** **28–36 SAR/pump** (84–108 SAR per 3-pump set, FOB + freight).

### 3.2 Main Circulation Pump (Quiet 12V BLDC Submersible)

- **Batch 1 Requirement (`Hydromisc` Pump Port #0 `≤ 0.5 A` Safety Rule):**
  - If driving directly from `Hydromisc` Port #0 without an external relay, current **must be `≤ 0.4–0.5 A`** (`≤ 6 W`).
  - **Exact Model:** **`JT-180A` / `DC30A-1230` (`12 V DC`, `0.35 A / 4.2 W`, `240 L/h`, `3 m` max head, `< 35 dBA` ceramic shaft BLDC)** from **Shenzhen Topsflo** / **Jovtop** / **Zhiyisheng** on Alibaba or **MechaStore KSA / AliExpress** (**`28–38 SAR`**).
  - *If taller vertical rack (`> 1.5 m` head) requires higher flow:* Use **`JT-500` / `DC40-1250` (`12 V DC`, `1.0–1.2 A`, `600–800 L/h`, `5 m` head, `42–55 SAR`)** **STRICTLY with an external 12V optocoupled relay module (`5–8 SAR`)** on Batch 1!
- **Batch 2 Requirement (`Kalaa Rev 2` 5A Protected MOSFET Stage):**
  - Upgrade cleanly to **Topsflo `TD5` / `TS5` solar-grade food-safe BLDC** or **Jovtop `DC40-1250` (`12 V DC`, `1.0 A`, `600 L/h`, `5 m` head, food-grade PPS impeller + ceramic shaft)** plugged straight into the Rev 2 `5 A` onboard MOSFET output (**`32–44 SAR`** @ Qty 50–100).
- *Cheap Trap Warning:* Avoid `$3` brushed 12V aquarium pumps or `220V AC` submersible pumps (which violate Kalaa's "zero AC mains in water/enclosure" safety architecture and burn out after 60 days).

### 3.3 External 12V 5A (60W) Power Supply Brick (SASO / IECEE Certified)

- **Architecture Rule:** Never put a bare open-frame `220V AC → 12V DC` PSU inside the Kalaa controller enclosure. Always use a **sealed external `12 V 5 A (60 W)` desktop DC power brick** with **UL + CE + IECEE CB (IEC 62368-1)** + **SASO IECEE** eligibility and a **UK Type-G 3-pin fused Saudi power cord (`BS 1363`, `230V/60Hz`)**.
- **Recommended Models & Sources:**
  - **Gold Standard (Batch 1 & B2B):** **Mean Well `GST60A12-P1J`** (`12 V 5 A 60 W`, Level VI efficiency, global CB/UL/CE/CCC). Source locally in Riyadh/Jeddah via **RS Components Saudi / Mouser / Al-Batha industrial power wholesalers**, or import via LCSC/Alibaba authorized Mean Well distributors (`65–82 SAR` unit + `8–12 SAR` Type-G cord).
  - **Batch 2 Cost-Down Vetted OEM (Qty 50–100):** **Shenzhen Fuhua Electronic (`UE60-120500SPA3`)**, **Honor Electronic**, or **Huntkey `60W 12V 5A`** on Alibaba—**ONLY buy if the factory emails you a valid, verifiable `IECEE CB Certificate` (`IEC 62368-1` with Saudi 230V/60Hz deviations)** (**`34–45 SAR`** landed @ Qty 50–100 including Type-G cord and `5.5×2.1 mm` locking/high-current barrel plug).

---

## 4. Local Saudi Arabia Sourcing (Riyadh / Jeddah / Al-Kharj — Zero Import Delay!)

### 4.1 Hydroponic Fertilizers, Acids & Refill Packaging (Aligns with Monthly Refill BOM)

Target COGS from [`kalaa_quickstart_and_refill_bom.md`](file:///d:/Github/Hydromonitor/docs/kalaa_quickstart_and_refill_bom.md#L47-L68): **`9.00 SAR` per 500 ml Nutrient A/B bottle**, **`9.00 SAR` per 250 ml pH Down bottle**, **`36.00 SAR` per B2B commercial refill (1L A + 1L B + 250ml pH)**. Mixing raw soluble salts in Riyadh slashes liquid COGS by **75%+** vs. importing branded bottled hydroponic nutrients!

| Input Material | Exact Grade & Pack Size | Where to Buy in KSA (Riyadh / Al-Kharj / Jeddah) | Est. Bulk Cost (SAR) | Yield / Allocation |
| :--- | :--- | :--- | :---: | :--- |
| **Nutrient A Base (`Calcium Nitrate` + `Fe-DTPA`)** | **YaraTera Calcinit** (`25 kg` bag, greenhouse grade `15.5-0-0 + 26.5 CaO`) + **Chelated Iron `Fe-DTPA 11%`** (`1 kg` or `5 kg` pack, stable at pH 5.5–6.5) | **Al-Aziziyah Agricultural Market / Salam Street (شارع سلام — الرياض)**, **Al-Kharj Agri Supply Strip**, **Al-Drees Agricultural Co. (الدريس للزراعة)**, **Astra Agri / SADCO** | Calcinit: **110–140 SAR / 25 kg**<br>Fe-DTPA 11%: **95–130 SAR / 1 kg** | Makes **~150–200× 500 ml** Nutrient A concentrate bottles (`~1.20 SAR` chemical cost/bottle!) |
| **Nutrient B Base (`NPK + Micros` + `MKP` + `MgSO4`)** | **YaraTera Kristalon** (or **Haifa Poly-Feed** `18-18-18+TE` / `6-12-36+TE`, `25 kg`) + **MKP `0-52-34`** (`25 kg`) + **Magnesium Sulfate (`MgSO4·7H2O`)** (`25 kg`) | **Salam Street / Al-Aziziyah (Riyadh)**, **Al-Kharj Agri Distributors**, **Jeddah Mahjar / Al-Khomrah Agri Wholesalers** | Kristalon/Haifa: **220–280 SAR / 25 kg**<br>MKP: **240–300 SAR / 25 kg**<br>MgSO4: **55–75 SAR / 25 kg** | Makes **~150–200× 500 ml** Nutrient B concentrate bottles (`~1.60 SAR` chemical cost/bottle!) |
| **pH Down Acid** | **Food-Grade Phosphoric Acid `85%`** (`25–35 kg` jerrycan — diluted to `10–15%` for B2C/B2B) *OR* **Food-Grade Citric Acid Anhydrous** (`25 kg` bag for ultra-safe home starter kits) | **Riyadh Industrial Area / Al-Sulay Chemical Wholesalers** (e.g., **Saudi Chemical / Sabic distributors / Riyadh Food-Chem traders**) or **Al-Aziziyah Agri-Chem** | Phosphoric `85%`: **180–240 SAR / 30 kg**<br>Citric Acid: **160–210 SAR / 25 kg** | Makes **~400–600× 250 ml** diluted pH Down bottles (`< 0.60 SAR` chemical cost/bottle!) |
| **HDPE Opaque Refill Bottles + Child-Safe Caps** | **500 ml** (A/B) & **250 ml** (pH Down) **UV-opaque white/black HDPE** (`28 mm` neck) + **Tamper-Evident (TE) & Child-Resistant (CRC) caps** | **Al-Sulay Packaging Wholesalers (السلي — الرياض)**, **Al-Batha Plastic Souq**, or Modon factories (**Al-Watania Plastics / Rowad / Takween** at Qty 1,000+) | **1.40–2.10 SAR / bottle + cap** (@ Qty 200–500) | Leaves **~5.50 SAR** per bottle for waterproof thermal labels + mixing labor inside the `9.00 SAR` BOM |

### 4.2 Seeds, Germination Plugs & Net Cups (Target: `1.50 SAR / Pre-Seeded Pod`)

- **Seeds (Commercial Pelleted / High-Germination `>90%`):**
  - **Varieties:** Genovese Basil (*ريحان*), Spearmint (*نعناع*), Romaine/Butterhead Lettuce (*خس*), Wild Rocket (*جرجير*), Zaatar/Oregano (*زعتر*), Dwarf Cherry Tomato (*طماطم كرزية*).
  - **Where to Buy:** **Rijk Zwaan / Enza Zaden** authorized KSA dealers in **Al-Aziziyah (Riyadh)** and **Al-Kharj** (e.g., **Al-Drees Agri**, **Green House Agri**), or bulk heirloom foil packs (`10,000` seeds/pack) imported via **Johnny's Selected Seeds**. *Cost:* **`0.10–0.25 SAR/pod`**.
- **Grow Media & Net Cups:**
  - **Rockwool Cubes (`25×25×40 mm`, Grodan AO/SBS sheets)** or **Coco-Coir Pre-Buffered Germination Plugs (`30×40 mm`)**: Import cartons of 1,000–2,000 plugs via Alibaba (`Zhejiang / Shandong agri-substrate factories`) or buy Grodan trays from **Al-Kharj Greenhouse Supply** (`0.35–0.55 SAR/plug`).
  - **50 mm (2-inch) Heavy-Duty PP Net Cups (Black/White):** Alibaba MOQ 500–1,000 (`0.25–0.40 SAR/cup`) or Al-Aziziyah hydroponic shops (`0.75–1.00 SAR`).
  - **Total Pre-Seeded Pod COGS:** `0.20` (seed) + `0.45` (plug) + `0.35` (net cup) + `0.50` (Riyadh micro-nursery tray/water/labor) = **`1.50 SAR/pod`** (matches `36.00 SAR` for 24 pods in Refill BOM!).

### 4.3 Batch 1 Structural Fabrication ("Photo 2 Rolling White Rack" — Riyadh / Jeddah)

To build **5–20 Batch 1 units** in under 2 weeks with zero sea-freight wait:

1. **Food-Grade White `75 mm` (`3-inch`) UPVC Pipes & Fittings:**
   - **Approved KSA Brands:** **Al-Munif Pipe (أنابيب المنيف)**, **Neproplast (نبروبلاست)**, or **Al-Koblan (القبلان)**.
   - **Mandatory Spec:** Buy **White `uPVC` Schedule 40 / PN10–PN16 Potable Drinking Water Grade** (virgin lead-free resin, NSF/SASO potable certified). **NEVER use grey/orange DWV sewage PVC** (contains lead/cadmium stabilizers that leach into nutrient water!).
   - **Where to Buy:** **Al-Kharj Road / Al-Faisaliyah Plumbing & Pipe Wholesale Market (Riyadh)** or **Jeddah Baladiyah / Al-Khomrah Pipe Wholesalers**.
   - **Cost:** `~38–48 SAR` per `6 m` length (`75 mm` pipe) + `6–10 SAR` per `75 mm` end-cap/tee → **`~85–110 SAR` per rack** (2–3 grow rails + return manifold).
2. **Aluminum Frame Extrusion / Structural Rods:**
   - **Spec:** `20×20 mm` or `30×30 mm` anodized/white powder-coated T-slot aluminum profile (or `25×25 mm` square aluminum tube + corner brackets).
   - **Where to Buy:** **Riyadh Industrial Area (الصناعية القديمة — شارع العنوز / طريق الخرج)** aluminum stockists & **Al-Malaz / Al-Fanoos** hardware suppliers (or **2020 T-slot** from **MechaStore KSA**).
   - **Cost:** **`~95–130 SAR` per rack** (cut-to-length + L-brackets + M5 T-nuts).
3. **Full-Spectrum `4000K` Waterproof LED Grow Bars:**
   - **Spec:** `12 V` or `24 V DC` IP65 aluminum-channel LED strips/bars (`4000K` high-CRI `>90` Samsung `LM281B` / `2835` diodes, `18–24 W/m`, with external certified DC driver or fed from Aux channel).
   - **Where to Buy:** **Al-Malaz / Al-Batha Lighting Souq (شارع عمر بن الخطاب — الرياض)** for IP65 4000K aluminum-profile linear bars (Batch 1), transitioning to **Shenzhen Samsung LM281B+ grow bars** on Alibaba for Batch 2.
   - **Cost:** **`~75–110 SAR` per 2–3 tier unit**.
4. **Waterproof IP65 Electrical Enclosure (`200×120×75 mm` or `160×110×65 mm`):**
   - **Where to Buy:** **Al-Batha / Al-Malaz Electrical Wholesalers (Riyadh)** (gasketed UV-stabilized ABS junction boxes, e.g., **Al-Fanar / Gewiss / Spelsberg / OEM IP65**) or **Alibaba OEM (`Saipwell` / `Yonggu`)** at `18–24 SAR` for Batch 2.
   - **Cost:** **`28–40 SAR`** locally (Batch 1) → **`18–24 SAR`** landed @ Qty 50 (Batch 2).
5. **Local CNC Workshop — Rolling White Cabinet & Custom Faceplate:**
   - **Body Material:** `12 mm` or `15 mm` **White PVC Foam Board (Forex / Celuka)**—100% waterproof, lightweight, wipe-clean, zero swelling from splashes (unlike MDF/melamine!). Mounted on **4× `50 mm` heavy-duty locking white/grey PU swivel casters** (`32–45 SAR/set` from Al-Fanoos/Industrial Area).
   - **Faceplate Material:** `2.0 mm` matte black acrylic or brushed dark-emerald anodized aluminum with **CO₂/fiber laser-etched Arabic/English port labels** (`pH`, `EC`, `Port A`, `Port B`, `Port pH`, `Main Pump`, `12V DC`).
   - **Where to Fabricate:** **Al-Dirah / Al-Sulay / Riyadh Old Industrial Area Signage & CNC Routing Workshops** (or **Al-Faisaliyah / Al-Safa Sign Workshops** in Jeddah). Provide DXF files; standard turnaround is **2–3 days**.
   - **Cost:** **`~140–190 SAR`** per rolling white cabinet (material + CNC routing + assembly) + **`~18–28 SAR`** per laser-etched faceplate at Qty 10–50.

---

## 5. Master Sourcing Matrix Table

*All costs in **SAR (Ex-VAT)**; Batch 2 reflects **Qty 50** unit landed cost (`1 USD = 3.75 SAR`, including ~15% air/sea freight + 5% duty buffer).*

| # | Subsystem / Item | Recommended Source (Primary) | **Batch 1 Unit Cost (Qty 5–20)** | **Batch 2 Cost (Qty 50)** | Lead Time (B1 / B2) | Critical QA / Procurement Spec |
| :-: | :--- | :--- | :---: | :---: | :---: | :--- |
| **1** | **Main Control PCBA** | **B1:** Hydromisc (existing stock)<br>**B2:** **JLCPCB + LCSC** Turnkey SMT | **460.00 SAR** | **124.14 SAR**<br>*(107.80 SAR @ Qty 100)* | In hand / **10–12 days** | `ESP32-S3-WROOM-1-N16R8`, authentic TI `ADS1115` & `ISO1540`, `≥2.5 mm` moat, Lead-Free RoHS |
| **2** | **pH Probe (Industrial)** | **B1:** DFRobot `SEN0169-V2`<br>**B2:** **Boqu / Yinmik** (Alibaba) | **135.00 SAR** | **58.00 SAR** | 7 days / **14–18 days** | **Double-junction PTFE annular frit**, `0–60°C`, BNC + wet KCl cap *(No $5 blue probes!)* |
| **3** | **EC Probe (`K=1.0`)** | **B1:** DFRobot `DFR0300` / Yinmik<br>**B2:** **Boqu / Yinmik** (Alibaba) | **95.00 SAR** | **46.00 SAR** | 7 days / **14–18 days** | `K=1.0` graphite or 316L stainless, BNC + `3m` shielded cable, zero-bubble open shroud |
| **4** | **Water Temp (`DS18B20`)** | **B1:** Mouser / MechaStore KSA<br>**B2:** LCSC + Shenzhen potting OEM | **16.00 SAR** | **9.50 SAR** | 3 days / **12–15 days** | Genuine Maxim/ADI `DS18B20` (`28-xx` ROM), 316L sleeve, **double epoxy + heat-shrink** |
| **5** | **Air Temp/RH (`SHT31`/`DHT21`)** | **B1:** Local KSA (`AM2301`)<br>**B2:** Alibaba OEM (`SHT31` PTFE) | **20.00 SAR** | **16.50 SAR** | 2 days / **12–15 days** | Sintered PTFE dust/moisture cap (`SHT31` I2C) to survive humid plant canopy |
| **6** | **Water Level Float Switch** | **B1:** MechaStore KSA / AliExpress<br>**B2:** Alibaba (`Anhui Qiaoli`) | **14.00 SAR** | **7.00 SAR** | 3 days / **12–15 days** | **Food-grade PP**, wired **Normally-Closed (NC) fail-safe** when submerged |
| **7** | **3× Peristaltic Dosing Pumps** | **Kamoer (`NKP-DC`)** or **JiHPump** (Alibaba / 1688) | **145.00 SAR**<br>*(3× pumps)* | **96.00 SAR**<br>*(3× pumps)* | 7–10 days / **15–20 days** | **PharMed BPT / Santoprene** tube on Pump #3 (pH Down); Silicone on A/B; keyed 2-pin leads |
| **8** | **Main Circulation Pump** | **B1:** `JT-180A` (`≤0.4A`) + optional relay<br>**B2:** **Topsflo / Jovtop** `12V 1A` BLDC | **36.00 SAR** | **38.00 SAR** | 5 days / **15 days** | Food-grade ceramic shaft BLDC; B1 direct port **must draw `≤0.5 A`** (or use relay) |
| **9** | **12V 5A Power Brick + Cord** | **B1:** Mean Well `GST60A12` (Local KSA)<br>**B2:** **Fuhua / Mean Well** (IECEE CB) | **85.00 SAR** | **42.00 SAR** | 2 days / **15–20 days** | External sealed brick + **UK Type-G Saudi cord**; verifiable **IEC 62368-1 CB** report |
| **10** | **Keyed Connectors & Glands** | **B2:** Alibaba / LCSC (**GX12 / M12 / Weipu SP13** + BNC caps) | **25.00 SAR** | **19.00 SAR** | 5 days / **12–15 days** | Distinct pin counts (`2P`/`3P`/`4P`) or keyed plugs—impossible to reverse polarity or cross-wire |
| **11** | **IP65 Box + CNC Faceplate** | **B1:** Al-Batha Box + Riyadh CNC<br>**B2:** **Saipwell** IP65 + Riyadh laser | **58.00 SAR** | **38.00 SAR** | 3 days / **12–18 days** | UV-stabilized ABS IP65 + `2 mm` bilingual AR/EN laser-etched bezel + rating plate |
| **12** | **Calibration Buffer Pack** | **Yinmik / Yieryi** (Alibaba) + Hanna Bench | **6.00 SAR** | **4.50 SAR** | 7 days / **14 days** | Liquid `20 ml` foil sachets (`pH 7.00`, `pH 4.01`, `EC 1.413`) — never dry powder! |
| **13** | **Rolling Rack & 75mm UPVC** | **Riyadh Local:** Al-Munif UPVC, Industrial Area Al, Al-Sulay CNC Forex | **365.00 SAR** | **260.00 SAR** | **3–5 days** (Local!) | **White potable uPVC PN10/Sch40** (no grey DWV); `12–15 mm` waterproof PVC foam board + locking casters |
| **14** | **4000K Full-Spectrum LEDs** | **B1:** Al-Malaz/Al-Batha IP65 Bars<br>**B2:** Shenzhen `LM281B` IP65 OEM | **95.00 SAR** | **62.00 SAR** | 2 days / **15–18 days** | `4000K`, `CRI > 90`, IP65 sealed aluminum heatsink channel, `12V/24V DC` |
| **15** | **Optional Clip-On AI Camera** | **LCSC / AliExpress** (`ESP32-S3-CAM` module + 4-pin JST-XH cable) | *N/A* | **35.00 SAR** *(optional add-on)* | 10–14 days | Plugs into Rev 2 top `5V` 4-pin JST-XH header (`GPIO17/18`) with zero PCB spin |
| **16** | **Nutrients, Seeds & Pods** *(2-Mo Home Refill Box)* | **Riyadh/Al-Kharj:** Al-Drees, Salam St (YaraTera, Fe-DTPA, H3PO4) + Al-Sulay HDPE | **120.00 SAR** *(incl. box & courier)* | **102.00 SAR** *(bulk scaling)* | **2–4 days** (Local!) | CRC/TE caps on HDPE bottles; pre-seeded coco/rockwool pods (`1.50 SAR/pod`) |

> [!TIP]
> **Total Electronics + Sensor + Pump Core Hardware Cost (Excl. White Rack & Refill Box):**
> - **Batch 1 (`Hydromisc` + Probes + Pumps + PSU + IP65):** `460 + 135 + 95 + 16 + 20 + 14 + 145 + 36 + 85 + 25 + 58 + 6` = **`1,095.00 SAR / unit`** *(plus ~`460 SAR` local rack/LEDs = **`~1,555 SAR`** complete system)*.
> - **Batch 2 @ Qty 50 (`Kalaa Rev 2` + OEM Probes + Pumps + PSU + IP65):** `124.14 + 58 + 46 + 9.50 + 16.50 + 7 + 96 + 38 + 42 + 19 + 38 + 4.50` = **`498.64 SAR / unit`** *(and **`< 482 SAR`** at Qty 100!) — a **54.5% hardware cost reduction** while upgrading to galvanic isolation, 16 MB Flash, and plug-and-play M12/GX12 connectors.*

---

## 6. Saudi Import, Customs & Compliance Practical Guide (SABER / SASO / CST)

### 6.1 Importing Small Batches (5–50 Units) via DHL / Aramex Smoothly

1. **Commercial vs. Personal Import Rule (ZATCA / Fasah):**
   - Personal imports under `1,000 SAR` enjoy simplified clearance, **but Qty 5–50 of identical PCBAs, probes, or pumps WILL be flagged by ZATCA customs as commercial**.
   - **Action:** Ship under your Saudi **Commercial Registration (CR)** linked to **Fasah (`fasah.sa`)** and a **ZATCA VAT number**. Always instruct JLCPCB/Alibaba suppliers to put your **CR Number, VAT Number, Saudi National Address, and Mobile Number** on the DHL/Aramex Waybill & Commercial Invoice.
2. **Customs Cash-Outflow Formula (Budget This Before Ordering!):**
   - Saudi Customs calculates duty on **CIF Value** (Goods Cost + Insurance + Freight).
   - **Customs Duty:** `CIF × 5%` *(most bare PCBs, pumps, sensors, and controllers fall at 0%–5%; budget 5% conservatively)*.
   - **Import VAT:** `(CIF + Customs Duty) × 15%` *(recoverable on your quarterly ZATCA VAT return once VAT-registered)*.
   - **Courier Brokerage:** `~45–95 SAR` flat fee per DHL/Aramex shipment for Fasah filing.
   - **Example (Qty 50 PCBA Shipment, CIF = 6,200 SAR):** Duty (`310 SAR`) + VAT (`976.50 SAR`) + DHL Admin (`75 SAR`) = **`1,361.50 SAR` cash paid to DHL link prior to delivery** (of which `976.50 SAR` VAT is reclaimed).
3. **HS Code Reference Table (Verify 12-Digit Code on ZATCA Integrated Tariff Portal):**
   - **Bare / Unpopulated PCBs:** `8534.00.00` (`5%` duty).
   - **Kalaa Rev 2 Assembled Controller PCBA (when imported as component board):** `9032.89.00` (Automatic regulating/controlling apparatus) or `8537.10.90` (`0%–5%` duty). *Never declare assembled PCBAs as "Gift" or "Sample $10"—ZATCA holds undervalued shipments for 2+ weeks.*
   - **pH / EC Probes & Buffers:** `9027.89.00` / `9027.90.00` (Instruments & parts for physical/chemical analysis) (`0%–5%` duty).
   - **12V Dosing & Circulation Pumps:** `8413.50.00` (Reciprocating/peristaltic positive displacement) / `8413.70.00` (Centrifugal) (`5%` duty).
   - **12V 5A DC Power Adapters:** `8504.40.90` (`5%` duty — **triggers SASO IECEE check if imported commercially!**).

### 6.2 How Kalaa Avoids Expensive Lab Testing During Pilot & Scale

Full accredited product electrical safety + RF + EMC testing in a third-party lab costs **25,000–60,000 SAR** and takes 8–12 weeks. Kalaa avoids this through three deliberate hardware boundaries:

1. **Zero AC Mains Inside the Enclosure (External Pre-Certified 12V Brick):**
   - By powering Kalaa strictly at **`12 V DC`** from an external adapter, your custom PCB and plastic box are **Extra-Low Voltage (`SELV ≤ 12 V DC`)**—bypassing high-voltage creepage/clearance and LVD safety lab testing on the Kalaa hub itself.
   - **Adapter Sourcing Trick:** For **Batch 1**, buy your Mean Well `GST60A12` **locally inside Saudi Arabia** (already cleared through SASO IECEE by the local distributor). For **Batch 2**, only buy from an OEM (Mean Well / Fuhua / Huntkey) that supplies a valid **`IECEE CB Certificate (IEC 62368-1)` + Saudi 230V/60Hz National Deviations** so you can obtain the **SASO IECEE Recognition Certificate** and **SABER PCoC/SCoC** online without testing.
2. **Modular RF Reuse (`ESP32-S3-WROOM-1`):**
   - Because `ESP32-S3-WROOM-1` carries Espressif's FCC / CE RED / ETSI radio test reports (`2.4 GHz Wi-Fi + BLE`), keep the module **100% unmodified** (no custom antenna trace, preserve Espressif's exact PCB antenna keep-out zone). When registering with **CST (Communications, Space & Technology Commission)**, submit Espressif's existing RF/EMC reports under your Saudi CR instead of booking an RF chamber.
3. **Batch 1 Component-Level Import vs. Batch 2 Finished-Good Compliance:**
   - **Batch 1 (5–20 Pilot Units):** Import probes, pumps, and bare/replacement boards as **sub-assemblies/industrial R&D components**, source the 12V brick & UPVC rack locally in Riyadh, and assemble at your Riyadh bench for founding B2B/B2C pilot trials (not open retail).
   - **Batch 2 (50–100+ Commercial Units / Retail & Hospitality Rollout):** Complete **all 4 mandatory KSA registrations** prior to commercial B2C/B2B shipment:
     1. **CST Equipment Type Approval** (for `ESP32-S3-WROOM-1` Wi-Fi/BLE inside Kalaa Rev 2).
     2. **SASO IECEE Recognition Certificate** (for the bundled `12V 5A` power adapter).
     3. **SASO SABER PCoC (1-year validity) + SCoC (per shipment)** covering **Saudi RoHS** (guaranteed by JLCPCB Lead-Free HASL/ENIG + RoHS BOM) and **Low-Voltage / EMC Technical Regulation**.
     4. **Bilingual Arabic/English Rating Plate & Safety Labeling:** Laser-etch model (`Kalaa Rev 2`), input rating (`12V DC ⎓ 5A`), serial number, `CE / RoHS` mark, **CST Type Approval ID**, and **"Assembled in KSA / صُنع في السعودية"** (where final box-build, calibration & kitting occurs in Riyadh) directly onto the CNC faceplate.

---

## 7. 14-Day Actionable Execution Checklist (Founder Procurement Sprint)

- [ ] **Day 1–2 (Batch 1 Local Lock):** Send DXF files to a **Riyadh Al-Sulay/Al-Dirah CNC shop** for `10×` white PVC foam rolling cabinets + laser-etched faceplates; buy **Al-Munif `75 mm` white PN10 uPVC pipes**, **2020 aluminum extrusion**, **Al-Malaz IP65 LEDs & boxes**, and **Mean Well `12V 5A`** locally.
- [ ] **Day 2–3 (Batch 1 Agri & Refill Lock):** Visit **Salam St / Al-Aziziyah (Riyadh)** for `YaraTera Calcinit`, `YaraTera Kristalon`, `MKP`, `MgSO4`, `Fe-DTPA 11%`, `85% Phosphoric Acid`, and **Al-Sulay** for `500 ml / 250 ml` opaque HDPE bottles + CRC/TE caps.
- [ ] **Day 3–5 (Batch 1 Express Sensors/Pumps):** Order `10×` **DFRobot `SEN0169-V2` + `DFR0300`**, `30×` **Kamoer `NKP-DC`** (with **10× PharMed BPT / Santoprene** + **20× Silicone**), `10×` **`JT-180A`**, `10×` **PP NC float switches**, and **100× calibration sachets** via Express air (`7–10 days`).
- [ ] **Day 5–10 (Batch 2 EVT Setup):** Finalize KiCad 8 Rev 2 BOM using **JLCPCB Basic Parts** + LCSC pre-check (`ESP32-S3-WROOM-1-N16R8`, `ADS1115IDGSR`, `ISO1540DR`, `B0505S-1WR3`), and order **`5×` EVT boards** (`225.50 SAR/unit` landed) + request formal **Qty 50 / Qty 100 quotes** from **Boqu/Yinmik** (probes), **Kamoer/JiHPump** (pumps), and **Fuhua/Mean Well** (with `IECEE CB` PDF).
- [ ] **Day 10–14 (Compliance Prep):** Register Saudi **CR + Fasah + SABER + CST** portals and verify the adapter vendor's **IEC 62368-1 CB certificate** before placing the **Batch 2 Qty 50** deposit.
