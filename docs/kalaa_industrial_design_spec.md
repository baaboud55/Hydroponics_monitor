# Kalaa (كلأ) — Industrial Design & Enclosure Engineering Specification

**Document ID:** `KALAA-ID-SPEC-001`  
**Revision:** `1.0`  
**Status:** Production Blueprint (Batch 1 Immediate + Batch 2 Flagship Roadmap)  
**Target Environment:** GCC / KSA Residential Kitchens, Majlis & Living Spaces (`18–45 °C` ambient storage/transit, `22–28 °C` indoor operation, `15–80% RH`)  
**Design Ethos:** *Warm Daylight Botanical Furniture* — Warm Linen/Matte White (`RAL 9010`), Natural Oak/Walnut Accents, Forest Green Brand Trim (`#1E4D3B`), Zero Exposed Wires, Tool-Free 30-Second Customer Maintenance.

---

## 1. Executive Summary & Architectural Overview

Kalaa transitions Hydromonitor from an open-frame benchtop prototype into a kitchen-grade luxury appliance. Every mechanical, electrical, and fluidic subsystem is governed by three non-negotiable physical rules:

1. **Zero Exposed Hobby Hardware:** No visible jumpers, bare PCB edges, exposed screw terminals, zip ties, or dangling power bricks anywhere in customer view.
2. **Strict Wet / Dry Partitioning:** Electronics (`IP65`) always sit above the maximum hydraulic waterline behind a sealed dry partition, with **bottom-entry drip loops** on all cables.
3. **KSA Thermal & Chemical Resilience:** Zero PLA in production builds. All printed/molded internal fixtures use **PETG**, **ASA**, **ABS**, **PP**, or **HDPE** to survive `45–55 °C` Riyadh/Jeddah shipping vans and concentrated acid dosing (`pH Down`).

### Product Line Progression

| Phase | Product Form Factor | Volume | Primary Enclosure / Body Strategy | Target Unit Readiness |
| :--- | :--- | :--- | :--- | :--- |
| **Phase 0 (Immediate)** | **Kalaa Core Controller Retrofit** (for existing 5 Hydromisc PCBs) | 5–20 units | Off-the-shelf `IP65` ABS box + laser-cut acrylic faceplate + PETG internal sled + detached 3-bottle dosing bay | Immediate (1–2 weeks) |
| **Phase 1 (Batch 1 Turnkey)** | **Kalaa Counter / Rolling Horizontal Rack** (`650 × 350 × 1250 mm`) | 10–50 units | Matte-white PVC/Aluminum rolling cabinet + concealed 18L tank + 3-tier `75 mm` uPVC NFT channels + `4000K` LED bars | Fast-to-ship commercial launch |
| **Phase 2 (Batch 2 Flagship)** | **Kalaa Studio / Vertical Living Tower** (24–30 pods) | 50–100 (pilot) → 500+ (scale) | Rotomolded/thermoformed linen cylinder + natural oak rim + dual anodized LED bars + downward AI camera perch → Injection molding | Flagship retail & hospitality scale |

---

## 2. Current Hardware Baseline & Failure Mode Audit

Inspection of the existing prototype CAD scripts (`hardware/enclosure/generate-custom-enclosure.js` and `hardware/enclosure/generate-all-in-one-station.js`) establishes the exact mechanical footprint of the **5 existing Hydromisc PCBs** and current 3D-printed station:

### Verified Existing Hydromisc Mechanical Envelope

