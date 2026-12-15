/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * RIDING.ao — Real Firebase Authentication, 4-Stage Progressive Driver Onboarding & Isolation Service
 */

import {
  GoogleAuthProvider,
  User,
  createUserWithEmailAndPassword,
  getAuth,
  getIdTokenResult,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile
} from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  increment,
  limit,
  onSnapshot,
  query,
  setDoc,
  updateDoc,
  where
} from 'firebase/firestore';
import {
  auth,
  db,
  getSecondaryRegistrarApp,
  handleFirestoreError,
  OperationType
} from './firebase';
import {
  HUAMBO_DEFAULT_GEOHASH,
  HUAMBO_DEFAULT_LAT,
  HUAMBO_DEFAULT_LNG
} from '../utils/geohashUtils';
import { formatAngolaE164, isValidAngolaPhone } from '../utils/angolaPhone';

export const SUPER_ADMIN_EMAIL = 'fevereirosila1@gmail.com';

export type ResolvedAuthRole = 'PUBLIC' | 'PASSENGER' | 'DRIVER' | 'SUPER_ADMIN';

export interface AuthenticatedPassengerProfile {
  uid: string;
  name: string;
  email: string;
  photoUrl?: string;
  phone?: string;
  completedRidesCount?: number;
  geohashRideCounts?: Record<string, number>;
}

export interface DriverDocUrls {
  livrete?: string;
  bi?: string;
  carta?: string;
}

export interface AuthenticatedDriverProfile {
  uid: string;
  name: string;
  email: string;
  phone: string;
  vehicleModel: string;
  vehiclePlate: string;
  licenseNumber: string;
  address: string;
  walletBalanceAOA: number;
  rating: number;
  completedTrips: number;
  status: 'online' | 'offline' | 'arriving' | 'in_trip';
  accountStatus: 'active' | 'pending_verification' | 'blocked' | 'suspended';
  onboardingStep: 1 | 2 | 3 | 4;
  emailVerified: boolean;
  verified: boolean;
  docsSubmitted: boolean;
  phoneConfirmed: boolean;
  docUrls?: DriverDocUrls;
  welcomeAudioUrl?: string;
  lat: number;
  lng: number;
  geohash: string;
}

export interface AuthenticatedRideRecord {
  id: string;
  originName: string;
  destinationName: string;
  fareAOA: number;
  driverShareAOA: number;
  paymentMethod: string;
  status: string;
  createdAt: string;
}

export type RoleResolutionResult =
  | {
      status: 'SUPER_ADMIN';
      uid: string;
      email: string;
      name: string;
    }
  | {
      status: 'DRIVER';
      uid: string;
      email: string;
      driverProfile: AuthenticatedDriverProfile;
    }
  | {
      status: 'PASSENGER';
      uid: string;
      email: string;
      name: string;
      photoUrl?: string;
      phone?: string;
      completedRidesCount?: number;
      geohashRideCounts?: Record<string, number>;
    }
  | {
      status: 'NEEDS_EMAIL_VERIFICATION';
      uid: string;
      email: string;
      intendedRole: 'SUPER_ADMIN';
    }
  | {
      status: 'BLOCKED';
      uid: string;
      email: string;
      reason: string;
    }
  | {
      status: 'UNAUTHORIZED';
      uid: string;
      email: string;
      reason: string;
    };

export function isSuperAdminEmailAddress(email?: string | null): boolean {
  return (email || '').trim().toLowerCase() === SUPER_ADMIN_EMAIL;
}

function mapFirebaseAuthError(error: unknown): string {
  const code = (error as { code?: string })?.code || '';
  switch (code) {
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'E-mail ou senha incorretos.';
    case 'auth/invalid-email':
      return 'Formato de e-mail inválido.';
    case 'auth/too-many-requests':
      return 'Muitas tentativas seguidas. Aguarde alguns instantes e tente novamente.';
    case 'auth/user-disabled':
      return 'Esta conta foi desativada pelo administrador.';
    case 'auth/email-already-in-use':
      return 'Já existe uma conta registada com este e-mail. Use o login normal.';
    case 'auth/weak-password':
      return 'A palavra-passe deve ter pelo menos 6 caracteres.';
    case 'auth/network-request-failed':
      return 'Falha de ligação à rede. Verifique a sua internet.';
    case 'auth/popup-closed-by-user':
    case 'auth/cancelled-popup-request':
      return 'Janela do Google fechada antes de concluir o início de sessão.';
    case 'auth/popup-blocked':
      return 'O navegador bloqueou a janela do Google. Permita pop-ups e tente novamente.';
    default:
      return error instanceof Error ? error.message : 'Não foi possível concluir a autenticação.';
  }
}

