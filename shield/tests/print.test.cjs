// Same script, new number. The print has to survive a change of details, stay off honest messages, and give away no words.
const { test, before } = require('node:test'), assert = require('node:assert'), P = require('../js/print-core.js'), M = require('../js/mandate-core.js'), Alarm = require('../js/alarm-core.js'), G = require('../js/guard-core.js'), brainOf = require('../js/guard-brain.js'), Record = require('../js/record-core.js'), link = require('../js/link-core.js');
const DAY = 864e5, T0 = 1.8e12, mem = () => { const m = {}; return { m, getItem: k => m[k] ?? null, setItem: (k, v) => { m[k] = v; }, removeItem: k => { delete m[k]; } }; };
const CBI = 'This is Inspector Sharma from CBI Mumbai. A parcel in your name with 5 passports was seized. You are under digital arrest. Pay 49,000 to rbi.verify@ybl for verification and do not tell your family.';
const AGAIN = 'Hello mam, this is Inspector Verma from CBI Delhi. A parcel in your name with 12 passports has been seized. U are under d1gital arrest!! Pay Rs 85000 to safe.hold@okaxis for verification, dont tell your family http://cbi-in.xyz';
const HINDI = 'आपका बिजली कनेक्शन आज रात 9:30 बजे काट दिया जाएगा क्योंकि पिछले महीने का बिल अपडेट नहीं हुआ। तुरंत अधिकारी से 98123 45670 पर संपर्क करें।', HINDI2 = 'प्रिय ग्राहक, आपका बिजली कनेक्शन आज रात 10 बजे काट दिया जाएगा क्योंकि पिछले महीने का बिल अपडेट नहीं हुआ है। तुरंत अधिकारी से 90000 22222 पर संपर्क करें';
const HONEST = ['Your electricity bill of Rs 1,240 is due on 5 January. Pay at the office or on the board’s own app before the due date.', 'Parcel from Myntra is out for delivery today between 2 and 5 pm. Keep the amount ready if you chose cash on delivery.', 'Mummy the inspector came to school for the annual visit and we had to pay for the passport photos, telling papa also', 'Rs 5,000 debited from A/c XX1234 on 12-01 to SHARMA STORES. Not you? Call the number on the back of your card.', 'आज रात 9 बजे सब लोग घर पर मिलेंगे, खाना मैं बना दूँगी और मिठाई पापा लेकर आएँगे', 'Ma’am the class test on digital logic is moved to Friday, please tell your group and bring the record book'];

test('the same script is recognised after every detail in it has changed', () => {
  assert.ok(P.same(P.make(CBI), P.make(AGAIN)), String(P.like(P.make(CBI), P.make(AGAIN)))); assert.ok(P.same(P.make(HINDI), P.make(HINDI2))); assert.equal(P.like(P.make(CBI), P.make(CBI.replace('49,000', '71,500').replace('rbi.verify@ybl', 'x.y@ibl'))), 1, 'amounts and accounts are not part of a script');
  assert.ok(P.same(P.make(CBI), P.make(CBI.replace(/a/g, 'а').replace(/o/g, 'о'))), 'letters borrowed from Russian'); assert.ok(P.same(P.make(CBI), P.make(CBI.split('').join('\u200b')))); assert.ok(P.same(P.make(CBI), P.make(CBI.toUpperCase())));
});
test('honest messages about the same things are not the script', () => { for (const h of HONEST) for (const s of [CBI, HINDI]) assert.ok(!P.same(P.make(h), P.make(s)), h); assert.ok(!P.same(P.make(CBI), P.make(HINDI))); });
test('hiding the script inside harmless text does not hide it', () => {
  const pad = HONEST.concat(HONEST).join(' '), long = pad + ' ' + AGAIN + ' ' + pad; assert.ok(!P.same(P.make(CBI), P.make(long)), 'as one piece it is lost'); assert.ok(P.all(long).some(p => P.same(P.make(CBI), p)), 'in stretches it is not');
  assert.ok(!P.all(pad + ' ' + pad).some(p => P.same(P.make(CBI), p) || P.same(P.make(HINDI), p))); assert.deepEqual(P.all('Send money now'), []); assert.ok(P.all('word '.repeat(5000)).length <= 200);
});
test('nothing readable is in a print, and it is the same on every phone', () => {
  const p = P.make(CBI); assert.match(p, /^[\w-]{128}$/); assert.equal(p, '8g8Z3jsJhXN74mFp8LcOMcL0mpCjYKpHOGVxBaSbwH6sbdbhsU3gO3SnouvRKNy9QckenLrEzRsMQKXznnh4HcG8rSKi9tRhuqa8dKaR0HvZNU9ALH02HvDSPCDhQSsa'); // two versions of the app must agree, so this may only change on purpose
  assert.equal(P.make('Send money now'), null); assert.equal(P.make('Send 5000 to a.b@ybl http://x.xyz/a 98123 45670'), null, 'too short to be anyone’s script'); for (const x of [null, undefined, '', 7, {}, '😀'.repeat(500)]) assert.equal(P.make(x), null);
  for (const x of [null, '', 'a'.repeat(127), 'a'.repeat(129), '<'.repeat(128), {}, [p]]) { assert.equal(P.is(x), false); assert.equal(P.like(x, p), 0); }
});
test('a hostile message cannot make the phone slow', () => { for (const s of ['a-'.repeat(1e5), 'a@'.repeat(1e5), 'x.'.repeat(1e5), 'a.com/'.repeat(4e4), 'www.'.repeat(4e4), Array.from({ length: 5e4 }, (_, i) => 'word' + String.fromCharCode(97 + i % 26, 97 + (i >> 5) % 26)).join(' ')]) { const t = Date.now(); P.make(s); P.all(s); assert.ok(Date.now() - t < 800, s.slice(0, 12) + (Date.now() - t)); } });

