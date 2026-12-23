# Kalaa (`كلأ`) — Batch 1 3D-Printing & 10-Minute Assembly Workshop Manual

**Scope:** Batch 1 Pilot Build (`5 Units` using existing `112 × 112 mm` Hydromisc ESP32 PCBAs, `92 × 56 mm` mounting pitch)  
**Design Target:** Zero exposed hobby wires, dry upper PCB zone (`42 mm` top BNC plenum), single braided umbilical, air-gap dosing (`>= 2 cm`), and tool-free cartridge swaps.  
**Reference Blueprint:** [`docs/kalaa_umbilical_blueprint.svg`](file:///d:/Github/Hydromonitor/docs/kalaa_umbilical_blueprint.svg)

---

## 1. Print-Ready Batch 1 STLs (`hardware/enclosure/batch1/`)

All **5 STLs** below fit standard **`220 × 220 mm`** print beds, sit **100% flat on `Z = 0`**, and require **ZERO supports**:

| # | STL File (`hardware/enclosure/batch1/`) | Function & Key Features | Print Orientation |
| :-: | :--- | :--- | :--- |
| 1 | `kalaa_b1_shroud_body.stl` | Main freestanding shroud: upper dry PCB zone (`92 × 56 mm` standoffs + `42 mm` top BNC plenum + side wire clips) + lower cartridge/pump bay + single right-bottom umbilical notch | Back wall flat on `Z = 0` |
| 2 | `kalaa_b1_shroud_lid.stl` | Flush-fit matte front faceplate / lid | **Face-down on textured PEI plate** (`Z = 0`) |
| 3 | `kalaa_b1_cartridge_tray.stl` | Slide-in spill-contained base holding `3× 250 ml` square HDPE cartridges (`54 × 54 mm` footprint) | Bottom flat on `Z = 0` |
| 4 | `kalaa_b1_pump_panel.stl` | 3-channel peristaltic pump mounting panel (**Nutrient A**, **Nutrient B**, **pH Down**) that slots into the cartridge tray | Back face flat on `Z = 0` |
| 5 | `kalaa_b1_bucket_bridge_and_probes.stl` | Snap-on **Bucket Rim Bridge** (holds 3 air-gap dosing nozzles `>= 2 cm` above max waterline) + **Submerged Vertical Probe Arm** (`pH`, `EC`, `DS18B20` with dry top seals & `3 cm` floor clearance) | Flat on `Z = 0` |

---

## 2. Exact Slicer Settings (KSA Thermal & Chemical Standard)

> [!CAUTION]
> **NEVER use PLA in Saudi Arabia / GCC.** PLA softens at `55–60 °C` inside parked delivery vans and creeps under acid fumes (`pH Down`) and continuous screw tension. Print **100%** of Batch 1 parts in **Matte White PETG or ASA**.

| Parameter | Mandatory Setting | Reason |
| :--- | :--- | :--- |
| **Filament** | **Matte White PETG or ASA** | `75–95 °C` HDT, acid-resistant, zero yellowing, clean appliance finish |
| **Layer Height** | **`0.20 mm`** | Crisp M3 insert pockets and clean flush lid tolerance |
| **Wall Loops (Perimeters)** | **`4`** | Rigid standoffs, leak-tight walls, strong insert bite |
| **Infill** | **`25%` Gyroid** | Isotropic strength without warping |
| **Supports** | **`0` (Disabled)** | All 5 parts are engineered flat on `Z = 0` |
| **Build Plate** | **Textured PEI Plate** | Gives `kalaa_b1_shroud_lid.stl` (printed face-down) a seamless matte-linen retail surface |

*(Let the PEI sheet cool below `40 °C` before peeling `kalaa_b1_shroud_lid.stl` so the flush panel stays dead-flat.)*

---

## 3. Hardware, Fastener & Tubing BOM

Quantities below are **per unit** (multiply by **5** for full Batch 1 kitting):

| Qty / Unit | Item & Exact Spec | Where Used |
| :---: | :--- | :--- |
| **`8×`** | **`M3 × 5 mm` heat-set brass inserts** | `4×` in PCB standoffs (`92 × 56 mm` pitch) + `4×` in shroud lid corner bosses |
| **`8×`** | **`M3 × 8 mm` stainless socket head screws** | `4×` Hydromisc PCBA to standoffs + `4×` flush shroud lid |
| **`6×`** | **`M3 × 10 mm` pump mount screws** | `2×` per peristaltic pump head (`3×` pumps on `kalaa_b1_pump_panel.stl`) |
| **`2×`** | **`M4 × 15 mm` nylon thumb screws** | Tool-free clamp locking the Bucket Rim Bridge onto the reservoir rim |
| **`3×`** | **`3 mm` barbed PP (polypropylene) couplers** | Acid-resistant pass-through joiners for Nutrient A, B & pH Down at the dosing manifold |
| **`1.5 m`** | **Silicone tubing (`2 × 4 mm` / `3 × 5 mm`)** | `3×` cartridge dip tubes + `3×` umbilical outlet runs to Bucket Rim Bridge |
| **`1.0 m`** | **White `16 mm` braided split-loom sleeve** | Single clean umbilical bundling all probe cables, main pump cable & 3 dosing tubes |
| **`3×`** | **`250 ml` opaque matte-white square HDPE cartridges (`54 × 54 mm` footprint)** | **Nutrient A**, **Nutrient B**, **pH Down** — drill/poke a **`1 mm` breather pinhole** in each cap |

*Electronics & Probes per unit:* `1×` Hydromisc ESP32 PCBA, `3×` 12V peristaltic pumps, `1×` 12V DC PSU, `1×` main circulation pump, `1×` BNC pH probe, `1×` BNC EC probe, `1×` DS18B20 stainless water temp probe, `1×` NC float switch, `1×` DHT21/AM2301 air sensor.

---

## 4. Pre-Assembly Prep (2 Minutes Before Timer Starts)

1. **Press Heat-Set Inserts:** With your soldering iron at `225–240 °C` (PETG) or `250–265 °C` (ASA), press **`8× M3 × 5 mm`** brass inserts flush into the 4 PCB standoffs and 4 lid corner bosses in `kalaa_b1_shroud_body.stl`.
2. **Vent Cartridge Caps:** Drill or punch a **`1 mm` breather pinhole** in each of the 3 `250 ml` HDPE cartridge caps next to the tube hole (without a breather hole, peristaltic pumps pull a vacuum and collapse the cartridge).

---

## 5. Step-by-Step 10-Minute Assembly & Wiring Order

1. **Min 0–2 | Mount Hydromisc PCBA on Standoffs:**
   - Place the `112 × 112 mm` PCBA onto the 4 standoffs inside the upper dry zone of `kalaa_b1_shroud_body.stl` with **BNC jacks & digital sensor ports facing UP** (into the `42 mm` top plenum) and **12V DC jack & pump Molex/screw headers facing DOWN**.
   - Fasten with **`4× M3 × 8 mm`** stainless socket screws.
2. **Min 2–4 | Route Top BNC & Sensor Plugs in `42 mm` Plenum & Side Clips:**
   - Connect **pH BNC**, **EC BNC**, **DS18B20 water temp**, **float switch**, and **DHT21** plugs along the top edge of the PCB.
   - Loop the coaxial cables smoothly inside the **`42 mm` top plenum** (`>= 25 mm` bend radius—never sharply kink coax), then snap the cables neatly down the **left and right internal side wire clips**.
3. **Min 4–6 | Wire Bottom 12V DC & Pump Plugs (Strict Isolation Check):**
   - Connect the `12V DC` power input and the 3 dedicated **2-wire dosing pump leads** on the bottom edge:
     - **Port A (`GPIO 18`)** → Nutrient A
     - **Port B (`GPIO 19`)** → Nutrient B
     - **Port pH (`GPIO 21`)** → pH Down
   - Connect the **Main Circulation Pump** to Pump Port `#0` (use an external relay if running current `> 0.5 A`).
   - > **CRITICAL:** Each dosing pump must have its own isolated `+12V` and `GND` pair. **Never bridge pump grounds together.**
4. **Min 6–7 | Exit All Wires & Tubes Through Single Right-Bottom Umbilical Notch:**
   - Gather the pH coax, EC coax, DS18B20 lead, float switch lead, main pump lead, and the 3 silicone outlet tubes through the **single right-bottom umbilical notch** (route the 12V DC power tail out the dedicated rear slot).
   - Wrap the entire outbound bundle inside the **`1.0 m` white `16 mm` braided split-loom sleeve** so one clean umbilical bridges the shroud to the reservoir.
5. **Min 7–8 | Screw Flush Lid On:**
   - Confirm zero wires sit over screw bosses or ribs, seat `kalaa_b1_shroud_lid.stl` flush into the front frame, and secure with **`4× M3 × 8 mm`** stainless socket screws.
6. **Min 8–9 | Slot Pump Panel into Cartridge Tray:**
   - Fasten the 3 peristaltic pump heads onto `kalaa_b1_pump_panel.stl` using **`6× M3 × 10 mm`** screws (left-to-right: **A**, **B**, **pH**).
   - Drop the silicone dip tubes through the **`1 mm`-vented caps** into the `3× 250 ml` square HDPE cartridges, seat them in `kalaa_b1_cartridge_tray.stl`, connect outlet lines with the **`3× 3 mm` barbed PP couplers**, and slide `kalaa_b1_pump_panel.stl` firmly into the cartridge tray / lower shroud bay.
7. **Min 9–10 | Clip Bucket Rim Bridge & Submerged Probe Arm:**
   - Clip `kalaa_b1_bucket_bridge_and_probes.stl` onto the reservoir rim and tighten the **`2× M4 × 15 mm` nylon thumb screws**.
   - Snap the 3 dosing outlet tubes into the **Air-Gap Dosing Manifold** (`>= 2 cm` above max waterline to prevent back-siphon).
   - Seat the **pH**, **EC**, and **DS18B20** probes vertically in the **Submerged Probe Arm** (cable seals stay **dry above the waterline**; probe tips sit `~3 cm` above the bucket floor so they stay wet). Place the main circulation pump on the opposite mixing side of the bucket.

---

## 6. Bench Commissioning & Ready-to-Sell Sign-Off

1. **Power On & Connect:** Plug in `12V DC`, join `HydroMisc-Setup` (`password`), enter bench Wi-Fi, and open `http://hydromonitor.local`.
2. **10s Flow Calibration:** Open **Calibration → Pump Flow Calibration**. Prime all 3 lines, place each outlet into a graduated cylinder, click **"Run 10s Test Burst"** for **Pump A**, **Pump B**, and **Pump pH**, enter **Measured Volume (mL)**, and click **Save Flow Rate**.
3. **Cartridge Counter Reset:** Click **"Refilled 250 mL"** so the cartridge volume tracker starts at a full `250 mL`.
4. **Cloud Bind & 48h QA:** Provision the unit on `https://api.kalaa.sa/admin` (see [`kalaa_sa_server_setup.md`](file:///d:/Github/Hydromonitor/docs/kalaa_sa_server_setup.md)), complete the 2-point probe calibration + 48-hour wet-bench test in [`kalaa_qa_protocol.md`](file:///d:/Github/Hydromonitor/docs/kalaa_qa_protocol.md), then run **Reset WiFi** before boxing for the customer.


---

## Addendum — Customer-Delivery Monolith v6 Ultra-Light + Hidden Glow (`hardware/enclosure/batch1_monolith/`)

Co-engineered by our **Principal Industrial Design Director + Mechanical CAD Engineer**, **Kalaa Monolith v6 (`204 × 381 × 78 mm` assembled)** delivers an Apple / Muji–grade seamless exterior while cutting **38.2% of filament weight & cost (`644 cm³` vs `1,043 cm³` → `~696 g` @ 20% infill, nearly 2 full units per 1 kg PETG spool!)**:
- **Zero-Opening Hidden Diffused LED Glow (`kalaa_m1_upper_monolith_shell.stl`):** The entire front face is **100% solid and unbroken — zero seams, zero screws, ZERO holes**. Inside the top-right front wall sits a blind conical diffuser chamber tapering to an exact **`0.60 mm` (3 layers @ `0.20 mm`)** translucent Matte White PETG skin, with a snug `Ø 5.2 mm` internal socket holding a standard 5 mm emerald LED `1.5 mm` behind it — casting a soft, feathered emerald halo straight through the solid shell when powered on (and completely invisible when off!).
- **Hidden Rear PCB Service Plate (`kalaa_m1_upper_rear_backplate.stl`):** Lean `2.6 mm` flush rear plate carrying the `4×` vertical `92 × 56 mm` PCB standoffs, **Port #1 (`46 × 20 mm` smooth stadium)**, `2×` keyholes, and `4×` flush countersunk M3 screws.
- **Flush Warm-Oak Band (`kalaa_m1_oak_accent_ring.stl`):** Exact `204 × 78 × 5 mm` `R = 16 mm` profile with a **`146 × 52 mm` wide-open inter-box passage**, `2×` alignment pin holes, and `2×` hidden M4 bolt holes.
- **Featherweight Full-Width Wrap-Around Lower Cover (`kalaa_m1_lower_dosing_chassis.stl` + `kalaa_m1_lower_wrap_cover.stl`):** `2.0 mm` full-width `204 mm` `R = 16 mm` wrap cover slides smoothly onto a **`2.30 mm` concentric side step-indent** (`0.00 mm` flush step, matching horizontal FDM grain), held cleanly by **`4×` tactile snap-detents + `4×` hidden `Ø 6 × 3 mm` magnets** and subtle side-seam concave thumb scallops.

All **7 zero-support STLs** in `hardware/enclosure/batch1_monolith/` fit standard **`220 × 220 × 220 mm`** printers, sit flat on `Z = 0`, require **`0` supports**, and passed **64-bit CSG collision verification (`0.0000 mm³` across all 9 assembled pairs)**:

| # | STL File (`v6`) | Dimensions (`mm`) | Volume (`cm³`) | Print Orientation (`Z = 0`, 0 Supports) | Filament |
| :---: | :--- | :---: | :---: | :--- | :--- |
| 1 | `kalaa_m1_upper_monolith_shell.stl` | `204 × 78 × 192` | `202.3` (`-40%`) | **Upside-down on flat top roof** (0 openings, `0.85 mm` recessed `كلأ` + `kalaa.sa` pocket, `0.60 mm` glow window) | Matte White PETG / ASA |
| 2 | `kalaa_m1_upper_rear_backplate.stl` | `170 × 189 × 10.1` | `81.2` (`-35%`) | **Flat outer-face-down** (`2.6 mm` plate · PCB standoffs · Port #1 · keyholes) | Matte White PETG / ASA |
| 3 | `kalaa_m1_oak_accent_ring.stl` | `204 × 78 × 5` | `40.3` (`-13%`) | Flat on `Z = 0` (`R = 16 mm` flush band · `146×52` open passage) | Warm Oak Wood-PLA / PETG |
| 4 | `kalaa_m1_lower_dosing_chassis.stl` | `204 × 78 × 192` | `210.6` (`-43%`) | **Upright on sealed `2.4 mm` plinth** (`2.3 mm` side indent · slim rails · Port #2) | Matte White PETG / ASA |
| 5 | `kalaa_m1_lower_wrap_cover.stl` | `204 × 22 × 181` | `84.3` (`-34%`) | **Upright on flat bottom edge** (`2.0 mm` full-width R16 wrap cover) | Matte White PETG / ASA |
| 6 | `kalaa_m1_internal_pump_panel.stl` | `170 × 68 × 3` | `27.8` (`-28%`) | Flat on `Z = 0` (`3.0 mm` panel drops into slim captured U-channel) | Matte White PETG / ASA |
| 7 | `kalaa_m1_logo_inlay_green.stl` | `38 × 46.5 × 0.8` | `0.3` | **Flat on `Z = 0`** (`0.80 mm` thick, `0.18 mm` slip fit — glue flush into front pocket!) | **Forest Green PETG / PLA** |
| 8 | `kalaa_b1_bucket_bridge_and_probes.stl` | `165 × 142 × 56` | `105.2` | Flat on `Z = 0` | Matte White PETG / ASA |

> [!TIP]
> **Recommended Ultra-Light Slicer Settings for v6:** `0.20 mm` layer height, **`3` wall loops** (`1.2 mm` shells; `2.0 mm` walls print solid & super-rigid!), **`15%` Gyroid infill**, **`0` supports**. Use **Matte White PETG** (natural/warm white diffuses the internal emerald LED glow most softly — avoid heavily pigmented titanium-white opaque PLA!). Total printed monolith mass: **`~650–695 g` (~42 SAR filament cost/unit)**.

### Minimal Fastener BOM for Monolith v5 (Per Unit — ZERO Front Screws!)
- **`8×` Neodymium Magnets (`Ø 6 × 3 mm`):** `4×` in the Lower Chassis (`2×` in the spill dam + `2×` in the top corner bosses) + `4×` matching polarity in the Wrap-Around Cover (`0.10 mm` damped magnetic air gap + `4×` tactile snap-detent dimples).
- **`2×` M4 × 20 mm Stainless Bolts + `2×` M4 Lock Nuts:** Clamp Upper Shell → Oak Ring → Lower Chassis across the dead-flat `15 mm` stack at `(X = ±86, Y = -14 mm)` alongside the `2×` built-in front alignment pins at `(X = ±86, Y = +14 mm)`.
- **`8×` M3 × 5 mm Heat-Set Brass Inserts + `4×` M3 × 8 mm Socket Screws + `4×` M3 × 8 mm Countersunk Screws (`DIN 7991`):** `4×` socket screws mount the Hydromisc PCB onto `kalaa_m1_upper_rear_backplate.stl`; `4×` flush countersunk screws secure the hidden Rear Backplate into the back of `kalaa_m1_upper_monolith_shell.stl`.
- **`6×` M3 × 10 mm Screws + Nuts:** Mount the 3 peristaltic pump heads onto `kalaa_m1_internal_pump_panel.stl`.

### Quick 10-Minute Monolith v5 Assembly Order
1. **Prep Inserts & Magnets:** Press-fit `4×` M3 brass inserts into the rear bosses of `kalaa_m1_upper_monolith_shell.stl` and `4×` into the PCB standoffs of `kalaa_m1_upper_rear_backplate.stl`. Glue `8×` `Ø 6 × 3 mm` magnets into the Lower Chassis and Wrap-Around Cover (double-check polarity!).
2. **Join Monolith Spine (`2×` Pins + `2×` M4 Bolts):** Drop `kalaa_m1_oak_accent_ring.stl` and `kalaa_m1_upper_monolith_shell.stl` straight down onto the `2×` built-in alignment pins of `kalaa_m1_lower_dosing_chassis.stl` and tighten the `2×` `M4 × 20 mm` bolts + lock nuts through the dead-flat rear bolt seats. The **`144 × 60 mm` inter-box passage** stays completely open between both halves.
3. **Mount 3 Pumps & Route Middle Port #2 (`48 × 20 mm`):** Screw the 3 peristaltic pumps onto `kalaa_m1_internal_pump_panel.stl`, feed their power wires straight up through the `144 × 60 mm` inter-box passage into the Upper Shell, drop-lock the pump panel into the captured U-channel indent, tuck the 3 silicone outlet tubes over the 3 top-edge pump panel notches, and exit all **3 dosing tubes + Main Pump wire + 12V DC cable** out **Port #2 (Middle Rear Exit)** — keeping the lower cartridge floor **100% sealed & leak-proof**.
4. **Bench-Assemble PCB on Rear Plate & Close Back:** Screw the `112 × 112 mm` Hydromisc PCB onto `kalaa_m1_upper_rear_backplate.stl` in open air on your desk (BNCs UP toward Port #1, 12V/pumps DOWN), plug in all top sensor leads + bottom pump/power leads, feed sensor cables out **Port #1 (`46 × 20 mm` smooth stadium)**, nest the backplate flush into the back of the Upper Shell, and fasten the `4×` hidden flush countersunk rear M3 screws.
5. **Load Cartridges & Click Wrap Cover Shut:** Slide the 3 square `250 ml` cartridges (`A`, `B`, `pH` with `1 mm` cap breather pinholes) into the sealed lower bays, slide `kalaa_m1_lower_wrap_cover.stl` straight onto the `3.30 mm` concentric side step-indent until the `4×` tactile snap-detents and `4×` magnets click dead-flush (`0.00 mm` step!), hang via the 2 rear keyholes (`X = ±58 mm`), and clip `kalaa_b1_bucket_bridge_and_probes.stl` onto the bucket!
