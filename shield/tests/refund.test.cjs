const { test } = require('node:test'), assert = require('node:assert'), { refund } = require('../js/refund-core.js');
const at = d => Date.parse(d + 'T12:00:00+05:30');
test('RBI\'s small-loss scheme: 85%, at most 25,000, five days, up to 50,000, payments made in 2027', () => {
  const t = at('2027-03-01'), r = (n, a = t, b = t) => refund(n, a, b);
  assert.deepEqual(r(10000), { state: 'yes', back: 8500, by: '2027-03-06' });
  assert.equal(r(40000).back, 25000); assert.equal(r(29411).back, 24999); assert.equal(r(50001).state, 'big');
  assert.equal(r(900, t, at('2027-03-06')).state, 'yes'); assert.equal(r(900, t, at('2027-03-07')).state, 'late');
  assert.equal(r(900, at('2026-12-31')).state, 'early'); assert.equal(r(900, at('2028-01-02'), at('2028-01-02')).state, 'over');
  assert.equal(r(900, Date.parse('2027-01-01T00:10:00+05:30'), Date.parse('2027-01-01T00:20:00+05:30')).state, 'yes'); // India's midnight, not London's
});
