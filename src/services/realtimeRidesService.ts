/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * RIDING.ao — Real-Time Bidirectional Firestore Ride Dispatch Service
 * Unifies Passenger & Driver Cockpit onto the single `rides` Cloud Firestore collection.
 */

import {
  collection,
  doc,
  limit,
  onSnapshot,
  query,
  runTransaction,
  setDoc,
  updateDoc,
  where
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';
import { HUAMBO_DEFAULT_LAT, HUAMBO_DEFAULT_LNG } from '../utils/geohashUtils';

export type FirestoreRideStatus =
  | 'searching'
  | 'accepted'
  | 'arrived'
  | 'in_progress'
  | 'completed'
  | 'cancelled';

export interface FirestoreRideDocument {
  id: string;
  passengerId: string;
  passengerName: string;
  passengerPhone?: string;
  originName: string;
  destinationName: string;
  originLat: number;
  originLng: number;
  destinationLat: number;
  destinationLng: number;
  estimatedPriceAOA: number;
  distanceKm?: number;
  durationMins?: number;
  paymentMethod?: string;
  paymentTier?: string;
  isDestinoVivo?: boolean;
  status: FirestoreRideStatus;
  createdAt: string;
  updatedAt?: string;
  driverId?: string;
  driverName?: string;
  driverPhone?: string;
  driverVehicleModel?: string;
  driverPlate?: string;
  driverVerified?: boolean;
  driverVoiceUrl?: string;
  driverLat?: number;
  driverLng?: number;
  acceptedAt?: string;
  arrivedAt?: string;
  startedAt?: string;
  completedAt?: string;
  cancellationReason?: string;
}

function stripUndefinedFields<T extends Record<string, unknown>>(obj: T): Record<string, unknown> {
  const cleaned: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(obj)) {
    if (value !== undefined) {
      cleaned[key] = value;
    }
  }
  return cleaned;
}

function mapSnapshotToRideDoc(id: string, data: Record<string, any>): FirestoreRideDocument {
  return {
    id,
    passengerId: String(data.passengerId || ''),
    passengerName: String(data.passengerName || 'Passageiro RIDING'),
    passengerPhone: typeof data.passengerPhone === 'string' ? data.passengerPhone : '+244 923 100 200',
    originName: String(data.originName || 'Huambo'),
    destinationName: String(data.destinationName || 'Destino'),
    originLat: typeof data.originLat === 'number' ? data.originLat : HUAMBO_DEFAULT_LAT,
    originLng: typeof data.originLng === 'number' ? data.originLng : HUAMBO_DEFAULT_LNG,
    destinationLat: typeof data.destinationLat === 'number' ? data.destinationLat : HUAMBO_DEFAULT_LAT,
    destinationLng: typeof data.destinationLng === 'number' ? data.destinationLng : HUAMBO_DEFAULT_LNG,
    estimatedPriceAOA: typeof data.estimatedPriceAOA === 'number' ? data.estimatedPriceAOA : 500,
    distanceKm: typeof data.distanceKm === 'number' ? data.distanceKm : 2.5,
    durationMins: typeof data.durationMins === 'number' ? data.durationMins : 10,
    paymentMethod: typeof data.paymentMethod === 'string' ? data.paymentMethod : 'CASH',
    paymentTier: typeof data.paymentTier === 'string' ? data.paymentTier : 'TIER_3_MANUAL',
    isDestinoVivo: Boolean(data.isDestinoVivo),
    status: (data.status as FirestoreRideStatus) || 'searching',
    createdAt: String(data.createdAt || new Date().toISOString()),
    updatedAt: typeof data.updatedAt === 'string' ? data.updatedAt : undefined,
    driverId: typeof data.driverId === 'string' ? data.driverId : undefined,
    driverName: typeof data.driverName === 'string' ? data.driverName : undefined,
    driverPhone: typeof data.driverPhone === 'string' ? data.driverPhone : undefined,
    driverVehicleModel: typeof data.driverVehicleModel === 'string' ? data.driverVehicleModel : undefined,
    driverPlate: typeof data.driverPlate === 'string' ? data.driverPlate : undefined,
    driverVerified: typeof data.driverVerified === 'boolean' ? data.driverVerified : false,
    driverVoiceUrl: typeof data.driverVoiceUrl === 'string' ? data.driverVoiceUrl : undefined,
    driverLat: typeof data.driverLat === 'number' ? data.driverLat : undefined,
    driverLng: typeof data.driverLng === 'number' ? data.driverLng : undefined,
    acceptedAt: typeof data.acceptedAt === 'string' ? data.acceptedAt : undefined,
    arrivedAt: typeof data.arrivedAt === 'string' ? data.arrivedAt : undefined,
    startedAt: typeof data.startedAt === 'string' ? data.startedAt : undefined,
    completedAt: typeof data.completedAt === 'string' ? data.completedAt : undefined,
    cancellationReason: typeof data.cancellationReason === 'string' ? data.cancellationReason : undefined
  };
}

