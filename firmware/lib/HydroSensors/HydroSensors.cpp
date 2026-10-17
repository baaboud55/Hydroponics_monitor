#include "HydroSensors.h"

// Read intervals to avoid blocking the main loop
#define DHT_READ_INTERVAL_MS 2000
#define DS18B20_READ_INTERVAL_MS 1000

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
    _waterTemp = 0.0;
    _airTemp = 0.0;
    _humidity = 0.0;
    _current = 0.0;
    _do = 0.0;
    _ph = 7.0; // Default safe ph
    _ec = 1.0; // Default safe ec
    _phIntercept = 1.65;
    _phSlope = -5.7;
    _lastPhVoltage = 1.65;
    
    _ecIntercept = 0.0;
    _ecSlope = 1.5;
    _lastEcVoltage = 0.0;
    
    _lastDhtRead = 0;
    _lastDs18b20Read = 0;
}

void HydroSensors::begin() {
    // Load saved calibration values
    _preferences.begin("hydro_cal", false);
    _phIntercept = _preferences.getFloat("ph_intercept", 1.65);
    _phSlope = _preferences.getFloat("ph_slope", -5.7);
    _ecIntercept = _preferences.getFloat("ec_intercept", 0.0);
    _ecSlope = _preferences.getFloat("ec_slope", 1.5);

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

    _ec0Mv = 0;
    _ec1Mv = 0;
    _dcr0Ohm = 210000;
    _dcr1Ohm = 210000;

    // Initialize DO Sensor Serial (Serial2) on dig_0 pins (RX=16, TX=17)
    // Adjust baud rate (e.g. 9600) matching your specific DO sensor
    Serial2.begin(9600, SERIAL_8N1, 16, 17);

    // Initial reads
    _ds18b20.requestTemperatures();
}

void HydroSensors::update() {
    unsigned long currentMillis = millis();

    // Non-blocking DS18B20 + DCR thermistor update (every 1000 ms)
    if (currentMillis - _lastDs18b20Read >= DS18B20_READ_INTERVAL_MS) {
        _readDS18B20();
        _ds18b20.requestTemperatures(); // Trigger next conversion
        _lastDs18b20Read = currentMillis;
    }

    // Non-blocking DHT update
    if (currentMillis - _lastDhtRead >= DHT_READ_INTERVAL_MS) {
        _readDHT();
        _lastDhtRead = currentMillis;
    }

    // Update current (can be read fast/frequently, but we'll read it every update cycle)
    _readCurrent();

    // Read analog pH and EC
    _readPH();
    _readEC();

    // Read DO from Serial if available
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
        }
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
}

void HydroSensors::_readPH() {
    // Read raw analog value (0-4095)
    int rawVal = analogRead(_phPin);
    
    // y = mx + b
    // For a typical ESP32 3.3V ADC and standard industrial pH probe:
    // Voltage goes down as pH goes up. A rough slope is -5.7.
    // Assuming 1.65V = pH 7, 4095 = 3.3V
    float voltage = (rawVal / 4095.0) * 3.3;
    
    // EWMA Smoothing on the voltage directly
    _lastPhVoltage = (0.1 * voltage) + (0.9 * _lastPhVoltage);
    
    float calculated_ph = 7.0 + (_lastPhVoltage - _phIntercept) * _phSlope; 
    _ph = calculated_ph;
}

