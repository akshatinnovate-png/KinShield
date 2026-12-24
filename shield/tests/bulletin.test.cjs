// The scam bulletin: real signatures by several banks, read by a phone that has only their public key. Most of these are ways to cheat it.
const { test, before } = require('node:test'), assert = require('node:assert'), M = require('../js/mandate-core.js'), P = require('../js/print-core.js'), B = require('../js/bulletin-core.js'), K = require('../js/bulletin-bank.js'), G = require('../js/guard-core.js'), qr = require('../js/qr-core.js'), brainOf = require('../js/guard-brain.js');
const DAY = 864e5, D0 = 20800, T0 = D0 * DAY + 36e5, mem = () => { const m = {}; return { m, getItem: k => m[k] ?? null, setItem: (k, v) => { m[k] = v; }, removeItem: k => { delete m[k]; } }; };
const METER = 'Hello, I am Rakesh from the society office. We are collecting the refundable deposit for the new water meters from every flat this week. Kindly send it before the plumber comes';
const AGAIN = 'Hi, Suresh from society office here. We are collecting refundable deposit for new water meters from every flat this week, kindly send before plumber comes tomorrow';
const NOTICE = 'North Bank: your new debit card has been sent to your registered address by courier and will arrive in 7 days. No action is needed';
let banks, key, one; const fresh = (t = 2) => { const s = K.ceremony(t, 3); return ['East', 'North', 'South'].map((n, i) => K.bank(n, s[i], n === 'North' ? [NOTICE] : [])); };
const three = (b, text = METER) => { b[0].meet(P.make(text), 'asha', 'money'); b[1].meet(P.make(AGAIN), 'joseph', 'money'); b[2].meet(P.make(text), 'meena', 'authority'); };
before(async () => { banks = fresh(); three(banks); one = await K.publish(banks, 1, D0); key = one.key; });
function phone(t = T0) { const p = { t, store: mem() }; p.b = B({ store: p.store, now: () => p.t }); return p; }

