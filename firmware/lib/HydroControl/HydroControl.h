#ifndef HYDRO_CONTROL_H
#define HYDRO_CONTROL_H

#include <Arduino.h>
#include <HydroSensors.h>
#include <HydroDosingPumps.h>

struct PIDParameters {
    float kp;
    float ki;
    float kd;
    float output_min;
    float output_max;
};

class PIDController {
public:
    PIDController(PIDParameters params, float sample_time = 1.0);
    float compute(float setpoint, float current_value);
    float computeError(float error);
    void reset();

private:
    PIDParameters _params;
    float _sample_time;
    float _last_error;
    float _integral;
    unsigned long _last_time;
    bool _initialized;
};

struct SafetyLimits {
    float max_ph_dose_ml;
    float max_ec_dose_ml;
    float max_daily_ph_ml;
    float max_daily_ec_ml;
    unsigned long min_dose_interval_sec;
};

class SafetyManager {
public:
    SafetyManager();
    void updateLimits(SafetyLimits limits);
    
    bool validateSensorReading(const char* type, float value);
    bool canDose(const char* parameter, String& reason);
    bool validateDose(const char* parameter, float amount_ml, String& reason);
    void recordDose(const char* parameter, float amount_ml = 0.0f);

    float getDailyPhDoseMl() const { return _daily_ph_ml; }
    float getDailyEcDoseMl() const { return _daily_ec_ml; }
    void resetDailyDoses();
    void checkDailyReset();

private:
    SafetyLimits _limits;
    unsigned long _last_ph_dose_time;
    unsigned long _last_ec_dose_time;
    bool _has_dosed_ph;
    bool _has_dosed_ec;
    float _daily_ph_ml;
    float _daily_ec_ml;
    unsigned long _daily_reset_time;
};

class HydroControl {
public:
    HydroControl(HydroSensors& sensors, HydroDosingPumps& pumps);
    
    void begin();
    void update(); // Call in main loop
    
    // Configuration
    void setPhTarget(float target, float tolerance);
    void setEcTarget(float target, float tolerance);
    void enableAutomation(bool ph_enabled, bool ec_enabled);
    void setActiveCrop(const String& crop);
    void setPumpFlowRate(uint8_t index, float ml_per_sec);
    void setPumpCycle(bool enabled, uint16_t on_min, uint16_t off_min);

    // Volumetric Bottle Fuel Gauge (persisted to NVS)
    void recordPumpUsage(uint8_t pump_index, unsigned long duration_ms);
    void refillBottle(uint8_t pump_index, float capacity_ml = 250.0f);
    float getBottleRemainingMl(uint8_t idx) const;
    float getBottleCapacityMl(uint8_t idx) const;
    float getBottlePercent(uint8_t idx) const;
    bool isBottleLow(uint8_t idx) const;
    
    // Manual / Reset
    void resetControllers();
    void factoryReset();

    float getPhTarget() const { return _ph_target; }
    float getPhTolerance() const { return _ph_tolerance; }
    bool isPhEnabled() const { return _ph_enabled; }
    
    float getEcTarget() const { return _ec_target; }
    float getEcTolerance() const { return _ec_tolerance; }
    bool isEcEnabled() const { return _ec_enabled; }

    String getActiveCrop() const { return _active_crop; }
    float getPumpFlowRate(uint8_t index) const;
    bool isPumpCycleEnabled() const { return _pump_cycle_enabled; }
    uint16_t getPumpOnMin() const { return _pump_on_min; }
    uint16_t getPumpOffMin() const { return _pump_off_min; }
    float getDailyPhDoseMl() const { return _safety.getDailyPhDoseMl(); }
    float getDailyEcDoseMl() const { return _safety.getDailyEcDoseMl(); }
    
    void loadConfig();
    void saveConfig();

private:
    HydroSensors& _sensors;
    HydroDosingPumps& _pumps;
    
    PIDController _ph_controller;
    PIDController _ec_controller;
    SafetyManager _safety;
    
    float _ph_target;
    float _ph_tolerance;
    bool _ph_enabled;
    
    float _ec_target;
    float _ec_tolerance;
    bool _ec_enabled;

    String _active_crop;
    float _pump_flow_rates[4];     // ml/sec per dosing pump (0:NutA, 1:NutB, 2:pH Down, 3:Aux)
    float _bottle_remaining_ml[4]; // Volumetric fuel gauge remaining ml per bottle
    float _bottle_capacity_ml[4];  // Volumetric fuel gauge capacity ml per bottle

    bool _pump_cycle_enabled;
    uint16_t _pump_on_min;
    uint16_t _pump_off_min;

    // Non-blocking two-part Nutrient A -> 15s mixing pause -> Nutrient B state machine
    bool _pending_nutrient_b;
    bool _waiting_for_pump_a;
    unsigned long _nutrient_b_mix_start;
    unsigned long _pending_nutrient_b_duration_ms;
    float _pending_nutrient_b_ml;
    
    unsigned long _last_update;

    static const unsigned long NUTRIENT_AB_MIX_PAUSE_MS = 15000UL;
};

#endif