| Parameter | Measured Spec in Current CAD | Engineering Implication |
| :--- | :--- | :--- |
| **Enclosure Outer Footprint** | `116.0 × 116.0 × 30.0 mm` (`2.0 mm` wall, `R4 mm` corners) | Compact square controller footprint; fits easily inside standard `IP65` enclosures |
| **PCB Mounting Hole Pattern** | 4× holes at `±46.0 mm (X) × ±28.0 mm (Y)` → **`92.0 × 56.0 mm` pitch** | Standard symmetric rectangular bolt pattern; accepts M3 hardware (`Ø2.8 mm` pilot / M3 heat-set insert) |
| **PCB Clearance Height** | `7.5 mm` standoff height; `18.5 mm` port window height (`Z = 7.0–25.5 mm`) | Total board + tall connector stack height fits comfortably within `~26 mm` Z-envelope |
| **Connector Faces** | Open `96.0 × 18.5 mm` cutouts on **Front (`Y = 0`)** and **Back (`Y = 116 mm`)** | Molex pump headers, DC barrel jack, and BNC probe jacks sit on opposite edges |
| **Pump Array Plate** | `220.0 × 62.0 × 3.2 mm`, 4 pumps at `55.0 mm` pitch (`Ø36.2 mm` bore, `44 mm` screw cross) | Peristaltic heads can be remounted cleanly onto a separate wet-bay dosing shelf |
| **Bottle Thread Interface** | `3-start 29/25` water bottle thread (`Ø29 mm` neck), `55.0 mm` center-to-center | Compatible with standard PET/HDPE reagent necks or upgraded GL45/29-25 collars |
| **Sensor Probe Arm** | `155 mm` drop arm; pH (`Ø12.6 mm`, `Y = 14/85`), EC (`Ø12.6 mm`, `Y = 40/95`), DS18B20 (`Ø6.4 mm`) | Existing probe diameter tolerances (`12.6 mm` BNC epoxy body) are proven and retained |

### Why the Bare 3D-Printed Enclosure Fails Commercial Deployment

1. **Zero Ingress Protection (`IP20` at best):** Two `96 × 18.5 mm` open windows leave live `12V/24V` DC rails, MOSFET drivers, and BNC shields directly exposed to nutrient mist, splashing during tank refills, and kitchen humidity.
2. **Porous Layer Lines & Capillary Wicking:** Unsealed FDM prints trap nutrient salts and foster algae/mold growth along horizontal layer seams; `0.4 mm` snap-fit lids lack compression gaskets.
3. **Top/Side Moisture Tracking:** Placing the PCB directly above the pump plate and reservoir rim (`generate-all-in-one-station.js`) invites condensation and accidental spill ingress down BNC or pump cables straight onto the PCB.
4. **PLA Thermal Creep in KSA:** Standard PLA softens at `55–60 °C`—exceeded inside parked delivery vehicles or sunlit balconies in Riyadh/Dammam, causing standoff sag and mortise-slot loosening.
5. **Acid Corrosion Risk:** Phosphoric/nitric `pH Down` fumes and micro-drips degrade exposed copper traces, unplated brass terminals, and brittle polymers when dosing bottles sit directly beneath an unsealed PCB.

---

## 3. Redesign of the Controller Enclosure (Batch 1 — 5 to 20 Units)

For the **5 existing Hydromisc PCBs** (and first 20 commercial units), do **not** tool custom injection molds or ship bare FDM boxes. Wrap the existing PCB inside a certified **off-the-shelf IP65 ABS electrical enclosure** upgraded with a precision laser-cut brand faceplate, a PETG internal sled, bottom-only cable glands, and a **physically separate 3-bottle dosing bay**.

### 3.1 Enclosure Selection & Internal Packaging

| Option | Off-the-Shelf Box Size (Outer) | Approx. Inner Usable Space | Use Case |
| :--- | :--- | :--- | :--- |
| **Compact Spec (Recommended)** | **`200 × 120 × 75 mm`** (ABS IP65, e.g., Hammond/SZOMK/Gainta) | `~190 × 110 × 65 mm` | Hydromisc PCB (`~108 × 72 mm` w/ connectors) + internal BNC/Molex bend radius + bottom glands |
| **Expanded Spec (With Internal PSU)** | **`220 × 170 × 80 mm`** (ABS IP65) | `~210 × 160 × 70 mm` | Hydromisc PCB + internal `24V/12V` Mean Well medical/industrial PSU + relay module |

