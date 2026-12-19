# Kalaa (كلأ) — Rev 2 Custom PCB Cost-Down Spec, Enclosure & SASO/CST Roadmap
**Sprint 4 Engineering Handoff Specification — Batch 2 (50–100 Units)**

> [!IMPORTANT]
> **Objective:** Replace the oversized Batch 1 Hydromisc board (**460 SAR/unit**) with a purpose-built, isolated, manufacturable **Kalaa Rev 2 PCBA** targeting **< 110 SAR/unit** at **Qty 100** via JLCPCB Turnkey SMT, while permanently eliminating pump ground-loop noise, the `960 KB` LittleFS flash ceiling, and exposed screw-terminal wiring errors.

---

## 1. System Cost-Down Target (Batch 1 vs. Batch 2 @ Qty 100)

| Subsystem | Batch 1 (`Hydromisc`) | Batch 2 (`Kalaa Rev 2` Target) | Cost Impact |
| :--- | :--- | :--- | :--- |
| **PCBA (PCB + Components + SMT)** | **460.00 SAR** | **~95.00 SAR (< 110 SAR)** | **-79% PCBA cost** |
| **Unused Actuator Channels** | 16-bit `74HC595` (15 outputs, 10 unused) | Right-sized 8 outputs (direct GPIO) | Eliminates shift register & dead silicon |
| **Main Pump Capacity** | `0.5 A` max (needs external relay) | **2× 5 A** onboard protected outputs | Removes external relay module & wiring |
| **Flash / LittleFS Partition** | 4 MB ESP32 (`960 KB` LittleFS cap) | **ESP32-S3-WROOM-1 (8 MB / 16 MB)** | Bilingual PWA + OTA A/B + TLS headroom |
| **pH / EC Noise Immunity** | Non-isolated ESP32 ADC (ground-loop prone) | **Galvanically Isolated AFE + ADS1115 16-bit** | Zero pump interference on pH/EC |
| **Mechanicals & Connectors** | Open board + raw screw terminals | **IP65 ABS Box + CNC Faceplate + Keyed GX12/M12** | Plug-and-play customer installation |

---

## 2. Electrical & Functional Architecture

### 2.1 MCU, Memory & Power Architecture
- **MCU Module:** Pre-certified **`ESP32-S3-WROOM-1-N16R8`** (16 MB QSPI Flash + 8 MB Octal PSRAM) — or `N8` (8 MB Flash) minimum.
  - **Why ESP32-S3-WROOM-1:** Eliminates the `960 KB` LittleFS bottleneck (supports full bilingual Arabic/English PWA + dual OTA partitions + TLS certificates) and carries **modular FCC / CE / RED RF certification** to streamline Saudi **CST** type approval.
- **Primary Input Power:** `12 V DC` (`5 A` / `60 W`) via locking barrel jack / 2-pin panel connector from an **external UL/CE/SASO-certified 12V 5A DC power brick** (**zero AC mains inside enclosure**).
- **Input Protection:** Reverse-polarity P-MOSFET (or Schottky `SS54` + TVS `SMBJ15A` + `6 A` resettable polyfuse).
- **Digital Power Rails:**
  - `12 V → 5 V @ 2 A` synchronous buck converter (e.g., `TPS54302` / `MP2315`) feeding the 5V rail, camera header, and isolated DC-DC module.
  - `5 V → 3.3 V @ 1 A` LDO (`AMS1117-3.3` or low-noise `AP2112K-3.3` / buck) dedicated to `ESP32-S3` + digital peripherals (`22 µF + 100 nF` decoupling near `3V3` pins).
- **Programming & Diagnostics:** Native USB-C (`GPIO19/20` USB D-/D+ with `USBLC6-2SC6` ESD diode) + `BOOT`/`RESET` tactile switches + 1× WS2812B/bi-color status LED piped to the CNC faceplate.

### 2.2 Right-Sized Power Output Stage (8 Protected Channels)
Replaces the legacy `74HC595` shift register and eliminates 10 unused channels from Hydromisc:

