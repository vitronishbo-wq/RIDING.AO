/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Unit Tests for src/shared/geoRadar.ts:
 * - Geohash6 encoding/decoding & 9-cell border neighborhood
 * - Coordinate validation & boundary wrapping
 * - Exact Haversine distance & radius filtering
 * - 120s TTL presence validation
 * - Mutually exclusive GPS throttling state machine & before/after Firestore write counts
 */

import assert from 'node:assert/strict';
import {
  DRIVER_PRESENCE_TTL_MS,
  DriverGpsSyncSnapshot,
  decodeGeohashBounds,
  encodeGeohash6,
  evaluateDriverGpsSync,
  filterDriversWithinRadius,
  getGeohash9Cells,
  getGeohashAdjacent,
  haversineDistanceKm,
  haversineDistanceMeters,
  isDriverPresentWithinTtl,
  isValidCoordinate,
  isWithin9CellGeohash6,
  resolveGpsTrackingMode
} from '../shared/geoRadar.js';
import {
  buildNativeContactLinks,
  formatAngolaE164,
  isValidAngolaPhone,
  normalizeAngolaPhone
} from '../utils/angolaPhone.js';

function testGeohash6AndBoundaries() {
  // 1. Coordinate validation
  assert.equal(isValidCoordinate(-12.7761, 15.7392), true);
  assert.equal(isValidCoordinate(90, 180), true);
  assert.equal(isValidCoordinate(-90, -180), true);
  assert.equal(isValidCoordinate(90.0001, 0), false);
  assert.equal(isValidCoordinate(0, -180.0001), false);
  assert.equal(isValidCoordinate(Number.NaN, 15.7), false);
  assert.throws(() => encodeGeohash6(95, 15), RangeError);

  // 2. Encode & decode consistency in Huambo
  const gh = encodeGeohash6(-12.7761, 15.7392);
  assert.equal(gh.length, 6);
  const bounds = decodeGeohashBounds(gh);
  assert.ok(-12.7761 >= bounds.minLat && -12.7761 <= bounds.maxLat);
  assert.ok(15.7392 >= bounds.minLng && 15.7392 <= bounds.maxLng);

  // 3. 9-cell neighborhood resolves cell border crossings (points < 30m apart across cell edge)
  const borderNorthLat = bounds.maxLat - 0.00005;
  const justAcrossNorthLat = bounds.maxLat + 0.00005;
  const ghA = encodeGeohash6(borderNorthLat, bounds.centerLng);
  const ghB = encodeGeohash6(justAcrossNorthLat, bounds.centerLng);
  assert.notEqual(ghA, ghB, 'Points on opposite sides of cell edge must have different geohash6');

  const cells9 = getGeohash9Cells(borderNorthLat, bounds.centerLng);
  assert.equal(cells9.length, 9);
  assert.equal(cells9.includes(ghB), true, '9-cell lookup must include adjacent north border cell');
  assert.equal(
    isWithin9CellGeohash6(borderNorthLat, bounds.centerLng, justAcrossNorthLat, bounds.centerLng),
    true
  );

  // 4. Equator / Prime Meridian / Antimeridian wrapping boundaries
  const eqCells = getGeohash9Cells(0, 0);
  assert.equal(eqCells.length, 9);
  const antimeridianWest = getGeohashAdjacent(encodeGeohash6(0, 179.999), 'e');
  assert.equal(antimeridianWest.length, 6);
  const antimeridianCells = getGeohash9Cells(0, 179.999);
  assert.equal(antimeridianCells.length, 9);
}

function testHaversineDistances() {
  // Identical coordinates = 0m
  assert.equal(haversineDistanceMeters(-12.7782325, 15.7351927, -12.7782325, 15.7351927), 0);

  // Cidade Alta -> Aeroporto Albano Machado (~4.0 - 4.1 km)
  const distKm = haversineDistanceKm(-12.7782325, 15.7351927, -12.8074989, 15.7573422);
  assert.ok(distKm > 3.8 && distKm < 4.3, `Expected ~4.0 km, got ${distKm}`);

  // Invalid coordinates rejected
  assert.throws(() => haversineDistanceMeters(Number.NaN, 15, -12, 15), RangeError);
  assert.throws(() => haversineDistanceMeters(-91, 15, -12, 15), RangeError);
}

