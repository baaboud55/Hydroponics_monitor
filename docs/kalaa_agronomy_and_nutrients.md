# Kalaa (كلأ) — Agronomy, Crop Recipes & In-House Nutrient Formulation Playbook

**Document Owner:** Chief Hydroponic Agronomist & Nutrient Chemist, Kalaa (كلأ)  
**Scope:** Standard Operating Formulas, Chemistry, KSA Water Conditioning, Crop Presets, Pod Nursery SOP & Sensor Troubleshooting  
**Firmware & Hardware Alignment:** Kalaa ESP32 Controller (`Pump 0 = Nutrient A`, `Pump 1 = Nutrient B`, `Pump 2 = pH Down`, `15-second` mandatory mixing pause between A and B)

---

## Executive Summary

Importing bottled European/US hydroponic nutrients into Saudi Arabia costs **35–60 SAR/L** at retail/wholesale, eroding subscription margins and exposing Kalaa to supply-chain stockouts. By blending **100× concentrated two-part (A + B) liquid stocks** and **12.5% food-grade Phosphoric Acid pH Down** in-house in Riyadh from **25 kg agricultural-grade soluble sacks**, Kalaa reduces liquid nutrient formulation cost to **0.44–0.81 SAR/L** (**~3.50–3.75 SAR per 500 ml bottle** all-in packaged), slashing refill COGS by **75–88%** and unlocking **>85% gross margin** on standalone nutrient refills while guaranteeing fresher, cleaner, precipitate-free nutrition tailored to Saudi indoor environments.

---

## 1. The Science of 2-Part (A + B) Concentrated Stock Solutions (100× Concentration)

### 1.1 Why Part A and Part B MUST Stay Separated
In concentrated stock bottles (100× working strength), ionic concentrations exceed saturation limits for insoluble calcium salts. If Calcium Nitrate ($\text{Ca(NO}_3)_2$) in Part A is ever mixed directly with Magnesium Sulfate ($\text{MgSO}_4$), Potassium Sulfate ($\text{K}_2\text{SO}_4$), or Monopotassium Phosphate ($\text{KH}_2\text{PO}_4$) in Part B before dilution in the reservoir, two irreversible precipitation reactions occur immediately:

1. **Gypsum Precipitation (Calcium + Sulfate):**
   $$\text{Ca}^{2+} + \text{SO}_4^{2-} + 2\text{H}_2\text{O} \longrightarrow \text{CaSO}_4 \cdot 2\text{H}_2\text{O} \downarrow \text{ (insoluble white scale)}$$
2. **Calcium Phosphate Precipitation (Calcium + Phosphate):**
   $$3\text{Ca}^{2+} + 2\text{PO}_4^{3-} \longrightarrow \text{Ca}_3(\text{PO}_4)_2 \downarrow \text{ (chalky sludge)}$$

**Operational Consequences:**
- **Pump & Valve Clogging:** Fine $\text{CaSO}_4$ and $\text{Ca}_3(\text{PO}_4)_2$ crystals abrade silicone peristaltic tubing, foul check valves, and block micro-dosing lines.
- **Hidden Nutrient Starvation:** Calcium, Phosphorus, and Sulfur fall out of solution to the bottom of the reservoir as inert sand—EC may still read near target due to residual Potassium/Nitrate, yet plants develop severe **Lettuce Tip Burn**, **Tomato Blossom End Rot**, and stunted purple-tinged roots.

> [!IMPORTANT]
> **Why Kalaa Firmware Enforces a 15-Second Mixing Pause (`NUTRIENT_AB_MIX_PAUSE_MS`):**  
> In `HydroControl.cpp`, Kalaa always doses **Part A (`Pump 0`)** first, waits for Pump 0 to finish, and then enforces a **mandatory 15-second circulation pause** before firing **Part B (`Pump 1`)** in an equal `1:1` volume (`ml`). This pause allows the reservoir circulation pump/airstone to dilute the concentrated Part A plume (~100×) down to ~1× across the full tank before Part B enters, keeping $\text{Ca}^{2+}$, $\text{SO}_4^{2-}$, and $\text{H}_2\text{PO}_4^{-}$ safely below their precipitation threshold at all times. **Never disable this delay or combine A and B into a single bottle.**

---

### 1.2 Mixing Rules & Batch Hygiene (10 L Production Batches)
- **Water Quality for Stock Mixing:** Use **strictly RO or distilled water (`EC < 0.05 mS/cm`, `pH 5.5–6.5`)**. Never mix 100× concentrates with Riyadh/Dammam municipal tap water (bicarbonates and sulfates cause instant cloudiness in Part A).
- **Dissolution Temperature:** Warm RO water to **25–30 °C** to accelerate complete salt dissolution, then cool to room temperature before bottling.
- **Dedicated Tanks & Utensils:** Keep two permanently color-coded HDPE mixing drums (**Blue = Part A**, **Red/Orange = Part B**) with separate stirrers and transfer pumps. Rinse with RO water between batches.
- **Dissolution Order:** Fill vessel to **70% (7.0 L)** RO water → dissolve salts **one at a time** in the exact order listed below until crystal clear → top up to **10.0 L** final volume.

---

### 1.3 Formula 1 — Universal Leafy Greens & Herbs (100× Stock, 10 L Batch)
*Optimized for Lettuce (Romaine/Butterhead), Genovese Basil, Saudi/Hasawi Mint, Arugula (Jarjeer), Coriander (Kuzbara), and Parsley (Baqdounis).*

