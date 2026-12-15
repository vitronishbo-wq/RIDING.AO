/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * RIDING.ao — Deterministic Geographic Radar, 120s TTL Presence & GPS State Machine
 *
 * - Pure Geohash6 encoding/decoding + 8-neighbor (9-cell) boundary resolution
 * - Exact Haversine distance filtering (meters / km)
 * - 120s TTL presence validation (zero reliance on `beforeunload`)
 * - Mutually exclusive GPS write throttling state machine (no concurrent timers)
 */

const BASE32 = '0123456789bcdefghjkmnpqrstuvwxyz';
const EARTH_RADIUS_M = 6_371_000;

export const DRIVER_PRESENCE_TTL_MS = 120_000;

export const GPS_TRACKING_THRESHOLDS = {
  ACTIVE_RIDE_INTERVAL_MS: 5_000,
  ACTIVE_RIDE_DISTANCE_M: 20,
  MOVING_INTERVAL_MS: 15_000,
  MOVING_DISTANCE_M: 50,
  STATIONARY_HEARTBEAT_MS: 60_000,
  MOVING_SPEED_THRESHOLD_KMH: 1.5
} as const;

export type GpsTrackingMode =
  | 'OFFLINE'
  | 'ONLINE_STATIONARY'
  | 'ONLINE_MOVING'
  | 'ACTIVE_RIDE';

export interface DriverGpsSyncSnapshot {
  lat: number;
  lng: number;
  timestamp: number;
}

export interface GpsSyncEvaluation {
  mode: GpsTrackingMode;
  shouldWrite: boolean;
  nextHeartbeatMs: number;
  distanceMeters: number;
  elapsedMs: number;
}

export interface PresenceCapableDriver {
  lat: number;
  lng: number;
  geohash?: string;
  isOnline?: boolean;
  status?: string;
  accountStatus?: string;
  updatedAt?: string | number | { toMillis?: () => number } | null;
  lastGpsUpdate?: number;
}

const NEIGHBORS: Record<'n' | 's' | 'e' | 'w', { even: string; odd: string }> = {
  n: {
    even: 'p0r21436x8zb9dcf5h7kjnmqesgutwvy',
    odd: 'bc01fg45238967deuvhjyznpkmstqrwx'
  },
  s: {
    even: '14365h7k9dcfesgujnmqp0r2twvyx8zb',
    odd: '238967debc01fg45kmstqrwxuvhjyznp'
  },
  e: {
    even: 'bc01fg45238967deuvhjyznpkmstqrwx',
    odd: 'p0r21436x8zb9dcf5h7kjnmqesgutwvy'
  },
  w: {
    even: '238967debc01fg45kmstqrwxuvhjyznp',
    odd: '14365h7k9dcfesgujnmqp0r2twvyx8zb'
  }
};

const BORDERS: Record<'n' | 's' | 'e' | 'w', { even: string; odd: string }> = {
  n: { even: 'prxz', odd: 'bcfguvyz' },
  s: { even: '028b', odd: '0145hjnp' },
  e: { even: 'bcfguvyz', odd: 'prxz' },
  w: { even: '0145hjnp', odd: '028b' }
};

export function isValidCoordinate(lat: number, lng: number): boolean {
  return (
    typeof lat === 'number' &&
    typeof lng === 'number' &&
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    lat >= -90 &&
    lat <= 90 &&
    lng >= -180 &&
    lng <= 180
  );
}

export function encodeGeohash6(lat: number, lng: number, precision: number = 6): string {
  if (!isValidCoordinate(lat, lng)) {
    throw new RangeError(`Coordenadas inválidas para Geohash: (${lat}, ${lng})`);
  }
  const clampedPrecision = Math.max(1, Math.min(12, Math.floor(precision)));
  let latMin = -90;
  let latMax = 90;
  let lonMin = -180;
  let lonMax = 180;
  let geohash = '';
  let isEven = true;
  let bit = 0;
  let ch = 0;

  while (geohash.length < clampedPrecision) {
    if (isEven) {
      const mid = (lonMin + lonMax) / 2;
      if (lng >= mid) {
        ch |= 1 << (4 - bit);
        lonMin = mid;
      } else {
        lonMax = mid;
      }
    } else {
      const mid = (latMin + latMax) / 2;
      if (lat >= mid) {
        ch |= 1 << (4 - bit);
        latMin = mid;
      } else {
        latMax = mid;
      }
    }

    isEven = !isEven;
    if (bit < 4) {
      bit++;
    } else {
      geohash += BASE32[ch];
      bit = 0;
      ch = 0;
    }
  }

  return geohash;
}