/**
 * 1. PASSENGER: Persist new ride request to `rides/{rideId}` with status: 'searching'
 */
export async function createRealtimeRideRequest(ride: FirestoreRideDocument): Promise<void> {
  const payload = stripUndefinedFields({
    id: ride.id,
    passengerId: ride.passengerId,
    passengerName: ride.passengerName,
    passengerPhone: ride.passengerPhone || '+244 923 100 200',
    originName: ride.originName,
    destinationName: ride.destinationName,
    originLat: ride.originLat,
    originLng: ride.originLng,
    destinationLat: ride.destinationLat,
    destinationLng: ride.destinationLng,
    estimatedPriceAOA: Math.max(500, Math.round(ride.estimatedPriceAOA)),
    distanceKm: ride.distanceKm ?? 2.5,
    durationMins: ride.durationMins ?? 10,
    paymentMethod: ride.paymentMethod || 'CASH',
    paymentTier: ride.paymentTier || 'TIER_3_MANUAL',
    isDestinoVivo: Boolean(ride.isDestinoVivo),
    status: 'searching',
    createdAt: ride.createdAt,
    updatedAt: ride.updatedAt || ride.createdAt
  });

  try {
    await setDoc(doc(db, 'rides', ride.id), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `rides/${ride.id}`);
  }
}

/**
 * 2. PASSENGER: Subscribe in real-time to a specific ride document by ID
 */
export function subscribeToRideById(
  rideId: string,
  onUpdate: (ride: FirestoreRideDocument | null) => void
): () => void {
  return onSnapshot(
    doc(db, 'rides', rideId),
    (snap) => {
      if (!snap.exists()) {
        onUpdate(null);
        return;
      }
      onUpdate(mapSnapshotToRideDoc(snap.id, snap.data()));
    },
    (err) => {
      console.warn(`[RIDING.ao Ride Listener (${rideId})]:`, err.message);
    }
  );
}

/**
 * 3. DRIVER (Online): Subscribe in real-time to all open `status == 'searching'` rides
 *    No restrictive GPS radius filter so cross-tab & simulator testing works instantly.
 */
export function subscribeToSearchingRides(
  onRides: (rides: FirestoreRideDocument[]) => void
): () => void {
  const searchingQuery = query(
    collection(db, 'rides'),
    where('status', '==', 'searching'),
    limit(20)
  );

  return onSnapshot(
    searchingQuery,
    (snap) => {
      const items = snap.docs
        .map((dSnap) => mapSnapshotToRideDoc(dSnap.id, dSnap.data()))
        .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
      onRides(items);
    },
    (err) => {
      console.warn('[RIDING.ao Driver Searching Rides Listener]:', err.message);
    }
  );
}

/**
 * 4. DRIVER: Subscribe to any active ride already assigned to this driver
 */
