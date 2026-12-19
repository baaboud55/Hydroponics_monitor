import React, { useState, useEffect } from 'react';
import { Droplet, Zap, Save, AlertCircle, Wifi, RotateCcw, RefreshCw, Lock } from 'lucide-react';
import { api, normalizeConfig } from '../services/api';
import { useLanguage } from '../contexts/LanguageContext';
import { getStoredAdminPin, setStoredAdminPin } from './AdminPinModal';

export default function ParameterConfig({ systemData, onLaunchWizard }) {
    const { t, lang } = useLanguage();
    const [config, setConfig] = useState({
        ph: { target: 6.0, tolerance: 0.2, enabled: false, min_value: 4.0, max_value: 8.0 },
        ec: { target: 1.5, tolerance: 0.1, enabled: false, min_value: 0.5, max_value: 3.0 },
        do: { target: 8.0, tolerance: 1.0, enabled: false, min_value: 4.0, max_value: 12.0 }
    });

    const [isSaving, setIsSaving] = useState(false);
    const [message, setMessage] = useState(null);
    const [confirmAction, setConfirmAction] = useState(null); // 'wifi' | 'factory' | null
    const [isResetting, setIsResetting] = useState(false);

    // Admin PIN change form state
    const [currentPinInput, setCurrentPinInput] = useState('');
    const [newPinInput, setNewPinInput] = useState('');
    const [confirmPinInput, setConfirmPinInput] = useState('');
    const [pinFeedback, setPinFeedback] = useState(null);

    // Load configuration from backend on mount
    useEffect(() => {
        loadConfig();
    }, []);

    const loadConfig = async () => {
        try {
            const data = await api.getConfig();
            const normalized = normalizeConfig(data);

            setConfig(prev => ({
                ph: { ...prev.ph, ...normalized.ph },
                ec: { ...prev.ec, ...normalized.ec },
                do: { ...prev.do, ...normalized.do }
            }));
        } catch (error) {
            console.error('Failed to load config:', error);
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

    // Live sensor readings come from the shared WebSocket prop
    const currentValues = {
        ph: systemData?.ph ?? 0,
        ec: systemData?.ec ?? 0,
        do: systemData?.do ?? 0,
    };

    const handleUpdateParameter = (parameter, field, value) => {
        setConfig(prev => ({
            ...prev,
            [parameter]: { ...prev[parameter], [field]: value }
        }));
    };

    const handleSave = async () => {
        setIsSaving(true);
        setMessage(null);
        try {
            await api.updateParameter('ph', config.ph);
            await api.updateParameter('ec', config.ec);
            await api.updateParameter('do', config.do);
            setMessage({ type: 'success', text: t('configSaved') });
        } catch (error) {
            setMessage({ type: 'error', text: t('configFailed') });
        } finally {
            setIsSaving(false);
            setTimeout(() => setMessage(null), 4000);
        }
    };

    const handleToggleAutomation = async (parameter) => {
        const newEnabled = !config[parameter].enabled;
        try {
            await api.toggleAutomation(parameter, newEnabled);
            setConfig(prev => ({
                ...prev,
                [parameter]: { ...prev[parameter], enabled: newEnabled }
            }));
        } catch (error) {
            console.error('Failed to toggle automation:', error);
        }
    };

    const handleResetWifi = async () => {
        setIsResetting(true);
        try {
            await api.resetWifi();
            setMessage({
                type: 'success',
                text: lang === 'ar'
                    ? 'تم مسح شبكة الواي فاي! اتصل الآن بشبكة HydroMisc-Setup (كلمة المرور: password) لاختيار شبكة جديدة.'
                    : 'WiFi cleared! Connect your phone/PC to the "HydroMisc-Setup" WiFi hotspot (password: "password") to select a new WiFi network.'
            });
            setConfirmAction(null);
        } catch (error) {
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
                text: lang === 'ar'
                    ? 'تمت استعادة ضبط المصنع بالكامل! اتصل بشبكة HydroMisc-Setup (كلمة المرور: password) للبدء من جديد.'
                    : 'Full Factory Reset complete! Connect to the "HydroMisc-Setup" WiFi hotspot (password: "password") to set up your device from scratch.'
            });
            setConfirmAction(null);
        } catch (error) {
            setMessage({
                type: 'error',
                text: lang === 'ar' ? 'فشل استعادة ضبط المصنع' : 'Failed to perform factory reset'
            });
        } finally {
            setIsResetting(false);
        }
    };

    const ParameterControl = ({ parameter, icon: Icon, label, unit, color }) => {
        const cfg = config[parameter];
        const current = currentValues[parameter];
        const error = Math.abs(current - cfg.target);
        const withinTolerance = error <= cfg.tolerance;

        return (
            <div className="bg-white rounded-xl p-6 shadow-sm border border-gray-100">
                {/* Header */}
                <div className="flex items-center justify-between mb-4">
                    <div className="flex items-center gap-3">
                        <div className={`p-2 rounded-lg bg-${color}-100`}>
                            <Icon className={`w-5 h-5 text-${color}-600`} />
                        </div>
                        <div>
                            <h3 className="font-semibold text-gray-900">{label}</h3>
                            <p className="text-sm text-gray-500">{t('autonomousControlAdmin')}</p>
                        </div>
                    </div>

                    {/* Automation Toggle */}
                    <button
                        onClick={() => handleToggleAutomation(parameter)}
                        className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${cfg.enabled ? 'bg-green-600' : 'bg-gray-200'
                            }`}
                    >
                        <span className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${cfg.enabled ? 'translate-x-6' : 'translate-x-1'
                            }`} />
                    </button>
                </div>

                {/* Current vs Target */}
                <div className="mb-4 p-3 bg-gray-50 rounded-lg">
                    <div className="flex justify-between items-center">
                        <div className="text-start">
                            <span className="text-xs text-gray-500">{t('current')}</span>
                            <p className={`text-2xl font-bold ${withinTolerance ? 'text-green-600' : 'text-orange-600'}`}>
                                {current.toFixed(1)} {unit}
                            </p>
                        </div>
                        <div className="text-end">
                            <span className="text-xs text-gray-500">{t('targetRaw')}</span>
                            <p className="text-2xl font-bold text-gray-900">
                                {cfg.target.toFixed(1)} {unit}
                            </p>
                        </div>
                    </div>
                    {!withinTolerance && cfg.enabled && (
                        <div className="mt-2 flex items-center gap-1 text-xs text-orange-600">
                            <AlertCircle className="w-3 h-3" />
                            <span>{t('outsideTolerance')}</span>
                        </div>
                    )}
                </div>

                {/* Target Value Input */}
                <div className="mb-4 text-start">
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                        {t('targetValue')}
                    </label>
                    <div className="flex items-center gap-2">
                        <button
                            onClick={() => handleUpdateParameter(parameter, 'target', Math.max(cfg.min_value, parseFloat((cfg.target - 0.1).toFixed(2))))}
                            className="px-3 py-2 bg-gray-100 rounded-lg hover:bg-gray-200 font-bold"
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
                            className="flex-1 px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent text-center font-semibold"
                        />
                        <button
                            onClick={() => handleUpdateParameter(parameter, 'target', Math.min(cfg.max_value, parseFloat((cfg.target + 0.1).toFixed(2))))}
                            className="px-3 py-2 bg-gray-100 rounded-lg hover:bg-gray-200 font-bold"
                        >
                            +
                        </button>
                    </div>
                </div>

                {/* Tolerance Slider */}
                <div className="text-start">
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                        {t('tolerance')}: ±{cfg.tolerance.toFixed(2)} {unit}
                    </label>
                    <input
                        type="range"
                        value={cfg.tolerance}
                        onChange={(e) => handleUpdateParameter(parameter, 'tolerance', parseFloat(e.target.value))}
                        min="0.05"
                        max="0.5"
                        step="0.05"
                        className="w-full h-2 bg-gray-200 rounded-lg appearance-none cursor-pointer rtl:[direction:rtl]"
                    />
                    <div className="flex justify-between text-xs text-gray-500 mt-1">
                        <span>{t('tight')} (0.05)</span>
                        <span>{t('loose')} (0.5)</span>
                    </div>
                </div>
            </div>
        );
    };

    return (
        <div className="p-4 max-w-2xl mx-auto text-start">
            {/* Header */}
            <div className="mb-6">
                <h1 className="text-2xl font-bold text-gray-900">{t('paramConfig')}</h1>
                <p className="text-sm text-gray-600 mt-1">
                    {t('paramConfigDesc')}
                </p>
            </div>

            {/* Message Display */}
            {message && (
                <div className={`mb-4 p-4 rounded-lg ${message.type === 'success'
                    ? 'bg-green-50 text-green-800 border border-green-200'
                    : 'bg-red-50 text-red-800 border border-red-200'
                    }`}>
                    {message.text}
                </div>
            )}

            {/* Parameter Controls */}
            <div className="space-y-4 mb-6">
                <ParameterControl
                    parameter="ph"
                    icon={Droplet}
                    label={t('phLevel')}
                    unit="pH"
                    color="blue"
                />
                <ParameterControl
                    parameter="ec"
                    icon={Zap}
                    label={t('plantFoodNutrients')}
                    unit="mS/cm"
                    color="purple"
                />
                <ParameterControl
                    parameter="do"
                    icon={Droplet}
                    label={t('dissolvedO2')}
                    unit="mg/L"
                    color="sky"
                />
            </div>

            {/* Save Button */}
            <button
                onClick={handleSave}
                disabled={isSaving}
                className="w-full py-3 px-4 bg-blue-600 text-white rounded-lg font-medium shadow-sm hover:bg-blue-700 active:scale-95 transition-all flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
            >
                <Save className="w-5 h-5" />
                {isSaving ? t('saving') : t('saveConfig')}
            </button>

            {/* Info Box */}
            <div className="mt-6 p-4 bg-blue-50 rounded-lg border border-blue-200">
                <h4 className="font-semibold text-blue-900 mb-2">{t('howItWorks')}</h4>
                <ul className="text-sm text-blue-800 space-y-1">
                    <li>• {t('howItWorks1')}</li>
                    <li>• {t('howItWorks2')}</li>
                    <li>• {t('howItWorks3')}</li>
                    <li>• {t('howItWorks4')}</li>
                </ul>
            </div>

            {/* Admin PIN Security Section */}
            <div className="mt-8 bg-white rounded-xl p-6 shadow-sm border border-gray-200">
                <div className="flex items-center gap-2.5 mb-1">
                    <Lock className="w-5 h-5 text-emerald-600" />
                    <h3 className="font-semibold text-gray-900 text-lg">
                        {t('pinSecurityTitle')}
                    </h3>
                </div>
                <p className="text-sm text-gray-500 mb-4">
                    {t('pinSecurityDesc')}
                </p>

                {pinFeedback && (
                    <div className={`mb-4 p-3 rounded-lg text-sm font-medium ${
                        pinFeedback.type === 'success'
                            ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                            : 'bg-red-50 text-red-800 border border-red-200'
                    }`}>
                        {pinFeedback.text}
                    </div>
                )}

                <form onSubmit={handleChangeAdminPin} className="space-y-3">
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <div>
                            <label className="block text-xs font-medium text-gray-600 mb-1">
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
                                className="w-full px-3 py-2 border border-gray-300 rounded-lg text-center font-mono tracking-widest focus:ring-2 focus:ring-emerald-500 focus:border-transparent"
                            />
                        </div>
                        <div>
                            <label className="block text-xs font-medium text-gray-600 mb-1">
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
                                className="w-full px-3 py-2 border border-gray-300 rounded-lg text-center font-mono tracking-widest focus:ring-2 focus:ring-emerald-500 focus:border-transparent"
                            />
                        </div>
                        <div>
                            <label className="block text-xs font-medium text-gray-600 mb-1">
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
                                className="w-full px-3 py-2 border border-gray-300 rounded-lg text-center font-mono tracking-widest focus:ring-2 focus:ring-emerald-500 focus:border-transparent"
                            />
                        </div>
                    </div>
                    <button
                        type="submit"
                        className="w-full py-2.5 px-4 bg-emerald-600 text-white rounded-lg font-medium text-sm hover:bg-emerald-700 active:scale-95 transition-all flex items-center justify-center gap-2"
                    >
                        <Lock className="w-4 h-4" />
                        {t('updatePinBtn')}
                    </button>
                </form>
            </div>

            {/* Device Reset & Setup Wizard Section */}
            <div className="mt-8 bg-white rounded-xl p-6 shadow-sm border border-red-100">
                <h3 className="font-semibold text-gray-900 text-lg mb-1">
                    {lang === 'ar' ? 'إعداد الجهاز والواي فاي واستعادة ضبط المصنع' : 'Setup Wizard, WiFi & Factory Reset'}
                </h3>
                <p className="text-sm text-gray-500 mb-4">
                    {lang === 'ar'
                        ? 'يمكنك إعادة تشغيل معالج الإعداد الأولي، أو تغيير شبكة الواي فاي، أو مسح جميع الإعدادات.'
                        : 'Return to the initial Setup Wizard, switch to a new WiFi network, or reset all device settings to factory defaults.'}
                </p>

                <div className="space-y-3">
                    {onLaunchWizard && (
                        <button
                            onClick={onLaunchWizard}
                            className="w-full py-3 px-4 bg-emerald-50 text-emerald-700 border border-emerald-200 rounded-lg font-medium hover:bg-emerald-100 active:scale-95 transition-all flex items-center justify-center gap-2"
                        >
                            <RefreshCw className="w-4 h-4" />
                            {lang === 'ar' ? 'إعادة تشغيل معالج اختيار النبات والمعايرة (مع بقاء الواي فاي)' : 'Launch Initial Setup Wizard (Keep Current WiFi)'}
                        </button>
                    )}

                    <button
                        onClick={() => setConfirmAction('wifi')}
                        className="w-full py-3 px-4 bg-amber-50 text-amber-800 border border-amber-200 rounded-lg font-medium hover:bg-amber-100 active:scale-95 transition-all flex items-center justify-center gap-2"
                    >
                        <Wifi className="w-4 h-4" />
                        {lang === 'ar' ? 'تغيير شبكة الواي فاي (تشغيل نقطة اتصال HydroMisc-Setup)' : 'Change WiFi Network (Start "HydroMisc-Setup" Hotspot)'}
                    </button>

                    <button
                        onClick={() => setConfirmAction('factory')}
                        className="w-full py-3 px-4 bg-red-50 text-red-700 border border-red-200 rounded-lg font-medium hover:bg-red-100 active:scale-95 transition-all flex items-center justify-center gap-2"
                    >
                        <RotateCcw className="w-4 h-4" />
                        {lang === 'ar' ? 'إعادة ضبط المصنع بالكامل (مسح الواي فاي وجميع الإعدادات)' : 'Full Factory Reset (Wipe WiFi, Calibrations & Settings)'}
                    </button>
                </div>

                {confirmAction && (
                    <div className="mt-4 p-4 rounded-lg bg-red-50 border border-red-200">
                        <p className="text-sm font-semibold text-red-900 mb-2">
                            {confirmAction === 'wifi'
                                ? (lang === 'ar'
                                    ? 'هل أنت متأكد؟ سيتم فصل الواي فاي الحالي وإعادة تشغيل اللوحة على نقطة اتصال HydroMisc-Setup (كلمة المرور: password).'
                                    : 'Are you sure? The board will disconnect from the current WiFi and reboot into the "HydroMisc-Setup" hotspot (password: "password").')
                                : (lang === 'ar'
                                    ? 'تحذير: سيتم مسح جميع معايرة الحساسات والأهداف وشبكة الواي فاي وإعادة الجهاز لحالة المصنع!'
                                    : 'Warning: This will erase all sensor calibrations, PID targets, and WiFi credentials, and reboot into the initial "HydroMisc-Setup" hotspot!')}
                        </p>
                        <div className="flex gap-3 mt-3">
                            <button
                                onClick={confirmAction === 'wifi' ? handleResetWifi : handleFactoryReset}
                                disabled={isResetting}
                                className="px-4 py-2 bg-red-600 text-white text-sm font-semibold rounded-lg hover:bg-red-700 disabled:opacity-50"
                            >
                                {isResetting
                                    ? (lang === 'ar' ? 'جاري التنفيذ...' : 'Resetting...')
                                    : (lang === 'ar' ? 'نعم، تأكيد' : 'Yes, Confirm Reset')}
                            </button>
                            <button
                                onClick={() => setConfirmAction(null)}
                                disabled={isResetting}
                                className="px-4 py-2 bg-white text-gray-700 text-sm font-medium border border-gray-300 rounded-lg hover:bg-gray-50"
                            >
                                {lang === 'ar' ? 'إلغاء' : 'Cancel'}
                            </button>
                        </div>
                    </div>
                )}
            </div>
        </div>
    );
}
