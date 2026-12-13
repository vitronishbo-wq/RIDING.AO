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
  CheckCircle2,
  Eye,
  EyeOff,
  X
} from 'lucide-react';

type AuthView = 'identify' | 'password' | 'forgot_password' | 'verify_email' | 'dev_pin';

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

  const [view, setView] = useState<AuthView>('identify');
  const [email, setEmail] = useState<string>('');
  const [password, setPassword] = useState<string>('');
  const [showPassword, setShowPassword] = useState<boolean>(false);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [isGoogleLoading, setIsGoogleLoading] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [infoMessage, setInfoMessage] = useState<string | null>(null);
  const [pendingVerificationEmail, setPendingVerificationEmail] = useState<string>('');
  const [devPin, setDevPin] = useState<string>('');

  const isDevEnv = import.meta.env.DEV && isDevAccessEnvironment();
  const emailInputRef = useRef<HTMLInputElement | null>(null);
  const passwordInputRef = useRef<HTMLInputElement | null>(null);
  const devPinInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!triggerDialpadOpen) {
      setView('identify');
      setPassword('');
      setShowPassword(false);
      setIsSubmitting(false);
      setIsGoogleLoading(false);
      setErrorMessage(null);
      setInfoMessage(null);
      setDevPin('');
      return;
    }

    const focusTimer = window.setTimeout(() => {
      if (view === 'password') {
        passwordInputRef.current?.focus();
      } else if (view === 'dev_pin') {
        devPinInputRef.current?.focus();
      } else if (view === 'identify' || view === 'forgot_password') {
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
  }, [triggerDialpadOpen, view]);

  if (!triggerDialpadOpen) return null;

  const handleClose = async () => {
    if (view === 'verify_email') {
      await signOutUnifiedSession().catch(() => {});
    }
    setTriggerDialpadOpen(false);
    setView('identify');
    setPassword('');
    setDevPin('');
    setErrorMessage(null);
    setInfoMessage(null);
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
        setInfoMessage('Confirme o link enviado para o seu e-mail.');
        return;
      }

      if (result.status === 'BLOCKED' || result.status === 'UNAUTHORIZED') {
        await signOutUnifiedSession().catch(() => {});
        setErrorMessage(result.reason);
      }
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Não foi possível autenticar com o Google.');
    } finally {
      setIsGoogleLoading(false);
    }
  };

  const handleEmailStepSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanEmail = email.trim();
    if (!cleanEmail) {
      setErrorMessage('Introduza o seu e-mail.');
      return;
    }
    setErrorMessage(null);
    setInfoMessage(null);
    setView('password');
  };

  const handlePasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting || isGoogleLoading) return;

    const cleanEmail = email.trim();
    if (!cleanEmail || !password) {
      setErrorMessage('Introduza a sua senha.');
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
        setInfoMessage('Confirme o link enviado para o seu e-mail.');
        return;
      }

      if (result.status === 'BLOCKED' || result.status === 'UNAUTHORIZED') {
        await signOutUnifiedSession().catch(() => {});
        setErrorMessage(result.reason);
      }
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'E-mail ou senha incorretos.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleResendVerification = async () => {
    if (isSubmitting) return;
    setIsSubmitting(true);
    setErrorMessage(null);
    setInfoMessage(null);

    try {
      await resendCurrentVerificationEmail();
      setInfoMessage(`Link reenviado para ${pendingVerificationEmail}.`);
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
      setErrorMessage('Introduza o seu e-mail.');
      return;
    }

    setIsSubmitting(true);
    setErrorMessage(null);
    setInfoMessage(null);

    try {
      await sendAccountPasswordReset(cleanEmail);
      setInfoMessage(`Link de recuperação enviado para ${cleanEmail}.`);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Erro ao enviar recuperação.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDevPinChange = (rawValue: string) => {
    const digitsOnly = rawValue.replace(/\D/g, '').slice(0, 6);
    setDevPin(digitsOnly);
    setErrorMessage(null);

    if (digitsOnly.length === 6) {
      const path = typeof window !== 'undefined' ? window.location.pathname.toLowerCase() : '';
      const target =
        path.startsWith('/driver') || path.startsWith('/motorista') || path.startsWith('/cockpit')
          ? 'driver_view'
          : 'master_ecosystem';
      const ok = unlockWithDevPin(digitsOnly, target);
      if (!ok) {
        setErrorMessage('Código inválido.');
        setDevPin('');
      }
    }
  };

  const isAlreadySignedIn = resolvedAuthRole === 'SUPER_ADMIN' || resolvedAuthRole === 'DRIVER';

  const heading = isAlreadySignedIn
    ? 'Sessão ativa'
    : view === 'forgot_password'
    ? 'Recuperar senha'
    : view === 'verify_email'
    ? 'Confirmar e-mail'
    : view === 'dev_pin'
    ? 'Acesso DEV'
    : 'Entrar no RIDING.ao';

  return (
    <div
      className="fixed inset-0 z-50 bg-neutral-950/95 backdrop-blur-xl flex flex-col items-center justify-center px-6 py-10 text-neutral-100 animate-in fade-in duration-150"
      onClick={(e) => {
        if (e.target === e.currentTarget) void handleClose();
      }}
    >
      <button
        type="button"
        onClick={() => void handleClose()}
        aria-label="Fechar"
        className="fixed top-5 right-5 w-10 h-10 rounded-full text-neutral-400 hover:text-white hover:bg-white/[0.06] flex items-center justify-center transition-colors"
      >
        <X className="w-5 h-5" />
      </button>

      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="riding-auth-title"
        className="w-full max-w-[340px] space-y-7"
      >
        {/* Minimal Brand & Single Heading */}
        <div className="text-center space-y-3">
          <div className="mx-auto w-10 h-10 rounded-xl bg-[#005A2B] flex items-center justify-center">
            <span className="text-base font-black italic tracking-tighter text-[#FFC107] font-mono select-none">
              R
            </span>
          </div>
          <h1
            id="riding-auth-title"
            className="text-xl font-semibold text-white tracking-tight text-balance"
          >
            {heading}
          </h1>
        </div>

        {/* Already Signed-In: Direct 1-click Continue */}
        {isAlreadySignedIn ? (
          <div className="space-y-4 text-center">
            <p className="text-sm text-neutral-300 truncate">
              {authUser?.email || (devBypassActive ? 'Modo desenvolvimento' : 'Conta verificada')}
            </p>

            <button
              type="button"
              onClick={() => {
                setTriggerDialpadOpen(false);
                setShellMode(resolvedAuthRole === 'SUPER_ADMIN' ? 'master_ecosystem' : 'driver_view');
              }}
              className="w-full h-11 px-4 rounded-xl bg-[#005A2B] hover:bg-[#047038] text-white font-semibold text-sm transition-colors whitespace-nowrap"
            >
              Continuar
            </button>

            <button
              type="button"
              onClick={() => void logoutAccount()}
              className="text-xs text-neutral-400 hover:text-white transition-colors"
            >
              Terminar sessão
            </button>
          </div>
        ) : view === 'verify_email' ? (
          <div className="space-y-5 text-center">
            <p className="text-sm text-neutral-300 leading-relaxed">
              Enviámos um link de verificação para{' '}
              <span className="text-white font-medium">{pendingVerificationEmail}</span>.
            </p>

            {infoMessage && (
              <p className="text-xs text-emerald-400 flex items-center justify-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>{infoMessage}</span>
              </p>
            )}

            {errorMessage && (
              <p className="text-xs text-red-400 flex items-center justify-center gap-1.5">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{errorMessage}</span>
              </p>
            )}

            <button
              type="button"
              onClick={() => void handleResendVerification()}
              disabled={isSubmitting}
              className="w-full h-11 px-4 rounded-xl bg-[#005A2B] hover:bg-[#047038] disabled:bg-neutral-800 text-white font-semibold text-sm flex items-center justify-center transition-colors whitespace-nowrap"
            >
              {isSubmitting ? (
                <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
              ) : (
                <span>Reenviar link</span>
              )}
            </button>

            <button
              type="button"
              onClick={async () => {
                await signOutUnifiedSession().catch(() => {});
                setErrorMessage(null);
                setInfoMessage(null);
                setView('identify');
              }}
              className="inline-flex items-center gap-1.5 text-xs text-neutral-400 hover:text-white transition-colors"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Voltar</span>
            </button>
          </div>
        ) : view === 'forgot_password' ? (
          <form onSubmit={(e) => void handlePasswordResetSubmit(e)} className="space-y-4">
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
              placeholder="E-mail da conta"
              aria-label="E-mail da conta"
              className="w-full h-11 bg-transparent border border-white/15 focus:border-emerald-500 rounded-xl px-4 text-sm text-white placeholder-neutral-500 focus:outline-none transition-colors"
            />

            {infoMessage && (
              <p className="text-xs text-emerald-400 flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>{infoMessage}</span>
              </p>
            )}

            {errorMessage && (
              <p className="text-xs text-red-400 flex items-center gap-1.5">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{errorMessage}</span>
              </p>
            )}

            <button
              type="submit"
              disabled={isSubmitting || !email.trim()}
              className="w-full h-11 px-4 rounded-xl bg-[#005A2B] hover:bg-[#047038] disabled:bg-neutral-800 disabled:text-neutral-500 text-white font-semibold text-sm flex items-center justify-center transition-colors whitespace-nowrap"
            >
              {isSubmitting ? (
                <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
              ) : (
                <span>Enviar link</span>
              )}
            </button>

            <div className="text-center pt-1">
              <button
                type="button"
                onClick={() => {
                  setErrorMessage(null);
                  setInfoMessage(null);
                  setView('password');
                }}
                className="inline-flex items-center gap-1.5 text-xs text-neutral-400 hover:text-white transition-colors"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Voltar</span>
              </button>
            </div>
          </form>
        ) : view === 'dev_pin' && import.meta.env.DEV && isDevEnv ? (
          <div className="space-y-4 text-center">
            <input
              ref={devPinInputRef}
              type="password"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              value={devPin}
              onChange={(e) => handleDevPinChange(e.target.value)}
              placeholder="••••••"
              aria-label="Código DEV de 6 dígitos"
              className="w-full h-12 bg-transparent border border-white/15 focus:border-[#FFC107] rounded-xl px-4 text-center font-mono text-lg tracking-[0.65em] text-[#FFC107] placeholder-neutral-600 focus:outline-none transition-colors"
            />

            {errorMessage && (
              <p className="text-xs text-red-400 flex items-center justify-center gap-1.5">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{errorMessage}</span>
              </p>
            )}

            <button
              type="button"
              onClick={() => {
                setDevPin('');
                setErrorMessage(null);
                setView('identify');
              }}
              className="inline-flex items-center gap-1.5 text-xs text-neutral-400 hover:text-white transition-colors"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Voltar</span>
            </button>
          </div>
        ) : view === 'password' ? (
          <form onSubmit={(e) => void handlePasswordSubmit(e)} className="space-y-4">
            <div className="flex items-center justify-between text-xs text-neutral-400 px-1">
              <span className="truncate text-neutral-200">{email.trim()}</span>
              <button
                type="button"
                onClick={() => {
                  setPassword('');
                  setErrorMessage(null);
                  setView('identify');
                }}
                className="text-neutral-400 hover:text-white shrink-0 ml-3 transition-colors"
              >
                Alterar
              </button>
            </div>

            <div className="space-y-2">
              <div className="relative">
                <input
                  ref={passwordInputRef}
                  id="riding-login-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  required
                  value={password}
                  disabled={isSubmitting}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    setErrorMessage(null);
                  }}
                  placeholder="Senha"
                  aria-label="Senha"
                  className="w-full h-11 bg-transparent border border-white/15 focus:border-emerald-500 rounded-xl pl-4 pr-11 text-sm text-white placeholder-neutral-500 focus:outline-none transition-colors"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Ocultar senha' : 'Mostrar senha'}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-neutral-400 hover:text-white transition-colors"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>

              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => {
                    setErrorMessage(null);
                    setInfoMessage(null);
                    setView('forgot_password');
                  }}
                  className="text-xs text-neutral-400 hover:text-white transition-colors"
                >
                  Esqueceu a senha?
                </button>
              </div>
            </div>

            {errorMessage && (
              <p className="text-xs text-red-400 flex items-center gap-1.5">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{errorMessage}</span>
              </p>
            )}

            <button
              type="submit"
              disabled={isSubmitting || !password}
              className="w-full h-11 px-4 rounded-xl bg-[#005A2B] hover:bg-[#047038] disabled:bg-neutral-800 disabled:text-neutral-500 text-white font-semibold text-sm flex items-center justify-center transition-colors whitespace-nowrap"
            >
              {isSubmitting ? (
                <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
              ) : (
                <span>Entrar</span>
              )}
            </button>
          </form>
        ) : (
          /* Initial Progressive Step: Google 1-Click + Single Email Input */
          <div className="space-y-5">
            <button
              type="button"
              disabled={isSubmitting || isGoogleLoading}
              onClick={() => void handleGoogleLogin()}
              className="w-full h-11 px-4 rounded-xl bg-white hover:bg-neutral-100 disabled:bg-neutral-300 text-neutral-950 font-semibold text-sm flex items-center justify-center gap-2.5 transition-colors whitespace-nowrap"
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
              <span>{isGoogleLoading ? 'A autenticar...' : 'Continuar com Google'}</span>
            </button>

            <div className="relative flex items-center">
              <div className="flex-grow border-t border-white/[0.08]" />
              <span className="px-3 text-xs text-neutral-500">ou</span>
              <div className="flex-grow border-t border-white/[0.08]" />
            </div>

            <form onSubmit={handleEmailStepSubmit} className="space-y-3">
              <input
                ref={emailInputRef}
                id="riding-login-email"
                type="email"
                autoComplete="email"
                required
                value={email}
                disabled={isGoogleLoading}
                onChange={(e) => {
                  setEmail(e.target.value);
                  setErrorMessage(null);
                }}
                placeholder="nome@exemplo.com"
                aria-label="E-mail"
                className="w-full h-11 bg-transparent border border-white/15 focus:border-emerald-500 rounded-xl px-4 text-sm text-white placeholder-neutral-500 focus:outline-none transition-colors"
              />

              {errorMessage && (
                <p className="text-xs text-red-400 flex items-center gap-1.5">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{errorMessage}</span>
                </p>
              )}

              <button
                type="submit"
                disabled={isGoogleLoading || !email.trim()}
                className="w-full h-11 px-4 rounded-xl bg-neutral-900 hover:bg-neutral-800 border border-white/10 disabled:opacity-40 text-white font-medium text-sm transition-colors whitespace-nowrap"
              >
                Continuar com e-mail
              </button>
            </form>

            {import.meta.env.DEV && isDevEnv && (
              <div className="text-center pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setErrorMessage(null);
                    setView('dev_pin');
                  }}
                  className="text-[11px] text-neutral-600 hover:text-neutral-300 transition-colors"
                >
                  DEV
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
