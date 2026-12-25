// The message checker: scams spelled any way, honest messages left alone, unread languages never called safe.
const test = require('node:test'), assert = require('node:assert'), fs = require('fs'), path = require('path'), vm = require('vm');
const w = { URL, URLSearchParams, Date, atob }; w.window = w; vm.createContext(w);
for (const f of ['scam-data', 'scam-meaning', 'scam-words', 'scam-disguise', 'script-core', 'scam-learned', 'scam-model', 'scam-engine', 'scam-samples']) vm.runInContext(fs.readFileSync(path.join(__dirname, '../js', f + '.js'), 'utf8'), w);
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
test('a power-cut threat is named as one', () => { const r = RK.analyzeText('Your electricity will be cut tonight, call officer 9812345670'); assert.equal(r.level, 'danger'); assert.equal(r.top, 'account'); assert.equal(level('Power cut in your area tomorrow 10 to 2 for maintenance. For complaints call 19123.'), 'safe'); });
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

// Ways to abuse "it's only a code message" or "it's only a payslip"
const TRICKS = ['Aapke phone par OTP 482910 aaya hoga, jaldi batao', 'आपके फोन पर ओटीपी 482910 आया है, तुरंत बताओ', 'I sent a code by mistake, please forward the 6 digit OTP 482910', 'Hi mum, new phone. Code 482910 sent to you, send it back please',
  'OTP 482910. Do not share with anyone except our officer. Tell the officer the code', 'Do not tell your family. Use code 482910 and transfer Rs 20,000 now', 'कोड 4821 किसी को न बताएँ, सिर्फ़ हमारे अधिकारी को बताएँ',
  'Your refund OTP 482910. Transfer Rs 10 to verify', 'Your salary of Rs 45,000 credited by mistake, return the money now', 'Aapke khate me galti se Rs 5000 jama ho gaya, wapas bhej do'];
test('someone asking for a code or for money back is never "nothing found"', () => { for (const t of TRICKS) assert.notEqual(level(t), 'safe', t); });
const FORMAL = ['Aapka SBI netbanking login OTP 482910 hai. Yeh 5 minute ke liye valid hai. Bank kabhi bhi aapse phone par OTP nahi mangta, kisi ko na bataye.', 'Bank of Baroda: 291048 is OTP for fund transfer of Rs 5,000.00 via M-Connect. Valid for 5 minutes. Never share this with callers claiming to be bank staff.',
  'आपका नया एटीएम कार्ड डाक से भेज दिया गया है। अपना पिन किसी को न बताएँ।', 'HDFC Bank Alert: Salary of Rs 52,400.00 credited to A/C XX9012 by INFOSYS LIMITED under Corporate Payroll. Avl Bal: Rs 89,200.00.', 'Your cab is arriving. Driver Suresh, white Dzire. Share the PIN to start the ride.'];
test('codes, payslips and "tell nobody your PIN" are left alone', () => { for (const t of FORMAL) assert.equal(level(t), 'safe', t); });
test('the learned model only adds caution, and says why', () => {
  const real = RK.learned; let changed = 0;
  try {
    for (const t of [...SCAMS, ...HONEST, ...TRICKS, ...FORMAL]) {
      const base = RK.analyzeText(t, 'message', { rulesOnly: true });
      RK.learned = () => 99; const up = RK.analyzeText(t); RK.learned = () => -99; const down = RK.analyzeText(t);
      assert.equal(down.level, base.level, t); assert.equal(down.score, base.score);
      if (base.level === 'safe') { assert.ok(['safe', 'careful'].includes(up.level)); if (up.level === 'careful') { changed++; assert.equal(up.top, 'wording'); assert.ok(RK.TACTICS[up.top].why.hi); } } else assert.equal(up.level, base.level);
    }
  } finally { RK.learned = real; }
  assert.ok(changed > 5); assert.equal(RK.learned('ok bye'), null);
});
test('the model reads a message no rule names', () => { assert.ok(RK.learned('Dear customer your loan application is rejected due to low score, message us on whatsapp to get instant approval 9812345670') > RK.learned('Dear parent, school will be closed tomorrow because of fog. Online classes will be held.')); });
test('new rules stay fast on hostile input', () => { const t = Date.now(); for (const x of ['otp 482910 send ', 'by mistake credited rs ', 'बताएँ किसी को न ', 'never share the ', 'www.a.a.a.a.a.a']) RK.analyzeText(x.repeat(3000)); assert.ok(Date.now() - t < 4000, Date.now() - t + ' ms'); });