void HydroSensors::_readEC() {
    if (_ecMGatePin == -1 || _ecPGatePin == -1) {
        // Fallback for simple analog boards
        int rawVal = analogRead(_ecPin);
        float voltage = (rawVal / 4095.0) * 3.3;
        _lastEcVoltage = (0.1 * voltage) + (0.9 * _lastEcVoltage);
        float calculated_ec = (_lastEcVoltage - _ecIntercept) * _ecSlope;
        if (calculated_ec < 0) calculated_ec = 0;
        _ec = calculated_ec;
        return;
    }

    // Hydromisc original AC excitation logic (from esp32/main/main.c)
    const int nEc = 32;
    uint32_t mvSum0 = 0;
    uint32_t mvSum1 = 0;
    int rawSum0 = 0;

    for(int i = 0; i < nEc; i++) {
        digitalWrite(_ecMGatePin, HIGH);
        delayMicroseconds(10);
        rawSum0 += analogRead(_ecPin);
        mvSum0 += analogReadMilliVolts(_ecPin);
        mvSum1 += analogReadMilliVolts(33);
        delayMicroseconds(90);
        
        digitalWrite(_ecMGatePin, LOW);
        digitalWrite(_ecPGatePin, HIGH);
        delayMicroseconds(10);
        (void)analogReadMilliVolts(_ecPin); // Dummy reads to balance timing
        (void)analogReadMilliVolts(33);
        delayMicroseconds(90);
        
        digitalWrite(_ecPGatePin, LOW);
    }

    _ec0Mv = mvSum0 / (float)nEc;
    _ec1Mv = mvSum1 / (float)nEc;

    // Pick whichever EC port has the probe connected (lower millivolts means lower resistance)
    float activeMv = (_ec1Mv < _ec0Mv) ? _ec1Mv : _ec0Mv;
    float V = activeMv / 1000.0f;
    float A = activeMv / 3300.0f;
    
    // Avoid divide by zero if A is >= 1.0
    if (A >= 0.999f) A = 0.999f;
    
    float R = 1000.0f * A / (1.0f - A);
    
    _lastEcSum = rawSum0;
    _lastEcV = V;
    _lastEcR = R;
    
    // Resistance to Conductivity (mS/cm): 1000 / R = mS/cm
    float calculated_ec = 0.0f;
    if (R > 0.0f && R < 50000.0f && activeMv < 3050.0f) {
        float raw_ec = 1000.0f / R;
        _lastEcVoltage = raw_ec; // Store raw uncalibrated mS/cm for Calibration Wizard
        // Apply calibration if user calibrated, otherwise 1000/R is already in mS/cm for K=1.0 probe
        if (_ecIntercept != 0.0f || _ecSlope != 1.5f) {
            calculated_ec = (raw_ec - _ecIntercept) * _ecSlope;
        } else {
            calculated_ec = raw_ec;
        }
    } else {
        _lastEcVoltage = 0.0f;
    }
    
    if (calculated_ec < 0.0f) calculated_ec = 0.0f;
    
    // EWMA filter
    _ec = (0.2f * calculated_ec) + (0.8f * _ec);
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

bool HydroSensors::isWaterLevelOk() {
    // Since GPIO 32 (DCR) is read via ADC for the NTC thermistor on DCR0,
    // digitalRead(32) returns LOW after analogReadMilliVolts(32).
    // Treat water level as OK unless DCR1 is explicitly shorted (< 100 ohms) by a float switch.
    return (_dcr1Ohm >= 100.0f);
}

void HydroSensors::processCalibration(String sensor, String command) {
    if (sensor == "do") {
        // DO sensor uses UART directly
        Serial2.print(command);
        Serial2.print('\r');
        Serial.printf("Sent to DO UART: %s\\n", command.c_str());
    } else if (sensor == "ph") {
        if (command.startsWith("cal,7")) {
            // Midpoint Calibration (Zero point)
            _phIntercept = _lastPhVoltage;
            _preferences.putFloat("ph_intercept", _phIntercept);
            Serial.printf("pH Cal 7: Intercept updated to %.2fV\n", _phIntercept);
        } else if (command.startsWith("cal,4")) {
            // Slope Calibration
            // 4.0 = 7.0 + (voltage - intercept) * slope => slope = (4.0 - 7.0) / (voltage - intercept)
            float vDiff = _lastPhVoltage - _phIntercept;
            if (abs(vDiff) > 0.05) { // Prevent division by nearly zero
                _phSlope = -3.0 / vDiff;
                _preferences.putFloat("ph_slope", _phSlope);
            }
            Serial.printf("pH Cal 4: Slope updated to %.2f\n", _phSlope);
        } else if (command.startsWith("cal,10")) {
            // Alternative Slope Calibration
            float vDiff = _lastPhVoltage - _phIntercept;
            if (abs(vDiff) > 0.05) {
                _phSlope = 3.0 / vDiff;
                _preferences.putFloat("ph_slope", _phSlope);
            }
            Serial.printf("pH Cal 10: Slope updated to %.2f\n", _phSlope);
        } else if (command == "cal,clear") {
            _phIntercept = 1.65;
            _phSlope = -5.7;
            _preferences.putFloat("ph_intercept", _phIntercept);
            _preferences.putFloat("ph_slope", _phSlope);
            Serial.println("pH values cleared to defaults.");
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
            _ecSlope = 1.5f;
            _preferences.putFloat("ec_intercept", _ecIntercept);
            _preferences.putFloat("ec_slope", _ecSlope);
            Serial.println("EC values cleared to defaults.");
        }
    }
}
