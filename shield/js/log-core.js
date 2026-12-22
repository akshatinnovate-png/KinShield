/* The bank's sealed log, in the browser: the same tree and the same proof as core/kinshield/translog.py (RFC 9162). */
(function (root) {
  const cat = (...p) => { const n = new Uint8Array(p.reduce((t, x) => t + x.length, 0)); let i = 0; for (const x of p) { n.set(x, i); i += x.length; } return n; };
  const sha = async (...p) => new Uint8Array(await crypto.subtle.digest('SHA-256', cat(...p)));
  const leaf = b => sha(new Uint8Array([0]), b), node = (a, b) => sha(new Uint8Array([1]), a, b);
  const split = n => { let k = 1; while (k * 2 < n) k *= 2; return k; }, eq = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);
  const hash = async l => l.length === 1 ? l[0] : node(await hash(l.slice(0, split(l.length))), await hash(l.slice(split(l.length))));
  /** Proof that a log of all these leaves still starts with the first m of them. */
  async function consistency(m, l, whole = true) {
    if (m === l.length) return whole ? [] : [await hash(l)];
    const k = split(l.length);
    return m <= k ? [...await consistency(m, l.slice(0, k), whole), await hash(l.slice(k))] : [...await consistency(m - k, l.slice(k), false), await hash(l.slice(0, k))];
  }
  /** What another bank runs. It needs only the two roots and the proof, never the records. */
  async function verify(m, n, old, now, path) {
    if (m === n) return eq(old, now) && !path.length;
    if (!(m > 0 && m < n) || !path.length) return false;
    path = (m & (m - 1)) === 0 ? [old, ...path] : [...path];
    let f = m - 1, s = n - 1; while (f & 1) { f >>= 1; s >>= 1; }
    let a = path[0], b = path[0];
    for (const c of path.slice(1)) {
      if (!s) return false;
      if (f & 1 || f === s) { a = await node(c, a); b = await node(c, b); while (!(f & 1) && f) { f >>= 1; s >>= 1; } } else b = await node(b, c);
      f >>= 1; s >>= 1;
    }
    return !s && eq(a, old) && eq(b, now);
  }
  const api = { leaf, root: hash, consistency, verify };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else (root.RK = root.RK || {}).Log = api;
})(typeof self !== 'undefined' ? self : this);
