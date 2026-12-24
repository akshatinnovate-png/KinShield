// Real pictures through the real photo reader in a real browser. A photo that can't be read must never be called safe.
// Run: node shield/tests/photos.cjs      (needs Playwright with Chromium)
const http = require('http'), fs = require('fs'), path = require('path'), { chromium } = require('playwright');
const ROOT = path.join(__dirname, '..'), TYPE = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.wasm': 'application/wasm', '.svg': 'image/svg+xml', '.json': 'application/json', '.woff2': 'font/woff2' };
const SCAM = ['CONGRATULATIONS! You won the', 'KBC lucky draw. Rs 25,00,000', 'To claim, pay Rs 1500 fee to', 'lucky.draw@ybl today'];
const HOME = ['Dear parents, the school will', 'remain closed on Friday due', 'to heavy rain. Classes will', 'start again on Monday.'];
// [what it is, lines, blur, grain, allowed verdicts, what a ₹1,500 payment to lucky.draw@ybl should then need]
const PHOTOS = [
  ['clear scam', SCAM, 0, 0, ['danger'], 'family'], ['grainy scam', SCAM, 2, 20, ['danger'], 'family'],
  ['scam, UPI ID smudged', SCAM, 3.5, 40, ['danger', 'careful'], null], ['scam nobody can read', SCAM, 6, 60, ['careful'], 'ask'],
  ['clear school notice', HOME, 0, 0, ['safe'], 'pay'], ['grainy school notice', HOME, 2, 25, ['safe'], 'pay'],
  ['clear short note', ['Pay 500 to', 'raju@okaxis'], 0, 0, ['safe'], 'pay'], ['no words at all', [], 0, 100, ['careful'], 'ask'],
];
(async () => {
  const srv = http.createServer((q, r) => { const f = path.join(ROOT, path.normalize(decodeURIComponent(q.url.split('?')[0]))); fs.readFile(f, (e, d) => { r.writeHead(e ? 404 : 200, { 'content-type': TYPE[path.extname(f)] || 'application/octet-stream' }); r.end(d); }); });
  await new Promise(ok => srv.listen(0, '127.0.0.1', ok));
  const b = await chromium.launch(), todo = [...PHOTOS]; let bad = 0;
  await Promise.all([0, 1, 2].map(async () => {
    const p = await (await b.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' })).newPage();
    p.on('pageerror', e => { bad++; console.log('ERROR ', e.message); });
    await p.goto(`http://127.0.0.1:${srv.address().port}/app.html?noboot#scan`); await p.waitForTimeout(500);
    for (let j; j = todo.shift();) {
      const [name, lines, blur, grain, ok, pay] = j;
      const r = await p.evaluate(async ([lines, blur, grain]) => {
        localStorage.removeItem('ks.heard'); await document.fonts.ready;
        const c = document.createElement('canvas'); c.width = 1000; c.height = 760; const x = c.getContext('2d');
        x.fillStyle = '#d9d4c6'; x.fillRect(0, 0, 1000, 760); x.filter = blur ? `blur(${blur}px)` : 'none'; x.fillStyle = '#33343a'; x.font = '44px Arial, sans-serif';
        lines.forEach((l, i) => x.fillText(l, 70, 150 + i * 85));
        let s = 7; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647, d = x.getImageData(0, 0, 1000, 760);
        for (let i = 0; i < d.data.length; i += 4) { const n = (rnd() - .5) * 2 * grain; d.data[i] += n; d.data[i + 1] += n; d.data[i + 2] += n; }
        x.putImageData(d, 0, 0); await RKApp.runScan(c);
        return { level: RKApp.last().level, title: RKApp.last().title || '', pay: RK.Heard.check('lucky.draw@ybl', 1500, []).act };
      }, [lines, blur, grain]);
      const good = ok.includes(r.level) && (pay ? r.pay === pay : r.pay !== 'pay'); bad += !good;
      console.log(good ? 'ok    ' : 'WRONG ', name, '->', r.level, r.title, '| then a new payee:', r.pay);
    }
  }));
  await b.close(); srv.close(); process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
