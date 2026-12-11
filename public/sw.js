/* eslint-disable no-restricted-globals */
/**
 * RIDING.ao — Zero-Intervention Instant-Boot & Silent Auto-Update Service Worker
 *
 * Strategy:
 * 1. Immediate Activation: skipWaiting() + clients.claim() so deploys apply silently with zero user prompts.
 * 2. Millisecond Boot: Navigation shell (/index.html) uses Stale-While-Revalidate for <5ms render,
 *    while validating /version.json in the background to detect and swap new deploys invisibly.
 * 3. Immutable Chunks: Vite content-hashed /assets/* use Cache-First in a shared immutable cache so
 *    unchanged vendor chunks survive across deployments without re-downloading.
 * 4. Strict Network Passthrough: /api/*, /version.json, Firebase/Firestore, Maps, and Vite dev endpoints
 *    bypass the Service Worker completely.
 */

const BUILD_VERSION = '__RIDING_BUILD_VERSION__';
const SHELL_CACHE = `riding-shell-${BUILD_VERSION}`;
const IMMUTABLE_CACHE = 'riding-immutable-v1';
const STATIC_CACHE = `riding-static-${BUILD_VERSION}`;

const PRECACHE_ASSETS = __RIDING_PRECACHE_ASSETS__;

const BYPASS_PREFIXES = [
  '/api/',
  '/health',
  '/ready',
  '/version.json',
  '/sw.js',
  '/@vite/',
  '/src/',
  '/node_modules/',
];

function shouldBypassRequest(url) {
  if (url.origin !== self.location.origin) return true;
  if (BYPASS_PREFIXES.some((prefix) => url.pathname.startsWith(prefix))) return true;
  if (url.searchParams.has('t') || url.searchParams.has('import')) return true;
  return false;
}

function isImmutableAsset(pathname) {
  return pathname.startsWith('/assets/') && /-[a-zA-Z0-9_-]{6,}\.(js|css|woff2?|png|svg|webp|jpg|jpeg)$/i.test(pathname);
}

self.addEventListener('install', (event) => {
  // Activate immediately without waiting for existing tabs to close
  self.skipWaiting();

  event.waitUntil(
    (async () => {
      const shellCache = await caches.open(SHELL_CACHE);
      const immutableCache = await caches.open(IMMUTABLE_CACHE);

      const assets = Array.isArray(PRECACHE_ASSETS) ? PRECACHE_ASSETS : ['/', '/index.html'];

      await Promise.allSettled(
        assets.map(async (assetUrl) => {
          const isHtml = assetUrl === '/' || assetUrl === '/index.html';
          const request = new Request(assetUrl, {
            cache: isHtml ? 'no-store' : 'default',
          });
          const response = await fetch(request);
          if (!response || !response.ok) return;

          const contentType = response.headers.get('content-type') || '';
          if (!isHtml && contentType.includes('text/html')) return;

          if (isHtml) {
            await shellCache.put(assetUrl, response.clone());
            if (assetUrl === '/index.html') {
              await shellCache.put('/', response.clone());
            }
          } else if (isImmutableAsset(assetUrl)) {
            await immutableCache.put(assetUrl, response.clone());
          } else {
            const staticCache = await caches.open(STATIC_CACHE);
            await staticCache.put(assetUrl, response.clone());
          }
        })
      );
    })()
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(
        keys.map((key) => {
          if (key !== SHELL_CACHE && key !== IMMUTABLE_CACHE && key !== STATIC_CACHE) {
            return caches.delete(key);
          }
          return Promise.resolve(false);
        })
      );

      // Trim immutable cache to prevent unbounded growth across many deploys
      try {
        const immutableCache = await caches.open(IMMUTABLE_CACHE);
        const cachedReqs = await immutableCache.keys();
        if (cachedReqs.length > 90) {
          const excess = cachedReqs.length - 90;
          await Promise.all(cachedReqs.slice(0, excess).map((req) => immutableCache.delete(req)));
        }
      } catch {
        // Ignore cleanup errors
      }

      await self.clients.claim();
    })()
  );
});

async function notifyClientsOfNewVersion(version) {
  const clients = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
  for (const client of clients) {
    client.postMessage({ type: 'RIDING_DEPLOY_DETECTED', version });
  }
}

async function checkRemoteVersionInBackground() {
  try {
    const res = await fetch(`/version.json?ts=${Date.now()}`, { cache: 'no-store' });
    if (!res.ok) return;
    const data = await res.json();
    if (data && data.version && BUILD_VERSION !== '__RIDING_BUILD_VERSION__' && data.version !== BUILD_VERSION) {
      await self.registration.update().catch(() => {});
      await notifyClientsOfNewVersion(data.version);
    }
  } catch {
    // Offline or transient network error — keep operating seamlessly from cache
  }
}

async function handleNavigationRequest(event) {
  const shellCache = await caches.open(SHELL_CACHE);
  const cachedShell = (await shellCache.match('/index.html')) || (await shellCache.match('/'));

  const networkFetch = (async () => {
    try {
      const fresh = await fetch('/index.html', { cache: 'no-store' });
      if (fresh && fresh.ok) {
        const contentType = fresh.headers.get('content-type') || '';
        if (contentType.includes('text/html')) {
          await shellCache.put('/index.html', fresh.clone());
          await shellCache.put('/', fresh.clone());
        }
      }
      return fresh;
    } catch {
      return null;
    }
  })();

  if (cachedShell) {
    // Return cached shell in <2ms, while silently checking for new deploys in the background
    event.waitUntil(Promise.allSettled([networkFetch, checkRemoteVersionInBackground()]));
    return cachedShell;
  }

  const fresh = await networkFetch;
  if (fresh) return fresh;

  return new Response(
    '<!doctype html><html lang="pt"><body style="background:#0a0a0a;color:#f5f5f5;margin:0"></body></html>',
    { headers: { 'Content-Type': 'text/html; charset=utf-8' } }
  );
}

async function handleImmutableAsset(request) {
  const cache = await caches.open(IMMUTABLE_CACHE);
  const cached = await cache.match(request);
  if (cached) return cached;

  const response = await fetch(request);
  if (response && response.ok) {
    const contentType = response.headers.get('content-type') || '';
    // CRITICAL: Never cache HTML fallback responses under a JS/CSS asset URL
    if (!contentType.includes('text/html')) {
      cache.put(request, response.clone()).catch(() => {});
    }
  }
  return response;
}

async function handleStaticAsset(event, request) {
  const cache = await caches.open(STATIC_CACHE);
  const cached = await cache.match(request);

  const networkPromise = fetch(request)
    .then((res) => {
      if (res && res.ok) {
        const contentType = res.headers.get('content-type') || '';
        if (!contentType.includes('text/html')) {
          cache.put(request, res.clone()).catch(() => {});
        }
      }
      return res;
    })
    .catch(() => cached);

  if (cached) {
    event.waitUntil(networkPromise);
    return cached;
  }

  return networkPromise;
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  let url;
  try {
    url = new URL(request.url);
  } catch {
    return;
  }

  if (shouldBypassRequest(url)) return;

  if (request.mode === 'navigate') {
    event.respondWith(handleNavigationRequest(event));
    return;
  }

  if (isImmutableAsset(url.pathname)) {
    event.respondWith(handleImmutableAsset(request));
    return;
  }

  if (/\.(png|svg|ico|webp|jpg|jpeg|json|woff2?)$/i.test(url.pathname)) {
    event.respondWith(handleStaticAsset(event, request));
  }
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});
