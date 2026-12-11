import React, { useEffect, useRef, useState } from 'react';
import { useSystem } from '../../context/SystemContext';
import { Eye, EyeOff, Fingerprint, Lock, ShieldAlert, X } from 'lucide-react';

type OperatorMode = 'founder' | 'driver';

const PIN_LENGTH = 6;
const MAX_ATTEMPTS = 5;
const LOCKOUT_MS = 15_000;

export const SecretDialpadModal: React.FC = () => {
  const {
    triggerDialpadOpen,
    setTriggerDialpadOpen,
    submitDialpadCode,
    authenticateMaster,
    authenticateDriver,
    setShamirBreakglassOpen
  } = useSystem();

  const [operatorMode, setOperatorMode] = useState<OperatorMode>('founder');
  const [pin, setPin] = useState<string>('');
  const [showDigits, setShowDigits] = useState<boolean>(false);
  const [errorNotice, setErrorNotice] = useState<string | null>(null);
  const [isVerifying, setIsVerifying] = useState<boolean>(false);
  const [failedAttempts, setFailedAttempts] = useState<number>(0);
  const [lockedUntil, setLockedUntil] = useState<number>(0);
  const [remainingLockSec, setRemainingLockSec] = useState<number>(0);

  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!triggerDialpadOpen) {
      setPin('');
      setErrorNotice(null);
      setIsVerifying(false);
      setShowDigits(false);
      return;
    }

    const focusTimer = window.setTimeout(() => {
      inputRef.current?.focus();
    }, 40);

    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setTriggerDialpadOpen(false);
      }
    };
    window.addEventListener('keydown', handleEsc);

    return () => {
      window.clearTimeout(focusTimer);
      window.removeEventListener('keydown', handleEsc);
    };
  }, [triggerDialpadOpen, setTriggerDialpadOpen]);

  useEffect(() => {
    if (!lockedUntil) {
      setRemainingLockSec(0);
      return;
    }
    const tick = () => {
      const diff = Math.ceil((lockedUntil - Date.now()) / 1000);
      if (diff <= 0) {
        setLockedUntil(0);
        setFailedAttempts(0);
        setRemainingLockSec(0);
        setErrorNotice(null);
      } else {
        setRemainingLockSec(diff);
      }
    };
    tick();
    const id = window.setInterval(tick, 500);
    return () => window.clearInterval(id);
  }, [lockedUntil]);

  if (!triggerDialpadOpen) return null;

  const isLocked = lockedUntil > Date.now();

  const handleClose = () => {
    setTriggerDialpadOpen(false);
    setPin('');
    setErrorNotice(null);
  };

  const verifyPin = (candidate: string) => {
    if (isLocked || isVerifying) return;
    const clean = candidate.replace(/\D/g, '').slice(0, PIN_LENGTH);
    if (clean.length !== PIN_LENGTH) {
      setErrorNotice('Introduza os 6 dígitos do PIN.');
      return;
    }

    setIsVerifying(true);
    setErrorNotice(null);

    window.setTimeout(() => {
      const ok = submitDialpadCode(clean);
      if (ok) {
        setPin('');
        setFailedAttempts(0);
        setIsVerifying(false);
        return;
      }

      const nextAttempts = failedAttempts + 1;
      setFailedAttempts(nextAttempts);
      setIsVerifying(false);
      setPin('');

      if (nextAttempts >= MAX_ATTEMPTS) {
        setLockedUntil(Date.now() + LOCKOUT_MS);
        setErrorNotice('Muitas tentativas. Aguarde 15 segundos.');
      } else {
        setErrorNotice('PIN não reconhecido. Tente novamente.');
      }
      inputRef.current?.focus();
    }, 90);
  };

  const handlePinChange = (raw: string) => {
    if (isLocked || isVerifying) return;
    const digitsOnly = raw.replace(/\D/g, '').slice(0, PIN_LENGTH);
    setErrorNotice(null);
    setPin(digitsOnly);

    if (digitsOnly.length === PIN_LENGTH) {
      verifyPin(digitsOnly);
    }
  };

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    verifyPin(pin);
  };

  const handlePasskeyUnlock = () => {
    if (isLocked || isVerifying) return;
    setErrorNotice(null);
    setIsVerifying(true);

    window.setTimeout(() => {
      if (operatorMode === 'founder') {
        setTriggerDialpadOpen(false);
        authenticateMaster('biometric');
      } else {
        const res = authenticateDriver('', true);
        if (res.success) {
          setTriggerDialpadOpen(false);
        } else {
          setErrorNotice(res.error || 'Passkey não autorizada para este dispositivo.');
        }
      }
      setIsVerifying(false);
    }, 180);
  };

  const handleBreakglassRecovery = () => {
    setTriggerDialpadOpen(false);
    setPin('');
    setErrorNotice(null);
    setShamirBreakglassOpen(true);
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) handleClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="riding-terminal-title"
        className="w-full max-w-[400px] bg-[#0B0F14] border border-white/10 rounded-2xl shadow-2xl overflow-hidden text-neutral-100 animate-in fade-in zoom-in-95 duration-150"
      >
        {/* Minimal Brand Header */}
        <div className="px-6 pt-5 pb-4 border-b border-white/[0.07] flex items-center justify-between">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-[#005A2B] border border-emerald-400/25 flex items-center justify-center shrink-0">
              <span className="text-sm font-black italic tracking-tighter text-[#FFC107] font-mono select-none">
                R
              </span>
            </div>
            <div className="min-w-0">
              <h3 id="riding-terminal-title" className="text-sm font-semibold text-white tracking-tight truncate">
                RIDING.ao
              </h3>
              <p className="text-xs text-neutral-400 truncate">
                Acesso Executivo &amp; Frota
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleClose}
            aria-label="Fechar terminal de acesso"
            className="p-2 rounded-lg text-neutral-400 hover:text-white hover:bg-white/[0.06] transition-colors shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 space-y-5">
          {/* Operator Switcher (Segmented Control) */}
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="text-neutral-400 font-medium">Operador</span>
              <span className="text-neutral-500">Toque para alternar</span>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => {
                  setOperatorMode('founder');
                  setErrorNotice(null);
                  inputRef.current?.focus();
                }}
                className={`flex items-center gap-2.5 px-3 py-2.5 rounded-xl border text-left transition-all ${
                  operatorMode === 'founder'
                    ? 'bg-[#005A2B]/20 border-emerald-500/60 text-white'
                    : 'bg-white/[0.02] border-white/[0.08] text-neutral-400 hover:text-neutral-200 hover:border-white/15'
                }`}
              >
                <span
                  className={`w-7 h-7 rounded-lg flex items-center justify-center text-[11px] font-mono font-bold shrink-0 ${
                    operatorMode === 'founder'
                      ? 'bg-[#005A2B] text-[#FFC107]'
                      : 'bg-white/[0.06] text-neutral-400'
                  }`}
                >
                  PR
                </span>
                <div className="min-w-0">
                  <div className="text-xs font-semibold truncate">Proprietário</div>
                  <div className="text-[11px] text-neutral-400 truncate">Comando</div>
                </div>
              </button>

              <button
                type="button"
                onClick={() => {
                  setOperatorMode('driver');
                  setErrorNotice(null);
                  inputRef.current?.focus();
                }}
                className={`flex items-center gap-2.5 px-3 py-2.5 rounded-xl border text-left transition-all ${
                  operatorMode === 'driver'
                    ? 'bg-[#005A2B]/20 border-emerald-500/60 text-white'
                    : 'bg-white/[0.02] border-white/[0.08] text-neutral-400 hover:text-neutral-200 hover:border-white/15'
                }`}
              >
                <span
                  className={`w-7 h-7 rounded-lg flex items-center justify-center text-[11px] font-mono font-bold shrink-0 ${
                    operatorMode === 'driver'
                      ? 'bg-[#005A2B] text-[#FFC107]'
                      : 'bg-white/[0.06] text-neutral-400'
                  }`}
                >
                  MT
                </span>
                <div className="min-w-0">
                  <div className="text-xs font-semibold truncate">Motorista</div>
                  <div className="text-[11px] text-neutral-400 truncate">Cockpit</div>
                </div>
              </button>
            </div>
          </div>

          {/* 6-Digit PIN Entry Form (Zero On-Screen Dialpad) */}
          <form onSubmit={handleFormSubmit} className="space-y-4">
            <div className="space-y-2.5">
              <div className="flex items-center justify-between text-xs">
                <label htmlFor="riding-pin-input" className="text-neutral-300 font-medium">
                  Introduza o seu PIN (6 dígitos)
                </label>
                <button
                  type="button"
                  onClick={() => {
                    setShowDigits((prev) => !prev);
                    inputRef.current?.focus();
                  }}
                  aria-label={showDigits ? 'Ocultar dígitos do PIN' : 'Mostrar dígitos do PIN'}
                  className="inline-flex items-center gap-1 text-neutral-400 hover:text-neutral-200 transition-colors"
                >
                  {showDigits ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                </button>
              </div>

              {/* 6 Tactile PIN Slots backed by single native numeric input */}
              <div
                className="relative cursor-text"
                onClick={() => inputRef.current?.focus()}
              >
                <input
                  ref={inputRef}
                  id="riding-pin-input"
                  type="tel"
                  inputMode="numeric"
                  pattern="[0-9]*"
                  autoComplete="one-time-code"
                  maxLength={PIN_LENGTH}
                  value={pin}
                  disabled={isLocked || isVerifying}
                  onChange={(e) => handlePinChange(e.target.value)}
                  aria-label="PIN de acesso de 6 dígitos"
                  className="absolute inset-0 w-full h-full opacity-0 cursor-text z-10"
                />

                <div className="grid grid-cols-6 gap-2">
                  {Array.from({ length: PIN_LENGTH }).map((_, idx) => {
                    const digit = pin[idx] || '';
                    const isFilled = Boolean(digit);
                    const isActive = !isLocked && idx === Math.min(pin.length, PIN_LENGTH - 1) && pin.length < PIN_LENGTH;

                    return (
                      <div
                        key={idx}
                        className={`h-12 sm:h-13 rounded-xl border flex items-center justify-center font-mono tabular-nums text-lg font-semibold transition-all select-none ${
                          errorNotice
                            ? 'bg-red-950/20 border-red-500/60 text-red-300'
                            : isActive
                            ? 'bg-[#121820] border-emerald-500/80 ring-2 ring-emerald-500/20 text-white'
                            : isFilled
                            ? 'bg-[#121820] border-white/25 text-white'
                            : 'bg-[#080B0F] border-white/10 text-neutral-600'
                        }`}
                      >
                        {isFilled ? (
                          showDigits ? (
                            <span>{digit}</span>
                          ) : (
                            <span className="w-2.5 h-2.5 rounded-full bg-white" />
                          )
                        ) : (
                          <span className="w-1.5 h-1.5 rounded-full bg-neutral-700" />
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              {errorNotice && (
                <p className="text-xs text-red-400 flex items-center gap-1.5 pt-0.5">
                  <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
                  <span>
                    {isLocked && remainingLockSec > 0
                      ? `Muitas tentativas. Aguarde ${remainingLockSec}s.`
                      : errorNotice}
                  </span>
                </p>
              )}
            </div>

            <button
              type="submit"
              disabled={pin.length < PIN_LENGTH || isVerifying || isLocked}
              className="w-full py-3 px-4 rounded-xl bg-[#005A2B] hover:bg-[#047038] disabled:bg-neutral-800 disabled:text-neutral-500 text-white font-semibold text-sm flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
            >
              {isVerifying ? (
                <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
              ) : (
                <>
                  <Lock className="w-4 h-4" />
                  <span>Desbloquear Terminal</span>
                </>
              )}
            </button>
          </form>

          {/* Secondary Biometric / Passkey Action & Quiet Recovery */}
          <div className="pt-3 border-t border-white/[0.07] space-y-3 text-center">
            <button
              type="button"
              onClick={handlePasskeyUnlock}
              disabled={isVerifying || isLocked}
              className="w-full py-2.5 px-4 rounded-xl bg-white/[0.04] hover:bg-white/[0.08] border border-white/10 text-neutral-200 text-xs font-medium flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
            >
              <Fingerprint className="w-4 h-4 text-emerald-400" />
              <span>Entrar com Passkey / Biometria</span>
            </button>

            <button
              type="button"
              onClick={handleBreakglassRecovery}
              className="text-xs text-neutral-400 hover:text-neutral-200 transition-colors"
            >
              Esqueceu o PIN do Proprietário?
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
