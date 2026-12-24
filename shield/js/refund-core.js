/* What a fraud victim may get back under RBI/2026-27/167 (paragraphs 76K to 76U, read in RBI's own text for commercial banks).
   The same sums as core/kinshield/claim.py. Days are calendar days in India. */
(function (root) {
  'use strict';
  const FROM = '2027-01-01', UNTIL = '2027-12-31', CAP = 50000, MOST = 25000, DAYS = 5;
  const day = t => new Date(t + 330 * 6e4).toISOString().slice(0, 10), num = d => Date.parse(d + 'T00:00:00Z') / 864e5;
  /** lost in rupees, when = the time of the payment, now. -> { state, back, by } ; state: early, late, big, over, yes */
  function refund(lost, when, now) {
    const paid = day(when), by = new Date((num(paid) + DAYS) * 864e5).toISOString().slice(0, 10);
    if (paid < FROM) return { state: 'early', back: 0, by };
    if (lost > CAP) return { state: 'big', back: 0, by };
    if (paid > UNTIL) return { state: 'over', back: 0, by };
    if (num(day(now)) - num(paid) > DAYS) return { state: 'late', back: 0, by };
    return { state: 'yes', back: Math.min(Math.floor(lost * .85), MOST), by };
  }
  const api = { refund, FROM, CAP, MOST, DAYS };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else (root.RK = root.RK || {}).Refund = api;
})(typeof window !== 'undefined' ? window : globalThis);
