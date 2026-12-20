#include "HydroControl.h"
#include <Preferences.h>

Preferences controlPrefs;

// --- PID Controller ---
PIDController::PIDController(PIDParameters params, float sample_time)
    : _params(params), _sample_time(sample_time), _last_error(0.0f), _integral(0.0f), _initialized(false) {
    _last_time = millis();
}

float PIDController::compute(float setpoint, float current_value) {
    return computeError(setpoint - current_value);
}

float PIDController::computeError(float error) {
    unsigned long current_time = millis();
    float dt = (current_time - _last_time) / 1000.0f; // Seconds (rollover-safe)

    if (_initialized && dt < _sample_time) {
        return 0.0f;
    }

    // Clamp dt after long idle/in-band intervals to prevent integral windup spikes
    if (!_initialized || dt > 60.0f) {
        dt = 5.0f;
        _last_error = error;
    }

    float p_term = _params.kp * error;

    _integral += error * dt;
    float max_integral = (_params.ki != 0.0f) ? (_params.output_max / _params.ki) : 0.0f;
    if (_integral > max_integral) _integral = max_integral;
    if (_integral < -max_integral) _integral = -max_integral;
    float i_term = _params.ki * _integral;

    float d_term = 0.0f;
    if (dt > 0.0f) {
        d_term = _params.kd * (error - _last_error) / dt;
    }

    float output = p_term + i_term + d_term;
    if (output > _params.output_max) output = _params.output_max;
    if (output < _params.output_min) output = _params.output_min;

    _last_error = error;
    _last_time = current_time;
    _initialized = true;

    return output;
}

void PIDController::reset() {
    _last_error = 0.0f;
    _integral = 0.0f;
    _last_time = millis();
    _initialized = false;
}

// --- Safety Manager ---
static const unsigned long DAILY_RESET_INTERVAL_MS = 86400000UL; // 24 hours

SafetyManager::SafetyManager() {
    _limits.max_ph_dose_ml = 10.0f;
    _limits.max_ec_dose_ml = 40.0f;
    _limits.max_daily_ph_ml = 50.0f;
    _limits.max_daily_ec_ml = 150.0f;
    _limits.min_dose_interval_sec = 300;
    _last_ph_dose_time = 0;
    _last_ec_dose_time = 0;
    _has_dosed_ph = false;
    _has_dosed_ec = false;
    _daily_ph_ml = 0.0f;
    _daily_ec_ml = 0.0f;
    _daily_reset_time = millis();
}

void SafetyManager::updateLimits(SafetyLimits limits) {
    _limits = limits;
}

void SafetyManager::resetDailyDoses() {
    _daily_ph_ml = 0.0f;
    _daily_ec_ml = 0.0f;
    _daily_reset_time = millis();
}

void SafetyManager::checkDailyReset() {
    unsigned long now = millis();
    if ((now - _daily_reset_time) >= DAILY_RESET_INTERVAL_MS) {
        _daily_ph_ml = 0.0f;
        _daily_ec_ml = 0.0f;
        _daily_reset_time = now;
        Serial.println("SafetyManager: 24h cumulative daily dose counters reset.");
    }
}

bool SafetyManager::validateSensorReading(const char* type, float value) {
    if (strcmp(type, "ph") == 0) return value >= 0.5f && value <= 13.5f;
    if (strcmp(type, "ec") == 0) return value >= 0.0f && value <= 15.0f;
    return true;
}

bool SafetyManager::canDose(const char* parameter, String& reason) {
    checkDailyReset();
    unsigned long now = millis();
    unsigned long interval_ms = _limits.min_dose_interval_sec * 1000UL;
    
    if (strcmp(parameter, "ph") == 0) {
        if (_has_dosed_ph && (now - _last_ph_dose_time) < interval_ms) {
            reason = "pH dosing on cooldown";
            return false;
        }
        return true;
    } else if (strcmp(parameter, "ec") == 0) {
        if (_has_dosed_ec && (now - _last_ec_dose_time) < interval_ms) {
            reason = "EC dosing on cooldown";
            return false;
        }
        return true;
    }
    reason = "Unknown parameter";
    return false;
}

