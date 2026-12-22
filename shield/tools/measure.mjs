// How often is the message checker wrong? Scores it on real messages collected by other people.
// Get the data (not copied here, because each has its own licence), then run the script on that folder:
//   git clone --depth 1 https://github.com/reportsmishing/Smishing-Dataset-IMC25 imc      scam texts reported by the public, IMC 2025, CC BY 4.0
//   git clone --depth 1 https://github.com/sarim2000/pennywiseai-tracker bank             real bank alerts in a money app's tests, AGPL 3.0
//   curl -LO https://raw.githubusercontent.com/justmarkham/pycon-2016-tutorial/master/data/sms.tsv   ordinary texts, UCI SMS collection
//   node shield/tools/measure.mjs <folder> [--save]
// Messages are split in two by a hash. The rules were tuned on "dev" only; "held" is the honest score.
import fs from 'node:fs'; import path from 'node:path'; import vm from 'node:vm';
import { createHash } from 'node:crypto'; import { fileURLToPath } from 'node:url';
const dir = process.argv[2], app = fileURLToPath(new URL('../', import.meta.url));
const w = { URL, URLSearchParams, Date }; w.window = w; vm.createContext(w);
for (const f of ['scam-data', 'scam-meaning', 'script-core', 'scam-engine']) vm.runInContext(fs.readFileSync(app + 'js/' + f + '.js', 'utf8'), w);

function csv(text) {
  const rows = []; let row = [], cell = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += c; }
    else if (c === '"') q = true; else if (c === ',') { row.push(cell); cell = ''; }
    else if (c === '\n') { row.push(cell.replace(/\r$/, '')); rows.push(row); row = []; cell = ''; } else cell += c;
  }
  const [head, ...rest] = rows; return rest.map(r => Object.fromEntries(head.map((h, i) => [h, r[i] ?? ''])));
}
// the public data hides links, names and numbers behind tags; put neutral stand-ins back, never ones that give the scam away
const FILL = { URL: 'http://qzt82.in/a7', DATE_TIME: 'today', NAMED_ENTITY: 'Ramesh', PERSON: 'Ramesh', LOCATION: 'Delhi', EMAIL_ADDRESS: 'ramesh2@mail.in' };
const sets = {}, seen = new Set();
function add(set, text) {
  const key = text.toLowerCase().replace(/[^\p{L}]+/gu, '').slice(0, 90); // same template = one message
  if (key.length < 15 || seen.has(key)) return; seen.add(key);
  const half = parseInt(createHash('sha256').update(key).digest('hex').slice(-1), 16) % 2 ? 'dev' : 'held';
  const r = w.RK.analyzeText(text.replace(/<([A-Z_]+)>/g, (_, k) => FILL[k] || '9812345670'));
  const s = ((sets[set] ||= {})[half] ||= { n: 0, safe: 0, careful: 0, danger: 0 }); s.n++; s[r.level]++;
}
const LOCAL = ['Hindi', 'Tamil', 'Telugu', 'Bengali', 'Marathi', 'Gujarati', 'Kannada', 'Malayalam', 'Punjabi'];
for (const r of csv(fs.readFileSync(path.join(dir, 'imc/dataset/final_dataset_output.csv'), 'utf8')))
  if (!['spam', 'wrong number', ''].includes(r.scam_type) && (r.original_network_country === 'IND' || LOCAL.includes(r.language))) add('scams reported in India', r.text);
for (const l of fs.readFileSync(path.join(dir, 'sms.tsv'), 'utf8').split('\n')) if (l.startsWith('ham\t')) add('ordinary texts', l.slice(4));
for (const f of fs.readdirSync(path.join(dir, 'bank'), { recursive: true }).map(String).filter(f => /test.*\.kt$/i.test(f)))
  for (const m of fs.readFileSync(path.join(dir, 'bank', f), 'utf8').matchAll(/"""([\s\S]*?)"""|"((?:[^"\\\n]|\\.){40,})"/g)) {
    const t = (m[1] || m[2]).replace(/\\n/g, '\n').replace(/\\\$/g, '$').replace(/\n\s*\|?/g, '\n').trim();
    if (/\b(?:Rs\.?|INR)\s?\.?\d|A\/c|OTP/.test(t) && t.length >= 40 && t.length <= 600 && !t.includes('${') && /debited|credited|spent|sent|received|due|balance|otp|deducted|paid|txn|mandate|statement/i.test(t)) add('real bank alerts', t);
  }
for (const [k, h] of Object.entries(sets)) for (const [half, s] of Object.entries(h)) console.log(`${half.padEnd(5)}${k.padEnd(25)}${String(s.n).padStart(5)}  nothing found ${(100 * s.safe / s.n).toFixed(1)}%  careful ${(100 * s.careful / s.n).toFixed(1)}%  danger ${(100 * s.danger / s.n).toFixed(1)}%`);
if (process.argv.includes('--save')) fs.writeFileSync(app + 'data/accuracy.json', JSON.stringify({ measured: new Date().toISOString().slice(0, 10), held: Object.fromEntries(Object.entries(sets).map(([k, h]) => [k, h.held])) }, null, 1) + '\n');
