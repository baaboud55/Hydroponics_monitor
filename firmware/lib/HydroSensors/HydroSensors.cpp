#include "HydroSensors.h"

// Read intervals to avoid blocking the main loop and eliminate EC-to-pH cross-talk
#define DHT_READ_INTERVAL_MS 2000
#define DS18B20_READ_INTERVAL_MS 1000
#define PH_READ_INTERVAL_MS 500
#define EC_READ_INTERVAL_MS 2000
#define EC_QUIET_WINDOW_MS 250

// Hydromisc hardware constants (from rev A/C schematic & main.c):
// - pH BNC shield sits at Vref = 1.200 V (1200 mV)
// - Second-stage amplifier gain = 3.3x
// - Ideal Nernst slope at 25.0 C = 59.16 mV/pH * 3.3 = 195.23 mV/pH -> +5.1222 pH/V
#define HYDROMISC_PH_DEFAULT_VREF 1.200f
#define HYDROMISC_PH_DEFAULT_SLOPE 5.1222f
#define HYDROMISC_EC_DEFAULT_K 1.0f
#define EC_TEMP_COEFF 0.02f // 2%/C standard hydroponic nutrient ATC

// Specify DHT Type
#define DHTTYPE DHT21 // AM2301 is compatible with DHT21

HydroSensors::HydroSensors(int ds18b20Pin, int dhtPin, int waterLevelPin, int currentPin, int phPin, int ecPin, int ecMGatePin, int ecPGatePin)
    : _oneWire(ds18b20Pin),
      _ds18b20(&_oneWire),
      _dht(dhtPin, DHTTYPE) 
{
    _oneWirePin = ds18b20Pin;
    _dhtPin = dhtPin;
    _waterLevelPin = waterLevelPin;
    _currentPin = currentPin;
    _phPin = phPin;
    _ecPin = ecPin;
    _ecMGatePin = ecMGatePin;
    _ecPGatePin = ecPGatePin;
    
    _lastEcSum = 0;
    _lastEcV = 0;
    _lastEcR = 0;
    _ec0Mv = 3300.0f;
    _ec1Mv = 3300.0f;
    _dcr0Ohm = 210000.0f;
    _dcr1Ohm = 210000.0f;
    _waterTemp = 0.0;
    _airTemp = 0.0;
    _humidity = 0.0;
    _current = 0.0;
    _do = 0.0;
    _ph = 7.0; // Default safe ph
    _ec = 0.0;
    _phIntercept = HYDROMISC_PH_DEFAULT_VREF;
    _phSlope = HYDROMISC_PH_DEFAULT_SLOPE;
    _lastPhVoltage = HYDROMISC_PH_DEFAULT_VREF;
    
    _ecIntercept = 0.0;
    _ecSlope = HYDROMISC_EC_DEFAULT_K;
    _lastEcVoltage = 0.0;
    
    _lastDhtRead = 0;
    _lastDs18b20Read = 0;
    _lastPhRead = 0;
    _lastEcRead = 0;
    _phInitialized = false;
    _ecInitialized = false;
    _tempInitialized = false;
    _tempFailCount = 0;
}

