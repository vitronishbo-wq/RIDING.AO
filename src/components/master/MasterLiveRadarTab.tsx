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
import { RidingDarkMap } from '../maps/RidingDarkMap';
import { HUAMBO_DEFAULT_LAT, HUAMBO_DEFAULT_LNG } from '../../utils/geohashUtils';
import { isDriverPresentWithinTtl } from '../../shared/geoRadar';
import {
  Radio,
  AlertTriangle,
  Navigation,
  Share2,
  ShieldAlert,
  Check,
  Search
} from 'lucide-react';

interface MasterLiveRadarTabProps {
  drivers: OpsDriverRecord[];
  rides: FirestoreRideDocument[];
  onSelectDriver: (driver: OpsDriverRecord) => void;
  onSelectRide: (ride: FirestoreRideDocument) => void;
  onGoToFleet: () => void;
  onGoToCash: () => void;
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
    const now = Date.now();
    let online = 0;
    let busy = 0;
    let offline = 0;
    for (const d of drivers) {
      if (busyDriverIds.has(d.uid) || d.status === 'in_trip' || d.status === 'arriving') {
        busy++;
      } else if (isDriverPresentWithinTtl(d, now)) {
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
    const now = Date.now();
    return drivers.filter((d) => {
      const isBusy = busyDriverIds.has(d.uid) || d.status === 'in_trip' || d.status === 'arriving';
      const isOnline = !isBusy && isDriverPresentWithinTtl(d, now);
      if (fleetFilter === 'ONLINE') return isOnline;
      if (fleetFilter === 'BUSY') return isBusy;
      if (fleetFilter === 'OFFLINE') return !isOnline && !isBusy;
      return true;
    });
  }, [drivers, busyDriverIds, fleetFilter]);

  const radarMapData = useMemo(() => {
    const now = Date.now();
    const autoFitPoints: [number, number][] = [];
    for (const r of [...searchingRides, ...activeRides]) {
      if (Number.isFinite(r.originLat) && Number.isFinite(r.originLng)) {
        autoFitPoints.push([r.originLat, r.originLng]);
      }
      if (Number.isFinite(r.destinationLat) && Number.isFinite(r.destinationLng)) {
        autoFitPoints.push([r.destinationLat, r.destinationLng]);
      }
    }

    const prioritizedDrivers = visibleDrivers.filter(
      (d) => isDriverPresentWithinTtl(d, now) || busyDriverIds.has(d.uid) || d.status === 'in_trip' || d.status === 'arriving'
    );
    const driverPool = prioritizedDrivers.length > 0 ? prioritizedDrivers : visibleDrivers;
    for (const d of driverPool) {
      if (Number.isFinite(d.lat) && Number.isFinite(d.lng)) {
        autoFitPoints.push([d.lat, d.lng]);
      }
    }

    const center: [number, number] =
      autoFitPoints.length > 0
        ? [
            autoFitPoints.reduce((acc, p) => acc + p[0], 0) / autoFitPoints.length,
            autoFitPoints.reduce((acc, p) => acc + p[1], 0) / autoFitPoints.length
          ]
        : [HUAMBO_DEFAULT_LAT, HUAMBO_DEFAULT_LNG];

    const fleetMarkers = visibleDrivers
      .filter((d) => Number.isFinite(d.lat) && Number.isFinite(d.lng))
      .map((d) => {
        const isBusy = busyDriverIds.has(d.uid) || d.status === 'in_trip' || d.status === 'arriving';
        const isOnline = !isBusy && isDriverPresentWithinTtl(d, now);
        const state: 'online' | 'busy' | 'offline' = isBusy ? 'busy' : isOnline ? 'online' : 'offline';
        return {
          id: d.uid,
          lat: d.lat,
          lng: d.lng,
          label: `${d.name.split(' ')[0]}${d.vehiclePlate ? ` • ${d.vehiclePlate}` : ''}`,
          state,
          onClick: () => onSelectDriver(d)
        };
      });

    const ridePolylines = [...searchingRides, ...activeRides]
      .filter(
        (r) =>
          Number.isFinite(r.originLat) &&
          Number.isFinite(r.originLng) &&
          Number.isFinite(r.destinationLat) &&
          Number.isFinite(r.destinationLng)
      )
      .map((r) => ({
        id: r.id,
        points: [
          [r.originLat, r.originLng] as [number, number],
          [r.destinationLat, r.destinationLng] as [number, number]
        ],
        searching: r.status === 'searching'
      }));

    const searchingPins = searchingRides
      .filter((r) => Number.isFinite(r.originLat) && Number.isFinite(r.originLng))
      .map((r) => ({
        id: r.id,
        lat: r.originLat,
        lng: r.originLng,
        title: `Pedido sem motorista: ${r.originName} -> ${r.destinationName}`,
        onClick: () => onSelectRide(r)
      }));

    return {
      center,
      autoFitPoints,
      fleetMarkers,
      ridePolylines,
      searchingPins
    };
  }, [searchingRides, activeRides, visibleDrivers, busyDriverIds, onSelectDriver, onSelectRide]);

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
              Modo DEV sem sessão Firebase Auth de <strong>fevereirosila1@gmail.com</strong>. Leituras e gravações reais no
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

          <div className="relative h-[380px] bg-[#070B11] overflow-hidden select-none">
            <RidingDarkMap
              center={radarMapData.center}
              zoom={13}
              showZoomControl={true}
              fitPaddingBottom={50}
              fleetMarkers={radarMapData.fleetMarkers}
              ridePolylines={radarMapData.ridePolylines}
              searchingPins={radarMapData.searchingPins}
              autoFitPoints={radarMapData.autoFitPoints}
            />

            {visibleDrivers.length === 0 && searchingRides.length === 0 && (
              <div className="pointer-events-none absolute bottom-3 left-3 z-[400] rounded-xl bg-neutral-950/90 border border-neutral-800 px-3 py-2 flex items-center gap-2 text-neutral-300 shadow-lg">
                <Search className="w-3.5 h-3.5 text-neutral-500" />
                <span className="text-xs font-medium">Sem viaturas ou pedidos neste filtro.</span>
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
