import React, { useState, useEffect, Suspense, lazy } from 'react';
import {
    Sprout,
    BarChart2,
    SlidersHorizontal,
    FlaskConical,
    Globe,
    Lock
} from 'lucide-react';
import { PLANT_TYPES } from './components/PlantSelector';
import SystemVisualizer from './components/SystemVisualizer';
import AdminPinModal, {
    isAdminSessionUnlocked,
    setAdminSessionUnlocked
} from './components/AdminPinModal';
import { useWebSocket } from './hooks/useWebSocket';
import { useLanguage } from './contexts/LanguageContext';
import { api, normalizeConfig, isGithubPages } from './services/api';

// Lazy load secondary sections for fast initial render on ESP32 LittleFS
const HistoricalData = lazy(() => import('./components/HistoricalData'));
const AutomationStatus = lazy(() => import('./components/AutomationStatus'));
const ControlPanel = lazy(() => import('./components/ControlPanel'));
const ParameterConfig = lazy(() => import('./components/ParameterConfig'));
const CalibrationWizard = lazy(() => import('./components/CalibrationWizard'));

function KalaaLogoMark() {
    return (
        <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-emerald-500/20 to-emerald-950/80 border border-emerald-400/30 flex items-center justify-center shadow-lg shadow-emerald-950/60 shrink-0">
            <svg viewBox="0 0 32 32" className="w-5 h-5" aria-hidden="true">
                <path
                    d="M16 4.5C10.5 9.8 7.5 14.3 7.5 18.6a8.5 8.5 0 0 0 17 0c0-4.3-3-8.8-8.5-14.1Z"
                    fill="#10B981"
                />
                <path
                    d="M16 11.5v11.5M16 17.5l3.5-2.8M16 20l-3.2-2.5"
                    stroke="#060B08"
                    strokeWidth="1.8"
                    strokeLinecap="round"
                />
            </svg>
        </div>
    );
}

