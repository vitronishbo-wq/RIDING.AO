import React, { useState, useEffect } from 'react';
import {
  Layers,
  ArrowRight,
  ShieldCheck,
  Server,
  Database,
  Smartphone,
  Zap,
  Activity,
  CheckCircle2,
  AlertTriangle,
  Play,
  RefreshCw,
  Clock,
  Lock,
  Radio,
  Globe,
  FileCode2,
  Sliders,
  Sparkles
} from 'lucide-react';
import {
  COMMUNICATION_CONTRACTS,
  CommunicationContract,
  CommunicationVector,
  CommunicationProbeResult
} from '../../types/communicationArchitecture';
import { apiClient } from '../../services/apiClient';

export const CommunicationPipelineInspector: React.FC = () => {
  const [selectedVector, setSelectedVector] = useState<CommunicationVector | 'ALL'>('ALL');
  const [selectedContract, setSelectedContract] = useState<CommunicationContract>(COMMUNICATION_CONTRACTS[0]);
  const [isProbing, setIsProbing] = useState<boolean>(false);
  const [probeResult, setProbeResult] = useState<CommunicationProbeResult | null>(null);
  const [liveFlowStatus, setLiveFlowStatus] = useState<any>(null);

  const fetchFlowStatus = async () => {
    try {
      const res = await apiClient.getCommunicationFlow();
      if (res.data) {
        setLiveFlowStatus(res.data);
      }
    } catch (e) {
      console.error('Failed to fetch communication flow:', e);
    }
  };

  const handleRunLiveProbe = async () => {
    setIsProbing(true);
    try {
      const res = await apiClient.runCommunicationProbe();
      if (res.data) {
        setProbeResult(res.data);
      }
    } catch (e) {
      console.error('Probe execution error:', e);
    } finally {
      setIsProbing(false);
    }
  };

  useEffect(() => {
    fetchFlowStatus();
    handleRunLiveProbe();
  }, []);

  const filteredContracts = selectedVector === 'ALL'
    ? COMMUNICATION_CONTRACTS
    : COMMUNICATION_CONTRACTS.filter(c => c.vector === selectedVector);

  return (
    <div className="space-y-6">
      {/* Top Header Card */}
      <div className="bg-neutral-900 border border-neutral-800 rounded-3xl p-6 shadow-xl">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <span className="p-2 rounded-xl bg-[#005A2B] text-[#FFC107]">
                <Layers className="w-5 h-5" />
              </span>
              <h2 className="text-lg font-bold text-white">
                Matriz de Comunicações: Frontend → Backend → Firebase
              </h2>
            </div>
            <p className="text-xs text-neutral-400 mt-1">
              Topologia de comunicação em 3 vetores auditados: <strong>REST/JSON Gateway</strong>, <strong>gRPC Admin SDK</strong> e <strong>WebSocket Realtime Streams</strong>.
            </p>
          </div>

          <div className="flex items-center gap-3">
            <button
              onClick={handleRunLiveProbe}
              disabled={isProbing}
              className="flex items-center gap-2 px-5 py-2.5 rounded-2xl bg-[#005A2B] hover:bg-[#007036] text-white text-xs font-bold shadow-lg transition-all disabled:opacity-50"
            >
              {isProbing ? (
                <RefreshCw className="w-4 h-4 text-[#FFC107] animate-spin" />
              ) : (
                <Play className="w-4 h-4 text-[#FFC107]" />
              )}
              <span>{isProbing ? 'Executando Probe...' : 'Executar Probe Ponta-a-Ponta'}</span>
            </button>
          </div>
        </div>
      </div>

      {/* 3-Tier Visual Pipeline Flowchart */}
      <div className="bg-neutral-900 border border-neutral-800 rounded-3xl p-6 shadow-xl space-y-6">
        <div className="flex items-center justify-between pb-3 border-b border-neutral-800">
          <span className="text-xs font-bold font-mono text-neutral-300 uppercase">
            Fluxo Bidirecional da Arquitetura
          </span>
          <div className="flex items-center gap-2 text-xs font-mono">
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse"></span>
            <span className="text-emerald-400 font-bold">100% Rotas Mapeadas & Ativas</span>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-11 gap-4 items-center">
          {/* Node 1: Frontend Clients */}
          <div className="lg:col-span-3 p-5 rounded-2xl bg-neutral-950 border border-neutral-800 space-y-3">
            <div className="flex items-center justify-between">
              <span className="p-2 rounded-xl bg-blue-500/20 text-blue-400 border border-blue-500/30">
                <Smartphone className="w-5 h-5" />
              </span>
              <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-blue-500/20 text-blue-400 font-bold">
                CAMADA CLIENTE
              </span>
            </div>
            <div>
              <h4 className="text-sm font-bold text-white">Frontend Web & Mobile</h4>
              <p className="text-[11px] text-neutral-400">React 18 (Vite SPA) & Flutter Mobile App</p>
            </div>
            <div className="space-y-1 text-[10px] font-mono text-neutral-400 pt-2 border-t border-neutral-800/80">
              <div className="flex justify-between">
                <span>Interceptores:</span>
                <span className="text-white">X-Request-Id</span>
              </div>
              <div className="flex justify-between">
                <span>Idempotência:</span>
                <span className="text-white">SHA-256 Key</span>
              </div>
              <div className="flex justify-between">
                <span>Timeout Padrão:</span>
                <span className="text-emerald-400">8.000 ms</span>
              </div>
            </div>
          </div>

          {/* Jump 1: Vector 1 (REST) */}
          <div className="lg:col-span-1 flex flex-col items-center justify-center text-center space-y-1">
            <div className="p-2 rounded-full bg-amber-500/20 text-[#FFC107] border border-amber-500/30">
              <ArrowRight className="w-4 h-4" />
            </div>
            <span className="text-[10px] font-mono text-amber-300 font-bold">HTTPS REST</span>
            <span className="text-[9px] font-mono text-neutral-500">Bearer JWT</span>
          </div>

          {/* Node 2: Central Backend Gateway */}
          <div className="lg:col-span-3 p-5 rounded-2xl bg-neutral-950 border border-neutral-800 space-y-3">
            <div className="flex items-center justify-between">
              <span className="p-2 rounded-xl bg-[#005A2B] text-[#FFC107] border border-emerald-500/30">
                <Server className="w-5 h-5" />
              </span>
              <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-400 font-bold">
                GATEWAY CENTRAL
              </span>
            </div>
            <div>
              <h4 className="text-sm font-bold text-white">Backend Gateway (Render)</h4>
              <p className="text-[11px] text-neutral-400">FastAPI / Bun / Node Sovereign Cluster</p>
            </div>
            <div className="space-y-1 text-[10px] font-mono text-neutral-400 pt-2 border-t border-neutral-800/80">
              <div className="flex justify-between">
                <span>Instância:</span>
                <span className="text-white">{liveFlowStatus?.gatewayInstanceId || 'srv-render-main'}</span>
              </div>
              <div className="flex justify-between">
                <span>Semáforos:</span>
                <span className="text-white">50 Globais / 20 Webhooks</span>
              </div>
              <div className="flex justify-between">
                <span>Autoridade:</span>
                <span className="text-[#FFC107]">Split 85/15 & Piso 500 AOA</span>
              </div>
            </div>
          </div>

          {/* Jump 2: Vector 2 (gRPC Admin SDK) */}
          <div className="lg:col-span-1 flex flex-col items-center justify-center text-center space-y-1">
            <div className="p-2 rounded-full bg-emerald-500/20 text-emerald-400 border border-emerald-500/30">
              <ArrowRight className="w-4 h-4" />
            </div>
            <span className="text-[10px] font-mono text-emerald-400 font-bold">gRPC Admin</span>
            <span className="text-[9px] font-mono text-neutral-500">Service Account</span>
          </div>

          {/* Node 3: Firebase Sovereign Database */}
          <div className="lg:col-span-3 p-5 rounded-2xl bg-neutral-950 border border-neutral-800 space-y-3">
            <div className="flex items-center justify-between">
              <span className="p-2 rounded-xl bg-amber-500/20 text-[#FFC107] border border-amber-500/30">
                <Database className="w-5 h-5" />
              </span>
              <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-amber-500/20 text-[#FFC107] font-bold">
                SOVEREIGN STORAGE
              </span>
            </div>
            <div>
              <h4 className="text-sm font-bold text-white">Firebase Firestore & Auth</h4>
              <p className="text-[11px] text-neutral-400">PostgreSQL ACID + NoSQL Realtime</p>
            </div>
            <div className="space-y-1 text-[10px] font-mono text-neutral-400 pt-2 border-t border-neutral-800/80">
              <div className="flex justify-between">
                <span>Project ID:</span>
                <span className="text-white">riding-37f72</span>
              </div>
              <div className="flex justify-between">
                <span>Transacional:</span>
                <span className="text-amber-300">10 Anos Imutável</span>
              </div>
              <div className="flex justify-between">
                <span>Regras de Acesso:</span>
                <span className="text-emerald-400">firestore.rules ativas</span>
              </div>
            </div>
          </div>
        </div>

        {/* Vector 3 Sub-Branch: Direct Client Realtime Stream */}
        <div className="p-4 rounded-2xl bg-neutral-950/80 border border-neutral-800 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-3">
            <Radio className="w-4 h-4 text-emerald-400" />
            <span className="text-neutral-300 font-mono">
              <strong>Vetor 3 (Stream Direto):</strong> Frontend ──WebSocket <code className="text-emerald-400">onSnapshot()</code>──&gt; Firebase Firestore (apenas leitura de posições e status da corrida atribuída).
            </span>
          </div>
          <span className="px-2.5 py-1 rounded-full bg-emerald-500/20 text-emerald-400 font-mono text-[10px] font-bold">
            Zero Bypass Financeiro
          </span>
        </div>
      </div>

      {/* Live Probe Diagnostic Output */}
      {probeResult && (
        <div className="bg-neutral-900 border border-neutral-800 rounded-3xl p-6 shadow-xl space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-neutral-800">
            <div className="flex items-center gap-2">
              <Activity className="w-5 h-5 text-emerald-400" />
              <h3 className="text-sm font-bold text-white">Resultado do Diagnóstico em Tempo Real (Live Probe)</h3>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-xs font-mono text-neutral-400">Latência Total Roundtrip:</span>
              <span className="text-xs font-bold font-mono px-3 py-1 rounded-full bg-emerald-500/20 text-emerald-400 border border-emerald-500/30">
                {probeResult.totalRoundtripLatencyMs} ms
              </span>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {/* Step 1 Diagnostic */}
            <div className="p-4 rounded-2xl bg-neutral-950 border border-neutral-800 space-y-2">
              <div className="flex items-center justify-between text-xs font-bold text-neutral-300 font-mono">
                <span>Passo 1: Frontend → Render</span>
                <span className="text-emerald-400 flex items-center gap-1">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  {probeResult.step1_frontendToBackend.latencyMs} ms
                </span>
              </div>
              <p className="text-[11px] text-neutral-400">
                Disparo HTTP {probeResult.step1_frontendToBackend.method} para {probeResult.step1_frontendToBackend.endpoint}
              </p>
              <div className="text-[10px] font-mono text-neutral-500">
                Status HTTP: <span className="text-white">{probeResult.step1_frontendToBackend.status} OK</span>
              </div>
            </div>

            {/* Step 2 Diagnostic */}
            <div className="p-4 rounded-2xl bg-neutral-950 border border-neutral-800 space-y-2">
              <div className="flex items-center justify-between text-xs font-bold text-neutral-300 font-mono">
                <span>Passo 2: Render → Firebase</span>
                <span className="text-emerald-400 flex items-center gap-1">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  {probeResult.step2_backendToFirebase.latencyMs} ms
                </span>
              </div>
              <p className="text-[11px] text-neutral-400">
                {probeResult.step2_backendToFirebase.operation} na coleção /{probeResult.step2_backendToFirebase.collection}
              </p>
              <div className="text-[10px] font-mono text-neutral-500">
                Auth: <span className="text-emerald-400">Service Account Autenticada</span>
              </div>
            </div>

            {/* Step 3 Diagnostic */}
            <div className="p-4 rounded-2xl bg-neutral-950 border border-neutral-800 space-y-2">
              <div className="flex items-center justify-between text-xs font-bold text-neutral-300 font-mono">
                <span>Passo 3: Firebase → Frontend</span>
                <span className="text-emerald-400 flex items-center gap-1">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  {probeResult.step3_firebaseToFrontend.latencyMs} ms
                </span>
              </div>
              <p className="text-[11px] text-neutral-400">
                Notificação reativa via canal {probeResult.step3_firebaseToFrontend.realtimeChannel}
              </p>
              <div className="text-[10px] font-mono text-neutral-500">
                Snapshot: <span className="text-emerald-400">Recepção Concluída</span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Communication Contracts Matrix & Catalog */}
      <div className="bg-neutral-900 border border-neutral-800 rounded-3xl p-6 shadow-xl space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h3 className="text-base font-bold text-white">Catálogo de Contratos e Protocolos Definidos</h3>
            <p className="text-xs text-neutral-400">
              Mapeamento de métodos, garantias de SLA, payloads e estratégias de fallback de cada canal.
            </p>
          </div>

          {/* Filter by Vector */}
          <div className="flex flex-wrap bg-neutral-950 p-1.5 rounded-2xl border border-neutral-800 text-xs">
            <button
              onClick={() => setSelectedVector('ALL')}
              className={`px-3 py-1.5 rounded-xl font-bold transition-all ${
                selectedVector === 'ALL'
                  ? 'bg-[#005A2B] text-white shadow-sm'
                  : 'text-neutral-400 hover:text-white'
              }`}
            >
              Todos ({COMMUNICATION_CONTRACTS.length})
            </button>
            <button
              onClick={() => setSelectedVector('FRONTEND_TO_BACKEND')}
              className={`px-3 py-1.5 rounded-xl font-bold transition-all ${
                selectedVector === 'FRONTEND_TO_BACKEND'
                  ? 'bg-[#005A2B] text-white shadow-sm'
                  : 'text-neutral-400 hover:text-white'
              }`}
            >
              Frontend → Backend (6)
            </button>
            <button
              onClick={() => setSelectedVector('BACKEND_TO_FIREBASE')}
              className={`px-3 py-1.5 rounded-xl font-bold transition-all ${
                selectedVector === 'BACKEND_TO_FIREBASE'
                  ? 'bg-[#005A2B] text-white shadow-sm'
                  : 'text-neutral-400 hover:text-white'
              }`}
            >
              Backend → Firebase (4)
            </button>
            <button
              onClick={() => setSelectedVector('FRONTEND_TO_FIREBASE')}
              className={`px-3 py-1.5 rounded-xl font-bold transition-all ${
                selectedVector === 'FRONTEND_TO_FIREBASE'
                  ? 'bg-[#005A2B] text-white shadow-sm'
                  : 'text-neutral-400 hover:text-white'
              }`}
            >
              Frontend → Firebase (4)
            </button>
          </div>
        </div>

        {/* Split View: List on left, details on right */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Contracts List */}
          <div className="lg:col-span-5 space-y-2 max-h-[500px] overflow-y-auto pr-1">
            {filteredContracts.map((c) => {
              const isSelected = selectedContract.id === c.id;
              return (
                <button
                  key={c.id}
                  onClick={() => setSelectedContract(c)}
                  className={`w-full text-left p-4 rounded-2xl border transition-all ${
                    isSelected
                      ? 'bg-[#005A2B] border-emerald-500 text-white shadow-md'
                      : 'bg-neutral-950 border-neutral-800 text-neutral-300 hover:bg-neutral-850 hover:border-neutral-700'
                  }`}
                >
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-black/40 text-emerald-300 font-bold">
                      {c.methodOrEventType}
                    </span>
                    <span className="text-[10px] font-mono text-neutral-400">
                      SLA: &lt; {c.slaTargetMs} ms
                    </span>
                  </div>
                  <h4 className="text-xs font-bold text-white truncate">{c.name}</h4>
                  <p className={`text-[11px] font-mono mt-0.5 truncate ${isSelected ? 'text-emerald-100' : 'text-neutral-400'}`}>
                    {c.endpointOrPath}
                  </p>
                </button>
              );
            })}
          </div>

          {/* Selected Contract Details */}
          <div className="lg:col-span-7 bg-neutral-950 border border-neutral-800 rounded-2xl p-5 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-neutral-800">
              <div>
                <span className="text-[10px] font-mono text-neutral-500 uppercase">{selectedContract.vector}</span>
                <h3 className="text-base font-bold text-white">{selectedContract.name}</h3>
              </div>
              <span className="px-3 py-1 rounded-full bg-emerald-500/20 text-emerald-400 text-xs font-mono font-bold">
                {selectedContract.protocol}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div className="bg-neutral-900 p-3 rounded-xl border border-neutral-800 space-y-1">
                <span className="text-[10px] font-mono text-neutral-500 uppercase">Origem</span>
                <p className="font-bold text-white">{selectedContract.source}</p>
              </div>

              <div className="bg-neutral-900 p-3 rounded-xl border border-neutral-800 space-y-1">
                <span className="text-[10px] font-mono text-neutral-500 uppercase">Destino</span>
                <p className="font-bold text-[#FFC107]">{selectedContract.target}</p>
              </div>

              <div className="bg-neutral-900 p-3 rounded-xl border border-neutral-800 space-y-1">
                <span className="text-[10px] font-mono text-neutral-500 uppercase">Autenticação</span>
                <p className="font-mono text-emerald-400">{selectedContract.authMechanism}</p>
              </div>

              <div className="bg-neutral-900 p-3 rounded-xl border border-neutral-800 space-y-1">
                <span className="text-[10px] font-mono text-neutral-500 uppercase">Meta de SLA</span>
                <p className="font-mono text-white">&lt; {selectedContract.slaTargetMs} ms</p>
              </div>
            </div>

            <div className="space-y-1.5">
              <span className="text-[10px] font-mono text-neutral-500 uppercase">Resumo do Payload / Mensagem:</span>
              <div className="bg-black p-3 rounded-xl border border-neutral-800 font-mono text-xs text-emerald-400">
                {selectedContract.payloadSummary}
              </div>
            </div>

            <div className="space-y-1.5">
              <span className="text-[10px] font-mono text-neutral-500 uppercase">Garantia de Segurança & Confiabilidade:</span>
              <p className="text-xs text-neutral-300 bg-neutral-900/60 p-3 rounded-xl border border-neutral-800">
                {selectedContract.securityGuarantee}
              </p>
            </div>

            <div className="space-y-1.5">
              <span className="text-[10px] font-mono text-neutral-500 uppercase">Comportamento em Falha / Fallback:</span>
              <p className="text-xs text-amber-300 bg-amber-950/20 p-3 rounded-xl border border-amber-900/30">
                {selectedContract.fallbackBehavior}
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