bool SafetyManager::validateDose(const char* parameter, float amount_ml, String& reason) {
    checkDailyReset();
    if (amount_ml <= 0.0f) {
        reason = "Non-positive dose amount";
        return false;
    }

    if (strcmp(parameter, "ph") == 0) {
        if (amount_ml > _limits.max_ph_dose_ml) {
            reason = "pH single dose exceeds maximum";
            return false;
        }
        if ((_daily_ph_ml + amount_ml) > _limits.max_daily_ph_ml) {
            reason = "pH daily cumulative cap reached";
            return false;
        }
        return true;
    } else if (strcmp(parameter, "ec") == 0) {
        if (amount_ml > _limits.max_ec_dose_ml) {
            reason = "EC single dose exceeds maximum";
            return false;
        }
        if ((_daily_ec_ml + amount_ml) > _limits.max_daily_ec_ml) {
            reason = "EC daily cumulative cap reached";
            return false;
        }
        return true;
    }
    reason = "Unknown parameter";
    return false;
}

void SafetyManager::recordDose(const char* parameter, float amount_ml) {
    checkDailyReset();
    if (strcmp(parameter, "ph") == 0) {
        _last_ph_dose_time = millis();
        _has_dosed_ph = true;
        if (amount_ml > 0.0f) _daily_ph_ml += amount_ml;
    } else if (strcmp(parameter, "ec") == 0) {
        _last_ec_dose_time = millis();
        _has_dosed_ec = true;
        if (amount_ml > 0.0f) _daily_ec_ml += amount_ml;
    }
}

// --- Hydro Control ---
HydroControl::HydroControl(HydroSensors& sensors, HydroDosingPumps& pumps)
    : _sensors(sensors), _pumps(pumps),
      _ph_controller({15.0f, 0.2f, 0.5f, 0.0f, 100.0f}, 1.0f),
      _ec_controller({20.0f, 0.2f, 0.5f, 0.0f, 100.0f}, 1.0f) {
    _ph_target = 6.0f;
    _ph_tolerance = 0.2f;
    _ph_enabled = false;
    
    _ec_target = 1.5f;
    _ec_tolerance = 0.1f;
    _ec_enabled = false;

    _active_crop = "";
    for (int i = 0; i < 4; i++) {
        _pump_flow_rates[i] = 1.0f;      // Default 1.0 ml/sec
        _bottle_capacity_ml[i] = 250.0f; // Default 250 ml bottle
        _bottle_remaining_ml[i] = 250.0f;
    }

    _pump_cycle_enabled = true;
    _pump_on_min = 5;
    _pump_off_min = 30;

    _pending_nutrient_b = false;
    _waiting_for_pump_a = false;
    _nutrient_b_mix_start = 0;
    _pending_nutrient_b_duration_ms = 0;
    _pending_nutrient_b_ml = 0.0f;
    
    _last_update = 0;
}

void HydroControl::loadConfig() {
    controlPrefs.begin("hydro_control", true); // read-only
    _ph_target = controlPrefs.getFloat("ph_target", 6.0f);
    _ph_tolerance = controlPrefs.getFloat("ph_tol", 0.2f);
    _ph_enabled = controlPrefs.getBool("ph_en", false);
    
    _ec_target = controlPrefs.getFloat("ec_target", 1.5f);
    _ec_tolerance = controlPrefs.getFloat("ec_tol", 0.1f);
    _ec_enabled = controlPrefs.getBool("ec_en", false);

    _active_crop = controlPrefs.getString("active_crop", "");
    _pump_flow_rates[0] = controlPrefs.getFloat("flow_0", 1.0f);
    _pump_flow_rates[1] = controlPrefs.getFloat("flow_1", 1.0f);
    _pump_flow_rates[2] = controlPrefs.getFloat("flow_2", 1.0f);
    _pump_flow_rates[3] = controlPrefs.getFloat("flow_3", 1.0f);
    for (int i = 0; i < 4; i++) {
        if (_pump_flow_rates[i] < 0.05f || _pump_flow_rates[i] > 50.0f) {
            _pump_flow_rates[i] = 1.0f;
        }
        char capKey[8];
        char remKey[8];
        snprintf(capKey, sizeof(capKey), "cap_%d", i);
        snprintf(remKey, sizeof(remKey), "rem_%d", i);
        float cap = controlPrefs.getFloat(capKey, 250.0f);
        if (cap < 50.0f || cap > 5000.0f) cap = 250.0f;
        float rem = controlPrefs.getFloat(remKey, cap);
        if (rem < 0.0f) rem = 0.0f;
        if (rem > cap) rem = cap;
        _bottle_capacity_ml[i] = cap;
        _bottle_remaining_ml[i] = rem;
    }

    _pump_cycle_enabled = controlPrefs.getBool("pc_en", true);
    _pump_on_min = controlPrefs.getUShort("pc_on", 5);
    _pump_off_min = controlPrefs.getUShort("pc_off", 30);
    if (_pump_on_min < 1) _pump_on_min = 1;
    if (_pump_on_min > 1440) _pump_on_min = 1440;
    if (_pump_off_min < 1) _pump_off_min = 1;
    if (_pump_off_min > 1440) _pump_off_min = 1440;

    controlPrefs.end();
}

