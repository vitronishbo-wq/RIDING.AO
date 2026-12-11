/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * RIDING.ao — Essential Frontend Environment & Static Operational Defaults
 *
 * Strictly reads ONLY the 7 essential Vite public variables:
 *   VITE_FIREBASE_API_KEY
 *   VITE_FIREBASE_AUTH_DOMAIN
 *   VITE_FIREBASE_PROJECT_ID
 *   VITE_FIREBASE_STORAGE_BUCKET
 *   VITE_FIREBASE_MESSAGING_SENDER_ID
 *   VITE_FIREBASE_APP_ID
 *   VITE_GOOGLE_MAPS_API_KEY
 *
 * All layout/device policies and regional/cash defaults live as static TypeScript constants,
 * never in process.env or import.meta.env.
 */

export const ESSENTIAL_FRONTEND_ENV_KEYS = [
  'VITE_FIREBASE_API_KEY',
  'VITE_FIREBASE_AUTH_DOMAIN',
  'VITE_FIREBASE_PROJECT_ID',
  'VITE_FIREBASE_STORAGE_BUCKET',
  'VITE_FIREBASE_MESSAGING_SENDER_ID',
  'VITE_FIREBASE_APP_ID',
  'VITE_GOOGLE_MAPS_API_KEY',
] as const;

export const clientEnv = {
  VITE_FIREBASE_API_KEY: import.meta.env.VITE_FIREBASE_API_KEY || '',
  VITE_FIREBASE_AUTH_DOMAIN: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || '',
  VITE_FIREBASE_PROJECT_ID: import.meta.env.VITE_FIREBASE_PROJECT_ID || '',
  VITE_FIREBASE_STORAGE_BUCKET: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET || '',
  VITE_FIREBASE_MESSAGING_SENDER_ID: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID || '',
  VITE_FIREBASE_APP_ID: import.meta.env.VITE_FIREBASE_APP_ID || '',
  VITE_GOOGLE_MAPS_API_KEY: import.meta.env.VITE_GOOGLE_MAPS_API_KEY || '',
} as const;

export const STATIC_OPERATIONAL_DEFAULTS = {
  APP_NAME: 'RIDING.ao',
  DEFAULT_LOCALE: 'pt-AO',
  DEFAULT_TIMEZONE: 'Africa/Luanda',
  CURRENCY_CODE: 'AOA',
  COUNTRY_CODE: 'AO',
  LUANDA_GEOHASH_PRECISION: 7,
  MIN_RIDE_FARE_AOA: 500,
  DRIVER_SHARE_PERCENT: 85,
  PLATFORM_SHARE_PERCENT: 15,
  CASH_ONLY_MODE: true,
} as const;