1. **4× Protected `1 A` Dosing Pump Outputs** *(Nutrient A, Nutrient B, pH Down, Aux)*
   - **Topology:** ESP32-S3 PWM GPIO → gate driver/buffer (`TC4427` or `74AHCT125` + `100 Ω` gate resistor + `10 kΩ` pull-down) → logic-level N-MOSFET (`AO3400A` / `SI2302`, `>30 V`, `>4 A` rated).
   - **Protection:** `SS34` Schottky flyback diode across each motor output + `1.1 A` PTC resettable fuse + `SMAJ15A` TVS + green channel-active SMD LED.
   - **Connector Rule:** Dedicated 2-pin (`+12V`, `DRAIN_SW`) keyed connector per channel—physically prevents customers or assemblers from bridging pump grounds.
2. **2× Protected `5 A` Main Pump / Auxiliary Outputs** *(Main Circulation Pump + Chiller/Air/Light)*
   - **Topology:** High-current N-MOSFET (`AOD4184A`, `40 V / 50 A`, `Rds(on) < 8 mΩ`) driven by `5 V` gate driver, OR compact `10 A` 12V SPST PCB relay (`HF32FA-012-ZS3`) with `1N4007` coil flyback + `5 A` blade/polyfuse. *(MOSFET preferred for silent operation + PWM soft-start; relay acceptable if galvanic isolation of pump load is desired).*
3. **2× Protected `1 A` Solenoid Outputs** *(RO Auto-Top-Off Valve + Drain/Flush Valve)*
   - **Topology:** Same protected `1 A` low-side MOSFET + `SS34` flyback + `1.1 A` PTC architecture as dosing channels.

### 2.3 Galvanically Isolated Precision pH + EC Analog Front-End (AFE)
To permanently eliminate main-pump ground-loop interference and ESP32 ADC nonlinearity:

```text
[ ESP32-S3 Main Domain ]          │ Isolation Moat (≥ 2.5 mm) │ [ Isolated Sensor Island ]
  3.3V / 5V / GND_SYS             │                           │   ISO_5V / ISO_GND
  I2C (SDA, SCL) ─────────────────┼──► Digital Isolator ──────┼──► ADS1115 (16-bit I2C ADC)
                                  │    (ISO1540 / ADuM1250)   │      ├─ CH0: pH Op-Amp Out
  5V_SYS ─────────────────────────┼──► Isolated DC-DC ────────┼──►   ├─ CH1: pH Bias Vref (2.048V)
                                  │    (B0505S-1WR3, 1.5kV)   │      ├─ CH2: EC Sense Out
                                  │                           │      └─ CH3: Spare / NTC Ref
```

- **Isolated Power:** `B0505S-1WR3` (5V-to-5V 1W isolated DC-DC, 1500 VDC isolation) followed by ultra-low-noise LDO (`MCP1700-3302` or `LP2985-3.3`) + LC π-filter for clean `ISO_3V3`.
- **Isolated Data:** Bidirectional I2C isolator (`ISO1540DR` or `ADuM1250ARZ`).
- **16-bit ADC:** `ADS1115IDGSR` (`I2C`, programmable gain `±2.048 V` / `±4.096 V`, 16-bit resolution = `0.0625 mV/LSB` vs. ESP32 12-bit noisy ADC).
- **pH Front-End:** Ultra-low input-bias CMOS op-amp (`LMC6482` / `OPA2340`, input impedance `> 10^12 Ω`), virtual reference offset (`2.048 V` precision ref `REF3020` so bipolar `±414 mV` glass probe swing stays squarely inside `1.63 V – 2.46 V`), **PCB guard ring** driven at unity-gain buffer potential around the BNC center pin, no solder mask over guard trace, `100 nF` RC anti-aliasing filter into `ADS1115 CH0/CH1`.
- **EC Front-End (AC Excitation):** Biphasic square-wave AC excitation (`~1–2 kHz`, zero DC offset to prevent probe electrolysis/polarization) generated via isolated oscillator/analog switch (`TS5A3159` / op-amp Wien or relaxation oscillator) → precision synchronous sample/rectifier → `ADS1115 CH2`.

