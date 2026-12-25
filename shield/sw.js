/* KinShield service worker: works offline after the first visit, and is a second lock on the door.
   Caches belong to the whole web address, so only our own old ones are ever deleted. */
const CACHE = 'kinshield-v54', READER = 'kinshield-reader-1'; // READER: the photo reader (7 MB), kept across updates
const SHELL = ['./', 'index.html', 'app.html', 'home.css', 'home.js', 'show/fonts/inter.woff2', 'show/fonts/inter-ext.woff2', 'show/fonts/orbitron.woff2', 'js/origin-cases.js', 'origin.html', 'js/origin-core.js', 'js/pressure-core.js', 'js/heard.js', 'js/refund-core.js', 'js/voice-core.js', 'js/drill-core.js', 'js/drill.js', 'js/grounded-core.js', 'lab/', 'lab/lab.css', 'lab/lab.js', 'lab/runs.json', 'lab/agentdojo.json', 'css/rakshak.css', 'assets/logo.svg', 'assets/icon.png', 'manifest.webmanifest',
  'js/icons.js', 'js/fx.js', 'js/scam-data.js', 'js/scam-engine.js', 'js/scam-meaning.js', 'js/scam-words.js', 'js/scam-disguise.js', 'js/script-core.js', 'js/scam-learned.js', 'js/scam-model.js', 'js/scam-samples.js', 'js/i18n-rk.js', 'js/app.js', 'js/learn-data.js', 'js/features.js', 'js/mandate-core.js', 'js/mandate.js', 'js/guard-core.js', 'js/guard-brain.js', 'js/guard-setup.js', 'js/record-core.js', 'js/decoy-words.js', 'js/decoy-core.js', 'js/decoy-card.js', 'js/record-view.js', 'js/save.js', 'js/print-core.js', 'js/link-core.js', 'js/alarm-core.js', 'js/bulletin-core.js', 'js/bulletin.js', 'js/bulletin-bank.js', 'js/qr-core.js', 'bulletin/', 'bulletin/page.css', 'bulletin/page.js', 'js/alarm.js', 'js/case-core.js', 'js/case.js', 'js/guard-screen.js', 'css/guard.css', 'guard/index.html', 'guard/sim.css', 'guard/sim.js', 'js/trust.js', 'js/log-core.js', 'data/accuracy.json',
  'js/engine/data-medicines.js', 'js/engine/data-ingredients.js', 'js/engine/analyzer.js', 'js/engine/i18n.js', 'js/engine/ocr.js', 'js/engine/samples.js',
  'data/alerts.json', 'vendor/jsqr.min.js', 'vendor/fonts/anek.css', 'vendor/fonts/anek-latin.woff2', 'vendor/fonts/anek-latin-ext.woff2', 'vendor/fonts/anek-devanagari.woff2'];
/* Android's Share button hands us a message or a photo as if it were a form. We answer it here, so it is never sent anywhere.
   It waits in this phone's storage for the second it takes the app to open, and the app deletes it as it reads it. */
async function shared(req) {
  try {
    const f = await req.formData(), box = await caches.open('kinshield-shared'), photo = f.get('photo');
    const text = [...new Set(['title', 'text', 'url'].map(k => String(f.get(k) || '').trim()).filter(Boolean))].join('\n').slice(0, 20000);
    await Promise.all((await box.keys()).map(k => box.delete(k)));
    if (photo && photo.size && photo.size < 25e6 && /^image\//.test(photo.type)) await box.put('shared-photo', new Response(photo, { headers: { 'Content-Type': photo.type } }));
    if (text) await box.put('shared-text', new Response(text));
  } catch (e) { }
  return Response.redirect('app.html?shared#check', 303);
}
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => /^(rakshak|kinshield)-/.test(k) && k !== CACHE && k !== READER).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const req = e.request, url = new URL(req.url);
  if (url.origin !== location.origin) { if (req.mode !== 'navigate') e.respondWith(Response.error()); return; } // nobody else's server, ever
  if (req.method === 'POST' && url.href === new URL('share', self.registration.scope).href) { e.respondWith(shared(req)); return; } // stays on this phone
  if (req.method !== 'GET') return;
  const keep = name => res => { if (res.ok) { const c = res.clone(); caches.open(name).then(x => x.put(req, c)); } return res; };
  if (url.pathname.includes('/vendor/tesseract/')) { e.respondWith(caches.match(req).then(hit => hit || fetch(req).then(keep(READER)))); return; }
  e.respondWith(fetch(req).then(keep(CACHE)).catch(() => caches.match(req, { ignoreSearch: true })));
});
