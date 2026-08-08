/* Vysoké Tatry — service worker
   - App shell precached => appka sa spustí offline
   - Runtime cache: mapové dlaždice, počasie, trasy (stale-while-revalidate)
   - Tým, ako sa pohybuješ po mape online, sa dlaždice ukladajú a fungujú aj offline */
const VER = 'tatry-v16';
const SHELL = VER + '-shell';
const TILES = VER + '-tiles';
const API   = VER + '-api';

const SHELL_FILES = [
  './', './index.html', './manifest.webmanifest',
  './icon-192.png', './icon-512.png', './icon-maskable.png',
  'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css',
  'https://unpkg.com/leaflet@1.9.4/dist/leaflet.js',
  'https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&family=Space+Grotesk:wght@500;600;700&display=swap'
];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(SHELL).then(c => c.addAll(SHELL_FILES).catch(()=>{})).then(()=>self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys =>
    Promise.all(keys.filter(k => !k.startsWith(VER)).map(k => caches.delete(k)))
  ).then(()=>self.clients.claim()));
});

function isTile(u){ return /tile\.opentopomap\.org|tile\.openstreetmap\.org|waymarkedtrails\.org|server\.arcgisonline\.com|basemaps\.cartocdn\.com/.test(u); }
function isFont(u){ return /fonts\.googleapis\.com|fonts\.gstatic\.com/.test(u); }
function isApi(u){ return /api\.open-meteo\.com|geocoding-api\.open-meteo\.com|brouter\.de|photon\.komoot\.io|wikipedia\.org\/api|api\.opentopodata\.org/.test(u); }
function isImg(u){ return /upload\.wikimedia\.org|\.(?:jpg|jpeg|png|webp)(?:\?|$)/i.test(u); }

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = req.url;

  if (isTile(url)) {                       // cache-first for map tiles
    e.respondWith(caches.open(TILES).then(async c => {
      const hit = await c.match(req);
      if (hit) return hit;
      try { const res = await fetch(req); if (res.ok) c.put(req, res.clone()); return res; }
      catch (err) { return hit || Response.error(); }
    }));
    return;
  }
  if (isFont(url)) {                       // cache-first for fonts
    e.respondWith(caches.open(SHELL).then(async c => {
      const hit = await c.match(req);
      if (hit) return hit;
      try { const res = await fetch(req); if (res.ok) c.put(req, res.clone()); return res; }
      catch (err) { return hit || Response.error(); }
    }));
    return;
  }
  if (isImg(url)) {                        // cache-first for fotky (uložené, okamžité)
    e.respondWith(caches.open(TILES).then(async c => {
      const hit = await c.match(req);
      if (hit) return hit;
      try { const res = await fetch(req); if (res.ok || res.type==='opaque') c.put(req, res.clone()); return res; }
      catch (err) { return hit || Response.error(); }
    }));
    return;
  }
  if (isApi(url)) {                        // stale-while-revalidate for weather/routes
    e.respondWith(caches.open(API).then(async c => {
      const hit = await c.match(req);
      const net = fetch(req).then(res => { if (res.ok) c.put(req, res.clone()); return res; }).catch(()=>hit);
      return hit || net;
    }));
    return;
  }
  // app shell: cache-first, fall back to network
  e.respondWith(caches.match(req).then(hit => hit || fetch(req).catch(()=>caches.match('./index.html'))));
});