### 2.4 Environmental Sensors & Optional `35 SAR` Clip-On AI Camera Header
- **Water Temp (`DS18B20`):** Dedicated 3-pin keyed port (`3.3V`, `DQ` with `4.7 kΩ` pull-up, `GND`) + `PESD5V0S1BA` ESD protection.
- **Air Temp & Humidity (`SHT31` / `AM2301`):** 4-pin keyed port supporting I2C (`SHT31`) or 1-wire (`DHT21`).
- **Float / Water-Level Interlock:** 2-pin optocoupled or pull-up + RC-debounced Schmitt input (`100 nF` + `10 kΩ`) for reliable dry-run pump lockout.
- **Optional `35 SAR` Clip-On ESP32-S3-CAM Expansion Header:**
  - Dedicated **4-pin JST-XH (`2.54 mm`) header** on top edge of PCB:
    - `Pin 1:` **`5V_CAM`** (regulated `5 V @ 1.0 A` max, protected by `1.1 A` PTC polyfuse + `47 µF` bulk cap)
    - `Pin 2:` **`GND`**
    - `Pin 3:` **`CAM_TX` → Main MCU `RX`** (`3.3 V` logic, `1 kΩ` series protection)
    - `Pin 4:` **`CAM_RX` / `TRIG_WAKE`** (`3.3 V` logic — triggers daily timelapse & AI leaf-health snapshot on an off-the-shelf `~35 SAR` ESP32-S3-CAM clip-on module without any main PCB redesign).

---

## 3. Recommended ESP32-S3-WROOM-1 GPIO Pin Allocation

| GPIO | Function | Notes |
| :---: | :--- | :--- |
| `GPIO 4` | `DOSE_A_PWM` | Nutrient A 1A protected MOSFET |
| `GPIO 5` | `DOSE_B_PWM` | Nutrient B 1A protected MOSFET |
| `GPIO 6` | `DOSE_PH_PWM` | pH Down 1A protected MOSFET |
| `GPIO 7` | `DOSE_AUX_PWM` | Aux 1A protected MOSFET |
| `GPIO 8` | `I2C_SDA` | To `ISO1540` (ADS1115) & onboard RTC/SHT31 |
| `GPIO 9` | `I2C_SCL` | 4.7 kΩ pull-up to 3.3V |
| `GPIO 10` | `MAIN_PUMP_EN` | Main Circulation Pump 5A protected output |
| `GPIO 11` | `AUX_PUMP_EN` | Aux Pump / Chiller / Light 5A protected output |
| `GPIO 12` | `SOLENOID_1_EN` | RO Auto-Top-Off 1A protected output |
| `GPIO 13` | `SOLENOID_2_EN` | Drain / Flush Valve 1A protected output |
| `GPIO 14` | `ONEWIRE_TEMP` | DS18B20 water temperature probe |
| `GPIO 15` | `DHT_DATA` | Optional AM2301 air temp/humidity fallback |
| `GPIO 16` | `FLOAT_LEVEL_IN` | Reservoir low-water safety interlock (active low) |
| `GPIO 17` / `18` | `CAM_UART_TX` / `RX` | Clip-on `35 SAR` ESP32-S3-CAM 5V header |
| `GPIO 19` / `20` | `USB_D-` / `USB_D+` | Native USB-C programming & diagnostics |
| `GPIO 21` | `STATUS_LED` | Front-panel RGB/Status indicator |

*(All strapping pins `GPIO0`, `GPIO3`, `GPIO45`, `GPIO46` kept clean or safely pulled for reliable boot.)*

---

## 4. Target PCBA BOM Cost Breakdown (JLCPCB Turnkey SMT @ Qty 100)
*Exchange rate reference: `1.00 USD = 3.75 SAR`. Prices reflect LCSC / JLCPCB standard economic/extended SMT pricing at 100-unit batch.*

| Category | Key Components | Est. USD / Unit | Est. SAR / Unit |
| :--- | :--- | :---: | :---: |
| **Bare PCB (4-Layer)** | `100 × 85 mm`, 4-layer FR4 `1.6 mm`, ENIG/Lead-Free HASL, 2 oz outer copper | $2.10 | **7.88 SAR** |
| **MCU Module** | `ESP32-S3-WROOM-1-N16R8` (pre-certified RF + 16MB Flash + 8MB PSRAM) | $3.60 | **13.50 SAR** |
| **Power & Protection** | `TPS54302` 5V buck, `AP2112K` 3.3V LDO, barrel jack, TVS, PTCs, reverse-FET | $2.45 | **9.19 SAR** |
| **8× Power Outputs** | 6× `AO3400A` (1A), 2× `AOD4184A` (5A), `74AHCT125` buffers, `SS34`, LEDs | $2.65 | **9.94 SAR** |
| **Isolated pH/EC AFE** | `B0505S-1WR3`, `ISO1540`, `ADS1115`, `LMC6482`, `TS5A3159`, `REF3020`, 2× BNC | $6.80 | **25.50 SAR** |
| **Connectors & Misc** | USB-C, JST-XH / pluggable polarized headers, buttons, passives | $2.90 | **10.88 SAR** |
| **JLCPCB SMT Assembly** | Stencil + setup amortized over 100 pcs + pick-and-place + AOI | $4.50 | **16.88 SAR** |
| **TOTAL PCBA @ QTY 100** | **Turnkey Tested Board Ready for Enclosure** | **$25.00** | **93.75 SAR** |

