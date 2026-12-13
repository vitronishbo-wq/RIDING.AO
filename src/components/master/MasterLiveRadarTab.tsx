/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * ABA 1: AO VIVO (Default /master)
 * Radar/Mapa da frota real Firestore (Online / Em corrida / Offline),
 * corridas ativas, pedidos sem motorista, alertas críticos e link "Viaja Comigo".
 * ZERO MOCKS: Consome exclusivamente Firestore real.
 */

import React, { useMemo, useState } from 'react';
import {
  auditCreateEmergencyLiveShare,
  hasVerifiedRealSuperAdminAuth,
  OpsDriverRecord
} from '../../services/masterOpsService';
import { FirestoreRideDocument } from '../../services/realtimeRidesService';
import { useSystem } from '../../context/SystemContext';
import {
  Radio,
  AlertTriangle,
  Car,
  Navigation,
  Share2,
  ShieldAlert,
  Clock,
  Check,
  Search,
  MapPin
} from 'lucide-react';

interface MasterLiveRadarTabProps {
  drivers: OpsDriverRecord[];
  rides: FirestoreRideDocument[];
  onSelectDriver: (driver: OpsDriverRecord) => void;
  onSelectRide: (ride: FirestoreRideDocument) => void;
  onGoToFleet: () => void;
  onGoToCash: () => void;
}

import { HUAMBO_DEFAULT_LAT, HUAMBO_DEFAULT_LNG } from '../../utils/geohashUtils';

interface RadarBounds {
  minLat: number;
  maxLat: number;
  minLng: number;
  maxLng: number;
}

const HUAMBO_ANCHORS = [
  { name: 'Huambo Centro', lat: HUAMBO_DEFAULT_LAT, lng: HUAMBO_DEFAULT_LNG },
  { name: 'Aeroporto Albano Machado', lat: -12.8089, lng: 15.7606 },
  { name: 'São Pedro', lat: -12.762, lng: 15.724 },
  { name: 'Lossambo', lat: -12.801, lng: 15.712 }
];

const LUANDA_ANCHORS = [
  { name: 'Marginal / Ilha', lat: -8.805, lng: 13.235 },
  { name: 'Aeroporto 4 Fev', lat: -8.858, lng: 13.231 },
  { name: 'Viana', lat: -8.905, lng: 13.33 },
  { name: 'Talatona', lat: -8.918, lng: 13.185 },
  { name: 'Kilamba', lat: -8.995, lng: 13.255 }
];

function projectToRadar(lat: number, lng: number, bounds: RadarBounds): { xPct: number; yPct: number } {
  const x = ((lng - bounds.minLng) / Math.max(0.0001, bounds.maxLng - bounds.minLng)) * 100;
  const y = (1 - (lat - bounds.minLat) / Math.max(0.0001, bounds.maxLat - bounds.minLat)) * 100;
  return {
    xPct: Math.max(8, Math.min(92, x)),
    yPct: Math.max(10, Math.min(90, y))
  };
}

