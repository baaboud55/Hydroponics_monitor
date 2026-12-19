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
    SlidersHorizontal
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
    const [feedback, setFeedback] = useState(null); // { text, ok }

    useEffect(() => {
        if (!systemData) return;
        if (Array.isArray(systemData.solenoids)) setSolenoids([...systemData.solenoids]);
        if (Array.isArray(systemData.circulation_pumps)) setPumps([...systemData.circulation_pumps]);
        if (systemData.main_pump !== undefined) setMainPump(Boolean(systemData.main_pump));
    }, [systemData?.solenoids?.join(','), systemData?.circulation_pumps?.join(','), systemData?.main_pump]);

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
            accent: 'text-emerald-300',
            dot: 'bg-emerald-400',
            btnActive: 'bg-emerald-500/20 border-emerald-400/50 text-emerald-200'
        },
        {
            idx: 1,
            label: t('pumpBLabel'),
            accent: 'text-cyan-300',
            dot: 'bg-cyan-400',
            btnActive: 'bg-cyan-500/20 border-cyan-400/50 text-cyan-200'
        },
        {
            idx: 2,
            label: t('phDownLabel'),
            accent: 'text-violet-300',
            dot: 'bg-violet-400',
            btnActive: 'bg-violet-500/20 border-violet-400/50 text-violet-200'
        }
    ];

    return (
        <div className="space-y-5 text-start">
            {/* Feedback Toast */}
            {feedback && (
                <div
                    className={`flex items-center gap-2.5 px-4 py-3 rounded-xl text-xs font-semibold border transition-all animate-kalaa-in ${
                        feedback.ok
                            ? 'bg-emerald-500/15 text-emerald-200 border-emerald-500/30'
                            : 'bg-rose-500/15 text-rose-200 border-rose-500/30'
                    }`}
                >
                    {feedback.ok ? (
                        <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-400" />
                    ) : (
                        <XCircle className="w-4 h-4 shrink-0 text-rose-400" />
                    )}
                    <span>{feedback.text}</span>
                </div>
            )}

            {/* HERO MAIN PUMP CARD + EMERGENCY STOP */}
            <section
                className={`kalaa-card p-5 sm:p-6 relative overflow-hidden transition-all duration-300 ${
                    mainPump ? 'border-emerald-400/40 shadow-[0_0_40px_-15px_rgba(16,185,129,0.45)]' : ''
                }`}
            >
                {mainPump && (
                    <div className="absolute -top-16 -end-16 w-52 h-52 rounded-full bg-emerald-500/15 blur-3xl pointer-events-none" />
                )}

                <div className="relative z-10 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div className="flex items-start gap-3.5">
                        <div
                            className={`w-12 h-12 rounded-2xl border flex items-center justify-center shrink-0 transition-all ${
                                mainPump
                                    ? 'bg-emerald-500/20 border-emerald-400/40 text-emerald-300 shadow-lg shadow-emerald-950/60'
                                    : 'bg-[#09110D] border-white/[0.08] text-slate-400'
                            }`}
                        >
                            <Power className="w-6 h-6" />
                        </div>
                        <div>
                            <div className="flex items-center gap-2">
                                <h2 className="text-base sm:text-lg font-bold text-emerald-50">
                                    {t('heroMainPump')}
                                </h2>
                                <span
                                    className={`text-[11px] font-semibold px-2 py-0.5 rounded-full ${
                                        mainPump
                                            ? 'bg-emerald-500/20 text-emerald-300'
                                            : 'bg-white/[0.05] text-slate-400'
                                    }`}
                                >
                                    {mainPump ? t('pumpRunning') : t('pumpStandby')}
                                </span>
                            </div>
                            <p className="text-xs text-slate-400 mt-1 max-w-md leading-relaxed">
                                {t('mainPumpDesc')}
                            </p>
                        </div>
                    </div>

                    <div className="flex items-center gap-3 self-start sm:self-center shrink-0">
                        {/* Tactile Toggle Switch */}
                        <button
                            type="button"
                            onClick={toggleMainPump}
                            role="switch"
                            aria-checked={mainPump}
                            className={`relative inline-flex h-9 w-16 items-center rounded-full p-1 transition-colors border ${
                                mainPump
                                    ? 'bg-emerald-500 border-emerald-400 shadow-[0_0_20px_rgba(16,185,129,0.45)]'
                                    : 'bg-[#09110D] border-white/15'
                            }`}
                        >
                            <span
                                className={`inline-block h-7 w-7 rounded-full bg-white shadow-md transform transition-transform ${
                                    mainPump ? 'translate-x-7 rtl:-translate-x-7' : 'translate-x-0'
                                }`}
                            />
                        </button>

                        {/* Emergency Stop */}
                        <button
                            type="button"
                            onClick={handleEmergencyStop}
                            className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/35 text-rose-300 font-bold text-xs transition-all active:scale-95"
                        >
                            <OctagonAlert className="w-4 h-4 shrink-0" />
                            <span>{t('emergencyStop')}</span>
                        </button>
                    </div>
                </div>
            </section>

            {/* PRECISION TIMED DOSING DECK */}
            <section className="kalaa-card p-5 sm:p-6 space-y-4">
                <div className="flex items-center gap-2.5">
                    <div className="w-9 h-9 rounded-xl bg-cyan-500/15 border border-cyan-500/25 flex items-center justify-center text-cyan-300">
                        <Zap className="w-4 h-4" />
                    </div>
                    <div>
                        <h2 className="text-base font-bold text-emerald-50">{t('precisionDosing')}</h2>
                        <p className="text-xs text-slate-400">{t('precisionDosingDesc')}</p>
                    </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
                    {dosingDeck.map((pump) => {
                        const livePump = systemData?.pumps?.[pump.idx];
                        const flowRate = livePump?.flow_rate_ml_s;
                        const isDosingNow = Boolean(livePump?.is_dosing);

                        return (
                            <div
                                key={pump.idx}
                                className={`kalaa-well p-4 space-y-3.5 transition-all ${
                                    isDosingNow ? 'border-emerald-400/50 bg-emerald-500/[0.06]' : ''
                                }`}
                            >
                                <div className="flex items-center justify-between gap-2">
                                    <div className="flex items-center gap-2 min-w-0">
                                        <span className={`w-2 h-2 rounded-full shrink-0 ${pump.dot} ${isDosingNow ? 'animate-ping' : ''}`} />
                                        <span className={`text-sm font-bold truncate ${pump.accent}`}>
                                            {pump.label}
                                        </span>
                                    </div>
                                    <span className="text-[11px] font-mono text-slate-400 tabular-nums shrink-0" dir="ltr">
                                        {flowRate != null ? `${Number(flowRate).toFixed(2)} mL/s` : '1.00 mL/s'}
                                    </span>
                                </div>

                                <div className="grid grid-cols-3 gap-2">
                                    {[1000, 5000, 10000].map((ms) => {
                                        const isActive = activeBurstKey === `${pump.idx}-${ms}`;
                                        return (
                                            <button
                                                key={ms}
                                                type="button"
                                                onClick={() => startDosing(pump.idx, ms, pump.label)}
                                                className={`py-2 px-2 rounded-xl border text-xs font-bold transition-all active:scale-95 flex items-center justify-center gap-1 tabular-nums ${
                                                    isActive
                                                        ? pump.btnActive
                                                        : 'bg-white/[0.04] hover:bg-white/[0.09] border-white/[0.08] text-emerald-100'
                                                }`}
                                            >
                                                <Play className="w-3 h-3" />
                                                <span>{ms / 1000}s</span>
                                            </button>
                                        );
                                    })}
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
                    className="w-full p-5 flex items-center justify-between gap-3 text-start hover:bg-white/[0.02] transition-colors"
                >
                    <div className="flex items-center gap-2.5">
                        <div className="w-9 h-9 rounded-xl bg-white/[0.05] border border-white/[0.08] flex items-center justify-center text-slate-300">
                            <SlidersHorizontal className="w-4 h-4" />
                        </div>
                        <div>
                            <h3 className="text-sm font-bold text-emerald-50">{t('advancedOutputs')}</h3>
                            <p className="text-xs text-slate-400">{t('advancedOutputsDesc')}</p>
                        </div>
                    </div>
                    <ChevronDown
                        className={`w-5 h-5 text-slate-400 transition-transform duration-200 ${
                            showAdvanced ? 'rotate-180 text-emerald-400' : ''
                        }`}
                    />
                </button>

                {showAdvanced && (
                    <div className="px-5 pb-5 pt-2 border-t border-white/[0.06] space-y-5 animate-kalaa-in">
                        {/* Solenoid Valves */}
                        <div>
                            <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-2.5 flex items-center gap-1.5">
                                <Droplets className="w-3.5 h-3.5 text-cyan-400" />
                                {t('solenoidValves')}
                            </h4>
                            <div className="grid grid-cols-4 sm:grid-cols-8 gap-2">
                                {solenoids.map((active, index) => (
                                    <button
                                        key={index}
                                        type="button"
                                        onClick={() => toggleSolenoid(index)}
                                        className={`py-2.5 rounded-xl font-bold text-xs border transition-all active:scale-95 tabular-nums ${
                                            active
                                                ? 'bg-cyan-500/20 border-cyan-400/50 text-cyan-200 shadow-sm'
                                                : 'bg-[#09110D] border-white/[0.07] text-slate-400 hover:text-emerald-100 hover:border-white/15'
                                        }`}
                                    >
                                        S{index}
                                    </button>
                                ))}
                            </div>
                        </div>

                        {/* Circulation Relays */}
                        <div>
                            <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-2.5 flex items-center gap-1.5">
                                <Power className="w-3.5 h-3.5 text-emerald-400" />
                                {t('circulationPumps')}
                            </h4>
                            <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
                                {pumps.map((active, index) => (
                                    <button
                                        key={index}
                                        type="button"
                                        onClick={() => toggleCircPump(index)}
                                        className={`py-2.5 rounded-xl font-bold text-xs border transition-all active:scale-95 tabular-nums ${
                                            active
                                                ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-200 shadow-sm'
                                                : 'bg-[#09110D] border-white/[0.07] text-slate-400 hover:text-emerald-100 hover:border-white/15'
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
