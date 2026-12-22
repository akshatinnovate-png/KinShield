/* Choosing or being told? The browser version of core/kinshield/pressure.py, checked against it in
   core/tests/test_pressure_js.py. Hick-Hyman law: time to pick among n options grows with log2(n + 1).
   Someone who is told which one to press stops paying that cost. Only durations are used. */
(function (root) {
  'use strict';
  const MIN_N = 20, ALTS = [[-1.5, 1], [1.5, 1], [0, 2.5]];
  const hickBits = n => Math.log2(n + 1);
  function line() { return { n: 0, a: .01, b: 0, c: .01, p: 0, q: 0, yy: 0 }; } // [[a b],[b c]] w = [p q]
  function learn(L, bits, ms) { const y = Math.log(ms); L.n++; L.a += 1; L.b += bits; L.c += bits * bits; L.p += y; L.q += bits * y; L.yy += y * y; }
  function fit(L) { const d = L.a * L.c - L.b * L.b, w0 = (L.c * L.p - L.b * L.q) / d, w1 = (L.a * L.q - L.b * L.p) / d;
    return { w0, w1, d, s2: Math.max((L.yy - w0 * L.p - w1 * L.q) / Math.max(L.n - 2, 1), .01) }; }
  function z(L, bits, ms) { const f = fit(L), lev = (L.c - 2 * bits * L.b + bits * bits * L.a) / f.d;
    const t = (Math.log(ms) - f.w0 - f.w1 * bits) / Math.sqrt(f.s2 * (1 + lev)), v = Math.max(L.n - 2, 3);
    return Math.sign(t) * Math.sqrt(v * Math.log1p(t * t / v)) * (8 * v + 1) / (8 * v + 3); }
  function watch(L, alpha = .01, kinds = 3) {
    const e = ALTS.map(() => 0); let peak = 1;
    return { get peak() { return peak; }, get alarm() { return peak >= 1 / alpha; },
      see(bits, ms) { const x = z(L, bits, ms); ALTS.forEach(([m, s], i) => { e[i] += (x * x - ((x - m) / s) ** 2) / 2 - Math.log(s); });
        const now = (e.reduce((t, v) => t + Math.exp(v), 0) + (kinds - 1) * ALTS.length) / (kinds * ALTS.length); peak = Math.max(peak, now); return now; } };
  }
  const P = { line, learn, fit, z, watch, hickBits, MIN_N };
  if (typeof module !== 'undefined' && module.exports) { module.exports = P; return; }
  (root.RK = root.RK || {}).Pressure = P;
})(typeof window !== 'undefined' ? window : globalThis);
