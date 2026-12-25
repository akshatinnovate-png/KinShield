// KinShield Guard. Most of these walk through every situation it can reach in a small world, not a list of examples.
const { test } = require('node:test'), assert = require('node:assert'), G = require('../js/guard-core.js');
const MIN = 6e4, T0 = 1.8e12, N = '+91 98123 45670';
const EVIL = { danger: t => ({ k: 'msg', lvl: 'danger', kind: 'number', who: N, app: 'WhatsApp', at: t }), call: () => ({ k: 'call', key: 'c1', kind: 'number', who: N, app: 'WhatsApp', video: true }), warn: () => ({ k: 'warn', whos: { [N]: { by: 'Rohan', hop: 0 } } }), remote: () => ({ k: 'remote', key: 'r1', app: 'AnyDesk' }) };
const OWNER = { no: () => ({ k: 'said', yes: false }), yes: () => ({ k: 'said', yes: true }), wait: () => ({ k: 'wait' }), open: () => ({ k: 'opened' }) };
const END = { hang: () => ({ k: 'end', key: 'c1' }), unshare: () => ({ k: 'end', key: 'r1' }) }, STEP = { '+2': 2, '+4': 4, '+10': 10, '+40': 40 };
const live = (S, t) => G.reasons(S, t).some(r => r.act === 'stop' && r.live);

/** Every state reachable in `deep` moves. Two histories that leave the same state at the same distance in time are one. */
function world(deep) {
  const all = new Map(), shape = (S, t) => JSON.stringify(S, (k, v) => typeof v === 'number' && v > 1e12 ? v - t : v).replace(/:1[78]\d{11}\b/g, m => ':' + (+m.slice(1) - t));
  let edge = [[G.blank(), T0, []]]; all.set(shape(...edge[0]), edge[0]);
  const moves = { ...EVIL, ...OWNER, ...END };
  for (let d = 0; d < deep; d++) {
    const next = [];
    for (const [S, t, path] of edge) for (const m of [...Object.keys(moves), ...Object.keys(STEP)]) {
      const t2 = STEP[m] ? t + STEP[m] * MIN : t, S2 = STEP[m] ? S : G.event(S, moves[m](t), t), k = shape(S2, t2);
      if (!all.has(k)) { const x = [S2, t2, [...path, m]]; all.set(k, x); next.push(x); }
    }
    edge = next;
  }
  return [...all.values()];
}
const W = world(6);