function testPresenceTtlAndRadiusFilter() {
  const now = 1_700_000_000_000;

  assert.equal(
    isDriverPresentWithinTtl({ isOnline: true, updatedAt: now - (DRIVER_PRESENCE_TTL_MS - 1000) }, now),
    true
  );
  assert.equal(
    isDriverPresentWithinTtl({ status: 'online', updatedAt: new Date(now - 60_000).toISOString() }, now),
    true
  );
  assert.equal(
    isDriverPresentWithinTtl({ isOnline: true, updatedAt: now - (DRIVER_PRESENCE_TTL_MS + 1000) }, now),
    false,
    'Driver older than 120s TTL must be ineligible'
  );
  assert.equal(
    isDriverPresentWithinTtl({ isOnline: false, updatedAt: now }, now),
    false
  );
  assert.equal(
    isDriverPresentWithinTtl({ isOnline: true, accountStatus: 'suspended', updatedAt: now }, now),
    false
  );

  // 9-cell + Haversine radius filter
  const originLat = -12.7782325;
  const originLng = 15.7351927;
  const bounds = decodeGeohashBounds(encodeGeohash6(originLat, originLng));
  const nearbyCrossBorderLat = bounds.maxLat + 0.00005;

  const filtered = filterDriversWithinRadius(
    originLat,
    originLng,
    800,
    [
      { id: 'd_near_border', lat: nearbyCrossBorderLat, lng: originLng, isOnline: true, updatedAt: now - 10_000 },
      { id: 'd_stale', lat: originLat + 0.001, lng: originLng, isOnline: true, updatedAt: now - 130_000 },
      { id: 'd_far', lat: -12.8443928, lng: 15.76378, isOnline: true, updatedAt: now - 5_000 }
    ],
    { now, use9CellFilter: true }
  );

  assert.equal(filtered.length, 1);
  assert.equal(filtered[0].id, 'd_near_border');
}

function testMutuallyExclusiveGpsStateMachine() {
  // Mode exclusivity & stationary precedence over 15s
  assert.equal(
    resolveGpsTrackingMode({ isOnline: false, inActiveTrip: false, speedKmH: 40, distanceFromLastSyncMeters: 100 }),
    'OFFLINE'
  );
  assert.equal(
    resolveGpsTrackingMode({ isOnline: true, inActiveTrip: true, speedKmH: 0, distanceFromLastSyncMeters: 0 }),
    'ACTIVE_RIDE'
  );
  assert.equal(
    resolveGpsTrackingMode({ isOnline: true, inActiveTrip: false, speedKmH: 0.5, distanceFromLastSyncMeters: 5 }),
    'ONLINE_STATIONARY'
  );
  assert.equal(
    resolveGpsTrackingMode({ isOnline: true, inActiveTrip: false, speedKmH: 25, distanceFromLastSyncMeters: 10 }),
    'ONLINE_MOVING'
  );

  // Stationary simulation (10 min = 600s, watchPosition firing every 3s -> old: 200 writes, new: 10 writes)
  const baseLat = -12.7782325;
  const baseLng = 15.7351927;
  let lastSync: DriverGpsSyncSnapshot | null = null;
  let oldWritesStationary = 0;
  let newWritesStationary = 0;
  let oldLastTs = 0;
  const t0 = 1_700_000_000_000;

  for (let sec = 0; sec < 600; sec += 3) {
    const now = t0 + sec * 1000;
    if (sec === 0 || now - oldLastTs >= 3000) {
      oldWritesStationary++;
      oldLastTs = now;
    }
    const ev = evaluateDriverGpsSync(lastSync, {
      isOnline: true,
      inActiveTrip: false,
      lat: baseLat,
      lng: baseLng,
      speedKmH: 0,
      now
    });
    if (ev.shouldWrite) {
      newWritesStationary++;
      lastSync = { lat: baseLat, lng: baseLng, timestamp: now };
    }
  }
  assert.equal(oldWritesStationary, 200);
  assert.equal(newWritesStationary, 10);

  // Moving online outside ride (180s, ~18 km/h = 5 m/s, sampling every 3s -> old 3s = 60 writes, new = 15 writes by 50m/15s)
  lastSync = null;
  let oldWritesMoving = 0;
  let newWritesMoving = 0;
  oldLastTs = 0;
  for (let sec = 0; sec < 180; sec += 3) {
    const now = t0 + sec * 1000;
    const lat = baseLat + (sec * 5) / 111_320;
    if (sec === 0 || now - oldLastTs >= 3000) {
      oldWritesMoving++;
      oldLastTs = now;
    }
    const ev = evaluateDriverGpsSync(lastSync, {
      isOnline: true,
      inActiveTrip: false,
      lat,
      lng: baseLng,
      speedKmH: 18,
      now
    });
    if (ev.shouldWrite) {
      newWritesMoving++;
      lastSync = { lat, lng: baseLng, timestamp: now };
    }
  }
  assert.equal(oldWritesMoving, 60);
  assert.ok(newWritesMoving >= 12 && newWritesMoving <= 18, `Expected ~15 moving writes, got ${newWritesMoving}`);

  // Active ride (60s, ~36 km/h = 10 m/s, sampling every 1s -> old 3s = 20 writes, new = 30 writes by 20m/5s or 12 if slow)
  // At 10.8 km/h (3 m/s) over 60s -> every 5s triggers before 20m -> old 3s = 20 writes, new 5s = 12 writes
  lastSync = null;
  let oldWritesRide = 0;
  let newWritesRide = 0;
  oldLastTs = 0;
  for (let sec = 0; sec < 60; sec += 1) {
    const now = t0 + sec * 1000;
    const lat = baseLat + (sec * 3) / 111_320;
    if (sec === 0 || now - oldLastTs >= 3000) {
      oldWritesRide++;
      oldLastTs = now;
    }
    const ev = evaluateDriverGpsSync(lastSync, {
      isOnline: true,
      inActiveTrip: true,
      lat,
      lng: baseLng,
      speedKmH: 10.8,
      now
    });
    if (ev.shouldWrite) {
      newWritesRide++;
      lastSync = { lat, lng: baseLng, timestamp: now };
    }
  }
  assert.equal(oldWritesRide, 20);
  assert.equal(newWritesRide, 12);

  // Offline produces 0 writes
  const offlineEval = evaluateDriverGpsSync(lastSync, {
    isOnline: false,
    inActiveTrip: false,
    lat: baseLat,
    lng: baseLng,
    speedKmH: 30,
    now: t0 + 999_000
  });
  assert.equal(offlineEval.mode, 'OFFLINE');
  assert.equal(offlineEval.shouldWrite, false);

  console.log(
    `[geoRadarUnitTests] PASSOU | Escritas antes/depois -> Parado(10m): ${oldWritesStationary}->${newWritesStationary} | Movimento(3m): ${oldWritesMoving}->${newWritesMoving} | Corrida(1m): ${oldWritesRide}->${newWritesRide}`
  );
}

