/* Service worker: lets PersonalDash open offline.
   Strategy: NETWORK FIRST. Online, every load revalidates against the server (so a new version shows up on the next
   open, no manual cache clearing). Offline or on a very slow connection (4 s), the last good copy is served. */
const VERSION = 'v15';
const CACHE = 'personaldash-' + VERSION;
const SHELL = ['./', 'index.html', 'js/core.js', 'js/app.js', 'js/config.js', 'manifest.webmanifest', 'img/icon.svg', 'img/icon-192.png', 'img/icon-512.png'];
const FRESH = { cache: 'reload' };   // bypass the browser's HTTP cache (GitHub Pages sends max-age=600)

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => Promise.all(SHELL.map(u => fetch(u, FRESH).then(r => r.ok && c.put(u, r)).catch(() => {})))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('message', e => { if (e.data === 'skipWaiting') self.skipWaiting(); });
self.addEventListener('fetch', e => {
  const req = e.request, url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== location.origin) return; // never touch Google API / GIS requests
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    try {
      const res = await Promise.race([
        fetch(req.url, { cache: 'no-cache' }),            // revalidate with the server (304 if unchanged)
        new Promise((_, rej) => setTimeout(() => rej(new Error('slow')), 4000))
      ]);
      if (res && res.ok) { cache.put(req.url, res.clone()); if (req.mode === 'navigate') cache.put('index.html', res.clone()); }
      return res;
    } catch (err) {
      const hit = (await cache.match(req.url, { ignoreSearch: true })) || (req.mode === 'navigate' ? await cache.match('index.html') : null);
      return hit || Response.error();
    }
  })());
});
