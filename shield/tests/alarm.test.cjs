// The family alarm: real keys and real signatures. Most of these are ways someone would try to turn it against the family.
const { test, before } = require('node:test'), assert = require('node:assert');
const M = require('../js/mandate-core.js'), Alarm = require('../js/alarm-core.js'), G = require('../js/guard-core.js'), O = require('../js/origin-core.js'), Heard = require('../js/heard.js');
const brainOf = require('../js/guard-brain.js');
const DAY = 864e5, PA = 'rbi.verify@ybl', PH = '9812345670', T0 = 1.8e12;
const mem = () => { const m = {}; return { getItem: k => m[k] ?? null, setItem: (k, v) => { m[k] = v; }, removeItem: k => { delete m[k]; } }; };
let ids; before(async () => { ids = {}; for (const n of ['asha', 'rohan', 'meera', 'dev', 'thief']) ids[n] = await M.generateIdentity(); });
const PHONE = { asha: '919800000001', rohan: '919800000002', meera: '919800000003', dev: '919800000004', thief: '919800000009' };
const as = n => ({ name: n, phone: PHONE[n], alg: ids[n].alg, pub: ids[n].pub });
function phone(n) { const p = { n, t: T0, store: mem() }; p.a = Alarm({ store: p.store, now: () => p.t }); return p; }
const warn = (p, x = { ids: [PA], phones: [PH] }, pass) => p.a.sound(ids[p.n], x, pass);

