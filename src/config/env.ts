/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * RIDING.ao — Centralized Backend Environment Validation & Configuration
 *
 * Strictly validates ONLY essential variables required for production on Render + Firebase Hosting
 * operating in cash-only mode. Never fails startup due to legacy/removed variables
 * (VITRONIS_*, APPYPAY_*, PAYMENT_*, WEBHOOK_*, LEDGER_*, SHAMIR_*, SMS_*, REDIS_*, layout/feature flags).
 */

export const ESSENTIAL_BACKEND_ENV_KEYS = [
  'NODE_ENV',
  'PORT',
  'APP_NAME',
  'FRONTEND_URL',
  'CORS_ORIGINS',
  'DEFAULT_LOCALE',
  'DEFAULT_TIMEZONE',
  'CURRENCY_CODE',
  'COUNTRY_CODE',
  'HEALTHCHECK_PATH',
  'DATABASE_URL',
  'DATABASE_SSL',
  'FIREBASE_PROJECT_ID',
  'FIREBASE_CLIENT_EMAIL',
  'FIREBASE_PRIVATE_KEY',
  'FIREBASE_STORAGE_BUCKET',
  'GOOGLE_MAPS_API_KEY',
  'JWT_SECRET',
  'SESSION_SECRET',
  'APP_ENCRYPTION_KEY',
  'ADMIN_BOOTSTRAP_SECRET',
  'SUPERUSER_EMAIL',
  'SUPERUSER_PHONE',
  'SYSTEM_MASTER_KEY',
  'RIDING_MIN_RIDE_FARE_AOA',
  'RIDING_DRIVER_SHARE_PERCENT',
  'RIDING_PLATFORM_SHARE_PERCENT',
] as const;

export const REMOVED_ENV_PREFIXES = [
  'VITRONIS_',
  'APPYPAY_',
  'PAYMENT_',
  'WEBHOOK_',
  'LEDGER_',
  'SHAMIR_',
  'SMS_',
  'REDIS_',
  'GEMINI_',
  'RENDER_DEPLOY_HOOK_URL',
  'VITE_FIREBASE_MEASUREMENT_ID',
  'VITE_FIREBASE_VAPID_KEY',
  'MOBILE_',
  'DESKTOP_',
  'PUBLIC_APP_MOBILE_ONLY',
  'DRIVER_APP_MOBILE_ONLY',
  'ADMIN_APP_DESKTOP_PRIORITY',
  'FOUNDER_APP_DESKTOP_PRIORITY',
  'RIDING_APP_NAME',
  'RIDING_DEFAULT_',
  'RIDING_CURRENCY',
  'RIDING_COUNTRY',
  'LUANDA_GEOHASH_PRECISION',
  'PRODUCTION_REQUIRE_',
  'PRODUCTION_DISABLE_',
  'FEATURE_FLAG_',
] as const;

export interface BackendEnvConfig {
  NODE_ENV: 'development' | 'production' | 'test';
  PORT: number;
  APP_NAME: string;
  FRONTEND_URL: string;
  CORS_ORIGINS: string[];
  DEFAULT_LOCALE: string;
  DEFAULT_TIMEZONE: string;
  CURRENCY_CODE: string;
  COUNTRY_CODE: string;
  HEALTHCHECK_PATH: string;
  DATABASE_URL: string;
  DATABASE_SSL: boolean;
  FIREBASE_PROJECT_ID: string;
  FIREBASE_CLIENT_EMAIL: string;
  FIREBASE_PRIVATE_KEY: string;
  FIREBASE_STORAGE_BUCKET: string;
  GOOGLE_MAPS_API_KEY: string;
  JWT_SECRET: string;
  SESSION_SECRET: string;
  APP_ENCRYPTION_KEY: string;
  ADMIN_BOOTSTRAP_SECRET: string;
  SUPERUSER_EMAIL: string;
  SUPERUSER_PHONE: string;
  SYSTEM_MASTER_KEY: string;
  RIDING_MIN_RIDE_FARE_AOA: number;
  RIDING_DRIVER_SHARE_PERCENT: number;
  RIDING_PLATFORM_SHARE_PERCENT: number;
  hasValidFirebaseAdminCert: boolean;
  warnings: string[];
}