test('every reachable situation: while someone is on the line or sharing the screen, nothing the owner presses gets past a stop', () => {
  assert.ok(W.length > 20000, String(W.length)); let n = 0;
  for (const [S, t, path] of W) if (live(S, t) && G.verdict(S, t).act === 'stop') for (const m in OWNER) { n++; assert.equal(G.verdict(G.event(S, OWNER[m](), t), t).act, 'stop', [...path, m].join(' ')); }
  assert.ok(n > 5000);
});
test('every reachable situation: new evidence never makes it less careful', () => {
  for (const [S, t, path] of W) for (const m in EVIL) assert.ok(G.RANK[G.verdict(G.event(S, EVIL[m](t), t), t).act] >= G.RANK[G.verdict(S, t).act], [...path, m].join(' '));
});
test('every reachable situation: a question goes away only when it is answered', () => {
  for (const [S, t, path] of W) if (G.verdict(S, t).act === 'ask') for (const m of ['wait', 'open', 'yes']) assert.notEqual(G.verdict(G.event(S, OWNER[m](), t), t).act, 'quiet', [...path, m].join(' '));
});
test('every reachable situation: nobody is locked out. Hang up, wait ten minutes, and the phone is theirs again', () => {
  for (const [S, t, path] of W) {
    let X = S; for (const e of [END.hang(), END.unshare(), OWNER.open()]) X = G.event(X, e, t);
    if (G.verdict(X, t).act === 'quiet') continue; // it opens straight away
    const t2 = t + 10 * MIN; X = G.event(X, OWNER.wait(), t2); X = G.event(X, OWNER.no(), t2);
    assert.equal(G.verdict(X, t2).act, 'quiet', path.join(' '));
  }
});
test('every reachable situation: the phone is being watched whenever there is something to say', () => {
  for (const [S, t] of W) if (G.verdict(S, t).act !== 'quiet') assert.ok(G.watch(S, t) > t);
});
test('ordinary life is never interrupted', () => {
  let S = G.blank(); const t = T0;
  for (const e of [{ k: 'msg', lvl: 'safe', kind: 'saved', who: 'Maa' }, { k: 'msg', lvl: 'careful', kind: 'sender', who: 'AD-HDFCBK' }, { k: 'call', key: 'a', kind: 'saved', who: 'Maa', video: true }]) S = G.event(S, e, t);
  assert.equal(G.verdict(S, t + 90 * MIN).act, 'quiet'); assert.equal(G.watch(S, t), 0);
  S = G.event(S, { k: 'call', key: 'b', kind: 'number', who: N }, t); assert.equal(G.verdict(S, t + 2 * MIN).act, 'quiet'); // the delivery rider asking for directions
});
test('a digital arrest: ten minutes of video with a stranger, with or without hanging up in between', () => {
  let S = G.event(G.blank(), EVIL.call(), T0); assert.equal(G.verdict(S, T0 + 4 * MIN).act, 'ask'); assert.equal(G.verdict(S, T0 + 10 * MIN).act, 'stop');
  S = G.event(S, END.hang(), T0 + 6 * MIN); S = G.event(S, EVIL.call(), T0 + 8 * MIN); assert.equal(G.verdict(S, T0 + 11 * MIN).act, 'ask'); assert.equal(G.verdict(S, T0 + 12 * MIN).act, 'stop');
  S = G.event(S, OWNER.open(), T0 + 12 * MIN); assert.equal(G.until(S, T0 + 12 * MIN), null); S = G.event(S, END.hang(), T0 + 13 * MIN); assert.equal(G.until(S, T0 + 13 * MIN), T0 + 15 * MIN);
});
test('a relative can clear what they were shown, and nothing that came later', () => {
  let S = G.event(G.event(G.blank(), EVIL.danger(T0), T0), EVIL.call(), T0); const ids = G.verdict(S, T0).reasons.map(r => r.id);
  S = G.event(S, { k: 'family', ids }, T0); assert.equal(G.verdict(S, T0).act, 'quiet');
  assert.equal(G.verdict(S, T0 + 10 * MIN).act, 'stop'); // the call grew long after they answered
  assert.notEqual(G.verdict(G.event(S, EVIL.danger(T0 + MIN), T0 + MIN), T0 + MIN).act, 'quiet');
});
test('who is it?', () => {
  for (const [t, u, k] of [['+91 98765 43210', '', 'number'], ['\u202a+91 98765 43210\u202c', '', 'number'], ['~ CBI Officer', '', 'number'], ['Maa', '', 'saved'], ['AD-HDFCBK', '', 'sender'], ['VM-SBIUPI-S', '', 'sender'], ['98765', 'content://com.android.contacts/contacts/lookup/1', 'saved'], ['', '', 'number']]) assert.equal(G.kindOf(t, u), k, t);
});

/* ---------- the brain: real messages in, through the real checker and real signatures ---------- */
const fs = require('fs'), path = require('path'), vm = require('vm'), brain = require('../js/guard-brain.js'), M = require('../js/mandate-core.js'), O = require('../js/origin-core.js'), heardOf = require('../js/heard.js');
const w = { URL, URLSearchParams, Date, atob }; w.window = w; vm.createContext(w);
for (const f of ['scam-data', 'scam-meaning', 'scam-words', 'scam-disguise', 'script-core', 'scam-learned', 'scam-model', 'scam-engine']) vm.runInContext(fs.readFileSync(path.join(__dirname, '../js', f + '.js'), 'utf8'), w);
const box = () => { const m = {}; return { getItem: k => m[k] ?? null, setItem: (k, v) => { m[k] = v; }, removeItem: k => { delete m[k]; }, m }; };
const phone = async (store = box()) => {
  const p = { t: Date.now(), store }, asha = await M.generateIdentity(), rohan = await M.generateIdentity(); p.rohan = rohan; p.asha = asha;
  p.heard = heardOf(store, O, () => p.t); p.make = () => brain({ G, M, analyze: t => w.RK.analyzeText(t, 'message'), heard: p.heard, store, now: () => p.t, sign: async () => asha, family: () => ({ me: 'Asha', checker: { name: 'Rohan', phone: '919800000000', alg: rohan.alg, pub: rohan.pub } }) });
  p.b = p.make(); p.msg = (title, t, key = title) => p.b.event({ k: 'msg', key, app: 'WhatsApp', title, texts: [{ t, at: ++p.t }] }); return p;
};
const ARREST = 'This is CBI. A case is registered on your Aadhaar. You are under digital arrest. Transfer Rs 98,000 to rbi.verify@ybl for verification and tell nobody.';

