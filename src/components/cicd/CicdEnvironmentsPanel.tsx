/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import { 
  GitBranch, 
  Workflow, 
  CheckCircle2, 
  Clock, 
  ArrowRight, 
  RotateCcw, 
  ToggleLeft, 
  ToggleRight, 
  ShieldCheck, 
  Terminal, 
  ExternalLink,
  Flame,
  Globe2
} from 'lucide-react';

export const CicdEnvironmentsPanel: React.FC = () => {
  const [activeEnvironment, setActiveEnvironment] = useState<'SANDBOX' | 'PRODUCTION'>('SANDBOX');
  const [featureFlags, setFeatureFlags] = useState({
    enableDynamicSurgePricing: true,
    enableAppyPayGpoMulticaixa: true,
    enableGnssDeadReckoning: true,
    enableShamirBreakglassEmergency: true,
    enableVipComfortTier: true
  });
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);

  const pipelineSteps = [
    {
      id: 'step-1',
      title: '1. Google AI Studio (Vite + React 18)',
      description: 'Desenvolvimento, refinamento de código, integração de SDKs e build contínuo.',
      status: 'SUCCESS',
      target: 'ai.studio/build'
    },
    {
      id: 'step-2',
      title: '2. GitHub Enterprise Repository',
      description: 'Controlo de versões, branches protegidas (main/release), revisão por pares e webhook triggers.',
      status: 'SUCCESS',
      target: 'github.com/riding-angola/riding-sovereign'
    },
    {
      id: 'step-3',
      title: '3. Render Cluster (Frankfurt Node Gateway)',
      description: 'Deploy automatizado do serviço Node/Express (dist/server.cjs) com TLSv1.3 e Healthchecks.',
      status: 'SUCCESS',
      target: 'srv-node-adycd2.render.com'
    },
    {
      id: 'step-4',
      title: '4. Firebase Hosting & Firestore Security Rules',
      description: 'Publicação de regras de segurança Zero Client Write, índices compostos e assets imutáveis.',
      status: 'SUCCESS',
      target: 'firebase.google.com'
    }
  ];

  const handleRollback = () => {
    setActionSuccess('Rollback solicitado para a versão estável v1.0.4-frozen. O tráfego do Render e Firebase será redirecionado em 15 segundos.');
    setTimeout(() => setActionSuccess(null), 5000);
  };

  const toggleFlag = (flag: keyof typeof featureFlags) => {
    setFeatureFlags(prev => ({ ...prev, [flag]: !prev[flag] }));
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-200">
      {/* Header */}
      <div className="bg-neutral-900 border border-neutral-800 rounded-2xl p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-lg bg-indigo-950/60 border border-indigo-500/50 flex items-center justify-center text-indigo-400">
            <Workflow className="w-4 h-4" />
          </div>
          <div>
            <h2 className="text-lg font-bold text-white flex items-center gap-2">
              18. CI/CD & Ambientes Soberanos
              <span className="text-[10px] uppercase font-mono px-2 py-0.5 rounded bg-indigo-500/10 text-indigo-400 border border-indigo-500/30">
                Ritual de 4 Etapas
              </span>
            </h2>
            <p className="text-xs text-neutral-400">
              Pipeline de entrega contínua: Google AI Studio → GitHub → Render + Firebase Hosting
            </p>
          </div>
        </div>

        {/* Environment Switcher */}
        <div className="flex items-center gap-2 bg-neutral-950 p-1.5 rounded-xl border border-neutral-800">
          <button
            onClick={() => setActiveEnvironment('SANDBOX')}
            className={`px-3 py-1 rounded-lg text-xs font-bold transition-all ${
              activeEnvironment === 'SANDBOX'
                ? 'bg-amber-600 text-white shadow-sm'
                : 'text-neutral-400 hover:text-white'
            }`}
          >
            Sandbox / QA
          </button>
          <button
            onClick={() => setActiveEnvironment('PRODUCTION')}
            className={`px-3 py-1 rounded-lg text-xs font-bold transition-all ${
              activeEnvironment === 'PRODUCTION'
                ? 'bg-[#005A2B] text-white shadow-sm'
                : 'text-neutral-400 hover:text-white'
            }`}
          >
            Produção Luanda
          </button>
        </div>
      </div>

      {actionSuccess && (
        <div className="bg-emerald-950/80 border border-emerald-500/80 rounded-xl p-3.5 text-emerald-200 text-xs flex items-center gap-2.5 animate-in fade-in">
          <CheckCircle2 className="w-4 h-4 text-emerald-400 flex-shrink-0" />
          <span>{actionSuccess}</span>
        </div>
      )}

      {/* 4-Step Deployment Ritual Visualizer */}
      <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-5 space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-bold text-white flex items-center gap-2">
            <GitBranch className="w-4 h-4 text-[#FFC107]" />
            <span>Fluxo de Deploy Automatizado (Ritual Soberano)</span>
          </h3>
          <span className="text-xs text-emerald-400 font-mono flex items-center gap-1">
            <CheckCircle2 className="w-3.5 h-3.5" /> Pipeline Status: 100% OPERATIONAL
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
          {pipelineSteps.map((step, idx) => (
            <div key={step.id} className="bg-neutral-950 border border-neutral-800 rounded-xl p-3.5 flex flex-col justify-between space-y-2 relative">
              <div className="space-y-1">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-mono text-emerald-400 font-bold bg-emerald-950 px-1.5 py-0.5 rounded border border-emerald-800">
                    ETAPA 0{idx + 1}
                  </span>
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                </div>
                <strong className="text-xs text-white block mt-1">{step.title}</strong>
                <p className="text-[11px] text-neutral-400 leading-relaxed">{step.description}</p>
              </div>

              <div className="pt-2 border-t border-neutral-900 text-[10px] font-mono text-neutral-500 truncate">
                {step.target}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Feature Flags & Rollback Controls */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* Feature Flags */}
        <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-5 space-y-3">
          <h3 className="text-sm font-bold text-white flex items-center gap-2">
            <Flame className="w-4 h-4 text-amber-400" />
            <span>Feature Flags em Tempo Real (Hot-Reload)</span>
          </h3>
          <p className="text-xs text-neutral-400">
            Ativação ou desativação de módulos do sistema sem necessidade de reinício ou recompilação.
          </p>

          <div className="space-y-2 pt-2">
            {Object.entries(featureFlags).map(([key, val]) => (
              <div key={key} className="flex items-center justify-between p-2.5 bg-neutral-950 border border-neutral-800 rounded-lg text-xs">
                <span className="text-neutral-200 font-mono">{key}</span>
                <button
                  onClick={() => toggleFlag(key as keyof typeof featureFlags)}
                  className={`px-2.5 py-1 rounded font-bold text-[11px] transition-colors ${
                    val ? 'bg-emerald-600 text-white' : 'bg-neutral-800 text-neutral-400'
                  }`}
                >
                  {val ? 'ATIVO' : 'DESATIVADO'}
                </button>
              </div>
            ))}
          </div>
        </div>

        {/* Deploy Actions & Rollback */}
        <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-5 space-y-4 flex flex-col justify-between">
          <div className="space-y-2">
            <h3 className="text-sm font-bold text-white flex items-center gap-2">
              <RotateCcw className="w-4 h-4 text-red-400" />
              <span>Controlo de Versões & Rollback Imediato</span>
            </h3>
            <p className="text-xs text-neutral-400">
              Versão atual implantada: <strong className="text-emerald-400 font-mono">v1.0.5-enterprise-frozen</strong>.
              Em caso de anomalia crítica, o botão de Rollback restaura o bundle anterior imediatamente no proxy de tráfego.
            </p>
          </div>

          <div className="space-y-3 bg-neutral-950 p-4 rounded-xl border border-neutral-800">
            <div className="flex items-center justify-between text-xs font-mono">
              <span className="text-neutral-400">Ambiente Alvo:</span>
              <strong className="text-amber-400">{activeEnvironment}</strong>
            </div>
            <div className="flex items-center justify-between text-xs font-mono">
              <span className="text-neutral-400">Commit Hash:</span>
              <strong className="text-neutral-200">#b92c4a1 (main)</strong>
            </div>

            <button
              onClick={handleRollback}
              className="w-full py-2.5 rounded-lg bg-red-600/90 hover:bg-red-600 active:scale-98 text-white font-bold text-xs flex items-center justify-center gap-2 transition-all shadow-lg"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Executar Rollback de Emergência (Zero Downtime)</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
