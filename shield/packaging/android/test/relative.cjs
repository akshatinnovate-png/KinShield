// The relative's phone, for guard.py: real keys and real signatures, one JSON question per line, one answer per line.
const M = require('../../../js/mandate-core.js'), rl = require('readline').createInterface({ input: process.stdin });
const base = 'https://akshatinnovate-png.github.io/KinShield/app.html#fm='; let mine, forger, elder;
rl.on('line', async l => {
  const q = JSON.parse(l), t = q.do === 'alarm' || q.do === 'script' ? null : M.extract(decodeURIComponent(q.link)); mine = mine || await M.generateIdentity(); forger = forger || await M.generateIdentity(); let out;
  if (q.do === 'accept') { elder = M.open(t).body; out = base + await M.seal('acc', { name: 'Rohan', alg: mine.alg, pub: mine.pub, n: elder.n, to: elder.pub, at: Date.now() }, mine); }
  else if (q.do === 'alarm') out = base + await require('../../../js/alarm-core.js')({ store: { getItem: () => null, setItem() {} } }).sound(mine, { ids: [], phones: [q.link] });
  else if (q.do === 'script') out = base + await require('../../../js/alarm-core.js')({ store: { getItem: () => null, setItem() {} } }).sound(mine, { scripts: [require('../../../js/print-core.js').make(q.link)] });
  else { const r = await M.readRequest(t, elder.alg, elder.pub); if (!r.ok) out = 'bad request: ' + r.why; else out = { val: r.request.val, yes: base + await M.makeDecision(mine, r.request, r.hash, true), forged: base + await M.makeDecision(forger, r.request, r.hash, true) }; }
  console.log(JSON.stringify(out));
});
