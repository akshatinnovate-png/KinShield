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
