const $ = id => document.getElementById(id)
const D = Object.assign({ lindero: [], fijos: [], puntos: [], zonas: [] }, JSON.parse(localStorage.getItem('finder2') || 'null'))
const guardar = () => localStorage.setItem('finder2', JSON.stringify(D))
const mapa = L.map('mapa', { zoomControl: false, zoomSnap: .25, wheelPxPerZoomLevel: 80, maxZoom: 19 }).setView([4, -73], 6)
mapa.attributionControl.setPrefix(false)
if (matchMedia('(pointer:fine)').matches) L.control.zoom({ position: 'bottomleft' }).addTo(mapa)
L.control.scale({ imperial: false, position: 'bottomleft' }).addTo(mapa)
// Dos fotos: la de abajo (Sentinel, menos detalle) se guarda para usar sin internet; la de arriba es nitida y solo en linea.
const BASE = 'https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless-2020_3857/default/g/{z}/{y}/{x}.jpg'
L.tileLayer(BASE, { maxNativeZoom: 14, maxZoom: 19, crossOrigin: true, attribution: 'Sentinel-2 cloudless 2020 © EOX (CC BY-NC-SA 4.0)' }).addTo(mapa)
L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', { maxNativeZoom: 17, maxZoom: 19, attribution: 'Esri, Maxar' }).addTo(mapa)
const capa = L.layerGroup().addTo(mapa)
let yo = null, rumbo = null, meta = null, modo = '', trazo = [], vigia = null, seguir = false

const ll = p => [p.lat, p.lon]
const R = Math.PI / 180, M = 111320
const xy = (p, o) => [(p.lon - o.lon) * M * Math.cos(o.lat * R), (p.lat - o.lat) * M]
const dist = (a, b) => Math.hypot(...xy(b, a))
const azimut = (a, b) => { const [x, y] = xy(b, a); return (Math.atan2(x, y) / R + 360) % 360 }
const fmt = m => m < 1000 ? Math.round(m) + ' m' : (m / 1000).toFixed(2) + ' km'
function dentro(p, pol) {
  let d = false
  for (let i = 0, j = pol.length - 1; i < pol.length; j = i++) {
    const a = pol[i], b = pol[j]
    if ((a.lat > p.lat) !== (b.lat > p.lat) && p.lon < (b.lon - a.lon) * (p.lat - a.lat) / (b.lat - a.lat) + a.lon) d = !d
  }
  return d
}
function alBorde(p, pol) {
  let min = Infinity
  for (let i = 1; i < pol.length; i++) {
    const [ax, ay] = xy(pol[i - 1], p), [bx, by] = xy(pol[i], p), dx = bx - ax, dy = by - ay
    const t = Math.max(0, Math.min(1, -(ax * dx + ay * dy) / (dx * dx + dy * dy || 1)))
    min = Math.min(min, Math.hypot(ax + t * dx, ay + t * dy))
  }
  return min
}
const esVecino = p => /^(Vecino|Caño)/.test(p.nombre)
const circulo = (p, color, radio) => L.circleMarker(ll(p), { radius: radio, color: '#fff', weight: 2, fillColor: color, fillOpacity: 1 }).addTo(capa)
const texto = s => { const e = document.createElement('span'); e.textContent = s; return e }