void HydroControl::saveConfig() {
    controlPrefs.begin("hydro_control", false); // read-write
    controlPrefs.putFloat("ph_target", _ph_target);
    controlPrefs.putFloat("ph_tol", _ph_tolerance);
    controlPrefs.putBool("ph_en", _ph_enabled);
    
    controlPrefs.putFloat("ec_target", _ec_target);
    controlPrefs.putFloat("ec_tol", _ec_tolerance);
    controlPrefs.putBool("ec_en", _ec_enabled);

    controlPrefs.putString("active_crop", _active_crop);
    controlPrefs.putFloat("flow_0", _pump_flow_rates[0]);
    controlPrefs.putFloat("flow_1", _pump_flow_rates[1]);
    controlPrefs.putFloat("flow_2", _pump_flow_rates[2]);
    controlPrefs.putFloat("flow_3", _pump_flow_rates[3]);

    for (int i = 0; i < 4; i++) {
        char capKey[8];
        char remKey[8];
        snprintf(capKey, sizeof(capKey), "cap_%d", i);
        snprintf(remKey, sizeof(remKey), "rem_%d", i);
        controlPrefs.putFloat(capKey, _bottle_capacity_ml[i]);
        controlPrefs.putFloat(remKey, _bottle_remaining_ml[i]);
    }

    controlPrefs.putBool("pc_en", _pump_cycle_enabled);
    controlPrefs.putUShort("pc_on", _pump_on_min);
    controlPrefs.putUShort("pc_off", _pump_off_min);

    controlPrefs.end();
}

void HydroControl::begin() {
    loadConfig();
    Serial.println("HydroControl initialized.");
}

void HydroControl::setPhTarget(float target, float tolerance) {
    _ph_target = target;
    _ph_tolerance = tolerance;
}

void HydroControl::setEcTarget(float target, float tolerance) {
    _ec_target = target;
    _ec_tolerance = tolerance;
}

void HydroControl::enableAutomation(bool ph_enabled, bool ec_enabled) {
    _ph_enabled = ph_enabled;
    _ec_enabled = ec_enabled;
    if (!_ec_enabled) {
        _pending_nutrient_b = false;
        _waiting_for_pump_a = false;
    }
}

void HydroControl::setActiveCrop(const String& crop) {
    _active_crop = crop;
}

void HydroControl::setPumpFlowRate(uint8_t index, float ml_per_sec) {
    if (index > 3) return;
    if (ml_per_sec < 0.05f) ml_per_sec = 0.05f;
    if (ml_per_sec > 50.0f) ml_per_sec = 50.0f;
    _pump_flow_rates[index] = ml_per_sec;
}

float HydroControl::getPumpFlowRate(uint8_t index) const {
    if (index > 3) return 1.0f;
    return _pump_flow_rates[index];
}

void HydroControl::setPumpCycle(bool enabled, uint16_t on_min, uint16_t off_min) {
    if (on_min < 1) on_min = 1;
    if (on_min > 1440) on_min = 1440;
    if (off_min < 1) off_min = 1;
    if (off_min > 1440) off_min = 1440;
    _pump_cycle_enabled = enabled;
    _pump_on_min = on_min;
    _pump_off_min = off_min;
}

void HydroControl::recordPumpUsage(uint8_t pump_index, unsigned long duration_ms) {
    if (pump_index > 3 || duration_ms == 0) return;
    float used_ml = (duration_ms / 1000.0f) * getPumpFlowRate(pump_index);
    _bottle_remaining_ml[pump_index] -= used_ml;
    if (_bottle_remaining_ml[pump_index] < 0.0f) {
        _bottle_remaining_ml[pump_index] = 0.0f;
    }
    char remKey[8];
    snprintf(remKey, sizeof(remKey), "rem_%u", pump_index);
    controlPrefs.begin("hydro_control", false);
    controlPrefs.putFloat(remKey, _bottle_remaining_ml[pump_index]);
    controlPrefs.end();
}