void HydroSensors::begin() {
    // Load saved calibration values (defaulting to exact Hydromisc hardware constants)
    _preferences.begin("hydro_cal", false);
    _phIntercept = _preferences.getFloat("ph_intercept", HYDROMISC_PH_DEFAULT_VREF);
    _phSlope = _preferences.getFloat("ph_slope", HYDROMISC_PH_DEFAULT_SLOPE);
    _ecIntercept = _preferences.getFloat("ec_intercept", 0.0f);
    _ecSlope = _preferences.getFloat("ec_slope", HYDROMISC_EC_DEFAULT_K);

    // Auto-heal legacy inverted negative pH slopes (e.g. -5.7 from old pre-v2.0.10 firmware)
    // Hydromisc Rev A/C hardware op-amp always has a positive pH/V slope (~+5.12 pH/V).
    if (_phSlope <= 0.0f || _phSlope > 15.0f || _phIntercept < 0.3f || _phIntercept > 2.5f) {
        Serial.printf("Auto-healing invalid legacy pH calibration (Vref=%.3f, slope=%.2f) -> Hydromisc defaults.\n",
                      _phIntercept, _phSlope);
        _phIntercept = HYDROMISC_PH_DEFAULT_VREF;
        _phSlope = HYDROMISC_PH_DEFAULT_SLOPE;
        _preferences.putFloat("ph_intercept", _phIntercept);
        _preferences.putFloat("ph_slope", _phSlope);
    }
    if (_ecSlope <= 0.05f || _ecSlope > 10.0f) {
        _ecIntercept = 0.0f;
        _ecSlope = HYDROMISC_EC_DEFAULT_K;
        _preferences.putFloat("ec_intercept", _ecIntercept);
        _preferences.putFloat("ec_slope", _ecSlope);
    }

    // Auto-migrate legacy generic defaults (1.65V / -5.7) to exact Hydromisc hardware math
    if (fabs(_phIntercept - 1.65f) < 0.01f && fabs(_phSlope - (-5.7f)) < 0.05f) {
        _phIntercept = HYDROMISC_PH_DEFAULT_VREF;
        _phSlope = HYDROMISC_PH_DEFAULT_SLOPE;
        _preferences.putFloat("ph_intercept", _phIntercept);
        _preferences.putFloat("ph_slope", _phSlope);
    }
    if (fabs(_ecSlope - 1.5f) < 0.01f && fabs(_ecIntercept) < 0.01f) {
        _ecSlope = HYDROMISC_EC_DEFAULT_K;
        _preferences.putFloat("ec_slope", _ecSlope);
    }

    // Initialize DS18B20 (enable internal pull-up in case external 4.7k is absent)
    pinMode(_oneWirePin, INPUT_PULLUP);
    _ds18b20.begin();
    // Don't wait for conversion to avoid blocking
    _ds18b20.setWaitForConversion(false); 

    // Initialize DHT
    _dht.begin();

    // Initialize DCR / Water Level pin (INPUT_PULLUP keeps digitalRead HIGH when gates are off)
    pinMode(_waterLevelPin, INPUT_PULLUP);

    pinMode(_currentPin, INPUT);
    analogReadResolution(12);

    // Init pH and EC pins
    pinMode(_phPin, INPUT);
    pinMode(_ecPin, INPUT);
    pinMode(33, INPUT); // Secondary EC port (EC_1)
    if (_ecMGatePin != -1) {
        pinMode(_ecMGatePin, OUTPUT);
        digitalWrite(_ecMGatePin, LOW);
    }
    if (_ecPGatePin != -1) {
        pinMode(_ecPGatePin, OUTPUT);
        digitalWrite(_ecPGatePin, LOW);
    }

    _ec0Mv = 3300.0f;
    _ec1Mv = 3300.0f;
    _dcr0Ohm = 210000.0f;
    _dcr1Ohm = 210000.0f;

#ifdef ENABLE_UART_DO_SENSOR
    // Optional DO Sensor Serial (Serial2) on dig_0 pins (RX=16, TX=17)
    // Disabled by default because GPIO 17 is used by PIN_SENSOR_DHT (DHT21/AM2301)
    Serial2.begin(9600, SERIAL_8N1, 16, 17);
#endif

    // Initial reads (pH first in quiet water, then temp request, then EC)
    _ds18b20.requestTemperatures();
    _readPH();
    _lastPhRead = millis();
    _readEC();
    _lastEcRead = millis();
}

