/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * RIDING.ao — Zero-Intervention Silent Auto-Updater & Chunk Recovery
 * Guarantees:
 * - Zero programmer intervention (driven automatically by Vite build fingerprint & SW)
 * - Zero user intervention (no banners, no prompts, no dialogs, no flicker)
 * - Instant millisecond startup via SW cache + background deploy synchronization
 */

const BOOT_TIMESTAMP = Date.now();
const SWAP_COOLDOWN_MS = 10_000;
const VERSION_CHECK_THROTTLE_MS = 10_000;
const PERIODIC_CHECK_INTERVAL_MS = 60_000;

let lastVersionCheckAt = 0;
let pendingSwapVersion: string | null = null;
let swRegistration: ServiceWorkerRegistration | null = null;
let isInitialized = false;

function getCurrentBuildId(): string {
  try {
    return typeof __APP_BUILD_ID__ === 'string' ? __APP_BUILD_ID__ : 'dev';
  } catch {
    return 'dev';
  }
}

function isUserActivelyTyping(): boolean {
  if (typeof document === 'undefined') return false;
  const active = document.activeElement as HTMLElement | null;
  if (!active) return false;
  const tag = active.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') {
    return true;
  }
  return Boolean(active.isContentEditable);
}

function canExecuteReload(targetVersion?: string): boolean {
  try {
    const now = Date.now();
    const lastAttemptAt = Number(sessionStorage.getItem('riding_silent_swap_at') || '0');
    const lastTargetVer = sessionStorage.getItem('riding_silent_swap_ver') || '';

    if (now - lastAttemptAt < SWAP_COOLDOWN_MS) return false;
    if (targetVersion && lastTargetVer === targetVersion) return false;
    return true;
  } catch {
    return true;
  }
}

function markReloadAttempt(targetVersion?: string): void {
  try {
    sessionStorage.setItem('riding_silent_swap_at', String(Date.now()));
    if (targetVersion) {
      sessionStorage.setItem('riding_silent_swap_ver', targetVersion);
    }
  } catch {
    // Ignore restricted storage environments
  }
}

function performInvisibleSwap(reason: string, targetVersion?: string): void {
  if (typeof window === 'undefined') return;
  if (!canExecuteReload(targetVersion)) return;

  // Never interrupt a user mid-keystroke; defer until input blurs or visibility changes
  if (isUserActivelyTyping() && Date.now() - BOOT_TIMESTAMP > 2500) {
    pendingSwapVersion = targetVersion || 'latest';
    const deferredTrigger = () => {
      if (!isUserActivelyTyping()) {
        document.removeEventListener('focusout', deferredTrigger);
        document.removeEventListener('visibilitychange', deferredTrigger);
        performInvisibleSwap(`${reason} (deferred after input)`, pendingSwapVersion || undefined);
      }
    };
    document.addEventListener('focusout', deferredTrigger, { passive: true });
    document.addEventListener('visibilitychange', deferredTrigger, { passive: true });
    return;
  }

  markReloadAttempt(targetVersion);
  window.location.reload();
}

function isModuleLoadFailure(msg: string): boolean {
  return (
    msg.includes('Failed to fetch dynamically imported module') ||
    msg.includes('Loading chunk') ||
    msg.includes('Importing a module script failed') ||
    msg.includes('Expected a JavaScript-or-Wasm module script') ||
    msg.includes('MIME type of "text/html"')
  );
}

async function checkRemoteVersionSilently(force = false): Promise<void> {
  if (typeof window === 'undefined' || !import.meta.env.PROD) return;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return;

  const now = Date.now();
  if (!force && now - lastVersionCheckAt < VERSION_CHECK_THROTTLE_MS) return;
  lastVersionCheckAt = now;

  try {
    if (swRegistration) {
      swRegistration.update().catch(() => {});
    }

    const res = await fetch(`/version.json?t=${now}`, {
      cache: 'no-store',
      headers: { Accept: 'application/json' },
    });

    if (!res.ok) return;
    const contentType = res.headers.get('content-type') || '';
    if (!contentType.includes('application/json')) return;

    const payload = (await res.json()) as { version?: string };
    const currentBuild = getCurrentBuildId();

    if (
      payload?.version &&
      currentBuild !== 'dev' &&
      payload.version !== currentBuild
    ) {
      // Force SW update first so next navigation loads the newest shell immediately from cache
      if (swRegistration) {
        await swRegistration.update().catch(() => {});
      }
      performInvisibleSwap('New deployment detected silently', payload.version);
    }
  } catch {
    // Offline or transient failure: continue working transparently from cache
  }
}

