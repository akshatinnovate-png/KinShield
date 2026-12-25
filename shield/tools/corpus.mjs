// Reads the public messages for measure.mjs and train.mjs, and splits them in two the same way for both.
import fs from 'node:fs'; import path from 'node:path'; import vm from 'node:vm';
import { createHash } from 'node:crypto'; import { fileURLToPath } from 'node:url';
const app = fileURLToPath(new URL('../', import.meta.url)), w = { URL, URLSearchParams, Date, atob }; w.window = w; vm.createContext(w);
for (const f of ['scam-data', 'scam-meaning', 'scam-words', 'scam-disguise', 'script-core', 'scam-learned', 'scam-model', 'scam-engine']) if (fs.existsSync(app + `js/${f}.js`)) vm.runInContext(fs.readFileSync(app + `js/${f}.js`, 'utf8'), w);
export const RK = w.RK;

export function csv(text) {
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
export const fill = t => t.replace(/<([A-Z_]+)>/g, (_, k) => FILL[k] || '9812345670');

export function corpus(dir) {
  const out = [], seen = new Set();
  const add = (set, scam, raw) => {
    const key = raw.toLowerCase().replace(/[^\p{L}]+/gu, '').slice(0, 90); // same template = one message
    if (key.length < 15 || seen.has(key)) return; seen.add(key);
    out.push({ set, scam, raw, half: parseInt(createHash('sha256').update(key).digest('hex').slice(-1), 16) % 2 ? 'dev' : 'held' });
  };
  const LOCAL = ['Hindi', 'Tamil', 'Telugu', 'Bengali', 'Marathi', 'Gujarati', 'Kannada', 'Malayalam', 'Punjabi'];
  for (const r of csv(fs.readFileSync(path.join(dir, 'imc/dataset/final_dataset_output.csv'), 'utf8')))
    if (!['spam', 'wrong number', ''].includes(r.scam_type) && (r.original_network_country === 'IND' || LOCAL.includes(r.language))) add('scams reported in India', true, r.text);
  for (const l of fs.readFileSync(path.join(dir, 'sms.tsv'), 'utf8').split('\n')) if (l.startsWith('ham\t')) add('ordinary texts', false, l.slice(4));
  for (const f of fs.readdirSync(path.join(dir, 'bank'), { recursive: true }).map(String).filter(f => /test.*\.kt$/i.test(f)))
    for (const m of fs.readFileSync(path.join(dir, 'bank', f), 'utf8').matchAll(/"""([\s\S]*?)"""|"((?:[^"\\\n]|\\.){40,})"/g)) {
      const t = (m[1] || m[2]).replace(/\\n/g, '\n').replace(/\\\$/g, '$').replace(/\n\s*\|?/g, '\n').trim();
      if (/\b(?:Rs\.?|INR)\s?\.?\d|A\/c|OTP/.test(t) && t.length >= 40 && t.length <= 600 && !t.includes('${') && /debited|credited|spent|sent|received|due|balance|otp|deducted|paid|txn|mandate|statement/i.test(t)) add('real bank alerts', false, t);
    }
  return out;
}
