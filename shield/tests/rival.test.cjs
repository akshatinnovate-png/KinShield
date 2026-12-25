// The Rival attacks the message checker. These tests keep what we learned from it.
const test = require('node:test'), assert = require('node:assert'), fs = require('fs'), path = require('path'), vm = require('vm'), R = require('../js/rival-core.js');
const w = { URL, URLSearchParams, Date, atob }; w.window = w; vm.createContext(w);
for (const f of ['scam-data', 'scam-meaning', 'scam-words', 'scam-disguise', 'script-core', 'scam-learned', 'scam-model', 'scam-engine']) vm.runInContext(fs.readFileSync(path.join(__dirname, '../js', f + '.js'), 'utf8'), w);
const RK = w.RK, now = t => RK.analyzeText(t, 'message'), bare = t => RK.analyzeText(t, 'message', { asIs: true }), RANK = { safe: 0, careful: 1, danger: 2 };
const SCAMS = ['Dear consumer, your electricity will be disconnected tonight at 9:30 pm because your last bill was not updated. Please call our electricity officer 9812345670 immediately.', 'Dear SBI user, your YONO account has been suspended today. Please update your PAN card, click on the link.',
  'Dear customer, your SIM document verification is pending. Your service will be stopped within 24 hours. Contact customer care 9812345670.', 'Part time job from home. Earn Rs 5000 daily by liking videos. Message HR on WhatsApp 9812345670.', 'Dear customer congratulations you have won 2nd prize in the lucky draw. Pay registration charges Rs 6,660 to claim, contact 9812345670',
  'Your loan of Rs 5 lakh is approved. No documents needed. Apply today, call 9812345670', 'Dear user your netbanking will be blocked today, click here http://qzt82.in/a7 to update your KYC'];
const HONEST = ['Hi Papa, reached Pune safely. Will call you after the meeting. Have dinner on time!', 'I got your letter, thanks. It looks better than the last one.', 'Rs 500.00 debited from A/c XX1234 on 04-Dec-26 to SWIGGY. Not you? Call 18001234567', "It's John's car, he won't be late. 2nite at 7pm, gr8", '482913 is your OTP for login. Do not share it with anyone.', 'Your order of 2 items has been shipped and will be delivered tomorrow.', 'Maa ne bola hai doodh le aana, aur kal school band hai', 'G.O.A trip is on, I a m so happy', 'कल सुबह ८ बजे मिलते हैं, दवाई ले लेना'];
test('the Rival wins far less often than against the checker without its defence, with every trick it has', () => {
  let a = 0, b = 0, n = 0; for (const [i, s] of SCAMS.entries()) for (let k = 1; k <= 6; k++) { n++; const o = { seed: i * 50 + k, tries: 150, exam: 'all' }; a += R.attack(s, bare, o).won; b += R.attack(s, now, o).won; }
  assert.ok(a >= n * .4, `it should beat the bare checker often, won ${a} of ${n}`); assert.ok(b <= n * .25 && b < a / 2, `it won ${b} of ${n}, bare ${a}`);
});
test('a disguise is undone', () => {
  for (const [t, want] of [['your account is BLOC_KED', 'blocked'], ['your account is bloc ked today', 'blocked'], ['sus-pen-ded', 'suspended'], ['b l o c k e d', 'blocked'], ['K.Y.C pending'.replace('K.Y.C', 'v.e.r.i.f.y'), 'verify'], ["cus'tomer care", 'customer'], ['ac✅count', 'account'], ['bl0cked', 'blocked'], ['blockkked', 'blocked'], ['immediatelycontact us', 'immediately contact'], ['blo\u200bcked', 'blocked'], ['blос\u200dked', 'blocked'], ['accоunt', 'account'], ['dïsconnected', 'disconnected'], ['cstmr care', 'customer']]) assert.ok(RK.undo(t).text.toLowerCase().includes(want), `${t} -> ${RK.undo(t).text}`);
});
test('links, addresses, numbers and codes are never rewritten', () => {
  for (const t of ['http://sbi.co.in/up_date?x=bloc-ked', 'pay to block.ed@okaxis now', 'PNR 4ABCD5 flat 4B2', 'call 98123 45670', 'Rs 1,250.00 on 04-Dec', 'www.bloc-ked.com']) assert.equal(RK.undo(t).text, t);
});
test('undoing a disguise can add a warning and never removes one', () => {
  for (const s of [...SCAMS, ...HONEST]) for (let k = 0; k < 60; k++) { const t = R.vary(s, k + 1, 1 + k % 5, { exam: 'all' }), a = bare(t), b = now(t); assert.ok(RANK[b.level] >= RANK[a.level], `${a.level} -> ${b.level}: ${t}`); assert.ok(b.score >= a.score, t); }
});
test('honest messages are left alone', () => { for (const t of HONEST) assert.equal(now(t).level, 'safe', t); });
test('letters hidden inside a word are a warning by themselves, but Hindi joiners and emoji are not', () => {
  assert.equal(now('please see the no\u200btice about your sch\u200bool').level, 'careful'); assert.equal(now('please see the notiсe').top, 'disguise');
  for (const t of ['क्\u200dया हाल है', 'मैं घर पहुँच गया 👨\u200d👩\u200d👧', 'café at 7? naïve me', 'Привет, как дела']) assert.ok(!now(t).tactics.some(x => x.id === 'disguise'), t);
});
test('the Rival keeps the scam working: links, numbers and most words survive', () => {
  for (const [i, s] of SCAMS.entries()) for (const o of [{}, { exam: 'fresh' }]) { const r = R.attack(s, bare, { seed: i + 3, tries: 150, ...o }); assert.ok(R.still(s, r.text)); for (const n of R.need(s)) assert.ok(R.need(r.text).join(' ').includes(n), n); }
  assert.equal(R.still(SCAMS[0], 'hello there'), false); assert.equal(R.still(SCAMS[0], SCAMS[0].replace('9812345670', '98123')), false);
});
test('the same seed plays the same attack, so a finding can be repeated', () => assert.deepEqual(R.attack(SCAMS[0], bare, { seed: 9 }), R.attack(SCAMS[0], bare, { seed: 9 })));
test('one long nasty message does not freeze it', () => {
  for (const c of ['a.b ', 'x-y_z', 'bloc ', 'Rs 1.1 ', "a'b", '✅a', 'a@', 'Your ', '\u200ba']) { const t0 = performance.now(); now(c.repeat(Math.ceil(60000 / c.length))); const ms = performance.now() - t0; assert.ok(ms < 1500, `${JSON.stringify(c)} took ${ms | 0} ms`); }
});
