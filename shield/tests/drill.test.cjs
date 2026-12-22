const { test } = require('node:test'); const assert = require('node:assert'); const D = require('../js/drill-core.js');
const rng = s => () => (s = (s * 1664525 + 1013904223) % 4294967296) / 4294967296, NOW = 1.8e12;
test('every trick has three turns in both languages', () => { for (const t of Object.values(D.TRICKS)) { assert.equal(t.turns.length, 3); for (const x of [t.name, t.who, t.tip, ...t.turns.flatMap(u => [u.say, u.give, u.ask])]) { assert.equal(x.length, 2); assert.match(x[1], /[\u0900-\u097f]/); } } });
test('tries every trick before settling, and never the same one twice running', () => {
  const r = rng(1), log = []; for (let i = 0; i < 6; i++) log.push({ id: D.next(log, NOW, r), x: 0, at: NOW }); assert.equal(new Set(log.map(l => l.id)).size, 6);
  for (let i = 0; i < 20; i++) { const id = D.next(log, NOW, r); assert.notEqual(id, log[log.length - 1].id); log.push({ id, x: 1, at: NOW }); }
});
test('finds the weak spot more often than a fixed order', () => {
  const run = (adaptive, seed) => { const r = rng(seed); r(); const p = Object.fromEntries(D.IDS.map(i => [i, .1 + .3 * r()])), weak = D.IDS[Math.floor(r() * 6)]; p[weak] = .7; const log = [];
    for (let i = 0; i < 15; i++) { const id = adaptive ? D.next(log, NOW, r) : D.IDS[i % 6]; log.push({ id, x: r() < p[id] ? 1 : 0, at: NOW }); } return D.weakest(log, NOW)?.id === weak; };
  let a = 0, f = 0; for (let s = 1; s <= 1500; s++) { a += run(true, s * 7919); f += run(false, s * 7919); } console.log(`# weak spot found after 15 calls: adaptive ${(a / 15).toFixed(0)}%, fixed order ${(f / 15).toFixed(0)}%`); assert.ok(a > f);
});
test('old results fade, and a clean record names nobody', () => {
  const log = [{ id: 'fear', x: 1, at: NOW }]; assert.equal(D.weakest(log, NOW).id, 'fear'); assert.equal(D.weakest(log, NOW + 8 * D.HALF), null);
  assert.equal(D.weakest(D.IDS.map(id => ({ id, x: 0, at: NOW })), NOW), null); assert.equal(D.weakest([], NOW), null);
});
test('rules only get stricter', () => { for (const id of D.IDS) for (const r of [{ perPayment: 10000, newPayee: 2000 }, { perPayment: 100, newPayee: 0 }, { perPayment: 0, newPayee: 9 }]) { const g = D.guard(id, r); if ('newPayee' in g) assert.ok(g.newPayee <= r.newPayee); if ('perPayment' in g) assert.ok(g.perPayment > 0 && (r.perPayment === 0 || g.perPayment <= r.perPayment)); for (const k of ['onCall', 'danger', 'lookalike']) assert.notEqual(g[k], false); } });
