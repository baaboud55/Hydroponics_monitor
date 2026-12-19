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
            <div className="kalaa-well p-3.5 text-start">
                <div className="flex items-center justify-between gap-2 mb-2">
                    <span className="text-xs font-semibold text-[#5C6B61] truncate">{label}</span>
                    <span
                        className={`text-[10px] font-bold px-2 py-0.5 rounded-full border shrink-0 ${
                            st.enabled
                                ? 'bg-[#EAF3ED] text-[#15803D] border-[#2D6A4F]/20'
                                : 'bg-white text-[#5C6B61] border-[#E6E2D8]'
                        }`}
                    >
                        {st.enabled ? t('active') : t('inactive')}
                    </span>
                </div>
                <div className="flex items-baseline gap-1.5 mb-1" dir="ltr">
                    <span className="text-xl font-extrabold text-[#1A241E] tabular-nums">
                        {st.current.toFixed(2)}
                    </span>
                    <span className="text-xs text-[#5C6B61] tabular-nums">
                        / {st.target.toFixed(2)} {unit}
                    </span>
                </div>
                <div className="flex items-center justify-between text-[11px]">
                    <span className={within ? 'text-[#15803D] font-semibold' : 'text-[#B45309] font-semibold'}>
                        {t('errorMargin')}: ±{error.toFixed(2)} {unit}
                    </span>
                    <span className={`w-2 h-2 rounded-full ${accent}`} />
                </div>
            </div>
        );
    };

    return (
        <div className="space-y-4 text-start">
            {/* Autopilot & Daily Safety Limits */}
            <div className="kalaa-card p-4 sm:p-5 space-y-4">
                <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                        <div className="w-8 h-8 rounded-xl bg-[#EAF3ED] border border-[#2D6A4F]/20 flex items-center justify-center text-[#1B4332] shrink-0">
                            <ShieldCheck className="w-4 h-4" />
                        </div>
                        <div className="min-w-0">
                            <h2 className="text-sm sm:text-base font-bold text-[#1A241E] leading-tight">
                                {t('dailySafetyLimits')}
                            </h2>
                            <p className="text-[11px] text-[#5C6B61] truncate">
                                {t('activeDosingPump')}:{' '}
                                <span className={activePump ? 'text-[#15803D] font-semibold' : 'text-[#1A241E] font-medium'}>
                                    {activePump ? (pumpLabels[activePump.id] || `Pump ${activePump.id}`) : t('idle')}
                                </span>
                            </p>
                        </div>
                    </div>
                </div>

                {pidToast && (
                    <div className="p-2.5 rounded-xl bg-[#EAF3ED] border border-[#2D6A4F]/25 text-[#1B4332] text-xs font-semibold flex items-center gap-2">
                        <CheckCircle2 className="w-4 h-4 shrink-0 text-[#15803D]" />
                        <span>{pidToast}</span>
                    </div>
                )}

                {/* Daily Cumulative Dose Bars */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-3">
                    {/* pH Daily Dose */}
                    <div className="kalaa-well p-3.5 space-y-2">
                        <div className="flex items-center justify-between text-xs gap-2">
                            <span className="font-semibold text-[#6D28D9] flex items-center gap-1.5">
                                <Droplet className="w-3.5 h-3.5" />
                                {t('phDailyLimit')}
                            </span>
                            <span className="font-mono font-bold text-[#1A241E] tabular-nums" dir="ltr">
                                {dailyPhMl.toFixed(1)} / {DAILY_PH_LIMIT_ML} mL
                            </span>
                        </div>
                        <div className="w-full h-2 rounded-full bg-[#E5E1D8] overflow-hidden">
                            <div
                                className={`h-full rounded-full transition-all duration-500 ${
                                    phLimitPct >= 85
                                        ? 'bg-[#BE123C]'
                                        : phLimitPct >= 60
                                            ? 'bg-[#B45309]'
                                            : 'bg-[#6D28D9]'
                                }`}
                                style={{ width: `${Math.max(3, phLimitPct)}%` }}
                            />
                        </div>
                    </div>

                    {/* EC Daily Dose */}
                    <div className="kalaa-well p-3.5 space-y-2">
                        <div className="flex items-center justify-between text-xs gap-2">
                            <span className="font-semibold text-[#0E7490] flex items-center gap-1.5">
                                <Zap className="w-3.5 h-3.5" />
                                {t('ecDailyLimit')}
                            </span>
                            <span className="font-mono font-bold text-[#1A241E] tabular-nums" dir="ltr">
                                {dailyEcMl.toFixed(1)} / {DAILY_EC_LIMIT_ML} mL
                            </span>
                        </div>
                        <div className="w-full h-2 rounded-full bg-[#E5E1D8] overflow-hidden">
                            <div
                                className={`h-full rounded-full transition-all duration-500 ${
                                    ecLimitPct >= 85
                                        ? 'bg-[#BE123C]'
                                        : ecLimitPct >= 60
                                            ? 'bg-[#B45309]'
                                            : 'bg-[#0E7490]'
                                }`}
                                style={{ width: `${Math.max(3, ecLimitPct)}%` }}
                            />
                        </div>
                    </div>
                </div>

                {/* Live Target Error Gauges */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-3">
                    <ErrorCard parameter="ph" label={t('phLevel')} unit="pH" accent="bg-[#6D28D9]" />
                    <ErrorCard parameter="ec" label={t('plantFoodNutrients')} unit="mS/cm" accent="bg-[#0E7490]" />
                </div>

                <button
                    type="button"
                    onClick={handleResetPid}
                    disabled={isResettingPid}
                    className="w-full inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-[#F2EFE9] hover:bg-[#EAF3ED] border border-[#E6E2D8] hover:border-[#2D6A4F]/30 text-xs font-bold text-[#1B4332] transition-colors disabled:opacity-50"
                >
                    <RotateCcw className={`w-3.5 h-3.5 ${isResettingPid ? 'animate-spin' : ''}`} />
                    <span>{t('resetPidBtn')}</span>
                </button>
            </div>

            {/* Recent Dosing History */}
            {history.length > 0 && (
                <div className="kalaa-card p-4 sm:p-5">
                    <h3 className="text-sm font-bold text-[#1A241E] mb-3 flex items-center gap-2">
                        <Clock className="w-4 h-4 text-[#2D6A4F]" />
                        {t('recentHistory')}
                    </h3>
                    <div className="space-y-2 max-h-56 overflow-y-auto pe-1">
                        {history.map((entry, idx) => (
                            <div key={idx} className="kalaa-well px-3 py-2 flex items-center justify-between gap-2 text-xs">
                                <div className="flex items-center gap-2 min-w-0">
                                    {entry.parameter === 'ph' ? (
                                        <Activity className="w-3.5 h-3.5 text-[#6D28D9] shrink-0" />
                                    ) : (
                                        <Zap className="w-3.5 h-3.5 text-[#0E7490] shrink-0" />
                                    )}
                                    <div className="truncate">
                                        <span className="font-semibold text-[#1A241E]">
                                            {entry.parameter?.toUpperCase()} {t('dose')}
                                        </span>
                                        <span className="text-[#5C6B61] ms-1.5 tabular-nums" dir="ltr">
                                            {Number(entry.amount_ml).toFixed(1)} mL
                                        </span>
                                    </div>
                                </div>
                                <span className="text-[#5C6B61] tabular-nums shrink-0 text-[11px]" dir="ltr">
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
