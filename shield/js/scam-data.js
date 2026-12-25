/* Rakshak — scam knowledge base.
   Every pattern is a tactic that fraudsters use. Patterns cover English, Hindi (Devanagari)
   and Hinglish (Hindi written in English letters). Weights say how strongly a pattern
   points to a scam. "neg: true" means the hit is ignored when it is negated
   ("never share your OTP" is advice, not an attack). */
window.RK = window.RK || {};

RK.TACTICS = {
  bulletin: { icon: '📌', color: '#ff2e63',
    en: 'A script on the banks’ scam bulletin', hi: 'बैंकों की ठगी सूचना में शामिल बातें',
    head: { en: 'Others were cheated with this script', hi: 'इन्हीं बातों से दूसरों को ठगा गया है' },
    why: { en: 'At least three people, at different banks, reported a scam that used almost the same words. Do not pay because of this message until you have checked on a number you already know.',
           hi: 'अलग-अलग बैंकों के कम से कम तीन लोगों ने लगभग इन्हीं बातों वाली ठगी की शिकायत की है। अपने पास पहले से मौजूद नंबर पर पूछे बिना इस मैसेज की वजह से पैसे न भेजें।' } },
  family_script: { icon: '👪', color: '#ff2e63',
    en: 'The same script as a scam in your family', hi: 'वही बातें, जिनसे परिवार में ठगी हुई',
    head: { en: 'Your family has met this script before', hi: 'आपके परिवार ने यही बातें पहले सुनी हैं' },
    why: { en: 'A scammer said almost the same thing to someone you are paired with. The number is new, the script is not. Do not pay, and do not reply.',
           hi: 'एक ठग आपसे जुड़े किसी व्यक्ति से लगभग यही बातें कह चुका है। नंबर नया है, बातें वही हैं। पैसे न भेजें, जवाब न दें।' } },
  family_warning: { icon: '👪', color: '#ff2e63',
    en: 'Your family warned you about this', hi: 'आपके परिवार ने इससे सावधान किया है',
    head: { en: 'This scammer is already known to your family', hi: 'आपका परिवार इस ठग को पहले से जानता है' },
    why: { en: 'Someone you are paired with was cheated by this number or UPI ID. Their phone signed the warning. Do not pay, and do not reply.',
           hi: 'आपसे जुड़े किसी व्यक्ति को इसी नंबर या UPI ID ने ठगा है। चेतावनी पर उनके फ़ोन के दस्तख़त हैं। पैसे न भेजें, जवाब न दें।' } },
  authority: { icon: '🚔', color: '#ff2e63',
    en: 'Fake authority', hi: 'नकली अधिकारी',
    head: { en: "Fake police / 'digital arrest' scam", hi: "नकली पुलिस / 'डिजिटल अरेस्ट' ठगी" },
    why: { en: "Police, CBI, ED, customs, RBI and courts never threaten arrest on a call or video call, and never ask for money. 'Digital arrest' does not exist in Indian law.",
           hi: "पुलिस, CBI, ED, कस्टम, RBI या कोर्ट कभी फ़ोन या वीडियो कॉल पर गिरफ़्तारी की धमकी नहीं देते और पैसे नहीं मांगते। 'डिजिटल अरेस्ट' जैसा कोई क़ानून नहीं है।" } },
  secrecy: { icon: '🤫', color: '#ff2e63',
    en: 'Keeps you isolated', hi: 'आपको अकेला रखना',
    head: { en: 'Isolation scam', hi: 'अकेला करने वाली ठगी' },
    why: { en: "Being told not to tell your family, not to hang up, or to stay on video is the strongest sign of a scam.",
           hi: "'परिवार को मत बताना', 'फ़ोन मत काटना' या 'कैमरा चालू रखो' — यह ठगी का सबसे बड़ा संकेत है।" } },
  money: { icon: '💸', color: '#ff7a3d',
    en: 'Asks for money', hi: 'पैसे की मांग',
    head: { en: 'Money transfer scam', hi: 'पैसे ट्रांसफ़र करवाने वाली ठगी' },
    why: { en: "No real bank, police or company asks you to transfer money to 'verify' your account, 'clear your name' or 'release' a prize.",
           hi: "कोई भी असली बैंक, पुलिस या कंपनी 'वेरिफ़िकेशन', 'नाम साफ़ करने' या 'इनाम छुड़ाने' के लिए पैसे ट्रांसफ़र करने को नहीं कहती।" } },
  credentials: { icon: '🔑', color: '#ff2e63',
    en: 'Wants your OTP / PIN', hi: 'OTP / PIN की मांग',
    head: { en: 'OTP / PIN theft attempt', hi: 'OTP / PIN चुराने की कोशिश' },
    why: { en: "Your OTP, UPI PIN, CVV and passwords are only for you. Nobody genuine, not even your bank, will ever ask for them.",
           hi: "आपका OTP, UPI PIN, CVV और पासवर्ड सिर्फ़ आपके लिए है। कोई भी असली व्यक्ति — बैंक भी — इसे कभी नहीं मांगेगा।" } },
  remote: { icon: '🖥️', color: '#ff2e63',
    en: 'Remote-control app', hi: 'रिमोट कंट्रोल ऐप',
    head: { en: 'Phone takeover attempt', hi: 'फ़ोन पर कब्ज़ा करने की कोशिश' },
    why: { en: "Apps like AnyDesk, TeamViewer or an unknown .apk let a stranger see your screen, read your OTPs and empty your bank account.",
           hi: "AnyDesk, TeamViewer या अनजान .apk ऐप से कोई अजनबी आपकी स्क्रीन देख सकता है, OTP पढ़ सकता है और खाता खाली कर सकता है।" } },
  bait: { icon: '🎁', color: '#ffb03b',
    en: 'Too good to be true', hi: 'लालच का जाल',
    head: { en: 'Prize / easy-money bait', hi: 'इनाम / आसान कमाई का लालच' },
    why: { en: "A lottery you never entered, huge cashback, 'earn ₹5,000 a day' or 'guaranteed returns' are bait. You will be asked to pay first.",
           hi: "जिस लॉटरी में आपने हिस्सा नहीं लिया, भारी कैशबैक, 'रोज़ ₹5,000 कमाएं' या 'पक्का मुनाफ़ा' — यह सब जाल है। पहले आपसे पैसे मांगे जाएंगे।" } },
  account: { icon: '🏦', color: '#ffb03b',
    en: 'Fake account alert', hi: 'नकली खाता चेतावनी',
    head: { en: 'Fake KYC / account-block scam', hi: 'नकली KYC / खाता बंद ठगी' },
    why: { en: "Banks, electricity boards and telecom companies don't block you through an SMS link or a phone call. Update KYC only at the branch or in the official app.",
           hi: "बैंक, बिजली विभाग या मोबाइल कंपनी SMS लिंक या फ़ोन कॉल से खाता बंद नहीं करते। KYC सिर्फ़ ब्रांच या आधिकारिक ऐप में अपडेट करें।" } },
  urgency: { icon: '⏰', color: '#ffb03b',
    en: 'Pressure & panic', hi: 'जल्दबाज़ी और डर',
    head: { en: 'Pressure tactic', hi: 'दबाव बनाने वाली चाल' },
    why: { en: "Scammers rush you so you don't stop to think or ask someone. A genuine organisation always gives you time.",
           hi: "ठग जल्दबाज़ी करवाते हैं ताकि आप सोचें नहीं या किसी से पूछें नहीं। असली संस्था हमेशा समय देती है।" } },
  qrtrap: { icon: '📲', color: '#ff2e63',
    en: 'UPI payment trap', hi: 'UPI भुगतान जाल',
    head: { en: "UPI 'receive money' trap", hi: "UPI 'पैसे पाने' का जाल" },
    why: { en: "You never need to scan a QR code or enter your UPI PIN to RECEIVE money. The PIN is only ever used to SEND money.",
           hi: "पैसे पाने के लिए कभी QR स्कैन करने या UPI PIN डालने की ज़रूरत नहीं होती। PIN सिर्फ़ पैसे भेजने के लिए होता है।" } },
  family: { icon: '🆘', color: '#ff2e63',
    en: 'Fake emergency', hi: 'नकली इमरजेंसी',
    head: { en: 'Fake family-emergency scam', hi: 'नकली पारिवारिक इमरजेंसी ठगी' },
    why: { en: "Scammers pretend a loved one is arrested, hurt or in trouble. Hang up and call that person yourself on the number you already know.",
           hi: "ठग कहते हैं कि आपका कोई अपना गिरफ़्तार है या मुसीबत में है। फ़ोन काटें और उसी व्यक्ति को उसके पुराने नंबर पर ख़ुद फ़ोन करें।" } },
  autopay: { icon: '🔁', color: '#ffb03b',
    en: 'Asks for automatic payments', hi: 'अपने आप पैसे कटने की अनुमति',
    head: { en: 'This is not one payment', hi: 'यह एक बार का भुगतान नहीं है' },
    why: { en: "This sets up autopay: money can leave your account again and again without asking you. Scammers hide it behind a small first payment. You can cancel any autopay in your UPI app.",
           hi: "यह ऑटोपे चालू करता है: पैसे बार-बार आपसे पूछे बिना कट सकते हैं। ठग इसे छोटे पहले भुगतान के पीछे छिपाते हैं। आप UPI ऐप में कोई भी ऑटोपे रद्द कर सकते हैं।" } },
  debt: { icon: '📢', color: '#ff7a3d',
    en: 'Threat over a loan', hi: 'लोन के नाम पर धमकी',
    head: { en: 'Loan threat', hi: 'लोन की धमकी' },
    why: { en: "RBI rules forbid recovery agents to threaten you, shame you, or trouble your family and friends. Many such messages come from illegal loan apps, or about loans you never took. If you did borrow, pay only inside the lender's own app or branch. Paying a stranger rarely ends the threats. Report them on 1930.",
           hi: "RBI के नियम वसूली एजेंट को धमकाने, बदनाम करने या आपके परिवार और दोस्तों को परेशान करने से रोकते हैं। ऐसे कई मैसेज अवैध लोन ऐप के होते हैं, या उस लोन के जो आपने लिया ही नहीं। लोन लिया हो तो सिर्फ़ कंपनी के अपने ऐप या ब्रांच में भरें। अजनबी को पैसे देने से धमकियाँ कम ही रुकती हैं। 1930 पर शिकायत करें।" } },
  disguise: { icon: '🎭', color: '#ff2e63',
    en: 'Letters are hidden or swapped', hi: 'अक्षर छिपाए या बदले गए हैं',
    head: { en: 'Someone disguised this message', hi: 'इस मैसेज को छिपाकर लिखा गया है' },
    why: { en: "Some words hold invisible characters, or letters from another alphabet that only look right. People don't type like that. It is done to get past scam checks.",
           hi: "कुछ शब्दों में न दिखने वाले निशान हैं, या दूसरी लिपि के मिलते-जुलते अक्षर हैं। लोग ऐसे नहीं लिखते। ऐसा ठगी की जाँच से बचने के लिए किया जाता है।" } },
  wording: { icon: '🔎', color: '#ffb03b',
    en: 'Reads like a scam', hi: 'ठगी जैसी भाषा',
    head: { en: 'It reads like scams people reported', hi: 'यह रिपोर्ट हुई ठगी जैसा लिखा है' },
    why: { en: "No single trick stood out, but the wording is close to scam messages people have reported. It may still be honest. Check with the sender on a number you already have.",
           hi: "कोई एक चाल साफ़ नहीं दिखी, पर भाषा उन ठगी मैसेज जैसी है जो लोगों ने रिपोर्ट किए हैं। यह सही भी हो सकता है। भेजने वाले से उस नंबर पर पूछें जो आपके पास पहले से है।" } },
  link: { icon: '🔗', color: '#ff2e63',
    en: 'Dangerous link', hi: 'ख़तरनाक लिंक',
    head: { en: 'Phishing link', hi: 'फ़िशिंग लिंक' },
    why: { en: "This link copies a real website's name or hides where it goes. Fake sites steal your bank login, card number and OTP.",
           hi: "यह लिंक किसी असली वेबसाइट की नक़ल है या असली पता छिपाता है। नकली साइट आपका बैंक लॉगिन, कार्ड नंबर और OTP चुरा लेती है।" } }
};