#### Internal PETG Mounting Sled (`KALAA-SLED-V1`)
Instead of drilling new holes through the waterproof back wall for every PCB revision, print a rigid `3.0 mm` **PETG (or ASA) adapter sled**:
* **Outer footprint:** Matches the IP65 box's internal corner mounting bosses (`M4` screws into brass inserts in the box base).
* **PCB bosses:** Four `7.5 mm` tall standoffs at the exact **`92.0 × 56.0 mm`** Hydromisc pitch (`X = ±46.0 mm`, `Y = ±28.0 mm`), fitted with **`M3 × 5 mm` brass heat-set inserts**.
* **Orientation:** Mount the PCB **vertically** inside the cabinet with the **DC power and Molex pump headers facing DOWNWARD** toward the bottom cable glands, and the BNC probe connectors routed via short internal `RG174/RG316` right-angle pigtails to bottom bulkhead glands (or looped smoothly inside the `200 mm` height with `≥ 25 mm` bend radius).

### 3.2 Luxury Branded Faceplate & Indicator Trim

To convert an industrial electrical box into a Kalaa consumer product:
* **Outer Lid Overlay:** `2.0 mm` or `3.0 mm` laser-cut **cast acrylic** bonded to the IP65 lid recess with `3M VHB 4910` closed-cell waterproof tape.
* **Colorway:**
  * Primary face: **Matte Warm Linen / Off-White** (`RAL 9010` matte acrylic, non-glare satin finish).
  * Accent stripe / recessed badge: **Kalaa Forest Green** (`#1E4D3B`) inlay with crisp white/gold laser-engraved bilingual mark (`كلأ | KALAA`).
* **Diffused Status Window:** A single `Ø8 mm` frosted-acrylic light-pipe lens centered above the logo transmits the ESP32 RGB status LED softly (Breathing Warm White = Nominal, Amber = Refill Tank, Soft Coral = pH/EC Alert)—eliminating harsh exposed diode glare.
* **Concealed Lid Screws:** Use plastic corner screw-cover caps color-matched to Warm Linen so the front face reads as a seamless architectural panel.

### 3.3 The Bottom-Entry Drip-Loop Rule & Gland Schedule

> **MANDATORY ENGINEERING RULE:** **Zero penetrations** are permitted on the top face, left/right side faces, or front lid of the IP65 controller enclosure. **100% of electrical and sensor cables enter exclusively through the bottom face.**

```text
   IP65 CONTROLLER BOX (Mounted Vertically on Dry Partition Wall)
   +-------------------------------------------------------+
   |  [Kalaa Matte-White + Forest Green Acrylic Faceplate] |
   |                                                       |
   |      +---------------------------------------+        |
   |      |  Hydromisc PCB on PETG Sled (92x56mm) |        |
   |      |  (Mounted >= 150mm above max water)   |        |
   |      +---+---------------+---------------+---+        |
   |          |               |               |            |
   +----------+---------------+---------------+------------+
          [PG9 Gland]     [PG7 Gland]     [PG7 Gland]   <-- Bottom Face ONLY
              |               |               |
              \               |               /
               \___       ____|____       ___/   <-- Mandatory 40mm+ U-Shaped
                   \_____/         \_____/           DRIP LOOP (lowest point
                      |               |              below gland & cabinet base)
               (Water droplets fall off loop apex — NEVER track into PCB)
```

| Gland / Fitting | Qty | Thread & Seal Spec | Cable / Function |
| :--- | :---: | :--- | :--- |
| **`PG9` Nylon/Brass Gland (IP68)** | 1 | `Ø4.0–8.0 mm` EPDM seal | `24V DC` Main Power In + Upper LED Canopy Harness (or split into 2× `PG7`) |
| **`PG7` Nylon Gland (IP68)** | 2 | `Ø3.5–6.5 mm` EPDM seal | Peristaltic Pump Motor Bundle (4-channel shielded harness) + Circulation Pump / Float Switch |
| **Multi-Hole `PG11` / `M20` Split-Seal Gland** | 1 | `3 × Ø4.5 mm` silicone insert | pH Probe coax, EC Probe coax, DS18B20 stainless probe lead (keeps BNC plugs **inside** the dry IP65 box via bulkhead coupler or internal pigtail—zero corroded BNCs!) |
| **Pressure-Equalization Vent (`M12` ePTFE)** | 1 | IP68 breathable membrane | Prevents vacuum condensation inside sealed box during Riyadh day/night thermal swings |

