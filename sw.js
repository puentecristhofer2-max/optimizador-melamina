/* Service worker del Cotizador: deja instalar la app y abrirla aunque falle un momento la señal.
   Siempre intenta primero la red (así los cambios nuevos llegan solos); solo usa lo guardado si no hay internet.
   No toca las llamadas a Supabase: esas son de otro dominio. */
var CACHE = 'cotizador-v1';
var BASE = ['./', 'index.html', 'style.css', 'config.js', 'calc.js', 'plantillas.js', 'tinte.js', 'pdf.js', 'extras.js', 'app.js', 'manifest.webmanifest', 'icono-192.png'];
self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(CACHE).then(function (c) { return c.addAll(BASE); }).then(function () { return self.skipWaiting(); }));
});
self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (ks) {
    return Promise.all(ks.filter(function (k) { return k !== CACHE; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});
self.addEventListener('fetch', function (e) {
  var r = e.request, u = new URL(r.url);
  if (r.method !== 'GET' || u.origin !== location.origin) return;
  e.respondWith(fetch(r).then(function (res) {
    if (res && res.ok) { var copia = res.clone(); caches.open(CACHE).then(function (c) { c.put(r, copia); }); }
    return res;
  }).catch(function () { return caches.match(r).then(function (g) { return g || caches.match('index.html'); }); }));
});