void HydroSensors::update() {
    unsigned long currentMillis = millis();

    // 1. Read pH ONLY during electrically quiet water (at least 250ms after any EC AC pulse)
    if (currentMillis - _lastPhRead >= PH_READ_INTERVAL_MS &&
        currentMillis - _lastEcRead >= EC_QUIET_WINDOW_MS) {
        _readPH();
        _lastPhRead = currentMillis;
    }

    // 2. Non-blocking DS18B20 + DCR thermistor update (every 1000 ms)
    if (currentMillis - _lastDs18b20Read >= DS18B20_READ_INTERVAL_MS) {
        _readDS18B20();
        _ds18b20.requestTemperatures(); // Trigger next conversion
        _lastDs18b20Read = currentMillis;
    }

    // 3. Non-blocking EC AC-excitation update (every 2000 ms to avoid polarizing probe or disturbing pH)
    if (currentMillis - _lastEcRead >= EC_READ_INTERVAL_MS) {
        _readEC();
        _lastEcRead = currentMillis;
    }

    // 4. Non-blocking DHT update
    if (currentMillis - _lastDhtRead >= DHT_READ_INTERVAL_MS) {
        _readDHT();
        _lastDhtRead = currentMillis;
    }

    // 5. Update current & DO
    _readCurrent();
    _readDO();
}

void HydroSensors::_readDHT() {
    float h = _dht.readHumidity();
    float t = _dht.readTemperature();

    // Check if any reads failed and exit early (to keep previous known good values)
    if (isnan(h) || isnan(t)) {
        Serial.println(F("Failed to read from DHT sensor!"));
        return;
    }

    _humidity = h;
    _airTemp = t;
}

void HydroSensors::_readDS18B20() {
    // 1. Read DCR0 and DCR1 (10k reference resistor on GPIO 32, multiplexed by M_GATE and P_GATE)
    if (_ecMGatePin != -1 && _ecPGatePin != -1) {
        for (int a = 0; a < 2; a++) {
            int gatePin = (a == 0) ? _ecMGatePin : _ecPGatePin;
            digitalWrite(gatePin, HIGH);
            delayMicroseconds(2000);
            uint32_t mvSum = 0;
            for (int i = 0; i < 16; i++) {
                mvSum += analogReadMilliVolts(_waterLevelPin);
            }
            digitalWrite(gatePin, LOW);
            float V = mvSum / 16.0f;
            float A = V / 3300.0f;
            if (A >= 0.995f) A = 0.995f;
            float R = 10000.0f * A / (1.0f - A);
            if (a == 0) _dcr0Ohm = R;
            else _dcr1Ohm = R;
        }
    }

    // 2. Try DS18B20 first
    float t = _ds18b20.getTempCByIndex(0);
    if (t != DEVICE_DISCONNECTED_C && t > -50.0f && t < 125.0f) {
        _waterTemp = t;
        _tempInitialized = true;
        _tempFailCount = 0;
        return;
    }

    // 3. Fallback to 10k NTC thermistor on DCR0 or DCR1 (e.g. white cord of EC/TDS probe)
    float activeDcr = (_dcr0Ohm < _dcr1Ohm) ? _dcr0Ohm : _dcr1Ohm;
    if (activeDcr > 500.0f && activeDcr < 100000.0f) {
        // Hydromisc thermistor formula: 10k NTC around room temp, Beta ~ 3950
        float Tinv = (1.0f / (273.15f + 25.0f)) + 0.000253f * log(activeDcr / 10000.0f);
        float tempC = (1.0f / Tinv) - 273.15f;
        if (tempC >= 0.0f && tempC <= 99.0f) {
            _waterTemp = tempC;
            _tempInitialized = true;
            _tempFailCount = 0;
            return;
        }
    }

    // Track consecutive failures so a disconnected temp probe eventually flags unhealthy
    if (_tempFailCount < 255) _tempFailCount++;
    if (_tempFailCount >= 5) {
        _tempInitialized = false;
    }
}

void HydroSensors::_readCurrent() {
    // Example logic for generic analog current sensor (e.g., ACS712 or generic CT sensor)
    // This formula will need calibration based on the specific sensor hardware!
    
    const int adc_bits = 4095;
    const float max_voltage = 3.3;
    
    int rawVal = analogRead(_currentPin);
    float voltage = (rawVal / (float)adc_bits) * max_voltage;
    
    // Very naive mapping for ACS712 5A (approx 185mV/A, 1.65V zero point if shifting)
    // You should tune this scaling factor based on real-world measurements with a multimeter.
    // For now, we return a rough approximation or just the raw voltage mapped to some amps.
    // Assuming simple linear mapping 0-3.3V -> 0-10A for example purposes
    float amps = (voltage / max_voltage) * 10.0; 
    
    // Simple EWMA (Exponential Weighted Moving Average) filter to smooth readings
    _current = (0.1 * amps) + (0.9 * _current); 
}