test('one warning, and the next phone knows the number and the UPI ID however they are written', async () => {
  const asha = phone('asha'), rohan = phone('rohan'), r = await rohan.a.accept(await warn(asha), [as('asha')]);
  assert.ok(r.ok); assert.equal(r.n, 2); assert.equal(rohan.a.payee('RBI.Verify@YBL').by, 'asha'); assert.equal(rohan.a.phone('+91 98123 45670').by, 'asha');
  for (const t of ['pay rbi.verify@ybl now', 'call 98123-45670', '0 9812345670', '९८१२३४५६७०', '+91 98123 45670 pe call karo', 'wa.me/919812345670']) assert.ok(rohan.a.inText(t), t);
  for (const t of ['98123456701', '198123456700', 'verify@ybl', 'rbi.verify@ybl.example.com is a site', 'hello', '']) assert.equal(rohan.a.inText(t), null, t);
  assert.ok(rohan.a.payee(PH + '@paytm'), 'a UPI ID made from their phone number'); assert.equal(rohan.a.payee('shop@okaxis'), null); assert.equal(rohan.a.phone('Maa'), null);
});
test('the warning carries the scammer and nothing about the victim', async () => {
  const b = M.open(await warn(phone('asha'), { ids: [PA], phones: [PH, PHONE.asha], own: [PHONE.asha] })).body;
  assert.deepEqual(Object.keys(b).sort(), ['first', 'hop', 'pa', 'ph', 't', 'v']); assert.deepEqual(b.ph, [PH]);
});
test('a warning from anyone who is not paired, or changed on the way, does nothing', async () => {
  const rohan = phone('rohan'), good = await warn(phone('asha')), [t, p, s] = good.split('.');
  assert.equal((await rohan.a.accept(await warn(phone('thief')), [as('asha')])).why, 'stranger');
  const other = M.b64u(Buffer.from(JSON.stringify({ ...M.open(good).body, pa: ['milk@okaxis'] })));
  assert.equal((await rohan.a.accept([t, other, s].join('.'), [as('asha')])).why, 'stranger'); assert.equal((await rohan.a.accept(good, [])).why, 'stranger');
  for (const x of ['', 'alm.x.y', p, null, good.replace(/^alm/, 'dec')]) assert.equal((await rohan.a.accept(x, [as('asha')])).ok, false); assert.equal(rohan.a.list().length, 0);
});
test('no paired phone can cut the family off from each other: their own numbers are never accepted', async () => {
  const rohan = phone('rohan'), people = [as('asha'), as('meera')], t = await M.seal('alm', { pa: [], ph: [tail(PHONE.meera), tail(PHONE.rohan), PH], hop: 0, first: T0 }, ids.asha);
  function tail(p) { return p.slice(-10); }
  assert.ok((await rohan.a.accept(t, people, [PHONE.rohan])).ok); assert.equal(rohan.a.phone('+' + PHONE.meera), null); assert.equal(rohan.a.phone('+' + PHONE.rohan), null); assert.ok(rohan.a.phone(PH));
  assert.equal((await rohan.a.accept(await M.seal('alm', { pa: [], ph: [tail(PHONE.meera)], hop: 0, first: T0 }, ids.asha), people)).ok, false);
});
test('signed nonsense is refused: strange lists, strange steps, strange dates', async () => {
  const ok = { pa: [PA], ph: [PH], hop: 0, first: T0 }, rohan = phone('rohan');
  for (const x of [{ pa: 'x' }, { pa: ['<b>@ybl'] }, { pa: [PA, PA, PA, PA, PA, PA] }, { ph: ['1930'] }, { ph: ['18001234'] }, { ph: [+PH] }, { hop: 3 }, { hop: -1 }, { hop: 1.5 }, { hop: '0' }, { first: 0 }, { first: 'now' }, { pa: [], ph: [] }])
    assert.equal((await rohan.a.accept(await M.seal('alm', { ...ok, ...x }, ids.asha), [as('asha')])).ok, false, JSON.stringify(x));
});
test('it goes three people deep, runs out after 30 days, and passing it on buys no extra time', async () => {
  const asha = phone('asha'), rohan = phone('rohan'), meera = phone('meera'), dev = phone('dev'), entry = p => p.a.list().find(a => a.k === 'pa'), on = p => warn(p, { ids: [PA] }, entry(p));
  await rohan.a.accept(await warn(asha), [as('asha')]); for (const p of [rohan, meera, dev]) p.t = T0 + 20 * DAY;
  const second = await on(rohan); assert.ok((await meera.a.accept(second, [as('rohan')])).ok); assert.equal(entry(meera).hop, 1); assert.equal(entry(meera).first, T0);
  const third = await on(meera); assert.ok((await dev.a.accept(third, [as('meera')])).ok); assert.equal(await on(dev), null, 'a fourth is not signed');
  for (const p of [rohan, meera, dev]) { p.t = T0 + 30 * DAY; assert.equal(p.a.payee(PA), null, p.n); } assert.equal((await dev.a.accept(third, [as('meera')])).why, 'expired');
});
test('a date in the future does not make a warning live longer', async () => {
  const rohan = phone('rohan'); await rohan.a.accept(await M.seal('alm', { pa: [PA], ph: [], hop: 0, first: T0 + 900 * DAY }, ids.asha), [as('asha')]); rohan.t = T0 + 30 * DAY; assert.equal(rohan.a.payee(PA), null);
});
test('taking one back needs whoever sent it, takes a day, and an old message cannot undo it', async () => {
  const asha = phone('asha'), rohan = phone('rohan'), people = [as('asha'), as('meera')], sent = await warn(asha); await rohan.a.accept(sent, people);
  const forged = await M.seal('alm', { pa: [PA], ph: [PH], hop: 0, first: T0, off: 1 }, ids.meera); assert.equal((await rohan.a.accept(forged, people)).n, 0); rohan.t += 2 * DAY; assert.ok(rohan.a.payee(PA), 'someone else took it back');
  const back = await asha.a.calm(ids.asha, asha.a.payee(PA)); await rohan.a.accept(back, people); assert.ok(rohan.a.payee(PA), 'not at once'); rohan.t += DAY; assert.equal(rohan.a.payee(PA), null); assert.ok(rohan.a.phone(PH), 'only the one taken back');
  await rohan.a.accept(sent, people); assert.equal(rohan.a.payee(PA), null, 'the old message again');
  asha.t = rohan.t; await rohan.a.accept(await warn(asha), people); assert.ok(rohan.a.payee(PA), 'warned afresh'); await rohan.a.accept(back, people); rohan.t += 2 * DAY; assert.ok(rohan.a.payee(PA), 'the old take-back again');
});
test('two people warned: one taking it back leaves the other', async () => {
  const rohan = phone('rohan'), people = [as('asha'), as('meera')], asha = phone('asha'); await rohan.a.accept(await warn(asha), people); await rohan.a.accept(await warn(phone('meera')), people);
  await rohan.a.accept(await asha.a.calm(ids.asha, asha.a.payee(PA)), people); rohan.t += 2 * DAY; assert.equal(rohan.a.payee(PA).by, 'meera');
});
test('one phone cannot flood another, and nobody else loses their warnings', async () => {
  const rohan = phone('rohan'), people = [as('asha'), as('meera')]; await rohan.a.accept(await warn(phone('meera')), people);
  for (let i = 0; i < 30; i++) await rohan.a.accept(await warn(phone('asha'), { ids: [0, 1, 2, 3, 4].map(j => `fake${i}x${j}@ybl`) }), people);
  assert.equal(rohan.a.list().filter(a => a.by === 'asha').length, 40); assert.equal(rohan.a.payee(PA).by, 'meera');
});
test('Origin Check and the family rules treat a warned payee as a stranger under pressure, even a small amount', async () => {
  const rohan = phone('rohan'); await rohan.a.accept(await warn(phone('asha')), [as('asha')]);
  const h = Heard(mem(), O, () => T0, pa => rohan.a.payee(pa)); assert.equal(h.check(PA, 10, []).act, 'family'); assert.equal(h.check('milk@okaxis', 10, []).act, 'pay');
  const known = [{ pa: PA, pn: 'x', at: 1 }], r = M.evaluate({ pa: PA, am: 10 }, { rules: { ...M.DEFAULT_RULES, perPayment: 0, newPayee: 0, danger: false }, known, warned: 1, now: T0 }); assert.ok(r.hold); assert.ok(r.reasons.some(x => x.k === 'warned'));
});

