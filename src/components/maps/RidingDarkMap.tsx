import React, { useEffect, useRef } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { HUAMBO_DEFAULT_LAT, HUAMBO_DEFAULT_LNG } from '../../utils/geohashUtils';

export interface DarkMapFleetMarker {
  id: string;
  lat: number;
  lng: number;
  label?: string;
  state: 'online' | 'busy' | 'offline';
  compact?: boolean;
  onClick?: () => void;
}

export interface DarkMapRidePolyline {
  id: string;
  points: [number, number][];
  searching?: boolean;
}

export interface DarkMapSearchingPin {
  id: string;
  lat: number;
  lng: number;
  title?: string;
  onClick?: () => void;
}

export interface RidingDarkMapProps {
  center: [number, number];
  zoom?: number;
  showZoomControl?: boolean;
  fitPaddingBottom?: number;
  passengerPoint?: { lat: number; lng: number } | null;
  driverPoint?: { lat: number; lng: number; online?: boolean; heading?: number } | null;
  originPoint?: { lat: number; lng: number } | null;
  destinationPoint?: { lat: number; lng: number } | null;
  routePoints?: [number, number][];
  routeDashed?: boolean;
  fleetMarkers?: DarkMapFleetMarker[];
  ridePolylines?: DarkMapRidePolyline[];
  searchingPins?: DarkMapSearchingPin[];
  autoFitPoints?: [number, number][];
  className?: string;
}

const OSM_TILE_URL = 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png';

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

interface AnimatedMarkerEntry {
  marker: L.Marker;
  currentLat: number;
  currentLng: number;
  targetLat: number;
  targetLng: number;
  stateSig: string;
  animFrameId: number | null;
  onClick?: () => void;
}

const VEHICLE_INTERP_DURATION_MS = 900;

function animateLeafletMarker(
  entry: AnimatedMarkerEntry,
  targetLat: number,
  targetLng: number
): void {
  if (
    Math.abs(targetLat - entry.targetLat) < 1e-6 &&
    Math.abs(targetLng - entry.targetLng) < 1e-6
  ) {
    return;
  }

  entry.targetLat = targetLat;
  entry.targetLng = targetLng;

  const deltaLat = targetLat - entry.currentLat;
  const deltaLng = targetLng - entry.currentLng;

  if (Math.abs(deltaLat) < 1e-6 && Math.abs(deltaLng) < 1e-6) {
    return;
  }

  if (entry.animFrameId !== null) {
    cancelAnimationFrame(entry.animFrameId);
    entry.animFrameId = null;
  }

  // Snap instantaneously on huge cross-province jumps (> ~50km)
  if (Math.abs(deltaLat) > 0.5 || Math.abs(deltaLng) > 0.5 || typeof requestAnimationFrame === 'undefined') {
    entry.currentLat = targetLat;
    entry.currentLng = targetLng;
    entry.marker.setLatLng([targetLat, targetLng]);
    return;
  }

  const startLat = entry.currentLat;
  const startLng = entry.currentLng;
  const startTime = performance.now();

  const step = (now: number) => {
    const t = Math.min(1, (now - startTime) / VEHICLE_INTERP_DURATION_MS);
    const eased = 1 - Math.pow(1 - t, 3);
    const lat = startLat + (targetLat - startLat) * eased;
    const lng = startLng + (targetLng - startLng) * eased;
    entry.currentLat = lat;
    entry.currentLng = lng;
    entry.marker.setLatLng([lat, lng]);

    if (t < 1) {
      entry.animFrameId = requestAnimationFrame(step);
    } else {
      entry.animFrameId = null;
      entry.currentLat = targetLat;
      entry.currentLng = targetLng;
      entry.marker.setLatLng([targetLat, targetLng]);
    }
  };

  entry.animFrameId = requestAnimationFrame(step);
}

