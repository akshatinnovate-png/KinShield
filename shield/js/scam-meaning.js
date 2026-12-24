/* What a message is doing, not which exact words it uses.
   Scammers misspell on purpose ("dlsconnect", "immediatly", "W0n", letters from other alphabets), so every word is
   matched to an idea with room for typos, in English, Hindi and Hinglish. Then a few plain rules look at which ideas come
   together: a threat to cut something off + a mobile number or a strange link is a scam however it is spelled.
   Each rule names the reason shown to the person. Tuned on half of 1,924 scam texts reported in India; scored on the other half. */
(function (root) {
  'use strict';
  const RK = root.RK = root.RK || {};
  const w = s => s.trim().split(/\s+/);
  const IDEAS = {
    service: w('electricity electric power bijli bijlee light connection account accounts acc ac khata khaata netbanking internetbanking banking card cards debit credit sim simcard number kyc ekyc pan pancard aadhaar aadhar adhar yono wallet paytm phonepe gpay whatsapp document documents service services bank sbi hdfc icici axis kotak pnb बिजली खाता कार्ड सिम केवाईसी दस्तावेज कनेक्शन'),
    loss: w('cut disconnect disconnected disconnection block blocked blocking suspend suspended suspension suspend deactivate deactivated deactivation close closed expire expired expiring terminate terminated freeze frozen barred hold stopped inactive cancelled discontinue discontinued restricted band kat katega kaat बंद काट ब्लॉक निलंबित'),
    lack: w('update updated updation upgrade verify verification pending incomplete submit reactivate link unverified अपडेट सत्यापन'),
    click: w('click clik tap open visit login register apply download install link website form apk क्लिक लिंक डाउनलोड'),
    call: w('call contact cal phone whatsapp message helpline customercare sampark कॉल संपर्क फोन फ़ोन'),
    office: w('officer office electricity customer care helpline support department manager executive helpdesk adhikari अधिकारी कार्यालय हेल्पलाइन'),
    now: w('immediately immediate urgent urgently today tonight now turant abhi within hours tonite तुरंत आज अभी'),
    prize: w('won winner winning lottery prize award awarded jackpot lucky draw selected congratulations congrats crore crores million jeeta jeete jeet inam inaam इनाम लॉटरी जीते'),
    points: w('points reward rewards cashback voucher bonus coupon gift'),
    redeem: w('redeem claim avail collect encash withdraw credited receive expire'),
    loan: w('loan loans preapproved approved sanctioned yojana लोन ऋण'),
    fund: w('fund funds donation charity invest investor investment beneficiary inheritance'),
    job: w('job jobs hiring vacancy salary part-time parttime earn earning income recruitment naukri नौकरी'),
  };
  const EXACT = new Set(w('cut ac acc pan sim sbi hdfc icici axis pnb kat light hold band number link open form call phone won now today within hours lucky draw gift job jobs earn power card cards cal tap care office million crore bank close closed fund funds loan loans award draw points visit night abhi jeet inam kyc yono gpay paytm credit debit claim update avail service connection'));
  const LOOK = { 'а': 'a', 'е': 'e', 'о': 'o', 'р': 'p', 'с': 'c', 'х': 'x', 'у': 'y', 'і': 'i', 'ѕ': 's', 'ј': 'j', 'ԁ': 'd', 'ո': 'n', 'α': 'a', 'ο': 'o', 'ν': 'v', 'ρ': 'p', 'ı': 'i', 'ɡ': 'g', 'ḳ': 'k' };
  // letters that only look like English ones, bold/fancy alphabets, invisible characters
  const plain = t => t.normalize('NFKC').normalize('NFD').replace(/[\u0300-\u036f]/g, '').normalize('NFC').replace(/[\u00ad\u200b-\u200f\u2060\ufeff]/g, '').replace(/[а-яіѕјԁոανορıɡḳ]/g, c => LOOK[c] || c);
  const leet = t => (/[a-z]/i.test(t) && /[a-z][013457@$]|[013457@$][a-z]/i.test(t) && !/^\d+[a-z]{1,2}$/i.test(t) ? t.replace(/0/g, 'o').replace(/1/g, 'i').replace(/3/g, 'e').replace(/4/g, 'a').replace(/5|\$/g, 's').replace(/7/g, 't').replace(/@/g, 'a') : t);

  function near(a, b, max) { // edit distance with swaps, stopping early
    if (Math.abs(a.length - b.length) > max) return false;
    let p2 = [], p = Array.from({ length: b.length + 1 }, (_, i) => i);
    for (let i = 1; i <= a.length; i++) {
      const c = [i]; let low = i;
      for (let j = 1; j <= b.length; j++) {
        let v = Math.min(p[j] + 1, c[j - 1] + 1, p[j - 1] + (a[i - 1] === b[j - 1] || (/[il1]/.test(a[i - 1]) && /[il1]/.test(b[j - 1])) ? 0 : 1));
        if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) v = Math.min(v, p2[j - 2] + 1);
        c.push(v); if (v < low) low = v;
      }
      if (low > max) return false;
      p2 = p; p = c;
    }
    return p[b.length] <= max;
  }
  const BY = new Map(), LONG = [];
  for (const [idea, list] of Object.entries(IDEAS)) for (const x of list) {
    if (!BY.has(x)) { BY.set(x, new Set()); if (x.length >= 6 && !EXACT.has(x) && /^[a-z]/.test(x)) LONG.push(x); }
    BY.get(x).add(idea);
  }
  const memo = new Map();
  function ideasOf(word) {
    if (memo.has(word)) return memo.get(word);
    let got = BY.get(word) || null;
    if (!got && word.length >= 6 && /^[a-z]+$/.test(word)) { const hit = LONG.find(x => x[0] === word[0] && near(word, x, x.length >= 9 ? 2 : 1)); if (hit) got = BY.get(hit); }
    if (memo.size > 5000) memo.clear();
    memo.set(word, got); return got;
  }

  const MOBILE = /(?:\+?91[\s-]?|\b0)?\b[6-9]\d{4}[\s-]?\d{5}\b/;
  RK.plain = plain;
  /** Ideas in the text, with the words that carried them. */
  RK.ideas = function (text) {
    const t = plain(text).toLowerCase().replace(/\ba\s?\/\s?c\b/g, ' account ').replace(/k\s?\.\s?y\s?\.\s?c/g, 'kyc').replace(/net[ -]?bank\w*/g, 'netbanking').replace(/\bpan[ -]?card/g, 'pancard').replace(/[_\-/|*.,:;!?()"'’]+/g, ' ');
    const out = {};
    const words = t.split(/\s+/).filter(x => x && x.length < 31);
    words.forEach((raw, k) => {
      let got = ideasOf(leet(raw));
      const next = words[k + 1], pair = next && raw.length + next.length > 8 && raw + next; // "dis connected", "sus-pended"
      if (!got && pair && BY.has(pair)) got = BY.get(pair);
      if (got) for (const i of got) (out[i] = out[i] || []).push(raw);
    });
    return out;
  };

  RK.isReceipt = t => /\b(?:debited|credited|spent|withdrawn|deducted|deposit(?:ed)?|paid|sent (?:rs|inr|₹)|transaction (?:number|id|of)|as requested|has been (?:sent|dispatched|delivered|granted|received|activated)|received (?:rs|inr|₹)|received from|(?:transfer|payment)\b(?:[^.\n]|\.\d){0,90}\b(?:successful|completed)|(?:credit|debit|jama|transfer|received|complete) (?:ho|hua|hui|hue|kiya|kar diya))\b|(?:जमा|क्रेडिट|डेबिट|प्राप्त|सफल) (?:हु[आईए]|किया|की ग|हो ग|रहा)/i.test(t)
    && /\d/.test(t) && !/\bclick|kyc|suspend|can be|will be credited|register|download now|withdraw now|claim/i.test(t);

  /* Is anyone asking for something here? Sentences that forbid it ("never share", "kisi ko na bataye", "किसी को न बताएँ") are taken out first.
     No \b next to Hindi letters: JavaScript does not see them as letters. */
  const FORBID = [/\b(?:never|not|don'?t|no one should|nobody should)\b[^.।!?\n]{0,14}\b(?:share|send|tell|forward|read|give|disclose|reveal|enter)\b[^.।!?,\n]*/gi, /\b(?:na|naa|nahi|nahin|mat)\s+(?:bata|bhej|share|de|dijiye|dein)\w*(?:\s+kar\w*)?/gi, /\bshare\s+(?:na|naa|nahi|nahin|mat)\s+\w+/gi, /(?:^|\s)(?:न|ना|नहीं|मत)\s+(?:बता|भेज|दे|दो|दीजि|शेयर|साझा)\S*(?:\s+कर\S*)?/g, /(?:शेयर|साझा)\s+(?:न|ना|नहीं|मत)\s+\S+/g, /\bshare\s+kar(?:ne|na)\b|शेयर\s+करने/gi];
  const ASK = /\b(?:share|send|tell|forward|give|reply|read (?:it|me|out|the)|bata(?:o|na|ye|iye|iyega| do| de| dijiye)|bhej(?:o|na|iye| do| de| dijiye)|share kar(?:o|e|ein|iye| do| dijiye))\b|(?:बता|भेज)(?:ओ|ो|इए|िए|एं|एँ|ें|\s+(?:दो|दें|दीजिए))|शेयर\s+कर(?:ो|ें|\s+दो)/i;
  const asking = t => ASK.test(FORBID.reduce((x, r) => x.replace(r, ' '), t)) || /\b(?:except|only (?:to|with)|other than)\b[^.\n]{0,20}\b(?:our|us|me|officer|agent|executive)\b/i.test(t);
  /** True for a message that only tells you something: nobody to call, no link, no request, no threat, no "keep it from your family". */
  RK.justInfo = t => !/(?:https?:\/\/|www\.)/i.test(t) && !MOBILE.test(t) && !asking(t)
    && !/(?:^|[.!,।;:]\s*|\b(?:and|then|now|please|kindly|must)\s+)(?:transfer|pay|deposit|send)\b/i.test(t.replace(/^[^.:]{0,40}:\s*/, ' '))
    && !/\b(?:family|wife|husband|son|daughter|parents?|children|police|arrest\w*|block\w*|suspend\w*|closed?|frozen|warna|band ho)\b|परिवार|पुलिस|बंद|वरना|नहीं तो/i.test(t);

  /** Extra signs, as [tactic, weight, words]. urls: what analyzeUrl said about each link. */
  RK.meaning = function (text, urls) {
    const t = plain(text), i = RK.ideas(text), has = k => !!i[k], out = [];
    const strange = urls.some(u => !u.official), allOwn = urls.length > 0 && !strange;
    const mobile = MOBILE.exec(t.replace(/[^\s@]{1,64}@\S+/g, ' ')), ph = mobile ? mobile[0].trim() : '';
    const add = (id, pts, ...words) => out.push([id, pts, words.filter(Boolean).join(' … ').slice(0, 60)]);
    const first = k => (i[k] || [''])[0];
    const you = /\b(?:your|you|ur|u|aap|aapk[aieo]|apk[aieo]|dear|customer|consumer|user)\b|आप|ग्राहक|उपभोक्ता/i.test(t);
    // "this has happened" (a receipt) is not "this will happen unless you act"
    const receipt = RK.isReceipt(t);
    // a real alert says "SMS BLOCK to…" or gives an 1800 number; a fake one gives a mobile number to call
    if (receipt && /(?:not you|not done|did ?n[o']t|dispute|cancel|refund|report)[^\n]{0,40}\bcall\b\D{0,24}(?:\+?91[\s-]?|0)?[6-9]\d{4}[\s-]?\d{5}\b/i.test(t)) add('authority', 4.6, 'call', ph);
    const own = /\b(?:official|own) (?:app|website)|\b(?:nearest|your|home) branch|do not (?:click|share)|don'?t (?:click|share)|\bapp\b(?! *link)/i.test(t) && !strange && !ph;

    if (you && has('service') && has('loss') && !receipt && !own && !allOwn) {
      if (ph && (has('call') || has('office'))) { add('account', 3.4, first('service'), i.loss[0]); add('authority', 2.4, first('office') || first('call'), ph); }
      else if (strange || has('click')) add('account', 4.2, first('service'), i.loss[0], first('click'));
      else if (has('lack') && (has('now') || has('call'))) add('account', 3, first('service'), i.loss[0], first('lack'));
      else if (has('now')) add('account', 2.2, first('service'), i.loss[0], first('now'));
    } else if (you && has('service') && has('lack') && !receipt && !own && !allOwn && (has('click') || strange || ph) && /kyc|pan|a\/?c|account|yono|netbank|sim|bill|document/i.test(t)) add('account', 3, first('service'), first('lack'), first('click') || ph);
    if (ph && /\b(?:electricity|bijli|power|bank|kyc|sim|customer ?care|help ?line|support)\b[^.\n]{0,40}\b(?:officer?|care|number|no|department|helpline)\b|(?:officer?|adhikari|customer ?care|help ?line)\b[^\n]{0,60}[6-9]\d{4}[\s-]?\d{5}/i.test(t) && !receipt && !out.some(o => o[0] === 'authority')) add('authority', 2.4, first('office'), ph);
    if (has('points') && has('redeem') && (strange || has('click')) && !allOwn && !receipt) add('bait', 3.4, first('points'), first('redeem'), first('click'));
    if (has('loan') && /pre-?approv|approved|sanction|selected|accepted|instant|yojana|eligible|apply|ब्याज|मुक्त|no (?:paperwork|document)|(?:security|collateral)-?\s?free/i.test(t) && (strange || ph || has('click') || you) && !receipt) add('bait', strange || ph || has('click') ? 3 : 2.2, first('loan'));
    if ((has('prize') || /\bhas got you\b/i.test(t)) && /\b(?:claim|send|contact|email|mail|call|click|collect)\b|भेज|संपर्क|कॉल/i.test(t) && /crore|lakh|lac|million|\$|usd|₹|rs\b|pounds?|dollars?|iphone|car\b|award|lottery|prize|रुपये|लाख/i.test(t) && !receipt) add('bait', 4, first('prize'), 'claim');
    if (/\b(?:free|muft)\b|फ्री|फ़्री|मुफ्त|मुफ़्त/i.test(t) && /recharge|rich?arge|laptop|mobile|phone|data|gift|रिचार्ज|लैपटॉप|मोबाइल|डेटा/i.test(t) && (has('click') || strange) && !allOwn) add('bait', 3, 'free offer', first('click'));
    if (has('fund') && (/\b(?:contact|email|e-mail|mail|reply|whatsapp)\b/i.test(t) || /[^\s@]{1,64}@\S{1,80}\.\w/.test(t)) && /million|charity|donat|invest/i.test(t)) add('bait', 3.4, first('fund'));
    if (has('job') && (ph || strange || /whats ?app|telegram/i.test(t)) && /\b(?:salary|earn|income|per (?:day|month)|daily|\d+ ?k|rs\.?|₹)/i.test(t)) add('bait', 3, first('job'), first('call') || ph);
    if (/\b(?:send|provide|share|reply with|submit|fill)\b[^\n]{0,60}\b(?:name|age|address|add|occu\w*|account|details)\b/i.test(t) && (has('prize') || has('fund') || strange)) add('credentials', 2.6, 'personal details');
    if (/\b(?:litigation|legal (?:case|notice|action)|court (?:case|notice)|fir|warrant|panel court)\b[^\n]{0,60}\b(?:against you|filed|section|your)\b/i.test(t)) add('authority', 3.2, 'legal case', ph);
    if (/\b(?:amount|money|payment|rs\.?|₹|inr|a\/?c|account|paytm|wallet)\b[^\n]{0,60}\b(?:can be|will be|is ready to be|to be) (?:successfully )?(?:credited|received|transferred|processed)\b|\bselected for\s*(?:rs|₹|inr)|(?:rs\.?|₹|inr)\s?[\d,]+[^\n]{0,40}\b(?:is|are) (?:transferred|credited)[^\n]{0,60}\b(?:register|download)|\b(?:received?|credited)\b[^\n]{0,60}\busing this link/i.test(t) && (strange || has('click') || /check now|register|download|withdraw/i.test(t))) add('bait', 3.4, 'money waiting for you');
    if (/\btower\b/i.test(t) && /\b(?:plot|land|jam[ie]+n|zameen|khet|chh?at|roof|rent|kiraya|advance|adv)\b/i.test(t) && /\b(?:lakh|lac|rent|kiraya|advance|adv|fees?)\b/i.test(t)) add('bait', 4, 'mobile tower on your land');
    if (/(?:deliver|parcel|package|shipment|courier|consignment)/i.test(t) && strange && /(?:address|re-?schedule|fee|charge|pay|confirm|update|failed|unable|could not|incomplete)/i.test(t)) add('account', 3, 'delivery problem', urls.find(u => !u.official).host);
    // "a code came to your phone, tell me": nobody honest needs a code that was sent to you, except a driver or delivery person at your door
    if (/\b(?:otp|code|password)\b|ओटीपी|कोड/i.test(t) && /(?:^|\D)\d{4,8}(?!\d)|\b(?:sent|received|came|aaya|aya|aayi)\b|आया/i.test(t) && asking(text) && !/parcel|deliver|order|pick-?up|ride|driver|cab\b|coupon|promo|discount|\boff\b|courier|पार्सल|डिलीवर|ऑर्डर|कूरियर|कुरियर/i.test(t)
      && /(?:\b(?:share|send|tell|forward|give|reply|read|bata|bhej)\w*\b[^.।\n]{0,50}\b(?:otp|code|it|back)\b|\b(?:otp|code)\b[^\n]{0,70}\b(?:bata|bhej|send|tell|share|read|forward|reply)\w*|(?:ओटीपी|कोड)[^\n]{0,70}(?:बता|भेज))/i.test(FORBID.reduce((x, r) => x.replace(r, ' '), text))) add('credentials', 4.2, 'asks for a code sent to you');
    // "I sent you money by mistake, return it": the credit is often fake, or stolen from someone else
    if (/(?:credited|transfer\w*|sent|deposited|paid|received|jama|bhej\w*|aa gaya|जमा|भेज|ट्रांसफर)[^\n]{0,80}(?:mistake|by error|wrong|galti|ग़लती|गलती)|(?:mistake|galti|ग़लती|गलती)[^\n]{0,80}(?:credited|transfer\w*|sent|deposited|jama|bhej\w*|जमा|भेज|चल[ेा] ग)/i.test(t)
      && /\b(?:return|send (?:it|the money|me)? ?back|refund|wapas|vapas|lauta\w*)\b|वापस|लौटा/i.test(t) && /\b(?:rs|inr|rupees|money|amount|paise|paisa|upi|account)\b|₹|रुपये|पैसे/i.test(t)) add('money', 3, 'sent by mistake, return it');
    // loan-app blackmail. A lender may remind you and may go to court; nobody may threaten jail in a text or call the people you know
    if (/\b(?:loans?|emi|dues?|over ?due|outstanding|repay\w*|debts?|borrow\w*|credit card (?:bill|payment|dues)|instal?ments?|karz\w*|udhaa?r|kist)\b|लोन|ऋण|कर्ज|क़र्ज|किस्त|उधार/i.test(t) && !receipt && !/\b(?:we (?:will )?never|report (?:it |them )?(?:to|on) 1930|rbi kehta)\b/i.test(t)) {
      const unpaid = /\b(?:not (?:been )?(?:paid|pay\w*|repa\w*|return\w*|clear\w*)|(?:did ?n[o']?t|have ?n[o']?t|has ?n[o']?t|never|no) (?:paid|pay|repa\w*|make the payment|payment|response|clear\w*)|fail\w* to (?:re)?pay|you fail\w*|you cheated|unpaid|over ?due|default(?:ed|er|ing)?|(?:continuous|your) delay|(?:emi|loan|payment) (?:is )?(?:still )?pending|(?:loan|emi|payment|paisa) (?:nahi|nhi))\b|नहीं (?:भर|चुका|दिय)|बकाया/i.test(t);
      const orElse = /\b(?:otherwise|or else|warna|varna|(?:nahi|nahin|nhi) (?:to|toh)|or (?:we|your|i|our|see what)|before we|(?:re)?pay\b[^.\n]{0,25}\bnow)\b|वरना|नहीं तो/i.test(t);
      const ours = /\b(?:your|ur|every|all|sab|sabhi|saare|apk[aei]|aapk[aei]|tumhar[aei]|ter[aei])\b[^.\n]{0,14}\b(?:contacts?|relatives?|friends|family|parents|boss|gallery|references?|colleagues|neighbou?rs|rishtedar\w*|office group|photos?|pics?|pictures?)\b|\b(?:contacts? ?list|phone ?book|rishtedar\w*|(?:nude|morphed) (?:photos?|pics?|pictures?))\b|रिश्तेदार|(?:आपकी|तुम्हारी|तेरी) (?:गंदी |नंगी )?(?:फ़ोटो|फोटो)|कॉन्टैक्ट/i.exec(t);
      const tells = /\b(?:(?:we|will|would|shall|going to|be)\b[^.\n]{0,24}\b(?:call\w*|message|msg|send|sent|forward\w*|inform\w*|viral|leak\w*|share|post\w*|upload\w*|tell)|(?:go|goes|make) viral|before we (?:call|message|tell)|(?:spoil|ruin) your (?:name|reputation|image)|see what happens|(?:bhej|kar|bata|laga) ?(?:denge|dunga|enge)|karenge|viral)\b|भेज (?:देंगे|दूंगा|दूँगा)|भेजी जाएगी|वायरल|कॉल कर/i.test(t);
      const law = /\b(?:lawyer|advocate|police|fir|arrest\w*|jail\w*|imprison\w*|punish\w*|warrant|criminal|legal (?:notice|department|team|has been|case|proceedings?)|section ?\d{3}|fraud case)\b|पुलिस|जेल|वकील|गिरफ़?्तार/i.exec(t);
      const come = /\b(?:home visit|(?:we|team|agents?|officers?|boys?|executive)\b[^.\n]{0,16}\b(?:visit|come|reach)\b[^.\n]{0,12}\byour (?:home|house|address|office|residence)|sending (?:our |\d+ )?(?:boys?|men|team|people|agents?)\b[^.\n]{0,12}\byour (?:home|house|office)|(?:field|collection|recovery) (?:collection )?(?:agents?|officers?|team|boys?|executive))\b|\bghar (?:aay?enge|bhej\w*)\b|घर (?:आएंगे|आएँगे|भेज)/i.exec(t);
      if (ours && tells && (unpaid || orElse || /\b(?:edit|nude|morphed|viral)\b|गंदी|नंगी/i.test(t))) add('debt', law ? 6.4 : 5.8, ours[0], 'loan');
      else if (/\b(?:spoil|ruin) your (?:name|reputation|image)\b/i.test(t) && (unpaid || orElse)) add('debt', 3.4, 'your name', 'loan');
      else if (law && (unpaid || orElse)) add('debt', 3.4, law[0], 'loan');
      else if (come && (unpaid || orElse)) add('debt', 2.4, come[0], 'loan');
    }
    // "pay 3,000 and get 6,000 in 4 days": no honest investment pays 30% more within weeks
    const sums = [...t.matchAll(/(\d[\d,]*(?:\.\d+)?)\s?(k|thousand|hajar|hazaa?r|lakhs?|lacs?)?\b/gi)].map(m => [+m[1].replace(/,/g, '') * ({ k: 1e3, t: 1e3, h: 1e3, l: 1e5 }[(m[2] || '')[0]?.toLowerCase()] || 1), m.index]);
    const put = /(?<!\bi |\bi'll |\bi will |\bi can )\b(?:invest\w*|pay|deposit|send|joining|lagao|lagaye|laga|put)\b/i.exec(t), back = /\b(?:get|receive|earn|withdraw|pao|paye|paaye|milenge|return\w*|profit|income|mil\w*|back|vo bhi|wo bhi)\b/i.test(t);
    const grows = put && back && sums.some(([a, i], k) => a >= 100 && Math.abs(i - put.index) < 45 && sums.slice(k + 1, k + 3).some(([b, j]) => j - i < 60 && b >= a * 1.3 && b <= a * 50));
    if ((grows && /\b(?:in|within|after|me[in]?|m)?\s?\d{0,3}\s?(?:days?|din|hours?|ghante|minutes?|mins?|weeks?)\b|\b(?:more and get|guarantee\w*|trust|instant\w*|same day|tonight|daily|double)\b/i.test(t) && !/\b(?:years?|months?|fd|fixed deposit|sip|insurance|policy|premium|cash ?back|voucher|data|gb|mb|validity|recharge|off)\b/i.test(t))
      || /\b(?:money|paisa|paise|amount|cash|payment)\b[^.\n]{0,20}\bdouble\b|\b(?:money|paisa|investment|amount) (?:will )?(?:be )?doubles?d?\b[^.\n]{0,12}\b(?:in|within)\b|\bdouble (?:deta|dega|denge|hoga|karo|kare|income|return|profit|your)\b(?! data)|\b(?:mlm|network marketing)\b[^\n]{0,60}\b(?:plan|income|joining)\b/i.test(t) && !/\bdouble (?:data|validity|points|the points|your data)\b/i.test(t)) add('bait', 3.6, 'your money back with more', put ? put[0] : '');
    // work that pays a lot for nothing, spelled to slip past filters ("h0me based J.O.B")
    const flat = leet(t.replace(/\b([A-Za-z])\.(?=[A-Za-z]\b)/g, '$1').replace(/\bh0me\b/gi, 'home'));
    if (/\b(?:home ?based|work (?:from|at) home|part ?-?time|ghar baithe|simple|easy|online)\b[^\n]{0,40}\b(?:jobs?|work|kaam|earn\w*)\b/i.test(flat) && /(?:rs\.?|₹|inr)\s?[\d,]+\s?(?:\/|per|a|every|in)?\s?-?\s?(?:day|daily|hour|din|week)\b|\bdaily\b[^\n]{0,20}\d{3,}/i.test(flat)) add('bait', 3.4, 'easy job, big pay');
    // your papers, to a stranger's WhatsApp
    if (!receipt && (ph || /\b(?:whats ?app|telegram)\b/i.test(t)) && !/\bbranch\b|\bnever\b|don'?t|\bmy (?:aadh?aa?r|pan|documents?|id)\b/i.test(t) && /\b(?:send|submit|share|forward|bhej\w*|provide)\b[^\n]{0,60}\b(?:documents?|aadh?aa?r|pan ?card|bank passbook|cancelled cheque|atm card)\b/i.test(t)) add('credentials', 2.6, 'your documents', ph || 'whatsapp');
    // "feeling alone? call me": the start of video-call blackmail
    if ((t.match(/\b(?:friendship|dat+ing|chat+ing|lonely|alone|video ?call|hot girls?|dost[iy]|masti)\b/gi) || []).length >= 2 && /\b(?:call|whats ?app|wt?sa?p|join|msg|message)\b/i.test(t) && /\b(?:friendship|dat+ing|girls?|ladki\w*)\b/i.test(t)) add('bait', 2.6, 'a stranger offering friendship');
    // an unknown website that asks you to do something is a question mark, whatever the rest says
    if (strange && !out.length && /\b(?:click|tap|register|download|withdraw|confirm|apply|log ?in|verify|update|pay|claim|activate|check (?:now|your)|install)\b|क्लिक|डाउनलोड/i.test(t)) add('link', 2.1, urls.find(u => !u.official).host);
    return out;
  };
})(typeof window !== 'undefined' ? window : globalThis);