function pintar() {
  capa.clearLayers()
  if (D.lindero.length) L.polygon(D.lindero.map(ll), { color: '#ffd23f', weight: 3, fillColor: '#ffd23f', fillOpacity: .1, interactive: false }).addTo(capa)
  D.fijos.forEach(p => {
    if (esVecino(p)) L.tooltip({ permanent: true, direction: 'center', className: 'etiqueta' }).setLatLng(ll(p)).setContent(texto(p.nombre)).addTo(capa)
    else if (mapa.getZoom() >= 15) circulo(p, '#b45309', 4).bindTooltip(texto(p.nombre), { permanent: true, direction: 'right' })
  })
  D.zonas.forEach(z => L.polygon(z.pts.map(ll), { color: '#38bdf8', weight: 3, interactive: false }).addTo(capa).bindTooltip(texto(z.nombre), { permanent: true, direction: 'center', className: 'etiqueta' }))
  if (trazo.length) { L.polyline(trazo.map(ll), { color: '#38bdf8', dashArray: '6 6' }).addTo(capa); trazo.forEach(p => circulo(p, '#38bdf8', 5)) }
  D.puntos.forEach(p => circulo(p, p.enc ? '#dc2626' : '#f97316', p.enc ? 11 : 8).bindTooltip(texto((p.enc ? '🏁 ' : '') + p.nombre), { permanent: true, direction: 'right' }))
  if (D.rastro?.length) L.polyline(D.rastro.map(ll), { color: '#ec4899', weight: 4, interactive: false }).addTo(capa)
  $('encuentro').hidden = !!modo || !D.puntos.some(p => p.enc)
  if (meta && yo) L.polyline([ll(yo), ll(meta)], { color: '#f97316', weight: 4, dashArray: '8 8' }).addTo(capa)
  if (yo) { L.circle(ll(yo), { radius: yo.error, weight: 0, fillOpacity: .2, interactive: false }).addTo(capa); circulo(yo, '#2563eb', 10) }
  estado()
}
function estado() {
  $('flecha').hidden = !(meta && yo && rumbo !== null)
  if (!yo) return
  const finca = D.lindero.length > 2 ? (dentro(yo, D.lindero) ? '✅ Dentro de la finca' : '⚠️ Fuera de la finca') : 'Mi finca'
  if (meta) {
    const az = azimut(yo, meta)
    $('titulo').textContent = `${fmt(dist(yo, meta))} a ${meta.nombre}`
    $('detalle').textContent = `Vaya al ${['norte', 'noreste', 'oriente', 'suroriente', 'sur', 'suroccidente', 'occidente', 'noroccidente'][Math.round(az / 45) % 8]} (${Math.round(az)}°)\n${finca}`
    if (rumbo !== null) $('flecha').style.transform = `rotate(${az - rumbo}deg)`
  } else {
    $('titulo').textContent = finca
    $('detalle').textContent = (D.lindero.length > 2 ? `Lindero a ${fmt(alBorde(yo, D.lindero))} · ` : '') + `precisión ±${Math.round(yo.error)} m`
  }
}
const verFinca = () => { seguir = false; if (D.lindero.length) mapa.fitBounds(D.lindero.map(ll), { paddingTopLeft: [20, 100], paddingBottomRight: [20, 120] }); else pedirArchivo() }

