// Teaches js/scam-model.js from messages other people collected. Nothing it learns from is copied into this project.
//   node shield/tools/train.mjs <folder> [--save]        the folder is the one measure.mjs uses, plus:
//   git clone --depth 1 https://github.com/Akshaya25-CH/FraudLens-AI fraudlens     written for testing, no real people
//   tools/honest.txt                                                               formal but honest messages, written by us
// Only the "dev" half of the public messages is used, the same half the rules were tuned on. The cut-off is picked by
// ten-fold checks inside it, keeping copies of one template together, and never by looking at the "held" half.
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module'; import { RK, corpus, csv, fill } from './corpus.mjs';
const dir = process.argv[2], app = fileURLToPath(new URL('../', import.meta.url)), N = RK.FEATURES, read = f => fs.readFileSync(path.join(dir, f), 'utf8');
// Learns only from messages with an open licence (CC BY 4.0, MIT) and our own. The bank alerts are AGPL: used to measure, never to teach
const rows = corpus(dir).filter(x => x.half === 'dev' && x.set !== 'real bank alerts').map(x => ({ set: x.set, y: +x.scam, raw: x.raw, t: x.raw.replace(/<[A-Z_]+>/g, ' ') }));
for (const r of csv(read('fraudlens/datasets/training/indian_sms_train.csv'))) rows.push({ set: 'fraudlens' + r.label, y: +r.label, t: r.message });
// English scams reported in other countries: the same tricks in other words. Counted lightly
const abroad = +(process.argv.find(x => x.startsWith('--abroad=')) || '=.2').split('=')[1], known = new Set();
if (abroad) for (const r of csv(read('imc/dataset/final_dataset_output.csv'))) {
  const t = r.text.replace(/<[A-Z_]+>/g, ' '), key = t.toLowerCase().replace(/[^\p{L}]+/gu, '').slice(0, 60);
  if (r.language === 'English' && r.original_network_country !== 'IND' && !['spam', 'wrong number', ''].includes(r.scam_type) && key.length > 25 && !known.has(key) && known.size < 6000) { known.add(key); rows.push({ set: 'scams abroad', y: 1, t }); }
}
for (const t of fs.readFileSync(app + 'tools/honest.txt', 'utf8').split('\n')) if (t) rows.push({ set: 'honest', y: 0, t });
// The Rival's lessons. Every message, scam or honest, is also shown rewritten the way the Rival rewrites, so that a trick by itself proves nothing.
// --rival=<files>: rewrites that got past an earlier version (rival-check.mjs with SAVE=). Only half 0 of the Rival's words is used here.
const R = createRequire(import.meta.url)('../js/rival-core.js'), HARD = (process.argv.find(x => x.startsWith('--rival=')) || '=').split('=')[1].split(',').filter(Boolean), SOFT = ['swap', 'cut', 'chat', 'alibi', 'breaks', 'turn'], first = rows.length;
if (!process.argv.includes('--plain')) for (let i = 0; i < first; i++) { const r = rows[i]; for (let k = 0; k < (r.set === 'scams abroad' ? 1 : 2); k++) { const t = R.vary(r.t, i * 7 + k + 1, 2 + 2 * k, { half: 0, only: SOFT }); if (t !== r.t) rows.push({ set: r.set + ', rewritten', of: i, y: r.y, t, raw: r.raw && t }); } }
for (const f of HARD) for (const t of JSON.parse(fs.readFileSync(f, 'utf8'))) rows.push({ set: 'got past us', y: 1, t: RK.undo(t).text.replace(/https?:\S+|\b9812345670\b|\bRamesh\b/g, ' '), raw: t });
// weight per message: formal honest ones are few and matter most, chat is plentiful and easy
const WEIGHT = { 'scams reported in India': 1, 'ordinary texts': .5, 'ordinary texts, India': .5, honest: 4, fraudlens0: 1.5, fraudlens1: 1, 'scams abroad': abroad };
for (const r of rows) { Object.assign(r, RK.features(r.t)); r.w = (WEIGHT[r.set.replace(', rewritten', '')] ?? 1) * (/rewritten/.test(r.set) ? .4 : 1); r.key = new Set(RK.words(r.t)); r.hook = RK.hook(fill(r.raw ?? r.t)) || r.set.startsWith('scams abroad'); const a = RK.analyzeText(fill(r.raw ?? r.t), 'message', { rulesOnly: true }); r.rules = a.level !== 'safe'; }
// copies of one template go in the same fold
const g = rows.map((_, i) => i), find = i => { while (g[i] !== i) i = g[i] = g[g[i]]; return i; }, by = new Map();
rows.forEach((r, i) => { for (const w of r.key) if (w.length > 3) (by.get(w) || by.set(w, []).get(w)).push(i); });
rows.forEach((r, i) => { const c = new Map(); for (const w of r.key) { const l = by.get(w); if (l && l.length < 400) for (const j of l) if (j < i) c.set(j, (c.get(j) || 0) + 1); } for (const [j, n] of c) if (n >= .5 * Math.min(r.key.size, rows[j].key.size) && n > 2) g[find(i)] = find(j); });
rows.forEach((r, i) => { if (r.of != null) g[find(i)] = find(r.of); });
rows.forEach((r, i) => { r.fold = find(i) % 10; });
function fit(data, l2 = 2e-5, epochs = 24) {
  const w = new Float64Array(N), G = new Float64Array(N).fill(1e-6); let b = 0, gb = 1e-6, seed = 7; const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648, d = [...data];
  for (let e = 0; e < epochs; e++) {
    for (let i = d.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [d[i], d[j]] = [d[j], d[i]]; }
    for (const r of d) { if (!r.f.length) continue; const k = 1 / Math.sqrt(r.f.length); let s = b; for (const i of r.f) s += w[i] * k;
      const e1 = r.w * (1 / (1 + Math.exp(-s)) - r.y); gb += e1 * e1; b -= .2 * e1 / Math.sqrt(gb);
      for (const i of r.f) { const q = e1 * k + l2 * w[i]; G[i] += q * q; w[i] -= .2 * q / Math.sqrt(G[i]); } }
  }
  return { w, b };
}
const val = (m, r) => { let s = 0; for (const i of r.f) s += m.w[i]; return m.b + s / Math.sqrt(r.f.length || 1); };
for (let k = 0; k < 10; k++) { const m = fit(rows.filter(r => r.fold !== k)); for (const r of rows) if (r.fold === k) { r.s = val(m, r); r.p = RK.stretch(r.raw && /<[A-Z_]+>/.test(r.raw) ? fill(r.raw) : r.t, i => m.w[i], m.b) ?? -99; } }
const LEAST = 4, real = r => !/rewritten/.test(r.set), honest = rows.filter(r => !r.y && real(r) && r.n >= LEAST && !RK.isReceipt(r.t) && !/ordinary/.test(r.set)), chat = rows.filter(r => !r.y && real(r) && r.n >= LEAST && /ordinary/.test(r.set));
const at = (l, q, k = 's') => l.map(r => r[k]).sort((a, b) => a - b)[Math.floor(l.length * q)];
const Q = +(process.argv.find(a => a.startsWith('--q=')) || '=.995').split('=')[1];
const quiet = Math.max(at(honest.filter(r => !r.hook), Q), at(chat, .998)); // no link or number to go to: at most 0.5% of formal honest messages and 0.2% of chat
const cut = Math.min(quiet, Math.max(at(honest.filter(r => r.hook), .97), at(honest, .95)));
// the most suspicious stretch is a harsher reading, so it gets its own, higher bar. Receipts are in it, because it judges what stands around one
const all0 = rows.filter(r => !r.y && real(r) && r.p > -99), part = [Math.max(at(all0.filter(r => r.hook), .97, 'p'), at(all0, .99, 'p')), at(all0.filter(r => !r.hook), .999, 'p')];
const over = r => r.n >= LEAST && ((!RK.isReceipt(r.t) && r.s > (r.hook ? cut : quiet)) || r.p > part[r.hook ? 0 : 1]);
const sets = {}; for (const r of rows) { const s = sets[r.set] ||= { n: 0, rules: 0, both: 0 }; s.n++; const l = over(r); s.rules += r.rules; s.both += r.rules || l; }
console.log('cut', cut.toFixed(2), 'quiet', quiet.toFixed(2), 'stretch', part.map(x => x.toFixed(2)).join('/'), all0.filter(r => r.hook).length, 'honest with a hook', honest.filter(r => r.hook).length); for (const [k, s] of Object.entries(sets)) console.log(`${k.padEnd(26)}${String(s.n).padStart(5)}   warned by rules ${(100 * s.rules / s.n).toFixed(1).padStart(5)}%   with the model ${(100 * s.both / s.n).toFixed(1).padStart(5)}%`);
if (process.argv.includes('--why')) for (const r of rows.filter(r => !r.y && over(r))) console.log(r.set, '|', r.t.slice(0, 160).replace(/\s+/g, ' '));
if (process.argv.includes('--save')) {
  const m = fit(rows), top = m.w.reduce((a, x) => Math.max(a, Math.abs(x)), 0) * .5, scale = top / 127, q = Int8Array.from(m.w, x => Math.max(-127, Math.min(127, Math.round(x / scale))));
  fs.writeFileSync(app + 'js/scam-model.js', `/* Made by tools/train.mjs. Weights only: no message can be read back out of it. */\nRK.MODEL = { scale: ${scale.toPrecision(6)}, bias: ${m.b.toFixed(4)}, cut: ${cut.toFixed(4)}, quiet: ${quiet.toFixed(4)}, part: [${part.map(x => x.toFixed(4))}], least: ${LEAST}, w: '${Buffer.from(q.buffer).toString('base64')}' };\n`);
  console.log('saved', fs.statSync(app + 'js/scam-model.js').size >> 10, 'KB');
}
