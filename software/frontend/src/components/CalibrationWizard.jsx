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
        { idx: 0, label: t('pumpALabel'), color: 'text-emerald-300', activeBg: 'bg-emerald-500/15 border-emerald-400/50' },
        { idx: 1, label: t('pumpBLabel'), color: 'text-cyan-300', activeBg: 'bg-cyan-500/15 border-cyan-400/50' },
        { idx: 2, label: t('phDownLabel'), color: 'text-violet-300', activeBg: 'bg-violet-500/15 border-violet-400/50' }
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
                ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                : ok === false
                    ? 'bg-rose-500/15 text-rose-300 border-rose-500/30'
                    : 'bg-white/[0.04] text-slate-400 border-white/[0.08]';
        const labelText = ok === true ? t('probeOk') : ok === false ? t('probeCheck') : t('probeNa');

        return (
            <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold border ${style}`}>
                {ok === true ? (
                    <CheckCircle2 className="w-3 h-3" />
                ) : ok === false ? (
                    <AlertTriangle className="w-3 h-3" />
                ) : (
                    <span className="w-1.5 h-1.5 rounded-full bg-slate-500" />
                )}
                <span>{label}: {labelText}</span>
            </span>
        );
    };

    return (
        <div className="space-y-5 animate-kalaa-in text-start">
            {/* LIVE PROBE TELEMETRY STRIP (PINNED AT TOP) */}
            <section className="kalaa-card p-4 sm:p-5 space-y-3.5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pb-3 border-b border-white/[0.06]">
                    <div className="flex items-center gap-2 text-sm font-bold text-emerald-50">
                        <Activity className="w-4 h-4 text-emerald-400" />
                        <span>{t('probeDiagnostics')}</span>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                        <HealthBadge label="pH" ok={health.ph_ok} />
                        <HealthBadge label="EC" ok={health.ec_ok} />
                        <HealthBadge label={t('temp')} ok={health.temp_ok} />
                    </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div className="kalaa-well px-3.5 py-3 flex items-center justify-between">
                        <span className="text-xs text-slate-400 flex items-center gap-1.5">
                            <Droplets className="w-3.5 h-3.5 text-violet-400" />
                            {t('phVoltage')}
                        </span>
                        <span className="font-mono font-bold text-sm text-violet-300 tabular-nums" dir="ltr">
                            {phMv != null ? `${Number(phMv).toFixed(1)} mV` : '--'}
                        </span>
                    </div>

                    <div className="kalaa-well px-3.5 py-3 flex items-center justify-between">
                        <span className="text-xs text-slate-400 flex items-center gap-1.5">
                            <Zap className="w-3.5 h-3.5 text-cyan-400" />
                            {t('ecVoltage')}
                        </span>
                        <span className="font-mono font-bold text-sm text-cyan-300 tabular-nums" dir="ltr">
                            {ec0Mv != null || ec1Mv != null
                                ? `${ec0Mv != null ? Number(ec0Mv).toFixed(0) : '--'} / ${ec1Mv != null ? Number(ec1Mv).toFixed(0) : '--'} mV`
                                : '--'}
                        </span>
                    </div>

                    <div className="kalaa-well px-3.5 py-3 flex items-center justify-between">
                        <span className="text-xs text-slate-400 flex items-center gap-1.5">
                            <Thermometer className="w-3.5 h-3.5 text-emerald-400" />
                            {t('waterTempLabel')}
                        </span>
                        <span className="font-mono font-bold text-sm text-emerald-300 tabular-nums" dir="ltr">
                            {waterTemp != null ? `${Number(waterTemp).toFixed(1)} °C` : '--'}
                        </span>
                    </div>
                </div>
            </section>

            {/* 3-TAB SUB-SWITCHER */}
            <div className="inline-flex w-full sm:w-auto p-1 rounded-2xl bg-[#0D1712] border border-emerald-500/15">
                {[
                    { id: 'probes', label: t('labProbeTab'), icon: Sliders },
                    { id: 'pumps', label: t('labPumpTab'), icon: Gauge },
                    { id: 'wiring', label: t('labWiringTab'), icon: Cpu }
                ].map((tab) => (
                    <button
                        key={tab.id}
                        type="button"
                        onClick={() => setActiveSubTab(tab.id)}
                        className={`flex-1 sm:flex-initial px-3.5 sm:px-5 py-2.5 rounded-xl text-xs sm:text-sm font-semibold transition-all flex items-center justify-center gap-2 ${
                            activeSubTab === tab.id
                                ? 'bg-emerald-500 text-[#060B08] shadow'
                                : 'text-slate-400 hover:text-emerald-100'
                        }`}
                    >
                        <tab.icon className="w-4 h-4 shrink-0" />
                        <span>{tab.label}</span>
                    </button>
                ))}
            </div>

            {/* SUB-TAB 1: PROBE CALIBRATION */}
            {activeSubTab === 'probes' && (
                <section className="kalaa-card p-5 sm:p-6 space-y-5 animate-kalaa-in">
                    {/* Sensor Selector + Live Reading */}
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-white/[0.06]">
                        <div className="inline-flex p-1 rounded-xl bg-[#09110D] border border-white/[0.06] self-start">
                            <button
                                type="button"
                                onClick={() => setActiveProbe('ph')}
                                className={`px-4 py-2 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 ${
                                    activeProbe === 'ph'
                                        ? 'bg-violet-500/20 text-violet-200 border border-violet-400/40'
                                        : 'text-slate-400 hover:text-emerald-100'
                                }`}
                            >
                                <Droplets className="w-3.5 h-3.5" />
                                {t('phProbe')}
                            </button>
                            <button
                                type="button"
                                onClick={() => setActiveProbe('ec')}
                                className={`px-4 py-2 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 ${
                                    activeProbe === 'ec'
                                        ? 'bg-cyan-500/20 text-cyan-200 border border-cyan-400/40'
                                        : 'text-slate-400 hover:text-emerald-100'
                                }`}
                            >
                                <Zap className="w-3.5 h-3.5" />
                                {t('ecProbe')}
                            </button>
                        </div>

                        <div className="kalaa-well px-4 py-2.5 flex items-center gap-3 self-start sm:self-auto">
                            <span className="text-xs text-slate-400">{t('liveReading')}</span>
                            <span
                                className={`text-xl font-extrabold font-mono tabular-nums ${
                                    activeProbe === 'ph' ? 'text-violet-300' : 'text-cyan-300'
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
                    <div className="p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-500/20 flex items-center gap-2.5 text-xs text-emerald-200">
                        <Info className="w-4 h-4 text-emerald-400 shrink-0" />
                        <span>{t('stabilityTip')}</span>
                    </div>

                    {probeToast && (
                        <div
                            className={`p-3.5 rounded-xl text-xs font-semibold border flex items-center gap-2 ${
                                probeToast.type === 'success'
                                    ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-200'
                                    : 'bg-rose-500/15 border-rose-500/30 text-rose-200'
                            }`}
                        >
                            {probeToast.type === 'success' ? (
                                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                            ) : (
                                <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
                            )}
                            <span>{probeToast.text}</span>
                        </div>
                    )}

                    {/* Guided Calibration Step Cards */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                        {PROBE_STEPS[activeProbe].map((step) => {
                            const isBusy = busyCmd === step.command;
                            return (
                                <div key={step.id} className="kalaa-well p-4 flex flex-col justify-between gap-4">
                                    <div>
                                        <div className="flex items-center gap-2 mb-2">
                                            <span className="text-[11px] font-mono font-bold px-2 py-0.5 rounded-md bg-white/[0.06] text-emerald-300">
                                                {step.badge}
                                            </span>
                                            <h3 className="text-sm font-bold text-emerald-50">{step.title}</h3>
                                        </div>
                                        <p className="text-xs text-slate-400 leading-relaxed">{step.description}</p>
                                    </div>

                                    <button
                                        type="button"
                                        disabled={Boolean(busyCmd)}
                                        onClick={() => handleCalibrateStep(activeProbe, step.command)}
                                        className={`w-full py-2.5 px-4 rounded-xl text-xs font-bold transition-all disabled:opacity-45 ${
                                            step.variant === 'primary'
                                                ? 'bg-emerald-500 hover:bg-emerald-400 text-[#060B08]'
                                                : 'bg-white/[0.06] hover:bg-white/[0.1] border border-white/10 text-emerald-100'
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
                <section className="kalaa-card p-5 sm:p-6 space-y-5 animate-kalaa-in">
                    <div>
                        <h2 className="text-base sm:text-lg font-bold text-emerald-50 flex items-center gap-2">
                            <Gauge className="w-5 h-5 text-emerald-400" />
                            <span>{t('pumpFlowTab')}</span>
                        </h2>
                        <p className="text-xs text-slate-400 mt-1 leading-relaxed">{t('pumpCalInstructions')}</p>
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
                                            ? `${pump.activeBg} text-emerald-50`
                                            : 'bg-[#09110D] border-white/[0.07] text-slate-400 hover:border-white/15 hover:text-emerald-100'
                                    }`}
                                >
                                    <div className={`text-sm font-bold ${active ? pump.color : ''}`}>{pump.label}</div>
                                    <div className="text-xs font-mono text-slate-400 mt-1 tabular-nums" dir="ltr">
                                        {rate != null ? `${Number(rate).toFixed(2)} mL/s` : '1.00 mL/s'}
                                    </div>
                                </button>
                            );
                        })}
                    </div>

                    <div className="kalaa-well px-4 py-3 flex items-center justify-between text-xs">
                        <span className="text-slate-400">{t('currentFlowRate')}</span>
                        <span className="font-mono font-bold text-emerald-300 tabular-nums" dir="ltr">
                            {savedPumpFlow != null ? `${Number(savedPumpFlow).toFixed(2)} mL/s` : '-- mL/s'}
                        </span>
                    </div>

                    {/* 10s Test Burst */}
                    <div className="space-y-2.5">
                        <button
                            type="button"
                            onClick={handleRunPumpBurst}
                            disabled={burstSecondsLeft > 0}
                            className="w-full py-3 px-5 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:bg-emerald-900/60 disabled:text-emerald-300 text-[#060B08] font-bold text-sm transition-all flex items-center justify-center gap-2"
                        >
                            <Play className="w-4 h-4" />
                            <span>
                                {burstSecondsLeft > 0 ? `${t('burstRunning')} (${burstSecondsLeft}s)` : t('run10sBurst')}
                            </span>
                        </button>
                        {burstSecondsLeft > 0 && (
                            <div className="w-full h-2 rounded-full bg-[#09110D] border border-white/[0.06] overflow-hidden">
                                <div
                                    className="h-full bg-emerald-400 transition-all duration-1000 ease-linear"
                                    style={{ width: `${((10 - burstSecondsLeft) / 10) * 100}%` }}
                                />
                            </div>
                        )}
                    </div>

                    {/* Measured Volume -> Computed mL/s */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 items-end">
                        <div>
                            <label htmlFor="kalaa-measured-ml" className="block text-xs font-medium text-slate-300 mb-1.5">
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
                                className="w-full px-4 py-3 rounded-xl bg-[#09110D] border border-white/10 focus:border-emerald-500/60 outline-none text-emerald-50 font-mono text-lg tabular-nums"
                            />
                        </div>

                        <div className="kalaa-well px-4 py-3 flex flex-col justify-center">
                            <span className="text-[11px] text-slate-400">{t('computedFlowRate')}</span>
                            <span className="text-xl font-extrabold font-mono text-cyan-300 tabular-nums mt-0.5" dir="ltr">
                                {computedFlowRate ? `${computedFlowRate.toFixed(2)} mL/s` : '-- mL/s'}
                            </span>
                        </div>
                    </div>

                    <button
                        type="button"
                        onClick={handleSaveFlowRate}
                        disabled={!computedFlowRate || isSavingFlow}
                        className="w-full py-3 px-5 rounded-xl bg-white/[0.08] hover:bg-emerald-500 hover:text-[#060B08] disabled:opacity-40 disabled:cursor-not-allowed text-emerald-50 font-bold text-sm transition-all flex items-center justify-center gap-2 border border-white/10"
                    >
                        <Save className="w-4 h-4" />
                        <span>{isSavingFlow ? t('saving') : t('saveFlowRate')}</span>
                    </button>

                    {pumpStatus && (
                        <div
                            className={`p-3.5 rounded-xl text-xs font-semibold border flex items-center gap-2 ${
                                pumpStatus.type === 'success'
                                    ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-200'
                                    : 'bg-rose-500/15 border-rose-500/30 text-rose-200'
                            }`}
                        >
                            {pumpStatus.type === 'success' ? (
                                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                            ) : (
                                <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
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