function normalizeDriverDoc(uid: string, email: string, driverData: Record<string, any> | null, user: User): AuthenticatedDriverProfile {
  const emailVerified = Boolean(user.emailVerified);
  const rawStep = typeof driverData?.onboardingStep === 'number' ? driverData.onboardingStep : 2;
  const resolvedStep: 1 | 2 | 3 | 4 = !emailVerified
    ? 1
    : rawStep >= 4
    ? 4
    : rawStep === 3
    ? 3
    : 2;

  return {
    uid,
    name: String(driverData?.name || user.displayName || 'Motorista Parceiro'),
    email,
    phone: String(driverData?.phone || ''),
    vehicleModel: String(driverData?.vehicleModel || ''),
    vehiclePlate: String(driverData?.plateNumber || driverData?.vehiclePlate || ''),
    licenseNumber: String(driverData?.licenseNumber || ''),
    address: String(driverData?.address || ''),
    walletBalanceAOA: typeof driverData?.walletBalanceAOA === 'number' ? driverData.walletBalanceAOA : 0,
    rating: typeof driverData?.rating === 'number' ? driverData.rating : 5.0,
    completedTrips: typeof driverData?.completedTrips === 'number' ? driverData.completedTrips : 0,
    status: driverData?.status === 'online' ? 'online' : 'offline',
    accountStatus: driverData?.accountStatus === 'blocked'
      ? 'blocked'
      : driverData?.accountStatus === 'suspended'
      ? 'suspended'
      : 'active',
    onboardingStep: resolvedStep,
    emailVerified,
    verified: Boolean(driverData?.verified),
    docsSubmitted: Boolean(driverData?.docsSubmitted),
    phoneConfirmed: Boolean(driverData?.phoneConfirmed),
    docUrls: driverData?.docUrls as DriverDocUrls | undefined,
    welcomeAudioUrl: typeof driverData?.welcomeAudioUrl === 'string' ? driverData.welcomeAudioUrl : undefined,
    lat: typeof driverData?.lat === 'number' ? driverData.lat : HUAMBO_DEFAULT_LAT,
    lng: typeof driverData?.lng === 'number' ? driverData.lng : HUAMBO_DEFAULT_LNG,
    geohash: String(driverData?.geohash || HUAMBO_DEFAULT_GEOHASH)
  };
}

/**
 * Resolves the authenticated user's exact role automatically from Firebase Auth claims + Firestore.
 */