test('three banks make one ordinary signature that the phone’s own crypto accepts', async () => {
  const r = B.read(one.all); assert.equal(r.scripts.length, 1); assert.equal(r.scripts[0].kind, 'money'); assert.ok(await B.genuine(one.all, key) && await B.genuine(one.top, key));
  assert.ok(await M.checkEd(M.unb64u(key), new TextEncoder().encode(B.SAYS + one.all.slice(0, -87)), M.unb64u(r.sig))); assert.ok(one.top.length < 1024);
});
test('two victims are not enough, nor eight at one bank, and a bank stops its own honest notice', async () => {
  const b = fresh(); for (let i = 0; i < 8; i++) b[0].meet(P.make(METER), 'v' + i, 'money'); assert.equal(B.read((await K.publish(b, 1, D0)).all).scripts.length, 0);
  const c = fresh(); c[0].meet(P.make(METER), 'a', 'money'); c[0].meet(P.make(METER), 'a', 'money'); c[1].meet(P.make(METER), 'b', 'money'); assert.equal(B.read((await K.publish(c, 1, D0)).all).scripts.length, 0);
  const d = fresh(); three(d, NOTICE); d[1].meet(P.make(NOTICE), 'x'); assert.equal(B.read((await K.publish(d, 1, D0)).all).scripts.length, 0);
});
test('one bank alone cannot sign, whatever it claims', async () => {
  const text = one.all.slice(0, -87); await assert.rejects(K.sign([banks[0].share], text), /needs 2/); assert.equal(await B.genuine(await K.sign([banks[0].share], text, true), key), false);
  const n = await K.nonce(banks[0].share), o = { 1: n.open, 2: (await K.nonce(banks[1].share)).open }, msg = new Uint8Array(3); await K.part(banks[0].share, n, msg, o); await assert.rejects(K.part(banks[0].share, n, msg, o), /used/);
  const bad = banks.map((b, i) => (i ? b.share : { ...b.share, secret: b.share.secret + 1n })); await assert.rejects(K.sign(bad.slice(0, 2), text), e => e.bank === 1);
});
test('a changed letter, another circle, an old one or one from the future is refused', async () => {
  const p = phone(); assert.equal((await p.b.offer(one.all)).why, 'unknown'); const r = await p.b.offer(B.link(key, one.top, 'https://x.example/app.html')); assert.equal(r.why, 'new'); assert.equal(p.b.match([P.make(AGAIN)]), null);
  assert.ok((await p.b.trust(r.key, r.text)).ok); assert.ok(p.b.match(P.all(AGAIN)));
  const i = one.all.length - 200, flip = one.all.slice(0, i) + (one.all[i] === 'x' ? 'y' : 'x') + one.all.slice(i + 1), q = phone(); await q.b.trust(key, one.top);
  assert.equal((await p.b.offer(flip)).why, 'signature'); const other = fresh(); three(other); const o = await K.publish(other, 9, D0); assert.equal((await p.b.offer(o.all)).why, 'unknown');
  assert.equal((await p.b.offer(B.link(key, o.all))).why, 'signature'); // their bulletin under our name
  assert.equal((await p.b.offer((await K.publish(banks, 5, D0 + 9)).all)).why, 'clock'); assert.equal((await phone(T0 + 20 * DAY).b.offer(B.link(key, one.top))).why, 'expired');
});
test('a script the banks took off cannot be brought back with an older bulletin', async () => {
  const b = fresh(); three(b); const first = await K.publish(b, 1, D0); b[2].stop(P.make(METER)); const second = await K.publish(b, 2, D0), p = phone(); await p.b.trust(first.key, first.all); assert.ok(p.b.match([P.make(METER)]));
  assert.ok((await p.b.offer(second.top)).fresh); assert.equal(p.b.match([P.make(METER)]), null); for (const old of [first.all, first.top]) { const r = await p.b.offer(old); assert.equal(r.fresh, false); assert.equal(p.b.match([P.make(METER)]), null); }
});
test('the short one adds to the long one, and everything runs out after two weeks', async () => {
  const b = fresh(), T = ['parcel customs officer passport', 'electricity meter bill officer disconnect', 'lottery winner prize claim ticket', 'investment group profit double trading', 'army officer furniture advance scanner', 'daughter accident hospital urgent surgery', 'credit card limit upgrade gift voucher'];
  T.forEach((w, i) => { const t = `${w} ${w.split(' ').reverse().join(' ')} ${w.split(' ').sort().join(' ')}`; for (const x of b) x.meet(P.make(t), 'p' + i); if (i < 5) b[0].meet(P.make(t), 'extra' + i); });
  const r = await K.publish(b, 1, D0), p = phone(); assert.equal(B.read(r.all).scripts.length, 7); assert.equal(B.read(r.top).scripts.length, 5);
  await p.b.trust(r.key, r.all); const later = await K.publish(b, 2, D0 + 5); p.t += 5 * DAY; assert.ok((await p.b.offer(later.top)).fresh); assert.equal(p.b.circles()[0].scripts, 7);
  p.t += 10.5 * DAY; assert.equal(p.b.circles()[0].scripts, 5); p.t += 5 * DAY; assert.equal(p.b.circles()[0].scripts, 0);
});
test('leaving a circle takes a day, and coming back is instant', async () => {
  const p = phone(); await p.b.trust(key, one.top); p.b.drop(key); assert.ok(p.b.match([P.make(METER)])); p.t += DAY + 1; assert.equal(p.b.match([P.make(METER)]), null); assert.ok((await p.b.trust(key, one.top)).ok); assert.ok(p.b.match([P.make(METER)]));
});
test('junk is refused, in the text and in the phone’s own storage', async () => {
  for (const x of [null, 1, '', 'kb1.a', one.all + '.', one.all.replace('.1.', '.01.'), one.all.replace(`.${D0 + 14}.`, `.${D0 + 99}.`), 'x'.repeat(4e5), one.top.slice(0, 200)]) assert.equal(B.read(x), null);
  for (const x of ['nope', '{}', '[null,1]', '[{"key":"a"}]', '[{"key":"a","t":"kb1"}]']) { const p = phone(); p.store.setItem('ks.bulletin', x); assert.deepEqual(p.b.match([P.make(METER)]), null); p.b.circles(); }
  assert.equal(B.find('nothing'), null); assert.equal(B.find(`Forwarded: ${one.top} thanks`).text, one.top); assert.equal(B.find(B.link(key, one.top, 'https://a.b/app.html')).key, key); assert.equal(B.find(one.top + 'A'), null);
});