export function subscribeToDriverAssignedActiveRide(
  driverId: string,
  onRide: (ride: FirestoreRideDocument | null) => void
): () => void {
  const driverRidesQuery = query(
    collection(db, 'rides'),
    where('driverId', '==', driverId),
    limit(15)
  );

  return onSnapshot(
    driverRidesQuery,
    (snap) => {
      const activeList = snap.docs
        .map((dSnap) => mapSnapshotToRideDoc(dSnap.id, dSnap.data()))
        .filter((r) => r.status === 'accepted' || r.status === 'arrived' || r.status === 'in_progress')
        .sort((a, b) => (b.updatedAt || b.createdAt || '').localeCompare(a.updatedAt || a.createdAt || ''));
      onRide(activeList[0] || null);
    },
    (err) => {
      console.warn('[RIDING.ao Driver Active Ride Listener]:', err.message);
    }
  );
}

/**
 * 5. DRIVER: Atomically accept a `searching` ride via Firestore Transaction
 */
export async function acceptRealtimeRide(
  rideId: string,
  driverPayload: {
    driverId: string;
    driverName: string;
    driverPhone: string;
    driverVehicleModel: string;
    driverPlate: string;
    driverVerified: boolean;
    driverVoiceUrl?: string;
    driverLat: number;
    driverLng: number;
  }
): Promise<boolean> {
  const rideRef = doc(db, 'rides', rideId);
  const nowIso = new Date().toISOString();

  try {
    return await runTransaction(db, async (tx) => {
      const snap = await tx.get(rideRef);
      if (!snap.exists()) return false;
      const data = snap.data();
      if (data.status !== 'searching') {
        return false;
      }

      tx.update(
        rideRef,
        stripUndefinedFields({
          status: 'accepted',
          driverId: driverPayload.driverId,
          driverName: driverPayload.driverName,
          driverPhone: driverPayload.driverPhone,
          driverVehicleModel: driverPayload.driverVehicleModel,
          driverPlate: driverPayload.driverPlate,
          driverVerified: driverPayload.driverVerified,
          driverVoiceUrl: driverPayload.driverVoiceUrl || '',
          driverLat: driverPayload.driverLat,
          driverLng: driverPayload.driverLng,
          acceptedAt: nowIso,
          updatedAt: nowIso
        })
      );
      return true;
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `rides/${rideId}`);
  }
}

/**
 * 6. DRIVER: Advance ride lifecycle (`arrived` -> `in_progress` -> `completed`)
 */
export async function advanceRealtimeRideStatus(
  rideId: string,
  status: 'arrived' | 'in_progress' | 'completed',
  extra?: {
    driverLat?: number;
    driverLng?: number;
    arrivedAt?: string;
    startedAt?: string;
    completedAt?: string;
  }
): Promise<void> {
  const nowIso = new Date().toISOString();
  try {
    await updateDoc(
      doc(db, 'rides', rideId),
      stripUndefinedFields({
        status,
        ...(extra || {}),
        updatedAt: nowIso
      })
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `rides/${rideId}`);
  }
}

/**
 * 7. PASSENGER: Cancel ride
 */
export async function cancelRealtimeRide(rideId: string, reason = 'Cancelado pelo passageiro'): Promise<void> {
  const nowIso = new Date().toISOString();
  try {
    await updateDoc(doc(db, 'rides', rideId), {
      status: 'cancelled',
      cancellationReason: reason,
      updatedAt: nowIso
    });
  } catch (error) {
    console.warn(`[RIDING.ao Cancel Ride (${rideId})]:`, error);
  }
}

/**
 * 8. PASSENGER: Update Destino Vivo live pin coordinates/label
 */
export async function updateRealtimeRideDestination(
  rideId: string,
  destinationName: string,
  destinationLat: number,
  destinationLng: number
): Promise<void> {
  const nowIso = new Date().toISOString();
  try {
    await updateDoc(doc(db, 'rides', rideId), {
      destinationName,
      destinationLat,
      destinationLng,
      updatedAt: nowIso
    });
  } catch (error) {
    console.warn(`[RIDING.ao Live Destination (${rideId})]:`, error);
  }
}
