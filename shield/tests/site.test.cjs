// Every page we point people to must be in the list of files that gets published. The pretend phone once was not, and its link was dead.
const { test } = require('node:test'), assert = require('node:assert'), fs = require('fs'), path = require('path'), ROOT = path.join(__dirname, '../..');
const yml = fs.readFileSync(path.join(ROOT, '.github/workflows/pages.yml'), 'utf8'), out = new Set(yml.match(/cp -r (.+) \.\.\/_site\//)[1].split(/\s+/)), read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
const live = f => { const p = f.replace(/^[.]?\//, '').split(/[?#]/)[0] || 'index.html', full = path.join(ROOT, 'shield', p); return out.has(p.split('/')[0]) && fs.existsSync(full) && (!fs.statSync(full).isDirectory() || fs.existsSync(path.join(full, 'index.html'))); };
test('links to our website in the documents lead to published pages', () => {
  let n = 0; for (const f of ['README.md', 'docs/DOUBTS.md', 'docs/ABSTRACT.md', 'shield/README.md', 'docs/report/report.html']) for (const m of read(f).matchAll(/akshatinnovate-png\.github\.io\/KinShield\/?([^\s)"'<>`*]*)/g)) { n++; assert.ok(live(m[1]), `${f} links to ${m[1]}`); }
  assert.ok(n > 3, String(n));
});
test('links and files inside the published pages are published too', () => {
  let n = 0; for (const f of ['index.html', 'app.html', 'origin.html', 'guard/index.html', 'record/index.html', 'decoy/index.html', 'bulletin/index.html', 'rival/index.html', 'lab/index.html', 'show/index.html']) if (fs.existsSync(path.join(ROOT, 'shield', f))) for (const m of read('shield/' + f).matchAll(/(?:href|src)="([^"#?][^"]*)"/g)) {
    if (/^(?:[a-z]+:|\/\/|\$)/i.test(m[1]) || m[1].includes('${')) continue; n++; assert.ok(live(path.posix.join(path.posix.dirname(f), m[1])), `${f} points to ${m[1]}`); }
  assert.ok(n > 40, String(n));
});