void HydroControl::refillBottle(uint8_t pump_index, float capacity_ml) {
    if (pump_index > 3) return;
    if (capacity_ml < 50.0f) capacity_ml = 50.0f;
    if (capacity_ml > 5000.0f) capacity_ml = 5000.0f;
    _bottle_capacity_ml[pump_index] = capacity_ml;
    _bottle_remaining_ml[pump_index] = capacity_ml;

    char capKey[8];
    char remKey[8];
    snprintf(capKey, sizeof(capKey), "cap_%u", pump_index);
    snprintf(remKey, sizeof(remKey), "rem_%u", pump_index);
    controlPrefs.begin("hydro_control", false);
    controlPrefs.putFloat(capKey, _bottle_capacity_ml[pump_index]);
    controlPrefs.putFloat(remKey, _bottle_remaining_ml[pump_index]);
    controlPrefs.end();
}

float HydroControl::getBottleRemainingMl(uint8_t idx) const {
    if (idx > 3) return 0.0f;
    return _bottle_remaining_ml[idx];
}

float HydroControl::getBottleCapacityMl(uint8_t idx) const {
    if (idx > 3) return 250.0f;
    return _bottle_capacity_ml[idx];
}

float HydroControl::getBottlePercent(uint8_t idx) const {
    if (idx > 3 || _bottle_capacity_ml[idx] <= 0.0f) return 0.0f;
    float pct = (_bottle_remaining_ml[idx] / _bottle_capacity_ml[idx]) * 100.0f;
    if (pct < 0.0f) pct = 0.0f;
    if (pct > 100.0f) pct = 100.0f;
    return pct;
}

bool HydroControl::isBottleLow(uint8_t idx) const {
    return getBottlePercent(idx) < 15.0f;
}

void HydroControl::resetControllers() {
    _ph_controller.reset();
    _ec_controller.reset();
    _pending_nutrient_b = false;
    _waiting_for_pump_a = false;
}

void HydroControl::factoryReset() {
    _ph_target = 6.0f;
    _ph_tolerance = 0.2f;
    _ph_enabled = false;
    _ec_target = 1.3f;
    _ec_tolerance = 0.1f;
    _ec_enabled = false;
    _active_crop = "";
    for (int i = 0; i < 4; i++) {
        _pump_flow_rates[i] = 1.0f;
        _bottle_capacity_ml[i] = 250.0f;
        _bottle_remaining_ml[i] = 250.0f;
    }
    _pump_cycle_enabled = true;
    _pump_on_min = 5;
    _pump_off_min = 30;
    resetControllers();
    _safety.resetDailyDoses();
    saveConfig();
}

