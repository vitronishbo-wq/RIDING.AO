/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * RIDING.ao — Real Firebase Authentication, Role Resolution & Driver Isolation Service
 *
 * Security Rules Alignment:
 * - Only verified silajunho@gmail.com can resolve to SUPER_ADMIN (/master)
 * - Drivers require verified Firebase Auth email + active /drivers/{uid} record
 * - Drivers are strictly isolated to their own wallet & trips
 */

import {
  User,
  createUserWithEmailAndPassword,
  getAuth,
  getIdTokenResult,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signOut,
  updateProfile
} from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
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

export const SUPER_ADMIN_EMAIL = 'silajunho@gmail.com';

export type ResolvedAuthRole = 'PUBLIC' | 'DRIVER' | 'SUPER_ADMIN';

export interface AuthenticatedDriverProfile {
  uid: string;
  name: string;
  email: string;
  phone: string;
  vehicleModel: string;
  vehiclePlate: string;
  walletBalanceAOA: number;
  rating: number;
  completedTrips: number;
  status: 'online' | 'offline' | 'arriving' | 'in_trip';
  accountStatus: 'active' | 'pending_verification' | 'blocked' | 'suspended';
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
      status: 'NEEDS_EMAIL_VERIFICATION';
      uid: string;
      email: string;
      intendedRole: 'SUPER_ADMIN' | 'DRIVER';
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
      return 'Já existe uma conta registada com este e-mail.';
    case 'auth/weak-password':
      return 'A senha deve ter pelo menos 6 caracteres.';
    case 'auth/network-request-failed':
      return 'Falha de ligação à rede. Verifique a sua internet.';
    default:
      return error instanceof Error ? error.message : 'Não foi possível concluir a autenticação.';
  }
}

/**
 * Resolves the authenticated user's exact role automatically from Firebase Auth claims + Firestore.
 * Zero client-side role switcher buttons required.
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

  // Enforce verified email for both Super Admin and Driver accounts
  if (!user.emailVerified) {
    return {
      status: 'NEEDS_EMAIL_VERIFICATION',
      uid: user.uid,
      email,
      intendedRole: isAdminEmail ? 'SUPER_ADMIN' : 'DRIVER'
    };
  }

  // 1. SUPER ADMIN CHECK — STRICTLY silajunho@gmail.com (verified + Firestore/Claim)
  if (isAdminEmail) {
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

  // 2. ISOLATED DRIVER CHECK — Only verified drivers registered in /drivers/{uid} or claim DRIVER
  const driverRef = doc(db, 'drivers', user.uid);
  let driverData: Record<string, any> | null = null;
  try {
    const driverSnap = await getDoc(driverRef);
    if (driverSnap.exists()) {
      driverData = driverSnap.data();
    }
  } catch (err) {
    if (tokenRole !== 'DRIVER') {
      return {
        status: 'UNAUTHORIZED',
        uid: user.uid,
        email,
        reason: 'Conta sem permissão de Motorista ou Super Admin.'
      };
    }
    handleFirestoreError(err, OperationType.GET, `drivers/${user.uid}`);
  }

  if (!driverData && tokenRole !== 'DRIVER') {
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

  // Read isolated wallet balance if present
  let walletBalanceAOA = typeof driverData?.walletBalanceAOA === 'number' ? driverData.walletBalanceAOA : 0;
  try {
    const walletSnap = await getDoc(doc(db, 'driver_wallets', user.uid));
    if (walletSnap.exists()) {
      const wData = walletSnap.data();
      if (typeof wData?.balanceAOA === 'number') {
        walletBalanceAOA = wData.balanceAOA;
      }
    }
  } catch {
    // Keep driver document balance fallback if wallet doc not yet provisioned
  }

  const profile: AuthenticatedDriverProfile = {
    uid: user.uid,
    name: String(driverData?.name || user.displayName || 'Motorista Parceiro'),
    email,
    phone: String(driverData?.phone || ''),
    vehicleModel: String(driverData?.vehicleModel || 'Viatura Registada'),
    vehiclePlate: String(driverData?.plateNumber || driverData?.vehiclePlate || 'Luanda'),
    walletBalanceAOA,
    rating: typeof driverData?.rating === 'number' ? driverData.rating : 5.0,
    completedTrips: typeof driverData?.completedTrips === 'number' ? driverData.completedTrips : 0,
    status: driverData?.status === 'online' ? 'online' : 'offline',
    accountStatus: 'active',
    lat: typeof driverData?.lat === 'number' ? driverData.lat : -8.8235,
    lng: typeof driverData?.lng === 'number' ? driverData.lng : 13.236,
    geohash: String(driverData?.geohash || 'kr7b1v')
  };

  return {
    status: 'DRIVER',
    uid: user.uid,
    email,
    driverProfile: profile
  };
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

export async function signOutUnifiedSession(): Promise<void> {
  await signOut(auth);
}

/**
 * Super Admin Driver Onboarding:
 * Registers an isolated Firebase Auth account for the driver via a secondary app instance
 * (keeping the Super Admin logged in), sends the official Firebase Auth email verification link,
 * and creates the isolated Firestore /drivers/{uid}, /users/{uid}, and /driver_wallets/{uid} documents.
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
    throw new Error('Apenas o Super Admin autenticado (silajunho@gmail.com) pode cadastrar motoristas.');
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
      lat: -8.8235,
      lng: 13.236,
      geohash: 'kr7b1v',
      status: 'offline',
      accountStatus: 'active',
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
 * Driver isolated operational status update (online/offline only; zero wallet/role mutation)
 */
export async function updateIsolatedDriverStatus(uid: string, status: 'online' | 'offline'): Promise<void> {
  if (!auth.currentUser || auth.currentUser.uid !== uid || !auth.currentUser.emailVerified) {
    return;
  }
  try {
    await updateDoc(doc(db, 'drivers', uid), {
      status,
      updatedAt: new Date().toISOString()
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `drivers/${uid}`);
  }
}

/**
 * Subscribe strictly to the authenticated driver's own isolated profile, wallet, and rides.
 */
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
