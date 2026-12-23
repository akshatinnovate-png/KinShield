// How often is the message checker wrong? Scores it on real messages collected by other people.
// Get the data (not copied here, because each has its own licence), then run the script on that folder:
//   git clone --depth 1 https://github.com/reportsmishing/Smishing-Dataset-IMC25 imc      scam texts reported by the public, IMC 2025, CC BY 4.0
//   git clone --depth 1 https://github.com/sarim2000/pennywiseai-tracker bank             real bank alerts in a money app's tests, AGPL 3.0
//   curl -LO https://raw.githubusercontent.com/justmarkham/pycon-2016-tutorial/master/data/sms.tsv   ordinary texts, UCI SMS collection
//   node shield/tools/measure.mjs <folder> [--save]
// Messages are split in two by a hash. The rules were tuned on "dev" only; "held" is the honest score.
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
import { RK, corpus, csv, fill } from './corpus.mjs';
const dir = process.argv[2], app = fileURLToPath(new URL('../', import.meta.url)), sets = {}, rulesOnly = process.argv.includes('--rules');
const see = (set, half, text) => { const s = ((sets[set] ||= {})[half] ||= { n: 0, safe: 0, careful: 0, danger: 0 }); s.n++; s[RK.analyzeText(text, 'message', { rulesOnly }).level]++; };
for (const x of corpus(dir)) see(x.set, x.half, fill(x.raw));
// Exam papers by other people, never used to write a rule or teach the model:
//   git clone --depth 1 https://github.com/Pranavvvv-09/AI-Based-Phishing-Detection-Tool pranav
//   git clone --depth 1 https://github.com/hafeza-zainab/ScamSpotter spotter
const exam = (f, scam, honest) => { const p = path.join(dir, f); if (fs.existsSync(p)) for (const r of csv(fs.readFileSync(p, 'utf8'))) if (r.text) { const k = scam(r) ? 'exam scams, other authors' : honest(r) ? 'exam honest, other authors' : null; if (k) see(k, 'held', r.text.replace(/\{(\w+)\}/g, '9812345670')); } };
exam('pranav/data/curated/sms_eval_v2.csv', r => r.label === '1', r => r.label === '0');
exam('spotter/eval/holdout_combined.csv', r => r.label === 'scam', r => r.label === 'genuine');
for (const [k, h] of Object.entries(sets)) for (const [half, s] of Object.entries(h)) console.log(`${half.padEnd(5)}${k.padEnd(25)}${String(s.n).padStart(5)}  nothing found ${(100 * s.safe / s.n).toFixed(1)}%  careful ${(100 * s.careful / s.n).toFixed(1)}%  danger ${(100 * s.danger / s.n).toFixed(1)}%`);
if (process.argv.includes('--save')) fs.writeFileSync(app + 'data/accuracy.json', JSON.stringify({ measured: new Date().toISOString().slice(0, 10), held: Object.fromEntries(Object.entries(sets).map(([k, h]) => [k, h.held])) }, null, 1) + '\n');
