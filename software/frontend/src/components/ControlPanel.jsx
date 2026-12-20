import React, { useState, useEffect } from 'react';
import {
    Power,
    Droplets,
    Zap,
    Play,
    CheckCircle2,
    XCircle,
    OctagonAlert,
    ChevronDown,
    SlidersHorizontal,
    Clock,
    RotateCcw,
    Save
} from 'lucide-react';
import { api } from '../services/api';
import { useLanguage } from '../contexts/LanguageContext';

export default function ControlPanel({ systemData }) {
    const { t } = useLanguage();
    const [solenoids, setSolenoids] = useState(systemData?.solenoids ?? Array(8).fill(false));
    const [pumps, setPumps] = useState(systemData?.circulation_pumps ?? Array(6).fill(false));
    const [mainPump, setMainPump] = useState(Boolean(systemData?.main_pump));
    const [showAdvanced, setShowAdvanced] = useState(false);
    const [activeBurstKey, setActiveBurstKey] = useState(null);
    const [refillingIdx, setRefillingIdx] = useState(null);
    const [bottleOverrides, setBottleOverrides] = useState({});
    const [cycleEnabled, setCycleEnabled] = useState(
        systemData?.pump_cycle?.enabled !== undefined ? Boolean(systemData.pump_cycle.enabled) : true
    );
    const [cycleOnMin, setCycleOnMin] = useState(String(systemData?.pump_cycle?.on_min ?? 5));
    const [cycleOffMin, setCycleOffMin] = useState(String(systemData?.pump_cycle?.off_min ?? 30));
    const [cycleDirty, setCycleDirty] = useState(false);
    const [savingCycle, setSavingCycle] = useState(false);
    const [feedback, setFeedback] = useState(null); // { text, ok }

    useEffect(() => {
        if (!systemData) return;
        if (Array.isArray(systemData.solenoids)) setSolenoids([...systemData.solenoids]);
        if (Array.isArray(systemData.circulation_pumps)) setPumps([...systemData.circulation_pumps]);
        if (systemData.main_pump !== undefined) setMainPump(Boolean(systemData.main_pump));
    }, [systemData?.solenoids?.join(','), systemData?.circulation_pumps?.join(','), systemData?.main_pump]);

    useEffect(() => {
        if (!systemData?.pump_cycle || cycleDirty) return;
        setCycleEnabled(Boolean(systemData.pump_cycle.enabled));
        setCycleOnMin(String(systemData.pump_cycle.on_min ?? 5));
        setCycleOffMin(String(systemData.pump_cycle.off_min ?? 30));
    }, [
        systemData?.pump_cycle?.enabled,
        systemData?.pump_cycle?.on_min,
        systemData?.pump_cycle?.off_min,
        cycleDirty
    ]);

    const showFeedback = (text, ok = true) => {
        setFeedback({ text, ok });
        setTimeout(() => setFeedback(null), 3000);
    };

    const toggleMainPump = async () => {
        const next = !mainPump;
        setMainPump(next);
        try {
            await api.toggleMainPump(next);
            showFeedback(`${t('mainPump')}: ${next ? t('pumpRunning') : t('pumpStandby')}`);
        } catch {
            setMainPump(!next);
            showFeedback('Failed to toggle Main Pump', false);
        }
    };

    const handleEmergencyStop = async () => {
        setMainPump(false);
        try {
            await Promise.allSettled([
                api.toggleMainPump(false),
                api.resetControllers()
            ]);
            showFeedback(t('emergencyStopped'), true);
        } catch {
            showFeedback('Emergency stop command failed', false);
        }
    };

    const handleSavePumpCycle = async (e) => {
        e.preventDefault();
        const onMin = Math.max(1, Math.min(1440, parseInt(cycleOnMin, 10) || 5));
        const offMin = Math.max(1, Math.min(1440, parseInt(cycleOffMin, 10) || 30));
        setCycleOnMin(String(onMin));
        setCycleOffMin(String(offMin));
        setSavingCycle(true);
        try {
            await api.updatePumpCycle({
                enabled: cycleEnabled,
                on_min: onMin,
                off_min: offMin
            });
            setCycleDirty(false);
            showFeedback(t('pumpScheduleSaved'), true);
        } catch {
            showFeedback(t('pumpScheduleFailed'), false);
        } finally {
            setSavingCycle(false);
        }
    };

    const handleRefillBottle = async (pumpIndex, pumpLabel) => {
        setRefillingIdx(pumpIndex);
        try {
            await api.refillBottle(pumpIndex, 250);
            setBottleOverrides((prev) => ({
                ...prev,
                [pumpIndex]: { remaining_ml: 250, capacity_ml: 250, pct: 100, low: false }
            }));
            setTimeout(() => {
                setBottleOverrides((prev) => {
                    if (!(pumpIndex in prev)) return prev;
                    const next = { ...prev };
                    delete next[pumpIndex];
                    return next;
                });
            }, 3500);
            showFeedback(`${pumpLabel}: ${t('refillBottleOk')}`, true);
        } catch {
            showFeedback(`${pumpLabel}: ${t('refillBottleFailed')}`, false);
        } finally {
            setRefillingIdx(null);
        }
    };

    const startDosing = async (index, durationMs, pumpLabel) => {
        const key = `${index}-${durationMs}`;
        setActiveBurstKey(key);
        try {
            await api.manualDose(index, durationMs, 100);
            showFeedback(`${pumpLabel} · ${durationMs / 1000}s`);
        } catch {
            showFeedback(`Failed to dose ${pumpLabel}`, false);
        } finally {
            setTimeout(() => {
                setActiveBurstKey((prev) => (prev === key ? null : prev));
            }, Math.min(durationMs, 2500));
        }
    };

    const toggleSolenoid = async (index) => {
        const next = !solenoids[index];
        const updated = [...solenoids];
        updated[index] = next;
        setSolenoids(updated);
        try {
            await api.toggleSolenoid(index, next);
            showFeedback(`S${index} ${next ? 'ON' : 'OFF'}`);
        } catch {
            updated[index] = !next;
            setSolenoids([...updated]);
            showFeedback(`Failed to toggle S${index}`, false);
        }
    };

    const toggleCircPump = async (index) => {
        const next = !pumps[index];
        const updated = [...pumps];
        updated[index] = next;
        setPumps(updated);
        try {
            await api.togglePump(index, next);
            showFeedback(`P${index} ${next ? 'ON' : 'OFF'}`);
        } catch {
            updated[index] = !next;
            setPumps([...updated]);
            showFeedback(`Failed to toggle P${index}`, false);
        }
    };

    const dosingDeck = [
        {
            idx: 0,
            label: t('pumpALabel'),
            accent: 'text-[#1B4332]',
            dot: 'bg-[#15803D]',
            btnActive: 'bg-[#1B4332] border-[#1B4332] text-white'
        },
        {
            idx: 1,
            label: t('pumpBLabel'),
            accent: 'text-[#0E7490]',
            dot: 'bg-[#0E7490]',
            btnActive: 'bg-[#0E7490] border-[#0E7490] text-white'
        },
        {
            idx: 2,
            label: t('phDownLabel'),
            accent: 'text-[#6D28D9]',
            dot: 'bg-[#6D28D9]',
            btnActive: 'bg-[#6D28D9] border-[#6D28D9] text-white'
        }
    ];

    return (
        <div className="space-y-4 text-start">
            {/* Feedback Toast */}
            {feedback && (
                <div
                    className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-semibold border transition-all animate-kalaa-in ${
                        feedback.ok
                            ? 'bg-[#EAF3ED] text-[#1B4332] border-[#2D6A4F]/25'
                            : 'bg-[#FFE4E6] text-[#BE123C] border-[#BE123C]/25'
                    }`}
                >
                    {feedback.ok ? (
                        <CheckCircle2 className="w-4 h-4 shrink-0 text-[#15803D]" />
                    ) : (
                        <XCircle className="w-4 h-4 shrink-0 text-[#BE123C]" />
                    )}
                    <span>{feedback.text}</span>
                </div>
            )}

            {/* HERO MAIN PUMP CARD + EMERGENCY STOP */}
            <section
                className={`kalaa-card p-4 sm:p-5 transition-all duration-300 ${
                    mainPump ? 'border-[#2D6A4F]/40 bg-gradient-to-br from-[#F4FAF6] to-white' : ''
                }`}
            >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div className="flex items-start gap-3">
                        <div
                            className={`w-10 h-10 rounded-xl border flex items-center justify-center shrink-0 transition-all ${
                                mainPump
                                    ? 'bg-[#1B4332] border-[#1B4332] text-white shadow-sm'
                                    : 'bg-[#F2EFE9] border-[#E6E2D8] text-[#5C6B61]'
                            }`}
                        >
                            <Power className="w-5 h-5" />
                        </div>
                        <div>
                            <div className="flex flex-wrap items-center gap-2">
                                <h2 className="text-sm sm:text-base font-bold text-[#1A241E]">
                                    {t('heroMainPump')}
                                </h2>
                                <span
                                    className={`text-[11px] font-semibold px-2 py-0.5 rounded-full ${
                                        mainPump
                                            ? 'bg-[#EAF3ED] text-[#15803D]'
                                            : 'bg-[#F2EFE9] text-[#5C6B61]'
                                    }`}
                                >
                                    {mainPump ? t('pumpRunning') : t('pumpStandby')}
                                </span>
                            </div>
                            <p className="text-xs text-[#5C6B61] mt-1 max-w-md leading-relaxed">
                                {t('mainPumpDesc')}
                            </p>
                        </div>
                    </div>

                    <div className="flex items-center gap-2.5 self-start sm:self-center shrink-0">
                        {/* Tactile Toggle Switch */}
                        <button
                            type="button"
                            onClick={toggleMainPump}
                            role="switch"
                            aria-checked={mainPump}
                            className={`relative inline-flex h-8 w-14 items-center rounded-full p-1 transition-colors border ${
                                mainPump
                                    ? 'bg-[#1B4332] border-[#1B4332]'
                                    : 'bg-[#DFDBD2] border-[#D2CDC2]'
                            }`}
                        >
                            <span
                                className={`inline-block h-6 w-6 rounded-full bg-white shadow transform transition-transform ${
                                    mainPump ? 'translate-x-6 rtl:-translate-x-6' : 'translate-x-0'
                                }`}
                            />
                        </button>

                        {/* Emergency Stop */}
                        <button
                            type="button"
                            onClick={handleEmergencyStop}
                            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#FFE4E6] hover:bg-[#FECDD3] border border-[#BE123C]/25 text-[#BE123C] font-bold text-xs transition-all active:scale-95"
                        >
                            <OctagonAlert className="w-4 h-4 shrink-0" />
                            <span>{t('emergencyStop')}</span>
                        </button>
                    </div>
                </div>

                {/* Compact Main Pump Schedule Sub-Panel */}
                <form
                    onSubmit={handleSavePumpCycle}
                    className="mt-4 pt-3.5 border-t border-[#E6E2D8] flex flex-col md:flex-row md:items-center justify-between gap-3"
                >
                    <div className="flex flex-wrap items-center gap-2.5">
                        <div className="inline-flex items-center gap-1.5 text-xs font-bold text-[#1A241E]">
                            <Clock className="w-3.5 h-3.5 text-[#2D6A4F] shrink-0" />
                            <span>{t('mainPumpSchedule')}</span>
                        </div>

                        <button
                            type="button"
                            onClick={() => {
                                setCycleEnabled((prev) => !prev);
                                setCycleDirty(true);
                            }}
                            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold border transition-colors ${
                                cycleEnabled
                                    ? 'bg-[#EAF3ED] text-[#1B4332] border-[#2D6A4F]/25'
                                    : 'bg-[#FEF6EE] text-[#B86B35] border-[#B86B35]/30'
                            }`}
                        >
                            <span
                                className={`w-1.5 h-1.5 rounded-full ${
                                    cycleEnabled ? 'bg-[#15803D]' : 'bg-[#B86B35]'
                                }`}
                            />
                            <span>{cycleEnabled ? t('autoCycleMode') : t('continuousMode')}</span>
                        </button>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                        <label
                            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#F6F4EF] border border-[#E6E2D8] text-xs transition-opacity ${
                                cycleEnabled ? 'opacity-100' : 'opacity-50'
                            }`}
                        >
                            <span className="text-[11px] font-semibold text-[#5C6B61] whitespace-nowrap">
                                {t('pumpOnMin')}
                            </span>
                            <input
                                type="number"
                                min="1"
                                max="1440"
                                value={cycleOnMin}
                                disabled={!cycleEnabled}
                                onChange={(e) => {
                                    setCycleOnMin(e.target.value);
                                    setCycleDirty(true);
                                }}
                                dir="ltr"
                                className="w-14 px-1.5 py-0.5 rounded bg-white border border-[#E6E2D8] text-xs font-bold text-[#1A241E] text-center tabular-nums focus:border-[#1B4332] outline-none disabled:bg-[#F2EFE9]"
                            />
                        </label>

                        <label
                            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#F6F4EF] border border-[#E6E2D8] text-xs transition-opacity ${
                                cycleEnabled ? 'opacity-100' : 'opacity-50'
                            }`}
                        >
                            <span className="text-[11px] font-semibold text-[#5C6B61] whitespace-nowrap">
                                {t('pumpOffMin')}
                            </span>
                            <input
                                type="number"
                                min="1"
                                max="1440"
                                value={cycleOffMin}
                                disabled={!cycleEnabled}
                                onChange={(e) => {
                                    setCycleOffMin(e.target.value);
                                    setCycleDirty(true);
                                }}
                                dir="ltr"
                                className="w-14 px-1.5 py-0.5 rounded bg-white border border-[#E6E2D8] text-xs font-bold text-[#1A241E] text-center tabular-nums focus:border-[#1B4332] outline-none disabled:bg-[#F2EFE9]"
                            />
                        </label>

                        <button
                            type="submit"
                            disabled={savingCycle}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#1B4332] hover:bg-[#2D6A4F] text-white text-xs font-bold transition-colors disabled:opacity-55 active:scale-95"
                        >
                            <Save className="w-3.5 h-3.5 shrink-0" />
                            <span>{savingCycle ? t('saving') : t('saveScheduleBtn')}</span>
                        </button>
                    </div>
                </form>
            </section>

            {/* PRECISION TIMED DOSING DECK */}
            <section className="kalaa-card p-4 sm:p-5 space-y-3.5">
                <div className="flex items-center gap-2.5">
                    <div className="w-8 h-8 rounded-xl bg-cyan-50 border border-cyan-200/80 flex items-center justify-center text-[#0E7490] shrink-0">
                        <Zap className="w-4 h-4" />
                    </div>
                    <div>
                        <h2 className="text-sm sm:text-base font-bold text-[#1A241E]">{t('precisionDosing')}</h2>
                        <p className="text-xs text-[#5C6B61]">{t('precisionDosingDesc')}</p>
                    </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    {dosingDeck.map((pump) => {
                        const livePump = systemData?.pumps?.[pump.idx];
                        const flowRate = livePump?.flow_rate_ml_s;
                        const isDosingNow = Boolean(livePump?.is_dosing);

                        const rawBottles = Array.isArray(systemData?.bottles) ? systemData.bottles : [];
                        const liveBottle =
                            bottleOverrides[pump.idx] ||
                            rawBottles.find((b) => b?.pump_index === pump.idx) ||
                            rawBottles[pump.idx] ||
                            { remaining_ml: 250, capacity_ml: 250, pct: 100, low: false };
                        const capacityMl = Number(liveBottle.capacity_ml) > 0 ? Number(liveBottle.capacity_ml) : 250;
                        const remainingMl = liveBottle.remaining_ml != null
                            ? Math.max(0, Number(liveBottle.remaining_ml))
                            : capacityMl;
                        const bottlePct = liveBottle.pct != null
                            ? Math.max(0, Math.min(100, Math.round(Number(liveBottle.pct))))
                            : Math.max(0, Math.min(100, Math.round((remainingMl / capacityMl) * 100)));
                        const isBottleLow = Boolean(liveBottle.low) || bottlePct < 15;
                        const isRefilling = refillingIdx === pump.idx;

                        return (
                            <div
                                key={pump.idx}
                                className={`kalaa-well p-3.5 space-y-3 transition-all ${
                                    isDosingNow ? 'border-[#2D6A4F]/50 bg-[#EAF3ED]/70' : ''
                                }`}
                            >
                                <div className="flex items-center justify-between gap-2">
                                    <div className="flex items-center gap-2 min-w-0">
                                        <span className={`w-2 h-2 rounded-full shrink-0 ${pump.dot} ${isDosingNow ? 'animate-ping' : ''}`} />
                                        <span className={`text-xs font-bold truncate ${pump.accent}`}>
                                            {pump.label}
                                        </span>
                                    </div>
                                    <span className="text-[11px] font-mono text-[#5C6B61] tabular-nums shrink-0" dir="ltr">
                                        {flowRate != null ? `${Number(flowRate).toFixed(2)} mL/s` : '1.00 mL/s'}
                                    </span>
                                </div>

                                <div className="grid grid-cols-3 gap-1.5">
                                    {[1000, 5000, 10000].map((ms) => {
                                        const isActive = activeBurstKey === `${pump.idx}-${ms}`;
                                        return (
                                            <button
                                                key={ms}
                                                type="button"
                                                onClick={() => startDosing(pump.idx, ms, pump.label)}
                                                className={`py-2 px-1.5 rounded-lg border text-xs font-bold transition-all active:scale-95 flex items-center justify-center gap-1 tabular-nums ${
                                                    isActive
                                                        ? pump.btnActive
                                                        : 'bg-white hover:bg-[#EAF3ED] border-[#E6E2D8] hover:border-[#2D6A4F]/35 text-[#1A241E]'
                                                }`}
                                            >
                                                <Play className="w-3 h-3" />
                                                <span>{ms / 1000}s</span>
                                            </button>
                                        );
                                    })}
                                </div>

                                {/* Live Bottle Remaining + 1-Tap Refill */}
                                <div className="pt-2.5 border-t border-[#E6E2D8]/80 space-y-2">
                                    <div className="flex items-center justify-between gap-2 text-[11px]">
                                        <span className="font-medium text-[#5C6B61]">
                                            {t('remainingVol')}
                                        </span>
                                        <span
                                            className={`font-bold tabular-nums ${
                                                isBottleLow ? 'text-[#BE123C]' : 'text-[#1A241E]'
                                            }`}
                                            dir="ltr"
                                        >
                                            {Math.round(remainingMl)} / {Math.round(capacityMl)} mL
                                        </span>
                                    </div>
                                    <button
                                        type="button"
                                        disabled={isRefilling}
                                        onClick={() => handleRefillBottle(pump.idx, pump.label)}
                                        className="w-full py-1.5 px-2.5 rounded-lg bg-white hover:bg-[#EAF3ED] border border-[#E6E2D8] hover:border-[#2D6A4F]/35 text-[11px] font-bold text-[#1B4332] transition-colors flex items-center justify-center gap-1.5 disabled:opacity-55 active:scale-95"
                                    >
                                        <RotateCcw className={`w-3 h-3 shrink-0 ${isRefilling ? 'animate-spin' : ''}`} />
                                        <span>{t('markRefilled250')}</span>
                                    </button>
                                </div>
                            </div>
                        );
                    })}
                </div>
            </section>

            {/* COLLAPSIBLE ADVANCED OUTPUTS (SOLENOIDS & AUX PUMPS) */}
            <section className="kalaa-card overflow-hidden">
                <button
                    type="button"
                    onClick={() => setShowAdvanced((v) => !v)}
                    className="w-full p-4 flex items-center justify-between gap-3 text-start hover:bg-[#FAF8F4] transition-colors"
                >
                    <div className="flex items-center gap-2.5">
                        <div className="w-8 h-8 rounded-xl bg-[#F2EFE9] border border-[#E6E2D8] flex items-center justify-center text-[#5C6B61]">
                            <SlidersHorizontal className="w-4 h-4" />
                        </div>
                        <div>
                            <h3 className="text-sm font-bold text-[#1A241E]">{t('advancedOutputs')}</h3>
                            <p className="text-xs text-[#5C6B61]">{t('advancedOutputsDesc')}</p>
                        </div>
                    </div>
                    <ChevronDown
                        className={`w-4 h-4 text-[#5C6B61] transition-transform duration-200 ${
                            showAdvanced ? 'rotate-180 text-[#1B4332]' : ''
                        }`}
                    />
                </button>

                {showAdvanced && (
                    <div className="px-4 pb-4 pt-3 border-t border-[#E6E2D8] space-y-4 animate-kalaa-in">
                        {/* Solenoid Valves */}
                        <div>
                            <h4 className="text-[11px] font-bold uppercase tracking-wider text-[#5C6B61] mb-2 flex items-center gap-1.5">
                                <Droplets className="w-3.5 h-3.5 text-[#0E7490]" />
                                {t('solenoidValves')}
                            </h4>
                            <div className="grid grid-cols-4 sm:grid-cols-8 gap-2">
                                {solenoids.map((active, index) => (
                                    <button
                                        key={index}
                                        type="button"
                                        onClick={() => toggleSolenoid(index)}
                                        className={`py-2 rounded-xl font-bold text-xs border transition-all active:scale-95 tabular-nums ${
                                            active
                                                ? 'bg-cyan-50 border-[#0E7490] text-[#0E7490] shadow-sm'
                                                : 'bg-[#F2EFE9] border-[#E6E2D8] text-[#5C6B61] hover:text-[#1A241E] hover:bg-white'
                                        }`}
                                    >
                                        S{index}
                                    </button>
                                ))}
                            </div>
                        </div>

                        {/* Circulation Relays */}
                        <div>
                            <h4 className="text-[11px] font-bold uppercase tracking-wider text-[#5C6B61] mb-2 flex items-center gap-1.5">
                                <Power className="w-3.5 h-3.5 text-[#15803D]" />
                                {t('circulationPumps')}
                            </h4>
                            <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
                                {pumps.map((active, index) => (
                                    <button
                                        key={index}
                                        type="button"
                                        onClick={() => toggleCircPump(index)}
                                        className={`py-2 rounded-xl font-bold text-xs border transition-all active:scale-95 tabular-nums ${
                                            active
                                                ? 'bg-[#EAF3ED] border-[#2D6A4F] text-[#1B4332] shadow-sm'
                                                : 'bg-[#F2EFE9] border-[#E6E2D8] text-[#5C6B61] hover:text-[#1A241E] hover:bg-white'
                                        }`}
                                    >
                                        P{index}
                                    </button>
                                ))}
                            </div>
                        </div>
                    </div>
                )}
            </section>
        </div>
    );
}
