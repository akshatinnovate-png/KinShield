// The sealed record. core/tests/test_record.py compares this checker with the bank's on 1,500 genuine and altered files; here is what it means.
const { test, before } = require('node:test'), assert = require('node:assert'), M = require('../js/mandate-core.js'), R = require('../js/record-core.js'), Alarm = require('../js/alarm-core.js'), G = require('../js/guard-core.js'), brainOf = require('../js/guard-brain.js');
const MIN = 6e4, T0 = 1.8e12, N = '+91 98123 45670'; let id; before(async () => { id = {}; for (const k of ['asha', 'rohan', 'thief']) id[k] = await M.generateIdentity(); });
const mem = () => { const m = {}; return { getItem: k => m[k] ?? null, setItem: (k, v) => { m[k] = v; }, removeItem: k => { delete m[k]; }, all: () => JSON.stringify(m) }; }, P = (k, name) => ({ name, phone: '91980000000' + name.length, alg: id[k].alg, pub: id[k].pub });
const phone = () => { const p = { t: T0, store: mem() }; p.r = R({ store: p.store, now: () => p.t }); return p; }, call = (from, to, x = {}) => ({ S: { calls: [{ key: 'c', who: N, app: 'WhatsApp', video: true, from, to, ...x }] } }), ks = r => r.signs.map(s => s.k);
async function sealed(p, k = 'asha') { return R.verify(await p.r.file(id[k], 'Asha')); }

