/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * RIDING.ao — Real-Time Super Admin Operational Service (/master Tabs 1–4)
 * Strictly Zero Mocks: Reads & mutates ONLY real Cloud Firestore records
 * under verified Firebase Auth RBAC (fevereirosila1@gmail.com) with immutable audit logs.
 */

import {
  collection,
  doc,
  getDoc,
  limit,
  onSnapshot,
  query,
  runTransaction,
  setDoc,
  updateDoc
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from './firebase';
import {
  AuthenticatedDriverProfile,
  DriverDocUrls,
  isSuperAdminEmailAddress,
  mirrorDriverOnlineProjection
} from './authService';
import { FirestoreRideDocument, FirestoreRideStatus } from './realtimeRidesService';
import { publishLiveTripShare } from './onboardingMediaService';
import {
  HUAMBO_DEFAULT_GEOHASH,
  HUAMBO_DEFAULT_LAT,
  HUAMBO_DEFAULT_LNG
} from '../utils/geohashUtils';
import { formatAngolaE164, isValidAngolaPhone } from '../utils/angolaPhone';

export interface OpsDriverRecord extends AuthenticatedDriverProfile {
  commissionDebtAOA: number;
  cashCreditLimitAOA: number;
  lastCashSettlementAt?: string;
  correctionNote?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface OpsAuditLogRecord {
  id: string;
  action: string;
  targetType: 'DRIVER' | 'RIDE' | 'CASH' | 'RULES' | 'SHARE';
  targetId: string;
  summary: string;
  actorUid: string;
  actorEmail: string;
  createdAt: string;
}

export interface OpsCashSettlementRecord {
  id: string;
  driverId: string;
  driverName: string;
  amountAOA: number;
  previousDebtAOA: number;
  remainingDebtAOA: number;
  referenceNote: string;
  actorEmail: string;
  createdAt: string;
}

export interface OpsGlobalRulesRecord {
  id: string;
  minRideFloorAOA: number;
  baseFareAOA: number;
  perKmFareAOA: number;
  perMinuteFareAOA: number;
  dynamicMultiplier: number;
  defaultCashCreditLimitAOA: number;
  driverSharePercentage: number;
  commissionPercentage: number;
  updatedAt?: string;
  updatedBy?: string;
}

export const DEFAULT_GLOBAL_RULES: OpsGlobalRulesRecord = {
  id: 'global',
  minRideFloorAOA: 500,
  baseFareAOA: 400,
  perKmFareAOA: 220,
  perMinuteFareAOA: 20,
  dynamicMultiplier: 1.0,
  defaultCashCreditLimitAOA: 15000,
  driverSharePercentage: 85,
  commissionPercentage: 15
};

export function hasVerifiedRealSuperAdminAuth(): boolean {
  const user = auth.currentUser;
  return Boolean(user && user.emailVerified && isSuperAdminEmailAddress(user.email));
}

function assertRealSuperAdminAuth(): { uid: string; email: string } {
  const user = auth.currentUser;
  if (!user || !user.emailVerified || !isSuperAdminEmailAddress(user.email)) {
    throw new Error(
      'Autenticação real de Super Admin (fevereirosila1@gmail.com) necessária para gravar alterações auditadas no Firestore.'
    );
  }
  return {
    uid: user.uid,
    email: (user.email || 'fevereirosila1@gmail.com').trim().toLowerCase()
  };
}

function cleanUndefined<T extends Record<string, unknown>>(obj: T): Record<string, unknown> {
  const next: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined) next[k] = v;
  }
  return next;
}

