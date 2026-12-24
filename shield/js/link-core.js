/* Are these complaints about one gang? Each victim's sealed record is checked first (record-core.js). This then looks for what the records share:
   an account, a phone number, or the script. The script is compared by its print, so whoever does this reads nobody's messages.
   A shared mark is a lead for an investigator, not proof: a scammer can name an innocent person's account. kinshield/link.py gives the same answer. */
(function (root) {
  'use strict';
  const node = typeof module !== 'undefined' && module.exports, P = node ? require('./print-core.js') : root.RK.Print, tail = s => { const d = String(s).replace(/[^0-9]/g, ''); return d.length >= 10 && d.length <= 13 ? d.slice(-10) : null; };
  /** What one record holds that another could share. r: from Record.verify */
  function marks(r) {
    const out = { upi: new Set(r.told.ids.map(v => v.toLowerCase())), account: new Set(), phone: new Set(), script: r.scripts.map(s => s.p) }, ph = v => { const t = tail(v); if (t) out.phone.add(t); };
    for (const g of r.got) { if (g.f === 'upi') out.upi.add(g.v.toLowerCase()); if (g.f === 'account') out.account.add(g.v); if (g.f === 'phone' || g.f === 'wallet') ph(g.v); ph(g.who); }
    for (const c of r.calls) ph(c.who); for (const s of r.scripts) ph(s.who); for (const p of r.told.phones) ph(p); return out;
  }
  /** rs: checked records. Returns { groups: [[0, 2], [1]], links: [{ a, b, by: [{ k, v }] }] }. For a script, v is how much of it matches, in percent. */
  function link(rs) {
    const M = rs.map(r => (r.ok ? marks(r) : null)), at = rs.map((_, i) => i), top = i => (at[i] === i ? i : top(at[i])), links = [];
    for (let a = 0; a < rs.length; a++) for (let b = a + 1; b < rs.length; b++) if (M[a] && M[b]) {
      const by = []; for (const k of ['upi', 'account', 'phone']) for (const v of [...M[a][k]].filter(v => M[b][k].has(v)).sort()) by.push({ k, v });
      const best = Math.max(0, ...M[a].script.flatMap(p => M[b].script.map(q => P.like(p, q)))); if (best >= P.SAME) by.push({ k: 'script', v: Math.floor(best * 100 + .5) });
      if (by.length) { links.push({ a, b, by }); const x = top(a), y = top(b); at[Math.max(x, y)] = Math.min(x, y); } }
    const groups = new Map(); rs.forEach((r, i) => { if (M[i]) groups.set(top(i), [...(groups.get(top(i)) || []), i]); }); return { groups: [...groups.values()], links };
  }
  if (node) module.exports = link; else (root.RK = root.RK || {}).link = link;
})(typeof window !== 'undefined' ? window : globalThis);
