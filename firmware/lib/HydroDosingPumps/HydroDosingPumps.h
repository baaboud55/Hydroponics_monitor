#ifndef HYDRO_DOSING_PUMPS_H
#define HYDRO_DOSING_PUMPS_H

#include <Arduino.h>

class HydroDosingPumps {
public:
    HydroDosingPumps(int pinA, int pinB, int pinPH, int pinAux);
    void begin();
    
    // Continuous speed control (0-100%)
    void setSpeed(uint8_t index, uint8_t speed);
    
    // Timed dosing - run pump for duration (milliseconds) at specified speed (0-100).
    // Hardware PWM limitation: nonzero speed runs at 100% duty.
    // Safety ceiling: duration clamped to MAX_SINGLE_DOSE_MS unless allowOverride=true.
    void dose(uint8_t index, unsigned long duration, uint8_t speed = 100, bool allowOverride = false);
    
    // Stop specific pump
    void stop(uint8_t index);
    
    // Emergency stop all pumps
    void stopAll();
    
    // Update - call in loop() for timed dosing
    void update();
    
    // Get current speed (0-100%)
    uint8_t getSpeed(uint8_t index);
    
    // Check if pump is currently dosing
    bool isDosing(uint8_t index);

    // Check if any pump is currently running/dosing (used to defer blocking network syncs)
    bool isAnyDosing();

    static const unsigned long MAX_SINGLE_DOSE_MS = 60000UL;

private:
    int _pins[4];
    uint8_t _channels[4];
    uint8_t _speeds[4];
    unsigned long _doseStartTime[4];
    unsigned long _doseDuration[4];
    bool _isDosing[4];
    
    void _setPWM(uint8_t index, uint8_t dutyCycle);
    
    static const int PWM_FREQ = 30000;     // 30 kHz for RC filter analog voltage control
    static const int PWM_RESOLUTION = 8;   // 8-bit (0-255)
};

#endif