function parseBoolean(value: string | undefined, fallback: boolean): boolean {
  if (value === undefined || value.trim() === '') return fallback;
  const normalized = value.trim().toLowerCase();
  if (normalized === 'true' || normalized === '1' || normalized === 'yes') return true;
  if (normalized === 'false' || normalized === '0' || normalized === 'no') return false;
  return fallback;
}

function parsePositiveInt(value: string | undefined, fallback: number): number {
  if (!value || value.trim() === '') return fallback;
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? Math.floor(parsed) : fallback;
}

function parsePercent(value: string | undefined, fallback: number): number {
  if (!value || value.trim() === '') return fallback;
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed >= 0 && parsed <= 100 ? parsed : fallback;
}

function parseCorsOrigins(raw: string | undefined, frontendUrl: string): string[] {
  const source = raw && raw.trim() !== '' ? raw : frontendUrl;
  return source
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);
}

function normalizePrivateKey(raw: string | undefined): string {
  if (!raw) return '';
  return raw.replace(/\\n/g, '\n').trim();
}

function isUsableFirebaseAdminCredentials(clientEmail: string, privateKey: string): boolean {
  if (!clientEmail || !privateKey) return false;
  if (clientEmail.includes('https://') || !clientEmail.includes('@')) return false;
  if (privateKey.includes('SUA_CHAVE_AQUI') || privateKey.includes('SUA_CHAVE_PRIVADA_AQUI')) return false;
  return privateKey.includes('BEGIN PRIVATE KEY') && privateKey.includes('END PRIVATE KEY');
}