export function decodeGeohashBounds(geohash: string): {
  minLat: number;
  maxLat: number;
  minLng: number;
  maxLng: number;
  centerLat: number;
  centerLng: number;
} {
  const clean = (geohash || '').trim().toLowerCase();
  if (!clean) {
    throw new RangeError('Geohash vazio');
  }

  let latMin = -90;
  let latMax = 90;
  let lonMin = -180;
  let lonMax = 180;
  let isEven = true;

  for (let i = 0; i < clean.length; i++) {
    const idx = BASE32.indexOf(clean[i]);
    if (idx === -1) {
      throw new RangeError(`Caractere inválido no Geohash: ${clean[i]}`);
    }
    for (let bit = 4; bit >= 0; bit--) {
      const mask = 1 << bit;
      if (isEven) {
        const mid = (lonMin + lonMax) / 2;
        if ((idx & mask) !== 0) {
          lonMin = mid;
        } else {
          lonMax = mid;
        }
      } else {
        const mid = (latMin + latMax) / 2;
        if ((idx & mask) !== 0) {
          latMin = mid;
        } else {
          latMax = mid;
        }
      }
      isEven = !isEven;
    }
  }

  return {
    minLat: latMin,
    maxLat: latMax,
    minLng: lonMin,
    maxLng: lonMax,
    centerLat: (latMin + latMax) / 2,
    centerLng: (lonMin + lonMax) / 2
  };
}

export function getGeohashAdjacent(geohash: string, direction: 'n' | 's' | 'e' | 'w'): string {
  const clean = geohash.toLowerCase();
  if (!clean) {
    throw new RangeError('Geohash vazio para cálculo de vizinho');
  }

  const lastChar = clean.charAt(clean.length - 1);
  let parent = clean.slice(0, -1);
  const parity: 'even' | 'odd' = clean.length % 2 === 0 ? 'even' : 'odd';

  if (BORDERS[direction][parity].includes(lastChar) && parent.length > 0) {
    parent = getGeohashAdjacent(parent, direction);
  }

  const neighborIdx = NEIGHBORS[direction][parity].indexOf(lastChar);
  if (neighborIdx === -1) {
    throw new RangeError(`Geohash inválido: ${geohash}`);
  }

  return `${parent}${BASE32[neighborIdx]}`;
}

export function getGeohash9Cells(lat: number, lng: number, precision: number = 6): string[] {
  const center = encodeGeohash6(lat, lng, precision);
  const n = getGeohashAdjacent(center, 'n');
  const s = getGeohashAdjacent(center, 's');
  const e = getGeohashAdjacent(center, 'e');
  const w = getGeohashAdjacent(center, 'w');
  const ne = getGeohashAdjacent(n, 'e');
  const nw = getGeohashAdjacent(n, 'w');
  const se = getGeohashAdjacent(s, 'e');
  const sw = getGeohashAdjacent(s, 'w');

  return Array.from(new Set([center, n, ne, e, se, s, sw, w, nw]));
}