// ventanas
function ventana(titulo) {
  const d = $('dlg'); d.innerHTML = ''; d.append(Object.assign(document.createElement('h2'), { textContent: titulo })); d.showModal(); return d
}
function boton(donde, rotulo, fn, clase) {
  const b = Object.assign(document.createElement('button'), { textContent: rotulo, className: clase || '' })
  b.onclick = () => { $('dlg').close(); fn(); pintar() }; donde.append(b)
}
function pedirNombre(titulo, fn) {
  const d = ventana(titulo), i = Object.assign(document.createElement('input'), { placeholder: 'Ej: casa, portón, paso del caño' })
  d.append(i)
  const ok = () => i.value.trim() && fn(i.value.trim())
  boton(d, 'Guardar', ok, 'si'); boton(d, 'Cancelar', () => {})
  i.onkeydown = e => { if (e.key === 'Enter') { d.close(); ok(); pintar() } }
  i.focus()
}
function ayuda() {
  const d = ventana('Cómo se usa')
  d.insertAdjacentHTML('beforeend', `<ul>
  <li><b>Mover el mapa:</b> arrastre con el mouse o el dedo. <b>Acercar:</b> rueda del mouse, o dos dedos.</li>
  <li><b>🎯 Dónde estoy:</b> lo ubica y dice si está dentro de la finca.</li>
  <li><b>📍 Nuevo punto:</b> toque el mapa donde quiera guardarlo.</li>
  <li><b>⬠ Dibujar zona:</b> toque las esquinas y luego “Listo”.</li>
  <li><b>☰ Mis lugares:</b> ir, borrar, compartir, grabar el recorrido.</li>
  <li><b>🏁 Encuentro:</b> marque un punto con 🏁 y compártalo antes de salir.</li></ul>`)
  boton(d, 'Entendido', () => {}, 'si')
}
function misLugares() {
  const d = ventana('Mis lugares')
  const fila = nombre => { const f = document.createElement('div'); f.className = 'fila'; f.append(texto(nombre)); d.append(f); return f }
  if (meta) boton(d, 'Dejar de navegar', () => { meta = null; $('titulo').textContent = 'Mi finca' })
  if (!D.puntos.length && !D.zonas.length) d.append(Object.assign(document.createElement('p'), { textContent: 'Todavía no ha guardado puntos ni zonas.' }))
  for (const lista of [D.puntos, D.zonas]) lista.forEach(p => {
    const f = fila(p.nombre)
    boton(f, 'Ir', () => { meta = p.pts ? { ...p.pts[0], nombre: p.nombre } : p; ubicar() }, 'si')
    boton(f, 'Ver', () => { seguir = false; mapa.setView(ll(p.pts ? p.pts[0] : p), 16) })
    if (lista === D.puntos) boton(f, p.enc ? '🏁 ✓' : '🏁', () => { const era = p.enc; D.puntos.forEach(q => delete q.enc); if (!era) p.enc = true; guardar() })
    boton(f, 'Borrar', () => { if (confirm('¿Borrar ' + p.nombre + '?')) { lista.splice(lista.indexOf(p), 1); guardar() } })
  })
  const r = document.createElement('div'); r.className = 'fila'; d.append(r)
  boton(r, D.grabando ? '⏹ Parar de grabar' : '⏺ Grabar recorrido', () => {
    if (!D.grabando && D.rastro?.length && !confirm('¿Borrar el recorrido anterior y empezar otro?')) return
    D.grabando = !D.grabando
    if (D.grabando) { D.rastro = []; if (yo) grabar(); ubicar() }
    guardar()
  })
  if (D.rastro?.length) boton(r, '↩ Volver al inicio', () => { meta = { ...D.rastro[0], nombre: 'Inicio del recorrido' }; ubicar() })
  boton(r, 'Enviar dónde estoy', enviar)
  const esquinas = D.fijos.filter(p => !esVecino(p))
  if (esquinas.length) {
    const s = document.createElement('details'); s.innerHTML = '<summary>Puntos del lindero</summary>'; d.append(s)
    esquinas.forEach(p => { const f = document.createElement('div'); f.className = 'fila'; f.append(texto(p.nombre)); s.append(f); boton(f, 'Ir', () => { meta = p; ubicar() }) })
  }
  const pie = document.createElement('div'); pie.className = 'fila'; d.append(pie)
  boton(pie, 'Compartir', compartir); boton(pie, 'Abrir archivo', pedirArchivo); boton(pie, 'Cerrar', () => {})
}

// GPS
function ubicar() {
  seguir = true
  if (window.DeviceOrientationEvent?.requestPermission) DeviceOrientationEvent.requestPermission().catch(() => {})
  addEventListener('deviceorientation', brujula)
  navigator.wakeLock?.request('screen').catch(() => {})
  if (yo) mapa.setView(ll(yo), Math.max(mapa.getZoom(), 16))
  if (vigia !== null) return
  $('detalle').textContent = 'Buscando satélites…'
  let primera = true
  vigia = navigator.geolocation.watchPosition(p => {
    yo = { lat: p.coords.latitude, lon: p.coords.longitude, error: p.coords.accuracy }
    if (seguir) mapa.setView(ll(yo), primera ? 16 : mapa.getZoom())
    primera = false; if (lecturas) lecturas.push(yo); if (D.grabando) grabar(); pintar()
  }, e => {
    // solo sin permiso se abandona; un corte momentaneo de senal se espera
    if (e.code !== 1) return $('detalle').textContent = 'Sin señal de GPS, sigo buscando…'
    navigator.geolocation.clearWatch(vigia); vigia = null
    $('detalle').textContent = 'No pude ubicarlo. Active la ubicación y dé permiso.'
  }, { enableHighAccuracy: true })
}
function brujula(e) { if (e.webkitCompassHeading != null) { rumbo = e.webkitCompassHeading; estado() } }

