/* May this sentence be said, given this evidence? Same rules as core/kinshield/grounded.py. */
(function (root) {
  'use strict';
  const MONTHS = 'january february march april may june july august september october november december'.split(' ');
  const M = MONTHS.map(m => m.length > 3 ? m.slice(0, 3) + '(?:' + m.slice(3) + ')?' : m).join('|');
  const SCALE = { lakh: 100000n, lac: 100000n, crore: 10000000n, thousand: 1000n, k: 1000n };
  const UPI = /[a-z0-9][a-z0-9._-]*@[a-z][a-z0-9]*/g, DAY = new RegExp(`\\b(\\d{1,2}) (${M}),? (\\d{4})\\b`, 'g'), TIME = /\b(\d{1,2}):(\d{2})\b/g;
  const MONEY = /(?:(₹|\brs\b\.?|\binr\b|\brupees\b) ?)?(\d[\d,]*(?:\.\d+)?)(?: ?(lakh|lac|crore|thousand|k)s?\b)?( ?rupees\b)?/g;
  const GLUE = new Set('a an the i me my we our he she his her they their it its is was were are be been to of in on at by for from and or as with that this these those then so s'.split(' '));
  const NOT = new Set('not no never nothing nobody none neither nor without cannot नहीं नही मत न ना बिना'.split(' '));
  const norm = s => s.normalize('NFKC').replace(/[\u200b-\u200f\u2060\ufeff\u00ad]/g, '').toLowerCase().replaceAll('’', "'").replaceAll('cannot', 'can not').replaceAll("n't", ' not').replace(/[^\S\n]+/g, ' ');
  const stem = w => { for (const e of ['ing', 'ed', 'es', 's']) if (w.length > e.length + 2 && w.endsWith(e)) return w.slice(0, -e.length); return w; };
  function facts(text) {
    const hard = new Map(); let s = norm(text);
    const take = (rx, f) => { s = s.replace(rx, (...m) => { const k = f(m); if (!hard.has(k)) hard.set(k, m[0].trim()); return ' '; }); };
    take(UPI, m => 'upi:' + m[0]);
    take(DAY, m => `day:${m[3]}-${String(MONTHS.findIndex(x => x.slice(0, 3) === m[2].slice(0, 3)) + 1).padStart(2, '0')}-${m[1].padStart(2, '0')}`);
    take(TIME, m => `time:${+m[1]}:${m[2]}`);
    take(MONEY, m => {
      const [whole, part = ''] = m[2].replaceAll(',', '').split('.');
      if (!(m[1] || m[3] || m[4])) return 'num:' + whole + (part && '.' + part);
      if (m[3]) return `inr:${BigInt(whole + part) * SCALE[m[3]] * 100n / 10n ** BigInt(part.length)}`;
      return part.length <= 2 ? `inr:${BigInt(whole + (part + '00').slice(0, 2))}` : 'num:' + m[2];
    });
    const soft = s.split(/[.!?।\n]+/).map(x => new Map((x.match(/[\p{L}\p{M}\p{N}]+/gu) || []).filter(w => !GLUE.has(w)).map(w => [stem(w), w])));
    return { hard, soft };
  }
  function check(sentence, evidence, disputed = []) {
    const { hard, soft } = facts(sentence), have = new Set(), yes = new Set(), nos = [], neg = p => [...p.keys()].some(k => NOT.has(k));
    for (const e of evidence) { const f = facts(e); for (const k of f.hard.keys()) have.add(k); for (const p of f.soft) if (neg(p)) nos.push(p); else for (const k of p.keys()) yes.add(k); }
    for (const d of disputed) have.delete(d);
    const missing = [...hard].filter(([k]) => !have.has(k)).map(x => x[1]);
    for (const p of soft) {
      if (!neg(p)) { missing.push(...[...p].filter(([k]) => !yes.has(k)).map(x => x[1])); continue; }
      let left = null; for (const n of nos) { const l = [...p.keys()].filter(k => !n.has(k)); if (!left || l.length < left.length) left = l; }
      left = left || [...p.keys()]; if (left.length) missing.push(...[...p].filter(([k]) => left.includes(k) || NOT.has(k)).map(x => x[1]));
    }
    return { ok: hard.size + soft.reduce((n, p) => n + p.size, 0) > 0 && !missing.length, missing: [...new Set(missing)] };
  }
  const G = { check, facts: t => { const f = facts(t); return [[...f.hard], f.soft.map(p => [...p])]; } };
  if (typeof module !== 'undefined' && module.exports) module.exports = G; else (root.RK = root.RK || {}).Grounded = G;
})(typeof window !== 'undefined' ? window : globalThis);
