// The lock on every page, checked without a browser.
const test = require('node:test'), assert = require('node:assert'), fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..');
const read = p => fs.readFileSync(path.join(root, p), 'utf8');
const files = (d, re) => fs.readdirSync(path.join(root, d), { recursive: true }).map(String).filter(f => re.test(f)).map(f => path.join(d, f));

test('every page carries the current lock', async () => {
  const { PAGES, locked } = await import('../tools/lock.mjs');
  for (const p of PAGES) assert.equal(read(p), locked(read(p)), `${p}: run node shield/tools/lock.mjs`);
  const all = [...fs.readdirSync(root), ...['lab', 'show'].flatMap(d => fs.readdirSync(path.join(root, d)).map(f => d + '/' + f))].filter(f => f.endsWith('.html'));
  assert.deepEqual(all.sort(), [...PAGES].sort());
});
test('no page loads anything from another website', async () => {
  const { PAGES } = await import('../tools/lock.mjs');
  for (const p of PAGES) {
    for (const [tag] of read(p).matchAll(/<(?:script|link|img|iframe|video|audio|source)\b[^>]*>/g)) assert.ok(!/(?:src|href)="(?:https?:)?\/\//.test(tag), `${p}: ${tag}`);
    assert.ok(!/<[^>]+\son[a-z]+="/.test(read(p)), `${p}: inline handler, which the lock blocks`);
  }
  for (const f of files('css', /\.css$/).concat('home.css', 'lab/lab.css', 'show/show.css', 'vendor/fonts/anek.css')) assert.ok(!/url\(["']?(?:https?:)?\/\//.test(read(f)), f);
});
test('no script talks to another website', () => {
  for (const f of files('js', /\.js$/).concat('home.js', 'lab/lab.js', 'show/show.js')) {
    const s = read(f);
    assert.ok(!/(?:fetch|sendBeacon|WebSocket|EventSource|importScripts)\(\s*["'`]https?:/.test(s), f);
    assert.ok(!/\.src\s*=\s*["'`]https?:/.test(s), f);
    assert.ok(!/RTCPeerConnection/.test(s), `${f}: the lock does not cover this kind of connection`);
  }
});
test('everything the offline list names exists', () => {
  const list = read('sw.js').match(/const SHELL = \[([\s\S]*?)\];/)[1].match(/'([^']+)'/g).map(x => x.slice(1, -1));
  for (const f of list) assert.ok(fs.existsSync(path.join(root, f)), f);
  for (const s of read('app.html').matchAll(/<script src="([^"?]+)/g)) assert.ok(list.includes(s[1]), `${s[1]} is missing from sw.js`);
});