/* ---------- inside Guard ---------- */
function guard(n, people) {
  const p = phone(n), store = mem(); p.B = brainOf({ G, M, analyze: t => (p.a.inText(t) ? { level: 'danger', unwarned: 'safe', warned: 1, tactics: [{ id: 'family_warning' }] } : { level: 'safe', tactics: [] }), heard: null, alarm: p.a, store, now: () => p.t, sign: async () => ids[n], family: () => ({ me: n, checker: people[0], people, phones: [PHONE[n]] }) });
  p.msg = (who, t) => p.B.event({ k: 'msg', key: who, app: 'WhatsApp', title: who, texts: [{ t, at: p.t }] }); p.ring = (who = '+91 98123 45670') => p.B.event({ k: 'call', key: 'c', app: 'WhatsApp', title: who, from: p.t }); return p;
}
test('from one person’s case to the next person’s phone: the first second of the first call is stopped', async () => {
  const p = guard('rohan', [as('asha')]), calm = guard('rohan', [as('asha')]); await p.msg('Asha', 'I have been cheated. Please call me now.\nhttps://x.example/app.html#fm=' + await warn(phone('asha')));
  assert.equal(p.B.opened('PayApp').act, 'quiet', 'a warning alone interrupts nobody'); p.t += 5 * DAY; calm.t = p.t; await p.ring(); await calm.ring();
  const v = p.B.opened('PayApp'); assert.equal(v.act, 'stop'); assert.equal(v.reasons[0].warned.by, 'asha'); assert.equal(v.until, null); assert.equal(calm.B.opened('PayApp').act, 'quiet', 'without the warning, nothing yet');
  await p.B.event({ k: 'end', key: 'c' }); const after = p.B.look('PayApp'); assert.equal(after.act, 'stop'); p.t = after.until; assert.equal(p.B.said('wait', 'PayApp').act, 'quiet', 'never locked out');
});
test('a warning that arrives in the middle of the call counts at once', async () => {
  const p = guard('rohan', [as('asha')]); await p.ring(); assert.equal(p.B.opened('PayApp').act, 'quiet'); await p.msg('Asha', await warn(phone('asha'))); assert.equal(p.B.look('PayApp').act, 'stop');
});
test('the relative who writes about the scammer is not taken for the scammer', async () => {
  const p = guard('rohan', [as('asha')]); await p.msg('Asha', await warn(phone('asha'))); await p.msg('Asha', 'never pay ' + PA); assert.equal(p.B.opened('PayApp').act, 'quiet');
  await p.msg('+91 90000 11111', 'please pay ' + PA); assert.equal(p.B.opened('PayApp').act, 'ask');
});
test('a stranger’s warning about the milkman is just another message', async () => {
  const p = guard('rohan', [as('asha')]); await p.msg('+91 90000 11111', await warn(phone('thief'), { ids: ['milk@okaxis'] })); assert.equal(p.a.payee('milk@okaxis'), null); assert.equal(p.B.log().some(l => l.k === 'alarm'), false);
});
test('it speaks up while the phone is still ringing, for that number only', async () => {
  const p = guard('rohan', [as('asha')]), bell = (title, uri) => p.B.ring({ title, uri, app: 'Phone' }); assert.equal(bell('+91 98123 45670'), null); await p.msg('Asha', await warn(phone('asha')));
  const v = bell('+91 98123 45670'); assert.equal(v.act, 'ring'); assert.equal(v.reasons[0].warned.by, 'asha'); assert.ok(bell('~ 98123 45670'));
  for (const [t, u] of [['+91 98123 45671'], ['Maa'], ['+91 98123 45670', 'content://com.android.contacts/1'], [''], ['AD-HDFCBK']]) assert.equal(bell(t, u), null, t);
  assert.equal(p.B.opened('PayApp').act, 'quiet', 'ringing alone does not close the payment app'); p.t += 31 * DAY; assert.equal(bell('+91 98123 45670'), null);
});