export async function resolveUserRoleFromFirebase(user: User): Promise<RoleResolutionResult> {
  const email = (user.email || '').trim().toLowerCase();
  const isAdminEmail = isSuperAdminEmailAddress(email);

  let tokenRole: string | undefined;
  try {
    const tokenResult = await getIdTokenResult(user, true);
    tokenRole = typeof tokenResult.claims?.role === 'string' ? tokenResult.claims.role : undefined;
  } catch {
    // Fallback to checking Firestore rules directly
  }

  // 1. SUPER ADMIN CHECK — STRICTLY fevereirosila1@gmail.com with verified email
  if (isAdminEmail) {
    if (!user.emailVerified) {
      return {
        status: 'NEEDS_EMAIL_VERIFICATION',
        uid: user.uid,
        email,
        intendedRole: 'SUPER_ADMIN'
      };
    }

    const adminRef = doc(db, 'admins', user.uid);
    try {
      const adminSnap = await getDoc(adminRef);
      if (!adminSnap.exists()) {
        await setDoc(
          adminRef,
          {
            uid: user.uid,
            email: SUPER_ADMIN_EMAIL,
            role: 'SUPER_ADMIN',
            name: user.displayName || 'Super Admin RIDING.ao',
            updatedAt: new Date().toISOString()
          },
          { merge: true }
        );
      }

      const userRef = doc(db, 'users', user.uid);
      await setDoc(
        userRef,
        {
          id: user.uid,
          email: SUPER_ADMIN_EMAIL,
          name: user.displayName || 'Super Admin RIDING.ao',
          role: 'SUPER_ADMIN',
          emailVerified: true,
          updatedAt: new Date().toISOString()
        },
        { merge: true }
      );
    } catch (err) {
      if (tokenRole !== 'SUPER_ADMIN') {
        handleFirestoreError(err, OperationType.GET, `admins/${user.uid}`);
      }
    }

    return {
      status: 'SUPER_ADMIN',
      uid: user.uid,
      email: SUPER_ADMIN_EMAIL,
      name: user.displayName || 'Super Admin'
    };
  }

  // 2. DRIVER CHECK — Supports Progressive Onboarding Step 1 (emailVerified == false) directly inside Cockpit
  const driverRef = doc(db, 'drivers', user.uid);
  let driverData: Record<string, any> | null = null;
  try {
    const driverSnap = await getDoc(driverRef);
    if (driverSnap.exists()) {
      driverData = driverSnap.data();
    }
  } catch (err) {
    if (tokenRole !== 'DRIVER') {
      // Continue to check Passenger profile before returning UNAUTHORIZED
      driverData = null;
    } else {
      handleFirestoreError(err, OperationType.GET, `drivers/${user.uid}`);
    }
  }

  if (!driverData && tokenRole !== 'DRIVER') {
    // 3. PASSENGER CHECK — Google One-Tap / Minimalist Passenger Sync (/users/{uid})
    const isGoogleProvider = user.providerData.some((p) => p.providerId === 'google.com');
    const userRef = doc(db, 'users', user.uid);
    let userDocData: Record<string, any> | null = null;
    try {
      const userSnap = await getDoc(userRef);
      if (userSnap.exists()) {
        userDocData = userSnap.data();
      }
    } catch {
      // Ignore transient read errors
    }

    if (userDocData?.role === 'PASSENGER' || isGoogleProvider) {
      const passengerName = String(userDocData?.name || user.displayName || email.split('@')[0] || 'Passageiro RIDING');
      const photoUrl = typeof (userDocData?.photoUrl || user.photoURL) === 'string'
        ? String(userDocData?.photoUrl || user.photoURL)
        : undefined;
      const phone = formatAngolaE164(userDocData?.phone || userDocData?.phoneNumber) || undefined;
      const completedRidesCount =
        typeof userDocData?.completedRidesCount === 'number' ? userDocData.completedRidesCount : 0;
      const rawGeohashCounts = userDocData?.geohashRideCounts;
      const geohashRideCounts: Record<string, number> = {};
      if (rawGeohashCounts && typeof rawGeohashCounts === 'object') {
        for (const [gh, count] of Object.entries(rawGeohashCounts as Record<string, unknown>)) {
          if (typeof count === 'number' && Number.isFinite(count) && count >= 0) {
            geohashRideCounts[gh] = count;
          }
        }
      }

      if (!userDocData && user.emailVerified) {
        try {
          const nowIso = new Date().toISOString();
          await setDoc(
            userRef,
            {
              id: user.uid,
              name: passengerName,
              email,
              ...(photoUrl ? { photoUrl } : {}),
              role: 'PASSENGER',
              emailVerified: true,
              createdAt: nowIso,
              updatedAt: nowIso
            },
            { merge: true }
          );
        } catch (err) {
          console.warn('[RIDING.ao Passenger AutoSync]:', err);
        }
      }

      return {
        status: 'PASSENGER',
        uid: user.uid,
        email,
        name: passengerName,
        ...(photoUrl ? { photoUrl } : {}),
        ...(phone ? { phone } : {}),
        completedRidesCount,
        geohashRideCounts
      };
    }

    return {
      status: 'UNAUTHORIZED',
      uid: user.uid,
      email,
      reason: 'Esta conta não está registada como Motorista ativo.'
    };
  }

  if (driverData?.accountStatus === 'blocked' || driverData?.accountStatus === 'suspended') {
    return {
      status: 'BLOCKED',
      uid: user.uid,
      email,
      reason: driverData.blockedReason || 'Conta de motorista suspensa pelo Administrador.'
    };
  }

  // Auto-promote onboardingStep 1 -> 2 if user clicked verification link before reopening app
  if (user.emailVerified && driverData && driverData.onboardingStep === 1) {
    try {
      await updateDoc(driverRef, {
        emailVerified: true,
        onboardingStep: 2,
        updatedAt: new Date().toISOString()
      });
      driverData = { ...driverData, emailVerified: true, onboardingStep: 2 };
    } catch {
      // Best-effort sync
    }
  }

  const profile = normalizeDriverDoc(user.uid, email, driverData, user);

  // Read isolated wallet balance if email verified
  if (user.emailVerified) {
    try {
      const walletSnap = await getDoc(doc(db, 'driver_wallets', user.uid));
      if (walletSnap.exists()) {
        const wData = walletSnap.data();
        if (typeof wData?.balanceAOA === 'number') {
          profile.walletBalanceAOA = wData.balanceAOA;
        }
      }
    } catch {
      // Keep driver document balance fallback
    }
  }

  return {
    status: 'DRIVER',
    uid: user.uid,
    email,
    driverProfile: profile
  };
}

/**
 * PASSO 1 — Registo Ultra Rápido do Motorista (Tela do Passageiro -> Botão "Dirigir")
 * Apenas Nome, Telemóvel, E-mail e Palavra-passe.
 */
