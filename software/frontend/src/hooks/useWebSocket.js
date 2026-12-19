import { useState, useEffect } from 'react';

/**
 * Normalize state payload across ESP32 firmware and Python backend
 * so camelCase and snake_case keys + diagnostics are always present.
 */
export function normalizeState(raw = {}) {
    const waterTemp = raw.water_temp ?? raw.waterTemp ?? null;
    const airTemp = raw.air_temp ?? raw.airTemp ?? null;
    const waterLevel = raw.water_level ?? raw.waterLevel ?? null;

    const phOk = raw.sensor_health?.ph_ok ?? raw.ph_ok ?? null;
    const ecOk = raw.sensor_health?.ec_ok ?? raw.ec_ok ?? null;
    const tempOk = raw.sensor_health?.temp_ok ?? raw.temp_ok ?? null;

    const normalized = {
        ...raw,
        waterTemp,
        water_temp: waterTemp,
        airTemp,
        air_temp: airTemp,
        waterLevel,
        water_level: waterLevel,
        ph_mv: raw.ph_mv ?? null,
        ec0_mv: raw.ec0_mv ?? null,
        ec1_mv: raw.ec1_mv ?? null,
        sensor_health: {
            ph_ok: phOk,
            ec_ok: ecOk,
            temp_ok: tempOk
        },
        daily_dose_ml: {
            ph: raw.daily_dose_ml?.ph ?? 0,
            ec: raw.daily_dose_ml?.ec ?? 0
        }
    };

    // Map automation_config to automation_status for the UI if coming from HTTP
    if (normalized.automation_config) {
        normalized.automation_status = {
            ...normalized.automation_config,
            current: {
                ph: normalized.ph,
                ec: normalized.ec
            }
        };
    }

    return normalized;
}

function getDemoState() {
    const jitter = (base, span) => Number((base + (Math.random() - 0.5) * span).toFixed(2));
    return normalizeState({
        firmware_version: '2.0.11-demo',
        ph: jitter(6.02, 0.08),
        ec: jitter(1.38, 0.06),
        water_temp: jitter(21.2, 0.3),
        air_temp: jitter(23.6, 0.4),
        humidity: Math.round(jitter(58, 3)),
        water_level: 88,
        do: jitter(7.9, 0.2),
        vpd: jitter(1.14, 0.05),
        main_pump: true,
        ph_mv: jitter(1542.0, 5.0),
        ec0_mv: jitter(812.0, 4.0),
        ec1_mv: jitter(808.0, 4.0),
        sensor_health: { ph_ok: true, ec_ok: true, temp_ok: true },
        daily_dose_ml: { ph: 4.5, ec: 22.0 },
        pumps: [
            { id: 0, speed: 0, is_dosing: false, flow_rate_ml_s: 1.2 },
            { id: 1, speed: 0, is_dosing: false, flow_rate_ml_s: 1.2 },
            { id: 2, speed: 0, is_dosing: false, flow_rate_ml_s: 0.8 },
            { id: 3, speed: 0, is_dosing: false, flow_rate_ml_s: 1.0 }
        ],
        automation_config: {
            targets: { ph: 6.0, ec: 1.4 },
            tolerances: { ph: 0.2, ec: 0.15 },
            enabled: { ph: true, ec: true },
            active_crop: 'lettuce'
        }
    });
}

/**
 * Custom hook that polls backend API instead of WebSockets
 * Provides real-time sensor data and connection status
 */
export function useWebSocket() {
    const [data, setData] = useState(null);
    const [isConnected, setIsConnected] = useState(false);
    const [error, setError] = useState(null);
    const { getState } = useBackendAPI();

    useEffect(() => {
        let isMounted = true;
        let timeoutId = null;

        const poll = async () => {
            try {
                const result = await getState();
                if (isMounted) {
                    setData(result);
                    setIsConnected(true);
                    setError(null);
                }
            } catch (err) {
                if (isMounted) {
                    setIsConnected(false);
                    setError('Connection error');
                }
            }
            if (isMounted) {
                timeoutId = setTimeout(poll, 2000);
            }
        };

        poll();

        return () => {
            isMounted = false;
            if (timeoutId) clearTimeout(timeoutId);
        };
    }, []);

    return { data, isConnected, error };
}

/**
 * Hook for sending API requests to backend
 */
export function useBackendAPI() {
    // Auto-detect if we are running off-device (e.g. dev server, github pages)
    const hostname = window.location.hostname;
    const isLocalhost = hostname === 'localhost' || hostname === '127.0.0.1';
    const isGithubPages = hostname.includes('github.io');

    // When developing locally, point to the local Python backend.
    const baseURL = isLocalhost ? 'http://localhost:8000' : (isGithubPages ? 'http://hydromonitor.local' : '');

    const manualDose = async (pumpIndex, durationMs) => {
        try {
            const response = await fetch(`${baseURL}/api/dosing/manual`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify({
                    pump_index: pumpIndex,
                    duration_ms: durationMs,
                }),
            });

            if (!response.ok) {
                throw new Error(`HTTP error! status: ${response.status}`);
            }

            const result = await response.json();
            console.log('Dose command sent:', result);
            return result;
        } catch (error) {
            console.error('Failed to send dose command:', error);
            throw error;
        }
    };

    const getState = async () => {
        try {
            const response = await fetch(`${baseURL}/api/state`);
            if (!response.ok) {
                throw new Error(`HTTP error! status: ${response.status}`);
            }
            const data = await response.json();
            return normalizeState(data);
        } catch (error) {
            if (isGithubPages) {
                return getDemoState();
            }
            console.error('Failed to fetch state:', error);
            throw error;
        }
    };

    return { manualDose, getState };
}