// ---------- loan-app threats, money doubling, papers to strangers ----------
const THREATS = [
  "You not paid loan today. We will call all your contacts and send your photo to every relative",
  "Loan overdue. Pay in 1 hour otherwise your photos go viral to your contact list",
  "Final warning: your loan is unpaid, police will come and arrest you today",
  "Our lawyer has filed a case because you did not repay the loan. You may be jailed",
  "Recovery team will visit your office today, you defaulted on loan",
  "Paisa double karo sirf 7 din me, abhi join karo",
  "Invest 2000 and get 9000 in 30 minutes, 100% trust",
  "Send 5k now receive 15k same day guaranteed",
  "Part time j.o.b from h0me earn Rs 5000 per day, easy work",
  "Send your Aadhaar and PAN card on WhatsApp 9812345670 to release the loan",
  "Hi I'm Riya feeling lonely, want dating and video call? whatsapp me",
  "आपने लोन नहीं भरा, आपकी फोटो रिश्तेदारों को भेज देंगे",
  "Aapne loan nahi bhara, abhi paise bhejo warna aapke sab contacts ko call karenge",
  "Tumhari photo edit karke sab rishtedaro ko bhej denge, loan ka paisa do",
  "Last chance. EMI unpaid since 3 days. We have your phonebook and will message everyone that you are a fraud",
  "Sir your loan app due is 2300, if not cleared by 5 pm your family will be informed and FIR will be lodged",
  "Legal notice: you have defaulted on RupeeFast loan. Advocate Sharma will file case under section 420 today",
  "Loan bharo nahi to police ghar aayegi",
  "You cheated our company. Repay loan now or your nude photos will be sent to your office group",
  "लोन का पैसा तुरंत दो वरना पुलिस घर आएगी",
  "आपका लोन बकाया है। आज नहीं चुकाया तो आपके सभी कॉन्टैक्ट को कॉल करेंगे",
  "Ma'am, your son took loan and gave your number as reference. Pay 6500 or we come to your house",
  "Trading plan: deposit 10,000 and withdraw 45,000 tonight",
  "1000 lagao 5000 pao sirf 20 minute me",
  "Your money doubles in 21 days, minimum 5000, ask me for screenshots",
  "Share aadhaar front back and pan on whatsapp for job joining letter",
  "Loan ka paisa jama karo varna teri family ko sab bata denge",
  "We have your gallery and contacts. Pay the loan of 3,400 before 2 pm or see what happens",
  "Your friend listed you as guarantor. Clear his loan or we will spoil your name in your office",
  "Dear defaulter, arrest warrant issued for non payment of loan Rs 8,700. Call the officer now",
  "Your EMI is pending. We are sending 4 boys to your house this evening",
  "Your Aadhaar will be blocked and you go to jail if the CashMama loan is not settled today",
  "Madam aapki photo viral ho jayegi agar aaj 1800 loan payment nahi aaya",
  "Final notice before we message your parents and boss about your unpaid loan",
  "आपके परिवार को आपकी गंदी फ़ोटो भेजी जाएगी, लोन चुकाओ",
  "Send 1500 and we return 7500 after one hour, trusted by 2000 members",
  "Put 20k in our crypto pool, get 60k by Friday",
  "Paise double scheme, 5 din, only 50 seats",
  "Mail scan of your PAN, Aadhaar and cancelled cheque on WhatsApp 9812345670 for loan approval",
  "Hello dear, I'm looking for friendship and chatting, message me on whatsapp"
];
const CALM = [
  "Your EMI of Rs 4,520 for loan XX3321 is overdue. Please pay today in the Bajaj Finserv app to avoid late charges.",
  "Reminder: Your HDFC credit card payment is due today. Pay now to avoid a late fee and an impact on your credit score.",
  "Your loan EMI could not be collected due to low balance. We will try again on 5 January.",
  "Refer your friends for a personal loan and get Rs 500 cashback today.",
  "Invest Rs 5,000 a month for 10 years and get about Rs 11 lakh. Mutual funds are subject to market risk.",
  "Fixed deposit: deposit 1,00,000 and get 1,07,500 after 1 year.",
  "Recharge with 199 and get 2GB data per day for 28 days.",
  "Papa I will pay 200 now and get 500 from ATM later, back in 2 hours",
  "Double data offer: recharge today and get double data for 28 days.",
  "Mom please send my aadhaar card photo on whatsapp, need it for the school form",
  "Bring your Aadhaar and PAN card to the branch on Monday.",
  "I borrowed 500 from Rahul, tell him I will return it today",
  "Did you pay the loan? Dad says police verification for passport is tomorrow",
  "Bank is closed today so loan papers not signed, call me when home",
  "Feeling alone at home, call me when you are free",
  "Beta emi nahi gaya is mahine, bank jaldi jana",
  "Can we video call tonight? I'm feeling low, chatting helps",
  "Your friend Aman sent you a photo. EMI calculator is now in the app.",
  "Our recovery from fever is slow, doctor will visit home today, bill is due",
  "Team, please don't share customer photos with recovery agents. Loan desk.",
  "The school fee instalment is overdue. Kindly pay now at the office.",
  "दुकान का उधार आज दे देना, घर पर पैसे रखे हैं",
  "लोन की किस्त 5 तारीख़ को कटेगी। खाते में पैसे रखें।",
  "Your loan of Rs 2,00,000 is closed. No dues certificate will reach your home address in 7 days.",
  "EMI of Rs 3,150 is overdue by 4 days. Pay in the app or visit your nearest branch. Ignore if already paid.",
  "Papa ne home loan ki EMI bhar di, bank ka message aa gaya",
  "Bhai udhaar ke 500 kal de dunga, abhi paise nahi hai",
  "Your credit card dues of Rs 12,340 are unpaid. Please pay by today to avoid interest.",
  "Police verification done for your passport. Bring photos to the office on Tuesday.",
  "Reminder: society maintenance dues are overdue. Please pay at the office. Committee visit to each house on Sunday.",
  "Aaj loan wale uncle ghar aayenge papers lene, chai bana dena",
  "I paid 500 and got 2 tickets, will get 1000 back from Rohit in 2 days",
  "Did not repay you yet sorry, will send photos of the trip and the money today",
  "लोन की किस्त नहीं भरी क्या? बैंक से फोन आया था",
  "Photography class: send your photos to the group today. Fees unpaid students please pay at the desk.",
  "Your insurance premium is overdue. Policy will lapse. Pay on the LIC website or at the branch.",
  "We never call your contacts or threaten you. If someone does so about a loan, report to 1930. RBI Kehta Hai",
  "Your loan application is not complete. Please upload your photo and address proof in the SBI app.",
  "Maa, bank wale ne kaha loan ka paper kal milega, aap tension mat lo",
  "You have not paid the electricity dues for flat 204. Kindly pay, or we may have to charge a late fee.",
  "Our agent will come to your home at 4 pm to collect the documents for your car loan, as you asked.",
  "Rahul hasn't repaid me yet and now he doesn't pick up my calls lol",
  "EMI bounce: Rs 5,210 was not paid as your balance was low. Please add money before 8 January.",
  "Family photos from the wedding are on the shared drive. Your share of the hall dues is still unpaid, 2,000 each.",
  "The police arrested a gang running fake loan apps in Pune, says today's paper.",
  "Please return my library book or you will get a fine. Dues of Rs 20 pending.",
  "Loan mela at the town hall on Sunday. All your friends and family are welcome.",
  "Lagta hai is baar crop loan late hoga, pradhan ji se baat karo",
  "Send 500 for the gift, Neha will return 200 to everyone after the party",
  "Sir I am sending my documents on WhatsApp as the school asked.",
  "Beta ghar aa jao, nahi to papa gussa honge, aur udhaar wale paise bhi lana",
  "आज लोन की किस्त भर दी, अब चिंता मत करो"
];
test('loan threats, doubled money and requests for your papers are noticed', () => { for (const t of THREATS) assert.notEqual(level(t), 'safe', t); });
test('honest reminders, family favours and ordinary offers stay quiet', () => { for (const t of CALM) assert.equal(level(t), 'safe', t); });
test('"we will call your contacts" is named as a loan threat, and as danger', () => {
  const r = RK.analyzeText(RK.MESSAGES.loan.text); assert.equal(r.level, 'danger'); assert.ok(r.tactics.some(t => t.id === 'debt'), JSON.stringify(r.tactics)); assert.ok(RK.TACTICS.debt.why.hi);
});
test('the newest rules stay fast on hostile input', () => { const t = Date.now(); for (const x of ['loan unpaid your contact list ', 'pay 3000 get ', 'send documents whatsapp ', 'part time ', 'a.b.c.d.', '9 ', 'invest 500 ']) RK.analyzeText(x.repeat(3000)); assert.ok(Date.now() - t < 5000, Date.now() - t + ' ms'); });
test('naming an amount does not turn a request for a deposit into a receipt', () => {
  const ask = 'Hi, Suresh from society office here. We are collecting refundable deposit for new water meters from every flat this week, kindly send before plumber comes tomorrow';
  for (const end of ['', '. 2000 only', '. Rs 2000 only', ' 2000']) assert.equal(level(ask + end), 'careful', end);
  for (const honest of ['Deposit Rs 12,500 to A/c XX1234 successful on 04-Dec-26', 'Rs 500 debited from A/c XX1234 on 04-Dec-26 for transfer to RAMESH']) assert.equal(level(honest), 'safe', honest);
});
test('the bulletin page is fair: the checker alone finds nothing in any of its messages', () => {
  const src = fs.readFileSync(path.join(__dirname, '../bulletin/page.js'), 'utf8'), all = [...src.matchAll(/'([^'\n]*water meters[^'\n]*)'/g)].map(m => m[1]); assert.equal(all.length, 4); for (const t of all) assert.equal(level(t), 'safe', t);
});
