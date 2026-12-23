/* KinShield service worker: works offline after the first visit, and is a second lock on the door.
   Caches belong to the whole web address, so only our own old ones are ever deleted. */
const CACHE = 'kinshield-v25', READER = 'kinshield-reader-1'; // READER: the photo reader (7 MB), kept across updates
const SHELL = ['./', 'index.html', 'app.html', 'home.css', 'home.js', 'show/fonts/inter.woff2', 'show/fonts/inter-ext.woff2', 'show/fonts/orbitron.woff2', 'js/origin-cases.js', 'origin.html', 'js/origin-core.js', 'js/pressure-core.js', 'js/heard.js', 'js/voice-core.js', 'js/drill-core.js', 'js/drill.js', 'js/grounded-core.js', 'lab/', 'lab/lab.css', 'lab/lab.js', 'lab/runs.json', 'lab/agentdojo.json', 'css/rakshak.css', 'assets/logo.svg', 'assets/icon.png', 'manifest.webmanifest',
  'js/icons.js', 'js/fx.js', 'js/scam-data.js', 'js/scam-engine.js', 'js/scam-meaning.js', 'js/script-core.js', 'js/scam-learned.js', 'js/scam-model.js', 'js/scam-samples.js', 'js/i18n-rk.js', 'js/app.js', 'js/learn-data.js', 'js/features.js', 'js/mandate-core.js', 'js/mandate.js', 'js/trust.js', 'js/log-core.js', 'data/accuracy.json',
  'js/engine/data-medicines.js', 'js/engine/data-ingredients.js', 'js/engine/analyzer.js', 'js/engine/i18n.js', 'js/engine/ocr.js', 'js/engine/samples.js',
  'data/alerts.json', 'vendor/jsqr.min.js', 'vendor/fonts/anek.css', 'vendor/fonts/anek-latin.woff2', 'vendor/fonts/anek-latin-ext.woff2', 'vendor/fonts/anek-devanagari.woff2'];
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => /^(rakshak|kinshield)-/.test(k) && k !== CACHE && k !== READER).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const req = e.request, url = new URL(req.url);
  if (url.origin !== location.origin) { if (req.mode !== 'navigate') e.respondWith(Response.error()); return; } // nobody else's server, ever
  if (req.method !== 'GET') return;
  const keep = name => res => { if (res.ok) { const c = res.clone(); caches.open(name).then(x => x.put(req, c)); } return res; };
  if (url.pathname.includes('/vendor/tesseract/')) { e.respondWith(caches.match(req).then(hit => hit || fetch(req).then(keep(READER)))); return; }
  e.respondWith(fetch(req).then(keep(CACHE)).catch(() => caches.match(req, { ignoreSearch: true })));
});