/* [tactic, weight, pattern, neg?] */
RK.PATTERNS = [
  // ---------- UPI receive trap ----------
  ['qrtrap', 5.5, "(?:scan|enter (?:your )?(?:upi )?pin|approve)[^.?!\\n]{0,40}(?:receive|get|credit|refund|cashback|prize|accept)|to receive (?:the )?(?:money|payment|amount|refund|cashback)|accept (?:the |my )?(?:collect )?(?:request|payment request)|पैसे\\s*पाने\\s*के\\s*लिए|paise? (?:paane|lene) ke liye (?:scan|pin)"],

  // ---------- authority ----------
  ['authority', 5.0, "digital(?:ly)?\\s*arrest|डिजिटल\\s*अरेस्ट|डिजिटल\\s*गिरफ़?्तारी"],
  ['authority', 2.6, "\\b(?:cbi|c\\.b\\.i\\.?|enforcement directorate|narcotics|ncb|customs (?:department|officer|office)|crime branch|cyber ?(?:cell|crime) (?:officer|department|police|branch)|(?:mumbai|delhi|bangalore|bengaluru|hyderabad) police|police (?:officer|station|inspector|headquarters)|income ?tax (?:department|officer)|trai\\b|rbi officer|supreme court|high court|court notice|interpol)"],
  ['authority', 3.6, "arrest warrant|warrant (?:has been|is|was) issued|you (?:will|are going to|shall) be arrested|(?:a )?case (?:has been |is )?(?:registered|filed) against you|fir (?:has been |is )?(?:filed|registered|lodged)|money laundering|(?:drugs?|mdma|narcotics) (?:were|was|have been|has been) found|illegal (?:items|parcel|drugs|documents)|(?:aadhaar|aadhar|pan)(?: card)? (?:is|was|has been) (?:used|linked|misused|involved)\\b(?! (?:for|in) e-?kyc)"],
  ['authority', 1.6, "\\bi am (?:in|from) the (?:army|military|air force|navy)|\\b(?:army|cisf|crpf|bsf) (?:officer|jawan|man|person)\\b"],
  ['authority', 1.2, "\\b(?:fedex|dhl|blue ?dart|courier)\\b[^.?!\\n]{0,40}\\bparcel\\b|\\bparcel\\b[^.?!\\n]{0,40}(?:seized|held|customs|illegal)"],
  ['authority', 3.2, "गिरफ़्तार|गिरफ्तार|giraf?taa?r|arrest kar (?:liya|lenge|denge)|वारंट|सीबीआई|मनी\\s*लॉन्ड्रिंग|केस\\s*दर्ज|ड्रग्स\\s*(?:मिले|मिला)|पुलिस\\s*(?:स्टेशन|अधिकारी|से\\s*बोल)"],

  // ---------- secrecy / isolation ----------
  ['secrecy', 3.6, "(?:do ?n[o']?t|never|must not) (?:tell|inform|discuss (?:this|it)? ?with|talk to) (?:anyone|anybody|your family|family|anyone else|your bank|the bank|your children|relatives)"],
  ['secrecy', 3.6, "(?:do ?n[o']?t|never|must not) (?:disconnect|hang up|cut|end) (?:the |this )?(?:call|phone|line)|stay on (?:the |this )?(?:video )?call|keep (?:your |the )?(?:camera|video) on|(?:strictly |highly )?confidential (?:matter|case|investigation)|national secret|under (?:digital )?surveillance|(?:go|move) to (?:a |an )?(?:private|separate|empty|closed) room|lock (?:the|your) (?:room|door)"],
  ['secrecy', 3.6, "किसी\\s*(?:को|से)\\s*(?:भी\\s*)?(?:मत|ना|न)\\s*(?:बताना|बताएं|बताइए|बताएँ|कहना)|kisi (?:ko|se) (?:bhi )?(?:mat|na) (?:batana|bataye|bataiye|bataana|kehna)|(?:फ़ोन|फोन|कॉल)\\s*(?:मत|ना)\\s*(?:काटना|काटें|काटिए)|(?:phone|call) (?:mat|na) (?:katna|kaatna|kaatiye|katiye)|कैमरा\\s*(?:चालू|ऑन)\\s*(?:रखें|रखो|रखिए)"],

  // ---------- money ----------
  ['money', 2.6, "\\b(?:transfer|send|deposit|pay|remit)\\b[^.?!\\n]{0,40}(?:money\\b|amount\\b|funds\\b|\\brs\\b\\.?|₹|\\binr\\b|rupees|lakh|\\d{4,}|\\bupi\\b|this (?:number|account))", true],
  ['money', 2.6, "\\b(?:verification|security|processing|registration|refundable|clearance|release|delivery|customs|tax|gst|activation|insurance) (?:fee|fees|amount|deposit|charges?)\\b"],
  ['money', 2.4, "\\b(?:need|want|send me) (?:₹|rs\\.? ?|inr ?)[\\d,]{3,}|need (?:money|cash|funds) urgently"],
  ['money', 4.2, "safe (?:rbi |government |secure )?account|rbi (?:safe|secure|verification)? ?account|government (?:safe |escrow )?account|escrow account|(?:secret|special) (?:supervision|verification) account"],
  ['money', 2.0, "gift ?cards?|google play (?:gift )?card|amazon (?:pay )?gift|\\bbitcoin\\b|\\bcrypto(?:currency)?\\b|\\busdt\\b"],
  ['money', 2.6, "(?:रुपये|रुपए|पैसे|₹\\s*[\\d,]+)\\s*(?:ट्रांसफ़र|ट्रांसफर|भेजें|भेजो|भेजिए|जमा)\\s*(?:करें|करो|कीजिए|कर\\s*दो)?|ट्रांसफ़?र\\s*(?:करें|करो|कीजिए|कर\\s*दो)"],
  ['money', 2.6, "पैसे\\s*(?:ट्रांसफ़र|ट्रांसफर|भेजो|भेजें|भेजिए|जमा)|paise? (?:transfer|bhejo|bhejiye|bhej do|jama)|transfer kar(?:o|iye|na|en|ein| do)|शुल्क\\s*जमा|फ़?ीस\\s*जमा|fee?s? jama"],

  // ---------- credentials ----------
  ['credentials', 4.2, "\\b(?:share|tell|send|give|read out|read|enter|provide|confirm|forward)\\b[^.?!\\n]{0,25}\\b(?:otp|o\\.t\\.p|one[ -]time password|upi pin|atm pin|m-?pin|\\bpin\\b|cvv|password|card number|card details|net ?banking (?:id|password|details))", true],
  ['credentials', 4.2, "(?:ओटीपी|otp|पिन|pin)\\s*(?:बताएं|बताइए|बताओ|बता\\s*दो|भेजें|भेजो|शेयर|batao|bataiye|bata do|bata dijiye|bhejo|bhej do|share karo|share kar|daalo|dalo|daaliye)"],

  ['credentials', 3.0, "(?<=(?:otp|code|money|₹|rs\\.?|amount|payment|upi)[^.?!\\n]{0,40})(?:sent|came|went|transferred)[^.?!\\n]{0,40}(?:by|in) mistake"],
  ['money', 3.0, "(?:sent|transferred|paid|credited)[^.?!\\n]{0,30}(?:₹|rs\\.?|money|amount|\\d{3,})[^.?!\\n]{0,30}(?:by|in) mistake"],
  ['authority', 1.0, "\\b(?:customer (?:care|support|service)|helpdesk|help desk|support team)\\b"],
  ['account', 1.5, "process (?:your |the )?refund|refund (?:is |has been )?(?:pending|ready|initiated|approved)"],

  // ---------- remote access ----------
  ['remote', 4.2, "\\b(?:anydesk|any desk|teamviewer|team viewer|quick ?support|rustdesk|airdroid|ultraviewer|screen ?share|share (?:your |the )?screen)\\b|एनीडेस्क"],
  ['remote', 2.8, "\\.apk\\b|install (?:this|the|an?|our) (?:app|application|software)|download (?:this|the|our) (?:app|apk|application)"],

  // ---------- bait ----------
  ['bait', 3.2, "(?:you(?:'ve| have)|u have|aap(?:ne)?) (?:won|jeet[ae]?)|\\bwinner\\b|lottery|lucky draw|jackpot|\\bkbc\\b|kaun banega crorepati|prize money|claim (?:your )?(?:prize|reward|gift|cashback|bonus)"],
  ['bait', 2.6, "(?:earn|income|salary|kamai|kamaye)\\b[^.?!\\n]{0,30}(?:per day|daily|a day|per hour|from home|₹ ?\\d|rs\\.? ?\\d)|work from home|part[ -]time (?:job|work)"],
  ['bait', 2.6, "\\blike (?:youtube )?videos|rate (?:hotels|products|movies)|simple (?:online )?tasks?|task[ -]based|telegram (?:group|channel|par)"],
  ['bait', 3.8, "guaranteed (?:returns?|profit|income)|double (?:your|the) money|\\d{2,3}\\s?% (?:returns?|profit)|stock tips|ipo allotment|trading (?:group|tips|academy)|vip (?:group|trading)"],
  ['bait', 1.4, "free (?:iphone|gift|recharge|laptop|scooty|data)|cashback of"],
  ['bait', 0.8, "\\bcongratulations\\b|\\bcongrats\\b"],
  ['bait', 3.0, "लॉटरी|इनाम\\s*(?:जीता|जीते|मिला)|आप(?:ने)?\\s*(?:जीत|जीते)|jeet gaye|inaam|lottery lagi|घर\\s*बैठे\\s*(?:कमाएं|कमाई|कमाओ)|ghar baithe (?:kamaye|kamai|kamao|kamayein)|पक्का\\s*मुनाफ़?ा|paisa double"],

  // ---------- account / KYC ----------
  ['account', 3.0, "\\b(?:e-?kyc|kyc|k\\.y\\.c)\\b[^.?!\\n]{0,30}(?:expire|expired|pending|update|suspend|block|incomplete|verify|not updated)|update (?:your )?(?:kyc|pan|aadhaa?r)|(?:pan|aadhaa?r)(?: card)? (?:not )?(?:linked|link) (?:immediately|now|else|otherwise)"],
  ['account', 2.6, "(?:your|ur) (?:bank |sbi |hdfc |icici |axis |a\\/c |account|card|debit card|credit card|sim|number|mobile number|electricity|connection|whatsapp|paytm|wallet)\\b[^.?!\\n]{0,30}(?:blocked|block|suspended|deactivated|disconnected|closed|frozen|expire|expired|barred)"],
  ['account', 2.6, "electricity (?:bill|connection)\\b[^.?!\\n]{0,40}(?:disconnect|cut|not (?:been )?updated|pending)|(?:your|ur) power (?:will be )?(?:cut|disconnected)\\b|power will be (?:cut|disconnected)\\b|bijli (?:kat|connection|ka bill)"],
  ['account', 1.2, "(?:tax|income ?tax|gst) refund|refund (?:of|for) (?:rs\\.?|₹)"],
  ['account', 3.0, "केवाईसी|kyc (?:update|apdet) kar|खाता\\s*(?:बंद|ब्लॉक)|khata band|बिजली\\s*(?:कनेक्शन|का\\s*बिल)|(?:बंद|ब्लॉक)\\s*(?:हो|कर)\\s*(?:जाएगा|जायेगा|दिया\\s*जाएगा)|band ho (?:jayega|jaega|jaayega)|block ho (?:jayega|jaega)|kat jayega"],

  // ---------- urgency ----------
  ['urgency', 1.3, "\\b(?:immediately|urgent(?:ly)?|right now|asap|within (?:\\d+|24|two|one|few) (?:hours?|hrs|minutes?|mins)|today itself|last (?:chance|warning|reminder|date)|final (?:notice|warning|reminder)|act now|before (?:midnight|tonight)|expires? today)\\b"],
  ['urgency', 2.0, "(?:will be|is being|has been|shall be|is getting|will get) (?:blocked|suspended|deactivated|disconnected|terminated|frozen|closed|cancelled|barred)"],
  ['urgency', 1.2, "limited (?:seats|slots|offer|period|time)|only (?:today|few seats)"],
  ['urgency', 1.5, "legal action|penalty of|fine of|police action|non-?bailable"],
  ['urgency', 1.5, "तुरंत|turant|abhi (?:ke abhi|turant)|जल्दी\\s*करें|आज\\s*ही|aaj hi|24\\s*घंटे|अंतिम\\s*चेतावनी|कानूनी\\s*कार्रवाई"],

  // ---------- family emergency ----------
  ['family', 4.2, "(?:your|ur) (?:son|daughter|husband|wife|child|kid|brother|sister|father|mother|grandson|granddaughter)\\b[^.?!\\n]{0,40}(?:arrested|accident|hospital|custody|caught|police station|in trouble|kidnapp?ed|detained)"],
  ['family', 3.0, "\\b(?:mummy|mumma|mom|papa|dad|maa)\\b[^.?!\\n]{0,30}(?:trouble|help me|urgent|accident|new number)|this is my new number|my phone (?:is )?(?:broken|lost)[^.?!\\n]{0,30}(?:send|need)"],
  ['family', 4.2, "आपका\\s*(?:बेटा|बेटी|पति|पोता|भाई)[^।.]{0,40}(?:गिरफ़्तार|गिरफ्तार|पकड़ा|हादसा|अस्पताल|थाने)|aapka (?:beta|beti|pati|pota|bhai)[^.]{0,40}(?:arrest|pakda|giraftar|accident|hospital|thane)"]
];

