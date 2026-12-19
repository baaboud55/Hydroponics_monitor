import React from 'react';
import { Droplets, ThermometerSun, Zap, Check, X, Sprout } from 'lucide-react';
import { useLanguage } from '../contexts/LanguageContext';

export const PLANT_TYPES = [
    {
        id: 'lettuce',
        name: 'Lettuce',
        description: 'Fast-growing leafy greens. Very easy to grow for beginners.',
        image: '🥬',
        idealTemp: '18–22°C',
        idealPh: '5.5–6.5',
        idealEc: '0.8–1.4',
        targetTemp: 20.0,
        targetPh: 6.0,
        targetEc: 1.2,
        accent: 'from-emerald-500/25 to-teal-500/5'
    },
    {
        id: 'basil',
        name: 'Basil',
        description: 'Strong-smelling herb that loves warm, bright spaces.',
        image: '🌿',
        idealTemp: '21–27°C',
        idealPh: '5.5–6.5',
        idealEc: '1.0–1.6',
        targetTemp: 24.0,
        targetPh: 6.0,
        targetEc: 1.3,
        accent: 'from-lime-500/25 to-emerald-500/5'
    },
    {
        id: 'mint',
        name: 'Mint',
        description: 'Refreshing aromatic herb that thrives in cool, oxygenated water.',
        image: '🌱',
        idealTemp: '18–24°C',
        idealPh: '5.8–6.5',
        idealEc: '1.2–1.8',
        targetTemp: 21.0,
        targetPh: 6.1,
        targetEc: 1.5,
        accent: 'from-teal-500/25 to-cyan-500/5'
    },
    {
        id: 'tomato',
        name: 'Tomatoes',
        description: 'Delicious fruit that needs a bit more food and support to grow tall.',
        image: '🍅',
        idealTemp: '20–27°C',
        idealPh: '5.5–6.5',
        idealEc: '2.0–3.2',
        targetTemp: 23.5,
        targetPh: 6.0,
        targetEc: 2.5,
        accent: 'from-rose-500/25 to-amber-500/5'
    },
    {
        id: 'strawberry',
        name: 'Strawberries',
        description: 'Sweet berries that need balanced water and food.',
        image: '🍓',
        idealTemp: '16–24°C',
        idealPh: '5.5–6.2',
        idealEc: '1.0–1.5',
        targetTemp: 20.5,
        targetPh: 5.8,
        targetEc: 1.2,
        accent: 'from-pink-500/25 to-rose-500/5'
    }
];

export default function PlantSelector({ isOpen = true, activeCropId, onSelectPlant, onClose }) {
    const { t } = useLanguage();

    if (!isOpen) return null;

    const translatedPlants = PLANT_TYPES.map((p) => ({
        ...p,
        name: t(p.id),
        description: t(`${p.id}Desc`)
    }));

    return (
        <div
            className="fixed inset-0 z-[110] flex items-end sm:items-center justify-center p-0 sm:p-6 bg-[#060B08]/85 backdrop-blur-md animate-kalaa-in"
            role="dialog"
            aria-modal="true"
        >
            <div className="w-full max-w-3xl max-h-[90vh] flex flex-col bg-[#0D1712] border border-emerald-500/20 rounded-t-3xl sm:rounded-3xl shadow-2xl shadow-black/80 overflow-hidden">
                {/* Header */}
                <div className="flex items-start justify-between gap-4 p-6 border-b border-white/[0.06]">
                    <div className="text-start">
                        <div className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-widest text-emerald-400 mb-1.5">
                            <Sprout className="w-3.5 h-3.5" />
                            <span>{t('intelligentGrow')}</span>
                        </div>
                        <h2 className="text-xl sm:text-2xl font-bold text-emerald-50 tracking-tight">
                            {t('chooseCropTitle')}
                        </h2>
                        <p className="text-sm text-slate-400 mt-1">
                            {t('chooseCropSub')}
                        </p>
                    </div>
                    {onClose && (
                        <button
                            type="button"
                            onClick={onClose}
                            className="p-2 rounded-full text-slate-400 hover:text-white hover:bg-white/[0.06] transition-colors shrink-0"
                            aria-label={t('cancelBtn')}
                        >
                            <X className="w-5 h-5" />
                        </button>
                    )}
                </div>

                {/* Crop Grid */}
                <div className="p-5 sm:p-6 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                    {translatedPlants.map((plant) => {
                        const isActive = activeCropId === plant.id;
                        return (
                            <button
                                key={plant.id}
                                type="button"
                                onClick={() => {
                                    onSelectPlant(plant);
                                    if (onClose) onClose();
                                }}
                                className={`group relative text-start p-4 rounded-2xl border transition-all duration-200 overflow-hidden ${
                                    isActive
                                        ? 'bg-emerald-500/10 border-emerald-400/60 shadow-lg shadow-emerald-950/60'
                                        : 'bg-[#09110D] border-white/[0.07] hover:border-emerald-500/35 hover:bg-[#0D1913]'
                                }`}
                            >
                                <div className={`absolute inset-0 bg-gradient-to-br ${plant.accent} opacity-40 pointer-events-none`} />

                                <div className="relative z-10 flex items-start justify-between mb-3">
                                    <span className="text-4xl leading-none">{plant.image}</span>
                                    {isActive && (
                                        <span className="w-6 h-6 rounded-full bg-emerald-500 text-[#060B08] flex items-center justify-center shadow">
                                            <Check className="w-3.5 h-3.5 stroke-[3]" />
                                        </span>
                                    )}
                                </div>

                                <div className="relative z-10">
                                    <h3 className="text-base font-bold text-emerald-50 mb-1">
                                        {plant.name}
                                    </h3>
                                    <p className="text-xs text-slate-400 line-clamp-2 mb-3.5 leading-relaxed">
                                        {plant.description}
                                    </p>

                                    <div className="flex flex-wrap gap-1.5 text-[11px] font-medium tabular-nums">
                                        <span className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-[#060B08]/70 border border-white/[0.06] text-violet-300">
                                            <Droplets className="w-3 h-3" />
                                            pH {plant.idealPh}
                                        </span>
                                        <span className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-[#060B08]/70 border border-white/[0.06] text-cyan-300">
                                            <Zap className="w-3 h-3" />
                                            {plant.idealEc}
                                        </span>
                                        <span className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-[#060B08]/70 border border-white/[0.06] text-emerald-300">
                                            <ThermometerSun className="w-3 h-3" />
                                            {plant.idealTemp}
                                        </span>
                                    </div>
                                </div>
                            </button>
                        );
                    })}
                </div>
            </div>
        </div>
    );
}