> [!TIP]
> Even with a **15% freight/tariff buffer** (`~14 SAR/unit`), landed PCBA cost is **~107.8 SAR/unit** — safely below the **`< 110 SAR/unit`** target (down from **460 SAR/unit** in Batch 1).

---

## 5. Customer-Proof Enclosure & Mechanicals

- **Off-the-Shelf IP65 Enclosure:** Gasketed UV-stabilized ABS junction enclosure (`~160 × 110 × 65 mm` or `200 × 120 × 75 mm`, ~18–24 SAR/unit locally/Alibaba) with M3 brass heat-set standoffs.
- **Custom CNC Faceplate:** `2.0 mm` brushed dark-emerald anodized aluminum (or matte black acrylic) top/front bezel with **laser-etched bilingual Arabic/English port labels** and flush status LED light-pipe.
- **Keyed Waterproof Connectors (Zero Mis-Wiring):**
  - **pH & EC Probes:** Panel-mount **BNC** with color-coded silicone boots (Blue = pH, Green = EC).
  - **3× Dosing Pumps + Main Pump + Solenoids:** Keyed waterproof **GX12 / M12** or **Weipu SP13** circular connectors (distinct pin counts: 2-pin vs. 3-pin vs. 4-pin, or color-keyed polarized Molex/JST-VH pigtails) — **physically impossible to reverse polarity or cross-plug**.
  - **DS18B20 / SHT31 / Float Switch:** 3-pin / 4-pin / 2-pin keyed waterproof `M12` or `JST-SM` panel glands.

---

## 6. SASO / CST Regulatory & EMC Compliance Roadmap

| Milestone | Action Item | Why It Matters |
| :--- | :--- | :--- |
| **1. Keep AC Mains External** | Power unit strictly via external **UL / CE / SASO IECEE-certified `12 V 5 A` DC adapter** | Eliminates high-voltage LVD/creepage safety certification on the custom PCB |
| **2. Modular RF Reuse** | Design strictly with unmodified **`ESP32-S3-WROOM-1`** (keep PCB keepout zone under antenna per Espressif datasheet) | Reuses Espressif FCC/CE/RED RF reports for **CST (Saudi Communications, Space & Technology Commission)** type approval |
| **3. ESD & Surge Immunity** | Include `IEC 61000-4-2` TVS diodes on USB-C, BNC shields, 1-Wire, float input & `12 V` DC entry | Passes local EMC pre-compliance & prevents Riyadh dry-winter static resets |
| **4. Lead-Free RoHS Build** | Order JLCPCB Lead-Free HASL or ENIG + RoHS-compliant BOM | Required for **SASO SABER** product registration & customs clearance |
| **5. Arabic/English Rating Plate** | Laser-etch model (`Kalaa Rev 2`), input (`12V DC 5A`), serial, and **Made/Assembled in KSA** / CST ID on enclosure | Mandatory consumer labeling for Saudi retail & B2B hospitality deployment |

---

## 7. PCB Designer Handoff Deliverables Checklist
1. KiCad 8 (`*.kicad_pro`, `*.kicad_sch`, `*.kicad_pcb`) source files.
2. Full Gerber + Excellon drill + JLCPCB CPL (Pick & Place) + LCSC-part-numbered BOM.
3. 3D STEP model verifying enclosure standoff alignment, BNC clearance, USB-C recess, and CNC faceplate cutouts.
4. DFM review confirming `≥ 2.5 mm` galvanic isolation moat around the pH/EC sensor island and guard-ring routing.
