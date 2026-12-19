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
        <div className="space-y-4 text-start animate-kalaa-in">
            {/* Offline Port Map SVG Diagram */}
            <div className="kalaa-card p-4 sm:p-5 space-y-4">
                <div className="flex items-center gap-2.5">
                    <div className="w-8 h-8 rounded-xl bg-[#EAF3ED] border border-[#2D6A4F]/20 flex items-center justify-center text-[#1B4332]">
                        <Cpu className="w-4 h-4" />
                    </div>
                    <div>
                        <h2 className="text-sm sm:text-base font-bold text-[#1A241E]">
                            {t('wiringTitle')}
                        </h2>
                        <p className="text-xs text-[#5C6B61]">{t('wiringSub')}</p>
                    </div>
                </div>

                {/* Pure SVG Offline Controller Schematic (Warm Daylight Light Theme) */}
                <div className="kalaa-well p-3.5 sm:p-4 overflow-x-auto" dir="ltr">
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
                            rx="18"
                            fill="#FAF8F4"
                            stroke="#2D6A4F"
                            strokeOpacity="0.4"
                            strokeWidth="1.5"
                        />

                        {/* Title Strip */}
                        <text x="36" y="42" fill="#1A241E" fontSize="13" fontWeight="700" fontFamily="sans-serif">
                            KALAA CONTROLLER HUB · REV 2.0
                        </text>
                        <text x="580" y="42" fill="#1B4332" fontSize="11" fontWeight="700" fontFamily="monospace">
                            12V DC INPUT
                        </text>
                        <line x1="32" y1="54" x2="688" y2="54" stroke="#E6E2D8" strokeWidth="1" />

                        {/* Left Block: Sensor Inputs */}
                        <text x="36" y="76" fill="#5C6B61" fontSize="10" fontWeight="700" fontFamily="sans-serif">
                            SENSOR INPUTS (ISOLATED)
                        </text>
                        {[
                            { y: 88, name: 'pH Probe', sub: 'BNC · Analog', color: '#6D28D9' },
                            { y: 126, name: 'EC Probe', sub: 'BNC · 2-Ch', color: '#0E7490' },
                            { y: 164, name: 'Water Temp', sub: 'DS18B20 · 1-Wire', color: '#2D6A4F' },
                            { y: 202, name: 'Air / Level', sub: 'DHT + Float', color: '#64748B' }
                        ].map((s, i) => (
                            <g key={i}>
                                <rect
                                    x="36"
                                    y={s.y}
                                    width="185"
                                    height="30"
                                    rx="8"
                                    fill="#FFFFFF"
                                    stroke="#E6E2D8"
                                />
                                <circle cx="52" cy={s.y + 15} r="4.5" fill={s.color} />
                                <text x="66" y={s.y + 14} fill="#1A241E" fontSize="11" fontWeight="700" fontFamily="sans-serif">
                                    {s.name}
                                </text>
                                <text x="66" y={s.y + 25} fill="#5C6B61" fontSize="9" fontFamily="monospace">
                                    {s.sub}
                                </text>
                            </g>
                        ))}

                        {/* Middle Block: Dedicated Dosing Pump Screw Terminals */}
                        <text x="250" y="76" fill="#5C6B61" fontSize="10" fontWeight="700" fontFamily="sans-serif">
                            DEDICATED 2-PIN PUMP TERMINALS
                        </text>
                        {[
                            { x: 250, y: 88, id: 'P0', name: 'Nutrient A', color: '#1B4332' },
                            { x: 368, y: 88, id: 'P1', name: 'Nutrient B', color: '#0E7490' },
                            { x: 250, y: 164, id: 'P2', name: 'pH Down', color: '#6D28D9' },
                            { x: 368, y: 164, id: 'P3', name: 'Aux Pump', color: '#5C6B61' }
                        ].map((p, i) => (
                            <g key={i}>
                                <rect
                                    x={p.x}
                                    y={p.y}
                                    width="106"
                                    height="64"
                                    rx="10"
                                    fill="#FFFFFF"
                                    stroke="#D7D2C6"
                                />
                                <text x={p.x + 10} y={p.y + 20} fill={p.color} fontSize="10.5" fontWeight="700" fontFamily="monospace">
                                    {p.id} · {p.name}
                                </text>
                                {/* Isolated 2-pin screw terminals (+ / -) */}
                                <circle cx={p.x + 34} cy={p.y + 44} r="8" fill="#F2EFE9" stroke={p.color} strokeWidth="1.5" />
                                <text x={p.x + 31} y={p.y + 47.5} fill={p.color} fontSize="10" fontWeight="700" fontFamily="monospace">+</text>
                                <circle cx={p.x + 70} cy={p.y + 44} r="8" fill="#F2EFE9" stroke="#94A3B8" strokeWidth="1.5" />
                                <text x={p.x + 67} y={p.y + 47.5} fill="#5C6B61" fontSize="10" fontWeight="700" fontFamily="monospace">-</text>
                            </g>
                        ))}

                        {/* Right Block: Main Pump 0.5A Limit + Power */}
                        <text x="502" y="76" fill="#B45309" fontSize="10" fontWeight="700" fontFamily="sans-serif">
                            MAIN PUMP PORT (≤ 0.5A)
                        </text>
                        <rect
                            x="502"
                            y="88"
                            width="186"
                            height="76"
                            rx="12"
                            fill="#FEF3C7"
                            stroke="#D97706"
                            strokeOpacity="0.55"
                            strokeWidth="1.5"
                        />
                        <text x="516" y="110" fill="#92400E" fontSize="12" fontWeight="700" fontFamily="sans-serif">
                            Main Circulation
                        </text>
                        <text x="516" y="128" fill="#B45309" fontSize="10" fontWeight="700" fontFamily="monospace">
                            MAX LOAD: 12V DC · 0.5A
                        </text>
                        <text x="516" y="146" fill="#78350F" fontSize="9.5" fontFamily="sans-serif">
                            Use ext. relay for AC pumps
                        </text>

                        {/* Aux Relays Box */}
                        <rect
                            x="502"
                            y="176"
                            width="186"
                            height="56"
                            rx="12"
                            fill="#FFFFFF"
                            stroke="#E6E2D8"
                        />
                        <text x="516" y="198" fill="#1A241E" fontSize="11" fontWeight="700" fontFamily="sans-serif">
                            Expansion Bus
                        </text>
                        <text x="516" y="216" fill="#5C6B61" fontSize="9.5" fontFamily="monospace">
                            S0–S7 Valves · P0–P5 Aux
                        </text>
                    </svg>
                </div>

                {/* Critical Safety Rules */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    <div className="p-3.5 rounded-xl bg-[#FEF3C7]/75 border border-[#D97706]/30 flex items-start gap-2.5">
                        <AlertTriangle className="w-4 h-4 text-[#B45309] shrink-0 mt-0.5" />
                        <div>
                            <h3 className="text-xs sm:text-sm font-bold text-[#92400E]">
                                {t('mainPumpRuleTitle')}
                            </h3>
                            <p className="text-xs text-[#78350F] mt-1 leading-relaxed">
                                {t('mainPumpRuleDesc')}
                            </p>
                        </div>
                    </div>

                    <div className="p-3.5 rounded-xl bg-[#EAF3ED] border border-[#2D6A4F]/25 flex items-start gap-2.5">
                        <ShieldAlert className="w-4 h-4 text-[#1B4332] shrink-0 mt-0.5" />
                        <div>
                            <h3 className="text-xs sm:text-sm font-bold text-[#1B4332]">
                                {t('dedicatedTerminalsTitle')}
                            </h3>
                            <p className="text-xs text-[#2D503E] mt-1 leading-relaxed">
                                {t('dedicatedTerminalsDesc')}
                            </p>
                        </div>
                    </div>
                </div>
            </div>

            {/* 3-Step Quick Installation Checklist */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
                {checklist.map((item, idx) => (
                    <div key={idx} className="kalaa-card p-4 space-y-2.5">
                        <div className="flex items-center justify-between">
                            <span className="text-xs font-mono font-bold px-2 py-0.5 rounded-lg bg-[#EAF3ED] text-[#1B4332] border border-[#2D6A4F]/20">
                                {item.num}
                            </span>
                            {idx === 0 ? (
                                <Droplets className="w-4 h-4 text-[#6D28D9]" />
                            ) : idx === 1 ? (
                                <Zap className="w-4 h-4 text-[#0E7490]" />
                            ) : (
                                <Cpu className="w-4 h-4 text-[#1B4332]" />
                            )}
                        </div>
                        <h3 className="text-sm font-bold text-[#1A241E]">{item.title}</h3>
                        <p className="text-xs text-[#5C6B61] leading-relaxed">{item.desc}</p>
                        <ul className="space-y-1.5 pt-2 border-t border-[#E6E2D8]">
                            {item.tips.map((tip, tidx) => (
                                <li key={tidx} className="flex items-start gap-1.5 text-[11px] text-[#3E4C43]">
                                    <CheckCircle2 className="w-3.5 h-3.5 text-[#15803D] shrink-0 mt-0.5" />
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
