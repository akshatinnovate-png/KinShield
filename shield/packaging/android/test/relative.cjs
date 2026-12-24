// The relative's phone, for guard.py: real keys and real signatures, one JSON question per line, one answer per line.
const M = require('../../../js/mandate-core.js'), rl = require('readline').createInterface({ input: process.stdin });
const base = 'https://akshatinnovate-png.github.io/KinShield/app.html#fm='; let mine, forger, elder, banks, no = 0;
rl.on('line', async l => {
  const q = JSON.parse(l), t = ['alarm', 'script', 'bulletin'].includes(q.do) ? null : M.extract(decodeURIComponent(q.link)); mine = mine || await M.generateIdentity(); forger = forger || await M.generateIdentity(); let out;
  if (q.do === 'accept') { elder = M.open(t).body; out = base + await M.seal('acc', { name: 'Rohan', alg: mine.alg, pub: mine.pub, n: elder.n, to: elder.pub, at: Date.now() }, mine); }
  else if (q.do === 'alarm') out = base + await require('../../../js/alarm-core.js')({ store: { getItem: () => null, setItem() {} } }).sound(mine, { ids: [], phones: [q.link] });
  else if (q.do === 'script') out = base + await require('../../../js/alarm-core.js')({ store: { getItem: () => null, setItem() {} } }).sound(mine, { scripts: [require('../../../js/print-core.js').make(q.link)] });
  else if (q.do === 'bulletin') { // three banks, and as a link the bulletin they sign. With a message: each bank has a customer who got it
    const B = require('../../../js/bulletin-core.js'), K = require('../../../js/bulletin-bank.js'); banks = banks || K.ceremony(2, 3).map((s, i) => K.bank('ABC'[i], s)); if (q.link) banks.forEach((b, i) => b.meet(require('../../../js/print-core.js').make(q.link), 'p' + i, 'money'));
    const r = await K.publish(banks, ++no, Math.floor(Date.now() / 864e5)); out = B.link(r.key, r.top, base.split('#')[0]);
  }
  else { const r = await M.readRequest(t, elder.alg, elder.pub); if (!r.ok) out = 'bad request: ' + r.why; else out = { val: r.request.val, yes: base + await M.makeDecision(mine, r.request, r.hash, true), forged: base + await M.makeDecision(forger, r.request, r.hash, true) }; }
  console.log(JSON.stringify(out));
});
