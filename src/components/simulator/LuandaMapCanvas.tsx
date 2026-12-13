import React, { useRef, useEffect, useState } from 'react';
import { useSystem } from '../../context/SystemContext';
import { LUANDA_LOCATIONS } from '../../data/luandaData';
import { getAdaptiveGpsInterval } from '../../utils/adaptiveGps';
import { Navigation, MapPin, Radio, Shield, Gauge } from 'lucide-react';

type RadarCity = 'LUANDA' | 'HUAMBO';

const CITY_CONFIG: Record<
  RadarCity,
  {
    label: string;
    geohashPrefix: string;
    bounds: { minLat: number; maxLat: number; minLng: number; maxLng: number };
    anchors: { name: string; lat: number; lng: number }[];
    hasCoastline: boolean;
  }
> = {
  LUANDA: {
    label: 'Luanda',
    geohashPrefix: 'kr7b',
    bounds: { minLat: -9.05, maxLat: -8.75, minLng: 13.15, maxLng: 13.40 },
    anchors: [
      { name: 'Marginal', lat: -8.8095, lng: 13.2384 },
      { name: 'Mutamba', lat: -8.8142, lng: 13.2335 },
      { name: 'Aeroporto', lat: -8.8584, lng: 13.2312 },
      { name: 'Talatona', lat: -8.9182, lng: 13.1802 },
      { name: 'Kilamba', lat: -8.995, lng: 13.256 },
      { name: 'Viana', lat: -8.905, lng: 13.372 }
    ],
    hasCoastline: true
  },
  HUAMBO: {
    label: 'Huambo',
    geohashPrefix: 'kpt9',
    bounds: { minLat: -12.83, maxLat: -12.72, minLng: 15.68, maxLng: 15.80 },
    anchors: [
      { name: 'Cidade Alta', lat: -12.7761, lng: 15.7392 },
      { name: 'Jardim Cultura', lat: -12.772, lng: 15.733 },
      { name: 'Benfica', lat: -12.793, lng: 15.748 },
      { name: 'Aeroporto Albano', lat: -12.808, lng: 15.760 },
      { name: 'Quissala', lat: -12.752, lng: 15.712 }
    ],
    hasCoastline: false
  }
};

