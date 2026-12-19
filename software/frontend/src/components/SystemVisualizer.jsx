import React, { useState } from 'react';
import {
    Activity,
    Thermometer,
    Droplets,
    Zap,
    Wind,
    Power,
    Sparkles,
    Calendar,
    MessageCircle,
    ChevronRight,
    CheckCircle2,
    AlertTriangle
} from 'lucide-react';
import { useLanguage } from '../contexts/LanguageContext';
import { isGithubPages } from '../services/api';
import PlantSelector from './PlantSelector';

const REFILL_START_KEY = 'kalaa_refill_start_date';
const REFILL_CYCLE_DAYS = 30;
const KALAA_SUPPORT_WHATSAPP = '966507789789';

function getTodayIsoDate() {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const d = String(now.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
}

function clampPct(val, min, max) {
    if (val === null || val === undefined || Number.isNaN(Number(val))) return 50;
    return Math.max(2, Math.min(98, ((Number(val) - min) / (max - min)) * 100));
}

function computeVpdKpa(airTempC, humidityPct) {
    if (airTempC == null || humidityPct == null) return null;
    const svp = 0.6108 * Math.exp((17.27 * airTempC) / (airTempC + 237.3));
    return Math.max(0, svp * (1 - humidityPct / 100));
}

function ChemistryGaugeCard({
    label,
    value,
    unit,
    target,
    tolerance,
    minScale,
    maxScale,
    accentColor,
    icon: Icon,
    probeOk,
    autoEnabled,
    decimals = 2,
    t
}) {
    const hasVal = value !== null && value !== undefined && !Number.isNaN(Number(value));
    const numVal = hasVal ? Number(value) : null;
    const inRange = hasVal ? Math.abs(numVal - target) <= tolerance : true;

    const windowLeft = clampPct(target - tolerance, minScale, maxScale);
    const windowRight = clampPct(target + tolerance, minScale, maxScale);
    const windowWidth = Math.max(4, windowRight - windowLeft);
    const markerLeft = clampPct(numVal, minScale, maxScale);

    const accentStyles =
        accentColor === 'violet'
            ? {
                iconBg: 'bg-violet-500/15 text-violet-300 border-violet-500/25',
                glow: 'from-violet-500/10',
                markerRing: inRange ? 'bg-emerald-400 shadow-[0_0_14px_rgba(52,211,153,0.95)]' : 'bg-amber-400 shadow-[0_0_14px_rgba(251,191,36,0.95)]'
            }
            : {
                iconBg: 'bg-cyan-500/15 text-cyan-300 border-cyan-500/25',
                glow: 'from-cyan-500/10',
                markerRing: inRange ? 'bg-emerald-400 shadow-[0_0_14px_rgba(52,211,153,0.95)]' : 'bg-amber-400 shadow-[0_0_14px_rgba(251,191,36,0.95)]'
            };

    return (
        <div className="kalaa-card p-5 sm:p-6 relative overflow-hidden group transition-all hover:border-emerald-500/30">
            <div className={`absolute -top-12 -end-12 w-40 h-40 rounded-full bg-gradient-to-br ${accentStyles.glow} to-transparent blur-2xl pointer-events-none`} />

            {/* Top Row */}
            <div className="flex items-center justify-between gap-2 mb-4 relative z-10">
                <div className="flex items-center gap-2.5">
                    <div className={`w-9 h-9 rounded-xl border flex items-center justify-center ${accentStyles.iconBg}`}>
                        <Icon className="w-4 h-4" />
                    </div>
                    <div className="text-start">
                        <h3 className="text-sm font-semibold text-emerald-50 leading-tight">{label}</h3>
                        <div className="flex items-center gap-1.5 mt-0.5">
                            <span
                                className={`w-1.5 h-1.5 rounded-full ${
                                    probeOk === true
                                        ? 'bg-emerald-400'
                                        : probeOk === false
                                            ? 'bg-rose-400'
                                            : 'bg-slate-500'
                                }`}
                            />
                            <span className="text-[11px] text-slate-400">
                                {probeOk === true ? t('probeOk') : probeOk === false ? t('probeCheck') : t('probeNa')}
                            </span>
                        </div>
                    </div>
                </div>

                <span
                    className={`px-2.5 py-1 rounded-full text-[11px] font-semibold border ${
                        autoEnabled
                            ? 'bg-emerald-500/10 text-emerald-300 border-emerald-500/25'
                            : 'bg-white/[0.04] text-slate-400 border-white/[0.08]'
                    }`}
                >
                    {autoEnabled ? t('autopilotOn') : t('autopilotOff')}
                </span>
            </div>

            {/* Big Reading */}
            <div className="flex items-baseline justify-between gap-3 mb-5 relative z-10">
                <div className="flex items-baseline gap-2" dir="ltr">
                    <span className="text-4xl sm:text-5xl font-extrabold tracking-tight text-emerald-50 tabular-nums">
                        {hasVal ? numVal.toFixed(decimals) : '--'}
                    </span>
                    <span className="text-sm font-semibold text-slate-400">{unit}</span>
                </div>

                <div className="text-end">
                    <div className="text-[11px] text-slate-400">{t('targetRaw')}</div>
                    <div className="text-xs font-bold text-emerald-300 tabular-nums" dir="ltr">
                        {target.toFixed(decimals === 2 ? 1 : 1)} ± {tolerance.toFixed(2)}
                    </div>
                </div>
            </div>

            {/* Visual Target Range Bar */}
            <div className="relative z-10 space-y-2" dir="ltr">
                <div className="relative h-2.5 w-full rounded-full bg-[#09110D] border border-white/[0.07] overflow-visible">
                    {/* Optimal Target Window */}
                    <div
                        className="absolute top-0 bottom-0 rounded-full bg-emerald-500/35 border border-emerald-400/50 transition-all duration-500"
                        style={{ left: `${windowLeft}%`, width: `${windowWidth}%` }}
                    />
                    {/* Live Marker Dot */}
                    {hasVal && (
                        <div
                            className={`absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-4 h-4 rounded-full border-2 border-[#060B08] transition-all duration-500 ${accentStyles.markerRing}`}
                            style={{ left: `${markerLeft}%` }}
                        />
                    )}
                </div>

                <div className="flex items-center justify-between text-[10px] font-medium text-slate-500 tabular-nums">
                    <span>{minScale.toFixed(1)}</span>
                    <span className={inRange ? 'text-emerald-400/90' : 'text-amber-400'}>
                        {t('targetWindow')}: {(target - tolerance).toFixed(1)}–{(target + tolerance).toFixed(1)}
                    </span>
                    <span>{maxScale.toFixed(1)}</span>
                </div>
            </div>
        </div>
    );
}

export default function SystemVisualizer({ plant, onSelectPlant, systemData }) {
    const { t, lang } = useLanguage();
    const [showCropPicker, setShowCropPicker] = useState(false);
    const [showCycleEditor, setShowCycleEditor] = useState(false);
    const [cycleStartDate, setCycleStartDate] = useState(() => {
        try {
            const saved = localStorage.getItem(REFILL_START_KEY);
            if (saved && /^\d{4}-\d{2}-\d{2}$/.test(saved)) return saved;
            const today = getTodayIsoDate();
            localStorage.setItem(REFILL_START_KEY, today);
            return today;
        } catch {
            return getTodayIsoDate();
        }
    });

    const handleCycleDateChange = (isoDate) => {
        if (!isoDate) return;
        setCycleStartDate(isoDate);
        try {
            localStorage.setItem(REFILL_START_KEY, isoDate);
        } catch {
            // Ignore storage errors
        }
    };

    const elapsedDays = (() => {
        const startMs = new Date(`${cycleStartDate}T00:00:00`).getTime();
        if (Number.isNaN(startMs)) return 0;
        const diffDays = Math.floor((Date.now() - startMs) / (1000 * 60 * 60 * 24));
        return Math.max(0, Math.min(REFILL_CYCLE_DAYS, diffDays));
    })();
    const daysRemaining = Math.max(0, REFILL_CYCLE_DAYS - elapsedDays);
    const cycleProgressPct = Math.min(100, Math.round((elapsedDays / REFILL_CYCLE_DAYS) * 100));

    // Translated crop metadata
    const activeCropName = t(plant.id) || plant.name;
    const activeCropDesc = t(`${plant.id}Desc`) || plant.description;

    // Live telemetry values
    const phVal = systemData?.ph ?? null;
    const ecVal = systemData?.ec ?? null;
    const waterTemp = systemData?.water_temp ?? systemData?.waterTemp ?? null;
    const airTemp = systemData?.air_temp ?? systemData?.airTemp ?? null;
    const humidity = systemData?.humidity ?? null;
    const vpd = systemData?.vpd ?? computeVpdKpa(airTemp, humidity);
    const waterLevel = systemData?.water_level ?? systemData?.waterLevel ?? null;
    const mainPumpOn = Boolean(systemData?.main_pump);

    const phTarget = systemData?.automation_status?.targets?.ph ?? systemData?.automation_config?.targets?.ph ?? plant.targetPh;
    const ecTarget = systemData?.automation_status?.targets?.ec ?? systemData?.automation_config?.targets?.ec ?? plant.targetEc;
    const phTol = systemData?.automation_status?.tolerances?.ph ?? systemData?.automation_config?.tolerances?.ph ?? 0.2;
    const ecTol = systemData?.automation_status?.tolerances?.ec ?? systemData?.automation_config?.tolerances?.ec ?? 0.15;
    const phAuto = Boolean(systemData?.automation_status?.enabled?.ph ?? systemData?.automation_config?.enabled?.ph);
    const ecAuto = Boolean(systemData?.automation_status?.enabled?.ec ?? systemData?.automation_config?.enabled?.ec);

    const phOk = systemData?.sensor_health?.ph_ok ?? systemData?.ph_ok ?? null;
    const ecOk = systemData?.sensor_health?.ec_ok ?? systemData?.ec_ok ?? null;
    const tempOk = systemData?.sensor_health?.temp_ok ?? systemData?.temp_ok ?? null;

    const phWithin = phVal != null ? Math.abs(phVal - phTarget) <= phTol * 1.5 : true;
    const ecWithin = ecVal != null ? Math.abs(ecVal - ecTarget) <= ecTol * 1.5 : true;
    const waterOk = waterLevel == null ? true : Number(waterLevel) >= 20;
    const isGardenOptimal = phWithin && ecWithin && waterOk && phOk !== false && ecOk !== false;

    const supportMessage =
        lang === 'ar'
            ? `مرحباً فريق كلأ! أرغب في طلب إعادة تعبئة المغذيات أو الحوافظ أو الحصول على دعم (المحصول الحالي: ${activeCropName}).`
            : `Hi Kalaa Harvest Club! I'd like to order nutrient/pod refills or get support (Active crop: ${activeCropName}).`;
    const supportUrl = `https://wa.me/${KALAA_SUPPORT_WHATSAPP}?text=${encodeURIComponent(supportMessage)}`;

    return (
        <div className="space-y-5 sm:space-y-6 animate-kalaa-in">
            {/* HERO GARDEN CARD */}
            <section className="kalaa-card p-5 sm:p-7 relative overflow-hidden">
                <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-emerald-400/50 to-transparent" />
                <div className="absolute -top-24 -end-20 w-72 h-72 rounded-full bg-emerald-500/10 blur-3xl pointer-events-none" />

                <div className="relative z-10 flex flex-col sm:flex-row sm:items-center justify-between gap-5">
                    <div className="flex items-start sm:items-center gap-4 text-start">
                        <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl bg-[#09110D] border border-emerald-500/25 shadow-inner flex items-center justify-center text-4xl sm:text-5xl shrink-0">
                            {plant.image}
                        </div>
                        <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2 mb-1.5">
                                {isGithubPages ? (
                                    <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-amber-500/15 text-amber-300 border border-amber-500/30">
                                        <Sparkles className="w-3 h-3" />
                                        {t('gardenDemoSim')}
                                    </span>
                                ) : isGardenOptimal ? (
                                    <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                                        <CheckCircle2 className="w-3 h-3" />
                                        {t('gardenOptimal')}
                                    </span>
                                ) : (
                                    <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-amber-500/15 text-amber-300 border border-amber-500/30">
                                        <AlertTriangle className="w-3 h-3" />
                                        {t('gardenAttention')}
                                    </span>
                                )}

                                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-white/[0.04] text-slate-300 border border-white/[0.08]">
                                    <span className={`w-1.5 h-1.5 rounded-full ${phAuto || ecAuto ? 'bg-emerald-400 animate-pulse' : 'bg-slate-500'}`} />
                                    {phAuto || ecAuto ? t('autopilotOn') : t('autopilotOff')}
                                </span>
                            </div>

                            <h2 className="text-2xl sm:text-3xl font-extrabold text-emerald-50 tracking-tight">
                                {t('growing')} {activeCropName}
                            </h2>
                            <p className="text-xs sm:text-sm text-slate-400 mt-1 max-w-xl leading-relaxed">
                                {activeCropDesc}
                            </p>
                        </div>
                    </div>

                    <button
                        type="button"
                        onClick={() => setShowCropPicker(true)}
                        className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-white/[0.05] hover:bg-emerald-500/15 border border-white/10 hover:border-emerald-500/35 text-sm font-semibold text-emerald-100 transition-all shrink-0 self-start sm:self-center"
                    >
                        <span>{t('changeCrop')}</span>
                        <ChevronRight className="w-4 h-4 rtl:rotate-180 text-emerald-400" />
                    </button>
                </div>
            </section>

            {/* PRECISION WATER CHEMISTRY GAUGES (pH & EC) */}
            <section className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-5">
                <ChemistryGaugeCard
                    label={t('phLevel')}
                    value={phVal}
                    unit="pH"
                    target={phTarget}
                    tolerance={phTol}
                    minScale={4.0}
                    maxScale={8.0}
                    accentColor="violet"
                    icon={Activity}
                    probeOk={phOk}
                    autoEnabled={phAuto}
                    decimals={2}
                    t={t}
                />
                <ChemistryGaugeCard
                    label={t('plantFoodNutrients')}
                    value={ecVal}
                    unit="mS/cm"
                    target={ecTarget}
                    tolerance={ecTol}
                    minScale={0.0}
                    maxScale={3.5}
                    accentColor="cyan"
                    icon={Zap}
                    probeOk={ecOk}
                    autoEnabled={ecAuto}
                    decimals={2}
                    t={t}
                />
            </section>

            {/* ENVIRONMENT & HARDWARE BENTO GRID (4 COMPACT SLEEK CARDS) */}
            <section className="grid grid-cols-2 lg:grid-cols-4 gap-3.5 sm:gap-4">
                {/* Water Temp */}
                <div className="kalaa-card p-4 sm:p-5 text-start flex flex-col justify-between">
                    <div className="flex items-center justify-between gap-2 mb-3">
                        <span className="text-xs font-semibold text-slate-400 flex items-center gap-1.5">
                            <Thermometer className="w-3.5 h-3.5 text-emerald-400" />
                            {t('waterTempLabel')}
                        </span>
                        <span
                            className={`w-2 h-2 rounded-full ${
                                tempOk === true ? 'bg-emerald-400' : tempOk === false ? 'bg-rose-400' : 'bg-slate-500'
                            }`}
                            title={tempOk === true ? t('probeOk') : t('probeCheck')}
                        />
                    </div>
                    <div className="flex items-baseline gap-1" dir="ltr">
                        <span className="text-2xl sm:text-3xl font-extrabold text-emerald-50 tabular-nums">
                            {waterTemp != null ? Number(waterTemp).toFixed(1) : '--'}
                        </span>
                        <span className="text-xs font-semibold text-slate-400">°C</span>
                    </div>
                    <div className="text-[11px] text-slate-500 mt-2">
                        {t('target')} <span className="text-slate-300 font-medium">{plant.idealTemp}</span>
                    </div>
                </div>

                {/* Air Climate */}
                <div className="kalaa-card p-4 sm:p-5 text-start flex flex-col justify-between">
                    <div className="flex items-center justify-between gap-2 mb-3">
                        <span className="text-xs font-semibold text-slate-400 flex items-center gap-1.5">
                            <Wind className="w-3.5 h-3.5 text-cyan-400" />
                            {t('airClimate')}
                        </span>
                    </div>
                    <div className="flex items-baseline gap-2.5 flex-wrap" dir="ltr">
                        <span className="text-2xl sm:text-3xl font-extrabold text-emerald-50 tabular-nums">
                            {airTemp != null ? `${Number(airTemp).toFixed(1)}°` : '--'}
                        </span>
                        <span className="text-sm font-bold text-cyan-300 tabular-nums">
                            {humidity != null ? `${Math.round(Number(humidity))}%` : '--%'}
                        </span>
                    </div>
                    <div className="text-[11px] text-slate-500 mt-2 tabular-nums" dir="ltr">
                        {t('vpd')}: <span className="text-slate-300 font-medium">{vpd != null ? `${Number(vpd).toFixed(2)} kPa` : '--'}</span>
                    </div>
                </div>

                {/* Water Reservoir */}
                <div className="kalaa-card p-4 sm:p-5 text-start flex flex-col justify-between">
                    <div className="flex items-center justify-between gap-2 mb-3">
                        <span className="text-xs font-semibold text-slate-400 flex items-center gap-1.5">
                            <Droplets className="w-3.5 h-3.5 text-cyan-400" />
                            {t('waterReservoir')}
                        </span>
                        <span
                            className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                                waterOk
                                    ? 'bg-emerald-500/15 text-emerald-300'
                                    : 'bg-rose-500/15 text-rose-300'
                            }`}
                        >
                            {waterOk ? t('resOk') : t('resLow')}
                        </span>
                    </div>
                    <div className="flex items-baseline gap-1 mb-2.5" dir="ltr">
                        <span className="text-2xl sm:text-3xl font-extrabold text-emerald-50 tabular-nums">
                            {waterLevel != null ? Math.round(Number(waterLevel)) : '--'}
                        </span>
                        <span className="text-xs font-semibold text-slate-400">%</span>
                    </div>
                    <div className="w-full h-1.5 rounded-full bg-[#09110D] border border-white/[0.06] overflow-hidden">
                        <div
                            className={`h-full rounded-full transition-all duration-700 ${
                                waterOk ? 'bg-gradient-to-r from-cyan-500 to-emerald-400' : 'bg-rose-500'
                            }`}
                            style={{ width: `${waterLevel != null ? Math.max(4, Math.min(100, Number(waterLevel))) : 0}%` }}
                        />
                    </div>
                </div>

                {/* Main Circulation Pump */}
                <div className="kalaa-card p-4 sm:p-5 text-start flex flex-col justify-between">
                    <div className="flex items-center justify-between gap-2 mb-3">
                        <span className="text-xs font-semibold text-slate-400 flex items-center gap-1.5">
                            <Power className={`w-3.5 h-3.5 ${mainPumpOn ? 'text-emerald-400' : 'text-slate-500'}`} />
                            {t('mainPump')}
                        </span>
                    </div>
                    <div className="flex items-center gap-2.5 my-1">
                        <span
                            className={`w-3 h-3 rounded-full shrink-0 ${
                                mainPumpOn
                                    ? 'bg-emerald-400 shadow-[0_0_12px_rgba(52,211,153,0.9)] animate-pulse'
                                    : 'bg-slate-600'
                            }`}
                        />
                        <span className={`text-lg sm:text-xl font-extrabold ${mainPumpOn ? 'text-emerald-300' : 'text-slate-400'}`}>
                            {mainPumpOn ? t('pumpRunning') : t('pumpStandby')}
                        </span>
                    </div>
                    <div className="text-[11px] text-slate-500 mt-2">
                        {t('autonomousControl')}
                    </div>
                </div>
            </section>

            {/* KALAA HARVEST CLUB — REFILLS & SUPPORT CARD */}
            <section className="rounded-2xl bg-gradient-to-br from-[#0E2017] via-[#0B1711] to-[#09110D] border border-emerald-500/25 p-5 sm:p-6 shadow-xl relative overflow-hidden">
                <div className="absolute -bottom-16 -start-16 w-48 h-48 rounded-full bg-emerald-500/10 blur-3xl pointer-events-none" />

                <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-5">
                    <div className="flex-1 space-y-3 text-start">
                        <div className="flex items-center justify-between md:justify-start gap-3">
                            <div className="flex items-center gap-2.5">
                                <div className="w-9 h-9 rounded-xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center text-emerald-400 shrink-0">
                                    <Sparkles className="w-4 h-4" />
                                </div>
                                <div>
                                    <h3 className="text-sm sm:text-base font-bold text-emerald-50 leading-tight">
                                        {t('harvestClubTitle')}
                                    </h3>
                                    <p className="text-xs text-emerald-300/75">
                                        {t('harvestClubSubtitle')}
                                    </p>
                                </div>
                            </div>

                            <button
                                type="button"
                                onClick={() => setShowCycleEditor((v) => !v)}
                                className="p-2 rounded-xl bg-white/[0.04] hover:bg-white/[0.09] text-slate-400 hover:text-emerald-300 transition-colors"
                                title={t('setCycleStart')}
                            >
                                <Calendar className="w-4 h-4" />
                            </button>
                        </div>

                        <div className="max-w-md space-y-1.5">
                            <div className="flex items-baseline justify-between text-xs">
                                <span className={`font-semibold ${daysRemaining <= 3 ? 'text-amber-300' : 'text-emerald-100'}`}>
                                    {daysRemaining === 0
                                        ? t('refillDueNow')
                                        : `${daysRemaining} ${t('daysUntilRefill')}`}
                                </span>
                                <span className="text-[11px] text-slate-400 tabular-nums">
                                    {t('dayOfCycle')} {elapsedDays}/{REFILL_CYCLE_DAYS}
                                </span>
                            </div>
                            <div className="w-full h-1.5 rounded-full bg-[#060B08] border border-white/[0.06] overflow-hidden">
                                <div
                                    className={`h-full rounded-full transition-all duration-500 ${
                                        daysRemaining <= 3 ? 'bg-amber-400' : 'bg-gradient-to-r from-emerald-500 to-emerald-300'
                                    }`}
                                    style={{ width: `${cycleProgressPct}%` }}
                                />
                            </div>
                        </div>

                        {showCycleEditor && (
                            <div className="max-w-md p-3 rounded-xl bg-[#060B08]/80 border border-white/[0.08] flex flex-wrap items-center gap-2.5">
                                <label className="text-[11px] text-slate-400 w-full">{t('setCycleStart')}</label>
                                <input
                                    type="date"
                                    value={cycleStartDate}
                                    max={getTodayIsoDate()}
                                    onChange={(e) => handleCycleDateChange(e.target.value)}
                                    className="flex-1 min-w-[140px] px-3 py-1.5 rounded-lg bg-[#0D1712] border border-white/10 text-xs text-emerald-50 focus:border-emerald-500 outline-none"
                                />
                                <button
                                    type="button"
                                    onClick={() => handleCycleDateChange(getTodayIsoDate())}
                                    className="px-3 py-1.5 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/30 text-xs font-semibold text-emerald-300 transition-colors"
                                >
                                    {t('resetCycleBtn')}
                                </button>
                            </div>
                        )}
                    </div>

                    <a
                        href={supportUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center justify-center gap-2.5 px-5 py-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-[#060B08] font-bold text-sm transition-all shadow-lg shadow-emerald-950/60 shrink-0"
                    >
                        <MessageCircle className="w-4 h-4" />
                        <span>{t('orderRefillCta')}</span>
                    </a>
                </div>
            </section>

            {/* CROP PICKER MODAL */}
            <PlantSelector
                isOpen={showCropPicker}
                activeCropId={plant.id}
                onSelectPlant={onSelectPlant}
                onClose={() => setShowCropPicker(false)}
            />
        </div>
    );
}
