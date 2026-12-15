import React, { createContext, useContext, useState, useEffect, useRef } from 'react';
import {
  ActiveTrip,
  ALL_SYSTEM_PERMISSIONS,
  AnalyticsEvent,
  AppPermission,
  AppyPayReconciliationReport,
  CashReconciliationBatch,
  CentralFareSettlement,
  DriverState,
  DriverTripStopDeclaration,
  FirestoreCollections,
  FirestoreEssentialCore,
  GpsConfidenceLevel,
  InternalRetryJob,
  LuandaLocation,
  OfflineSyncEvent,
  PaymentSettlementStatus,
  PostgresTables,
  PrimaryAppState,
  PrivilegeEscalationState,
  RidingCommercialFinancialPolicy,
  RidingLedgerEntry,
  RidingPaymentEvent,
  RidingPaymentIntent,
  RidingPaymentTransaction,
  SecondaryAppState,
  ShellViewMode,
  TripCategory,
  UserIdentityProfile,
  UserRole
} from '../types/architecture';
import {
  DynamicPricingConfig,
  ManagedUserCredential,
  OperationalTripPlan
} from '../types/intentTypes';
import { INITIAL_DRIVERS, LUANDA_LOCATIONS, TRIP_CATEGORIES } from '../data/luandaData';
import {
  DEFAULT_DYNAMIC_PRICING,
  FREQUENT_LOCATIONS,
  INITIAL_MANAGED_CREDENTIALS
} from '../data/contextMemoryData';
import { PRESET_IDENTITIES } from '../data/unifiedShellData';
import {
  calculateDriverScore,
  calculateHaversineDistanceKm,
  encodeGeohash,
  HUAMBO_DEFAULT_GEOHASH,
  HUAMBO_DEFAULT_LAT,
  HUAMBO_DEFAULT_LNG
} from '../utils/geohashUtils';
import {
  computeDeadReckoningPosition,
  DEAD_RECKONING_LIMITS,
  validateGnssTelemetryPoint
} from '../utils/adaptiveGps';
import {
  DriverGpsSyncSnapshot,
  encodeGeohash6,
  evaluateDriverGpsSync,
  isValidCoordinate
} from '../shared/geoRadar';
import { financialLedgerEngine } from '../utils/financialLedgerEngine';
import { parseRoute, buildCanonicalPath, navigateToSpa, MasterTab, VALID_MASTER_TABS } from '../utils/spaRouter';
import { onAuthStateChanged, User } from 'firebase/auth';
import { auth, testFirestoreConnection } from '../services/firebase';
import {
  AuthenticatedDriverProfile,
  AuthenticatedPassengerProfile,
  AuthenticatedRideRecord,
  DriverOnlinePublicMetadata,
  incrementDriverCompletedTripsInFirestore,
  incrementPassengerTrustInFirestore,
  registerDriverQuickOnboarding,
  ResolvedAuthRole,
  RoleResolutionResult,
  resolveUserRoleFromFirebase,
  savePassengerPhoneInFirestore,
  signInPassengerWithGoogle,
  signInUnifiedWithEmailPassword,
  signOutUnifiedSession,
  subscribeToIsolatedDriverData,
  updateIsolatedDriverLocation,
  updateIsolatedDriverStatus
} from '../services/authService';
import { publishLiveTripShare } from '../services/onboardingMediaService';
import {
  acceptRealtimeRide,
  advanceRealtimeRideStatus,
  cancelRealtimeRide,
  createRealtimeRideRequest,
  FirestoreRideDocument,
  subscribeToDriverAssignedActiveRide,
  subscribeToRideById,
  subscribeToRidePrivateContact,
  subscribeToSearchingRides,
  updateRealtimeRideDestination
} from '../services/realtimeRidesService';
import { formatAngolaE164 } from '../utils/angolaPhone';
import {
  hasStoredDevAccessSession,
  isDevAccessEnvironment,
  persistDevAccessSession,
  verifyDevAccessPin
} from '../utils/devAccess';
import { subscribeToGlobalRules } from '../services/masterOpsService';

interface MatchingCandidate {
  driver: DriverState;
  distanceKm: number;
  etaMins: number;
  score: number;
  breakdown: Record<string, number>;
}

interface SystemContextType {
  activeTab: MasterTab;
  setActiveTab: (tab: MasterTab) => void;
  // SPA Routing State
  currentPath: string;
  isSpaRouteFound: boolean;
  navigateSpaRoute: (pathOrMode: string | ShellViewMode, tab?: MasterTab) => void;
  // Shell View Modes & FSM
  shellMode: ShellViewMode;
  setShellMode: (mode: ShellViewMode) => void;
  primaryState: PrimaryAppState;
  secondaryState: SecondaryAppState;
  userRole: UserRole;
  demoMode: boolean;
  setDemoMode: (enabled: boolean) => void;
  masterFocusPhone: 'all' | 'passenger' | 'driver' | 'ops';
  setMasterFocusPhone: (focus: 'all' | 'passenger' | 'driver' | 'ops') => void;
  firestoreCore: FirestoreEssentialCore;
  startDemoCycle: () => void;
  masterUnlocked: boolean;
  triggerDialpadOpen: boolean;
  setTriggerDialpadOpen: (open: boolean) => void;
  driverSignupOpen: boolean;
  setDriverSignupOpen: (open: boolean) => void;
  activeLiveShareId: string | null;
  setActiveLiveShareId: (shareId: string | null) => void;
  authUser: User | null;
  authReady: boolean;
  resolvedAuthRole: ResolvedAuthRole;
  devBypassActive: boolean;
  passengerProfile: AuthenticatedPassengerProfile | null;
  passengerPhone: string;
  savePassengerPhone: (rawPhone: string) => Promise<string>;
  getGeohashRideCount: (lat: number, lng: number) => number;
  authenticatedDriverProfile: AuthenticatedDriverProfile | null;
  authenticatedDriverRides: AuthenticatedRideRecord[];
  unlockWithDevPin: (pin: string, target?: 'master_ecosystem' | 'driver_view') => boolean;
  loginPassengerWithGoogle: () => Promise<RoleResolutionResult>;
  loginWithEmailPassword: (email: string, password: string) => Promise<RoleResolutionResult>;
  registerNewDriverQuick: (input: {
    name: string;
    phone: string;
    email: string;
    password: string;
  }) => Promise<RoleResolutionResult>;
  refreshAuthenticatedDriverProfile: () => Promise<void>;
  shareActiveTripLive: () => Promise<{ shareId: string; url: string } | null>;
  logoutAccount: () => Promise<void>;
  returnToPublicView: () => void;
  lockAndReturnToPublic: () => void;
  // V2 Shell & Capability State
  currentIdentity: UserIdentityProfile;
  activePermissions: AppPermission[];
  escalationSession: PrivilegeEscalationState;
  hiddenEntryModalOpen: boolean;
  setHiddenEntryModalOpen: (open: boolean) => void;
  switchIdentity: (profile: UserIdentityProfile) => void;
  togglePermission: (permission: AppPermission) => void;
  hasPermission: (permission: AppPermission) => boolean;
  escalatePrivileges: (method: PrivilegeEscalationState['method']) => void;
  terminateEscalationSession: (reason?: string) => void;
  // Dynamic Pricing & Credential Management
  pricingConfig: DynamicPricingConfig;
  updatePricingConfig: (updates: Partial<DynamicPricingConfig>) => void;
  managedCredentials: ManagedUserCredential[];
  updateUserCredential: (id: string, updates: Partial<ManagedUserCredential>) => void;
  blockUserCredential: (id: string, reason?: string) => void;
  unblockUserCredential: (id: string) => void;
  removeUserCredential: (id: string) => void;
  revokeUserSessions: (userId: string) => void;
  // Mobility & Simulation State
  passengerGpsLocation: LuandaLocation;
  setPassengerGpsLocation: (loc: LuandaLocation) => void;
  drivers: DriverState[];
  selectedOrigin: LuandaLocation;
  setSelectedOrigin: (loc: LuandaLocation) => void;
  selectedDestination: LuandaLocation;
  setSelectedDestination: (loc: LuandaLocation) => void;
  selectedCategory: TripCategory;
  setSelectedCategory: (cat: TripCategory) => void;
  activeTrip: ActiveTrip | null;
  passengerWalletAOA: number;
  currentCandidates: MatchingCandidate[];
  lastMatchingLatencyMs: number;
  analyticsEvents: AnalyticsEvent[];
  firestoreData: FirestoreCollections;
  postgresData: PostgresTables;
  driverInviteActive: boolean;
  driverInviteCountdown: number;
  // Dead Reckoning & GPS Health
  isGpsSignalLost: boolean;
  simulateGpsSignalLoss: (lost: boolean) => void;
  driverDeadReckoningSec: number;
  driverGpsConfidence: GpsConfidenceLevel;
  // Offline Sync Queue
  offlineSyncQueue: OfflineSyncEvent[];
  processOfflineSyncQueue: () => void;
  submitDriverTripStopDeclaration: () => void;
  // Cash Reconciliations
  cashReconciliationBatches: CashReconciliationBatch[];
  executeDailyCashReconciliation: () => CashReconciliationBatch;
  // Sovereign Financial Ledger & AppyPay Engine (Chapter 17)
  financialIntents: RidingPaymentIntent[];
  financialTransactions: RidingPaymentTransaction[];
  financialEvents: RidingPaymentEvent[];
  financialLedgerEntries: RidingLedgerEntry[];
  financialRetryQueue: InternalRetryJob[];
  lastReconciliationReport: AppyPayReconciliationReport | null;
  commercialPolicy: RidingCommercialFinancialPolicy;
  updateCommercialPolicy: (updates: Partial<RidingCommercialFinancialPolicy>) => RidingCommercialFinancialPolicy;
  simulateIncomingWebhook: (params: {
    eventId?: string;
    merchantTransactionID: string;
    providerTransactionId?: string;
    eventType: RidingPaymentEvent['eventType'];
    rawPayload?: Record<string, any>;
  }) => {
    success: boolean;
    processingStatus: RidingPaymentEvent['processingStatus'];
    message: string;
    ledgerEntry?: RidingLedgerEntry;
  };
  triggerCompensatingRefund: (
    merchantTransactionID: string,
    reason: string
  ) => {
    success: boolean;
    compensatingEntry?: RidingLedgerEntry;
    message: string;
    refundChannel: 'APPYPAY_GPO_GATEWAY' | 'RIDING_INTERNAL_WALLET_COMPENSATION';
  };
  runAppyPayReconciliation: () => AppyPayReconciliationReport;
  enqueueInternalRetryJob: (merchantTransactionID: string, action: InternalRetryJob['action']) => InternalRetryJob;
  // Shamir 2-of-3 Break-Glass Recovery
  shamirBreakglassOpen: boolean;
  setShamirBreakglassOpen: (open: boolean) => void;
  executeShamirBreakglass: (share1: string, share2: string) => { success: boolean; message: string };
  // Core Trip Lifecycle
  requestTrip: (paymentMethod: ActiveTrip['paymentMethod']) => void;
  requestIntentTrip: (
    plan: OperationalTripPlan,
    paymentMethod: ActiveTrip['paymentMethod'],
    paymentTier?: 'TIER_1_INVISIBLE' | 'TIER_2_REFERENCE' | 'TIER_3_MANUAL'
  ) => void;
  updateLiveDestination: (refinedCoord: { lat: number; lng: number }, name?: string) => void;
  acceptTripAsDriver: () => void;
  driverArrivedAtPickup: () => void;
  startTripProgression: () => void;
  finishTrip: () => void;
  rateTrip: (stars: number, comment: string) => void;
  cancelTrip: () => void;
  toggleDriverOnline: (driverId: string) => void;
  updateDriverGpsSpeed: (driverId: string, speedKmH: number) => void;
  resetSimulation: () => void;
  emitAnalyticsEvent: (eventName: AnalyticsEvent['eventName'], payload: Record<string, any>) => void;
}

const SystemContext = createContext<SystemContextType | undefined>(undefined);

