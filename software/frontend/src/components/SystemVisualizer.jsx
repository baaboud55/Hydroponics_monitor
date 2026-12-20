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
                iconBg: 'bg-violet-50 text-[#6D28D9] border-violet-200/80',
                markerBg: inRange ? 'bg-[#1B4332]' : 'bg-[#B45309]'
            }
            : {
                iconBg: 'bg-cyan-50 text-[#0E7490] border-cyan-200/80',
                markerBg: inRange ? 'bg-[#1B4332]' : 'bg-[#B45309]'
            };

    return (
        <div className="kalaa-card p-4 sm:p-5 flex flex-col justify-between gap-4 transition-colors hover:border-[#D5CFC2]">
            {/* Top Row */}
            <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                    <div className={`w-8 h-8 rounded-xl border flex items-center justify-center shrink-0 ${accentStyles.iconBg}`}>
                        <Icon className="w-4 h-4" />
                    </div>
                    <div className="text-start min-w-0">
                        <h3 className="text-sm font-bold text-[#1A241E] leading-tight truncate">{label}</h3>
                        <div className="flex items-center gap-1.5 mt-0.5">
                            <span
                                className={`w-1.5 h-1.5 rounded-full ${
                                    probeOk === true
                                        ? 'bg-[#15803D]'
                                        : probeOk === false
                                            ? 'bg-[#BE123C]'
                                            : 'bg-[#A8B0AA]'
                                }`}
                            />
                            <span className="text-[11px] font-medium text-[#5C6B61]">
                                {probeOk === true ? t('probeOk') : probeOk === false ? t('probeCheck') : t('probeNa')}
                            </span>
                        </div>
                    </div>
                </div>

                <span
                    className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold border shrink-0 ${
                        autoEnabled
                            ? 'bg-[#EAF3ED] text-[#15803D] border-[#2D6A4F]/20'
                            : 'bg-[#F2EFE9] text-[#5C6B61] border-[#E6E2D8]'
                    }`}
                >
                    {autoEnabled ? t('autopilotOn') : t('autopilotOff')}
                </span>
            </div>

            {/* Live Reading + Target */}
            <div className="flex items-baseline justify-between gap-3">
                <div className="flex items-baseline gap-1.5" dir="ltr">
                    <span className="text-3xl sm:text-4xl font-bold tracking-tight text-[#1A241E] tabular-nums">
                        {hasVal ? numVal.toFixed(decimals) : '--'}
                    </span>
                    <span className="text-xs font-semibold text-[#5C6B61]">{unit}</span>
                </div>

                <div className="text-end">
                    <div className="text-[10px] font-medium uppercase tracking-wider text-[#5C6B61]">{t('targetRaw')}</div>
                    <div className="text-xs font-bold text-[#1B4332] tabular-nums" dir="ltr">
                        {target.toFixed(1)} ± {tolerance.toFixed(2)}
                    </div>
                </div>
            </div>

            {/* Visual Target Range Bar */}
            <div className="space-y-1.5" dir="ltr">
                <div className="relative h-2.5 w-full rounded-full bg-[#ECEAE4] border border-[#E2DDD2] overflow-visible">
                    {/* Optimal Target Window */}
                    <div
                        className="absolute top-0 bottom-0 rounded-full bg-[#2D6A4F]/25 border border-[#2D6A4F]/50 transition-all duration-500"
                        style={{ left: `${windowLeft}%`, width: `${windowWidth}%` }}
                    />
                    {/* Live Marker Pin */}
                    {hasVal && (
                        <div
                            className={`absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-4 h-4 rounded-full border-2 border-white shadow-md transition-all duration-500 ${accentStyles.markerBg}`}
                            style={{ left: `${markerLeft}%` }}
                        />
                    )}
                </div>

                <div className="flex items-center justify-between text-[10px] font-medium text-[#5C6B61] tabular-nums">
                    <span>{minScale.toFixed(1)}</span>
                    <span className={inRange ? 'text-[#15803D] font-semibold' : 'text-[#B45309] font-semibold'}>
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

    // Cartridge / Bottle levels (Nutrient A, Nutrient B, pH Down)
    const rawBottles = Array.isArray(systemData?.bottles) ? systemData.bottles : [];
    const cartridgeSpecs = [
        { idx: 0, label: t('nutrientA'), barColor: 'bg-[#1B4332]', dotColor: 'bg-[#1B4332]' },
        { idx: 1, label: t('nutrientB'), barColor: 'bg-[#0E7490]', dotColor: 'bg-[#0E7490]' },
        { idx: 2, label: t('phDownShort'), barColor: 'bg-[#B86B35]', dotColor: 'bg-[#B86B35]' }
    ];
    const cartridges = cartridgeSpecs.map((spec) => {
        const b = rawBottles.find((item) => item?.pump_index === spec.idx) || rawBottles[spec.idx] || {};
        const capacityMl = Number(b.capacity_ml) > 0 ? Number(b.capacity_ml) : 250;
        const remainingMl = b.remaining_ml != null && !Number.isNaN(Number(b.remaining_ml))
            ? Math.max(0, Number(b.remaining_ml))
            : capacityMl;
        const pct = b.pct != null && !Number.isNaN(Number(b.pct))
            ? Math.max(0, Math.min(100, Math.round(Number(b.pct))))
            : Math.max(0, Math.min(100, Math.round((remainingMl / capacityMl) * 100)));
        const isLow = Boolean(b.low) || pct < 15;
        return {
            ...spec,
            capacityMl,
            remainingMl,
            pct,
            isLow
        };
    });
    const lowCartridges = cartridges.filter((c) => c.isLow);
    const hasLowCartridge = lowCartridges.length > 0;

    const lowListText = lowCartridges.map((c) => `${c.label} (${c.pct}%)`).join(', ');
    const supportMessage = hasLowCartridge
        ? lang === 'ar'
            ? `مرحباً فريق كلأ! لدي عبوة منخفضة (${lowListText}) وأرغب في طلب إعادة تعبئة المغذيات (المحصول الحالي: ${activeCropName}).`
            : `Hi Kalaa Harvest Club! My cartridge is running low (${lowListText}) and I'd like to order a refill (Active crop: ${activeCropName}).`
        : lang === 'ar'
            ? `مرحباً فريق كلأ! أرغب في طلب إعادة تعبئة المغذيات أو الحوافظ أو الحصول على دعم (المحصول الحالي: ${activeCropName}).`
            : `Hi Kalaa Harvest Club! I'd like to order nutrient/pod refills or get support (Active crop: ${activeCropName}).`;
    const supportUrl = `https://wa.me/${KALAA_SUPPORT_WHATSAPP}?text=${encodeURIComponent(supportMessage)}`;

    return (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start animate-kalaa-in">
            {/* LEFT COLUMN: ACTIVE CROP + HARVEST CLUB */}
            <div className="lg:col-span-4 flex flex-col gap-4">
                {/* Compact Active Crop & Garden Health Card */}
                <section className="kalaa-card p-4 sm:p-5 flex flex-col gap-4 text-start">
                    <div className="flex flex-wrap items-center gap-1.5">
                        {isGithubPages ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-[#FEF3C7] text-[#B45309] border border-[#D97706]/25">
                                <Sparkles className="w-3 h-3" />
                                {t('gardenDemoSim')}
                            </span>
                        ) : isGardenOptimal ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-[#EAF3ED] text-[#15803D] border border-[#2D6A4F]/20">
                                <CheckCircle2 className="w-3 h-3" />
                                {t('gardenOptimal')}
                            </span>
                        ) : (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-[#FEF3C7] text-[#B45309] border border-[#D97706]/25">
                                <AlertTriangle className="w-3 h-3" />
                                {t('gardenAttention')}
                            </span>
                        )}

                        <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-[#F2EFE9] text-[#5C6B61] border border-[#E6E2D8]">
                            <span className={`w-1.5 h-1.5 rounded-full ${phAuto || ecAuto ? 'bg-[#15803D] animate-pulse' : 'bg-[#A8B0AA]'}`} />
                            {phAuto || ecAuto ? t('autopilotOn') : t('autopilotOff')}
                        </span>
                    </div>

                    <div className="flex items-center gap-3.5">
                        <div className="w-14 h-14 rounded-2xl bg-[#FEF6EE] border border-[#EADBC8] flex items-center justify-center text-3xl shrink-0">
                            {plant.image}
                        </div>
                        <div className="min-w-0">
                            <h2 className="text-xl font-extrabold text-[#1A241E] tracking-tight leading-snug">
                                {t('growing')} {activeCropName}
                            </h2>
                            <p className="text-xs text-[#5C6B61] mt-0.5 leading-relaxed line-clamp-2">
                                {activeCropDesc}
                            </p>
                        </div>
                    </div>

                    <button
                        type="button"
                        onClick={() => setShowCropPicker(true)}
                        className="w-full inline-flex items-center justify-between px-3.5 py-2.5 rounded-xl bg-[#F2EFE9] hover:bg-[#EAF3ED] border border-[#E6E2D8] hover:border-[#2D6A4F]/30 text-xs font-bold text-[#1B4332] transition-colors"
                    >
                        <span>{t('changeCrop')}</span>
                        <ChevronRight className="w-4 h-4 rtl:rotate-180 text-[#2D6A4F]" />
                    </button>
                </section>

                {/* Kalaa Harvest Club — Refills & Support Card */}
                <section className="rounded-2xl bg-gradient-to-br from-[#FEF6EE] via-[#FDFBF7] to-white border border-[#E8DAC8] p-4 sm:p-5 shadow-[0_2px_12px_-4px_rgba(26,36,30,0.06)] flex flex-col gap-3.5 text-start">
                    <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2.5 min-w-0">
                            <div className="w-8 h-8 rounded-xl bg-[#B86B35]/12 border border-[#B86B35]/25 flex items-center justify-center text-[#B86B35] shrink-0">
                                <Sparkles className="w-4 h-4" />
                            </div>
                            <div className="min-w-0">
                                <h3 className="text-sm font-bold text-[#1A241E] leading-tight truncate">
                                    {t('harvestClubTitle')}
                                </h3>
                                <p className="text-[11px] text-[#5C6B61] truncate">
                                    {t('harvestClubSubtitle')}
                                </p>
                            </div>
                        </div>

                        <button
                            type="button"
                            onClick={() => setShowCycleEditor((v) => !v)}
                            className="p-2 rounded-xl bg-white hover:bg-[#F2EFE9] border border-[#E6E2D8] text-[#5C6B61] hover:text-[#1B4332] transition-colors shrink-0"
                            title={t('setCycleStart')}
                        >
                            <Calendar className="w-3.5 h-3.5" />
                        </button>
                    </div>

                    <div className="space-y-1.5">
                        <div className="flex items-baseline justify-between text-xs gap-2">
                            <span className={`font-semibold ${daysRemaining <= 3 ? 'text-[#B45309]' : 'text-[#1A241E]'}`}>
                                {daysRemaining === 0
                                    ? t('refillDueNow')
                                    : `${daysRemaining} ${t('daysUntilRefill')}`}
                            </span>
                            <span className="text-[11px] text-[#5C6B61] tabular-nums shrink-0">
                                {t('dayOfCycle')} {elapsedDays}/{REFILL_CYCLE_DAYS}
                            </span>
                        </div>
                        <div className="w-full h-2 rounded-full bg-[#ECEAE4] overflow-hidden">
                            <div
                                className={`h-full rounded-full transition-all duration-500 ${
                                    daysRemaining <= 3 ? 'bg-[#B45309]' : 'bg-[#2D6A4F]'
                                }`}
                                style={{ width: `${Math.max(4, cycleProgressPct)}%` }}
                            />
                        </div>
                    </div>

                    {showCycleEditor && (
                        <div className="p-3 rounded-xl bg-white border border-[#E6E2D8] flex flex-wrap items-center gap-2">
                            <label className="text-[11px] font-medium text-[#5C6B61] w-full">{t('setCycleStart')}</label>
                            <input
                                type="date"
                                value={cycleStartDate}
                                max={getTodayIsoDate()}
                                onChange={(e) => handleCycleDateChange(e.target.value)}
                                className="flex-1 min-w-[130px] px-2.5 py-1.5 rounded-lg bg-[#F6F4EF] border border-[#E6E2D8] text-xs text-[#1A241E] focus:border-[#1B4332] outline-none"
                            />
                            <button
                                type="button"
                                onClick={() => handleCycleDateChange(getTodayIsoDate())}
                                className="px-2.5 py-1.5 rounded-lg bg-[#EAF3ED] hover:bg-[#DCECE1] border border-[#2D6A4F]/20 text-xs font-semibold text-[#1B4332] transition-colors"
                            >
                                {t('resetCycleBtn')}
                            </button>
                        </div>
                    )}

                    {/* Live Cartridge Fuel Bars */}
                    <div className="pt-2.5 border-t border-[#ECE4D6] space-y-2.5">
                        <div className="flex items-center justify-between gap-2">
                            <span className="text-[11px] font-bold uppercase tracking-wider text-[#5C6B61]">
                                {t('cartridgeLevels')}
                            </span>
                            {hasLowCartridge && (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#FFE4E6] text-[#BE123C] border border-[#BE123C]/25 animate-pulse">
                                    <AlertTriangle className="w-3 h-3 shrink-0" />
                                    <span>{t('lowCartridge')}</span>
                                </span>
                            )}
                        </div>

                        <div className="space-y-2">
                            {cartridges.map((c) => (
                                <div key={c.idx} className="space-y-1">
                                    <div className="flex items-center justify-between gap-2 text-[11px]">
                                        <div className="flex items-center gap-1.5 min-w-0">
                                            <span
                                                className={`w-2 h-2 rounded-full shrink-0 ${
                                                    c.isLow ? 'bg-[#BE123C] animate-pulse' : c.dotColor
                                                }`}
                                            />
                                            <span className="font-semibold text-[#1A241E] truncate">
                                                {c.label}
                                            </span>
                                            {c.isLow && (
                                                <span className="px-1.5 py-0.2 rounded-full text-[9.5px] font-bold bg-[#FEF3C7] text-[#B45309] border border-[#D97706]/30 animate-pulse shrink-0">
                                                    {t('lowCartridge')}
                                                </span>
                                            )}
                                        </div>
                                        <span
                                            className={`font-semibold tabular-nums shrink-0 ${
                                                c.isLow ? 'text-[#BE123C]' : 'text-[#5C6B61]'
                                            }`}
                                            dir="ltr"
                                        >
                                            {c.pct}% · {Math.round(c.remainingMl)} mL
                                        </span>
                                    </div>
                                    <div className="w-full h-1.5 rounded-full bg-[#ECEAE4] overflow-hidden" dir="ltr">
                                        <div
                                            className={`h-full rounded-full transition-all duration-500 ${
                                                c.isLow
                                                    ? 'bg-gradient-to-r from-[#D97706] to-[#BE123C]'
                                                    : c.barColor
                                            }`}
                                            style={{ width: `${Math.max(3, c.pct)}%` }}
                                        />
                                    </div>
                                </div>
                            ))}
                        </div>
                    </div>

                    <a
                        href={supportUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className={`w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl font-bold text-xs sm:text-sm transition-colors shadow-sm ${
                            hasLowCartridge
                                ? 'bg-[#BE123C] hover:bg-[#9F1239] text-white ring-2 ring-[#BE123C]/20'
                                : 'bg-[#1B4332] hover:bg-[#2D6A4F] text-white'
                        }`}
                    >
                        {hasLowCartridge ? (
                            <AlertTriangle className="w-4 h-4 shrink-0 animate-pulse" />
                        ) : (
                            <MessageCircle className="w-4 h-4 shrink-0" />
                        )}
                        <span>{hasLowCartridge ? t('lowCartridgeOrderCta') : t('orderRefillCta')}</span>
                    </a>
                </section>
            </div>

            {/* RIGHT COLUMN: CHEMISTRY GAUGES + ENVIRONMENT & HARDWARE BENTO */}
            <div className="lg:col-span-8 flex flex-col gap-4">
                {/* pH & EC Chemistry Gauge Row */}
                <section className="grid grid-cols-1 sm:grid-cols-2 gap-4">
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

                {/* Environment & Hardware Bento Row (4 Compact Cards) */}
                <section className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    {/* Water Temp */}
                    <div className="kalaa-card p-3.5 sm:p-4 text-start flex flex-col justify-between gap-2.5">
                        <div className="flex items-center justify-between gap-1.5">
                            <span className="text-xs font-semibold text-[#5C6B61] flex items-center gap-1.5 truncate">
                                <Thermometer className="w-3.5 h-3.5 text-[#2D6A4F] shrink-0" />
                                <span className="truncate">{t('waterTempLabel')}</span>
                            </span>
                            <span
                                className={`w-2 h-2 rounded-full shrink-0 ${
                                    tempOk === true ? 'bg-[#15803D]' : tempOk === false ? 'bg-[#BE123C]' : 'bg-[#A8B0AA]'
                                }`}
                                title={tempOk === true ? t('probeOk') : t('probeCheck')}
                            />
                        </div>
                        <div className="flex items-baseline gap-1" dir="ltr">
                            <span className="text-2xl font-bold text-[#1A241E] tabular-nums">
                                {waterTemp != null ? Number(waterTemp).toFixed(1) : '--'}
                            </span>
                            <span className="text-xs font-semibold text-[#5C6B61]">°C</span>
                        </div>
                        <div className="text-[11px] text-[#5C6B61] truncate">
                            {t('target')} <span className="text-[#1A241E] font-semibold">{plant.idealTemp}</span>
                        </div>
                    </div>

                    {/* Air Climate */}
                    <div className="kalaa-card p-3.5 sm:p-4 text-start flex flex-col justify-between gap-2.5">
                        <div className="flex items-center justify-between gap-1.5">
                            <span className="text-xs font-semibold text-[#5C6B61] flex items-center gap-1.5 truncate">
                                <Wind className="w-3.5 h-3.5 text-[#0E7490] shrink-0" />
                                <span className="truncate">{t('airClimate')}</span>
                            </span>
                        </div>
                        <div className="flex items-baseline gap-2 flex-wrap" dir="ltr">
                            <span className="text-2xl font-bold text-[#1A241E] tabular-nums">
                                {airTemp != null ? `${Number(airTemp).toFixed(1)}°` : '--'}
                            </span>
                            <span className="text-xs font-bold text-[#0E7490] bg-cyan-50 px-1.5 py-0.5 rounded-md tabular-nums">
                                {humidity != null ? `${Math.round(Number(humidity))}%` : '--%'}
                            </span>
                        </div>
                        <div className="text-[11px] text-[#5C6B61] tabular-nums truncate" dir="ltr">
                            {t('vpd')}: <span className="text-[#1A241E] font-semibold">{vpd != null ? `${Number(vpd).toFixed(2)} kPa` : '--'}</span>
                        </div>
                    </div>

                    {/* Water Reservoir */}
                    <div className="kalaa-card p-3.5 sm:p-4 text-start flex flex-col justify-between gap-2">
                        <div className="flex items-center justify-between gap-1">
                            <span className="text-xs font-semibold text-[#5C6B61] flex items-center gap-1.5 truncate">
                                <Droplets className="w-3.5 h-3.5 text-[#0E7490] shrink-0" />
                                <span className="truncate">{t('waterReservoir')}</span>
                            </span>
                            <span
                                className={`text-[10px] font-bold px-1.5 py-0.5 rounded-full shrink-0 ${
                                    waterOk
                                        ? 'bg-[#EAF3ED] text-[#15803D]'
                                        : 'bg-[#FFE4E6] text-[#BE123C]'
                                }`}
                            >
                                {waterOk ? t('resOk') : t('resLow')}
                            </span>
                        </div>
                        <div className="flex items-baseline gap-1" dir="ltr">
                            <span className="text-2xl font-bold text-[#1A241E] tabular-nums">
                                {waterLevel != null ? Math.round(Number(waterLevel)) : '--'}
                            </span>
                            <span className="text-xs font-semibold text-[#5C6B61]">%</span>
                        </div>
                        <div className="w-full h-1.5 rounded-full bg-[#ECEAE4] overflow-hidden">
                            <div
                                className={`h-full rounded-full transition-all duration-700 ${
                                    waterOk ? 'bg-gradient-to-r from-[#0E7490] to-[#2D6A4F]' : 'bg-[#BE123C]'
                                }`}
                                style={{ width: `${waterLevel != null ? Math.max(4, Math.min(100, Number(waterLevel))) : 0}%` }}
                            />
                        </div>
                    </div>

                    {/* Main Circulation Pump */}
                    <div className="kalaa-card p-3.5 sm:p-4 text-start flex flex-col justify-between gap-2.5">
                        <div className="flex items-center justify-between gap-1.5">
                            <span className="text-xs font-semibold text-[#5C6B61] flex items-center gap-1.5 truncate">
                                <Power className={`w-3.5 h-3.5 shrink-0 ${mainPumpOn ? 'text-[#15803D]' : 'text-[#8C968E]'}`} />
                                <span className="truncate">{t('mainPump')}</span>
                            </span>
                        </div>
                        <div>
                            <span
                                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold border ${
                                    mainPumpOn
                                        ? 'bg-[#EAF3ED] border-[#2D6A4F]/25 text-[#1B4332]'
                                        : 'bg-[#F2EFE9] border-[#E6E2D8] text-[#5C6B61]'
                                }`}
                            >
                                <span
                                    className={`w-2 h-2 rounded-full shrink-0 ${
                                        mainPumpOn ? 'bg-[#15803D] animate-pulse' : 'bg-[#A8B0AA]'
                                    }`}
                                />
                                {mainPumpOn ? t('pumpRunning') : t('pumpStandby')}
                            </span>
                        </div>
                        <div className="text-[11px] text-[#5C6B61] truncate">
                            {t('autonomousControl')}
                        </div>
                    </div>
                </section>
            </div>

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