### 3.4 Detached 3-Bottle Dosing Cartridge Bay

In the legacy prototype, 4 bottles hung off the front of the PCB box (`generate-all-in-one-station.js`). For Kalaa Batch 1, **separate the chemical bay completely from the electronics**:

* **Active Channels:** **3 active dosing cartridges** (Nutrient A, Nutrient B, pH Down). The 4th Hydromisc pump channel remains populated on the pump shelf with a clean **blanked silicone plug** (reserved for future `Cal-Mag` / `H2O2` / `pH Up` upgrade).
* **Pump Shelf Architecture:** Retain the proven `55.0 mm` pump spacing and `Ø36.2 mm` / `44 mm` 4-bolt mounting geometry from `flat_pump_plate.stl`, fabricated in `3.0 mm` **white powder-coated aluminum** or **`3.2 mm` PETG/ABS** mounted inside the **wet bay**, directly above the dosing bottles and below a vented removable splash cover.
* **Color-Coded Quick-Swap Bottles (`250–500 ml` HDPE, `29/25` or `GL28` neck):**
  * **Channel 1 — Emerald Green Collar/Label:** **Nutrient A (كلأ A)**
  * **Channel 2 — Teal Collar/Label:** **Nutrient B (كلأ B)**
  * **Channel 3 — Amber UV-Block Bottle + Coral Collar:** **pH Down (خافض الحموضة)**
* **Pass-Through & Spill Tray:** Food-grade platinum-cured silicone tubing (`3 × 5 mm` ID/OD) passes through snug EPDM bulkhead grommets into a slide-out **HDPE/PP Acid Spill Containment Tray** (`≥ 550 ml` catch volume, ribbed bottom so bottles never sit in spilled liquid).

---

## 4. Batch 1 Turnkey Product — "Kalaa Counter / Rolling Horizontal Rack"

Designed for immediate small-batch manufacturing (10–50 units) using local GCC aluminum extrusion, CNC-routed PVC/HPL panels, and off-the-shelf food-grade uPVC hydroponic channels.

### 4.1 Overall Dimensional Envelope & Ergonomics

* **Overall Dimensions:** **`W 650 mm × D 350 mm × H 1250 mm`**
* **Footprint:** Fits standard kitchen wall alcoves, breakfast nooks, or apartment balconies (`0.23 m²` floor area).
* **Mobility:** 4× **`50 mm` heavy-duty lockable dual-wheel furniture casters** (white/gray non-marking TPU tread, rated `40 kg/caster` = `160 kg` total static capacity; dry weight `~24 kg`, operating wet weight `~44 kg`).
* **Plant Capacity:** **15 to 18 plant sites** (3 tiers × 5–6 net-cup sites at `100 mm` center-to-center spacing, `Ø50 mm` net-pot openings).

### 4.2 Structural & Aesthetic Architecture

```text
   KALAA COUNTER — FRONT & SIDE ENGINEERING ELEVATION (W 650 x D 350 x H 1250 mm)
   =================================================================================

      <-------------- 650 mm -------------->          <--- 350 mm --->
   +------------------------------------------+      +----------------+
   |  [Brushed Anodized Aluminum Canopy Hood] |      |  [LED Bar 3]   |  H: 1250mm
   |  ===== 4000K Full-Spectrum LED Bar 3 === |      |   (Hidden wire |
   |     (O)   (O)   (O)   (O)   (O)   (O)    |      |    in post)    |
   |  [=== Tier 3: 75mm White uPVC NFT ===>]  |      |   [Tier 3]     |
   |  ===== 4000K Full-Spectrum LED Bar 2 === |      |                |
   |     (O)   (O)   (O)   (O)   (O)   (O)    |      |   [Tier 2]     |
   |  [<=== Tier 2: 75mm White uPVC NFT ===]  |      |                |
   |  ===== 4000K Full-Spectrum LED Bar 1 === |      |   [Tier 1]     |
   |     (O)   (O)   (O)   (O)   (O)   (O)    |      |                |
   |  [=== Tier 1: 75mm White uPVC NFT ===>]  |      |   (S-Curve     |
   |                        | (Gravity Drain) |      |    Return)     |
   +========================|=================+      +================+  H: 430mm
   |  +------------------+  v  +-----------+  |      | [DRY] | [WET]  |
   |  | IP65 CONTROLLER  |     |  3x DOSING|  |      |  PCB  |  18L   |
   |  |   (Dry Wall)     |     |  BOTTLES  |  |      |  BOX  |  TANK  |  420mm
   |  +------------------+     | [A][B][pH]|  |      |       |        |  Cabinet
   |  |  Magnetic/Hinged |     +-----------+  |      | [PUMP | [SPILL |
   |  |  Matte-White Door|     | 18L TANK  |  |      |  BAY] |  TRAY] |
   |  +------------------+     +-----------+  |      +----------------+  H: 60mm
   +-----(O)--------------------------(O)-----+      +--(O)------(O)--+  H: 0mm
                  50mm Lockable Casters
```

