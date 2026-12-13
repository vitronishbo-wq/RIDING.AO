import React from 'react';
import { PassengerApp } from './PassengerApp';
import { DriverApp } from './DriverApp';
import { LuandaMapCanvas } from './LuandaMapCanvas';
import { useSystem } from '../../context/SystemContext';
import { RotateCcw, Radio, ShieldCheck, Coins, WifiOff } from 'lucide-react';

export const DualAppSimulator: React.FC = () => {
  const { activeTrip, resetSimulation, lastMatchingLatencyMs, isGpsSignalLost, drivers } = useSystem();
  const onlineCount = drivers.filter((d) => d.status !== 'offline').length;

  const tripLabel = !activeTrip
    ? 'Aguardando Pedido'
    : activeTrip.status === 'requesting'
    ? 'Firestore: searching'
    : activeTrip.status === 'driver_en_route'
    ? 'A Caminho'
    : activeTrip.status === 'driver_arrived'
    ? 'No Embarque'
    : activeTrip.status === 'in_progress'
    ? 'Em Curso'
    : 'Concluída (Cash 85/15)';

  return (
    <div className="space-y-3">
      {/* Compact 1-Line Status Bar */}
      <div className="bg-[#181818] border border-neutral-800 rounded-xl px-3.5 py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex flex-wrap items-center gap-3">
          <span className="font-bold text-white flex items-center gap-1.5">
            <Radio className="w-3.5 h-3.5 text-emerald-400" />
            <span>Simulador Dual (Web/PWA React)</span>
          </span>

          <span className="text-neutral-600 hidden sm:inline">|</span>

          <span className="font-mono text-[11px] text-emerald-400 flex items-center gap-1">
            <ShieldCheck className="w-3.5 h-3.5" />
            Firebase Auth/Firestore
          </span>

          <span className="font-mono text-[11px] text-amber-300 flex items-center gap-1">
            <Coins className="w-3.5 h-3.5" />
            Cash 85/15 • {tripLabel}
          </span>

          <span className="font-mono text-[11px] text-neutral-400 hidden md:inline">
            Matching: <strong className="text-white">{lastMatchingLatencyMs}ms</strong> • Frota:{' '}
            <strong className="text-emerald-400">{onlineCount}/{drivers.length}</strong>
          </span>

          {isGpsSignalLost && (
            <span className="font-mono text-[11px] text-amber-400 flex items-center gap-1">
              <WifiOff className="w-3 h-3" />
              GNSS Offline
            </span>
          )}
        </div>

        <button
          onClick={resetSimulation}
          className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-neutral-800 hover:bg-neutral-700 text-[11px] font-semibold text-neutral-200 border border-neutral-700 transition-colors"
        >
          <RotateCcw className="w-3 h-3" />
          <span>Reiniciar Simulação</span>
        </button>
      </div>

      {/* 3-Column Compact Workbench: Passageiro | Radar Geohash/GPS | Motorista */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        <div className="lg:col-span-4 flex flex-col items-center">
          <div className="mb-1.5 text-[11px] font-mono font-bold text-neutral-400 flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-[#005A2B]" />
            <span>Passageiro (Web/PWA React)</span>
          </div>
          <PassengerApp />
        </div>

        <div className="lg:col-span-4">
          <div className="mb-1.5 text-[11px] font-mono font-bold text-neutral-400 flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-amber-400" />
            <span>Google Maps & Radar Geohash (Huambo / Luanda)</span>
          </div>
          <LuandaMapCanvas />
        </div>

        <div className="lg:col-span-4 flex flex-col items-center">
          <div className="mb-1.5 text-[11px] font-mono font-bold text-neutral-400 flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-[#FFC107]" />
            <span>Motorista (Web/PWA + GNSS)</span>
          </div>
          <DriverApp />
        </div>
      </div>
    </div>
  );
};