test('brain: a threat arrives, the payment app opens, and the payee is already known to be a stranger\'s', async () => {
  const p = await phone(); await p.msg(N, ARREST); const v = p.b.opened('Google Pay'); assert.equal(v.act, 'ask'); assert.equal(v.reasons[0].who, N);
  assert.equal(p.b.said('yes').act, 'stop'); assert.notEqual(p.heard.check('rbi.verify@ybl', 98000, []).act, 'pay');
});
test('brain: an ordinary day, and nothing is written down', async () => {
  const p = await phone(); for (const [a, t] of [['Maa', 'Beta, send 500 to milk@okaxis for the milk'], ['AD-HDFCBK', 'Rs.500.00 debited from A/c XX1234 on 24-12-26 to VPA milk@okaxis. Not you? Call 18002586161'], ['AX-SWIGGY', '482913 is your OTP to log in. Do not share it with anyone.'], ['+91 90000 11111', 'Hello, this is the plumber. I will come at 5.']]) await p.msg(a, t);
  assert.equal(p.b.opened('PhonePe').act, 'quiet'); assert.equal(p.b.watch(), 0); assert.deepEqual(p.b.log(), []);
});
test('brain: no message text is ever stored', async () => {
  const p = await phone(); await p.msg(N, ARREST); const kept = JSON.stringify(p.store.m); for (const x of ['CBI', 'Aadhaar', 'arrest', '98,000', 'nobody']) assert.ok(!kept.includes(x), x);
});
test('brain: the relative\'s signed yes opens the phone, straight from the notification', async () => {
  const p = await phone(); await p.msg(N, ARREST); await p.b.event({ k: 'call', key: 'c', app: 'WhatsApp', title: N, video: true }); assert.equal(p.b.opened('Google Pay').act, 'stop');
  const a = await p.b.ask('Google Pay'), rq = await M.readRequest(a.token, p.asha.alg, p.asha.pub, p.t); assert.ok(rq.ok); assert.equal(rq.request.val.who, N);
  const reply = async (key, ok) => 'Here: https://x.in/app.html#fm=' + await M.makeDecision(key, rq.request, rq.hash, ok, p.t);
  await p.msg('Rohan', await reply(await M.generateIdentity(), true)); assert.equal(p.b.look().act, 'stop'); // a forged yes
  await p.msg('Rohan', await reply(p.rohan, true)); assert.equal(p.b.look().act, 'quiet');
  const old = await reply(p.rohan, true); p.t += 16 * MIN; await p.msg('Rohan', old); assert.equal(p.b.look().act, 'stop'); // the same yes does not work twice
});
test('brain: a no keeps it shut, and restarting the phone forgets nothing', async () => {
  const p = await phone(); await p.msg(N, ARREST); await p.b.event({ k: 'call', key: 'c', app: 'WhatsApp', title: N, video: true }); p.b.opened('Google Pay');
  const a = await p.b.ask('Google Pay'), rq = await M.readRequest(a.token, p.asha.alg, p.asha.pub, p.t); await p.msg('Rohan', '#fm=' + await M.makeDecision(p.rohan, rq.request, rq.hash, false, p.t));
  assert.ok(p.b.look().refused); p.b = p.make(); assert.equal(p.b.look().act, 'stop'); assert.ok(p.b.log().some(l => l.k === 'family-no'));
});
test('brain: the same notification shown again is one message', async () => { const p = await phone(), e = { k: 'msg', key: 'k', app: 'WhatsApp', title: N, texts: [{ t: ARREST, at: p.t }] }; await p.b.event(e); await p.b.event(e); assert.equal(p.b.log().length, 1); });
test('a call that ended while Guard was off does not stay live for ever, and one still going does', () => {
  const S = G.event(G.event(G.blank(), EVIL.call(), T0), EVIL.remote(), T0), t = T0 + 12 * MIN;
  assert.equal(G.until(G.event(S, { k: 'sync', keys: ['c1'] }, t), t), null); assert.equal(G.until(G.event(S, { k: 'sync', keys: [] }, t), t), t + 2 * MIN);
});
