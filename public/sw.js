// Kayshooter service worker: instant start + offline play once the game has been opened.
// - app shell and hashed build files (/assets/*): cache-first (file names change on every deploy)
// - models, audio, previews, draco: cache as they are used, update in the background
// - page navigations: network first, cached copy when offline
const VERSION = 'ks-v1';
const SHELL = `${VERSION}-shell`;
const RUNTIME = `${VERSION}-runtime`;

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(SHELL).then((c) => c.addAll(['./', 'manifest.webmanifest', 'icons/icon-192.png', 'icons/icon-512.png'])).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => !k.startsWith(VERSION)).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return; // fonts etc. go straight to the network
  if (req.headers.has('range')) return;       // let audio/video range requests pass

  if (req.mode === 'navigate') {
    e.respondWith(fetch(req).then((r) => { const copy = r.clone(); caches.open(SHELL).then((c) => c.put('./', copy)); return r; })
      .catch(() => caches.match('./').then((r) => r || caches.match(req))));
    return;
  }
  const hashed = /\/assets\//.test(url.pathname);
  if (hashed) { // immutable
    e.respondWith(caches.match(req).then((hit) => hit || fetch(req).then((r) => { if (r.ok) { const copy = r.clone(); caches.open(SHELL).then((c) => c.put(req, copy)); } return r; })));
    return;
  }
  // everything else (models, audio, previews, icons): stale-while-revalidate
  e.respondWith(caches.open(RUNTIME).then(async (c) => {
    const hit = await c.match(req);
    const net = fetch(req).then((r) => { if (r.ok) c.put(req, r.clone()); return r; }).catch(() => hit);
    return hit || net;
  }));
});
