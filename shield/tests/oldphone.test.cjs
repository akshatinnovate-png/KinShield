// A parent's older phone cannot check Ed25519, which the relative's newer phone signs with. We check it ourselves there, so it has to be exactly right.
const { test } = require('node:test'), assert = require('node:assert'), C = require('node:crypto'), M = require('../js/mandate-core.js');
const hex = s => Uint8Array.from(Buffer.from(s, 'hex')), L = 2n ** 252n + 27742317777372353535851937790883648493n;
const RFC = [ // RFC 8032, section 7.1, tests 1 to 3: public key, message, signature
  ['d75a980182b10ab7d54bfed3c964073a0ee172f3daa62325af021a68f707511a', '', 'e5564300c360ac729086e2cc806e828a84877f1eb8e5d974d873e065224901555fb8821590a33bacc61e39701cf9b46bd25bf5f0595bbe24655141438e7a100b'],
  ['3d4017c3e843895a92b70aa74d1b7ebc9c982ccf2ec4968cc0cd55f12af4660c', '72', '92a009a9f0d4cab8720e820b5f642540a2b27b5416503f8fb3762223ebdb69da085ac1e43e15996e458f3613d0f11d8c387b2eaeb4302aeeb00d291612bb0c00'],
  ['fc51cd8e6218a1a38da47ed00230f0580816ed13ba3303ac5deb911548908025', 'af82', '6291d657deec24024827e69c3abe01a30ce548a284743a445e3680d7db5ac3ac18ff9b538d16f290ae67f760984dc6594a7c15e9716ed28dc027beceea1ec40a']];
test('agrees with the examples in the standard', async () => { for (const [p, m, s] of RFC) assert.equal(await M.checkEd(hex(p), hex(m), hex(s)), true); });
test('agrees with Node on 60 random signatures, and on each one after a single bit is changed', async () => {
  for (let i = 0; i < 60; i++) {
    const { publicKey, privateKey } = C.generateKeyPairSync('ed25519'), pub = new Uint8Array(publicKey.export({ format: 'der', type: 'spki' }).subarray(-32)), msg = new Uint8Array(C.randomBytes(i * 7)), sig = new Uint8Array(C.sign(null, msg, privateKey));
    assert.equal(await M.checkEd(pub, msg, sig), true); const bad = sig.slice(), bit = C.randomInt(512); bad[bit >> 3] ^= 1 << (bit & 7); assert.equal(await M.checkEd(pub, msg, bad), false);
    if (msg.length) { const m = msg.slice(); m[C.randomInt(m.length)] ^= 1; assert.equal(await M.checkEd(pub, m, sig), false); }
  }
});
test('refuses the known tricks: a second form of a good signature, and keys that accept anything', async () => {
  const [p, m, s] = RFC[1], sig = hex(s); let S = BigInt('0x' + Buffer.from(sig.subarray(32)).reverse().toString('hex')) + L; const twin = sig.slice(); for (let i = 32; i < 64; i++) { twin[i] = Number(S & 255n); S >>= 8n; }
  assert.equal(await M.checkEd(hex(p), hex(m), twin), false);
  const zero = new Uint8Array(32); zero[0] = 1; const s0 = new Uint8Array(64); s0[0] = 1; assert.equal(await M.checkEd(zero, hex(m), s0), false); assert.equal(await M.checkEd(hex(p).subarray(1), hex(m), sig), false);
});
test('an old phone and a new one can pair and approve', async () => {
  const S = globalThis.crypto.subtle, importKey = S.importKey, gen = S.generateKey, file = require.resolve('../js/mandate-core.js');
  const son = await M.generateIdentity('Ed25519'); delete require.cache[file];
  const no = f => function (...a) { if (JSON.stringify(a).includes('Ed25519')) throw new DOMException('Unrecognized name', 'NotSupportedError'); return f.apply(S, a); };
  try {
    S.importKey = no(importKey); S.generateKey = no(gen); const Old = require('../js/mandate-core.js'), mum = await Old.generateIdentity(); assert.equal(mum.alg, 'P256');
    const ask = await Old.makeRequest(mum, { pa: 'shop@okaxis', am: 900 }, [{ k: 'newPayee', v: 1 }]), rq = await M.readRequest(ask.token, mum.alg, mum.pub); assert.ok(rq.ok);
    const yes = await M.makeDecision(son, rq.request, rq.hash, true), r = await Old.readDecision(yes, son.alg, son.pub, [ask]); assert.ok(r.ok && r.approve, r.why);
    const thief = await M.generateIdentity('P256'); assert.equal((await Old.readDecision(await M.makeDecision(thief, rq.request, rq.hash, true), son.alg, son.pub, [ask])).why, 'signature');
  } finally { S.importKey = importKey; S.generateKey = gen; delete require.cache[file]; }
});
