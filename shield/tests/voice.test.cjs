const { test } = require('node:test'); const assert = require('node:assert'); const V = require('../js/voice-core.js');
const pair = async () => { const a = await V.keys(), d = await V.keys(); return { a, d, ka: await V.secret(a, d.pub), kd: await V.secret(d, a.pub) }; };
const T = 1.8e12;
test('both phones agree without sending the pictures, and they change every minute', async () => {
  const { a, ka, kd } = await pair(); const seen = new Set();
  for (let i = 0; i < 30; i++) { const w = await V.pictures(ka, a.pub, T + i * V.STEP); assert.deepEqual(w, await V.pictures(kd, a.pub, T + i * V.STEP)); seen.add(w.join()); }
  assert.ok(seen.size > 25);
});
test('the real caller passes, even if the minute turns or a clock is a little off', async () => {
  const { a, ka, kd } = await pair(), w = await V.pictures(ka, a.pub, T);
  for (const d of [-V.STEP, 0, V.STEP]) assert.ok((await V.check(kd, a.pub, w, {}, T + d)).ok);
  assert.ok(!(await V.check(kd, a.pub, w, {}, T + 5 * V.STEP)).ok, 'an old recording fails');
});
test('repeating my own pictures back to me fails', async () => {
  const { a, d, ka, kd } = await pair(); let same = 0;
  for (let i = 0; i < 40; i++) { const mine = await V.pictures(kd, d.pub, T + i * 9 * V.STEP); same += (await V.check(kd, a.pub, mine, {}, T + i * 9 * V.STEP)).ok; }
  assert.ok(same <= 1);
});
test('stops after three tries, and opens again later', async () => {
  const { a, ka, kd } = await pair(), log = {}, right = await V.pictures(ka, a.pub, T), wrong = right.map(x => (x + 1) % 16);
  for (let i = 0; i < 3; i++) await V.check(kd, a.pub, wrong, log, T);
  const r = await V.check(kd, a.pub, right, log, T); assert.ok(!r.ok && r.stop === 5);
  const later = T + 6 * 60000; assert.ok((await V.check(kd, a.pub, await V.pictures(ka, a.pub, later), log, later)).ok);
});
test('a stranger cannot make the pictures, keys cannot be copied out, and a bad key is refused', async () => {
  const { a, d, ka } = await pair(), s = await V.keys(), ks = await V.secret(s, d.pub); let same = 0;
  for (let i = 0; i < 60; i++) same += (await V.pictures(ks, a.pub, T + i * V.STEP)).join() === (await V.pictures(ka, a.pub, T + i * V.STEP)).join();
  assert.ok(same <= 1); await assert.rejects(crypto.subtle.exportKey('pkcs8', a.privateKey));
  await assert.rejects(V.secret(a, Buffer.concat([Buffer.from([4]), Buffer.alloc(64, 7)]).toString('base64url')));
});
test('sixteen different pictures in both languages', () => { for (const i of [0, 1, 2]) assert.equal(new Set(V.PICS.map(p => p[i])).size, 16); });
