import React from 'react';
import { Activity, Droplets, Thermometer, Zap } from 'lucide-react';

const icons = {
    ph: Activity,
    ec: Zap,
    temp: Thermometer,
    water: Droplets,
    humidity: Droplets,
    air_temp: Thermometer,
    vpd: Activity,
    power: Zap
};

export default function SensorCard({ type, label, value, unit, status = 'normal' }) {
    const Icon = icons[type] || Activity;

    const statusStyles = {
        normal: 'border-emerald-500/20 text-emerald-50',
        warning: 'border-amber-500/35 text-amber-100',
        critical: 'border-rose-500/40 text-rose-100'
    };

    const dotStyles = {
        normal: 'bg-emerald-400',
        warning: 'bg-amber-400',
        critical: 'bg-rose-400'
    };

    return (
        <div className={`kalaa-card p-5 border ${statusStyles[status] || statusStyles.normal} transition-all`}>
            <div className="flex items-center justify-between mb-3">
                <span className="text-xs font-semibold text-slate-400 flex items-center gap-1.5">
                    <span className={`w-1.5 h-1.5 rounded-full ${dotStyles[status] || dotStyles.normal}`} />
                    {label}
                </span>
                <Icon className="w-4 h-4 text-emerald-400/80" />
            </div>
            <div className="flex items-baseline gap-1.5" dir="ltr">
                <span className="text-3xl font-extrabold tabular-nums">{value}</span>
                <span className="text-xs font-medium text-slate-400">{unit}</span>
            </div>
        </div>
    );
}
