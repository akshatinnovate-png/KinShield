/* KinShield on the case: the screen. case-core.js decides; this shows one thing to do at a time, and does by itself whatever needs no person:
   writes the complaint, keeps their UPI ID on watch, collects what Guard noticed, works out the money-back date and writes the message to family.
   It never calls, sends or pays. Those are always the person's own tap. While a scammer may be listening it makes no sound. */
(function () {
  'use strict';
  const K = RK.Case, KEY = 'ks.case', N = window.RakshakNative || null, at = document.getElementById('caseBox'); if (!at) return;
  const $ = s => at.querySelector(s), esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const H = () => document.documentElement.lang === 'hi', T = (en, hi) => (H() ? hi : en), rs = n => '₹' + (+n).toLocaleString('en-IN');
  const toast = m => { const t = document.getElementById('toast'); t.textContent = m; t.classList.add('on'); clearTimeout(t._t); t._t = setTimeout(() => t.classList.remove('on'), 3000); };
  const get = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
  let C = get(KEY, null); if (C && (C.v !== 1 || !C.F || !C.done)) C = null;
  const save = () => { try { C ? localStorage.setItem(KEY, JSON.stringify(C)) : localStorage.removeItem(KEY); } catch { /* storage full: it still works until closed */ } };
  const family = () => { const f = get('rk.fm', null), s = get('rk.set', {}); const c = f && f.elder && f.elder.checker; return c ? { name: c.name, phone: c.phone } : s.gPhone ? { name: s.gName || '', phone: s.gPhone } : null; };

  /* what the phone itself noticed today: Guard's notes, never the words of a message */
  function found() {
    const g = get('ks.guard', {}), day = Date.now() - 864e5, S = g.S || {}, num = w => { const d = String(w).replace(/\D/g, ''); return d.length >= 10 ? d.slice(-10) : null; };
    return { phones: [...new Set([...(S.calls || []), ...(S.msgs || [])].filter(x => (x.at || x.from || 0) > day).map(x => num(x.who)).filter(Boolean))], ids: [], call: (S.calls || []).some(c => c.to == null), remote: (S.remote || []).length > 0 };
  }
  /* the sealed record keeps step with the case: what the phone noticed, then every word, fact and step, in order */
  async function seal(e, D) {
    const R = RK.record; if (!R) return null; await R.gather(get('ks.guard', null), get('rk.fm', null)); if (e.say) await R.add('told', { t: D.words[D.words.length - 1].t });
    for (const f of ['paid', 'amount', 'at', 'ids', 'phones', 'links', 'call', 'remote', 'secret', 'utr']) { const v = D.F[f]; if (v != null && !(Array.isArray(v) && !v.length)) await R.add('fact', { f, v, ...(f === 'at' && D.F.near ? { near: true } : {}) }, 'f' + f); else if (e.fact === f) await R.add('fact', { f, v: null }, 'f' + f); }
    if (e.did) await R.add('done', { s: e.did }); if (e.undo) await R.add('undo', { s: e.undo }); return R.noticed() ? R.head() : null;
  }
  /* draw again when something finished in the background: keep what is being typed, and a screen reader's place */
  function again() {
    const i = $('#csIn'), t = i && i.value, box = $('#caseBox'), a = document.activeElement, was = a && box && box.contains(a) ? (a === i ? '#csIn' : a.matches('.cs-now h2') ? '.cs-now h2' : '') : ''; draw();
    const j = $('#csIn'); if (j && t) j.value = t; const f = was && $(was); if (f) f.focus({ preventScroll: true });
  }
  function step(e) { // one event, and then everything KinShield can do about it by itself
    C = K.next(C || K.blank(Date.now()), e, Date.now()); save();
    if (C.F.ids.length && (C.F.paid || C.F.asked) && RK.Heard) RK.Heard.add(C.F.ids.join(' '), 'msg', true);
    C.alarm = null; const D = C, F = D.F; seal(e, D).catch(() => null).then(h => { if (h && C === D) again(); return RK.sound && C === D ? RK.sound(F.paid === true || F.asked ? F.ids : [], F.paid === true || F.asked ? F.phones : [], h) : null; }).then(a => { if (a && C && C.F === F) { C.alarm = { link: a.link, what: a.what }; save(); again(); } }, () => { /* the message still goes, without the warning */ });
    if (C.F.call === true) { try { LL.stopSpeak(); } catch { /* nothing was speaking */ } }
    draw();
  }
  const start = (e, extra) => { C = C || K.blank(Date.now()); const f = found(); if (f.phones.length || f.call || f.remote) { C = K.next(C, { found: f }, Date.now()); C.guard = f.phones; } if (extra) C = K.next(C, extra, Date.now()); step(e); RKApp.go('case'); scrollTo({ top: 0 }); };

  const ASK = {
    call: [T => T('Are they still on the phone?', 'क्या वे अभी भी फ़ोन पर हैं?')], paid: [T => T('Has any money left your account?', 'क्या आपके खाते से पैसे गए हैं?')],
    secret: [T => T('Did you share or type an OTP, PIN, password or card number?', 'क्या आपने ओटीपी, पिन, पासवर्ड या कार्ड नंबर बताया या डाला?')],
    remote: [T => T('Did they have you install an app or share your screen?', 'क्या उन्होंने कोई ऐप डलवाया या स्क्रीन शेयर करवाई?')] };
  const did = (id, t) => `<button class="btn cs-main" data-did="${id}">${t}</button>`;
  const plea = () => { const F = C.F; return F.paid === true ? T(`I think I have been cheated${F.amount ? ' of ' + rs(F.amount) : ''}. Please call me now.`, `मुझे लगता है मेरे साथ ${F.amount ? rs(F.amount) + ' की ' : ''}ठगी हुई है। कृपया अभी फ़ोन करें।`) : T('Someone is trying to cheat me. Please call me now.', 'कोई मुझे ठगने की कोशिश कर रहा है। कृपया अभी फ़ोन करें।'); };
  const message = () => plea() + (C.alarm && family() && RK.paired(family().phone) ? (C.alarm.what.length ? T('\n\nKinShield: this warning protects your phone from the same scammer:\n', '\n\nकिनशील्ड: यह चेतावनी आपके फ़ोन को उसी ठग से बचाती है:\n') : T('\n\nKinShield: please open this. Your phone then remembers when you heard, which helps prove what happened:\n', '\n\nकिनशील्ड: कृपया इसे खोलें। आपके फ़ोन को याद रहेगा कि आपको कब पता चला, इससे सबूत मज़बूत होता है:\n')) + C.alarm.link : '');
  function STEP(id) {
    const F = C.F, f = family();
    switch (id) {
      case 'hangup': return { t: T('Hang up now', 'अभी फ़ोन काटें'), p: T('You don’t have to explain or say goodbye. Real police, courts and banks never keep you on a call.', 'कुछ समझाने या अलविदा कहने की ज़रूरत नहीं। असली पुलिस, अदालत और बैंक आपको कॉल पर नहीं रोकते।'), b: did(id, T('I’ve hung up', 'मैंने काट दिया')) };
      case 'cut': return { t: T('Switch on airplane mode', 'एयरप्लेन मोड चालू करें'), p: T('They may still see this screen. Swipe down and tap the airplane, then delete the app they had you install. KinShield works without internet. Switch it back on when the app is gone.', 'वे शायद अब भी यह स्क्रीन देख रहे हैं। ऊपर से नीचे स्वाइप करके हवाई जहाज़ दबाएँ, फिर उनका डलवाया ऐप हटाएँ। किनशील्ड बिना इंटरनेट चलता है। ऐप हटने के बाद इंटरनेट चालू करें।'), b: did(id, T('The app is gone', 'ऐप हटा दिया')) };
      case 'look': return { t: T('Check whether money has left', 'देखें कि पैसे गए या नहीं'), p: T('Look at the latest message from your bank, or open your bank’s app yourself.', 'बैंक का सबसे नया मैसेज देखें, या खुद बैंक का ऐप खोलें।'), b: `<button class="btn cs-main" data-fact="paid" data-v="true">${T('Money is gone', 'पैसे गए हैं')}</button><button class="btn cs-alt" data-fact="paid" data-v="false">${T('Nothing is gone', 'कुछ नहीं गया')}</button>` };
      case 'c1930': return { t: T('Call 1930', '1930 पर कॉल करें'), p: T('The government’s fraud helpline can ask banks to stop the money. Every minute counts. Read out the details below.', 'सरकार की यह हेल्पलाइन बैंकों से पैसे रुकवा सकती है। हर मिनट कीमती है। नीचे लिखी जानकारी पढ़कर बताएँ।'), b: `<a class="btn cs-main" href="tel:1930">${T('Call 1930', '1930 मिलाएँ')}</a>` + `<button class="btn cs-alt" data-did="${id}">${T('I’ve told them', 'मैंने बता दिया')}</button>`, facts: true };
      case 'bank': return { t: T('Call your bank', 'अपने बैंक को कॉल करें'), p: T('Use the number on the back of your card, not one from a search or a message. ', 'कार्ड के पीछे लिखा नंबर ही मिलाएँ, इंटरनेट या मैसेज वाला नहीं। ') + (F.secret || F.remote ? T('Ask them to block your card, UPI and net banking. ', 'कार्ड, UPI और नेट बैंकिंग बंद करवाएँ। ') : '') + (F.paid === true ? T('Report the fraud and write down the complaint number.', 'ठगी की शिकायत करें और शिकायत नंबर लिख लें।') : ''), b: did(id, T('My bank knows', 'बैंक को बता दिया')), facts: F.paid === true };
      case 'pins': return { t: T('Change your PIN and passwords', 'पिन और पासवर्ड बदलें'), p: T('Start with your UPI PIN, then net banking, then email.', 'पहले UPI पिन, फिर नेट बैंकिंग, फिर ईमेल।'), b: did(id, T('Changed', 'बदल दिए')) };
      case 'nopay': return { t: T('Don’t pay', 'पैसे मत भेजें'), p: T('Nothing bad happens if you wait. If it is real, it will still be real tomorrow, in person.', 'रुकने से कुछ बुरा नहीं होगा। अगर बात सच है, तो कल भी सच रहेगी।'), b: did(id, T('I won’t pay', 'नहीं भेजूँगा/भेजूँगी')) };
      case 'family': return { t: f && f.name ? T(`Tell ${f.name}`, `${f.name} को बताएँ`) : T('Tell someone you trust', 'किसी अपने को बताएँ'), p: T('Scammers want you alone. This message is ready to send:', 'ठग चाहते हैं कि आप अकेले रहें। यह मैसेज तैयार है:') + ` <q>${esc(plea())}</q>` + (C.alarm && C.alarm.what.length && f && RK.paired(f.phone) ? ` ${T('A signed warning goes with it, so their phone is on guard against', 'साथ में साइन की हुई चेतावनी जाएगी, ताकि उनका फ़ोन इनसे सावधान रहे:')} <b>${esc(C.alarm.what.join(', '))}</b>` : ''), b: `<a class="btn cs-main" target="_blank" rel="noopener" href="https://wa.me/${f ? String(f.phone).replace(/\D/g, '') : ''}?text=${encodeURIComponent(message())}">${T('Open WhatsApp', 'WhatsApp खोलें')}</a><button class="btn cs-alt" data-did="${id}">${T('They know', 'बता दिया')}</button>` };
      case 'keep': return { t: T('Save the proof', 'सबूत बचाएँ'), p: T('Take screenshots of the chat, their number and the payment. Don’t delete or block anything yet. KinShield has sealed what this phone noticed: save that file too.', 'चैट, उनके नंबर और भुगतान के स्क्रीनशॉट लें। अभी कुछ मिटाएँ या ब्लॉक न करें। इस फ़ोन ने जो देखा, किनशील्ड ने उसे सील कर दिया है: वह फ़ाइल भी सेव करें।'), b: `<button class="btn cs-main" data-save>${T('Save the proof file', 'सबूत की फ़ाइल सेव करें')}</button>` + `<button class="btn cs-alt" data-did="${id}">${T('Saved', 'सेव कर लिए')}</button>` };
      case 'portal': return { t: T('Send your complaint', 'शिकायत भेजें'), p: T('It is written, and at the bottom of this page. Copy it, open cybercrime.gov.in and paste it there.', 'शिकायत लिखी जा चुकी है, इसी पेज के नीचे है। कॉपी करें, cybercrime.gov.in खोलें और वहाँ पेस्ट करें।'), b: `<button class="btn cs-main" data-copy>${T('Copy the complaint', 'शिकायत कॉपी करें')}</button><a class="btn cs-alt" href="https://cybercrime.gov.in" target="_blank" rel="noopener">${T('Open the website', 'वेबसाइट खोलें')}</a><button class="btn cs-alt" data-did="${id}">${T('I’ve sent it', 'मैंने भेज दी')}</button>`, facts: true };
    }
  }
  const money = () => (C.F.paid === true && C.F.amount && C.F.at ? RK.Refund.refund(+C.F.amount, C.F.at, Date.now()) : null), date = d => new Date(d + 'T00:00:00').toLocaleDateString(H() ? 'hi-IN' : 'en-IN', { day: 'numeric', month: 'long' });
  /* what KinShield has already done, without being asked */
  function work() {
    const F = C.F, out = [], r = money(), f = family();
    if (C.guard && C.guard.length) out.push([T('Found their number', 'उनका नंबर ढूँढा'), T('From what Guard noticed: ', 'गार्ड ने जो देखा उससे: ') + C.guard.join(', ')]);
    if (F.ids.length && (F.paid || F.asked)) out.push([T('Put their UPI ID on watch', 'उनकी UPI आईडी पर नज़र'), T(`For a day, KinShield questions any payment to ${F.ids.join(', ')}`, `एक दिन तक ${F.ids.join(', ')} को भुगतान पर किनशील्ड सवाल करेगा`)]);
    if (C.alarm && C.alarm.what.length) out.push([T('Signed a warning for your family', 'परिवार के लिए चेतावनी साइन की'), T('About ', '') + C.alarm.what.join(', ')]);
    if (RK.record && RK.record.noticed()) { const w = RK.record.wits().at(-1); out.push([T('Sealed a record as proof', 'सबूत का रिकॉर्ड सील किया'), `<button class="tlink" data-proof>${w ? esc(T(`${w.name}’s phone confirmed it. See it`, `${w.name} के फ़ोन ने पुष्टि की। देखें`)) : T('See what it shows', 'देखें इसमें क्या है')}</button>`]); }
    if (F.paid === true) out.push([T('Wrote your complaint', 'शिकायत लिखी'), `<button class="tlink" data-letter>${T('Read it', 'पढ़ें')}</button>`]);
    if (r) out.push([T('Worked out what you may get back', 'कितना वापस मिल सकता है, निकाला'), r.state === 'yes' ? T(`Up to ${rs(r.back)}, if 1930 and your bank both know by ${date(r.by)}. RBI allows this once in your life, and your bank checks the claim.`, `${rs(r.back)} तक, अगर ${date(r.by)} तक 1930 और बैंक दोनों को पता हो। RBI जीवन में एक बार देता है, और बैंक दावा जाँचता है।`) : r.state === 'big' ? T(`RBI’s small-loss scheme stops at ₹50,000. If you did nothing wrong, you may get more. Tell both 1930 and your bank by ${date(r.by)}.`, `RBI की योजना ₹50,000 तक है। आपकी ग़लती नहीं थी तो ज़्यादा भी मिल सकता है। ${date(r.by)} तक 1930 और बैंक दोनों को बताएँ।`) : r.state === 'late' ? T('The 5 days for RBI’s small-loss scheme have passed. Report it anyway: money can still be frozen.', 'RBI योजना के 5 दिन निकल चुके हैं। फिर भी शिकायत करें, पैसे अब भी रुक सकते हैं।') : T('RBI’s small-loss scheme covers only payments made in 2027. Report it anyway: money can still be frozen.', 'RBI की योजना सिर्फ़ 2027 के भुगतान के लिए है। फिर भी शिकायत करें, पैसे अब भी रुक सकते हैं।')]);
    if (!C.done.family && (F.paid || F.call || F.asked) && f && f.name) out.push([T(`Wrote a message to ${f.name}`, `${f.name} के लिए मैसेज लिखा`), T('It waits for your tap', 'भेजना आपके हाथ में है')]);
    return out;
  }
  const NAMES = { hangup: ['Hang up', 'फ़ोन काटें'], cut: ['Internet off, app deleted', 'इंटरनेट बंद, ऐप हटाया'], look: ['Check your account', 'खाता देखें'], c1930: ['Call 1930', '1930 पर कॉल'], bank: ['Call your bank', 'बैंक को कॉल'], pins: ['Change PIN and passwords', 'पिन और पासवर्ड बदलें'], nopay: ['Don’t pay', 'पैसे न भेजें'], family: ['Tell someone you trust', 'किसी अपने को बताएँ'], keep: ['Save the proof', 'सबूत बचाएँ'], portal: ['Send your complaint', 'शिकायत भेजें'] };
  const FACT = { call: [['On the phone with them', 'वे फ़ोन पर हैं'], ['The call is over', 'कॉल ख़त्म']], paid: [['Money has left', 'पैसे गए हैं'], ['No money has left', 'पैसे नहीं गए']], secret: [['An OTP, PIN or password got out', 'ओटीपी, पिन या पासवर्ड पता चला'], ['No secrets shared', 'कुछ गुप्त नहीं बताया']], remote: [['They could see this phone', 'वे फ़ोन देख सकते थे'], ['No app, no screen sharing', 'न ऐप, न स्क्रीन शेयर']], asked: [['They want money', 'वे पैसे माँग रहे हैं'], null] };
  const local = t => new Date(t - new Date(t).getTimezoneOffset() * 6e4).toISOString().slice(0, 16);

  function draw() {
    bar();
    if (!C) { // nothing yet: say it, or tap what fits
      at.innerHTML = `<div class="cs-now"><h2 tabindex="-1">${T('What happened?', 'क्या हुआ?')}</h2><p>${T('Say it the way you would tell a friend. KinShield works out what to do first.', 'जैसे किसी दोस्त को बताते हैं, वैसे लिखें। पहले क्या करना है, किनशील्ड बताएगा।')}</p>
        <form id="csSay"><label class="sr" for="csIn">${T('What happened?', 'क्या हुआ?')}</label><textarea id="csIn" class="input" rows="3" placeholder="${T('I sent ₹5,000 to a man who said he was from the police…', 'एक आदमी ने कहा वह पुलिस से है, मैंने ₹5,000 भेज दिए…')}"></textarea><button class="btn cs-main">${T('Help me', 'मदद करें')}</button></form>
        <div class="cs-or"><span>${T('Or tap what fits:', 'या जो सही हो, दबाएँ:')}</span><button class="btn cs-alt" data-start="call">${T('They’re on the phone now', 'वे अभी फ़ोन पर हैं')}</button><button class="btn cs-alt" data-start="paid">${T('I sent money', 'मैंने पैसे भेजे')}</button><button class="btn cs-alt" data-start="secret">${T('I shared an OTP or PIN', 'ओटीपी या पिन बताया')}</button><button class="btn cs-alt" data-start="remote">${T('They can see my screen', 'वे स्क्रीन देख रहे हैं')}</button></div></div>`;
      return wire();
    }
    const F = C.F, p = K.plan(F, C.done, Date.now()), id = p.steps[0], doneN = Object.keys(C.done).length; let now, facts = false;
    if (p.ask) now = `<div class="cs-now"><p class="cs-k">${doneN ? T('One question', 'एक सवाल') : T('First, one question', 'पहले, एक सवाल')}</p><h2 tabindex="-1">${ASK[p.ask][0](T)}</h2><div class="cs-go"><button class="btn cs-main" data-fact="${p.ask}" data-v="true">${T('Yes', 'हाँ')}</button><button class="btn cs-main" data-fact="${p.ask}" data-v="false">${T('No', 'नहीं')}</button>${p.ask !== 'call' ? `<button class="btn cs-alt" data-fact="${p.ask}" data-v="maybe">${T('Not sure', 'पक्का नहीं')}</button>` : ''}</div></div>`;
    else if (id) { const s = STEP(id); facts = s.facts; now = `<div class="cs-now ${id === 'hangup' || id === 'c1930' || id === 'cut' ? 'hot' : ''}"><p class="cs-k">${T(`Do this now. ${p.steps.length === 1 ? 'It is the last step' : p.steps.length - 1 + ' more after it'}`, `अभी यह करें। ${p.steps.length === 1 ? 'यह आख़िरी कदम है' : 'इसके बाद ' + (p.steps.length - 1) + ' और'}`)}</p><h2 tabindex="-1">${s.t}</h2><p>${s.p}</p><div class="cs-go">${s.b}</div>${F.call === true ? `<p class="cs-quiet">${T('KinShield stays silent while they can hear you.', 'जब तक वे सुन सकते हैं, किनशील्ड आवाज़ नहीं करेगा।')}</p>` : `<button class="cs-say" data-say>${T('Read it to me', 'पढ़कर सुनाएँ')}</button>`}</div>`; }
    else now = `<div class="cs-now ok"><h2 tabindex="-1">${F.paid === true ? T('You have done everything you can today', 'आज जो हो सकता था, आपने सब किया') : doneN ? T('You’re safe now', 'अब आप सुरक्षित हैं') : T('Nothing is lost', 'कुछ नहीं गया')}</h2><p>${F.paid === true ? T('Someone may now offer to get your money back for a fee. That is the next scam. Real help is free.', 'अब कोई फ़ीस लेकर पैसे वापस दिलाने की बात कर सकता है। यही अगली ठगी है। असली मदद मुफ़्त है।') : T('If they call again, you can hang up. If anything changes, write it below.', 'दोबारा फ़ोन आए तो काट दें। कुछ बदले तो नीचे लिखें।')}</p><div class="cs-go">${F.paid === true && !N && money() && money().by >= new Date().toISOString().slice(0, 10) ? `<button class="btn cs-alt" data-ics>${T('Remind me to follow up', 'मुझे याद दिलाएँ')}</button>` : ''}<button class="btn cs-alt" data-go="home">${T('Go home', 'होम पर जाएँ')}</button></div></div>`;
    const w = work(), chips = Object.keys(FACT).filter(k => F[k] != null && (F[k] !== false || FACT[k][1])).map(k => `<li><span><b>${F[k] === 'maybe' ? T('Not sure: ', 'पक्का नहीं: ') : ''}${T(...FACT[k][F[k] === false ? 1 : 0])}</b>${F.from[k] ? `<small>“${esc(F.from[k])}”</small>` : ''}</span><button class="tlink" data-wrong="${k}">${T('That’s wrong', 'यह ग़लत है')}</button></li>`).join('');
    const form = F.paid === true && (facts || (!p.ask && !id)) ? `<section class="card pad ${facts ? 'cs-first' : ''}"><div class="panel-title"><span>${T('What they will ask you', 'वे आपसे क्या पूछेंगे')}</span></div><div class="cs-form">
      <label>${T('How much', 'कितने पैसे')}<input class="input" data-in="amount" inputmode="numeric" value="${F.amount != null ? esc(F.amount) : ''}" placeholder="${F.amounts ? esc(F.amounts.join(' + ')) + '?' : '5000'}"></label>
      <label>${T('When', 'कब')}<input class="input" data-in="at" type="datetime-local" value="${F.at ? local(F.at) : ''}">${F.near ? `<small>${T('Roughly, from what you said', 'आपकी बात से, लगभग')}</small>` : ''}</label>
      <label>${T('Transaction number (UTR), in your payment app', 'लेनदेन नंबर (UTR), भुगतान ऐप में')}<input class="input" data-in="utr" inputmode="numeric" value="${esc(F.utr || '')}" placeholder="4123…"></label>
      <label>${T('Their UPI ID or phone number', 'उनकी UPI आईडी या फ़ोन नंबर')}<input class="input" data-in="who" value="${esc([...F.ids, ...F.phones].join(', '))}" placeholder="name@bank"></label></div></section>` : '';
    at.innerHTML = now + form + `<div class="cs-two"><section class="card pad"><div class="panel-title"><span>${T('What KinShield understood', 'किनशील्ड ने क्या समझा')}</span></div><ul class="cs-list">${chips || `<li><span>${T('Nothing yet', 'अभी कुछ नहीं')}</span></li>`}</ul>
        <form id="csSay"><label class="lbl" for="csIn">${T('Something changed, or got left out?', 'कुछ बदला, या छूट गया?')}</label><textarea id="csIn" class="input" rows="2" placeholder="${T('He called again…', 'उसने फिर फ़ोन किया…')}"></textarea><button class="btn primary">${T('Tell KinShield', 'किनशील्ड को बताएँ')}</button></form></section>
      <section class="card pad">${w.length ? `<div class="panel-title"><span>${T('KinShield has already', 'किनशील्ड कर चुका है')}</span></div><ul class="cs-list">${w.map(([a, b]) => `<li><span><b>${a}</b><small>${/^<button/.test(b) ? b : esc(b)}</small></span></li>`).join('')}</ul>` : ''}
        ${p.steps.length || doneN ? `<div class="panel-title ${w.length ? 'spaced' : ''}"><span>${T('The plan', 'योजना')}</span></div><ol class="cs-plan">${Object.entries(C.done).sort((a, b) => a[1] - b[1]).map(([k, t]) => `<li class="done"><span>${T(...NAMES[k])}</span><small>${new Date(t).toLocaleTimeString(H() ? 'hi-IN' : 'en-IN', { hour: 'numeric', minute: '2-digit' })} <button class="tlink" data-undo="${k}">${T('Undo', 'वापस')}</button></small></li>`).join('')}${p.steps.map((k, i) => `<li${i ? '' : ' aria-current="step"'}><span>${T(...NAMES[k])}</span></li>`).join('')}</ol><p class="hint">${p.ask ? T('This may change with your answer.', 'आपके जवाब से यह बदल सकती है।') : T('In the order that lets the least harm happen while you do it.', 'इस क्रम में, करते-करते सबसे कम नुकसान होता है।')}</p>` : ''}</section></div>
      ${F.paid === true ? `<section class="card pad" id="csLetter"><div class="panel-title"><span>${T('Your complaint', 'आपकी शिकायत')}</span><button class="btn primary sm" data-copy>${T('Copy', 'कॉपी करें')}</button></div><pre>${esc(K.letter(C, H(), { name: (get('rk.fm', { me: {} }).me || {}).name, record: RK.record && RK.record.noticed() ? RK.record.head() : null }))}</pre></section>` : ''}
      <section class="card pad" id="csProof" hidden></section>
      <p class="cs-end">${T('All of this stays on this phone. OTPs, PINs and card numbers are removed from what you write.', 'यह सब इसी फ़ोन पर रहता है। ओटीपी, पिन और कार्ड नंबर आपके लिखे से हटा दिए जाते हैं।')} <button class="tlink" data-end>${T('Delete this case', 'यह मामला मिटाएँ')}</button></p>`;
    wire();
  }
  let sure = 0;
  function wire() {
    const on = (sel, f) => at.querySelectorAll(sel).forEach(b => { b.onclick = () => f(b, b.dataset); }), then = e => { step(e); const h = at.querySelector('.cs-now h2'); if (h) { h.focus({ preventScroll: true }); at.querySelector('.cs-now').scrollIntoView({ block: 'nearest', behavior: 'smooth' }); } };
    const form = $('#csSay'); form.onsubmit = e => { e.preventDefault(); const t = $('#csIn').value.trim(); if (!t) return $('#csIn').focus(); C ? then({ say: t }) : start({ say: t }); };
    on('[data-start]', (b, d) => start({ fact: d.start, v: true })); on('[data-fact]', (b, d) => then({ fact: d.fact, v: d.v === 'maybe' ? 'maybe' : d.v === 'true' })); on('[data-did]', (b, d) => then({ did: d.did })); on('[data-undo]', (b, d) => then({ undo: d.undo }));
    on('[data-wrong]', (b, d) => then({ fact: d.wrong, v: d.wrong === 'asked' ? null : C.F[d.wrong] === false })); on('[data-letter]', () => $('#csLetter').scrollIntoView({ behavior: 'smooth' }));
    on('[data-copy]', async () => { const t = $('#csLetter pre').textContent; try { await navigator.clipboard.writeText(t); toast(T('Complaint copied', 'शिकायत कॉपी हुई')); } catch { getSelection().selectAllChildren($('#csLetter pre')); $('#csLetter').scrollIntoView(); toast(T('Press and hold the text to copy it', 'कॉपी करने के लिए दबाकर रखें')); } });
    on('[data-say]', () => { const s = at.querySelector('.cs-now'); LL.voice.slow = document.documentElement.classList.contains('senior'); LL.speak(s.querySelector('h2').textContent + '. ' + s.querySelector('p:not(.cs-k)').textContent, H() ? 'hi' : 'en'); });
    on('[data-end]', b => { if (Date.now() - sure > 5000) { sure = Date.now(); b.textContent = T('Tap again to delete it for good', 'हमेशा के लिए मिटाने को फिर दबाएँ'); return; } C = null; proofOpen = false; if (RK.record) RK.record.clear(); save(); draw(); });
    on('[data-ics]', remind); on('[data-save]', saveProof); on('[data-proof]', showProof); if (proofOpen) showProof(false);
    at.querySelectorAll('[data-in]').forEach(i => { i.onchange = () => { const k = i.dataset.in, v = i.value.trim();
      if (k === 'who') { const f = K.read(v, Date.now()); C.F.ids = f.ids; C.F.phones = f.phones; step({}); } else if (k === 'amount') step({ fact: k, v: +v.replace(/[^\d.]/g, '') || null }); else if (k === 'at') { const t = Date.parse(v); step({ fact: k, v: t && t <= Date.now() ? t : null }); } else step({ fact: k, v: v.replace(/\D/g, '') || null }); }; });
  }
  let proofOpen = false; const proof = async () => { await seal({}, C); return RK.record.file(await RKFamily.identity(), (get('rk.fm', { me: {} }).me || {}).name); };
  async function saveProof() { const f = await proof(); if (!f) return; await RK.saveFile(`kinshield-record-${local(Date.now()).slice(0, 10)}.json`, 'application/json', JSON.stringify(f, null, 1)); toast(T('Attach this file to your complaint', 'यह फ़ाइल शिकायत के साथ लगाएँ')); }
  /* the owner sees exactly what the bank would see, before deciding to send anything */
  async function showProof(jump) {
    proofOpen = true; const f = await proof(), box = $('#csProof'); if (!f || !box) return; const r = await RK.Record.verify(f); box.hidden = false;
    box.innerHTML = `<div class="panel-title"><span>${T('Your proof', 'आपका सबूत')}</span><button class="btn primary sm" data-save2>${T('Save the file', 'फ़ाइल सेव करें')}</button></div><p class="hint" style="margin-bottom:14px">${T('This is what your bank will see. It is only on this phone until you send it. They can check it at', 'आपका बैंक यही देखेगा। जब तक आप न भेजें, यह सिर्फ़ इसी फ़ोन पर है। वे इसे यहाँ जाँच सकते हैं:')} akshatinnovate-png.github.io/KinShield/record</p><div id="csView"></div>`;
    RK.recordView($('#csView'), f, r, { hi: H() }); $('[data-save2]').onclick = saveProof; if (jump !== false) box.scrollIntoView({ behavior: 'smooth' });
  }
  RK.caseDraw = () => C && draw();
  function remind() { // a calendar entry, made on this phone
    const r = money(), d = r.by.replace(/-/g, ''), text = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//KinShield//EN', 'BEGIN:VEVENT', `UID:${C.at}@kinshield`, `DTSTAMP:${new Date().toISOString().replace(/[-:]|\.\d+/g, '')}`, `DTSTART;VALUE=DATE:${d}`, `SUMMARY:${T('Last day to tell 1930 and your bank', '1930 और बैंक को बताने का आख़िरी दिन')}`, 'BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:KinShield', 'TRIGGER:-P1D', 'END:VALARM', 'END:VEVENT', 'END:VCALENDAR'].join('\r\n');
    RK.saveFile('kinshield-reminder.ics', 'text/calendar', text); toast(T('Open the file to add it to your calendar', 'कैलेंडर में जोड़ने के लिए फ़ाइल खोलें'));
  }

  /* ---------- ways in ---------- */
  /** From the home box. true: this is someone telling us what happened, so the case takes it. */
  RK.caseTake = (text, check) => {
    const w = K.whose(text); if (w === 'theirs') return false; if (w === 'mine') { start({ say: text }); return true; }
    const form = document.getElementById('askForm'); let q = document.getElementById('askWho'); if (q) q.remove();
    q = document.createElement('div'); q.id = 'askWho'; q.innerHTML = `<b>${T('Did this happen to you, or did someone send it to you?', 'यह आपके साथ हुआ, या किसी ने आपको भेजा?')}</b><div class="row gap wrap"><button type="button" class="btn primary">${T('It happened to me', 'मेरे साथ हुआ')}</button><button type="button" class="btn light">${T('Someone sent it', 'किसी ने भेजा')}</button></div>`;
    form.after(q); const [a, b] = q.querySelectorAll('button'); a.onclick = () => { q.remove(); start({ say: text }); }; b.onclick = () => { q.remove(); check(); }; a.focus(); return true;
  };
  /* a scam was found: one tap from the verdict into the case, with their UPI ID and number already filled in */
  new MutationObserver(() => {
    const box = document.getElementById('result'), v = box.querySelector('.verdict'), r = window.RKApp && RKApp.last && RKApp.last(); if (!v || box.querySelector('.cs-ask') || !r || r.kind === 'label' || r.level !== 'danger') return;
    const d = document.createElement('div'); d.className = 'cs-ask'; d.innerHTML = `<b>${T('Has it gone further?', 'क्या बात आगे बढ़ गई?')}</b><button class="btn" data-k="call">${T('They’re on the phone', 'वे फ़ोन पर हैं')}</button><button class="btn" data-k="paid">${T('I sent money', 'मैंने पैसे भेजे')}</button><button class="btn" data-k="secret">${T('I shared an OTP or PIN', 'ओटीपी या पिन बताया')}</button>`;
    d.querySelectorAll('button').forEach(b => { b.onclick = () => { const f = K.read(r.text || '', Date.now()), pa = r.upi && r.upi.pa; start({ fact: b.dataset.k, v: true }, { found: { ids: [...f.ids, ...(pa ? [pa] : [])], phones: f.phones } }); }; }); v.after(d);
  }).observe(document.getElementById('result'), { childList: true });
  /* an unfinished case waits at the top of the home screen, however long ago it was */
  function bar() {
    let b = document.getElementById('caseBar'); const p = C && K.plan(C.F, C.done, Date.now()), open = p && (p.ask || p.steps.length); if (!open) { if (b) b.remove(); return; }
    if (!b) { b = document.createElement('button'); b.id = 'caseBar'; b.className = 'case-in'; b.dataset.go = 'case'; document.getElementById('s-home').prepend(b); }
    b.innerHTML = `<b>${T('Your case is still open', 'आपका मामला अभी खुला है')}</b><span>${p.ask ? T('KinShield has a question for you.', 'किनशील्ड का एक सवाल है।') : T('Next: ', 'अगला: ') + T(...NAMES[p.steps[0]])}</span>`;
  }
  new MutationObserver(draw).observe(document.documentElement, { attributes: true, attributeFilter: ['lang'] });
  draw();
})();