function buildFleetIcon(fm: DarkMapFleetMarker): L.DivIcon {
  if (fm.compact) {
    const bg = fm.state === 'busy' ? '#EF4444' : '#FFC107';
    return L.divIcon({
      className: 'riding-leaflet-icon',
      iconSize: [14, 14],
      iconAnchor: [7, 7],
      html: `<div style="width:14px;height:14px;border-radius:9999px;background:${bg};border:2px solid #0A0A0A;box-shadow:0 0 8px rgba(0,0,0,0.75);"></div>`
    });
  }

  const bg = fm.state === 'busy' ? '#FBBF24' : fm.state === 'online' ? '#10B981' : '#404040';
  const fg = fm.state === 'busy' ? '#0A0A0A' : '#FFFFFF';
  const border = fm.state === 'busy' ? '#FDE68A' : fm.state === 'online' ? '#A7F3D0' : '#737373';
  const safeLabel = fm.label ? escapeHtml(fm.label) : '';
  return L.divIcon({
    className: 'riding-leaflet-icon',
    iconSize: [110, 46],
    iconAnchor: [55, 16],
    html: `
      <div style="display:flex;flex-direction:column;align-items:center;cursor:pointer;">
        <div style="width:28px;height:28px;border-radius:9999px;background:${bg};color:${fg};border:1.5px solid ${border};display:flex;align-items:center;justify-content:center;box-shadow:0 4px 12px rgba(0,0,0,0.65);">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M19 17h2c.6 0 1-.4 1-1v-3c0-.9-.7-1.7-1.5-1.9C18.7 10.6 16 10 16 10s-1.3-1.4-2.2-2.3c-.5-.4-1.1-.7-1.8-.7H5c-.6 0-1.1.4-1.4.9l-1.4 2.9A3.7 3.7 0 0 0 2 12v4c0 .6.4 1 1 1h2"/><circle cx="7" cy="17" r="2"/><path d="M9 17h6"/><circle cx="17" cy="17" r="2"/></svg>
        </div>
        ${
          safeLabel
            ? `<span style="margin-top:2px;padding:1px 6px;border-radius:4px;background:rgba(0,0,0,0.85);color:#FFFFFF;font-size:9px;font-family:monospace;white-space:nowrap;border:1px solid rgba(255,255,255,0.12);">${safeLabel}</span>`
            : ''
        }
      </div>
    `
  });
}

function buildDriverIcon(driverPoint: { online?: boolean; heading?: number }): L.DivIcon {
  const fill = driverPoint.online ? '#FFC107' : '#64748B';
  const heading = Number.isFinite(driverPoint.heading) ? driverPoint.heading : 0;
  const pulseRing = driverPoint.online
    ? `<span class="animate-ping" style="position:absolute;width:44px;height:44px;border-radius:9999px;background:rgba(16,185,129,0.22);"></span>`
    : '';
  return L.divIcon({
    className: 'riding-leaflet-icon',
    iconSize: [48, 48],
    iconAnchor: [24, 24],
    html: `
      <div style="position:relative;width:48px;height:48px;display:flex;align-items:center;justify-content:center;">
        ${pulseRing}
        <div style="position:relative;transform:rotate(${heading}deg);transition:transform 0.45s ease-out;filter:drop-shadow(0 2px 8px rgba(0,0,0,0.8));">
          <svg width="26" height="26" viewBox="0 0 24 24">
            <polygon points="12,2 21,20 12,15 3,20" fill="${fill}" stroke="#070B11" stroke-width="2" stroke-linejoin="round" />
          </svg>
        </div>
      </div>
    `
  });
}

