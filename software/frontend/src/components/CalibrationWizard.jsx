import React, { useState, useEffect, useRef } from 'react';
import {
    Activity,
    Droplets,
    Zap,
    CheckCircle2,
    AlertTriangle,
    Thermometer,
    Gauge,
    Play,
    Save,
    Sliders,
    Cpu,
    Info
} from 'lucide-react';
import { api } from '../services/api';
import { useLanguage } from '../contexts/LanguageContext';
import HardwareGuide from './HardwareGuide';

export default function CalibrationWizard({ systemData }) {
    const { t } = useLanguage();

    const [activeSubTab, setActiveSubTab] = useState('probes'); // 'probes' | 'pumps' | 'wiring'
    const [activeProbe, setActiveProbe] = useState('ph'); // 'ph' | 'ec'
    const [busyCmd, setBusyCmd] = useState(null);
    const [probeToast, setProbeToast] = useState(null); // { type, text }

    // Pump Flow Calibration State
    const [selectedPumpIdx, setSelectedPumpIdx] = useState(0);
    const [burstSecondsLeft, setBurstSecondsLeft] = useState(0);
    const [measuredMl, setMeasuredMl] = useState('');
    const [isSavingFlow, setIsSavingFlow] = useState(false);
    const [pumpStatus, setPumpStatus] = useState(null);
    const burstIntervalRef = useRef(null);

    useEffect(() => {
        return () => {
            if (burstIntervalRef.current) clearInterval(burstIntervalRef.current);
        };
    }, []);

    // Live Probe Diagnostics
    const phMv = systemData?.ph_mv;
    const ec0Mv = systemData?.ec0_mv;
    const ec1Mv = systemData?.ec1_mv;
    const waterTemp = systemData?.water_temp ?? systemData?.waterTemp;
    const health = {
        ph_ok: systemData?.sensor_health?.ph_ok ?? systemData?.ph_ok ?? null,
        ec_ok: systemData?.sensor_health?.ec_ok ?? systemData?.ec_ok ?? null,
        temp_ok: systemData?.sensor_health?.temp_ok ?? systemData?.temp_ok ?? null
    };

    const PROBE_STEPS = {
        ph: [
            {
                id: 'clear',
                badge: '01',
                title: t('clearCalibration'),
                description: t('resetPh'),
                command: 'cal,clear',
                actionLabel: t('clearData'),
                variant: 'subtle'
            },
            {
                id: 'ph7',
                badge: '02',
                title: t('midCalibration'),
                description: t('rinsePh'),
                command: 'cal,7',
                actionLabel: t('calPh7'),
                variant: 'primary'
            },
            {
                id: 'ph4',
                badge: '03',
                title: t('slopeCalibration'),
                description: t('rinsePh4'),
                command: 'cal,4',
                actionLabel: t('calPh4'),
                variant: 'primary'
            },
            {
                id: 'ph10',
                badge: '04',
                title: t('highCalibration'),
                description: t('rinsePh10'),
                command: 'cal,10',
                actionLabel: t('calPh10'),
                variant: 'subtle'
            }
        ],
        ec: [
            {
                id: 'clear',
                badge: '01',
                title: t('clearCalibration'),
                description: t('resetEc'),
                command: 'cal,clear',
                actionLabel: t('clearData'),
                variant: 'subtle'
            },
            {
                id: 'dry',
                badge: '02',
                title: t('dryCalibration'),
                description: t('dryEc'),
                command: 'cal,dry',
                actionLabel: t('calEcDry'),
                variant: 'primary'
            },
            {
                id: 'buf',
                badge: '03',
                title: t('bufferCalibration'),
                description: t('bufferEc'),
                command: 'cal,1.41',
                actionLabel: t('calEcBuffer'),
                variant: 'primary'
            }
        ]
    };

    const PUMP_OPTIONS = [
        { idx: 0, label: t('pumpALabel'), color: 'text-[#1B4332]', activeBg: 'bg-[#EAF3ED] border-[#2D6A4F]' },
        { idx: 1, label: t('pumpBLabel'), color: 'text-[#0E7490]', activeBg: 'bg-cyan-50 border-[#0E7490]' },
        { idx: 2, label: t('phDownLabel'), color: 'text-[#6D28D9]', activeBg: 'bg-violet-50 border-[#6D28D9]' }
    ];

    const handleCalibrateStep = async (sensorId, command) => {
        setBusyCmd(command);
        setProbeToast(null);
        try {
            await api.sendCalibration(sensorId, command);
            setProbeToast({ type: 'success', text: `${t('calComplete')} (${command})` });
            setTimeout(() => setProbeToast(null), 3500);
        } catch (err) {
            setProbeToast({ type: 'error', text: err.message });
        } finally {
            setBusyCmd(null);
        }
    };

    const handleRunPumpBurst = async () => {
        if (burstSecondsLeft > 0) return;
        setPumpStatus(null);
        try {
            await api.manualDose(selectedPumpIdx, 10000, 100);
            setPumpStatus({ type: 'success', text: t('pumpBurstStarted') });
            setBurstSecondsLeft(10);

            if (burstIntervalRef.current) clearInterval(burstIntervalRef.current);
            burstIntervalRef.current = setInterval(() => {
                setBurstSecondsLeft((prev) => {
                    if (prev <= 1) {
                        clearInterval(burstIntervalRef.current);
                        burstIntervalRef.current = null;
                        return 0;
                    }
                    return prev - 1;
                });
            }, 1000);
        } catch (err) {
            setPumpStatus({ type: 'error', text: `${t('pumpBurstFailed')}: ${err.message}` });
        }
    };

    const parsedMl = parseFloat(measuredMl);
    const computedFlowRate = !Number.isNaN(parsedMl) && parsedMl > 0 ? parsedMl / 10 : null;
    const savedPumpFlow = systemData?.pumps?.[selectedPumpIdx]?.flow_rate_ml_s;

    const handleSaveFlowRate = async () => {
        if (!computedFlowRate) {
            setPumpStatus({ type: 'error', text: t('enterValidMl') });
            return;
        }
        setIsSavingFlow(true);
        setPumpStatus(null);
        try {
            await api.setPumpFlowRate(selectedPumpIdx, Number(computedFlowRate.toFixed(3)));
            setPumpStatus({ type: 'success', text: t('flowRateSaved') });
        } catch (err) {
            setPumpStatus({ type: 'error', text: `${t('flowRateFailed')}: ${err.message}` });
        } finally {
            setIsSavingFlow(false);
        }
    };

    const HealthBadge = ({ label, ok }) => {
        const style =
            ok === true
                ? 'bg-[#EAF3ED] text-[#15803D] border-[#2D6A4F]/20'
                : ok === false
                    ? 'bg-[#FFE4E6] text-[#BE123C] border-[#BE123C]/25'
                    : 'bg-[#F2EFE9] text-[#5C6B61] border-[#E6E2D8]';
        const labelText = ok === true ? t('probeOk') : ok === false ? t('probeCheck') : t('probeNa');

        return (
            <span className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${style}`}>
                {ok === true ? (
                    <CheckCircle2 className="w-3 h-3" />
                ) : ok === false ? (
                    <AlertTriangle className="w-3 h-3" />
                ) : (
                    <span className="w-1.5 h-1.5 rounded-full bg-[#A8B0AA]" />
                )}
                <span>{label}: {labelText}</span>
            </span>
        );
    };

    return (
        <div className="space-y-4 animate-kalaa-in text-start">
            {/* LIVE PROBE TELEMETRY STRIP (PINNED AT TOP) */}
            <section className="kalaa-card p-4 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2.5 border-b border-[#E6E2D8]">
                    <div className="flex items-center gap-2 text-sm font-bold text-[#1A241E]">
                        <Activity className="w-4 h-4 text-[#1B4332]" />
                        <span>{t('probeDiagnostics')}</span>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                        <HealthBadge label="pH" ok={health.ph_ok} />
                        <HealthBadge label="EC" ok={health.ec_ok} />
                        <HealthBadge label={t('temp')} ok={health.temp_ok} />
                    </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div className="kalaa-well px-3.5 py-2.5 flex items-center justify-between">
                        <span className="text-xs font-medium text-[#5C6B61] flex items-center gap-1.5">
                            <Droplets className="w-3.5 h-3.5 text-[#6D28D9]" />
                            {t('phVoltage')}
                        </span>
                        <span className="font-mono font-bold text-sm text-[#6D28D9] tabular-nums" dir="ltr">
                            {phMv != null ? `${Number(phMv).toFixed(1)} mV` : '--'}
                        </span>
                    </div>

                    <div className="kalaa-well px-3.5 py-2.5 flex items-center justify-between">
                        <span className="text-xs font-medium text-[#5C6B61] flex items-center gap-1.5">
                            <Zap className="w-3.5 h-3.5 text-[#0E7490]" />
                            {t('ecVoltage')}
                        </span>
                        <span className="font-mono font-bold text-sm text-[#0E7490] tabular-nums" dir="ltr">
                            {ec0Mv != null || ec1Mv != null
                                ? `${ec0Mv != null ? Number(ec0Mv).toFixed(0) : '--'} / ${ec1Mv != null ? Number(ec1Mv).toFixed(0) : '--'} mV`
                                : '--'}
                        </span>
                    </div>

                    <div className="kalaa-well px-3.5 py-2.5 flex items-center justify-between">
                        <span className="text-xs font-medium text-[#5C6B61] flex items-center gap-1.5">
                            <Thermometer className="w-3.5 h-3.5 text-[#2D6A4F]" />
                            {t('waterTempLabel')}
                        </span>
                        <span className="font-mono font-bold text-sm text-[#1B4332] tabular-nums" dir="ltr">
                            {waterTemp != null ? `${Number(waterTemp).toFixed(1)} °C` : '--'}
                        </span>
                    </div>
                </div>
            </section>

            {/* 3-TAB SUB-SWITCHER */}
            <div className="inline-flex w-full sm:w-auto p-1 rounded-xl bg-[#F2EFE9] border border-[#E6E2D8]">
                {[
                    { id: 'probes', label: t('labProbeTab'), icon: Sliders },
                    { id: 'pumps', label: t('labPumpTab'), icon: Gauge },
                    { id: 'wiring', label: t('labWiringTab'), icon: Cpu }
                ].map((tab) => (
                    <button
                        key={tab.id}
                        type="button"
                        onClick={() => setActiveSubTab(tab.id)}
                        className={`flex-1 sm:flex-initial px-3.5 sm:px-4 py-2 rounded-lg text-xs font-semibold transition-all flex items-center justify-center gap-1.5 ${
                            activeSubTab === tab.id
                                ? 'bg-[#1B4332] text-white shadow-sm'
                                : 'text-[#5C6B61] hover:text-[#1A241E]'
                        }`}
                    >
                        <tab.icon className="w-3.5 h-3.5 shrink-0" />
                        <span>{tab.label}</span>
                    </button>
                ))}
            </div>

            {/* SUB-TAB 1: PROBE CALIBRATION */}
            {activeSubTab === 'probes' && (
                <section className="kalaa-card p-4 sm:p-5 space-y-4 animate-kalaa-in">
                    {/* Sensor Selector + Live Reading */}
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3.5 border-b border-[#E6E2D8]">
                        <div className="inline-flex p-1 rounded-xl bg-[#F2EFE9] border border-[#E6E2D8] self-start">
                            <button
                                type="button"
                                onClick={() => setActiveProbe('ph')}
                                className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 ${
                                    activeProbe === 'ph'
                                        ? 'bg-white text-[#6D28D9] shadow-sm border border-violet-200/80'
                                        : 'text-[#5C6B61] hover:text-[#1A241E]'
                                }`}
                            >
                                <Droplets className="w-3.5 h-3.5" />
                                {t('phProbe')}
                            </button>
                            <button
                                type="button"
                                onClick={() => setActiveProbe('ec')}
                                className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 ${
                                    activeProbe === 'ec'
                                        ? 'bg-white text-[#0E7490] shadow-sm border border-cyan-200/80'
                                        : 'text-[#5C6B61] hover:text-[#1A241E]'
                                }`}
                            >
                                <Zap className="w-3.5 h-3.5" />
                                {t('ecProbe')}
                            </button>
                        </div>

                        <div className="kalaa-well px-3.5 py-2 flex items-center gap-3 self-start sm:self-auto">
                            <span className="text-xs font-medium text-[#5C6B61]">{t('liveReading')}</span>
                            <span
                                className={`text-lg font-extrabold font-mono tabular-nums ${
                                    activeProbe === 'ph' ? 'text-[#6D28D9]' : 'text-[#0E7490]'
                                }`}
                                dir="ltr"
                            >
                                {systemData?.[activeProbe] != null
                                    ? `${Number(systemData[activeProbe]).toFixed(2)} ${activeProbe === 'ph' ? 'pH' : 'mS/cm'}`
                                    : '--'}
                            </span>
                        </div>
                    </div>

                    {/* Stability Advice */}
                    <div className="p-3 rounded-xl bg-[#EAF3ED] border border-[#2D6A4F]/20 flex items-center gap-2 text-xs font-medium text-[#1B4332]">
                        <Info className="w-4 h-4 text-[#2D6A4F] shrink-0" />
                        <span>{t('stabilityTip')}</span>
                    </div>

                    {probeToast && (
                        <div
                            className={`p-3 rounded-xl text-xs font-semibold border flex items-center gap-2 ${
                                probeToast.type === 'success'
                                    ? 'bg-[#EAF3ED] border-[#2D6A4F]/25 text-[#1B4332]'
                                    : 'bg-[#FFE4E6] border-[#BE123C]/25 text-[#BE123C]'
                            }`}
                        >
                            {probeToast.type === 'success' ? (
                                <CheckCircle2 className="w-4 h-4 text-[#15803D] shrink-0" />
                            ) : (
                                <AlertTriangle className="w-4 h-4 text-[#BE123C] shrink-0" />
                            )}
                            <span>{probeToast.text}</span>
                        </div>
                    )}

                    {/* Guided Calibration Step Cards */}
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
                        {PROBE_STEPS[activeProbe].map((step) => {
                            const isBusy = busyCmd === step.command;
                            return (
                                <div key={step.id} className="kalaa-well p-4 flex flex-col justify-between gap-3.5">
                                    <div>
                                        <div className="flex items-center gap-2 mb-1.5">
                                            <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded-md bg-white border border-[#E6E2D8] text-[#1B4332]">
                                                {step.badge}
                                            </span>
                                            <h3 className="text-xs sm:text-sm font-bold text-[#1A241E]">{step.title}</h3>
                                        </div>
                                        <p className="text-xs text-[#5C6B61] leading-relaxed">{step.description}</p>
                                    </div>

                                    <button
                                        type="button"
                                        disabled={Boolean(busyCmd)}
                                        onClick={() => handleCalibrateStep(activeProbe, step.command)}
                                        className={`w-full py-2 px-3 rounded-xl text-xs font-bold transition-all disabled:opacity-45 ${
                                            step.variant === 'primary'
                                                ? 'bg-[#1B4332] hover:bg-[#2D6A4F] text-white shadow-sm'
                                                : 'bg-white hover:bg-[#EAF3ED] border border-[#E6E2D8] text-[#1A241E]'
                                        }`}
                                    >
                                        {isBusy ? t('processing') : step.actionLabel}
                                    </button>
                                </div>
                            );
                        })}
                    </div>
                </section>
            )}

            {/* SUB-TAB 2: PUMP FLOW CALIBRATION */}
            {activeSubTab === 'pumps' && (
                <section className="kalaa-card p-4 sm:p-5 space-y-4 animate-kalaa-in">
                    <div>
                        <h2 className="text-base font-bold text-[#1A241E] flex items-center gap-2">
                            <Gauge className="w-4 h-4 text-[#1B4332]" />
                            <span>{t('pumpFlowTab')}</span>
                        </h2>
                        <p className="text-xs text-[#5C6B61] mt-1 leading-relaxed">{t('pumpCalInstructions')}</p>
                    </div>

                    {/* Pump Selector */}
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        {PUMP_OPTIONS.map((pump) => {
                            const active = selectedPumpIdx === pump.idx;
                            const rate = systemData?.pumps?.[pump.idx]?.flow_rate_ml_s;
                            return (
                                <button
                                    key={pump.idx}
                                    type="button"
                                    disabled={burstSecondsLeft > 0}
                                    onClick={() => {
                                        setSelectedPumpIdx(pump.idx);
                                        setMeasuredMl('');
                                        setPumpStatus(null);
                                    }}
                                    className={`p-3.5 rounded-xl border text-start transition-all disabled:opacity-50 ${
                                        active
                                            ? `${pump.activeBg} shadow-sm`
                                            : 'bg-[#F2EFE9] border-[#E6E2D8] text-[#5C6B61] hover:bg-white hover:text-[#1A241E]'
                                    }`}
                                >
                                    <div className={`text-sm font-bold ${active ? pump.color : 'text-[#1A241E]'}`}>{pump.label}</div>
                                    <div className="text-xs font-mono text-[#5C6B61] mt-1 tabular-nums" dir="ltr">
                                        {rate != null ? `${Number(rate).toFixed(2)} mL/s` : '1.00 mL/s'}
                                    </div>
                                </button>
                            );
                        })}
                    </div>

                    <div className="kalaa-well px-4 py-2.5 flex items-center justify-between text-xs">
                        <span className="text-[#5C6B61] font-medium">{t('currentFlowRate')}</span>
                        <span className="font-mono font-bold text-[#1B4332] tabular-nums" dir="ltr">
                            {savedPumpFlow != null ? `${Number(savedPumpFlow).toFixed(2)} mL/s` : '-- mL/s'}
                        </span>
                    </div>

                    {/* 10s Test Burst */}
                    <div className="space-y-2">
                        <button
                            type="button"
                            onClick={handleRunPumpBurst}
                            disabled={burstSecondsLeft > 0}
                            className="w-full py-2.5 px-5 rounded-xl bg-[#1B4332] hover:bg-[#2D6A4F] disabled:bg-[#9DB5A7] text-white font-bold text-sm transition-all flex items-center justify-center gap-2 shadow-sm"
                        >
                            <Play className="w-4 h-4" />
                            <span>
                                {burstSecondsLeft > 0 ? `${t('burstRunning')} (${burstSecondsLeft}s)` : t('run10sBurst')}
                            </span>
                        </button>
                        {burstSecondsLeft > 0 && (
                            <div className="w-full h-2 rounded-full bg-[#ECEAE4] overflow-hidden">
                                <div
                                    className="h-full bg-[#2D6A4F] transition-all duration-1000 ease-linear"
                                    style={{ width: `${((10 - burstSecondsLeft) / 10) * 100}%` }}
                                />
                            </div>
                        )}
                    </div>

                    {/* Measured Volume -> Computed mL/s */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
                        <div>
                            <label htmlFor="kalaa-measured-ml" className="block text-xs font-semibold text-[#5C6B61] mb-1.5">
                                {t('measuredVolumeLabel')}
                            </label>
                            <input
                                id="kalaa-measured-ml"
                                type="number"
                                inputMode="decimal"
                                step="0.1"
                                min="0"
                                value={measuredMl}
                                onChange={(e) => setMeasuredMl(e.target.value)}
                                placeholder="12.5"
                                dir="ltr"
                                className="w-full px-4 py-2.5 rounded-xl bg-[#F2EFE9] focus:bg-white border border-[#E6E2D8] focus:border-[#1B4332] outline-none text-[#1A241E] font-mono text-base tabular-nums"
                            />
                        </div>

                        <div className="kalaa-well px-4 py-2.5 flex flex-col justify-center">
                            <span className="text-[11px] text-[#5C6B61]">{t('computedFlowRate')}</span>
                            <span className="text-lg font-extrabold font-mono text-[#0E7490] tabular-nums mt-0.5" dir="ltr">
                                {computedFlowRate ? `${computedFlowRate.toFixed(2)} mL/s` : '-- mL/s'}
                            </span>
                        </div>
                    </div>

                    <button
                        type="button"
                        onClick={handleSaveFlowRate}
                        disabled={!computedFlowRate || isSavingFlow}
                        className="w-full py-2.5 px-5 rounded-xl bg-[#EAF3ED] hover:bg-[#1B4332] hover:text-white disabled:opacity-40 disabled:cursor-not-allowed text-[#1B4332] font-bold text-sm transition-all flex items-center justify-center gap-2 border border-[#2D6A4F]/25"
                    >
                        <Save className="w-4 h-4" />
                        <span>{isSavingFlow ? t('saving') : t('saveFlowRate')}</span>
                    </button>

                    {pumpStatus && (
                        <div
                            className={`p-3 rounded-xl text-xs font-semibold border flex items-center gap-2 ${
                                pumpStatus.type === 'success'
                                    ? 'bg-[#EAF3ED] border-[#2D6A4F]/25 text-[#1B4332]'
                                    : 'bg-[#FFE4E6] border-[#BE123C]/25 text-[#BE123C]'
                            }`}
                        >
                            {pumpStatus.type === 'success' ? (
                                <CheckCircle2 className="w-4 h-4 text-[#15803D] shrink-0" />
                            ) : (
                                <AlertTriangle className="w-4 h-4 text-[#BE123C] shrink-0" />
                            )}
                            <span>{pumpStatus.text}</span>
                        </div>
                    )}
                </section>
            )}

            {/* SUB-TAB 3: WIRING & SAFETY */}
            {activeSubTab === 'wiring' && <HardwareGuide />}
        </div>
    );
}
