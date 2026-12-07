const CACHE_NAME = 'rewind-pwa-v3';
const PUBLIC_SHELL_ASSETS = [
  '/manifest.json',
  '/icon.svg',
  '/favicon.ico',
  '/apple-touch-icon.png',
  '/brand/logo-mark.svg',
  '/brand/logo-lockup.svg',
  '/brand/logo-lockup-dark.svg',
  '/brand/logo-mono.svg',
];

const PROTECTED_PREFIXES = [
  '/api/',
  '/welcome',
  '/today',
  '/matrix',
  '/plan',
  '/focus',
  '/habits',
  '/review',
  '/week',
  '/insights',
  '/goals',
  '/settings',
  '/help',
  '/changelog',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(PUBLIC_SHELL_ASSETS).catch(() => undefined))
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key)))
    )
  );
  self.clients.claim();
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'REWIND_PURGE_CACHE') {
    event.waitUntil(
      caches.keys().then((keys) => Promise.all(keys.map((key) => caches.delete(key))))
    );
  }
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin) return;
  if (PROTECTED_PREFIXES.some((prefix) => url.pathname.startsWith(prefix))) {
    return;
  }

  // Only cache static immutable assets or public landing resources (never authenticated views)
  const isStaticAsset =
    url.pathname.startsWith('/assets/') ||
    url.pathname.startsWith('/brand/') ||
    PUBLIC_SHELL_ASSETS.includes(url.pathname);

  if (!isStaticAsset) return;

  event.respondWith(
    fetch(event.request)
      .then((response) => {
        if (response.ok) {
          const clone = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(event.request, clone));
        }
        return response;
      })
      .catch(() => caches.match(event.request))
  );
});
