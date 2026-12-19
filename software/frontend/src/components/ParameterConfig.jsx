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
                ? 'bg-violet-50 text-[#6D28D9] border-violet-200/80'
                : 'bg-cyan-50 text-[#0E7490] border-cyan-200/80';

        return (
            <div className="kalaa-well p-3.5 space-y-3 text-start">
                {/* Header & Toggle */}
                <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                        <div className={`w-8 h-8 rounded-lg border flex items-center justify-center shrink-0 ${badgeCls}`}>
                            <Icon className="w-4 h-4" />
                        </div>
                        <div className="min-w-0">
                            <h3 className="text-xs sm:text-sm font-bold text-[#1A241E] truncate">{label}</h3>
                            <p className="text-[10px] text-[#5C6B61] truncate">{t('autonomousControlAdmin')}</p>
                        </div>
                    </div>

                    <button
                        type="button"
                        role="switch"
                        aria-checked={cfg.enabled}
                        onClick={() => handleToggleAutomation(parameter)}
                        className={`relative inline-flex h-6 w-11 items-center rounded-full p-0.5 transition-colors border shrink-0 ${
                            cfg.enabled
                                ? 'bg-[#1B4332] border-[#1B4332]'
                                : 'bg-[#DFDBD2] border-[#D2CDC2]'
                        }`}
                    >
                        <span
                            className={`inline-block w-[18px] h-[18px] rounded-full bg-white shadow transform transition-transform ${
                                cfg.enabled ? 'translate-x-5 rtl:-translate-x-5' : 'translate-x-0'
                            }`}
                        />
                    </button>
                </div>

                {/* Live vs Target Summary */}
                <div className="bg-white border border-[#E6E2D8] rounded-xl px-3 py-2 flex items-center justify-between">
                    <div>
                        <div className="text-[10px] text-[#5C6B61]">{t('current')}</div>
                        <div className={`text-base font-extrabold tabular-nums ${within ? 'text-[#15803D]' : 'text-[#B45309]'}`} dir="ltr">
                            {Number(current).toFixed(2)} <span className="text-[11px] font-medium text-[#5C6B61]">{unit}</span>
                        </div>
                    </div>
                    <div className="text-end">
                        <div className="text-[10px] text-[#5C6B61]">{t('targetRaw')}</div>
                        <div className="text-base font-extrabold text-[#1A241E] tabular-nums" dir="ltr">
                            {Number(cfg.target).toFixed(2)} <span className="text-[11px] font-medium text-[#5C6B61]">{unit}</span>
                        </div>
                    </div>
                </div>

                {!within && cfg.enabled && (
                    <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[#B45309]">
                        <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                        <span>{t('outsideTolerance')}</span>
                    </div>
                )}

                {/* Target Stepper */}
                <div className="space-y-1">
                    <label className="text-[11px] font-semibold text-[#5C6B61]">{t('targetValue')}</label>
                    <div className="flex items-center gap-1.5" dir="ltr">
                        <button
                            type="button"
                            onClick={() =>
                                handleUpdateParameter(
                                    parameter,
                                    'target',
                                    Math.max(cfg.min_value, Number((cfg.target - 0.1).toFixed(2)))
                                )
                            }
                            className="w-9 h-9 rounded-lg bg-white hover:bg-[#EAF3ED] border border-[#E6E2D8] text-[#1A241E] font-bold text-base transition-colors"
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
                            className="flex-1 h-9 px-2.5 rounded-lg bg-white border border-[#E6E2D8] focus:border-[#1B4332] outline-none text-center text-sm font-bold text-[#1A241E] tabular-nums"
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
                            className="w-9 h-9 rounded-lg bg-white hover:bg-[#EAF3ED] border border-[#E6E2D8] text-[#1A241E] font-bold text-base transition-colors"
                        >
                            +
                        </button>
                    </div>
                </div>

                {/* Tolerance Stepper */}
                <div className="space-y-1">
                    <div className="flex items-center justify-between text-[11px]">
                        <span className="font-semibold text-[#5C6B61]">{t('tolerance')}</span>
                        <span className="font-mono font-bold text-[#1B4332] tabular-nums" dir="ltr">
                            ±{Number(cfg.tolerance).toFixed(2)} {unit}
                        </span>
                    </div>
                    <div className="flex items-center gap-1.5" dir="ltr">
                        <button
                            type="button"
                            onClick={() =>
                                handleUpdateParameter(
                                    parameter,
                                    'tolerance',
                                    Math.max(0.05, Number((cfg.tolerance - 0.05).toFixed(2)))
                                )
                            }
                            className="w-8 h-8 rounded-lg bg-white hover:bg-[#EAF3ED] border border-[#E6E2D8] text-[#1A241E] font-bold text-sm transition-colors"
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
                            className="flex-1 accent-[#1B4332] cursor-pointer"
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
                            className="w-8 h-8 rounded-lg bg-white hover:bg-[#EAF3ED] border border-[#E6E2D8] text-[#1A241E] font-bold text-sm transition-colors"
                        >
                            +
                        </button>
                    </div>
                </div>
            </div>
        );
    };

    return (
        <div className="space-y-4 text-start">
            {/* Autopilot Targets Card */}
            <div className="kalaa-card p-4 sm:p-5 space-y-3.5">
                <div>
                    <h2 className="text-sm sm:text-base font-bold text-[#1A241E]">{t('autopilotTargets')}</h2>
                    <p className="text-xs text-[#5C6B61] mt-0.5">{t('paramConfigDesc')}</p>
                </div>

                {message && (
                    <div
                        className={`p-3 rounded-xl text-xs font-semibold border flex items-center gap-2 ${
                            message.type === 'success'
                                ? 'bg-[#EAF3ED] text-[#1B4332] border-[#2D6A4F]/25'
                                : 'bg-[#FFE4E6] text-[#BE123C] border-[#BE123C]/25'
                        }`}
                    >
                        {message.type === 'success' ? (
                            <CheckCircle2 className="w-4 h-4 shrink-0 text-[#15803D]" />
                        ) : (
                            <AlertCircle className="w-4 h-4 shrink-0 text-[#BE123C]" />
                        )}
                        <span>{message.text}</span>
                    </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-3">
                    <ParameterCard parameter="ph" icon={Droplet} label={t('phLevel')} unit="pH" accent="violet" />
                    <ParameterCard parameter="ec" icon={Zap} label={t('plantFoodNutrients')} unit="mS/cm" accent="cyan" />
                </div>

                <button
                    type="button"
                    onClick={handleSave}
                    disabled={isSaving}
                    className="w-full py-2.5 px-4 rounded-xl bg-[#1B4332] hover:bg-[#2D6A4F] disabled:opacity-50 text-white font-bold text-xs sm:text-sm transition-all active:scale-[0.99] flex items-center justify-center gap-2 shadow-sm"
                >
                    <Save className="w-4 h-4" />
                    <span>{isSaving ? t('saving') : t('saveConfig')}</span>
                </button>
            </div>

            {/* SECURITY & DEVICE RESET */}
            <div className="kalaa-card p-4 sm:p-5 space-y-4">
                <div className="flex items-center gap-2.5">
                    <div className="w-8 h-8 rounded-xl bg-[#EAF3ED] border border-[#2D6A4F]/20 flex items-center justify-center text-[#1B4332] shrink-0">
                        <Lock className="w-4 h-4" />
                    </div>
                    <div>
                        <h3 className="text-sm font-bold text-[#1A241E]">{t('systemSecurity')}</h3>
                        <p className="text-[11px] text-[#5C6B61]">{t('pinSecurityDesc')}</p>
                    </div>
                </div>

                {/* Change Admin PIN */}
                <form onSubmit={handleChangeAdminPin} className="space-y-2.5">
                    {pinFeedback && (
                        <div
                            className={`p-2.5 rounded-xl text-xs font-semibold border ${
                                pinFeedback.type === 'success'
                                    ? 'bg-[#EAF3ED] text-[#1B4332] border-[#2D6A4F]/25'
                                    : 'bg-[#FFE4E6] text-[#BE123C] border-[#BE123C]/25'
                            }`}
                        >
                            {pinFeedback.text}
                        </div>
                    )}
                    <div className="grid grid-cols-3 gap-2">
                        <div>
                            <label className="block text-[10px] font-semibold text-[#5C6B61] mb-1 truncate">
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
                                className="w-full px-2 py-2 rounded-xl bg-[#F2EFE9] focus:bg-white border border-[#E6E2D8] focus:border-[#1B4332] outline-none text-center font-mono tracking-widest text-sm text-[#1A241E]"
                            />
                        </div>
                        <div>
                            <label className="block text-[10px] font-semibold text-[#5C6B61] mb-1 truncate">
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
                                className="w-full px-2 py-2 rounded-xl bg-[#F2EFE9] focus:bg-white border border-[#E6E2D8] focus:border-[#1B4332] outline-none text-center font-mono tracking-widest text-sm text-[#1A241E]"
                            />
                        </div>
                        <div>
                            <label className="block text-[10px] font-semibold text-[#5C6B61] mb-1 truncate">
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
                                className="w-full px-2 py-2 rounded-xl bg-[#F2EFE9] focus:bg-white border border-[#E6E2D8] focus:border-[#1B4332] outline-none text-center font-mono tracking-widest text-sm text-[#1A241E]"
                            />
                        </div>
                    </div>
                    <button
                        type="submit"
                        className="w-full py-2 px-4 rounded-xl bg-[#F2EFE9] hover:bg-[#EAF3ED] border border-[#E6E2D8] hover:border-[#2D6A4F]/30 text-[#1B4332] font-bold text-xs transition-colors flex items-center justify-center gap-1.5"
                    >
                        <Lock className="w-3.5 h-3.5" />
                        <span>{t('updatePinBtn')}</span>
                    </button>
                </form>

                {/* WiFi & Factory Reset */}
                <div className="pt-3 border-t border-[#E6E2D8] space-y-2.5">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <button
                            type="button"
                            onClick={() => setConfirmAction('wifi')}
                            className="py-2 px-3 rounded-xl bg-[#FEF3C7] hover:bg-[#FDE68A]/70 border border-[#D97706]/25 text-[#B45309] font-bold text-xs transition-colors flex items-center justify-center gap-1.5"
                        >
                            <Wifi className="w-3.5 h-3.5 shrink-0" />
                            <span className="truncate">
                                {lang === 'ar' ? 'إعادة ضبط الواي فاي' : 'Reset WiFi'}
                            </span>
                        </button>

                        <button
                            type="button"
                            onClick={() => setConfirmAction('factory')}
                            className="py-2 px-3 rounded-xl bg-[#FFE4E6] hover:bg-[#FECDD3] border border-[#BE123C]/25 text-[#BE123C] font-bold text-xs transition-colors flex items-center justify-center gap-1.5"
                        >
                            <RotateCcw className="w-3.5 h-3.5 shrink-0" />
                            <span className="truncate">
                                {lang === 'ar' ? 'ضبط المصنع' : 'Factory Reset'}
                            </span>
                        </button>
                    </div>

                    {confirmAction && (
                        <div className="p-3.5 rounded-xl bg-[#FFF1F2] border border-[#BE123C]/25 space-y-2.5 animate-kalaa-in">
                            <div className="flex items-start gap-2 text-xs text-[#9F1239] leading-relaxed">
                                <ShieldAlert className="w-4 h-4 text-[#BE123C] shrink-0 mt-0.5" />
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
                            <div className="flex gap-2">
                                <button
                                    type="button"
                                    onClick={confirmAction === 'wifi' ? handleResetWifi : handleFactoryReset}
                                    disabled={isResetting}
                                    className="px-3.5 py-1.5 rounded-lg bg-[#BE123C] hover:bg-[#9F1239] text-white text-xs font-bold disabled:opacity-50"
                                >
                                    {isResetting
                                        ? lang === 'ar' ? 'جاري التنفيذ...' : 'Resetting...'
                                        : lang === 'ar' ? 'نعم، تأكيد' : 'Confirm Reset'}
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setConfirmAction(null)}
                                    disabled={isResetting}
                                    className="px-3.5 py-1.5 rounded-lg bg-white hover:bg-[#F2EFE9] border border-[#E6E2D8] text-[#1A241E] text-xs font-semibold"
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
