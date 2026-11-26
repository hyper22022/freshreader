/*
 * FreshReader – Service Worker (für die App-Installation / PWA)
 * Hält nur die Oberfläche bereit. Artikel, Anmeldung und API werden NIE zwischengespeichert.
 * Strategie: immer zuerst aus dem Netz (damit Updates sofort ankommen), nur offline aus dem Cache.
 */
const CACHE = 'freshreader-shell-v2';
const SHELL = ['/', '/app.js', '/account.js', '/qr.js', '/i18n.js', '/styles.css', '/manifest.webmanifest',
  '/icons/icon-192.png', '/icons/icon-512.png', '/icons/maskable-512.png', '/icons/apple-touch-icon.png'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys()
    .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const req = e.request;
  const url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== self.location.origin) return;
  const path = url.pathname === '/index.html' ? '/' : url.pathname;
  if (!SHELL.includes(path)) return; // /api, /auth, /admin, /fulltext → immer direkt ans Netz
  e.respondWith(
    fetch(req)
      .then((res) => {
        if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(path, copy)); }
        return res;
      })
      .catch(() => caches.match(path).then((m) => m || caches.match('/')))
  );
});
