// The message checker: scams spelled any way, honest messages left alone, unread languages never called safe.
const test = require('node:test'), assert = require('node:assert'), fs = require('fs'), path = require('path'), vm = require('vm');
const w = { URL, URLSearchParams, Date }; w.window = w; vm.createContext(w);
for (const f of ['scam-data', 'scam-meaning', 'script-core', 'scam-engine']) vm.runInContext(fs.readFileSync(path.join(__dirname, '../js', f + '.js'), 'utf8'), w);
const RK = w.RK, level = t => RK.analyzeText(t).level;

const SCAMS = [
  'Dear consumer aapki bijli aaj raat 9:30 baje kat jayegi kyunki pichla bill update nahi hua. Turant hamare officer se sampark kare 98765 43210',
  'Dear Customer Your Electricity Power will dlsconnect at 9:30pm as your bill was not updated Call us today immeditely 9812345670',
  'Dear cüstomer your Electricìty will be dis-connected today 9.30pm bill not update Please Call Electricity officer 9812345670',
  'Dear SВI user your YONO aссount will be blосked today, update PAN http://qzt82.in/a7', // Cyrillic letters
  'Your HDFC Credit Card Reward points worth Rs.4784 will expire today. Redeem your points in cash by click here http://qzt82.in/a7',
  'Rs 49,999 debited from your A/c XX1234. Not you? Call 98123 45670 now to cancel',
  'JIO tower lagwaye apni zameen ya chhat par. Advance 45 lakh, rent 25000. Reg fees 1550. Call 9812345670',
  'Your parcel could not be delivered due to incomplete address. Update: http://indiapost-track.qzt.in/a',
  'You Have W0n 4CRORE 95LAKH In Mobile Award, To Claim Send Name; Age; Address; email To: x@mail.in',
];
test('real-style scams are flagged however they are spelled', () => { for (const t of SCAMS) assert.notEqual(level(t), 'safe', t); });
const HONEST = [
  'Sent Rs.450.00 From HDFC Bank A/C *1234 To SWIGGY On 22/10/26 Ref 000011112222 Not You? Call 18002586161/SMS BLOCK UPI to 7308080808',
  'Rs.50 Deducted From PayZapp Wallet On 05-11-2026. Not you? Report: https://1.hdfc.bank.in/HDFCBK/s/9',
  'Your cab is arriving. Driver Suresh 9812345670, DL1RT4455. Share PIN 2214 to start the ride.',
  'Your Amazon parcel is out for delivery with Ravi, 9812345670. Share OTP 4821 only when you get the parcel.',
  'Dear Consumer, your electricity bill of Rs 1,842 is due on 28-12-2026. Pay at www.bsesdelhi.com or the BSES app. BSES',
  'Bijli chali gayi hai yaar, light aane par bhejta hoon.', 'Your SBI debit card will expire in 01/2027. A new card has been sent to your registered address.',
  'Do you know how to send files between 2 computers?', 'पापा, मैं घर पहुँच गया हूँ। शाम को फ़ोन करता हूँ।',
];
test('honest messages are left alone', () => { for (const t of HONEST) assert.equal(level(t), 'safe', t); });
test('a real bank address is trusted, a copy of one is not', () => {
  assert.ok(RK.analyzeUrl('https://1.hdfc.bank.in/x').official);
  for (const u of ['http://hdfc.bank.in.verify.top/x', 'http://hdfc-bank.in/x', 'http://bank.in.co/x']) assert.ok(!RK.analyzeUrl(u).official, u);
});
const ARREST = { Tamil: 'நீங்கள் டிஜிட்டல் அரெஸ்டில் இருக்கிறீர்கள். யாரிடமும் சொல்ல வேண்டாம்.', Bengali: 'আপনি ডিজিটাল অ্যারেস্টে আছেন। কাউকে বলবেন না।', Telugu: 'మీరు డిజిటల్ అరెస్ట్ లో ఉన్నారు. ఎవరికీ చెప్పకండి.', Gujarati: 'તમે ડિજિટલ અરેસ્ટ માં છો. કોઈને કહેશો નહીં.', Kannada: 'ನೀವು ಡಿಜಿಟಲ್ ಅರೆಸ್ಟ್ ನಲ್ಲಿದ್ದೀರಿ. ಯಾರಿಗೂ ಹೇಳಬೇಡಿ.', Punjabi: 'ਤੁਸੀਂ ਡਿਜੀਟਲ ਅਰੈਸਟ ਵਿੱਚ ਹੋ। ਕਿਸੇ ਨੂੰ ਨਾ ਦੱਸਣਾ।', Odia: 'ଆପଣ ଡିଜିଟାଲ ଆରେଷ୍ଟରେ ଅଛନ୍ତି। କାହାକୁ କହିବେ ନାହିଁ।' };
test('"digital arrest" is recognised in other scripts by its sound', () => { for (const [l, t] of Object.entries(ARREST)) { const r = RK.analyzeText(t); assert.equal(r.level, 'danger', l); assert.equal(r.unread.name, l); } });
test('a language it cannot read is never called safe', () => {
  for (const t of ['அம்மா, நான் வீட்டிற்கு வந்துவிட்டேன்.', 'মা, আমি বাড়ি পৌঁছে গেছি।', 'आई, मी घरी पोहोचलो आहे. काळजी करू नका.', '您的包裹无法送达请更新地址']) { const r = RK.analyzeText(t); assert.equal(r.level, 'careful', t); assert.ok(r.unread); }
  assert.ok(!RK.analyzeText('আমি অফিস থেকে বলছি, কাল দেখা হবে').tactics.length); // "বলছি" (I say) sounds like "police"
});
test('stays fast on hostile input', () => { const t = Date.now(); RK.analyzeText('update kyc a/c '.repeat(2000)); RK.analyzeText('a'.repeat(50000)); RK.analyzeText(('x'.repeat(29) + ' ').repeat(1500)); assert.ok(Date.now() - t < 3000, Date.now() - t + 'ms'); });