export async function registerDriverQuickOnboarding(input: {
  name: string;
  phone: string;
  email: string;
  password: string;
}): Promise<RoleResolutionResult> {
  const cleanEmail = input.email.trim().toLowerCase();
  if (isSuperAdminEmailAddress(cleanEmail)) {
    throw new Error('Este e-mail é reservado ao Super Admin.');
  }
  const formattedPhone = formatAngolaE164(input.phone);
  if (!formattedPhone) {
    throw new Error('Introduza um telemóvel angolano válido (+244 9XX XXX XXX).');
  }

  let user: User;
  try {
    const cred = await createUserWithEmailAndPassword(auth, cleanEmail, input.password);
    user = cred.user;
    await updateProfile(user, { displayName: input.name.trim() });
    await sendEmailVerification(user);
  } catch (error) {
    throw new Error(mapFirebaseAuthError(error));
  }

  const nowIso = new Date().toISOString();
  try {
    await setDoc(doc(db, 'drivers', user.uid), {
      uid: user.uid,
      id: user.uid,
      name: input.name.trim(),
      email: cleanEmail,
      phone: formattedPhone,
      vehicleModel: '',
      plateNumber: '',
      licenseNumber: '',
      address: '',
      lat: HUAMBO_DEFAULT_LAT,
      lng: HUAMBO_DEFAULT_LNG,
      geohash: HUAMBO_DEFAULT_GEOHASH,
      status: 'offline',
      accountStatus: 'active',
      onboardingStep: 1,
      emailVerified: false,
      verified: false,
      docsSubmitted: false,
      phoneConfirmed: false,
      completedTrips: 0,
      walletBalanceAOA: 0,
      rating: 5.0,
      createdAt: nowIso,
      updatedAt: nowIso
    });

    await setDoc(doc(db, 'users', user.uid), {
      id: user.uid,
      name: input.name.trim(),
      email: cleanEmail,
      phoneNumber: formattedPhone,
      role: 'DRIVER',
      emailVerified: false,
      createdAt: nowIso
    });

    await setDoc(doc(db, 'driver_wallets', user.uid), {
      driverId: user.uid,
      balanceAOA: 0,
      currency: 'AOA',
      updatedAt: nowIso
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `drivers/${user.uid}`);
  }

  return await resolveUserRoleFromFirebase(user);
}

/**
 * PASSO 2 — Poller/Listener automático via reload() para detetar clique no link de verificação
 */
export async function checkAndSyncEmailVerification(): Promise<boolean> {
  const current = auth.currentUser;
  if (!current) return false;

  await current.reload();
  if (!current.emailVerified) return false;

  // Refresh token so Firestore security rules immediately observe token.email_verified == true
  await getIdTokenResult(current, true);

  const nowIso = new Date().toISOString();
  try {
    await updateDoc(doc(db, 'drivers', current.uid), {
      emailVerified: true,
      onboardingStep: 2,
      updatedAt: nowIso
    });
    await updateDoc(doc(db, 'users', current.uid), {
      emailVerified: true,
      updatedAt: nowIso
    });
  } catch (err) {
    console.warn('[RIDING.ao EmailVerify Sync]:', err);
  }
  return true;
}

/**
 * PASSO 3 — Completar Cadastro Básico (Viatura, Licença de Condução e Morada + Áudio opcional de 4s)
 */
export async function completeDriverBasicProfile(
  uid: string,
  input: {
    vehicleModel: string;
    plateNumber: string;
    licenseNumber: string;
    address: string;
    welcomeAudioUrl?: string;
  }
): Promise<void> {
  if (!auth.currentUser || auth.currentUser.uid !== uid || !auth.currentUser.emailVerified) {
    throw new Error('Confirme primeiro o e-mail antes de atualizar o cadastro.');
  }

  const nowIso = new Date().toISOString();
  try {
    await updateDoc(doc(db, 'drivers', uid), {
      vehicleModel: input.vehicleModel.trim(),
      plateNumber: input.plateNumber.trim().toUpperCase(),
      licenseNumber: input.licenseNumber.trim().toUpperCase(),
      address: input.address.trim(),
      ...(input.welcomeAudioUrl ? { welcomeAudioUrl: input.welcomeAudioUrl } : {}),
      onboardingStep: 3,
      updatedAt: nowIso
    });
    await updateDoc(doc(db, 'drivers_online', uid), {
      vehicleModel: input.vehicleModel.trim(),
      plateNumber: input.plateNumber.trim().toUpperCase(),
      updatedAt: nowIso
    }).catch(() => {});
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `drivers/${uid}`);
  }
}

/**
 * PASSO 4 — Submissão de Documentos (Livrete, BI, Carta, Telemóvel e Voz de Boas-Vindas)
 */
