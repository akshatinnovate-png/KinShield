// The phone's program and the page's banks, for test_bulletin.py. stdin: { key, texts, day, builds }
const M = require('../../shield/js/mandate-core.js'), B = require('../../shield/js/bulletin-core.js'), K = require('../../shield/js/bulletin-bank.js'), P = require('../../shield/js/print-core.js');
let s = ''; process.stdin.on('data', d => { s += d; }).on('end', async () => {
  const q = JSON.parse(s), m = {}, b = B({ store: { getItem: k => m[k] ?? null, setItem: (k, v) => { m[k] = v; } }, now: () => q.day * 864e5 + 5 }), out = { offers: [], hit: null, builds: [] };
  for (const t of q.texts) { const r = await b.offer(t); out.offers.push(r.why === 'new' ? { new: true, ...(await b.trust(r.key, r.text)) } : r); } out.hit = b.match(P.all(q.message));
  for (const x of q.builds) out.builds.push([K.distinct(x.raw), K.build('abcdefgh', x.no, x.day, x.prints, x.rows)]);
  const banks = K.ceremony(2, 3).map((h, i) => K.bank('ABC'[i], h)); banks.forEach((x, i) => x.meet(P.make(q.message), 'p' + i, 'money')); out.made = await K.publish(banks, 3, q.day); console.log(JSON.stringify(out));
});
