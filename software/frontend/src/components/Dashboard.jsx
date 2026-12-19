import React from 'react';
import SensorCard from './SensorCard';
import ControlPanel from './ControlPanel';
import { useLanguage } from '../contexts/LanguageContext';

export default function Dashboard({ systemData }) {
    const { t } = useLanguage();
    const data = systemData;

    const sensors = {
        nutrient: [
            {
                type: 'ph',
                label: t('phLevel'),
                value: data?.ph?.toFixed(2) ?? '--',
                unit: 'pH',
                status: data?.ph ? (data.ph >= 5.5 && data.ph <= 6.5 ? 'normal' : 'warning') : 'normal'
            },
            {
                type: 'ec',
                label: t('plantFoodNutrients'),
                value: data?.ec?.toFixed(2) ?? '--',
                unit: 'mS/cm',
                status: data?.ec ? (data.ec >= 0.8 && data.ec <= 2.5 ? 'normal' : 'warning') : 'normal'
            },
            {
                type: 'temp',
                label: t('waterTempLabel'),
                value: (data?.water_temp ?? data?.waterTemp)?.toFixed(1) ?? '--',
                unit: '°C',
                status: 'normal'
            },
            {
                type: 'water',
                label: t('resLevel'),
                value: (data?.water_level ?? data?.waterLevel)?.toString() ?? '--',
                unit: '%',
                status: (data?.water_level ?? data?.waterLevel) < 20 ? 'critical' : 'normal'
            }
        ],
        environment: [
            {
                type: 'air_temp',
                label: t('airTemp'),
                value: (data?.air_temp ?? data?.airTemp)?.toFixed(1) ?? '--',
                unit: '°C',
                status: 'normal'
            },
            {
                type: 'humidity',
                label: t('humidity'),
                value: data?.humidity?.toFixed(0) ?? '--',
                unit: '%',
                status: 'normal'
            }
        ]
    };

    return (
        <div className="space-y-6 text-start">
            <section>
                <h2 className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-3">
                    {t('nutrientSolution')}
                </h2>
                <div className="grid grid-cols-2 md:grid-cols-4 gap-3.5">
                    {sensors.nutrient.map((s, i) => (
                        <SensorCard key={i} {...s} />
                    ))}
                </div>
            </section>

            <section>
                <h2 className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-3">
                    {t('environmentAir')}
                </h2>
                <div className="grid grid-cols-2 gap-3.5">
                    {sensors.environment.map((s, i) => (
                        <SensorCard key={i} {...s} />
                    ))}
                </div>
            </section>

            <ControlPanel systemData={data} />
        </div>
    );
}