/* ---------- on Guard ---------- */
const PH = '+91 98123 45670', checked = b => t => { const s = b.match(P.all(t)), l = /CBI/.test(t) ? 'danger' : 'safe', tactics = l === 'danger' ? [{ id: 'authority' }] : []; return s ? { level: l === 'safe' ? 'careful' : 'danger', unlisted: l, listed: s, tactics: [{ id: 'bulletin' }, ...tactics] } : { level: l, tactics }; };
function guard(p, family = {}) { const g = { n: 0 }; g.B = brainOf({ G, M, P, analyze: checked(p.b), bulletin: p.b, heard: null, store: p.store, now: () => p.t, family: () => family }); g.msg = (text, who = PH, uri) => g.B.event({ k: 'msg', key: who, app: 'WhatsApp', title: who, uri, texts: [{ t: text, at: p.t, n: ++g.n }] }); return g; }
test('Guard takes a forwarded bulletin from anyone, and then asks one question about a reworded script', async () => {
  const p = phone(), g = guard(p); await g.msg(AGAIN); assert.equal(g.B.opened('Pay').act, 'quiet'); await g.msg('fwd ' + one.top); assert.equal(p.b.circles().length, 0); // a stranger’s circle is never added by itself
  const q = phone(); await q.b.trust(key, one.top); const h = guard(q); await h.msg(AGAIN); const v = h.B.opened('Pay'); assert.equal(v.act, 'ask'); assert.equal(v.reasons[0].why, 'bulletin');
});
test('it arrives after the scammer did, and still helps', async () => {
  const b = fresh(), empty = await K.publish(b, 1, D0), p = phone(); await p.b.trust(empty.key, empty.top); const g = guard(p); await g.msg(AGAIN); assert.equal(g.B.opened('Pay').act, 'quiet'); three(b); const r = await K.publish(b, 2, D0);
  await g.msg('KinShield bulletin ' + r.top, 'Rohan', 'content://com.android.contacts/1'); const v = g.B.opened('Pay'); assert.equal(v.act, 'ask'); assert.equal(v.reasons[0].who, PH); assert.ok(g.B.log().some(l => l.k === 'bulletin'));
});
test('it never touches people the owner knows, and never stops a payment by itself', async () => {
  const p = phone(); await p.b.trust(key, one.top); const g = guard(p, { people: [{ phone: '9800000001' }], phones: [] }); await g.msg(METER, 'Society Office', 'content://com.android.contacts/7'); await g.msg(METER, '+91 98000 00001'); await g.msg(METER, 'AD-SOCITY'); assert.equal(g.B.opened('Pay').act, 'quiet');
  await g.msg(METER); assert.equal(g.B.opened('Pay').act, 'ask'); assert.equal(g.B.said('no', 'Pay').act, 'quiet');
});

/* ---------- the poster ---------- */
test('the code on the poster is read back by another program, at every size', () => {
  const J = require('../vendor/jsqr.min.js'), jsQR = J.default || J, seen = new Set();
  for (const text of ['a', B.link(key, one.top, 'https://akshatinnovate-png.github.io/KinShield/app.html'), 'नमस्ते', ...Array.from({ length: 24 }, (_, i) => Array.from({ length: 7 + i * 52 }, (_, j) => String.fromCharCode(33 + (i * 7 + j * j) % 90)).join(''))]) {
    const m = qr(text), k = 3, n = (m.length + 8) * k, d = new Uint8ClampedArray(n * n * 4).fill(255); m.forEach((r, y) => r.forEach((on, x) => { if (on) for (let a = 0; a < k; a++) for (let c = 0; c < k; c++) { const o = (((y + 4) * k + a) * n + (x + 4) * k + c) * 4; d[o] = d[o + 1] = d[o + 2] = 0; } }));
    const got = jsQR(d, n, n); assert.ok(got, `size ${m.length} was not read`); assert.equal(Buffer.from(got.binaryData).toString('utf8'), text); seen.add(m.length);
  }
  let all = ''; for (let i = 0; i < 40; i++) all += qr('KinShield '.repeat(1 + i * 7)).map(r => r.map(x => +x).join('')).join('|') + '\n'; assert.equal(require('node:crypto').createHash('sha256').update(all).digest('hex').slice(0, 16), '9d89b71131b25bbb'); // the same drawings as the Python library qrcode 8 makes
  assert.ok(seen.size > 18, [...seen].join()); assert.equal(qr('x'.repeat(3000)), null);
});
