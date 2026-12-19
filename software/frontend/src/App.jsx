import React, { useState, useEffect, Suspense, lazy } from 'react';
import PlantSelector, { PLANT_TYPES } from './components/PlantSelector';
import SystemVisualizer from './components/SystemVisualizer';
import AdminPinModal, { isAdminSessionUnlocked, setAdminSessionUnlocked } from './components/AdminPinModal';
import { Home, Settings, Activity, Globe, BarChart2, Sliders, Lock } from 'lucide-react';
import { useWebSocket } from './hooks/useWebSocket';
import { useLanguage } from './contexts/LanguageContext';
import { api, normalizeConfig, isGithubPages } from './services/api';

// Lazy load non-critical components for fast initial render
const Dashboard = lazy(() => import('./components/Dashboard'));
const ParameterConfig = lazy(() => import('./components/ParameterConfig'));
const AutomationStatus = lazy(() => import('./components/AutomationStatus'));
const MainMenu = lazy(() => import('./components/MainMenu'));
const HardwareGuide = lazy(() => import('./components/HardwareGuide'));
const CalibrationWizard = lazy(() => import('./components/CalibrationWizard'));
const HistoricalData = lazy(() => import('./components/HistoricalData'));

function App() {
    const { t, lang, toggleLanguage } = useLanguage();
    const [viewMode, setViewMode] = useState(() => {
        // Explicit override for testing
        const params = new URLSearchParams(window.location.search);
        if (params.has('demo')) return params.get('demo') === 'true' ? 'main-menu' : 'visualizer';

        // Intelligent Routing:
        // - GitHub Pages (Public site) -> Marketing Demo
        // - Localhost / IP (Actual Hardware Appliance) -> App Dashboard
        const hostname = window.location.hostname;
        if (hostname.includes('github.io')) {
            return 'main-menu';
        }
        return 'visualizer';
    }); // 'main-menu' | 'visualizer' | 'technical' | 'hardware-guide' | 'calibration'

    const [selectedPlant, setSelectedPlant] = useState(null);
    const [pendingAdminView, setPendingAdminView] = useState(null);
    const [activeTab, setActiveTab] = useState('dashboard');

    // Single WebSocket/Polling connection shared across all components
    const { data: systemData, isConnected } = useWebSocket();

    // Synchronize selected crop with the ESP32 / Python Backend (Single Source of Truth)
    useEffect(() => {
        if (systemData) {
            const activeCropId = systemData?.automation_status?.active_crop || systemData?.automation_config?.active_crop;
            if (activeCropId) {
                const crop = PLANT_TYPES.find(p => p.id === activeCropId);
                if (crop && (!selectedPlant || selectedPlant.id !== crop.id)) {
                    setSelectedPlant(crop);
                }
            }
        }
    }, [systemData, selectedPlant]);

    const tabs = [
        { id: 'dashboard', label: t('tabDashboard'), icon: Home },
        { id: 'automation', label: t('tabAutomation'), icon: Activity },
        { id: 'history', label: t('tabHistory'), icon: BarChart2 },
        { id: 'config', label: t('tabConfig'), icon: Settings }
    ];

    // Protected navigation guard for Technical & Calibration views
    const navigateView = (nextMode) => {
        const isProtectedTarget = nextMode === 'technical' || nextMode === 'calibration';
        const isFromConsumer = viewMode !== 'technical' && viewMode !== 'calibration';

        if (isProtectedTarget && isFromConsumer && !isAdminSessionUnlocked()) {
            setPendingAdminView(nextMode);
            return;
        }
        setViewMode(nextMode);
    };

    const handlePinUnlock = () => {
        const target = pendingAdminView || 'technical';
        setPendingAdminView(null);
        setViewMode(target);
    };

    const handleLockAdmin = () => {
        setAdminSessionUnlocked(false);
        setViewMode('visualizer');
    };

    // Handle plant selection and sync with ESP32 / Python backend autopilot
    const handlePlantSelection = async (plant) => {
        setSelectedPlant(plant);
        if (plant) {
            try {
                // Fetch and normalize current config across ESP32 and Python schemas
                // so tolerance and enabled flags are preserved with zero undefined fields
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
                console.log(`Autopilot synced for ${plant.name}: pH ${plant.targetPh}, EC ${plant.targetEc}`);
            } catch (error) {
                console.error('Failed to sync targets to backend', error);
            }
        } else {
            try {
                await api.setActiveCrop('');
            } catch (e) {
                console.error('Failed to clear crop on backend', e);
            }
        }
    };

    // -- MAIN MENU VIEW --
    let content;
    if (viewMode === 'main-menu') {
        content = <MainMenu onNavigate={navigateView} />;
    }

    // -- HARDWARE GUIDE VIEW --
    else if (viewMode === 'hardware-guide') {
        content = <HardwareGuide onNavigate={navigateView} />;
    }

    // -- CALIBRATION WIZARD VIEW --
    else if (viewMode === 'calibration') {
        content = <CalibrationWizard onBack={() => setViewMode('technical')} systemData={systemData} />;
    }

    // -- CONSUMER VIEW (The "WOW" Experience) --
    else if (viewMode === 'consumer' || viewMode === 'visualizer') {
        content = (
            <div className="relative min-h-screen bg-slate-950">
                {!selectedPlant ? (
                    <PlantSelector
                        onSelectPlant={handlePlantSelection}
                        onBackToMenu={() => navigateView('main-menu')}
                        onTechView={() => navigateView('technical')}
                    />
                ) : (
                    <SystemVisualizer
                        plant={selectedPlant}
                        onBack={() => handlePlantSelection(null)}
                        onTechView={() => navigateView('technical')}
                        systemData={systemData}
                        isConnected={isConnected}
                    />
                )}
            </div>
        );
    }

    // -- TECHNICAL VIEW (Admin Dashboard) --
    else {
        content = (
            <div className="min-h-screen bg-gray-50 flex flex-col">
                {/* Tech Navigation */}
                <nav className="bg-white border-b border-gray-200 sticky top-0 z-10 w-full">
                    <div className="mx-auto px-4">
                        <div className="flex items-center justify-between h-16 w-full gap-2">
                            <div className="flex items-center gap-3 min-w-0">
                                <h1 className="text-lg sm:text-xl font-bold text-gray-900 truncate">{t('adminTitle')}</h1>
                                <button
                                    onClick={() => { setViewMode('visualizer'); setSelectedPlant(null); }}
                                    className="text-xs font-semibold px-2.5 py-1 bg-emerald-100 text-emerald-700 rounded-md hover:bg-emerald-200 shrink-0"
                                >
                                    <span className="transform rtl:-scale-x-100 inline-block">&larr;</span> {t('backToVisualizer')}
                                </button>
                            </div>
                            <div className="flex items-center gap-1.5 sm:gap-2">
                                {tabs.map(tab => (
                                    <button
                                        key={tab.id}
                                        onClick={() => setActiveTab(tab.id)}
                                        className={`flex items-center gap-2 px-2.5 sm:px-3 py-1.5 rounded-lg font-medium text-sm transition-all ${activeTab === tab.id
                                            ? 'bg-blue-600 text-white shadow-sm'
                                            : 'text-gray-600 hover:bg-gray-100'
                                            }`}
                                    >
                                        <tab.icon className="w-4 h-4" />
                                        <span className="hidden md:inline">{tab.label}</span>
                                    </button>
                                ))}
                                <button
                                    onClick={() => navigateView('calibration')}
                                    className="flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-lg font-medium text-sm text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 transition-all"
                                    title={t('calibrationBtn')}
                                >
                                    <Sliders className="w-4 h-4" />
                                    <span className="hidden lg:inline">{t('calibrationBtn')}</span>
                                </button>
                                {!isGithubPages && (
                                    <button
                                        onClick={handleLockAdmin}
                                        className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg font-medium text-xs text-gray-600 hover:text-gray-900 hover:bg-gray-100 border border-gray-200 transition-all"
                                        title={t('lockAdmin')}
                                    >
                                        <Lock className="w-3.5 h-3.5" />
                                        <span className="hidden xl:inline">{t('lockAdmin')}</span>
                                    </button>
                                )}
                            </div>
                        </div>
                    </div>
                </nav>

                {/* Tech Content */}
                <main className="pb-16">
                    {activeTab === 'dashboard' && (
                        <Dashboard systemData={systemData} isConnected={isConnected} />
                    )}
                    {activeTab === 'automation' && (
                        <div className="mx-auto px-4 py-6 w-full max-w-2xl">
                            <AutomationStatus systemData={systemData} />
                        </div>
                    )}
                    {activeTab === 'history' && (
                        <div className="mx-auto px-4 py-6 w-full max-w-4xl">
                            <HistoricalData />
                        </div>
                    )}
                    {activeTab === 'config' && (
                        <ParameterConfig
                            systemData={systemData}
                            onLaunchWizard={() => {
                                handlePlantSelection(null);
                                setViewMode('main-menu');
                            }}
                        />
                    )}
                </main>
            </div>
        );
    }

    return (
        <>
            {/* Admin PIN Gate Modal */}
            <AdminPinModal
                isOpen={Boolean(pendingAdminView)}
                onUnlock={handlePinUnlock}
                onCancel={() => setPendingAdminView(null)}
            />

            {/* Global Language Toggle (Bottom End to avoid header collisions) */}
            <button
                onClick={toggleLanguage}
                className="fixed bottom-6 end-6 z-[100] flex items-center gap-2 px-4 py-2 rounded-full border border-slate-700 bg-slate-900/90 hover:bg-slate-800 text-sm font-medium text-slate-300 transition-colors shadow-2xl backdrop-blur-md"
                title="Toggle Language"
            >
                <Globe className="w-4 h-4" />
                {lang === 'en' ? 'عربي' : 'English'}
            </button>

            {/* Global Firmware Version Indicator */}
            <div className="fixed bottom-6 start-6 z-[100] px-4 py-2 rounded-full border border-slate-700 bg-slate-900/90 text-sm font-medium transition-colors shadow-2xl backdrop-blur-md flex items-center gap-2">
                <div className={`w-2 h-2 rounded-full ${systemData?.firmware_version ? 'bg-emerald-500' : 'bg-amber-500 animate-pulse'}`}></div>
                <span className={systemData?.firmware_version ? 'text-emerald-400' : 'text-amber-400'}>
                    {t('firmwareLabel')}: {systemData?.firmware_version || t('connecting')}
                </span>
            </div>

            <Suspense fallback={
                <div className="min-h-screen bg-slate-950 flex flex-col items-center justify-center p-6 text-center text-emerald-500">
                    <div className="w-12 h-12 border-4 border-emerald-500 border-t-transparent rounded-full animate-spin mb-4"></div>
                    <p className="font-semibold text-lg animate-pulse">{t('loadingApp')}</p>
                </div>
            }>
                {content}
            </Suspense>
        </>
    );
}

export default App;