async function writeAuditLog(params: {
  actor: { uid: string; email: string };
  action: string;
  targetType: OpsAuditLogRecord['targetType'];
  targetId: string;
  summary: string;
}): Promise<void> {
  const logId = `aud_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
  const payload: OpsAuditLogRecord = {
    id: logId,
    action: params.action,
    targetType: params.targetType,
    targetId: params.targetId,
    summary: params.summary,
    actorUid: params.actor.uid,
    actorEmail: params.actor.email,
    createdAt: new Date().toISOString()
  };

  try {
    await setDoc(doc(db, 'audit_logs', logId), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `audit_logs/${logId}`);
  }
}

export function subscribeToOpsDrivers(
  onDrivers: (drivers: OpsDriverRecord[]) => void,
  onError?: (msg: string) => void
): () => void {
  if (!hasVerifiedRealSuperAdminAuth()) {
    onDrivers([]);
    return () => {};
  }

  const q = query(collection(db, 'drivers'), limit(150));
  return onSnapshot(
    q,
    (snap) => {
      const list: OpsDriverRecord[] = snap.docs
        .map((dSnap) => {
          const d = dSnap.data();
          const rawStatus = String(d.status || 'offline').toLowerCase();
          const normalizedStatus: OpsDriverRecord['status'] =
            rawStatus === 'online'
              ? 'online'
              : rawStatus === 'arriving'
              ? 'arriving'
              : rawStatus === 'in_trip' || rawStatus === 'busy'
              ? 'in_trip'
              : 'offline';

          const rawAcc = String(d.accountStatus || 'active');
          const accountStatus: OpsDriverRecord['accountStatus'] =
            rawAcc === 'suspended'
              ? 'suspended'
              : rawAcc === 'blocked'
              ? 'blocked'
              : rawAcc === 'pending_verification'
              ? 'pending_verification'
              : 'active';

          return {
            uid: dSnap.id,
            name: String(d.name || 'Motorista sem nome'),
            email: String(d.email || ''),
            phone: String(d.phone || ''),
            vehicleModel: String(d.vehicleModel || ''),
            vehiclePlate: String(d.plateNumber || d.vehiclePlate || ''),
            licenseNumber: String(d.licenseNumber || ''),
            address: String(d.address || ''),
            walletBalanceAOA: typeof d.walletBalanceAOA === 'number' ? d.walletBalanceAOA : 0,
            commissionDebtAOA: typeof d.commissionDebtAOA === 'number' ? d.commissionDebtAOA : 0,
            cashCreditLimitAOA: typeof d.cashCreditLimitAOA === 'number' ? d.cashCreditLimitAOA : 15000,
            lastCashSettlementAt: typeof d.lastCashSettlementAt === 'string' ? d.lastCashSettlementAt : undefined,
            correctionNote: typeof d.correctionNote === 'string' ? d.correctionNote : undefined,
            rating: typeof d.rating === 'number' ? d.rating : 5.0,
            completedTrips: typeof d.completedTrips === 'number' ? d.completedTrips : 0,
            status: normalizedStatus,
            accountStatus,
            onboardingStep:
              typeof d.onboardingStep === 'number'
                ? (Math.min(4, Math.max(1, d.onboardingStep)) as 1 | 2 | 3 | 4)
                : 1,
            emailVerified: Boolean(d.emailVerified),
            verified: Boolean(d.verified),
            docsSubmitted: Boolean(d.docsSubmitted),
            phoneConfirmed: Boolean(d.phoneConfirmed),
            docUrls: d.docUrls as DriverDocUrls | undefined,
            welcomeAudioUrl: typeof d.welcomeAudioUrl === 'string' ? d.welcomeAudioUrl : undefined,
            lat: typeof d.lat === 'number' ? d.lat : HUAMBO_DEFAULT_LAT,
            lng: typeof d.lng === 'number' ? d.lng : HUAMBO_DEFAULT_LNG,
            geohash: String(d.geohash || HUAMBO_DEFAULT_GEOHASH),
            createdAt: typeof d.createdAt === 'string' ? d.createdAt : undefined,
            updatedAt: typeof d.updatedAt === 'string' ? d.updatedAt : undefined
          };
        })
        .sort((a, b) => (b.updatedAt || b.createdAt || '').localeCompare(a.updatedAt || a.createdAt || ''));

      onDrivers(list);
    },
    (err) => {
      onError?.(err.message);
    }
  );
}

export function subscribeToOpsRides(
  onRides: (rides: FirestoreRideDocument[]) => void,
  onError?: (msg: string) => void
): () => void {
  if (!hasVerifiedRealSuperAdminAuth()) {
    onRides([]);
    return () => {};
  }

  const q = query(collection(db, 'rides'), limit(150));
  return onSnapshot(
    q,
    (snap) => {
      const items: FirestoreRideDocument[] = snap.docs
        .map((dSnap) => {
          const data = dSnap.data();
          return {
            id: dSnap.id,
            passengerId: String(data.passengerId || ''),
            passengerName: String(data.passengerName || 'Passageiro'),
            passengerPhone: typeof data.passengerPhone === 'string' ? data.passengerPhone : '',
            originName: String(data.originName || 'Huambo'),
            destinationName: String(data.destinationName || 'Destino'),
            originLat: typeof data.originLat === 'number' ? data.originLat : HUAMBO_DEFAULT_LAT,
            originLng: typeof data.originLng === 'number' ? data.originLng : HUAMBO_DEFAULT_LNG,
            destinationLat: typeof data.destinationLat === 'number' ? data.destinationLat : HUAMBO_DEFAULT_LAT,
            destinationLng: typeof data.destinationLng === 'number' ? data.destinationLng : HUAMBO_DEFAULT_LNG,
            estimatedPriceAOA:
              typeof data.estimatedPriceAOA === 'number'
                ? data.estimatedPriceAOA
                : typeof data.fareAOA === 'number'
                ? data.fareAOA
                : 500,
            distanceKm: typeof data.distanceKm === 'number' ? data.distanceKm : 0,
            durationMins: typeof data.durationMins === 'number' ? data.durationMins : 0,
            paymentMethod: typeof data.paymentMethod === 'string' ? data.paymentMethod : 'CASH',
            paymentTier: typeof data.paymentTier === 'string' ? data.paymentTier : 'TIER_3_MANUAL',
            isDestinoVivo: Boolean(data.isDestinoVivo),
            status: (String(data.status || 'searching').toLowerCase() as FirestoreRideStatus),
            createdAt: String(data.createdAt || ''),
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
        })
        .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));

      onRides(items);
    },
    (err) => {
      onError?.(err.message);
    }
  );
}

export function subscribeToOpsSettlements(
  onSettlements: (records: OpsCashSettlementRecord[]) => void,
  onError?: (msg: string) => void
): () => void {
  if (!hasVerifiedRealSuperAdminAuth()) {
    onSettlements([]);
    return () => {};
  }

  const q = query(collection(db, 'settlements'), limit(100));
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs
        .map((d) => d.data() as OpsCashSettlementRecord)
        .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
      onSettlements(list);
    },
    (err) => {
      onError?.(err.message);
    }
  );
}

export function subscribeToOpsAuditLogs(
  onLogs: (logs: OpsAuditLogRecord[]) => void,
  onError?: (msg: string) => void
): () => void {
  if (!hasVerifiedRealSuperAdminAuth()) {
    onLogs([]);
    return () => {};
  }

  const q = query(collection(db, 'audit_logs'), limit(100));
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs
        .map((d) => d.data() as OpsAuditLogRecord)
        .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
      onLogs(list);
    },
    (err) => {
      onError?.(err.message);
    }
  );
}

export function subscribeToGlobalRules(
  onRules: (rules: OpsGlobalRulesRecord | null) => void,
  onError?: (msg: string) => void
): () => void {
  return onSnapshot(
    doc(db, 'settings', 'global'),
    (snap) => {
      if (!snap.exists()) {
        onRules(null);
        return;
      }
      const d = snap.data();
      onRules({
        id: snap.id,
        minRideFloorAOA: typeof d.minRideFloorAOA === 'number' ? Math.max(500, d.minRideFloorAOA) : 500,
        baseFareAOA: typeof d.baseFareAOA === 'number' ? d.baseFareAOA : 400,
        perKmFareAOA: typeof d.perKmFareAOA === 'number' ? d.perKmFareAOA : 220,
        perMinuteFareAOA: typeof d.perMinuteFareAOA === 'number' ? d.perMinuteFareAOA : 20,
        dynamicMultiplier: typeof d.dynamicMultiplier === 'number' ? d.dynamicMultiplier : 1.0,
        defaultCashCreditLimitAOA: typeof d.defaultCashCreditLimitAOA === 'number' ? d.defaultCashCreditLimitAOA : 15000,
        driverSharePercentage: typeof d.driverSharePercentage === 'number' ? d.driverSharePercentage : 85,
        commissionPercentage: typeof d.commissionPercentage === 'number' ? d.commissionPercentage : 15,
        updatedAt: typeof d.updatedAt === 'string' ? d.updatedAt : undefined,
        updatedBy: typeof d.updatedBy === 'string' ? d.updatedBy : undefined
      });
    },
    (err) => {
      onError?.(err.message);
    }
  );
}

/**
 * Audited RBAC Action: Approve driver & grant Verified Seal
 */
export async function auditApproveDriver(driverUid: string, driverName: string): Promise<void> {
  const actor = assertRealSuperAdminAuth();
  const nowIso = new Date().toISOString();

  const driverSnap = await getDoc(doc(db, 'drivers', driverUid));
  const driverData = driverSnap.exists() ? driverSnap.data() : null;
  const formattedPhone = formatAngolaE164(driverData?.phone);
  if (!driverSnap.exists() || !formattedPhone || !isValidAngolaPhone(formattedPhone)) {
    throw new Error('Telemóvel angolano válido (+244 9XX XXX XXX) obrigatório antes da aprovação.');
  }

  try {
    await updateDoc(doc(db, 'drivers', driverUid), {
      verified: true,
      phone: formattedPhone,
      phoneConfirmed: true,
      accountStatus: 'active',
      onboardingStep: 4,
      correctionNote: '',
      updatedAt: nowIso
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `drivers/${driverUid}`);
  }

  await mirrorDriverOnlineProjection(driverUid, {
    lat: typeof driverData?.lat === 'number' ? driverData.lat : HUAMBO_DEFAULT_LAT,
    lng: typeof driverData?.lng === 'number' ? driverData.lng : HUAMBO_DEFAULT_LNG,
    geohash: String(driverData?.geohash || HUAMBO_DEFAULT_GEOHASH),
    status: driverData?.status === 'online' ? 'online' : 'offline',
    name: String(driverData?.name || driverName),
    verified: true,
    vehicleModel: String(driverData?.vehicleModel || ''),
    plateNumber: String(driverData?.plateNumber || driverData?.vehiclePlate || ''),
    rating: typeof driverData?.rating === 'number' ? driverData.rating : 5.0,
    updatedAt: nowIso
  });

  await writeAuditLog({
    actor,
    action: 'DRIVER_VERIFIED_APPROVED',
    targetType: 'DRIVER',
    targetId: driverUid,
    summary: `Selo Verificado aprovado para ${driverName}`
  });
}

/**
 * Audited RBAC Action: Request document correction
 */
export async function auditRequestDriverCorrection(
  driverUid: string,
  driverName: string,
  correctionNote: string
): Promise<void> {
  const actor = assertRealSuperAdminAuth();
  const cleanNote = correctionNote.trim();
  if (!cleanNote) {
    throw new Error('Indique o motivo da correção solicitada.');
  }

  const nowIso = new Date().toISOString();
  try {
    await updateDoc(doc(db, 'drivers', driverUid), {
      verified: false,
      docsSubmitted: false,
      onboardingStep: 3,
      correctionNote: cleanNote,
      updatedAt: nowIso
    });
    await updateDoc(doc(db, 'drivers_online', driverUid), {
      verified: false,
      updatedAt: nowIso
    }).catch(() => {});
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `drivers/${driverUid}`);
  }

  await writeAuditLog({
    actor,
    action: 'DRIVER_CORRECTION_REQUESTED',
    targetType: 'DRIVER',
    targetId: driverUid,
    summary: `Correção solicitada para ${driverName}: ${cleanNote}`
  });
}

/**
 * Audited RBAC Action: Suspend or Reactivate driver account
 */
export async function auditSetDriverAccountStatus(
  driverUid: string,
  driverName: string,
  nextAccountStatus: 'active' | 'suspended',
  reason?: string
): Promise<void> {
  const actor = assertRealSuperAdminAuth();
  const nowIso = new Date().toISOString();
  const cleanReason = (reason || '').trim();

  const updatePayload = cleanUndefined({
    accountStatus: nextAccountStatus,
    ...(nextAccountStatus === 'suspended' ? { status: 'offline' } : {}),
    ...(cleanReason ? { blockedReason: cleanReason } : {}),
    updatedAt: nowIso
  });

  try {
    await updateDoc(doc(db, 'drivers', driverUid), updatePayload);
    if (nextAccountStatus === 'suspended') {
      await updateDoc(doc(db, 'drivers_online', driverUid), {
        status: 'offline',
        updatedAt: nowIso
      }).catch(() => {});
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `drivers/${driverUid}`);
  }

  await writeAuditLog({
    actor,
    action: nextAccountStatus === 'suspended' ? 'DRIVER_SUSPENDED' : 'DRIVER_REACTIVATED',
    targetType: 'DRIVER',
    targetId: driverUid,
    summary:
      nextAccountStatus === 'suspended'
        ? `Motorista ${driverName} suspenso${cleanReason ? `: ${cleanReason}` : ''}`
        : `Conta de ${driverName} reativada`
  });
}

/**
 * Audited RBAC Action: Record Cash Commission Settlement / Deposit (85/15 model)
 */
export async function auditRecordCashSettlement(params: {
  driverUid: string;
  driverName: string;
  amountAOA: number;
  computedTotalCommissionAOA: number;
  settledPreviouslyAOA: number;
  referenceNote: string;
}): Promise<OpsCashSettlementRecord> {
  const actor = assertRealSuperAdminAuth();
  if (!Number.isFinite(params.amountAOA) || params.amountAOA <= 0) {
    throw new Error('O valor da liquidação deve ser superior a 0 Kz.');
  }

  const nowIso = new Date().toISOString();
  const settlementId = `stl_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
  const roundedAmount = Math.round(params.amountAOA);

  let previousDebtAOA = Math.max(0, Math.round(params.computedTotalCommissionAOA - params.settledPreviouslyAOA));
  let remainingDebtAOA = Math.max(0, previousDebtAOA - roundedAmount);

  try {
    await runTransaction(db, async (tx) => {
      const driverRef = doc(db, 'drivers', params.driverUid);
      const driverSnap = await tx.get(driverRef);
      if (driverSnap.exists()) {
        const dData = driverSnap.data();
        const storedDebt =
          typeof dData.commissionDebtAOA === 'number' ? dData.commissionDebtAOA : previousDebtAOA;
        previousDebtAOA = Math.max(storedDebt, previousDebtAOA);
        remainingDebtAOA = Math.max(0, previousDebtAOA - roundedAmount);

        tx.update(driverRef, {
          commissionDebtAOA: remainingDebtAOA,
          lastCashSettlementAt: nowIso,
          updatedAt: nowIso
        });
      }

      const record: OpsCashSettlementRecord = {
        id: settlementId,
        driverId: params.driverUid,
        driverName: params.driverName,
        amountAOA: roundedAmount,
        previousDebtAOA,
        remainingDebtAOA,
        referenceNote: params.referenceNote.trim() || 'Depósito / Liquidação em Caixa',
        actorEmail: actor.email,
        createdAt: nowIso
      };

      tx.set(doc(db, 'settlements', settlementId), record);
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `settlements/${settlementId}`);
  }

  await writeAuditLog({
    actor,
    action: 'CASH_SETTLEMENT_RECORDED',
    targetType: 'CASH',
    targetId: params.driverUid,
    summary: `Liquidação de ${roundedAmount.toLocaleString('pt-AO')} Kz recebida de ${params.driverName} (${params.referenceNote || 'Caixa'})`
  });

  return {
    id: settlementId,
    driverId: params.driverUid,
    driverName: params.driverName,
    amountAOA: roundedAmount,
    previousDebtAOA,
    remainingDebtAOA,
    referenceNote: params.referenceNote.trim() || 'Depósito / Liquidação em Caixa',
    actorEmail: actor.email,
    createdAt: nowIso
  };
}

/**
 * Audited RBAC Action: Update driver maximum cash commission debt block limit
 */
export async function auditUpdateDriverCreditLimit(
  driverUid: string,
  driverName: string,
  creditLimitAOA: number
): Promise<void> {
  const actor = assertRealSuperAdminAuth();
  const safeLimit = Math.max(1000, Math.round(creditLimitAOA));
  try {
    await updateDoc(doc(db, 'drivers', driverUid), {
      cashCreditLimitAOA: safeLimit,
      updatedAt: new Date().toISOString()
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `drivers/${driverUid}`);
  }

  await writeAuditLog({
    actor,
    action: 'CASH_LIMIT_UPDATED',
    targetType: 'CASH',
    targetId: driverUid,
    summary: `Limite de dívida de ${driverName} ajustado para ${safeLimit.toLocaleString('pt-AO')} Kz`
  });
}

/**
 * Audited RBAC Action: Save global pricing & 85/15 commission rules in Firestore `settings/global`
 */
export async function auditUpdateGlobalRules(rules: {
  minRideFloorAOA: number;
  baseFareAOA: number;
  perKmFareAOA: number;
  perMinuteFareAOA: number;
  dynamicMultiplier: number;
  defaultCashCreditLimitAOA: number;
  driverSharePercentage: number;
  commissionPercentage: number;
}): Promise<OpsGlobalRulesRecord> {
  const actor = assertRealSuperAdminAuth();
  const minFloor = Math.max(500, Math.round(rules.minRideFloorAOA));
  const driverShare = Math.min(95, Math.max(50, Math.round(rules.driverSharePercentage)));
  const platformShare = 100 - driverShare;

  const payload: OpsGlobalRulesRecord = {
    id: 'global',
    minRideFloorAOA: minFloor,
    baseFareAOA: Math.max(100, Math.round(rules.baseFareAOA)),
    perKmFareAOA: Math.max(50, Math.round(rules.perKmFareAOA)),
    perMinuteFareAOA: Math.max(0, Math.round(rules.perMinuteFareAOA)),
    dynamicMultiplier: Math.max(1.0, Math.min(3.0, Number(rules.dynamicMultiplier.toFixed(2)))),
    defaultCashCreditLimitAOA: Math.max(1000, Math.round(rules.defaultCashCreditLimitAOA)),
    driverSharePercentage: driverShare,
    commissionPercentage: platformShare,
    updatedAt: new Date().toISOString(),
    updatedBy: actor.email
  };

  try {
    await setDoc(doc(db, 'settings', 'global'), payload, { merge: true });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, 'settings/global');
  }

  await writeAuditLog({
    actor,
    action: 'GLOBAL_PRICING_RULES_UPDATED',
    targetType: 'RULES',
    targetId: 'global',
    summary: `Regras atualizadas: Mínimo ${payload.minRideFloorAOA} Kz | Km ${payload.perKmFareAOA} Kz | Split ${payload.driverSharePercentage}/${payload.commissionPercentage} | Dinâmica ${payload.dynamicMultiplier}x`
  });

  return payload;
}

/**
 * Audited RBAC Action: Generate / open emergency "Viaja Comigo" live tracking link for any active ride
 */
export async function auditCreateEmergencyLiveShare(ride: FirestoreRideDocument): Promise<{ shareId: string; url: string }> {
  const actor = assertRealSuperAdminAuth();
  const cleanId = ride.id.replace(/[^a-zA-Z0-9_-]/g, '');
  const shareId = `emg_${cleanId}`.slice(0, 48);
  const nowIso = new Date().toISOString();

  const url = await publishLiveTripShare({
    shareId,
    originName: ride.originName,
    destinationName: ride.destinationName,
    driverName: ride.driverName || 'A despachar',
    driverVerified: Boolean(ride.driverVerified),
    driverVoiceUrl: ride.driverVoiceUrl || '',
    vehicleModel: ride.driverVehicleModel || 'Viatura RIDING',
    plateNumber: ride.driverPlate || 'Sem matrícula',
    lat: ride.driverLat ?? ride.originLat,
    lng: ride.driverLng ?? ride.originLng,
    status: ride.status,
    fareAOA: ride.estimatedPriceAOA,
    createdAt: ride.createdAt || nowIso,
    updatedAt: nowIso
  });

  await writeAuditLog({
    actor,
    action: 'EMERGENCY_LIVE_SHARE_CREATED',
    targetType: 'SHARE',
    targetId: ride.id,
    summary: `Link de emergência "Viaja Comigo" gerado para corrida ${ride.id}`
  });

  return { shareId, url };
}
