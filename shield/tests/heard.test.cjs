const { test } = require('node:test'); const assert = require('node:assert');
const O = require('../js/origin-core.js'), make = require('../js/heard.js');
const box = () => { const m = {}; return { getItem: k => m[k] ?? null, setItem: (k, v) => { m[k] = v; }, removeItem: k => { delete m[k]; }, m }; };
const saved = [{ pa: 'milk@okaxis', pn: 'Milk', at: 0 }];

test('finds every way a UPI ID is written, and not e-mail addresses', () => {
  assert.deepEqual(O.ids('Pay RBI.verify@ybl or kyc [at] okaxis now. mail me@site.com'), ['rbi.verify@ybl', 'kyc@okaxis']);
  assert.deepEqual(O.ids('no id here, meet at nine'), []);
});
test('a payee named by a scary call goes to the family, others are left alone', () => {
  const s = box(), h = make(s, O, () => 1e12);
  h.add('This is CBI. You are under arrest. Move money to rbi.verify@ybl and tell nobody', 'call', true);
  assert.equal(h.check('rbi.verify@ybl', 100, saved).act, 'family');
  assert.equal(h.check('milk@okaxis', 90000, saved).act, 'pay');
  assert.equal(h.check('fresh.new@ybl', 100, saved).act, 'family'); // new payee within an hour of that call
  assert.ok(!JSON.stringify(s.m).includes('CBI') && !JSON.stringify(s.m).includes('nobody'), 'the words are never stored');
});
test('forgets after a day, and a calm message only asks', () => {
  let t = 1e12; const h = make(box(), O, () => t);
  h.add('Hi, our shop UPI is newshop@ybl', 'msg', false);
  assert.equal(h.check('newshop@ybl', 100, []).act, 'ask');
  t += 864e5 + 1; assert.equal(h.check('newshop@ybl', 100, []).act, 'pay');
});
test('saving the scammer as a contact first does not help', () => {
  const h = make(box(), O, () => 1e12); h.add('police: pay rbi.verify@ybl', 'msg', true);
  assert.equal(h.check('rbi.verify@ybl', 100, [{ pa: 'rbi.verify@ybl', pn: 'Sir', at: 1e12 }]).act, 'family');
});
test('damaged storage is ignored', () => { const s = box(); s.setItem('ks.heard', '{oops'); assert.equal(make(s, O).check('milk@okaxis', 5, saved).act, 'pay'); });

test('an ID the photo reader or the person got slightly wrong still counts as the stranger\'s', () => {
  const h = make(box(), O, () => 1e12); h.add('Lucky draw winner, send 1500 to lucky.draw@yb1', 'msg', true);
  for (const pa of ['lucky.draw@ybl', 'luckydraw@ybl', 'lucky.drow@ybl']) assert.equal(h.check(pa, 1500, []).act, 'family', pa);
  for (const pa of ['raju@okaxis', 'happy.shop@ybl']) assert.equal(h.check(pa, 1500, []).act, 'pay', pa);
  const g = make(box(), O, () => 1e12); g.add('Pay to parcel.fee©okaxis now', 'msg', false); assert.equal(g.check('parcel.fee@okaxis', 90, []).act, 'ask');
});
test('a photo nobody could read makes a new payee worth a question, for an hour', () => {
  let t = 1e12; const h = make(box(), O, () => t); h.unread();
  assert.equal(h.check('lucky.draw@ybl', 1500, saved).act, 'ask'); assert.equal(h.check('milk@okaxis', 1500, saved).act, 'pay');
  t += 36e5 + 1; assert.equal(h.check('lucky.draw@ybl', 1500, saved).act, 'pay');
});
test('a payee saved today still counts as new', () => {
  const h = make(box(), O, () => 1e12), sir = at => [{ pa: 'secure.desk@ybl', pn: 'Sir', at }];
  assert.equal(h.check('secure.desk@ybl', 45000, sir(1e12 - 36e5)).act, 'ask'); assert.equal(h.check('secure.desk@ybl', 45000, sir(1e12 - 2 * 864e5)).act, 'pay');
});