void HydroSensors::_readDO() {
#ifdef ENABLE_UART_DO_SENSOR
    // Read from UART/Serial2 if data is available (e.g., from Atlas Scientific DO sensor)
    if (Serial2.available() > 0) {
        String data = Serial2.readStringUntil('\r');
        if (data.length() > 0) {
           float doValue = data.toFloat();
           if (doValue > 0) {
               _do = doValue;
           }
        }
    }
#endif
}

float HydroSensors::_trimmedMedianMv(uint32_t* samples, int count, int trimEachSide) {
    if (count <= 0) return 0.0f;
    // Insertion sort ascending
    for (int i = 1; i < count; i++) {
        uint32_t key = samples[i];
        int j = i - 1;
        while (j >= 0 && samples[j] > key) {
            samples[j + 1] = samples[j];
            j--;
        }
        samples[j + 1] = key;
    }

    if (trimEachSide * 2 >= count) {
        return (float)samples[count / 2];
    }

    uint32_t sumMv = 0;
    int kept = count - (2 * trimEachSide);
    for (int i = trimEachSide; i < count - trimEachSide; i++) {
        sumMv += samples[i];
    }
    return sumMv / (float)kept;
}

void HydroSensors::_readPH() {
    // 31-sample eFuse factory-calibrated millivolt read with trimmed-median filter
    // Discards 8 lowest and 8 highest outliers (rejects 50/60 Hz mains hum and pump EMI spikes)
    const int nSamples = 31;
    uint32_t samples[nSamples];
    for (int i = 0; i < nSamples; i++) {
        samples[i] = analogReadMilliVolts(_phPin);
        delayMicroseconds(150);
    }

    float voltage = _trimmedMedianMv(samples, nSamples, 8) / 1000.0f;

    // Snap immediately on first valid sample, then smooth with EWMA
    if (!_phInitialized) {
        _lastPhVoltage = voltage;
        _phInitialized = true;
    } else {
        _lastPhVoltage = (0.25f * voltage) + (0.75f * _lastPhVoltage);
    }

    // Nernst Automatic Temperature Compensation (ATC)
    // Electrode voltage slope (mV/pH) scales with absolute temperature: S(T) = S_25 * (T_K / 298.15)
    // Because _phSlope is in pH/V (inverse of V/pH), divide by (T_K / 298.15) == multiply by (298.15 / T_K)
    float tempC = isTempOk() ? _waterTemp : 25.0f;
    float tempRatio = (273.15f + tempC) / 298.15f;
    float effectiveSlope = _phSlope / tempRatio;

    float calculated_ph = 7.0f + (_lastPhVoltage - _phIntercept) * effectiveSlope;
    if (calculated_ph < 0.0f) calculated_ph = 0.0f;
    if (calculated_ph > 14.0f) calculated_ph = 14.0f;
    _ph = calculated_ph;
}