export const MasterLiveRadarTab: React.FC<MasterLiveRadarTabProps> = ({
  drivers,
  rides,
  onSelectDriver,
  onSelectRide,
  onGoToFleet,
  onGoToCash
}) => {
  const { setActiveLiveShareId, navigateSpaRoute } = useSystem();
  const [fleetFilter, setFleetFilter] = useState<'ALL' | 'ONLINE' | 'BUSY' | 'OFFLINE'>('ALL');
  const [sharingRideId, setSharingRideId] = useState<string | null>(null);
  const [shareToast, setShareToast] = useState<{ rideId: string; url: string; shareId: string } | null>(null);
  const [shareError, setShareError] = useState<string | null>(null);

  const realAuth = hasVerifiedRealSuperAdminAuth();

  const busyDriverIds = useMemo(() => {
    const set = new Set<string>();
    for (const r of rides) {
      if (r.driverId && (r.status === 'accepted' || r.status === 'arrived' || r.status === 'in_progress')) {
        set.add(r.driverId);
      }
    }
    return set;
  }, [rides]);

  const driverStateCounts = useMemo(() => {
    let online = 0;
    let busy = 0;
    let offline = 0;
    for (const d of drivers) {
      if (busyDriverIds.has(d.uid) || d.status === 'in_trip' || d.status === 'arriving') {
        busy++;
      } else if (d.status === 'online' && d.accountStatus !== 'suspended') {
        online++;
      } else {
        offline++;
      }
    }
    return { online, busy, offline };
  }, [drivers, busyDriverIds]);

  const searchingRides = useMemo(() => rides.filter((r) => r.status === 'searching'), [rides]);
  const activeRides = useMemo(
    () => rides.filter((r) => r.status === 'accepted' || r.status === 'arrived' || r.status === 'in_progress'),
    [rides]
  );

  // Critical exception alerts calculated purely from real Firestore state
  const alerts = useMemo(() => {
    const items: {
      id: string;
      severity: 'critical' | 'warning';
      title: string;
      detail: string;
      actionLabel: string;
      onAction: () => void;
    }[] = [];

    for (const r of searchingRides) {
      const ageMin = r.createdAt ? Math.max(0, Math.round((Date.now() - Date.parse(r.createdAt)) / 60000)) : 0;
      items.push({
        id: `unmatched_${r.id}`,
        severity: ageMin >= 2 ? 'critical' : 'warning',
        title: `Pedido sem motorista (${ageMin}m)`,
        detail: `${r.originName} → ${r.destinationName} (${r.estimatedPriceAOA.toLocaleString('pt-AO')} Kz)`,
        actionLabel: 'Inspecionar',
        onAction: () => onSelectRide(r)
      });
    }

    for (const d of drivers) {
      const limit = d.cashCreditLimitAOA || 15000;
      if (d.commissionDebtAOA >= limit * 0.85) {
        items.push({
          id: `debt_${d.uid}`,
          severity: d.commissionDebtAOA >= limit ? 'critical' : 'warning',
          title: `Dívida Cash 15% perto/acima do limite: ${d.name}`,
          detail: `${d.commissionDebtAOA.toLocaleString('pt-AO')} / ${limit.toLocaleString('pt-AO')} Kz`,
          actionLabel: 'Caixa',
          onAction: onGoToCash
        });
      }
      if (d.docsSubmitted && !d.verified) {
        items.push({
          id: `verify_${d.uid}`,
          severity: 'warning',
          title: `Documentos pendentes de aprovação: ${d.name}`,
          detail: `${d.vehicleModel || 'Viatura'} • ${d.vehiclePlate || 'Sem matrícula'}`,
          actionLabel: 'Rever',
          onAction: () => onSelectDriver(d)
        });
      }
    }

    return items;
  }, [searchingRides, drivers, onSelectRide, onGoToCash, onSelectDriver]);

  const visibleDrivers = useMemo(() => {
    return drivers.filter((d) => {
      const isBusy = busyDriverIds.has(d.uid) || d.status === 'in_trip' || d.status === 'arriving';
      const isOnline = !isBusy && d.status === 'online' && d.accountStatus !== 'suspended';
      if (fleetFilter === 'ONLINE') return isOnline;
      if (fleetFilter === 'BUSY') return isBusy;
      if (fleetFilter === 'OFFLINE') return !isOnline && !isBusy;
      return true;
    });
  }, [drivers, busyDriverIds, fleetFilter]);

  const radarBounds = useMemo<RadarBounds>(() => {
    const coords: { lat: number; lng: number }[] = [];
    for (const r of [...searchingRides, ...activeRides]) {
      if (Number.isFinite(r.originLat) && Number.isFinite(r.originLng)) {
        coords.push({ lat: r.originLat, lng: r.originLng });
      }
      if (Number.isFinite(r.destinationLat) && Number.isFinite(r.destinationLng)) {
        coords.push({ lat: r.destinationLat, lng: r.destinationLng });
      }
    }
    const prioritizedDrivers = visibleDrivers.filter(
      (d) => d.status === 'online' || busyDriverIds.has(d.uid) || d.status === 'in_trip' || d.status === 'arriving'
    );
    const driverPool = prioritizedDrivers.length > 0 ? prioritizedDrivers : visibleDrivers;
    for (const d of driverPool) {
      if (Number.isFinite(d.lat) && Number.isFinite(d.lng)) {
        coords.push({ lat: d.lat, lng: d.lng });
      }
    }

    if (coords.length === 0) {
      return {
        minLat: HUAMBO_DEFAULT_LAT - 0.045,
        maxLat: HUAMBO_DEFAULT_LAT + 0.045,
        minLng: HUAMBO_DEFAULT_LNG - 0.045,
        maxLng: HUAMBO_DEFAULT_LNG + 0.045
      };
    }

    const minLatRaw = Math.min(...coords.map((c) => c.lat));
    const maxLatRaw = Math.max(...coords.map((c) => c.lat));
    const minLngRaw = Math.min(...coords.map((c) => c.lng));
    const maxLngRaw = Math.max(...coords.map((c) => c.lng));
    const padLat = Math.max(0.03, (maxLatRaw - minLatRaw) * 0.25);
    const padLng = Math.max(0.03, (maxLngRaw - minLngRaw) * 0.25);

    return {
      minLat: minLatRaw - padLat,
      maxLat: maxLatRaw + padLat,
      minLng: minLngRaw - padLng,
      maxLng: maxLngRaw + padLng
    };
  }, [searchingRides, activeRides, visibleDrivers, busyDriverIds]);

  const radarAnchors = useMemo(() => {
    const centerLat = (radarBounds.minLat + radarBounds.maxLat) / 2;
    const centerLng = (radarBounds.minLng + radarBounds.maxLng) / 2;
    if (Math.abs(centerLat - HUAMBO_DEFAULT_LAT) < 0.6 && Math.abs(centerLng - HUAMBO_DEFAULT_LNG) < 0.6) {
      return HUAMBO_ANCHORS;
    }
    if (centerLat > -9.2 && centerLat < -8.65 && centerLng > 13.0 && centerLng < 13.55) {
      return LUANDA_ANCHORS;
    }
    return [
      {
        name: `${centerLat.toFixed(4)}, ${centerLng.toFixed(4)}`,
        lat: centerLat,
        lng: centerLng
      }
    ];
  }, [radarBounds]);

  const handleEmergencyShare = async (ride: FirestoreRideDocument, e: React.MouseEvent) => {
    e.stopPropagation();
    setSharingRideId(ride.id);
    setShareError(null);
    try {
      const res = await auditCreateEmergencyLiveShare(ride);
      setShareToast({ rideId: ride.id, url: res.url, shareId: res.shareId });
      if (typeof navigator !== 'undefined' && navigator.clipboard) {
        await navigator.clipboard.writeText(res.url).catch(() => {});
      }
    } catch (err) {
      setShareError(err instanceof Error ? err.message : 'Erro ao criar link de emergência.');
    } finally {
      setSharingRideId(null);
    }
  };

  return (
    <div className="space-y-3 animate-in fade-in duration-150">
      {/* Real RBAC Status Notice if DEV bypass active without Firebase Auth */}
      {!realAuth && (
        <div className="p-3.5 rounded-xl bg-amber-950/50 border border-amber-500/40 text-amber-200 text-xs flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <ShieldAlert className="w-4 h-4 text-amber-400 shrink-0" />
            <span>
              Modo DEV sem sessão Firebase Auth de <strong>silajunho@gmail.com</strong>. Leituras e gravações reais no
              Firestore exigem autenticação verificada de Super Admin.
            </span>
          </div>
        </div>
      )}

      {shareError && (
        <div className="p-3 rounded-xl bg-red-950/60 border border-red-500/40 text-red-200 text-xs">
          {shareError}
        </div>
      )}

      {shareToast && (
        <div className="p-3 rounded-xl bg-emerald-950/60 border border-emerald-500/40 text-emerald-200 text-xs flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 min-w-0">
            <Check className="w-4 h-4 text-emerald-400 shrink-0" />
            <span className="truncate">
              Link "Viaja Comigo" copiado ({shareToast.rideId}): <strong className="font-mono">{shareToast.url}</strong>
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => {
                setActiveLiveShareId(shareToast.shareId);
                navigateSpaRoute(`/live/${shareToast.shareId}`);
              }}
              className="px-2.5 py-1 rounded bg-[#005A2B] hover:bg-emerald-700 text-white font-semibold"
            >
              Abrir Live
            </button>
            <button
              onClick={() => setShareToast(null)}
              className="px-2 py-1 text-neutral-400 hover:text-white"
            >
              Fechar
            </button>
          </div>
        </div>
      )}

      {/* Top Operational KPI Strip (100% Real Firestore) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-[#181818] border border-neutral-800 rounded-xl p-3">
          <span className="text-[11px] font-mono uppercase text-neutral-400">Frota Online</span>
          <div className="mt-1 flex items-baseline justify-between">
            <span className="text-2xl font-bold text-emerald-400 font-mono">{driverStateCounts.online}</span>
            <span className="text-[11px] text-neutral-500 font-mono">
              {driverStateCounts.busy} em corrida • {driverStateCounts.offline} offline
            </span>
          </div>
        </div>

        <div className="bg-[#181818] border border-neutral-800 rounded-xl p-3">
          <span className="text-[11px] font-mono uppercase text-neutral-400">Corridas Ativas</span>
          <div className="mt-1 flex items-baseline justify-between">
            <span className="text-2xl font-bold text-white font-mono">{activeRides.length}</span>
            <span className="text-[11px] text-emerald-400 font-mono">Tempo real</span>
          </div>
        </div>

        <div className="bg-[#181818] border border-neutral-800 rounded-xl p-3">
          <span className="text-[11px] font-mono uppercase text-neutral-400">Sem Motorista</span>
          <div className="mt-1 flex items-baseline justify-between">
            <span className={`text-2xl font-bold font-mono ${searchingRides.length > 0 ? 'text-amber-400' : 'text-white'}`}>
              {searchingRides.length}
            </span>
            <span className="text-[11px] text-neutral-500 font-mono">status=searching</span>
          </div>
        </div>

        <div className="bg-[#181818] border border-neutral-800 rounded-xl p-3">
          <span className="text-[11px] font-mono uppercase text-neutral-400">Alertas Críticos</span>
          <div className="mt-1 flex items-baseline justify-between">
            <span className={`text-2xl font-bold font-mono ${alerts.length > 0 ? 'text-red-400' : 'text-emerald-400'}`}>
              {alerts.length}
            </span>
            <button onClick={onGoToFleet} className="text-[11px] text-[#FFC107] hover:underline">
              Ver Frota →
            </button>
          </div>
        </div>
      </div>

      {/* Main Split: Live Luanda Fleet Radar + Active Rides / Alerts */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-3">
        {/* Left: Live Luanda Spatial Radar */}
        <div className="xl:col-span-7 bg-[#181818] border border-neutral-800 rounded-2xl overflow-hidden flex flex-col">
          <div className="px-3.5 py-2.5 border-b border-neutral-800 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Radio className="w-4 h-4 text-emerald-400 animate-pulse" />
              <h2 className="text-xs font-bold uppercase tracking-wider text-white">
                Radar ao Vivo — GPS Firestore
              </h2>
            </div>

            <div className="flex items-center gap-1 text-[11px]">
              {(['ALL', 'ONLINE', 'BUSY', 'OFFLINE'] as const).map((f) => (
                <button
                  key={f}
                  onClick={() => setFleetFilter(f)}
                  className={`px-2 py-1 rounded-lg font-mono transition-colors ${
                    fleetFilter === f
                      ? 'bg-[#005A2B] text-white font-bold'
                      : 'bg-neutral-900 text-neutral-400 hover:text-white'
                  }`}
                >
                  {f === 'ALL' ? 'Todos' : f === 'ONLINE' ? 'Online' : f === 'BUSY' ? 'Em corrida' : 'Offline'}
                </button>
              ))}
            </div>
          </div>

          <div className="relative h-[380px] bg-[#101412] overflow-hidden select-none">
            {/* Subtle Coordinate Grid & Luanda Anchors */}
            <div
              className="absolute inset-0 opacity-20"
              style={{
                backgroundImage:
                  'linear-gradient(to right, #26332c 1px, transparent 1px), linear-gradient(to bottom, #26332c 1px, transparent 1px)',
                backgroundSize: '40px 40px'
              }}
            />
            {radarAnchors.map((anchor) => {
              const pos = projectToRadar(anchor.lat, anchor.lng, radarBounds);
              return (
                <div
                  key={anchor.name}
                  style={{ left: `${pos.xPct}%`, top: `${pos.yPct}%` }}
                  className="absolute -translate-x-1/2 -translate-y-1/2 pointer-events-none flex items-center gap-1 text-[10px] font-mono text-neutral-500"
                >
                  <MapPin className="w-2.5 h-2.5 text-neutral-600" />
                  <span>{anchor.name}</span>
                </div>
              );
            })}

            {/* Active / Searching Rides SVG Vectors */}
            <svg className="absolute inset-0 w-full h-full pointer-events-none">
              {[...searchingRides, ...activeRides].map((r) => {
                const p1 = projectToRadar(r.originLat, r.originLng, radarBounds);
                const p2 = projectToRadar(r.destinationLat, r.destinationLng, radarBounds);
                return (
                  <line
                    key={r.id}
                    x1={`${p1.xPct}%`}
                    y1={`${p1.yPct}%`}
                    x2={`${p2.xPct}%`}
                    y2={`${p2.yPct}%`}
                    stroke={r.status === 'searching' ? '#F59E0B' : '#10B981'}
                    strokeWidth="2"
                    strokeDasharray={r.status === 'searching' ? '4 4' : undefined}
                    strokeOpacity="0.65"
                  />
                );
              })}
            </svg>

            {/* Searching Ride Pins */}
            {searchingRides.map((r) => {
              const pos = projectToRadar(r.originLat, r.originLng, radarBounds);
              return (
                <button
                  key={`ride_${r.id}`}
                  onClick={() => onSelectRide(r)}
                  style={{ left: `${pos.xPct}%`, top: `${pos.yPct}%` }}
                  className="absolute -translate-x-1/2 -translate-y-1/2 group z-10"
                  title={`Pedido sem motorista: ${r.originName} -> ${r.destinationName}`}
                >
                  <span className="flex h-6 w-6 items-center justify-center rounded-full bg-amber-500/20 border border-amber-400 animate-ping absolute" />
                  <span className="relative flex h-6 w-6 items-center justify-center rounded-full bg-amber-500 text-neutral-950 font-bold text-[10px] shadow-lg">
                    !
                  </span>
                </button>
              );
            })}

            {/* Real Fleet Driver Pins */}
            {visibleDrivers.map((d) => {
              const isBusy = busyDriverIds.has(d.uid) || d.status === 'in_trip' || d.status === 'arriving';
              const isOnline = !isBusy && d.status === 'online' && d.accountStatus !== 'suspended';
              const pos = projectToRadar(d.lat, d.lng, radarBounds);
              const colorClass = isBusy
                ? 'bg-amber-400 text-neutral-950 border-amber-200'
                : isOnline
                ? 'bg-emerald-500 text-white border-emerald-200'
                : 'bg-neutral-700 text-neutral-200 border-neutral-500';

              return (
                <button
                  key={d.uid}
                  onClick={() => onSelectDriver(d)}
                  style={{ left: `${pos.xPct}%`, top: `${pos.yPct}%` }}
                  className="absolute -translate-x-1/2 -translate-y-1/2 z-20 group flex flex-col items-center"
                  title={`${d.name} (${d.vehiclePlate || 'Sem matrícula'})`}
                >
                  <div
                    className={`w-7 h-7 rounded-full border flex items-center justify-center shadow-lg transition-transform group-hover:scale-110 ${colorClass}`}
                  >
                    <Car className="w-3.5 h-3.5" />
                  </div>
                  <span className="mt-1 px-1.5 py-0.5 rounded bg-black/80 text-[9px] font-mono text-white whitespace-nowrap opacity-85 group-hover:opacity-100">
                    {d.name.split(' ')[0]} {d.vehiclePlate ? `• ${d.vehiclePlate}` : ''}
                  </span>
                </button>
              );
            })}

            {visibleDrivers.length === 0 && searchingRides.length === 0 && (
              <div className="absolute inset-0 flex flex-col items-center justify-center text-center p-4 text-neutral-500">
                <Search className="w-5 h-5 mb-1.5 text-neutral-600" />
                <p className="text-xs font-medium text-neutral-300">
                  Sem viaturas ou pedidos neste filtro.
                </p>
              </div>
            )}
          </div>
        </div>

        {/* Right: Active Rides, Unmatched Queue & Critical Exceptions */}
        <div className="xl:col-span-5 space-y-3">
          {/* Critical Alerts */}
          <div className="bg-[#181818] border border-neutral-800 rounded-2xl p-3 space-y-2.5">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-bold uppercase tracking-wider text-neutral-200 flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-[#FFC107]" />
                Exceções Críticas ({alerts.length})
              </h3>
            </div>
            {alerts.length === 0 ? (
              <p className="text-xs text-neutral-500 py-2">
                Nenhum alerta crítico pendente no momento.
              </p>
            ) : (
              <div className="space-y-2 max-h-44 overflow-y-auto pr-1">
                {alerts.map((al) => (
                  <div
                    key={al.id}
                    className={`p-2.5 rounded-xl border flex items-center justify-between gap-2 ${
                      al.severity === 'critical'
                        ? 'bg-red-950/40 border-red-500/40'
                        : 'bg-amber-950/30 border-amber-500/30'
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-white truncate">{al.title}</p>
                      <p className="text-[11px] text-neutral-400 truncate">{al.detail}</p>
                    </div>
                    <button
                      onClick={al.onAction}
                      className="px-2.5 py-1 rounded-lg bg-neutral-900 hover:bg-neutral-800 border border-neutral-700 text-[11px] font-semibold text-white shrink-0"
                    >
                      {al.actionLabel}
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Active & Searching Rides Stream */}
          <div className="bg-[#181818] border border-neutral-800 rounded-2xl p-3 space-y-2.5">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-bold uppercase tracking-wider text-neutral-200 flex items-center gap-2">
                <Navigation className="w-4 h-4 text-emerald-400" />
                Corridas em Curso & Fila ({searchingRides.length + activeRides.length})
              </h3>
            </div>

            {searchingRides.length + activeRides.length === 0 ? (
              <p className="text-xs text-neutral-500 py-4 text-center">
                Nenhuma corrida ativa ou em busca no Firestore neste instante.
              </p>
            ) : (
              <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
                {[...searchingRides, ...activeRides].map((r) => (
                  <div
                    key={r.id}
                    onClick={() => onSelectRide(r)}
                    className="p-3 rounded-xl bg-[#1F1F1F] hover:bg-neutral-800/80 border border-neutral-800 cursor-pointer flex items-center justify-between gap-3 transition-colors"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span
                          className={`px-1.5 py-0.5 rounded text-[9px] font-mono font-bold uppercase ${
                            r.status === 'searching'
                              ? 'bg-amber-500 text-neutral-950'
                              : 'bg-emerald-950 text-emerald-300 border border-emerald-500/40'
                          }`}
                        >
                          {r.status === 'searching' ? 'SEM MOTORISTA' : r.status}
                        </span>
                        <span className="text-xs font-semibold text-white truncate">
                          {r.originName} → {r.destinationName}
                        </span>
                      </div>
                      <p className="text-[11px] text-neutral-400 font-mono mt-1 truncate">
                        {r.passengerName} • {r.driverName ? `Mot: ${r.driverName}` : 'A aguardar despacho'} •{' '}
                        {r.estimatedPriceAOA.toLocaleString('pt-AO')} Kz
                      </p>
                    </div>

                    <button
                      onClick={(e) => handleEmergencyShare(r, e)}
                      disabled={sharingRideId === r.id}
                      className="px-2.5 py-1.5 rounded-lg bg-[#005A2B]/60 hover:bg-[#005A2B] border border-emerald-500/40 text-emerald-200 text-[11px] font-semibold flex items-center gap-1 shrink-0"
                      title='Gerar link de emergência "Viaja Comigo"'
                    >
                      <Share2 className="w-3 h-3" />
                      <span>{sharingRideId === r.id ? '...' : 'Viaja Comigo'}</span>
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
