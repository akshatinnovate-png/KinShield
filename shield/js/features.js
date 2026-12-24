/* Rakshak — new features: theme, Senior mode, tips, SOS + complaint helper, Scam Library, SDG impact, share image, install */
(function () {
  const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const H = () => document.documentElement.lang === 'hi';
  const tx = (en, hi) => (H() ? hi : en);
  const root = document.documentElement;
  const toast = m => { const t = $('#toast'); t.textContent = m; t.classList.add('on'); clearTimeout(t._t); t._t = setTimeout(() => t.classList.remove('on'), 2600); };
  const speak = t => { LL.voice.slow = root.classList.contains('senior'); LL.speak(t, H() ? 'hi' : 'en'); };

  Object.assign(RK.HI, {
    tagline: 'हर परिवार के लिए ठगी से सुरक्षा', heroSub2: 'मैसेज पेस्ट करें, या बस बताएँ कि क्या हुआ। आगे किनशील्ड देखेगा।', csInT: 'किनशील्ड को बताएँ क्या हुआ', csInP: 'यह बताएगा कि पहले क्या करना है, शिकायत लिखेगा और अंत तक साथ रहेगा।', askLbl: 'जाँचने के लिए मैसेज या लिंक', askPh: 'आपका SBI खाता आज बंद हो जाएगा। KYC अपडेट करें…', askGo: 'जाँचें', askDemo: 'मैसेज नहीं है? एक उदाहरण आज़माएँ', say: 'मैं मुंबई पुलिस से बोल रहा हूँ। घर में किसी को मत बताना।', sayStamp: 'ठगी',
    aCallP2: 'कॉल स्पीकर पर रखें। किनशील्ड चालें पहचानता है और बताता है कि फ़ोन कब काटना है।', aScanP2: 'UPI कोड, दवा की पट्टी, खाने के लेबल, स्क्रीनशॉट।', aSosP2: 'पहले घंटे में क्या करें, और आपके लिए लिखी हुई शिकायत।', quizP2: 'आठ मैसेज। क्या आपका परिवार नकली पहचान सकता है?', qd1: 'आपने ₹25 लाख जीते! पाने के लिए ₹12,500 भरें।', qd2: '482913 आपका OTP है। किसी को न बताएँ।',
    feedH: 'ठगी की ताज़ा ख़बरें', namesH: 'इन्हें नाम से पहचानें', lossA: '2024 में भारतीयों ने साइबर ठगी में', lossB: 'करोड़ गँवाए। पिछले साल से तीन गुना।', lossSrc: 'गृह मंत्रालय, लोकसभा में जवाब, जुलाई 2025', footQ: 'पैसे गए? अभी कॉल करें।', footNote2: 'मैसेज और फ़ोटो आपके डिवाइस पर ही जाँचे जाते हैं। लाइव कॉल सुनने में ब्राउज़र की स्पीच सेवा इस्तेमाल होती है। किनशील्ड सामान्य मार्गदर्शन देता है, क़ानूनी, वित्तीय या चिकित्सीय सलाह नहीं।', phCaller: 'अनजान कॉलर', phRisk: 'ठगी का ख़तरा', phScam: 'ठगी पकड़ी गई', phScamS: "नकली पुलिस · 'डिजिटल अरेस्ट'", phHang: 'फ़ोन काटें', phWarn: 'परिवार को बताएँ', phCaption: "किनशील्ड एक असली 'डिजिटल अरेस्ट' स्क्रिप्ट सुनते हुए", alTitle: 'पूरे भारत से लाइव ठगी अलर्ट', alLoading: 'ताज़ा अलर्ट लोड हो रहे हैं…', alMore: 'और अलर्ट दिखाएँ', nLearn: 'सीखें', nImpact: 'प्रभाव', nSos: 'मदद', eyebrow: 'मुफ़्त · बिना इंटरनेट · हिंदी + English', h1a: 'क्या यह', h1c: 'ठगी है?',
    heroSub: 'किसी भी कॉल, मैसेज, लिंक, QR कोड या दवा को सेकंडों में जाँचें। किनशील्ड साफ़ और बोलकर बताता है: सुरक्षित, सावधान या ख़तरा।', t1: 'कुछ भी फ़ोन से बाहर नहीं जाता',
    aCall: 'कॉल जाँचें', aCallP: 'कॉल स्पीकर पर रखें। किनशील्ड सुनकर चेतावनी देता है।', aScan: 'फ़ोटो या QR स्कैन करें', aScanP: 'QR कोड, स्क्रीनशॉट, दवा और खाने के लेबल।', aCheck: 'मैसेज जाँचें', aCheckP: 'SMS, WhatsApp फ़ॉरवर्ड या लिंक पेस्ट करें।',
    aSos: 'मेरे साथ ठगी हुई', aSosP: 'अभी मदद पाएँ: पहले घंटे में क्या करें।', tipLbl: 'आज की सुरक्षा सलाह', mDemo: 'ठगी कॉल रुकते देखें', mQuiz: 'ठगी या सही? क्विज़', mLearn: 'स्कैम लाइब्रेरी', mLog: 'परिवार और इतिहास', mImpact: 'हमारा SDG प्रभाव', mInstall: 'ऐप इंस्टॉल करें',
    fc1: 'ठगी कॉल रोकी गई', fc1s: "'डिजिटल अरेस्ट' · 96/100", fc2: 'मैसेज सुरक्षित है', fc2s: 'असली बैंक OTP', fc3: 'दवा एक्सपायर', fc3s: 'इसे न खाएँ',
    footHelp: 'राष्ट्रीय साइबर क्राइम हेल्पलाइन · cybercrime.gov.in', dlApps: 'Windows और Android के लिए पुराने रक्षक ऐप', hub: 'पूरा किनशील्ड', hubF: 'किनशील्ड होम', footNote: 'किनशील्ड सामान्य मार्गदर्शन देता है, क़ानूनी, वित्तीय या चिकित्सीय सलाह नहीं। सब कुछ आपके फ़ोन पर चलता है।',
    sosBadge: 'जल्दी करें: पहला घंटा सबसे ज़रूरी', sosTitle: 'ठगी हुई? अभी यह करें।', sosSub: 'शांत रहें। यह आपकी ग़लती नहीं है। जल्दी शिकायत से पैसा रुकने की सबसे ज़्यादा उम्मीद होती है।', reportOnline: 'ऑनलाइन शिकायत',
    sosSteps: 'आपकी चेकलिस्ट', cmpTitle: 'शिकायत सहायक', cmpSub: 'जो पता है भरें। किनशील्ड साफ़ शिकायत लिख देगा जिसे आप 1930 पर पढ़ सकें या cybercrime.gov.in पर पेस्ट कर सकें। कुछ भी कहीं नहीं भेजा जाता।',
    fType: 'ठगी का प्रकार', fWhen: 'तारीख़ और समय', fAmt: 'कितने पैसे गए (₹)', fTxn: 'ट्रांज़ैक्शन / UTR ID', fWho: 'ठग का नंबर, UPI ID या वेबसाइट', fWhat: 'क्या हुआ?', fWhatPh: 'एक आदमी ने ख़ुद को पुलिस बताया और…', cmpMake: 'मेरी शिकायत लिखें', copy: 'कॉपी', readAloud: 'बोलकर सुनाएँ', shareBtn: 'शेयर', print: 'प्रिंट',
    learnSub: 'भारत की 12 सबसे आम ठगी, कैसे होती हैं और कैसे बचें। ज़्यादा जानने के लिए कार्ड दबाएँ।', searchPh: 'खोजें: QR, पुलिस, नौकरी, लोन…', learnCta: 'अब पहचान सकते हैं?', learnCtaP: '60 सेकंड का ठगी या सही? क्विज़ खेलें।', playQuiz: 'क्विज़ खेलें',
    impTitle: 'SDG पर हमारा प्रभाव', impSub: 'किनशील्ड लोगों के मौजूदा फ़ोन को ठगी, नकली सामान और एक्सपायर दवा से सुरक्षा में बदल देता है।', calcTitle: 'प्रभाव कैलकुलेटर', calcSub: 'अनुमान लगाएँ कि किनशील्ड एक साल में कितने पैसे बचा सकता है।',
    calcUsers: 'किनशील्ड इस्तेमाल करने वाले लोग', calcRate: 'इनमें से हर साल ठगी का निशाना', calcStop: 'किनशील्ड कितनी ठगी रोकने में मदद करता है', calcOut: 'हर साल बचाया गया पैसा (अनुमान)', whySw: 'यहाँ सॉफ़्टवेयर हार्डवेयर से बेहतर क्यों', hwDevice: 'हार्डवेयर डिवाइस',
    cmpCost: 'प्रति व्यक्ति ख़र्च', cmpReach: 'पहुँच', cmpReachA: 'किसी भी फ़ोन पर, आज', cmpReachB: 'बनाना और भेजना पड़ेगा', cmpUpdate: 'नई ठगी आए तो', cmpUpdA: 'मिनटों में अपडेट', cmpUpdB: 'बदलना पड़ेगा', cmpLang: 'भाषा और आवाज़', cmpLangB: 'सीमित', cmpPriv: 'गोपनीयता', cmpPrivA: 'फ़ोन पर ही', cmpPrivB: 'अलग-अलग',
    roadmap: 'आगे की योजना', r1: 'सभी 22 अनुसूचित भारतीय भाषाएँ', r2: 'साधारण फ़ोन वाले परिवारों के लिए WhatsApp हेल्पलाइन बॉट', r3: 'भुगतान से पहले चेतावनी के लिए बैंक और UPI ऐप से जुड़ाव', r4: 'नई ठगी सीखने वाला ऑन-डिवाइस AI मॉडल', yourImpact: 'इस डिवाइस पर आपका प्रभाव'
  });

  /* ---------- theme & senior ---------- */
  function setThemeIcon() { $('#themeBtn use').setAttribute('href', root.classList.contains('dark') ? '#i-sun' : '#i-moon'); }
  FX.setTheme(!root.classList.contains('dark')); setThemeIcon();
  $('#themeBtn').onclick = () => {
    const dark = root.classList.toggle('dark'); localStorage.setItem('rk.theme', dark ? 'dark' : 'light');
    FX.setTheme(!dark); setThemeIcon(); document.querySelector('meta[name=theme-color]').content = dark ? '#0b0d18' : '#f6f4ef';
  };
  $('#seniorBtn').onclick = () => {
    const on = root.classList.toggle('senior'); localStorage.setItem('rk.senior', on ? '1' : '0');
    toast(on ? tx('Senior mode on: bigger text, slower voice', 'सीनियर मोड चालू: बड़े अक्षर, धीमी आवाज़') : tx('Senior mode off', 'सीनियर मोड बंद'));
  };

  /* ---------- tip of the day ---------- */
  let tipI = Math.floor(Date.now() / 864e5) % RK.TIPS.length;
  const showTip = () => { $('#tipText').textContent = tx(RK.TIPS[tipI].en, RK.TIPS[tipI].hi); };
  $('#tipNext').onclick = () => { tipI = (tipI + 1) % RK.TIPS.length; showTip(); };
  $('#tipSpeak').onclick = () => speak($('#tipText').textContent);

  /* ---------- SOS ---------- */
  const done = new Set(JSON.parse(localStorage.getItem('rk.sos') || '[]'));
  function renderSOS() {
    const steps = RK.SOS[H() ? 'hi' : 'en'];
    $('#sosList').innerHTML = steps.map(([i, t, p], k) => `<button class="sos-step ${done.has(k) ? 'done' : ''}" data-k="${k}"><span class="ck">${done.has(k) ? '✓' : ''}</span><span class="si">${ic(i)}</span><span><b>${esc(t)}</b><p>${esc(p)}</p></span></button>`).join('');
    $('#sosProg').textContent = done.size + '/' + steps.length;
    $('#sosBar').style.width = (done.size / steps.length * 100) + '%';
    $$('#sosList .sos-step').forEach(b => b.onclick = () => {
      const k = +b.dataset.k; done.has(k) ? done.delete(k) : done.add(k);
      localStorage.setItem('rk.sos', JSON.stringify([...done])); FX.sfx(done.has(k) ? 'pop' : 'tick');
      if (done.size === steps.length) { FX.sfx('safe'); const [x, y] = FX.centerOf($('#sosList')); FX.burst(x, y, ['#0e9f6e', '#4338ca', '#f97316'], 80); }
      renderSOS();
    });
    showBack();
    $('#fType').innerHTML = RK.FRAUD_TYPES[H() ? 'hi' : 'en'].map(x => `<option>${esc(x)}</option>`).join('');
  }
  /* what they may get back, and by when: RBI's rule for losses up to ₹50,000 */
  function showBack() {
    const n = +$('#fAmt').value.replace(/[^\d.]/g, ''), t = Date.parse($('#fWhen').value), now = Date.now();
    const d = x => new Date(x + 'T00:00:00').toLocaleDateString(H() ? 'hi-IN' : 'en-IN', { day: 'numeric', month: 'long' }), r = n > 0 && t && t <= now ? RK.Refund.refund(n, t, now) : null;
    const both = tx('Tell both 1930 and your bank', '1930 और अपने बैंक, दोनों को बताएँ');
    const [head, body] = !r ? [tx('You may get money back', 'आपको पैसे वापस मिल सकते हैं'), tx(`For payments made in 2027, RBI lets you claim 85% of a loss up to ₹50,000, at most ₹25,000, once in your life. ${both} within 5 days. Fill in the date and amount to see yours.`, `2027 में किए गए भुगतान पर, ₹50,000 तक के नुकसान का 85%, ज़्यादा से ज़्यादा ₹25,000, जीवन में एक बार मिल सकता है। यह RBI का नियम है। ${both}, 5 दिन के अंदर। अपना हिसाब देखने के लिए तारीख़ और रक़म भरें।`)]
      : r.state === 'yes' ? [tx(`You may get back up to ₹${r.back.toLocaleString('en-IN')}`, `आपको ₹${r.back.toLocaleString('en-IN')} तक वापस मिल सकते हैं`), tx(`${both} by ${d(r.by)}. RBI allows this once in your life, even if you were tricked into paying. Your bank checks the claim, so it is not a promise.`, `${both}, ${d(r.by)} तक। RBI जीवन में एक बार इसकी अनुमति देता है, चाहे ठग ने आपसे ही भुगतान करवाया हो। बैंक दावे की जाँच करता है, इसलिए यह पक्का वादा नहीं है।`)]
      : r.state === 'big' ? [tx('Report it now', 'अभी शिकायत करें'), tx(`RBI's small-loss scheme stops at ₹50,000. But if you did nothing wrong, or the bank was careless, you may get all of it back. ${both} by ${d(r.by)}. The bank has to prove it was your fault, not you.`, `RBI की छोटे नुकसान वाली योजना ₹50,000 तक है। पर अगर आपकी ग़लती नहीं थी, या बैंक ने लापरवाही की, तो पूरा पैसा वापस मिल सकता है। ${both}, ${d(r.by)} तक। ग़लती आपकी थी, यह बैंक को साबित करना है।`)]
      : r.state === 'late' ? [tx('Report it anyway', 'फिर भी शिकायत करें'), tx(`The 5 days for RBI's small-loss scheme have passed. ${both} today: money can still be frozen, and if the bank was careless it must pay you back.`, `RBI की छोटे नुकसान वाली योजना के 5 दिन निकल चुके हैं। ${both}, आज ही: पैसा अब भी रोका जा सकता है, और बैंक की लापरवाही हो तो उसे लौटाना होगा।`)]
      : [tx('Report it now', 'अभी शिकायत करें'), tx(`RBI's small-loss scheme covers payments made in 2027, so not this one. ${both} at once: money can still be frozen.`, `RBI की छोटे नुकसान वाली योजना 2027 में किए गए भुगतान के लिए है, इसलिए इस पर लागू नहीं। ${both}, तुरंत: पैसा अब भी रोका जा सकता है।`)];
    $('#cmpBack').innerHTML = `<b>${esc(head)}</b><p>${esc(body)}</p>`;
  }
  $('#fAmt').addEventListener('input', showBack); $('#fWhen').addEventListener('input', showBack);
  $('#cmpMake').onclick = () => {
    const v = id => $(id).value.trim(), when = v('#fWhen') ? new Date(v('#fWhen')).toLocaleString(H() ? 'hi-IN' : 'en-IN') : '—';
    const amt = v('#fAmt') ? '₹' + Number(v('#fAmt').replace(/\D/g, '')).toLocaleString('en-IN') : '—';
    const t = H()
      ? `विषय: साइबर ठगी की शिकायत (${v('#fType')})\n\nमहोदय/महोदया,\nमैं साइबर ठगी की शिकायत दर्ज करना चाहता/चाहती हूँ।\n\n• ठगी का प्रकार: ${v('#fType')}\n• तारीख़ और समय: ${when}\n• गई रक़म: ${amt}\n• ट्रांज़ैक्शन / UTR ID: ${v('#fTxn') || '—'}\n• ठग का नंबर / UPI ID / वेबसाइट: ${v('#fWho') || '—'}\n\nक्या हुआ:\n${v('#fWhat') || '—'}\n\nकृपया इस ट्रांज़ैक्शन की रक़म रोकने (फ़्रीज़ करने) और ज़रूरी कार्रवाई करने की कृपा करें। मेरे पास स्क्रीनशॉट और बैंक SMS सबूत के रूप में हैं।\n\nनाम: ____________\nमोबाइल: ____________`
      : `Subject: Cyber fraud complaint (${v('#fType')})\n\nSir / Madam,\nI want to report a cyber fraud.\n\n• Type of fraud: ${v('#fType')}\n• Date and time: ${when}\n• Amount lost: ${amt}\n• Transaction / UTR ID: ${v('#fTxn') || '—'}\n• Fraudster's phone / UPI ID / website: ${v('#fWho') || '—'}\n\nWhat happened:\n${v('#fWhat') || '—'}\n\nPlease freeze the transferred amount and take the necessary action. I have screenshots and the bank SMS as evidence.\n\nName: ____________\nMobile: ____________`;
    $('#cmpText').textContent = t; $('#cmpOut').hidden = false; FX.sfx('pop');
    $('#cmpOut').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  };
  $('#cmpCopy').onclick = async () => { try { await navigator.clipboard.writeText($('#cmpText').textContent); toast(tx('Copied', 'कॉपी हुआ')); } catch (e) { toast('✕'); } };
  $('#cmpSpeak').onclick = () => speak($('#cmpText').textContent);
  $('#cmpShare').onclick = () => { const t = $('#cmpText').textContent; navigator.share ? navigator.share({ text: t }).catch(() => { }) : window.open('https://wa.me/?text=' + encodeURIComponent(t), '_blank', 'noopener'); };
  $('#cmpPrint').onclick = () => print();

  /* ---------- Scam Library ---------- */
  function renderLib() {
    const q = ($('#learnSearch').value || '').toLowerCase();
    const L = H() ? 'hi' : 'en';
    $('#lib').innerHTML = RK.LIBRARY.filter(x => !q || JSON.stringify(x.en).toLowerCase().includes(q) || JSON.stringify(x.hi).includes(q))
      .map(x => `<button class="lcard" style="--c:${x.color}" data-id="${x.id}"><span class="li">${ic(x.icon)}</span><b>${esc(x[L].t)}</b><p>${esc(x[L].s)}</p><span class="more-l">${tx('How it works →', 'कैसे होती है →')}</span></button>`).join('');
    $$('#lib .lcard').forEach(b => b.onclick = () => openLib(b.dataset.id));
  }
  function openLib(id) {
    const x = RK.LIBRARY.find(y => y.id === id), d = x[H() ? 'hi' : 'en'];
    $('#modalBody').innerHTML = `<span class="m-ico" style="--c:${x.color}">${ic(x.icon)}</span><h3>${esc(d.t)}</h3><p style="color:var(--mute)">${esc(d.s)}</p>
      <h4>${tx('How it works', 'यह कैसे होती है')}</h4><p>${esc(d.how)}</p>
      <h4>${tx('Red flags', 'ख़तरे के संकेत')}</h4><ul class="fl">${d.flags.map(f => `<li>${esc(f)}</li>`).join('')}</ul>
      <h4>${tx('What to do', 'क्या करें')}</h4><ul class="ac">${d.act.map(f => `<li>${esc(f)}</li>`).join('')}</ul>
      <div class="v-actions"><button class="btn primary" id="mSpeak"><svg><use href="#i-speak"/></svg>${tx('Read aloud', 'बोलकर सुनाएँ')}</button>
      ${x.demo ? `<button class="btn ghost" id="mDemo">▶ ${tx('See KinShield catch it', 'किनशील्ड को पकड़ते देखें')}</button>` : ''}</div>`;
    $('#modal').hidden = false; FX.sfx('pop');
    $('#mSpeak').onclick = () => speak(`${d.t}. ${d.how} ${d.flags.join('. ')}. ${d.act.join(' ')}`);
    if ($('#mDemo')) $('#mDemo').onclick = () => {
      closeModal();
      if (RK.CALLS[x.demo]) { RKApp.go('call'); setTimeout(() => RKApp.playCall(x.demo), 400); }
      else if (RK.MESSAGES[x.demo]) { RKApp.go('check'); const m = $('#msgIn'); m.value = RK.MESSAGES[x.demo].text; m.dispatchEvent(new Event('input')); setTimeout(() => $('#checkBtn').click(), 500); }
    };
  }
  function closeModal() { $('#modal').hidden = true; LL.stopSpeak(); }
  $('#modal').addEventListener('click', e => { if (e.target.closest('[data-close]')) closeModal(); });
  addEventListener('keydown', e => { if (e.key === 'Escape' && !$('#modal').hidden) closeModal(); });
  $('#learnSearch').addEventListener('input', renderLib);

  /* ---------- SDG impact ---------- */
  const AVG_LOSS = 22845e7 / 3640000; // ₹ lost per complaint, I4C 2024 (≈ ₹62,800)
  const fmtL = v => v >= 1e7 ? '₹' + (v / 1e7).toLocaleString('en-IN', { maximumFractionDigits: 1 }) + ' Cr' : '₹' + Math.round(v).toLocaleString('en-IN');
  function renderImpact() {
    const L = H() ? 'hi' : 'en';
    $('#sdgs').innerHTML = RK.SDGS.map(s => `<div class="sdg" style="--c:${s.color}" data-reveal><span class="n">${s.n}</span><b>${esc(s[L][0])}</b><p>${esc(s[L][1])}</p></div>`).join('');
    FX.reveal($('#s-impact')); calc();
    const log = JSON.parse(localStorage.getItem('rk.log') || '[]');
    FX.count($('#miChecks'), log.length); FX.count($('#miBlocked'), log.filter(x => x.level === 'danger').length);
    FX.count($('#miMoney'), log.reduce((a, x) => a + (x.money || 0), 0), 1200, v => '₹' + Math.round(v).toLocaleString('en-IN'));
  }
  function calc() {
    const users = Math.round(Math.pow(10, +$('#cUsers').value)), rate = +$('#cRate').value / 100, stop = +$('#cStop').value / 100;
    $('#cUsersV').textContent = users.toLocaleString('en-IN'); $('#cRateV').textContent = (rate * 100) + '%'; $('#cStopV').textContent = Math.round(stop * 100) + '%';
    $('#cOut').textContent = fmtL(users * rate * stop * AVG_LOSS);
    $('#cNote').textContent = tx(`Uses the average reported loss per complaint in India: ≈ ₹${Math.round(AVG_LOSS).toLocaleString('en-IN')} (I4C, 2024).`, `भारत में प्रति शिकायत औसत नुकसान: ≈ ₹${Math.round(AVG_LOSS).toLocaleString('en-IN')} (I4C, 2024)।`);
  }
  ['#cUsers', '#cRate', '#cStop'].forEach(id => $(id).addEventListener('input', calc));

  /* ---------- share warning image ---------- */
  function shareCard() {
    const r = window.RKApp && RKApp.last && RKApp.last(); if (!r) return;
    const c = document.createElement('canvas'); c.width = 1080; c.height = 1350; const x = c.getContext('2d');
    const col = { danger: '#d6331d', careful: '#8f5a00', safe: '#127448' }[r.level];
    x.fillStyle = col; x.fillRect(0, 0, 1080, 1350);
        x.fillStyle = '#fff'; x.font = '800 54px "Anek Latin", "Anek Devanagari", sans-serif'; x.fillText('KinShield', 80, 130);
    const lvl = { danger: tx('DANGER: SCAM ALERT', 'ख़तरा: ठगी चेतावनी'), careful: tx('BE CAREFUL', 'सावधान रहें'), safe: tx('LOOKS SAFE', 'सुरक्षित लगता है') }[r.level];
    x.font = '800 66px "Anek Latin", "Anek Devanagari", sans-serif'; x.fillText(lvl, 80, 300);
    const title = document.getElementById('vTitle') ? document.getElementById('vTitle').textContent : '';
    const wrap = (t, y, size, lh, max = 920) => { x.font = `700 ${size}px "Anek Latin", "Anek Devanagari", sans-serif`; let line = ''; for (const w of t.split(' ')) { const tt = line ? line + ' ' + w : w; if (x.measureText(tt).width > max && line) { x.fillText(line, 80, y); y += lh; line = w; } else line = tt; } x.fillText(line, 80, y); return y + lh; };
    let y = wrap(title, 420, 58, 70);
    x.font = '800 200px "Anek Latin", "Anek Devanagari", sans-serif'; const big = String(r.score != null && r.kind !== 'label' ? r.score : r.gaugeValue); x.fillText(big, 80, y + 170); const bigW = x.measureText(big).width;
    x.font = '700 40px "Anek Latin", "Anek Devanagari", sans-serif'; x.fillStyle = 'rgba(255,255,255,.8)'; x.fillText('/100 ' + tx('risk', 'ख़तरा'), 80 + bigW + 22, y + 170);
    y += 260; x.fillStyle = '#fff';
    (r.tactics || []).slice(0, 4).forEach(t => { y = wrap('• ' + (RK.TACTICS[t.id][H() ? 'hi' : 'en']), y, 44, 64); });
    x.fillStyle = 'rgba(255,255,255,.15)'; x.fillRect(0, 1150, 1080, 200);
    x.fillStyle = '#fff'; x.font = '800 44px "Anek Latin", "Anek Devanagari", sans-serif'; x.fillText(tx('Scammed? Call 1930', 'ठगी हुई? 1930 पर कॉल करें'), 80, 1235);
    x.font = '600 34px "Anek Latin", "Anek Devanagari", sans-serif'; x.fillText(tx('Check yours free: ', 'मुफ़्त जाँचें: ') + 'akshatinnovate-png.github.io/KinShield', 80, 1295);
    c.toBlob(async b => {
      const file = new File([b], 'rakshak-warning.png', { type: 'image/png' });
      if (navigator.canShare && navigator.canShare({ files: [file] })) { try { await navigator.share({ files: [file], title: 'KinShield' }); return; } catch (e) { } }
      const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = 'rakshak-warning.png'; a.click(); toast(tx('Warning image saved. Share it in your family group!', 'चेतावनी फ़ोटो सेव हुई। परिवार ग्रुप में शेयर करें!'));
    }, 'image/png');
  }
  new MutationObserver(() => {
    const va = $('#result .v-actions'); if (!va || va.querySelector('.share-img')) return;
    const b = document.createElement('button'); b.className = 'btn ghost share-img'; b.innerHTML = `<svg><use href="#i-image"/></svg><span>${tx('Share warning image', 'चेतावनी फ़ोटो शेयर करें')}</span>`;
    b.onclick = shareCard; va.appendChild(b);
  }).observe($('#result'), { childList: true });

  /* ---------- install ---------- */
  let deferred = null;
  addEventListener('beforeinstallprompt', e => { e.preventDefault(); deferred = e; });
  $('#installBtn').onclick = async () => {
    if (deferred) { deferred.prompt(); deferred = null; return; }
    const t = $('#toast'); t.textContent = tx('Open your browser menu and choose “Install” or “Add to Home screen”.', 'ब्राउज़र मेन्यू खोलें और “Install” या “Add to Home screen” चुनें।');
    t.classList.add('on'); setTimeout(() => t.classList.remove('on'), 5000);
  };

  /* ---------- home: ask box + scam names ---------- */
  const askIn = $('#askIn');
  $('#askForm').onsubmit = e => {
    e.preventDefault(); const v = askIn.value.trim();
    if (!v) { askIn.focus(); toast(tx('Paste a message or link first', 'पहले मैसेज या लिंक पेस्ट करें')); return; }
    if (RK.caseTake && RK.caseTake(v, () => check(v))) return; // they are telling us what happened, not showing us a message
    check(v);
  };
  const check = v => {
    $('#msgIn').value = v; RKApp.showResult(RK.analyzeText(v, 'message'));
  };
  askIn.onkeydown = e => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) $('#askForm').requestSubmit(); };
  $('#askPaste').onclick = async () => { try { askIn.value = await navigator.clipboard.readText(); } catch (e) { toast(tx('Long-press the box and choose Paste', 'बॉक्स को दबाकर रखें और पेस्ट चुनें')); } askIn.focus(); };
  $('#askDemo').onclick = () => { askIn.value = RK.MESSAGES.kyc.text; setTimeout(() => $('#askForm').requestSubmit(), 650); };
  function renderNames() {
    const L = H() ? 'hi' : 'en';
    $('#namesList').innerHTML = RK.LIBRARY.map(x => `<button type="button" data-id="${x.id}">${esc(x[L].t.replace(/^'|'$/g, ''))}</button>`).join('<i aria-hidden="true">/</i> ');
    $$('#namesList button').forEach(b => b.onclick = () => openLib(b.dataset.id));
  }
  renderNames();

  /* ---------- live scam alerts feed ---------- */
    const TYPE_ICON = { arrest: 'siren', qr: 'qr', kyc: 'landmark', job: 'briefcase', invest: 'trending', otp: 'key', family: 'users', lottery: 'gift', loan: 'card', shop: 'cart', other: 'news' };
  let alerts = null, alShow = 5;
  const ago = iso => {
    const m = Math.max(1, Math.round((Date.now() - Date.parse(iso)) / 60000));
    if (m < 60) return tx(m + ' min ago', m + ' मिनट पहले');
    const h = Math.round(m / 60); if (h < 24) return tx(h + ' h ago', h + ' घंटे पहले');
    const d = Math.round(h / 24); return tx(d + (d === 1 ? ' day ago' : ' days ago'), d + ' दिन पहले');
  };
  async function loadAlerts() {
    try {
      const j = await (await fetch('data/alerts.json', { cache: 'no-store' })).json();
      if (j.items.length) { alerts = j; localStorage.setItem('rk.alerts', JSON.stringify(j)); }
    } catch (e) { /* no internet: show the saved ones */ }
    if (!alerts) { try { alerts = JSON.parse(localStorage.getItem('rk.alerts')); } catch (e) { } }
    renderAlerts();
  }
  function renderAlerts() {
    const box = $('#alList'); if (!box) return;
    if (!alerts || !alerts.items) { box.innerHTML = `<p class="hint">${tx('Alerts need internet. Showing nothing offline yet.', 'अलर्ट के लिए इंटरनेट चाहिए।')}</p>`; return; }
    const pref = H() ? 'hi' : 'en';
    const list = [...alerts.items].sort((a, b) => (b.lang === pref) - (a.lang === pref) || Date.parse(b.date) - Date.parse(a.date));
    box.innerHTML = list.slice(0, alShow).map(a => `<a class="al" href="${esc(a.link)}" target="_blank" rel="noopener noreferrer"><span class="al-ico">${ic(TYPE_ICON[a.type] || 'news')}</span><span><b>${Date.now() - Date.parse(a.date) < 864e5 ? `<span class="new">${tx('NEW', 'नया')}</span>` : ''}${esc(a.title)}</b><small>${esc(a.source || '')} · ${ago(a.date)}</small></span></a>`).join('');
    $('#alUpd').textContent = tx('Updated ', 'अपडेट: ') + ago(alerts.updated);
    $('#alMore').hidden = alShow >= list.length;
  }
  $('#alMore').onclick = () => { alShow += 8; renderAlerts(); };
  loadAlerts(); setInterval(loadAlerts, 15 * 60000);

  /* ---------- screen hooks + language ---------- */
  function onScreen() {
    const s = (location.hash || '#home').slice(1);
    if (s === 'sos') renderSOS(); else if (s === 'learn') renderLib(); else if (s === 'impact') renderImpact(); else if (s === 'home') showTip();
  }
  const origGo = RKApp.go; RKApp.go = (n, o) => { origGo(n, o); onScreen(); };
  document.addEventListener('click', e => { if (e.target.closest('[data-go]')) setTimeout(onScreen, 30); });
  $('#langBtn').addEventListener('click', () => setTimeout(() => {
    $$('[data-i]').forEach(el => { const k = el.dataset.i; if (el.dataset.en != null) el.textContent = H() && RK.HI[k] ? RK.HI[k] : el.dataset.en; });
    $$('[data-ph]').forEach(el => { if (el.dataset.phEn == null) el.dataset.phEn = el.placeholder; el.placeholder = H() && RK.HI[el.dataset.ph] ? RK.HI[el.dataset.ph] : el.dataset.phEn; });
    showTip(); onScreen(); renderAlerts(); renderNames();
  }, 20));
  addEventListener('hashchange', onScreen);
  if (H()) $$('[data-i]').forEach(el => { const k = el.dataset.i; if (RK.HI[k]) el.textContent = RK.HI[k]; });
  showTip(); setTimeout(onScreen, 300);
})();