void HydroControl::update() {
    unsigned long now = millis();
    _safety.checkDailyReset();

    // --- Process queued Nutrient B (two-part A+B sequential dosing with 15s mixing pause) ---
    if (_pending_nutrient_b) {
        if (!_sensors.isWaterLevelOk() || !_ec_enabled) {
            Serial.println("Cancelling queued Nutrient B dose (low water or EC auto disabled).");
            _pending_nutrient_b = false;
            _waiting_for_pump_a = false;
        } else if (_waiting_for_pump_a) {
            if (!_pumps.isDosing(0)) {
                _waiting_for_pump_a = false;
                _nutrient_b_mix_start = now;
                Serial.println("Nutrient A finished; starting 15s mixing pause before Nutrient B.");
            }
        } else if ((now - _nutrient_b_mix_start) >= NUTRIENT_AB_MIX_PAUSE_MS) {
            if (!_pumps.isAnyDosing()) {
                Serial.printf("Dosing %.2f ml Nutrient B (pump 1, %lu ms)\n",
                              _pending_nutrient_b_ml, _pending_nutrient_b_duration_ms);
                _pumps.dose(1, _pending_nutrient_b_duration_ms, 100);
                recordPumpUsage(1, _pending_nutrient_b_duration_ms);
                _safety.recordDose("ec", _pending_nutrient_b_ml);
                _pending_nutrient_b = false;
            }
        }
    }

    if ((now - _last_update) < 5000UL) return; // Run PID evaluation every 5 seconds
    _last_update = now;

    // Master water-level safety interlock for all automated dosing
    if (!_sensors.isWaterLevelOk()) {
        return;
    }

    // Never start a new automated dose while any pump is already running
    if (_pumps.isAnyDosing()) {
        return;
    }

    String reason;

    // --- pH Down Control (Pump Index 2) ---
    // Only dose pH Down when pH is ABOVE target + tolerance. NEVER dose when pH < target!
    if (_ph_enabled) {
        if (!_sensors.isPhOk()) {
            Serial.println("pH auto-dosing refused: pH probe unhealthy.");
        } else {
            float ph_current = _sensors.getPH();
            if (_safety.validateSensorReading("ph", ph_current)) {
                if (ph_current > (_ph_target + _ph_tolerance)) {
                    float ph_error = ph_current - _ph_target; // Positive error when pH is too high
                    float output = _ph_controller.computeError(ph_error);
                    if (output > 2.0f) {
                        if (_safety.canDose("ph", reason)) {
                            float dose_ml = (output / 100.0f) * 10.0f; // Scale to 10 ml max per cycle
                            unsigned long duration_ms = (unsigned long)((dose_ml / _pump_flow_rates[2]) * 1000.0f);
                            if (duration_ms < 200UL) duration_ms = 200UL;
                            if (duration_ms > HydroDosingPumps::MAX_SINGLE_DOSE_MS) {
                                duration_ms = HydroDosingPumps::MAX_SINGLE_DOSE_MS;
                            }
                            float actual_ml = (duration_ms / 1000.0f) * _pump_flow_rates[2];
                            if (_safety.validateDose("ph", actual_ml, reason)) {
                                Serial.printf("Auto pH Down: pH=%.2f > %.2f, dosing %.2f ml (%lu ms) on pump 2\n",
                                              ph_current, _ph_target, actual_ml, duration_ms);
                                _pumps.dose(2, duration_ms, 100); // pH Down pump is index 2, always 100% speed
                                recordPumpUsage(2, duration_ms);
                                _safety.recordDose("ph", actual_ml);
                                return; // Only one pump action per cycle
                            } else {
                                Serial.println("pH dose rejected: " + reason);
                            }
                        }
                    }
                } else if (ph_current <= _ph_target) {
                    _ph_controller.reset(); // Prevent integral windup once at/below target
                }
            }
        }
    }

    // --- Two-Part EC Control (Pump 0 = Nutrient A, Pump 1 = Nutrient B) ---
    // Only dose when EC is BELOW target - tolerance. NEVER dose Nutrient A or B when EC is too high!
    if (_ec_enabled && !_pending_nutrient_b) {
        if (!_sensors.isEcOk()) {
            Serial.println("EC auto-dosing refused: EC probe unhealthy.");
        } else {
            float ec_current = _sensors.getEC();
            if (_safety.validateSensorReading("ec", ec_current)) {
                if (ec_current < (_ec_target - _ec_tolerance)) {
                    float ec_error = _ec_target - ec_current; // Positive error when EC is too low
                    float output = _ec_controller.computeError(ec_error);
                    if (output > 2.0f) {
                        if (_safety.canDose("ec", reason)) {
                            float dose_each_ml = (output / 100.0f) * 20.0f; // Per-part dose (A and B each)
                            unsigned long durA_ms = (unsigned long)((dose_each_ml / _pump_flow_rates[0]) * 1000.0f);
                            unsigned long durB_ms = (unsigned long)((dose_each_ml / _pump_flow_rates[1]) * 1000.0f);
                            if (durA_ms < 200UL) durA_ms = 200UL;
                            if (durB_ms < 200UL) durB_ms = 200UL;
                            if (durA_ms > HydroDosingPumps::MAX_SINGLE_DOSE_MS) {
                                durA_ms = HydroDosingPumps::MAX_SINGLE_DOSE_MS;
                            }
                            if (durB_ms > HydroDosingPumps::MAX_SINGLE_DOSE_MS) {
                                durB_ms = HydroDosingPumps::MAX_SINGLE_DOSE_MS;
                            }
                            float actualA_ml = (durA_ms / 1000.0f) * _pump_flow_rates[0];
                            float actualB_ml = (durB_ms / 1000.0f) * _pump_flow_rates[1];
                            if (_safety.validateDose("ec", actualA_ml + actualB_ml, reason)) {
                                Serial.printf("Auto EC A+B: EC=%.2f < %.2f, dosing %.2f ml Nut A (%lu ms) then %.2f ml Nut B (%lu ms)\n",
                                              ec_current, _ec_target, actualA_ml, durA_ms, actualB_ml, durB_ms);
                                // Start Nutrient A now (always 100% speed)
                                _pumps.dose(0, durA_ms, 100);
                                recordPumpUsage(0, durA_ms);
                                _safety.recordDose("ec", actualA_ml);

                                // Queue Nutrient B to start 15s after Nutrient A finishes
                                _pending_nutrient_b = true;
                                _waiting_for_pump_a = true;
                                _pending_nutrient_b_duration_ms = durB_ms;
                                _pending_nutrient_b_ml = actualB_ml;
                            } else {
                                Serial.println("EC dose rejected: " + reason);
                            }
                        }
                    }
                } else if (ec_current >= _ec_target) {
                    _ec_controller.reset(); // Prevent integral windup once at/above target
                }
            }
        }
    }
}
