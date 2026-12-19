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
            className="fixed inset-0 z-[120] flex items-center justify-center p-4 bg-[#060B08]/85 backdrop-blur-md animate-kalaa-in"
            role="dialog"
            aria-modal="true"
            aria-labelledby="admin-pin-title"
        >
            <div className="w-full max-w-sm bg-[#0D1712] border border-emerald-500/20 rounded-3xl shadow-2xl shadow-black/70 p-6 sm:p-7 text-emerald-50 relative">
                <button
                    type="button"
                    onClick={onCancel}
                    className="absolute top-4 end-4 p-2 rounded-full text-slate-400 hover:text-white hover:bg-white/5 transition-colors"
                    aria-label={t('cancelBtn')}
                >
                    <X className="w-5 h-5" />
                </button>

                <div className="flex flex-col items-center text-center mb-6">
                    <div className="w-14 h-14 rounded-2xl bg-emerald-500/10 border border-emerald-500/25 text-emerald-400 flex items-center justify-center mb-4 shadow-lg shadow-emerald-950/50">
                        <Lock className="w-6 h-6" />
                    </div>
                    <h2 id="admin-pin-title" className="text-xl font-bold text-emerald-50 tracking-tight">
                        {t('adminPinTitle')}
                    </h2>
                    <p className="text-sm text-slate-400 mt-1.5 leading-relaxed">
                        {t('adminPinDesc')}
                    </p>
                </div>

                {isGithubPages && (
                    <div className="mb-4 p-3 rounded-xl bg-amber-500/10 border border-amber-500/25 flex items-center justify-between gap-2 text-xs">
                        <span className="text-amber-300 font-semibold flex items-center gap-1.5">
                            <KeyRound className="w-4 h-4 shrink-0" />
                            {t('demoPinHint')}
                        </span>
                        <button
                            type="button"
                            onClick={() => verifyPin(DEFAULT_ADMIN_PIN)}
                            className="px-2.5 py-1 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 text-amber-200 font-semibold transition-colors"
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
                            className="w-full px-4 py-3.5 rounded-2xl bg-[#09110D] border border-white/10 focus:border-emerald-500/60 focus:ring-2 focus:ring-emerald-500/20 outline-none text-center text-2xl font-mono tracking-[0.6em] text-emerald-50 placeholder-slate-600 tabular-nums"
                        />
                        {error && (
                            <p className="mt-2.5 text-xs text-rose-400 text-center font-medium">
                                {error}
                            </p>
                        )}
                    </div>

                    <div className="flex gap-2.5 pt-1">
                        <button
                            type="button"
                            onClick={onCancel}
                            className="flex-1 py-2.5 px-4 rounded-xl bg-white/[0.05] hover:bg-white/[0.09] text-slate-300 font-medium text-sm transition-colors"
                        >
                            {t('cancelBtn')}
                        </button>
                        <button
                            type="submit"
                            disabled={pin.length !== 4}
                            className="flex-1 py-2.5 px-4 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-40 disabled:cursor-not-allowed text-[#060B08] font-bold text-sm transition-colors flex items-center justify-center gap-1.5"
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
