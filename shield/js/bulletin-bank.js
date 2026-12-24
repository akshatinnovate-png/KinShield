/* The banks' side of the scam bulletin, for the page where you can try it (bulletin/) and for the tests. A real bank runs core/kinshield/ring.py.
   Same rules and same signature scheme, FROST from RFC 9591: several banks make one ordinary Ed25519 signature, and none of them has the key.
   JavaScript numbers this big do not take constant time, so nothing here may hold a real bank's key. */
(function (root) {
  'use strict';
  const node = typeof module !== 'undefined' && module.exports, M = node ? require('./mandate-core.js') : root.RK.Mandate, P = node ? require('./print-core.js') : root.RK.Print, B = node ? require('./bulletin-core.js') : root.RK.Bulletin;
  const { P: PR, L, mod, power, little, add, times, point, BASE } = M.curve, ZERO = [0n, 1n, 1n, 0n], enc = new TextEncoder(), CTX = enc.encode('FROST-ED25519-SHA512-v1');
  const cat = (...l) => { const o = new Uint8Array(l.reduce((n, x) => n + x.length, 0)); let i = 0; for (const x of l) { o.set(x, i); i += x.length; } return o; }, sha = async (...l) => new Uint8Array(await (root.crypto || globalThis.crypto).subtle.digest('SHA-512', cat(...l)));
  const num = async (...l) => mod(little(await sha(...l)), L), le = n => Uint8Array.from({ length: 32 }, (_, i) => Number(n >> BigInt(8 * i) & 255n)), pack = p => { const z = power(p[2], PR - 2n), x = mod(p[0] * z), y = mod(p[1] * z); return le(y | (x & 1n) << 255n); };
  const rand = () => { const b = new Uint8Array(64); (root.crypto || globalThis.crypto).getRandomValues(b); return mod(little(b), L); }, inv = a => { let r = 1n, e = L - 2n; for (a = mod(a, L); e; e >>= 1n) { if (e & 1n) r = r * a % L; a = a * a % L; } return r; };
  const g = n => times(BASE, mod(n, L)), lag = (ids, i) => { let a = 1n, b = 1n; for (const j of ids) if (j !== i) { a = a * BigInt(j) % L; b = mod(b * BigInt(j - i), L); } return a * inv(b) % L; };

  /** n banks make a key together, each adding its own secret polynomial. Any t of them can sign. */
  function ceremony(t, n) {
    const polys = Array.from({ length: n }, () => Array.from({ length: t }, rand)), at = (c, x) => c.reduceRight((r, k) => (r * BigInt(x) + k) % L, 0n);
    const key = pack(polys.map(c => g(c[0])).reduce(add, ZERO)), shares = Array.from({ length: n }, (_, i) => ({ id: i + 1, t, key, secret: polys.reduce((s, c) => (s + at(c, i + 1)) % L, 0n) })), pub = Object.fromEntries(shares.map(s => [s.id, g(s.secret)])); for (const s of shares) s.pub = pub; return shares;
  }
  async function nonce(s) { const one = async () => num(CTX, enc.encode('nonce'), (root.crypto || globalThis.crypto).getRandomValues(new Uint8Array(32)), le(s.secret)), h = await one(), d = await one(); return { h, d, open: [pack(g(h)), pack(g(d))] }; }
  async function setup(key, msg, opens) {
    const ids = Object.keys(opens).map(Number).sort((a, b) => a - b), pre = cat(key, await sha(CTX, enc.encode('msg'), msg), await sha(CTX, enc.encode('com'), ...ids.flatMap(i => [le(BigInt(i)), ...opens[i]]))), rho = {}, each = {}; let R = ZERO;
    for (const i of ids) { rho[i] = await num(CTX, enc.encode('rho'), pre, le(BigInt(i))); each[i] = add(point(opens[i][0]), times(point(opens[i][1]), rho[i])); R = add(R, each[i]); }
    const r = pack(R); return { ids, rho, each, r, c: await num(r, key, msg) };
  }
  /** One bank's part of the signature. Works once for each nonce. `alone` lets the page show what a bank gets when it signs without the others. */
  async function part(s, n, msg, opens, alone) { if (n.used) throw Error('used'); const x = await setup(s.key, msg, opens); if (x.ids.length < s.t && !alone) throw Error(`needs ${s.t} banks`); n.used = true; return (n.h + n.d * x.rho[s.id] + lag(x.ids, s.id) * s.secret % L * x.c) % L; }
  async function join(key, pub, msg, opens, parts, alone) { const x = await setup(key, msg, opens); if (!alone) for (const i of x.ids) if (!M.curve.same(g(parts[i]), add(x.each[i], times(pub[i], x.c * lag(x.ids, i) % L)))) throw Object.assign(Error('wrong part'), { bank: i }); return M.b64u(cat(x.r, le(x.ids.reduce((s, i) => (s + parts[i]) % L, 0n)))); }
  async function sign(shares, text, alone) {
    const msg = enc.encode(B.SAYS + text), ns = await Promise.all(shares.map(nonce)), opens = Object.fromEntries(shares.map((s, i) => [s.id, ns[i].open])), parts = {};
    for (const [i, s] of shares.entries()) parts[s.id] = await part(s, ns[i], msg, opens, alone); return text + '.' + await join(shares[0].key, shares[0].pub, msg, opens, parts, alone);
  }

  /* ---------- what goes on it. The same answer as core/kinshield/bulletin.py ---------- */
  const LEAST = { 0: 0, 1: 1, '2-4': 2, '5+': 5 }, bucket = n => (n < 1 ? '0' : n < 2 ? '1' : n < 5 ? '2-4' : '5+'), by = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
  function distinct(ps) { const out = []; for (const p of [...new Set(ps)].sort(by)) if (!out.some(q => P.same(p, q))) out.push(p); return out; }
  /** rows: { bank: [[count, kind letter], ...] } for these prints. Returns the long and the short text. */
  function build(circle, no, day, prints, rows) {
    const good = []; prints.forEach((p, i) => {
      const col = Object.keys(rows).sort(by).map(b => rows[b][i]); if (col.some(c => c[0] === 'no')) return;
      const people = col.reduce((s, c) => s + LEAST[c[0]], 0); if (people < 3 || col.filter(c => c[0] !== '0').length < 2) return;
      const n = {}; for (const c of col) if (c[1] !== '-') n[c[1]] = (n[c[1]] || 0) + 1; good.push([people, p, Object.keys(n).sort((a, b) => n[b] - n[a] || by(a, b))[0] || '-']);
    });
    good.sort((a, b) => b[0] - a[0] || by(a[1], b[1])); const kept = []; for (const g of good) if (kept.length < 200 && !kept.some(k => P.same(k[1], g[1]))) kept.push(g); const text = (size, l) => `kb1.${size}.${circle}.${no}.${day}.${day + B.LIVE}.${l.map(x => x[2]).join('') || 0}.${l.map(x => x[1]).join('') || 0}`;
    return [text('a', kept), text('t', kept.slice(0, B.TOP))];
  }
  /** One bank: who of its customers met which script, and what it sends out itself. */
  function bank(name, share, notices = []) {
    const met = [], own = notices.map(P.make).filter(Boolean), stop = [];
    return { name, share, met, meet(p, who, kind) { if (P.is(p) && !met.some(m => m.p === p && m.who === who)) met.push({ p, who, kind: String.fromCharCode(65 + B.KINDS.indexOf(kind)).replace('@', '-') }); }, stop: p => stop.push(p),
      count: ps => ps.map(p => { if ([...own, ...stop].some(q => P.same(p, q))) return ['no', '-']; const hit = met.filter(m => P.same(m.p, p)), ks = hit.map(m => m.kind).filter(k => k !== '-').sort(by), n = k => ks.filter(x => x === k).length; return [bucket(new Set(hit.map(m => m.who)).size), ks.sort((a, b) => n(b) - n(a) || by(b, a))[0] || '-']; }) };
  }
  /** One round. Every signer builds the text itself and signs only its own. */
  async function publish(banks, no, day) {
    const t = banks[0].share.t, key = M.b64u(banks[0].share.key), circle = await B.circleId(key), prints = [...new Set(banks.flatMap(b => b.met.map(m => m.p)))].sort(by), rows = Object.fromEntries(banks.map(b => [b.name, b.count(prints)])), signers = banks.slice(0, t);
    const texts = signers.map(() => build(circle, no, day, prints, rows)); if (texts.some(x => x.join() !== texts[0].join())) throw Error('the banks do not agree');
    return { all: await sign(signers.map(b => b.share), texts[0][0]), top: await sign(signers.map(b => b.share), texts[0][1]), key, by: signers.map(b => b.name), rows, prints };
  }
  const api = { ceremony, nonce, part, join, sign, distinct, build, bank, publish };
  if (node) module.exports = api; else root.RK.BulletinBank = api;
})(typeof window !== 'undefined' ? window : globalThis);
