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
