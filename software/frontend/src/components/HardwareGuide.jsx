import React from 'react';
import {
    ShieldAlert,
    Cpu,
    CheckCircle2,
    Droplets,
    Zap,
    AlertTriangle
} from 'lucide-react';
import { useLanguage } from '../contexts/LanguageContext';

export default function HardwareGuide() {
    const { t } = useLanguage();

    const checklist = [
        {
            num: '01',
            title: t('step1Title'),
            desc: t('step1Desc'),
            tips: [t('tip1_1'), t('tip1_2')]
        },
        {
            num: '02',
            title: t('step2Title'),
            desc: t('step2Desc'),
            tips: [t('tip2_1'), t('tip2_2')]
        },
        {
            num: '03',
            title: t('step3Title'),
            desc: t('step3Desc'),
            tips: [t('tip3_1'), t('tip3_2')]
        }
    ];

    return (
        <div className="space-y-5 text-start animate-kalaa-in">
            {/* Offline Port Map SVG Diagram */}
            <div className="kalaa-card p-5 sm:p-6 space-y-5">
                <div className="flex items-center gap-2.5">
                    <div className="w-9 h-9 rounded-xl bg-emerald-500/15 border border-emerald-500/25 flex items-center justify-center text-emerald-400">
                        <Cpu className="w-4 h-4" />
                    </div>
                    <div>
                        <h2 className="text-base sm:text-lg font-bold text-emerald-50">
                            {t('wiringTitle')}
                        </h2>
                        <p className="text-xs text-slate-400">{t('wiringSub')}</p>
                    </div>
                </div>

                {/* Pure SVG Offline Controller Schematic */}
                <div className="kalaa-well p-4 sm:p-5 overflow-x-auto" dir="ltr">
                    <svg
                        viewBox="0 0 720 265"
                        className="w-full min-w-[540px] h-auto"
                        role="img"
                        aria-label="Kalaa Controller Port Map"
                    >
                        {/* Controller PCB Outline */}
                        <rect
                            x="14"
                            y="14"
                            width="692"
                            height="237"
                            rx="20"
                            fill="#060B08"
                            stroke="rgba(16,185,129,0.35)"
                            strokeWidth="1.5"
                        />

                        {/* Title Strip */}
                        <text x="36" y="42" fill="#ECFDF5" fontSize="13" fontWeight="700" fontFamily="sans-serif">
                            KALAA CONTROLLER HUB · REV 2.0
                        </text>
                        <text x="580" y="42" fill="#34D399" fontSize="11" fontWeight="600" fontFamily="monospace">
                            12V DC INPUT
                        </text>
                        <line x1="32" y1="54" x2="688" y2="54" stroke="rgba(255,255,255,0.08)" strokeWidth="1" />

                        {/* Left Block: Sensor Inputs */}
                        <text x="36" y="76" fill="#94A3B8" fontSize="10" fontWeight="700" fontFamily="sans-serif">
                            SENSOR INPUTS (ISOLATED)
                        </text>
                        {[
                            { y: 88, name: 'pH Probe', sub: 'BNC · Analog', color: '#A78BFA' },
                            { y: 126, name: 'EC Probe', sub: 'BNC · 2-Ch', color: '#22D3EE' },
                            { y: 164, name: 'Water Temp', sub: 'DS18B20 · 1-Wire', color: '#34D399' },
                            { y: 202, name: 'Air / Level', sub: 'DHT + Float', color: '#94A3B8' }
                        ].map((s, i) => (
                            <g key={i}>
                                <rect
                                    x="36"
                                    y={s.y}
                                    width="185"
                                    height="30"
                                    rx="8"
                                    fill="#0D1712"
                                    stroke="rgba(255,255,255,0.1)"
                                />
                                <circle cx="52" cy={s.y + 15} r="4.5" fill={s.color} />
                                <text x="66" y={s.y + 14} fill="#ECFDF5" fontSize="11" fontWeight="600" fontFamily="sans-serif">
                                    {s.name}
                                </text>
                                <text x="66" y={s.y + 25} fill="#64748B" fontSize="9" fontFamily="monospace">
                                    {s.sub}
                                </text>
                            </g>
                        ))}

                        {/* Middle Block: Dedicated Dosing Pump Screw Terminals */}
                        <text x="250" y="76" fill="#94A3B8" fontSize="10" fontWeight="700" fontFamily="sans-serif">
                            DEDICATED 2-PIN PUMP TERMINALS
                        </text>
                        {[
                            { x: 250, y: 88, id: 'P0', name: 'Nutrient A', color: '#34D399' },
                            { x: 368, y: 88, id: 'P1', name: 'Nutrient B', color: '#22D3EE' },
                            { x: 250, y: 164, id: 'P2', name: 'pH Down', color: '#A78BFA' },
                            { x: 368, y: 164, id: 'P3', name: 'Aux Pump', color: '#94A3B8' }
                        ].map((p, i) => (
                            <g key={i}>
                                <rect
                                    x={p.x}
                                    y={p.y}
                                    width="106"
                                    height="64"
                                    rx="10"
                                    fill="#0D1712"
                                    stroke="rgba(16,185,129,0.28)"
                                />
                                <text x={p.x + 12} y={p.y + 20} fill={p.color} fontSize="11" fontWeight="700" fontFamily="monospace">
                                    {p.id} · {p.name}
                                </text>
                                {/* Isolated 2-pin screw terminals (+ / -) */}
                                <circle cx={p.x + 34} cy={p.y + 44} r="8" fill="#060B08" stroke={p.color} strokeWidth="1.5" />
                                <text x={p.x + 31} y={p.y + 47.5} fill={p.color} fontSize="10" fontWeight="700" fontFamily="monospace">+</text>
                                <circle cx={p.x + 70} cy={p.y + 44} r="8" fill="#060B08" stroke="#64748B" strokeWidth="1.5" />
                                <text x={p.x + 67} y={p.y + 47.5} fill="#94A3B8" fontSize="10" fontWeight="700" fontFamily="monospace">-</text>
                            </g>
                        ))}

                        {/* Right Block: Main Pump 0.5A Limit + Power */}
                        <text x="502" y="76" fill="#F59E0B" fontSize="10" fontWeight="700" fontFamily="sans-serif">
                            MAIN PUMP PORT (≤ 0.5A)
                        </text>
                        <rect
                            x="502"
                            y="88"
                            width="186"
                            height="76"
                            rx="12"
                            fill="rgba(245,158,11,0.08)"
                            stroke="rgba(245,158,11,0.45)"
                            strokeWidth="1.5"
                        />
                        <text x="516" y="110" fill="#FCD34D" fontSize="12" fontWeight="700" fontFamily="sans-serif">
                            Main Circulation
                        </text>
                        <text x="516" y="128" fill="#FDE68A" fontSize="10" fontFamily="monospace">
                            MAX LOAD: 12V DC · 0.5A
                        </text>
                        <text x="516" y="146" fill="#94A3B8" fontSize="9.5" fontFamily="sans-serif">
                            Use ext. relay for AC pumps
                        </text>

                        {/* Aux Relays Box */}
                        <rect
                            x="502"
                            y="176"
                            width="186"
                            height="56"
                            rx="12"
                            fill="#0D1712"
                            stroke="rgba(255,255,255,0.1)"
                        />
                        <text x="516" y="198" fill="#ECFDF5" fontSize="11" fontWeight="700" fontFamily="sans-serif">
                            Expansion Bus
                        </text>
                        <text x="516" y="216" fill="#64748B" fontSize="9.5" fontFamily="monospace">
                            S0–S7 Valves · P0–P5 Aux
                        </text>
                    </svg>
                </div>

                {/* Critical Safety Rules */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                    <div className="p-4 rounded-xl bg-amber-500/10 border border-amber-500/30 flex items-start gap-3">
                        <AlertTriangle className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
                        <div>
                            <h3 className="text-sm font-bold text-amber-200">
                                {t('mainPumpRuleTitle')}
                            </h3>
                            <p className="text-xs text-amber-100/80 mt-1 leading-relaxed">
                                {t('mainPumpRuleDesc')}
                            </p>
                        </div>
                    </div>

                    <div className="p-4 rounded-xl bg-emerald-500/10 border border-emerald-500/25 flex items-start gap-3">
                        <ShieldAlert className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" />
                        <div>
                            <h3 className="text-sm font-bold text-emerald-200">
                                {t('dedicatedTerminalsTitle')}
                            </h3>
                            <p className="text-xs text-emerald-100/80 mt-1 leading-relaxed">
                                {t('dedicatedTerminalsDesc')}
                            </p>
                        </div>
                    </div>
                </div>
            </div>

            {/* 3-Step Quick Installation Checklist */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {checklist.map((item, idx) => (
                    <div key={idx} className="kalaa-card p-5 space-y-3">
                        <div className="flex items-center justify-between">
                            <span className="text-xs font-mono font-bold px-2.5 py-1 rounded-lg bg-emerald-500/15 text-emerald-300 border border-emerald-500/25">
                                {item.num}
                            </span>
                            {idx === 0 ? (
                                <Droplets className="w-4 h-4 text-violet-400" />
                            ) : idx === 1 ? (
                                <Zap className="w-4 h-4 text-cyan-400" />
                            ) : (
                                <Cpu className="w-4 h-4 text-emerald-400" />
                            )}
                        </div>
                        <h3 className="text-sm font-bold text-emerald-50">{item.title}</h3>
                        <p className="text-xs text-slate-400 leading-relaxed">{item.desc}</p>
                        <ul className="space-y-1.5 pt-2 border-t border-white/[0.06]">
                            {item.tips.map((tip, tidx) => (
                                <li key={tidx} className="flex items-start gap-2 text-[11px] text-slate-300">
                                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
                                    <span>{tip}</span>
                                </li>
                            ))}
                        </ul>
                    </div>
                ))}
            </div>
        </div>
    );
}
