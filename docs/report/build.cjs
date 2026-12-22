// Builds the report PDF and fails if any page overflows. Run: node docs/report/build.cjs (needs Playwright)
const { chromium } = require('playwright'), path = require('path');
(async () => {
  const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 794, height: 1123 } });
  await p.goto('file://' + path.join(__dirname, 'report.html'), { waitUntil: 'networkidle' });
  await p.evaluate(() => document.fonts.ready);
  const room = await p.evaluate(() => [...document.querySelectorAll('.p')].map(s => { const f = s.querySelector('footer'), lim = f ? f.getBoundingClientRect().top : s.getBoundingClientRect().bottom;
    const last = Math.max(...[...s.querySelectorAll('p,li,td,img,svg,figcaption')].map(e => e.getBoundingClientRect().bottom)); return Math.round(lim - last); }));
  console.log('space left on each page (px):', room.join(' '));
  await p.pdf({ path: path.join(__dirname, '..', 'KinShield-YIP-Round1-Report.pdf'), preferCSSPageSize: true, printBackground: true });
  await b.close(); if (room.some(r => r < 0)) process.exit(1);
})();