#### A. Upper Growing Canopy (`H: 430 – 1250 mm`)
* **Vertical Uprights:** Twin or quad **`25 × 25 mm` brushed clear-anodized 6063-T5 aluminum square hollow uprights** (or `3030` closed-slot architectural extrusion with flush snap-in PVC slot covers).
  * **Concealed Wiring:** All `24V DC` LED power lines and return drain tubes run **inside** the hollow aluminum uprights or rear vertical chase—zero zip-tied external cords.
* **Growing Channels (S-Curve NFT):**
  * 3 tiers of **`75 mm` food-grade white uPVC NFT channels** (or `80 × 50 mm` flat-bottom gullies with removable snap-off lids for effortless post-harvest root sanitizing).
  * **Hydraulic Path:** Circulation pump lifts nutrient water up a concealed `12 mm` opaque black silicone riser inside the rear-left upright to **Tier 3 (top)** → gentle **`1.8%` slope (`~10 mm` drop across `550 mm`)** → silicone S-bend elbow to **Tier 2** → S-bend to **Tier 1** → silent submerged return tube (`extends below tank waterline`) to eliminate splashing noise.
  * **Vertical Pitch:** `260 mm` tier-to-tier spacing (`200 mm` clear grow height below each LED bar), ideal for basil, mint, coriander (كزبرة), parsley (بقدونس), baby kale, and compact butterhead lettuce.
* **Lighting System:**
  * 3× recessed **`4000K` Warm-Daylight Full-Spectrum LED bars** (`18–22W` each, `CRI ≥ 90`, `PPFD 220–280 µmol/m²/s` at canopy, `IP65` silicone-sleeved aluminum heat-sink bar).
  * Mounted flush beneath slim brushed-aluminum glare shields angled `10°` inward so light bathes the plants rather than glaring into the customer's eyes.

#### B. Bottom Rolling Cabinet — Concealed Utility Bay (`W 650 × D 350 × H 370 mm` box + `60 mm` caster plinth)
* **Cabinet Shell:** `15 mm` **Matte-White High-Density PVC Foam Board (Celuka)** or **powder-coated `1.5 mm` 5052 aluminum** with a warm natural **oak-laminate top deck** (`18 mm` moisture-sealed compact HPL/phenolic core) that forms a crisp wipe-clean tray beneath Tier 1.
* **Internal Wet / Dry Bulkhead Architecture:**

```mermaid
flowchart LR
    subgraph DRY["DRY ZONE (Left Bay - Partitioned)"]
        PSU["24V/12V PSU (IP67)"] --> PCB["IP65 Kalaa Controller Box"]
        PCB -->|"Bottom Drip Loops"| GLANDS["PG7/PG9 Bottom Glands"]
    end

    subgraph WET["WET ZONE (Right Bay - Spill Contained)"]
        PUMPS["Peristaltic Pump Shelf (3 Active + 1 Spare)"]
        BOTTLES["3x Dosing Bottles (A / B / pH) in HDPE Spill Tray"]
        TANK["18L Opaque Food-Grade HDPE Reservoir"]
        CIRC["24V Quiet Circulation Pump on Silicone Mounts"]
        PROBES["Weighted Probe Sump Cup (pH / EC / Temp)"]
    end

    GLANDS -->|"Pump Harness"| PUMPS
    GLANDS -->|"24V Feed"| CIRC
    GLANDS -->|"Probe Coax"| PROBES
    BOTTLES -->|"3x5mm Silicone"| PUMPS
    PUMPS -->|"Dosing Drop Lines"| TANK
    CIRC -->|"12mm Opaque Riser"| NFT["3-Tier 75mm NFT Canopy"]
    NFT -->|"Submerged Return"| TANK
```

