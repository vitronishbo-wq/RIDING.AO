/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { Suspense, lazy, useEffect, useState } from 'react';
import { SystemProvider, useSystem } from './context/SystemContext';
import { PublicPassengerPortal } from './components/public/PublicPassengerPortal';
import { DriverSinglePhoneView } from './components/driver/DriverSinglePhoneView';
import { SpaNotFoundFallback } from './components/common/SpaNotFoundFallback';
import { GlobalErrorBoundary } from './components/common/GlobalErrorBoundary';
import { MasterTab } from './utils/spaRouter';
import { ShieldCheck, Zap, LogOut, PanelLeft, Lock, GitBranch, ArrowLeft } from 'lucide-react';

// Lightweight fallback for fast loading on slow connections
const ViewFallbackLoader: React.FC<{ label?: string }> = ({ label = 'Carregando módulo...' }) => (
  <div className="w-full min-h-[300px] flex flex-col items-center justify-center p-8 text-neutral-400 gap-3">
    <div className="w-8 h-8 border-2 border-emerald-500/30 border-t-emerald-500 rounded-full animate-spin" />
    <span className="text-xs font-mono tracking-wide">{label}</span>
  </div>
);

// Code-splitting heavy Master Ecosystem Views (Loaded on demand to preserve bandwidth & RAM)
const VsCodeMasterSidebar = lazy(() => import('./components/master/VsCodeMasterSidebar').then(m => ({ default: m.VsCodeMasterSidebar })));
const UnifiedShellExperience = lazy(() => import('./components/shell/UnifiedShellExperience').then(m => ({ default: m.UnifiedShellExperience })));
const DualAppSimulator = lazy(() => import('./components/simulator/DualAppSimulator').then(m => ({ default: m.DualAppSimulator })));
const ConstitutionReader = lazy(() => import('./components/constitution/ConstitutionReader').then(m => ({ default: m.ConstitutionReader })));
const MatchingEngineVisualizer = lazy(() => import('./components/matching/MatchingEngineVisualizer').then(m => ({ default: m.MatchingEngineVisualizer })));
const NetworkTopologyView = lazy(() => import('./components/topology/NetworkTopologyView').then(m => ({ default: m.NetworkTopologyView })));
const SchemaInspector = lazy(() => import('./components/database/SchemaInspector').then(m => ({ default: m.SchemaInspector })));
const FinancialLedgerVisualizer = lazy(() => import('./components/finance/FinancialLedgerVisualizer').then(m => ({ default: m.FinancialLedgerVisualizer })));
const GmailWorkspacePanel = lazy(() => import('./components/gmail/GmailWorkspacePanel').then(m => ({ default: m.GmailWorkspacePanel })));
const GoogleChatWorkspacePanel = lazy(() => import('./components/chat/GoogleChatWorkspacePanel').then(m => ({ default: m.GoogleChatWorkspacePanel })));
const ApiSandbox = lazy(() => import('./components/api/ApiSandbox').then(m => ({ default: m.ApiSandbox })));
const DesignSystemShowcase = lazy(() => import('./components/design/DesignSystemShowcase').then(m => ({ default: m.DesignSystemShowcase })));
const AnalyticsEventStream = lazy(() => import('./components/analytics/AnalyticsEventStream').then(m => ({ default: m.AnalyticsEventStream })));
const IntegrationTestRunner = lazy(() => import('./components/testing/IntegrationTestRunner').then(m => ({ default: m.IntegrationTestRunner })));
const OperationsControlCenter = lazy(() => import('./components/operations/OperationsControlCenter').then(m => ({ default: m.OperationsControlCenter })));
const DriverFleetManagement = lazy(() => import('./components/fleet/DriverFleetManagement').then(m => ({ default: m.DriverFleetManagement })));
const SecurityAntiFraudPanel = lazy(() => import('./components/security/SecurityAntiFraudPanel').then(m => ({ default: m.SecurityAntiFraudPanel })));
const SreObservabilityDashboard = lazy(() => import('./components/sre/SreObservabilityDashboard').then(m => ({ default: m.SreObservabilityDashboard })));
const CicdEnvironmentsPanel = lazy(() => import('./components/cicd/CicdEnvironmentsPanel').then(m => ({ default: m.CicdEnvironmentsPanel })));