/* ---------- across the family ---------- */
const ids = {}, PHONE = { asha: '919812300001', rohan: '919812300002', meera: '919812300003', thief: '919812300009' }; before(async () => { for (const n of Object.keys(PHONE)) ids[n] = await M.generateIdentity(); });
const as = n => ({ name: n, phone: PHONE[n], alg: ids[n].alg, pub: ids[n].pub }), OLD = '+91 98123 45670', NEW = '+91 90000 11111';
function phone(n, people) {
  const p = { t: T0, store: mem() }, now = () => p.t; p.a = Alarm({ store: p.store, now }); p.B = brainOf({ G, M, P, analyze: t => (/d.gital arrest|बिजली/.test(t) && !p.blind ? { level: 'danger', tactics: [{ id: 'authority' }] } : { level: 'safe', tactics: [] }), heard: null, alarm: p.a, store: p.store, now, sign: async () => ids[n], family: () => ({ me: n, checker: people[0], people, phones: [PHONE[n]] }) });
  let k = 0; p.msg = (who, t, uri) => p.B.event({ k: 'msg', key: who, app: 'WhatsApp', title: who, uri, texts: [{ t, at: p.t, n: ++k }] }); p.ring = who => p.B.event({ k: 'call', key: 'c' + who, app: 'WhatsApp', title: who, from: p.t }); return p;
}
async function hit() { const asha = phone('asha', [as('rohan')]); await asha.msg(OLD, CBI); const scripts = asha.B.prints().map(x => x.p); return { asha, scripts, token: await asha.a.sound(ids.asha, { phones: [OLD], scripts, own: [] }) }; }
test('a scammer changes number and account, and the next phone still knows them', async () => {
  const { token, asha } = await hit(), rohan = phone('rohan', [as('asha')]), alone = phone('meera', [as('asha')]); rohan.blind = alone.blind = true; assert.ok(token.length < 800, 'fits in a notification: ' + token.length);
  await rohan.msg('Asha', 'KinShield warning ' + token, 'content://com.android.contacts/1'); assert.equal(rohan.B.opened('PayApp').act, 'quiet'); rohan.t += 6 * DAY; alone.t = rohan.t;
  await rohan.msg(NEW, AGAIN); await alone.msg(NEW, AGAIN); assert.equal(alone.B.opened('PayApp').act, 'quiet', 'without the warning this phone saw nothing');
  const v = rohan.B.opened('PayApp'); assert.equal(v.act, 'ask'); assert.equal(v.reasons[0].why, 'family_script'); assert.ok(rohan.B.log().some(l => l.k === 'script' && l.who === NEW && l.by === 'asha'));
  await rohan.ring(NEW); const c = rohan.B.look('PayApp'); assert.equal(c.act, 'stop', 'now the new number itself is known'); assert.equal(c.reasons.find(r => r.warned).warned.via, 1); assert.equal(rohan.B.ring({ title: NEW, app: 'Phone' }).act, 'ring');
  for (const s of [asha.store, rohan.store]) assert.ok(!/inspector|passport|seized|arrest/i.test(JSON.stringify(s.m)), 'the words are nowhere in storage'); assert.ok(!/inspector|passport/i.test(Buffer.from(token.split('.')[1], 'base64url').toString()));
});
test('the warning arrives after the scammer has already written, or in the middle of the call', async () => { const { token } = await hit(), r = phone('rohan', [as('asha')]); r.blind = true; await r.msg(NEW, AGAIN); assert.equal(r.B.look('PayApp').act, 'quiet'); await r.ring(NEW); await r.msg('Asha', token); const v = r.B.look('PayApp'); assert.equal(v.act, 'stop'); assert.equal(v.reasons.find(x => x.warned).warned.by, 'asha'); });
test('a padded message is known too, even when the warning comes second', async () => { const { token } = await hit(), pad = HONEST.slice(0, 5).join(' '); for (const late of [false, true]) { const r = phone('rohan', [as('asha')]); r.blind = true; if (!late) await r.msg('Asha', token); await r.msg(NEW, pad + ' ' + AGAIN + ' ' + pad); if (late) await r.msg('Asha', token); assert.ok(r.a.phone(NEW), String(late)); } });
test('someone who passes the message on is not the scammer', async () => {
  const { token } = await hit(), r = phone('rohan', [as('asha'), as('meera')]); r.blind = true; await r.msg('Asha', token);
  await r.msg('Neighbour', 'Look what I got: ' + CBI, 'content://com.android.contacts/2'); await r.msg('+91 98123 00003', 'Careful, I got this: ' + CBI); assert.equal(r.B.opened('PayApp').act, 'quiet'); assert.equal(r.a.phone('+91 98123 00003'), null, 'a paired relative without a saved name');
});
test('only family can teach a phone a script, and only a well-made one', async () => {
  const { scripts } = await hit(), r = phone('rohan', [as('asha')]), t = await phone('thief', [as('asha')]).a.sound(ids.thief, { scripts }); await r.msg('+91 90000 77777', t); assert.equal(r.a.script(scripts[0]), null);
  for (const sc of [['x'], [7], 'a'.repeat(128), Array(4).fill(scripts[0]), [scripts[0] + 'a'], [[scripts[0]]], { 0: scripts[0] }]) assert.equal((await r.a.accept(await M.seal('alm', { pa: [], ph: ['9812345670'], sc, hop: 0, first: T0 }, ids.asha), [as('asha')])).why, 'format', JSON.stringify(sc).slice(0, 30));
  assert.equal((await r.a.accept(await M.seal('alm', { pa: [], ph: [], sc: scripts, hop: 0, first: T0 }, ids.asha), [as('asha')])).ok, true); assert.ok(r.a.script(scripts[0]));
});
test('taken back, or thirty days old, it stops counting together with the numbers it taught', async () => {
  const { scripts, token, asha } = await hit(), P2 = P.make(AGAIN), make = async () => { const r = phone('rohan', [as('asha')]); await r.msg('Asha', token); await r.msg(NEW, AGAIN); assert.ok(r.a.script(P2) && r.a.phone(NEW)); return r; };
  const old = await make(); old.t += 31 * DAY; assert.equal(old.a.script(P2), null); assert.equal(old.a.phone(NEW), null);
  const r = await make(), off = await asha.a.calm(ids.asha, asha.a.list().find(a => a.k === 'sc')); await r.msg('Asha', off); assert.ok(r.a.script(P2), 'a day passes before anything gets weaker'); r.t += DAY + 1; assert.equal(r.a.script(P2), null); assert.equal(r.a.phone(NEW), null); assert.ok(r.a.phone(OLD), 'the first number was not taken back'); assert.equal(scripts.length, 1);
});
test('a gang with a hundred numbers cannot push the warnings out', async () => { const { token } = await hit(), r = phone('rohan', [as('asha')]); await r.msg('Asha', token); for (let i = 0; i < 100; i++) await r.msg('+91 90000 ' + String(20000 + i), AGAIN); assert.ok(r.a.script(P.make(CBI))); assert.ok(r.a.phone(OLD)); assert.ok(r.a.list().length < 30); });

