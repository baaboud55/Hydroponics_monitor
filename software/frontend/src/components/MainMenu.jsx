import React, { useRef, useState } from 'react';
import { motion, useScroll, useTransform } from 'framer-motion';
import { Sprout, ArrowRight, Settings, Droplets, Droplet, Leaf, Activity } from 'lucide-react';
import { useLanguage } from '../contexts/LanguageContext';

// Use WebP images from the public folder for 10x faster loading
const homieImg = `${import.meta.env.BASE_URL}homie-system.webp`;
const lifestyleImg = `${import.meta.env.BASE_URL}lifestyle-kitchen.webp`;

function MinimalistButton({ children, onClick, primary }) {
    return (
        <motion.button
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.98 }}
            onClick={onClick}
            className={`group relative px-8 py-4 rounded-full transition-all flex border ${
                primary 
                ? 'bg-[#87A96B] text-white border-transparent hover:bg-[#7a9960] shadow-sm hover:shadow-md' 
                : 'bg-white/50 backdrop-blur-md text-[#333333] border-[#E5E5E5] hover:border-[#CCCCCC] hover:bg-white'
            }`}
        >
            <div className="flex items-center justify-center gap-3 font-medium text-lg w-full">
                {children}
            </div>
        </motion.button>
    );
}

// Reusable SVG Leader Line
const LeaderLine = ({ d, text, subtext, icon: Icon, progress, side = 'left' }) => {
    return (
        <motion.div 
            style={{ opacity: progress }}
            className={`absolute md:top-0 bottom-12 md:bottom-0 pointer-events-none flex flex-col justify-end md:justify-center z-30 w-[90%] md:w-auto max-w-sm px-0 md:px-4 mx-auto inset-x-0 md:mx-0
                ${side === 'left' ? 'md:left-[10%] md:right-auto md:items-end items-center text-center md:text-right' : 'md:right-[10%] md:left-auto md:items-start items-center text-center md:text-left'}
            `}
        >
            <div className="bg-white/95 md:bg-white/80 backdrop-blur-xl p-5 md:p-6 rounded-3xl shadow-2xl md:shadow-xl shadow-black/10 border border-white pointer-events-auto">
                <div className={`flex items-center gap-3 mb-3 justify-center ${side === 'left' ? 'md:justify-end rtl:md:justify-start' : 'md:justify-start rtl:md:justify-end'}`}>
                    <Icon className="w-6 h-6 text-[#87A96B] shrink-0" />
                    <h3 className="font-serif text-lg md:text-xl font-semibold text-[#333333]">{text}</h3>
                </div>
                <p className="text-[#666666] leading-relaxed text-sm bg-[#F9F9F7] md:bg-white/50 px-3 py-2 rounded-xl inline-block border border-black/5">
                    {subtext}
                </p>
            </div>
        </motion.div>
    );
};

