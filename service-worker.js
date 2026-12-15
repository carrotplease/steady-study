// 0.5.0 preview UI refresh: force installed preview clients to update cached HTML, CSS and modules.
const IS_PREVIEW_PATH = self.location.pathname.includes('/preview/');
// Share the existing v1 cache namespace in preview so the currently deployed legacy
// service worker does not delete preview assets when it next activates.
const CACHE_NAME = IS_PREVIEW_PATH ? 'steady-forward-v1' : 'steady-forward-v2';
const APP_SHELL = [
  './',
  './index.html',
  './manifest.json',
  './styles/training.css',
  './js/study-store.js',
  './js/topic-catalog.js',
  './js/training.js',
  './js/planner.js',
  './icon-192.png',
  './icon-512.png'
];

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then(cache => cache.addAll(APP_SHELL))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(
        keys.filter(key =>
          !IS_PREVIEW_PATH &&
          key.startsWith('steady-forward-') &&
          key !== CACHE_NAME &&
          key !== 'steady-forward-v1'
        ).map(key => caches.delete(key))
      ))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET' || new URL(request.url).origin !== self.location.origin) return;

  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request).then(response => {
        if (response && response.ok) {
          const copy = response.clone();
          caches.open(CACHE_NAME).then(cache => cache.put(request, copy));
        }
        return response;
      }).catch(() => caches.match(request).then(cached => cached || caches.match('./index.html')))
    );
    return;
  }

  event.respondWith(
    caches.match(request).then(cached => {
      if (cached) return cached;
      return fetch(request).then(response => {
        if (response && response.ok) {
          const copy = response.clone();
          caches.open(CACHE_NAME).then(cache => cache.put(request, copy));
        }
        return response;
      });
    })
  );
});