test('the whole path: Guard notices, the relative says no, the money goes, and a bank can check all of it', async () => {
  const S = mem(); let t = T0; const now = () => t, his = R({ store: mem(), now }), her = R({ store: S, now }), B = brainOf({ G, M, analyze: s => ({ level: /CBI/.test(s) ? 'danger' : 'safe', tactics: [{ id: 'authority' }] }), heard: null, record: her, store: S, now, sign: async () => id.asha, family: () => ({ me: 'Asha', checker: P('rohan', 'Rohan'), people: [P('rohan', 'Rohan')] }) });
  await B.event({ k: 'call', key: 'c', app: 'WhatsApp', title: N, video: true, from: t }); t += MIN; await B.event({ k: 'msg', key: 'w', app: 'WhatsApp', title: N, texts: [{ t: 'This is CBI, secret words', at: t }] }); t += 11 * MIN; assert.equal(B.opened('PayApp').act, 'stop');
  const m = await B.ask('PayApp'), q = await M.readRequest(m.token, id.asha.alg, id.asha.pub, t); t += MIN; await B.event({ k: 'msg', key: 'r', app: 'WhatsApp', title: 'Rohan', texts: [{ t: await M.makeDecision(id.rohan, q.request, q.hash, false, t), at: t }] });
  t += 10 * MIN; const paid = t; t += 5 * MIN; await B.event({ k: 'end', key: 'c' }); t += MIN;
  await her.gather(JSON.parse(S.getItem('ks.guard')), null); await her.add('told', { t: 'I sent it from my other phone' });
  const warn = await Alarm({ store: mem(), now }).sound(id.asha, { ids: ['x.y@ybl'], rec: her.head() }); t += MIN; const got = await Alarm({ store: mem(), now, record: his }).accept(warn, [P('asha', 'Asha')]); assert.equal(got.rec, her.head());
  await B.event({ k: 'msg', key: 'r', app: 'WhatsApp', title: 'Rohan', texts: [{ t: 'ok ' + await his.confirm(id.rohan, his.held()[0]), at: t }] }); // Guard reads the confirmation by itself
  const f = await her.file(id.asha, 'Asha'), r = await R.verify(f, { paidAt: paid }); assert.ok(r.ok); assert.deepEqual(r.during, { who: N, app: 'WhatsApp', video: true, minute: 23, of: 28 }); assert.equal(r.strength, 'strong');
  assert.deepEqual(ks(r).sort(), ['call', 'during', 'msg', 'refused', 'stopped']); assert.ok(r.signs.every(s => s.seen)); assert.deepEqual(r.doubts, []); assert.equal(r.witnesses[0].name, 'Rohan'); assert.equal(r.answers[0].yes, false); assert.ok(!JSON.stringify(f).includes('secret words'), 'the words of a message are never in it');
});
test('a delivery rider’s call is not proof of pressure', async () => {
  const p = phone(); await p.r.gather(call(T0 - 3 * MIN, T0 - MIN, { video: false }), null); await p.r.add('fact', { f: 'at', v: T0 - 2 * MIN }); const r = await sealed(p); assert.deepEqual(ks(r), ['during']); assert.equal(r.strength, 'some');
});
test('what the owner says is written down and never counts as a sign', async () => {
  const p = phone(); await p.r.add('told', { t: 'The CBI threatened me for hours, AnyDesk, police, arrest' }); await p.r.add('fact', { f: 'remote', v: true }); const r = await sealed(p); assert.deepEqual(r.signs, []); assert.equal(r.strength, 'none');
});
test('the bank’s own time wins over what the owner remembers', async () => {
  const p = phone(); await p.r.gather(call(T0 - 60 * MIN, T0 - 20 * MIN), null); await p.r.add('fact', { f: 'at', v: T0 - 30 * MIN, near: true }); const f = await p.r.file(id.asha, '');
  assert.equal((await R.verify(f)).paid.by, 'about'); assert.equal((await R.verify(f)).during.minute, 30); const late = await R.verify(f, { paidAt: T0 - 5 * MIN }); assert.equal(late.during, null); const early = await R.verify(f, { paidAt: T0 - 90 * MIN }); assert.deepEqual(early.signs, [], 'nothing that came later explains a payment');
});
test('not even the owner can rewrite what a witness has signed for', async () => {
  const p = phone(), his = phone(); await p.r.gather(call(T0 - 5 * MIN, T0), null); his.r.hold(p.r.head(), P('asha', 'Asha')); const w = await his.r.confirm(id.rohan, his.r.held()[0]); assert.ok((await p.r.witness(w, [P('rohan', 'Rohan')])).ok);
  const f = await p.r.file(id.asha, 'Asha'); f.lines[1] = f.lines[1].replace(String(T0 - 5 * MIN), String(T0 - 50 * MIN)); let h = ''; for (const l of f.lines) h = await M.sha256(h + '\n' + l); f.seal = await M.seal('rec', { h, n: f.lines.length, at: T0 }, id.asha); // the owner seals it again with the genuine key
  const r = await R.verify(f); assert.ok(r.ok); assert.equal(r.witnesses.length, 0); assert.deepEqual(r.doubts.map(d => d.k), ['witness', 'nowitness']);
});
test('lines added after the witness are marked as such', async () => {
  const p = phone(), his = phone(); await p.r.add('told', { t: 'x' }); his.r.hold(p.r.head(), P('asha', 'Asha')); await p.r.witness(await his.r.confirm(id.rohan, his.r.held()[0]), [P('rohan', 'Rohan')]); await p.r.gather(call(T0 - 30 * MIN, T0), null);
  const r = await sealed(p); assert.deepEqual(r.doubts, [{ k: 'later', v: 1 }]); assert.equal(r.signs[0].seen, false);
});
test('a stranger cannot be a witness, and neither can the owner', async () => {
  const p = phone(); await p.r.add('told', { t: 'x' }); const h = p.r.head(), by = k => p.r.confirm(id[k], { h, at: T0 }); assert.equal((await p.r.witness(await by('thief'), [P('rohan', 'Rohan')])).why, 'stranger'); assert.equal((await p.r.witness(await M.seal('wit', { h: 'A'.repeat(43), at: T0 }, id.rohan), [P('rohan', 'Rohan')])).why, 'unknown');
  const f = await p.r.file(id.asha, 'Asha'); f.wits.push({ name: 'Me', alg: id.asha.alg, pub: id.asha.pub, token: await by('asha') }); assert.deepEqual((await R.verify(f)).doubts.map(d => d.k), ['self', 'nowitness']);
});
test('gathering twice writes nothing twice, and a call that ends is written again', async () => {
  const p = phone(); await p.r.gather(call(T0 - 5 * MIN, null), null); const n = p.r.size(); p.t += MIN; await p.r.gather(call(T0 - 5 * MIN, null), null); assert.equal(p.r.size(), n); await p.r.gather(call(T0 - 5 * MIN, T0 + MIN), null); assert.equal(p.r.size(), n + 1); assert.equal((await sealed(p)).calls.length, 1);
  await Promise.all([1, 2, 3, 4, 5].map(i => p.r.add('told', { t: 'at once ' + i }))); assert.ok((await sealed(p)).ok); await p.r.clear(); assert.equal(p.r.size(), 0); assert.equal(await p.r.file(id.asha, ''), null);
});
test('a full record stops growing and still checks out', async () => {
  const p = phone(); for (let i = 0; i < 420; i++) await p.r.add('told', { t: String(i) }); assert.equal(p.r.size(), R.LINES); assert.ok((await sealed(p)).ok);
});
test('a phone that noticed nothing does not offer a file that would read as "no pressure"', async () => {
  const p = phone(); assert.equal(p.r.noticed(), false); await p.r.gather(null, null); await p.r.add('told', { t: '{"k":"call"' }); await p.r.add('fact', { f: 'call', v: true }); assert.equal(p.r.noticed(), false); await p.r.gather(call(T0 - MIN, T0), null); assert.equal(p.r.noticed(), true);
});
test('whoever holds the complaint can check its fingerprint against the file', async () => {
  const p = phone(); await p.r.add('told', { t: 'a' }); const known = p.r.head(); await p.r.add('told', { t: 'b' }); const f = await p.r.file(id.asha, 'Asha');
  assert.equal((await R.verify(f, { known })).known, 2); assert.equal((await R.verify(f, { known: 'x' })).known, 0); assert.equal((await R.verify(f)).known, null);
});
test('a hostile file can neither run code on the bank’s computer nor crash the page', async () => {
  globalThis.RK = Object.assign(globalThis.RK || {}, { TACTICS: { authority: { en: 'Fake authority', hi: 'x' } } }); require('../js/record-view.js');
  const X = '<img src=x onerror=alert(1)>', at = T0, q = await M.makeChange(id.asha, 'guard', { app: X, k: 'call', who: X, mins: 12 }, { from: X, now: at - 9 * MIN }), d = await M.makeDecision(id.rohan, q.request, q.hash, false, at - 8 * MIN);
  for (const v of [X, 8e15, -5, null, { a: X }, [X, [X]], true, 'constructor']) for (const f of ['at', 'amount', 'ids', X, '__proto__']) {
    const lines = [{ k: 'open', n: 'x', at: at - 60 * MIN }, { k: 'call', at: at - 60 * MIN, c: 'constructor', who: X, app: X, video: true, to: at }, { k: 'msg', at: at - 9 * MIN, who: X, app: X, lvl: 'danger', why: X }, { k: 'got', at: at - 9 * MIN, who: X, f: 'constructor', v: X }, { k: 'decoy', at: at - 9 * MIN, who: X, app: X, from: 0, n: 3 }, { k: 'msg', at: at - 9 * MIN, who: X, app: X, lvl: 'danger', why: 'constructor' }, { k: 'remote', at: at - 9 * MIN, app: X }, { k: 'guard', at: at - 9 * MIN, act: 'stop', app: X }, { k: 'said', at, a: X }, { k: 'asked', at, who: X, req: q.token }, { k: 'answer', at, who: X, dec: d, alg: id.rohan.alg, pub: id.rohan.pub }, { k: 'answer', at, who: X, dec: X, alg: X, pub: X }, { k: 'told', at, t: X }, { k: 'fact', at, f, v }, { k: 'done', at, s: X }, { k: 'undo', at, s: X }].map(x => JSON.stringify(x));
    let h = ''; for (const l of lines) h = await M.sha256(h + '\n' + l); const file = { kinshield: 'record', v: 1, name: X, alg: id.asha.alg, pub: id.asha.pub, lines, seal: await M.seal('rec', { h, n: lines.length, at }, id.asha), wits: [{ name: X, alg: id.rohan.alg, pub: id.rohan.pub, token: await M.seal('wit', { h, at }, id.rohan) }, { name: X, alg: X, pub: X, token: X }] }, r = await R.verify(file, { known: X });
    assert.ok(r.ok); for (const hi of [false, true]) { const el = {}; RK.recordView(el, file, r, { hi }); assert.ok(!/<img|<script/i.test(el.innerHTML)); assert.ok(!/NaN|\[object/.test(el.innerHTML.replace(/<details[^]*$/, ''))); }
  }
});
test('what a scammer gave the Decoy is in the record, is never written twice, and is never a sign of pressure', async () => {
  const p = phone(), chats = n => ({ c: { who: '+91 98123 45670', app: 'WhatsApp', from: T0 - 20 * MIN, at: T0 - 5 * MIN, turns: n, got: [{ f: 'upi', v: 'a.b@ybl', at: T0 - 9 * MIN }] } }), g = n => ({ S: {}, log: [], chats: chats(n) });
  await p.r.gather(g(4), null); await p.r.gather(g(4), null); await p.r.gather(g(6), null); const r = await R.verify(await p.r.file(id.asha, 'Asha')); assert.ok(r.ok); assert.deepEqual(r.got.map(x => x.v), ['a.b@ybl']); assert.equal(r.decoy.length, 1); assert.deepEqual([r.decoy[0].answers, r.decoy[0].minutes], [6, 15]); assert.equal(r.strength, 'none'); assert.deepEqual(r.signs, []);
});
