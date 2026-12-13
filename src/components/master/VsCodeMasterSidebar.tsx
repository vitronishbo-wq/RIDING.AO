/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import { useSystem } from '../../context/SystemContext';
import { MasterTab } from '../../utils/spaRouter';
import {
  ChevronRight,
  ChevronDown,
  Layers,
  Smartphone,
  BookOpen,
  Cpu,
  Network,
  Database,
  Coins,
  Mail,
  MessageSquare,
  FlaskConical,
  Terminal,
  Palette,
  Activity,
  Radio,
  Car,
  ShieldCheck,
  Workflow,
  Search,
  PanelLeftClose,
  PanelLeft,
  LogOut,
  UserCheck,
  Wallet,
  Sliders,
  Wrench
} from 'lucide-react';

interface LabModuleItem {
  id: MasterTab;
  number: number;
  label: string;
  badge?: string;
}

const LAB_MODULES: LabModuleItem[] = [
  { id: 'shell', number: 1, label: 'Unified Shell & RBAC', badge: 'V2.0' },
  { id: 'simulator', number: 2, label: 'Simulador Dual (Web/PWA)' },
  { id: 'constitution', number: 3, label: 'Constituição RIDING.ao', badge: 'FROZEN' },
  { id: 'matching', number: 4, label: 'Motor de Matching' },
  { id: 'topology', number: 5, label: 'Topologia & Rede' },
  { id: 'database', number: 6, label: 'Bancos (Firestore / SQL)' },
  { id: 'finance', number: 7, label: 'Cadeia Financeira (Cap 17)' },
  { id: 'gmail', number: 8, label: 'Gmail & Recibos' },
  { id: 'chat', number: 9, label: 'Google Chat & Frota' },
  { id: 'tests', number: 10, label: 'Testes de Integração' },
  { id: 'api', number: 11, label: 'APIs & Payloads' },
  { id: 'design', number: 12, label: 'Design System' },
  { id: 'analytics', number: 13, label: 'Eventos & Auditoria' },
  { id: 'operations', number: 14, label: 'Central Viagens (Legado)' },
  { id: 'fleet', number: 15, label: 'Frota & Docs (Legado)' },
  { id: 'security', number: 16, label: 'Segurança & Shamir' },
  { id: 'sre', number: 17, label: 'Observabilidade & SRE' },
  { id: 'cicd', number: 18, label: 'CI/CD & Ambientes' }
];