function enviar() {
  if (!yo) { alert('Primero toque “Dónde estoy” y vuelva a intentar'); return ubicar() }
  const t = `Estoy aquí (±${Math.round(yo.error)} m): https://maps.google.com/?q=${yo.lat.toFixed(6)},${yo.lon.toFixed(6)}`
  if (navigator.share) return navigator.share({ text: t }).catch(() => {})
  window.open('https://wa.me/?text=' + encodeURIComponent(t))
}
function grabar() {
  const u = D.rastro.at(-1)
  if (yo.error <= 30 && (!u || dist(u, yo) >= 8)) { D.rastro.push({ lat: yo.lat, lon: yo.lon }); guardar() }
}
// Promedia 30 s de lecturas; las mas precisas pesan mas.
let lecturas = null
function promediar() {
  ponerModo(''); ubicar(); lecturas = []
  $('aviso').hidden = false; $('todo').hidden = true; $('listo').hidden = $('aquiYa').hidden = true
  let s = 30
  const reloj = setInterval(() => {
    $('avisoTxt').textContent = `No se mueva… ${s--} s`
    if (s < 0) {
      const l = lecturas; fin()
      if (!l.length) return alert('No llegó señal de GPS')
      let lat = 0, lon = 0, t = 0
      for (const p of l) { const w = 1 / Math.max(p.error, 1) ** 2; lat += p.lat * w; lon += p.lon * w; t += w }
      nombrar({ lat: lat / t, lon: lon / t })
    }
  }, 1000)
  const fin = () => { clearInterval(reloj); lecturas = null; ponerModo('') }
  $('cancelar').onclick = fin
}
const nombrar = p => pedirNombre('Nombre del punto', nombre => { D.puntos.push({ ...p, nombre }); guardar() })

