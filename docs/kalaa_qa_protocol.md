# Kalaa (كلأ) — 48-Hour Wet-Bench Calibration & Accuracy Verification Protocol
**بروتوكول كلأ للمعايرة والتحقق من الدقة على المنضدة الرطبة (48 ساعة) — الدفعة الأولى (Batch 1: Units #1–#5)**

> [!IMPORTANT]
> **Purpose / الهدف:** Validate all 5 manufactured **Hydromisc PCBA** units before delivery to founding trial customers. Every unit must pass **all 6 stages**—especially the **Main Pump ON/OFF Ground-Loop Test** and **48-Hour Continuous Stability Run**—with zero overrides.

| Document Control / بيانات الوثيقة | Details / التفاصيل |
| :--- | :--- |
| **Brand / العلامة التجارية** | Kalaa (كلأ) — Smart Hydroponics (Saudi Arabia / GCC) |
| **Target Hardware / العتاد** | Hydromisc ESP32 PCBA (Batch 1 — 5 Pilot Units) |
| **Minimum Firmware / الحد الأدنى للنظام** | `v2.0.9+` (Verified baseline: `v2.0.10`) |
| **Dashboard / لوحة التحكم** | `http://hydromonitor.local` or Device IP (`local_ip`) |
| **Telemetry Endpoint / واجهة البيانات** | `GET /api/state` |

---

## Required Bench Equipment / الأدوات المطلوبة على المنضدة

- [ ] **Reference Meter:** Calibrated handheld pH/EC/Temp meter (Bluelab Combo / Hanna HI98129 or equivalent)
- [ ] **Calibration Solutions:** Fresh pH `7.00` & pH `4.01` (or `10.01`) buffer sachets; EC `1.413 mS/cm` (`1.41`) solution; RO/distilled rinse water; lint-free wipes
- [ ] **Flow Measurement:** `25 ml` or `50 ml` graduated cylinder (مخبار مدرج) + digital stopwatch
- [ ] **Electrical Tools:** Digital multimeter (DMM), insulated precision screwdriver, DC clamp/inline ammeter
- [ ] **Wet-Bench Tank:** Clean 10–20 L bucket filled with mixed nutrient solution (~`1.4–2.0 mS/cm`, pH `5.8–6.2`) + main circulation pump

---

## Stage 1: Pre-Power Electrical & Wiring Inspection
### المرحلة 1: الفحص الكهربائي والتوصيلات قبل التشغيل

> [!CAUTION]
> **Never bridge grounds between dosing pump channels (لا تقم بتوصيل الأقطاب السالبة للمضخات معاً مطلقاً).** Each 12V peristaltic pump must use its own dedicated `+12V` and `GND` screw terminal pair on the Hydromisc PCBA. Bridging grounds causes permanent MOSFET/driver damage and cross-channel misfiring.

1. **Dosing Pump Terminals (3× 12V Peristaltic Pumps):**
   - **Port A (`GPIO 18`) — Nutrient A:** Dedicated `+12V` and `GND` screw terminals wired, strain-relieved, polarity verified.
   - **Port B (`GPIO 19`) — Nutrient B:** Dedicated `+12V` and `GND` screw terminals wired, polarity verified.
   - **Port pH (`GPIO 21`) — pH Down:** Dedicated `+12V` and `GND` screw terminals wired, polarity verified.
2. **Main Circulation Pump (`big_pump` / `main_pump` on Pump Port #0):**
   - Measure pump running current in water before connecting to PCB:
     - **If `≤ 0.5 A`:** May be wired directly to Pump Port #0 screw terminals.
     - **If `> 0.5 A`:** **Must** use an external relay/MOSFET module triggered by Pump Port #0 (never drive `> 0.5 A` directly from the onboard shift-register driver).
3. **Power Supply & Sensor Connectors:**
   - Measure 12V DC power adapter output unloaded with DMM: must read **`11.8 V – 12.5 V DC`** with correct center-positive polarity before plugging into PCBA.
   - Inspect PCBA for solder bridges, loose terminals, or bent pins on:
     - `BNC pH` connector & `BNC EC` connector
     - `DS18B20` / `NTC` water temperature probe port
     - `DHT21` (`AM2301`) air temp/humidity port
     - Float switch / water level input (`DCR1`)

**Stage 1 Checklist / قائمة التحقق للمرحلة 1:**
- [ ] All 3 dosing pumps on separate `+12V`/`GND` terminals (no bridged grounds) — *توصيل كل مضخة بمدخل مستقل دون دمج الأرضي*
- [ ] Main pump current verified `≤ 0.5 A` direct OR external relay installed — *فحص تيار المضخة الرئيسية (≤ 0.5 أمبير أو ريليه خارجي)*
- [ ] 12V PSU verified (`11.8–12.5 V DC`), polarity checked — *فحص محول الطاقة 12 فولت والقطبية*

---

## Stage 2: Firmware, Provisioning & Sensor Health Baseline
### المرحلة 2: فحص النظام الأساسي والاتصال وصحة الحساسات

1. **Power On & WiFi Provisioning:**
   - Power the unit with 12V DC. Connect to the setup AP if unprovisioned, enter lab WiFi credentials, and verify it connects to the local network.
   - Open `http://hydromonitor.local` (or the assigned IP address) in a browser.
2. **Dashboard & LittleFS Verification:**
   - Confirm the full **Kalaa** web dashboard loads cleanly with no missing assets or blank screens (optional check: `GET /api/fs` lists `index.html` and `/a/` assets).
3. **API State & Sensor Health Check (`GET http://hydromonitor.local/api/state`):**
   Verify the JSON payload meets every condition below:

| JSON Field / الحقل | Expected Value / القيمة المطلوبة | Purpose / الغرض |
| :--- | :--- | :--- |
| `firmware_version` | **`>= 2.0.9`** (e.g., `"2.0.10"`) | Confirms latest Nernst ATC, EC AC-excitation & dosing fixes |
| `fs_version` | Matches `firmware_version` | Confirms LittleFS UI matches firmware |
| `ph_ok` *(sensor health)* | **`true`** (`ph_mv` between `150` and `2950 mV`) | Confirms BNC pH front-end & probe connected |
| `ec_ok` *(sensor health)* | **`true`** (`ec0_mv` or `ec1_mv < 3050 mV` when wet) | Confirms EC probe & AC excitation gate active |
| `temp_ok` *(sensor health)* | **`true`** (`waterTemp` between `1.0` and `80.0 °C`) | Confirms DS18B20 / 10k NTC probe reading |
| `airTemp` / `humidity` | Plausible ambient values (e.g., `18–35 °C`, `20–80%`) | Confirms DHT21 / AM2301 sensor connected |
| `waterLevel` | **`100`** (normal) / **`0`** (float triggered) | Confirms float switch polarity & safety input |

**Stage 2 Checklist / قائمة التحقق للمرحلة 2:**
- [ ] WiFi provisioning completed & `http://hydromonitor.local` loads — *تم ربط الواي فاي وتحميل لوحة التحكم*
- [ ] `firmware_version >= 2.0.9` & `fs_version` matched — *إصدار النظام 2.0.9 أو أحدث*
- [ ] All sensor health flags (`ph_ok`, `ec_ok`, `temp_ok`, DHT21, float switch) valid — *جميع الحساسات سليمة وتقرأ بشكل صحيح*

---

## Stage 3: 2-Point pH & EC Calibration Procedure
### المرحلة 3: إجراء معايرة الحموضة (pH) والأملاح (EC) بنقطتين

> [!TIP]
> Always keep the **Water Temp probe** submerged in the same buffer beaker during pH and EC calibration so **Automatic Temperature Compensation (ATC)** normalizes readings accurately to `25 °C`.

### 3A. pH 2-Point Calibration (`pH 7.00` + `pH 4.01`)
1. Open **Dashboard → Calibration Wizard → pH**.
2. *(Optional for used boards)* Click **Clear Calibration** (`cal,clear`) to reset NVS to defaults.
3. Rinse the pH probe and temp probe in RO/distilled water and gently blot dry (never rub the glass bulb).
4. Submerge in **pH 7.00** buffer sachet. Swirl gently, let rest **60–90 seconds**, and watch `ph_mv` in `/api/state` until drift is **`≤ ±2 mV`** over 15 seconds.
5. Click **Midpoint Calibration (pH 7.0)** (`cal,7`) and wait for confirmation.
6. Rinse in RO water, blot dry, and submerge in **pH 4.01** (or `10.01`) buffer. Wait **60–90 seconds** for `ph_mv` to stabilize (`≤ ±2 mV`).
7. Click **Slope Calibration (pH 4.0)** (`cal,4` or `cal,10`).
8. **Verification:** Rinse and re-dip in `7.00` and `4.01` buffers; dashboard must read **`7.00 ± 0.05`** and **`4.01 ± 0.05`**.

### 3B. EC 2-Point Calibration (`Dry` + `1.41 mS/cm`)
1. Open **Dashboard → Calibration Wizard → EC**.
2. Click **Clear Calibration** (`cal,clear`).
3. Rinse the EC probe in RO water and dry completely with a clean wipe/air (zero droplets between pins).
4. Confirm probe is in dry air (`ec0_mv` / `ec1_mv >= 3050 mV`) and click **Dry Calibration (0 mS/cm)** (`cal,dry`).
5. Submerge EC probe (and water temp probe) in fresh **`1.413 mS/cm`** (`1.41`) calibration solution. Tap gently against the cup wall to dislodge air bubbles trapped inside the tip.
6. Wait **30–60 seconds** until reading stabilizes, then click **Buffer Calibration (1.41 mS/cm)** (`cal,1.41`).
7. **Verification:** Dashboard must read **`1.41 ± 0.05 mS/cm`** in the calibration solution.

**Stage 3 Checklist / قائمة التحقق للمرحلة 3:**
- [ ] `ph_mv` stabilized (`≤ ±2 mV`) before saving `cal,7` and `cal,4` — *استقرار الفولتية قبل حفظ معايرة pH 7.00 و 4.01*
- [ ] EC `cal,dry` and `cal,1.41` completed with zero air bubbles — *إتمام معايرة EC الجافة و 1.41 دون فقاعات هواء*
- [ ] Post-calibration verification within `±0.05 pH` and `±0.05 mS/cm` — *التحقق بعد المعايرة ضمن الهامش المسموح*

---

## Stage 4: Pump Flow-Rate Measurement & Cross-Channel Isolation
### المرحلة 4: قياس معدل تدفق المضخات وفحص العزل بين القنوات

> [!IMPORTANT]
> All 3 peristaltic dosing pumps are driven strictly at **100% PWM** via timed bursts (`1s / 5s / 10s`) to prevent motor stall. Measure each pump individually using RO water into a graduated cylinder.

1. **Prime Tubing:** Run short bursts from the Control Panel until all intake and outlet silicone lines for **Pump A**, **Pump B**, and **Pump pH** are completely free of air bubbles.
2. **10-Second Burst Calibration (at 100% PWM):**
   For each pump, place the outlet tube inside a dry `25 ml` or `50 ml` graduated cylinder and click the **`10s`** burst button in the UI Control Panel (`POST /api/dosing/manual`, `speed: 100`):
   - **Port A (Nutrient A, index `0`):** Record `Volume_A (ml)` → `Flow_A = Volume_A / 10` (`ml/s`)
   - **Port B (Nutrient B, index `1`):** Record `Volume_B (ml)` → `Flow_B = Volume_B / 10` (`ml/s`)
   - **Port pH (pH Down, index `2`):** Record `Volume_pH (ml)` → `Flow_pH = Volume_pH / 10` (`ml/s`)
3. **Cross-Channel Isolation Test (CRITICAL):**
   - While running **Port B (`10s`)**, closely watch **Port A** and **Port pH** pump heads and `/api/state` (`pumps[0].is_dosing`, `pumps[2].is_dosing`).
   - **Pass condition:** Port A and Port pH must show **zero rotation, zero dripping, and `is_dosing: false`**.
4. **Short-Burst & Float Switch Cutoff Check:**
   - Test a **`1s`** and **`5s`** burst on one channel to confirm crisp timer cutoff.
   - Manually actuate/short the float switch and confirm `waterLevel` changes from `100` to `0` in `/api/state`.

**Stage 4 Checklist / قائمة التحقق للمرحلة 4:**
- [ ] `10s` flow rate (`ml/s`) recorded for Pump A, Pump B, and Pump pH — *تسجيل معدل التدفق (مل/ثانية) للمضخات الثلاث*
- [ ] Triggering Channel B does **NOT** trigger Channel A or pH — *التأكد أن تشغيل القناة B لا يشغل القناة A مطلقاً*
- [ ] Float switch triggers `waterLevel: 0` cleanly — *فحص عوامة مستوى الماء*

---

## Stage 5: The Critical 48-Hour Wet-Bench & Ground-Loop Interference Test
### المرحلة 5: اختبار المنضدة الرطبة (48 ساعة) وفحص التداخل الأرضي (Ground-Loop)

> [!WARNING]
> **Why this test is mandatory:** Submersible circulation pumps and noisy 12V/AC power supplies can inject leakage currents or ground loops into the nutrient water, shifting BNC pH or EC readings the instant the main pump turns ON. **A unit with pump-induced drift MUST NOT ship to a customer.**

### 5A. Wet-Bench Setup
1. Prepare a **10–20 L bucket** of real hydroponic nutrient solution (`EC ~ 1.4–2.0 mS/cm`, `pH ~ 5.8–6.2`).
2. Submerge the unit's **BNC pH probe**, **BNC EC probe**, **Water Temp probe**, and the **Main Circulation Pump** (wired to Pump Port #0 / `big_pump` or external relay) in the same bucket.
3. Mount **DHT21** above the bucket away from splashes.
4. Keep dosing tubes **out of the nutrient bucket** (pointed into empty dry cups) and keep **auto-dosing disabled** during the 48-hour accuracy soak so solution chemistry stays constant and any unintended pump activation is immediately visible.

### 5B. Ground-Loop Test (Main Pump OFF vs. ON) — Perform at `T+0h`, `T+24h`, `T+48h`
1. **Main Pump OFF:** Turn `main_pump` **OFF** from the UI. Wait **60 seconds**. Record Kalaa (`/api/state`) and the handheld **Reference Meter** (`pH_ref`, `EC_ref`, `Temp_ref`).
2. **Main Pump ON:** Turn `main_pump` **ON** from the UI. Wait **60 seconds**. Record Kalaa and Reference Meter immediately.
3. Compute:
   - **Ground-Loop Shift:** `|Kalaa_ON - Kalaa_OFF|`
   - **Absolute Accuracy Error:** `|Kalaa_ON - Reference|`

### 5C. 48-Hour Pass Criteria / معايير النجاح النهائية

| Metric / المعيار | Pass Limit / حد القبول | Failure Action / الإجراء عند الفشل |
| :--- | :--- | :--- |
| **pH Accuracy & Pump ON/OFF Shift** | **`≤ ±0.10 pH`** | Check BNC shield, PSU isolation, pump ground leakage, or relay isolation |
| **EC Accuracy & Pump ON/OFF Shift** | **`≤ ±0.10 mS/cm`** | Check air bubbles, EC gate wiring, or ground loop from main pump |
| **Water Temp Accuracy** | **`≤ ±0.5 °C`** | Check DS18B20/NTC seating and water immersion depth |
| **System Uptime (48 Hours)** | **`0` crashes / reboots** (`uptime_sec ≥ 172,800 s`) | Inspect power rail brownouts, WiFi watchdog, or thermal issues |
| **Safety / Ghost Dosing** | **`0` unintended pump runs** (dry catch cups) | Inspect MOSFETs, terminal wiring, and firmware logs |

### 5D. 48-Hour Single-Unit Log Template (Print 1 per Unit / يطبع لكل وحدة)
**Unit #:** `_____` | **Device ID / IP:** `_______________` | **FW:** `________` | **Start Time:** `___________`

| Checkpoint | Main Pump | Ref pH | Kalaa pH | pH Diff | Ref EC | Kalaa EC | EC Diff | Ref °C | Kalaa °C | `uptime_sec` | Catch Cups Dry? |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| **T+0h (OFF)** | OFF | | | | | | | | | | [ ] Yes |
| **T+0h (ON)** | ON | | | | | | | | | | [ ] Yes |
| **T+4h (ON)** | ON | | | | | | | | | | [ ] Yes |
| **T+12h (ON)** | ON | | | | | | | | | | [ ] Yes |
| **T+24h (OFF)** | OFF | | | | | | | | | | [ ] Yes |
| **T+24h (ON)** | ON | | | | | | | | | | [ ] Yes |
| **T+36h (ON)** | ON | | | | | | | | | | [ ] Yes |
| **T+48h (OFF)** | OFF | | | | | | | | | | [ ] Yes |
| **T+48h (ON)** | ON | | | | | | | | | | [ ] Yes |

---

## Stage 6: Batch 1 Final QA Sign-Off Table (Units #1 to #5)
### المرحلة 6: جدول الاعتماد النهائي للدفعة الأولى (الوحدات #1 إلى #5)

> Record the **worst-case** drift/error observed across the 48-hour test (including Pump OFF vs. ON transitions). Only units passing **every** criterion may be cleared for customer delivery.

| Unit # | Serial / Device ID & IP | FW Ver | Max pH Drift/Err (`≤ ±0.10`) | Max EC Drift/Err (`≤ ±0.10`) | Max Temp Err (`≤ ±0.5 °C`) | Flow A / B / pH (`ml/s`) | Ch.B→A Isolated? | 48h Zero Crash & Zero Ghost Dose | **PASS / FAIL** | Technician Signature & Date |
| :---: | :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :--- |
| **#1** | | | | | | `___ / ___ / ___` | [ ] Yes | [ ] Yes | [ ] P / [ ] F | |
| **#2** | | | | | | `___ / ___ / ___` | [ ] Yes | [ ] Yes | [ ] P / [ ] F | |
| **#3** | | | | | | `___ / ___ / ___` | [ ] Yes | [ ] Yes | [ ] P / [ ] F | |
| **#4** | | | | | | `___ / ___ / ___` | [ ] Yes | [ ] Yes | [ ] P / [ ] F | |
| **#5** | | | | | | `___ / ___ / ___` | [ ] Yes | [ ] Yes | [ ] P / [ ] F | |

---

## ملخص الفحص السريع للفني (Arabic Quick-Check Summary)

1. **قبل التشغيل:** تأكد أن كل مضخة جرعات (A, B, pH) موصولة على أطراف `+12V` و `GND` مستقلة تماماً (ممنوع دمج الأرضي)، وأن المضخة الرئيسية `≤ 0.5A` أو موصولة عبر ريليه خارجي.
2. **النظام والحساسات:** تأكد من تحميل الواجهة `http://hydromonitor.local` وإصدار النظام `≥ 2.0.9` وأن جميع الحساسات (`ph_ok`, `ec_ok`, `temp_ok`) تعمل.
3. **المعايرة:** عاير الـ pH عند `7.00` ثم `4.01` بعد استقرار الفولتية (`ph_mv`)، وعاير الـ EC جافاً (`Dry`) ثم في محلول `1.41 mS/cm` مع إخراج فقاعات الهواء.
4. **التدفق والعزل:** شغل كل مضخة لمدة `10` ثوانٍ في مخبار مدرج واحسب التدفق (`مل ÷ 10`)، وتأكد أن تشغيل المضخة `B` لا يحرك المضخة `A`.
5. **اختبار 48 ساعة والتداخل الأرضي:** اغمر الحساسات مع المضخة الرئيسية في دلو محلول مغذي وقارن قراءات كلأ بجهاز المرجع (Bluelab/Hanna) والمضخة الرئيسية **مطفأة ثم شغالة**:
   - **حد القبول:** فرق الحموضة `≤ ±0.10 pH` | فرق الأملاح `≤ ±0.10 mS/cm` | فرق الحرارة `≤ ±0.5 °C` | **صفر** إعادة تشغيل | **صفر** تشغيل عشوائي للمضخات.
