/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * RIDING.ao — Passo 1: Registo Ultra Rápido do Motorista (Alta Conversão / Baixa Fricção)
 * Apenas 4 campos: Nome, Telemóvel, E-mail e Palavra-passe.
 */

import React, { useState } from 'react';
import { useSystem } from '../../context/SystemContext';
import { ArrowRight, Car, Eye, EyeOff, Lock, Mail, Phone, User, X } from 'lucide-react';
import { isValidAngolaPhone } from '../../utils/angolaPhone';

export const DriverQuickSignupModal: React.FC = () => {
  const {
    driverSignupOpen,
    setDriverSignupOpen,
    setTriggerDialpadOpen,
    registerNewDriverQuick
  } = useSystem();

  const [name, setName] = useState('');
  const [phone, setPhone] = useState('+244 ');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  if (!driverSignupOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;

    const cleanName = name.trim();
    const cleanPhone = phone.trim();
    const cleanEmail = email.trim();

    if (cleanName.length < 2) {
      setErrorMsg('Introduza o seu nome completo.');
      return;
    }
    if (!isValidAngolaPhone(cleanPhone)) {
      setErrorMsg('Introduza um telemóvel angolano válido (+244 9XX XXX XXX).');
      return;
    }
    if (!cleanEmail || !cleanEmail.includes('@')) {
      setErrorMsg('Introduza um e-mail válido.');
      return;
    }
    if (password.length < 6) {
      setErrorMsg('A palavra-passe deve ter pelo menos 6 caracteres.');
      return;
    }

    setErrorMsg(null);
    setIsSubmitting(true);

    try {
      const res = await registerNewDriverQuick({
        name: cleanName,
        phone: cleanPhone,
        email: cleanEmail,
        password
      });

      if (res.status !== 'DRIVER') {
        setErrorMsg('Não foi possível abrir o cockpit do motorista.');
        return;
      }

      setName('');
      setPhone('+244 ');
      setEmail('');
      setPassword('');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao criar conta de motorista.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-4 animate-in fade-in duration-150"
      role="dialog"
      aria-modal="true"
      aria-label="Registo Rápido de Motorista"
    >
      <div className="w-full max-w-[390px] bg-[#0D131D] border border-white/15 rounded-3xl p-6 shadow-2xl space-y-5">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-[#005A2B] border border-emerald-400/40 flex items-center justify-center shrink-0">
              <Car className="w-5 h-5 text-[#FFC107]" />
            </div>
            <div>
              <h2 className="text-base font-bold text-white leading-tight">Conduzir com a RIDING</h2>
              <p className="text-xs text-neutral-400">Cadastro em 30 segundos · Sem burocracia</p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setDriverSignupOpen(false)}
            className="p-2 rounded-xl text-neutral-400 hover:text-white hover:bg-white/10 transition-colors"
            aria-label="Fechar"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {errorMsg && (
          <div className="p-3 rounded-2xl bg-red-950/60 border border-red-500/40 text-red-200 text-xs leading-relaxed">
            {errorMsg}
          </div>
        )}

        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-3">
          <div className="space-y-1">
            <label htmlFor="drv-quick-name" className="text-xs font-medium text-neutral-300 block">
              Nome
            </label>
            <div className="relative flex items-center">
              <User className="w-4 h-4 text-neutral-500 absolute left-3.5 pointer-events-none" />
              <input
                id="drv-quick-name"
                type="text"
                autoFocus
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Ex: Manuel Sebastião"
                className="w-full bg-[#070B11] border border-white/10 focus:border-emerald-500 rounded-2xl pl-10 pr-3.5 py-2.5 text-sm text-white placeholder-neutral-500 focus:outline-none"
              />
            </div>
          </div>

          <div className="space-y-1">
            <label htmlFor="drv-quick-phone" className="text-xs font-medium text-neutral-300 block">
              Telemóvel
            </label>
            <div className="relative flex items-center">
              <Phone className="w-4 h-4 text-neutral-500 absolute left-3.5 pointer-events-none" />
              <input
                id="drv-quick-phone"
                type="tel"
                required
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+244 923 000 000"
                className="w-full bg-[#070B11] border border-white/10 focus:border-emerald-500 rounded-2xl pl-10 pr-3.5 py-2.5 text-sm text-white placeholder-neutral-500 focus:outline-none"
              />
            </div>
          </div>

          <div className="space-y-1">
            <label htmlFor="drv-quick-email" className="text-xs font-medium text-neutral-300 block">
              E-mail
            </label>
            <div className="relative flex items-center">
              <Mail className="w-4 h-4 text-neutral-500 absolute left-3.5 pointer-events-none" />
              <input
                id="drv-quick-email"
                type="email"
                autoComplete="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="nome@exemplo.com"
                className="w-full bg-[#070B11] border border-white/10 focus:border-emerald-500 rounded-2xl pl-10 pr-3.5 py-2.5 text-sm text-white placeholder-neutral-500 focus:outline-none"
              />
            </div>
          </div>

          <div className="space-y-1">
            <label htmlFor="drv-quick-password" className="text-xs font-medium text-neutral-300 block">
              Palavra-passe
            </label>
            <div className="relative flex items-center">
              <Lock className="w-4 h-4 text-neutral-500 absolute left-3.5 pointer-events-none" />
              <input
                id="drv-quick-password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="new-password"
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Mínimo 6 caracteres"
                className="w-full bg-[#070B11] border border-white/10 focus:border-emerald-500 rounded-2xl pl-10 pr-10 py-2.5 text-sm text-white placeholder-neutral-500 focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                className="absolute right-3 text-neutral-500 hover:text-white p-1"
                aria-label={showPassword ? 'Ocultar senha' : 'Mostrar senha'}
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          <button
            type="submit"
            disabled={isSubmitting}
            className="w-full min-h-[50px] mt-1 rounded-2xl bg-[#005A2B] hover:bg-[#047038] disabled:opacity-50 text-white font-bold text-sm flex items-center justify-center gap-2 transition-colors shadow-lg"
          >
            {isSubmitting ? (
              <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
            ) : (
              <>
                <span>Começar agora</span>
                <ArrowRight className="w-4 h-4 text-[#FFC107]" />
              </>
            )}
          </button>
        </form>

        <div className="pt-1 border-t border-white/10 flex items-center justify-between text-xs">
          <span className="text-neutral-400">Já está registado?</span>
          <button
            type="button"
            onClick={() => {
              setDriverSignupOpen(false);
              setTriggerDialpadOpen(true);
            }}
            className="text-[#FFC107] hover:text-amber-300 font-semibold transition-colors"
          >
            Entrar na conta
          </button>
        </div>
      </div>
    </div>
  );
};
