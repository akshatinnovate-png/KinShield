// The Android app, checked without a phone: what it may do, and that the web side asks for nothing it doesn't offer.
const test = require('node:test'), assert = require('node:assert'), fs = require('fs'), path = require('path');
const A = path.join(__dirname, '../packaging/android'), M = require('../js/mandate-core.js');
const manifest = fs.readFileSync(path.join(A, 'AndroidManifest.xml'), 'utf8'), java = fs.readFileSync(path.join(A, 'src/in/kinshield/app/MainActivity.java'), 'utf8');
test('the Android app cannot reach the internet', () => { assert.ok(!/<uses-permission[^>]*(?:INTERNET|READ_SMS|READ_CONTACTS|READ_CALL_LOG|QUERY_ALL_PACKAGES|BIND_ACCESSIBILITY)/.test(manifest)); assert.match(manifest, /allowBackup="false"/); });
test('the list of remote-control apps is the same in both places', () => {
  const inManifest = [...manifest.matchAll(/<package android:name="([^"]+)"/g)].map(m => m[1]).sort(), inJava = [...java.match(/REMOTE = \{([\s\S]*?)\}/)[1].matchAll(/"([^"]+)"/g)].map(m => m[1]).sort();
  assert.deepEqual(inJava, inManifest); assert.ok(inJava.length > 8);
});
test('it opens payment links but never hands one back to itself', () => { assert.match(manifest, /android:scheme="upi" android:host="pay"/); assert.match(java, /EXTRA_EXCLUDE_COMPONENTS/); assert.match(java, /"upi"\.equals\(u\.getScheme\(\)\)\) \{ payWith/); });
test('everything the web side calls exists in the app', () => {
  const offered = new Set([...java.matchAll(/@JavascriptInterface public \w+ (\w+)\(/g)].map(m => m[1]));
  for (const f of ['app.js', 'mandate.js']) for (const [, n] of fs.readFileSync(path.join(__dirname, '../js', f), 'utf8').matchAll(/\b(?:NATIVE|ANDROID|RakshakNative)\.(\w+)\(/g)) assert.ok(offered.has(n), `${f}: ${n}`);
});
test('someone else controlling the screen always holds the payment, whatever the rules say', () => {
  const rules = { perPayment: 0, newPayee: 99999, onCall: false, lookalike: false, danger: false };
  const r = M.evaluate({ pa: 'shop@okaxis', am: 10 }, { rules, known: [{ pa: 'shop@okaxis', at: 0 }], remote: 'AnyDesk' }); assert.ok(r.hold); assert.deepEqual(r.reasons, [{ k: 'remote', v: 'AnyDesk' }]);
});
test('Guard is only in the Guard build, and that build still cannot reach the internet', () => {
  const g = require('child_process').execFileSync('python3', [path.join(A, 'guard.py')], { encoding: 'utf8' }), svc = fs.readFileSync(path.join(A, 'src/in/kinshield/app/Guard.java'), 'utf8');
  assert.ok(!/BIND_NOTIFICATION|PACKAGE_USAGE|SYSTEM_ALERT/.test(manifest)); assert.match(g, /BIND_NOTIFICATION_LISTENER_SERVICE/); assert.ok(!/<uses-permission[^>]*(?:INTERNET|READ_SMS|RECEIVE_SMS|READ_CONTACTS|READ_CALL_LOG|ACCESSIBILITY)/.test(g)); assert.ok(!g.includes('<!--guard'));
  for (const b of g.match(/<package android:name="[^"]+"/g).map(x => x.split('"')[1])) assert.ok(svc.includes(`"${b}"`) || java.includes(`"${b}"`), b);
});
test('Guard never writes a message to Android\'s log', () => { const svc = fs.readFileSync(path.join(A, 'src/in/kinshield/app/Guard.java'), 'utf8'); for (const l of svc.match(/Log\.\w\(.*/g)) assert.ok(!/text|title|who|json/.test(l), l); });