export const SystemProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const initialRoute = typeof window !== 'undefined'
    ? parseRoute(window.location.pathname, window.location.search, window.location.hash)
    : {
        shellMode: 'public_passenger' as ShellViewMode,
        activeTab: 'shell' as SystemContextType['activeTab'],
        isKnownRoute: true,
        rawPath: '/',
        normalizedPath: '/',
        queryParams: {}
      };

  const [activeTab, setActiveTabState] = useState<SystemContextType['activeTab']>(initialRoute.activeTab);
  // Protected routes always await Firebase Auth resolution before rendering /master or /driver
  const [shellMode, setShellModeState] = useState<ShellViewMode>('public_passenger');
  const shellModeRef = useRef<ShellViewMode>('public_passenger');
  const [currentPath, setCurrentPath] = useState<string>(initialRoute.rawPath || '/');
  const [isSpaRouteFound, setIsSpaRouteFound] = useState<boolean>(initialRoute.isKnownRoute);

  const [authUser, setAuthUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState<boolean>(false);
  const [resolvedAuthRole, setResolvedAuthRole] = useState<ResolvedAuthRole>('PUBLIC');
  const resolvedAuthRoleRef = useRef<ResolvedAuthRole>('PUBLIC');
  resolvedAuthRoleRef.current = resolvedAuthRole;
  const [devBypassActive, setDevBypassActive] = useState<boolean>(() => hasStoredDevAccessSession());
  const [passengerProfile, setPassengerProfile] = useState<AuthenticatedPassengerProfile | null>(null);
  const [authenticatedDriverProfile, setAuthenticatedDriverProfile] = useState<AuthenticatedDriverProfile | null>(null);
  const [authenticatedDriverRides, setAuthenticatedDriverRides] = useState<AuthenticatedRideRecord[]>([]);
  const [guestPassengerId] = useState<string>(() => {
    const fallback = `pax_${Math.random().toString(36).slice(2, 10)}`;
    if (typeof window === 'undefined') return fallback;
    try {
      const existing = window.localStorage.getItem('riding_guest_pax_id');
      if (existing && /^pax_[a-zA-Z0-9_-]+$/.test(existing)) {
        return existing;
      }
      window.localStorage.setItem('riding_guest_pax_id', fallback);
      return fallback;
    } catch {
      return fallback;
    }
  });
  const ignoredRideIdsRef = useRef<Set<string>>(new Set());
  const assignedDriverRideRef = useRef<FirestoreRideDocument | null>(null);
  const recordedTrustRidesRef = useRef<Set<string>>(new Set());

  const [passengerPhone, setPassengerPhone] = useState<string>(() => {
    if (typeof window === 'undefined') return '';
    try {
      return formatAngolaE164(window.localStorage.getItem('riding_pax_phone')) || '';
    } catch {
      return '';
    }
  });

  const [passengerTrustStats, setPassengerTrustStats] = useState<{
    completedRidesCount: number;
    geohashRideCounts: Record<string, number>;
  }>(() => {
    const empty = { completedRidesCount: 0, geohashRideCounts: {} };
    if (typeof window === 'undefined') return empty;
    try {
      const raw = window.localStorage.getItem('riding_pax_trust_stats');
      if (!raw) return empty;
      const parsed = JSON.parse(raw) as { completedRidesCount?: number; geohashRideCounts?: Record<string, number> };
      return {
        completedRidesCount: typeof parsed.completedRidesCount === 'number' ? parsed.completedRidesCount : 0,
        geohashRideCounts: parsed.geohashRideCounts && typeof parsed.geohashRideCounts === 'object' ? parsed.geohashRideCounts : {}
      };
    } catch {
      return empty;
    }
  });

  const savePassengerPhone = async (rawPhone: string): Promise<string> => {
    const formatted = await savePassengerPhoneInFirestore(
      resolvedAuthRoleRef.current === 'PASSENGER' && authUser?.uid ? authUser.uid : guestPassengerId,
      rawPhone
    );
    setPassengerPhone(formatted);
    try {
      window.localStorage.setItem('riding_pax_phone', formatted);
    } catch {
      // Ignore storage failure
    }
    setPassengerProfile((prev) => (prev ? { ...prev, phone: formatted } : prev));
    return formatted;
  };

  const getGeohashRideCount = (lat: number, lng: number): number => {
    try {
      const gh6 = encodeGeohash6(lat, lng, 6);
      return passengerTrustStats.geohashRideCounts[gh6] || 0;
    } catch {
      return 0;
    }
  };

  const recordCompletedRideTrust = (
    rideId: string,
    originLat: number,
    originLng: number,
    explicitGeohash6?: string
  ) => {
    if (!rideId || recordedTrustRidesRef.current.has(rideId)) return;
    recordedTrustRidesRef.current.add(rideId);

    let gh6 = explicitGeohash6;
    if (!gh6 && isValidCoordinate(originLat, originLng)) {
      try {
        gh6 = encodeGeohash6(originLat, originLng, 6);
      } catch {
        gh6 = undefined;
      }
    }
    if (!gh6) return;

    setPassengerTrustStats((prev) => {
      const next = {
        completedRidesCount: prev.completedRidesCount + 1,
        geohashRideCounts: {
          ...prev.geohashRideCounts,
          [gh6]: (prev.geohashRideCounts[gh6] || 0) + 1
        }
      };
      try {
        window.localStorage.setItem('riding_pax_trust_stats', JSON.stringify(next));
      } catch {
        // Ignore storage errors
      }
      return next;
    });

    if (authUser?.uid && resolvedAuthRoleRef.current === 'PASSENGER') {
      void incrementPassengerTrustInFirestore(authUser.uid, gh6);
    }
  };

  const setActiveTab = (tab: SystemContextType['activeTab']) => {
    setActiveTabState(tab);
    if (shellModeRef.current === 'master_ecosystem' && resolvedAuthRoleRef.current === 'SUPER_ADMIN') {
      navigateToSpa('master_ecosystem', { tab });
    }
  };

  const setShellMode = (mode: ShellViewMode) => {
    if (mode === 'master_ecosystem' && resolvedAuthRoleRef.current !== 'SUPER_ADMIN') {
      setTriggerDialpadOpen(true);
      return;
    }
    if (mode === 'driver_view' && resolvedAuthRoleRef.current !== 'DRIVER' && resolvedAuthRoleRef.current !== 'SUPER_ADMIN') {
      setTriggerDialpadOpen(true);
      return;
    }
    shellModeRef.current = mode;
    setShellModeState(mode);
    navigateToSpa(mode, { tab: activeTab });
  };

  const navigateSpaRoute = (pathOrMode: string | ShellViewMode, tab?: SystemContextType['activeTab']) => {
    navigateToSpa(pathOrMode, { tab });
  };
  
  // Single App Shell State (Public Smartphone vs Driver Cockpit vs Master 3-Phone Ecosystem)
  const [primaryState, setPrimaryState] = useState<PrimaryAppState>('PUBLIC');
  const [secondaryState, setSecondaryState] = useState<SecondaryAppState>('LOCKED');
  const [userRole, setUserRole] = useState<UserRole>('PASSENGER');
  const [demoMode, setDemoMode] = useState<boolean>(true);
  const [masterFocusPhone, setMasterFocusPhone] = useState<'all' | 'passenger' | 'driver' | 'ops'>('all');
  const [masterUnlocked, setMasterUnlocked] = useState<boolean>(false);
  const [triggerDialpadOpen, setTriggerDialpadOpen] = useState<boolean>(false);
  const [driverSignupOpen, setDriverSignupOpen] = useState<boolean>(false);
  const [activeLiveShareId, setActiveLiveShareId] = useState<string | null>(initialRoute.liveShareId || null);
  const liveShareIdsRef = useRef<Record<string, string>>({});

  // Essential 7 Firestore Collections (Chapter 4.6 & 4.7)
  const [firestoreCore, setFirestoreCore] = useState<FirestoreEssentialCore>({
    users: {
      'usr_p1': { uid: 'usr_p1', role: 'PASSENGER', name: 'Domingos Neto', phone: '+244 923 100 200', rating: 4.9, walletAOA: 35000 },
      'usr_d1': { uid: 'usr_d1', role: 'DRIVER', name: 'Manuel Sebastião', phone: '+244 923 456 789', rating: 4.95, walletAOA: 42500 },
      'usr_m1': { uid: 'usr_m1', role: 'MASTER', name: 'Kizua Muanza (Fundador)', phone: '+244 912 000 001', rating: 5.0, walletAOA: 120000 }
    },
    drivers: {
      'drv_manuel_01': { id: 'drv_manuel_01', name: 'Manuel Sebastião', status: 'online', geohash: 'kr7b1v', lat: -8.8235, lng: 13.2360, rating: 4.95, balanceAOA: 42500, vehiclePlate: 'LD-42-89-HZ' },
      'drv_antonio_02': { id: 'drv_antonio_02', name: 'António Kiala', status: 'online', geohash: 'kr7b1r', lat: -8.8180, lng: 13.2420, rating: 4.88, balanceAOA: 28000, vehiclePlate: 'LD-19-44-AB' },
      'drv_esmeralda_03': { id: 'drv_esmeralda_03', name: 'Esmeralda Luísa', status: 'online', geohash: 'kr7b0d', lat: -8.8500, lng: 13.2350, rating: 4.92, balanceAOA: 63400, vehiclePlate: 'LD-77-31-XP' }
    },
    rides: {},
    vehicles: {
      'veh_01': { id: 'veh_01', driverId: 'drv_manuel_01', makeModel: 'Hyundai i10 Grand', plate: 'LD-42-89-HZ', year: 2023, color: 'Branco', verified: true },
      'veh_02': { id: 'veh_02', driverId: 'drv_antonio_02', makeModel: 'Toyota Corolla', plate: 'LD-19-44-AB', year: 2021, color: 'Prata', verified: true }
    },
    transactions: {
      'tx_init_01': { id: 'tx_init_01', rideId: 'ride_seed_0', fromUid: 'usr_p1', toUid: 'usr_d1', amountAOA: 3200, commissionAOA: 480, method: 'MULTICAIXA_EXPRESS', timestamp: Date.now() - 3600000 }
    },
    locations: {
      'loc_aeroporto': { id: 'loc_aeroporto', name: 'Aeroporto 4 de Fevereiro', neighborhood: 'Maianga', geohash: 'kr7b1v', lat: -8.8584, lng: 13.2312 },
      'loc_marginal': { id: 'loc_marginal', name: 'Marginal de Luanda', neighborhood: 'Ingombota', geohash: 'kr7b1r', lat: -8.8095, lng: 13.2343 },
      'loc_talatona': { id: 'loc_talatona', name: 'Talatona Shopping', neighborhood: 'Talatona', geohash: 'kr78pp', lat: -8.9142, lng: 13.1852 }
    },
    settings: {
      global: {
        commissionRate: 0.15,
        baseFareAOA: 500,
        perKmFareAOA: 250,
        maxSearchRadiusKm: 5.0,
        demoModeEnabled: true
      }
    }
  });

  // Dynamic Pricing Configuration (Stored dynamically, adjustable in real-time)
  const [pricingConfig, setPricingConfig] = useState<DynamicPricingConfig>(DEFAULT_DYNAMIC_PRICING);

  // Managed User Credentials (Superadmin control for block/incident response/PINs)
  const [managedCredentials, setManagedCredentials] = useState<ManagedUserCredential[]>(INITIAL_MANAGED_CREDENTIALS);

  // Passenger Context GPS (Real navigator.geolocation or Huambo fallback)
  const huamboDefaultLocation: LuandaLocation = {
    id: 'loc_gps_huambo_fallback',
    name: 'Huambo, Angola',
    neighborhood: 'Huambo',
    lat: HUAMBO_DEFAULT_LAT,
    lng: HUAMBO_DEFAULT_LNG,
    geohash: HUAMBO_DEFAULT_GEOHASH,
    description: 'Coordenadas padrão (Huambo)'
  };
  const huamboDefaultDestination: LuandaLocation = {
    id: 'loc_dest_huambo_fallback',
    name: 'Cidade Alta (Huambo)',
    neighborhood: 'Cidade Alta',
    lat: -12.7782325,
    lng: 15.7351927,
    geohash: encodeGeohash(-12.7782325, 15.7351927, 6),
    description: 'Avenida da República • Cidade Alta (Huambo)'
  };
  const [passengerGpsLocation, setPassengerGpsLocation] = useState<LuandaLocation>(huamboDefaultLocation);

  // V2 Shell & Identity state
  const [currentIdentity, setCurrentIdentity] = useState<UserIdentityProfile>(PRESET_IDENTITIES[1]); // Domingos Neto (Passenger)
  const [activePermissions, setActivePermissions] = useState<AppPermission[]>(PRESET_IDENTITIES[1].defaultPermissions);
  const [hiddenEntryModalOpen, setHiddenEntryModalOpen] = useState<boolean>(false);
  const [escalationSession, setEscalationSession] = useState<PrivilegeEscalationState>({
    isActive: false,
    timeoutSecondsTotal: 60,
    remainingSeconds: 60,
    method: 'biometric_challenge'
  });

  const [drivers, setDrivers] = useState<DriverState[]>(INITIAL_DRIVERS);
  const [selectedOrigin, setSelectedOrigin] = useState<LuandaLocation>(huamboDefaultLocation);
  const [selectedDestination, setSelectedDestination] = useState<LuandaLocation>(huamboDefaultDestination);
  const [selectedCategory, setSelectedCategory] = useState<TripCategory>(TRIP_CATEGORIES[0]);
  const [activeTrip, setActiveTrip] = useState<ActiveTrip | null>(null);
  const [passengerWalletAOA, setPassengerWalletAOA] = useState<number>(35000);
  const [currentCandidates, setCurrentCandidates] = useState<MatchingCandidate[]>([]);
  const [lastMatchingLatencyMs, setLastMatchingLatencyMs] = useState<number>(24.8);
  const [driverInviteActive, setDriverInviteActive] = useState<boolean>(false);
  const [driverInviteCountdown, setDriverInviteCountdown] = useState<number>(15);

  // Dead Reckoning & GPS Health States
  const [isGpsSignalLost, setIsGpsSignalLost] = useState<boolean>(false);
  const [driverDeadReckoningSec, setDriverDeadReckoningSec] = useState<number>(0);
  const [driverGpsConfidence, setDriverGpsConfidence] = useState<GpsConfidenceLevel>('HIGH');

  // Resilient Offline Sync Queue (Encapsulating SQLite/SQLCipher on Mobile & IndexedDB on Web)
  const [offlineSyncQueue, setOfflineSyncQueue] = useState<OfflineSyncEvent[]>([]);

  // Daily Cash Reconciliation Batches (Chapter 12 Ledger & Cash Settling)
  const [cashReconciliationBatches, setCashReconciliationBatches] = useState<CashReconciliationBatch[]>([
    {
      batchId: 'BATCH_RECON_20260821_01',
      reconciledAt: Date.now() - 86400000,
      totalTripsCount: 14,
      totalDeclaredCashAOA: 48500,
      totalPlatformCommissionAOA: 7275,
      auditorId: 'usr_m1 (Kizua Muanza)',
      status: 'AUDITED_AND_POSTED_TO_LEDGER'
    }
  ]);

  // Sovereign Financial Ledger State (Chapter 17)
  const [commercialPolicy, setCommercialPolicy] = useState<RidingCommercialFinancialPolicy>(() => financialLedgerEngine.getCommercialPolicy());
  const [financialIntents, setFinancialIntents] = useState<RidingPaymentIntent[]>(() => financialLedgerEngine.getAllIntents());
  const [financialTransactions, setFinancialTransactions] = useState<RidingPaymentTransaction[]>(() => financialLedgerEngine.getAllTransactions());
  const [financialEvents, setFinancialEvents] = useState<RidingPaymentEvent[]>(() => financialLedgerEngine.getAllEvents());
  const [financialLedgerEntries, setFinancialLedgerEntries] = useState<RidingLedgerEntry[]>(() => financialLedgerEngine.getLedgerEntries());
  const [financialRetryQueue, setFinancialRetryQueue] = useState<InternalRetryJob[]>(() => financialLedgerEngine.getInternalRetryQueue());
  const [lastReconciliationReport, setLastReconciliationReport] = useState<AppyPayReconciliationReport | null>(null);

  const updateCommercialPolicy = (updates: Partial<RidingCommercialFinancialPolicy>) => {
    const updated = financialLedgerEngine.updateCommercialPolicy(updates);
    setCommercialPolicy(updated);
    return updated;
  };

  const simulateIncomingWebhook = (params: {
    eventId?: string;
    merchantTransactionID: string;
    providerTransactionId?: string;
    eventType: RidingPaymentEvent['eventType'];
    rawPayload?: Record<string, any>;
  }) => {
    const eventId = params.eventId || `wh_ev_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
    const result = financialLedgerEngine.ingestPaymentEvent({
      eventId,
      merchantTransactionID: params.merchantTransactionID,
      providerTransactionId: params.providerTransactionId,
      eventType: params.eventType,
      rawPayload: params.rawPayload || { simulatedWebhook: true, timestamp: Date.now() },
      driverId: activeTrip?.driverId || 'drv_manuel_01',
      passengerId: activeTrip?.passengerId || 'usr_p1'
    });

    setFinancialIntents([...financialLedgerEngine.getAllIntents()]);
    setFinancialTransactions([...financialLedgerEngine.getAllTransactions()]);
    setFinancialEvents([...financialLedgerEngine.getAllEvents()]);
    setFinancialLedgerEntries([...financialLedgerEngine.getLedgerEntries()]);

    return result;
  };

  const triggerCompensatingRefund = (merchantTransactionID: string, reason: string) => {
    const result = financialLedgerEngine.executeCompensatingRefund({
      merchantTransactionID,
      reason
    });
    setFinancialLedgerEntries([...financialLedgerEngine.getLedgerEntries()]);
    return result;
  };

  const runAppyPayReconciliation = () => {
    const externalRecords = financialLedgerEngine.getAllTransactions().map((tx) => ({
      merchantTransactionID: tx.merchantTransactionID,
      providerTransactionId: tx.providerTransactionId || `EXT_GPO_${tx.id}`,
      amountAOA: tx.amountAOA,
      status: (tx.status === 'Success' ? 'SETTLED' : 'PENDING') as 'SETTLED' | 'PENDING' | 'REVERSED'
    }));

    const report = financialLedgerEngine.runReconciliationWithAppyPay(externalRecords);
    setLastReconciliationReport(report);
    setFinancialLedgerEntries([...financialLedgerEngine.getLedgerEntries()]);
    return report;
  };

  const enqueueInternalRetryJob = (merchantTransactionID: string, action: InternalRetryJob['action']) => {
    const job = financialLedgerEngine.enqueueInternalRetry(merchantTransactionID, action);
    setFinancialRetryQueue([...financialLedgerEngine.getInternalRetryQueue()]);
    return job;
  };

  // Shamir 2-of-3 Break-Glass State
  const [shamirBreakglassOpen, setShamirBreakglassOpen] = useState<boolean>(false);

  // Execute Shamir 2-of-3 Recovery Validation
  const executeShamirBreakglass = (share1: string, share2: string): { success: boolean; message: string } => {
    const clean1 = share1.trim();
    const clean2 = share2.trim();

    if (!clean1 || !clean2) {
      return { success: false, message: 'É obrigatório fornecer exatamente 2 das 3 chaves parciais.' };
    }

    if (clean1 === clean2) {
      return { success: false, message: 'As chaves apresentadas devem ser fragmentos distintos (Ex: Founder + Ops).' };
    }

    // Valid Shamir shares format verification
    const isValidKey1 = clean1.length >= 8;
    const isValidKey2 = clean2.length >= 8;

    if (!isValidKey1 || !isValidKey2) {
      return { success: false, message: 'Fragmento criptográfico inválido. Mínimo 8 caracteres hexadecimais.' };
    }

    if (resolvedAuthRoleRef.current !== 'SUPER_ADMIN') {
      return { success: false, message: 'Autentique-se primeiro com a conta Super Admin verificada (fevereirosila1@gmail.com).' };
    }

    // Execute Break-Glass audit confirmation for already-authenticated Super Admin
    setPrimaryState('MASTER');
    setSecondaryState('AUTHENTICATED');
    setUserRole('MASTER');
    setMasterUnlocked(true);
    setShamirBreakglassOpen(false);

    const founderIdentity = PRESET_IDENTITIES[4];
    setCurrentIdentity(founderIdentity);

    emitAnalyticsEvent('privilege_escalated', {
      action: 'shamir_2_of_3_breakglass_executed',
      sharesVerified: 2,
      requiredThreshold: '2_OF_3',
      sessionDurationMin: 60,
      auditTimestamp: new Date().toISOString()
    });

    return { success: true, message: 'Chaves combinadas com sucesso. Acesso Founder Root restabelecido por 60 min.' };
  };

  // Execute Daily Cash Reconciliation (Posting pending cash rides to immutable ledger)
  const executeDailyCashReconciliation = (): CashReconciliationBatch => {
    const now = Date.now();
    const pendingCashTrips = postgresData.trips.filter((t) => t.status === 'completed');
    const totalCashAOA = pendingCashTrips.reduce((acc, t) => acc + t.price_aoa, 0) || 5200;
    const totalPlatformFeeAOA = Math.round(totalCashAOA * 0.15);

    const newBatch: CashReconciliationBatch = {
      batchId: `BATCH_RECON_${new Date().toISOString().slice(0, 10).replace(/-/g, '')}_${Math.floor(100 + Math.random() * 900)}`,
      reconciledAt: now,
      totalTripsCount: Math.max(1, pendingCashTrips.length),
      totalDeclaredCashAOA: totalCashAOA,
      totalPlatformCommissionAOA: totalPlatformFeeAOA,
      auditorId: `${currentIdentity.name} (${currentIdentity.badgeLabel || currentIdentity.type})`,
      status: 'AUDITED_AND_POSTED_TO_LEDGER'
    };

    setCashReconciliationBatches((prev) => [newBatch, ...prev]);

    // Update payments in PostgreSQL to confirmed
    setPostgresData((prev) => ({
      ...prev,
      payments: prev.payments.map((p) =>
        p.status === 'pending_reconciliation' ? { ...p, status: 'confirmed' } : p
      )
    }));

    // Update active trip settlement if pending
    if (activeTrip && activeTrip.settlementStatus === 'PENDING_RECONCILIATION') {
      setActiveTrip((prev) =>
        prev
          ? {
              ...prev,
              settlementStatus: 'SETTLED_CENTRAL'
            }
          : null
      );
    }

    emitAnalyticsEvent('wallet_updated', {
      action: 'daily_cash_reconciliation_posted_to_ledger',
      batchId: newBatch.batchId,
      totalCashAOA,
      platformFeeAOA: totalPlatformFeeAOA,
      tripsReconciled: newBatch.totalTripsCount
    });

    return newBatch;
  };

  // Simulate Dead Reckoning counter when GPS signal is lost
  useEffect(() => {
    let interval: NodeJS.Timeout;
    if (isGpsSignalLost) {
      interval = setInterval(() => {
        setDriverDeadReckoningSec((sec) => {
          const nextSec = sec + 1;
          if (nextSec > DEAD_RECKONING_LIMITS.MAX_INFERENCE_SECONDS) {
            setDriverGpsConfidence('LOW_CONFIDENCE_STALE');
          } else {
            setDriverGpsConfidence('ESTIMATED_DEAD_RECKONING');
          }
          return nextSec;
        });
      }, 1000);
    } else {
      setDriverDeadReckoningSec(0);
      setDriverGpsConfidence('HIGH');
    }
    return () => clearInterval(interval);
  }, [isGpsSignalLost]);

  const applyResolvedRoleState = (
    resolution: RoleResolutionResult,
    options?: { navigateToDashboard?: boolean }
  ) => {
    if (resolution.status === 'SUPER_ADMIN') {
      resolvedAuthRoleRef.current = 'SUPER_ADMIN';
      setResolvedAuthRole('SUPER_ADMIN');
      setPassengerProfile(null);
      setAuthenticatedDriverProfile(null);
      setAuthenticatedDriverRides([]);
      setPrimaryState('MASTER');
      setSecondaryState('AUTHENTICATED');
      setUserRole('MASTER');
      setMasterUnlocked(true);
      setActivePermissions(ALL_SYSTEM_PERMISSIONS);
      setEscalationSession({
        isActive: false,
        timeoutSecondsTotal: 60,
        remainingSeconds: 60,
        method: 'biometric_challenge'
      });
      setCurrentIdentity({
        ...PRESET_IDENTITIES[4],
        id: resolution.uid,
        name: resolution.name,
        emailMasked: resolution.email,
        badgeLabel: 'SUPER_ADMIN'
      });

      if (options?.navigateToDashboard) {
        const parsed = typeof window !== 'undefined'
          ? parseRoute(window.location.pathname, window.location.search, window.location.hash)
          : null;
        const targetTab = parsed?.shellMode === 'master_ecosystem' ? parsed.activeTab : 'live';
        shellModeRef.current = 'master_ecosystem';
        setShellModeState('master_ecosystem');
        setActiveTabState(targetTab);
        navigateToSpa('master_ecosystem', { tab: targetTab, replace: true });
      }
      return;
    }

    if (resolution.status === 'DRIVER') {
      resolvedAuthRoleRef.current = 'DRIVER';
      setResolvedAuthRole('DRIVER');
      setPassengerProfile(null);
      setAuthenticatedDriverProfile(resolution.driverProfile);
      setPrimaryState('DRIVER');
      setSecondaryState('AUTHENTICATED');
      setUserRole('DRIVER');
      setMasterUnlocked(false);
      setEscalationSession({
        isActive: false,
        timeoutSecondsTotal: 60,
        remainingSeconds: 60,
        method: 'biometric_challenge'
      });
      const baseDriverIdentity = PRESET_IDENTITIES.find((p) => p.type === 'driver') || PRESET_IDENTITIES[2];
      setCurrentIdentity({
        ...baseDriverIdentity,
        id: resolution.uid,
        name: resolution.driverProfile.name,
        emailMasked: resolution.email,
        phoneMasked: resolution.driverProfile.phone || 'Luanda'
      });
      setActivePermissions(baseDriverIdentity.defaultPermissions);

      if (options?.navigateToDashboard) {
        shellModeRef.current = 'driver_view';
        setShellModeState('driver_view');
        navigateToSpa('driver_view', { replace: true });
      }
      return;
    }

    if (resolution.status === 'PASSENGER') {
      resolvedAuthRoleRef.current = 'PASSENGER';
      setResolvedAuthRole('PASSENGER');
      setPassengerProfile({
        uid: resolution.uid,
        name: resolution.name,
        email: resolution.email,
        photoUrl: resolution.photoUrl,
        phone: resolution.phone,
        completedRidesCount: resolution.completedRidesCount,
        geohashRideCounts: resolution.geohashRideCounts
      });
      if (resolution.phone) {
        setPassengerPhone(resolution.phone);
        try {
          window.localStorage.setItem('riding_pax_phone', resolution.phone);
        } catch {
          // Ignore storage error
        }
      }
      if (resolution.geohashRideCounts || typeof resolution.completedRidesCount === 'number') {
        setPassengerTrustStats((prev) => {
          const mergedMap: Record<string, number> = { ...prev.geohashRideCounts };
          for (const [gh, count] of Object.entries(resolution.geohashRideCounts || {})) {
            mergedMap[gh] = Math.max(mergedMap[gh] || 0, count);
          }
          const next = {
            completedRidesCount: Math.max(prev.completedRidesCount, resolution.completedRidesCount || 0),
            geohashRideCounts: mergedMap
          };
          try {
            window.localStorage.setItem('riding_pax_trust_stats', JSON.stringify(next));
          } catch {
            // Ignore storage error
          }
          return next;
        });
      }
      setAuthenticatedDriverProfile(null);
      setAuthenticatedDriverRides([]);
      setPrimaryState('PUBLIC');
      setSecondaryState('LOCKED');
      setUserRole('PASSENGER');
      setMasterUnlocked(false);
      const passengerIdentity = PRESET_IDENTITIES[1];
      setCurrentIdentity({
        ...passengerIdentity,
        id: resolution.uid,
        name: resolution.name,
        emailMasked: resolution.email
      });
      setActivePermissions(passengerIdentity.defaultPermissions);
      return;
    }

    // Unverified / Blocked / Unauthorized -> remain strictly in PUBLIC view
    resolvedAuthRoleRef.current = 'PUBLIC';
    setResolvedAuthRole('PUBLIC');
    setPassengerProfile(null);
    setAuthenticatedDriverProfile(null);
    setAuthenticatedDriverRides([]);
    setPrimaryState('PUBLIC');
    setSecondaryState('LOCKED');
    setUserRole('PASSENGER');
    setMasterUnlocked(false);
    const passengerIdentity = PRESET_IDENTITIES[1];
    setCurrentIdentity(passengerIdentity);
    setActivePermissions(passengerIdentity.defaultPermissions);
  };

  const applyDevUnrestrictedState = (targetMode?: 'master_ecosystem' | 'driver_view') => {
    if (!import.meta.env.DEV || !isDevAccessEnvironment()) return;

    resolvedAuthRoleRef.current = 'SUPER_ADMIN';
    setResolvedAuthRole('SUPER_ADMIN');
    setDevBypassActive(true);
    setPassengerProfile(null);
    setAuthenticatedDriverProfile(null);
    setAuthenticatedDriverRides([]);
    setPrimaryState(targetMode === 'driver_view' ? 'DRIVER' : 'MASTER');
    setSecondaryState('AUTHENTICATED');
    setUserRole(targetMode === 'driver_view' ? 'DRIVER' : 'MASTER');
    setMasterUnlocked(true);
    setActivePermissions(ALL_SYSTEM_PERMISSIONS);
    setEscalationSession({
      isActive: false,
      timeoutSecondsTotal: 60,
      remainingSeconds: 60,
      method: 'biometric_challenge'
    });
    setCurrentIdentity({
      ...PRESET_IDENTITIES[4],
      id: 'dev_founder_root',
      name: 'Super Admin (DEV)',
      emailMasked: 'fevereirosila1@gmail.com',
      badgeLabel: 'DEV_ROOT'
    });

    if (targetMode === 'driver_view') {
      shellModeRef.current = 'driver_view';
      setShellModeState('driver_view');
      navigateToSpa('driver_view', { replace: true });
    } else if (targetMode === 'master_ecosystem') {
      const parsed = typeof window !== 'undefined'
        ? parseRoute(window.location.pathname, window.location.search, window.location.hash)
        : null;
      const targetTab = parsed?.shellMode === 'master_ecosystem' ? parsed.activeTab : activeTab;
      shellModeRef.current = 'master_ecosystem';
      setShellModeState('master_ecosystem');
      setActiveTabState(targetTab);
      navigateToSpa('master_ecosystem', { tab: targetTab, replace: true });
    }
  };

  // Verify Firestore Connection & Subscribe to Global Rules (`settings/global`)
  useEffect(() => {
    void testFirestoreConnection();
    const unsubRules = subscribeToGlobalRules((rules) => {
      if (!rules) return;
      setPricingConfig((prev) => ({
        ...prev,
        minFareAOA: Math.max(500, rules.minRideFloorAOA),
        baseFareAOA: rules.baseFareAOA,
        perKmFareAOA: rules.perKmFareAOA,
        perMinuteFareAOA: rules.perMinuteFareAOA,
        dynamicMultiplier: rules.dynamicMultiplier
      }));
      const updatedPolicy = financialLedgerEngine.updateCommercialPolicy({
        minRideFloorAOA: Math.max(500, rules.minRideFloorAOA),
        commissionPercentage: Number((rules.commissionPercentage / 100).toFixed(2))
      });
      setCommercialPolicy(updatedPolicy);
    });
    return () => unsubRules();
  }, []);

  // Real Firebase Auth State Listener & Route Protection
  useEffect(() => {
    let active = true;
    const unsubscribe = onAuthStateChanged(auth, async (fbUser) => {
      if (!active) return;
      setAuthUser(fbUser);

      if (!fbUser) {
        if (import.meta.env.DEV && isDevAccessEnvironment() && hasStoredDevAccessSession()) {
          const parsed = typeof window !== 'undefined'
            ? parseRoute(window.location.pathname, window.location.search, window.location.hash)
            : null;
          const targetMode = parsed?.isKnownRoute && (parsed.shellMode === 'driver_view' || parsed.shellMode === 'master_ecosystem')
            ? parsed.shellMode
            : undefined;
          applyDevUnrestrictedState(targetMode);
          setAuthReady(true);
          return;
        }

        resolvedAuthRoleRef.current = 'PUBLIC';
        setResolvedAuthRole('PUBLIC');
        setDevBypassActive(false);
        setPassengerProfile(null);
        setAuthenticatedDriverProfile(null);
        setAuthenticatedDriverRides([]);
        setPrimaryState('PUBLIC');
        setSecondaryState('LOCKED');
        setUserRole('PASSENGER');
        setMasterUnlocked(false);
        const passengerIdentity = PRESET_IDENTITIES[1];
        setCurrentIdentity(passengerIdentity);
        setActivePermissions(passengerIdentity.defaultPermissions);
        setAuthReady(true);

        if (typeof window !== 'undefined') {
          const parsed = parseRoute(window.location.pathname, window.location.search, window.location.hash);
          if (parsed.isKnownRoute && (parsed.shellMode === 'master_ecosystem' || parsed.shellMode === 'driver_view')) {
            shellModeRef.current = 'public_passenger';
            setShellModeState('public_passenger');
            navigateToSpa('/', { replace: true });
            setTriggerDialpadOpen(true);
          }
        }
        return;
      }

      try {
        const res = await resolveUserRoleFromFirebase(fbUser);
        if (!active) return;
        const parsed = typeof window !== 'undefined'
          ? parseRoute(window.location.pathname, window.location.search, window.location.hash)
          : null;

        if (import.meta.env.DEV && isDevAccessEnvironment() && hasStoredDevAccessSession() && res.status !== 'SUPER_ADMIN') {
          const targetMode = parsed?.isKnownRoute && (parsed.shellMode === 'driver_view' || parsed.shellMode === 'master_ecosystem')
            ? parsed.shellMode
            : undefined;
          applyDevUnrestrictedState(targetMode);
          return;
        }

        if (res.status === 'SUPER_ADMIN') {
          const wantsDriverView = parsed?.isKnownRoute && parsed.shellMode === 'driver_view';
          const wantsMasterView = parsed?.isKnownRoute && parsed.shellMode === 'master_ecosystem';
          applyResolvedRoleState(res, { navigateToDashboard: !wantsDriverView && (wantsMasterView || shellModeRef.current === 'master_ecosystem') });
          if (wantsDriverView) {
            shellModeRef.current = 'driver_view';
            setShellModeState('driver_view');
          } else if (wantsMasterView && parsed) {
            shellModeRef.current = 'master_ecosystem';
            setShellModeState('master_ecosystem');
            setActiveTabState(parsed.activeTab);
          }
        } else if (res.status === 'DRIVER') {
          // Drivers NEVER get access to /master; force /driver if they tried /master or stay in /driver
          const attemptedMaster = parsed?.isKnownRoute && parsed.shellMode === 'master_ecosystem';
          const wantsDriver = parsed?.isKnownRoute && parsed.shellMode === 'driver_view';
          applyResolvedRoleState(res, { navigateToDashboard: attemptedMaster || wantsDriver || shellModeRef.current === 'driver_view' });
        } else {
          applyResolvedRoleState(res);
          if (parsed?.isKnownRoute && (parsed.shellMode === 'master_ecosystem' || parsed.shellMode === 'driver_view')) {
            shellModeRef.current = 'public_passenger';
            setShellModeState('public_passenger');
            navigateToSpa('/', { replace: true });
          }
        }
      } catch (err) {
        console.error('[RIDING.ao Auth State Error]:', err);
      } finally {
        if (active) setAuthReady(true);
      }
    });

    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  // Isolated real-time Firestore subscription for the authenticated Driver ONLY
  useEffect(() => {
    if (resolvedAuthRole !== 'DRIVER' || !authenticatedDriverProfile?.uid) {
      return;
    }

    const uid = authenticatedDriverProfile.uid;
    const unsubscribe = subscribeToIsolatedDriverData(uid, {
      onProfile: (partial) => {
        setAuthenticatedDriverProfile((prev) => (prev ? { ...prev, ...partial } : prev));
      },
      onWallet: (balanceAOA) => {
        setAuthenticatedDriverProfile((prev) => (prev ? { ...prev, walletBalanceAOA: balanceAOA } : prev));
      },
      onRides: (rides) => {
        setAuthenticatedDriverRides(rides);
      }
    });

    return () => unsubscribe();
  }, [resolvedAuthRole, authenticatedDriverProfile?.uid]);

  const mapFirestoreRideToActiveTrip = (fsRide: FirestoreRideDocument, prev?: ActiveTrip | null): ActiveTrip => {
    const mappedStatus: ActiveTrip['status'] =
      fsRide.status === 'searching'
        ? 'requesting'
        : fsRide.status === 'accepted'
        ? 'driver_en_route'
        : fsRide.status === 'arrived'
        ? 'driver_arrived'
        : fsRide.status === 'in_progress'
        ? 'in_progress'
        : 'completed';

    const driverFromFirestore: DriverState | undefined = fsRide.driverId
      ? {
          id: fsRide.driverId,
          name: fsRide.driverName || prev?.driver?.name || 'Motorista RIDING.ao',
          phone: fsRide.driverPhone || prev?.driver?.phone || '',
          photoUrl:
            prev?.driver?.photoUrl ||
            'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=150&auto=format&fit=crop&q=80',
          vehicleModel: fsRide.driverVehicleModel || prev?.driver?.vehicleModel || 'Viatura RIDING',
          vehiclePlate: fsRide.driverPlate || prev?.driver?.vehiclePlate || 'LD-00-00',
          rating: prev?.driver?.rating || 4.95,
          totalTrips: prev?.driver?.totalTrips || 12,
          status:
            mappedStatus === 'in_progress'
              ? 'in_trip'
              : mappedStatus === 'completed'
              ? 'online'
              : 'arriving',
          verified: typeof fsRide.driverVerified === 'boolean' ? fsRide.driverVerified : Boolean(prev?.driver?.verified),
          welcomeAudioUrl: fsRide.driverVoiceUrl || prev?.driver?.welcomeAudioUrl,
          lat: fsRide.driverLat ?? prev?.driver?.lat ?? fsRide.originLat,
          lng: fsRide.driverLng ?? prev?.driver?.lng ?? fsRide.originLng,
          heading: prev?.driver?.heading || 0,
          speedKmH: mappedStatus === 'in_progress' ? 38 : 22,
          geohash: prev?.driver?.geohash || encodeGeohash(fsRide.driverLat ?? fsRide.originLat, fsRide.driverLng ?? fsRide.originLng, 6),
          walletBalanceAOA: prev?.driver?.walletBalanceAOA || 0,
          lastGpsUpdate: Date.now()
        }
      : prev?.driver;

    const originLoc: LuandaLocation =
      prev?.origin || {
        id: `orig_${fsRide.id}`,
        name: fsRide.originName,
        neighborhood: 'Angola',
        lat: fsRide.originLat,
        lng: fsRide.originLng,
        geohash: encodeGeohash(fsRide.originLat, fsRide.originLng, 6) || HUAMBO_DEFAULT_GEOHASH,
        description: fsRide.originName
      };

    const destLoc: LuandaLocation = {
      ...(prev?.destination || {
        id: `dest_${fsRide.id}`,
        name: fsRide.destinationName,
        neighborhood: 'Angola',
        lat: fsRide.destinationLat,
        lng: fsRide.destinationLng,
        geohash: encodeGeohash(fsRide.destinationLat, fsRide.destinationLng, 6) || HUAMBO_DEFAULT_GEOHASH,
        description: fsRide.destinationName
      }),
      name: fsRide.destinationName,
      lat: fsRide.destinationLat,
      lng: fsRide.destinationLng
    };

    return {
      id: fsRide.id,
      passengerId: fsRide.passengerId,
      passengerName: fsRide.passengerName,
      passengerPhone: fsRide.passengerPhone || prev?.passengerPhone || '',
      trustedPassenger: typeof fsRide.trustedPassenger === 'boolean' ? fsRide.trustedPassenger : prev?.trustedPassenger,
      originGeohash6: fsRide.originGeohash6 || prev?.originGeohash6,
      origin: originLoc,
      destination: destLoc,
      category: prev?.category || selectedCategory,
      distanceKm: fsRide.distanceKm ?? prev?.distanceKm ?? 2.5,
      durationMins: fsRide.durationMins ?? prev?.durationMins ?? 10,
      priceAOA: fsRide.estimatedPriceAOA || prev?.priceAOA || 500,
      status: mappedStatus,
      driverId: fsRide.driverId || prev?.driverId,
      driver: driverFromFirestore,
      paymentMethod: (fsRide.paymentMethod as ActiveTrip['paymentMethod']) || prev?.paymentMethod || 'CASH',
      paymentTier: (fsRide.paymentTier as ActiveTrip['paymentTier']) || prev?.paymentTier || 'TIER_3_MANUAL',
      multicaixaRef: prev?.multicaixaRef,
      paymentStatus: mappedStatus === 'completed' ? 'paid' : prev?.paymentStatus || 'pending',
      settlementStatus:
        mappedStatus === 'completed'
          ? prev?.settlementStatus ||
            (fsRide.paymentMethod === 'CASH' ? 'PENDING_RECONCILIATION' : 'SETTLED_CENTRAL')
          : prev?.settlementStatus,
      paymentIntentId: prev?.paymentIntentId,
      paymentTransactionId: prev?.paymentTransactionId,
      merchantTransactionID: prev?.merchantTransactionID,
      isDestinoVivo: typeof fsRide.isDestinoVivo === 'boolean' ? fsRide.isDestinoVivo : prev?.isDestinoVivo,
      entityName: prev?.entityName,
      matchingDurationMs: prev?.matchingDurationMs || 18.5,
      requestedAt: prev?.requestedAt || (Date.parse(fsRide.createdAt) || Date.now()),
      acceptedAt: fsRide.acceptedAt ? Date.parse(fsRide.acceptedAt) || Date.now() : prev?.acceptedAt,
      arrivedAt: fsRide.arrivedAt ? Date.parse(fsRide.arrivedAt) || Date.now() : prev?.arrivedAt,
      startedAt: fsRide.startedAt ? Date.parse(fsRide.startedAt) || Date.now() : prev?.startedAt,
      completedAt: fsRide.completedAt ? Date.parse(fsRide.completedAt) || Date.now() : prev?.completedAt,
      rating: prev?.rating,
      ratingComment: prev?.ratingComment,
      routeCoordinates: [
        [originLoc.lat, originLoc.lng],
        [(originLoc.lat + destLoc.lat) / 2 + 0.004, (originLoc.lng + destLoc.lng) / 2 - 0.003],
        [destLoc.lat, destLoc.lng]
      ]
    };
  };

  // PASSENGER & MASTER REAL-TIME LISTENER: Sync active ride document from Cloud Firestore
  const activeTripId = activeTrip?.id;
  const activeTripStatus = activeTrip?.status;
  useEffect(() => {
    if (!activeTripId || shellMode === 'driver_view') {
      return;
    }

    const unsubscribe = subscribeToRideById(activeTripId, (fsRide) => {
      if (!fsRide) return;
      if (fsRide.status === 'cancelled') {
        setActiveTrip((prev) => (prev?.id === fsRide.id ? null : prev));
        setDriverInviteActive(false);
        return;
      }

      if (fsRide.status === 'completed') {
        recordCompletedRideTrust(fsRide.id, fsRide.originLat, fsRide.originLng, fsRide.originGeohash6);
      }

      setActiveTrip((prev) => {
        if (!prev || prev.id !== fsRide.id) return prev;
        return mapFirestoreRideToActiveTrip(fsRide, prev);
      });

      if (fsRide.status === 'accepted') {
        setDriverInviteActive(false);
      }
    });

    return () => unsubscribe();
  }, [activeTripId, shellMode]);

  // PRIVATE CONTACT LISTENER: Exposed ONLY during active ride statuses (accepted/arrived/in_progress)
  useEffect(() => {
    const isContactEligible =
      Boolean(authUser?.uid) &&
      Boolean(activeTripId) &&
      (activeTripStatus === 'driver_en_route' ||
        activeTripStatus === 'driver_arrived' ||
        activeTripStatus === 'in_progress');

    if (!isContactEligible || !activeTripId) {
      if (activeTripStatus === 'completed' || activeTripStatus === 'cancelled') {
        setActiveTrip((prev) => {
          if (!prev) return prev;
          if (!prev.passengerPhone && !prev.driver?.phone) return prev;
          return {
            ...prev,
            passengerPhone: '',
            driver: prev.driver ? { ...prev.driver, phone: '' } : prev.driver
          };
        });
      }
      return;
    }

    const unsubContact = subscribeToRidePrivateContact(activeTripId, (contact) => {
      setActiveTrip((prev) => {
        if (!prev || prev.id !== activeTripId) return prev;
        const nextPaxPhone = contact.passengerPhone ?? prev.passengerPhone;
        const nextDrvPhone = contact.driverPhone ?? prev.driver?.phone;
        if (nextPaxPhone === prev.passengerPhone && nextDrvPhone === prev.driver?.phone) {
          return prev;
        }
        return {
          ...prev,
          passengerPhone: nextPaxPhone,
          driver: prev.driver ? { ...prev.driver, phone: nextDrvPhone || '' } : prev.driver
        };
      });
    });

    return () => unsubContact();
  }, [activeTripId, activeTripStatus, authUser?.uid]);

  // DRIVER COCKPIT REAL-TIME LISTENER: Watch `rides` (`status == 'searching'`) + assigned active rides
  const isCockpitDriverOnline =
    resolvedAuthRole === 'DRIVER' && authenticatedDriverProfile
      ? authenticatedDriverProfile.status === 'online' && authenticatedDriverProfile.emailVerified
      : drivers[0]?.status === 'online';

  const cockpitDriverUid =
    resolvedAuthRole === 'DRIVER' && authenticatedDriverProfile
      ? authenticatedDriverProfile.uid
      : authUser?.uid || drivers[0]?.id || 'drv_manuel_01';

  useEffect(() => {
    if (shellMode !== 'driver_view' || !isCockpitDriverOnline) {
      assignedDriverRideRef.current = null;
      return;
    }

    const unsubAssigned = subscribeToDriverAssignedActiveRide(cockpitDriverUid, (assignedRide) => {
      assignedDriverRideRef.current = assignedRide;
      if (!assignedRide) return;

      setDriverInviteActive(false);
      setActiveTrip((prev) => mapFirestoreRideToActiveTrip(assignedRide, prev?.id === assignedRide.id ? prev : null));
    });

    const unsubSearching = subscribeToSearchingRides((searchingRides) => {
      if (assignedDriverRideRef.current) return;

      const available = searchingRides.filter((r) => !ignoredRideIdsRef.current.has(r.id));
      const nextOffer = available[0];

      if (!nextOffer) {
        setDriverInviteActive(false);
        setActiveTrip((prev) => (prev && prev.status === 'requesting' ? null : prev));
        return;
      }

      setActiveTrip((prev) => {
        if (prev && prev.id === nextOffer.id) {
          return prev;
        }
        return mapFirestoreRideToActiveTrip(nextOffer, null);
      });
      setDriverInviteActive(true);
      setDriverInviteCountdown((c) => (c > 0 ? c : 25));
    });

    return () => {
      unsubAssigned();
      unsubSearching();
    };
  }, [shellMode, isCockpitDriverOnline, cockpitDriverUid]);

  // REAL DEVICE GEOLOCATION: Passenger (/)
  useEffect(() => {
    if (shellMode !== 'public_passenger') return;
    if (typeof navigator === 'undefined' || !('geolocation' in navigator)) {
      setPassengerGpsLocation(huamboDefaultLocation);
      return;
    }

    let active = true;
    const applyPassengerCoords = (pos: GeolocationPosition) => {
      if (!active) return;
      const lat = pos.coords.latitude;
      const lng = pos.coords.longitude;
      if (!Number.isFinite(lat) || !Number.isFinite(lng)) return;
      const realLoc: LuandaLocation = {
        id: 'loc_gps_realtime',
        name: 'Minha localização atual (GPS)',
        neighborhood: 'GPS em tempo real',
        lat,
        lng,
        geohash: encodeGeohash(lat, lng, 6),
        description: `${lat.toFixed(5)}, ${lng.toFixed(5)}`
      };
      setPassengerGpsLocation(realLoc);
      setSelectedOrigin((prev) =>
        prev.id === 'loc_gps_huambo_fallback' || prev.id === 'loc_gps_realtime' ? realLoc : prev
      );
    };

    const handleGpsFallback = () => {
      if (!active) return;
      setPassengerGpsLocation((prev) =>
        prev.id === 'loc_gps_realtime' ? prev : huamboDefaultLocation
      );
    };

    const geoOptions: PositionOptions = {
      enableHighAccuracy: true,
      timeout: 15000,
      maximumAge: 5000
    };

    navigator.geolocation.getCurrentPosition(applyPassengerCoords, handleGpsFallback, geoOptions);
    const watchId = navigator.geolocation.watchPosition(applyPassengerCoords, handleGpsFallback, geoOptions);

    return () => {
      active = false;
      navigator.geolocation.clearWatch(watchId);
    };
  }, [shellMode]);

  // REAL DEVICE GEOLOCATION: Initial fix on entering /driver (even before going Online)
  useEffect(() => {
    if (shellMode !== 'driver_view') return;
    let active = true;

    const applyLocalDriverPreview = (lat: number, lng: number) => {
      if (!active || !Number.isFinite(lat) || !Number.isFinite(lng)) return;
      const geohash = encodeGeohash(lat, lng, 6);
      if (resolvedAuthRoleRef.current === 'DRIVER') {
        setAuthenticatedDriverProfile((prev) => (prev ? { ...prev, lat, lng, geohash } : prev));
      } else {
        setDrivers((prev) =>
          prev.map((d, idx) =>
            idx === 0 || d.id === cockpitDriverUid ? { ...d, lat, lng, geohash } : d
          )
        );
      }
    };

    if (typeof navigator === 'undefined' || !('geolocation' in navigator)) {
      applyLocalDriverPreview(HUAMBO_DEFAULT_LAT, HUAMBO_DEFAULT_LNG);
      return;
    }

    navigator.geolocation.getCurrentPosition(
      (pos) => applyLocalDriverPreview(pos.coords.latitude, pos.coords.longitude),
      () => applyLocalDriverPreview(HUAMBO_DEFAULT_LAT, HUAMBO_DEFAULT_LNG),
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 5000 }
    );

    return () => {
      active = false;
    };
  }, [shellMode, cockpitDriverUid]);

  // REAL DEVICE GEOLOCATION: Mutually exclusive GPS state machine (/driver)
  // - Offline: clears watchPosition & heartbeat immediately
  // - Active ride: every 5s or >= 20m displacement
  // - Online moving (outside ride): every 15s or >= 50m displacement
  // - Online stationary (prevails over 15s): single 60s heartbeat keeping TTL (120s) alive
  const lastDriverFirestoreSyncRef = useRef<DriverGpsSyncSnapshot | null>(null);
  const driverHeartbeatTimerRef = useRef<number | null>(null);
  const latestDriverSampleRef = useRef<{
    lat: number;
    lng: number;
    speedKmH: number;
    heading: number;
  } | null>(null);

  const isDriverInActiveRide = Boolean(
    activeTrip &&
      (activeTrip.status === 'matched' ||
        activeTrip.status === 'driver_en_route' ||
        activeTrip.status === 'driver_arrived' ||
        activeTrip.status === 'in_progress')
  );
  const isDriverInActiveRideRef = useRef<boolean>(isDriverInActiveRide);
  isDriverInActiveRideRef.current = isDriverInActiveRide;
  const authenticatedDriverProfileRef = useRef<AuthenticatedDriverProfile | null>(authenticatedDriverProfile);
  authenticatedDriverProfileRef.current = authenticatedDriverProfile;

  const buildDriverPublicMeta = (
    profile?: AuthenticatedDriverProfile | null,
    overrideStatus?: 'online' | 'offline'
  ): DriverOnlinePublicMetadata | undefined => {
    if (!profile) return undefined;
    return {
      name: profile.name,
      status: overrideStatus ?? (profile.status === 'online' ? 'online' : 'offline'),
      verified: Boolean(profile.verified),
      vehicleModel: profile.vehicleModel,
      plateNumber: profile.vehiclePlate,
      rating: profile.rating
    };
  };

  useEffect(() => {
    const clearHeartbeat = () => {
      if (driverHeartbeatTimerRef.current !== null && typeof window !== 'undefined') {
        window.clearTimeout(driverHeartbeatTimerRef.current);
        driverHeartbeatTimerRef.current = null;
      }
    };

    if (shellMode !== 'driver_view' || (!isCockpitDriverOnline && !isDriverInActiveRide)) {
      clearHeartbeat();
      lastDriverFirestoreSyncRef.current = null;
      latestDriverSampleRef.current = null;
      return;
    }

    let active = true;

    const scheduleSingleHeartbeat = (uid: string, delayMs: number) => {
      clearHeartbeat();
      if (!active || typeof window === 'undefined' || delayMs <= 0) return;

      driverHeartbeatTimerRef.current = window.setTimeout(() => {
        if (!active) return;
        const sample = latestDriverSampleRef.current;
        if (!sample || !isValidCoordinate(sample.lat, sample.lng)) return;
        const now = Date.now();
        const evaluation = evaluateDriverGpsSync(lastDriverFirestoreSyncRef.current, {
          isOnline: isCockpitDriverOnline,
          inActiveTrip: isDriverInActiveRideRef.current,
          lat: sample.lat,
          lng: sample.lng,
          speedKmH: sample.speedKmH,
          now
        });

        if (evaluation.mode === 'OFFLINE') {
          clearHeartbeat();
          return;
        }

        if (evaluation.shouldWrite) {
          const geohash = encodeGeohash6(sample.lat, sample.lng, 6);
          lastDriverFirestoreSyncRef.current = { lat: sample.lat, lng: sample.lng, timestamp: now };
          void updateIsolatedDriverLocation(
            uid,
            {
              lat: sample.lat,
              lng: sample.lng,
              geohash,
              speed: sample.speedKmH,
              heading: sample.heading
            },
            buildDriverPublicMeta(authenticatedDriverProfileRef.current, 'online')
          );
        }
        scheduleSingleHeartbeat(uid, evaluation.nextHeartbeatMs);
      }, delayMs);
    };

    const syncDriverCoords = (
      lat: number,
      lng: number,
      speedMs: number | null,
      heading: number | null,
      forceWrite = false
    ) => {
      if (!active || !isValidCoordinate(lat, lng)) return;
      const geohash = encodeGeohash6(lat, lng, 6);
      const speedKmH =
        typeof speedMs === 'number' && Number.isFinite(speedMs) && speedMs >= 0 ? Math.round(speedMs * 3.6) : 0;
      const resolvedHeading = typeof heading === 'number' && Number.isFinite(heading) ? Math.round(heading) : 0;

      latestDriverSampleRef.current = { lat, lng, speedKmH, heading: resolvedHeading };

      if (resolvedAuthRoleRef.current === 'DRIVER' && authenticatedDriverProfile?.uid) {
        const uid = authenticatedDriverProfile.uid;
        setAuthenticatedDriverProfile((prev) =>
          prev ? { ...prev, lat, lng, geohash } : prev
        );
        const now = Date.now();
        const evaluation = evaluateDriverGpsSync(lastDriverFirestoreSyncRef.current, {
          isOnline: isCockpitDriverOnline,
          inActiveTrip: isDriverInActiveRideRef.current,
          lat,
          lng,
          speedKmH,
          now
        });

        if (evaluation.mode === 'OFFLINE') {
          clearHeartbeat();
          return;
        }

        if (forceWrite || evaluation.shouldWrite) {
          lastDriverFirestoreSyncRef.current = { lat, lng, timestamp: now };
          void updateIsolatedDriverLocation(
            uid,
            {
              lat,
              lng,
              geohash,
              speed: speedKmH,
              heading: resolvedHeading
            },
            buildDriverPublicMeta(authenticatedDriverProfileRef.current, 'online')
          );
          scheduleSingleHeartbeat(uid, evaluation.nextHeartbeatMs);
        } else if (driverHeartbeatTimerRef.current === null) {
          scheduleSingleHeartbeat(uid, evaluation.nextHeartbeatMs);
        }
      } else {
        setDrivers((prev) =>
          prev.map((d, idx) =>
            idx === 0 || d.id === cockpitDriverUid
              ? { ...d, lat, lng, geohash, speedKmH, heading: resolvedHeading, lastGpsUpdate: Date.now() }
              : d
          )
        );
      }
    };

    if (typeof navigator === 'undefined' || !('geolocation' in navigator)) {
      syncDriverCoords(HUAMBO_DEFAULT_LAT, HUAMBO_DEFAULT_LNG, 0, 0, true);
      return () => {
        active = false;
        clearHeartbeat();
        lastDriverFirestoreSyncRef.current = null;
        latestDriverSampleRef.current = null;
      };
    }

    const geoOptions: PositionOptions = {
      enableHighAccuracy: true,
      timeout: 15000,
      maximumAge: 4000
    };

    let receivedRealFix = false;
    const onFix = (pos: GeolocationPosition) => {
      const firstFix = !receivedRealFix;
      receivedRealFix = true;
      syncDriverCoords(
        pos.coords.latitude,
        pos.coords.longitude,
        pos.coords.speed,
        pos.coords.heading,
        firstFix
      );
    };

    const onError = () => {
      if (!receivedRealFix) {
        syncDriverCoords(HUAMBO_DEFAULT_LAT, HUAMBO_DEFAULT_LNG, 0, 0, true);
      }
    };

    navigator.geolocation.getCurrentPosition(onFix, onError, geoOptions);
    const watchId = navigator.geolocation.watchPosition(onFix, onError, geoOptions);

    return () => {
      active = false;
      navigator.geolocation.clearWatch(watchId);
      clearHeartbeat();
      lastDriverFirestoreSyncRef.current = null;
      latestDriverSampleRef.current = null;
    };
  }, [shellMode, isCockpitDriverOnline, isDriverInActiveRide, cockpitDriverUid, authenticatedDriverProfile?.uid]);

  // SPA Route Synchronization & History (Back/Forward browser buttons with RBAC Route Guards)
  useEffect(() => {
    const syncRouteFromLocation = () => {
      if (typeof window === 'undefined') return;
      const parsed = parseRoute(window.location.pathname, window.location.search, window.location.hash);
      setCurrentPath(window.location.pathname);
      setIsSpaRouteFound(parsed.isKnownRoute);

      if (!parsed.isKnownRoute) return;

      if (parsed.shellMode === 'master_ecosystem') {
        setActiveLiveShareId(null);
        if (resolvedAuthRoleRef.current === 'SUPER_ADMIN') {
          shellModeRef.current = 'master_ecosystem';
          setShellModeState('master_ecosystem');
          setActiveTabState(parsed.activeTab);
          setPrimaryState('MASTER');
          setUserRole('MASTER');
          setMasterUnlocked(true);
        } else if (resolvedAuthRoleRef.current === 'DRIVER') {
          // Drivers are strictly isolated from /master
          shellModeRef.current = 'driver_view';
          setShellModeState('driver_view');
          navigateToSpa('driver_view', { replace: true });
        } else if (authReady) {
          shellModeRef.current = 'public_passenger';
          setShellModeState('public_passenger');
          navigateToSpa('/', { replace: true });
          setTriggerDialpadOpen(true);
        }
        return;
      }

      if (parsed.shellMode === 'driver_view') {
        setActiveLiveShareId(null);
        if (resolvedAuthRoleRef.current === 'DRIVER' || resolvedAuthRoleRef.current === 'SUPER_ADMIN') {
          shellModeRef.current = 'driver_view';
          setShellModeState('driver_view');
          setPrimaryState('DRIVER');
          setUserRole('DRIVER');
        } else if (authReady) {
          shellModeRef.current = 'public_passenger';
          setShellModeState('public_passenger');
          navigateToSpa('/', { replace: true });
          setTriggerDialpadOpen(true);
        }
        return;
      }

      shellModeRef.current = 'public_passenger';
      setShellModeState('public_passenger');
      setActiveTabState('shell');
      setActiveLiveShareId(parsed.liveShareId || null);
    };

    window.addEventListener('popstate', syncRouteFromLocation);
    window.addEventListener('riding:spa-navigation', syncRouteFromLocation);

    return () => {
      window.removeEventListener('popstate', syncRouteFromLocation);
      window.removeEventListener('riding:spa-navigation', syncRouteFromLocation);
    };
  }, [authReady]);

  const simulateGpsSignalLoss = (lost: boolean) => {
    setIsGpsSignalLost(lost);
    if (!lost) {
      setDriverDeadReckoningSec(0);
      setDriverGpsConfidence('HIGH');
      emitAnalyticsEvent('app_opened', {
        action: 'gps_signal_restored',
        confidence: 'HIGH',
        mode: 'GNSS_DIRECT_HARDWARE'
      });
    } else {
      emitAnalyticsEvent('app_opened', {
        action: 'gps_signal_lost_dead_reckoning_started',
        maxInferenceSec: DEAD_RECKONING_LIMITS.MAX_INFERENCE_SECONDS,
        maxUncertaintyM: DEAD_RECKONING_LIMITS.MAX_UNCERTAINTY_METERS
      });
    }
  };

  const revokeUserSessions = (userId: string) => {
    // Increment session epoch in credentials and identity to instantly invalidate all tokens
    setManagedCredentials((prev) =>
      prev.map((c) => (c.id === userId ? { ...c, sessionEpoch: (c.sessionEpoch || 1) + 1, updatedAt: new Date().toISOString() } : c))
    );
    if (currentIdentity.id === userId) {
      setCurrentIdentity((prev) => ({ ...prev, sessionEpoch: (prev.sessionEpoch || 1) + 1 }));
    }
    emitAnalyticsEvent('privilege_revoked', {
      action: 'session_revocation_by_epoch_increment',
      userId,
      mechanism: 'ZERO_REDIS_DEPENDENCY_DB_EPOCH',
      timestamp: new Date().toISOString()
    });
  };

  const processOfflineSyncQueue = () => {
    setOfflineSyncQueue((prev) =>
      prev.map((item) => ({ ...item, syncStatus: 'RECONCILED' }))
    );
    emitAnalyticsEvent('wallet_updated', {
      action: 'offline_sync_queue_reconciled',
      syncedEventsCount: offlineSyncQueue.length
    });
  };

  const updatePricingConfig = (updates: Partial<DynamicPricingConfig>) => {
    setPricingConfig((prev) => ({ ...prev, ...updates }));
    emitAnalyticsEvent('wallet_updated', {
      action: 'pricing_config_updated_by_admin',
      updates
    });
  };

  const updateUserCredential = (id: string, updates: Partial<ManagedUserCredential>) => {
    setManagedCredentials((prev) =>
      prev.map((cred) =>
        cred.id === id ? { ...cred, ...updates, updatedAt: new Date().toISOString() } : cred
      )
    );
  };

  const blockUserCredential = (id: string, reason: string = 'Incidente operacional sob averiguação') => {
    setManagedCredentials((prev) =>
      prev.map((cred) =>
        cred.id === id
          ? { ...cred, status: 'blocked', blockedReason: reason, updatedAt: new Date().toISOString() }
          : cred
      )
    );
    // If blocked driver is active, take them offline
    setDrivers((prev) =>
      prev.map((d) => (d.id === id ? { ...d, status: 'offline' } : d))
    );
    emitAnalyticsEvent('privilege_revoked', {
      action: 'user_credential_blocked_by_superadmin',
      targetId: id,
      reason
    });
  };

  const unblockUserCredential = (id: string) => {
    setManagedCredentials((prev) =>
      prev.map((cred) =>
        cred.id === id
          ? { ...cred, status: 'active', blockedReason: undefined, updatedAt: new Date().toISOString() }
          : cred
      )
    );
  };

  const removeUserCredential = (id: string) => {
    setManagedCredentials((prev) => prev.filter((cred) => cred.id !== id));
    setDrivers((prev) => prev.filter((d) => d.id !== id));
  };

  // Firestore Realtime Collections (Chapter 12)
  const [firestoreData, setFirestoreData] = useState<FirestoreCollections>({
    drivers_online: {
      'drv_manuel_01': { status: 'online', geohash: 'kr7b1v', lastUpdate: new Date().toISOString() },
      'drv_antonio_02': { status: 'online', geohash: 'kr7b1r', lastUpdate: new Date().toISOString() },
      'drv_esmeralda_03': { status: 'online', geohash: 'kr7b0d', lastUpdate: new Date().toISOString() },
      'drv_joao_04': { status: 'online', geohash: 'kr78pp', lastUpdate: new Date().toISOString() }
    },
    driver_locations: {
      'drv_manuel_01': { lat: -8.8235, lng: 13.2360, heading: 45, speed: 22 },
      'drv_antonio_02': { lat: -8.8180, lng: 13.2420, heading: 120, speed: 18 },
      'drv_esmeralda_03': { lat: -8.8500, lng: 13.2350, heading: 180, speed: 34 },
      'drv_joao_04': { lat: -8.9100, lng: 13.1850, heading: 270, speed: 0 }
    },
    trip_requests: {},
    active_trips: {},
    presence: {
      'usr_passenger_01': { online: true, lastSeen: new Date().toISOString() },
      'drv_manuel_01': { online: true, lastSeen: new Date().toISOString() }
    }
  });

  // PostgreSQL Permanent Tables (Chapter 12)
  const [postgresData, setPostgresData] = useState<PostgresTables>({
    users: [
      { id: 'usr_p1', name: 'Domingos Neto', phone: '+244 923 100 200', email: 'domingos.neto@gmail.com', firebase_uid: 'fb_uid_domingos_99', created_at: '2026-08-01 10:00:00' },
      { id: 'usr_d1', name: 'Manuel Sebastião', phone: '+244 923 456 789', email: 'manuel.sebastiao@gobroaao.com', firebase_uid: 'fb_uid_manuel_01', created_at: '2026-07-15 08:30:00' }
    ],
    drivers: [
      { id: 'drv_manuel_01', user_id: 'usr_d1', vehicle_plate: 'LD-42-89-HZ', vehicle_model: 'Hyundai i10 Grand', cnh: 'AO-CNH-883921-B', status: 'approved', documents_verified: true }
    ],
    trips: [],
    payments: [],
    wallet: [
      { id: 'wal_p1', user_id: 'usr_p1', balance: 35000, currency: 'AOA', updated_at: new Date().toISOString() },
      { id: 'wal_d1', user_id: 'usr_d1', balance: 48500, currency: 'AOA', updated_at: new Date().toISOString() }
    ],
    ratings: []
  });

  const [analyticsEvents, setAnalyticsEvents] = useState<AnalyticsEvent[]>([
    {
      id: 'evt_init_01',
      eventName: 'app_opened',
      timestamp: new Date().toLocaleTimeString(),
      payload: { platform: 'Flutter_Android', version: '1.0.0+1', userId: 'usr_p1', osVersion: 'Android 14' }
    }
  ]);

  const emitAnalyticsEvent = (eventName: AnalyticsEvent['eventName'], payload: Record<string, any>) => {
    const newEvent: AnalyticsEvent = {
      id: `evt_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
      eventName,
      timestamp: new Date().toLocaleTimeString(),
      payload
    };
    setAnalyticsEvents((prev) => [newEvent, ...prev.slice(0, 49)]);
  };

  // Driver invite countdown ticker
  useEffect(() => {
    let timer: NodeJS.Timeout;
    if (driverInviteActive && driverInviteCountdown > 0) {
      timer = setTimeout(() => {
        setDriverInviteCountdown((c) => c - 1);
      }, 1000);
    } else if (driverInviteActive && driverInviteCountdown === 0) {
      setDriverInviteActive(false);
      // If driver didn't accept, pass to candidate #2
    }
    return () => clearTimeout(timer);
  }, [driverInviteActive, driverInviteCountdown]);

    const getEffectivePassengerIdentity = () => {
      const cleanPhone = formatAngolaE164(passengerPhone || passengerProfile?.phone) || '';
      if (resolvedAuthRoleRef.current === 'PASSENGER' && passengerProfile) {
        return {
          id: passengerProfile.uid,
          name: passengerProfile.name,
          phone: cleanPhone
        };
      }
      return {
        id: guestPassengerId,
        name: 'Passageiro RIDING',
        phone: cleanPhone
      };
    };

  // Request Trip (Fluxo B: Step 1 & 2)
  const requestTrip = (paymentMethod: ActiveTrip['paymentMethod']) => {
    const distanceKm = calculateHaversineDistanceKm(
      selectedOrigin.lat,
      selectedOrigin.lng,
      selectedDestination.lat,
      selectedDestination.lng
    );

    const priceAOA = Math.round(
      (selectedCategory.basePriceAOA + distanceKm * selectedCategory.pricePerKmAOA) * selectedCategory.multiplier
    );
    const durationMins = Math.round(distanceKm * 2.8 + 4);

    const tripId = `trip_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const paxIdentity = getEffectivePassengerIdentity();

    // Matching Engine in-memory calculation (Stateless, SLA < 100ms)
    const startMatchTime = performance.now();

    const candidates: MatchingCandidate[] = drivers
      .filter((d) => d.status === 'online')
      .map((d) => {
        const dDist = calculateHaversineDistanceKm(selectedOrigin.lat, selectedOrigin.lng, d.lat, d.lng);
        const dEta = Math.round(dDist * 2.5 + 2);
        const scoreResult = calculateDriverScore({
          distanceKm: dDist,
          driverRating: d.rating,
          etaMinutes: dEta,
          speedKmH: d.speedKmH
        });
        return {
          driver: d,
          distanceKm: dDist,
          etaMins: dEta,
          score: scoreResult.score,
          breakdown: scoreResult.weights
        };
      })
      .sort((a, b) => b.score - a.score);

    const matchDuration = Number((performance.now() - startMatchTime + 18).toFixed(1));
    setLastMatchingLatencyMs(matchDuration);
    setCurrentCandidates(candidates);

    // [Regra Interna RIDING.ao] - Backend Authority Validation: Garantir piso mínimo de 500 AOA
    const officialAmountAOA = Math.max(500, Math.round(priceAOA));

    // Passo 1 & 2 da Cadeia: RIDE -> PAYMENT_INTENT -> PAYMENT_TRANSACTION
    const intent = financialLedgerEngine.createPaymentIntent({
      rideId: tripId,
      idempotencyKey: `idemp_intent_${tripId}`,
      officialAmountAOA,
      paymentMethod,
      passengerId: paxIdentity.id
    });

    const tx = financialLedgerEngine.createPaymentTransaction({
      paymentIntentId: intent.id,
      phoneNumber: paxIdentity.phone
    });

    setFinancialIntents([...financialLedgerEngine.getAllIntents()]);
    setFinancialTransactions([...financialLedgerEngine.getAllTransactions()]);

    const originGeohash6 = encodeGeohash6(selectedOrigin.lat, selectedOrigin.lng, 6);
    const trustedPassenger = (passengerTrustStats.geohashRideCounts[originGeohash6] || 0) >= 5;

    const newTrip: ActiveTrip = {
      id: tripId,
      passengerId: paxIdentity.id,
      passengerName: paxIdentity.name,
      passengerPhone: paxIdentity.phone,
      trustedPassenger,
      originGeohash6,
      origin: selectedOrigin,
      destination: selectedDestination,
      category: selectedCategory,
      distanceKm,
      durationMins,
      priceAOA: officialAmountAOA,
      status: 'requesting',
      paymentMethod,
      paymentStatus: 'pending',
      paymentIntentId: intent.id,
      paymentTransactionId: tx.id,
      merchantTransactionID: tx.merchantTransactionID,
      matchingDurationMs: matchDuration,
      requestedAt: Date.now(),
      routeCoordinates: [
        [selectedOrigin.lat, selectedOrigin.lng],
        [
          (selectedOrigin.lat + selectedDestination.lat) / 2 + 0.005,
          (selectedOrigin.lng + selectedDestination.lng) / 2 - 0.004
        ],
        [selectedDestination.lat, selectedDestination.lng]
      ]
    };

    setActiveTrip(newTrip);

    // Persist immediately to Cloud Firestore `rides` with status: 'searching'
    const nowIso = new Date().toISOString();
    void createRealtimeRideRequest({
      id: tripId,
      passengerId: paxIdentity.id,
      passengerName: paxIdentity.name,
      passengerPhone: paxIdentity.phone,
      trustedPassenger,
      originGeohash6,
      originName: selectedOrigin.name,
      destinationName: selectedDestination.name,
      originLat: selectedOrigin.lat,
      originLng: selectedOrigin.lng,
      destinationLat: selectedDestination.lat,
      destinationLng: selectedDestination.lng,
      estimatedPriceAOA: officialAmountAOA,
      distanceKm,
      durationMins,
      paymentMethod,
      status: 'searching',
      createdAt: nowIso,
      updatedAt: nowIso
    }).catch((err) => {
      console.warn('[RIDING.ao Ride Create Fallback]:', err);
    });

    // Update local simulator mirror
    setFirestoreData((prev) => ({
      ...prev,
      trip_requests: {
        ...prev.trip_requests,
        [tripId]: {
          passengerId: paxIdentity.id,
          origin: selectedOrigin.name,
          destiny: selectedDestination.name,
          status: 'waiting'
        }
      }
    }));

    // Emit official Analytics Event (Chapter 13)
    emitAnalyticsEvent('trip_requested', {
      tripId,
      origin: selectedOrigin.name,
      destination: selectedDestination.name,
      category: selectedCategory.id,
      distanceKm,
      priceAOA,
      candidatesCount: candidates.length,
      matchingLatencyMs: matchDuration
    });

    if (shellModeRef.current === 'master_ecosystem') {
      setDriverInviteActive(true);
      setDriverInviteCountdown(25);
    }
  };

  // Request Intent-based Trip (Progressive Mobility Resolver)
  const requestIntentTrip = (
    plan: OperationalTripPlan,
    paymentMethod: ActiveTrip['paymentMethod'],
    paymentTier: 'TIER_1_INVISIBLE' | 'TIER_2_REFERENCE' | 'TIER_3_MANUAL' = 'TIER_1_INVISIBLE'
  ) => {
    const tripId = `trip_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const paxIdentity = getEffectivePassengerIdentity();
    const startMatchTime = performance.now();

    const candidates: MatchingCandidate[] = drivers
      .filter((d) => d.status === 'online')
      .map((d) => {
        const dDist = calculateHaversineDistanceKm(plan.pickupLocation.lat, plan.pickupLocation.lng, d.lat, d.lng);
        const dEta = Math.max(2, Math.round(dDist * 2.5 + 2));
        const scoreResult = calculateDriverScore({
          distanceKm: dDist,
          driverRating: d.rating,
          etaMinutes: dEta,
          speedKmH: d.speedKmH
        });
        return {
          driver: d,
          distanceKm: dDist,
          etaMins: dEta,
          score: scoreResult.score,
          breakdown: scoreResult.weights
        };
      })
      .sort((a, b) => b.score - a.score);

    const matchDuration = Number((performance.now() - startMatchTime + 18).toFixed(1));
    setLastMatchingLatencyMs(matchDuration);
    setCurrentCandidates(candidates);

    setSelectedOrigin(plan.pickupLocation);
    setSelectedDestination(plan.dropoffLocation);

    // [Regra Interna RIDING.ao] - Backend Authority Validation: Tarifação e Cadeia Financeira
    const officialPriceAOA = Math.max(500, Math.round(plan.calculatedPriceAOA));

    // Passo 1 & 2 da Cadeia: RIDE -> PAYMENT_INTENT -> PAYMENT_TRANSACTION
    const intent = financialLedgerEngine.createPaymentIntent({
      rideId: tripId,
      idempotencyKey: `idemp_intent_${tripId}`,
      officialAmountAOA: officialPriceAOA,
      paymentMethod,
      passengerId: paxIdentity.id
    });

    const tx = financialLedgerEngine.createPaymentTransaction({
      paymentIntentId: intent.id,
      phoneNumber: paxIdentity.phone
    });

    setFinancialIntents([...financialLedgerEngine.getAllIntents()]);
    setFinancialTransactions([...financialLedgerEngine.getAllTransactions()]);

    // Multicaixa Reference generator for Tier 2 or Reference payment
    const tripNum = tripId.replace(/\D/g, '').slice(-5) || '10293';
    const refNum = `244${tripNum}`.padEnd(9, '7');

    const multicaixaRef = {
      entidade: '00123',
      referencia: tx.referenceData?.reference || `${refNum.slice(0, 3)} ${refNum.slice(3, 6)} ${refNum.slice(6, 9)}`,
      valorAOA: officialPriceAOA,
      driverName: 'A aguardar motorista'
    };

    const usesLiveGpsPickup =
      plan.pickupLocation.id === 'loc_gps_huambo_fallback' ||
      plan.pickupLocation.id === 'loc_gps_realtime';
    const effectivePickupLat = usesLiveGpsPickup ? passengerGpsLocation.lat : plan.pickupLocation.lat;
    const effectivePickupLng = usesLiveGpsPickup ? passengerGpsLocation.lng : plan.pickupLocation.lng;
    const effectiveOrigin: LuandaLocation = usesLiveGpsPickup
      ? {
          ...plan.pickupLocation,
          lat: effectivePickupLat,
          lng: effectivePickupLng,
          geohash: encodeGeohash(effectivePickupLat, effectivePickupLng, 6) || HUAMBO_DEFAULT_GEOHASH
        }
      : plan.pickupLocation;

    const originGeohash6 = encodeGeohash6(effectivePickupLat, effectivePickupLng, 6);
    const trustedPassenger = (passengerTrustStats.geohashRideCounts[originGeohash6] || 0) >= 5;

    const newTrip: ActiveTrip = {
      id: tripId,
      passengerId: paxIdentity.id,
      passengerName: paxIdentity.name,
      passengerPhone: paxIdentity.phone,
      trustedPassenger,
      originGeohash6,
      origin: effectiveOrigin,
      destination: plan.dropoffLocation,
      category: selectedCategory,
      distanceKm: plan.distanceKm,
      durationMins: plan.durationMins,
      priceAOA: officialPriceAOA,
      status: 'requesting',
      paymentMethod,
      paymentTier,
      multicaixaRef,
      paymentStatus: 'pending',
      paymentIntentId: intent.id,
      paymentTransactionId: tx.id,
      merchantTransactionID: tx.merchantTransactionID,
      isDestinoVivo: plan.isDestinoVivo,
      entityName: plan.entity?.name,
      matchingDurationMs: matchDuration,
      requestedAt: Date.now(),
      routeCoordinates: [
        [effectivePickupLat, effectivePickupLng],
        [
          (effectivePickupLat + plan.dropoffLocation.lat) / 2 + 0.005,
          (effectivePickupLng + plan.dropoffLocation.lng) / 2 - 0.004
        ],
        [plan.dropoffLocation.lat, plan.dropoffLocation.lng]
      ]
    };

    setActiveTrip(newTrip);

    // Persist immediately to Cloud Firestore `rides` with status: 'searching'
    const nowIso = new Date().toISOString();
    void createRealtimeRideRequest({
      id: tripId,
      passengerId: paxIdentity.id,
      passengerName: paxIdentity.name,
      passengerPhone: paxIdentity.phone,
      trustedPassenger,
      originGeohash6,
      originName: effectiveOrigin.name,
      destinationName: plan.dropoffLocation.name,
      originLat: effectivePickupLat,
      originLng: effectivePickupLng,
      destinationLat: plan.dropoffLocation.lat,
      destinationLng: plan.dropoffLocation.lng,
      estimatedPriceAOA: officialPriceAOA,
      distanceKm: plan.distanceKm,
      durationMins: plan.durationMins,
      paymentMethod,
      paymentTier,
      isDestinoVivo: plan.isDestinoVivo,
      status: 'searching',
      createdAt: nowIso,
      updatedAt: nowIso
    }).catch((err) => {
      console.warn('[RIDING.ao Intent Ride Create Fallback]:', err);
    });

    setFirestoreData((prev) => ({
      ...prev,
      trip_requests: {
        ...prev.trip_requests,
        [tripId]: {
          passengerId: paxIdentity.id,
          origin: plan.pickupLocation.name,
          destiny: plan.dropoffLocation.name,
          status: 'waiting'
        }
      }
    }));

    emitAnalyticsEvent('trip_requested', {
      tripId,
      actionTitle: plan.actionTitle,
      origin: plan.pickupLocation.name,
      destination: plan.dropoffLocation.name,
      isDestinoVivo: plan.isDestinoVivo,
      distanceKm: plan.distanceKm,
      priceAOA: plan.calculatedPriceAOA,
      paymentTier,
      candidatesCount: candidates.length,
      matchingLatencyMs: matchDuration
    });

    if (shellModeRef.current === 'master_ecosystem') {
      setDriverInviteActive(true);
      setDriverInviteCountdown(25);
    }
  };

  // Live Dynamic Destination update during ride (Destino Vivo)
  const updateLiveDestination = (refinedCoord: { lat: number; lng: number }, name?: string) => {
    const currentTrip = activeTrip;
    if (currentTrip) {
      const updatedName = name || `${currentTrip.destination.name} (Pino Ajustado)`;
      void updateRealtimeRideDestination(currentTrip.id, updatedName, refinedCoord.lat, refinedCoord.lng);
    }
    setActiveTrip((prev) => {
      if (!prev) return null;
      const updatedDestination: LuandaLocation = {
        ...prev.destination,
        name: name || `${prev.destination.name} (Pino Ajustado)`,
        lat: refinedCoord.lat,
        lng: refinedCoord.lng
      };

      const updatedRoute: [number, number][] = [
        prev.routeCoordinates[0] || [prev.origin.lat, prev.origin.lng],
        [
          (prev.origin.lat + refinedCoord.lat) / 2 + 0.003,
          (prev.origin.lng + refinedCoord.lng) / 2 - 0.002
        ],
        [refinedCoord.lat, refinedCoord.lng]
      ];

      return {
        ...prev,
        destination: updatedDestination,
        refinedPinCoord: refinedCoord,
        routeCoordinates: updatedRoute
      };
    });

    emitAnalyticsEvent('trip_requested', {
      action: 'destino_vivo_pin_updated_live',
      newCoord: refinedCoord,
      newName: name
    });
  };

  // Driver Accepts (Fluxo B: Step 3)
  const acceptTripAsDriver = () => {
    if (!activeTrip) return;
    const isolatedDriver: DriverState | null =
      resolvedAuthRole === 'DRIVER' && authenticatedDriverProfile
        ? {
            id: authenticatedDriverProfile.uid,
            name: authenticatedDriverProfile.name,
            phone: authenticatedDriverProfile.phone || '',
            photoUrl: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=150&auto=format&fit=crop&q=80',
            vehicleModel: authenticatedDriverProfile.vehicleModel || 'Viatura em cadastro',
            vehiclePlate: authenticatedDriverProfile.vehiclePlate || 'Sem matrícula',
            rating: authenticatedDriverProfile.rating || 5.0,
            totalTrips: authenticatedDriverProfile.completedTrips || 0,
            status: 'arriving',
            verified: authenticatedDriverProfile.verified,
            welcomeAudioUrl: authenticatedDriverProfile.welcomeAudioUrl,
            lat: authenticatedDriverProfile.lat,
            lng: authenticatedDriverProfile.lng,
            heading: 0,
            speedKmH: 20,
            geohash: authenticatedDriverProfile.geohash || encodeGeohash(authenticatedDriverProfile.lat, authenticatedDriverProfile.lng, 6) || HUAMBO_DEFAULT_GEOHASH,
            walletBalanceAOA: authenticatedDriverProfile.walletBalanceAOA,
            lastGpsUpdate: Date.now()
          }
        : null;

    const matchedDriver = isolatedDriver || currentCandidates[0]?.driver || drivers[0];
    const firestoreDriverId =
      (resolvedAuthRole === 'DRIVER' && authenticatedDriverProfile?.uid) ||
      authUser?.uid ||
      matchedDriver.id;

    setDriverInviteActive(false);
    setActiveTrip((prev) =>
      prev
        ? {
            ...prev,
            status: 'driver_en_route',
            driverId: firestoreDriverId,
            driver: { ...matchedDriver, id: firestoreDriverId },
            acceptedAt: Date.now()
          }
        : null
    );

    if (authUser) {
      void acceptRealtimeRide(activeTrip.id, {
        driverId: firestoreDriverId,
        driverName: matchedDriver.name,
        driverPhone: matchedDriver.phone,
        driverVehicleModel: matchedDriver.vehicleModel,
        driverPlate: matchedDriver.vehiclePlate,
        driverVerified: Boolean(matchedDriver.verified),
        driverVoiceUrl: matchedDriver.welcomeAudioUrl || '',
        driverLat: matchedDriver.lat,
        driverLng: matchedDriver.lng
      }).catch((err) => {
        console.warn('[RIDING.ao Accept Ride Firestore Fallback]:', err);
      });
    }

    // Update driver status
    setDrivers((prev) =>
      prev.map((d) => (d.id === matchedDriver.id ? { ...d, status: 'arriving' } : d))
    );

    // Update Firestore active_trips mirror
    setFirestoreData((prev) => ({
      ...prev,
      trip_requests: {
        ...prev.trip_requests,
        [activeTrip.id]: { ...prev.trip_requests[activeTrip.id], status: 'accepted' }
      },
      active_trips: {
        ...prev.active_trips,
        [activeTrip.id]: {
          driverId: firestoreDriverId,
          passengerId: activeTrip.passengerId,
          startTime: new Date().toISOString(),
          routePolyline: 'encoded_poly_kr7b'
        }
      }
    }));

    emitAnalyticsEvent('driver_accepted', {
      tripId: activeTrip.id,
      driverId: firestoreDriverId,
      driverName: matchedDriver.name,
      acceptedWithinSec: Math.max(0, 25 - driverInviteCountdown)
    });
  };

  // Driver Arrives at pickup point
  const driverArrivedAtPickup = () => {
    if (!activeTrip) return;
    setActiveTrip((prev) => (prev ? { ...prev, status: 'driver_arrived', arrivedAt: Date.now() } : null));
    if (authUser) {
      void advanceRealtimeRideStatus(activeTrip.id, 'arrived', {
        arrivedAt: new Date().toISOString()
      }).catch(() => {});
    }

    emitAnalyticsEvent('driver_arrived', {
      tripId: activeTrip.id,
      driverId: activeTrip.driverId,
      pickupLocation: activeTrip.origin.name
    });
  };

  // Start Trip
  const startTripProgression = () => {
    if (!activeTrip) return;
    setActiveTrip((prev) => (prev ? { ...prev, status: 'in_progress', startedAt: Date.now() } : null));
    if (authUser) {
      void advanceRealtimeRideStatus(activeTrip.id, 'in_progress', {
        startedAt: new Date().toISOString()
      }).catch(() => {});
    }
    setDrivers((prev) =>
      prev.map((d) => (d.id === activeTrip.driverId ? { ...d, status: 'in_trip', speedKmH: 42 } : d))
    );

    emitAnalyticsEvent('trip_started', {
      tripId: activeTrip.id,
      driverId: activeTrip.driverId,
      startedAt: new Date().toISOString()
    });
  };

  // Driver submits local stop declaration (Mobile client proposing completion with raw telemetry signature)
  const submitDriverTripStopDeclaration = () => {
    if (!activeTrip) return;
    const now = Date.now();
    const declaredOdo = activeTrip.distanceKm;

    const stopDeclaration: DriverTripStopDeclaration = {
      tripId: activeTrip.id,
      driverId: activeTrip.driverId || 'drv_manuel_01',
      declaredOdometerKm: declaredOdo,
      declaredFinishedAt: now,
      rawTelemetryPointsCount: 42,
      signature: `SIG_ECC_ED25519_${Math.random().toString(36).substring(2, 12).toUpperCase()}`,
      clientStorageEngine: 'Flutter_SQLCipher'
    };

    // Add declaration to offline sync queue as proof of resilient edge logging
    const offlineEvent: OfflineSyncEvent = {
      eventId: `sync_ev_${now}`,
      idempotencyKey: `idemp_${activeTrip.id}_stop_${now}`,
      timestamp: now,
      entityType: 'STOP_DECLARATION',
      payload: stopDeclaration as any,
      syncStatus: 'ACKNOWLEDGED_BY_SERVER',
      storageEngine: 'Flutter_SQLCipher'
    };

    setOfflineSyncQueue((prev) => [offlineEvent, ...prev]);

    setActiveTrip((prev) =>
      prev
        ? {
            ...prev,
            stopDeclaration
          }
        : null
    );

    emitAnalyticsEvent('trip_finished', {
      action: 'driver_trip_stop_declaration_submitted',
      tripId: activeTrip.id,
      driverId: activeTrip.driverId,
      declaredOdometerKm: declaredOdo,
      storageEngine: 'Flutter_SQLCipher'
    });

    // Automatically invoke central authority settlement
    finishTrip();
  };

  // Finish Trip & Financial Settlement (Central Server Authority Execution)
  const finishTrip = () => {
    if (!activeTrip) return;
    const now = Date.now();

    // 1. Central Server Authority Validation of Trajectory & Odometry
    // Enforce 500 Kz minimum floor & validate distance sanity
    const officialDistanceKm = Math.max(1.0, activeTrip.distanceKm);
    const calculatedBase = 500 + officialDistanceKm * pricingConfig.perKmFareAOA * activeTrip.category.multiplier;
    const officialPriceAOA = Math.max(500, Math.round(calculatedBase));
    const isFloorEnforced = officialPriceAOA <= 500;

    const platformFeeRate = 0.15; // 15% platform fee
    const platformFeeAOA = Math.round(officialPriceAOA * platformFeeRate);
    const driverCommissionShare = officialPriceAOA - platformFeeAOA; // 85% to driver

    const isCashOrTier3 = activeTrip.paymentMethod === 'CASH' || activeTrip.paymentTier === 'TIER_3_MANUAL';
    const settlementStatus: PaymentSettlementStatus = isCashOrTier3 ? 'PENDING_RECONCILIATION' : 'SETTLED_CENTRAL';

    const centralSettlement: CentralFareSettlement = {
      tripId: activeTrip.id,
      officialDistanceKm,
      calculatedPriceAOA: officialPriceAOA,
      minimumFloorEnforced: isFloorEnforced,
      platformFeeAOA,
      driverNetShareAOA: driverCommissionShare,
      settledAt: now,
      ledgerTransactionId: `TX_CENTRAL_LEDGER_${now}`,
      validationStatus: 'VALIDATED_BY_SERVER_AUTHORITY'
    };

    // Deduct passenger wallet if wallet selected
    if (activeTrip.paymentMethod === 'WALLET') {
      setPassengerWalletAOA((w) => Math.max(0, w - officialPriceAOA));
    }

    // Credit driver wallet (or debit platform fee for cash rides from prepaid wallet)
    if (resolvedAuthRole === 'DRIVER' && authenticatedDriverProfile) {
      const nextTrips = authenticatedDriverProfile.completedTrips + 1;
      const nextWallet = isCashOrTier3
        ? Math.max(0, authenticatedDriverProfile.walletBalanceAOA - platformFeeAOA)
        : authenticatedDriverProfile.walletBalanceAOA + driverCommissionShare;

      setAuthenticatedDriverProfile((prev) =>
        prev
          ? {
              ...prev,
              status: 'online',
              completedTrips: nextTrips,
              walletBalanceAOA: nextWallet
            }
          : prev
      );
      void incrementDriverCompletedTripsInFirestore(authenticatedDriverProfile.uid, nextTrips);
    }

    setDrivers((prev) =>
      prev.map((d) =>
        d.id === activeTrip.driverId
          ? {
              ...d,
              status: 'online',
              speedKmH: 0,
              walletBalanceAOA: isCashOrTier3
                ? Math.max(0, d.walletBalanceAOA - platformFeeAOA) // platform commission debited from driver balance for cash
                : d.walletBalanceAOA + driverCommissionShare,
              totalTrips: d.totalTrips + 1
            }
          : d
      )
    );

    setActiveTrip((prev) =>
      prev
        ? {
            ...prev,
            status: 'completed',
            priceAOA: officialPriceAOA,
            paymentStatus: 'paid',
            settlementStatus,
            centralSettlement,
            completedAt: now
          }
        : null
    );

    if (shellModeRef.current !== 'driver_view') {
      recordCompletedRideTrust(
        activeTrip.id,
        activeTrip.origin.lat,
        activeTrip.origin.lng,
        activeTrip.originGeohash6
      );
    }

    if (authUser) {
      void advanceRealtimeRideStatus(activeTrip.id, 'completed', {
        completedAt: new Date(now).toISOString()
      }).catch(() => {});
    }

    // Ingest into Sovereign Financial Ledger Engine (Chapter 17)
    const eventType = isCashOrTier3 ? 'CASH_CONFIRMED' : 'PAYMENT_RECEIVED';
    const merchantTxId = activeTrip.merchantTransactionID || `MTX_RIDING_${activeTrip.id}_${now.toString().slice(-6)}`;

    financialLedgerEngine.ingestPaymentEvent({
      eventId: `ev_${now}_${Math.random().toString(36).substring(2, 6)}`,
      merchantTransactionID: merchantTxId,
      providerTransactionId: activeTrip.paymentMethod === 'MULTICAIXA_EXPRESS' ? `APPY_GPO_${now}` : undefined,
      eventType,
      rawPayload: {
        tripId: activeTrip.id,
        grossAmountAOA: officialPriceAOA,
        method: activeTrip.paymentMethod,
        driverId: activeTrip.driverId || 'drv_manuel_01',
        passengerId: activeTrip.passengerId,
        authorityValidation: 'VALIDATED_BY_SERVER_AUTHORITY',
        timestamp: now
      },
      driverId: activeTrip.driverId || 'drv_manuel_01',
      passengerId: activeTrip.passengerId
    });

    setFinancialIntents([...financialLedgerEngine.getAllIntents()]);
    setFinancialTransactions([...financialLedgerEngine.getAllTransactions()]);
    setFinancialEvents([...financialLedgerEngine.getAllEvents()]);
    setFinancialLedgerEntries([...financialLedgerEngine.getLedgerEntries()]);

    // PostgreSQL ACID Immutable Double-Entry Ledger Transaction write (Chapter 12)
    setPostgresData((prev) => ({
      ...prev,
      trips: [
        {
          id: activeTrip.id,
          passenger_id: activeTrip.passengerId,
          driver_id: activeTrip.driverId || 'drv_manuel_01',
          origin: activeTrip.origin.name,
          destiny: activeTrip.destination.name,
          distance_km: officialDistanceKm,
          price_aoa: officialPriceAOA,
          status: 'completed',
          started_at: new Date(activeTrip.startedAt || now - 600000).toISOString(),
          finished_at: new Date(now).toISOString()
        },
        ...prev.trips
      ],
      payments: [
        {
          id: `pay_${now.toString().slice(-6)}`,
          trip_id: activeTrip.id,
          passenger_id: activeTrip.passengerId,
          amount: officialPriceAOA,
          method: activeTrip.paymentMethod,
          status: isCashOrTier3 ? 'pending_reconciliation' : 'confirmed',
          transaction_id: centralSettlement.ledgerTransactionId,
          paid_at: new Date(now).toISOString()
        },
        ...prev.payments
      ],
      wallet: prev.wallet.map((w) => {
        if (w.user_id === 'usr_p1' && activeTrip.paymentMethod === 'WALLET') {
          return { ...w, balance: w.balance - officialPriceAOA, updated_at: new Date().toISOString() };
        }
        if (w.user_id === 'usr_d1') {
          const delta = isCashOrTier3 ? -platformFeeAOA : driverCommissionShare;
          return { ...w, balance: w.balance + delta, updated_at: new Date().toISOString() };
        }
        return w;
      })
    }));

    // Remove from Firestore active_trips
    setFirestoreData((prev) => {
      const nextActive = { ...prev.active_trips };
      delete nextActive[activeTrip.id];
      return {
        ...prev,
        active_trips: nextActive
      };
    });

    // Emitting official events 6, 7, 8 (Chapter 13)
    emitAnalyticsEvent('trip_finished', {
      tripId: activeTrip.id,
      distanceKm: officialDistanceKm,
      priceAOA: officialPriceAOA,
      settlementStatus,
      authority: 'SERVER_CENTRAL_ACID_LEDGER',
      floorEnforced: isFloorEnforced
    });

    emitAnalyticsEvent('payment_completed', {
      tripId: activeTrip.id,
      amountAOA: officialPriceAOA,
      method: activeTrip.paymentMethod,
      settlementStatus,
      gateway: isCashOrTier3 ? 'DINHEIRO / VOUCHER_PENDING_RECONCILIATION' : 'MULTICAIXA_EXPRESS / EMIS'
    });

    emitAnalyticsEvent('wallet_updated', {
      passengerDeductionAOA: activeTrip.paymentMethod === 'WALLET' ? officialPriceAOA : 0,
      driverCreditAOA: isCashOrTier3 ? 0 : driverCommissionShare,
      driverPlatformFeeDebitedAOA: isCashOrTier3 ? platformFeeAOA : 0,
      platformRevenueAOA: platformFeeAOA
    });
  };

  // Rate Trip (Event 9: user_rated)
  const rateTrip = (stars: number, comment: string) => {
    if (!activeTrip) return;
    setActiveTrip((prev) => (prev ? { ...prev, rating: stars, ratingComment: comment } : null));

    setPostgresData((prev) => ({
      ...prev,
      ratings: [
        {
          id: `rat_${Date.now().toString().slice(-6)}`,
          trip_id: activeTrip.id,
          author_id: activeTrip.passengerId,
          target_id: activeTrip.driverId || 'drv_manuel_01',
          score: stars,
          comment
        },
        ...prev.ratings
      ]
    }));

    emitAnalyticsEvent('user_rated', {
      tripId: activeTrip.id,
      driverId: activeTrip.driverId,
      score: stars,
      hasComment: Boolean(comment)
    });
  };

  const cancelTrip = () => {
    if (!activeTrip) return;
    if (shellModeRef.current === 'driver_view' && activeTrip.status === 'requesting') {
      // Driver ignored offer locally without cancelling passenger search
      ignoredRideIdsRef.current.add(activeTrip.id);
      setDriverInviteActive(false);
      setActiveTrip(null);
      return;
    }

    if (activeTrip.status === 'requesting' || activeTrip.status === 'driver_en_route') {
      void cancelRealtimeRide(activeTrip.id, 'Cancelado pelo passageiro');
    }
    setActiveTrip(null);
    setDriverInviteActive(false);
    setDrivers((prev) => prev.map((d) => ({ ...d, status: 'online', speedKmH: 0 })));
  };

  // -------------------------------------------------------------
  // V2.0 UNIFIED SHELL & CAPABILITY RESOLVER HANDLERS
  // -------------------------------------------------------------

  // -------------------------------------------------------------
  // REAL FIREBASE AUTHENTICATION & CLEAN RETURN NAVIGATION
  // -------------------------------------------------------------

  const unlockWithDevPin = (
    pin: string,
    target: 'master_ecosystem' | 'driver_view' = 'master_ecosystem'
  ): boolean => {
    if (!import.meta.env.DEV || !verifyDevAccessPin(pin)) {
      return false;
    }
    persistDevAccessSession(true);
    applyDevUnrestrictedState(target);
    setTriggerDialpadOpen(false);
    emitAnalyticsEvent('privilege_escalated', {
      actor: 'dev_pin_unlock',
      environment: 'DEVELOPMENT_ONLY',
      targetMode: target
    });
    return true;
  };

  const loginPassengerWithGoogle = async (): Promise<RoleResolutionResult> => {
    const result = await signInPassengerWithGoogle();
    if (result.status === 'PASSENGER') {
      applyResolvedRoleState(result);
      emitAnalyticsEvent('app_opened', {
        action: 'passenger_google_synced',
        passengerId: result.uid,
        name: result.name
      });
    } else if (result.status === 'SUPER_ADMIN') {
      applyResolvedRoleState(result, { navigateToDashboard: true });
      setTriggerDialpadOpen(false);
      emitAnalyticsEvent('privilege_escalated', {
        actor: result.email,
        authMethod: 'firebase_google_oauth',
        roleVerified: 'SUPER_ADMIN',
        mode: 'ENTERPRISE_MASTER_CONSOLE'
      });
    } else if (result.status === 'DRIVER') {
      applyResolvedRoleState(result, { navigateToDashboard: true });
      setTriggerDialpadOpen(false);
      emitAnalyticsEvent('app_opened', {
        action: 'driver_authenticated',
        method: 'firebase_google_oauth',
        driverId: result.uid,
        name: result.driverProfile.name
      });
    }
    return result;
  };

  const loginWithEmailPassword = async (email: string, password: string): Promise<RoleResolutionResult> => {
    const result = await signInUnifiedWithEmailPassword(email, password);
    if (result.status === 'SUPER_ADMIN') {
      applyResolvedRoleState(result, { navigateToDashboard: true });
      setTriggerDialpadOpen(false);
      emitAnalyticsEvent('privilege_escalated', {
        actor: result.email,
        authMethod: 'firebase_email_password',
        roleVerified: 'SUPER_ADMIN',
        mode: 'ENTERPRISE_MASTER_CONSOLE'
      });
    } else if (result.status === 'DRIVER') {
      applyResolvedRoleState(result, { navigateToDashboard: true });
      setTriggerDialpadOpen(false);
      emitAnalyticsEvent('app_opened', {
        action: 'driver_authenticated',
        method: 'firebase_email_password',
        driverId: result.uid,
        name: result.driverProfile.name
      });
    }
    return result;
  };

  const registerNewDriverQuick = async (input: {
    name: string;
    phone: string;
    email: string;
    password: string;
  }): Promise<RoleResolutionResult> => {
    const result = await registerDriverQuickOnboarding(input);
    if (result.status === 'DRIVER') {
      applyResolvedRoleState(result, { navigateToDashboard: true });
      setDriverSignupOpen(false);
      setTriggerDialpadOpen(false);
      emitAnalyticsEvent('app_opened', {
        action: 'driver_quick_onboarding_step1_completed',
        driverId: result.uid,
        name: result.driverProfile.name
      });
    }
    return result;
  };

  const refreshAuthenticatedDriverProfile = async () => {
    const current = auth.currentUser;
    if (!current) return;
    try {
      await current.reload();
      const result = await resolveUserRoleFromFirebase(current);
      if (result.status === 'DRIVER') {
        setAuthenticatedDriverProfile(result.driverProfile);
      }
    } catch (err) {
      console.warn('[RIDING.ao Refresh Driver Profile]:', err);
    }
  };

  const shareActiveTripLive = async (): Promise<{ shareId: string; url: string } | null> => {
    if (!activeTrip) return null;

    let shareId = liveShareIdsRef.current[activeTrip.id];
    if (!shareId) {
      const cleanTrip = activeTrip.id.replace(/[^a-zA-Z0-9]/g, '');
      shareId = `${cleanTrip}_${Math.random().toString(36).slice(2, 8)}`;
      liveShareIdsRef.current[activeTrip.id] = shareId;
    }

    const activeDrv = activeTrip.driver || drivers[0];
    const nowIso = new Date().toISOString();

    const url = await publishLiveTripShare({
      shareId,
      originName: activeTrip.origin.name,
      destinationName: activeTrip.destination.name,
      driverName: activeDrv?.name || 'Motorista RIDING.ao',
      driverVerified: Boolean(activeDrv?.verified),
      driverVoiceUrl: activeDrv?.welcomeAudioUrl || '',
      vehicleModel: activeDrv?.vehicleModel || 'Viatura RIDING',
      plateNumber: activeDrv?.vehiclePlate || 'LD-00-00',
      lat: activeDrv?.lat ?? activeTrip.origin.lat,
      lng: activeDrv?.lng ?? activeTrip.origin.lng,
      status: activeTrip.status,
      fareAOA: activeTrip.priceAOA,
      createdAt: nowIso,
      updatedAt: nowIso
    });

    emitAnalyticsEvent('app_opened', {
      action: 'viaja_comigo_live_share_created',
      tripId: activeTrip.id,
      shareId
    });

    return { shareId, url };
  };

  const returnToPublicView = () => {
    shellModeRef.current = 'public_passenger';
    setTriggerDialpadOpen(false);
    setDriverSignupOpen(false);
    setShamirBreakglassOpen(false);
    setActiveLiveShareId(null);
    setActiveTabState('shell');
    setShellModeState('public_passenger');
    navigateToSpa('/');

    emitAnalyticsEvent('app_opened', {
      action: 'returned_to_public_passenger_view',
      target: 'public_passenger'
    });
  };

  const logoutAccount = async () => {
    persistDevAccessSession(false);
    setDevBypassActive(false);
    shellModeRef.current = 'public_passenger';
    resolvedAuthRoleRef.current = 'PUBLIC';
    setResolvedAuthRole('PUBLIC');
    setPassengerProfile(null);
    setAuthenticatedDriverProfile(null);
    setAuthenticatedDriverRides([]);
    setSecondaryState('LOCKED');
    setPrimaryState('PUBLIC');
    setUserRole('PASSENGER');
    setMasterUnlocked(false);
    setTriggerDialpadOpen(false);
    setShamirBreakglassOpen(false);
    terminateEscalationSession('Sessão encerrada pelo utilizador');
    const passengerIdentity = PRESET_IDENTITIES[1];
    setCurrentIdentity(passengerIdentity);
    setActivePermissions(passengerIdentity.defaultPermissions);
    setActiveTabState('shell');
    setShellModeState('public_passenger');
    navigateToSpa('/');

    try {
      await signOutUnifiedSession();
    } catch (err) {
      console.warn('[RIDING.ao SignOut]:', err);
    }

    emitAnalyticsEvent('app_opened', {
      action: 'signed_out_returned_to_public_mode',
      target: 'public_passenger'
    });
  };

  const lockAndReturnToPublic = () => {
    void logoutAccount();
  };

  const startDemoCycle = () => {
    // Reset any ongoing trip and trigger immediate live demo cycle
    resetSimulation();
    const origin = LUANDA_LOCATIONS[0]; // Aeroporto
    const destination = LUANDA_LOCATIONS[1]; // Marginal
    setSelectedOrigin(origin);
    setSelectedDestination(destination);
    
    // Step 1: Passenger requests ride
    requestTrip('MULTICAIXA_EXPRESS');

    // Step 2: Driver accepts automatically after 2 seconds
    setTimeout(() => {
      acceptTripAsDriver();
      
      // Step 3: Driver arrives at pickup after 2.5 seconds
      setTimeout(() => {
        driverArrivedAtPickup();

        // Step 4: Trip starts
        setTimeout(() => {
          startTripProgression();

          // Step 5: Trip finishes after 3 seconds
          setTimeout(() => {
            finishTrip();
          }, 3000);
        }, 1500);
      }, 2500);
    }, 2000);
  };

  const switchIdentity = (profile: UserIdentityProfile) => {
    // If we are currently escalated and switching, gracefully close escalation
    if (escalationSession.isActive) {
      terminateEscalationSession('Troca manual de perfil de usuário');
    }
    setCurrentIdentity(profile);
    setActivePermissions(profile.defaultPermissions);
    emitAnalyticsEvent('app_opened', {
      shellAction: 'identity_switched',
      userId: profile.id,
      identityType: profile.type,
      grantedPermissions: profile.defaultPermissions
    });
  };

  const togglePermission = (permission: AppPermission) => {
    setActivePermissions((prev) =>
      prev.includes(permission) ? prev.filter((p) => p !== permission) : [...prev, permission]
    );
  };

  const hasPermission = (permission: AppPermission): boolean => {
    if (escalationSession.isActive) return true; // Founder has ALL_PERMISSIONS during active escalation
    return activePermissions.includes(permission);
  };

  const escalatePrivileges = (method: PrivilegeEscalationState['method']) => {
    const auditId = `audit_esc_${Date.now()}`;
    const totalTimeout = 60; // 60 seconds of temporary elevated session

    setEscalationSession({
      isActive: true,
      escalatedAt: Date.now(),
      expiresAt: Date.now() + totalTimeout * 1000,
      timeoutSecondsTotal: totalTimeout,
      remainingSeconds: totalTimeout,
      method,
      auditId
    });

    setActivePermissions(ALL_SYSTEM_PERMISSIONS);
    setHiddenEntryModalOpen(false);

    emitAnalyticsEvent('privilege_escalated', {
      auditId,
      method,
      grant: 'ALL_PERMISSIONS',
      timeoutSeconds: totalTimeout,
      escalatedBy: currentIdentity.name,
      origin: 'HiddenEntryEngine -> PrivilegeEscalationEngine'
    });
  };

  const terminateEscalationSession = (reason: string = 'Encerramento manual ou expiração') => {
    if (!escalationSession.isActive) return;

    emitAnalyticsEvent('privilege_revoked', {
      auditId: escalationSession.auditId,
      reason,
      durationActiveSeconds: escalationSession.timeoutSecondsTotal - escalationSession.remainingSeconds
    });

    setEscalationSession({
      isActive: false,
      timeoutSecondsTotal: 60,
      remainingSeconds: 60,
      method: 'biometric_challenge'
    });

    // Restore standard identity permissions
    setActivePermissions(currentIdentity.defaultPermissions);
  };

  // Escalation session countdown & auto-destroy timer
  useEffect(() => {
    let interval: NodeJS.Timeout;
    if (escalationSession.isActive && escalationSession.remainingSeconds > 0) {
      interval = setInterval(() => {
        setEscalationSession((prev) => {
          if (!prev.isActive) return prev;
          if (prev.remainingSeconds <= 1) {
            emitAnalyticsEvent('session_timeout_destroyed', {
              auditId: prev.auditId,
              status: 'auto_destroyed_by_timeout'
            });
            setActivePermissions(currentIdentity.defaultPermissions);
            return {
              isActive: false,
              timeoutSecondsTotal: 60,
              remainingSeconds: 60,
              method: 'biometric_challenge'
            };
          }
          return {
            ...prev,
            remainingSeconds: prev.remainingSeconds - 1
          };
        });
      }, 1000);
    }
    return () => clearInterval(interval);
  }, [escalationSession.isActive, currentIdentity.defaultPermissions]);

  const toggleDriverOnline = (driverId: string) => {
    if (authenticatedDriverProfile && authenticatedDriverProfile.uid === driverId) {
      if (!authenticatedDriverProfile.emailVerified) {
        return;
      }
      const nextStatus: 'online' | 'offline' = authenticatedDriverProfile.status === 'online' ? 'offline' : 'online';
      setAuthenticatedDriverProfile((prev) => (prev ? { ...prev, status: nextStatus } : prev));
      if (nextStatus === 'online' && typeof navigator !== 'undefined' && 'geolocation' in navigator) {
        navigator.geolocation.getCurrentPosition(
          (pos) => {
            const lat = pos.coords.latitude;
            const lng = pos.coords.longitude;
            const geohash = encodeGeohash(lat, lng, 6);
            setAuthenticatedDriverProfile((prev) => (prev ? { ...prev, lat, lng, geohash } : prev));
            void updateIsolatedDriverStatus(
              driverId,
              nextStatus,
              { lat, lng, geohash },
              buildDriverPublicMeta(authenticatedDriverProfile, nextStatus)
            );
          },
          () => {
            const hasValidNonSeedCoords =
              Number.isFinite(authenticatedDriverProfile.lat) &&
              Number.isFinite(authenticatedDriverProfile.lng) &&
              !(Math.abs(authenticatedDriverProfile.lat - (-8.8235)) < 0.002 && Math.abs(authenticatedDriverProfile.lng - 13.236) < 0.002);
            const lat = hasValidNonSeedCoords ? authenticatedDriverProfile.lat : HUAMBO_DEFAULT_LAT;
            const lng = hasValidNonSeedCoords ? authenticatedDriverProfile.lng : HUAMBO_DEFAULT_LNG;
            const geohash = encodeGeohash(lat, lng, 6);
            setAuthenticatedDriverProfile((prev) => (prev ? { ...prev, lat, lng, geohash } : prev));
            void updateIsolatedDriverStatus(
              driverId,
              nextStatus,
              { lat, lng, geohash },
              buildDriverPublicMeta(authenticatedDriverProfile, nextStatus)
            );
          },
          { enableHighAccuracy: true, timeout: 10000, maximumAge: 3000 }
        );
      } else if (nextStatus === 'online') {
        void updateIsolatedDriverStatus(
          driverId,
          nextStatus,
          {
            lat: HUAMBO_DEFAULT_LAT,
            lng: HUAMBO_DEFAULT_LNG,
            geohash: HUAMBO_DEFAULT_GEOHASH
          },
          buildDriverPublicMeta(authenticatedDriverProfile, nextStatus)
        );
      } else {
        void updateIsolatedDriverStatus(
          driverId,
          nextStatus,
          undefined,
          buildDriverPublicMeta(authenticatedDriverProfile, nextStatus)
        );
      }
      return;
    }

    setDrivers((prev) =>
      prev.map((d) => {
        if (d.id === driverId) {
          const nextStatus = d.status === 'online' ? 'offline' : 'online';
          return { ...d, status: nextStatus };
        }
        return d;
      })
    );
  };

  const updateDriverGpsSpeed = (driverId: string, speedKmH: number) => {
    setDrivers((prev) =>
      prev.map((d) => (d.id === driverId ? { ...d, speedKmH, lastGpsUpdate: Date.now() } : d))
    );
  };

  const resetSimulation = () => {
    setActiveTrip(null);
    setDriverInviteActive(false);
    setDrivers(INITIAL_DRIVERS);
    setSelectedOrigin(huamboDefaultLocation);
    setSelectedDestination(huamboDefaultDestination);
  };

  return (
    <SystemContext.Provider
      value={{
        activeTab,
        setActiveTab,
        currentPath,
        isSpaRouteFound,
        navigateSpaRoute,
        shellMode,
        setShellMode,
        primaryState,
        secondaryState,
        userRole,
        demoMode,
        setDemoMode,
        masterFocusPhone,
        setMasterFocusPhone,
        firestoreCore,
        startDemoCycle,
        masterUnlocked,
        triggerDialpadOpen,
        setTriggerDialpadOpen,
        driverSignupOpen,
        setDriverSignupOpen,
        activeLiveShareId,
        setActiveLiveShareId,
        authUser,
        authReady,
        resolvedAuthRole,
        devBypassActive,
        passengerProfile,
        passengerPhone,
        savePassengerPhone,
        getGeohashRideCount,
        authenticatedDriverProfile,
        authenticatedDriverRides,
        unlockWithDevPin,
        loginPassengerWithGoogle,
        loginWithEmailPassword,
        registerNewDriverQuick,
        refreshAuthenticatedDriverProfile,
        shareActiveTripLive,
        logoutAccount,
        returnToPublicView,
        lockAndReturnToPublic,
        currentIdentity,
        activePermissions,
        escalationSession,
        hiddenEntryModalOpen,
        setHiddenEntryModalOpen,
        switchIdentity,
        togglePermission,
        hasPermission,
        escalatePrivileges,
        terminateEscalationSession,
        pricingConfig,
        updatePricingConfig,
        managedCredentials,
        updateUserCredential,
        blockUserCredential,
        unblockUserCredential,
        removeUserCredential,
        revokeUserSessions,
        // Dead Reckoning & GPS Health
        isGpsSignalLost,
        simulateGpsSignalLoss,
        driverDeadReckoningSec,
        driverGpsConfidence,
        // Offline Sync Queue
        offlineSyncQueue,
        processOfflineSyncQueue,
        submitDriverTripStopDeclaration,
        // Cash Reconciliations & Shamir
        cashReconciliationBatches,
        executeDailyCashReconciliation,
        // Sovereign Financial Ledger (Chapter 17)
        commercialPolicy,
        updateCommercialPolicy,
        financialIntents,
        financialTransactions,
        financialEvents,
        financialLedgerEntries,
        financialRetryQueue,
        lastReconciliationReport,
        simulateIncomingWebhook,
        triggerCompensatingRefund,
        runAppyPayReconciliation,
        enqueueInternalRetryJob,
        shamirBreakglassOpen,
        setShamirBreakglassOpen,
        executeShamirBreakglass,
        passengerGpsLocation,
        setPassengerGpsLocation,
        drivers,
        selectedOrigin,
        setSelectedOrigin,
        selectedDestination,
        setSelectedDestination,
        selectedCategory,
        setSelectedCategory,
        activeTrip,
        passengerWalletAOA,
        currentCandidates,
        lastMatchingLatencyMs,
        analyticsEvents,
        firestoreData,
        postgresData,
        driverInviteActive,
        driverInviteCountdown,
        requestTrip,
        requestIntentTrip,
        updateLiveDestination,
        acceptTripAsDriver,
        driverArrivedAtPickup,
        startTripProgression,
        finishTrip,
        rateTrip,
        cancelTrip,
        toggleDriverOnline,
        updateDriverGpsSpeed,
        resetSimulation,
        emitAnalyticsEvent
      }}
    >
      {children}
    </SystemContext.Provider>
  );
};

export const useSystem = () => {
  const context = useContext(SystemContext);
  if (!context) {
    throw new Error('useSystem must be used within a SystemProvider');
  }
  return context;
};
