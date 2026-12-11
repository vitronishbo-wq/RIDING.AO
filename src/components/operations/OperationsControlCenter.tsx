/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import { useSystem } from '../../context/SystemContext';
import { 
  Car, 
  Users, 
  Clock, 
  CheckCircle2, 
  XCircle, 
  AlertTriangle, 
  Radio, 
  PhoneCall, 
  Search, 
  RefreshCw, 
  ShieldAlert, 
  SlidersHorizontal,
  Navigation,
  ArrowRight
} from 'lucide-react';

export const OperationsControlCenter: React.FC = () => {
  const { drivers, activeTrip, selectedCategory, firestoreCore } = useSystem();
  const [selectedFilter, setSelectedFilter] = useState<'ALL' | 'IN_PROGRESS' | 'REQUESTED' | 'INCIDENTS'>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedRideId, setSelectedRideId] = useState<string | null>(null);
  const [incidentActionSuccess, setIncidentActionSuccess] = useState<string | null>(null);

  // Simulated live fleet and rides operational stream
  const activeTripsMock = [
    {
      id: 'trip-la-0912',
      passengerName: 'Manuel Quaresma',
      passengerPhone: '+244 923 881 200',
      driverName: 'António Kapapelo',
      driverPhone: '+244 912 345 678',
      vehicle: 'Toyota Corolla • LD-45-89-GH',
      origin: 'Aeroporto 4 de Fevereiro, Luanda',
      destination: 'Mutamba, Marginal de Luanda',
      status: 'IN_PROGRESS',
      fareAOA: 2450,
      etaMins: 14,
      category: 'STANDARD',
      incident: false
    },
    {
      id: 'trip-la-0913',
      passengerName: 'Esperança dos Santos',
      passengerPhone: '+244 934 112 334',
      driverName: 'Mateus Chissano',
      driverPhone: '+244 924 998 123',
      vehicle: 'Hyundai Elantra • LD-12-34-AB',
      origin: 'Talatona Shopping',
      destination: 'Kilamba Bloco B',
      status: 'IN_PROGRESS',
      fareAOA: 3800,
      etaMins: 22,
      category: 'COMFORT',
      incident: false
    },
    {
      id: 'trip-la-0914',
      passengerName: 'Carlos Van-Dúnem',
      passengerPhone: '+244 945 667 889',
      driverName: 'João Baptista',
      driverPhone: '+244 931 445 566',
      vehicle: 'Kia Rio • LD-99-88-ZZ',
      origin: 'Viana Park',
      destination: 'Maianga, Rua Amílcar Cabral',
      status: 'DISPATCHED',
      fareAOA: 1950,
      etaMins: 6,
      category: 'STANDARD',
      incident: false
    },
    {
      id: 'trip-la-0915',
      passengerName: 'Domingas Afonso',
      passengerPhone: '+244 921 778 899',
      driverName: 'Sebastião Luvualu',
      driverPhone: '+244 944 123 987',
      vehicle: 'Toyota Yaris • LD-77-66-CC',
      origin: 'Benfica, Zona Verde',
      destination: 'Ilha de Luanda',
      status: 'INCIDENT_FLAGGED',
      fareAOA: 4200,
      etaMins: 35,
      category: 'STANDARD',
      incident: true,
      incidentReason: 'Desvio de rota superior a 1.8km sem confirmação do passageiro'
    }
  ];

  const handleIntervene = (action: string, rideId: string) => {
    setIncidentActionSuccess(`Ação "${action}" executada com sucesso na viagem ${rideId}. Notificação enviada para o canal de despacho.`);
    setTimeout(() => setIncidentActionSuccess(null), 4000);
  };

  const filteredTrips = activeTripsMock.filter(t => {
    if (selectedFilter === 'IN_PROGRESS') return t.status === 'IN_PROGRESS';
    if (selectedFilter === 'REQUESTED') return t.status === 'DISPATCHED';
    if (selectedFilter === 'INCIDENTS') return t.incident;
    return true;
  }).filter(t => 
    t.passengerName.toLowerCase().includes(searchQuery.toLowerCase()) ||
    t.driverName.toLowerCase().includes(searchQuery.toLowerCase()) ||
    t.id.toLowerCase().includes(searchQuery.toLowerCase())
  );

  return (
    <div className="space-y-6 animate-in fade-in duration-200">
      {/* Header Banner */}
      <div className="bg-neutral-900 border border-neutral-800 rounded-2xl p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-[#005A2B]/30 border border-emerald-500/50 flex items-center justify-center text-emerald-400">
              <Radio className="w-4 h-4 animate-pulse" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-white flex items-center gap-2">
                14. Operações & Central de Viagens
                <span className="text-[10px] uppercase font-mono px-2 py-0.5 rounded bg-emerald-500/10 text-emerald-400 border border-emerald-500/30">
                  Ao Vivo Luanda
                </span>
              </h2>
              <p className="text-xs text-neutral-400">
                Monitoramento de despacho, viagens ativas, incidentes em tempo real e intervenção operacional
              </p>
            </div>
          </div>
        </div>

        {/* Quick Operational Metrics */}
        <div className="flex items-center gap-3">
          <div className="bg-neutral-950 border border-neutral-800 px-3.5 py-1.5 rounded-xl text-center">
            <span className="text-[10px] text-neutral-400 uppercase font-mono block">Viagens Ativas</span>
            <span className="text-base font-black font-mono text-emerald-400">{activeTripsMock.length}</span>
          </div>
          <div className="bg-neutral-950 border border-neutral-800 px-3.5 py-1.5 rounded-xl text-center">
            <span className="text-[10px] text-neutral-400 uppercase font-mono block">Motoristas Online</span>
            <span className="text-base font-black font-mono text-[#FFC107]">{drivers.filter(d => d.status !== 'offline').length}</span>
          </div>
          <div className="bg-neutral-950 border border-red-900/50 px-3.5 py-1.5 rounded-xl text-center">
            <span className="text-[10px] text-red-400 uppercase font-mono block">Incidentes</span>
            <span className="text-base font-black font-mono text-red-400">1</span>
          </div>
        </div>
      </div>

      {incidentActionSuccess && (
        <div className="bg-emerald-950/80 border border-emerald-500/80 rounded-xl p-3.5 text-emerald-200 text-xs flex items-center gap-2.5 animate-in fade-in">
          <CheckCircle2 className="w-4 h-4 text-emerald-400 flex-shrink-0" />
          <span>{incidentActionSuccess}</span>
        </div>
      )}

      {/* Control Bar: Search & Filters */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-neutral-900/80 border border-neutral-800 p-3 rounded-xl">
        <div className="flex items-center gap-2 flex-1 min-w-[280px]">
          <div className="relative flex-1">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-neutral-500" />
            <input
              type="text"
              placeholder="Buscar por ID, passageiro, motorista ou matrícula..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full bg-neutral-950 border border-neutral-800 rounded-lg pl-9 pr-3 py-1.5 text-xs text-white placeholder-neutral-500 focus:outline-none focus:border-emerald-500"
            />
          </div>
        </div>

        <div className="flex items-center gap-1.5 text-xs">
          <button
            onClick={() => setSelectedFilter('ALL')}
            className={`px-3 py-1.5 rounded-lg font-medium transition-colors ${
              selectedFilter === 'ALL' ? 'bg-[#005A2B] text-white' : 'bg-neutral-800 text-neutral-400 hover:text-white'
            }`}
          >
            Todas ({activeTripsMock.length})
          </button>
          <button
            onClick={() => setSelectedFilter('IN_PROGRESS')}
            className={`px-3 py-1.5 rounded-lg font-medium transition-colors ${
              selectedFilter === 'IN_PROGRESS' ? 'bg-[#005A2B] text-white' : 'bg-neutral-800 text-neutral-400 hover:text-white'
            }`}
          >
            Em Curso (2)
          </button>
          <button
            onClick={() => setSelectedFilter('REQUESTED')}
            className={`px-3 py-1.5 rounded-lg font-medium transition-colors ${
              selectedFilter === 'REQUESTED' ? 'bg-[#005A2B] text-white' : 'bg-neutral-800 text-neutral-400 hover:text-white'
            }`}
          >
            Despachadas (1)
          </button>
          <button
            onClick={() => setSelectedFilter('INCIDENTS')}
            className={`px-3 py-1.5 rounded-lg font-medium transition-colors flex items-center gap-1.5 ${
              selectedFilter === 'INCIDENTS' ? 'bg-red-600 text-white' : 'bg-neutral-800 text-red-400 hover:text-red-300'
            }`}
          >
            <AlertTriangle className="w-3.5 h-3.5" />
            <span>Incidentes (1)</span>
          </button>
        </div>
      </div>

      {/* Grid of Trips / Operational Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {filteredTrips.map((trip) => (
          <div
            key={trip.id}
            className={`bg-neutral-900 border rounded-xl p-4 transition-all space-y-3.5 ${
              trip.incident ? 'border-red-600/70 bg-red-950/10' : 'border-neutral-800 hover:border-neutral-700'
            }`}
          >
            {/* Top Bar of Trip */}
            <div className="flex items-center justify-between pb-2 border-b border-neutral-800">
              <div className="flex items-center gap-2">
                <span className="font-mono text-xs font-bold text-white bg-neutral-950 px-2 py-0.5 rounded border border-neutral-800">
                  {trip.id}
                </span>
                <span className="text-[10px] font-mono px-2 py-0.5 rounded uppercase font-bold bg-neutral-800 text-neutral-300">
                  {trip.category}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <span className={`text-[10px] font-mono font-bold px-2 py-0.5 rounded ${
                  trip.incident
                    ? 'bg-red-500/20 text-red-400 border border-red-500/40 animate-pulse'
                    : trip.status === 'IN_PROGRESS'
                    ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30'
                    : 'bg-amber-500/20 text-amber-400 border border-amber-500/30'
                }`}>
                  {trip.status}
                </span>
                <span className="font-mono text-xs font-bold text-[#FFC107]">
                  {trip.fareAOA.toLocaleString('pt-AO')} AOA
                </span>
              </div>
            </div>

            {/* Incident Alert if Present */}
            {trip.incident && (
              <div className="bg-red-950/60 border border-red-800 rounded-lg p-2.5 text-xs text-red-200 flex items-start gap-2">
                <ShieldAlert className="w-4 h-4 text-red-400 flex-shrink-0 mt-0.5" />
                <div>
                  <strong className="text-red-300 block">Alerta de Incidente Operacional:</strong>
                  <span>{trip.incidentReason}</span>
                </div>
              </div>
            )}

            {/* Passenger & Driver Details */}
            <div className="grid grid-cols-2 gap-3 text-xs bg-neutral-950/60 p-2.5 rounded-lg border border-neutral-800/60">
              <div>
                <span className="text-[10px] text-neutral-500 uppercase font-mono block">Passageiro</span>
                <strong className="text-neutral-200 block truncate">{trip.passengerName}</strong>
                <span className="text-[11px] text-neutral-400 font-mono">{trip.passengerPhone}</span>
              </div>
              <div>
                <span className="text-[10px] text-neutral-500 uppercase font-mono block">Motorista & Veículo</span>
                <strong className="text-neutral-200 block truncate">{trip.driverName}</strong>
                <span className="text-[11px] text-amber-400 font-mono">{trip.vehicle}</span>
              </div>
            </div>

            {/* Route Coordinates */}
            <div className="space-y-1.5 text-xs">
              <div className="flex items-center gap-2 text-neutral-300">
                <span className="w-2 h-2 rounded-full bg-emerald-400" />
                <span className="truncate">{trip.origin}</span>
              </div>
              <div className="flex items-center gap-2 text-neutral-400">
                <span className="w-2 h-2 rounded-full bg-amber-400" />
                <span className="truncate">{trip.destination}</span>
              </div>
            </div>

            {/* Intervention Actions */}
            <div className="pt-2 border-t border-neutral-800/80 flex flex-wrap items-center justify-between gap-2">
              <span className="text-[11px] text-neutral-400 font-mono flex items-center gap-1">
                <Clock className="w-3 h-3 text-neutral-500" /> ETA: {trip.etaMins} mins
              </span>

              <div className="flex items-center gap-1.5">
                <button
                  onClick={() => handleIntervene('Ligar ao Motorista', trip.id)}
                  className="px-2.5 py-1 rounded bg-neutral-800 hover:bg-neutral-700 text-[11px] text-neutral-300 flex items-center gap-1 transition-colors"
                >
                  <PhoneCall className="w-3 h-3 text-emerald-400" />
                  <span>Contactar</span>
                </button>

                {trip.incident && (
                  <button
                    onClick={() => handleIntervene('Reatribuir Motorista (Re-Dispatch)', trip.id)}
                    className="px-2.5 py-1 rounded bg-red-600 hover:bg-red-500 text-[11px] text-white font-bold flex items-center gap-1 transition-colors"
                  >
                    <RefreshCw className="w-3 h-3" />
                    <span>Redespachar</span>
                  </button>
                )}

                <button
                  onClick={() => handleIntervene('Finalização Forçada com Split', trip.id)}
                  className="px-2.5 py-1 rounded bg-neutral-800 hover:bg-neutral-700 text-[11px] text-neutral-300 transition-colors"
                >
                  Intervir
                </button>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