- **Standard Dosage (`1:1` A:B):** **`10.0 ml Part A + 10.0 ml Part B per 1.0 Liter`** of RO reservoir water (`1:100` dilution).
- **Target Working EC (at 10 ml/L in RO water):** **`1.20–1.28 mS/cm`** (automatically fine-tuned by Kalaa's PID EC loop).

#### Option 1A: Pure Raw Agricultural Salts *(Lowest COGS — Recommended for KSA Production Scale)*
| Bottle | Ingredient (Agricultural / Greenhouse Grade) | Typical Analysis | Grams per 10 L Stock | Concentration in Stock | Final Working Rate at `10 ml/L` |
| :--- | :--- | :--- | :---: | :---: | :---: |
| **Part A** | **YaraTera Calcinit** *(Calcium Nitrate, Greenhouse Grade)* | `15.5% N` (`14.4% NO₃`, `1.1% NH₄`), `19.0% Ca` | **600.0 g** | `60.0 g/L` | `0.600 g/L` |
| **Part A** | **Fe-DTPA 11% Chelated Iron** *(or Fe-EDTA 13% at 12 g)* | `11.0% Fe` (stable up to `pH 7.5`) | **14.0 g** | `1.4 g/L` | `0.014 g/L` |
| **Part B** | **Potassium Nitrate ($\text{KNO}_3$)** *(Soluble Crystalline)* | `13.5% N`, `38.0% K` (`46% K₂O`) | **350.0 g** | `35.0 g/L` | `0.350 g/L` |
| **Part B** | **Monopotassium Phosphate (MKP, $\text{KH}_2\text{PO}_4$)** | `22.7% P` (`52% P₂O₅`), `28.2% K` (`34% K₂O`) | **200.0 g** | `20.0 g/L` | `0.200 g/L` |
| **Part B** | **Magnesium Sulfate Heptahydrate ($\text{MgSO}_4 \cdot 7\text{H}_2\text{O}$)** | `9.86% Mg` (`16% MgO`), `13.0% S` | **350.0 g** | `35.0 g/L` | `0.350 g/L` |
| **Part B** | **Chelated Micronutrient Mix** *(e.g., Librel BMX / Fetrilon Combi 2)* | `~4% Fe, 4% Mn, 1.5% B, 1.5% Zn, 0.6% Cu, 0.1% Mo` | **25.0 g** | `2.5 g/L` | `0.025 g/L` |

#### Option 1B: Pre-Blended Base Shortcut *(Fast Pilot Launch — Zero Trace-Salt Weighing)*
*Use this if launching before raw MKP/$\text{KNO}_3$/trace stocks arrive in Riyadh:*
- **Part A (10 L RO):** **600.0 g** YaraTera Calcinit + **18.5 g** Fe-DTPA 11%.
- **Part B (10 L RO):** **600.0 g** Masterblend 4-18-38 *(or YaraTera Kristalon Brown 3-11-38+4MgO, Ca-free)* + **300.0 g** Magnesium Sulfate Heptahydrate ($\text{MgSO}_4 \cdot 7\text{H}_2\text{O}$).

#### Formula 1 Final Elemental Profile at `1.2 mS/cm` (`10 ml A + 10 ml B per L`)
| Nutrient Element | Option 1A (Raw Salts) ppm | Option 1B (Masterblend Base) ppm | Agronomic Role in Leafy Greens & Herbs |
| :--- | :---: | :---: | :--- |
| **Total Nitrogen ($\text{N}$)** | **140 ppm** *(95% $\text{NO}_3^-$ / 5% $\text{NH}_4^+$)* | **117 ppm** *(92% $\text{NO}_3^-$ / 8% $\text{NH}_4^+$)* | Crisp leaf expansion without soft, nitrate-excess stem stretch |
| **Phosphorus ($\text{P}$)** | **45 ppm** | **47 ppm** | Early root establishment & ATP energy transfer |
| **Potassium ($\text{K}$)** | **189 ppm** | **189 ppm** | Stomatal water regulation (critical in dry Saudi AC rooms) & essential oils |
| **Calcium ($\text{Ca}$)** | **114 ppm** | **114 ppm** | Cell wall integrity; prevents lettuce tip burn |
| **Magnesium ($\text{Mg}$)** | **35 ppm** | **32 ppm** | Chlorophyll core; keeps basil & mint deep emerald green |
| **Sulfur ($\text{S}$)** | **46 ppm** | **51 ppm** | Boosts volatile aromatic oils in Basil, Mint, Arugula & Coriander |
| **Iron ($\text{Fe}$)** | **2.5 ppm** | **2.2 ppm** | Prevents young-leaf chlorosis; DTPA prevents pH > 6.5 lockout |
| **Trace Micros ($\text{Mn/B/Zn/Cu/Mo}$)** | `1.0 / 0.38 / 0.38 / 0.15 / 0.03` | Full balanced chelate | Enzyme activation & pollen/root-tip health |

---

### 1.4 Formula 2 — Fruiting & Flowering Booster (100× Stock, 10 L Batch)
*Optimized for Dwarf Cherry Tomatoes and Day-Neutral Strawberries. High Potassium-to-Nitrogen ratio (`K:N ≈ 1.85:1`) drives flower truss formation, fruit set, and sugar accumulation (Brix), while elevated Calcium prevents Blossom End Rot.*

- **Standard Dosage (`1:1` A:B):**
  - **Strawberries (`EC 1.2–1.4 mS/cm`):** **`7.5–8.5 ml Part A + 7.5–8.5 ml Part B per 1.0 L`** RO water.
  - **Cherry Tomatoes (`EC 2.2–2.5 mS/cm`):** **`13.0–15.0 ml Part A + 13.0–15.0 ml Part B per 1.0 L`** RO water.
  - *(At `10.0 ml A + 10.0 ml B per L`, Formula 2 produces **`~1.65–1.75 mS/cm`** in RO water.)*

#### Formula 2 Batch Recipe (10 L Stock)
| Bottle | Ingredient (Agricultural / Greenhouse Grade) | Grams per 10 L Stock | Final Working Rate at `10 ml/L` | Resulting ppm at `10 ml/L` (`~1.7 mS/cm`) | Resulting ppm at Tomato Target (`14 ml/L`, `~2.35 mS/cm`) |
| :--- | :--- | :---: | :---: | :---: | :---: |
| **Part A** | **YaraTera Calcinit** ($\text{Ca(NO}_3)_2$) | **750.0 g** | `0.750 g/L` | `116 N`, `143 Ca` | `162 N`, `200 Ca` |
| **Part A** | **Fe-DTPA 11% Chelated Iron** | **18.5 g** | `0.0185 g/L` | `2.0 Fe` | `2.8 Fe` |
| **Part B** | **Potassium Nitrate ($\text{KNO}_3$)** | **350.0 g** | `0.350 g/L` | `47 N`, `133 K` | `66 N`, `186 K` |
| **Part B** | **Monopotassium Phosphate (MKP, $\text{KH}_2\text{PO}_4$)** | **280.0 g** | `0.280 g/L` | `64 P`, `79 K` | `90 P`, `111 K` |
| **Part B** | **Potassium Sulfate ($\text{K}_2\text{SO}_4$, Soluble 0-0-50)** | **220.0 g** | `0.220 g/L` | `91 K`, `39 S` | `127 K`, `55 S` |
| **Part B** | **Magnesium Sulfate ($\text{MgSO}_4 \cdot 7\text{H}_2\text{O}$)** | **450.0 g** | `0.450 g/L` | `44 Mg`, `59 S` | `62 Mg`, `83 S` |
| **Part B** | **Chelated Micronutrient Mix** | **30.0 g** | `0.030 g/L` | `~1.2 Fe` + Micros | `~1.7 Fe` + Micros |
| **TOTAL** | **Combined Working Profile** | — | — | **`163 N - 64 P - 303 K - 143 Ca - 44 Mg`** | **`228 N - 90 P - 424 K - 200 Ca - 62 Mg`** |

> [!TIP]
> **Dissolving $\text{K}_2\text{SO}_4$ cleanly in Part B:** Soluble Potassium Sulfate has a lower solubility limit (`111 g/L` at 20 °C) than $\text{KNO}_3$ or $\text{MgSO}_4$. Always dissolve $\text{K}_2\text{SO}_4$ **first** in warm RO water (`30–35 °C`, `22 g/L` = 20% of saturation), stir until completely transparent, and then add MKP, $\text{KNO}_3$, $\text{MgSO}_4$, and trace mix. Never use non-soluble granular agricultural SOP (it contains insoluble gypsum fillers).

---

### 1.5 Unit Economics Math (Saudi Arabia — SAR)
*Based on standard 25 kg agricultural sack wholesale pricing in Riyadh / Al-Kharj / Jeddah.*

#### A. Raw Commodity Cost Basis (KSA Wholesale)
| Material | Typical KSA Pack | Est. Wholesale Price (SAR) | Unit Cost (SAR / kg) | Unit Cost (SAR / g) |
| :--- | :---: | :---: | :---: | :---: |
| **YaraTera Calcinit** | 25 kg sack | 110.00 | 4.40 | `0.0044` |
| **Potassium Nitrate ($\text{KNO}_3$)** | 25 kg sack | 190.00 | 7.60 | `0.0076` |
| **Monopotassium Phosphate (MKP)** | 25 kg sack | 240.00 | 9.60 | `0.0096` |
| **Magnesium Sulfate ($\text{MgSO}_4 \cdot 7\text{H}_2\text{O}$)** | 25 kg sack | 70.00 | 2.80 | `0.0028` |
| **Potassium Sulfate Soluble ($\text{K}_2\text{SO}_4$)** | 25 kg sack | 150.00 | 6.00 | `0.0060` |
| **Fe-DTPA 11%** | 5 kg pail | 450.00 | 90.00 | `0.0900` |
| **Chelated Micronutrient Mix** | 5 kg pail | 400.00 | 80.00 | `0.0800` |
| **In-House RO Water** | Commercial RO | — | 0.05 / L | — |

#### B. Cost Breakdown per 10 L Batch & per 500 ml Refill Bottle (Formula 1)
| Cost Component | Part A (10 L Batch) | Part B (10 L Batch) | Notes |
| :--- | :---: | :---: | :--- |
| **Active Salts + Chelates** | `3.90 SAR` *(600g Calcinit + 14g Fe)* | `7.56 SAR` *(350g KNO₃ + 200g MKP + 350g MgSO₄ + 25g Micro)* | Formula 2 is `~4.97 SAR` (A) + `~11.61 SAR` (B) per 10 L |
| **RO Water (10 L)** | `0.50 SAR` | `0.50 SAR` | `< 0.05 mS/cm` filtered |
| **Liquid Concentrate Cost (10 L)** | **4.40 SAR** | **8.06 SAR** | **Average liquid cost: `0.62 SAR / L`** |
| **Liquid Cost per 500 ml Bottle** | **0.22 SAR** | **0.40 SAR** | **0.62 SAR/L avg (`1.25 SAR` per 1 L A + 1 L B) vs 35–60 SAR/L imported retail!** |
| **500 ml Opaque HDPE Bottle + Tamper Cap** | `2.20 SAR` | `2.20 SAR` | Local Riyadh blow-molding supplier |
| **Waterproof BOPP Arabic/English Label** | `0.50 SAR` | `0.50 SAR` | Port A / Port B color-coded batch sticker |
| **Filling & QC Labor Allocation** | `0.60 SAR` | `0.60 SAR` | Semi-auto volumetric filler |
| **TOTAL PACKAGED COGS (per 500 ml)** | **3.52 SAR** | **3.70 SAR** | **7.22 SAR per 500 ml A+B Pair (14.44 SAR / 2-mo box)** |

#### C. Margin Comparison: Imported Retail vs. Kalaa In-House
| SKU / Channel | Imported Bottled Benchmark | Kalaa Packaged COGS | Retail / Subscription Value | Gross Margin |
| :--- | :---: | :---: | :---: | :---: |
| **Standalone 1 L Pair (`500ml A + 500ml B`)** | 35.00 – 60.00 SAR/L | **7.22 SAR** *(for 1 L total)* | 49.00 – 69.00 SAR | **85.3% – 89.5%** |
| **Harvest Club 2-Mo Box (`2×500ml A + 2×500ml B + 250ml pH Down`)** | `~90.00 SAR` *(imported)* / `45.00 SAR` *(pilot BOM)* | **17.54 SAR** *(14.44 A+B + 3.10 pH Down)* | Included in `338 SAR` 2-mo sub | **Saves 27.46 SAR/box** vs `kalaa_quickstart_and_refill_bom.md` BOM (lifts overall box margin from 64.5% → **72.6%**) |

---

## 2. Safe pH Down Formulation & Peristaltic Pump Longevity

### 2.1 Phosphoric Acid ($\text{H}_3\text{PO}_4$) vs. Citric Acid ($\text{C}_6\text{H}_8\text{O}_7$)
| Metric | **Citric Acid (Organic Acid)** | **Diluted Food-Grade Phosphoric Acid (10–15% $\text{H}_3\text{PO}_4$)** |
| :--- | :--- | :--- |
| **pH Stability** | **Fails within 24–48 h ("pH Bounce").** Heterotrophic bacteria metabolize citrate as a carbon food source, releasing $\text{OH}^-$/$\text{CO}_2$ and driving pH right back up above `7.2`. | **Rock-solid mineral buffer.** Inorganic $\text{H}_2\text{PO}_4^-$ contains zero carbon; holds `pH 5.8–6.2` stably for days. |
| **Biofilm & Probe Fouling** | Feeds slimy white/brown bacterial biofilm inside reservoir, silicone tubes, and on the pH probe's glass bulb. | Zero microbial feed; keeps silicone lines and pH junction clean. |
| **Peristaltic Tube Life** | Biofilm + frequent heavy re-dosing wears out pump rollers and clogs lines. | At **10–15% w/w**, compatible with platinum-cured silicone & Viton/Santoprene check valves (**6+ month tube life**). |
| **PID Control Resolution** | Requires large doses; erratic bounce triggers daily PID oscillation. | **~6× finer dosing resolution** than 85% acid—a `200 ms` firmware pulse (`~0.2 ml`) nudges pH gently without crashing below `5.0`. |
| **Home / Café Safety** | Safe powder, poor agronomy. | **Safe consumer strength** (mild skin irritant vs. severe burns of 85% industrial acid) when packaged in CRC HDPE bottles. |

> [!WARNING]
> **Never bottle 75% or 85% Phosphoric Acid directly for home/café users:** Concentrated 85% $\text{H}_3\text{PO}_4$ causes immediate chemical burns, ruins marble/quartz kitchen counters, swells standard peristaltic silicone tubing, and causes violent pH overshoots (`pH < 4.0`) from a single `0.5 ml` firmware pulse. **Kalaa's standard consumer strength is `12.5% w/w` Food-Grade Phosphoric Acid.**

---

### 2.2 Production Recipe & Safe Dilution SOP (10.0 L Batch of `12.5% w/w` pH Down)
*Target final density at 20 °C: `1.066 g/mL` (`10.66 kg` per `10.0 L` batch).*

- **Option A (Starting from 85% w/w Food-Grade $\text{H}_3\text{PO}_4$, density `1.685 g/mL`):**
  - Measure **`9.09 L` (`9,092 g`) of clean RO water** into the dedicated Acid-Mixing HDPE Drum.
  - Measure **`1,568 g` (`930 mL`) of 85% Food-Grade $\text{H}_3\text{PO}_4$**.
- **Option B (Starting from 75% w/w Food-Grade $\text{H}_3\text{PO}_4$, density `1.579 g/mL`):**
  - Measure **`8.88 L` (`8,883 g`) of clean RO water** into the dedicated Acid-Mixing HDPE Drum.
  - Measure **`1,777 g` (`1,125 mL`) of 75% Food-Grade $\text{H}_3\text{PO}_4$**.

#### Mandatory Dilution & Bottling Rules
1. **AAA Rule — ALWAYS ADD ACID TO WATER:** Pour the concentrated acid **slowly** down a stirring rod or side wall into the 9 L of RO water while stirring gently. **NEVER pour water into concentrated acid** (causes violent exothermic localized boiling and acid splash).
2. **Mandatory PPE:** Chemical-splash goggles (ANSI Z87.1), nitrile chemical gloves (`≥ 6 mil`), acid-resistant apron, closed-toe shoes, and active exhaust ventilation. Keep a **Baking Soda ($\text{NaHCO}_3$) spill kit** and **eyewash station** within 3 meters.
3. **Cool & Bottle:** Allow solution to cool ~15 minutes after mixing, then fill into **250 ml opaque HDPE-2 bottles** equipped with **CRC (Child-Resistant Caps)**, induction foil seals, and Arabic/English GHS warning labels (`Port pH — 12.5% H₃PO₄`).
4. **Packaged COGS (250 ml Bottle):** `~0.45 SAR` acid/RO + `1.65 SAR` 250 ml CRC bottle + `0.50 SAR` label + `0.50 SAR` labor = **`~3.10 SAR / bottle`** (vs `9.00 SAR` in baseline BOM and `30–45 SAR` imported retail).
5. **Saudi Tap Alkalinity Warning:** If a customer fills their tank with high-bicarbonate Riyadh or Dammam tap water (`> 120 mg/L CaCO₃`), bicarbonates consume `3–5×` more `12.5%` pH Down and deplete the 250 ml bottle prematurely—always enforce the RO water rule below.

---

## 3. Water Quality Guide for Saudi Arabia (Riyadh / Jeddah / Dammam)

| Region / Source | Typical Tap EC (`mS/cm`) | Typical pH | Dominant Issues in KSA | Hydroponic Risk if Used Unfiltered |
| :--- | :---: | :---: | :--- | :--- |
| **Riyadh Municipal Tap** | `0.60 – 1.40` | `7.4 – 8.2` | Blend of desalinated water & deep aquifer groundwater: high **$\text{Ca}^{2+}$, $\text{Mg}^{2+}$, $\text{Na}^+$, $\text{Cl}^-$, $\text{HCO}_3^-$**, chlorine | High alkalinity causes constant pH rise; `Na/Cl` burns leaf margins; consumes pH Down rapidly |
| **Jeddah Municipal Tap** | `0.20 – 0.85` | `7.5 – 8.3` | SWCC RO/MSF desalinated water remineralized with lime; roof-tank stagnation raises TDS/EC | Elevated pH & carbonate buffer; roof-tank heat (`>30 °C` in summer) spikes root rot risk |
| **Dammam / Khobar Tap** | `0.80 – 2.50+` | `7.3 – 8.2` | Brackish groundwater blending in many districts: very high **TDS, Sodium, Chloride, Sulfate** | **Severe "Phantom EC"**, rapid osmotic stress, salt crusting on pods and probes |
| **Kalaa Standard (RO / Bottled Drinking Water)** | **`0.05 – 0.22`** | **`6.2 – 7.2`** | Standard home under-sink RO or 5-gal low-TDS bottled water (e.g., `100–130 ppm` TDS) | **Foolproof baseline:** 85–95% of EC represents active A+B nutrition; minimal pH Down needed |

### How Kalaa's EC Sensor Accounts for Starting Water EC
Kalaa's EC probe reads **Total Electrical Conductivity**:
$$\text{EC}_{\text{measured}} = \text{EC}_{\text{starting water}} + \text{EC}_{\text{added nutrients}}$$

- **Why `< 0.25 mS/cm` Water is Mandatory:** If a customer selects Lettuce (`target EC = 1.20 mS/cm`) using RO water at `0.10 mS/cm`, Kalaa doses A+B to add **`1.10 mS/cm`** of pure bioavailable nutrients. If a customer fills the tank with Dammam tap water at `1.00 mS/cm` and keeps the `1.20 mS/cm` preset, Kalaa stops dosing after adding only **`0.20 mS/cm`** of real fertilizer—leaving the crop starved of Nitrogen, Potassium, and Iron while swimming in Sodium and Chloride!
- **Customer Rule of Thumb (Printed on Quick-Start Card & App Onboarding):**
  - **`EC < 0.25 mS/cm` (Ideal):** Use all Kalaa crop presets as-is.
  - **`EC 0.25 – 0.45 mS/cm` (Marginal):** Raise the app's EC target by **`+0.20 mS/cm`** (e.g., `1.2 → 1.4`) and expect higher pH Down usage. Perform a 100% reservoir flush every 14 days so unused `Na⁺/Cl⁻` doesn't accumulate.
  - **`EC > 0.45 mS/cm` (Do Not Use):** Switch to bottled low-TDS drinking water or install a compact under-sink RO unit. Let hot tap water cool to `< 24 °C` before filling.

---

## 4. Master Crop Recipe Table (Kalaa's Top 8 High-Demand Saudi Crops)

> [!NOTE]
> **Water Temp vs. Air Temp in KSA:** Saudi homes and cafés typically sit at `21–25 °C` air temperature with dry AC air (`35–45% RH`). Regardless of higher air targets for Basil or Tomatoes, **reservoir water temperature MUST stay between `18–22 °C` (hard warning at `> 24 °C`)** because dissolved oxygen drops sharply above `24 °C`, triggering *Pythium* root rot.

| # | Crop (EN / AR) | Kalaa UI Preset / Formula | Target pH *(Setpoint)* | Target EC (`mS/cm`) | Ideal Water Temp (°C) | Air Temp (°C) & Target VPD | Light Hours & PPFD (`µmol/m²/s`) | Sprout / 1st Harvest / Window | Companion Guild (Shared Tank?) |
| :-: | :--- | :--- | :---: | :---: | :---: | :---: | :---: | :---: | :--- |
| 1 | **Romaine / Butter Lettuce** *(خس روماني / زبدة)* | `lettuce` / **Formula 1** | `5.5–6.5` **(`6.0`)** | `0.8–1.4` **(`1.2`)** | `18–21 °C` | `18–22 °C` `0.6–0.9 kPa` | `14–16 h` `200–250` *(DLI 11–14)* | **3–5 d** / **28–35 d** / **Cut-and-come or full head (35–45 d)** | **Guild A (Cool Salad)** — Happy with Arugula, Parsley, Coriander |
| 2 | **Genovese Basil** *(ريحان إيطالي)* | `basil` / **Formula 1** | `5.5–6.5` **(`6.0`)** | `1.0–1.6` **(`1.3`)** | `19–23 °C` | `21–26 °C` `0.8–1.1 kPa` | `16 h` `250–350` *(DLI 14–18)* | **4–6 d** / **24–30 d** / **Continuous pinch (60–90 d)** | **Guild B (Aromatic Herbs)** — Shares nicely with Mint & Parsley at `pH 6.0 / EC 1.3` |
| 3 | **Saudi / Hasawi Mint** *(نعناع حساوي / مديني)* | `mint` / **Formula 1** | `5.8–6.5` **(`6.1`)** | `1.2–1.8` **(`1.4–1.5`)** | `18–22 °C` | `19–24 °C` `0.7–1.0 kPa` | `14–16 h` `220–300` *(DLI 12–16)* | **7–12 d** *(or 5 d cutting)* / **28–35 d** / **Continuous cut (90+ d)** | **Guild B (Aromatic Herbs)** — Chemically compatible with Basil/Lettuce, but **trim aggressive roots monthly** |
| 4 | **Arugula / Rocket (Jarjeer)** *(جرجير)* | `lettuce` *(or `arugula`)* / **Formula 1** | `5.8–6.5` **(`6.0`)** | `1.0–1.4` **(`1.2`)** | `18–21 °C` | `18–22 °C` `0.6–0.9 kPa` | `12–14 h` `180–240` *(DLI 9–12)* | **2–4 d** / **21–25 d** / **Continuous outer-leaf cut (45–60 d)** | **Guild A (Cool Salad)** — Ideal match with Lettuce, Coriander & Parsley |
| 5 | **Coriander (Kuzbara)** *(كزبرة)* | `lettuce` *(or `coriander`)* / **Formula 1** | `5.8–6.5` **(`6.0`)** | `1.0–1.5` **(`1.2`)** | `18–21 °C` | `18–22 °C` `0.7–0.9 kPa` | `12–14 h` `200–250` *(DLI 10–13)* | **7–10 d** / **28–35 d** / **2–3 harvests (30–50 d; bolts if >25 °C)** | **Guild A (Cool Salad)** — Keep cool; never pair with hot Tomato setups |
| 6 | **Parsley (Baqdounis)** *(بقدونس)* | `basil` *(or `parsley`)* / **Formula 1** | `5.8–6.5` **(`6.0`)** | `1.0–1.6` **(`1.3`)** | `18–22 °C` | `19–24 °C` `0.7–1.0 kPa` | `14–16 h` `220–280` *(DLI 12–15)* | **12–18 d** / **42–50 d** / **Continuous outer-stem cut (90+ d)** | **Guild A or B** — Compatible with all leafy greens & herbs |
| 7 | **Dwarf Cherry Tomatoes** *(طماطم كرزية)* | `tomato` / **Formula 2** | `5.5–6.5` **(`6.0`)** | `2.0–3.2` **(`2.4–2.5`)** | `19–23 °C` | `21–26 °C` `0.9–1.2 kPa` | `16–18 h` `400–600` *(DLI 22–30)* | **5–8 d** / **65–80 d** / **Multiple trusses (90–150 d)** | **Guild D (SOLO TANK ONLY)** — **NEVER share with greens/herbs!** `EC 2.5` burns lettuce & coriander |
| 8 | **Day-Neutral Strawberries** *(فراولة)* | `strawberry` / **Formula 2** | `5.5–6.2` **(`5.8`)** | `1.0–1.5` **(`1.2–1.3`)** | `18–20 °C` | `18–23 °C` `0.7–1.0 kPa` | `14–16 h` `300–450` *(DLI 16–22)* | **14–21 d** *(crown: 0 d)* / **45–60 d** / **Wave fruiting (120+ d)** | **Guild C (Cool Fruiting)** — Best in **dedicated tank** (`pH 5.8`, `Formula 2`). Avoid sharing with Tomatoes (`EC 2.5` burns strawberry roots!) |

### Quick Companion Tank Rule for Customers
- **100% Safe Mixed Salad & Herb Tank (`pH 6.0` | `EC 1.2–1.3 mS/cm` | `Formula 1`):** Mix any combination of **Lettuce + Arugula + Coriander + Parsley + Genovese Basil + Mint** in the same Kalaa unit (just trim Mint roots every 3–4 weeks).
- **Never Mix:** Do **NOT** put **Cherry Tomatoes (`EC 2.4–2.5`, `Formula 2`)** in a reservoir with leafy greens, herbs, or strawberries.

---

## 5. Pre-Seeded Pod Production SOP (For Kalaa Harvest Club Boxes)

Target unit cost: **`≤ 1.50 SAR / pod`** assembled in Kalaa's Riyadh micro-nursery, delivering **>90% customer germination** without loose soil mess.

### 5.1 Bill of Materials per Pod
1. **Grow Plug (`~0.35–0.45 SAR`):** Unfertilized **buffered coco-coir / peat-polymer bio-sponge** *(preferred for home/café safety—zero fiberglass dust, compostable)* OR **25×25×40 mm horticultural rockwool cube** pre-soaked in `pH 5.6` RO water and kiln-dried to `< 8%` moisture.
2. **Net Basket / Collar (`~0.40–0.50 SAR`):** Food-grade PP or PLA/PHA tapered slotted pod cup (`Ø 35–40 mm` flange matching Kalaa deck ports) with an **opaque top light-blocker ring/disc** (essential to block algae growth on the wet sponge top).
3. **Certified Non-Treated Hydroponic Seeds (`~0.15–0.35 SAR`):** Select compact indoor cultivars (e.g., *Tiny Tim / Red Robin* dwarf tomato, *Genovese* basil, *Parris Island / Little Gem* romaine).
4. **Seed Retention Cap (`~0.08 SAR`):** Food-grade **0.7% w/v Guar Gum or Sodium Alginate** mucilage drop (`0.15 ml`) + a `2–3 mm` dusting of **fine horticultural vermiculite** (holds moisture around the seed during germination while preventing seeds from rattling out during Aramex/SMSA shipping).
5. **Packaging & Desiccant (`~0.20 SAR`):** Heat-sealed Mylar/foil blister or tray pouch + `2 g` food-grade silica gel packet + Arabic/English crop sticker.

### 5.2 Exact Seed Count & Seeding Depth per Pod
| Crop | Seeds per Pod | Pre-Seeding Prep / Agronomic Note |
| :--- | :---: | :--- |
| **Romaine / Butter Lettuce** | **2 pelleted** *(or 2–3 raw)* | Surface-set in `3 mm` dibble; lettuce needs light/oxygen—do not bury deep. Customer thins to 1 strong head at day 10. |
| **Genovese Basil** | **4–6 raw** | Forms a lush bushy herb cluster; natural mucilage seed coat adheres cleanly with vermiculite cap. |
| **Saudi / Hasawi Mint** | **8–10 raw** | *Mentha* seeds are tiny with ~65% germination. *(For B2B café units, pre-rooted Hasawi mint cuttings in bio-sponges cut harvest time from 35 d to 14 d!)* |
| **Arugula (Jarjeer)** | **5–7 raw** | Fast 48–72 h germination; multi-stem cluster gives dense baby-leaf cuts. |
| **Coriander (Kuzbara)** | **3–4 split husks** | **SOP:** Lightly crack round coriander fruits with a rolling pin before seeding so each husk releases 2 half-seeds (`6–8` germs/pod) for fast, even sprouting. |
| **Parsley (Baqdounis)** | **8–10 raw** | Slow (`14–18 d`); inform customers via app timer not to discard early. |
| **Dwarf Cherry Tomato** | **2 raw** | Pinch weaker seedling at 2nd true leaf so 1 vigorous plant takes the entire root zone. |
| **Strawberry** | **3–4 alpine seeds** | Best grown from cold-stored bare-root nursery crowns for commercial/club speed (`45 d` vs `110 d` from seed). |

### 5.3 Drying, QC & Shelf-Life Storage Rules
- **Post-Glue Dehydration (Critical):** Immediately after placing seeds and the `0.15 ml` guar-gum/vermiculite cap, place pod trays in a **dehumidified drying cabinet (`20–22 °C`, `< 35% RH`) for 16–24 hours** until plug moisture is **`< 8%`**. Sealing damp pods causes premature germination and mold in transit!
- **Lot QC Test:** Pull **2 pods per 100-pod batch** for an accelerated 7-day germination test on a nursery tray; release batch only if germination `≥ 90%`.
- **Storage & Shelf Life:** Store sealed foil-barrier pouches in a dark, air-conditioned Riyadh warehouse (`15–22 °C`, `< 40% RH`).
  - **12-Month Shelf Life:** Lettuce, Basil, Arugula, Parsley, Cherry Tomato.
  - **6–9 Month Shelf Life:** Coriander, Mint, Strawberry seeds (rotate FIFO first).

---

## 6. Common Plant Symptom → Sensor & Action Troubleshooting Matrix

| Observed Plant Symptom | Likely Sensor Pattern (`pH` / `EC` / `Temp` / `Flow`) | Root Cause | Immediate Corrective Action |
| :--- | :--- | :--- | :--- |
| **Yellowing Lower / Older Leaves** *(uniform pale green → yellow)* | `EC` reading below crop target OR `pH > 6.8` | **Nitrogen ($\text{N}$) or Magnesium ($\text{Mg}$) deficiency** (mobile nutrients pulled from old leaves to feed new tips) | 1. Verify `Pump 0 (A)` & `Pump 1 (B)` prime/flow (`ml/s`).<br>2. Check starting water EC (if tap water `> 0.5 mS/cm`, raise EC target or flush with RO).<br>3. Bring `pH` back to `6.0`. |
| **Yellowing Young / Upper Leaves** *(green veins, yellow blade)* | `pH > 6.6` OR `waterTemp < 16 °C` OR brown roots | **Iron ($\text{Fe}$) lockout** (immobile micronutrient precipitated at high pH or poor root uptake) | 1. Verify `Pump 2 (pH Down)` is active and bring `pH` to `5.8–6.0`.<br>2. Confirm Part A batch included **Fe-DTPA 11%**.<br>3. Inspect roots for rot. |
| **Crispy Brown Leaf Edges in Lettuce ("Tip Burn") / Black Tomato Bottoms ("Blossom End Rot")** | `EC` normal/high (`> 1.5` in lettuce) OR `VPD` extreme (`< 0.4` or `> 1.4 kPa`), `Pump 0` clogged | **Calcium ($\text{Ca}$) transport failure**—Calcium moves only via transpiration stream; stagnant humid air OR high-EC salt stress halts xylem flow | 1. Aim a **gentle oscillating fan** across the canopy.<br>2. Lower Lettuce EC from `1.4` to **`1.0–1.1 mS/cm`**.<br>3. Test `Pump 0 (Part A)` manually for 2s to verify Calcium is actually dosing! |
| **Brown, Slimy, Foul-Smelling Roots & Midday Wilting** | `waterTemp > 24.5–25.0 °C` (often afternoon spikes near sunny Riyadh windows) | **Root Rot (*Pythium*) & Hypoxia**—dissolved oxygen drops sharply above `24 °C`, letting anaerobic fungi attack roots | 1. Move unit out of direct sun/kitchen heat; insulate tank or drop sealed frozen RO ice packs during peak summer.<br>2. Trim dead brown roots, scrub tank, refill with cool RO water (`19–21 °C`), add **`1.5–2.0 ml/L` of 3% food-grade $\text{H}_2\text{O}_2$** *(or beneficial Bacillus, never both together)*. |
| **Green Slime on Sponge Tops or Inside Reservoir** | `pH` swinging wildly (`5.5 → 7.5` daytime) | **Algae Bloom** caused by light reaching wet nutrient solution (algae consumes dissolved $\text{CO}_2$, spiking daytime pH) | 1. Install opaque pod light-blocker caps over all plugs and cover empty ports.<br>2. Replace clear tubing with **opaque black silicone/PE**.<br>3. Drain, clean with diluted $\text{H}_2\text{O}_2$, and refill. |
| **pH Creeping Up Steadily (`6.0 → 6.8+`)** | `pH` drifts up every 12–24 h; `pH Down` bottle emptying fast | **Normal Nitrate ($\text{NO}_3^-$) uptake** by vigorous greens (roots release $\text{OH}^-$), **OR** high-bicarbonate tap water top-ups, **OR** Citric Acid pH Down bounce | 1. Switch all top-ups strictly to **RO water (`< 0.25 mS/cm`)**.<br>2. Confirm bottle contains **12.5% Phosphoric Acid** (not Citric Acid).<br>3. Calibrate pH probe (`7.00 / 4.01`) and check `Pump 2` tubing. |
| **pH Crashing Down (`6.0 → < 5.0`)** | `pH` drops rapidly with zero `Pump 2` dosing | **Depleted buffer** in ultra-pure RO water (`0.01 mS/cm`) + heavy fruiting $\text{NH}_4^+$ uptake, **OR** anaerobic root rot acidifying tank, **OR** stuck pH siphon | 1. Immediately pause `pH` automation.<br>2. Check anti-siphon break on `Pump 2` outlet (tube end must sit **above** `MAX` water line!).<br>3. Perform 50% water swap with RO water (`~0.10 mS/cm`) + inspect roots. |
| **EC Climbing While Water Level Drops** | `waterLevel` falling; `EC` rising (`1.2 → 1.6+`) | **High Transpiration / Dry KSA AC Room (`< 35% RH`)**—plants drink water faster than nutrients, concentrating remaining salts | **Top up with plain RO water ONLY.** Never dose extra A+B until EC drops back below target; check `HydroControl` low-water interlock. |

---

## 7. Natural vs. Mineral Nutrients & Simplifying Dosing for Consumers

### 7.1 Natural / Organic Liquid Nutrients vs. Food-Grade Mineral Salts in Automated Hydroponics

**Bottom Line:** Pure organic liquid fertilizers (fish hydrolysate, molasses, compost tea, raw seaweed slurry) **cannot run through Kalaa's automated peristaltic pumps or EC control loop**. Attempting to use them indoors leads to sensor failure, clogged tubing, root rot, and household odor.

| Technical Failure Mode | Why Organic Extracts Fail in Automated Hydroponics | How Kalaa's Pure Mineral Salts Solve It |
| :--- | :--- | :--- |
| **EC Sensor Blindness** | Organic nitrogen and humic compounds are **large non-ionic molecules** that do not conduct electricity until soil microbes mineralize them. An EC probe reads artificially low (`~0.2–0.4 mS/cm`) even at toxic nutrient loads, causing Kalaa's auto-EC PID loop to **overdose organic sludge until roots suffocate**. | Purified mineral salts dissociate 100% into conductive ions ($\text{Ca}^{2+}, \text{NO}_3^-, \text{K}^+, \text{H}_2\text{PO}_4^-, \text{Mg}^{2+}$). Every `0.1 mS/cm` measured by the probe corresponds linearly to bioavailable plant food. |
| **Biofilm & Tube Clogging** | Suspended organic solids and dissolved organic carbon (DOC) feed rapid bacterial slime inside **`2–3 mm` ID silicone peristaltic tubes**, check valves, and pump heads within 7–14 days. | Crystal-clear inorganic solutions contain **zero carbon energy source** for heterotrophic slime, keeping `2–3 mm` dosing lines clean for 6+ months. |
| **pH Chaos & Indoor Odor** | Microbial decomposition consumes dissolved oxygen ($\text{O}_2$), drives erratic pH swings (`5.0 ↔ 7.8`), and releases sulfurous/fishy odors—unacceptable in Saudi kitchens and cafés. | Zero odor, zero oxygen depletion, and rock-solid pH stability. |

#### Honest Customer Positioning & Education (No Greenwashing)
- **What Plants Actually Eat:** Whether grown in organic compost or a Kalaa tower, plant roots absorb **only inorganic mineral ions** ($\text{NO}_3^-, \text{K}^+, \text{Ca}^{2+}, \text{H}_2\text{PO}_4^-, \text{Mg}^{2+}, \text{SO}_4^{2-}$). Soil microbes simply break down manure/compost into these exact ions; hydroponics skips the manure and delivers the purified minerals directly.
- **Kalaa's Truthful Claim:** *"Kalaa nutrients are **100% food-grade purified earth minerals**—the exact same Calcium, Magnesium, Potassium, and Nitrate ions naturally found in bottled spring water, balanced for plants with **zero synthetic pesticides, zero herbicides, zero fungicides, and zero animal waste**."*
- **Where True Natural / Organic Inputs *Do* Shine in Kalaa:**
  1. **Organic Coco-Coir Grow Plugs:** Sustainable, compostable, biodegradable plant substrate (Section 5.1).
  2. **Optional Manual "Plant Vitality Drop" (Separate Pipette — Never in A/B Pumps):** An ultra-filtered (`< 50 µm`), cold-pressed *Ascophyllum nodosum* kelp or purified fulvic extract dosed manually (`0.1–0.2 ml/L`) once at reservoir fill for root vigor and stress resilience, without contaminating automated peristaltic lines.

---

### 7.2 What Does a Healthy Plant *Actually* Need? — Comparing 3 Dosing Architectures

A healthy indoor plant needs **only four inputs**: (1) **13 dissolved mineral ions** (6 macros + 7 chelated micros), (2) **root-zone $\text{pH 5.5–6.5}$** so those ions stay soluble, (3) **cool oxygenated water (`18–22 °C`, `> 6 mg/L DO`)**, and (4) **targeted PPFD light**. You do **not** need 6-bottle hobbyist "bloom/root/enzyme" schedules.

| Architecture | Hardware & Consumables | Scientific & Agronomic Viability | Pros (UX, Safety & Margin) | Limitations & Tradeoffs | Best Fit for Kalaa |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Option A: 3-Pump Full Precision** *(Nutrient A + Nutrient B + 12.5% $\text{H}_3\text{PO}_4$ pH Down)* | 3 peristaltic pumps + EC probe + pH probe | **100% proven across all crops.** Handles fruiting shifts (tomatoes/strawberries) and long 30–60+ day cycles without tank dumps. Tolerates moderate tap water (`< 0.45 mS/cm`). | True "set-and-forget" automation; maximum yield and zero manual pH work for customers. | Requires shipping/storing diluted `12.5%` Phosphoric Acid (CRC caps, GHS labels), 1 extra pump/driver/tubing line, and pH dosing calibration. | **Kalaa Pro / Café Bar & Fruiting SKU** (tomatoes, strawberries, 60-day commercial cycles). |
| **Option B: 2-Pump "Self-Buffering" Simplified** *(Nutrient A + Nutrient B ONLY — No Acid at Home)* | 2 peristaltic pumps + EC probe *(pH probe optional as water-quality alert)* | **Viable for leafy greens & herbs (lettuce, basil, mint, arugula, coriander) for 14–21 days** *if* paired with **RO / bottled low-TDS drinking water (`EC < 0.20 mS/cm`, alkalinity `< 40 mg/L CaCO₃`)**. | **Eliminates household acid completely** (zero hazmat/CRC shipping friction, safer around kids & marble counters), **removes 1 pump + manifold complexity**, and simplifies refills to an ultra-clean A + B pair. | **Fails on hard/alkaline KSA tap water** (`> 0.4 mS/cm` drives pH `> 7.0` → Iron lockout). Not suitable for long-cycle tomatoes without frequent water swaps. Requires a **14–21 day RO tank refresh**. | **Kalaa Home / Leafy-Greens Core SKU** (captures 80%+ of home buyers with maximum safety & lower BOM). |
| **Option C: 1-Part Dry Solid / Pod Feeding** *(e.g., Gardyn manual scoop/pod)* | 0–1 pumps; single dry powder/tablet | Chemically compromised: Calcium + Sulfate/Phosphate cannot sit concentrated in wet form, and 1-part dry mixes dissolve slowly/cloudily in `20 °C` water or lack optimal $\text{Ca}:\text{P}$ ratios. | Cheapest dry shipping weight; zero liquid leakage risk. | Forces busy luxury customers/cafés to **manually measure scoops, stir clouds, and guess EC/pH**—high user-error rate and inconsistent harvests. | **Avoid.** Undermines Kalaa's automated luxury positioning vs. competitors. |

#### How Option B ("No-Acid" Self-Buffering Chemistry) Actually Works
In standard Formula 1 (`~95% NO₃⁻ : 5% NH₄⁺`), plant roots absorb negatively charged Nitrate ($\text{NO}_3^-$) and excrete hydroxide/bicarbonate ($\text{OH}^-/\text{HCO}_3^-$), steadily pushing pH upward. To hold `pH 5.6–6.4` **without pH Down acid**:
1. **Mandate Low-Alkalinity Water (`< 0.20 mS/cm`):** Standard KSA 5-gallon bottled drinking water (`100–130 ppm` TDS) or home RO water has negligible bicarbonate buffer to fight against.
2. **Tune the $\text{NO}_3^- : \text{NH}_4^+$ Ratio to `~85:15`:** Increasing Ammonium ($\text{NH}_4^+$) modestly (e.g., via Ammonium Sulfate or Monoammonium Phosphate in Part B, while keeping total $\text{NH}_4^+ \le 15\%$ to prevent tip burn/root stress) causes roots to release $\text{H}^+$ protons that neutralize $\text{NO}_3^-$ alkalinization.
3. **Include a Mild Dual-Phosphate Buffer in Part B:** Blending **Monopotassium Phosphate ($\text{KH}_2\text{PO}_4$, `pH ~4.5`)** with a small fraction of **Dipotassium Phosphate ($\text{K}_2\text{HPO}_4$)** creates a gentle mineral buffer centered around `pH 6.0–6.2`—holding leafy greens safely in the green zone for **2–3 weeks between simple RO water refreshes**.

#### Why Custom Matte-White Square 250 ml HDPE Cartridges Beat Bottles & Powders
- **Nespresso-Style Luxury UX:** Replacing translucent "lab-looking" 500 ml plastic bottles with **custom matte-white square `250 ml` opaque HDPE cartridges** (color-coded minimalist collar: `A` / `B` + optional `pH`) turns dosing into an effortless, hidden-dock cartridge click—looking like an espresso appliance rather than a garage grow tent.
- **Photoprotection & Precision:** Opaque matte-white HDPE blocks 100% of indoor LED/window UV light that otherwise degrades **Fe-DTPA chelates** into rusty iron precipitate.
- **Compact Shipping & Higher Perceived Value:** Doubling stock concentration from `100×` to **`200×`** (where salt solubility permits—e.g., `120 g/L` Calcinit in Part A, balanced `200×` Part B) or pairing `250 ml` twin cartridges cuts Harvest Club box volume/weight in half while preserving `85%+` gross margins.

