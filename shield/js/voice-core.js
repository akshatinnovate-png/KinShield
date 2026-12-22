/* "Is that really Aarav?" A cloned voice sounds right, but it doesn't have Aarav's phone.
   Two paired phones share a secret made with ECDH; it never travels. Every minute each phone turns it into
   three pictures. The caller says theirs, and the other person taps what they hear.
   - The checking screen shows all 16 pictures and never the answer, so nobody can be talked into reading it out.
   - Each person has their own pictures, so repeating what the other side said fails.
   - Three tries, then it stops. A blind guess passes about 1 time in 450 over those three tries.
   Limit: a scammer who phones the real Aarav at the same moment could ask him for his pictures. His screen
   warns him to say them only to the person he called. */
(function (root) {
  'use strict';
  const subtle = () => (root.crypto || globalThis.crypto).subtle, enc = new TextEncoder(), STEP = 60000, TRIES = 3, REST = 5 * 60000;
  const PICS = [['🥭', 'mango', 'आम'], ['🐘', 'elephant', 'हाथी'], ['🌧️', 'rain', 'बारिश'], ['🚂', 'train', 'रेलगाड़ी'], ['🌙', 'moon', 'चाँद'], ['🐟', 'fish', 'मछली'], ['🔑', 'key', 'चाबी'], ['🔔', 'bell', 'घंटी'],
    ['🌳', 'tree', 'पेड़'], ['⛵', 'boat', 'नाव'], ['☀️', 'sun', 'सूरज'], ['🐄', 'cow', 'गाय'], ['☂️', 'umbrella', 'छाता'], ['🪁', 'kite', 'पतंग'], ['🪔', 'lamp', 'दीया'], ['🌹', 'rose', 'गुलाब']];
  const un = s => Uint8Array.from(atob(String(s).replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
  const b64 = b => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const EC = { name: 'ECDH', namedCurve: 'P-256' };
  async function keys() { const k = await subtle().generateKey(EC, false, ['deriveBits']); return { privateKey: k.privateKey, pub: b64(await subtle().exportKey('raw', k.publicKey)) }; }
  const good = p => typeof p === 'string' && /^[\w-]{87}$/.test(p);
  async function secret(me, theirs) {
    const pub = await subtle().importKey('raw', un(theirs), EC, false, []); // refuses a point that is not on the curve
    const z = await subtle().importKey('raw', await subtle().deriveBits({ name: 'ECDH', public: pub }, me.privateKey, 256), 'HKDF', false, ['deriveKey']);
    return subtle().deriveKey({ name: 'HKDF', hash: 'SHA-256', salt: enc.encode([me.pub, theirs].sort().join('.')), info: enc.encode('kinshield/voice/1') }, z, { name: 'HMAC', hash: 'SHA-256', length: 256 }, false, ['sign']);
  }
  async function pictures(key, speaker, at) { return [...new Uint8Array(await subtle().sign('HMAC', key, enc.encode(Math.floor(at / STEP) + '|' + speaker)))].slice(0, 3).map(b => b & 15); }
  /** log: { bad: [times] }, kept by the caller for each person. Returns { ok, left } or { stop: minutes }. */
  async function check(key, speaker, picks, log, at = Date.now()) {
    log.bad = (log.bad || []).filter(t => at - t < REST);
    if (log.bad.length >= TRIES) return { ok: false, left: 0, stop: Math.ceil((REST - (at - log.bad[0])) / 60000) };
    let ok = false; // the minute may have turned while they were speaking, and clocks differ a little
    for (const d of [0, -STEP, STEP]) if ((await pictures(key, speaker, at + d)).join() === picks.join()) ok = true;
    if (ok) log.bad = []; else log.bad.push(at);
    return { ok, left: TRIES - log.bad.length };
  }
  const V = { PICS, STEP, TRIES, keys, good, secret, pictures, check, left: at => Math.ceil((STEP - at % STEP) / 1000) };
  if (typeof module !== 'undefined' && module.exports) module.exports = V; else (root.RK = root.RK || {}).Voice = V;
})(typeof window !== 'undefined' ? window : globalThis);
