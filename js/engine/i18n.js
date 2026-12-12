/* LabelLens — English / Hindi text + voice */
(function () {
  const LL = window.LL = window.LL || {};
  LL.STR = {
    en: {
      tagline: 'Read the tiny print. Stay safe.',
      tabScan: 'Scan', tabMag: 'Magnifier', tabCab: 'Family Cabinet', tabAbout: 'About',
      modeAuto: 'Auto', modeMed: 'Medicine', modeFood: 'Food',
      startCam: 'Start camera', camHint: 'Hold a medicine strip or food packet inside the frame',
      read: 'Read Label', upload: 'Upload photo', autoOn: 'Auto-scan: ON', autoOff: 'Auto-scan: OFF',
      flip: 'Flip', torch: 'Light',
      moreInputs: 'No camera? Type text or a barcode',
      pastePh: 'Paste or type the text printed on the label…', analyse: 'Check this text',
      barcodePh: 'Barcode number (e.g. 8901063010260)', lookup: 'Look up product',
      samplesTitle: 'No packet handy? Try a demo label',
      sMedExp: 'Expired tablet strip', sMedSoon: 'Expiring soon', sMedOk: 'Allergy tablets',
      sBiscuit: '"Multigrain" biscuits', sDrink: 'Orange cold drink', sMakhana: 'Roasted makhana',
      emptyTitle: 'Your results appear here', emptyText: 'Big letters, clear colours, and spoken out loud in English or Hindi.',
      loadingEngine: 'Loading the reading engine (first time only)…', enhance: 'Cleaning up the photo…', read1: 'Reading the tiny print…', read2: 'Taking a closer look…', done: 'Done!',
      ocrFail: 'Could not load the text reader. Please check the internet connection once and reload.',
      nothing: 'I could not read clearly. Move closer, keep the strip flat, avoid glare and try again.',
      // medicine
      medicine: 'Medicine', usedFor: 'What is it for?', expiry: 'Expiry date', mfg: 'Made on', batch: 'Batch', mrp: 'MRP', strength: 'Strength',
      expired: 'EXPIRED — Do not use', expiredSub: 'This expired {n} ago. Do not take it. Give it back to a chemist or throw it away safely.',
      soon: 'Expiring soon', soonSub: 'Only {n} left. Use it soon or buy a new strip.',
      ok: 'Safe to use', okSub: 'Expires in {n}.',
      noExp: 'Expiry date not found', noExpSub: 'Turn the strip over — the expiry is usually printed near the edge (EXP).',
      guessed: 'This date was found without an "EXP" label — please double-check.',
      computedExp: 'Calculated from manufacture date ({r}).',
      unknownMed: 'Medicine name not recognised', unknownMedSub: 'The expiry check still works. Ask your doctor or chemist what it is for.',
      alsoContains: 'Also contains', safety: 'Safety tip', warnings: 'Printed warnings',
      disclaimer: 'LabelLens gives general information only. Always follow your doctor\'s advice.',
      // food
      food: 'Packaged food', score: 'LabelLens Score', outOf: 'out of 100',
      gA: 'Great choice', gB: 'Good choice', gC: 'Okay sometimes', gD: 'Eat rarely', gE: 'Unhealthy — avoid',
      foodExpired: 'EXPIRED — Do not eat', foodExpiredSub: 'This expired {n} ago.',
      bestBefore: 'Best before', harmful: 'Watch out for', goodStuff: 'Good things inside', fine: 'Usually fine',
      hiddenSugar: '{n} hidden names for sugar found', tspPack: 'The whole pack has about {n} teaspoons of sugar', tsp100: 'Every 100 {u} has about {n} teaspoons of sugar',
      nutrition: 'Nutrition (per 100 {u})', sugar: 'Sugar', fat: 'Fat', satFat: 'Saturated fat', salt: 'Salt (sodium)', low: 'Low', med: 'Medium', high: 'High',
      claims: 'Claim check', claimBad: 'Misleading', claimOk: 'Looks honest',
      cw_lowScore: 'but it scores only {s}/100.', cw_maidaFirst: 'but the main ingredient is refined flour (maida).', cw_hasSugar: 'but it contains sugar under other names.',
      cw_sweetener: 'but it uses artificial sweeteners.', cw_artificial: 'but it has artificial colours or flavours.', cw_palm: 'but it still uses palm oil / unhealthy fat.',
      cw_transInside: 'but it contains hydrogenated / modified fat.', cw_lowProtein: 'but it has only {p} g protein per 100 g.',
      firstIng: 'Main ingredient', noFoodData: 'I could not find the ingredients or nutrition table. Point the camera at the back of the packet.',
      fromBarcode: 'From barcode {c} · Open Food Facts',
      // actions
      speak: 'Speak', stop: 'Stop', save: 'Save to Family Cabinet', share: 'Send to family', again: 'Scan another', rawText: 'Text I read', conf: 'Reading confidence',
      saved: 'Saved to Family Cabinet', who: 'Who is this medicine for?', whoPh: 'e.g. Dadi, Papa, Me', cancel: 'Cancel', saveBtn: 'Save',
      // magnifier
      magTitle: 'Magnifier', magText: 'Zoom into tiny print and change colours to read easily.', zoom: 'Zoom', freeze: 'Freeze', unfreeze: 'Live',
      fNormal: 'Normal', fContrast: 'High contrast', fInvert: 'Invert', fYellow: 'Yellow on black',
      // cabinet
      cabTitle: 'Family Medicine Cabinet', cabText: 'Every medicine you save is tracked here. LabelLens warns you before anything expires.',
      cabEmpty: 'Nothing saved yet. Scan a medicine strip and tap "Save to Family Cabinet".', forWhom: 'For', del: 'Remove',
      speakAll: 'Read out all', alertExp: '{n} medicine(s) expired', alertSoon: '{n} expiring soon', allGood: 'All medicines are within date',
      left: 'left', ago: 'ago', day: 'day', days: 'days', month: 'month', months: 'months', year: 'year', years: 'years',
      recent: 'Recent scans', clear: 'Clear',
      hindiOcr: 'Also read Hindi text on labels', slowVoice: 'Slow, clear voice',
      langBtn: 'हिंदी',
      ctaScan: 'Start Scanning', news1a: 'NO MORE SQUINTING', news1b: 'Any medicine strip, read out loud', news1c: 'Scan a label now',
      news2: 'Hindi voice + Family Medicine Cabinet are live', readMore: 'Read more', introRight: 'Intelligence beyond the tiny print',
      mega: 'The First Label Reader That Reads Tiny Print Out Loud.', tryDemo: 'Try A Demo Label',
      bandBig: 'Tiny Print,<br>Giant Answers.', bandNote: 'Checks 45+ common medicines & 45+ hidden food ingredients', deskTag: 'Scan Desk'
    },
    hi: {
      tagline: 'छोटे अक्षर पढ़ें। सुरक्षित रहें।',
      tabScan: 'स्कैन', tabMag: 'मैग्निफ़ायर', tabCab: 'फ़ैमिली कैबिनेट', tabAbout: 'जानकारी',
      modeAuto: 'ऑटो', modeMed: 'दवा', modeFood: 'खाना',
      startCam: 'कैमरा चालू करें', camHint: 'दवा का पत्ता या खाने का पैकेट फ़्रेम के अंदर रखें',
      read: 'लेबल पढ़ें', upload: 'फ़ोटो चुनें', autoOn: 'ऑटो-स्कैन: चालू', autoOff: 'ऑटो-स्कैन: बंद',
      flip: 'पलटें', torch: 'लाइट',
      moreInputs: 'कैमरा नहीं है? टेक्स्ट या बारकोड डालें',
      pastePh: 'लेबल पर लिखा टेक्स्ट यहाँ लिखें या पेस्ट करें…', analyse: 'यह टेक्स्ट जाँचें',
      barcodePh: 'बारकोड नंबर (जैसे 8901063010260)', lookup: 'प्रोडक्ट खोजें',
      samplesTitle: 'पैकेट पास नहीं है? डेमो लेबल आज़माएँ',
      sMedExp: 'एक्सपायर्ड दवा', sMedSoon: 'जल्द एक्सपायर', sMedOk: 'एलर्जी की दवा',
      sBiscuit: '"मल्टीग्रेन" बिस्किट', sDrink: 'ऑरेंज कोल्ड ड्रिंक', sMakhana: 'भुना मखाना',
      emptyTitle: 'नतीजे यहाँ दिखेंगे', emptyText: 'बड़े अक्षर, साफ़ रंग, और हिंदी या अंग्रेज़ी में बोलकर।',
      loadingEngine: 'पढ़ने वाला इंजन लोड हो रहा है (सिर्फ़ पहली बार)…', enhance: 'फ़ोटो साफ़ की जा रही है…', read1: 'छोटे अक्षर पढ़े जा रहे हैं…', read2: 'और ध्यान से देखा जा रहा है…', done: 'हो गया!',
      ocrFail: 'टेक्स्ट रीडर लोड नहीं हुआ। एक बार इंटरनेट जाँचें और पेज दोबारा खोलें।',
      nothing: 'साफ़ नहीं पढ़ पाया। थोड़ा पास लाएँ, पत्ता सीधा रखें, चमक से बचें और फिर कोशिश करें।',
      medicine: 'दवा', usedFor: 'यह किसलिए है?', expiry: 'एक्सपायरी तारीख', mfg: 'बनने की तारीख', batch: 'बैच', mrp: 'MRP', strength: 'मात्रा',
      expired: 'एक्सपायर — इस्तेमाल न करें', expiredSub: 'यह {n} पहले एक्सपायर हो चुकी है। इसे न लें। केमिस्ट को लौटाएँ या सुरक्षित तरीके से फेंकें।',
      soon: 'जल्द एक्सपायर होगी', soonSub: 'सिर्फ़ {n} बाकी हैं। जल्दी इस्तेमाल करें या नया पत्ता लें।',
      ok: 'इस्तेमाल के लिए सुरक्षित', okSub: '{n} में एक्सपायर होगी।',
      noExp: 'एक्सपायरी तारीख नहीं मिली', noExpSub: 'पत्ता पलटें — एक्सपायरी (EXP) अक्सर किनारे पर छपी होती है।',
      guessed: 'यह तारीख "EXP" लिखे बिना मिली — कृपया दोबारा जाँच लें।',
      computedExp: 'बनने की तारीख से गिनी गई ({r})।',
      unknownMed: 'दवा का नाम पहचाना नहीं गया', unknownMedSub: 'एक्सपायरी जाँच फिर भी काम करती है। यह किसलिए है, डॉक्टर या केमिस्ट से पूछें।',
      alsoContains: 'इसमें यह भी है', safety: 'सावधानी', warnings: 'छपी हुई चेतावनियाँ',
      disclaimer: 'LabelLens सिर्फ़ सामान्य जानकारी देता है। हमेशा डॉक्टर की सलाह मानें।',
      food: 'पैकेट वाला खाना', score: 'LabelLens स्कोर', outOf: '100 में से',
      gA: 'बहुत अच्छा विकल्प', gB: 'अच्छा विकल्प', gC: 'कभी-कभी ठीक', gD: 'कम ही खाएँ', gE: 'अस्वस्थ — न खाएँ',
      foodExpired: 'एक्सपायर — न खाएँ', foodExpiredSub: 'यह {n} पहले एक्सपायर हो चुका है।',
      bestBefore: 'इससे पहले खाएँ', harmful: 'सावधान रहें', goodStuff: 'अच्छी चीज़ें', fine: 'आमतौर पर ठीक',
      hiddenSugar: 'चीनी के {n} छुपे नाम मिले', tspPack: 'पूरे पैकेट में लगभग {n} चम्मच चीनी है', tsp100: 'हर 100 {u} में लगभग {n} चम्मच चीनी है',
      nutrition: 'पोषण (प्रति 100 {u})', sugar: 'चीनी', fat: 'फ़ैट', satFat: 'सैचुरेटेड फ़ैट', salt: 'नमक (सोडियम)', low: 'कम', med: 'मध्यम', high: 'ज़्यादा',
      claims: 'दावे की जाँच', claimBad: 'भ्रामक', claimOk: 'सही लगता है',
      cw_lowScore: 'पर इसका स्कोर सिर्फ़ {s}/100 है।', cw_maidaFirst: 'पर इसमें सबसे ज़्यादा मैदा है।', cw_hasSugar: 'पर इसमें दूसरे नामों से चीनी है।',
      cw_sweetener: 'पर इसमें कृत्रिम मिठास है।', cw_artificial: 'पर इसमें कृत्रिम रंग या फ़्लेवर है।', cw_palm: 'पर इसमें फिर भी पाम ऑयल / खराब फ़ैट है।',
      cw_transInside: 'पर इसमें हाइड्रोजनेटेड / बदला हुआ फ़ैट है।', cw_lowProtein: 'पर इसमें 100 ग्राम में सिर्फ़ {p} ग्राम प्रोटीन है।',
      firstIng: 'मुख्य सामग्री', noFoodData: 'सामग्री या पोषण तालिका नहीं मिली। कैमरा पैकेट के पीछे की तरफ़ रखें।',
      fromBarcode: 'बारकोड {c} से · Open Food Facts',
      speak: 'सुनें', stop: 'रोकें', save: 'फ़ैमिली कैबिनेट में सेव करें', share: 'परिवार को भेजें', again: 'दूसरा स्कैन करें', rawText: 'पढ़ा गया टेक्स्ट', conf: 'पढ़ने का भरोसा',
      saved: 'फ़ैमिली कैबिनेट में सेव हो गया', who: 'यह दवा किसके लिए है?', whoPh: 'जैसे दादी, पापा, मैं', cancel: 'रद्द करें', saveBtn: 'सेव करें',
      magTitle: 'मैग्निफ़ायर', magText: 'छोटे अक्षरों को बड़ा करें और आसानी से पढ़ने के लिए रंग बदलें।', zoom: 'ज़ूम', freeze: 'रोकें', unfreeze: 'लाइव',
      fNormal: 'सामान्य', fContrast: 'हाई कंट्रास्ट', fInvert: 'उल्टे रंग', fYellow: 'काले पर पीला',
      cabTitle: 'फ़ैमिली मेडिसिन कैबिनेट', cabText: 'सेव की गई हर दवा यहाँ दिखती है। कुछ भी एक्सपायर होने से पहले LabelLens आपको बताएगा।',
      cabEmpty: 'अभी कुछ सेव नहीं है। दवा का पत्ता स्कैन करें और "फ़ैमिली कैबिनेट में सेव करें" दबाएँ।', forWhom: 'किसके लिए', del: 'हटाएँ',
      speakAll: 'सब पढ़कर सुनाएँ', alertExp: '{n} दवा एक्सपायर हो चुकी है', alertSoon: '{n} जल्द एक्सपायर होगी', allGood: 'सभी दवाइयाँ तारीख के अंदर हैं',
      left: 'बाकी', ago: 'पहले', day: 'दिन', days: 'दिन', month: 'महीना', months: 'महीने', year: 'साल', years: 'साल',
      recent: 'हाल के स्कैन', clear: 'साफ़ करें',
      hindiOcr: 'लेबल पर हिंदी टेक्स्ट भी पढ़ें', slowVoice: 'धीमी, साफ़ आवाज़',
      langBtn: 'English',
      ctaScan: 'स्कैन शुरू करें', news1a: 'अब आँखें नहीं सिकोड़नी', news1b: 'हर दवा का पत्ता, बोलकर सुनाया', news1c: 'अभी लेबल स्कैन करें',
      news2: 'हिंदी आवाज़ + फ़ैमिली मेडिसिन कैबिनेट शुरू', readMore: 'और पढ़ें', introRight: 'छोटे अक्षरों से आगे की समझ',
      mega: 'पहला लेबल रीडर जो छोटे अक्षर बोलकर सुनाता है।', tryDemo: 'डेमो लेबल आज़माएँ',
      bandBig: 'छोटे अक्षर,<br>बड़े जवाब।', bandNote: '45+ आम दवाइयाँ और 45+ छुपी हानिकारक सामग्री की जाँच', deskTag: 'स्कैन डेस्क'
    }
  };
  LL.MONTHS = {
    en: ['January','February','March','April','May','June','July','August','September','October','November','December'],
    hi: ['जनवरी','फ़रवरी','मार्च','अप्रैल','मई','जून','जुलाई','अगस्त','सितंबर','अक्टूबर','नवंबर','दिसंबर']
  };
  LL.lang = 'en';
  LL.t = function (k, vars) {
    let s = (LL.STR[LL.lang] && LL.STR[LL.lang][k]) || LL.STR.en[k] || k;
    if (vars) s = s.replace(/\{(\w)\}/g, (_, v) => (vars[v] != null ? vars[v] : ''));
    return s;
  };
  LL.fmtDate = function (d, hasDay) {
    const m = LL.MONTHS[LL.lang][d.getMonth()];
    return (hasDay ? d.getDate() + ' ' : '') + m + ' ' + d.getFullYear();
  };
  LL.fmtSpan = function (days) {
    days = Math.abs(days);
    const t = LL.t;
    if (days < 45) return days + ' ' + (days === 1 ? t('day') : t('days'));
    const mo = Math.round(days / 30.44);
    if (mo < 24) return mo + ' ' + (mo === 1 ? t('month') : t('months'));
    const y = Math.floor(mo / 12), r = mo % 12;
    return y + ' ' + (y === 1 ? t('year') : t('years')) + (r ? ' ' + r + ' ' + (r === 1 ? t('month') : t('months')) : '');
  };

  /* ---------- Voice ---------- */
  const synth = window.speechSynthesis;
  let voices = [];
  const loadVoices = () => { voices = synth ? synth.getVoices() : []; };
  if (synth) { loadVoices(); synth.onvoiceschanged = loadVoices; }
  function pickVoice(lang) {
    const L = v => (v.lang || '').replace('_', '-').toLowerCase();
    if (lang === 'hi') return voices.find(v => L(v).startsWith('hi') && /google/i.test(v.name)) || voices.find(v => L(v).startsWith('hi')) || null;
    return voices.find(v => L(v) === 'en-in' && /google|neural|online/i.test(v.name)) || voices.find(v => L(v) === 'en-in') ||
      voices.find(v => L(v).startsWith('en') && /google|neural|online/i.test(v.name)) || voices.find(v => L(v).startsWith('en')) || null;
  }
  LL.voice = { slow: false, speaking: false, onchange: null };
  LL.speak = function (text, lang = LL.lang) {
    if (!synth) return false;
    synth.cancel();
    const parts = text.split(/(?<=[.!?।])\s+/).filter(Boolean);
    const v = pickVoice(lang);
    parts.forEach((p, i) => {
      const u = new SpeechSynthesisUtterance(p);
      u.lang = lang === 'hi' ? 'hi-IN' : 'en-IN';
      if (v) u.voice = v;
      u.rate = LL.voice.slow ? 0.78 : 0.95;
      if (i === 0) u.onstart = () => { LL.voice.speaking = true; LL.voice.onchange && LL.voice.onchange(true); };
      if (i === parts.length - 1) u.onend = u.onerror = () => { LL.voice.speaking = false; LL.voice.onchange && LL.voice.onchange(false); };
      synth.speak(u);
    });
    return true;
  };
  LL.stopSpeak = function () { if (synth) synth.cancel(); LL.voice.speaking = false; LL.voice.onchange && LL.voice.onchange(false); };
  LL.hasHindiVoice = () => !!pickVoice('hi');
})();
