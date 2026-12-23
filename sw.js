// Αποθηκεύει την εφαρμογή για να παίζει και χωρίς ίντερνετ.
const CACHE = 'enochos-v18';
const CORE = ['./', 'index.html', 'manifest.webmanifest', 'cloud.js', 'firebase-config.js', 'icons/lens-192.png', 'icons/lens-512.png', 'icons/lens-180.png'];
const FONTS = /^https:\/\/(fonts\.googleapis\.com|fonts\.gstatic\.com)\//;

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(CORE)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

const put = (req, r) => { if (r && (r.ok || r.type === 'opaque')) { const copy = r.clone(); caches.open(CACHE).then(c => c.put(req, copy)); } return r; };

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  const same = url.origin === self.location.origin;
  // Λογαριασμοί και Firestore (Google) περνάνε κατευθείαν, χωρίς cache.
  if (!same && !FONTS.test(req.url)) return;
  // Σελίδα και ρυθμίσεις: πρώτα το δίκτυο για να έρχονται οι ενημερώσεις, αλλιώς το αντίγραφο.
  if (req.mode === 'navigate' || /\/(index\.html|firebase-config\.js|cloud\.js)$/.test(url.pathname)) {
    // no-cache: ρωτάει πάντα τον server, ώστε μια αλλαγή να φαίνεται αμέσως.
    const net = req.mode === 'navigate' ? fetch(req) : fetch(req.url, { cache: 'no-cache' });
    e.respondWith(net.then(r => put(req, r)).catch(() => caches.match(req, { ignoreSearch: true }).then(r => r || caches.match('index.html'))));
    return;
  }
  // Εικονίδια, γραμματοσειρές, βιβλιοθήκες: πρώτα το αντίγραφο.
  e.respondWith(caches.match(req, { ignoreSearch: true }).then(hit => hit || fetch(req).then(r => put(req, r))));
});
