import React, { useState, useEffect } from 'react';
import {
    Activity,
    Droplet,
    Zap,
    Clock,
    ShieldCheck,
    RotateCcw,
    CheckCircle2
} from 'lucide-react';
import { api } from '../services/api';
import { useLanguage } from '../contexts/LanguageContext';

const DAILY_PH_LIMIT_ML = 50;
const DAILY_EC_LIMIT_ML = 150;

export default function AutomationStatus({ systemData }) {
    const { t } = useLanguage();
    const [history, setHistory] = useState([]);
    const [isResettingPid, setIsResettingPid] = useState(false);
    const [pidToast, setPidToast] = useState('');

    const automationState = {
        ph: {
            enabled: Boolean(systemData?.automation_status?.enabled?.ph ?? systemData?.automation_config?.enabled?.ph),
            target: systemData?.automation_status?.targets?.ph ?? systemData?.automation_config?.targets?.ph ?? 6.0,
            tolerance: systemData?.automation_status?.tolerances?.ph ?? systemData?.automation_config?.tolerances?.ph ?? 0.2,
            current: systemData?.ph ?? 0
        },
        ec: {
            enabled: Boolean(systemData?.automation_status?.enabled?.ec ?? systemData?.automation_config?.enabled?.ec),
            target: systemData?.automation_status?.targets?.ec ?? systemData?.automation_config?.targets?.ec ?? 1.4,
            tolerance: systemData?.automation_status?.tolerances?.ec ?? systemData?.automation_config?.tolerances?.ec ?? 0.15,
            current: systemData?.ec ?? 0
        }
    };

    const dailyPhMl = Number(systemData?.daily_dose_ml?.ph ?? 0);
    const dailyEcMl = Number(systemData?.daily_dose_ml?.ec ?? 0);
    const phLimitPct = Math.min(100, Math.round((dailyPhMl / DAILY_PH_LIMIT_ML) * 100));
    const ecLimitPct = Math.min(100, Math.round((dailyEcMl / DAILY_EC_LIMIT_ML) * 100));

    const pumpLabels = [t('pumpA'), t('pumpB'), t('phDownLabel'), t('auxPump')];
    const activePump = Array.isArray(systemData?.pumps)
        ? systemData.pumps.find((p) => p.is_dosing)
        : null;

    useEffect(() => {
        let mounted = true;
        const loadHistory = async () => {
            try {
                const data = await api.getDosingHistory(15);
                if (mounted) setHistory(data?.history || []);
            } catch {
                // Non-critical on standalone ESP32
            }
        };
        loadHistory();
        const interval = setInterval(loadHistory, 10000);
        return () => {
            mounted = false;
            clearInterval(interval);
        };
    }, []);

    const handleResetPid = async () => {
        setIsResettingPid(true);
        try {
            await api.resetControllers();
            setPidToast(t('pidResetSuccess'));
            setTimeout(() => setPidToast(''), 3000);
        } catch (err) {
            console.error('PID reset failed:', err);
        } finally {
            setIsResettingPid(false);
        }
    };

    const ErrorCard = ({ parameter, label, unit, accent }) => {
        const st = automationState[parameter];
        const error = Math.abs(st.current - st.target);
        const within = error <= st.tolerance;

        return (
            <div className="kalaa-well p-4 text-start">
                <div className="flex items-center justify-between gap-2 mb-2.5">
                    <span className="text-xs font-semibold text-slate-300">{label}</span>
                    <span
                        className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                            st.enabled
                                ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                                : 'bg-white/[0.04] text-slate-400 border-white/[0.08]'
                        }`}
                    >
                        {st.enabled ? t('active') : t('inactive')}
                    </span>
                </div>
                <div className="flex items-baseline gap-2 mb-1.5" dir="ltr">
                    <span className="text-2xl font-extrabold text-emerald-50 tabular-nums">
                        {st.current.toFixed(2)}
                    </span>
                    <span className="text-xs text-slate-400 tabular-nums">
                        / {st.target.toFixed(2)} {unit}
                    </span>
                </div>
                <div className="flex items-center justify-between text-[11px]">
                    <span className={within ? 'text-emerald-400' : 'text-amber-400'}>
                        {t('errorMargin')}: ±{error.toFixed(2)} {unit}
                    </span>
                    <span className={`w-2 h-2 rounded-full ${accent}`} />
                </div>
            </div>
        );
    };

    return (
        <div className="space-y-5 text-start">
            {/* Autopilot & Daily Safety Limits */}
            <div className="kalaa-card p-5 sm:p-6 space-y-5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5">
                        <div className="w-9 h-9 rounded-xl bg-emerald-500/15 border border-emerald-500/25 flex items-center justify-center text-emerald-400">
                            <ShieldCheck className="w-4 h-4" />
                        </div>
                        <div>
                            <h2 className="text-base sm:text-lg font-bold text-emerald-50 leading-tight">
                                {t('dailySafetyLimits')}
                            </h2>
                            <p className="text-xs text-slate-400">
                                {t('activeDosingPump')}:{' '}
                                <span className={activePump ? 'text-emerald-300 font-semibold' : 'text-slate-300'}>
                                    {activePump ? (pumpLabels[activePump.id] || `Pump ${activePump.id}`) : t('idle')}
                                </span>
                            </p>
                        </div>
                    </div>

                    <button
                        type="button"
                        onClick={handleResetPid}
                        disabled={isResettingPid}
                        className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/[0.05] hover:bg-white/[0.09] border border-white/10 text-xs font-semibold text-emerald-100 transition-colors disabled:opacity-50 self-start sm:self-auto"
                    >
                        <RotateCcw className={`w-3.5 h-3.5 ${isResettingPid ? 'animate-spin' : ''}`} />
                        <span>{t('resetPidBtn')}</span>
                    </button>
                </div>

                {pidToast && (
                    <div className="p-3 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-xs font-semibold flex items-center gap-2">
                        <CheckCircle2 className="w-4 h-4 shrink-0" />
                        <span>{pidToast}</span>
                    </div>
                )}

                {/* Daily Cumulative Dose Bars */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {/* pH Daily Dose */}
                    <div className="kalaa-well p-4 space-y-2.5">
                        <div className="flex items-center justify-between text-xs">
                            <span className="font-semibold text-violet-300 flex items-center gap-1.5">
                                <Droplet className="w-3.5 h-3.5" />
                                {t('phDailyLimit')}
                            </span>
                            <span className="font-mono font-bold text-emerald-50 tabular-nums" dir="ltr">
                                {dailyPhMl.toFixed(1)} / {DAILY_PH_LIMIT_ML} mL
                            </span>
                        </div>
                        <div className="w-full h-2 rounded-full bg-[#060B08] border border-white/[0.06] overflow-hidden">
                            <div
                                className={`h-full rounded-full transition-all duration-500 ${
                                    phLimitPct >= 85
                                        ? 'bg-rose-500'
                                        : phLimitPct >= 60
                                            ? 'bg-amber-400'
                                            : 'bg-gradient-to-r from-violet-500 to-violet-300'
                                }`}
                                style={{ width: `${Math.max(2, phLimitPct)}%` }}
                            />
                        </div>
                    </div>

                    {/* EC Daily Dose */}
                    <div className="kalaa-well p-4 space-y-2.5">
                        <div className="flex items-center justify-between text-xs">
                            <span className="font-semibold text-cyan-300 flex items-center gap-1.5">
                                <Zap className="w-3.5 h-3.5" />
                                {t('ecDailyLimit')}
                            </span>
                            <span className="font-mono font-bold text-emerald-50 tabular-nums" dir="ltr">
                                {dailyEcMl.toFixed(1)} / {DAILY_EC_LIMIT_ML} mL
                            </span>
                        </div>
                        <div className="w-full h-2 rounded-full bg-[#060B08] border border-white/[0.06] overflow-hidden">
                            <div
                                className={`h-full rounded-full transition-all duration-500 ${
                                    ecLimitPct >= 85
                                        ? 'bg-rose-500'
                                        : ecLimitPct >= 60
                                            ? 'bg-amber-400'
                                            : 'bg-gradient-to-r from-cyan-500 to-emerald-400'
                                }`}
                                style={{ width: `${Math.max(2, ecLimitPct)}%` }}
                            />
                        </div>
                    </div>
                </div>

                {/* Live Target Error Gauges */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <ErrorCard parameter="ph" label={t('phLevel')} unit="pH" accent="bg-violet-400" />
                    <ErrorCard parameter="ec" label={t('plantFoodNutrients')} unit="mS/cm" accent="bg-cyan-400" />
                </div>
            </div>

            {/* Recent Dosing History */}
            {history.length > 0 && (
                <div className="kalaa-card p-5 sm:p-6">
                    <h3 className="text-sm font-bold text-emerald-50 mb-3.5 flex items-center gap-2">
                        <Clock className="w-4 h-4 text-emerald-400" />
                        {t('recentHistory')}
                    </h3>
                    <div className="space-y-2 max-h-60 overflow-y-auto pe-1">
                        {history.map((entry, idx) => (
                            <div key={idx} className="kalaa-well px-3.5 py-2.5 flex items-center justify-between gap-3 text-xs">
                                <div className="flex items-center gap-2.5">
                                    {entry.parameter === 'ph' ? (
                                        <Activity className="w-4 h-4 text-violet-400 shrink-0" />
                                    ) : (
                                        <Zap className="w-4 h-4 text-cyan-400 shrink-0" />
                                    )}
                                    <div>
                                        <span className="font-semibold text-emerald-50">
                                            {entry.parameter?.toUpperCase()} {t('dose')}
                                        </span>
                                        <span className="text-slate-400 ms-2 tabular-nums" dir="ltr">
                                            {Number(entry.amount_ml).toFixed(1)} mL
                                        </span>
                                    </div>
                                </div>
                                <span className="text-slate-500 tabular-nums shrink-0" dir="ltr">
                                    {new Date(entry.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                                </span>
                            </div>
                        ))}
                    </div>
                </div>
            )}
        </div>
    );
}