export function haversineDistanceMeters(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  if (!isValidCoordinate(lat1, lng1) || !isValidCoordinate(lat2, lng2)) {
    throw new RangeError('Coordenadas inválidas para cálculo Haversine');
  }
  if (lat1 === lat2 && lng1 === lng2) {
    return 0;
  }

  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLng = ((lng2 - lng1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(Math.max(0, 1 - a)));
  return EARTH_RADIUS_M * c;
}

export function haversineDistanceKm(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  return Number((haversineDistanceMeters(lat1, lng1, lat2, lng2) / 1000).toFixed(3));
}

export function parsePresenceTimestampMs(
  updatedAt?: string | number | { toMillis?: () => number } | null
): number | null {
  if (typeof updatedAt === 'number') {
    return Number.isFinite(updatedAt) && updatedAt > 0 ? updatedAt : null;
  }
  if (typeof updatedAt === 'string') {
    const trimmed = updatedAt.trim();
    if (!trimmed) return null;
    const parsed = Date.parse(trimmed);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
  }
  if (updatedAt && typeof updatedAt === 'object' && typeof updatedAt.toMillis === 'function') {
    const ms = updatedAt.toMillis();
    return Number.isFinite(ms) && ms > 0 ? ms : null;
  }
  return null;
}

export function isDriverPresentWithinTtl(
  driver: Pick<PresenceCapableDriver, 'isOnline' | 'status' | 'accountStatus' | 'updatedAt' | 'lastGpsUpdate'>,
  now: number = Date.now(),
  ttlMs: number = DRIVER_PRESENCE_TTL_MS
): boolean {
  if (driver.accountStatus === 'suspended' || driver.accountStatus === 'blocked') {
    return false;
  }

  const onlineFlag =
    typeof driver.isOnline === 'boolean'
      ? driver.isOnline
      : String(driver.status || '').toLowerCase() === 'online';

  if (!onlineFlag) {
    return false;
  }

  const ts =
    parsePresenceTimestampMs(driver.updatedAt) ??
    parsePresenceTimestampMs(driver.lastGpsUpdate);

  if (ts === null) {
    return false;
  }

  const ageMs = now - ts;
  return ageMs <= ttlMs && ageMs >= -30_000;
}

export function isWithin9CellGeohash6(
  originLat: number,
  originLng: number,
  targetLat: number,
  targetLng: number,
  targetGeohash?: string
): boolean {
  if (!isValidCoordinate(originLat, originLng) || !isValidCoordinate(targetLat, targetLng)) {
    return false;
  }
  const cells = new Set(getGeohash9Cells(originLat, originLng, 6));
  const candidate =
    typeof targetGeohash === 'string' && targetGeohash.trim().length >= 6
      ? targetGeohash.trim().toLowerCase().slice(0, 6)
      : encodeGeohash6(targetLat, targetLng, 6);
  return cells.has(candidate);
}

export function filterDriversWithinRadius<T extends PresenceCapableDriver>(
  originLat: number,
  originLng: number,
  radiusMeters: number,
  drivers: readonly T[],
  options: {
    now?: number;
    ttlMs?: number;
    requirePresenceTtl?: boolean;
    use9CellFilter?: boolean;
  } = {}
): Array<T & { distanceMeters: number; geohash6: string }> {
  if (!isValidCoordinate(originLat, originLng) || !Number.isFinite(radiusMeters) || radiusMeters < 0) {
    return [];
  }

  const now = options.now ?? Date.now();
  const ttlMs = options.ttlMs ?? DRIVER_PRESENCE_TTL_MS;
  const requirePresenceTtl = options.requirePresenceTtl !== false;
  const cells9 = options.use9CellFilter ? new Set(getGeohash9Cells(originLat, originLng, 6)) : null;

  const matched: Array<T & { distanceMeters: number; geohash6: string }> = [];

  for (const driver of drivers) {
    if (!isValidCoordinate(driver.lat, driver.lng)) continue;
    if (requirePresenceTtl && !isDriverPresentWithinTtl(driver, now, ttlMs)) continue;

    const geohash6 =
      typeof driver.geohash === 'string' && driver.geohash.trim().length >= 6
        ? driver.geohash.trim().toLowerCase().slice(0, 6)
        : encodeGeohash6(driver.lat, driver.lng, 6);

    if (cells9 && !cells9.has(geohash6)) {
      continue;
    }

    const distanceMeters = haversineDistanceMeters(originLat, originLng, driver.lat, driver.lng);
    if (distanceMeters <= radiusMeters) {
      matched.push({
        ...driver,
        distanceMeters,
        geohash6
      });
    }
  }

  matched.sort((a, b) => a.distanceMeters - b.distanceMeters);
  return matched;
}

export function resolveGpsTrackingMode(params: {
  isOnline: boolean;
  inActiveTrip: boolean;
  speedKmH: number;
  distanceFromLastSyncMeters: number;
}): GpsTrackingMode {
  if (!params.isOnline && !params.inActiveTrip) {
    return 'OFFLINE';
  }
  if (params.inActiveTrip) {
    return 'ACTIVE_RIDE';
  }
  const safeSpeed = Number.isFinite(params.speedKmH) && params.speedKmH >= 0 ? params.speedKmH : 0;
  const safeDistance =
    Number.isFinite(params.distanceFromLastSyncMeters) && params.distanceFromLastSyncMeters >= 0
      ? params.distanceFromLastSyncMeters
      : 0;

  // Stationary rule (60s heartbeat) strictly prevails over moving rule (15s) when speed <= 1.5 km/h and displacement < 50m
  if (
    safeSpeed <= GPS_TRACKING_THRESHOLDS.MOVING_SPEED_THRESHOLD_KMH &&
    safeDistance < GPS_TRACKING_THRESHOLDS.MOVING_DISTANCE_M
  ) {
    return 'ONLINE_STATIONARY';
  }
  return 'ONLINE_MOVING';
}

export function evaluateDriverGpsSync(
  lastSync: DriverGpsSyncSnapshot | null,
  current: {
    isOnline: boolean;
    inActiveTrip: boolean;
    lat: number;
    lng: number;
    speedKmH: number;
    now?: number;
  }
): GpsSyncEvaluation {
  if (!current.isOnline && !current.inActiveTrip) {
    return {
      mode: 'OFFLINE',
      shouldWrite: false,
      nextHeartbeatMs: 0,
      distanceMeters: 0,
      elapsedMs: 0
    };
  }

  if (!isValidCoordinate(current.lat, current.lng)) {
    return {
      mode: current.inActiveTrip ? 'ACTIVE_RIDE' : 'ONLINE_STATIONARY',
      shouldWrite: false,
      nextHeartbeatMs: current.inActiveTrip
        ? GPS_TRACKING_THRESHOLDS.ACTIVE_RIDE_INTERVAL_MS
        : GPS_TRACKING_THRESHOLDS.STATIONARY_HEARTBEAT_MS,
      distanceMeters: 0,
      elapsedMs: 0
    };
  }

  const now = current.now ?? Date.now();
  const distanceMeters = lastSync
    ? haversineDistanceMeters(lastSync.lat, lastSync.lng, current.lat, current.lng)
    : 0;
  const elapsedMs = lastSync ? Math.max(0, now - lastSync.timestamp) : 0;

  const mode = resolveGpsTrackingMode({
    isOnline: current.isOnline,
    inActiveTrip: current.inActiveTrip,
    speedKmH: current.speedKmH,
    distanceFromLastSyncMeters: distanceMeters
  });

  if (!lastSync) {
    const nextHeartbeatMs =
      mode === 'ACTIVE_RIDE'
        ? GPS_TRACKING_THRESHOLDS.ACTIVE_RIDE_INTERVAL_MS
        : mode === 'ONLINE_MOVING'
        ? GPS_TRACKING_THRESHOLDS.MOVING_INTERVAL_MS
        : GPS_TRACKING_THRESHOLDS.STATIONARY_HEARTBEAT_MS;

    return {
      mode,
      shouldWrite: true,
      nextHeartbeatMs,
      distanceMeters: 0,
      elapsedMs: 0
    };
  }

  if (mode === 'ACTIVE_RIDE') {
    const shouldWrite =
      elapsedMs >= GPS_TRACKING_THRESHOLDS.ACTIVE_RIDE_INTERVAL_MS ||
      distanceMeters >= GPS_TRACKING_THRESHOLDS.ACTIVE_RIDE_DISTANCE_M;
    return {
      mode,
      shouldWrite,
      nextHeartbeatMs: GPS_TRACKING_THRESHOLDS.ACTIVE_RIDE_INTERVAL_MS,
      distanceMeters,
      elapsedMs
    };
  }

  if (mode === 'ONLINE_MOVING') {
    const shouldWrite =
      elapsedMs >= GPS_TRACKING_THRESHOLDS.MOVING_INTERVAL_MS ||
      distanceMeters >= GPS_TRACKING_THRESHOLDS.MOVING_DISTANCE_M;
    return {
      mode,
      shouldWrite,
      nextHeartbeatMs: GPS_TRACKING_THRESHOLDS.MOVING_INTERVAL_MS,
      distanceMeters,
      elapsedMs
    };
  }

  // ONLINE_STATIONARY: heartbeat strictly every 60s
  const shouldWrite = elapsedMs >= GPS_TRACKING_THRESHOLDS.STATIONARY_HEARTBEAT_MS;
  return {
    mode: 'ONLINE_STATIONARY',
    shouldWrite,
    nextHeartbeatMs: GPS_TRACKING_THRESHOLDS.STATIONARY_HEARTBEAT_MS,
    distanceMeters,
    elapsedMs
  };
}
