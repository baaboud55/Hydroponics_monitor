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
        accent: 'from-emerald-50/90 to-white'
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
        accent: 'from-lime-50/90 to-white'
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
        accent: 'from-teal-50/90 to-white'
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
        accent: 'from-orange-50/90 to-white'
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
        accent: 'from-rose-50/90 to-white'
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
            className="fixed inset-0 z-[110] flex items-end sm:items-center justify-center p-0 sm:p-6 bg-[#1A241E]/40 backdrop-blur-sm animate-kalaa-in"
            role="dialog"
            aria-modal="true"
        >
            <div className="w-full max-w-3xl max-h-[90vh] flex flex-col bg-white border border-[#E6E2D8] rounded-t-3xl sm:rounded-3xl shadow-2xl overflow-hidden">
                {/* Header */}
                <div className="flex items-start justify-between gap-4 p-5 sm:p-6 border-b border-[#E6E2D8] bg-[#FAF8F4]">
                    <div className="text-start">
                        <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-widest text-[#2D6A4F] mb-1">
                            <Sprout className="w-3.5 h-3.5" />
                            <span>{t('intelligentGrow')}</span>
                        </div>
                        <h2 className="text-lg sm:text-xl font-extrabold text-[#1A241E] tracking-tight">
                            {t('chooseCropTitle')}
                        </h2>
                        <p className="text-xs sm:text-sm text-[#5C6B61] mt-0.5">
                            {t('chooseCropSub')}
                        </p>
                    </div>
                    {onClose && (
                        <button
                            type="button"
                            onClick={onClose}
                            className="p-2 rounded-full text-[#5C6B61] hover:text-[#1A241E] hover:bg-[#EFECE4] transition-colors shrink-0"
                            aria-label={t('cancelBtn')}
                        >
                            <X className="w-5 h-5" />
                        </button>
                    )}
                </div>

                {/* Crop Grid */}
                <div className="p-4 sm:p-5 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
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
                                className={`group relative text-start p-4 rounded-2xl border transition-all duration-200 overflow-hidden bg-gradient-to-br ${plant.accent} ${
                                    isActive
                                        ? 'border-[#1B4332] ring-2 ring-[#1B4332]/15 shadow-sm'
                                        : 'border-[#E6E2D8] hover:border-[#2D6A4F]/50'
                                }`}
                            >
                                <div className="relative z-10 flex items-start justify-between mb-2.5">
                                    <span className="text-3xl leading-none">{plant.image}</span>
                                    {isActive && (
                                        <span className="w-6 h-6 rounded-full bg-[#1B4332] text-white flex items-center justify-center shadow-sm">
                                            <Check className="w-3.5 h-3.5 stroke-[3]" />
                                        </span>
                                    )}
                                </div>

                                <div className="relative z-10">
                                    <h3 className="text-sm sm:text-base font-bold text-[#1A241E] mb-1">
                                        {plant.name}
                                    </h3>
                                    <p className="text-xs text-[#5C6B61] line-clamp-2 mb-3 leading-relaxed">
                                        {plant.description}
                                    </p>

                                    <div className="flex flex-wrap gap-1.5 text-[11px] font-semibold tabular-nums">
                                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-violet-50 border border-violet-200/70 text-[#6D28D9]">
                                            <Droplets className="w-3 h-3" />
                                            pH {plant.idealPh}
                                        </span>
                                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-cyan-50 border border-cyan-200/70 text-[#0E7490]">
                                            <Zap className="w-3 h-3" />
                                            {plant.idealEc}
                                        </span>
                                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-[#EAF3ED] border border-[#2D6A4F]/20 text-[#15803D]">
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
