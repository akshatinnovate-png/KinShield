// Makes js/scam-words.js: which words scam messages use, and which are just words. The checker needs both to undo a disguise:
// "Blockd" is "blocked", but "pace" is not "pay". Only messages with an open licence, "dev" half only, and only words many messages share.
//   node shield/tools/words.mjs <data folder> [--save]
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url'; import { RK, corpus, csv } from './corpus.mjs';
const dir = process.argv[2], app = fileURLToPath(new URL('../', import.meta.url)), bad = new Map(), ok = new Map(); let B = 0, O = 0;
const see = (m, t) => { for (const w of new Set(RK.words(t.replace(/<[A-Z_]+>/g, ' ')))) if (/^[a-z]{2,20}$/.test(w)) m.set(w, (m.get(w) || 0) + 1); };
for (const x of corpus(dir)) if (x.half === 'dev' && x.set !== 'real bank alerts') x.scam ? (B++, see(bad, x.raw)) : (O++, see(ok, x.raw));
for (const r of csv(fs.readFileSync(path.join(dir, 'fraudlens/datasets/training/indian_sms_train.csv'), 'utf8'))) +r.label ? (B++, see(bad, r.message)) : (O++, see(ok, r.message));
for (const t of fs.readFileSync(app + 'tools/honest.txt', 'utf8').split('\n')) if (t) { O++; see(ok, t); }
const scam = [], plain = []; for (const w of new Set([...bad.keys(), ...ok.keys()])) { const b = bad.get(w) || 0, o = ok.get(w) || 0; if (b >= 5 && w.length >= 4 && b / B > 1.5 * o / O) scam.push(w); else if (b + o >= 4) plain.push(w); }
console.log(B, 'scams', O, 'honest;', scam.length, 'scam words,', plain.length, 'plain words'); console.log(scam.sort().join(' '));
if (process.argv.includes('--save')) fs.writeFileSync(app + 'js/scam-words.js', `/* Made by tools/words.mjs: single words that many messages share, in alphabetical order. No message can be read back out of it. */\nRK.WORDS = { scam: '${scam.join(' ')}', plain: '${plain.sort().join(' ')}' };\n`);
