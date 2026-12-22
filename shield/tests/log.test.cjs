const test = require('node:test'), assert = require('node:assert'), L = require('../js/log-core.js');
const mk = n => Promise.all([...Array(n)].map((_, i) => L.leaf(new TextEncoder().encode('r' + i))));
test('every honest growth is accepted, every rewrite is refused (all sizes to 17)', async () => {
  const all = await mk(17), other = await L.leaf(new Uint8Array([9]));
  for (let n = 1; n <= 17; n++) for (let m = 1; m <= n; m++) {
    const now = all.slice(0, n), old = await L.root(all.slice(0, m));
    assert.ok(await L.verify(m, n, old, await L.root(now), await L.consistency(m, now)), `${m}→${n}`);
    const bad = [...now]; bad[(m * 7) % m] = other;
    assert.ok(!await L.verify(m, n, old, await L.root(bad), await L.consistency(m, bad)), `rewrite ${m}→${n}`);
  }
});
test('same root as the bank service', async () => { // Log with leaves r0..r6, from translog.py
  assert.equal(Buffer.from(await L.root(await mk(7))).toString('hex'), '265b3e27ddb760f8ad49f784cc50ffda51e98659c8683c4afdc4107793d8081f');
});