void HydroSensors::_readEC() {
    if (_ecMGatePin == -1 || _ecPGatePin == -1) {
        // Fallback for simple analog boards (31-sample trimmed median in mV)
        const int nFallback = 31;
        uint32_t samples[nFallback];
        for (int i = 0; i < nFallback; i++) {
            samples[i] = analogReadMilliVolts(_ecPin);
            delayMicroseconds(100);
        }
        float voltage = _trimmedMedianMv(samples, nFallback, 8) / 1000.0f;
        float tempC = isTempOk() ? _waterTemp : 25.0f;
        float raw_ec = (voltage - _ecIntercept) * _ecSlope;
        float calculated_ec = raw_ec / (1.0f + EC_TEMP_COEFF * (tempC - 25.0f));
        if (calculated_ec < 0.0f) calculated_ec = 0.0f;
        if (!_ecInitialized) {
            _lastEcVoltage = voltage;
            _ec = calculated_ec;
            _ecInitialized = true;
        } else {
            _lastEcVoltage = (0.3f * voltage) + (0.7f * _lastEcVoltage);
            _ec = (0.3f * calculated_ec) + (0.7f * _ec);
        }
        return;
    }

    // Hydromisc symmetric AC excitation logic (prevents probe polarization)
    const int nEc = 31;
    uint32_t samples0[nEc];
    uint32_t samples1[nEc];

    for (int i = 0; i < nEc; i++) {
        digitalWrite(_ecMGatePin, HIGH);
        delayMicroseconds(10);
        samples0[i] = analogReadMilliVolts(_ecPin);
        samples1[i] = analogReadMilliVolts(33);
        delayMicroseconds(90);
        digitalWrite(_ecMGatePin, LOW);

        digitalWrite(_ecPGatePin, HIGH);
        delayMicroseconds(10);
        (void)analogReadMilliVolts(_ecPin); // Symmetric dummy reads keep zero net DC bias
        (void)analogReadMilliVolts(33);
        delayMicroseconds(90);
        digitalWrite(_ecPGatePin, LOW);
    }

    _ec0Mv = _trimmedMedianMv(samples0, nEc, 8);
    _ec1Mv = _trimmedMedianMv(samples1, nEc, 8);

    // Pick whichever EC port has the probe connected (lower millivolts means lower resistance)
    float activeMv = (_ec1Mv < _ec0Mv) ? _ec1Mv : _ec0Mv;
    float V = activeMv / 1000.0f;
    float A = activeMv / 3300.0f;

    // Avoid divide by zero if A is >= 1.0
    if (A >= 0.999f) A = 0.999f;

    float R = 1000.0f * A / (1.0f - A);

    _lastEcSum = (_ec0Mv / 3300.0f) * 4095.0f * (float)nEc;
    _lastEcV = V;
    _lastEcR = R;

    // Resistance to Conductivity (mS/cm): 1000 / R = mS/cm, normalized to 25 C via ATC (2.0%/C)
    float calculated_ec = 0.0f;
    if (R > 0.0f && R < 50000.0f && activeMv < 3150.0f) {
        float raw_ec = 1000.0f / R;
        float tempC = isTempOk() ? _waterTemp : 25.0f;
        float atc_ec = raw_ec / (1.0f + EC_TEMP_COEFF * (tempC - 25.0f));
        _lastEcVoltage = atc_ec; // Store ATC-normalized raw mS/cm for Calibration Wizard
        calculated_ec = (atc_ec - _ecIntercept) * _ecSlope;
    } else {
        _lastEcVoltage = 0.0f;
    }

    if (calculated_ec < 0.0f) calculated_ec = 0.0f;

    // Snap immediately on first read, then smooth with EWMA
    if (!_ecInitialized) {
        _ec = calculated_ec;
        _ecInitialized = true;
    } else {
        _ec = (0.3f * calculated_ec) + (0.7f * _ec);
    }
}

float HydroSensors::getWaterTemp() {
    return _waterTemp;
}

float HydroSensors::getAirTemp() {
    return _airTemp;
}

float HydroSensors::getHumidity() {
    return _humidity;
}

float HydroSensors::getCurrent() {
    return _current;
}

float HydroSensors::getDO() {
    return _do;
}

float HydroSensors::getPH() {
    return _ph;
}

float HydroSensors::getEC() {
    return _ec;
}

int HydroSensors::getWaterLevel() {
    return isWaterLevelOk() ? 100 : 0;
}

bool HydroSensors::isWaterLevelOk() {
    // Since GPIO 32 (DCR) is read via ADC for the NTC thermistor on DCR0,
    // digitalRead(32) returns LOW after analogReadMilliVolts(32).
    // Treat water level as OK unless DCR1 is explicitly shorted (< 100 ohms) by a float switch.
    return (_dcr1Ohm >= 100.0f);
}

bool HydroSensors::isPhOk() {
    float mv = _lastPhVoltage * 1000.0f;
    return _phInitialized && (mv >= 100.0f && mv <= 3200.0f) && (_ph >= 0.5f && _ph <= 13.5f);
}

