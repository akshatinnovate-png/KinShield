/* KinShield on the case. Someone says what happened in their own words, and this works out what is true, what is still unknown,
   which steps are left and which comes first.
     read    words -> facts, each with the words it came from. What isn't said stays unknown, never guessed. A "no" is only taken
             from the plainest sentences ("I have not paid"). Anything less sure is asked, because a wrong "no" could cost the money.
     plan    the order that lets the least harm happen while the steps are being done: harm per minute × minutes until it is stopped,
             worked out exactly over every order that is allowed, not by a fixed list.
     ask     the one question whose answer would change the plan most. None if it wouldn't change anything.
   It plans again after every answer, every step done and every new sentence. The weights are our own judgement, not measured.
   No screens, no storage, no clock: tests/case.test.cjs walks through every situation. */
(function (root) {
  'use strict';
  const O = typeof module !== 'undefined' && module.exports ? require('./origin-core.js') : root.RK.Origin;
  const MIN = 6e4, HOUR = 60 * MIN, DAY = 24 * HOUR;
  const B = '(?<![\\p{L}\\p{M}\\d])', E = '(?![\\p{L}\\p{M}\\d])', rx = (...alts) => new RegExp(`${B}(?:${alts.join('|')})${E}`.normalize('NFKC'), 'iu');
  const clean = s => String(s || '').normalize('NFKC').replace(/[\u200b-\u200f\u2060\ufeff\u00ad]/g, '').replace(/[०-९]/g, d => '०१२३४५६७८९'.indexOf(d)).replace(/[’‘]/g, "'");

  /* ---------- reading ---------- */
  const NOT = rx("not", "never", "(?:do|does|did|have|has|had|was|were|is|are|could|would|should|wo|ca|ai)n'?t", "cannot", "without", "refus\\w+", "almost", "nearly", "about to", "going to", "nahi", "nahin", "nhi", "mat", "नहीं", "नही", "मत", "वाला था", "वाली थी");
  const NO = rx("(?:i|we|he|she|they) (?:have |has |had |did |do )?(?:not|never) (?:\\w+ )?(?:paid|pay|sent|send|transfer\\w*|given|give|install\\w*|download\\w*|share\\w*|tell|told|enter\\w*)", "(?:i|we|he|she|they) (?:have|has|had|did|do)n'?t (?:\\w+ )?(?:paid|pay|sent|send|lose|transfer\\w*|given|give|install\\w*|download\\w*|share\\w*|tell|told|enter\\w*)", "^did not (?:pay|send|share|tell|give|install|download)\\b.*", "refused to (?:pay|send|share|tell|give|install)", "(?:almost|nearly) (?:paid|sent|transferred|gave|told|shared|installed)", "was about to (?:pay|send|transfer|give|tell|share|install)", "maine .{0,24}(?:nahi|nahin|nhi) \\w+", "maine .{0,24}(?:nahi|nahin|nhi)", "मैंने .{0,24}(?:नहीं|नही) [\\p{L}\\p{M}]+", "not (?:the|my) (?:otp|pin|password)");
  const IF = rx("if", "hope", "sure", "maybe", "think", "wonder", "they said", "shayad", "शायद", "unless", "agar", "अगर", "वरना", "warna", "otherwise");
  const ASKED = rx("ask(?:s|ed|ing)?(?: me| us)?", "tell(?:s|ing)? me to", "told me to", "want(?:s|ed)? me to", "says? i (?:must|have to|should)", "demand\\w*", "(?:he|she|they|caller|man|woman|person|officer|and|who|also) (?:wants?|needs?)", "asking for", "should i", "have to", "keh? (?:raha|rahi|rahe)", "bol (?:raha|rahi|rahe)", "maang? (?:raha|rahi|rahe)", "mang (?:raha|rahi|rahe)", "कह (?:रहा|रही|रहे)", "बोल (?:रहा|रही|रहे)", "माँग (?:रहा|रही|रहे)", "मांग (?:रहा|रही|रहे)", "ma?ang[ea]y?", "माँग[ेा]", "मांग[ेा]", "को कहा", "ko (?:kaha|bola)");
  const cash = /₹|rupe|\brs\b|money|pais[ae]|पैस|रुप/iu;
  const PAID = rx("(?:i|we|he|she|they|mom|mum|mummy|mother|dad|papa|father|grandma|grandmother|grandfather|dadi|nani|uncle|aunt|wife|husband|brother|sister)(?:'ve|'s| have| has| had)?(?: already| just| then| also| even)* (?:paid|sent|transferred|deposited|invested|gave)(?! me\\b| us\\b| (?:him |them |her )?(?:the |my |our |his )(?:otp|pin|card|phone|password|aadhaar|details))", "(?:already|just|and|then|have|has|had) (?:paid|sent|transferred|deposited)(?! me| us)", "lost (?:\\w+ ){0,2}(?:money|savings)", "lost (?:about |over |nearly )?(?:rs\\.? ?|₹ ?)?\\d[\\d,.]*k?", "(?:made|tricked|convinced|forced|got|fooled) (?:me|us|him|her|them) (?:to |into )?(?:pay|send|transfer|deposit)\\w*", "(?:went|gone|left|disappeared|vanished|missing)(?: out)?(?: of| from)? my (?:\\w+ )?account", "(?:took|stole|withdrew|deducted) (?:rs\\.? ?|₹ ?)?(?:\\d[\\d,.]*k?|money|all)",
    `(?:money|amount|\\d+k?) (?:is|was|has|got|has been|have been|is all|were)?\\s*(?:gone|deducted|debited|cut|stolen|taken)`, "(?:deducted|debited|stolen|withdrawn) from my", "^(?:paid|sent|transferred|deposited|gave) (?:rs\\.? ?|₹ ?)?\\d[\\d,.]*k?", "(?:cheated|scammed|robbed|duped|conned) (?:of|out of|for) .{0,8}\\d[\\d,.]*k?", "\\d[\\d,.]*k? ?(?:rs\\.?|rupees?|rupaye)? (?:was|were|got|is|has been|have been) (?:deducted|debited|taken|cut|stolen)", "\\d[\\d,.]*(?: rupaye| rs)? le liy[ea]", "maine .{0,24}bhej[aei]", "maine .{0,20}(?:paise|\\d+k?) .{0,10}diy[ae]", "(?:ठग|लूट|ले) लि[एय]े?", "(?:money|payment|transaction|transfer) (?:has |have )?(?:went|gone) through", "ने .{0,30}(?:भेजे|भेजा|भेजी|दिए|दिये)",
    "(?:bhej|de|kar|transfer kar|pay kar|jama kar|daal|dal)(?: )(?:diya|diye|diy[ae]?|di|dia|die|chuka|chuki|chuke)", "(?:kat|nikal|chale?|ud|doob) (?:gaye?|gaya|gye|gya|liye)", "(?:भेज|दे|ट्रांसफर कर|ट्रांसफ़र कर|जमा कर|भुगतान कर|डाल) (?:दिए|दिये|दिया|दी|चुका|चुकी|चुके)", "(?:कट|निकल|चले|चला|उड़|डूब) (?:गए|गये|गया|गई|लिए)");
  const NOWCALL = rx("(?:still |right now )?(?:on (?:the |a )?(?:phone|call|line|video call))(?! back)", "बात कर (?:रहा|रही) (?:हूँ|हूं|है)", "still (?:talking|there|on)", "(?:is|are|keeps?) (?:calling|video calling)(?: me| us)?(?: right)? now", "(?:won't|wont|not) (?:let me|allow\\w* me to) (?:hang up|cut|disconnect|go)", "call (?:par|pe) (?:hai|hain|hoon|hu|hun)", "abhi (?:bhi )?call", "call chal (?:raha|rahi)", "कॉल पर (?:है|हैं|हूँ|हूं)", "अभी (?:भी )?कॉल", "कॉल चल (?:रहा|रही)", "फ़ोन पर (?:है|हैं)");
  const HUNG = rx("hung up", "(?:i|we|he|she|they) (?:cut|ended|disconnected|dropped)(?: the| that)?(?: call| phone)?", "call (?:is |was |has )?(?:over|ended)", "call (?:kaat|kat|cut kar) (?:diya|di)", "(?:कॉल|फ़ोन) (?:काट|रख|कट) (?:दिया|दी|गया|गई)");
  const CALLED = rx("call(?:ed|ing|s)?", "phone[ds]?", "rang", "कॉल", "फ़ोन");
  const APP = rx("any ?desk", "team ?viewer", "quick ?support", "rust ?desk", "alpemix", "screen ?shar\\w*", "shar\\w+ (?:my|the) screen", "remote(?: control)? app", "(?:control|access) (?:of|to|over) my (?:phone|computer|laptop|screen|mobile)", "controll?ing my (?:phone|computer|laptop|screen|mobile)", "apk", "एनीडेस्क", "स्क्रीन शेयर");
  const SECRET = rx("otp", "u?pi pin", "atm pin", "mpin", "(?:my|the|his|her|their|our|mera|apna|uska|secret) pin", "pin number", "cvv", "passwords?", "(?:credit |debit |atm )?card (?:number|details?|no)", "bank details", "net ?banking (?:id|details|login)", "ओटीपी", "पिन", "पासवर्ड", "कार्ड नंबर", "कार्ड नम्बर");
  const GAVE = rx("gave", "given", "told", "shared?", "said", "sent", "typed", "entered", "read out", "put in", "filled", "le liya", "batay[aei]", "batai", "bata (?:diya|di|diye)", "de (?:diya|di|diye)", "daal (?:diya|di)", "share kar (?:diya|di)", "बताया", "बताई", "बता (?:दिया|दी|दिए)", "दे (?:दिया|दी|दिए)", "डाल (?:दिया|दी)", "शेयर कर (?:दिया|दी)");
  const DID = rx("made (?:me|him|her|us) open", "took", "taken", "take", "has", "have", "got", "controlling", "controling", "install(?:ed)?", "download(?:ed)?", "opened", "clicked", "shared?", "sharing", "gave", "started", "using", "running", "(?:install|download|share|chalu|on|open) (?:kar )?(?:kiya|kar liya|liya|diya|ki)", "(?:इंस्टॉल|डाउनलोड|शेयर|चालू) (?:किया|कर लिया|कर दिया|कर दी)");
  const split = t => clean(t).split(/(?<!\b(?:rs|no|mr|mrs|dr))[.!?।\n;](?!\d)|,(?!\d)|\bbut\b|\bthen\b|\band (?=i\b|we\b|he\b|she\b|they\b|now\b|did\b|didn'?t\b|told\b|gave\b|sent\b|paid\b)|\blekin\b|\bphir\b|\baur (?=maine|usne|unhone)|लेकिन|फिर|और (?=मैंने|उसने|उन्होंने)/iu).map(s => s.trim()).filter(Boolean);

  /** When, as closely as the words say. `near`: roughly right, good enough to order the steps, not to quote. */
  function time(text, now) {
    const t = clean(text).toLowerCase(), num = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, ten: 10, fifteen: 15, twenty: 20, thirty: 30, half: .5, ek: 1, do: 2, teen: 3, paanch: 5, das: 10, 'एक': 1, 'दो': 2, 'तीन': 3, 'पाँच': 5, 'दस': 10, 'आधे': .5, 'आधा': .5 };
    let m = t.match(new RegExp(`${B}(\\d+|${Object.keys(num).join('|')})\\s*(?:an? )?(min(?:ute)?s?|hours?|hrs?|days?|weeks?|ghant[ea]|din|मिनट|घंटे|घंटा|दिन|हफ़्ते)\\s*(?:ago|back|before|pehle|pahle|पहले)`.normalize('NFKC'), 'u'));
    if (m) { const n = +m[1] || num[m[1]], u = /^(m|मि)/.test(m[2]) ? MIN : /^(h|gh|घ)/.test(m[2]) ? HOUR : /^(w|ह)/.test(m[2]) ? 7 * DAY : DAY; return { at: now - n * u, near: true }; }
    const back = rx('yesterday', 'last night', 'kal', 'कल').test(t) ? 1 : rx('day before yesterday', 'parso', 'परसों').test(t) ? 2 : 0;
    const today = rx('today', 'this (?:morning|afternoon|evening)', 'aaj', 'आज').test(t), IST = 330 * MIN, start = Math.floor((now + IST) / DAY) * DAY - IST - back * DAY;
    m = t.match(/(?<![\d₹])(\d{1,2})(?:[:.](\d{2}))?\s*(am|pm|a\.m|p\.m)(?![a-z])/) || t.match(/\bat (\d{1,2}):(\d{2})()/);
    if (m && +m[1] < 24) { let h = +m[1]; if (/^p/.test(m[3]) && h < 12) h += 12; if (/^a/.test(m[3]) && h === 12) h = 0; const at = start + h * HOUR + (+m[2] || 0) * MIN; if (at <= now) return { at, near: false }; if (!today && !back) return { at: at - DAY, near: true }; }
    m = t.match(/(?<!\d)(\d{1,2})(?:st|nd|rd|th)?\s*(?:of )?(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*/) || (x => x && [0, x[2], x[1]])(t.match(/\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]* (\d{1,2})(?!\d)/));
    if (m) { const mo = 'janfebmaraprmayjunjulaugsepoctnovdec'.indexOf(m[2]) / 3, y = new Date(now + IST).getUTCFullYear(), on = yy => Date.UTC(yy, mo, +m[1], 12) - IST, at = on(y) - 12 * HOUR <= now ? on(y) : on(y - 1); return { at: Math.min(at, now), near: true }; }
    if (back) return { at: start + 12 * HOUR, near: true };
    if (rx('just now', 'just', 'right now', 'abhi', 'अभी').test(t)) return { at: now, near: true };
    if (today) return { at: Math.max(start, now - 3 * HOUR), near: true };
    return null;
  }

  /** -> { paid, call, remote, secret, asked: true|false|absent, amount, at, near, utr, ids[], phones[], links[], from: { fact: words } } */
  function read(text, now) {
    const f = { ids: [], phones: [], links: [], from: {} }, all = scrub(text), set = (k, v, s) => { if (v === false && (f[k] === true || !NO.test(s) || IF.test(s))) return; f[k] = v; f.from[k] = s.slice(0, 160); };
    f.ids = O.ids(all).slice(0, 5);
    const rest = all.replace(/[\w.-]+\s?@\s?[\w.-]+/g, ' ');
    f.phones = [...new Set([...rest.matchAll(/(?<!\d)(?:\+?91[\s-]?|0)?([6-9]\d{4}[\s-]?\d{5})(?!\d)/g)].map(m => m[1].replace(/\D/g, '')))].slice(0, 5);
    f.links = [...new Set([...rest.matchAll(/\bhttps?:\/\/[^\s<>"']+/gi)].map(m => m[0]))].slice(0, 3);
    const utr = rest.match(/(?<!\d)(\d{12})(?!\d)/); if (utr && !/^91[6-9]/.test(utr[1])) f.utr = utr[1];
    const sums = [];
    let told = null, near = false; // was the last thing said about money leaving?
    for (const c of split(all)) {
      const not = NOT.test(c), asked = ASKED.test(c), money = c.replace(/[\w.-]+\s?@\s?[\w.-]+/g, ' ').replace(/(?<!\d)(?:\+?91[\s-]?|0)?[6-9]\d{4}[\s-]?\d{5}(?!\d)|(?<!\d)\d{12}(?!\d)|\d{1,2}(?:[:.]\d{2})?\s*(?:am|pm)\b|\bat \d{1,2}:\d{2}|\d{1,2}(?:st|nd|rd|th)?\s*(?:of )?(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*|(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]* \d{1,2}\b/gi, ' ').replace(/\d+\s*(?:min\w*|hours?|hrs?|days?|weeks?|ghant\w|din|मिनट|घंटे|दिन|years?|साल)/giu, ' ');
      let both = false; const app = APP.test(c), secret = SECRET.test(c), paid = PAID.test(c);
      const didIt = /^(?:so |and )?(?:i|we|he|she|they) did(?: it| that| so)?$/i.test(c); // "they told me to download it, and I did"
      if (didIt && told) { set(told, true, c); told = null; continue; }
      if (app && asked && !not) told = 'remote'; else if (secret && asked && !not) told = 'secret'; else if (asked && !not) told = 'paid'; else if (!asked) told = null;
      if (app && DID.test(c) && !(asked && !not)) set('remote', !not, c);
      else if (not && !asked && rx('(?:install|download)\\w*', 'इंस्टॉल', 'डाउनलोड').test(c)) set('remote', false, c);
      if (secret && (GAVE.test(c) || rx('not (?:the|my|any)? ?(?:otp|pin|password|card)').test(c))) { if (!asked) set('secret', !not, c); if (paid && !not && !asked && (cash.test(c) || O.amounts(money).some(n => n >= 100))) { set('paid', true, c); both = true; } } // both in one breath
      else if (paid && !(app && !/₹|\d{3}/.test(c))) { if (asked && !not) set('asked', true, c); else set('paid', !not, c); }
      else if (not && rx('paid', 'pay', 'los[et]', 'sent', 'send', 'transfer\\w*', 'given', 'give', 'bhej\\w*', 'diy[ae]', 'भेज\\p{L}*\\p{M}*', 'दिए', 'दिया').test(c) && !asked) set('paid', false, c);
      if (asked && rx('pay', 'send', 'transfer', 'deposit', 'money', 'fees?', 'paise', 'paisa', 'bhejne', 'पैसे', 'भेजने', '₹\\s*\\d+', 'rs\\.? ?\\d+', '\\d[\\d,]{2,}k?', '\\d+k').test(c)) set('asked', true, c);
      if (HUNG.test(c)) { if (!not) { f.call = false; f.from.call = c.slice(0, 160); } } else if (NOWCALL.test(c) && !(not && !/let me|allow/i.test(c)) && !rx('was', 'were', 'tha', 'thi', 'था', 'थी', 'थे', 'yesterday', 'kal', 'कल').test(c)) set('call', true, c);
      if (CALLED.test(c)) f.called = true;
      if (app) f.app = true;
      const gone = paid && !not && !asked && (!(secret && GAVE.test(c)) || both); if (gone || (near && !not && !asked && /₹|\brs\b|rupee|रुपये/iu.test(money))) sums.push(...O.amounts(money));
      near = gone && !O.amounts(money).length;
    }
    if (f.paid) { const u = [...new Set(sums)]; if (u.length === 1) f.amount = u[0]; else if (u.length > 1) f.amounts = u; const t = time(all, now); if (t) { f.at = t.at; f.near = t.near; } }
    return f;
  }

  /** Is this the owner telling us something, or a message a stranger wrote? 'unsure' means: ask them. */
  const MINE = rx("(?:i|we|my (?:mom|mum|mummy|mother|dad|papa|father|grandma|grandmother|grandfather|wife|husband|uncle|aunt|brother|sister|parents))(?:'ve|'m| have| has| am| was| got| just| already| then| accidentally| also)* (?:paid|sent|transferred|deposited|gave|given|shared|told|installed|clicked|entered|scammed|cheated|got|received|typed|fell|on (?:a|the) (?:call|phone)|lost (?:my |all |our )?(?:money|savings|rs|₹|\\d))", "(?:is |are |keeps? )?(?:call(?:ed|ing)|ask(?:ed|ing|s)?|threaten(?:ed|ing|s)?|told|telling|forc(?:ed|ing)|messag(?:ed|ing)|cheated|scammed) (?:me|us|my (?:mom|mum|mother|dad|father|grandma|grandmother|grandfather|parents))", "what (?:should|do) i do", "help me", "(?:from|in) my account", "मैंने", "मुझे", "मुझसे", "मेरे (?:पापा|मम्मी|खाते|अकाउंट|साथ)", "मेरी (?:माँ|मम्मी|दादी|नानी)", "maine", "mene", "mujhe", "mujhse", "mere (?:papa|mummy|account|khate|sath|saath)", "meri (?:maa|mummy|dadi|nani)");
  const YOURS = rx("your?", "yours", "dear", "sir", "ma'?am", "madam", "customer", "click", "congratulations", "by mistake", "new number", "aapk?[aeio]", "aap", "tum\\w*", "galti se", "आपक[ाेी]", "आपको", "आप", "आपने", "तुम\\p{L}*", "ग़लती से", "गलती से", "प्रिय", "ग्राहक");
  const PERSON = rx("i", "we", "my", "me", "he", "she", "they", "them", "someone", "usne", "unhone", "ek aadmi", "ek admi", "papa", "mummy", "वो", "वह", "उसने", "उन्होंने", "मैं", "wo", "woh", "main", "hamne", "humne", "हमने", "पापा", "मम्मी");
  const TROUBLE = rx("police", "cbi", "arrest\\w*", "jail", "courts?", "officer", "scam\\w*", "fraud\\w*", "cheat\\w*", "blackmail\\w*", "threat\\w*", "scared", "hack\\w*", "dar", "jail", "thag\\w*", "dhamki", "phone mat", "पुलिस", "गिरफ़्तार", "जेल", "ठग\\p{L}*\\p{M}*", "धमकी", "डर", "फ़्रॉड");
  function whose(text) {
    const t = clean(text), yours = YOURS.test(t) || /https?:|www\./i.test(t), f = read(t, 0), told = ['paid', 'call', 'remote', 'secret', 'asked'].some(k => f[k] != null);
    const mine = MINE.test(t) || (told && PERSON.test(t)); return mine ? (yours ? 'unsure' : 'mine') : !yours && (told || (PERSON.test(t) && TROUBLE.test(t))) ? 'unsure' : 'theirs';
  }

  /** Before anything is kept: an OTP, PIN, CVV, password or card number that was typed in does not belong in a complaint. */
  function scrub(text) {
    return clean(text).replace(/(?<!\d)(?:\d[ -]?){12,18}\d(?!\d)/g, m => { const d = m.replace(/\D/g, ''); let s = 0; [...d].reverse().forEach((x, i) => { let n = +x; if (i % 2) { n *= 2; if (n > 9) n -= 9; } s += n; }); return s % 10 ? m : `[card ending ${d.slice(-4)}]`; })
      .replace(new RegExp(`(otp|pin|cvv|password|passcode|ओटीपी|पिन|पासवर्ड)((?:\\s+(?:is|was|number|no|code|hai|tha|thi|है|था|थी)|\\s*[:=-])*\\s*)([^\\s,.;]*\\d[^\\s,.;]*)`.normalize('NFKC'), 'giu'), '$1$2[hidden]')
      .replace(/(?<![\d₹,.])(\d{4,8})(?=\s+(?:is (?:my|the)|as (?:my|the)|was the)\s+(?:otp|pin|password))/gi, '[hidden]');
  }

  /* ---------- planning ---------- */
  const ASKS = ['call', 'paid', 'secret', 'remote'], yes = v => v === true || v === 'maybe';
  /** The steps that still matter. w: harm stopped per minute. m: minutes it takes. after: must come first, if they are in the plan at all. */
  function steps(F, done, now) {
    const fresh = F.at == null || now - F.at < DAY, out = [], add = (id, w, m, after = []) => { if (!done[id]) out.push({ id, w, m, after }); };
    if (F.call === true) add('hangup', 150, 1);
    if (yes(F.remote)) add('cut', 80, 2, ['hangup']);
    if (F.paid === 'maybe') add('look', 60, 2, ['hangup', 'cut']);
    if (F.paid === true) add('c1930', fresh ? 90 : 8, 8, ['hangup']);
    if (F.paid === true || yes(F.secret) || yes(F.remote)) add('bank', (yes(F.secret) || yes(F.remote) ? 50 : 0) + (F.paid === true ? (fresh ? 30 : 6) : 0), 8, ['hangup', 'cut']);
    if (yes(F.secret) || yes(F.remote)) add('pins', 20, 4, ['hangup', 'cut']); // a new PIN typed while they can see the screen is their PIN
    if (F.asked === true && !F.paid) add('nopay', 40, 1, ['hangup']);
    if (F.paid || F.call || F.asked || yes(F.secret) || yes(F.remote)) add('family', 10, 1, ['hangup', 'cut']);
    if (F.paid === true) { add('keep', 3, 2, ['cut']); add('portal', 4, 12, ['c1930', 'keep']); }
    return out;
  }
  /** The best allowed order, exactly: every subset of steps once (at most 2^9), harm = weight × minute it is finished. */
  function order(S) {
    const n = S.length, need = S.map(s => S.reduce((b, x, i) => (s.after.includes(x.id) ? b | 1 << i : b), 0)), best = new Array(1 << n).fill(Infinity), last = new Array(1 << n).fill(-1), T = new Array(1 << n).fill(0); best[0] = 0;
    for (let s = 0; s < 1 << n; s++) { if (best[s] === Infinity) continue;
      for (let i = 0; i < n; i++) { if (s & 1 << i || (need[i] & s) !== need[i]) continue; const t = s | 1 << i, time_ = T[s] + S[i].m, c = best[s] + S[i].w * time_; if (c < best[t] - 1e-9) { best[t] = c; last[t] = i; T[t] = time_; } else if (last[t] < 0) T[t] = time_; } }
    const out = []; for (let s = (1 << n) - 1; s; s ^= 1 << last[s]) out.unshift(S[last[s]]); return { list: out, harm: best[(1 << n) - 1] };
  }
  /** Harm avoided by asking: how likely it is, times what would be left undone for an hour if we didn't know. */
  function worth(F, k, done, now) {
    const on = steps({ ...F, [k]: true }, done, now), off = new Set(steps({ ...F, [k]: false }, done, now).map(s => s.id));
    const p = { paid: .5, call: F.called ? .5 : .25, remote: F.app ? .5 : .2, secret: .35 }[k]; return p * on.filter(s => !off.has(s.id)).reduce((a, s) => a + s.w * 60, 0);
  }
  function plan(F, done, now) {
    const { list, harm } = order(steps(F, done, now));
    // Someone is listening: hang up before anything else, questions included.
    const open = F.call === true && !done.hangup ? [] : ASKS.filter(k => F[k] == null).map(k => ({ k, v: worth(F, k, done, now) })).filter(x => x.v > 0).sort((a, b) => b.v - a.v);
    return { steps: list.map(s => s.id), harm, ask: open.length ? open[0].k : null, left: open.length };
  }

  /* ---------- the case itself: a list of facts, the steps done and the words, and nothing else ---------- */
  const blank = now => ({ v: 1, at: now, words: [], F: { ids: [], phones: [], links: [], from: {} }, done: {} });
  const union = (a, b) => [...new Set([...(a || []), ...(b || [])])].slice(0, 8);
  /** Something new: { say } more words, { fact, v } an answer or a correction, { did } a step done, { undo }, { found } what the phone itself noticed. */
  function next(C0, e, now) {
    const C = JSON.parse(JSON.stringify(C0)), F = C.F, was = { ...F };
    if (e.say) { const f = read(e.say, now); C.words.push({ t: scrub(e.say).slice(0, 2000), at: now }); C.words = C.words.slice(-20);
      for (const k of ['paid', 'call', 'remote', 'secret', 'asked', 'amount', 'amounts', 'at', 'near', 'utr', 'called', 'app']) if (f[k] != null) F[k] = f[k];
      if (f.amount != null) delete F.amounts;
      for (const k of ['ids', 'phones', 'links']) F[k] = union(F[k], f[k]); for (const [k, v] of Object.entries(f.from)) F.from[k] = scrub(v); }
    if (e.found) { for (const k of ['ids', 'phones']) F[k] = union(F[k], e.found[k]); if (e.found.call && F.call == null) { F.call = true; F.from.call = null; } if (e.found.remote && F.remote == null) { F.remote = true; F.from.remote = null; } }
    if (e.fact) { if (e.v == null || e.v === '') delete F[e.fact]; else F[e.fact] = e.v; delete F.from[e.fact]; if (e.fact === 'amount') delete F.amounts; if (e.fact === 'at') F.near = false; }
    if (e.undo) delete C.done[e.undo];
    if (e.did) { C.done[e.did] = now; if (e.did === 'hangup') { F.call = false; delete F.from.call; } if (e.did === 'look') { delete F.paid; delete C.done.look; } }
    // it happened again: the steps against it are needed again
    if (F.call === true && was.call !== true) delete C.done.hangup;
    if (yes(F.remote) && !yes(was.remote)) for (const s of ['cut', 'pins', 'bank']) delete C.done[s];
    if (yes(F.secret) && !yes(was.secret)) for (const s of ['pins', 'bank']) delete C.done[s];
    if (F.paid === true && was.paid !== true) for (const s of ['c1930', 'bank', 'keep', 'portal']) delete C.done[s];
    return C;
  }

  /** The complaint. Every line comes from a fact, a step with its time, or the person's own words. What isn't known says so. */
  function letter(C, hi, extra = {}) {
    const F = C.F, T = (en, h) => (hi ? h : en), day = t => new Date(t).toLocaleString(hi ? 'hi-IN' : 'en-IN', { day: 'numeric', month: 'long', year: 'numeric', hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Kolkata' }), no = T('not known yet', 'अभी पता नहीं');
    const DONE = { hangup: T('Ended the call', 'कॉल काटी'), cut: T('Turned the internet off and removed their app', 'इंटरनेट बंद किया और उनका ऐप हटाया'), c1930: T('Called 1930', '1930 पर कॉल किया'), bank: T('Told my bank', 'बैंक को बताया'), pins: T('Changed my PIN and passwords', 'पिन और पासवर्ड बदले'), keep: T('Saved screenshots', 'स्क्रीनशॉट सेव किए'), family: T('Told my family', 'परिवार को बताया') };
    const did = Object.entries(C.done).filter(([k]) => DONE[k]).sort((a, b) => a[1] - b[1]).map(([k, t]) => `• ${DONE[k]}: ${day(t)}`), out = [T('Subject: Cyber fraud complaint', 'विषय: साइबर ठगी की शिकायत'), '', T('Sir / Madam,', 'महोदय / महोदया,'), T('I want to report a cyber fraud.', 'मैं साइबर ठगी की शिकायत दर्ज कराना चाहता/चाहती हूँ।'), ''];
    if (F.paid === true) out.push(`${T('Amount lost', 'गई रकम')}: ${F.amount != null ? '₹' + (+F.amount).toLocaleString('en-IN') : no}`, `${T('Paid on', 'भुगतान का समय')}: ${F.at ? (F.near ? T('about ', 'लगभग ') : '') + day(F.at) : no}`, `${T('Transaction number (UTR)', 'लेनदेन नंबर (UTR)')}: ${F.utr || no}`);
    out.push(`${T('Their UPI ID', 'उनकी UPI आईडी')}: ${F.ids.join(', ') || no}`, `${T('Their phone number', 'उनका फ़ोन नंबर')}: ${F.phones.join(', ') || no}`);
    if (F.links.length) out.push(`${T('Their website', 'उनकी वेबसाइट')}: ${F.links.join(', ')}`);
    if (F.secret === true) out.push(T('I was tricked into sharing an OTP, PIN, password or card details.', 'मुझसे धोखे से ओटीपी, पिन, पासवर्ड या कार्ड की जानकारी ली गई।'));
    if (F.remote === true) out.push(T('They had access to my phone through an app.', 'उनके पास एक ऐप के ज़रिए मेरे फ़ोन की पहुँच थी।'));
    if (C.words.length) out.push('', T('In my own words:', 'मेरे अपने शब्दों में:'), ...C.words.map(w => w.t));
    if (did.length) out.push('', T('What I have done:', 'मैंने अब तक क्या किया:'), ...did);
    if (extra.record) out.push('', T('My phone sealed a record of the calls and messages it noticed, and I can give you the file. It can be checked at akshatinnovate-png.github.io/KinShield/record. Its fingerprint: ', 'मेरे फ़ोन ने जो कॉल और मैसेज देखे, उनका सील किया रिकॉर्ड मैं आपको दे सकता/सकती हूँ। इसे akshatinnovate-png.github.io/KinShield/record पर जाँचा जा सकता है। इसकी छाप: ') + extra.record);
    out.push('', F.paid === true ? T('Please freeze the money and take the necessary action.', 'कृपया रकम रोकें और ज़रूरी कार्रवाई करें।') : T('Please take the necessary action.', 'कृपया ज़रूरी कार्रवाई करें।'), '', T('Name:', 'नाम:') + ' ' + (extra.name || '')); return out.join('\n');
  }

  const api = { letter, read, whose, scrub, time, steps, order, plan, worth, next, blank, ASKS };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.RK.Case = api;
})(typeof window !== 'undefined' ? window : globalThis);
