const APP = 'finder-v3', F = ['./', 'index.html', 'app.js', 'estilo.css', 'leaflet.js', 'leaflet.css', 'manifest.json']
self.oninstall = e => { self.skipWaiting(); e.waitUntil(caches.open(APP).then(async c => { await c.addAll(F); await c.add('finca.js').catch(() => {}) })) }
self.onactivate = e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(n => n !== APP && n !== 'fotos').map(n => caches.delete(n)))))
// La app: primero internet (para recibir cambios), y si no responde en 3 s, la copia guardada. Las fotos: primero la copia.
self.onfetch = e => {
  const local = () => caches.match(e.request)
  if (new URL(e.request.url).origin !== location.origin) return e.respondWith(local().then(r => r || fetch(e.request)))
  e.respondWith(fetch(e.request, { signal: AbortSignal.timeout(3000) }).then(r => {
    if (r.ok) { const copia = r.clone(); caches.open(APP).then(c => c.put(e.request, copia)) }
    return r
  }).catch(local))
}
