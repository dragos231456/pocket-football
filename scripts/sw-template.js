// Service worker: keeps a copy of the whole game on the device, so it opens
// instantly and works offline. scripts/build-sw.mjs fills in the two values
// below and writes the result to dist/sw.js.
//
// When a new version is deployed, it is downloaded in the background and used
// the next time the game is opened.
const VERSION = '__VERSION__';
const FILES = __FILES__;

const PREFIX = 'pocket-football-';
const CACHE = PREFIX + VERSION;

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE);
      // Files with a content hash in their name can come from the browser's own
      // cache; the rest must be fresh, or the new version would be built from old files.
      await cache.addAll(
        FILES.map((url) => new Request(url, { cache: /^\/(_expo\/static|assets)\//.test(url) ? 'default' : 'reload' })),
      );
      await self.skipWaiting();
    })(),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const old = (await caches.keys()).filter((key) => key.startsWith(PREFIX) && key !== CACHE);
      await Promise.all(old.map((key) => caches.delete(key)));
      await self.clients.claim();
    })(),
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin || !FILES.includes(url.pathname)) return;
  event.respondWith(
    (async () => {
      const cache = await caches.open(CACHE);
      return (await cache.match(url.pathname)) ?? fetch(request);
    })(),
  );
});
