/**
 * RIDING.ao - Firebase SDK Initialization & Firestore Service
 * 
 * Provides:
 * - Firebase App, Auth and Firestore instance with dedicated databaseId
 * - Typed Error Handler (handleFirestoreError) conforming to FirestoreErrorInfo
 * - Non-blocking connection verification against Firestore
 */

import { initializeApp, getApps, getApp, FirebaseApp } from 'firebase/app';
import { getAuth, Auth } from 'firebase/auth';
import { initializeFirestore, getFirestore, Firestore, doc, getDocFromServer } from 'firebase/firestore';
import { getStorage, FirebaseStorage } from 'firebase/storage';
import defaultFirebaseConfig from '../../firebase-applet-config.json';
import { clientEnv } from '../config/clientEnv';

// Construct config with priority to essential Vite environment variables, falling back to applet config
export const resolvedFirebaseConfig = {
  apiKey: clientEnv.VITE_FIREBASE_API_KEY || defaultFirebaseConfig.apiKey,
  authDomain: clientEnv.VITE_FIREBASE_AUTH_DOMAIN || defaultFirebaseConfig.authDomain,
  projectId: clientEnv.VITE_FIREBASE_PROJECT_ID || defaultFirebaseConfig.projectId,
  storageBucket: clientEnv.VITE_FIREBASE_STORAGE_BUCKET || defaultFirebaseConfig.storageBucket,
  messagingSenderId: clientEnv.VITE_FIREBASE_MESSAGING_SENDER_ID || defaultFirebaseConfig.messagingSenderId,
  appId: clientEnv.VITE_FIREBASE_APP_ID || defaultFirebaseConfig.appId,
};

// Initialize Firebase App
const app: FirebaseApp = getApps().find((a) => a.name === '[DEFAULT]') || getApps()[0] || initializeApp(resolvedFirebaseConfig);

// Secondary isolated Firebase App used strictly by Super Admin when registering new Driver Auth accounts
// without signing out the active Super Admin session.
export function getSecondaryRegistrarApp(): FirebaseApp {
  const existing = getApps().find((a) => a.name === 'DriverRegistrar');
  return existing || initializeApp(resolvedFirebaseConfig, 'DriverRegistrar');
}

// Database ID provisioned for this applet / default Firestore
export const FIRESTORE_DATABASE_ID =
  (defaultFirebaseConfig as Record<string, unknown>).firestoreDatabaseId as string || '(default)';

// Initialize Firestore (with resilient long-polling auto-detection)
function createFirestoreInstance(): Firestore {
  try {
    if (FIRESTORE_DATABASE_ID && FIRESTORE_DATABASE_ID !== '(default)') {
      return initializeFirestore(app, {
        experimentalAutoDetectLongPolling: true,
      }, FIRESTORE_DATABASE_ID);
    }
    return initializeFirestore(app, {
      experimentalAutoDetectLongPolling: true,
    });
  } catch {
    return FIRESTORE_DATABASE_ID && FIRESTORE_DATABASE_ID !== '(default)'
      ? getFirestore(app, FIRESTORE_DATABASE_ID)
      : getFirestore(app);
  }
}

export const db: Firestore = createFirestoreInstance();

// Initialize Auth & Storage
export const auth: Auth = getAuth(app);
export const storage: FirebaseStorage = getStorage(app);

// -------------------------------------------------------------
// FIRESTORE ERROR HANDLING PROTOCOL
// -------------------------------------------------------------
export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(error: unknown, operationType: OperationType, path: string | null): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid || null,
      email: auth.currentUser?.email || null,
      emailVerified: auth.currentUser?.emailVerified || null,
      isAnonymous: auth.currentUser?.isAnonymous || null,
      tenantId: auth.currentUser?.tenantId || null,
      providerInfo: auth.currentUser?.providerData?.map(provider => ({
        providerId: provider.providerId,
        email: provider.email,
      })) || []
    },
    operationType,
    path
  };
  console.error('[RIDING.ao Firestore Error]:', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

// -------------------------------------------------------------
// CONNECTION HEALTH CHECK
// -------------------------------------------------------------
export async function testFirestoreConnection(): Promise<boolean> {
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    console.warn('[RIDING.ao Firebase] Navigator is currently offline.');
    return false;
  }
  try {
    await getDocFromServer(doc(db, 'system_status', 'connection'));
    return true;
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('[RIDING.ao Firebase] Please check your Firebase configuration (client offline).');
      return false;
    }
    return true;
  }
}
