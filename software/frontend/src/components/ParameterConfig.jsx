import React, { useState, useEffect } from 'react';
import {
    Droplet,
    Zap,
    Save,
    AlertCircle,
    Wifi,
    RotateCcw,
    Lock,
    CheckCircle2,
    ShieldAlert
} from 'lucide-react';
import { api, normalizeConfig } from '../services/api';
import { useLanguage } from '../contexts/LanguageContext';
import { getStoredAdminPin, setStoredAdminPin } from './AdminPinModal';

export default function ParameterConfig({ systemData }) {
    const { t, lang } = useLanguage();
    const [config, setConfig] = useState({
        ph: { target: 6.0, tolerance: 0.2, enabled: false, min_value: 4.0, max_value: 8.0 },
        ec: { target: 1.4, tolerance: 0.15, enabled: false, min_value: 0.5, max_value: 3.5 }
    });

    const [isSaving, setIsSaving] = useState(false);
    const [message, setMessage] = useState(null);
    const [confirmAction, setConfirmAction] = useState(null); // 'wifi' | 'factory' | null
    const [isResetting, setIsResetting] = useState(false);

    // Admin PIN change state
    const [currentPinInput, setCurrentPinInput] = useState('');
    const [newPinInput, setNewPinInput] = useState('');
    const [confirmPinInput, setConfirmPinInput] = useState('');
    const [pinFeedback, setPinFeedback] = useState(null);

    useEffect(() => {
        let mounted = true;
        const loadConfig = async () => {
            try {
                const data = await api.getConfig();
                const normalized = normalizeConfig(data);
                if (mounted) {
                    setConfig((prev) => ({
                        ph: { ...prev.ph, ...normalized.ph },
                        ec: { ...prev.ec, ...normalized.ec }
                    }));
                }
            } catch (error) {
                console.error('Failed to load config:', error);
            }
        };
        loadConfig();
        return () => {
            mounted = false;
        };
    }, []);

    const currentValues = {
        ph: systemData?.ph ?? 0,
        ec: systemData?.ec ?? 0
    };

    const handleUpdateParameter = (parameter, field, value) => {
        if (Number.isNaN(value)) return;
        setConfig((prev) => ({
            ...prev,
            [parameter]: { ...prev[parameter], [field]: value }
        }));
    };

    const handleSave = async () => {
        setIsSaving(true);
        setMessage(null);
        try {
            await api.updateParameter('ph', {
                target: config.ph.target,
                tolerance: config.ph.tolerance,
                enabled: config.ph.enabled
            });
            await api.updateParameter('ec', {
                target: config.ec.target,
                tolerance: config.ec.tolerance,
                enabled: config.ec.enabled
            });
            setMessage({ type: 'success', text: t('configSaved') });
        } catch {
            setMessage({ type: 'error', text: t('configFailed') });
        } finally {
            setIsSaving(false);
            setTimeout(() => setMessage(null), 4000);
        }
    };

    const handleToggleAutomation = async (parameter) => {
        const newEnabled = !config[parameter].enabled;
        setConfig((prev) => ({
            ...prev,
            [parameter]: { ...prev[parameter], enabled: newEnabled }
        }));
        try {
            await api.toggleAutomation(parameter, newEnabled);
        } catch (error) {
            console.error('Failed to toggle automation:', error);
            setConfig((prev) => ({
                ...prev,
                [parameter]: { ...prev[parameter], enabled: !newEnabled }
            }));
        }
    };

    const handleChangeAdminPin = (e) => {
        e.preventDefault();
        setPinFeedback(null);

        if (currentPinInput !== getStoredAdminPin()) {
            setPinFeedback({ type: 'error', text: t('pinCurrentWrong') });
            return;
        }
        if (!/^\d{4}$/.test(newPinInput)) {
            setPinFeedback({ type: 'error', text: t('pinInvalidFormat') });
            return;
        }
        if (newPinInput !== confirmPinInput) {
            setPinFeedback({ type: 'error', text: t('pinMismatch') });
            return;
        }

        setStoredAdminPin(newPinInput);
        setCurrentPinInput('');
        setNewPinInput('');
        setConfirmPinInput('');
        setPinFeedback({ type: 'success', text: t('pinUpdated') });
        setTimeout(() => setPinFeedback(null), 4000);
    };

    const handleResetWifi = async () => {
        setIsResetting(true);
        try {
            await api.resetWifi();
            setMessage({
                type: 'success',
                text:
                    lang === 'ar'
                        ? 'تم مسح شبكة الواي فاي! اتصل بشبكة HydroMisc-Setup (كلمة المرور: password) لاختيار شبكة جديدة.'
                        : 'WiFi cleared! Connect to the "HydroMisc-Setup" hotspot (password: "password") to select a new WiFi network.'
            });
            setConfirmAction(null);
        } catch {
            setMessage({
                type: 'error',
                text: lang === 'ar' ? 'فشل إعادة ضبط الواي فاي' : 'Failed to reset WiFi'
            });
        } finally {
            setIsResetting(false);
        }
    };

    const handleFactoryReset = async () => {
        setIsResetting(true);
        try {
            await api.factoryReset();
            setMessage({
                type: 'success',
                text:
                    lang === 'ar'
                        ? 'تمت استعادة ضبط المصنع بالكامل! اتصل بشبكة HydroMisc-Setup (كلمة المرور: password) للبدء من جديد.'
                        : 'Factory Reset complete! Connect to the "HydroMisc-Setup" hotspot (password: "password") to set up your device.'
            });
            setConfirmAction(null);
        } catch {
            setMessage({
                type: 'error',
                text: lang === 'ar' ? 'فشل استعادة ضبط المصنع' : 'Failed to perform factory reset'
            });
        } finally {
            setIsResetting(false);
        }
    };

    const ParameterCard = ({ parameter, icon: Icon, label, unit, accent }) => {
        const cfg = config[parameter];
        const current = currentValues[parameter];
        const error = Math.abs(current - cfg.target);
        const within = error <= cfg.tolerance;

        const badgeCls =
            accent === 'violet'
                ? 'bg-violet-500/15 text-violet-300 border-violet-500/25'
                : 'bg-cyan-500/15 text-cyan-300 border-cyan-500/25';

        return (
            <div className="kalaa-card p-5 space-y-4 text-start">
                {/* Header & Toggle */}
                <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5">
                        <div className={`w-9 h-9 rounded-xl border flex items-center justify-center ${badgeCls}`}>
                            <Icon className="w-4 h-4" />
                        </div>
                        <div>
                            <h3 className="text-sm font-bold text-emerald-50">{label}</h3>
                            <p className="text-[11px] text-slate-400">{t('autonomousControlAdmin')}</p>
                        </div>
                    </div>

                    <button
                        type="button"
                        role="switch"
                        aria-checked={cfg.enabled}
                        onClick={() => handleToggleAutomation(parameter)}
                        className={`relative inline-flex h-7 w-12 items-center rounded-full p-0.5 transition-colors border ${
                            cfg.enabled
                                ? 'bg-emerald-500 border-emerald-400'
                                : 'bg-[#09110D] border-white/15'
                        }`}
                    >
                        <span
                            className={`inline-block h-5 w-5 rounded-full bg-white shadow transform transition-transform ${
                                cfg.enabled ? 'translate-x-5 rtl:-translate-x-5' : 'translate-x-0'
                            }`}
                        />
                    </button>
                </div>

                {/* Live vs Target Summary */}
                <div className="kalaa-well p-3.5 flex items-center justify-between">
                    <div>
                        <div className="text-[11px] text-slate-400">{t('current')}</div>
                        <div className={`text-xl font-extrabold tabular-nums ${within ? 'text-emerald-300' : 'text-amber-300'}`} dir="ltr">
                            {Number(current).toFixed(2)} <span className="text-xs font-medium text-slate-400">{unit}</span>
                        </div>
                    </div>
                    <div className="text-end">
                        <div className="text-[11px] text-slate-400">{t('targetRaw')}</div>
                        <div className="text-xl font-extrabold text-emerald-50 tabular-nums" dir="ltr">
                            {Number(cfg.target).toFixed(2)} <span className="text-xs font-medium text-slate-400">{unit}</span>
                        </div>
                    </div>
                </div>

                {!within && cfg.enabled && (
                    <div className="flex items-center gap-1.5 text-[11px] text-amber-300">
                        <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                        <span>{t('outsideTolerance')}</span>
                    </div>
                )}

                {/* Target Stepper */}
                <div className="space-y-1.5">
                    <label className="text-xs font-medium text-slate-300">{t('targetValue')}</label>
                    <div className="flex items-center gap-2" dir="ltr">
                        <button
                            type="button"
                            onClick={() =>
                                handleUpdateParameter(
                                    parameter,
                                    'target',
                                    Math.max(cfg.min_value, Number((cfg.target - 0.1).toFixed(2)))
                                )
                            }
                            className="w-10 h-10 rounded-xl bg-[#09110D] hover:bg-white/[0.08] border border-white/10 text-emerald-100 font-bold text-lg transition-colors"
                        >
                            −
                        </button>
                        <input
                            type="number"
                            value={cfg.target}
                            onChange={(e) => handleUpdateParameter(parameter, 'target', parseFloat(e.target.value))}
                            step="0.1"
                            min={cfg.min_value}
                            max={cfg.max_value}
                            className="flex-1 h-10 px-3 rounded-xl bg-[#09110D] border border-white/10 focus:border-emerald-500/60 outline-none text-center font-bold text-emerald-50 tabular-nums"
                        />
                        <button
                            type="button"
                            onClick={() =>
                                handleUpdateParameter(
                                    parameter,
                                    'target',
                                    Math.min(cfg.max_value, Number((cfg.target + 0.1).toFixed(2)))
                                )
                            }
                            className="w-10 h-10 rounded-xl bg-[#09110D] hover:bg-white/[0.08] border border-white/10 text-emerald-100 font-bold text-lg transition-colors"
                        >
                            +
                        </button>
                    </div>
                </div>

                {/* Tolerance Stepper */}
                <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                        <span className="font-medium text-slate-300">{t('tolerance')}</span>
                        <span className="font-mono font-bold text-emerald-300 tabular-nums" dir="ltr">
                            ±{Number(cfg.tolerance).toFixed(2)} {unit}
                        </span>
                    </div>
                    <div className="flex items-center gap-2" dir="ltr">
                        <button
                            type="button"
                            onClick={() =>
                                handleUpdateParameter(
                                    parameter,
                                    'tolerance',
                                    Math.max(0.05, Number((cfg.tolerance - 0.05).toFixed(2)))
                                )
                            }
                            className="w-9 h-9 rounded-xl bg-[#09110D] hover:bg-white/[0.08] border border-white/10 text-emerald-100 font-bold transition-colors"
                        >
                            −
                        </button>
                        <input
                            type="range"
                            value={cfg.tolerance}
                            onChange={(e) => handleUpdateParameter(parameter, 'tolerance', parseFloat(e.target.value))}
                            min="0.05"
                            max="0.5"
                            step="0.05"
                            className="flex-1 accent-emerald-500 cursor-pointer"
                        />
                        <button
                            type="button"
                            onClick={() =>
                                handleUpdateParameter(
                                    parameter,
                                    'tolerance',
                                    Math.min(0.5, Number((cfg.tolerance + 0.05).toFixed(2)))
                                )
                            }
                            className="w-9 h-9 rounded-xl bg-[#09110D] hover:bg-white/[0.08] border border-white/10 text-emerald-100 font-bold transition-colors"
                        >
                            +
                        </button>
                    </div>
                </div>
            </div>
        );
    };

    return (
        <div className="space-y-5 text-start">
            {/* Autopilot Targets Header */}
            <div className="space-y-4">
                <div className="flex items-center justify-between gap-3">
                    <div>
                        <h2 className="text-base sm:text-lg font-bold text-emerald-50">{t('autopilotTargets')}</h2>
                        <p className="text-xs text-slate-400 mt-0.5">{t('paramConfigDesc')}</p>
                    </div>
                </div>

                {message && (
                    <div
                        className={`p-3.5 rounded-xl text-xs font-semibold border flex items-center gap-2 ${
                            message.type === 'success'
                                ? 'bg-emerald-500/15 text-emerald-200 border-emerald-500/30'
                                : 'bg-rose-500/15 text-rose-200 border-rose-500/30'
                        }`}
                    >
                        {message.type === 'success' ? (
                            <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-400" />
                        ) : (
                            <AlertCircle className="w-4 h-4 shrink-0 text-rose-400" />
                        )}
                        <span>{message.text}</span>
                    </div>
                )}

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <ParameterCard parameter="ph" icon={Droplet} label={t('phLevel')} unit="pH" accent="violet" />
                    <ParameterCard parameter="ec" icon={Zap} label={t('plantFoodNutrients')} unit="mS/cm" accent="cyan" />
                </div>

                <button
                    type="button"
                    onClick={handleSave}
                    disabled={isSaving}
                    className="w-full py-3 px-5 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-[#060B08] font-bold text-sm transition-all active:scale-[0.99] flex items-center justify-center gap-2 shadow-lg shadow-emerald-950/60"
                >
                    <Save className="w-4 h-4" />
                    <span>{isSaving ? t('saving') : t('saveConfig')}</span>
                </button>
            </div>

            {/* SECURITY & DEVICE RESET */}
            <div className="kalaa-card p-5 sm:p-6 space-y-6">
                <div className="flex items-center gap-2.5">
                    <div className="w-9 h-9 rounded-xl bg-emerald-500/15 border border-emerald-500/25 flex items-center justify-center text-emerald-400">
                        <Lock className="w-4 h-4" />
                    </div>
                    <div>
                        <h3 className="text-base font-bold text-emerald-50">{t('systemSecurity')}</h3>
                        <p className="text-xs text-slate-400">{t('pinSecurityDesc')}</p>
                    </div>
                </div>

                {/* Change Admin PIN */}
                <form onSubmit={handleChangeAdminPin} className="space-y-3">
                    {pinFeedback && (
                        <div
                            className={`p-3 rounded-xl text-xs font-semibold border ${
                                pinFeedback.type === 'success'
                                    ? 'bg-emerald-500/15 text-emerald-200 border-emerald-500/30'
                                    : 'bg-rose-500/15 text-rose-200 border-rose-500/30'
                            }`}
                        >
                            {pinFeedback.text}
                        </div>
                    )}
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <div>
                            <label className="block text-[11px] font-medium text-slate-400 mb-1">
                                {t('currentPin')}
                            </label>
                            <input
                                type="password"
                                inputMode="numeric"
                                maxLength={4}
                                value={currentPinInput}
                                onChange={(e) => setCurrentPinInput(e.target.value.replace(/\D/g, '').slice(0, 4))}
                                placeholder="••••"
                                dir="ltr"
                                className="w-full px-3 py-2.5 rounded-xl bg-[#09110D] border border-white/10 focus:border-emerald-500/60 outline-none text-center font-mono tracking-widest text-emerald-50"
                            />
                        </div>
                        <div>
                            <label className="block text-[11px] font-medium text-slate-400 mb-1">
                                {t('newPin')}
                            </label>
                            <input
                                type="password"
                                inputMode="numeric"
                                maxLength={4}
                                value={newPinInput}
                                onChange={(e) => setNewPinInput(e.target.value.replace(/\D/g, '').slice(0, 4))}
                                placeholder="••••"
                                dir="ltr"
                                className="w-full px-3 py-2.5 rounded-xl bg-[#09110D] border border-white/10 focus:border-emerald-500/60 outline-none text-center font-mono tracking-widest text-emerald-50"
                            />
                        </div>
                        <div>
                            <label className="block text-[11px] font-medium text-slate-400 mb-1">
                                {t('confirmNewPin')}
                            </label>
                            <input
                                type="password"
                                inputMode="numeric"
                                maxLength={4}
                                value={confirmPinInput}
                                onChange={(e) => setConfirmPinInput(e.target.value.replace(/\D/g, '').slice(0, 4))}
                                placeholder="••••"
                                dir="ltr"
                                className="w-full px-3 py-2.5 rounded-xl bg-[#09110D] border border-white/10 focus:border-emerald-500/60 outline-none text-center font-mono tracking-widest text-emerald-50"
                            />
                        </div>
                    </div>
                    <button
                        type="submit"
                        className="w-full py-2.5 px-4 rounded-xl bg-white/[0.06] hover:bg-white/[0.1] border border-white/10 text-emerald-100 font-semibold text-xs transition-colors flex items-center justify-center gap-2"
                    >
                        <Lock className="w-3.5 h-3.5 text-emerald-400" />
                        <span>{t('updatePinBtn')}</span>
                    </button>
                </form>

                {/* WiFi & Factory Reset */}
                <div className="pt-4 border-t border-white/[0.06] space-y-3">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <button
                            type="button"
                            onClick={() => setConfirmAction('wifi')}
                            className="py-2.5 px-4 rounded-xl bg-amber-500/10 hover:bg-amber-500/20 border border-amber-500/30 text-amber-300 font-semibold text-xs transition-all flex items-center justify-center gap-2"
                        >
                            <Wifi className="w-4 h-4 shrink-0" />
                            <span>
                                {lang === 'ar' ? 'إعادة ضبط الواي فاي (HydroMisc-Setup)' : 'Reset WiFi ("HydroMisc-Setup")'}
                            </span>
                        </button>

                        <button
                            type="button"
                            onClick={() => setConfirmAction('factory')}
                            className="py-2.5 px-4 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/30 text-rose-300 font-semibold text-xs transition-all flex items-center justify-center gap-2"
                        >
                            <RotateCcw className="w-4 h-4 shrink-0" />
                            <span>
                                {lang === 'ar' ? 'استعادة ضبط المصنع بالكامل' : 'Full Factory Reset'}
                            </span>
                        </button>
                    </div>

                    {confirmAction && (
                        <div className="p-4 rounded-xl bg-rose-500/10 border border-rose-500/30 space-y-3 animate-kalaa-in">
                            <div className="flex items-start gap-2.5 text-xs text-rose-200 leading-relaxed">
                                <ShieldAlert className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                                <p>
                                    {confirmAction === 'wifi'
                                        ? lang === 'ar'
                                            ? 'هل أنت متأكد؟ سيتم مسح الواي فاي الحالي وإعادة تشغيل اللوحة على نقطة اتصال HydroMisc-Setup (كلمة المرور: password).'
                                            : 'Disconnect current WiFi and reboot into the "HydroMisc-Setup" hotspot (password: "password")?'
                                        : lang === 'ar'
                                            ? 'تحذير: سيتم مسح جميع معايرة المجسات والأهداف وشبكة الواي فاي وإعادة الجهاز لحالة المصنع!'
                                            : 'Warning: This erases all sensor calibrations, targets, and WiFi credentials and reboots into "HydroMisc-Setup".'}
                                </p>
                            </div>
                            <div className="flex gap-2.5">
                                <button
                                    type="button"
                                    onClick={confirmAction === 'wifi' ? handleResetWifi : handleFactoryReset}
                                    disabled={isResetting}
                                    className="px-4 py-2 rounded-lg bg-rose-500 hover:bg-rose-400 text-white text-xs font-bold disabled:opacity-50"
                                >
                                    {isResetting
                                        ? lang === 'ar' ? 'جاري التنفيذ...' : 'Resetting...'
                                        : lang === 'ar' ? 'نعم، تأكيد' : 'Confirm Reset'}
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setConfirmAction(null)}
                                    disabled={isResetting}
                                    className="px-4 py-2 rounded-lg bg-white/[0.06] hover:bg-white/[0.1] text-slate-200 text-xs font-semibold"
                                >
                                    {t('cancelBtn')}
                                </button>
                            </div>
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
}
