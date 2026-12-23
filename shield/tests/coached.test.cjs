// The scammer is on the phone and the owner does whatever they say. What still holds?
const test = require('node:test'), assert = require('node:assert'), M = require('../js/mandate-core.js');
const H = 36e5, NOW = 1.8e12, rules = M.DEFAULT_RULES, ks = r => r.reasons.map(x => x.k);
test('weakening is slow, strengthening is instant', () => {
  for (const [k, to] of [['perPayment', 0], ['perPayment', 90000], ['newPayee', 5000], ['onCall', false], ['danger', false], ['lookalike', false]]) assert.ok(M.loosens(rules, k, to), k + to);
  for (const [k, to] of [['perPayment', 500], ['newPayee', 0], ['onCall', true]]) assert.ok(!M.loosens(rules, k, to), k + to);
  assert.ok(!M.loosens({ ...rules, perPayment: 0 }, 'perPayment', 5000)); // from no limit to a limit
});
test('"send ₹1 first to verify" does not make a stranger familiar', () => {
  const known = [{ pa: 'thug@ybl', pn: 'Officer', n: 1, at: NOW - H }], paid = [{ pa: 'thug@ybl', am: 1, at: NOW - H }];
  assert.deepEqual(ks(M.evaluate({ pa: 'thug@ybl', am: 9000 }, { rules, known, paid, now: NOW })), ['newPayee']);
  assert.ok(!M.evaluate({ pa: 'shop@ybl', am: 9000 }, { rules, known: [{ pa: 'shop@ybl', at: NOW - 48 * H }], paid: [], now: NOW }).hold);
  assert.ok(!M.evaluate({ pa: 'old@ybl', am: 9000 }, { rules, known: [{ pa: 'old@ybl', n: 4 }], now: NOW }).hold); // saved before dates existed
});
test('splitting a big payment does not slip under a limit', () => {
  const paid = [1, 2, 3].map(i => ({ pa: `mule${i}@ybl`, am: 600, at: NOW - i * H }));
  assert.deepEqual(ks(M.evaluate({ pa: 'mule4@ybl', am: 600 }, { rules, paid, now: NOW })), ['splitUp']); // four new people
  const known = [{ pa: 'pal@ybl' }], many = [{ pa: 'pal@ybl', am: 6000, at: NOW - H }];
  assert.deepEqual(ks(M.evaluate({ pa: 'pal@ybl', am: 6000 }, { rules, known, paid: many, now: NOW })), ['splitUp']);
  assert.ok(!M.evaluate({ pa: 'pal@ybl', am: 6000 }, { rules, known, paid: [{ ...many[0], seen: true }], now: NOW }).hold); // family approved that one
  assert.ok(!M.evaluate({ pa: 'pal@ybl', am: 6000 }, { rules, known, paid: [{ ...many[0], at: NOW - 25 * H }], now: NOW }).hold);
});
test('a change waits, the right checker can answer it, nobody else can', async () => {
  const elder = await M.generateIdentity(), checker = await M.generateIdentity(), thief = await M.generateIdentity();
  const c = await M.makeChange(elder, 'rule', { key: 'perPayment', from: 10000, to: 0 }, { now: NOW });
  assert.equal(M.due([c], NOW + 23 * H).length, 0); assert.equal(M.due([c], NOW + 24 * H).length, 1);
  const seen = await M.readRequest(c.token, elder.alg, elder.pub, NOW + H); assert.ok(seen.ok);
  const yes = who => M.makeDecision(who, seen.request, seen.hash, true, NOW + H);
  assert.equal((await M.readDecision(await yes(thief), checker.alg, checker.pub, [c], NOW + H)).why, 'signature');
  assert.ok((await M.readDecision(await yes(checker), checker.alg, checker.pub, [c], NOW + H)).approve);
  assert.deepEqual(M.refuse([c], c), []);
});
test('a checker can slow someone leaving, never stop them', async () => {
  const c = await M.makeChange(await M.generateIdentity(), 'unpair', null, { now: NOW });
  let l = M.refuse([c], c); assert.equal(l.length, 1); assert.equal(c.due, NOW + 7 * 24 * H);
  l = M.refuse(l, c); assert.equal(l.length, 1); assert.equal(c.due, NOW + 7 * 24 * H); // saying no again changes nothing
});
test('a change request cannot be passed off as a payment request', async () => {
  const c = await M.makeChange(await M.generateIdentity(), 'unpair', null), t = c.token.replace(/^chg/, 'req');
  assert.equal(M.open(t), null);
});

/* ---------- the phone's date, turned back or forward ---------- */
test('turning the date back before asking does not skip the wait', async () => {
  const me = await M.generateIdentity(), real = Date.UTC(2026, 11, 23), c = await M.makeChange(me, 'unpair', null, { now: real - 2 * M.DAY });
  assert.equal(M.due([c], real).length, 1, 'by the phone alone it would already be over');
  M.stamp([c], real); assert.equal(M.due([c], real).length, 0); assert.equal(c.due, real + M.DAY);
  M.stamp([c], real + 5000); assert.equal(c.due, real + M.DAY, 'the wait starts once');
  M.refuse([c], c); assert.equal(c.due, real + 7 * M.DAY);
});

/* ---------- what the real UPI app is given ---------- */
const shop = 'upi://pay?pa=shop@okaxis&pn=Sharma%20Store&am=250.00&cu=INR&tr=ORD991&mc=5411&sign=MEUCIQ==';
const pay = (raw, over) => ({ ...M.parseUpi(raw), raw, ...over });
test('a shop keeps its order number and signature', () => {
  assert.equal(M.handOver(pay(shop)), shop);
  assert.equal(M.handOver(pay('upi://pay?pa=shop@okaxis&tr=1', { am: '40' })), 'upi://pay?pa=shop@okaxis&tr=1&am=40.00');
});
test('a link that says one thing and does another is not passed on', () => {
  for (const bad of ['upi://pay?pa=shop@okaxis&am=1&am=50000', 'upi://pay?pa=shop@okaxis&pa=thief@ybl&am=1', 'upi://pay?pa=shop@okaxis&am=1&AM=50000', 'upi://pay?pa=shop@okaxis&am=1&%61m=50000', 'upi://pay?pa=shop@okaxis&am=1#&am=50000', 'upi://pay?pa=shop@okaxis&am=1;am=50000', 'upi://pay?pa=shop@okaxis&am=1&am%20=50000']) {
    const out = M.handOver(pay(bad)); assert.ok(!/50000|thief/.test(out), bad + ' → ' + out); assert.match(out, /pa=shop@okaxis/);
  }
  assert.ok(!/am=250/.test(M.handOver(pay(shop, { am: '100' }))), 'the amount shown wins');
});
test('autopay is never treated as one ordinary payment', () => {
  const raw = 'upi://mandate?pa=movies@okaxis&pn=Movies&am=2&amrule=MAX&recur=MONTHLY&validityend=31122036', p = pay(raw);
  assert.deepEqual(p.auto, { am: 2, recur: 'MONTHLY', max: true, end: '2036-12-31' });
  const known = [{ pa: 'movies@okaxis', pn: 'Movies', n: 9, at: 0 }];
  assert.deepEqual(M.evaluate(p, { known }).reasons.map(r => r.k), ['autopay']); assert.equal(M.handOver(p), raw);
  assert.equal(M.handOver(pay(raw + '&am=15000')), null, 'cannot be rebuilt, so it is refused');
  assert.ok(M.parseUpi('upi://pay?pa=a@okaxis&am=1&recur=DAILY').auto, 'autopay hidden in a pay link');
});