function testAngolaPhoneAndTrustThreshold() {
  // Angola phone normalization (2449XXXXXXXX)
  assert.equal(normalizeAngolaPhone('923456789'), '244923456789');
  assert.equal(normalizeAngolaPhone('+244 923 456 789'), '244923456789');
  assert.equal(normalizeAngolaPhone('00244 912 000 111'), '244912000111');
  assert.equal(formatAngolaE164('923 456 789'), '+244923456789');
  assert.equal(isValidAngolaPhone('923456789'), true);
  assert.equal(isValidAngolaPhone('823456789'), false);
  assert.equal(isValidAngolaPhone('92345678'), false);
  assert.equal(normalizeAngolaPhone(''), null);

  const links = buildNativeContactLinks('923 456 789', 'Olá RIDING');
  assert.ok(links !== null);
  assert.equal(links.digits244, '244923456789');
  assert.equal(links.e164, '+244923456789');
  assert.equal(links.telHref, 'tel:+244923456789');
  assert.ok(links.whatsappHref.startsWith('https://wa.me/244923456789?text='));
  assert.equal(buildNativeContactLinks('12345'), null);

  // Passenger Trust ("Habitual"): >= 5 completed rides in same originGeohash6
  const ghHuambo = encodeGeohash6(-12.7761, 15.7392, 6);
  const ghLuanda = encodeGeohash6(-8.8383, 13.2344, 6);
  const geohashCounts: Record<string, number> = { [ghHuambo]: 4, [ghLuanda]: 1 };
  assert.equal((geohashCounts[ghHuambo] || 0) >= 5, false);
  geohashCounts[ghHuambo] += 1;
  assert.equal((geohashCounts[ghHuambo] || 0) >= 5, true);
  assert.equal((geohashCounts[ghLuanda] || 0) >= 5, false);
}

testGeohash6AndBoundaries();
testHaversineDistances();
testPresenceTtlAndRadiusFilter();
testMutuallyExclusiveGpsStateMachine();
testAngolaPhoneAndTrustThreshold();
