// Does a script print recognise real scams again, and leave honest messages alone?   node shield/tools/print-check.mjs <data folder> [held]
// The threshold (print-core.js, SAME) was chosen on the "dev" half. The other half was looked at once, as numbers only. Data: see corpus.mjs.
import fs from 'node:fs'; import { createHash } from 'node:crypto'; import { createRequire } from 'node:module'; import { corpus, fill, csv, RK } from './corpus.mjs';
const P = createRequire(import.meta.url)('../js/print-core.js'), [, , dir, HALF = 'dev'] = process.argv, MONTH = 30 * 864e5, all = corpus(dir).filter(x => x.half === HALF).map(x => ({ ...x, p: P.make(fill(x.raw)) }));
for (const x of all) x.ps = P.all(fill(x.raw)); const scams = all.filter(x => x.scam && x.p), honest = all.filter(x => !x.scam), top = honest.map(o => Math.max(0, ...o.ps.flatMap(p => scams.map(s => P.like(p, s.p))))).sort((a, b) => b - a);
console.log(`${HALF} half. Long enough for a print: ${scams.length} of ${all.length - honest.length} scams.\nOrdinary messages that match any of them: ${top.filter(x => x >= P.SAME).length} of ${honest.length} (closest ${top.slice(0, 3).map(x => Math.round(x * 100) + '%').join(', ')}; it takes ${P.SAME * 100}%)`);
// The dodge: wrap the script in ordinary messages
let s = 5; const rnd = n => (s = (Math.imul(s, 1664525) + 1013904223) >>> 0, (s >>> 16) % n), side = n => { let o = ''; while (o.split(/\s+/).length < n) o += ' ' + fill(honest[rnd(honest.length)].raw); return o; }, third = scams.filter((_, i) => i % 3 === 0);
for (const k of [1, 4]) { let one = 0, parts = 0; for (const x of third) { const t = fill(x.raw), n = t.split(/\s+/).length * k / 2, wrapped = side(n) + ' ' + t + ' ' + side(n), w = P.make(wrapped); one += P.same(w, x.p); parts += P.all(wrapped).some(p => P.same(p, x.p)); } console.log(`Wrapped in ${k}x as much ordinary text: found ${Math.round(100 * parts / third.length)}% (looking at the whole only: ${Math.round(100 * one / third.length)}%)`); }
// Scam texts people in India reported, in order of date: how often had someone already reported that script? 4 in 10 dates have no year, so those are left out.
// (Our first version read them as the year 2001, side by side, and claimed 53%.) One screenshot posted twice counts once.
const MON = 'jan feb mar apr may jun jul aug sep oct nov dec'.split(' ');
function day(s) {
  s = s.toLowerCase(); const iso = s.match(/\b(20[12]\d)[-./](\d\d)[-./](\d\d)\b/); if (iso) return Date.UTC(+iso[1], iso[2] - 1, +iso[3]);
  const y = s.match(/\b(20[12]\d)\b/), m = s.match(/\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\b/); if (!y || !m) return null;
  const d = s.replace(y[0], ' ').replace(/\d{1,2}[:.]\d\d/g, ' ').match(/\b(\d{1,2})(?:st|nd|rd|th)?\b/); return d && +d[1] >= 1 && +d[1] <= 31 ? Date.UTC(+y[1], MON.indexOf(m[1]), +d[1]) : null;
}
const LOCAL = ['Hindi', 'Tamil', 'Telugu', 'Bengali', 'Marathi', 'Gujarati', 'Kannada', 'Malayalam', 'Punjabi'], key = t => t.toLowerCase().replace(/[^\p{L}]+/gu, '').slice(0, 90), once = new Set();
const L = csv(fs.readFileSync(dir + '/imc/dataset/final_dataset_output.csv', 'utf8')).filter(r => !['spam', 'wrong number', ''].includes(r.scam_type) && (r.original_network_country === 'IND' || LOCAL.includes(r.language))).map(r => ({ at: day(r.time), t: fill(r.text), k: key(r.text), id: r.time + '|' + r.sender_id + '|' + key(r.text) }))
  .filter(x => x.k.length >= 15 && x.at && !once.has(x.id) && once.add(x.id) && (parseInt(createHash('sha256').update(x.k).digest('hex').slice(-1), 16) % 2 ? 'dev' : 'held') === HALF).sort((a, b) => a.at - b.at).map(x => ({ ...x, p: P.make(x.t), ps: P.all(x.t), missed: RK.analyzeText(x.t, 'message').level === 'safe' }));
const known = L.map((x, i) => L.slice(0, i).some(y => y.p && x.at - y.at <= MONTH && x.ps.some(p => P.same(p, y.p)))), n = f => L.filter(f).length, pc = x => `${x} (${Math.round(100 * x / L.length)}%)`;
console.log(`Reports in order: ${L.length}. Script already reported in the 30 days before: ${pc(n((_, i) => known[i]))}\nMissed by the scam checker: ${n(x => x.missed)}. Of those, known by their script: ${n((x, i) => x.missed && known[i])}`);
// The scam bulletin's rule (core/kinshield/bulletin.py) on the same reports: a script is listed from the day after its third report in 90 days.
// The data does not say which bank each person used, so the "two banks" part is not tested here.
const DAYS = x => Math.floor(x.at / 864e5), listed = (d, k = 3) => { const old = L.filter(y => y.p && DAYS(y) < d && d - DAYS(y) < 90); return old.filter(y => old.filter(z => P.same(z.p, y.p)).length >= k); };
const helped = L.filter(x => listed(DAYS(x)).some(y => x.ps.some(p => P.same(p, y.p)))).length, last = scams.map(x => x.p).filter((p, i, l) => !l.slice(0, i).some(q => P.same(p, q))).slice(0, 200), t0 = performance.now();
const loud = honest.filter(o => o.ps.some(p => last.some(q => P.same(p, q)))).length; console.log(`Script already on a bulletin when it was reported: ${pc(helped)}\nOrdinary messages that match a full bulletin of ${last.length} scripts: ${loud} of ${honest.length}, ${((performance.now() - t0) / honest.length).toFixed(1)} ms each`);