function App() {
    const { t, lang, toggleLanguage } = useLanguage();
    const [activeSection, setActiveSection] = useState('garden'); // 'garden' | 'insights' | 'controls' | 'lab'
    const [selectedPlant, setSelectedPlant] = useState(PLANT_TYPES[0]);
    const [pendingSection, setPendingSection] = useState(null);
    const [adminUnlocked, setAdminUnlocked] = useState(() => isAdminSessionUnlocked());
    const [sessionHistory, setSessionHistory] = useState([]);

    const { data: systemData, isConnected } = useWebSocket();

    // Sync active crop from ESP32 / backend (single source of truth)
    useEffect(() => {
        if (!systemData) return;
        const activeCropId =
            systemData?.automation_status?.active_crop ||
            systemData?.automation_config?.active_crop;
        if (activeCropId) {
            const matched = PLANT_TYPES.find((p) => p.id === activeCropId);
            if (matched && matched.id !== selectedPlant?.id) {
                setSelectedPlant(matched);
            }
        }
    }, [systemData, selectedPlant]);

    // Maintain rolling in-session telemetry buffer so Insights always renders live curves
    useEffect(() => {
        if (!systemData) return;
        if (systemData.ph == null && systemData.ec == null) return;

        const point = {
            timeLabel: new Date().toLocaleTimeString([], {
                hour: '2-digit',
                minute: '2-digit',
                second: '2-digit'
            }),
            ph: systemData.ph != null ? Number(systemData.ph) : null,
            ec: systemData.ec != null ? Number(systemData.ec) : null,
            water_temp:
                (systemData.water_temp ?? systemData.waterTemp) != null
                    ? Number(systemData.water_temp ?? systemData.waterTemp)
                    : null,
            air_temp:
                (systemData.air_temp ?? systemData.airTemp) != null
                    ? Number(systemData.air_temp ?? systemData.airTemp)
                    : null
        };

        setSessionHistory((prev) => {
            const next = [...prev, point];
            return next.length > 120 ? next.slice(next.length - 120) : next;
        });
    }, [systemData]);

    const handleNavigate = (sectionId) => {
        const isProtected = sectionId === 'controls' || sectionId === 'lab';
        if (isProtected && !adminUnlocked && !isAdminSessionUnlocked()) {
            setPendingSection(sectionId);
            return;
        }
        setActiveSection(sectionId);
    };

    const handlePinUnlock = () => {
        setAdminUnlocked(true);
        const target = pendingSection || 'controls';
        setPendingSection(null);
        setActiveSection(target);
    };

    const handleLockAdmin = () => {
        setAdminSessionUnlocked(false);
        setAdminUnlocked(false);
        if (activeSection === 'controls' || activeSection === 'lab') {
            setActiveSection('garden');
        }
    };

    const handlePlantSelection = async (plant) => {
        if (!plant) return;
        setSelectedPlant(plant);
        try {
            const rawConfig = await api.getConfig();
            const normalized = normalizeConfig(rawConfig);

            await api.updateParameter('ph', {
                target: plant.targetPh,
                tolerance: normalized.ph.tolerance,
                enabled: normalized.ph.enabled
            });
            await api.updateParameter('ec', {
                target: plant.targetEc,
                tolerance: normalized.ec.tolerance,
                enabled: normalized.ec.enabled
            });
            await api.setActiveCrop(plant.id);
        } catch (error) {
            console.error('Failed to sync crop targets:', error);
        }
    };

    const navItems = [
        { id: 'garden', label: t('navGarden'), icon: Sprout, locked: false },
        { id: 'insights', label: t('navInsights'), icon: BarChart2, locked: false },
        { id: 'controls', label: t('navControls'), icon: SlidersHorizontal, locked: !adminUnlocked },
        { id: 'lab', label: t('navLab'), icon: FlaskConical, locked: !adminUnlocked }
    ];

    const fwVersion = systemData?.firmware_version;

    return (
        <div className="min-h-screen flex flex-col text-emerald-50">
            {/* Admin PIN Gate Modal */}
            <AdminPinModal
                isOpen={Boolean(pendingSection)}
                onUnlock={handlePinUnlock}
                onCancel={() => setPendingSection(null)}
            />

            {/* UNIFIED STICKY GLASS TOP BAR */}
            <header className="sticky top-0 z-40 bg-[#060B08]/85 border-b border-emerald-500/15 backdrop-blur-xl">
                <div className="max-w-5xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
                    {/* Brand Mark */}
                    <button
                        type="button"
                        onClick={() => setActiveSection('garden')}
                        className="flex items-center gap-2.5 text-start group shrink-0"
                    >
                        <KalaaLogoMark />
                        <div className="leading-tight">
                            <div className="text-base sm:text-lg font-extrabold tracking-tight text-emerald-50 group-hover:text-emerald-300 transition-colors">
                                {t('brandName')}
                            </div>
                            <div className="text-[10px] font-medium text-slate-400 hidden sm:block">
                                {t('smartHydroponics')}
                            </div>
                        </div>
                    </button>

                    {/* Desktop Segmented Pill Navigation */}
                    <nav
                        className="hidden md:flex items-center p-1 rounded-2xl bg-[#0D1712]/90 border border-white/[0.08]"
                        aria-label="Primary"
                    >
                        {navItems.map((item) => {
                            const active = activeSection === item.id;
                            return (
                                <button
                                    key={item.id}
                                    type="button"
                                    onClick={() => handleNavigate(item.id)}
                                    className={`px-3.5 py-2 rounded-xl text-xs font-semibold transition-all flex items-center gap-2 ${
                                        active
                                            ? 'bg-emerald-500 text-[#060B08] shadow-md shadow-emerald-950/60'
                                            : 'text-slate-400 hover:text-emerald-100 hover:bg-white/[0.04]'
                                    }`}
                                >
                                    <item.icon className="w-3.5 h-3.5 shrink-0" />
                                    <span>{item.label}</span>
                                    {item.locked && (
                                        <Lock className="w-3 h-3 opacity-60 shrink-0" />
                                    )}
                                </button>
                            );
                        })}
                    </nav>

                    {/* Right Utility Controls */}
                    <div className="flex items-center gap-2 shrink-0">
                        {/* Unified Live / Demo / Offline Status Pill */}
                        {isGithubPages ? (
                            <div className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-full bg-amber-500/10 border border-amber-500/30 text-[11px] font-semibold text-amber-300">
                                <span className="w-2 h-2 rounded-full bg-amber-400 animate-pulse" />
                                <span>{t('statusDemo')}</span>
                            </div>
                        ) : isConnected ? (
                            <div className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-full bg-emerald-500/10 border border-emerald-500/25 text-[11px] font-semibold text-emerald-300">
                                <span className="w-2 h-2 rounded-full bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.9)] animate-pulse" />
                                <span className="tabular-nums">
                                    {t('statusLive')}
                                    {fwVersion ? ` · v${fwVersion}` : ''}
                                </span>
                            </div>
                        ) : (
                            <div className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-full bg-rose-500/10 border border-rose-500/25 text-[11px] font-semibold text-rose-300">
                                <span className="w-2 h-2 rounded-full bg-rose-400" />
                                <span>{t('statusOffline')}</span>
                            </div>
                        )}

                        {/* Compact Language Toggle */}
                        <button
                            type="button"
                            onClick={toggleLanguage}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-white/[0.05] hover:bg-white/[0.1] border border-white/[0.08] text-xs font-semibold text-emerald-100 transition-colors"
                            title="Switch Language"
                        >
                            <Globe className="w-3.5 h-3.5 text-emerald-400" />
                            <span>{lang === 'en' ? 'عربي' : 'EN'}</span>
                        </button>

                        {/* Instant Admin Re-Lock Button (Hardware Mode) */}
                        {!isGithubPages && adminUnlocked && (
                            <button
                                type="button"
                                onClick={handleLockAdmin}
                                className="p-2 rounded-xl bg-white/[0.05] hover:bg-rose-500/15 border border-white/[0.08] hover:border-rose-500/30 text-slate-300 hover:text-rose-300 transition-colors"
                                title={t('lockAdmin')}
                                aria-label={t('lockAdmin')}
                            >
                                <Lock className="w-3.5 h-3.5" />
                            </button>
                        )}
                    </div>
                </div>
            </header>

            {/* MAIN CONTENT STAGE */}
            <main className="flex-1 w-full max-w-5xl mx-auto px-4 sm:px-6 pt-5 sm:pt-7 pb-24 md:pb-12">
                <Suspense
                    fallback={
                        <div className="min-h-[55vh] flex flex-col items-center justify-center gap-3 text-emerald-400">
                            <div className="w-10 h-10 border-[3px] border-emerald-500 border-t-transparent rounded-full animate-spin" />
                            <p className="text-sm font-semibold text-slate-300">{t('loadingApp')}</p>
                        </div>
                    }
                >
                    {activeSection === 'garden' && (
                        <SystemVisualizer
                            plant={selectedPlant}
                            onSelectPlant={handlePlantSelection}
                            systemData={systemData}
                            isConnected={isConnected}
                        />
                    )}

                    {activeSection === 'insights' && (
                        <div className="space-y-5 sm:space-y-6 animate-kalaa-in">
                            <HistoricalData sessionHistory={sessionHistory} />
                            <AutomationStatus systemData={systemData} />
                        </div>
                    )}

                    {activeSection === 'controls' && (
                        <div className="space-y-6 animate-kalaa-in">
                            <ControlPanel systemData={systemData} />
                            <ParameterConfig systemData={systemData} />
                        </div>
                    )}

                    {activeSection === 'lab' && (
                        <CalibrationWizard systemData={systemData} />
                    )}
                </Suspense>
            </main>

            {/* MOBILE FROSTED BOTTOM NAVIGATION BAR */}
            <nav
                className="md:hidden fixed bottom-0 inset-x-0 z-40 bg-[#0A130E]/95 border-t border-white/10 backdrop-blur-xl pb-[env(safe-area-inset-bottom)]"
                aria-label="Mobile Navigation"
            >
                <div className="grid grid-cols-4 px-2 py-1.5">
                    {navItems.map((item) => {
                        const active = activeSection === item.id;
                        return (
                            <button
                                key={item.id}
                                type="button"
                                onClick={() => handleNavigate(item.id)}
                                className={`relative flex flex-col items-center justify-center gap-1 py-2 rounded-xl transition-all ${
                                    active
                                        ? 'text-emerald-400 bg-emerald-500/10'
                                        : 'text-slate-400 hover:text-emerald-100'
                                }`}
                            >
                                <div className="relative">
                                    <item.icon className="w-5 h-5" />
                                    {item.locked && (
                                        <Lock className="w-2.5 h-2.5 text-amber-400 absolute -top-1 -end-1.5" />
                                    )}
                                </div>
                                <span className="text-[10px] font-semibold leading-none truncate max-w-[72px]">
                                    {item.label}
                                </span>
                            </button>
                        );
                    })}
                </div>
            </nav>
        </div>
    );
}

export default App;