export default function MainMenu({ onNavigate }) {
    const { t } = useLanguage();
    const [homieImgFailed, setHomieImgFailed] = useState(false);
    const [lifestyleImgFailed, setLifestyleImgFailed] = useState(false);
    
    // --- Scroll Math ---
    const targetRef = useRef(null);
    const { scrollYProgress } = useScroll({
        target: targetRef,
        offset: ["start start", "end end"]
    });

    // We map 0-1 scroll progress to different "scenes"
    // 0.00 - 0.25: Hero 
    // 0.25 - 0.50: Highlight Reservoir
    // 0.50 - 0.75: Highlight Pipes
    // 0.75 - 1.00: Highlight Pods
    
    // Transforms for Hero text fading out
    const heroOpacity = useTransform(scrollYProgress, [0, 0.2], [1, 0]);
    const heroY = useTransform(scrollYProgress, [0, 0.2], [0, -50]);

    // Product Image theatrical entrance
    const imageY = useTransform(scrollYProgress, [0, 0.2], [150, 0]);

    // Transforms for Layer Highlights
    const opacityReservoir = useTransform(scrollYProgress, [0.15, 0.25, 0.45, 0.55], [0, 1, 1, 0]);
    const opacityPipes = useTransform(scrollYProgress, [0.45, 0.55, 0.75, 0.85], [0, 1, 1, 0]);
    const opacityPods = useTransform(scrollYProgress, [0.75, 0.85, 0.95, 1.00], [0, 1, 1, 1]); // Keeping pods visible at very end
    
    // Subtle scale on main image as you scroll deep into it
    const imageScale = useTransform(scrollYProgress, [0, 1], [1, 1.05]);

    return (
        <div className="bg-[#F9F9F7] text-[#333333] font-sans selection:bg-[#87A96B]/30">
            
            {/* --- EXPLODED SCROLL container --- */}
            {/* The parent container is 400vh tall to allow a long scroll track */}
            <section ref={targetRef} className="relative h-[400vh] w-full">
                
                {/* The sticky frame holding the actual visual experience */}
                <div className="sticky top-0 h-screen w-full flex items-center justify-center overflow-hidden">
                    
                    {/* Background Soft Glow */}
                    <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[800px] h-[800px] bg-white rounded-full blur-[100px] pointer-events-none opacity-80" />

                    {/* Central Product Image (with graceful on-device fallback) */}
                    <motion.div 
                        style={{ scale: imageScale, y: imageY }}
                        className="relative z-10 w-[70%] md:w-[80%] max-w-[500px] drop-shadow-2xl -mt-6 md:mt-0"
                    >
                        {!homieImgFailed ? (
                            <img 
                                src={homieImg} 
                                alt="Kalaa A-Frame Hydroponic System" 
                                onError={() => setHomieImgFailed(true)}
                                className="w-full object-contain drop-shadow-2xl"
                            />
                        ) : (
                            <div className="w-full aspect-square rounded-[2.5rem] bg-gradient-to-br from-[#eef4e8] via-white to-[#e3edd8] border border-[#87A96B]/30 shadow-2xl flex flex-col items-center justify-center p-10 text-center">
                                <div className="w-24 h-24 rounded-3xl bg-[#87A96B]/15 border border-[#87A96B]/30 flex items-center justify-center mb-6">
                                    <Sprout className="w-12 h-12 text-[#87A96B]" />
                                </div>
                                <span className="font-serif text-4xl font-bold text-[#1A1A1A] mb-2">{t('brandName')}</span>
                                <span className="text-sm text-[#666666]">{t('smartGrowing')}</span>
                            </div>
                        )}
                    </motion.div>

                    {/* --- LAYER 1: HERO TEXT --- */}
                    <motion.div 
                        style={{ opacity: heroOpacity, y: heroY }}
                        className="absolute inset-x-0 top-[8%] flex flex-col items-center text-center px-6 z-20 pointer-events-none"
                    >
                        <span className="mb-4 inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#87A96B]/10 text-[#87A96B] text-sm font-semibold tracking-wide">
                            <Leaf className="w-4 h-4" /> {t('brandName')} • {t('smartGrowing')}
                        </span>
                        <h1 className="text-6xl md:text-8xl font-serif font-bold text-[#1A1A1A] tracking-tight leading-tight">
                            {t('heroTitle1')} <br />
                            <span className="italic font-light text-[#87A96B]">{t('heroTitle2')}</span>
                        </h1>
                    </motion.div>
                    
                    <motion.div 
                         style={{ opacity: heroOpacity }}
                         className="absolute bottom-12 inset-x-0 flex justify-center z-20 animate-bounce text-[#666666] text-xs font-bold tracking-[0.2em] uppercase pointer-events-none"
                    >
                        {t('scrollPrompt')}
                    </motion.div>

                    {/* --- LAYER 2: Reservoir --- */}
                    <LeaderLine 
                        progress={opacityReservoir}
                        text={t('feature1Title')}
                        subtext={t('feature1Sub')}
                        icon={Droplet}
                        side="left"
                    />

                    {/* --- LAYER 3: Pipes --- */}
                    <LeaderLine 
                        progress={opacityPipes}
                        text={t('feature2Title')}
                        subtext={t('feature2Sub')}
                        icon={Activity}
                        side="right"
                    />

                    {/* --- LAYER 4: Pods --- */}
                    <LeaderLine 
                        progress={opacityPods}
                        text={t('feature3Title')}
                        subtext={t('feature3Sub')}
                        icon={Sprout}
                        side="left"
                    />

                </div>
            </section>

            {/* --- LIFESTYLE INTEGRATION SECTION --- */}
            <section className="bg-white py-32 px-6 sm:px-12 relative overflow-hidden">
                <div className="max-w-7xl mx-auto grid grid-cols-1 lg:grid-cols-2 gap-16 items-center">
                    
                    <motion.div 
                        initial={{ opacity: 0, x: -50 }}
                        whileInView={{ opacity: 1, x: 0 }}
                        viewport={{ once: true, margin: "-100px" }}
                        transition={{ duration: 1, ease: "easeOut" }}
                        className="relative rounded-[2.5rem] overflow-hidden shadow-2xl bg-[#f0f0f0] aspect-[4/5] lg:aspect-square flex items-center justify-center"
                    >
                        {!lifestyleImgFailed ? (
                            <img 
                                src={lifestyleImg} 
                                alt="Kalaa farm to kitchen lifestyle" 
                                onError={() => setLifestyleImgFailed(true)}
                                className="absolute inset-0 w-full h-full object-cover"
                            />
                        ) : (
                            <div className="w-full h-full bg-gradient-to-br from-[#eef4e8] via-[#f9f9f7] to-[#dfebd4] flex flex-col items-center justify-center p-10 text-center gap-4">
                                <div className="flex items-center gap-4 text-[#87A96B]">
                                    <Droplets className="w-10 h-10" />
                                    <Sprout className="w-14 h-14" />
                                    <Leaf className="w-10 h-10" />
                                </div>
                                <p className="font-serif text-3xl font-bold text-[#1A1A1A]">{t('brandName')}</p>
                                <p className="text-sm text-[#666666] max-w-xs">{t('heroSub')}</p>
                            </div>
                        )}
                    </motion.div>

                    <motion.div 
                        initial={{ opacity: 0, y: 30 }}
                        whileInView={{ opacity: 1, y: 0 }}
                        viewport={{ once: true, margin: "-100px" }}
                        transition={{ duration: 1, delay: 0.2, ease: "easeOut" }}
                        className="flex flex-col gap-6"
                    >
                        <h2 className="text-5xl md:text-6xl font-serif font-bold text-[#1A1A1A] leading-tight">
                            {t('actionTitle')}
                        </h2>
                        <p className="text-xl text-[#666666] leading-relaxed max-w-xl mb-8">
                            {t('actionSub')}
                        </p>
                        
                        <div className="flex flex-col sm:flex-row gap-4 w-full">
                            <MinimalistButton onClick={() => onNavigate('visualizer')} primary>
                                {t('card1Btn')}
                                <ArrowRight className="w-5 h-5 group-hover:translate-x-1 rtl:group-hover:-translate-x-1 transition-transform rtl:-scale-x-100" />
                            </MinimalistButton>

                            <MinimalistButton onClick={() => onNavigate('hardware-guide')}>
                                <Settings className="w-5 h-5 text-[#87A96B]" />
                                {t('card2Btn')}
                            </MinimalistButton>
                        </div>
                    </motion.div>
                </div>
            </section>
        </div>
    );
}