export async function submitDriverVerificationDocs(
  uid: string,
  input: {
    phone: string;
    docUrls: DriverDocUrls;
    welcomeAudioUrl?: string;
  }
): Promise<void> {
  if (!auth.currentUser || auth.currentUser.uid !== uid || !auth.currentUser.emailVerified) {
    throw new Error('Sessão de motorista verificada necessária.');
  }
  const formattedPhone = formatAngolaE164(input.phone);
  if (!formattedPhone) {
    throw new Error('Confirme um telemóvel angolano válido (+244 9XX XXX XXX).');
  }

  try {
    await updateDoc(doc(db, 'drivers', uid), {
      phone: formattedPhone,
      phoneConfirmed: true,
      docUrls: input.docUrls,
      ...(input.welcomeAudioUrl ? { welcomeAudioUrl: input.welcomeAudioUrl } : {}),
      docsSubmitted: true,
      onboardingStep: 4,
      updatedAt: new Date().toISOString()
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `drivers/${uid}`);
  }
}

export async function updateDriverWelcomeAudioUrl(uid: string, welcomeAudioUrl: string): Promise<void> {
  if (!auth.currentUser || auth.currentUser.uid !== uid || !auth.currentUser.emailVerified) {
    throw new Error('Sessão inválida.');
  }
  try {
    await updateDoc(doc(db, 'drivers', uid), {
      welcomeAudioUrl,
      updatedAt: new Date().toISOString()
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `drivers/${uid}`);
  }
}

export async function incrementDriverCompletedTripsInFirestore(
  uid: string,
  nextCompletedTrips: number
): Promise<void> {
  if (!auth.currentUser || auth.currentUser.uid !== uid || !auth.currentUser.emailVerified) {
    return;
  }
  try {
    await updateDoc(doc(db, 'drivers', uid), {
      completedTrips: nextCompletedTrips,
      updatedAt: new Date().toISOString()
    });
  } catch (err) {
    console.warn('[RIDING.ao CompletedTrips Sync]:', err);
  }
}

export async function signInUnifiedWithEmailPassword(
  email: string,
  password: string
): Promise<RoleResolutionResult> {
  try {
    const credential = await signInWithEmailAndPassword(auth, email.trim(), password);
    await credential.user.reload();
    return await resolveUserRoleFromFirebase(credential.user);
  } catch (error) {
    throw new Error(mapFirebaseAuthError(error));
  }
}

export async function resendCurrentVerificationEmail(): Promise<void> {
  const current = auth.currentUser;
  if (!current) {
    throw new Error('Sessão expirada. Introduza novamente o seu e-mail e senha.');
  }
  try {
    await sendEmailVerification(current);
  } catch (error) {
    throw new Error(mapFirebaseAuthError(error));
  }
}

export async function sendAccountPasswordReset(email: string): Promise<void> {
  try {
    await sendPasswordResetEmail(auth, email.trim());
  } catch (error) {
    throw new Error(mapFirebaseAuthError(error));
  }
}

export async function signInPassengerWithGoogle(): Promise<RoleResolutionResult> {
  try {
    const provider = new GoogleAuthProvider();
    provider.setCustomParameters({ prompt: 'select_account' });
    const credential = await signInWithPopup(auth, provider);
    const user = credential.user;
    const email = (user.email || '').trim().toLowerCase();

    if (!isSuperAdminEmailAddress(email)) {
      let existingDriver = false;
      try {
        const dSnap = await getDoc(doc(db, 'drivers', user.uid));
        existingDriver = dSnap.exists();
      } catch {
        existingDriver = false;
      }

      if (!existingDriver && user.emailVerified) {
        const nowIso = new Date().toISOString();
        const userRef = doc(db, 'users', user.uid);
        const existingUserSnap = await getDoc(userRef).catch(() => null);
        const payload: Record<string, any> = {
          id: user.uid,
          name: user.displayName || email.split('@')[0] || 'Passageiro RIDING',
          email,
          ...(user.photoURL ? { photoUrl: user.photoURL } : {}),
          role: 'PASSENGER',
          emailVerified: true,
          updatedAt: nowIso
        };
        if (!existingUserSnap || !existingUserSnap.exists()) {
          payload.createdAt = nowIso;
        }
        await setDoc(userRef, payload, { merge: true });
      }
    }

    return await resolveUserRoleFromFirebase(user);
  } catch (error) {
    throw new Error(mapFirebaseAuthError(error));
  }
}

export async function signOutUnifiedSession(): Promise<void> {
  await signOut(auth);
}

/**
 * Super Admin Driver Onboarding inside /master
 */
export async function registerDriverAccountBySuperAdmin(input: {
  name: string;
  email: string;
  password: string;
  phone: string;
  vehicleModel: string;
  vehiclePlate: string;
}): Promise<{ uid: string; email: string; verificationSent: boolean }> {
  const currentAdmin = auth.currentUser;
  if (!currentAdmin || !currentAdmin.emailVerified || !isSuperAdminEmailAddress(currentAdmin.email)) {
    throw new Error('Apenas o Super Admin autenticado (fevereirosila1@gmail.com) pode cadastrar motoristas.');
  }

  const cleanEmail = input.email.trim().toLowerCase();
  if (isSuperAdminEmailAddress(cleanEmail)) {
    throw new Error('Este e-mail é reservado exclusivamente ao Super Admin.');
  }

  const secondaryApp = getSecondaryRegistrarApp();
  const secondaryAuth = getAuth(secondaryApp);

  let newUid = '';
  try {
    const cred = await createUserWithEmailAndPassword(secondaryAuth, cleanEmail, input.password);
    newUid = cred.user.uid;
    await updateProfile(cred.user, { displayName: input.name.trim() });
    await sendEmailVerification(cred.user);
  } catch (error) {
    throw new Error(mapFirebaseAuthError(error));
  } finally {
    await signOut(secondaryAuth).catch(() => {});
  }

  const nowIso = new Date().toISOString();
  try {
    await setDoc(doc(db, 'drivers', newUid), {
      uid: newUid,
      id: newUid,
      name: input.name.trim(),
      email: cleanEmail,
      phone: input.phone.trim(),
      vehicleModel: input.vehicleModel.trim(),
      plateNumber: input.vehiclePlate.trim().toUpperCase(),
      licenseNumber: '',
      address: 'Huambo',
      lat: HUAMBO_DEFAULT_LAT,
      lng: HUAMBO_DEFAULT_LNG,
      geohash: HUAMBO_DEFAULT_GEOHASH,
      status: 'offline',
      accountStatus: 'active',
      onboardingStep: 3,
      emailVerified: false,
      verified: false,
      docsSubmitted: false,
      phoneConfirmed: true,
      walletBalanceAOA: 0,
      rating: 5.0,
      completedTrips: 0,
      createdAt: nowIso,
      updatedAt: nowIso
    });

    await setDoc(doc(db, 'users', newUid), {
      id: newUid,
      name: input.name.trim(),
      email: cleanEmail,
      phoneNumber: input.phone.trim(),
      role: 'DRIVER',
      emailVerified: false,
      createdAt: nowIso
    });

    await setDoc(doc(db, 'driver_wallets', newUid), {
      driverId: newUid,
      balanceAOA: 0,
      currency: 'AOA',
      updatedAt: nowIso
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `drivers/${newUid}`);
  }

  return {
    uid: newUid,
    email: cleanEmail,
    verificationSent: true
  };
}

/**
 * Super Admin /master: Subscribe to real registered drivers for quick document review & verified: true approval
 */
export function subscribeToSuperAdminDriversList(
  onDrivers: (drivers: AuthenticatedDriverProfile[]) => void
): () => void {
  const driversQuery = query(collection(db, 'drivers'), limit(50));
  return onSnapshot(
    driversQuery,
    (snap) => {
      const list: AuthenticatedDriverProfile[] = snap.docs.map((dSnap) => {
        const d = dSnap.data();
        return {
          uid: dSnap.id,
          name: String(d.name || 'Motorista'),
          email: String(d.email || ''),
          phone: String(d.phone || ''),
          vehicleModel: String(d.vehicleModel || 'Por definir'),
          vehiclePlate: String(d.plateNumber || 'Por definir'),
          licenseNumber: String(d.licenseNumber || ''),
          address: String(d.address || ''),
          walletBalanceAOA: typeof d.walletBalanceAOA === 'number' ? d.walletBalanceAOA : 0,
          rating: typeof d.rating === 'number' ? d.rating : 5.0,
          completedTrips: typeof d.completedTrips === 'number' ? d.completedTrips : 0,
          status: d.status === 'online' ? 'online' : 'offline',
          accountStatus: d.accountStatus || 'active',
          onboardingStep: typeof d.onboardingStep === 'number' ? (d.onboardingStep as 1 | 2 | 3 | 4) : 2,
          emailVerified: Boolean(d.emailVerified),
          verified: Boolean(d.verified),
          docsSubmitted: Boolean(d.docsSubmitted),
          phoneConfirmed: Boolean(d.phoneConfirmed),
          docUrls: d.docUrls as DriverDocUrls | undefined,
          welcomeAudioUrl: typeof d.welcomeAudioUrl === 'string' ? d.welcomeAudioUrl : undefined,
          lat: typeof d.lat === 'number' ? d.lat : HUAMBO_DEFAULT_LAT,
          lng: typeof d.lng === 'number' ? d.lng : HUAMBO_DEFAULT_LNG,
          geohash: String(d.geohash || HUAMBO_DEFAULT_GEOHASH)
        };
      });
      onDrivers(list);
    },
    (err) => {
      console.warn('[RIDING.ao SuperAdmin Drivers List]:', err.message);
    }
  );
}

export interface DriverOnlinePublicMetadata {
  name?: string;
  status?: 'online' | 'offline';
  verified?: boolean;
  vehicleModel?: string;
  plateNumber?: string;
  rating?: number;
}

export async function mirrorDriverOnlineProjection(
  uid: string,
  data: {
    lat: number;
    lng: number;
    geohash: string;
    status: 'online' | 'offline';
    name?: string;
    verified?: boolean;
    vehicleModel?: string;
    plateNumber?: string;
    rating?: number;
    updatedAt?: string;
  }
): Promise<void> {
  const payload: Record<string, unknown> = {
    uid,
    lat: data.lat,
    lng: data.lng,
    geohash: data.geohash,
    status: data.status,
    updatedAt: data.updatedAt || new Date().toISOString()
  };
  if (typeof data.name === 'string' && data.name.trim()) payload.name = data.name.trim();
  if (typeof data.verified === 'boolean') payload.verified = data.verified;
  if (typeof data.vehicleModel === 'string') payload.vehicleModel = data.vehicleModel;
  if (typeof data.plateNumber === 'string') payload.plateNumber = data.plateNumber;
  if (typeof data.rating === 'number') payload.rating = data.rating;

  try {
    await setDoc(doc(db, 'drivers_online', uid), payload, { merge: true });
  } catch (err) {
    console.warn(`[RIDING.ao drivers_online sync (${uid})]:`, err);
  }
}

export async function savePassengerPhoneInFirestore(uid: string, rawPhone: string): Promise<string> {
  const formatted = formatAngolaE164(rawPhone);
  if (!formatted) {
    throw new Error('Introduza um telemóvel angolano válido (+244 9XX XXX XXX).');
  }
  if (auth.currentUser && auth.currentUser.uid === uid) {
    try {
      await setDoc(
        doc(db, 'users', uid),
        {
          phone: formatted,
          phoneNumber: formatted,
          updatedAt: new Date().toISOString()
        },
        { merge: true }
      );
    } catch (err) {
      console.warn('[RIDING.ao Passenger Phone Sync]:', err);
    }
  }
  return formatted;
}

export async function incrementPassengerTrustInFirestore(uid: string, originGeohash6: string): Promise<void> {
  if (!auth.currentUser || auth.currentUser.uid !== uid || !originGeohash6) {
    return;
  }
  try {
    await setDoc(
      doc(db, 'users', uid),
      {
        completedRidesCount: increment(1),
        geohashRideCounts: {
          [originGeohash6]: increment(1)
        },
        updatedAt: new Date().toISOString()
      },
      { merge: true }
    );
  } catch (err) {
    console.warn('[RIDING.ao Passenger Trust Sync]:', err);
  }
}

export async function approveDriverVerificationBySuperAdmin(driverUid: string): Promise<void> {
  const currentAdmin = auth.currentUser;
  if (!currentAdmin || !currentAdmin.emailVerified || !isSuperAdminEmailAddress(currentAdmin.email)) {
    throw new Error('Apenas o Super Admin pode ativar a verificação oficial.');
  }

  const driverSnap = await getDoc(doc(db, 'drivers', driverUid));
  const driverData = driverSnap.exists() ? driverSnap.data() : null;
  const formattedPhone = formatAngolaE164(driverData?.phone);
  if (!driverSnap.exists() || !formattedPhone || !isValidAngolaPhone(formattedPhone)) {
    throw new Error('Motorista sem número de telemóvel angolano válido (+244 9XX XXX XXX).');
  }

  const nowIso = new Date().toISOString();
  try {
    await updateDoc(doc(db, 'drivers', driverUid), {
      verified: true,
      phone: formattedPhone,
      phoneConfirmed: true,
      accountStatus: 'active',
      onboardingStep: 4,
      updatedAt: nowIso
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `drivers/${driverUid}`);
  }

  await mirrorDriverOnlineProjection(driverUid, {
    lat: typeof driverData?.lat === 'number' ? driverData.lat : HUAMBO_DEFAULT_LAT,
    lng: typeof driverData?.lng === 'number' ? driverData.lng : HUAMBO_DEFAULT_LNG,
    geohash: String(driverData?.geohash || HUAMBO_DEFAULT_GEOHASH),
    status: driverData?.status === 'online' ? 'online' : 'offline',
    name: String(driverData?.name || 'Motorista RIDING'),
    verified: true,
    vehicleModel: String(driverData?.vehicleModel || ''),
    plateNumber: String(driverData?.plateNumber || driverData?.vehiclePlate || ''),
    rating: typeof driverData?.rating === 'number' ? driverData.rating : 5.0,
    updatedAt: nowIso
  });
}

export async function updateIsolatedDriverStatus(
  uid: string,
  status: 'online' | 'offline',
  coords?: { lat: number; lng: number; geohash: string },
  publicMeta?: DriverOnlinePublicMetadata
): Promise<void> {
  if (!auth.currentUser || auth.currentUser.uid !== uid || !auth.currentUser.emailVerified) {
    return;
  }
  const nowIso = new Date().toISOString();
  try {
    await updateDoc(doc(db, 'drivers', uid), {
      status,
      ...(coords ? { lat: coords.lat, lng: coords.lng, geohash: coords.geohash } : {}),
      updatedAt: nowIso
    });
  } catch (error) {
    const code = (error as { code?: string } | null)?.code;
    if (code === 'not-found') {
      console.warn(`[RIDING.ao Driver Status (${uid})]: perfil ainda não inicializado no Firestore.`);
      return;
    }
    handleFirestoreError(error, OperationType.UPDATE, `drivers/${uid}`);
  }

  if (coords) {
    await mirrorDriverOnlineProjection(uid, {
      lat: coords.lat,
      lng: coords.lng,
      geohash: coords.geohash,
      status,
      name: publicMeta?.name,
      verified: publicMeta?.verified,
      vehicleModel: publicMeta?.vehicleModel,
      plateNumber: publicMeta?.plateNumber,
      rating: publicMeta?.rating,
      updatedAt: nowIso
    });
  } else if (status === 'offline') {
    await updateDoc(doc(db, 'drivers_online', uid), {
      status: 'offline',
      updatedAt: nowIso
    }).catch(() => {});
  }
}

export async function updateIsolatedDriverLocation(
  uid: string,
  coords: { lat: number; lng: number; geohash: string; speed?: number; heading?: number },
  publicMeta?: DriverOnlinePublicMetadata
): Promise<void> {
  if (!auth.currentUser || auth.currentUser.uid !== uid || !auth.currentUser.emailVerified) {
    return;
  }
  const nowIso = new Date().toISOString();
  try {
    await updateDoc(doc(db, 'drivers', uid), {
      lat: coords.lat,
      lng: coords.lng,
      geohash: coords.geohash,
      ...(typeof coords.speed === 'number' ? { speed: coords.speed } : {}),
      ...(typeof coords.heading === 'number' ? { heading: coords.heading } : {}),
      updatedAt: nowIso
    });
  } catch (error) {
    const code = (error as { code?: string } | null)?.code;
    if (code === 'not-found') {
      console.warn(`[RIDING.ao Driver GPS Sync (${uid})]: documento inexistente no Firestore; ignorado sem sobrescrever perfil.`);
      return;
    }
    console.warn(`[RIDING.ao Driver GPS Sync (${uid})]:`, error);
  }

  await mirrorDriverOnlineProjection(uid, {
    lat: coords.lat,
    lng: coords.lng,
    geohash: coords.geohash,
    status: publicMeta?.status || 'online',
    name: publicMeta?.name,
    verified: publicMeta?.verified,
    vehicleModel: publicMeta?.vehicleModel,
    plateNumber: publicMeta?.plateNumber,
    rating: publicMeta?.rating,
    updatedAt: nowIso
  });
}

export function subscribeToIsolatedDriverData(
  uid: string,
  callbacks: {
    onProfile: (partial: Partial<AuthenticatedDriverProfile>) => void;
    onWallet: (balanceAOA: number) => void;
    onRides: (rides: AuthenticatedRideRecord[]) => void;
  }
): () => void {
  const unsubDriver = onSnapshot(
    doc(db, 'drivers', uid),
    (snap) => {
      if (snap.exists()) {
        const d = snap.data();
        callbacks.onProfile({
          name: typeof d.name === 'string' ? d.name : undefined,
          phone: typeof d.phone === 'string' ? d.phone : undefined,
          vehicleModel: typeof d.vehicleModel === 'string' ? d.vehicleModel : undefined,
          vehiclePlate: typeof d.plateNumber === 'string' ? d.plateNumber : undefined,
          licenseNumber: typeof d.licenseNumber === 'string' ? d.licenseNumber : undefined,
          address: typeof d.address === 'string' ? d.address : undefined,
          onboardingStep: typeof d.onboardingStep === 'number' ? (d.onboardingStep as 1 | 2 | 3 | 4) : undefined,
          emailVerified: typeof d.emailVerified === 'boolean' ? d.emailVerified : undefined,
          verified: typeof d.verified === 'boolean' ? d.verified : undefined,
          docsSubmitted: typeof d.docsSubmitted === 'boolean' ? d.docsSubmitted : undefined,
          phoneConfirmed: typeof d.phoneConfirmed === 'boolean' ? d.phoneConfirmed : undefined,
          docUrls: d.docUrls as DriverDocUrls | undefined,
          welcomeAudioUrl: typeof d.welcomeAudioUrl === 'string' ? d.welcomeAudioUrl : undefined,
          rating: typeof d.rating === 'number' ? d.rating : undefined,
          completedTrips: typeof d.completedTrips === 'number' ? d.completedTrips : undefined,
          status: d.status === 'online' ? 'online' : 'offline',
          lat: typeof d.lat === 'number' ? d.lat : undefined,
          lng: typeof d.lng === 'number' ? d.lng : undefined
        });
      }
    },
    (err) => {
      console.warn('[RIDING.ao Driver Profile Listener]:', err.message);
    }
  );

  const unsubWallet = onSnapshot(
    doc(db, 'driver_wallets', uid),
    (snap) => {
      if (snap.exists()) {
        const d = snap.data();
        if (typeof d.balanceAOA === 'number') {
          callbacks.onWallet(d.balanceAOA);
        }
      }
    },
    (err) => {
      console.warn('[RIDING.ao Driver Wallet Listener]:', err.message);
    }
  );

  const ridesQuery = query(
    collection(db, 'rides'),
    where('driverId', '==', uid),
    limit(20)
  );
  const unsubRides = onSnapshot(
    ridesQuery,
    (snap) => {
      const items: AuthenticatedRideRecord[] = snap.docs.map((docSnap) => {
        const d = docSnap.data();
        return {
          id: docSnap.id,
          originName: String(d.originName || 'Luanda'),
          destinationName: String(d.destinationName || 'Destino'),
          fareAOA: typeof d.fareAOA === 'number' ? d.fareAOA : 0,
          driverShareAOA: typeof d.driverShareAOA === 'number' ? d.driverShareAOA : Math.round((Number(d.fareAOA) || 0) * 0.85),
          paymentMethod: String(d.paymentMethod || 'CASH'),
          status: String(d.status || 'COMPLETED'),
          createdAt: String(d.createdAt || '')
        };
      });
      callbacks.onRides(items);
    },
    (err) => {
      console.warn('[RIDING.ao Driver Rides Listener]:', err.message);
    }
  );

  return () => {
    unsubDriver();
    unsubWallet();
    unsubRides();
  };
}
