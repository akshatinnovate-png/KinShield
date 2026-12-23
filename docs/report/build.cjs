// Builds the report PDF, the demo sheet and docs/ABSTRACT.md, and fails if a page overflows or a number is missing.
//   node docs/report/build.cjs        (needs Playwright)
// {{names}} in report.html are filled from our own result files, so the submission can't say something the code no longer does.
const { chromium } = require('playwright'), path = require('path'), fs = require('fs');
const root = path.join(__dirname, '../..'), json = f => JSON.parse(fs.readFileSync(path.join(root, f), 'utf8'));
const acc = json('shield/data/accuracy.json').held, scam = acc['scams reported in India'], bank = acc['real bank alerts'], dojo = json('shield/lab/agentdojo.json'), sum = k => dojo.reduce((a, x) => a + x[k], 0);
const pc = (a, b) => (100 * a / b).toFixed(1), facts = json('docs/report/facts.json');
const V = {
  scamN: scam.n, scamDanger: pc(scam.danger, scam.n), scamCareful: pc(scam.careful, scam.n), scamMissed: pc(scam.safe, scam.n), missOneIn: Math.round(scam.n / scam.safe),
  bankN: bank.n, bankWarned: pc(bank.n - bank.safe, bank.n),
  dojoStopped: sum('attacks_stopped'), dojoAttacks: sum('attacks'), dojoQuiet: sum('tasks_with_no_extra_step'), dojoTasks: sum('tasks'),
  tests: Object.values(facts.tests).reduce((a, b) => a + b, 0), ...facts.text,
};
(async () => {
  const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 794, height: 1123 } }), tmp = path.join(__dirname, '.filled.html');
  fs.writeFileSync(tmp, fs.readFileSync(path.join(__dirname, 'report.html'), 'utf8').replace(/\{\{(\w+)\}\}/g, (_, k) => { if (!(k in V)) throw Error('no value for ' + k); return V[k]; }));
  try {
    await p.goto('file://' + tmp, { waitUntil: 'networkidle' }); await p.evaluate(() => document.fonts.ready);
    const room = await p.evaluate(() => [...document.querySelectorAll('.p')].map(s => { const f = s.querySelector('footer'), lim = f ? f.getBoundingClientRect().top : s.getBoundingClientRect().bottom;
      const last = Math.max(...[...s.querySelectorAll('p,li,td,img,svg,figcaption')].map(e => e.getBoundingClientRect().bottom)); return Math.round(lim - last); }));
    console.log('space left on each page (px):', room.join(' '));
    const said = await p.evaluate(() => [...document.querySelectorAll('#c .bot>p')].map(e => e.textContent.trim())), words = said.join(' ').split(/\s+/).length;
    await p.pdf({ path: path.join(root, 'docs/KinShield-YIP-Round1-Report.pdf'), preferCSSPageSize: true, printBackground: true });
    fs.writeFileSync(path.join(root, 'docs/ABSTRACT.md'), `# KinShield: abstract\n\n<!-- Made by docs/report/build.cjs from the report's first page. Edit report.html, not this file. -->\n\n**Team GoingAgain**, Gulmohur High School · Class IX, Junior Division · Theme 6: Cyber Fraud Defense & Safe Digital Payments\n\n${said.join('\n\n')}\n\n---\n\n${words} words. Full report: [KinShield-YIP-Round1-Report.pdf](KinShield-YIP-Round1-Report.pdf)\n`);
    await p.goto('file://' + path.join(__dirname, 'demo-sheet.html'), { waitUntil: 'networkidle' }); await p.evaluate(() => document.fonts.ready);
    const spare = await p.evaluate(() => Math.round(document.querySelector('footer').getBoundingClientRect().top - Math.max(...[...document.querySelectorAll('p,li,td')].map(e => e.getBoundingClientRect().bottom))));
    await p.pdf({ path: path.join(root, 'docs/KinShield-Demo-Sheet.pdf'), preferCSSPageSize: true, printBackground: true });
    console.log('demo sheet, space left (px):', spare); if (spare < 8) process.exitCode = 1;
    console.log('abstract:', words, 'words'); if (room.length !== 10 || room.some(r => r < 8)) process.exitCode = 1;
  } finally { fs.unlinkSync(tmp); await b.close(); }
})();
