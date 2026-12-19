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
import { Activity, Radio, Thermometer, Download } from 'lucide-react';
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

    const handleExportCsv = () => {
        if (!chartData || chartData.length === 0) return;
        const header = 'Time,pH,EC_mS_cm,WaterTemp_C,AirTemp_C';
        const rows = chartData.map((r) => [
            `"${r.timeLabel ?? ''}"`,
            r.ph != null ? Number(r.ph).toFixed(2) : '',
            r.ec != null ? Number(r.ec).toFixed(2) : '',
            r.water_temp != null ? Number(r.water_temp).toFixed(1) : '',
            r.air_temp != null ? Number(r.air_temp).toFixed(1) : ''
        ].join(','));
        const blob = new Blob([[header, ...rows].join('\n')], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        const dateTag = new Date().toISOString().slice(0, 10);
        link.href = url;
        link.download = `kalaa-telemetry-${dateTag}.csv`;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        URL.revokeObjectURL(url);
    };

    const CustomTooltip = ({ active, payload, label }) => {
        if (!active || !payload || payload.length === 0) return null;
        return (
            <div className="bg-white border border-[#E6E2D8] rounded-xl px-3.5 py-2.5 shadow-lg text-xs">
                <div className="text-[#5C6B61] font-semibold mb-1.5 tabular-nums">{label}</div>
                <div className="space-y-1">
                    {payload.map((entry, idx) => (
                        <div key={idx} className="flex items-center justify-between gap-4">
                            <span className="flex items-center gap-1.5 text-[#5C6B61]">
                                <span className="w-2 h-2 rounded-full" style={{ backgroundColor: entry.color }} />
                                {entry.name}
                            </span>
                            <span className="font-bold text-[#1A241E] tabular-nums" dir="ltr">
                                {entry.value != null ? Number(entry.value).toFixed(2) : '--'}
                            </span>
                        </div>
                    ))}
                </div>
            </div>
        );
    };

    return (
        <div className="kalaa-card p-4 sm:p-5 space-y-5">
            {/* Header & Time Range Pills */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="text-start">
                    <div className="flex flex-wrap items-center gap-2">
                        <Activity className="w-4 h-4 text-[#1B4332]" />
                        <h2 className="text-base font-bold text-[#1A241E] tracking-tight">
                            {t('liveTrends')}
                        </h2>
                        {usingLiveBuffer && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-[#EAF3ED] text-[#15803D] border border-[#2D6A4F]/20">
                                <Radio className="w-2.5 h-2.5 animate-pulse" />
                                {t('liveSessionBuffer')}
                            </span>
                        )}
                    </div>
                    <p className="text-xs text-[#5C6B61] mt-0.5">{t('historyDesc')}</p>
                </div>

                <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
                    <div className="inline-flex p-1 rounded-xl bg-[#F2EFE9] border border-[#E6E2D8]">
                        {TIME_RANGES.map((r) => (
                            <button
                                key={r.id}
                                type="button"
                                onClick={() => setTimeRange(r.id)}
                                className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition-all ${
                                    timeRange === r.id
                                        ? 'bg-[#1B4332] text-white shadow-sm'
                                        : 'text-[#5C6B61] hover:text-[#1A241E]'
                                }`}
                            >
                                {t(r.labelKey)}
                            </button>
                        ))}
                    </div>

                    <button
                        type="button"
                        onClick={handleExportCsv}
                        disabled={chartData.length === 0}
                        title={t('exportCsv')}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold border border-[#E6E2D8] bg-white hover:bg-[#F2EFE9] text-[#1B4332] transition-all disabled:opacity-40 disabled:cursor-not-allowed shadow-sm"
                    >
                        <Download className="w-3.5 h-3.5" />
                        <span>{t('exportCsv')}</span>
                    </button>
                </div>
            </div>

            {loading && chartData.length === 0 ? (
                <div className="h-56 flex items-center justify-center text-[#5C6B61] text-sm gap-2.5">
                    <div className="w-5 h-5 border-2 border-[#1B4332] border-t-transparent rounded-full animate-spin" />
                    <span>{t('loading')}</span>
                </div>
            ) : chartData.length < 2 ? (
                <div className="h-56 kalaa-well flex flex-col items-center justify-center text-center px-6 text-[#5C6B61] gap-2">
                    <Radio className="w-5 h-5 text-[#2D6A4F] animate-pulse" />
                    <p className="text-sm font-semibold text-[#1A241E]">{t('collectingTelemetry')}</p>
                </div>
            ) : (
                <div className="space-y-5">
                    {/* Water Chemistry AreaChart (pH & EC) */}
                    <div>
                        <div className="flex items-center justify-between mb-2">
                            <h3 className="text-xs font-bold uppercase tracking-wider text-[#5C6B61]">
                                {t('nutrientSolution')}
                            </h3>
                            <div className="flex items-center gap-3 text-[11px] font-semibold">
                                <span className="flex items-center gap-1.5 text-[#6D28D9]">
                                    <span className="w-2 h-2 rounded-full bg-[#6D28D9]" /> pH
                                </span>
                                <span className="flex items-center gap-1.5 text-[#0E7490]">
                                    <span className="w-2 h-2 rounded-full bg-[#0E7490]" /> EC (mS/cm)
                                </span>
                            </div>
                        </div>
                        <div className="h-52 w-full" dir="ltr">
                            <ResponsiveContainer width="100%" height="100%">
                                <AreaChart data={chartData} margin={{ top: 8, right: 8, bottom: 0, left: -16 }}>
                                    <defs>
                                        <linearGradient id="kalaaPhGrad" x1="0" y1="0" x2="0" y2="1">
                                            <stop offset="5%" stopColor="#6D28D9" stopOpacity={0.2} />
                                            <stop offset="95%" stopColor="#6D28D9" stopOpacity={0} />
                                        </linearGradient>
                                        <linearGradient id="kalaaEcGrad" x1="0" y1="0" x2="0" y2="1">
                                            <stop offset="5%" stopColor="#0E7490" stopOpacity={0.2} />
                                            <stop offset="95%" stopColor="#0E7490" stopOpacity={0} />
                                        </linearGradient>
                                    </defs>
                                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#ECEAE4" />
                                    <XAxis dataKey="timeLabel" tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} minTickGap={28} />
                                    <YAxis yAxisId="left" domain={['auto', 'auto']} tick={{ fontSize: 11, fill: '#6D28D9' }} axisLine={false} tickLine={false} />
                                    <YAxis yAxisId="right" orientation="right" domain={['auto', 'auto']} tick={{ fontSize: 11, fill: '#0E7490' }} axisLine={false} tickLine={false} />
                                    <Tooltip content={<CustomTooltip />} />
                                    <Area yAxisId="left" type="monotone" dataKey="ph" name={t('phLevel')} stroke="#6D28D9" strokeWidth={2.2} fill="url(#kalaaPhGrad)" dot={false} isAnimationActive={false} />
                                    <Area yAxisId="right" type="monotone" dataKey="ec" name={t('plantFoodNutrients')} stroke="#0E7490" strokeWidth={2.2} fill="url(#kalaaEcGrad)" dot={false} isAnimationActive={false} />
                                </AreaChart>
                            </ResponsiveContainer>
                        </div>
                    </div>

                    {/* Climate & Water Temp AreaChart */}
                    <div className="pt-4 border-t border-[#E6E2D8]">
                        <div className="flex items-center justify-between mb-2">
                            <h3 className="text-xs font-bold uppercase tracking-wider text-[#5C6B61] flex items-center gap-1.5">
                                <Thermometer className="w-3.5 h-3.5 text-[#2D6A4F]" />
                                {t('environmentAir')}
                            </h3>
                            <div className="flex items-center gap-3 text-[11px] font-semibold">
                                <span className="flex items-center gap-1.5 text-[#2D6A4F]">
                                    <span className="w-2 h-2 rounded-full bg-[#2D6A4F]" /> {t('waterTempLabel')}
                                </span>
                                <span className="flex items-center gap-1.5 text-[#B86B35]">
                                    <span className="w-2 h-2 rounded-full bg-[#B86B35]" /> {t('airTemp')}
                                </span>
                            </div>
                        </div>
                        <div className="h-44 w-full" dir="ltr">
                            <ResponsiveContainer width="100%" height="100%">
                                <AreaChart data={chartData} margin={{ top: 8, right: 8, bottom: 0, left: -16 }}>
                                    <defs>
                                        <linearGradient id="kalaaWaterGrad" x1="0" y1="0" x2="0" y2="1">
                                            <stop offset="5%" stopColor="#2D6A4F" stopOpacity={0.22} />
                                            <stop offset="95%" stopColor="#2D6A4F" stopOpacity={0} />
                                        </linearGradient>
                                        <linearGradient id="kalaaAirGrad" x1="0" y1="0" x2="0" y2="1">
                                            <stop offset="5%" stopColor="#B86B35" stopOpacity={0.18} />
                                            <stop offset="95%" stopColor="#B86B35" stopOpacity={0} />
                                        </linearGradient>
                                    </defs>
                                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#ECEAE4" />
                                    <XAxis dataKey="timeLabel" tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} minTickGap={28} />
                                    <YAxis domain={['auto', 'auto']} tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} />
                                    <Tooltip content={<CustomTooltip />} />
                                    <Area type="monotone" dataKey="water_temp" name={t('waterTempLabel')} stroke="#2D6A4F" strokeWidth={2.2} fill="url(#kalaaWaterGrad)" dot={false} isAnimationActive={false} />
                                    <Area type="monotone" dataKey="air_temp" name={t('airTemp')} stroke="#B86B35" strokeWidth={2} fill="url(#kalaaAirGrad)" dot={false} isAnimationActive={false} />
                                </AreaChart>
                            </ResponsiveContainer>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
