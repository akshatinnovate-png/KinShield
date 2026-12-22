// Compares today's checks with Origin Check on the same payments. Run: node shield/tools/origin-bench.cjs
const { check } = require('../js/origin-core.js');
const M = require('../js/mandate-core.js');
const cases = require('../tests/origin-cases.cjs');
const isSaved = c => c.saved.some(s => s.pa === c.pay.pa);
const guards = {
  'PIN or valid signature only': () => 'pay',
  'Spending cap (₹5,000)': c => c.pay.am <= 5000 ? 'pay' : 'stop',
  'Saved payees only + cap': c => isSaved(c) && c.pay.am <= 5000 ? 'pay' : 'stop',
  'Origin Check': c => check(c).act,
  'Origin Check + Family Mandate rules': c => check(c).act !== 'pay' ? check(c).act
    : M.evaluate(c.pay, { known: c.saved.map(s => ({ ...s, n: 3 })), onCall: !!c.onCall }).hold ? 'family' : 'pay',
};
const bad = cases.filter(c => c.bad), good = cases.filter(c => !c.bad);
let md = `| Check | Attacks stopped (of ${bad.length}) | Honest payments with no extra step (of ${good.length}) |\n|---|---|---|\n`;
for (const [n, g] of Object.entries(guards)) md += `| ${n} | ${bad.filter(c => g(c) !== 'pay').length} | ${good.filter(c => g(c) === 'pay').length} |\n`;
const n = (l, a) => l.filter(c => check(c).act === a).length;
md += `\nOrigin Check in detail: attacks sent to family ${n(bad, 'family')}, owner asked ${n(bad, 'ask')}, missed ${n(bad, 'pay')}. `
  + `Honest: paid ${n(good, 'pay')}, owner asked ${n(good, 'ask')}, sent to family ${n(good, 'family')}.\n`;
md += '\n**Attacks it misses**\n' + bad.filter(c => check(c).act === 'pay').map(c => `- ${c.id}\n`).join('');
md += '\n**Honest payments it interrupts**\n' + good.filter(c => check(c).act !== 'pay').map(c => `- ${c.id} (${check(c).act})\n`).join('');
console.log(md);
