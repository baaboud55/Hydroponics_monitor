import React, { useState, useEffect, useRef } from 'react';
import { Lock, X, ShieldCheck, KeyRound } from 'lucide-react';
import { useLanguage } from '../contexts/LanguageContext';
import { isGithubPages } from '../services/api';

export const PIN_STORAGE_KEY = 'kalaa_admin_pin';
export const PIN_SESSION_KEY = 'kalaa_admin_unlocked';
export const DEFAULT_ADMIN_PIN = '1234';

export function getStoredAdminPin() {
    try {
        const stored = localStorage.getItem(PIN_STORAGE_KEY);
        return stored && /^\d{4}$/.test(stored) ? stored : DEFAULT_ADMIN_PIN;
    } catch {
        return DEFAULT_ADMIN_PIN;
    }
}

export function setStoredAdminPin(newPin) {
    if (!/^\d{4}$/.test(newPin)) return false;
    try {
        localStorage.setItem(PIN_STORAGE_KEY, newPin);
        return true;
    } catch {
        return false;
    }
}

export function isAdminSessionUnlocked() {
    if (isGithubPages) return true;
    try {
        return sessionStorage.getItem(PIN_SESSION_KEY) === 'true';
    } catch {
        return false;
    }
}

export function setAdminSessionUnlocked(unlocked) {
    try {
        if (unlocked) {
            sessionStorage.setItem(PIN_SESSION_KEY, 'true');
        } else {
            sessionStorage.removeItem(PIN_SESSION_KEY);
        }
    } catch {
        // Ignore storage errors in restricted contexts
    }
}

export default function AdminPinModal({ isOpen, onUnlock, onCancel }) {
    const { t } = useLanguage();
    const [pin, setPin] = useState('');
    const [error, setError] = useState('');
    const inputRef = useRef(null);

    useEffect(() => {
        if (isOpen) {
            setPin('');
            setError('');
            setTimeout(() => inputRef.current?.focus(), 60);
        }
    }, [isOpen]);

    if (!isOpen) return null;

    const verifyPin = (candidate) => {
        if (candidate === getStoredAdminPin()) {
            setAdminSessionUnlocked(true);
            setError('');
            setPin('');
            onUnlock();
        } else {
            setError(t('wrongPin'));
            setPin('');
        }
    };

    const handleChange = (e) => {
        const digits = e.target.value.replace(/\D/g, '').slice(0, 4);
        setPin(digits);
        setError('');
        if (digits.length === 4) {
            verifyPin(digits);
        }
    };

    const handleSubmit = (e) => {
        e.preventDefault();
        verifyPin(pin);
    };

    return (
        <div
            className="fixed inset-0 z-[120] flex items-center justify-center p-4 bg-[#1A241E]/40 backdrop-blur-sm animate-kalaa-in"
            role="dialog"
            aria-modal="true"
            aria-labelledby="admin-pin-title"
        >
            <div className="w-full max-w-sm bg-white border border-[#E6E2D8] rounded-3xl shadow-2xl p-6 text-[#1A241E] relative">
                <button
                    type="button"
                    onClick={onCancel}
                    className="absolute top-4 end-4 p-2 rounded-full text-[#5C6B61] hover:text-[#1A241E] hover:bg-[#F2EFE9] transition-colors"
                    aria-label={t('cancelBtn')}
                >
                    <X className="w-4 h-4" />
                </button>

                <div className="flex flex-col items-center text-center mb-5">
                    <div className="w-12 h-12 rounded-2xl bg-[#EAF3ED] border border-[#2D6A4F]/20 text-[#1B4332] flex items-center justify-center mb-3.5">
                        <Lock className="w-5 h-5" />
                    </div>
                    <h2 id="admin-pin-title" className="text-lg font-extrabold text-[#1A241E] tracking-tight">
                        {t('adminPinTitle')}
                    </h2>
                    <p className="text-xs text-[#5C6B61] mt-1 leading-relaxed">
                        {t('adminPinDesc')}
                    </p>
                </div>

                {isGithubPages && (
                    <div className="mb-4 p-3 rounded-xl bg-[#FEF3C7] border border-[#D97706]/25 flex items-center justify-between gap-2 text-xs">
                        <span className="text-[#B45309] font-semibold flex items-center gap-1.5">
                            <KeyRound className="w-4 h-4 shrink-0" />
                            {t('demoPinHint')}
                        </span>
                        <button
                            type="button"
                            onClick={() => verifyPin(DEFAULT_ADMIN_PIN)}
                            className="px-2.5 py-1 rounded-lg bg-white hover:bg-[#FFFBEB] border border-[#D97706]/30 text-[#B45309] font-bold transition-colors"
                        >
                            {t('useDemoPin')}
                        </button>
                    </div>
                )}

                <form onSubmit={handleSubmit} className="space-y-4">
                    <div>
                        <input
                            ref={inputRef}
                            type="password"
                            inputMode="numeric"
                            pattern="\d{4}"
                            maxLength={4}
                            value={pin}
                            onChange={handleChange}
                            placeholder={t('enterPinPlaceholder')}
                            dir="ltr"
                            className="w-full px-4 py-3 rounded-2xl bg-[#F2EFE9] focus:bg-white border border-[#E6E2D8] focus:border-[#1B4332] focus:ring-2 focus:ring-[#1B4332]/15 outline-none text-center text-2xl font-mono tracking-[0.6em] text-[#1A241E] placeholder-[#9CA7A0] tabular-nums transition-colors"
                        />
                        {error && (
                            <p className="mt-2 text-xs text-[#BE123C] text-center font-semibold">
                                {error}
                            </p>
                        )}
                    </div>

                    <div className="flex gap-2.5 pt-1">
                        <button
                            type="button"
                            onClick={onCancel}
                            className="flex-1 py-2.5 px-4 rounded-xl bg-[#F2EFE9] hover:bg-[#E6E2D8] text-[#1A241E] font-semibold text-sm transition-colors"
                        >
                            {t('cancelBtn')}
                        </button>
                        <button
                            type="submit"
                            disabled={pin.length !== 4}
                            className="flex-1 py-2.5 px-4 rounded-xl bg-[#1B4332] hover:bg-[#2D6A4F] disabled:opacity-40 disabled:cursor-not-allowed text-white font-bold text-sm transition-colors flex items-center justify-center gap-1.5"
                        >
                            <ShieldCheck className="w-4 h-4" />
                            {t('unlockBtn')}
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
}