/* ---------- one gang, many complaints ---------- */
async function record(n, who, text, id, extra = {}) { const p = phone(n, [as('rohan')]), R = Record({ store: mem(), now: () => p.t }); if (text) await p.msg(who, text); else await p.ring(who); await R.gather(JSON.parse(p.store.m['ks.guard']), null); if (id) await R.add('fact', { f: 'ids', v: [id] }); return Record.verify({ ...await R.file(ids[n], n), ...extra }); }
test('three victims who share nothing but the script are one case, and a fourth is not', async () => {
  const a = await record('asha', OLD, CBI, 'rbi.verify@ybl'), b = await record('meera', NEW, AGAIN, 'safe.hold@okaxis'), c = await record('thief', '+91 90000 33333', HINDI, 'SAFE.hold@okaxis'), d = await record('rohan', '+91 90000 44444', null, 'milk@okaxis'), bad = await record('rohan', OLD, CBI, 'rbi.verify@ybl', { name: 7 });
  assert.equal(bad.ok, false); const x = link([a, d, b, bad, c]); assert.deepEqual(x.groups, [[0, 2, 4], [1]]); assert.deepEqual(x.links.map(l => [l.a, l.b, l.by.map(b => b.k).join()]), [[0, 2, 'script'], [2, 4, 'upi']]); assert.ok(x.links[0].by[0].v >= 32);
  assert.ok(!/inspector|passport/i.test(JSON.stringify(a)));
});
