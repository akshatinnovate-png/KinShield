// KinShield on the case: does it understand people, and is its plan really the best allowed order in every situation?
const { test } = require('node:test'), assert = require('node:assert'), K = require('../js/case-core.js');
const NOW = Date.parse('2026-12-24T18:00:00+05:30'), H = 36e5, D = 24 * H;
const SAID = [ // what people say -> what must be understood. null: must stay unknown
  ['I paid 45000 to rbi-safevault@okaxis twenty minutes ago', { paid: true, amount: 45000, at: NOW - 20 * 6e4, ids: ['rbi-safevault@okaxis'] }],
  ['A man from CBI is on the phone and he is asking me to transfer 2 lakh', { call: true, asked: true, paid: null }],
  ['I almost paid but then I hung up', { paid: false, call: false }],
  ['I have not paid anything', { paid: false }],
  ["I didn't send the money", { paid: false }],
  ['my mother sent 5000 rupees yesterday and gave him the OTP', { paid: true, amount: 5000, secret: true }],
  ['He asked me for the OTP', { secret: null, paid: null }],
  ['I told him the OTP', { secret: true, paid: null }],
  ["I didn't share my PIN", { secret: false }],
  ['He told me to install AnyDesk', { remote: null }],
  ['I installed AnyDesk and he can see my phone', { remote: true }],
  ['I installed AnyDesk, then 12,000 was debited', { remote: true, paid: true, amount: 12000 }],
  ['मैंने 20 हज़ार भेज दिए', { paid: true, amount: 20000 }],
  ['मैंने पैसे नहीं भेजे', { paid: false }],
  ['वह अभी कॉल पर है और पैसे भेजने को कह रहा है', { call: true, asked: true, paid: null }],
  ['मैंने उसे ओटीपी बता दिया', { secret: true, paid: null }],
  ['maine 5000 bhej diye abhi', { paid: true, amount: 5000, at: NOW }],
  ['maine paise nahi bheje', { paid: false }],
  ['mere account se 9999 kat gaye', { paid: true, amount: 9999 }],
  ['usne call par kaha tha, maine call kaat diya', { call: false, paid: null }],
  ['I got scammed what do I do', { paid: null, call: null }],
  ['Someone called me from 98765 43210 saying my parcel has drugs', { phones: ['9876543210'], paid: null, call: null }],
  ['I sent Rs. 1,500 at 4:30 pm, UTR 412345678901', { paid: true, amount: 1500, utr: '412345678901', at: Date.parse('2026-12-24T16:30:00+05:30') }],
  ['I paid 5000 and then I paid 10000', { paid: true, amount: null }],
  ['money is gone from my account', { paid: true, amount: null }],
  ['Should I pay him 3000?', { paid: null, asked: true }],
  ["He won't let me hang up", { call: true }],
  ['Three days ago my father transferred ₹80,000 to a share trading app', { paid: true, amount: 80000, at: NOW - 3 * D }],
];
test('understands what people say, and leaves unsaid things unknown', () => {
  for (const [t, want] of SAID) { const f = K.read(t, NOW); for (const [k, v] of Object.entries(want)) v === null ? assert.ok(f[k] == null, `${t}\n  ${k} should be unknown, got ${JSON.stringify(f[k])}`) : assert.deepEqual(f[k], v, `${t}\n  ${k}`); }
});
const N = NOW; // written before the reader had seen them, in three rounds. First tries: 23 of 40, 18 of 30, then 19 of 30 fully understood. The last round had no fact wrong.
const MORE = [
["Hello, I am 67 years old. Yesterday one person told he is from Delhi police and I transferred 1,20,000 from my SBI account.",{paid:true,amount:120000}],
["they made me pay 500 rupees customs fee for a parcel",{paid:true,amount:500}],
["I scanned a QR code and 2000 went out of my account",{paid:true,amount:2000}],
["I clicked on a link and entered my card number and cvv",{secret:true,paid:null}],
["i was about to pay but my son stopped me",{paid:false}],
["The caller is still on the line, what do I do?",{call:true}],
["he says if I cut the phone police will come",{paid:null}],
["I gave them remote access through AnyDesk",{remote:true}],
["They told me to download an apk and I did",{remote:true}],
["I have been talking to a CBI officer on video call for two hours",{call:true}],
["My dad got a call from the bank and he told them his PIN",{secret:true,paid:null}],
["I lost 35000 in a part time job scam",{paid:true,amount:35000}],
["Someone took 8,500 from my account without asking",{paid:true,amount:8500}],
["I refused to pay",{paid:false}],
["I did not install anything",{remote:false}],
["He wants 10000 as a processing fee for my loan",{asked:true,paid:null}],
["Papa ne 50000 transfer kar diye ek ghante pehle",{paid:true,amount:50000,at:N-36e5}],
["ek aadmi call pe hai bol raha hai ki paise bhejo warna arrest",{call:true,asked:true,paid:null}],
["maine otp nahi bataya",{secret:false}],
["mere phone me anydesk download karwaya usne",{remote:true}],
["paisa kat gaya khate se 4999",{paid:true,amount:4999}],
["मुझे सीबीआई का फ़ोन आया और मैंने डर के मारे ₹90,000 भेज दिए",{paid:true,amount:90000}],
["मेरे खाते से 15000 रुपये कट गए",{paid:true,amount:15000}],
["मैंने एनीडेस्क डाउनलोड किया है",{remote:true}],
["वो अभी भी फ़ोन पर है",{call:true}],
["मैंने कोई पैसा नहीं दिया",{paid:false}],
["I sent money to the wrong person",{paid:true}],
["I paid the electricity bill of 1200 on a fake website",{paid:true,amount:1200}],
["my UPI pin was shared with them",{secret:true}],
["I only told them my name, not the OTP",{secret:false}],
["she sent 7k on google pay to 9812345670@ybl this morning",{paid:true,amount:7000,ids:['9812345670@ybl']}],
["He called again just now asking for more money. I already sent 20k.",{paid:true,amount:20000,asked:true}],
["they blackmail me with a video and want 5000",{asked:true,paid:null}],
["I ended the call",{call:false}],
["I invested ₹2 lakh in a trading app and cannot withdraw",{paid:true,amount:200000}],
["Money has been debited twice, 3000 and 4500",{paid:true,amount:null}],
["I paid through credit card on 20 December",{paid:true,amount:null}],
["We didn't lose any money",{paid:false}],
["Usne mujhse 25 hazar maange lekin maine nahi diye",{paid:false,asked:true}],
["My grandmother is on a video call with the police and they won't let her leave the room",{call:true}],
["Good evening. I received a WhatsApp call from someone in uniform and out of fear I sent him 3 lakh rupees.",{paid:true,amount:300000}],
["a lady is on the line saying my son is in jail, she wants 40000",{call:true,asked:true,paid:null}],
["I pressed approve on Google Pay and 1999 rupees were deducted",{paid:true,amount:1999}],
["I shared my screen on WhatsApp with the customer care guy",{remote:true,paid:null}],
["I accidentally gave my debit card details on a site",{secret:true}],
["they keep calling me from different numbers",{paid:null}],
["I cut the call after two minutes and did not pay",{call:false,paid:false}],
["I booked a hotel online and paid 6,400 but the hotel says no booking exists",{paid:true,amount:6400}],
["my wife was cheated of 15k by an OLX buyer",{paid:true,amount:15000}],
["He said he will put my father in jail if I don't pay",{paid:null}],
["I have already given the OTP two times",{secret:true}],
["They took control of my phone",{remote:true}],
["I uninstalled TeamViewer already",{paid:null}],
["I am scared, please help",{paid:null,call:null}],
["I deposited 10,000 as security and now they ask for 25,000 more",{paid:true,amount:10000,asked:true}],
["mummy ne kisi ko otp de diya",{secret:true}],
["maine galat number pe 3000 bhej diye",{paid:true,amount:3000}],
["mera paisa doob gaya trading me 60000",{paid:true}],
["wo keh raha hai ki phone mat kaatna",{paid:null}],
["maine apna card number daal diya website par",{secret:true}],
["kal shaam 1500 kat gaye mere account se",{paid:true,amount:1500}],
["police wala video call par hai abhi",{call:true}],
["maine app download nahi kiya",{remote:false}],
["मेरी माँ ने ₹10,000 भेजे",{paid:true,amount:10000}],
["मैंने फ़ोन काट दिया",{call:false}],
["उसने मेरा ओटीपी पूछा पर मैंने नहीं बताया",{secret:false}],
["मेरे अकाउंट से पैसे निकल गए",{paid:true,amount:null}],
["वे मुझसे 50,000 माँग रहे हैं",{asked:true,paid:null}],
["मैंने लिंक खोला और अपना पासवर्ड डाल दिया",{secret:true}],
["The money went through before I could stop it",{paid:true}],
["Sir I am a retired teacher, some person said he is TRAI officer and my number will be blocked, I gave my aadhaar and paid 9,800 rupees fine",{paid:true,amount:9800}],
["I think I made a mistake, I typed my UPI PIN to receive money",{secret:true}],
["the man has been on the phone with me since morning",{call:true}],
["500 rs got deducted when I tapped collect request",{paid:true,amount:500}],
["I have hung up now, nothing was paid",{call:false}],
["my grandfather is sending money to someone right now",{}],
["They hacked my WhatsApp and asked my friends for money",{paid:null}],
["I transferred Rs 75,000 on 22 December to an account in the name of Rakesh",{paid:true,amount:75000}],
["He made me open TeamViewer",{remote:true}],
["I ordered shoes for 899 and got an empty box",{}],
["Nobody took any money but I told them my card number",{secret:true}],
["I got a message that I won a lottery and they want 15000 tax",{asked:true,paid:null}],
["I have paid them four times, total 1.5 lakh",{paid:true,amount:150000}],
["I'm still talking to him",{call:true}],
["I never gave the PIN to anyone",{secret:false}],
["The OTP came but I ignored it",{secret:null}],
["he wants me to stay on the video call and not tell anyone",{paid:null}],
["I sent my son 5000 but the UPI ID was fake",{paid:true,amount:5000}],
["bijli bill ke naam pe 12000 le liye",{paid:true,amount:12000}],
["usne mujhse otp le liya",{secret:true}],
["maine 2 baar paise bheje, total 8000",{paid:true}],
["mujhe dar lag raha hai, wo police bhejne ki baat kar raha hai",{paid:null}],
["abhi call pe hu",{call:true}],
["maine screen share kar di thi",{remote:true}],
["main paise bhejne wala tha par ruk gaya",{paid:null}],
["मुझसे ₹5,000 ठग लिए",{paid:true,amount:5000}],
["मैं अभी उससे बात कर रहा हूँ",{call:true}],
["मैंने अपना पिन डाल दिया",{secret:true}],
["पापा ने कल एक लाख रुपये ट्रांसफर कर दिए",{paid:true,amount:100000}],
["क्या मुझे पैसे देने चाहिए?",{paid:null}]];
test('100 more sentences: whatever it does not understand it leaves unknown, so it gets asked. It never gets a fact wrong', () => {
  let full = 0; for (const [t, want] of MORE) { let good = true; const f = K.read(t, NOW); for (const [k, v] of Object.entries(want)) { if (f[k] == null) { if (v !== null) good = false; } else assert.deepEqual(f[k], v, `${t}\n  ${k}`); } full += good; }
  assert.ok(full >= 90, `${full} of ${MORE.length}`);
});
test('money and a secret in one breath are both heard, and a code is never taken for an amount', () => {
  for (const [t, paid, amount] of [['मैंने एक आदमी को 5000 भेज दिए और ओटीपी बता दिया', true, 5000], ['maine 5000 bhej diye aur otp bata diya', true, 5000], ['maine otp 482913 de diya', undefined, undefined], ['मैंने ओटीपी 482913 दे दिया', undefined, undefined], ['I gave him my PIN 4821', undefined, undefined], ['I told him the OTP and then sent 700 rupees', true, 700]]) { const f = K.read(t, NOW); assert.deepEqual([f.secret, f.paid, f.amount], [true, paid, amount], t); }
});
test('a "no" is never taken from words that are less than plain', () => { for (const t of ["if I don't pay he will arrest me", 'I am not sure I paid', "I can't tell if money was sent", 'I hope I have not paid a scammer?', 'maybe not paid', 'they said not to tell anyone I paid 500']) assert.notEqual(K.read(t, NOW).paid, false, t); });
test('tells the owner’s own story from a stranger’s message', () => {
  for (const [t, w] of [['I paid 5000 to a fake shop', 'mine'], ['Someone is calling me and says he is police', 'mine'], ['मैंने पैसे भेज दिए', 'mine'], ['maine otp bata diya', 'mine'], ['my grandmother gave her PIN on a call', 'mine'],
    ['Dear customer, your SBI account will be blocked today. Update KYC: http://sbi-kyc.xyz', 'theirs'], ['This is CBI. You are under arrest. Transfer to safe account rbi@okaxis', 'theirs'], ['Hi mom, this is my new number, I lost my phone', 'theirs'], ['Bijli aaj raat kat jayegi, call 9876543210', 'theirs']]) assert.equal(K.whose(t), w, t);
  for (const t of ['I sent you 5000 by mistake, please return it', 'maine galti se aapko 2000 bhej diye', 'I paid him and he said your account is blocked']) assert.notEqual(K.whose(t), 'mine', t);
});
test('no message from our own scam samples is taken for the owner speaking', () => {
  const w = { RK: {} }; new Function('window', 'RK', require('node:fs').readFileSync(__dirname + '/../js/scam-samples.js', 'utf8'))(w, w.RK); const M = Object.entries(w.RK.MESSAGES || {}); assert.ok(M.length > 3);
  for (const [k, m] of M) assert.notEqual(K.whose(m.text), 'mine', k);
});
test('secrets are removed before anything is kept', () => {
  const C = K.next(K.blank(NOW), { say: 'I told him the OTP 482913 and my card 4111 1111 1111 1111, PIN is 4821. I paid 45000, UTR 412345678901' }, NOW), all = JSON.stringify(C);
  for (const s of ['482913', '4111 1111', '4821']) assert.ok(!all.includes(s), s); assert.ok(all.includes('412345678901') && C.F.amount === 45000);
  assert.ok(!K.scrub('482913 is the OTP').includes('482913')); assert.equal(K.scrub('I paid 45000 on 24 December'), 'I paid 45000 on 24 December');
});
// every situation: 3 answers + unknown + unsure for each fact, fresh or old, and every set of steps already done
const V = { call: [true, false, null], paid: [true, false, 'maybe', null], secret: [true, false, 'maybe', null], remote: [true, false, 'maybe', null], asked: [true, null], at: [NOW - H, NOW - 3 * D, null] };
const all = []; (function go(ks, F) { if (!ks.length) return all.push(F); for (const v of V[ks[0]]) go(ks.slice(1), v === null ? F : { ...F, [ks[0]]: v }); })(Object.keys(V), {});
const perms = (S, done = []) => (S.length ? S.flatMap((s, i) => (s.after.every(a => done.includes(a) || !S.some(x => x.id === a)) ? perms(S.filter((_, j) => j !== i), [...done, s.id]).map(p => [s, ...p]) : [])) : [[]]);
const harm = p => { let t = 0; return p.reduce((a, s) => a + s.w * (t += s.m), 0); };
test(`the plan is the least harmful allowed order, checked against every other order in all situations`, () => {
  let orders = 0; const seen = new Set();
  for (const F of all) { const S = K.steps(F, {}, NOW), key = JSON.stringify(S); if (seen.has(key)) continue; seen.add(key); const P = perms(S); orders += P.length; const best = Math.min(...P.map(harm)), got = K.order(S); assert.ok(Math.abs(got.harm - (S.length ? best : 0)) < 1e-6 && Math.abs(harm(got.list) - got.harm) < 1e-6, JSON.stringify(F)); }
  assert.ok(all.length > 1000 && orders > 2500, `${all.length} situations, ${seen.size} different plans, ${orders} orders`);
});
test('in every situation: nothing before hanging up, no new PIN while they can see the screen, 1930 when money has gone', () => {
  for (const F of all) { const p = K.plan(F, {}, NOW), i = x => p.steps.indexOf(x);
    if (F.call === true) { assert.equal(p.steps[0], 'hangup'); assert.equal(p.ask, null); } 
    if (i('cut') >= 0) for (const s of ['pins', 'bank']) assert.ok(i('cut') < i(s), JSON.stringify(F));
    if (F.paid === true) { assert.ok(i('c1930') >= 0); if (F.at !== NOW - 3 * D) assert.ok(p.steps.slice(0, i('c1930')).every(s => ['hangup', 'cut'].includes(s)), JSON.stringify([F, p])); }
    if (F.paid !== true) assert.ok(i('c1930') < 0 && i('portal') < 0); assert.ok(p.steps.length < 10); }
});
test('it always finishes: answering and doing what it says ends in a few steps, whatever the truth is', () => {
  let most = 0;
  for (const call of [true, false]) for (const paid of [true, false]) for (const secret of [true, false]) for (const remote of [true, false]) for (const say of ['help', 'someone called me', 'I paid 500', 'he is on the phone']) {
    const truth = { call, paid, secret, remote }; let C = K.next(K.blank(NOW), { say }, NOW), n = 0;
    for (; n < 30; n++) { const p = K.plan(C.F, C.done, NOW); if (p.ask) C = K.next(C, { fact: p.ask, v: truth[p.ask] }, NOW); else if (p.steps.length) C = K.next(C, { did: p.steps[0] }, NOW); else break; }
    assert.ok(n < 30); most = Math.max(most, n); const p = K.plan(C.F, C.done, NOW); assert.ok(!p.ask && !p.steps.length); if (C.F.paid) assert.ok(C.done.c1930 && C.done.portal); }
  assert.ok(most <= 13, String(most));
});
test('it changes its mind when things change', () => {
  let C = K.next(K.blank(NOW), { say: 'he is on the phone' }, NOW); C = K.next(C, { did: 'hangup' }, NOW); assert.ok(!K.plan(C.F, C.done, NOW).steps.includes('hangup'));
  C = K.next(C, { say: 'he is on the phone again now' }, NOW); assert.equal(K.plan(C.F, C.done, NOW).steps[0], 'hangup');
  C = K.next(C, { did: 'hangup' }, NOW); C = K.next(C, { fact: 'remote', v: true }, NOW); assert.equal(K.plan(C.F, C.done, NOW).steps[0], 'cut');
  C = K.next(C, { did: 'cut' }, NOW); C = K.next(C, { say: 'I paid 5000' }, NOW); assert.equal(K.plan(C.F, C.done, NOW).steps[0], 'c1930');
});
test('the first question is the one that matters most, and none is asked for nothing', () => {
  assert.equal(K.plan({}, {}, NOW).ask, 'paid'); assert.equal(K.plan({ called: true }, {}, NOW).ask, 'call'); assert.equal(K.plan({ call: false, paid: false, secret: false, remote: false }, {}, NOW).ask, null);
  assert.equal(K.plan({ call: false, paid: true, remote: true }, { cut: 1, bank: 1, pins: 1 }, NOW).ask, null); // the bank and the PINs are already dealt with
});
test('the complaint invents nothing: every number in it is a fact, a step’s time or the person’s own words, and what is missing says so', () => {
  let C = K.next(K.blank(NOW), { say: 'I sent 45000 to rbi@okaxis twenty minutes ago' }, NOW); C = K.next(C, { did: 'c1930' }, NOW + 6e4);
  for (const hi of [false, true]) { const L = K.letter(C, hi); assert.ok(L.includes('₹45,000') && L.includes('rbi@okaxis') && (L.match(hi ? /अभी पता नहीं/g : /not known yet/g) || []).length === 2, L);
    const known = ['45,000', '45000', '24', '2026', '5', '40', '6', '01', '1930']; for (const n of L.match(/\d[\d,]*/g)) assert.ok(known.includes(n), `${n} came from nowhere\n${L}`); }
  assert.ok(!/OTP|access to my phone/.test(K.letter(C, false))); C = K.next(C, { fact: 'secret', v: 'maybe' }, NOW); assert.ok(!/tricked into sharing/.test(K.letter(C, false))); // "not sure" is never written down as a fact
});
