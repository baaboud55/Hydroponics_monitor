import React, { useState, useEffect, useMemo } from 'react';
import {
    AreaChart,
    Area,
    XAxis,
    YAxis,
    CartesianGrid,
    Tooltip,
    ResponsiveContainer
} from 'recharts';
import { Activity, Radio, Thermometer } from 'lucide-react';
import { api } from '../services/api';
import { useLanguage } from '../contexts/LanguageContext';

const TIME_RANGES = [
    { id: '1h', labelKey: 'range1h', hours: 1 },
    { id: '6h', labelKey: 'range6h', hours: 6 },
    { id: '24h', labelKey: 'range24h', hours: 24 },
    { id: '7d', labelKey: 'range7d', hours: 168 }
];

export default function HistoricalData({ sessionHistory = [] }) {
    const { t } = useLanguage();
    const [backendData, setBackendData] = useState([]);
    const [loading, setLoading] = useState(false);
    const [timeRange, setTimeRange] = useState('24h');

    useEffect(() => {
        let cancelled = false;
        const loadHistory = async () => {
            setLoading(true);
            try {
                const cfg = TIME_RANGES.find((r) => r.id === timeRange) || TIME_RANGES[2];
                const start = new Date(Date.now() - cfg.hours * 3600 * 1000).toISOString();
                const res = await api.getHistory(start, null).catch(() => []);
                const raw = Array.isArray(res) ? res : (res?.history || []);
                if (!cancelled) {
                    const formatted = raw.map((item) => ({
                        timeLabel: new Date(item.timestamp).toLocaleTimeString([], {
                            hour: '2-digit',
                            minute: '2-digit'
                        }),
                        ph: item.ph != null ? Number(item.ph) : null,
                        ec: item.ec != null ? Number(item.ec) : null,
                        water_temp: (item.water_temp ?? item.waterTemp) != null ? Number(item.water_temp ?? item.waterTemp) : null,
                        air_temp: (item.air_temp ?? item.airTemp) != null ? Number(item.air_temp ?? item.airTemp) : null
                    }));
                    setBackendData(formatted);
                }
            } catch {
                if (!cancelled) setBackendData([]);
            } finally {
                if (!cancelled) setLoading(false);
            }
        };
        loadHistory();
        return () => {
            cancelled = true;
        };
    }, [timeRange]);

    const usingLiveBuffer = backendData.length === 0;
    const chartData = useMemo(() => {
        if (backendData.length > 0) return backendData;
        return sessionHistory;
    }, [backendData, sessionHistory]);

    const CustomTooltip = ({ active, payload, label }) => {
        if (!active || !payload || payload.length === 0) return null;
        return (
            <div className="bg-[#09110D]/95 border border-emerald-500/25 rounded-xl px-3.5 py-2.5 shadow-2xl backdrop-blur-xl text-xs">
                <div className="text-slate-400 font-medium mb-1.5 tabular-nums">{label}</div>
                <div className="space-y-1">
                    {payload.map((entry, idx) => (
                        <div key={idx} className="flex items-center justify-between gap-4">
                            <span className="flex items-center gap-1.5 text-slate-300">
                                <span className="w-2 h-2 rounded-full" style={{ backgroundColor: entry.color }} />
                                {entry.name}
                            </span>
                            <span className="font-bold text-emerald-50 tabular-nums" dir="ltr">
                                {entry.value != null ? Number(entry.value).toFixed(2) : '--'}
                            </span>
                        </div>
                    ))}
                </div>
            </div>
        );
    };

    return (
        <div className="kalaa-card p-5 sm:p-6 space-y-6">
            {/* Header & Time Range Pills */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="text-start">
                    <div className="flex items-center gap-2">
                        <Activity className="w-4 h-4 text-emerald-400" />
                        <h2 className="text-base sm:text-lg font-bold text-emerald-50 tracking-tight">
                            {t('liveTrends')}
                        </h2>
                        {usingLiveBuffer && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-500/15 text-emerald-300 border border-emerald-500/25">
                                <Radio className="w-2.5 h-2.5 animate-pulse" />
                                {t('liveSessionBuffer')}
                            </span>
                        )}
                    </div>
                    <p className="text-xs text-slate-400 mt-1">{t('historyDesc')}</p>
                </div>

                <div className="inline-flex p-1 rounded-xl bg-[#09110D] border border-white/[0.06] self-start sm:self-auto">
                    {TIME_RANGES.map((r) => (
                        <button
                            key={r.id}
                            type="button"
                            onClick={() => setTimeRange(r.id)}
                            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                                timeRange === r.id
                                    ? 'bg-emerald-500 text-[#060B08] shadow'
                                    : 'text-slate-400 hover:text-emerald-100'
                            }`}
                        >
                            {t(r.labelKey)}
                        </button>
                    ))}
                </div>
            </div>

            {loading && chartData.length === 0 ? (
                <div className="h-64 flex items-center justify-center text-slate-400 text-sm gap-2.5">
                    <div className="w-5 h-5 border-2 border-emerald-400 border-t-transparent rounded-full animate-spin" />
                    <span>{t('loading')}</span>
                </div>
            ) : chartData.length < 2 ? (
                <div className="h-60 kalaa-well flex flex-col items-center justify-center text-center px-6 text-slate-400 gap-2">
                    <Radio className="w-6 h-6 text-emerald-400 animate-pulse" />
                    <p className="text-sm font-medium text-emerald-100">{t('collectingTelemetry')}</p>
                </div>
            ) : (
                <div className="space-y-6">
                    {/* Water Chemistry AreaChart (pH & EC) */}
                    <div>
                        <div className="flex items-center justify-between mb-3">
                            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                                {t('nutrientSolution')}
                            </h3>
                            <div className="flex items-center gap-3 text-[11px] font-medium">
                                <span className="flex items-center gap-1.5 text-violet-300">
                                    <span className="w-2 h-2 rounded-full bg-violet-400" /> pH
                                </span>
                                <span className="flex items-center gap-1.5 text-cyan-300">
                                    <span className="w-2 h-2 rounded-full bg-cyan-400" /> EC (mS/cm)
                                </span>
                            </div>
                        </div>
                        <div className="h-64 w-full" dir="ltr">
                            <ResponsiveContainer width="100%" height="100%">
                                <AreaChart data={chartData} margin={{ top: 8, right: 8, bottom: 0, left: -16 }}>
                                    <defs>
                                        <linearGradient id="kalaaPhGrad" x1="0" y1="0" x2="0" y2="1">
                                            <stop offset="5%" stopColor="#A78BFA" stopOpacity={0.35} />
                                            <stop offset="95%" stopColor="#A78BFA" stopOpacity={0} />
                                        </linearGradient>
                                        <linearGradient id="kalaaEcGrad" x1="0" y1="0" x2="0" y2="1">
                                            <stop offset="5%" stopColor="#22D3EE" stopOpacity={0.35} />
                                            <stop offset="95%" stopColor="#22D3EE" stopOpacity={0} />
                                        </linearGradient>
                                    </defs>
                                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="rgba(255,255,255,0.06)" />
                                    <XAxis dataKey="timeLabel" tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} minTickGap={28} />
                                    <YAxis yAxisId="left" domain={['auto', 'auto']} tick={{ fontSize: 11, fill: '#A78BFA' }} axisLine={false} tickLine={false} />
                                    <YAxis yAxisId="right" orientation="right" domain={['auto', 'auto']} tick={{ fontSize: 11, fill: '#22D3EE' }} axisLine={false} tickLine={false} />
                                    <Tooltip content={<CustomTooltip />} />
                                    <Area yAxisId="left" type="monotone" dataKey="ph" name={t('phLevel')} stroke="#A78BFA" strokeWidth={2.5} fill="url(#kalaaPhGrad)" dot={false} isAnimationActive={false} />
                                    <Area yAxisId="right" type="monotone" dataKey="ec" name={t('plantFoodNutrients')} stroke="#22D3EE" strokeWidth={2.5} fill="url(#kalaaEcGrad)" dot={false} isAnimationActive={false} />
                                </AreaChart>
                            </ResponsiveContainer>
                        </div>
                    </div>

                    {/* Climate & Water Temp AreaChart */}
                    <div className="pt-4 border-t border-white/[0.06]">
                        <div className="flex items-center justify-between mb-3">
                            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                                <Thermometer className="w-3.5 h-3.5 text-emerald-400" />
                                {t('environmentAir')}
                            </h3>
                            <div className="flex items-center gap-3 text-[11px] font-medium">
                                <span className="flex items-center gap-1.5 text-emerald-300">
                                    <span className="w-2 h-2 rounded-full bg-emerald-400" /> {t('waterTempLabel')}
                                </span>
                                <span className="flex items-center gap-1.5 text-amber-300">
                                    <span className="w-2 h-2 rounded-full bg-amber-400" /> {t('airTemp')}
                                </span>
                            </div>
                        </div>
                        <div className="h-52 w-full" dir="ltr">
                            <ResponsiveContainer width="100%" height="100%">
                                <AreaChart data={chartData} margin={{ top: 8, right: 8, bottom: 0, left: -16 }}>
                                    <defs>
                                        <linearGradient id="kalaaWaterGrad" x1="0" y1="0" x2="0" y2="1">
                                            <stop offset="5%" stopColor="#10B981" stopOpacity={0.35} />
                                            <stop offset="95%" stopColor="#10B981" stopOpacity={0} />
                                        </linearGradient>
                                        <linearGradient id="kalaaAirGrad" x1="0" y1="0" x2="0" y2="1">
                                            <stop offset="5%" stopColor="#F59E0B" stopOpacity={0.25} />
                                            <stop offset="95%" stopColor="#F59E0B" stopOpacity={0} />
                                        </linearGradient>
                                    </defs>
                                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="rgba(255,255,255,0.06)" />
                                    <XAxis dataKey="timeLabel" tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} minTickGap={28} />
                                    <YAxis domain={['auto', 'auto']} tick={{ fontSize: 11, fill: '#94A3B8' }} axisLine={false} tickLine={false} />
                                    <Tooltip content={<CustomTooltip />} />
                                    <Area type="monotone" dataKey="water_temp" name={t('waterTempLabel')} stroke="#10B981" strokeWidth={2.2} fill="url(#kalaaWaterGrad)" dot={false} isAnimationActive={false} />
                                    <Area type="monotone" dataKey="air_temp" name={t('airTemp')} stroke="#F59E0B" strokeWidth={2} fill="url(#kalaaAirGrad)" dot={false} isAnimationActive={false} />
                                </AreaChart>
                            </ResponsiveContainer>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
