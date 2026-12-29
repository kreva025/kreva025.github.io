// Работает без интернета: страница берётся из сети, если она есть, картинки и шрифты - из запаса.
const SHELL = 'ottisk-shell-1', ART = 'ottisk-art-1';
const FILES = ['./', 'style.css', 'app.js', 'art.js', 'words.js', 'tasks.js', 'manifest.webmanifest', 'icon-192.png',
  'fonts/golos-cyrillic.woff2', 'fonts/golos-latin.woff2', 'fonts/seal.woff2'];

self.addEventListener('install', (e) => e.waitUntil(caches.open(SHELL).then((c) => c.addAll(FILES)).then(() => self.skipWaiting())));
self.addEventListener('activate', (e) => e.waitUntil(caches.keys()
  .then((ks) => Promise.all(ks.filter((k) => k.startsWith('ottisk-') && k !== SHELL && k !== ART).map((k) => caches.delete(k))))
  .then(() => self.clients.claim())));

self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  const forever = u.pathname.includes('/art/') || u.pathname.includes('/fonts/');
  e.respondWith((async () => {
    const c = await caches.open(forever ? ART : SHELL);
    if (forever) { const hit = await caches.match(e.request); if (hit) return hit; }
    try {
      const r = await fetch(e.request);
      if (r.ok) c.put(e.request, r.clone());
      return r;
    } catch (err) {
      const hit = await caches.match(e.request, { ignoreSearch: true }) || (e.request.mode === 'navigate' && await caches.match('./'));
      if (hit) return hit;
      throw err;
    }
  })());
});