/* Real OTP / alert messages look like this: they are information, not an attack */
RK.OTP_DELIVERY = /\b\d{4,8}\b[^.\n]{0,40}\b(?:is (?:your|the) )?(?:otp|one[ -]time password|verification code|login code)\b|\b(?:otp|verification code)\b[^.\n]{0,30}\b(?:is|:)\s*\d{4,8}\b/i;

/* A message that carries a code to you: the word and the digits side by side, in English, Hinglish or Hindi. */
RK.CODE_MESSAGE = /(?:\b(?:otp|code|password)\b|ओटीपी|कोड)[^.।\n\d]{0,24}(?<!\d)\d{4,8}(?!\d)|(?<!\d)\d{4,8}(?!\d)[^.।\n\d]{0,24}(?:\b(?:otp|code)\b|ओटीपी|कोड)/i;

RK.NEGATION = /(?:\bnever|\bnot|\bdon'?t|\bdo not|\bno one should|\bkabhi(?: bhi)?(?: na)?|\bmat|नहीं|कभी\s*न|मत)\s*(?:ever\s*)?$/i;

/* Brands that scammers copy, with their real domains */
RK.BRANDS = {
  shortlinks: ['kotk.in', 'sihub.in', 'hdfcbk.io'], // used in real bank alerts
  sbi: ['sbi.co.in', 'onlinesbi.sbi', 'sbi.com', 'onlinesbi.com', 'sbicard.com', 'yonobusiness.sbi', 'sbi'],
  hdfc: ['hdfcbank.com', 'hdfc.com', 'hdfcbank.net'],
  icici: ['icicibank.com', 'icici.com', 'icicidirect.com'],
  axis: ['axisbank.com'], kotak: ['kotak.com'], pnb: ['pnbindia.in'], canara: ['canarabank.com'],
  paytm: ['paytm.com', 'paytm.in', 'paytmbank.com'], phonepe: ['phonepe.com', 'phone.pe'], federalbank: ['federalbank.co.in'], indusind: ['indusind.com'], idfc: ['idfcfirstbank.com'], bankofbaroda: ['bankofbaroda.in'], unionbank: ['unionbankofindia.co.in'], bses: ['bsesdelhi.com'], mahadiscom: ['mahadiscom.in'], bhim: ['bhimupi.org.in'],
  amazon: ['amazon.in', 'amazon.com', 'amzn.in', 'amzn.to'], flipkart: ['flipkart.com', 'fkrt.it'],
  incometax: ['incometax.gov.in'], aadhaar: ['uidai.gov.in'], uidai: ['uidai.gov.in'],
  indiapost: ['indiapost.gov.in'], npci: ['npci.org.in'], irctc: ['irctc.co.in'], epfo: ['epfindia.gov.in'],
  whatsapp: ['whatsapp.com', 'wa.me'], google: ['google.com', 'google.co.in', 'goo.gl'],
  airtel: ['airtel.in', 'airtel.com'], jio: ['jio.com'], vodafone: ['myvi.in'],
  fedex: ['fedex.com'], dhl: ['dhl.com'], bluedart: ['bluedart.com'],
  netflix: ['netflix.com'], trai: ['trai.gov.in'], rbi: ['rbi.org.in'], kbc: [],
  bescom: ['bescom.co.in'], tatapower: ['tatapower.com', 'tatapower-ddl.com'], igl: ['iglonline.net'], adani: ['adanielectricity.com', 'adani.com'],
  microsoft: ['microsoft.com'], apple: ['apple.com'], instagram: ['instagram.com'], facebook: ['facebook.com']
};
RK.SHORTENERS = ['bit.ly', 'tinyurl.com', 't.ly', 'cutt.ly', 'rb.gy', 'is.gd', 'shorturl.at', 'tiny.cc', 'ow.ly', 'goo.gl', 's.id', 'v.gd', 'shorte.st', 'rebrand.ly', 'bitly.ws', 'tny.im', 'u.to'];
RK.BAD_TLDS = ['xyz', 'top', 'buzz', 'icu', 'vip', 'click', 'loan', 'win', 'bid', 'tk', 'ml', 'ga', 'cf', 'gq', 'rest', 'cyou', 'sbs', 'lol', 'pw', 'work', 'support', 'help', 'live', 'online', 'site', 'club', 'shop', 'store', 'fun', 'monster', 'country', 'zip', 'mov', 'cam', 'quest', 'cfd', 'bond'];
RK.TLDS = 'com|in|net|org|co|gov|edu|io|app|me|info|biz|ly|gl|cc|to|it|us|uk|ru|cn|ws|pw|ai|sbi|' + RK.BAD_TLDS.join('|');
RK.LURE_WORDS = /kyc|verify|verif|update|secure|login|signin|reward|refund|gift|bonus|claim|free|support|helpdesk|account|wallet|kbc|lottery|prize|cashback|bank|customer|care|unlock|reactivat|block/;

/* Official helplines (India) — shown in every warning */
RK.HELP = {
  en: [
    ['📞', '1930', 'National Cyber Crime Helpline — call at once if money was taken'],
    ['🌐', 'cybercrime.gov.in', 'Report the fraud online'],
    ['📵', 'sancharsaathi.gov.in', "Report the number on 'Chakshu' so it gets blocked"]
  ],
  hi: [
    ['📞', '1930', 'राष्ट्रीय साइबर क्राइम हेल्पलाइन — पैसे कटे हों तो तुरंत कॉल करें'],
    ['🌐', 'cybercrime.gov.in', 'ऑनलाइन शिकायत दर्ज करें'],
    ['📵', 'sancharsaathi.gov.in', "'चक्षु' पर नंबर की शिकायत करें ताकि वह बंद हो"]
  ]
};
