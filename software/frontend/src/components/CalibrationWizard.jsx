import React, { useState, useEffect, useRef } from 'react';
import {
    Activity,
    ArrowLeft,
    Droplets,
    Zap,
    Wind,
    CheckCircle2,
    AlertTriangle,
    Thermometer,
    Gauge,
    Play,
    Save,
    Sliders
} from 'lucide-react';
import { api } from '../services/api';
import { useLanguage } from '../contexts/LanguageContext';

export default function CalibrationWizard({ onBack, systemData }) {
    const { t } = useLanguage();

    // Moved inside component to have access to t() for translations
    const SENSOR_CONFIGS = {
        ph: {
            id: 'ph',
            label: t('phProbe') || 'pH',
            icon: Droplets,
            color: 'text-fuchsia-400',
            bgColor: 'bg-fuchsia-500/10',
            borderColor: 'border-fuchsia-500/20',
            shadowColor: 'hover:shadow-fuchsia-500/10',
            steps: [
                {
                    title: t('clearCalibration') || 'Clear Calibration',
                    description: t('resetPh') || 'Reset existing pH calibration data from memory.',
                    command: 'cal,clear',
                    actionLabel: t('clearData') || 'Clear Data'
                },
                {
                    title: t('midCalibration') || 'Midpoint Calibration (pH 7.0)',
                    description: t('rinsePh') || 'Rinse the probe and place it in a pH 7.0 buffer solution. Wait for the reading to stabilize.',
                    command: 'cal,7',
                    actionLabel: t('calPh7') || 'Calibrate pH 7.0'
                },
                {
                    title: t('slopeCalibration') || 'Slope Calibration (pH 4.0)',
                    description: t('rinsePh4') || 'Rinse the probe and place it in a pH 4.0 buffer solution. Wait for the reading to stabilize.',
                    command: 'cal,4',
                    actionLabel: t('calPh4') || 'Calibrate pH 4.0'
                }
            ]
        },
        ec: {
            id: 'ec',
            label: t('ecProbe') || 'EC',
            icon: Zap,
            color: 'text-amber-400',
            bgColor: 'bg-amber-500/10',
            borderColor: 'border-amber-500/20',
            shadowColor: 'hover:shadow-amber-500/10',
            steps: [
                {
                    title: t('clearCalibration') || 'Clear Calibration',
                    description: t('resetEc') || 'Reset existing EC calibration data from memory.',
                    command: 'cal,clear',
                    actionLabel: t('clearData') || 'Clear Data'
                },
                {
                    title: t('dryCalibration') || 'Dry Calibration (0 mS/cm)',
                    description: t('dryEc') || 'Wipe the EC probe dry and hold it in the air. Wait for the reading to stabilize.',
                    command: 'cal,dry',
                    actionLabel: t('calEcDry') || 'Calibrate 0 mS/cm'
                },
                {
                    title: t('bufferCalibration') || 'Buffer Calibration (1.41 mS/cm)',
                    description: t('bufferEc') || 'Place the EC probe in a 1.41 mS/cm calibration solution. Wait for the reading to stabilize.',
                    command: 'cal,1.41',
                    actionLabel: t('calEcBuffer') || 'Calibrate 1.41 mS/cm'
                }
            ]
        },
        do: {
            id: 'do',
            label: t('dissolvedOxygen'),
            icon: Wind,
            color: 'text-sky-400',
            bgColor: 'bg-sky-500/10',
            borderColor: 'border-sky-500/20',
            shadowColor: 'hover:shadow-sky-500/10',
            steps: [
                {
                    title: t('clearCalibration'),
                    description: t('resetDo'),
                    command: 'Cal,clear',
                    actionLabel: t('clearData')
                },
                {
                    title: t('atmCalibration'),
                    description: t('pullProbe'),
                    command: 'Cal,atm',
                    actionLabel: t('calInAir')
                },
                {
                    title: t('zeroCalibration'),
                    description: t('placeProbeZero'),
                    command: 'Cal,0',
                    actionLabel: t('calToZero')
                }
            ]
        }
    };

    const PUMP_OPTIONS = [
        { idx: 0, label: t('pumpALabel'), color: 'text-emerald-400', badgeBg: 'bg-emerald-500/15 border-emerald-500/30' },
        { idx: 1, label: t('pumpBLabel'), color: 'text-cyan-400', badgeBg: 'bg-cyan-500/15 border-cyan-500/30' },
        { idx: 2, label: t('phDownLabel'), color: 'text-rose-400', badgeBg: 'bg-rose-500/15 border-rose-500/30' }
    ];

    const [activeMode, setActiveMode] = useState('probes'); // 'probes' | 'pumps'
    const [selectedSensor, setSelectedSensor] = useState(null);
    const [activeStep, setActiveStep] = useState(0);
    const [isSending, setIsSending] = useState(false);
    const [statusMessage, setStatusMessage] = useState('');

    // Pump flow calibration state
    const [selectedPumpIdx, setSelectedPumpIdx] = useState(0);
    const [burstSecondsLeft, setBurstSecondsLeft] = useState(0);
    const [measuredMl, setMeasuredMl] = useState('');
    const [isSavingFlow, setIsSavingFlow] = useState(false);
    const [pumpStatus, setPumpStatus] = useState(null); // { type: 'success'|'error', text: string }
    const burstIntervalRef = useRef(null);

    useEffect(() => {
        return () => {
            if (burstIntervalRef.current) clearInterval(burstIntervalRef.current);
        };
    }, []);

    // Live Probe Diagnostics values
    const phMv = systemData?.ph_mv;
    const ec0Mv = systemData?.ec0_mv;
    const ec1Mv = systemData?.ec1_mv;
    const waterTemp = systemData?.water_temp ?? systemData?.waterTemp;
    const health = {
        ph_ok: systemData?.sensor_health?.ph_ok ?? systemData?.ph_ok ?? null,
        ec_ok: systemData?.sensor_health?.ec_ok ?? systemData?.ec_ok ?? null,
        temp_ok: systemData?.sensor_health?.temp_ok ?? systemData?.temp_ok ?? null
    };

    const handleSelectSensor = (sensorId) => {
        setSelectedSensor(SENSOR_CONFIGS[sensorId]);
        setActiveStep(0);
        setStatusMessage('');
    };

    const handleSendCommand = async () => {
        if (!selectedSensor) return;
        const step = selectedSensor.steps[activeStep];

        setIsSending(true);
        setStatusMessage(t('processing'));

        try {
            const cmdStr = step.command;
            await api.sendCalibration(selectedSensor.id, cmdStr);
            setStatusMessage(`OK: ${cmdStr}`);

            setTimeout(() => {
                if (activeStep < selectedSensor.steps.length - 1) {
                    setActiveStep((prev) => prev + 1);
                    setStatusMessage('');
                } else {
                    setStatusMessage(t('calComplete'));
                }
            }, 2000);
        } catch (err) {
            console.error(err);
            setStatusMessage(`Error: ${err.message}`);
        } finally {
            setIsSending(false);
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
            console.error(err);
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
            console.error(err);
            setPumpStatus({ type: 'error', text: `${t('flowRateFailed')}: ${err.message}` });
        } finally {
            setIsSavingFlow(false);
        }
    };

    const HealthBadge = ({ label, ok }) => {
        const badgeStyle =
            ok === true
                ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                : ok === false
                    ? 'bg-rose-500/15 text-rose-300 border-rose-500/30'
                    : 'bg-slate-800 text-slate-400 border-slate-700';

        const statusLabel = ok === true ? t('probeOk') : ok === false ? t('probeCheck') : t('probeNa');

        return (
            <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold border ${badgeStyle}`}>
                {ok === true ? (
                    <CheckCircle2 className="w-3.5 h-3.5" />
                ) : ok === false ? (
                    <AlertTriangle className="w-3.5 h-3.5" />
                ) : (
                    <span className="w-2 h-2 rounded-full bg-slate-500" />
                )}
                <span>{label}: {statusLabel}</span>
            </span>
        );
    };

    const renderDiagnosticsBar = () => (
        <div className="w-full max-w-4xl mx-auto mb-8 bg-slate-900/90 border border-slate-800 rounded-2xl p-4 sm:p-5 shadow-xl fade-up">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-3 mb-3 border-b border-slate-800">
                <div className="flex items-center gap-2 text-sm font-semibold text-slate-200">
                    <Activity className="w-4 h-4 text-emerald-400" />
                    <span>{t('probeDiagnostics')}</span>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                    <HealthBadge label="pH" ok={health.ph_ok} />
                    <HealthBadge label="EC" ok={health.ec_ok} />
                    <HealthBadge label={t('temp')} ok={health.temp_ok} />
                </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-start">
                <div className="bg-slate-950/70 border border-slate-800 rounded-xl px-4 py-3 flex items-center justify-between">
                    <div className="flex items-center gap-2 text-xs text-slate-400">
                        <Droplets className="w-4 h-4 text-fuchsia-400" />
                        <span>{t('phVoltage')}</span>
                    </div>
                    <span className="font-mono font-bold text-sm text-fuchsia-300" dir="ltr">
                        {phMv != null ? `${Number(phMv).toFixed(1)} mV` : '--'}
                    </span>
                </div>

                <div className="bg-slate-950/70 border border-slate-800 rounded-xl px-4 py-3 flex items-center justify-between">
                    <div className="flex items-center gap-2 text-xs text-slate-400">
                        <Zap className="w-4 h-4 text-amber-400" />
                        <span>{t('ecVoltage')}</span>
                    </div>
                    <span className="font-mono font-bold text-sm text-amber-300" dir="ltr">
                        {ec0Mv != null || ec1Mv != null
                            ? `${ec0Mv != null ? Number(ec0Mv).toFixed(0) : '--'} / ${ec1Mv != null ? Number(ec1Mv).toFixed(0) : '--'} mV`
                            : '--'}
                    </span>
                </div>

                <div className="bg-slate-950/70 border border-slate-800 rounded-xl px-4 py-3 flex items-center justify-between">
                    <div className="flex items-center gap-2 text-xs text-slate-400">
                        <Thermometer className="w-4 h-4 text-sky-400" />
                        <span>{t('waterTempLabel')}</span>
                    </div>
                    <span className="font-mono font-bold text-sm text-sky-300" dir="ltr">
                        {waterTemp != null ? `${Number(waterTemp).toFixed(1)} °C` : '--'}
                    </span>
                </div>
            </div>
        </div>
    );

    const renderSelectionMenu = () => (
        <div className="w-full max-w-4xl mx-auto mt-4 fade-up rtl:text-right">
            <h2 className="text-2xl sm:text-3xl font-bold text-white mb-6 text-center">{t('whichSensor')}</h2>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                {Object.values(SENSOR_CONFIGS).map((config, idx) => (
                    <button
                        key={config.id}
                        onClick={() => handleSelectSensor(config.id)}
                        className={`group relative p-8 rounded-3xl bg-slate-900 border border-slate-700 transition-all text-left overflow-hidden hover:shadow-2xl ${config.shadowColor} hover:-translate-y-1`}
                        style={{ animationDelay: `${idx * 0.1}s` }}
                    >
                        <div className="relative z-10 flex flex-col h-full items-center text-center">
                            <div className={`w-16 h-16 rounded-2xl ${config.bgColor} ${config.borderColor} border flex items-center justify-center mb-6 ${config.color} transition-colors`}>
                                <config.icon className="w-8 h-8" />
                            </div>
                            <h3 className="text-2xl font-bold text-white mb-3">{config.label}</h3>
                        </div>
                    </button>
                ))}
            </div>
        </div>
    );

    const renderWizard = () => {
        if (!selectedSensor) return null;
        const currentData = systemData?.[selectedSensor.id];

        return (
            <div className="w-full max-w-2xl mx-auto mt-4 fade-up relative rtl:text-right">
                <button onClick={() => setSelectedSensor(null)} className="text-slate-400 hover:text-white mb-6 flex items-center gap-2 text-sm font-medium transition cursor-pointer">
                    <ArrowLeft className="w-4 h-4 rtl:rotate-180" /> {t('chooseDiffSensor')}
                </button>

                <div className="bg-slate-900 border border-slate-700 rounded-3xl p-8 relative overflow-hidden">
                    {/* Live Reading Panel */}
                    <div className="absolute top-6 end-6 px-4 py-2 bg-slate-800 rounded-xl border border-slate-700 flex flex-col items-end rtl:items-start">
                        <span className="text-xs text-slate-400 font-medium">{t('liveReading')}</span>
                        <div className={`text-2xl font-bold font-mono ${selectedSensor.color}`}>
                            {currentData !== undefined && currentData !== null ? Number(currentData).toFixed(2) : '--'}
                        </div>
                    </div>

                    <div className="mb-8 pe-32 text-start">
                        <div className={`w-12 h-12 rounded-xl ${selectedSensor.bgColor} ${selectedSensor.color} flex items-center justify-center mb-4`}>
                            <selectedSensor.icon className="w-6 h-6" />
                        </div>
                        <h2 className="text-3xl font-bold text-white mb-2">{selectedSensor.label} {t('calibration')}</h2>
                        <div className="flex gap-2">
                            {selectedSensor.steps.map((_, idx) => (
                                <div key={idx} className={`h-1.5 flex-1 rounded-full bg-slate-800 ${idx <= activeStep ? selectedSensor.bgColor : ''}`}>
                                    <div className={`h-full rounded-full transition-all duration-500 ${selectedSensor.bgColor}`}
                                        style={{ width: idx < activeStep ? '100%' : (idx === activeStep ? '50%' : '0%') }}
                                    />
                                </div>
                            ))}
                        </div>
                    </div>

                    {activeStep < selectedSensor.steps.length ? (
                        <div className="space-y-6 text-start">
                            <div>
                                <h3 className="text-xl font-bold text-white mb-2">{t('step')} {activeStep + 1}: {selectedSensor.steps[activeStep].title}</h3>
                                <p className="text-slate-400 leading-relaxed text-lg">
                                    {selectedSensor.steps[activeStep].description}
                                </p>
                            </div>

                            <div className="pt-6">
                                <button
                                    onClick={handleSendCommand}
                                    disabled={isSending}
                                    className={`w-full py-4 rounded-xl font-bold text-white border transition-all
                                        ${isSending ? 'opacity-50 cursor-not-allowed bg-slate-800 border-slate-700 text-slate-300'
                                            : `bg-slate-800 border-slate-700 hover:${selectedSensor.bgColor} hover:border-transparent`}`}
                                >
                                    {isSending ? t('processing') : selectedSensor.steps[activeStep].actionLabel}
                                </button>

                                {statusMessage && (
                                    <div className={`mt-4 text-center text-sm font-medium ${statusMessage.includes('Error') ? 'text-red-400' : 'text-emerald-400'} flex items-center justify-center gap-2`}>
                                        {!statusMessage.includes('Error') && <CheckCircle2 className="w-4 h-4" />}
                                        {statusMessage}
                                    </div>
                                )}
                            </div>
                        </div>
                    ) : (
                        <div className="text-center py-12">
                            <div className="w-20 h-20 rounded-full bg-emerald-500/10 text-emerald-400 flex items-center justify-center mx-auto mb-6">
                                <CheckCircle2 className="w-10 h-10" />
                            </div>
                            <h3 className="text-2xl font-bold text-white mb-2">{t('calComplete')}</h3>
                            <p className="text-slate-400 mb-8">{selectedSensor.label} {t('calNowCalibrated')}</p>
                            <button
                                onClick={() => setSelectedSensor(null)}
                                className="px-6 py-2 bg-slate-800 text-white rounded-lg hover:bg-slate-700 transition"
                            >
                                {t('doneBtn')}
                            </button>
                        </div>
                    )}
                </div>
            </div>
        );
    };

    const renderPumpCalibration = () => (
        <div className="w-full max-w-2xl mx-auto mt-4 fade-up text-start">
            <div className="bg-slate-900 border border-slate-700 rounded-3xl p-6 sm:p-8 space-y-6 shadow-xl">
                <div>
                    <h2 className="text-2xl font-bold text-white flex items-center gap-2.5 mb-2">
                        <Gauge className="w-6 h-6 text-emerald-400" />
                        {t('pumpFlowTab')}
                    </h2>
                    <p className="text-sm text-slate-400 leading-relaxed">
                        {t('pumpCalInstructions')}
                    </p>
                </div>

                {/* Pump Selector */}
                <div>
                    <label className="block text-xs font-semibold uppercase tracking-wider text-slate-400 mb-2.5">
                        {t('selectPump')}
                    </label>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        {PUMP_OPTIONS.map((pump) => {
                            const active = selectedPumpIdx === pump.idx;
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
                                    className={`p-3.5 rounded-2xl border text-center transition-all disabled:opacity-50 ${
                                        active
                                            ? `${pump.badgeBg} text-white shadow-lg`
                                            : 'bg-slate-950/60 border-slate-800 text-slate-400 hover:border-slate-600 hover:text-white'
                                    }`}
                                >
                                    <div className={`text-sm font-bold ${active ? pump.color : ''}`}>{pump.label}</div>
                                    <div className="text-xs text-slate-400 mt-1 font-mono" dir="ltr">
                                        {systemData?.pumps?.[pump.idx]?.flow_rate_ml_s != null
                                            ? `${Number(systemData.pumps[pump.idx].flow_rate_ml_s).toFixed(2)} mL/s`
                                            : '-- mL/s'}
                                    </div>
                                </button>
                            );
                        })}
                    </div>
                </div>

                {/* Current Flow Rate Info */}
                <div className="p-3.5 rounded-xl bg-slate-950/70 border border-slate-800 flex items-center justify-between">
                    <span className="text-xs font-medium text-slate-400">{t('currentFlowRate')}</span>
                    <span className="font-mono font-bold text-emerald-400" dir="ltr">
                        {savedPumpFlow != null ? `${Number(savedPumpFlow).toFixed(2)} mL/s` : '-- mL/s'}
                    </span>
                </div>

                {/* Step 1: 10s Test Burst */}
                <div className="space-y-3">
                    <button
                        type="button"
                        onClick={handleRunPumpBurst}
                        disabled={burstSecondsLeft > 0}
                        className="w-full py-3.5 px-5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:bg-emerald-900/60 disabled:text-emerald-300 text-white font-bold transition-all flex items-center justify-center gap-2 shadow-lg shadow-emerald-900/30"
                    >
                        <Play className="w-4 h-4" />
                        {burstSecondsLeft > 0
                            ? `${t('burstRunning')} (${burstSecondsLeft}s)`
                            : t('run10sBurst')}
                    </button>

                    {burstSecondsLeft > 0 && (
                        <div className="w-full h-2 bg-slate-800 rounded-full overflow-hidden">
                            <div
                                className="h-full bg-emerald-400 transition-all duration-1000 ease-linear"
                                style={{ width: `${((10 - burstSecondsLeft) / 10) * 100}%` }}
                            />
                        </div>
                    )}
                </div>

                {/* Step 2: Enter Measured mL + Auto Compute */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-end">
                    <div>
                        <label htmlFor="measured-ml-input" className="block text-xs font-semibold text-slate-300 mb-2">
                            {t('measuredVolumeLabel')}
                        </label>
                        <input
                            id="measured-ml-input"
                            type="number"
                            inputMode="decimal"
                            step="0.1"
                            min="0"
                            value={measuredMl}
                            onChange={(e) => setMeasuredMl(e.target.value)}
                            placeholder="12.5"
                            dir="ltr"
                            className="w-full px-4 py-3 rounded-xl bg-slate-950 border border-slate-700 focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/30 outline-none text-white font-mono text-lg"
                        />
                    </div>

                    <div className="p-3 rounded-xl bg-slate-950/80 border border-slate-800 flex flex-col justify-center">
                        <span className="text-xs text-slate-400">{t('computedFlowRate')}</span>
                        <span className="text-xl font-bold font-mono text-cyan-300 mt-0.5" dir="ltr">
                            {computedFlowRate ? `${computedFlowRate.toFixed(2)} mL/s` : '-- mL/s'}
                        </span>
                    </div>
                </div>

                {/* Step 3: Save Flow Rate */}
                <button
                    type="button"
                    onClick={handleSaveFlowRate}
                    disabled={!computedFlowRate || isSavingFlow}
                    className="w-full py-3.5 px-5 rounded-xl bg-blue-600 hover:bg-blue-500 disabled:opacity-40 disabled:cursor-not-allowed text-white font-bold transition-all flex items-center justify-center gap-2"
                >
                    <Save className="w-4 h-4" />
                    {isSavingFlow ? t('saving') : t('saveFlowRate')}
                </button>

                {pumpStatus && (
                    <div className={`p-3.5 rounded-xl text-sm font-medium flex items-center gap-2 border ${
                        pumpStatus.type === 'success'
                            ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
                            : 'bg-rose-500/10 border-rose-500/30 text-rose-300'
                    }`}>
                        {pumpStatus.type === 'success'
                            ? <CheckCircle2 className="w-4 h-4 shrink-0" />
                            : <AlertTriangle className="w-4 h-4 shrink-0" />}
                        <span>{pumpStatus.text}</span>
                    </div>
                )}
            </div>
        </div>
    );

    return (
        <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col relative overflow-hidden font-sans pb-20">
            <div className="absolute top-[-20%] right-[-10%] w-[800px] h-[800px] bg-slate-800/20 rounded-full blur-[120px] pointer-events-none"></div>

            <header className="p-6 sm:p-8 flex justify-between items-center relative z-10 fade-up">
                <button
                    onClick={onBack}
                    className="p-2 px-4 rounded-lg bg-slate-900 border border-slate-700 text-slate-300 hover:text-white hover:bg-slate-800 transition flex items-center gap-2 text-sm font-medium cursor-pointer"
                >
                    <ArrowLeft className="w-4 h-4 rtl:rotate-180" /> {t('backToHub')}
                </button>
            </header>

            <main className="flex-1 flex flex-col items-center px-4 sm:px-6 z-10 w-full">
                <div className="text-center mb-6 max-w-3xl fade-up">
                    <h1 className="text-3xl sm:text-5xl font-extrabold tracking-tight mb-3 text-white">
                        {t('calWizardTitle')}
                    </h1>
                    <p className="text-base sm:text-lg text-slate-400">
                        {t('calWizardDesc')}
                    </p>
                </div>

                {/* Live Probe Diagnostics Bar */}
                {renderDiagnosticsBar()}

                {/* Mode Switcher Tabs: Sensor Probes vs Pump Flow Calibration */}
                <div className="inline-flex p-1.5 rounded-2xl bg-slate-900 border border-slate-800 mb-6 fade-up">
                    <button
                        type="button"
                        onClick={() => setActiveMode('probes')}
                        className={`px-4 sm:px-6 py-2.5 rounded-xl text-sm font-semibold transition-all flex items-center gap-2 ${
                            activeMode === 'probes'
                                ? 'bg-emerald-600 text-white shadow-md'
                                : 'text-slate-400 hover:text-white'
                        }`}
                    >
                        <Sliders className="w-4 h-4" />
                        {t('sensorProbesTab')}
                    </button>
                    <button
                        type="button"
                        onClick={() => {
                            setActiveMode('pumps');
                            setSelectedSensor(null);
                        }}
                        className={`px-4 sm:px-6 py-2.5 rounded-xl text-sm font-semibold transition-all flex items-center gap-2 ${
                            activeMode === 'pumps'
                                ? 'bg-emerald-600 text-white shadow-md'
                                : 'text-slate-400 hover:text-white'
                        }`}
                    >
                        <Gauge className="w-4 h-4" />
                        {t('pumpFlowTab')}
                    </button>
                </div>

                {activeMode === 'pumps'
                    ? renderPumpCalibration()
                    : (!selectedSensor ? renderSelectionMenu() : renderWizard())}
            </main>

            <style>{`
                .fade-up { animation: fadeUp 0.6s cubic-bezier(0.16, 1, 0.3, 1) both; }
                @keyframes fadeUp {
                    from { opacity: 0; transform: translateY(20px); }
                    to { opacity: 1; transform: translateY(0); }
                }
            `}</style>
        </div>
    );
}