export const RidingDarkMap: React.FC<RidingDarkMapProps> = ({
  center,
  zoom = 14,
  showZoomControl = false,
  fitPaddingBottom = 40,
  passengerPoint = null,
  driverPoint = null,
  originPoint = null,
  destinationPoint = null,
  routePoints = [],
  routeDashed = false,
  fleetMarkers = [],
  ridePolylines = [],
  searchingPins = [],
  autoFitPoints = [],
  className = 'w-full h-full'
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerGroupRef = useRef<L.LayerGroup | null>(null);
  const fleetMarkerEntriesRef = useRef<Map<string, AnimatedMarkerEntry>>(new Map());
  const driverMarkerEntryRef = useRef<AnimatedMarkerEntry | null>(null);
  const lastViewSignatureRef = useRef<string>('');

  const safeCenterLat = Number.isFinite(center[0]) ? center[0] : HUAMBO_DEFAULT_LAT;
  const safeCenterLng = Number.isFinite(center[1]) ? center[1] : HUAMBO_DEFAULT_LNG;

  // Initialize Leaflet map once
  useEffect(() => {
    const el = containerRef.current;
    if (!el || mapRef.current) return;

    const map = L.map(el, {
      center: [safeCenterLat, safeCenterLng],
      zoom,
      zoomControl: showZoomControl,
      attributionControl: true
    });

    L.tileLayer(OSM_TILE_URL, {
      subdomains: 'abc',
      maxZoom: 19,
      className: 'riding-osm-dark-tiles',
      attribution: '&copy; OpenStreetMap'
    }).addTo(map);

    const group = L.layerGroup().addTo(map);
    mapRef.current = map;
    layerGroupRef.current = group;

    const ro = new ResizeObserver(() => {
      map.invalidateSize({ animate: false });
    });
    ro.observe(el);

    return () => {
      ro.disconnect();
      for (const entry of fleetMarkerEntriesRef.current.values()) {
        if (entry.animFrameId !== null) cancelAnimationFrame(entry.animFrameId);
        entry.marker.remove();
      }
      fleetMarkerEntriesRef.current.clear();
      if (driverMarkerEntryRef.current) {
        if (driverMarkerEntryRef.current.animFrameId !== null) {
          cancelAnimationFrame(driverMarkerEntryRef.current.animFrameId);
        }
        driverMarkerEntryRef.current.marker.remove();
        driverMarkerEntryRef.current = null;
      }
      map.remove();
      mapRef.current = null;
      layerGroupRef.current = null;
      lastViewSignatureRef.current = '';
    };
  }, [showZoomControl]);

  // Render markers, routes & camera framing
  useEffect(() => {
    const map = mapRef.current;
    const group = layerGroupRef.current;
    if (!map || !group) return;

    group.clearLayers();

    // 1. Multi-ride polylines (Master Radar)
    for (const rp of ridePolylines) {
      const validPts = rp.points.filter(([lat, lng]) => Number.isFinite(lat) && Number.isFinite(lng));
      if (validPts.length < 2) continue;
      L.polyline(validPts, {
        color: rp.searching ? '#F59E0B' : '#10B981',
        weight: 3,
        opacity: 0.78,
        dashArray: rp.searching ? '6 6' : undefined
      }).addTo(group);
    }

    // 2. Primary route polyline (Passenger / Driver)
    const validRoute = routePoints.filter(([lat, lng]) => Number.isFinite(lat) && Number.isFinite(lng));
    if (validRoute.length >= 2) {
      L.polyline(validRoute, {
        color: '#10B981',
        weight: 9,
        opacity: 0.25,
        lineCap: 'round',
        lineJoin: 'round'
      }).addTo(group);

      L.polyline(validRoute, {
        color: '#10B981',
        weight: 4,
        opacity: 0.95,
        lineCap: 'round',
        lineJoin: 'round',
        dashArray: routeDashed ? '8 8' : undefined
      }).addTo(group);
    }

    // 3. Origin beacon
    if (originPoint && Number.isFinite(originPoint.lat) && Number.isFinite(originPoint.lng)) {
      const icon = L.divIcon({
        className: 'riding-leaflet-icon',
        iconSize: [18, 18],
        iconAnchor: [9, 9],
        html: `<div style="width:18px;height:18px;border-radius:9999px;background:#10B981;border:2.5px solid #FFFFFF;box-shadow:0 0 12px rgba(16,185,129,0.75);"></div>`
      });
      L.marker([originPoint.lat, originPoint.lng], { icon, interactive: false }).addTo(group);
    }

    // 4. Destination beacon
    if (destinationPoint && Number.isFinite(destinationPoint.lat) && Number.isFinite(destinationPoint.lng)) {
      const icon = L.divIcon({
        className: 'riding-leaflet-icon',
        iconSize: [20, 20],
        iconAnchor: [10, 10],
        html: `<div style="width:20px;height:20px;border-radius:9999px;background:#EF4444;border:2.5px solid #FFFFFF;box-shadow:0 0 14px rgba(239,68,68,0.8);"></div>`
      });
      L.marker([destinationPoint.lat, destinationPoint.lng], { icon, interactive: false }).addTo(group);
    }

    // 5. Passenger pulsing beacon
    if (passengerPoint && Number.isFinite(passengerPoint.lat) && Number.isFinite(passengerPoint.lng)) {
      const icon = L.divIcon({
        className: 'riding-leaflet-icon',
        iconSize: [32, 32],
        iconAnchor: [16, 16],
        html: `
          <div style="position:relative;width:32px;height:32px;display:flex;align-items:center;justify-content:center;">
            <span class="animate-ping" style="position:absolute;width:28px;height:28px;border-radius:9999px;background:rgba(16,185,129,0.35);"></span>
            <span style="position:relative;width:14px;height:14px;border-radius:9999px;background:#005A2B;border:2.5px solid #FFFFFF;box-shadow:0 0 12px rgba(16,185,129,0.9);"></span>
          </div>
        `
      });
      L.marker([passengerPoint.lat, passengerPoint.lng], { icon, interactive: false }).addTo(group);
    }

    // 6. Searching Ride Pins (Master Radar)
    for (const sp of searchingPins) {
      if (!Number.isFinite(sp.lat) || !Number.isFinite(sp.lng)) continue;
      const icon = L.divIcon({
        className: 'riding-leaflet-icon',
        iconSize: [26, 26],
        iconAnchor: [13, 13],
        html: `
          <div title="${escapeHtml(sp.title || '')}" style="position:relative;width:26px;height:26px;display:flex;align-items:center;justify-content:center;cursor:pointer;">
            <span class="animate-ping" style="position:absolute;width:26px;height:26px;border-radius:9999px;background:rgba(245,158,11,0.38);border:1px solid #FBBF24;"></span>
            <span style="position:relative;width:22px;height:22px;border-radius:9999px;background:#F59E0B;color:#0A0A0A;font-weight:900;font-size:11px;display:flex;align-items:center;justify-content:center;box-shadow:0 2px 10px rgba(0,0,0,0.6);">!</span>
          </div>
        `
      });
      const marker = L.marker([sp.lat, sp.lng], { icon }).addTo(group);
      if (sp.onClick) {
        marker.on('click', sp.onClick);
      }
    }

    // 7. Smoothly Interpolated Fleet Vehicle Markers
    const activeFleetIds = new Set<string>();
    for (const fm of fleetMarkers) {
      if (!Number.isFinite(fm.lat) || !Number.isFinite(fm.lng)) continue;
      activeFleetIds.add(fm.id);
      const stateSig = `${fm.state}|${Boolean(fm.compact)}|${fm.label || ''}`;
      const existing = fleetMarkerEntriesRef.current.get(fm.id);

      if (existing) {
        existing.onClick = fm.onClick;
        if (existing.stateSig !== stateSig) {
          existing.marker.setIcon(buildFleetIcon(fm));
          existing.stateSig = stateSig;
        }
        animateLeafletMarker(existing, fm.lat, fm.lng);
      } else {
        const marker = L.marker([fm.lat, fm.lng], {
          icon: buildFleetIcon(fm),
          interactive: Boolean(fm.onClick || !fm.compact)
        }).addTo(map);
        const entry: AnimatedMarkerEntry = {
          marker,
          currentLat: fm.lat,
          currentLng: fm.lng,
          targetLat: fm.lat,
          targetLng: fm.lng,
          stateSig,
          animFrameId: null,
          onClick: fm.onClick
        };
        marker.on('click', () => {
          entry.onClick?.();
        });
        fleetMarkerEntriesRef.current.set(fm.id, entry);
      }
    }

    for (const [id, entry] of fleetMarkerEntriesRef.current.entries()) {
      if (!activeFleetIds.has(id)) {
        if (entry.animFrameId !== null) cancelAnimationFrame(entry.animFrameId);
        entry.marker.remove();
        fleetMarkerEntriesRef.current.delete(id);
      }
    }

    // 8. Smoothly Interpolated Driver Navigation Beacon
    if (driverPoint && Number.isFinite(driverPoint.lat) && Number.isFinite(driverPoint.lng)) {
      const heading = Number.isFinite(driverPoint.heading) ? Math.round(driverPoint.heading || 0) : 0;
      const stateSig = `${Boolean(driverPoint.online)}|${heading}`;
      const existingDriver = driverMarkerEntryRef.current;

      if (existingDriver) {
        if (existingDriver.stateSig !== stateSig) {
          existingDriver.marker.setIcon(buildDriverIcon(driverPoint));
          existingDriver.stateSig = stateSig;
        }
        animateLeafletMarker(existingDriver, driverPoint.lat, driverPoint.lng);
      } else {
        const marker = L.marker([driverPoint.lat, driverPoint.lng], {
          icon: buildDriverIcon(driverPoint),
          interactive: false,
          zIndexOffset: 500
        }).addTo(map);
        driverMarkerEntryRef.current = {
          marker,
          currentLat: driverPoint.lat,
          currentLng: driverPoint.lng,
          targetLat: driverPoint.lat,
          targetLng: driverPoint.lng,
          stateSig,
          animFrameId: null
        };
      }
    } else if (driverMarkerEntryRef.current) {
      if (driverMarkerEntryRef.current.animFrameId !== null) {
        cancelAnimationFrame(driverMarkerEntryRef.current.animFrameId);
      }
      driverMarkerEntryRef.current.marker.remove();
      driverMarkerEntryRef.current = null;
    }

    // 9. Camera Framing
    const validFit = autoFitPoints.filter(([lat, lng]) => Number.isFinite(lat) && Number.isFinite(lng));
    if (validFit.length >= 2) {
      const bounds = L.latLngBounds(validFit);
      const sw = bounds.getSouthWest();
      const ne = bounds.getNorthEast();
      const sig = `fit:${sw.lat.toFixed(3)},${sw.lng.toFixed(3)}|${ne.lat.toFixed(3)},${ne.lng.toFixed(3)}|${fitPaddingBottom}`;
      if (sig !== lastViewSignatureRef.current) {
        lastViewSignatureRef.current = sig;
        map.fitBounds(bounds, {
          paddingTopLeft: [36, 72],
          paddingBottomRight: [36, Math.max(40, fitPaddingBottom)],
          maxZoom: 16,
          animate: true
        });
      }
    } else {
      const targetLat = validFit[0]?.[0] ?? safeCenterLat;
      const targetLng = validFit[0]?.[1] ?? safeCenterLng;
      const sig = `center:${targetLat.toFixed(4)},${targetLng.toFixed(4)},${zoom}`;
      if (sig !== lastViewSignatureRef.current) {
        lastViewSignatureRef.current = sig;
        map.setView([targetLat, targetLng], zoom, { animate: true });
      }
    }
  }, [
    safeCenterLat,
    safeCenterLng,
    zoom,
    fitPaddingBottom,
    passengerPoint,
    driverPoint,
    originPoint,
    destinationPoint,
    routePoints,
    routeDashed,
    fleetMarkers,
    ridePolylines,
    searchingPins,
    autoFitPoints
  ]);

  return <div ref={containerRef} className={className} />;
};