export function loadBackendEnv(rawEnv: Record<string, string | undefined> = process.env): BackendEnvConfig {
  const warnings: string[] = [];

  const rawNodeEnv = (rawEnv.NODE_ENV || 'development').trim().toLowerCase();
  const NODE_ENV: BackendEnvConfig['NODE_ENV'] =
    rawNodeEnv === 'production' || rawNodeEnv === 'test' ? rawNodeEnv : 'development';

  // Local AI Studio dev/preview requires port 3000 when PORT is unset; Render supplies PORT=5000/10000
  const PORT = parsePositiveInt(rawEnv.PORT, 3000);
  const APP_NAME = (rawEnv.APP_NAME || 'RIDING.ao').trim();
  const FRONTEND_URL = (rawEnv.FRONTEND_URL || 'https://riding.web.app').trim();
  const CORS_ORIGINS = parseCorsOrigins(
    rawEnv.CORS_ORIGINS,
    `${FRONTEND_URL},https://riding.firebaseapp.com`
  );
  const DEFAULT_LOCALE = (rawEnv.DEFAULT_LOCALE || 'pt-AO').trim();
  const DEFAULT_TIMEZONE = (rawEnv.DEFAULT_TIMEZONE || 'Africa/Luanda').trim();
  const CURRENCY_CODE = (rawEnv.CURRENCY_CODE || 'AOA').trim().toUpperCase();
  const COUNTRY_CODE = (rawEnv.COUNTRY_CODE || 'AO').trim().toUpperCase();

  const rawHealthPath = (rawEnv.HEALTHCHECK_PATH || '/health').trim();
  const HEALTHCHECK_PATH = rawHealthPath.startsWith('/') ? rawHealthPath : `/${rawHealthPath}`;

  const DATABASE_URL = (rawEnv.DATABASE_URL || '').trim();
  const DATABASE_SSL = parseBoolean(rawEnv.DATABASE_SSL, true);

  const FIREBASE_PROJECT_ID = (rawEnv.FIREBASE_PROJECT_ID || 'riding-37f72').trim();
  const FIREBASE_CLIENT_EMAIL = (rawEnv.FIREBASE_CLIENT_EMAIL || '').trim();
  const FIREBASE_PRIVATE_KEY = normalizePrivateKey(rawEnv.FIREBASE_PRIVATE_KEY);
  const FIREBASE_STORAGE_BUCKET = (
    rawEnv.FIREBASE_STORAGE_BUCKET || `${FIREBASE_PROJECT_ID}.firebasestorage.app`
  ).trim();

  const GOOGLE_MAPS_API_KEY = (rawEnv.GOOGLE_MAPS_API_KEY || '').trim();

  const JWT_SECRET = (rawEnv.JWT_SECRET || '').trim();
  const SESSION_SECRET = (rawEnv.SESSION_SECRET || '').trim();
  const APP_ENCRYPTION_KEY = (rawEnv.APP_ENCRYPTION_KEY || '').trim();
  const ADMIN_BOOTSTRAP_SECRET = (rawEnv.ADMIN_BOOTSTRAP_SECRET || '').trim();
  const SUPERUSER_EMAIL = (rawEnv.SUPERUSER_EMAIL || 'fevereirosila1@gmail.com').trim();
  const SUPERUSER_PHONE = (rawEnv.SUPERUSER_PHONE || '').trim();
  const SYSTEM_MASTER_KEY = (rawEnv.SYSTEM_MASTER_KEY || '').trim();

  const RIDING_MIN_RIDE_FARE_AOA = parsePositiveInt(rawEnv.RIDING_MIN_RIDE_FARE_AOA, 500);
  let RIDING_DRIVER_SHARE_PERCENT = parsePercent(rawEnv.RIDING_DRIVER_SHARE_PERCENT, 85);
  let RIDING_PLATFORM_SHARE_PERCENT = parsePercent(rawEnv.RIDING_PLATFORM_SHARE_PERCENT, 15);

  if (RIDING_DRIVER_SHARE_PERCENT + RIDING_PLATFORM_SHARE_PERCENT !== 100) {
    warnings.push(
      `Invalid revenue split (${RIDING_DRIVER_SHARE_PERCENT}/${RIDING_PLATFORM_SHARE_PERCENT}); falling back to 85/15.`
    );
    RIDING_DRIVER_SHARE_PERCENT = 85;
    RIDING_PLATFORM_SHARE_PERCENT = 15;
  }

  const hasValidFirebaseAdminCert = isUsableFirebaseAdminCredentials(FIREBASE_CLIENT_EMAIL, FIREBASE_PRIVATE_KEY);

  if (NODE_ENV === 'production') {
    if (!JWT_SECRET) warnings.push('JWT_SECRET is unset in production.');
    if (!SESSION_SECRET) warnings.push('SESSION_SECRET is unset in production.');
    if (!hasValidFirebaseAdminCert) {
      warnings.push('Firebase Admin private key/email not configured; using projectId-only fallback.');
    }
  }

  return {
    NODE_ENV,
    PORT,
    APP_NAME,
    FRONTEND_URL,
    CORS_ORIGINS,
    DEFAULT_LOCALE,
    DEFAULT_TIMEZONE,
    CURRENCY_CODE,
    COUNTRY_CODE,
    HEALTHCHECK_PATH,
    DATABASE_URL,
    DATABASE_SSL,
    FIREBASE_PROJECT_ID,
    FIREBASE_CLIENT_EMAIL,
    FIREBASE_PRIVATE_KEY,
    FIREBASE_STORAGE_BUCKET,
    GOOGLE_MAPS_API_KEY,
    JWT_SECRET,
    SESSION_SECRET,
    APP_ENCRYPTION_KEY,
    ADMIN_BOOTSTRAP_SECRET,
    SUPERUSER_EMAIL,
    SUPERUSER_PHONE,
    SYSTEM_MASTER_KEY,
    RIDING_MIN_RIDE_FARE_AOA,
    RIDING_DRIVER_SHARE_PERCENT,
    RIDING_PLATFORM_SHARE_PERCENT,
    hasValidFirebaseAdminCert,
    warnings,
  };
}

export const backendEnv = loadBackendEnv();