* **Concealed Components Inside Cabinet:**
  1. **18L Food-Grade Reservoir (`~320 × 280 × 240 mm`):** Opaque white HDPE tank (blocks 100% light to stop algae) with a **front-tilting fill funnel** or **slide-out drawer glide** and an internal **minimum-waterline optical/float switch**.
  2. **IP65 Kalaa Controller Box:** Bolted vertically to the left **Dry Partition Wall** at `Z = 240–360 mm` above floor (entirely above the `240 mm` tank rim!).
  3. **3× Dosing Bottles (`3 × 350 ml` or `500 ml`):** Seated in a removable **acid-resistant PP/HDPE drip tray** in front-center for instant swap; color-coded caps (`Emerald = A`, `Teal = B`, `Amber = pH Down`).
  4. **Main Circulation Pump:** `24V DC` brushless quiet submersible pump (`800 L/h`, `2.5 m` head) sitting on `Shore 40A` silicone suction/isolation feet inside the reservoir.
* **30-Second Customer Service Door:**
  * Full-width **matte-white front door** with dual concealed **110° soft-close hinges** and **push-to-open magnetic latches** (or recessed oak finger-pull groove).
  * Opening the door reveals a clean service graphic inside the door liner: *"1. Pull Tank to Refill | 2. Twist Bottle to Swap | 3. Done."* Zero exposed wires—all harnesses run behind a removable service shroud.

---

## 5. Future Flagship Product — "Kalaa Studio / Vertical Living Tower" (Batch 2 Scale)

Inspired by architectural cylindrical living furniture (Gardyn / Studio aesthetic), **Kalaa Studio** elevates indoor growing into a centerpiece sculpture for modern Saudi homes, majlis lounges, and boutique offices.

### 5.1 Industrial Design & CMF (Color, Material, Finish)

* **Silhouette:** Sculptural matte-linen cylinder base (`Ø420 mm × H 360 mm`) crowned by a **24–30 pod vertical column** (`Ø220 mm`) rising to **`H 1480 mm`**, flanked by **dual ultra-slim anodized aluminum LED light bars** (`18 × 12 mm` profile).
* **CMF Palette:**
  * **Base Drum & Pod Rings:** Matte **Warm Linen** (`RAL 9010` / `#F5F2EB`, fine bead-blasted `MT-11010` mold texture) — resists fingerprints and blends with limestone, travertine, and oak interiors.
  * **Top Rim Accent Ring:** CNC-turned **Natural European Oak or American Walnut** collar (`18 mm` thick), sealed with food-safe matte waterborne polyurethane (`2K matte PU`).
  * **Light Bars & Hardware:** **Champagne Silver** or **Warm Brushed Aluminum** anodizing with recessed `4000K` high-CRI (`Ra ≥ 92`) optical diffusers.

```text
   KALAA STUDIO — FLAGSHIP VERTICAL TOWER (Batch 2: 24-30 Pods)
   =============================================================

         [35 SAR Clip-On AI Camera Perch] (Downward Plant-Only FOV!)
                 \
     +============*=======================+
     |  ||         \ (35-45 deg down)  || |   <-- Dual Slim Anodized
     |  ||       [=== Rain Crown ===]  || |       4000K LED Light Bars
     |  ||      (P)   (P)   (P)   (P)  || |
     |  ||       |   Tier 5 (5 pods)   || |   <-- Twist-Lock Modular
     |  ||      (P)   (P)   (P)   (P)  || |       Plant Column
     |  ||       |   Tier 4 (5 pods)   || |       (5 Tiers x 5-6 pods
     |  ||      (P)   (P)   (P)   (P)  || |        = 25-30 total sites)
     |  ||       |   Tier 3 (5 pods)   || |
     |  ||      (P)   (P)   (P)   (P)  || |
     |  ||       |   Tier 2 (5 pods)   || |
     |  ||      (P)   (P)   (P)   (P)  || |
     |  ||       |   Tier 1 (5 pods)   || |
     +--++-----------------------------++-+
     |  [=== Natural Oak Rim Accent ===]  |   <-- Lift-Off Refill Hatch
     |                                    |
     |   Warm Linen Cylindrical Planter   |   <-- 28L Integrated Tank
     |   Base (Dia 420mm x H 360mm)       |       + Sealed Center Dry Core
     |   [Front Magnetic Service Hatch]   |       (IP65 PCB + 3x Dosing)
     +------------------------------------+
```

