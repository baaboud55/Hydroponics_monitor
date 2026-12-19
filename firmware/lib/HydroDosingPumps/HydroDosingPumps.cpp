#include "HydroDosingPumps.h"

HydroDosingPumps::HydroDosingPumps(int pinA, int pinB, int pinPH, int pinAux) {
    _pins[0] = pinA;
    _pins[1] = pinB;
    _pins[2] = pinPH;
    _pins[3] = pinAux;
    
    // LEDC channels 0-3 (channels 4-7 are used by shift register if needed)
    _channels[0] = 0;
    _channels[1] = 1;
    _channels[2] = 2;
    _channels[3] = 3;
    
    // Initialize speeds and timers
    for (int i = 0; i < 4; i++) {
        _speeds[i] = 0;
        _doseStartTime[i] = 0;
        _doseDuration[i] = 0;
        _isDosing[i] = false;
    }
}

void HydroDosingPumps::begin() {
    // Configure LEDC channels
    for (int i = 0; i < 4; i++) {
        ledcSetup(_channels[i], PWM_FREQ, PWM_RESOLUTION);
        ledcAttachPin(_pins[i], _channels[i]);
        ledcWrite(_channels[i], 0); // Start with pumps off
    }
    
    Serial.println("Dosing Pumps Initialized");
}

void HydroDosingPumps::setSpeed(uint8_t index, uint8_t speed) {
    if (index > 3) return;
    if (speed > 100) speed = 100;
    // Hardware PWM limitation on Hydromisc board: pumps must run at 100% when active
    if (speed > 0) speed = 100;
    
    _speeds[index] = speed;
    _doseStartTime[index] = 0;
    _doseDuration[index] = 0;
    _isDosing[index] = false; // Cancel any active timed dosing
    
    // Convert 0-100% to 0-255 duty cycle
    uint8_t dutyCycle = (speed * 255) / 100;
    _setPWM(index, dutyCycle);
    
    Serial.printf("Dosing Pump %d speed set to %d%%\n", index, speed);
}

void HydroDosingPumps::dose(uint8_t index, unsigned long duration, uint8_t speed, bool allowOverride) {
    if (index > 3) return;
    if (duration == 0 || speed == 0) return;

    // Enforce hard single-dose safety ceiling unless explicitly overridden
    if (!allowOverride && duration > MAX_SINGLE_DOSE_MS) {
        Serial.printf("WARNING: Pump %d dose duration %lu ms clamped to safety ceiling %lu ms\n",
                      index, duration, MAX_SINGLE_DOSE_MS);
        duration = MAX_SINGLE_DOSE_MS;
    }

    // Hardware PWM limitation: peristaltic pumps must run at 100% speed for reliable flow
    speed = 100;

    // Record start time and duration (rollover-safe across 49.7-day millis() wrap)
    _doseStartTime[index] = millis();
    _doseDuration[index] = duration;
    _isDosing[index] = true;

    _speeds[index] = speed;
    _setPWM(index, 255);
    
    Serial.printf("Dosing Pump %d: dosing for %lu ms at %d%%\n", index, duration, speed);
}

void HydroDosingPumps::stop(uint8_t index) {
    if (index > 3) return;
    
    _speeds[index] = 0;
    _doseStartTime[index] = 0;
    _doseDuration[index] = 0;
    _isDosing[index] = false;
    _setPWM(index, 0);
    
    Serial.printf("Dosing Pump %d stopped\n", index);
}

void HydroDosingPumps::stopAll() {
    for (int i = 0; i < 4; i++) {
        stop(i);
    }
    Serial.println("All dosing pumps stopped");
}

void HydroDosingPumps::update() {
    unsigned long now = millis();
    
    // Rollover-safe check for timed dosing completion
    for (int i = 0; i < 4; i++) {
        if (_isDosing[i] && (now - _doseStartTime[i]) >= _doseDuration[i]) {
            stop(i);
            Serial.printf("Dosing Pump %d: dose complete\n", i);
        }
    }
}

uint8_t HydroDosingPumps::getSpeed(uint8_t index) {
    if (index > 3) return 0;
    return _speeds[index];
}

bool HydroDosingPumps::isDosing(uint8_t index) {
    if (index > 3) return false;
    if (!_isDosing[index]) return false;
    return (millis() - _doseStartTime[index]) < _doseDuration[index];
}

bool HydroDosingPumps::isAnyDosing() {
    for (int i = 0; i < 4; i++) {
        if (isDosing(i) || _speeds[i] > 0) return true;
    }
    return false;
}

void HydroDosingPumps::_setPWM(uint8_t index, uint8_t dutyCycle) {
    if (index > 3) return;
    ledcWrite(_channels[index], dutyCycle);
}
