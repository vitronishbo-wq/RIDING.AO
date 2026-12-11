/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import { useSystem } from '../../context/SystemContext';
import { 
  Activity, 
  Cpu, 
  HardDrive, 
  Server, 
  Clock, 
  CheckCircle2, 
  AlertCircle, 
  Zap, 
  RefreshCw, 
  Terminal,
  ShieldCheck,
  TrendingDown
} from 'lucide-react';

export const SreObservabilityDashboard: React.FC = () => {
  const { lastMatchingLatencyMs } = useSystem();
  const [selectedRange, setSelectedRange] = useState<'1H' | '24H' | '7D'>('24H');
  const [isRefreshing, setIsRefreshing] = useState(false);

  const metrics = {
    uptime: '99.98%',
    p50Latency: '14.2ms',
    p95Latency: '42.8ms',
    p99Latency: '78.1ms',
    errorRate: '0.002%',
    qpsLuanda: '1,420 req/s',
    firebaseHealth: 'OPERATIONAL (Frankfurt Region)',
    renderGatewayHealth: 'OPERATIONAL (Instance srv-node-fra)',
    activeSockets: 842
  };

  const serviceStatusList = [
    { name: 'API Gateway (Node.js/Express)', status: 'HEALTHY', latency: '4ms', uptime: '100%', region: 'frankfurt' },
    { name: 'Motor de Matching (K-Ring Luanda)', status: 'HEALTHY', latency: `${lastMatchingLatencyMs}ms`, uptime: '99.99%', region: 'frankfurt' },
    { name: 'AppyPay Payment Webhook Ingestion', status: 'HEALTHY', latency: '18ms', uptime: '99.95%', region: 'frankfurt' },
    { name: 'Cloud Firestore (7 Core Collections)', status: 'HEALTHY', latency: '22ms', uptime: '99.99%', region: 'europe-west3' },
    { name: 'Sovereign Double-Entry Ledger Engine', status: 'HEALTHY', latency: '1ms', uptime: '100%', region: 'frankfurt' }
  ];

  const recentLogs = [
    { time: '13:48:02.112', level: 'INFO', service: 'gateway', message: 'HTTP 200 GET /api/v1/system/routes - 1ms - 0.0.0.0' },
    { time: '13:47:55.489', level: 'INFO', service: 'matching', message: 'Match found for trip_la_901 in 24.8ms with candidate drv_01' },
    { time: '13:47:20.004', level: 'INFO', service: 'telemetry', message: 'Batch ingestion of 48 driver telemetry points (Luanda Geohash k7v)' },
    { time: '13:46:11.831', level: 'INFO', service: 'finance', message: 'Ledger double-entry split 85/15 finalized for trip_la_899 (3,400 AOA)' },
    { time: '13:45:00.000', level: 'WARN', service: 'resilience', message: 'Client retry absorbed cleanly via Idempotency-Key header' }
  ];

  const handleRefresh = () => {
    setIsRefreshing(true);
    setTimeout(() => setIsRefreshing(false), 500);
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-200">
      {/* Header Banner */}
      <div className="bg-neutral-900 border border-neutral-800 rounded-2xl p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-lg bg-emerald-950/60 border border-emerald-500/50 flex items-center justify-center text-emerald-400">
            <Activity className="w-4 h-4" />
          </div>
          <div>
            <h2 className="text-lg font-bold text-white flex items-center gap-2">
              17. Observabilidade & SRE
              <span className="text-[10px] uppercase font-mono px-2 py-0.5 rounded bg-emerald-500/10 text-emerald-400 border border-emerald-500/30">
                SLA &lt; 100ms
              </span>
            </h2>
            <p className="text-xs text-neutral-400">
              Métricas em tempo real, latências P50/P95/P99, telemetria de cluster e integridade operacional
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={handleRefresh}
            className="p-2 rounded-lg bg-neutral-950 border border-neutral-800 hover:bg-neutral-800 text-neutral-300 transition-colors"
            title="Atualizar métricas"
          >
            <RefreshCw className={`w-4 h-4 ${isRefreshing ? 'animate-spin text-emerald-400' : ''}`} />
          </button>
        </div>
      </div>

      {/* Primary SRE KPI Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-4">
          <span className="text-[10px] text-neutral-500 font-mono uppercase block">Uptime Global</span>
          <div className="flex items-baseline gap-2 mt-1">
            <span className="text-2xl font-black font-mono text-emerald-400">{metrics.uptime}</span>
            <span className="text-[10px] text-neutral-400 font-mono">SLA 99.9%</span>
          </div>
        </div>

        <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-4">
          <span className="text-[10px] text-neutral-500 font-mono uppercase block">Latência P50 / P95 / P99</span>
          <div className="flex items-baseline gap-1 mt-1 font-mono">
            <span className="text-sm font-bold text-emerald-400">{metrics.p50Latency}</span>
            <span className="text-xs text-neutral-500">/</span>
            <span className="text-sm font-bold text-[#FFC107]">{metrics.p95Latency}</span>
            <span className="text-xs text-neutral-500">/</span>
            <span className="text-sm font-bold text-amber-400">{metrics.p99Latency}</span>
          </div>
        </div>

        <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-4">
          <span className="text-[10px] text-neutral-500 font-mono uppercase block">Taxa de Erro HTTP</span>
          <div className="flex items-baseline gap-2 mt-1">
            <span className="text-2xl font-black font-mono text-emerald-400">{metrics.errorRate}</span>
            <span className="text-[10px] text-emerald-400 flex items-center gap-0.5">
              <TrendingDown className="w-3 h-3" /> Nominal
            </span>
          </div>
        </div>

        <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-4">
          <span className="text-[10px] text-neutral-500 font-mono uppercase block">Throughput Luanda</span>
          <div className="flex items-baseline gap-2 mt-1">
            <span className="text-2xl font-black font-mono text-white">{metrics.qpsLuanda}</span>
          </div>
        </div>
      </div>

      {/* Services Health Breakdown */}
      <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-5 space-y-4">
        <h3 className="text-sm font-bold text-white flex items-center gap-2">
          <Server className="w-4 h-4 text-[#FFC107]" />
          <span>Matriz de Serviços & Micro-Componentes do Cluster</span>
        </h3>

        <div className="space-y-2">
          {serviceStatusList.map((svc) => (
            <div key={svc.name} className="bg-neutral-950 border border-neutral-800 rounded-lg p-3 flex flex-wrap items-center justify-between gap-3 text-xs">
              <div className="flex items-center gap-2.5">
                <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.6)]" />
                <strong className="text-neutral-200">{svc.name}</strong>
                <span className="text-[10px] font-mono text-neutral-500 bg-neutral-900 px-1.5 py-0.5 rounded border border-neutral-800">
                  {svc.region}
                </span>
              </div>

              <div className="flex items-center gap-4 font-mono text-neutral-400">
                <span>Latência: <strong className="text-emerald-400">{svc.latency}</strong></span>
                <span>Uptime: <strong className="text-white">{svc.uptime}</strong></span>
                <span className="text-emerald-400 font-bold bg-emerald-950/60 px-2 py-0.5 rounded border border-emerald-800">
                  {svc.status}
                </span>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Live Tail Logs Terminal */}
      <div className="bg-neutral-950 border border-neutral-800 rounded-xl overflow-hidden shadow-2xl">
        <div className="bg-neutral-900 px-4 py-2.5 border-b border-neutral-800 flex items-center justify-between text-xs">
          <div className="flex items-center gap-2 text-neutral-300 font-mono">
            <Terminal className="w-4 h-4 text-emerald-400" />
            <span>live-cluster-stream.log (Frankfurt & Luanda Gateway)</span>
          </div>
          <span className="text-[10px] text-emerald-400 font-mono animate-pulse">● LIVE STREAMING</span>
        </div>
        <div className="p-4 font-mono text-xs space-y-1.5 max-h-56 overflow-y-auto">
          {recentLogs.map((log, i) => (
            <div key={i} className="flex items-start gap-2 leading-relaxed">
              <span className="text-neutral-500 select-none">{log.time}</span>
              <span className={`px-1 rounded text-[10px] font-bold ${
                log.level === 'INFO' ? 'bg-emerald-950 text-emerald-400' : 'bg-amber-950 text-amber-400'
              }`}>
                {log.level}
              </span>
              <span className="text-neutral-400 select-none">[{log.service}]</span>
              <span className="text-neutral-200">{log.message}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