// Code-splitting unified minimalist authentication, onboarding, live-share and recovery views
const SecretDialpadModal = lazy(() => import('./components/public/SecretDialpadModal').then(m => ({ default: m.SecretDialpadModal })));
const DriverQuickSignupModal = lazy(() => import('./components/driver/DriverQuickSignupModal').then(m => ({ default: m.DriverQuickSignupModal })));
const LiveTripShareView = lazy(() => import('./components/public/LiveTripShareView').then(m => ({ default: m.LiveTripShareView })));
const ShamirBreakglassModal = lazy(() => import('./components/master/ShamirBreakglassModal').then(m => ({ default: m.ShamirBreakglassModal })));

const MODULE_BREADCRUMBS: Record<MasterTab, { domain: string; file: string }> = {
  shell: { domain: '01. CORE & DESPACHO', file: '1_v2_unified_shell_rbac.tsx' },
  simulator: { domain: '01. CORE & DESPACHO', file: '2_simulador_dual_flutter.tsx' },
  constitution: { domain: '03. FINANÇAS & GOVERNANÇA', file: '3_constituicao_frozen_15_caps.md' },
  matching: { domain: '01. CORE & DESPACHO', file: '4_motor_matching_kring.ts' },
  topology: { domain: '04. INFRAESTRUTURA & DADOS', file: '5_topologia_rede_cluster.tsx' },
  database: { domain: '04. INFRAESTRUTURA & DADOS', file: '6_bancos_dados_firestore_sql.sql' },
  finance: { domain: '03. FINANÇAS & GOVERNANÇA', file: '7_cadeia_financeira_appypay.ts' },
  gmail: { domain: '08. WORKSPACE & FERRAMENTAS', file: '8_gmail_recibos_workspace.tsx' },
  chat: { domain: '08. WORKSPACE & FERRAMENTAS', file: '9_google_chat_frota.tsx' },
  tests: { domain: '08. WORKSPACE & FERRAMENTAS', file: '10_testes_integracao_8_suites.spec.ts' },
  api: { domain: '08. WORKSPACE & FERRAMENTAS', file: '11_apis_payloads_sandbox.json' },
  design: { domain: '08. WORKSPACE & FERRAMENTAS', file: '12_design_system_riding.tsx' },
  analytics: { domain: '06. OBSERVABILIDADE & SRE', file: '13_eventos_auditoria_stream.log' },
  operations: { domain: '02. OPERAÇÕES EM TEMPO REAL', file: '14_central_viagens_despacho.tsx' },
  fleet: { domain: '02. OPERAÇÕES EM TEMPO REAL', file: '15_motoristas_frota_onboarding.tsx' },
  security: { domain: '05. SEGURANÇA & ANTI-FRAUDE', file: '16_seguranca_antifraude_shamir.tsx' },
  sre: { domain: '06. OBSERVABILIDADE & SRE', file: '17_observabilidade_sre_luanda.tsx' },
  cicd: { domain: '07. CI/CD & AMBIENTES', file: '18_cicd_ai_studio_github_render_firebase.yaml' }
};

