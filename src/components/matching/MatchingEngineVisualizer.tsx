import React, { useState } from 'react';
import { useSystem } from '../../context/SystemContext';
import { calculateDriverScore, calculateHaversineDistanceKm } from '../../utils/geohashUtils';
import { LUANDA_LOCATIONS } from '../../data/luandaData';
import {
  Cpu,
  Zap,
  CheckCircle2,
  Gauge,
  Sliders,
  Play,
  Shield,
  Layers,
  ArrowRight,
  TrendingUp,
  Award
} from 'lucide-react';
import { PaginationControls } from '../common/PaginationControls';

export const MatchingEngineVisualizer: React.FC = () => {
  const { drivers, selectedOrigin, lastMatchingLatencyMs } = useSystem();

  // Driver list pagination
  const [driverPage, setDriverPage] = useState<number>(1);
  const [driverPageSize, setDriverPageSize] = useState<number>(5);

  // Test sandbox sliders for live scoring experimentation
  const [testDistance, setTestDistance] = useState<number>(3.2);
  const [testRating, setTestRating] = useState<number>(4.9);
  const [testEta, setTestEta] = useState<number>(6);
  const [testSpeed, setTestSpeed] = useState<number>(25);

  const sandboxResult = calculateDriverScore({
    distanceKm: testDistance,
    driverRating: testRating,
    etaMinutes: testEta,
    speedKmH: testSpeed
  });

  return (
    <div className="space-y-3">
      {/* Header & SLA Metric Card */}
      <div className="bg-neutral-900 border border-neutral-800 rounded-2xl p-3.5 shadow-xl">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <span className="p-1.5 rounded-xl bg-[#005A2B] text-[#FFC107]">
              <Cpu className="w-4 h-4" />
            </span>
            <h2 className="text-base font-bold text-white">
              Motor de Matching Geohash & Score Determinístico
            </h2>
          </div>

          <div className="flex items-center gap-2 text-[11px] font-mono">
            <span className="px-2.5 py-1 rounded-lg bg-neutral-950 border border-neutral-800 text-amber-300">
              SLA &lt; 100ms
            </span>
            <span className="px-2.5 py-1 rounded-lg bg-neutral-950 border border-neutral-800 text-emerald-400">
              k-Ring 1.2 km²
            </span>
            <span className="px-2.5 py-1 rounded-lg bg-neutral-950 border border-neutral-800 text-blue-400">
              50/25/20/5
            </span>
            <div className="flex items-center gap-2 bg-neutral-950 border border-emerald-700/50 px-3 py-1 rounded-lg">
              <Zap className="w-3.5 h-3.5 text-emerald-400" />
              <span className="font-black text-emerald-400">{lastMatchingLatencyMs} ms</span>
            </div>
          </div>
        </div>
      </div>

      {/* Grid: Live Fleet Ranked Candidates vs. Interactive Sandbox */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3">
        {/* Ranked Driver Fleet Candidates */}
        <div className="lg:col-span-7 bg-neutral-900 border border-neutral-800 rounded-2xl p-3.5 space-y-2.5 shadow-xl">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-white flex items-center gap-2">
              <TrendingUp className="w-4 h-4 text-[#FFC107]" />
              <span>Classificação Atual dos Motoristas em Luanda</span>
            </h3>
            <span className="text-xs text-neutral-400 font-mono">
              Origem: {selectedOrigin.name.split(' ')[0]}
            </span>
          </div>

          {/* Candidate Cards */}
          <div className="space-y-2.5">
            {drivers
              .slice((driverPage - 1) * driverPageSize, driverPage * driverPageSize)
              .map((driver, index) => {
              const actualIndex = (driverPage - 1) * driverPageSize + index;
              const dDist = calculateHaversineDistanceKm(selectedOrigin.lat, selectedOrigin.lng, driver.lat, driver.lng);
              const dEta = Math.round(dDist * 2.5 + 2);
              const scoreResult = calculateDriverScore({
                distanceKm: dDist,
                driverRating: driver.rating,
                etaMinutes: dEta,
                speedKmH: driver.speedKmH
              });

              const isTop = actualIndex === 0;

              return (
                <div
                  key={driver.id}
                  className={`p-3.5 rounded-2xl border transition-all flex items-center justify-between gap-4 ${
                    isTop
                      ? 'bg-[#005A2B]/20 border-[#005A2B] text-white ring-1 ring-[#005A2B]'
                      : 'bg-neutral-950/70 border-neutral-800 text-neutral-300'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <span
                      className={`w-6 h-6 rounded-full flex items-center justify-center font-mono font-bold text-xs ${
                        isTop ? 'bg-[#FFC107] text-[#1A1A1A]' : 'bg-neutral-800 text-neutral-400'
                      }`}
                    >
                      #{actualIndex + 1}
                    </span>

                    <img
                      src={driver.photoUrl}
                      alt={driver.name}
                      className="w-10 h-10 rounded-xl object-cover border border-neutral-700"
                    />

                    <div>
                      <div className="font-bold text-xs text-white flex items-center gap-1.5">
                        {driver.name}
                        {isTop && (
                          <span className="text-[10px] bg-[#005A2B] text-emerald-200 px-1.5 py-0.2 rounded font-semibold">
                            Convite Enviado
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-neutral-400 flex items-center gap-2 mt-0.5">
                        <span>★ {driver.rating}</span>
                        <span>•</span>
                        <span>{driver.vehicleModel.split('(')[0]}</span>
                        <span>•</span>
                        <span className="font-mono text-emerald-400">{dDist} km ({dEta} min)</span>
                      </div>
                    </div>
                  </div>

                  {/* Score Meter */}
                  <div className="text-right">
                    <div className="text-[10px] text-neutral-400">Score Algorítmico</div>
                    <div className="font-mono font-black text-sm text-[#FFC107]">{scoreResult.score} pts</div>
                    <div className="text-[9px] font-mono text-neutral-500">{scoreResult.latencyMs}ms</div>
                  </div>
                </div>
              );
            })}
          </div>

          <PaginationControls
            currentPage={driverPage}
            totalItems={drivers.length}
            pageSize={driverPageSize}
            onPageChange={setDriverPage}
            onPageSizeChange={setDriverPageSize}
            pageSizeOptions={[3, 5, 10]}
            itemName="motoristas"
          />
        </div>

        {/* Live Mathematical Sandbox Slider */}
        <div className="lg:col-span-5 bg-neutral-900 border border-neutral-800 rounded-2xl p-3.5 space-y-3 shadow-xl">
          <div className="flex items-center gap-2 pb-2 border-b border-neutral-800">
            <Sliders className="w-4 h-4 text-emerald-400" />
            <h3 className="text-sm font-bold text-white">Simulador de Score em Tempo Real</h3>
          </div>

          {/* Sliders */}
          <div className="space-y-3 text-xs">
            {/* Distance Slider */}
            <div className="space-y-1.5">
              <div className="flex justify-between text-neutral-300">
                <span>Distância até ao Passageiro (Peso 50%):</span>
                <span className="font-mono font-bold text-emerald-400">{testDistance} km</span>
              </div>
              <input
                type="range"
                min="0.2"
                max="15"
                step="0.1"
                value={testDistance}
                onChange={(e) => setTestDistance(Number(e.target.value))}
                className="w-full accent-[#005A2B] cursor-pointer"
              />
            </div>

            {/* Rating Slider */}
            <div className="space-y-1.5">
              <div className="flex justify-between text-neutral-300">
                <span>Avaliação do Motorista (Peso 25%):</span>
                <span className="font-mono font-bold text-[#FFC107]">★ {testRating}</span>
              </div>
              <input
                type="range"
                min="3.0"
                max="5.0"
                step="0.05"
                value={testRating}
                onChange={(e) => setTestRating(Number(e.target.value))}
                className="w-full accent-[#FFC107] cursor-pointer"
              />
            </div>

            {/* ETA Slider */}
            <div className="space-y-1.5">
              <div className="flex justify-between text-neutral-300">
                <span>Tempo Estimado de Chegada - ETA (Peso 20%):</span>
                <span className="font-mono font-bold text-blue-400">{testEta} min</span>
              </div>
              <input
                type="range"
                min="1"
                max="25"
                step="1"
                value={testEta}
                onChange={(e) => setTestEta(Number(e.target.value))}
                className="w-full accent-blue-500 cursor-pointer"
              />
            </div>

            {/* Speed Slider */}
            <div className="space-y-1.5">
              <div className="flex justify-between text-neutral-300">
                <span>Velocidade Atual de Deslocamento (Peso 5%):</span>
                <span className="font-mono font-bold text-purple-400">{testSpeed} km/h</span>
              </div>
              <input
                type="range"
                min="0"
                max="70"
                step="5"
                value={testSpeed}
                onChange={(e) => setTestSpeed(Number(e.target.value))}
                className="w-full accent-purple-500 cursor-pointer"
              />
            </div>
          </div>

          {/* Sandbox Score Output Card */}
          <div className="bg-neutral-950 border border-neutral-800 rounded-2xl p-4 text-center space-y-2">
            <span className="text-[11px] text-neutral-400 uppercase tracking-wider font-semibold">
              Score Final Calculado no Edge / Redis
            </span>
            <div className="font-mono font-black text-3xl text-[#FFC107]">
              {sandboxResult.score} <span className="text-xs text-neutral-400 font-normal">/ 100</span>
            </div>
            <div className="text-[10px] text-emerald-400 font-mono">
              Tempo de Execução CPU: {sandboxResult.latencyMs} ms (&lt;100ms SLA OK)
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
