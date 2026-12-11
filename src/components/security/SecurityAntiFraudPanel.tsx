/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import { useSystem } from '../../context/SystemContext';
import { 
  ShieldCheck, 
  ShieldAlert, 
  KeyRound, 
  Smartphone, 
  Lock, 
  Unlock, 
  AlertTriangle, 
  RefreshCw, 
  Ban, 
  Eye, 
  Activity,
  CheckCircle2
} from 'lucide-react';

export const SecurityAntiFraudPanel: React.FC = () => {
  const { managedCredentials, revokeUserSessions, blockUserCredential, unblockUserCredential } = useSystem();
  const [activeSubTab, setActiveSubTab] = useState<'SESSIONS' | 'ANOMALIES' | 'RATE_LIMITS' | 'SHAMIR'>('SESSIONS');
  const [successToast, setSuccessToast] = useState<string | null>(null);

  const securityIncidents = [
    {
      id: 'sec-evt-901',
      timestamp: '2026-08-29 13:42:10',
      type: 'RAPID_GEO_JUMP',
      ip: '197.149.24.12 (Unitel Luanda)',
      description: 'Telemetria do passageiro saltou 42km em 90 segundos (Suspeita de Mock Location / GPS Spoof)',
      severity: 'HIGH',
      status: 'AUTO_BLOCKED'
    },
    {
      id: 'sec-evt-902',
      timestamp: '2026-08-29 12:15:33',
      type: 'RATE_LIMIT_EXCEEDED',
      ip: '105.172.90.4',
      description: 'Mais de 120 cotações de corrida por minuto originadas da mesma sessão',
      severity: 'MEDIUM',
      status: 'RATE_LIMITED_15M'
    },
    {
      id: 'sec-evt-903',
      timestamp: '2026-08-29 09:30:19',
      type: 'UNAUTHORIZED_PRIVILEGE_ATTEMPT',
      ip: '41.223.119.50',
      description: 'Tentativa de escrita direta em /transactions com token de passageiro comum',
      severity: 'CRITICAL',
      status: 'REJECTED_ZERO_CLIENT_WRITE'
    }
  ];

  const handleRevoke = (id: string, name: string) => {
    revokeUserSessions(id);
    setSuccessToast(`Todas as sessões e tokens JWT do usuário ${name} (${id}) foram revogados com sucesso.`);
    setTimeout(() => setSuccessToast(null), 4000);
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-200">
      {/* Header */}
      <div className="bg-neutral-900 border border-neutral-800 rounded-2xl p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-lg bg-red-950/60 border border-red-500/50 flex items-center justify-center text-red-400">
            <ShieldCheck className="w-4 h-4" />
          </div>
          <div>
            <h2 className="text-lg font-bold text-white flex items-center gap-2">
              16. Segurança & Anti-Fraude
              <span className="text-[10px] uppercase font-mono px-2 py-0.5 rounded bg-red-500/10 text-red-400 border border-red-500/30">
                Zero Client Write Enforced
              </span>
            </h2>
            <p className="text-xs text-neutral-400">
              MFA, sessões ativas, detecção de GPS Spoofing, rate limiting e contenção de privilégios
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <div className="bg-neutral-950 border border-neutral-800 px-3.5 py-1.5 rounded-xl text-center">
            <span className="text-[10px] text-neutral-400 uppercase font-mono block">Sessões Monitoradas</span>
            <span className="text-base font-black font-mono text-emerald-400">{managedCredentials.length}</span>
          </div>
          <div className="bg-neutral-950 border border-red-900/50 px-3.5 py-1.5 rounded-xl text-center">
            <span className="text-[10px] text-red-400 uppercase font-mono block">Anomalias Hoje</span>
            <span className="text-base font-black font-mono text-red-400">3</span>
          </div>
        </div>
      </div>

      {successToast && (
        <div className="bg-emerald-950/80 border border-emerald-500/80 rounded-xl p-3.5 text-emerald-200 text-xs flex items-center gap-2.5 animate-in fade-in">
          <CheckCircle2 className="w-4 h-4 text-emerald-400 flex-shrink-0" />
          <span>{successToast}</span>
        </div>
      )}

      {/* Navigation Sub-Tabs */}
      <div className="flex items-center gap-2 border-b border-neutral-800 pb-3">
        <button
          onClick={() => setActiveSubTab('SESSIONS')}
          className={`px-4 py-2 rounded-xl text-xs font-bold transition-all ${
            activeSubTab === 'SESSIONS' ? 'bg-red-600 text-white shadow' : 'bg-neutral-900 text-neutral-400 hover:text-white'
          }`}
        >
          Sessões & Credenciais Ativas ({managedCredentials.length})
        </button>
        <button
          onClick={() => setActiveSubTab('ANOMALIES')}
          className={`px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 ${
            activeSubTab === 'ANOMALIES' ? 'bg-red-600 text-white shadow' : 'bg-neutral-900 text-neutral-400 hover:text-white'
          }`}
        >
          <span>Detecção de Anomalias & Spoofing</span>
          <span className="px-1.5 py-0.2 rounded-full text-[10px] bg-red-400 text-neutral-950 font-black">3</span>
        </button>
        <button
          onClick={() => setActiveSubTab('RATE_LIMITS')}
          className={`px-4 py-2 rounded-xl text-xs font-bold transition-all ${
            activeSubTab === 'RATE_LIMITS' ? 'bg-red-600 text-white shadow' : 'bg-neutral-900 text-neutral-400 hover:text-white'
          }`}
        >
          Rate Limiting & WAF Rules
        </button>
      </div>

      {/* SESSIONS SUB-TAB */}
      {activeSubTab === 'SESSIONS' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {managedCredentials.map((cred) => (
              <div key={cred.id} className="bg-neutral-900 border border-neutral-800 rounded-xl p-4 space-y-3">
                <div className="flex items-center justify-between pb-2 border-b border-neutral-800">
                  <div className="flex items-center gap-2">
                    <Smartphone className="w-4 h-4 text-[#FFC107]" />
                    <strong className="text-white text-sm">{cred.name}</strong>
                  </div>
                  <span className={`text-[10px] font-mono font-bold px-2 py-0.5 rounded uppercase ${
                    cred.status === 'active' ? 'bg-emerald-500/20 text-emerald-400' : 'bg-red-500/20 text-red-400'
                  }`}>
                    {cred.status}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-2 text-xs bg-neutral-950 p-2.5 rounded-lg border border-neutral-800">
                  <div>
                    <span className="text-[10px] text-neutral-500 font-mono uppercase block">Papel / Role</span>
                    <span className="text-neutral-200 font-mono font-bold uppercase">{cred.role}</span>
                  </div>
                  <div>
                    <span className="text-[10px] text-neutral-500 font-mono uppercase block">MFA Status</span>
                    <span className="text-emerald-400 font-mono font-bold">SMS + Biometria</span>
                  </div>
                  <div>
                    <span className="text-[10px] text-neutral-500 font-mono uppercase block">Última Atualização</span>
                    <span className="text-neutral-300 font-mono">{cred.updatedAt}</span>
                  </div>
                  <div>
                    <span className="text-[10px] text-neutral-500 font-mono uppercase block">Epoch de Sessão</span>
                    <span className="text-amber-400 font-mono font-bold">v{cred.sessionEpoch ?? 1}</span>
                  </div>
                </div>

                <div className="flex items-center justify-end gap-2 pt-2 border-t border-neutral-800">
                  <button
                    onClick={() => handleRevoke(cred.id, cred.name)}
                    className="px-3 py-1.5 rounded-lg bg-neutral-800 hover:bg-neutral-700 text-xs text-neutral-200 transition-colors flex items-center gap-1"
                  >
                    <RefreshCw className="w-3 h-3 text-amber-400" />
                    <span>Revogar Sessões</span>
                  </button>

                  {cred.status === 'active' ? (
                    <button
                      onClick={() => blockUserCredential(cred.id, 'Bloqueio preventivo de segurança')}
                      className="px-3 py-1.5 rounded-lg bg-red-600 hover:bg-red-500 text-xs text-white font-bold transition-colors flex items-center gap-1"
                    >
                      <Ban className="w-3 h-3" />
                      <span>Bloquear Acesso</span>
                    </button>
                  ) : (
                    <button
                      onClick={() => unblockUserCredential(cred.id)}
                      className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-xs text-white font-bold transition-colors flex items-center gap-1"
                    >
                      <Unlock className="w-3 h-3" />
                      <span>Desbloquear</span>
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ANOMALIES SUB-TAB */}
      {activeSubTab === 'ANOMALIES' && (
        <div className="space-y-3">
          {securityIncidents.map((inc) => (
            <div key={inc.id} className="bg-neutral-900 border border-neutral-800 rounded-xl p-4 flex flex-wrap items-start justify-between gap-4">
              <div className="space-y-1 max-w-2xl">
                <div className="flex items-center gap-2">
                  <span className="font-mono text-xs font-bold text-red-400 bg-red-950/80 px-2 py-0.5 rounded border border-red-800">
                    {inc.type}
                  </span>
                  <span className="text-xs text-neutral-400 font-mono">{inc.timestamp}</span>
                  <span className="text-xs font-mono text-amber-400">IP: {inc.ip}</span>
                </div>
                <p className="text-xs text-neutral-200 mt-1">{inc.description}</p>
              </div>

              <div className="flex items-center gap-2">
                <span className="text-xs font-mono font-bold px-2.5 py-1 rounded bg-neutral-950 border border-neutral-800 text-neutral-300">
                  {inc.status}
                </span>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* RATE LIMITING */}
      {activeSubTab === 'RATE_LIMITS' && (
        <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-5 space-y-4">
          <h3 className="text-sm font-bold text-white flex items-center gap-2">
            <Activity className="w-4 h-4 text-emerald-400" />
            <span>Configurações Ativas do WAF e Rate Limiter (Token Bucket Luanda)</span>
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
            <div className="bg-neutral-950 p-3 rounded-lg border border-neutral-800">
              <span className="text-neutral-500 font-mono uppercase block">/api/v1/rides/quote</span>
              <strong className="text-white block text-sm mt-0.5">30 req / minuto</strong>
              <span className="text-emerald-400 text-[11px]">Proteção contra scraping de tarifas</span>
            </div>
            <div className="bg-neutral-950 p-3 rounded-lg border border-neutral-800">
              <span className="text-neutral-500 font-mono uppercase block">/api/v1/payments/charge</span>
              <strong className="text-white block text-sm mt-0.5">5 req / minuto</strong>
              <span className="text-amber-400 text-[11px]">Anti-carding e anti-fraude GPO</span>
            </div>
            <div className="bg-neutral-950 p-3 rounded-lg border border-neutral-800">
              <span className="text-neutral-500 font-mono uppercase block">/api/v1/drivers/telemetry</span>
              <strong className="text-white block text-sm mt-0.5">1 req / segundo</strong>
              <span className="text-emerald-400 text-[11px]">Ingestão contínua GNSS</span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
