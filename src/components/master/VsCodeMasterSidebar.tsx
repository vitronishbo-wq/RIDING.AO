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
  Settings,
  Folder,
  FolderOpen,
  FileCode2,
  Lock,
  LogOut,
  UserCheck,
  Zap,
  Globe2,
  Sparkles
} from 'lucide-react';

interface ModuleTreeNode {
  id: MasterTab;
  number: number;
  label: string;
  badge?: string;
  badgeColor?: string;
  icon: React.ComponentType<{ className?: string }>;
  description: string;
  subItems?: string[];
}

interface ModuleDomainFolder {
  id: string;
  name: string;
  icon: React.ComponentType<{ className?: string }>;
  modules: ModuleTreeNode[];
}

export const VsCodeMasterSidebar: React.FC<{
  isOpen: boolean;
  onToggle: () => void;
}> = ({ isOpen, onToggle }) => {
  const {
    activeTab,
    setActiveTab,
    lastMatchingLatencyMs,
    activeTrip,
    escalationSession,
    currentIdentity,
    lockAndReturnToPublic,
    terminateEscalationSession,
    drivers
  } = useSystem();

  const [searchQuery, setSearchQuery] = useState('');
  const [activeActivityIcon, setActiveActivityIcon] = useState<'explorer' | 'search' | 'git' | 'sre' | 'settings'>('explorer');

  // Folders state (expanded/collapsed)
  const [expandedFolders, setExpandedFolders] = useState<Record<string, boolean>>({
    'core': true,
    'operations': true,
    'finance': true,
    'infra': true,
    'security': true,
    'sre': true,
    'cicd': true,
    'workspace': false
  });

  const toggleFolder = (folderId: string) => {
    setExpandedFolders(prev => ({ ...prev, [folderId]: !prev[folderId] }));
  };

  const domainFolders: ModuleDomainFolder[] = [
    {
      id: 'core',
      name: '01. CORE & DESPACHO',
      icon: Cpu,
      modules: [
        {
          id: 'shell',
          number: 1,
          label: 'V2 Unified Shell & RBAC',
          badge: escalationSession.isActive ? `${escalationSession.remainingSeconds}s` : 'V2.0',
          badgeColor: 'bg-amber-500 text-neutral-950',
          icon: Layers,
          description: 'Cockpit unificado com 3 smartphones & controlo de privilégios Founder'
        },
        {
          id: 'simulator',
          number: 2,
          label: 'Simulador Dual (Flutter)',
          badge: activeTrip ? 'EM CURSO' : undefined,
          badgeColor: 'bg-emerald-500 text-white',
          icon: Smartphone,
          description: 'Simulação interativa simultânea do Passageiro e Motorista'
        },
        {
          id: 'matching',
          number: 4,
          label: 'Motor de Matching',
          badge: `${lastMatchingLatencyMs}ms`,
          badgeColor: 'bg-emerald-500 text-white font-mono',
          icon: Cpu,
          description: 'Despacho geospacial com K-Ring Luanda & SLA < 100ms'
        }
      ]
    },
    {
      id: 'operations',
      name: '02. OPERAÇÕES EM TEMPO REAL',
      icon: Radio,
      modules: [
        {
          id: 'operations',
          number: 14,
          label: 'Central de Viagens & Despacho',
          badge: 'AO VIVO',
          badgeColor: 'bg-emerald-500 text-white animate-pulse',
          icon: Radio,
          description: 'Viagens ativas, monitor de passageiros/motoristas e intervenções operacionais',
          subItems: ['Viagens em Curso', 'Passageiros & Motoristas', 'Gestão de Incidentes']
        },
        {
          id: 'fleet',
          number: 15,
          label: 'Motoristas & Frota',
          badge: `${drivers.length} ATIVOS`,
          badgeColor: 'bg-[#FFC107] text-neutral-950 font-mono',
          icon: Car,
          description: 'Onboarding, validação de documentos, inspeções e pool online/offline',
          subItems: ['Onboarding & Documentos', 'Inspeções Técnicas', 'Pool de Disponibilidade']
        }
      ]
    },
    {
      id: 'finance',
      name: '03. FINANÇAS & GOVERNANÇA',
      icon: Coins,
      modules: [
        {
          id: 'constitution',
          number: 3,
          label: 'Constituição RIDING.ao',
          badge: 'FROZEN',
          badgeColor: 'bg-sky-500 text-white',
          icon: BookOpen,
          description: '15 Capítulos imutáveis de governança de mobilidade soberana'
        },
        {
          id: 'finance',
          number: 7,
          label: 'Cadeia Financeira (Cap 17)',
          badge: 'AppyPay',
          badgeColor: 'bg-emerald-600 text-white',
          icon: Coins,
          description: 'Ledger de partidas dobradas, divisão 85/15 e Multicaixa Express'
        }
      ]
    },
    {
      id: 'infra',
      name: '04. INFRAESTRUTURA & DADOS',
      icon: Database,
      modules: [
        {
          id: 'topology',
          number: 5,
          label: 'Topologia & Rede',
          icon: Network,
          description: 'Topologia distribuída (Render Frankfurt & Luanda Gateway)'
        },
        {
          id: 'database',
          number: 6,
          label: 'Bancos & Dados (Firestore / SQL)',
          badge: '7 COLEÇÕES',
          badgeColor: 'bg-emerald-600 text-white',
          icon: Database,
          description: 'Esquemas de dados, índices compostos e regras de isolamento'
        }
      ]
    },
    {
      id: 'security',
      name: '05. SEGURANÇA & ANTI-FRAUDE',
      icon: ShieldCheck,
      modules: [
        {
          id: 'security',
          number: 16,
          label: 'Segurança & Anti-Fraude',
          badge: 'SHAMIR K-DE-N',
          badgeColor: 'bg-red-600 text-white',
          icon: ShieldCheck,
          description: 'MFA, sessões, anomalias de GPS spoofing e rate limiting',
          subItems: ['MFA & Sessões Ativas', 'Detecção de Spoofing', 'Rate Limiting']
        }
      ]
    },
    {
      id: 'sre',
      name: '06. OBSERVABILIDADE & SRE',
      icon: Activity,
      modules: [
        {
          id: 'sre',
          number: 17,
          label: 'Observabilidade & SRE',
          badge: '99.98% UP',
          badgeColor: 'bg-emerald-600 text-white',
          icon: Activity,
          description: 'Uptime, latências P50/P95/P99, logs em tempo real e saúde do cluster',
          subItems: ['Uptime & SLAs', 'Latência P50/P95/P99', 'Cluster Health']
        },
        {
          id: 'analytics',
          number: 13,
          label: 'Eventos & Auditoria',
          icon: Activity,
          description: 'Stream imutável de telemetria, despacho e auditoria'
        }
      ]
    },
    {
      id: 'cicd',
      name: '07. CI/CD & AMBIENTES',
      icon: Workflow,
      modules: [
        {
          id: 'cicd',
          number: 18,
          label: 'CI/CD & Ambientes Soberanos',
          badge: '4 ETAPAS',
          badgeColor: 'bg-indigo-600 text-white',
          icon: Workflow,
          description: 'Google AI Studio → GitHub → Render + Firebase Hosting',
          subItems: ['Status dos Workflows', 'Deploy & Rollback', 'Feature Flags']
        }
      ]
    },
    {
      id: 'workspace',
      name: '08. WORKSPACE & FERRAMENTAS',
      icon: Terminal,
      modules: [
        {
          id: 'gmail',
          number: 8,
          label: 'Gmail & Recibos',
          badge: 'Workspace',
          icon: Mail,
          description: 'Emissão de faturas certificadas e comprovativos'
        },
        {
          id: 'chat',
          number: 9,
          label: 'Google Chat & Frota',
          badge: 'Workspace',
          icon: MessageSquare,
          description: 'Alertas operacionais e canal de despacho em tempo real'
        },
        {
          id: 'tests',
          number: 10,
          label: 'Testes de Integração',
          badge: '8 SUÍTES',
          badgeColor: 'bg-emerald-600 text-white',
          icon: FlaskConical,
          description: 'Suíte automatizada de testes do cluster'
        },
        {
          id: 'api',
          number: 11,
          label: 'APIs & Payloads',
          icon: Terminal,
          description: 'Sandbox interativa e documentação OpenAPI'
        },
        {
          id: 'design',
          number: 12,
          label: 'Design System',
          icon: Palette,
          description: 'Componentes de UI e paleta institucional de Angola'
        }
      ]
    }
  ];

  const handleExitAdmin = () => {
    lockAndReturnToPublic();
  };

  // Filter modules based on search
  const filteredFolders = domainFolders.map(folder => {
    const matchingModules = folder.modules.filter(m => 
      m.label.toLowerCase().includes(searchQuery.toLowerCase()) ||
      m.description.toLowerCase().includes(searchQuery.toLowerCase()) ||
      m.number.toString().includes(searchQuery)
    );
    return { ...folder, modules: matchingModules };
  }).filter(f => f.modules.length > 0);

  return (
    <aside
      className={`fixed top-0 bottom-0 left-0 z-40 flex transition-all duration-200 select-none ${
        isOpen ? 'w-80' : 'w-12'
      }`}
      style={{ height: '100vh' }}
    >
      {/* 1. VS CODE ACTIVITY BAR (Ultra Slim Left Column: 48px) */}
      <div className="w-12 bg-[#181818] border-r border-[#2B2B2B] flex flex-col items-center justify-between py-3 text-neutral-400 z-50">
        {/* Brand Logo / Top Toggle */}
        <div className="flex flex-col items-center gap-3">
          <button
            onClick={onToggle}
            className="w-8 h-8 rounded-lg bg-[#005A2B] border border-[#FFC107]/60 flex items-center justify-center font-mono font-black italic text-[#FFC107] text-sm shadow-md hover:scale-105 transition-all"
            title="RIDING.ao OS (Alternar Barra Lateral)"
          >
            R
          </button>

          <div className="w-6 h-[1px] bg-neutral-800" />

          {/* Activity Icons */}
          <button
            onClick={() => {
              setActiveActivityIcon('explorer');
              if (!isOpen) onToggle();
            }}
            className={`w-9 h-9 rounded-lg flex items-center justify-center transition-colors relative ${
              activeActivityIcon === 'explorer' && isOpen
                ? 'text-white bg-neutral-800/80 before:absolute before:left-0 before:top-1.5 before:bottom-1.5 before:w-0.5 before:bg-[#FFC107]'
                : 'text-neutral-400 hover:text-white'
            }`}
            title="Explorador de Módulos (18 Domínios)"
          >
            <Layers className="w-4 h-4" />
          </button>

          <button
            onClick={() => {
              setActiveActivityIcon('search');
              if (!isOpen) onToggle();
            }}
            className={`w-9 h-9 rounded-lg flex items-center justify-center transition-colors ${
              activeActivityIcon === 'search' ? 'text-white bg-neutral-800/80' : 'text-neutral-400 hover:text-white'
            }`}
            title="Pesquisa Rápida de Módulos"
          >
            <Search className="w-4 h-4" />
          </button>

          <button
            onClick={() => {
              setActiveTab('cicd');
              if (!isOpen) onToggle();
            }}
            className={`w-9 h-9 rounded-lg flex items-center justify-center transition-colors ${
              activeTab === 'cicd' ? 'text-indigo-400 bg-neutral-800/80' : 'text-neutral-400 hover:text-white'
            }`}
            title="CI/CD & Ambientes (GitHub/Render/Firebase)"
          >
            <Workflow className="w-4 h-4" />
          </button>

          <button
            onClick={() => {
              setActiveTab('sre');
              if (!isOpen) onToggle();
            }}
            className={`w-9 h-9 rounded-lg flex items-center justify-center transition-colors ${
              activeTab === 'sre' ? 'text-emerald-400 bg-neutral-800/80' : 'text-neutral-400 hover:text-white'
            }`}
            title="Observabilidade & SRE Luanda"
          >
            <Activity className="w-4 h-4" />
          </button>
        </div>

        {/* Bottom Activity Icons: Admin Exit / Settings */}
        <div className="flex flex-col items-center gap-2">
          <button
            onClick={handleExitAdmin}
            className="w-8 h-8 rounded-lg bg-red-950/80 border border-red-800/80 text-red-400 hover:bg-red-700 hover:text-white flex items-center justify-center transition-all"
            title="Sair da Sessão Master (Voltar ao Smartphone Público)"
          >
            <LogOut className="w-3.5 h-3.5" />
          </button>

          <button
            onClick={onToggle}
            className="w-8 h-8 rounded-lg text-neutral-500 hover:text-neutral-300 flex items-center justify-center"
            title={isOpen ? 'Recolher Barra Lateral' : 'Expandir Barra Lateral'}
          >
            {isOpen ? <PanelLeftClose className="w-4 h-4" /> : <PanelLeft className="w-4 h-4" />}
          </button>
        </div>
      </div>

      {/* 2. VS CODE EXPLORER PANE (Treeview: Father-Child-Grandchild: 272px) */}
      {isOpen && (
        <div className="flex-1 bg-[#1F1F1F] border-r border-[#2B2B2B] flex flex-col text-neutral-300 text-xs overflow-hidden shadow-2xl animate-in fade-in slide-in-from-left-2 duration-150">
          {/* Pane Title Bar */}
          <div className="h-10 px-3 flex items-center justify-between border-b border-[#2B2B2B] bg-[#181818] text-[11px] font-bold tracking-wider text-neutral-400 uppercase">
            <span className="truncate">PAINEL ENTERPRISE (18 MÓDULOS)</span>
            <div className="flex items-center gap-1">
              <span className="px-1.5 py-0.2 bg-[#005A2B] text-[#FFC107] font-mono text-[9px] rounded font-black">
                v1.0.5
              </span>
            </div>
          </div>

          {/* Search Input Box */}
          <div className="p-2 border-b border-[#2B2B2B] bg-[#1A1A1A]">
            <div className="relative">
              <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-neutral-500" />
              <input
                type="text"
                placeholder="Filtrar módulos (ex: matching, frota, sre)..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full bg-[#141414] border border-[#2B2B2B] rounded px-2 pl-7 py-1 text-[11px] text-neutral-200 placeholder-neutral-500 focus:outline-none focus:border-emerald-500"
              />
            </div>
          </div>

          {/* Treeview Scrollable Area */}
          <div className="flex-1 overflow-y-auto overflow-x-hidden p-1 space-y-0.5 custom-scrollbar">
            {filteredFolders.map((folder) => {
              const isFolderOpen = expandedFolders[folder.id] ?? true;
              return (
                <div key={folder.id} className="space-y-0.5">
                  {/* FATHER NODE (Domain Folder Header) */}
                  <button
                    onClick={() => toggleFolder(folder.id)}
                    className="w-full flex items-center gap-1.5 px-2 py-1.5 rounded hover:bg-[#2A2D2E] text-neutral-400 hover:text-neutral-200 text-left font-mono font-bold text-[10px] tracking-wider uppercase transition-colors"
                  >
                    {isFolderOpen ? (
                      <ChevronDown className="w-3.5 h-3.5 text-neutral-500 flex-shrink-0" />
                    ) : (
                      <ChevronRight className="w-3.5 h-3.5 text-neutral-500 flex-shrink-0" />
                    )}
                    {isFolderOpen ? (
                      <FolderOpen className="w-3.5 h-3.5 text-amber-400 flex-shrink-0" />
                    ) : (
                      <Folder className="w-3.5 h-3.5 text-amber-500 flex-shrink-0" />
                    )}
                    <span className="truncate flex-1">{folder.name}</span>
                    <span className="text-[9px] text-neutral-600 font-mono">({folder.modules.length})</span>
                  </button>

                  {/* CHILD NODES (The 18 Modules) */}
                  {isFolderOpen && (
                    <div className="ml-3 pl-2 border-l border-[#2B2B2B] space-y-0.5">
                      {folder.modules.map((mod) => {
                        const Icon = mod.icon;
                        const isSelected = activeTab === mod.id;

                        return (
                          <div key={mod.id} className="space-y-0.5">
                            {/* Module Link (Child) */}
                            <button
                              onClick={() => setActiveTab(mod.id)}
                              className={`w-full flex items-center justify-between px-2 py-1.5 rounded text-left transition-all group ${
                                isSelected
                                  ? 'bg-[#005A2B] text-white font-semibold shadow-sm'
                                  : 'hover:bg-[#2A2D2E] text-neutral-300 hover:text-white'
                              }`}
                            >
                              <div className="flex items-center gap-2 min-w-0 pr-1">
                                <FileCode2 className={`w-3.5 h-3.5 flex-shrink-0 ${
                                  isSelected ? 'text-[#FFC107]' : 'text-neutral-400 group-hover:text-emerald-400'
                                }`} />
                                <span className="truncate text-[11px]">{mod.number}. {mod.label}</span>
                              </div>

                              {mod.badge && (
                                <span className={`text-[9px] font-mono px-1.5 py-0.2 rounded flex-shrink-0 ${
                                  mod.badgeColor || 'bg-neutral-800 text-neutral-300'
                                }`}>
                                  {mod.badge}
                                </span>
                              )}
                            </button>

                            {/* GRANDCHILD NODES (Optional Sub-items if selected) */}
                            {isSelected && mod.subItems && mod.subItems.length > 0 && (
                              <div className="ml-5 pl-2 border-l border-emerald-500/40 py-0.5 space-y-0.5">
                                {mod.subItems.map((sub, sIdx) => (
                                  <div
                                    key={sIdx}
                                    className="px-2 py-0.5 text-[10px] text-emerald-300/80 font-mono flex items-center gap-1.5 hover:text-emerald-200 cursor-default"
                                  >
                                    <span className="w-1 h-1 rounded-full bg-emerald-400" />
                                    <span className="truncate">{sub}</span>
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* Session Footer in VS Code Tree */}
          <div className="p-2 border-t border-[#2B2B2B] bg-[#181818] space-y-2 text-[10px] text-neutral-400">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 truncate">
                <UserCheck className="w-3.5 h-3.5 text-[#FFC107] flex-shrink-0" />
                <span className="truncate font-mono">{currentIdentity.name}</span>
              </div>
              <span className="font-mono text-emerald-400 text-[9px] uppercase px-1 py-0.2 rounded bg-emerald-950 border border-emerald-800 shrink-0">
                {currentIdentity.type}
              </span>
            </div>
            <button
              onClick={handleExitAdmin}
              className="w-full py-1.5 px-2.5 rounded bg-red-950/60 hover:bg-red-700 border border-red-800/70 text-red-100 text-[11px] font-semibold flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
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