const AppContent: React.FC = () => {
  const {
    shellMode,
    activeTab,
    isSpaRouteFound,
    currentPath,
    navigateSpaRoute,
    lastMatchingLatencyMs,
    authReady,
    resolvedAuthRole,
    activeLiveShareId,
    returnToPublicView,
    lockAndReturnToPublic,
    triggerDialpadOpen,
    setTriggerDialpadOpen
  } = useSystem();
  const [isSidebarOpen, setIsSidebarOpen] = useState(true);

  useEffect(() => {
    const handleShortcut = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.shiftKey && e.key.toLowerCase() === 'k') {
        if (shellMode !== 'master_ecosystem') {
          e.preventDefault();
          setTriggerDialpadOpen(!triggerDialpadOpen);
        }
      }
    };
    window.addEventListener('keydown', handleShortcut);
    return () => window.removeEventListener('keydown', handleShortcut);
  }, [shellMode, triggerDialpadOpen, setTriggerDialpadOpen]);

  const crumb = MODULE_BREADCRUMBS[activeTab] || MODULE_BREADCRUMBS.shell;

  const handleExitMaster = () => {
    lockAndReturnToPublic();
  };

  return (
    <div className="min-h-screen bg-neutral-950 text-neutral-100 flex flex-col font-sans selection:bg-[#005A2B] selection:text-white">
      {/* 0. ROTA NÃO ENCONTRADA (SPA Fallback 404 Recovery) */}
      {!authReady && (shellMode === 'master_ecosystem' || shellMode === 'driver_view') ? (
        <main className="flex-1 flex flex-col justify-center items-center">
          <ViewFallbackLoader label="A verificar permissões de conta..." />
        </main>
      ) : !isSpaRouteFound ? (
        <main className="flex-1 flex flex-col justify-center items-center">
          <SpaNotFoundFallback
            attemptedPath={currentPath}
            onNavigateHome={() => navigateSpaRoute('/')}
          />
        </main>
      ) : (
        <>
          {/* 1. MODO PÚBLICO: Portal do Passageiro ou Partilha ao Vivo (/live/:shareId) */}
          {shellMode === 'public_passenger' && (
            <main className="flex-1 flex flex-col justify-center items-center">
              {activeLiveShareId ? (
                <Suspense fallback={<ViewFallbackLoader label="A carregar viagem ao vivo..." />}>
                  <LiveTripShareView shareId={activeLiveShareId} />
                </Suspense>
              ) : (
                <PublicPassengerPortal />
              )}
            </main>
          )}

          {/* 2. MODO MOTORISTA: Apenas para contas de motorista verificadas (ou preview do Super Admin) */}
          {shellMode === 'driver_view' && (resolvedAuthRole === 'DRIVER' || resolvedAuthRole === 'SUPER_ADMIN') && (
            <main className="flex-1 flex flex-col justify-center items-center">
              <DriverSinglePhoneView />
            </main>
          )}

          {/* 3. MODO MASTER/ENTERPRISE: Exclusivo para Super Admin verificado (silajunho@gmail.com) */}
          {shellMode === 'master_ecosystem' && resolvedAuthRole === 'SUPER_ADMIN' && (
            <Suspense fallback={<ViewFallbackLoader label="Carregando Console Enterprise RIDING.ao..." />}>
              <div className="min-h-screen flex bg-[#141414]">
                {/* Barra Lateral Esquerda Recolhível Estilo VS Code */}
                <VsCodeMasterSidebar
                  isOpen={isSidebarOpen}
                  onToggle={() => setIsSidebarOpen(prev => !prev)}
                />

                {/* Área Central 100% Limpa e Adaptativa */}
                <div
                  className={`flex-1 min-w-0 flex flex-col min-h-screen transition-all duration-200 ${
                    isSidebarOpen ? 'pl-80' : 'pl-12'
                  }`}
                >
                  {/* Barra Superior Discreta Estilo Editor Tab / Breadcrumb */}
                  <header className="h-10 bg-[#181818] border-b border-[#2B2B2B] px-4 flex items-center justify-between text-xs sticky top-0 z-30">
                    <div className="flex items-center gap-2 min-w-0 font-mono">
                      <button
                        onClick={() => setIsSidebarOpen(prev => !prev)}
                        className="p-1 rounded hover:bg-neutral-800 text-neutral-400 hover:text-white transition-colors"
                        title={isSidebarOpen ? 'Recolher Explorador' : 'Expandir Explorador'}
                      >
                        <PanelLeft className="w-3.5 h-3.5" />
                      </button>
                      <span className="text-neutral-500 hidden sm:inline">{crumb.domain}</span>
                      <span className="text-neutral-600 hidden sm:inline">/</span>
                      <span className="text-emerald-400 font-semibold truncate">{crumb.file}</span>
                    </div>

                    <div className="flex items-center gap-3 shrink-0">
                      <span className="hidden md:flex items-center gap-1.5 text-[11px] font-mono text-neutral-400">
                        <Zap className="w-3 h-3 text-[#FFC107]" />
                        <span>SLA: <strong className="text-emerald-400">{lastMatchingLatencyMs}ms</strong></span>
                      </span>

                      <button
                        onClick={returnToPublicView}
                        className="flex items-center gap-1.5 px-2.5 py-1 rounded bg-neutral-900 hover:bg-neutral-800 border border-neutral-700 text-neutral-200 text-[11px] font-semibold transition-colors whitespace-nowrap shrink-0"
                        title="Retornar à interface comercial do passageiro"
                      >
                        <ArrowLeft className="w-3 h-3 text-emerald-400 shrink-0" />
                        <span>Passageiro</span>
                      </button>

                      <button
                        onClick={handleExitMaster}
                        className="flex items-center gap-1.5 px-2.5 py-1 rounded bg-red-950/70 hover:bg-red-700 border border-red-800/80 text-red-100 text-[11px] font-semibold transition-colors whitespace-nowrap shrink-0"
                        title="Terminar sessão administrativa e voltar ao Portal Público"
                      >
                        <LogOut className="w-3 h-3 shrink-0" />
                        <span>Sair</span>
                      </button>
                    </div>
                  </header>

                  {/* Canvas Central 100% Limpo */}
                  <main className="flex-1 w-full max-w-[1440px] mx-auto px-5 py-6">
                    {activeTab === 'shell' && <UnifiedShellExperience />}
                    {activeTab === 'simulator' && <DualAppSimulator />}
                    {activeTab === 'constitution' && <ConstitutionReader />}
                    {activeTab === 'matching' && <MatchingEngineVisualizer />}
                    {activeTab === 'topology' && <NetworkTopologyView />}
                    {activeTab === 'database' && <SchemaInspector />}
                    {activeTab === 'finance' && <FinancialLedgerVisualizer />}
                    {activeTab === 'gmail' && <GmailWorkspacePanel />}
                    {activeTab === 'chat' && <GoogleChatWorkspacePanel />}
                    {activeTab === 'tests' && <IntegrationTestRunner />}
                    {activeTab === 'api' && <ApiSandbox />}
                    {activeTab === 'design' && <DesignSystemShowcase />}
                    {activeTab === 'analytics' && <AnalyticsEventStream />}
                    {activeTab === 'operations' && <OperationsControlCenter />}
                    {activeTab === 'fleet' && <DriverFleetManagement />}
                    {activeTab === 'security' && <SecurityAntiFraudPanel />}
                    {activeTab === 'sre' && <SreObservabilityDashboard />}
                    {activeTab === 'cicd' && <CicdEnvironmentsPanel />}
                  </main>

                  {/* Barra de Status Inferior Estilo VS Code */}
                  <footer className="h-6 bg-[#005A2B] text-white px-3 flex items-center justify-between text-[10px] font-mono select-none">
                    <div className="flex items-center gap-3">
                      <span className="flex items-center gap-1 font-bold text-[#FFC107]">
                        <GitBranch className="w-3 h-3" />
                        main • AI Studio → GitHub → Render + Firebase
                      </span>
                      <span className="hidden sm:inline text-emerald-100">
                        18 Módulos Enterprise Ativos
                      </span>
                    </div>
                    <div className="flex items-center gap-3 text-emerald-100">
                      <span className="flex items-center gap-1">
                        <Lock className="w-2.5 h-2.5 text-[#FFC107]" />
                        HTTPS & Zero-Client-Write
                      </span>
                      <span className="hidden md:flex items-center gap-1">
                        <ShieldCheck className="w-3 h-3 text-[#FFC107]" />
                        FROZEN v1.0 • Luanda (AOA)
                      </span>
                    </div>
                  </footer>
                </div>
              </div>
            </Suspense>
          )}
        </>
      )}

      {/* Modais de Autenticação e Registo Rápido de Motorista */}
      <Suspense fallback={null}>
        <SecretDialpadModal />
        <DriverQuickSignupModal />
        <ShamirBreakglassModal />
      </Suspense>
    </div>
  );
};

export default function App() {
  return (
    <GlobalErrorBoundary fallbackTitle="Ocorreu um Erro no Sistema RIDING.ao">
      <SystemProvider>
        <AppContent />
      </SystemProvider>
    </GlobalErrorBoundary>
  );
}