export const VsCodeMasterSidebar: React.FC<{
  isOpen: boolean;
  onToggle: () => void;
  onOpenCommandPalette?: () => void;
  liveStats?: {
    onlineDrivers: number;
    pendingDrivers: number;
    activeRides: number;
  };
}> = ({ isOpen, onToggle, onOpenCommandPalette, liveStats }) => {
  const { activeTab, setActiveTab, currentIdentity, lockAndReturnToPublic } = useSystem();

  // Collapsed by default per operational design requirement
  const [labOpen, setLabOpen] = useState(false);
  const [labSearch, setLabSearch] = useState('');

  const operationalTabs: {
    id: MasterTab;
    label: string;
    subtitle: string;
    icon: React.ComponentType<{ className?: string }>;
    badge?: string;
    badgeTone?: string;
  }[] = [
    {
      id: 'live',
      label: '1. Ao Vivo',
      subtitle: 'Radar, corridas & alertas',
      icon: Radio,
      badge: liveStats && liveStats.activeRides > 0 ? `${liveStats.activeRides}` : undefined,
      badgeTone: 'bg-emerald-500 text-white'
    },
    {
      id: 'fleet_ops',
      label: '2. Frota',
      subtitle: 'Motoristas, docs & áudio',
      icon: Car,
      badge: liveStats && liveStats.pendingDrivers > 0 ? `${liveStats.pendingDrivers} PEND` : undefined,
      badgeTone: 'bg-[#FFC107] text-neutral-950'
    },
    {
      id: 'cash',
      label: '3. Caixa (85/15)',
      subtitle: 'Dívida cash & liquidações',
      icon: Wallet
    },
    {
      id: 'rules',
      label: '4. Regras',
      subtitle: 'Mínimo 500 Kz & dinâmica',
      icon: Sliders
    }
  ];

  const isLabModuleSelected = LAB_MODULES.some((m) => m.id === activeTab);
  const filteredLabModules = LAB_MODULES.filter(
    (m) =>
      !labSearch.trim() ||
      m.label.toLowerCase().includes(labSearch.toLowerCase()) ||
      String(m.number).includes(labSearch)
  );

  const getLabIcon = (id: MasterTab) => {
    switch (id) {
      case 'shell':
        return Layers;
      case 'simulator':
        return Smartphone;
      case 'constitution':
        return BookOpen;
      case 'matching':
        return Cpu;
      case 'topology':
        return Network;
      case 'database':
        return Database;
      case 'finance':
        return Coins;
      case 'gmail':
        return Mail;
      case 'chat':
        return MessageSquare;
      case 'tests':
        return FlaskConical;
      case 'api':
        return Terminal;
      case 'design':
        return Palette;
      case 'analytics':
      case 'sre':
        return Activity;
      case 'operations':
        return Radio;
      case 'fleet':
        return Car;
      case 'security':
        return ShieldCheck;
      case 'cicd':
        return Workflow;
      default:
        return Terminal;
    }
  };

  return (
    <aside
      className={`fixed top-0 bottom-0 left-0 z-40 flex transition-all duration-200 select-none ${
        isOpen ? 'w-72' : 'w-12'
      }`}
      style={{ height: '100vh' }}
    >
      {/* Slim Left Activity Rail (48px) */}
      <div className="w-12 bg-[#181818] border-r border-[#2B2B2B] flex flex-col items-center justify-between py-3 text-neutral-400 z-50">
        <div className="flex flex-col items-center gap-2.5">
          <button
            onClick={onToggle}
            className="w-8 h-8 rounded-lg bg-[#005A2B] border border-[#FFC107]/60 flex items-center justify-center font-mono font-black italic text-[#FFC107] text-sm shadow-md hover:scale-105 transition-all"
            title="Alternar barra"
            aria-label="Alternar barra"
          >
            R
          </button>

          <div className="w-6 h-[1px] bg-neutral-800" />

          {operationalTabs.map((tab) => {
            const Icon = tab.icon;
            const selected = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`w-9 h-9 rounded-lg flex items-center justify-center transition-colors relative ${
                  selected
                    ? 'text-[#FFC107] bg-neutral-800/90 before:absolute before:left-0 before:top-1.5 before:bottom-1.5 before:w-0.5 before:bg-[#FFC107]'
                    : 'text-neutral-400 hover:text-white'
                }`}
                title={tab.label}
                aria-label={tab.label}
              >
                <Icon className="w-4 h-4" />
              </button>
            );
          })}

          {onOpenCommandPalette && (
            <button
              onClick={onOpenCommandPalette}
              className="w-9 h-9 rounded-lg flex items-center justify-center text-neutral-400 hover:text-white hover:bg-neutral-800/70 transition-colors"
              title="Pesquisa (Ctrl+K)"
              aria-label="Pesquisa Global"
            >
              <Search className="w-4 h-4" />
            </button>
          )}
        </div>

        <div className="flex flex-col items-center gap-2">
          <button
            onClick={() => {
              setLabOpen((prev) => !prev);
              if (!isOpen) onToggle();
            }}
            className={`w-8 h-8 rounded-lg flex items-center justify-center transition-colors ${
              isLabModuleSelected ? 'text-amber-400 bg-neutral-800' : 'text-neutral-500 hover:text-white'
            }`}
            title="Engenharia / Lab"
            aria-label="Engenharia e Lab"
          >
            <Wrench className="w-3.5 h-3.5" />
          </button>

          <button
            onClick={lockAndReturnToPublic}
            className="w-8 h-8 rounded-lg bg-red-950/80 border border-red-800/80 text-red-400 hover:bg-red-700 hover:text-white flex items-center justify-center transition-all"
            title="Sair Master"
            aria-label="Sair Master"
          >
            <LogOut className="w-3.5 h-3.5" />
          </button>

          <button
            onClick={onToggle}
            className="w-8 h-8 rounded-lg text-neutral-500 hover:text-neutral-300 flex items-center justify-center"
            title={isOpen ? 'Recolher barra' : 'Expandir barra'}
            aria-label={isOpen ? 'Recolher barra' : 'Expandir barra'}
          >
            {isOpen ? <PanelLeftClose className="w-4 h-4" /> : <PanelLeft className="w-4 h-4" />}
          </button>
        </div>
      </div>

      {/* Expanded Operational Navigation Drawer */}
      {isOpen && (
        <div className="flex-1 bg-[#1B1B1B] border-r border-[#2B2B2B] flex flex-col text-neutral-300 text-xs overflow-hidden shadow-2xl">
          {/* Header */}
          <div className="h-10 px-3 flex items-center justify-between border-b border-[#2B2B2B] bg-[#181818]">
            <span className="text-[11px] font-bold tracking-wider text-neutral-300 uppercase">
              CENTRO OPERACIONAL
            </span>
            <span className="px-1.5 py-0.5 bg-[#005A2B] text-[#FFC107] font-mono text-[9px] rounded font-black">
              AO VIVO
            </span>
          </div>

          {/* Global Ctrl+K Search Trigger */}
          {onOpenCommandPalette && (
            <div className="p-2.5 border-b border-[#2B2B2B] bg-[#161616]">
              <button
                onClick={onOpenCommandPalette}
                className="w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl bg-[#111111] hover:bg-neutral-900 border border-neutral-800 text-neutral-400 hover:text-white transition-colors"
              >
                <span className="flex items-center gap-2 text-[11px] truncate">
                  <Search className="w-3.5 h-3.5 text-[#FFC107] shrink-0" />
                  <span className="truncate">Motorista, matrícula, corrida...</span>
                </span>
                <kbd className="px-1.5 py-0.5 rounded bg-neutral-800 text-[9px] font-mono text-neutral-300 shrink-0">
                  Ctrl+K
                </kbd>
              </button>
            </div>
          )}

          {/* 4 Primary Operational Tabs */}
          <div className="p-2 space-y-1">
            {operationalTabs.map((tab) => {
              const Icon = tab.icon;
              const isSelected = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id)}
                  className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl text-left transition-all ${
                    isSelected
                      ? 'bg-[#005A2B] text-white shadow-sm border border-emerald-500/30'
                      : 'hover:bg-neutral-800/70 text-neutral-300 border border-transparent'
                  }`}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <Icon className={`w-4 h-4 shrink-0 ${isSelected ? 'text-[#FFC107]' : 'text-neutral-400'}`} />
                    <span className="text-xs font-bold truncate">{tab.label}</span>
                  </div>
                  {tab.badge && (
                    <span
                      className={`text-[9px] font-mono font-bold px-1.5 py-0.5 rounded shrink-0 ${
                        tab.badgeTone || 'bg-neutral-800 text-neutral-200'
                      }`}
                    >
                      {tab.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          <div className="flex-1 overflow-y-auto px-2.5 pb-2">
            {/* Collapsed Footer Accordion: Engenharia / Lab (All 18 Original Technical Modules) */}
            <div className="mt-2 border-t border-[#2B2B2B] pt-2">
              <button
                onClick={() => setLabOpen((prev) => !prev)}
                className="w-full flex items-center justify-between px-2 py-2 rounded-lg hover:bg-neutral-800/70 text-neutral-400 hover:text-neutral-200 transition-colors"
              >
                <span className="flex items-center gap-2 font-mono text-[10px] font-bold uppercase tracking-wider">
                  <Wrench className="w-3.5 h-3.5 text-neutral-500" />
                  <span>Engenharia / Lab (18)</span>
                </span>
                {labOpen ? (
                  <ChevronDown className="w-3.5 h-3.5 text-neutral-500" />
                ) : (
                  <ChevronRight className="w-3.5 h-3.5 text-neutral-500" />
                )}
              </button>

              {labOpen && (
                <div className="mt-1.5 space-y-1 pl-1">
                  <input
                    type="text"
                    value={labSearch}
                    onChange={(e) => setLabSearch(e.target.value)}
                    placeholder="Filtrar 18 módulos..."
                    className="w-full bg-[#121212] border border-neutral-800 rounded-lg px-2.5 py-1.5 text-[11px] text-white placeholder-neutral-500 focus:outline-none focus:border-emerald-500 mb-1"
                  />
                  {filteredLabModules.map((mod) => {
                    const ModIcon = getLabIcon(mod.id);
                    const isSelected = activeTab === mod.id;
                    return (
                      <button
                        key={mod.id}
                        onClick={() => setActiveTab(mod.id)}
                        className={`w-full flex items-center justify-between px-2 py-1.5 rounded-lg text-left transition-colors ${
                          isSelected
                            ? 'bg-[#005A2B] text-white font-semibold'
                            : 'hover:bg-neutral-800/70 text-neutral-400 hover:text-neutral-200'
                        }`}
                      >
                        <span className="flex items-center gap-2 min-w-0 pr-1">
                          <ModIcon className={`w-3.5 h-3.5 shrink-0 ${isSelected ? 'text-[#FFC107]' : 'text-neutral-500'}`} />
                          <span className="truncate text-[11px]">
                            {mod.number}. {mod.label}
                          </span>
                        </span>
                        {mod.badge && (
                          <span className="text-[9px] font-mono px-1 py-0.2 rounded bg-neutral-800 text-neutral-300 shrink-0">
                            {mod.badge}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          {/* Session Footer */}
          <div className="p-2.5 border-t border-[#2B2B2B] bg-[#161616] space-y-2 text-[10px] text-neutral-400">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 truncate">
                <UserCheck className="w-3.5 h-3.5 text-[#FFC107] shrink-0" />
                <span className="truncate font-mono">{currentIdentity.name}</span>
              </div>
              <span className="font-mono text-emerald-400 text-[9px] uppercase px-1.5 py-0.5 rounded bg-emerald-950 border border-emerald-800 shrink-0">
                SUPER ADMIN
              </span>
            </div>
            <button
              onClick={lockAndReturnToPublic}
              className="w-full py-1.5 px-2.5 rounded-lg bg-red-950/60 hover:bg-red-700 border border-red-800/70 text-red-100 text-[11px] font-semibold flex items-center justify-center gap-1.5 transition-colors"
            >
              <LogOut className="w-3 h-3 shrink-0" />
              <span>Voltar ao Passageiro (Público)</span>
            </button>
          </div>
        </div>
      )}
    </aside>
  );
};