### 5.2 Built-In Privacy-First AI Vision Camera Perch (`~35 SAR` BOM)

* **Mounting Architecture:** An anodized aluminum **clip-on saddle perch** integrated at the top cross-brace of the right LED bar (`H ~1380 mm`), powered via a concealed `5V` USB-C / twisted-pair line inside the light bar extrusion.
* **Camera Module:** Low-cost `ESP32-S3-CAM` / `OV2640/OV5640` or `USB-UVC` micro-board (`~35 SAR` landed BOM) inside a pill-shaped ASA housing.
* **GCC Home Privacy Guarantee (Critical Mechanical Feature):**
  * **Fixed `40°` Downward Mechanical Cant + Deep Optical Hood:** The camera lens is physically recessed behind a `12 mm` cowl aimed strictly downward at the central pod column. The room behind or beside the tower is **physically occluded from the lens field of view**, protecting family privacy inside Saudi homes while capturing crisp daily germination timelapses and leaf chlorosis/tip-burn diagnostics.
  * **Physical Slide Shutter:** Integrated mechanical privacy slider over the lens for user peace of mind.

### 5.3 Modular Column Architecture & Tooling Transition Roadmap

* **Twist-Lock Pod Column:** 5 stacked cylindrical ring modules (`Ø210 mm`, `H 180 mm` per tier), each holding 5–6 angled net-pod collars (`45°` upward pocket). Quarter-turn bayonet locks with `EPDM` O-rings seal water trickle inside the core; a central `20 mm` riser feeds a top **rain-crown distribution plate** that trickles nutrient solution evenly across root zones.
* **Scale Manufacturing Path:**

| Scale Stage | Volume | Base Reservoir | Column & Pod Rings | Wood Accent | Controller Housing |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Pilot Batch** | **50–100 units** | **Rotomolded** food-grade LDPE/PP (`28L`) + thermoformed matte HIPS outer skirt | **Vacuum-thermoformed** ABS shells + **SLS/MJF Nylon PA12** pod collars | Local **5-axis CNC** Oak/Walnut ring | Custom CNC-milled `IP65` enclosure or Batch 1 `IP65` core |
| **Mass Scale** | **500+ units** | Multi-cavity **Injection Molded PP** inner tank + **ABS/ASA** cosmetic shell | **Injection Molded PP/ABS** identical twist-lock tier rings (1 shared family mold!) | CNC + automated turning / wood-grain IMD | Integrated **UL94-V0 ABS** snap-fit IP65 cartridge |

---

## 6. Design for Reliability, Hygiene & Safety Checklist

Every Batch 1 and Batch 2 unit must pass all 12 verification gates prior to customer delivery:

