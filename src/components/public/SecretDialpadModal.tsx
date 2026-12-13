import React, { useEffect, useRef, useState } from 'react';
import { useSystem } from '../../context/SystemContext';
import {
  resendCurrentVerificationEmail,
  sendAccountPasswordReset,
  signOutUnifiedSession
} from '../../services/authService';
import { isDevAccessEnvironment } from '../../utils/devAccess';
import {
  AlertCircle,
  ArrowLeft,
  Car,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  LogOut,
  Mail,
  Send,
  Shield,
  X
} from 'lucide-react';

type AuthModalView = 'login' | 'forgot_password' | 'verify_email';

export const SecretDialpadModal: React.FC = () => {
  const {
    triggerDialpadOpen,
    setTriggerDialpadOpen,
    loginPassengerWithGoogle,
    loginWithEmailPassword,
    unlockWithDevPin,
    devBypassActive,
    resolvedAuthRole,
    authUser,
    setShellMode,
    logoutAccount
  } = useSystem();

  const [view, setView] = useState<AuthModalView>('login');
  const [email, setEmail] = useState<string>('');
  const [password, setPassword] = useState<string>('');
  const [showPassword, setShowPassword] = useState<boolean>(false);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [isGoogleLoading, setIsGoogleLoading] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [infoMessage, setInfoMessage] = useState<string | null>(null);
  const [pendingVerificationEmail, setPendingVerificationEmail] = useState<string>('');
  const [devPin, setDevPin] = useState<string>('');
  const [devTarget, setDevTarget] = useState<'master_ecosystem' | 'driver_view'>('master_ecosystem');
  const [devPinError, setDevPinError] = useState<string | null>(null);

  const isDevEnv = import.meta.env.DEV && isDevAccessEnvironment();
  const emailInputRef = useRef<HTMLInputElement | null>(null);
  const devPinInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!triggerDialpadOpen) {
      setView('login');
      setPassword('');
      setShowPassword(false);
      setIsSubmitting(false);
      setIsGoogleLoading(false);
      setErrorMessage(null);
      setInfoMessage(null);
      setDevPin('');
      setDevPinError(null);
      return;
    }

    if (isDevEnv && typeof window !== 'undefined') {
      const p = window.location.pathname.toLowerCase();
      if (p.startsWith('/driver') || p.startsWith('/motorista') || p.startsWith('/cockpit')) {
        setDevTarget('driver_view');
      } else {
        setDevTarget('master_ecosystem');
      }
    }

    const focusTimer = window.setTimeout(() => {
      if (isDevEnv && devPinInputRef.current) {
        devPinInputRef.current.focus();
      } else {
        emailInputRef.current?.focus();
      }
    }, 40);

    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        void handleClose();
      }
    };
    window.addEventListener('keydown', handleEsc);

    return () => {
      window.clearTimeout(focusTimer);
      window.removeEventListener('keydown', handleEsc);
    };
  }, [triggerDialpadOpen, isDevEnv]);

  if (!triggerDialpadOpen) return null;

  const handleClose = async () => {
    if (view === 'verify_email') {
      await signOutUnifiedSession().catch(() => {});
    }
    setTriggerDialpadOpen(false);
    setView('login');
    setPassword('');
    setErrorMessage(null);
    setInfoMessage(null);
  };

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting || isGoogleLoading) return;

    const cleanEmail = email.trim();
    if (!cleanEmail || !password) {
      setErrorMessage('Introduza o seu e-mail e senha.');
      return;
    }

    setIsSubmitting(true);
    setErrorMessage(null);
    setInfoMessage(null);

    try {
      const result = await loginWithEmailPassword(cleanEmail, password);

      if (result.status === 'SUPER_ADMIN' || result.status === 'DRIVER') {
        setPassword('');
        return;
      }

      if (result.status === 'NEEDS_EMAIL_VERIFICATION') {
        setPendingVerificationEmail(result.email || cleanEmail);
        setView('verify_email');
        setInfoMessage('Enviámos um link de verificação para o seu e-mail. Confirme o link antes de entrar.');
        return;
      }

      if (result.status === 'BLOCKED' || result.status === 'UNAUTHORIZED') {
        await signOutUnifiedSession().catch(() => {});
        setErrorMessage(result.reason);
      }
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Falha na autenticação.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleGoogleLogin = async () => {
    if (isSubmitting || isGoogleLoading) return;

    setIsGoogleLoading(true);
    setErrorMessage(null);
    setInfoMessage(null);

    try {
      const result = await loginPassengerWithGoogle();

      if (result.status === 'SUPER_ADMIN' || result.status === 'DRIVER' || result.status === 'PASSENGER') {
        setPassword('');
        setTriggerDialpadOpen(false);
        return;
      }

      if (result.status === 'NEEDS_EMAIL_VERIFICATION') {
        setPendingVerificationEmail(result.email);
        setView('verify_email');
        setInfoMessage('Enviámos um link de verificação para o seu e-mail. Confirme o link antes de entrar.');
        return;
      }

      if (result.status === 'BLOCKED' || result.status === 'UNAUTHORIZED') {
        await signOutUnifiedSession().catch(() => {});
        setErrorMessage(result.reason);
      }
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Não foi possível entrar com o Google.');
    } finally {
      setIsGoogleLoading(false);
    }
  };

  const handleResendVerification = async () => {
    if (isSubmitting) return;
    setIsSubmitting(true);
    setErrorMessage(null);
    setInfoMessage(null);

    try {
      await resendCurrentVerificationEmail();
      setInfoMessage(`Novo link de verificação enviado para ${pendingVerificationEmail}. Verifique a caixa de entrada e o spam.`);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Não foi possível reenviar o e-mail.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handlePasswordResetSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;

    const cleanEmail = email.trim();
    if (!cleanEmail) {
      setErrorMessage('Introduza o seu e-mail para recuperar a senha.');
      return;
    }

    setIsSubmitting(true);
    setErrorMessage(null);
    setInfoMessage(null);

    try {
      await sendAccountPasswordReset(cleanEmail);
      setInfoMessage(`Link de recuperação enviado para ${cleanEmail}.`);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Erro ao enviar recuperação de senha.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDevPinChange = (rawValue: string) => {
    const digitsOnly = rawValue.replace(/\D/g, '').slice(0, 6);
    setDevPin(digitsOnly);
    setDevPinError(null);

    if (digitsOnly.length === 6) {
      const ok = unlockWithDevPin(digitsOnly, devTarget);
      if (!ok) {
        setDevPinError('PIN DEV incorreto.');
        setDevPin('');
      }
    }
  };

  const isAlreadySignedIn = resolvedAuthRole === 'SUPER_ADMIN' || resolvedAuthRole === 'DRIVER';

  return (
    <div
      className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) void handleClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="riding-auth-title"
        className="w-full max-w-[390px] bg-[#0B0F14] border border-white/10 rounded-2xl shadow-2xl overflow-hidden text-neutral-100 animate-in fade-in zoom-in-95 duration-150"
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
              <h3 id="riding-auth-title" className="text-sm font-semibold text-white tracking-tight truncate">
                RIDING.ao
              </h3>
              <p className="text-xs text-neutral-400 truncate">
                {view === 'forgot_password'
                  ? 'Recuperar senha'
                  : view === 'verify_email'
                  ? 'Verificação de e-mail'
                  : 'Iniciar sessão'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => void handleClose()}
            aria-label="Fechar janela de acesso"
            className="p-2 rounded-lg text-neutral-400 hover:text-white hover:bg-white/[0.06] transition-colors shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 space-y-5">
          {/* Active Session Summary (when returning from dashboard to passenger view) */}
          {isAlreadySignedIn ? (
            <div className="space-y-3">
              <div className="rounded-xl bg-[#111822] border border-white/10 p-4 space-y-1">
                <span className="text-xs text-neutral-400 block">
                  {devBypassActive ? 'Sessão DEV Irrestrita Ativa' : 'Sessão iniciada como'}
                </span>
                <strong className="text-sm text-white block truncate">
                  {authUser?.email || (devBypassActive ? 'Modo Desenvolvimento (Sem Bloqueios)' : 'Super Admin')}
                </strong>
              </div>

              {resolvedAuthRole === 'SUPER_ADMIN' ? (
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setTriggerDialpadOpen(false);
                      setShellMode('master_ecosystem');
                    }}
                    className="py-3 px-3 rounded-xl bg-[#005A2B] hover:bg-[#047038] text-white font-semibold text-xs flex items-center justify-center gap-1.5 transition-colors"
                  >
                    <Shield className="w-3.5 h-3.5 text-[#FFC107]" />
                    <span>Painel Admin</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setTriggerDialpadOpen(false);
                      setShellMode('driver_view');
                    }}
                    className="py-3 px-3 rounded-xl bg-[#141C28] hover:bg-[#1C2738] border border-white/15 text-white font-semibold text-xs flex items-center justify-center gap-1.5 transition-colors"
                  >
                    <Car className="w-3.5 h-3.5 text-[#FFC107]" />
                    <span>Motorista</span>
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setTriggerDialpadOpen(false);
                    setShellMode('driver_view');
                  }}
                  className="w-full py-3 px-4 rounded-xl bg-[#005A2B] hover:bg-[#047038] text-white font-semibold text-sm transition-colors"
                >
                  Abrir Cockpit do Motorista
                </button>
              )}

              <button
                type="button"
                onClick={() => void logoutAccount()}
                className="w-full py-2.5 px-4 rounded-xl bg-white/[0.04] hover:bg-white/[0.08] border border-white/10 text-neutral-300 text-xs font-medium flex items-center justify-center gap-2 transition-colors"
              >
                <LogOut className="w-3.5 h-3.5 text-red-400" />
                <span>Terminar sessão</span>
              </button>
            </div>
          ) : view === 'verify_email' ? (
            /* Unverified Email Prompt */
            <div className="space-y-4">
              <div className="rounded-xl bg-amber-950/30 border border-amber-500/30 p-4 space-y-2">
                <div className="flex items-center gap-2 text-amber-300 text-xs font-semibold">
                  <Mail className="w-4 h-4 shrink-0" />
                  <span>Confirmação de e-mail obrigatória</span>
                </div>
                <p className="text-xs text-neutral-300 leading-relaxed">
                  Abra o link de verificação enviado para <strong className="text-white">{pendingVerificationEmail}</strong> e depois inicie sessão novamente.
                </p>
              </div>

              {infoMessage && (
                <p className="text-xs text-emerald-300 flex items-start gap-2 bg-emerald-950/30 border border-emerald-500/30 rounded-xl p-3">
                  <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{infoMessage}</span>
                </p>
              )}

              {errorMessage && (
                <p className="text-xs text-red-300 flex items-start gap-2 bg-red-950/30 border border-red-500/30 rounded-xl p-3">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{errorMessage}</span>
                </p>
              )}

              <button
                type="button"
                onClick={() => void handleResendVerification()}
                disabled={isSubmitting}
                className="w-full py-3 px-4 rounded-xl bg-[#005A2B] hover:bg-[#047038] disabled:bg-neutral-800 text-white font-semibold text-sm flex items-center justify-center gap-2 transition-colors"
              >
                {isSubmitting ? (
                  <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                ) : (
                  <>
                    <Send className="w-4 h-4 text-[#FFC107]" />
                    <span>Reenviar link de verificação</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={async () => {
                  await signOutUnifiedSession().catch(() => {});
                  setErrorMessage(null);
                  setInfoMessage(null);
                  setView('login');
                }}
                className="w-full py-2 text-xs text-neutral-400 hover:text-white flex items-center justify-center gap-1.5 transition-colors"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Voltar ao início de sessão</span>
              </button>
            </div>
          ) : view === 'forgot_password' ? (
            /* Password Recovery Form */
            <form onSubmit={(e) => void handlePasswordResetSubmit(e)} className="space-y-4">
              <div className="space-y-1.5">
                <label htmlFor="riding-reset-email" className="block text-xs font-medium text-neutral-300">
                  E-mail da conta
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-neutral-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    ref={emailInputRef}
                    id="riding-reset-email"
                    type="email"
                    autoComplete="email"
                    required
                    value={email}
                    onChange={(e) => {
                      setEmail(e.target.value);
                      setErrorMessage(null);
                    }}
                    placeholder="nome@exemplo.com"
                    className="w-full bg-[#080B0F] border border-white/10 focus:border-emerald-500/80 rounded-xl pl-10 pr-3.5 py-2.5 text-sm text-white placeholder-neutral-600 focus:outline-none transition-colors"
                  />
                </div>
              </div>

              {infoMessage && (
                <p className="text-xs text-emerald-300 flex items-start gap-2 bg-emerald-950/30 border border-emerald-500/30 rounded-xl p-3">
                  <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{infoMessage}</span>
                </p>
              )}

              {errorMessage && (
                <p className="text-xs text-red-300 flex items-start gap-2 bg-red-950/30 border border-red-500/30 rounded-xl p-3">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{errorMessage}</span>
                </p>
              )}

              <button
                type="submit"
                disabled={isSubmitting || !email.trim()}
                className="w-full py-3 px-4 rounded-xl bg-[#005A2B] hover:bg-[#047038] disabled:bg-neutral-800 disabled:text-neutral-500 text-white font-semibold text-sm flex items-center justify-center gap-2 transition-colors"
              >
                {isSubmitting ? (
                  <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                ) : (
                  <span>Enviar link de recuperação</span>
                )}
              </button>

              <button
                type="button"
                onClick={() => {
                  setErrorMessage(null);
                  setInfoMessage(null);
                  setView('login');
                }}
                className="w-full py-1.5 text-xs text-neutral-400 hover:text-white flex items-center justify-center gap-1.5 transition-colors"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Voltar ao início de sessão</span>
              </button>
            </form>
          ) : (
            <div className="space-y-4">
              <button
                type="button"
                disabled={isSubmitting || isGoogleLoading}
                onClick={() => void handleGoogleLogin()}
                className="w-full py-2.5 px-4 rounded-xl bg-white hover:bg-neutral-100 disabled:bg-neutral-300 text-neutral-950 font-semibold text-sm flex items-center justify-center gap-2.5 transition-colors shadow-sm"
              >
                {isGoogleLoading ? (
                  <span className="w-4 h-4 border-2 border-neutral-400 border-t-neutral-900 rounded-full animate-spin" />
                ) : (
                  <svg viewBox="0 0 24 24" className="w-4 h-4 shrink-0" aria-hidden="true">
                    <path fill="#4285F4" d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z" />
                    <path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z" />
                    <path fill="#FBBC05" d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z" />
                    <path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z" />
                  </svg>
                )}
                <span>{isGoogleLoading ? 'A autenticar com Google...' : 'Continuar com Google'}</span>
              </button>

              <div className="relative flex items-center py-0.5">
                <div className="flex-grow border-t border-white/[0.08]" />
                <span className="px-3 text-[11px] uppercase tracking-wider text-neutral-500">ou</span>
                <div className="flex-grow border-t border-white/[0.08]" />
              </div>

              {/* Minimalist Email & Password Form (Zero Role Buttons) */}
              <form onSubmit={(e) => void handleLoginSubmit(e)} className="space-y-4">
                <div className="space-y-1.5">
                  <label htmlFor="riding-login-email" className="block text-xs font-medium text-neutral-300">
                    E-mail
                  </label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-neutral-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      ref={emailInputRef}
                      id="riding-login-email"
                      type="email"
                      autoComplete="email"
                      required
                      value={email}
                      disabled={isSubmitting || isGoogleLoading}
                      onChange={(e) => {
                        setEmail(e.target.value);
                        setErrorMessage(null);
                      }}
                      placeholder="nome@exemplo.com"
                      className="w-full bg-[#080B0F] border border-white/10 focus:border-emerald-500/80 rounded-xl pl-10 pr-3.5 py-2.5 text-sm text-white placeholder-neutral-600 focus:outline-none transition-colors"
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <label htmlFor="riding-login-password" className="font-medium text-neutral-300">
                      Senha
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        setErrorMessage(null);
                        setInfoMessage(null);
                        setView('forgot_password');
                      }}
                      className="text-neutral-400 hover:text-emerald-400 transition-colors"
                    >
                      Esqueceu a senha?
                    </button>
                  </div>

                  <div className="relative">
                    <Lock className="w-4 h-4 text-neutral-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="riding-login-password"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="current-password"
                      required
                      value={password}
                      disabled={isSubmitting || isGoogleLoading}
                      onChange={(e) => {
                        setPassword(e.target.value);
                        setErrorMessage(null);
                      }}
                      placeholder="••••••••"
                      className="w-full bg-[#080B0F] border border-white/10 focus:border-emerald-500/80 rounded-xl pl-10 pr-10 py-2.5 text-sm text-white placeholder-neutral-600 focus:outline-none transition-colors"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      aria-label={showPassword ? 'Ocultar senha' : 'Mostrar senha'}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-neutral-400 hover:text-neutral-200 transition-colors"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                {errorMessage && (
                  <p className="text-xs text-red-300 flex items-start gap-2 bg-red-950/30 border border-red-500/30 rounded-xl p-3">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{errorMessage}</span>
                  </p>
                )}

                <button
                  type="submit"
                  disabled={isSubmitting || isGoogleLoading || !email.trim() || !password}
                  className="w-full py-3 px-4 rounded-xl bg-[#005A2B] hover:bg-[#047038] disabled:bg-neutral-800 disabled:text-neutral-500 text-white font-semibold text-sm flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
                >
                  {isSubmitting ? (
                    <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                  ) : (
                    <span>Entrar</span>
                  )}
                </button>
              </form>
            </div>
          )}

          {/* DEV-ONLY QUICK UNLOCK (Strictly stripped out of production builds via import.meta.env.DEV) */}
          {import.meta.env.DEV && isDevEnv && !isAlreadySignedIn && view === 'login' && (
            <div className="pt-4 border-t border-white/[0.08] space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-amber-300">
                  <KeyRound className="w-3.5 h-3.5 text-[#FFC107]" />
                  Acesso Rápido DEV (6 dígitos)
                </span>
                <div className="flex items-center gap-1 rounded-lg bg-[#080B0F] p-0.5 border border-white/10">
                  <button
                    type="button"
                    onClick={() => setDevTarget('master_ecosystem')}
                    className={`px-2 py-1 rounded-md text-[10px] font-semibold transition-colors ${
                      devTarget === 'master_ecosystem'
                        ? 'bg-[#005A2B] text-white'
                        : 'text-neutral-400 hover:text-white'
                    }`}
                  >
                    Admin
                  </button>
                  <button
                    type="button"
                    onClick={() => setDevTarget('driver_view')}
                    className={`px-2 py-1 rounded-md text-[10px] font-semibold transition-colors ${
                      devTarget === 'driver_view'
                        ? 'bg-[#005A2B] text-white'
                        : 'text-neutral-400 hover:text-white'
                    }`}
                  >
                    Motorista
                  </button>
                </div>
              </div>

              <div className="relative">
                <input
                  ref={devPinInputRef}
                  type="password"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={6}
                  value={devPin}
                  onChange={(e) => handleDevPinChange(e.target.value)}
                  placeholder="••••••"
                  aria-label="Chave de 6 dígitos para desenvolvimento"
                  className="w-full bg-[#080B0F] border border-amber-500/30 focus:border-[#FFC107] rounded-xl px-4 py-2.5 text-center font-mono text-lg tracking-[0.65em] text-[#FFC107] placeholder-neutral-600 focus:outline-none transition-colors"
                />
              </div>

              {devPinError && (
                <p className="text-[11px] text-red-300 text-center">{devPinError}</p>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