export const LuandaMapCanvas: React.FC = () => {
  const {
    drivers,
    activeTrip,
    selectedOrigin,
    selectedDestination,
    isGpsSignalLost,
    driverDeadReckoningSec,
    driverGpsConfidence
  } = useSystem();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [radarCity, setRadarCity] = useState<RadarCity>('LUANDA');

  const city = CITY_CONFIG[radarCity];
  const { minLat, maxLat, minLng, maxLng } = city.bounds;

  const projectToCanvas = (lat: number, lng: number, width: number, height: number) => {
    // If viewing Huambo while coordinates are in Luanda bounds, remap cleanly into Huambo grid
    let effLat = lat;
    let effLng = lng;
    if (radarCity === 'HUAMBO' && lat > -10) {
      effLat = -12.7761 + (lat + 8.8383) * 0.28;
      effLng = 15.7392 + (lng - 13.2344) * 0.28;
    }
    const x = ((effLng - minLng) / (maxLng - minLng)) * width;
    const y = ((maxLat - effLat) / (maxLat - minLat)) * height;
    return {
      x: Math.max(14, Math.min(width - 14, x)),
      y: Math.max(14, Math.min(height - 14, y))
    };
  };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let animationFrameId: number;
    let pulse = 0;

    const render = () => {
      pulse = (pulse + 0.05) % (Math.PI * 2);
      const width = canvas.width;
      const height = canvas.height;

      // Dark Google Maps Night Vector style
      ctx.fillStyle = '#0F172A';
      ctx.fillRect(0, 0, width, height);

      if (city.hasCoastline) {
        ctx.fillStyle = '#091E3A';
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(width * 0.45, 0);
        ctx.quadraticCurveTo(width * 0.35, height * 0.25, width * 0.25, height * 0.5);
        ctx.quadraticCurveTo(width * 0.15, height * 0.75, width * 0.05, height);
        ctx.lineTo(0, height);
        ctx.closePath();
        ctx.fill();

        ctx.strokeStyle = '#005A2B';
        ctx.lineWidth = 2;
        ctx.stroke();
      }

      // Geohash Grid Lines
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.04)';
      ctx.lineWidth = 1;
      for (let i = 0; i <= 8; i++) {
        const x = (width / 8) * i;
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, height);
        ctx.stroke();
      }
      for (let j = 0; j <= 6; j++) {
        const y = (height / 6) * j;
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(width, y);
        ctx.stroke();
      }

      // Major Road Arteries
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
      ctx.lineWidth = 2.5;
      if (city.anchors.length >= 2) {
        ctx.beginPath();
        city.anchors.forEach((a, idx) => {
          const p = projectToCanvas(a.lat, a.lng, width, height);
          if (idx === 0) ctx.moveTo(p.x, p.y);
          else ctx.lineTo(p.x, p.y);
        });
        ctx.stroke();
      }

      // Active Trip Route Polyline
      if (activeTrip) {
        const pOrig = projectToCanvas(activeTrip.origin.lat, activeTrip.origin.lng, width, height);
        const pDest = projectToCanvas(activeTrip.destination.lat, activeTrip.destination.lng, width, height);

        ctx.save();
        ctx.strokeStyle = '#FFC107';
        ctx.lineWidth = 3.5;
        ctx.setLineDash([8, 6]);
        ctx.lineDashOffset = -pulse * 10;
        ctx.beginPath();
        ctx.moveTo(pOrig.x, pOrig.y);
        const midX = (pOrig.x + pDest.x) / 2 + 20;
        const midY = (pOrig.y + pDest.y) / 2 - 12;
        ctx.quadraticCurveTo(midX, midY, pDest.x, pDest.y);
        ctx.stroke();
        ctx.restore();

        ctx.fillStyle = '#005A2B';
        ctx.beginPath();
        ctx.arc(pOrig.x, pOrig.y, 7, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#FFFFFF';
        ctx.lineWidth = 2;
        ctx.stroke();

        ctx.fillStyle = '#FFC107';
        ctx.beginPath();
        ctx.arc(pDest.x, pDest.y, 7, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#1A1A1A';
        ctx.lineWidth = 2;
        ctx.stroke();
      }

      // City Landmarks
      const landmarks = radarCity === 'LUANDA' ? LUANDA_LOCATIONS : city.anchors;
      landmarks.forEach((loc) => {
        const pt = projectToCanvas(loc.lat, loc.lng, width, height);
        ctx.fillStyle = 'rgba(255, 255, 255, 0.45)';
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, 2.5, 0, Math.PI * 2);
        ctx.fill();

        ctx.font = '9px Inter, sans-serif';
        ctx.fillStyle = 'rgba(255, 255, 255, 0.65)';
        ctx.fillText(loc.name.split(' ')[0], pt.x + 5, pt.y + 3);
      });

      // Drivers & Telemetry
      drivers.forEach((driver) => {
        const pt = projectToCanvas(driver.lat, driver.lng, width, height);
        const isMatched = activeTrip?.driverId === driver.id;
        const isCurrentDriver = driver.id === 'drv_manuel_01';

        if (isMatched || driver.status === 'online') {
          const pulseRadius = 11 + Math.sin(pulse) * 4;
          ctx.strokeStyle = isMatched ? 'rgba(255, 193, 7, 0.5)' : 'rgba(0, 90, 43, 0.4)';
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, pulseRadius, 0, Math.PI * 2);
          ctx.stroke();
        }

        if (isCurrentDriver && isGpsSignalLost) {
          const uncertaintyRadius = Math.min(44, 14 + driverDeadReckoningSec * 2);
          ctx.strokeStyle = driverDeadReckoningSec > 15 ? 'rgba(239, 68, 68, 0.8)' : 'rgba(245, 158, 11, 0.75)';
          ctx.lineWidth = 2;
          ctx.setLineDash([4, 4]);
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, uncertaintyRadius, 0, Math.PI * 2);
          ctx.stroke();
          ctx.setLineDash([]);
        }

        ctx.fillStyle = isMatched ? '#FFC107' : driver.status === 'online' ? '#005A2B' : '#475569';
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, 6.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#FFFFFF';
        ctx.lineWidth = 1.5;
        ctx.stroke();

        ctx.font = 'bold 9px Inter, sans-serif';
        ctx.fillStyle = isMatched ? '#FFC107' : '#E2E8F0';
        ctx.fillText(driver.name.split(' ')[0], pt.x + 9, pt.y - 3);

        ctx.font = '8px monospace';
        ctx.fillStyle = isCurrentDriver && isGpsSignalLost ? '#F59E0B' : '#94A3B8';
        ctx.fillText(
          isCurrentDriver && isGpsSignalLost
            ? `DR ${driverDeadReckoningSec}s`
            : `${driver.speedKmH} km/h`,
          pt.x + 9,
          pt.y + 6
        );
      });

      animationFrameId = requestAnimationFrame(render);
    };

    render();
    return () => cancelAnimationFrame(animationFrameId);
  }, [drivers, activeTrip, selectedOrigin, selectedDestination, radarCity, isGpsSignalLost, driverDeadReckoningSec]);

  const activeDriver = drivers.find((d) => d.id === activeTrip?.driverId) || drivers[0];
  const gpsRule = getAdaptiveGpsInterval(activeDriver.speedKmH);

  return (
    <div className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden shadow-xl flex flex-col">
      {/* Compact Top Map Bar with Luanda / Huambo Toggle */}
      <div className="bg-slate-950 px-3 py-2 border-b border-slate-800 flex items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-2 min-w-0">
          <span className="w-2 h-2 rounded-full bg-emerald-500 animate-ping shrink-0" />
          <span className="font-semibold text-slate-200 truncate">Google Maps • Geohash</span>
          <span className="text-amber-400 font-mono text-[10px] shrink-0">{city.geohashPrefix}</span>
        </div>

        <div className="flex items-center gap-1 bg-slate-900 p-0.5 rounded-lg border border-slate-800 text-[10px] font-mono shrink-0">
          {(['LUANDA', 'HUAMBO'] as const).map((c) => (
            <button
              key={c}
              onClick={() => setRadarCity(c)}
              className={`px-2 py-0.5 rounded transition-colors ${
                radarCity === c ? 'bg-[#005A2B] text-white font-bold' : 'text-slate-400 hover:text-white'
              }`}
            >
              {CITY_CONFIG[c].label}
            </button>
          ))}
        </div>
      </div>

      {/* Main Radar Canvas */}
      <div className="relative w-full h-[380px] bg-slate-950">
        <canvas ref={canvasRef} width={700} height={380} className="w-full h-full object-cover block" />

        {/* Live Telemetry Overlay */}
        <div className="absolute top-2.5 left-2.5 bg-slate-950/90 backdrop-blur-md border border-slate-800 rounded-xl p-2 text-[11px] text-slate-200 shadow-lg">
          <div className="flex items-center gap-1.5 font-bold text-slate-100">
            <Gauge className="w-3.5 h-3.5 text-emerald-400" />
            <span className="font-mono">{activeDriver.speedKmH} km/h</span>
            <span className="text-slate-500">•</span>
            <span className="font-mono text-amber-300">{gpsRule.intervalSec}s</span>
          </div>
          {isGpsSignalLost && (
            <div className="text-[10px] font-mono text-amber-400 mt-0.5">
              DR {driverDeadReckoningSec}s ({driverGpsConfidence.slice(0, 8)})
            </div>
          )}
        </div>

        {/* Live Trip HUD */}
        {activeTrip && (
          <div className="absolute top-2.5 right-2.5 bg-[#005A2B]/95 text-white backdrop-blur-md border border-emerald-500/40 rounded-xl p-2 text-[11px] shadow-lg max-w-[180px]">
            <div className="flex items-center gap-1 font-bold text-[#FFC107] truncate">
              <Navigation className="w-3 h-3 shrink-0" />
              <span className="truncate">{activeTrip.origin.name.split(' ')[0]} → {activeTrip.destination.name.split(' ')[0]}</span>
            </div>
            <div className="text-[10px] text-emerald-100 font-mono mt-0.5">
              {activeTrip.distanceKm} km • <strong className="text-[#FFC107]">{activeTrip.priceAOA} Kz</strong>
            </div>
          </div>
        )}

        {/* Compact Bottom Legend */}
        <div className="absolute bottom-2.5 left-2.5 right-2.5 flex items-center justify-between gap-2 bg-slate-950/85 backdrop-blur-sm px-2.5 py-1 rounded-lg border border-slate-800 text-[10px] text-slate-400">
          <span className="flex items-center gap-1">
            <Radio className="w-3 h-3 text-emerald-400" />
            Online: <strong className="text-emerald-400 font-mono">{drivers.filter((d) => d.status === 'online').length}</strong>
          </span>
          <span className="flex items-center gap-1">
            <Shield className="w-3 h-3 text-amber-400" />
            {city.label} ({city.geohashPrefix})
          </span>
          <span className="flex items-center gap-1">
            <MapPin className="w-3 h-3 text-emerald-400" />
            Cash 85/15
          </span>
        </div>
      </div>
    </div>
  );
};