export function initZeroInterventionUpdater(): void {
  if (typeof window === 'undefined' || isInitialized) return;
  isInitialized = true;

  // 1. Atomic chunk-error trap (runs in all environments)
  window.addEventListener('vite:preloadError', (event) => {
    event.preventDefault();
    performInvisibleSwap('Vite preload chunk mismatch');
  });

  window.addEventListener('error', (event) => {
    const errorMsg = event?.message || '';
    if (isModuleLoadFailure(errorMsg)) {
      performInvisibleSwap('Chunk asset or MIME mismatch');
    } else {
      console.warn('[RIDING Global Error Handler] Caught unhandled window error:', event.error || event.message);
    }
  });

  window.addEventListener('unhandledrejection', (event) => {
    const reasonMsg =
      event?.reason instanceof Error
        ? event.reason.message
        : typeof event?.reason === 'string'
        ? event.reason
        : '';
    if (isModuleLoadFailure(reasonMsg)) {
      event.preventDefault();
      performInvisibleSwap('Stale dynamic import module');
      return;
    }
    console.warn('[RIDING Global Rejection Handler] Caught unhandled promise rejection:', event.reason);
  });

  // 2. Production-only Service Worker & background deploy sync
  // (Never intercepts Vite dev modules in preview mode)
  if (!import.meta.env.PROD) return;

  if ('serviceWorker' in navigator) {
    const hadController = Boolean(navigator.serviceWorker.controller);
    let controllerSwapped = false;

    navigator.serviceWorker.addEventListener('controllerchange', () => {
      // Only reload when replacing an ALREADY active previous SW (never on first install)
      if (!hadController || controllerSwapped) return;
      controllerSwapped = true;
      performInvisibleSwap('Service Worker silently activated new version');
    });

    navigator.serviceWorker.addEventListener('message', (event) => {
      const msg = event.data as { type?: string; version?: string } | undefined;
      if (msg?.type === 'RIDING_DEPLOY_DETECTED' && msg.version) {
        const currentBuild = getCurrentBuildId();
        if (currentBuild !== 'dev' && msg.version !== currentBuild) {
          swRegistration?.update().catch(() => {});
          performInvisibleSwap('Background navigation detected deploy', msg.version);
        }
      }
    });

    navigator.serviceWorker
      .register('/sw.js', { scope: '/', updateViaCache: 'none' })
      .then((reg) => {
        swRegistration = reg;
        reg.update().catch(() => {});
      })
      .catch(() => {
        // Fallback silently to /version.json polling if SW registration is blocked
      });
  }

  // 3. Non-blocking background version checks (after initial paint settles)
  const scheduleInitialCheck = () => {
    const run = () => {
      void checkRemoteVersionSilently(true);
    };
    const win = window as Window & {
      requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
    };
    if (typeof win.requestIdleCallback === 'function') {
      win.requestIdleCallback(run, { timeout: 2000 });
    } else {
      window.setTimeout(run, 1200);
    }
  };

  if (document.readyState === 'complete') {
    scheduleInitialCheck();
  } else {
    window.addEventListener('load', scheduleInitialCheck, { once: true });
  }

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') {
      void checkRemoteVersionSilently(false);
    }
  });

  window.addEventListener('online', () => {
    void checkRemoteVersionSilently(true);
  });

  window.setInterval(() => {
    if (document.visibilityState === 'visible') {
      void checkRemoteVersionSilently(false);
    }
  }, PERIODIC_CHECK_INTERVAL_MS);
}