bool HydroSensors::isEcOk() {
    if (!_ecInitialized) return false;
    if (_ec < 0.0f || _ec > 15.0f) return false;
    if (_ecMGatePin != -1 && _ecPGatePin != -1) {
        return (_ec0Mv < 3150.0f || _ec1Mv < 3150.0f);
    }
    return true;
}

bool HydroSensors::isTempOk() {
    return _tempInitialized && (_waterTemp > 1.0f && _waterTemp < 65.0f);
}

void HydroSensors::processCalibration(String sensor, String command) {
    if (sensor == "do") {
#ifdef ENABLE_UART_DO_SENSOR
        // DO sensor uses UART directly
        Serial2.print(command);
        Serial2.print('\r');
        Serial.printf("Sent to DO UART: %s\n", command.c_str());
#else
        Serial.println("DO UART disabled (compile with -DENABLE_UART_DO_SENSOR to enable).");
#endif
    } else if (sensor == "ph") {
        if (command.startsWith("cal,7")) {
            // Midpoint Calibration (Zero point)
            _phIntercept = _lastPhVoltage;
            _preferences.putFloat("ph_intercept", _phIntercept);
            Serial.printf("pH Cal 7: Intercept updated to %.3fV\n", _phIntercept);
        } else if (command.startsWith("cal,4")) {
            // Slope Calibration normalized to 25 C
            float vDiff = _lastPhVoltage - _phIntercept;
            if (fabs(vDiff) > 0.05f) {
                float tempC = isTempOk() ? _waterTemp : 25.0f;
                float tempRatio = (273.15f + tempC) / 298.15f;
                _phSlope = (-3.0f / vDiff) * tempRatio;
                _preferences.putFloat("ph_slope", _phSlope);
            }
            Serial.printf("pH Cal 4: Slope updated to %.2f pH/V\n", _phSlope);
        } else if (command.startsWith("cal,10")) {
            // Alternative Slope Calibration normalized to 25 C
            float vDiff = _lastPhVoltage - _phIntercept;
            if (fabs(vDiff) > 0.05f) {
                float tempC = isTempOk() ? _waterTemp : 25.0f;
                float tempRatio = (273.15f + tempC) / 298.15f;
                _phSlope = (3.0f / vDiff) * tempRatio;
                _preferences.putFloat("ph_slope", _phSlope);
            }
            Serial.printf("pH Cal 10: Slope updated to %.2f pH/V\n", _phSlope);
        } else if (command == "cal,clear") {
            _phIntercept = HYDROMISC_PH_DEFAULT_VREF;
            _phSlope = HYDROMISC_PH_DEFAULT_SLOPE;
            _preferences.putFloat("ph_intercept", _phIntercept);
            _preferences.putFloat("ph_slope", _phSlope);
            Serial.println("pH values cleared to Hydromisc hardware defaults (1.20V, +5.12 pH/V).");
        }
    } else if (sensor == "ec") {
        if (command == "cal,dry" || command == "cal,0") {
            // Dry Calibration (Zero point)
            _ecIntercept = 0.0f;
            _preferences.putFloat("ec_intercept", _ecIntercept);
            Serial.printf("EC Cal Dry: Intercept updated to %.2f\n", _ecIntercept);
        } else if (command.startsWith("cal,1.41")) {
            // Slope (Cell Constant K) Calibration at 1.41 mS/cm
            float vDiff = _lastEcVoltage - _ecIntercept;
            if (vDiff > 0.05f) {
                _ecSlope = 1.41f / vDiff;
                _preferences.putFloat("ec_slope", _ecSlope);
            }
            Serial.printf("EC Cal 1.41: Cell constant K updated to %.2f\n", _ecSlope);
        } else if (command == "cal,clear") {
            _ecIntercept = 0.0f;
            _ecSlope = HYDROMISC_EC_DEFAULT_K;
            _preferences.putFloat("ec_intercept", _ecIntercept);
            _preferences.putFloat("ec_slope", _ecSlope);
            Serial.println("EC values cleared to Hydromisc hardware defaults (K=1.0).");
        }
    }
}
