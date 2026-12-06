/* SOS Bridge app-shell cache.
 *
 * The victim app must survive a reload with no network: the authority public
 * key is cached in localStorage, and this service worker keeps the built HTML,
 * JS, CSS and icons available offline. API calls are never cached.
 *
 * Responses are stored with transport headers stripped (gzip, Vary) so the
 * cache can be replayed reliably while offline.
 *
 * Bump CACHE_VERSION when the shell changes materially.
 */
const CACHE_VERSION = 'sos-bridge-shell-v4';
const SHELL = ['/', '/index.html', '/manifest.webmanifest', '/icon.svg'];
const STRIP_HEADERS = [
  'content-encoding',
  'content-length',
  'vary',
  'etag',
  'last-modified',
  'date',
  'server',
];

async function storeResponse(cache, request, response) {
  if (!response || !response.ok) return;
  const headers = new Headers(response.headers);
  for (const header of STRIP_HEADERS) headers.delete(header);
  const body = await response.clone().blob();
  await cache.put(
    request,
    new Response(body, {
      status: response.status,
      statusText: response.statusText,
      headers,
    }),
  );
}

async function precacheUrl(cache, path) {
  try {
    const response = await fetch(path, { cache: 'reload' });
    await storeResponse(cache, path, response);
    return response;
  } catch {
    return null;
  }
}

/** Cache the built HTML plus every /assets/* file it references. */
async function precacheShell() {
  const cache = await caches.open(CACHE_VERSION);
  const indexResponse = await precacheUrl(cache, '/index.html');
  await Promise.allSettled(
    SHELL.filter((path) => path !== '/index.html').map((path) => precacheUrl(cache, path)),
  );

  if (!indexResponse?.ok) return;
  try {
    const html = await indexResponse.clone().text();
    const assets = [...html.matchAll(/(?:src|href)="(\/assets\/[^"]+)"/g)].map(
      (match) => match[1],
    );
    await Promise.allSettled(
      [...new Set(assets)].map((path) => precacheUrl(cache, path)),
    );
  } catch {
    // The runtime cache will fill in on the next visit.
  }
}

self.addEventListener('install', (event) => {
  event.waitUntil(precacheShell().then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((key) => key !== CACHE_VERSION).map((key) => caches.delete(key))),
      )
      .then(() => self.clients.claim()),
  );
});

function isCacheable(request, url) {
  if (request.method !== 'GET') return false;
  if (url.origin !== self.location.origin) return false;
  if (url.pathname.startsWith('/api') || url.pathname.startsWith('/health')) return false;
  return true;
}

self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);
  if (!isCacheable(event.request, url)) return;

  // Navigations: network first so a fresh deploy wins, cache fallback offline.
  if (event.request.mode === 'navigate') {
    event.respondWith(
      fetch(event.request)
        .then((response) => {
          if (response.ok) {
            const cacheCopy = response.clone();
            event.waitUntil(
              caches
                .open(CACHE_VERSION)
                .then((cache) => storeResponse(cache, '/index.html', cacheCopy)),
            );
          }
          return response;
        })
        .catch(() =>
          caches
            .match('/index.html', { ignoreVary: true })
            .then((cached) => cached ?? Response.error()),
        ),
    );
    return;
  }

  // Static assets: cache first, then network, then cache the result.
  event.respondWith(
    caches.match(event.request, { ignoreVary: true }).then(
      (cached) =>
        cached ??
        fetch(event.request).then((response) => {
          if (response.ok) {
            const cacheCopy = response.clone();
            event.waitUntil(
              caches
                .open(CACHE_VERSION)
                .then((cache) => storeResponse(cache, event.request, cacheCopy)),
            );
          }
          return response;
        }),
    ),
  );
});
