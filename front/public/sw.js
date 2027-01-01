// Opens the app without network. The data is not handled here: see src/shoppingStore.ts.
// Filled by deploy/nginx/Dockerfile with the files of the build: a new build gives a new worker and a new cache.
const FILES = [/*FILES*/];
const CACHE = 'foody-/*VERSION*/';

self.addEventListener('install', (event) => {
  self.skipWaiting();
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(['/', ...FILES])));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((names) => Promise.all(names.filter((name) => name !== CACHE).map((name) => caches.delete(name))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== location.origin) return;
  if (request.mode === 'navigate' && !url.pathname.startsWith('/api/')) {
    // The latest version, unless the network is missing or too slow.
    event.respondWith(fetch(request, { signal: AbortSignal.timeout(3000) }).catch(async () => (await caches.match('/')) ?? Response.error()));
  } else if (FILES.includes(url.pathname)) {
    event.respondWith(caches.match(url.pathname).then((found) => found ?? fetch(request)));
  }
});
