// Eigener Speicher nur fuer die Testversion. Fasst die Caches der echten App nicht an.
const C = 'landschaft-2', F = ['./', 'app.js', 'welt.js', 'reflector.js', 'three.module.min.js', 'three.core.min.js', 'fraunces.woff2', 'figtree.woff2', 'manifest.webmanifest', 'icon-180.png'];
self.addEventListener('install', e => e.waitUntil(caches.open(C).then(c => c.addAll(F)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x.startsWith('landschaft-') && x !== C).map(x => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => { const u = new URL(e.request.url); if (e.request.method !== 'GET' || u.origin !== location.origin) return; e.respondWith(fetch(e.request).then(r => { if (r.ok) { const k = r.clone(); caches.open(C).then(c => c.put(e.request, k)) } return r }).catch(() => caches.match(e.request, { ignoreSearch: true, cacheName: C }))) });
