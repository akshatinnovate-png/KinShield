// The lock on every page, checked without a browser.
const test = require('node:test'), assert = require('node:assert'), fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..');
const read = p => fs.readFileSync(path.join(root, p), 'utf8');
const files = (d, re) => fs.readdirSync(path.join(root, d), { recursive: true }).map(String).filter(f => re.test(f)).map(f => path.join(d, f));

test('every page carries the current lock', async () => {
  const { PAGES, locked } = await import('../tools/lock.mjs');
  for (const p of PAGES) assert.equal(read(p), locked(read(p)), `${p}: run node shield/tools/lock.mjs`);
  const all = [...fs.readdirSync(root), ...['lab', 'show', 'guard', 'record', 'decoy', 'bulletin', 'rival'].flatMap(d => fs.readdirSync(path.join(root, d)).map(f => d + '/' + f))].filter(f => f.endsWith('.html'));
  assert.deepEqual(all.sort(), [...PAGES].sort());
});
test('no page loads anything from another website', async () => {
  const { PAGES } = await import('../tools/lock.mjs');
  for (const p of PAGES) {
    for (const [tag] of read(p).matchAll(/<(?:script|link|img|iframe|video|audio|source)\b[^>]*>/g)) assert.ok(!/(?:src|href)="(?:https?:)?\/\//.test(tag), `${p}: ${tag}`);
    assert.ok(!/<[^>]+\son[a-z]+="/.test(read(p)), `${p}: inline handler, which the lock blocks`);
  }
  for (const f of files('css', /\.css$/).concat('home.css', 'lab/lab.css', 'show/show.css', 'vendor/fonts/anek.css')) assert.ok(!/url\(["']?(?:https?:)?\/\//.test(read(f)), f);
});
test('no script talks to another website', () => {
  for (const f of files('js', /\.js$/).concat('home.js', 'lab/lab.js', 'show/show.js')) {
    const s = read(f);
    assert.ok(!/(?:fetch|sendBeacon|WebSocket|EventSource|importScripts)\(\s*["'`]https?:/.test(s), f);
    assert.ok(!/\.src\s*=\s*["'`]https?:/.test(s), f);
    assert.ok(!/RTCPeerConnection/.test(s), `${f}: the lock does not cover this kind of connection`);
  }
});
test('everything the offline list names exists', () => {
  const list = read('sw.js').match(/const SHELL = \[([\s\S]*?)\];/)[1].match(/'([^']+)'/g).map(x => x.slice(1, -1));
  for (const f of list) assert.ok(fs.existsSync(path.join(root, f)), f);
  for (const s of read('app.html').matchAll(/<script src="([^"?]+)/g)) assert.ok(list.includes(s[1]), `${s[1]} is missing from sw.js`);
});

test('a shared message is answered on the phone and never fetched', async () => {
  const vm = require('vm'), on = {}, store = new Map(), scope = 'https://x.test/KinShield/', asked = [];
  const box = { keys: async () => [...store.keys()], delete: async k => store.delete(k), put: async (k, v) => store.set(k, v), match: async k => store.get(k) };
  const self = { addEventListener: (k, f) => { on[k] = f; }, registration: { scope }, skipWaiting() { }, clients: { claim() { } } };
  const Resp = class extends Response { static redirect(u, s) { return { to: u, status: s }; } };
  vm.runInNewContext(read('sw.js'), { self, location: new URL(scope + 'sw.js'), URL, Response: Resp, caches: { open: async () => box, match: async () => null, keys: async () => [] }, fetch: async r => { asked.push(r.url); return new Response(''); } });
  const send = async (path, set) => { const f = new FormData(); for (const [k, v] of Object.entries(set)) f.set(k, v); let out; on.fetch({ request: new Request(scope + path, { method: 'POST', body: f }), respondWith: p => { out = p; } }); return out && await out; };
  assert.equal((await send('share', { text: 'Your KYC is pending', url: 'http://a.xyz' })).to, 'app.html?shared#check');
  assert.equal(await store.get('shared-text').text(), 'Your KYC is pending\nhttp://a.xyz');
  await send('share', { photo: new Blob(['x'], { type: 'image/png' }) }); assert.deepEqual([...store.keys()], ['shared-photo'], 'the last message is gone');
  await send('share', { photo: new Blob(['<script>'], { type: 'text/html' }) }); assert.equal(store.size, 0, 'only pictures are kept');
  assert.equal(await send('elsewhere', { text: 'x' }), undefined); assert.deepEqual(asked, []);
});
