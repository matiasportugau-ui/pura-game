const CACHE_NAME = 'pura-game-e1-v1.1';
const PRECACHE_URLS = __PRECACHE_URLS__;

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then(async (cache) => {
        for (const url of PRECACHE_URLS) {
          try {
            await cache.add(url);
          } catch {
            // Ignore individual optional misses while caching remaining bundle
          }
        }
      })
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key)))
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  event.respondWith(
    caches.open(CACHE_NAME).then(async (cache) => {
      const cached = await cache.match(req, { ignoreSearch: true });
      if (cached) {
        return cached;
      }

      try {
        const networkResponse = await fetch(req);
        if (networkResponse && networkResponse.ok) {
          await cache.put(req, networkResponse.clone());
        }
        return networkResponse;
      } catch {
        if (req.mode === 'navigate') {
          const fallback = (await cache.match('./index.html')) || (await cache.match('./'));
          if (fallback) return fallback;
        }
        return new Response('Offline', { status: 503, statusText: 'Offline' });
      }
    })
  );
});

self.addEventListener('message', (event) => {
  const data = event.data;
  if (!data || typeof data !== 'object') return;

  if (data.type === 'SKIP_WAITING') {
    self.skipWaiting();
    return;
  }

  if (data.type === 'CHECK_OFFLINE_READY') {
    event.waitUntil(
      (async () => {
        const cache = await caches.open(CACHE_NAME);
        let cachedCount = 0;
        const totalCount = Array.isArray(PRECACHE_URLS) ? PRECACHE_URLS.length : 0;

        if (Array.isArray(PRECACHE_URLS)) {
          for (const url of PRECACHE_URLS) {
            const match = await cache.match(url, { ignoreSearch: true });
            if (match) cachedCount += 1;
          }
        }

        const payload = {
          ready: totalCount > 0 && cachedCount >= totalCount,
          cachedCount,
          totalCount,
          cacheName: CACHE_NAME
        };

        if (event.ports && event.ports[0]) {
          event.ports[0].postMessage(payload);
        } else if (event.source && typeof event.source.postMessage === 'function') {
          event.source.postMessage({ type: 'OFFLINE_READY_STATUS', ...payload });
        }
      })()
    );
  }
});