| # | Safety / Reliability Domain | Mandatory Engineering Control | Verification Criterion |
| :---: | :--- | :--- | :--- |
| **1** | **Waterline Separation** | IP65 Controller Box mounted on a solid dry partition **above** maximum reservoir overflow level (`Z_pcb ≥ Z_tank_max + 40 mm`). | Flooded tank overflow never reaches PCB enclosure or glands. |
| **2** | **Bottom-Entry Drip Loops** | 100% of cable glands (`PG7`/`PG9`) exit the bottom face; every cable dips ≥ `40 mm` below gland collar before routing sideways. | Direct water spray on cabinet frame runs off loop apex with zero ingress. |
| **3** | **Acid-Spill Containment** | 3 dosing bottles (`pH Down`, A, B) sit inside a seamless removable **HDPE/PP tray** holding **≥ 110% (`550 ml`)** of the largest single bottle (`500 ml`). | Complete rupture of 1 full pH Down bottle stays 100% inside tray; zero contact with metal chassis or electronics. |
| **4** | **Probe Wet-Bulb Retention** | **Constant-Level Probe Sump Cup** (or `U-trap` pocket on `inside_bucket_sensor_arm.stl` bottom): keeps `pH` glass bulb & `EC` tip submerged in `~25 ml` of solution even when main tank hits empty cutoff. | Prevents pH glass junction dry-out and calibration failure during 48-hour low-water events. |
| **5** | **Pump Acoustic Isolation** | Circulation pump mounted on `Shore 40A` silicone vibration feet + `150 mm` soft `12 mm` platinum-cured silicone decoupling hose before rigid uPVC riser. | Operating SPL **≤ 34 dBA** measured at `1.0 m` (quieter than a modern refrigerator). |
| **6** | **Submerged Return Silencing** | NFT drain hose terminates `30 mm` **below** minimum tank operating waterline (with a tiny `2 mm` anti-siphon pinhole above water). | Zero trickling/splashing noise in quiet living rooms; zero back-siphon on pump off. |
| **7** | **Peristaltic Check Valves** | Inline **silicone duckbill / Viton check valves** on all 3 dosing discharge tips (positioned above tank max waterline). | Zero gravity siphoning of concentrated nutrients/acid into reservoir when pumps are idle. |
| **8** | **Zero-Light Algae Shielding** | Opaque white/black dual-wall HDPE tank (`< 0.1%` light transmission), opaque black silicone tubing (`OD 5–16 mm`), light-tight net-cup foam collars. | Zero green algae biofilm in reservoir or tubing after 90 days under `4000K` LED operation. |
| **9** | **KSA Thermal & UV Rating** | All internal plastic brackets/sleds in **PETG**, **ASA**, or **PA12** (`HDT ≥ 70 °C`); zero PLA anywhere in product. Silicone tubing rated `-40 to +180 °C`. | No structural creep after `72 hr` soak test at `55 °C` (simulated summer delivery van). |
| **10** | **PCB Environmental Armor** | Apply **acrylic/silicone conformal coating** (e.g., MG Chemicals `419D` or `422C`, masking connectors/switches) on all 5 Hydromisc PCBs before sled assembly. | Survives `85% RH` condensing humidity cycle without dendritic corrosion on `3.3V/24V` rails. |
| **11** | **Electrical Safety & Fuse** | External `UL/CE/SASO` certified `24V DC` Class II power adapter (`≤ 60W` SELV safe low voltage inside cabinet); inline `3A` blade/resettable PTC fuse inside IP65 box. | Zero mains `230V AC` inside wet cabinet; touch-safe `24V DC` throughout customer-accessible zones. |
| **12** | **30-Second Serviceability** | Tool-free magnetic front door, color-coded quick-twist dosing caps (`Emerald/Teal/Amber`), and pull-out tank handle. | New user refills tank and swaps a bottle in `< 30 s` without tools or touching any wire. |

---

## 7. Immediate Action Plan for the 5 Existing Hydromisc PCBs

1. **Order 5× `200 × 120 × 75 mm` IP65 ABS Enclosures** (smooth lid, internal brass mounting bosses) + `15× PG7` + `5× PG9` + `5× M12 ePTFE` vent plugs + `5×` internal BNC bulkhead pigtails.
2. **Print 5× `KALAA-SLED-V1` in White/Green PETG** (`92.0 × 56.0 mm` M3 brass heat-set standoff pattern, `7.5 mm` height) to drop the existing PCBs straight in without modifying board layouts.
3. **Laser-Cut 5× Faceplates** (`2 mm` matte-white acrylic + `1.5 mm` forest-green Kalaa badge inlay) and bond with `3M VHB`.
4. **Conformal-Coat the 5 PCBs** and install into the dry partition wall of the first **Batch 1 Kalaa Counter (`650 × 350 × 1250 mm`)** prototypes.
