// ─────────────────────────────────────────────────────────────────────
// Service Worker — çevrimdışı kabuk önbelleği (ağ öncelikli strateji)
// Statik dosyaları (index.html + js/ modülleri) önbelleğe alır; /api/
// isteklerini her zaman ağa iletir. Ağ yoksa önbellekten, o da yoksa
// index.html döner (tek sayfa uygulama davranışı).
// ─────────────────────────────────────────────────────────────────────
const CACHE = 'emanet-cache-v3';
const SHELL = [
  './',
  './stil.css',
  './pdf/pdfmake.min.js',
  './pdf/vfs_fonts.js',
  './index.html',
  './manifest.json',
  './js/01-durum.js',
  './js/02-kimlik.js',
  './js/03-whatsapp.js',
  './js/04-ayarlar.js',
  './js/05-oturum.js',
  './js/06-form.js',
  './js/07-siparisler.js',
  './js/08-raporlar.js',
  './js/09-yardimcilar.js',
  './js/10-stok.js',
  './js/11-recete.js',
  './js/12-kasa.js',
  './js/13-karlilik.js',
  './js/14-disa-aktar.js',
  './js/15-yonetim.js',
  './js/16-bildirim.js',
  './js/17-baslangic.js'
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).catch(() => {}));
  self.skipWaiting();
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  // API istekleri her zaman ağdan (önbelleğe alınmaz)
  if (url.pathname.startsWith('/api/')) return;

  e.respondWith(
    fetch(req)
      .then((res) => {
        const kopya = res.clone();
        caches.open(CACHE).then((c) => c.put(req, kopya)).catch(() => {});
        return res;
      })
      .catch(() => caches.match(req).then((r) => r || caches.match('./index.html')))
  );
});
