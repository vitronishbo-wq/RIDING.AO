/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * RIDING.ao — Development-Only Unrestricted Access Guard
 *
 * SECURITY & ISOLATION GUARANTEE:
 * - Gated strictly behind `import.meta.env.DEV` AND non-production hostnames.
 * - During `vite build` (`NODE_ENV=production`), `import.meta.env.DEV` is statically
 *   replaced with `false`, causing Rollup to tree-shake this PIN and all DEV-bypass
 *   logic completely out of the production bundle deployed to https://riding1.web.app.
 */

const DEV_SESSION_STORAGE_KEY = 'riding_dev_unrestricted_bypass';
const PRODUCTION_HOSTS = new Set([
  'riding1.web.app',
  'riding1.firebaseapp.com',
  'riding-a6d15.web.app',
  'riding-a6d15.firebaseapp.com',
]);

export const DEV_ACCESS_PIN = import.meta.env.DEV ? '852456' : '';

export function isDevAccessEnvironment(): boolean {
  if (!import.meta.env.DEV) {
    return false;
  }
  if (typeof window === 'undefined') {
    return false;
  }

  const host = (window.location.hostname || '').toLowerCase();
  if (!host || PRODUCTION_HOSTS.has(host)) {
    return false;
  }

  return (
    host === 'localhost' ||
    host === '127.0.0.1' ||
    host === '0.0.0.0' ||
    host.endsWith('.run.app') ||
    host.endsWith('.local')
  );
}

export function verifyDevAccessPin(inputPin: string): boolean {
  if (!import.meta.env.DEV || !isDevAccessEnvironment()) {
    return false;
  }
  return inputPin.trim() === DEV_ACCESS_PIN;
}

export function hasStoredDevAccessSession(): boolean {
  if (!import.meta.env.DEV || !isDevAccessEnvironment()) {
    return false;
  }
  try {
    return window.sessionStorage.getItem(DEV_SESSION_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

export function persistDevAccessSession(active: boolean): void {
  if (!import.meta.env.DEV || !isDevAccessEnvironment()) {
    return;
  }
  try {
    if (active) {
      window.sessionStorage.setItem(DEV_SESSION_STORAGE_KEY, '1');
    } else {
      window.sessionStorage.removeItem(DEV_SESSION_STORAGE_KEY);
    }
  } catch {
    // Ignore storage errors
  }
}
