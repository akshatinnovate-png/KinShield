/* Languages KinShield can't fully read. The rule: never call something safe because it couldn't be read.
   Scam vocabulary is mostly English words spelled in local letters (CBI, OTP, digital arrest, parcel, video call).
   Unicode lays out nine Indian scripts in the same order, so one table turns any of them into a sound skeleton
   ("டிஜிட்டல் அரெஸ்ட்", "ডিজিটাল অ্যারেস্ট" and "डिजिटल अरेस्ट" all become TSTL ARST) and one word list covers them all.
   Local phrases were written without a native reader checking them, so results here are always labelled partial. */
(function (root) {
  'use strict';
  const RK = root.RK = root.RK || {};
  const BLOCKS = { bn: [0x980, 'Bengali', 'बांग्ला'], pa: [0xA00, 'Punjabi', 'पंजाबी'], gu: [0xA80, 'Gujarati', 'गुजराती'], or: [0xB00, 'Odia', 'ओड़िया'], ta: [0xB80, 'Tamil', 'तमिल'], te: [0xC00, 'Telugu', 'तेलुगु'], kn: [0xC80, 'Kannada', 'कन्नड़'], ml: [0xD00, 'Malayalam', 'मलयालम'] };
  const SOUND = {}; // Devanagari letter to sound class; voicing and breath are dropped because Tamil does not write them
  for (const [k, s] of Object.entries({ K: 'कखगघक़ख़ग़', S: 'चछजझशषसज़', T: 'टठडढतथदधड़ढ़', P: 'पफबभफ़', N: 'ङञणनऩंँ', M: 'म', Y: 'यय़', R: 'रऱ', L: 'लळऴ', V: 'व', H: 'ह', A: 'अआइईउऊऋएऐऍऎओऔऑऒ' })) for (const c of s) if (c.charCodeAt(0) !== 0x93c) SOUND[c] = k;
  function skeleton(word) {
    let out = '';
    for (const ch of word.replace(/\u09cd\u09af/g, '')) { // Bengali writes the vowel of "arrest" with a silent y
      let c = ch.charCodeAt(0);
      if (c >= 0x980 && c < 0xD80) c = 0x900 + (c % 0x80);
      const s = c === 0x970 + 0 ? 'N' : SOUND[String.fromCharCode(c)]; // 0x970: Punjabi tippi
      if (s && s !== out[out.length - 1]) out += s;
    }
    return out;
  }
  RK.skeleton = skeleton;
  // every script except Tamil writes b and p, d and t, g and k apart, so there the first letter must match exactly ("বলছি", I say, is not "police")
  const first = word => { const c = word.charCodeAt(0); return c >= 0xB80 && c < 0xC00 ? '' : String.fromCharCode(c >= 0x980 && c < 0xD80 ? 0x900 + (c % 0x80) : c); };
  const LOAN = [ // [tactic, weight, words in Devanagari]
    ['authority', 5, 'डिजिटल अरेस्ट'], ['authority', 3.2, 'अरेस्ट'], ['authority', 2.8, 'सीबीआई'], ['authority', 2.2, 'पुलिस'], ['authority', 2.4, 'कस्टम्स'], ['authority', 2.6, 'वारंट'], ['authority', 2.4, 'ड्रग्स'], ['authority', 1.4, 'पार्सल'],
    ['secrecy', 1.8, 'वीडियो कॉल'], ['credentials', 3, 'ओटीपी'], ['credentials', 2.6, 'पासवर्ड'], ['account', 3, 'केवाईसी'], ['account', 1.8, 'अकाउंट'], ['account', 1.6, 'ब्लॉक'], ['remote', 4.2, 'एनीडेस्क'], ['money', 2, 'ट्रांसफर'],
    ['bait', 3, 'लॉटरी'], ['bait', 1.8, 'कैशबैक'], ['bait', 1.2, 'टेलीग्राम'], ['link', 1.6, 'लिंक'], ['link', 1.4, 'क्लिक'], ['qrtrap', 1.8, 'क्यूआर कोड'],
  ].map(([t, w, s]) => [t, w, s.split(' ').map(skeleton), s]);
  const LOCAL = [ // stems, so endings may vary
    ['authority', 3.4, /গ্রেপ্তার|கைது|ધરપકડ|ಬಂಧನ|ബന്ധന|ਗ੍ਰਿਫ਼?ਤਾਰ|ଗିରଫ|अटक (?:कर|हो|वॉरंट)|گرفتار/],
    ['secrecy', 3.6, /কাউকে (?:কিছু )?(?:বল|জানা)\S* না|யாரிடமும் (?:சொல்ல|கூற)|ఎవరికీ చెప్ప|કોઈને (?:કહે|કહો|જણાવ)\S* (?:નહીં|નહિ|ના)|ಯಾರಿಗೂ ಹೇಳ|ആരോടും പറയ|ਕਿਸੇ ਨੂੰ (?:ਨਾ|ਵੀ ਨਾ) ਦੱਸ|କାହାକୁ (?:କହ|କୁହ)\S* ନାହିଁ|कोणालाही सांगू नका|کسی کو (?:مت|نہ) بتا/],
    ['money', 2.8, /টাকা (?:পাঠ|জমা)|பணம்? (?:அனுப்ப|செலுத்த)|பணத்தை (?:அனுப்ப|செலுத்த|மாற்ற)|డబ్బు\S* (?:పంప|చెల్లించ|బదిలీ)|(?:પૈસા|રૂપિયા) (?:મોકલ|જમા|ટ્રાન્સ)|ಹಣ\S* (?:ಕಳುಹಿಸ|ವರ್ಗಾ|ಪಾವತಿ)|പണം (?:അയ|കൈമാറ|അടയ്)|ਪੈਸੇ (?:ਭੇਜ|ਟ੍ਰਾਂਸ|ਜਮ੍ਹਾ)|ଟଙ୍କା (?:ପଠା|ଜମା)|(?:पैसे|रुपये) (?:पाठव|भरा)|(?:پیسے|روپے) (?:بھیج|جمع)/],
    ['urgency', 1.5, /এখনই|অবিলম্বে|உடனடியாக|உடனே|వెంటనే|તાત્કાલિક|તરત|ತಕ್ಷಣ|ഉടൻ|ਤੁਰੰਤ|ତୁରନ୍ତ|ताबडतोब|लगेच|فوری|فوراً/],
    ['account', 2.4, /বিদ্যুৎ|மின்(?:சார|இணைப்பு)\S*.{0,40}துண்டி|విద్యుత్|વીજ|ವಿದ್ಯುತ್|വൈദ്യുതി|ਬਿਜਲੀ|ବିଦ୍ୟୁତ|वीज (?:पुरवठा|कनेक्शन|तोड)|بجلی/],
  ];
  const MARATHI = /(?:^|\s)(?:आहे|आहेत|नाही|नका|तुमच\S*|तुम्ही|आणि|होईल|केले|करा|मध्ये|साठी)(?=\s|$|[.,।!?])/g;
  // enough everyday words to tell English and Hinglish from a language the app does not know
  const COMMON = new Set(('the a an is are was were be been am i you u ur your he she it we they me my his her our us them this that these those and or but if so as at by for from in into of off on out over to up with not no yes do does did done dont can could will would should may have has had get got go going gone come coming now then when where what who why how all any some more most one two today tomorrow tonight day time call pls please thanks thank ok okay hi hello hey dear sir madam good morning night love like just know see want need tell say said give take make send pay sent free new here there about after before please account bank card number bill order customer rs click link update your message sms phone mobile home work back late soon still only also very too much many last next first money left leave wait meet sorry happy life never always think right well let than '
    + 'hai hain ho hu hun tha thi ka ki ke ko se me mein main mai par pe ne aap aapka aapki aapke apka apki apke tum tu mera meri mere tera teri kya kyu kyun kaise kab kahan yeh ye woh wo voh jo nahi nhi na mat aur or bhi to toh hi kar karo karna kare kiya kiye kr raha rahi rahe gaya gayi liye liya diya do de dena abhi aaj kal ab phir sab kuch koi ek bhai beta papa mummy ghar paise rupaye khata band jaldi turant bijli raat din baat haan ji bol bolo ja jao aa ao bahut accha acha zyada kisi').split(' '));

  /** What the app could not read, or null. { name, hi, partial: [[tactic, weight, words]] } */
  RK.unread = function (text) {
    const n = {}; let total = 0, latin = 0, deva = 0, arab = 0;
    for (const ch of text) {
      const c = ch.codePointAt(0);
      if ((c | 32) >= 97 && (c | 32) <= 122) { latin++; total++; } else if (c >= 0x900 && c < 0x980) { deva++; total++; } else if (c >= 0x600 && c < 0x780) { arab++; total++; }
      else if (c >= 0x980 && c < 0xD80) { total++; for (const k in BLOCKS) if (c >= BLOCKS[k][0] && c < BLOCKS[k][0] + 0x80) n[k] = (n[k] || 0) + 1; }
      else if (/\p{L}/u.test(ch)) { n.other = (n.other || 0) + 1; total++; }
    }
    if (total < 8) return null;
    const top = Object.keys(n).sort((a, b) => n[b] - n[a])[0];
    let lang = null;
    if (top && n[top] >= 8 && n[top] / total > 0.15) lang = top === 'other' ? ['this language', 'यह भाषा'] : BLOCKS[top].slice(1);
    else if (arab >= 8 && arab / total > 0.15) lang = /[ٹڈڑںےہ]/.test(text) ? ['Urdu', 'उर्दू'] : ['this language', 'यह भाषा'];
    else if (deva / total > 0.4 && (text.match(MARATHI) || []).length >= 2) lang = ['Marathi', 'मराठी'];
    else if (latin / total > 0.8) {
      const words = text.toLowerCase().replace(/https?:\S+|[^\s@]{1,64}@\S+|&\w+;/g, ' ').match(/[a-z]+/g) || [], known = words.filter(x => COMMON.has(x)).length;
      if (words.length >= 9 && known / words.length < 0.08 && !(RK.ideas && Object.keys(RK.ideas(text)).length > 1)) lang = ['this language', 'यह भाषा'];
    }
    if (!lang) return null;
    const partial = [], words = text.split(/[\s.,!?;:।()"'“”-]+/).filter(Boolean), sk = words.map(skeleton), start = words.map(first);
    const fits = (got, want) => got === want || (want.length >= 3 && got.startsWith(want) && got.length <= want.length + 3);
    const used = new Set();
    for (const [t, w, want, src] of LOAN) for (let i = 0; i + want.length <= sk.length; i++) {
      if (used.has(i) || !want.every((x, j) => fits(sk[i + j], x)) || (start[i] && want[0][0] !== 'A' && start[i] !== src[0])) continue;
      partial.push([t, w, words.slice(i, i + want.length).join(' ')]); want.forEach((_, j) => used.add(i + j)); break;
    }
    for (const [t, w, re] of LOCAL) { const m = re.exec(text); if (m) partial.push([t, w, m[0].slice(0, 40)]); }
    return { name: lang[0], hi: lang[1], partial };
  };
})(typeof window !== 'undefined' ? window : globalThis);