// archivos
const pedirArchivo = () => $('file').click()
function leerKml(t) {
  const x = new DOMParser().parseFromString(t, 'text/xml')
  let n = 0
  for (const pm of x.getElementsByTagName('Placemark')) {
    const nombre = pm.getElementsByTagName('name')[0]?.textContent || 'Punto', c = pm.getElementsByTagName('coordinates')[0]
    if (!c) continue
    const pts = c.textContent.trim().split(/\s+/).map(s => { const [lon, lat] = s.split(',').map(Number); return { lat, lon } }).filter(p => isFinite(p.lat) && isFinite(p.lon))
    if (!pts.length) continue
    n++
    const poner = (lista, o) => { if (!lista.some(q => JSON.stringify(q) === JSON.stringify(o))) lista.push(o) }
    if (nombre.startsWith('Lindero')) D.lindero = pts
    else if (pts.length > 1) poner(D.zonas, { nombre, pts })
    else if (/^(P\d|AUX|PTO|Vecino|Caño)/.test(nombre)) poner(D.fijos, { ...pts[0], nombre })
    else if (nombre.startsWith('Encuentro: ')) {
      D.puntos.forEach(q => delete q.enc)
      const limpio = nombre.slice(11), ya = D.puntos.find(q => q.nombre === limpio && q.lat === pts[0].lat && q.lon === pts[0].lon)
      if (ya) ya.enc = true; else D.puntos.push({ ...pts[0], nombre: limpio, enc: true })
    } else poner(D.puntos, { ...pts[0], nombre })
  }
  guardar(); pintar()
  return n
}
$('file').onchange = async e => {
  const f = e.target.files[0]; e.target.value = ''
  if (!f) return
  if (!leerKml(await f.text())) return alert('Ese archivo no tiene lugares')
  verFinca(); guardarFotos()
}
function compartir() {
  const pm = (n, t, c) => `<Placemark><name>${n.replace(/[&<>]/g, '')}</name><${t}><coordinates>${c.map(p => p.lon + ',' + p.lat).join(' ')}</coordinates></${t}></Placemark>`
  const kml = '<?xml version="1.0" encoding="UTF-8"?><kml xmlns="http://www.opengis.net/kml/2.2"><Document>' +
    D.puntos.map(p => pm((p.enc ? 'Encuentro: ' : '') + p.nombre, 'Point', [p])).join('') + D.zonas.map(z => pm(z.nombre, 'LineString', z.pts)).join('') + '</Document></kml>'
  const file = new File([kml], 'mis_puntos.kml', { type: 'application/vnd.google-earth.kml+xml' })
  if (navigator.canShare?.({ files: [file] })) return navigator.share({ files: [file] }).catch(() => {})
  const a = document.createElement('a'); a.href = URL.createObjectURL(file); a.download = file.name; a.click()
}
// Baja de una vez la foto de respaldo de toda la finca (son pocas imagenes).
async function guardarFotos() {
  if (!D.lindero.length || !('caches' in window)) return
  const lats = D.lindero.map(p => p.lat), lons = D.lindero.map(p => p.lon), m = .02, urls = []
  for (let z = 10; z <= 14; z++) {
    const a = mapa.project([Math.max(...lats) + m, Math.min(...lons) - m], z).divideBy(256).floor()
    const b = mapa.project([Math.min(...lats) - m, Math.max(...lons) + m], z).divideBy(256).floor()
    for (let x = a.x; x <= b.x; x++) for (let y = a.y; y <= b.y; y++) urls.push(L.Util.template(BASE, { x, y, z }))
  }
  const c = await caches.open('fotos')
  await Promise.all(urls.map(async u => { if (!await c.match(u)) await c.add(u).catch(() => {}) }))
}

// botones
function ponerModo(m) {
  modo = m; trazo = []
  $('aviso').hidden = !m; $('todo').hidden = !!m
  $('listo').hidden = m !== 'zona'; $('aquiYa').hidden = m !== 'punto'
  $('cancelar').onclick = () => ponerModo('')
  $('avisoTxt').textContent = m === 'zona' ? 'Toque las esquinas de la zona' : 'Toque el mapa donde va el punto'
  pintar()
}
$('gps').onclick = ubicar
$('punto').onclick = () => ponerModo('punto')
$('zona').onclick = () => ponerModo('zona')
$('aquiYa').onclick = promediar
$('encuentro').onclick = () => { const p = D.puntos.find(q => q.enc); meta = p; ubicar(); pintar() }
$('listo').onclick = () => {
  if (trazo.length < 3) return $('avisoTxt').textContent = 'Faltan esquinas (mínimo 3)'
  const pts = trazo
  pedirNombre('Nombre de la zona', nombre => { D.zonas.push({ nombre, pts }); guardar() })
  ponerModo('')
}
$('lista').onclick = misLugares
$('ayuda').onclick = ayuda
$('todo').onclick = verFinca
mapa.on('click', e => {
  const p = { lat: e.latlng.lat, lon: e.latlng.lng }
  if (modo === 'punto') { ponerModo(''); nombrar(p) }
  if (modo === 'zona') { trazo.push(p); pintar() }
})
mapa.on('dragstart', () => seguir = false)
mapa.on('zoomend', pintar)

if (!D.lindero.length && window.FINCA) leerKml(window.FINCA)
if (D.lindero.length) verFinca()
if (D.grabando) ubicar()
pintar()
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').then(() => navigator.serviceWorker.ready).then(guardarFotos).catch(() => {})
