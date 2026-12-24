/* Rakshak Family Mandate: screens.
   Two roles, and one phone can hold both:
   - "My protection": an elder's phone. Risky payments wait for a family checker's signed OK.
   - "People I protect": the checker's phone. Approve or refuse requests that arrive on WhatsApp.
   Everything is stored on the phone. Messages travel as signed links over WhatsApp; there is no server. */
(function () {
  const M = RK.Mandate;
  const $ = s => document.querySelector(s);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const H = () => document.documentElement.lang === 'hi';
  const T = (en, hi) => (H() ? hi : en);
  const rs = n => '₹' + (+n || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 });
  const digits = s => String(s || '').replace(/\D/g, '');
  const toast = (m, ms = 3000) => { const t = $('#toast'); t.textContent = m; t.classList.add('on'); clearTimeout(t._t); t._t = setTimeout(() => t.classList.remove('on'), ms); };
  const speak = t => { try { LL.voice.slow = document.documentElement.classList.contains('senior'); LL.speak(t, H() ? 'hi' : 'en'); } catch (e) { } };
  const NATIVE = window.RakshakNative || null;
  // Links must open for the other person, so inside the Android or Windows app use the public site.
  const meta = document.querySelector('meta[name="rk-public"]');
  const PUBLIC = meta && /^https:\/\//.test(meta.content) ? meta.content : 'https://akshatinnovate-png.github.io/KinShield/app.html';
  // BASE: where this phone's app lives (signed into invites and requests, so replies come back here).
  const BASE = /^https?:$/.test(location.protocol) && !(NATIVE || window.RakshakDesktop) ? location.origin + location.pathname : PUBLIC;
  // A localhost address cannot open on someone else's phone, so links for others use the public app.
  const OUT = /^(localhost|127\.|\[::1\])/.test(location.hostname) ? PUBLIC : BASE;
  const safeRet = r => { try { const u = new URL(r); return /^https?:$/.test(u.protocol) ? u.origin + u.pathname : null; } catch (e) { return null; } };
  const linkFor = (token, ret) => (safeRet(ret) || OUT) + '#fm=' + token;

  Object.assign(RK.HI, { drCta: 'क्या कोई ठग आपको फँसा सकता है?', drCtaP: 'छह अभ्यास कॉल लें। किनशील्ड पता लगाएगा कि कौन सी चाल आप पर चलती है और वहीं सुरक्षा बढ़ाएगा।', drCtaB: 'अभ्यास शुरू करें' });
  Object.assign(RK.HI, { trT: 'हम पर भरोसा न करें। जाँचें।', trP: 'हमारे दावे अपने फ़ोन पर परखें।', trF: 'आपका डेटा और सबूत', nFamily: 'परिवार', fmBandT: 'परिवार की मंज़ूरी', fmBandP: 'बड़े या अजीब भुगतान तब तक रुके रहेंगे जब तक आपका कोई अपना उन्हें ठीक न कहे।', fmBandGo: 'सेट करें', fmFoot: 'परिवार की मंज़ूरी', fmSub: 'जोखिम वाले भुगतान किसी शांत दूसरे व्यक्ति का इंतज़ार करते हैं। हर मंज़ूरी आपके परिवार सदस्य के अपने फ़ोन पर साइन होती है, इसलिए ठग उसे नकली नहीं बना सकता।' });
  if (H()) document.querySelectorAll('[data-i]').forEach(e => { if (RK.HI[e.dataset.i]) e.textContent = RK.HI[e.dataset.i]; }); // features.js ran before these words existed

  /* ---------- storage ---------- */
  const KEY = 'rk.fm';
  const blank = () => ({ me: { name: '', phone: '' }, elder: { checker: null, invite: null, rules: Object.assign({}, M.DEFAULT_RULES), known: [], pending: [], changes: [], paid: [] }, protects: [], decisions: [] });
  let st = (() => { try { return Object.assign(blank(), JSON.parse(localStorage.getItem(KEY)) || {}); } catch (e) { return blank(); } })();
  st.elder.changes = st.elder.changes || []; st.elder.paid = st.elder.paid || []; // phones set up before these existed
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(st)); } catch (e) { } };
  // seed names from the existing "Family guardian" setting
  try { const s = JSON.parse(localStorage.getItem('rk.set')) || {}; st.seedName = s.gName || ''; st.seedPhone = s.gPhone || ''; } catch (e) { }

  // This phone's signing key lives in IndexedDB as a non-extractable CryptoKey.
  let idP = null;
  function idb() {
    return new Promise((ok, bad) => {
      const r = indexedDB.open('rk-fm', 1);
      r.onupgradeneeded = () => r.result.createObjectStore('keys');
      r.onsuccess = () => ok(r.result); r.onerror = () => bad(r.error);
    });
  }
  async function identity() {
    if (idP) return idP;
    idP = (async () => {
      const db = await idb();
      const got = await new Promise(ok => { const q = db.transaction('keys').objectStore('keys').get('me'); q.onsuccess = () => ok(q.result); q.onerror = () => ok(null); });
      if (got) return got;
      const id = await M.generateIdentity();
      await new Promise((ok, bad) => { const tx = db.transaction('keys', 'readwrite'); tx.objectStore('keys').put(id, 'me'); tx.oncomplete = ok; tx.onerror = () => bad(tx.error); });
      return id;
    })();
    idP.catch(() => { idP = null; });
    return idP;
  }

  // A second key, used only to tell a real voice from a copied one (voice-core.js).
  const VO = RK.Voice; let kxP = null;
  const voiceKey = () => kxP = kxP || (async () => {
    const db = await idb(), at = m => db.transaction('keys', m).objectStore('keys');
    const got = await new Promise(ok => { const q = at('readonly').get('voice'); q.onsuccess = () => ok(q.result); q.onerror = () => ok(null); });
    if (got) return got;
    const k = await VO.keys(); await new Promise((ok, bad) => { const q = at('readwrite').put(k, 'voice'); q.onsuccess = ok; q.onerror = () => bad(q.error); }); return k;
  })().catch(e => { kxP = null; throw e; });
  const people = () => [st.elder.checker, ...st.protects].filter(Boolean);

  function whatsapp(phone, text) {
    const url = 'https://wa.me/' + digits(phone) + '?text=' + encodeURIComponent(text);
    const w = window.open(url, '_blank', 'noopener');
    if (!w && !NATIVE) location.href = url;
  }
  async function copy(text) { try { await navigator.clipboard.writeText(text); toast(T('Link copied', 'लिंक कॉपी हुआ')); } catch (e) { toast(T('Could not copy. Select the text and copy it.', 'कॉपी नहीं हुआ। टेक्स्ट चुनकर कॉपी करें।')); } }

  /* ---------- words ---------- */
  function autoText(a) {
    const often = { ONETIME: ['once, on a later day', 'एक बार, बाद में'], DAILY: ['every day', 'हर दिन'], WEEKLY: ['every week', 'हर हफ़्ते'], FORTNIGHTLY: ['every two weeks', 'हर दो हफ़्ते'], MONTHLY: ['every month', 'हर महीने'], BIMONTHLY: ['every two months', 'हर दो महीने'], QUARTERLY: ['every three months', 'हर तीन महीने'], HALFYEARLY: ['every six months', 'हर छह महीने'], YEARLY: ['every year', 'हर साल'] }[a.recur] || ['whenever they like', 'जब चाहें'];
    const d = a.end && !isNaN(new Date(a.end)) ? new Date(a.end).toLocaleDateString(H() ? 'hi-IN' : 'en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '';
    const am = +a.am > 0 ? rs(a.am) : '';
    return [`Autopay: they can take ${am ? (a.max ? 'up to ' : '') + am : 'any amount'} ${often[0]}${d ? ', until ' + d : ', with no end date'}`, `ऑटोपे: वे ${often[1]} ${am ? am + (a.max ? ' तक' : '') : 'कोई भी रक़म'} ले सकते हैं${d ? ', ' + d + ' तक' : ', कोई आख़िरी तारीख़ नहीं'}`];
  }
  function reasonText(k, v) {
    const R = {
      overLimit: [`More than your ${rs(v)} limit for one payment`, `एक भुगतान की ${rs(v)} सीमा से ज़्यादा`],
      newPayee: [`First payment to this person, and more than ${rs(v)}`, `इस व्यक्ति को पहला भुगतान, और ${rs(v)} से ज़्यादा`],
      splitUp: [`This makes ${rs(v)} in one day, in smaller payments`, `छोटे-छोटे भुगतान मिलाकर एक दिन में ${rs(v)}`],
      onCall: ['Someone on the phone is asking for this payment', 'फ़ोन पर कोई यह भुगतान करवा रहा है'],
      warned: [`Your family has warned you about this payee`, `आपके परिवार ने इस भुगतान पाने वाले से सावधान किया है`],
      remote: [`Another app can see or control this screen: ${v}`, `दूसरा ऐप यह स्क्रीन देख या चला सकता है: ${v}`],
      lookalike: [`The name or UPI ID looks like "${v}", but it is different`, `नाम या UPI ID "${v}" जैसा दिखता है, पर अलग है`],
      danger: ['KinShield found scam signs in this payment request', 'किनशील्ड को इस भुगतान में ठगी के संकेत मिले'],
      autopay: v && v.recur ? autoText(v) : ['', ''],
      bankHold: ["The bank's fraud check (Sutradhar) held this payment", 'बैंक की धोखाधड़ी जाँच (सूत्रधार) ने यह भुगतान रोका'],
      badVpa: ['This UPI ID does not look right', 'यह UPI ID सही नहीं लगती'],
      noAmount: ['Enter the amount first', 'पहले रक़म लिखें']
    }[k] || [k, k];
    return T(R[0], R[1]);
  }
  const whyBad = w => ({
    signature: T('This link was not signed by the right phone. Someone may be pretending. Do not act on it.', 'यह लिंक सही फ़ोन से साइन नहीं है। कोई धोखा दे सकता है। इस पर कुछ न करें।'),
    expired: T('This request is too old. Ask for a new one.', 'यह अनुरोध बहुत पुराना है। नया अनुरोध माँगें।'),
    mismatch: T('This reply does not match the payment it claims to answer.', 'यह जवाब उस भुगतान से मेल नहीं खाता।'),
    used: T('This approval was already used once.', 'यह मंज़ूरी पहले ही इस्तेमाल हो चुकी है।'),
    unknown: T('This reply is for a payment this phone did not ask about.', 'यह जवाब ऐसे भुगतान का है जो इस फ़ोन ने नहीं माँगा।'),
    format: T('This does not look like a KinShield family link.', 'यह किनशील्ड परिवार लिंक नहीं लगता।'),
    stranger: T('This request is from a phone you have not agreed to protect.', 'यह अनुरोध ऐसे फ़ोन से है जिसकी आपने ज़िम्मेदारी नहीं ली।'),
    norecord: T('This phone no longer has the record it belongs to.', 'जिस रिकॉर्ड का यह है, वह अब इस फ़ोन पर नहीं है।'),
    nochecker: T('This phone has no family checker yet.', 'इस फ़ोन पर अभी कोई परिवार जाँचकर्ता नहीं है।')
  }[w] || w);
  const minsLeft = exp => Math.max(0, Math.ceil((exp - Date.now()) / 60000));

  /** Used by the practice calls. Rules are saved even before a checker is chosen, and apply once there is one. */
  M.tighten = f => { Object.assign(st.elder.rules, f(st.elder.rules)); save(); if (!st.elder.checker) { toast(T('Saved. Now choose a family checker.', 'सहेजा गया। अब परिवार जाँचकर्ता चुनें।')); document.querySelector('[data-go="family"]').click(); return false; } render(); return true; };

  /* ---------- view state ---------- */
  let view = { name: 'home' }; // home | pay | hold | decided | invite | approve | sent | notice
  const box = () => $('#fm');
  function show(v) { view = v; render(); try { scrollTo({ top: 0 }); } catch (e) { } }

  function render() {
    const el = box(); if (!el) return;
    const v = view;
    const fn = { home: vHome, pay: vPay, hold: vHold, decided: vDecided, invite: vInvite, approve: vApprove, sent: vSent, notice: vNotice, voice: vVoice, loosen: vLoosen, vet: vVet }[v.name] || vHome;
    el.innerHTML = fn(v);
    bind(v);
  }

  /* ---------- HOME ---------- */
  function vHome() {
    const e = st.elder, c = e.checker;
    const waiting = e.pending.filter(p => p.status === 'waiting' && p.request.exp > Date.now());
    let h = '<div class="fm-grid">';
    // my protection
    h += `<div class="card pad fm-me"><div class="panel-title"><span>${T('My protection', 'मेरी सुरक्षा')}</span>${c ? `<span class="fm-ok">✓ ${T('On', 'चालू')}</span>` : ''}</div>`;
    if (c) {
      h += `<p class="fm-lead">${T(`<b>${esc(c.name)}</b> checks your risky payments before they happen.`, `<b>${esc(c.name)}</b> आपके जोखिम वाले भुगतान पहले जाँचते हैं।`)}</p>
        <p class="hint">${T('Their key', 'उनकी कुंजी')}: <span class="mono">${esc(c.fp)}</span></p>
        <div class="fm-pay">
          <div class="field"><label for="fmPa">${T('Pay to (UPI ID)', 'किसे भुगतान (UPI ID)')}</label><input id="fmPa" class="input mono" placeholder="shop@okaxis" autocomplete="off" autocapitalize="none" spellcheck="false"></div>
          <div class="row2"><div class="field"><label for="fmPn">${T('Name (optional)', 'नाम (वैकल्पिक)')}</label><input id="fmPn" class="input" placeholder="${T('Sharma Grocery', 'शर्मा किराना')}"></div>
          <div class="field"><label for="fmAm">${T('Amount (₹)', 'रक़म (₹)')}</label><input id="fmAm" class="input mono" inputmode="decimal" placeholder="500"></div></div>
          <div class="row gap wrap"><button class="btn primary" id="fmCheck"><svg><use href="#i-lock"/></svg><span>${T('Check and pay', 'जाँचें और भुगतान करें')}</span></button><button class="btn ghost" data-go="scan"><svg><use href="#i-scan"/></svg><span>${T('Scan a QR instead', 'QR स्कैन करें')}</span></button></div>
        </div>`;
      if (waiting.length) h += `<div class="panel-title spaced"><span>${T('Waiting for an answer', 'जवाब का इंतज़ार')}</span></div>` + waiting.map(p => `<button class="fm-row" data-open="${esc(p.request.id)}"><b>${rs(p.request.am)} → ${esc(p.request.pn || p.request.pa)}</b><small>${T(`${minsLeft(p.request.exp)} min left`, `${minsLeft(p.request.exp)} मिनट बाक़ी`)}</small></button>`).join('');
      if (e.changes.length) h += `<div class="panel-title spaced"><span>${T('Changes waiting', 'रुके हुए बदलाव')}</span></div>` + e.changes.map(x => `<div class="fm-row static"><b>${esc(changeText(x))}</b><small>${late ? T('Turn the internet on once so the time can be checked.', 'समय जाँचने के लिए एक बार इंटरनेट चालू करें।') : T(`Starts ${when(x.due)}, or sooner if ${esc(c.name)} agrees`, `${when(x.due)} से लागू, या ${esc(c.name)} मान जाएँ तो पहले`)}</small><button class="tlink" data-undo="${esc(x.request.id)}">${T('Cancel this change', 'यह बदलाव रद्द करें')}</button></div>`).join('');
      const ready = e.pending.filter(p => p.alone && p.status === 'approved' && !p.used);
      if (ready.length) h += ready.map(p => `<button class="fm-row" data-ready="${esc(p.request.id)}"><b>${rs(p.request.am)} → ${esc(p.request.pn || p.request.pa)}</b><small>${T('The wait is over', 'इंतज़ार पूरा हुआ')}</small></button>`).join('');
      h += rulesForm(e.rules);
      if (e.known.length) h += `<div class="panel-title spaced"><span>${T('People you have paid', 'जिन्हें आप भुगतान कर चुके')}</span><span class="mono">${e.known.length}</span></div><div class="fm-known">${e.known.slice(0, 12).map((k, i) => `<span class="chip">${esc(k.pn || k.pa)}<button class="fm-x" data-forget="${i}" aria-label="${T('Forget', 'हटाएँ')}">✕</button></span>`).join('')}</div>`;
      h += `<button class="tlink fm-small" id="fmUnpair">${T('Stop using this checker', 'इस जाँचकर्ता को हटाएँ')}</button>`;
    } else {
      const inv = e.invite;
      h += `<p class="fm-lead">${T('Choose one person you trust, like a son, daughter or grandchild. When a payment looks risky, KinShield holds it until they say yes on their own phone.', 'किसी एक भरोसेमंद व्यक्ति को चुनें, जैसे बेटा, बेटी या पोता-पोती। जब कोई भुगतान जोखिम वाला लगे, किनशील्ड उसे तब तक रोकेगा जब तक वे अपने फ़ोन पर हाँ न कहें।')}</p>
        <div class="field"><label for="fmMyName">${T('Your name', 'आपका नाम')}</label><input id="fmMyName" class="input" value="${esc(st.me.name)}" placeholder="${T('Kamla (Dadi)', 'कमला (दादी)')}"></div>
        <div class="field"><label for="fmMyPhone">${T('Your WhatsApp number, so the answer comes back to you', 'आपका WhatsApp नंबर, ताकि जवाब आप तक आए')}</label><input id="fmMyPhone" class="input mono" inputmode="tel" value="${esc(st.me.phone)}" placeholder="91XXXXXXXXXX"></div>
        <div class="row2"><div class="field"><label for="fmCName">${T("Checker's name", 'जाँचकर्ता का नाम')}</label><input id="fmCName" class="input" value="${esc(inv ? inv.name : st.seedName)}" placeholder="${T('Aarav (grandson)', 'आरव (पोता)')}"></div>
        <div class="field"><label for="fmCPhone">${T("Checker's WhatsApp number", 'जाँचकर्ता का WhatsApp नंबर')}</label><input id="fmCPhone" class="input mono" inputmode="tel" value="${esc(inv ? inv.phone : st.seedPhone)}" placeholder="91XXXXXXXXXX"></div></div>
        <div class="row gap wrap"><button class="btn primary" id="fmInvite"><svg><use href="#i-share"/></svg><span>${inv ? T('Send the invitation again', 'न्योता फिर भेजें') : T('Send invitation on WhatsApp', 'WhatsApp पर न्योता भेजें')}</span></button></div>
        ${inv ? `<p class="hint">${T(`Waiting for ${esc(inv.name)} to accept. When their reply arrives on WhatsApp, tap the link in it, or paste it below.`, `${esc(inv.name)} के स्वीकार करने का इंतज़ार। WhatsApp पर उनका जवाब आए तो उसका लिंक दबाएँ, या नीचे पेस्ट करें।`)}</p>` : ''}`;
    }
    h += `</div>`;
    if (people().length) h += `<div class="card pad fm-voice"><div class="panel-title"><span>${T('Is it really them?', 'क्या यह सच में वही हैं?')}</span></div>
      <p class="hint">${T('Scammers can copy a voice with AI. If family calls asking for money, check first.', 'ठग AI से आवाज़ की नक़ल कर सकते हैं। परिवार का कोई पैसे माँगे तो पहले जाँचें।')}</p>${people().map((p, i) => `<div class="fm-row static"><b>${esc(p.name)}</b>${VO.good(p.kx) ? `<span class="fm-two"><button class="btn primary sm" data-voice="${i}">${T('Check the caller', 'कॉल करने वाले को जाँचें')}</button><button class="btn ghost sm" data-prove="${i}">${T('Prove it’s me', 'साबित करें कि मैं हूँ')}</button></span>` : `<small>${T('Pair again to use this', 'इसके लिए फिर से जोड़ें')}</small>`}</div>`).join('')}</div>`;
    // people I protect
    h += `<div class="card pad fm-them"><div class="panel-title"><span>${T('People I protect', 'जिनकी मैं सुरक्षा करता हूँ')}</span><span class="mono">${st.protects.length}</span></div>`;
    h += st.protects.length ? st.protects.map((p, i) => `<div class="fm-row static"><b>${esc(p.name)}</b><small>${T('Key', 'कुंजी')} <span class="mono">${esc(p.fp)}</span>${p.phone ? ' · ' + esc(p.phone) : ''}</small><button class="tlink" data-drop="${i}">${T('Remove', 'हटाएँ')}</button></div>`).join('')
      : `<p class="hint">${T('When a parent or grandparent sends you a KinShield invitation, open the link and they will appear here. Their payment requests will come to you on WhatsApp.', 'जब माता-पिता या दादा-दादी आपको किनशील्ड न्योता भेजें, लिंक खोलें। वे यहाँ दिखेंगे और उनके भुगतान अनुरोध WhatsApp पर आएँगे।')}</p>`;
    if (st.protects.length && canLock) h += `<label class="toggle"><input type="checkbox" id="fmLock" ${st.me.lock ? 'checked' : ''}><i></i><span>${T('Ask for my fingerprint, face or phone PIN before I approve anything', 'कुछ भी मंज़ूर करने से पहले मेरा फ़िंगरप्रिंट, चेहरा या फ़ोन PIN माँगें')}</span></label>`;
    if (st.decisions.length) h += `<div class="panel-title spaced"><span>${T('Your recent answers', 'आपके हाल के जवाब')}</span></div>` + st.decisions.slice(0, 6).map(d => `<div class="fm-row static"><b>${d.ok ? '✓' : '✕'} ${rs(d.am)} → ${esc(d.pn || d.pa)}</b><small>${esc(d.from)} · ${new Date(d.at).toLocaleString(H() ? 'hi-IN' : 'en-IN', { dateStyle: 'medium', timeStyle: 'short' })}</small></div>`).join('');
    h += `</div>`;
    // the bank, when this app is served by it (KinShield: Sutradhar at /shield)
    if (bank.here && !(bank.signin && !c)) { // a checker who is not this bank's customer does not need it
      h += `<div class="card pad fm-bank"><div class="panel-title"><span>${T('My bank', 'मेरा बैंक')}</span>${bank.linked ? `<span class="fm-ok">✓ ${T('Linked', 'जुड़ा')}</span>` : ''}</div>`;
      if (bank.signin) h += `<p class="hint">${T('Sign in to ExampleBank in this browser, then come back here.', 'इस ब्राउज़र में ExampleBank में साइन इन करें, फिर यहाँ लौटें।')}</p><a class="btn ghost" href="/login">${T('Sign in to the bank', 'बैंक में साइन इन करें')}</a>`;
      else if (bank.linked) {
        const who = esc(bank.guardian || T('your checker', 'आपके जाँचकर्ता'));
        h += `<p class="hint">${T(`When the bank's fraud check holds a payment, ${esc(bank.guardian || 'your checker')} can release or stop it. The bank checks their signature itself.`, `जब बैंक की जाँच कोई भुगतान रोके, ${esc(bank.guardian || 'आपके जाँचकर्ता')} उसे छोड़ या रोक सकते हैं। बैंक ख़ुद उनके हस्ताक्षर जाँचता है।`)}</p>`
        + (bank.held.length ? bank.held.map(x => `<button class="fm-row" data-bank="${esc(M.bankToken({ tid: x.id, pa: x.vpa, pn: x.name, am: x.amount }))}"><b>${rs(x.amount)} → ${esc(x.name || x.vpa)}</b><small>${T('Held by the bank · ask family', 'बैंक ने रोका · परिवार से पूछें')}</small></button>`).join('') : '');
        const same = bank.next && bank.next.name === bank.guardian, newer = bank.next && esc(bank.next.name || '') + (same ? T(' (new phone)', ' (नया फ़ोन)') : ''), older = who + (same ? T(' (old phone)', ' (पुराना फ़ोन)') : '');
        if (bank.next) h += `<p class="hint"><b>${bank.next.name ? T(`${newer} takes over on ${when(bank.next.at)}.`, `${newer} ${when(bank.next.at)} से ज़िम्मेदारी लेंगे।`) : T(`The bank forgets ${who} on ${when(bank.next.at)}.`, `बैंक ${when(bank.next.at)} को ${who} को हटा देगा।`)}</b> ${T(`Until then ${older} answers. If this wasn't your own idea, call it off.`, `तब तक ${older} जवाब देंगे। अगर यह आपका अपना विचार नहीं था, तो इसे रोक दें।`)}</p><button class="btn ghost" id="fmBankKeep">${T(`Call it off, keep ${who}`, `रोकें, ${who} को ही रखें`)}</button>`;
        if (c && bank.keys[1] !== c.pub && !(bank.next && bank.next.pub === c.pub)) h += `<p class="hint">${T(`The bank still asks ${who} on an older phone or link, not the checker above. A new checker takes over after 24 hours, so nobody can rush you into it.`, `बैंक अब भी ${who} के पुराने फ़ोन या लिंक से पूछता है, ऊपर वाले जाँचकर्ता से नहीं। नया जाँचकर्ता 24 घंटे बाद ज़िम्मेदारी लेता है, ताकि कोई आपसे जल्दबाज़ी न करा सके।`)}</p><button class="btn primary" id="fmBankLink">${T(`Change to ${esc(c.name)}`, `${esc(c.name)} को बनाएँ`)}</button>`;
        else if (c && bank.keys[1] === c.pub && bank.keys[0] !== bank.mine) h += `<p class="hint">${T('The bank knows your old phone. Link this one.', 'बैंक आपके पुराने फ़ोन को जानता है। इसे जोड़ें।')}</p><button class="btn primary" id="fmBankLink">${T('Link this phone', 'यह फ़ोन जोड़ें')}</button>`;
      }
      else if (c) h += `<p class="hint">${T(`Let ${esc(c.name)} release or stop payments the bank holds. The bank stores both your phones' public keys.`, `${esc(c.name)} को बैंक द्वारा रोके गए भुगतान छोड़ने या रोकने दें। बैंक दोनों फ़ोन की सार्वजनिक कुंजियाँ रखता है।`)}</p><button class="btn primary" id="fmBankLink">${T(`Link my bank to ${esc(c.name)}`, `बैंक को ${esc(c.name)} से जोड़ें`)}</button>`;
      else h += `<p class="hint">${T('Choose a family checker above first.', 'पहले ऊपर परिवार जाँचकर्ता चुनें।')}</p>`;
      h += `</div>`;
    }
    // paste box
    h += `<div class="card pad fm-paste"><div class="panel-title"><span>${T('Got a family link?', 'परिवार का लिंक मिला?')}</span></div>
      <p class="hint">${T('If tapping a KinShield link in WhatsApp did not open this screen, copy the whole message and paste it here.', 'अगर WhatsApp में किनशील्ड लिंक दबाने से यह स्क्रीन नहीं खुली, तो पूरा मैसेज कॉपी करके यहाँ पेस्ट करें।')}</p>
      <textarea id="fmPasteIn" class="input" rows="3" placeholder="https://…#fm=…"></textarea>
      <button class="btn ghost" id="fmPasteGo">${T('Open link', 'लिंक खोलें')}</button></div>`;
    return h + '</div>';
  }
  function rulesForm(r) {
    return `<details class="fm-rules"><summary>${T('Rules: when to ask', 'नियम: कब पूछें')}</summary>
      <div class="row2"><div class="field"><label for="fmRLimit">${T('Ask for any single payment above (₹)', 'इससे ऊपर हर भुगतान पर पूछें (₹)')}</label><input id="fmRLimit" class="input mono" inputmode="numeric" value="${r.perPayment}"></div>
      <div class="field"><label for="fmRNew">${T('Ask for a first payment to someone new above (₹)', 'किसी नए को पहला भुगतान इससे ऊपर हो तो पूछें (₹)')}</label><input id="fmRNew" class="input mono" inputmode="numeric" value="${r.newPayee}"></div></div>
      <label class="toggle"><input type="checkbox" id="fmROnCall" ${r.onCall ? 'checked' : ''}><i></i><span>${T('Ask if someone on the phone is telling me to pay', 'अगर फ़ोन पर कोई भुगतान करवा रहा हो तो पूछें')}</span></label>
      <label class="toggle"><input type="checkbox" id="fmRLook" ${r.lookalike ? 'checked' : ''}><i></i><span>${T('Ask if the name looks like someone I already pay', 'अगर नाम किसी जाने-पहचाने जैसा दिखे तो पूछें')}</span></label>
      <label class="toggle"><input type="checkbox" id="fmRDanger" ${r.danger ? 'checked' : ''}><i></i><span>${T('Ask if KinShield finds scam signs', 'अगर किनशील्ड को ठगी के संकेत मिलें तो पूछें')}</span></label>
      <p class="hint">${T('Stricter rules start at once. Looser ones wait 24 hours, so nobody can talk you out of your protection in one phone call.', 'सख़्त नियम तुरंत लागू होते हैं। ढीले नियम 24 घंटे रुकते हैं, ताकि कोई एक फ़ोन कॉल में आपकी सुरक्षा न हटवा सके।')}</p></details>`;
  }

  /* ---------- PAY: confirm details, answer the call question, run the rules ---------- */
  function vPay(v) {
    const p = v.pay, native = NATIVE && typeof NATIVE.inCall === 'function';
    return `<div class="card pad fm-focus">
      <div class="panel-title"><span>${T('Before you pay', 'भुगतान से पहले')}</span></div>
      <div class="upi-dir"><span class="upi-ico">${ic('wallet')}</span><span class="arrow">${ic('arrow')}</span><div><div class="upi-big">${esc(p.pn || '—')}</div><div class="mono hint" style="margin:0">${esc(p.pa)}</div></div></div>
      ${v.bank ? `<p class="fm-lead" style="margin-top:14px">${T('Your bank held this payment. Your money has not moved. Ask your family checker before it goes anywhere.', 'आपके बैंक ने यह भुगतान रोका है। पैसा नहीं गया है। आगे बढ़ने से पहले परिवार जाँचकर्ता से पूछें।')}</p>` : ''}
      <div class="field"><label for="fmAm2">${T('Amount (₹)', 'रक़म (₹)')}</label><input id="fmAm2" class="input mono fm-amt" inputmode="decimal" value="${esc(p.am || '')}" placeholder="0" ${v.bank || p.auto ? 'readonly' : ''}></div>
      ${p.auto ? `<div class="fm-verdict careful"><b>${T('This is not one payment', 'यह एक बार का भुगतान नहीं है')}</b><p>${esc(T(...autoText(p.auto)))}</p></div>` : ''}
      ${native ? '' : `<fieldset class="fm-q"><legend>${T('Is anyone on the phone with you right now, telling you to make this payment?', 'क्या अभी फ़ोन पर कोई आपसे यह भुगतान करवा रहा है?')}</legend>
        <label class="chip"><input type="radio" name="fmCall" value="yes"> ${T('Yes', 'हाँ')}</label><label class="chip"><input type="radio" name="fmCall" value="no"> ${T('No', 'नहीं')}</label></fieldset>`}
      <div class="row gap wrap"><button class="btn primary xl" id="fmRun">${T('Check this payment', 'यह भुगतान जाँचें')}</button><button class="btn ghost" data-fm="home">${T('Cancel', 'रद्द करें')}</button></div>
      <div id="fmOut"></div></div>`;
  }
  // Android app only: remote-control apps that are switched on, or that arrived in the last day
  const watchers = () => { try { return NATIVE && NATIVE.remote ? JSON.parse(NATIVE.remote()) : []; } catch (e) { return []; } };
  async function runCheck(v) {
    const p = Object.assign({}, v.pay, { am: ($('#fmAm2').value || '').replace(/[,₹\s]/g, '') });
    let onCall = false;
    if (NATIVE && typeof NATIVE.inCall === 'function') { try { onCall = !!NATIVE.inCall(); } catch (e) { } }
    else {
      const a = document.querySelector('input[name=fmCall]:checked');
      if (!a) { toast(T('Please answer the question about the phone call first.', 'पहले फ़ोन कॉल वाले सवाल का जवाब दें।')); return; }
      onCall = a.value === 'yes';
    }
    const e = st.elder, now = await time();
    const res = M.evaluate(p, { rules: e.rules, known: e.known, paid: e.paid, onCall, remote: watchers()[0], warned: RK.alarm && RK.alarm.payee(p.pa) ? 1 : 0, shieldLevel: v.shield, now });
    if (v.bank && !res.blocked) { res.hold = true; res.reasons = [{ k: 'bankHold' }].concat(res.reasons.filter(r => r.k === 'onCall' || r.k === 'warned' || r.k === 'lookalike' || r.k === 'remote')); }
    const out = $('#fmOut');
    if (res.blocked) { out.innerHTML = `<div class="fm-verdict careful">${res.reasons.filter(r => r.k === 'badVpa' || r.k === 'noAmount').map(r => `<p>${esc(reasonText(r.k, r.v))}</p>`).join('')}</div>`; return; }
    if (!res.hold) {
      out.innerHTML = `<div class="fm-verdict safe"><b>✓ ${T('This payment looks normal. No family check needed.', 'यह भुगतान सामान्य लगता है। परिवार से पूछने की ज़रूरत नहीं।')}</b>
        <button class="btn good xl" id="fmPayNow">${T(`Pay ${rs(p.am)} in my UPI app`, `${rs(p.am)} UPI ऐप में भरें`)}</button></div>`;
      $('#fmPayNow').onclick = () => release(p);
      return;
    }
    if (!e.checker) {
      out.innerHTML = `<div class="fm-verdict danger"><b>${T('This payment is risky', 'यह भुगतान जोखिम वाला है')}</b><ul>${res.reasons.map(r => `<li>${esc(reasonText(r.k, r.v))}</li>`).join('')}</ul>
        <p>${T('You have no family checker yet. Please stop and call someone you trust before paying.', 'अभी आपका कोई परिवार जाँचकर्ता नहीं है। रुकें और भुगतान से पहले किसी भरोसेमंद को फ़ोन करें।')}</p>
        <div class="row gap wrap"><button class="btn primary" data-fm="home">${T('Set up a checker', 'जाँचकर्ता चुनें')}</button><button class="btn ghost" id="fmAnyway">${T('Pay anyway', 'फिर भी भुगतान करें')}</button></div></div>`;
      $('#fmAnyway').onclick = () => alone(p, res.reasons);
      speak(T('This payment is risky. Please stop and call someone you trust.', 'यह भुगतान जोखिम वाला है। रुकें और किसी भरोसेमंद को फ़ोन करें।'));
      return;
    }
    // hold: sign a request and send it to the checker
    const me = await identity();
    const made = await M.makeRequest(me, p, res.reasons, { from: st.me.name || T('Family member', 'परिवार सदस्य'), shield: v.shield || '', bank: v.bank || '', ret: BASE });
    const item = { request: made.request, hash: made.hash, token: made.token, status: 'waiting', reasons: res.reasons, pay: p };
    e.pending.unshift(item); e.pending = e.pending.slice(0, 20); save();
    sendRequest(item);
    show({ name: 'hold', id: made.request.id });
    speak(T(`This payment is on hold. We have asked ${e.checker.name} to check it.`, `यह भुगतान रोका गया है। हमने ${e.checker.name} से जाँचने को कहा है।`));
  }
  function sendRequest(item) {
    const c = st.elder.checker, r = item.request;
    const msg = T(`KinShield: ${r.from} wants to pay ${rs(r.am)} to ${r.pn || r.pa}. It was held because: ${item.reasons.map(x => reasonText(x.k, x.v)).join('; ')}. Please call them, then open this link to approve or refuse:`,
      `किनशील्ड: ${r.from} ${r.pn || r.pa} को ${rs(r.am)} भेजना चाहते हैं। रोकने का कारण: ${item.reasons.map(x => reasonText(x.k, x.v)).join('; ')}। कृपया उन्हें फ़ोन करें, फिर यह लिंक खोलकर हाँ या ना कहें:`) + '\n' + linkFor(item.token);
    whatsapp(c.phone, msg);
  }
  async function release(p, seen) { // seen: the checker looked at this one, so it does not count towards splitting
    const link = M.handOver(p), now = await time();
    if (!link) { show({ name: 'notice', kicker: T('Not opened', 'नहीं खोला'), title: T('This payment link is not honest', 'यह भुगतान लिंक सही नहीं है'), text: T('It says one thing and does another. Nothing was paid.', 'यह दिखाता कुछ है और करता कुछ और। कोई भुगतान नहीं हुआ।') }); return; }
    const e = st.elder, k = (p.pa || '').toLowerCase();
    e.paid.unshift({ pa: p.pa, am: +p.am || 0, at: now, seen: !!seen }); e.paid = e.paid.filter(x => now - x.at < M.DAY).slice(0, 200);
    const old = e.known.find(x => x.pa.toLowerCase() === k);
    if (old) old.n = (old.n || 1) + 1; else e.known.unshift({ pa: p.pa, pn: p.pn || '', n: 1, at: now });
    e.known = e.known.slice(0, 60); save();
    toast(T('Opening your UPI app…', 'आपका UPI ऐप खुल रहा है…'));
    setTimeout(() => { if (NATIVE && NATIVE.pay) NATIVE.pay(link); else location.href = link; }, 300); // the app asks Android for a UPI app other than itself
    setTimeout(() => { if (document.visibilityState === 'visible' && !NATIVE) toast(T('No UPI app opened? Do this on your phone, where Google Pay, PhonePe or BHIM is installed.', 'UPI ऐप नहीं खुला? यह फ़ोन पर करें जहाँ Google Pay, PhonePe या BHIM हो।'), 5000); }, 2500);
  }

  /* ---------- HOLD (elder waits) ---------- */
  function vHold(v) {
    const e = st.elder, it = e.pending.find(p => p.request.id === v.id); if (!it) return vHome();
    const r = it.request, c = e.checker, left = minsLeft(r.exp);
    return `<div class="fm-hold card pad">
      <p class="fm-kicker">${T('On hold', 'रुका हुआ')}</p>
      <h3 class="fm-big">${T(`Waiting for ${esc(c.name)}`, `${esc(c.name)} का इंतज़ार`)}</h3>
      <p class="fm-lead">${T(`${rs(r.am)} to ${esc(r.pn || r.pa)} is on hold. We have asked ${esc(c.name)} to check it.`, `${esc(r.pn || r.pa)} को ${rs(r.am)} रुका है। हमने ${esc(c.name)} से जाँचने को कहा है।`)}</p>
      <ul class="fm-why">${it.reasons.map(x => `<li>${esc(reasonText(x.k, x.v))}</li>`).join('')}</ul>
      <p class="hint">${left ? T(`This request is valid for ${left} more minutes.`, `यह अनुरोध ${left} मिनट और मान्य है।`) : T('This request has expired.', 'यह अनुरोध समाप्त हो गया।')}</p>
      <div class="row gap wrap">${c.phone ? `<a class="btn primary" href="tel:+${digits(c.phone)}"><svg><use href="#i-phone"/></svg><span>${T(`Call ${esc(c.name)}`, `${esc(c.name)} को फ़ोन करें`)}</span></a>` : ''}
        <button class="btn ghost" id="fmResend"><svg><use href="#i-share"/></svg><span>${T('Send again on WhatsApp', 'WhatsApp पर फिर भेजें')}</span></button>
        <button class="btn ghost" id="fmCancel">${T('Cancel this payment', 'यह भुगतान रद्द करें')}</button></div>
      ${r.bank || e.changes.some(x => x.what === 'pay' && x.val.id === r.id) ? '' : `<button class="tlink fm-small" id="fmAlone">${T(`${esc(c.name)} isn’t answering`, `${esc(c.name)} जवाब नहीं दे रहे`)}</button>`}
      <div class="fm-note"><b>${T('If a caller is rushing you', 'अगर कोई कॉलर जल्दी करवा रहा है')}</b><p>${T('Real police, banks and courts never ask you to pay on a call. You can hang up. Your money is safe while it waits here.', 'असली पुलिस, बैंक या अदालत कभी कॉल पर भुगतान नहीं माँगते। आप फ़ोन काट सकते हैं। यहाँ रुका पैसा सुरक्षित है।')}</p></div>
    </div>`;
  }

  /* ---------- DECIDED (elder gets the answer) ---------- */
  function vDecided(v) {
    const e = st.elder, it = e.pending.find(p => p.request.id === v.id); if (!it) return vHome();
    const r = it.request, c = e.checker || { name: '' };
    if (r.bank) {
      const b = it.bank || {};
      const head = v.approve ? T(`${esc(c.name)} said yes`, `${esc(c.name)} ने हाँ कहा`) : T(`${esc(c.name)} said no`, `${esc(c.name)} ने मना किया`);
      const line = b.state === 'done' ? (b.approve ? T(`Your bank has released the payment. ${rs(r.am)} was paid to ${esc(r.pn || r.pa)}.`, `बैंक ने भुगतान छोड़ दिया। ${esc(r.pn || r.pa)} को ${rs(r.am)} भेजे गए।`) : T('Your bank has cancelled the payment. No money moved.', 'बैंक ने भुगतान रद्द कर दिया। पैसा नहीं गया।'))
        : b.state === 'error' ? esc(b.msg) : T('Sending the signed answer to your bank…', 'हस्ताक्षरित जवाब बैंक को भेजा जा रहा है…');
      return `<div class="fm-hold card pad ${v.approve ? 'fm-yes' : 'fm-no'}"><p class="fm-kicker">${v.approve ? '✓ ' + T('Approved', 'मंज़ूर') : '✕ ' + T('Stopped', 'रोका गया')}</p><h3 class="fm-big">${head}</h3>
        <p class="fm-lead">${line}</p>${b.state === 'error' ? `<button class="btn primary" id="fmBankRetry">${T('Try again', 'फिर कोशिश करें')}</button>` : ''}
        <div class="row gap wrap"><a class="btn ${v.approve ? 'ghost' : 'light'}" href="/dashboard">${T('Open my bank', 'मेरा बैंक खोलें')}</a><button class="btn ${v.approve ? 'ghost' : 'ghost-light'}" data-fm="home">${T('Back', 'वापस')}</button></div></div>`;
    }
    if (v.approve) return `<div class="fm-hold card pad fm-yes">
      <p class="fm-kicker">${it.alone ? T('Nobody answered', 'किसी ने जवाब नहीं दिया') : '✓ ' + T('Approved', 'मंज़ूर')}</p><h3 class="fm-big">${it.alone ? T('The wait is over', 'इंतज़ार पूरा हुआ') : T(`${esc(c.name)} said yes`, `${esc(c.name)} ने हाँ कहा`)}</h3>
      <p class="fm-lead">${T(`You can now pay ${rs(r.am)} to ${esc(r.pn || r.pa)}.`, `अब आप ${esc(r.pn || r.pa)} को ${rs(r.am)} दे सकते हैं।`)}</p>
      ${it.status === 'paid' ? `<p class="hint">${T('This approval has been used.', 'यह मंज़ूरी इस्तेमाल हो चुकी है।')}</p>` : `<button class="btn good xl" id="fmPayApproved">${T(`Pay ${rs(r.am)} now`, `अभी ${rs(r.am)} भरें`)}</button>`}
      <button class="btn ghost" data-fm="home">${T('Back', 'वापस')}</button></div>`;
    return `<div class="fm-hold card pad fm-no">
      <p class="fm-kicker">✕ ${T('Stopped', 'रोका गया')}</p><h3 class="fm-big">${T(`${esc(c.name)} said no`, `${esc(c.name)} ने मना किया`)}</h3>
      <p class="fm-lead">${T(`Do not pay ${rs(r.am)} to ${esc(r.pn || r.pa)}. If someone is still on the phone, hang up.`, `${esc(r.pn || r.pa)} को ${rs(r.am)} न भेजें। अगर कोई अभी भी फ़ोन पर है, तो फ़ोन काट दें।`)}</p>
      <div class="row gap wrap"><a class="btn light" href="tel:1930"><svg><use href="#i-phone"/></svg><span>${T('Call 1930', '1930 पर कॉल करें')}</span></a><button class="btn ghost-light" data-fm="home">${T('Back', 'वापस')}</button></div></div>`;
  }

  /* ---------- INVITE (checker receives an invitation) ---------- */
  function vInvite(v) {
    const b = v.env.body;
    return `<div class="card pad fm-focus"><p class="fm-kicker">${T('Invitation', 'न्योता')}</p>
      <h3 class="fm-big">${T(`${esc(b.name)} asks you to check their risky payments`, `${esc(b.name)} चाहते हैं कि आप उनके जोखिम वाले भुगतान जाँचें`)}</h3>
      <p class="fm-lead">${T('When a payment on their phone looks risky, you will get a WhatsApp message. Call them, then tap Approve or Don\'t pay. Their money stays where it is until you answer.', 'जब उनके फ़ोन पर कोई भुगतान जोखिम वाला लगे, आपको WhatsApp मैसेज आएगा। उन्हें फ़ोन करें, फिर मंज़ूर या मना करें। आपके जवाब तक पैसा वहीं रहेगा।')}</p>
      <p class="hint">${T('Their key', 'उनकी कुंजी')}: <span class="mono">${esc(v.fp)}</span> · ${T('signature checked', 'हस्ताक्षर जाँचा गया')} ✓</p>
      <div class="field"><label for="fmAccName">${T('Your name, as they know you', 'आपका नाम, जैसे वे जानते हैं')}</label><input id="fmAccName" class="input" value="${esc(st.me.name || b.checker || '')}" placeholder="${T('Aarav', 'आरव')}"></div>
      <div class="row gap wrap"><button class="btn primary xl" id="fmAccept">${T('Accept and send my key back', 'स्वीकार करें और अपनी कुंजी भेजें')}</button><button class="btn ghost" data-fm="home">${T('Not now', 'अभी नहीं')}</button></div></div>`;
  }

  /* ---------- a real voice, or a copy? ---------- */
  function vVoice(v) {
    const p = people()[v.i], n = esc(p.name), pic = i => `<span aria-hidden="true">${VO.PICS[i][0]}</span>${T(VO.PICS[i][1], VO.PICS[i][2])}`;
    if (v.mine) return `<div class="card pad fm-focus"><p class="fm-kicker">${T('Prove it’s me', 'साबित करें कि मैं हूँ')}</p><h3 class="fm-big">${T(`Say these to ${n}`, `${n} को ये बताएँ`)}</h3>
      <div class="fm-say">${v.mine.map(i => `<div>${pic(i)}</div>`).join('')}</div><p class="fm-lead" id="fmLeft"></p>
      <div class="fm-note"><b>${T(`Only if you called ${n} yourself`, `सिर्फ़ तब जब आपने ख़ुद ${n} को फ़ोन किया हो`)}</b><p>${T('If someone called you and wants these, hang up.', 'अगर किसी और ने आपको फ़ोन करके ये माँगे, तो काट दें।')}</p></div>
      <div class="row gap wrap"><button class="btn ghost" data-fm="home">${T('Done', 'हो गया')}</button></div></div>`;
    if (v.r) return `<div class="fm-hold card pad ${v.r.ok ? 'fm-yes' : 'fm-no'}"><h3 class="fm-big">${v.r.ok ? T(`This is ${n}’s phone`, `यह ${n} का ही फ़ोन है`) : v.r.stop ? T('Stop. Too many tries', 'रुकें। बहुत बार कोशिश हुई') : T(`This is not ${n}’s phone`, `यह ${n} का फ़ोन नहीं है`)}</h3>
      <p class="fm-lead">${v.r.ok ? T('The pictures match. If they still ask for money in a hurry, ask why first.', 'तस्वीरें मिल गईं। फिर भी जल्दी में पैसे माँगें तो पहले वजह पूछें।') : T(`Hang up. Then call ${n} on the number you always use.`, `फ़ोन काटें। फिर ${n} को उसी नंबर पर फ़ोन करें जो आप हमेशा इस्तेमाल करते हैं।`)}</p>
      <div class="row gap wrap">${v.r.ok || !v.r.left ? '' : `<button class="btn ghost xl" id="fmAgain">${T('I may have misheard. Try again', 'शायद ग़लत सुना। फिर कोशिश करें')}</button>`}<button class="btn ghost xl" data-fm="home">${T('Done', 'हो गया')}</button></div></div>`;
    return `<div class="card pad fm-focus"><p class="fm-kicker">${T('Check the caller', 'कॉल करने वाले को जाँचें')}</p><h3 class="fm-big">${T('Ask for their three pictures', 'उनसे उनकी तीन तस्वीरें पूछें')}</h3>
      <p class="fm-lead">${T(`The real ${n} opens KinShield and taps “Prove it’s me”. Tap what you hear, in order.`, `असली ${n} किनशील्ड खोलकर “साबित करें कि मैं हूँ” दबाएँगे। जो सुनें, उसी क्रम में दबाएँ।`)}</p>
      <div class="fm-slots" aria-live="polite">${[0, 1, 2].map(k => `<div>${v.picks[k] == null ? k + 1 : pic(v.picks[k])}</div>`).join('')}</div>
      <div class="fm-pad">${VO.PICS.map((_, i) => `<button type="button" data-pic="${i}">${pic(i)}</button>`).join('')}</div>
      <div class="row gap wrap"><button class="btn ghost" id="fmBack" ${v.picks.length ? '' : 'disabled'}>${T('Undo', 'वापस')}</button><button class="btn ghost" id="fmWont">${T('They can’t tell me', 'वे नहीं बता पा रहे')}</button><button class="btn ghost" data-fm="home">${T('Close', 'बंद करें')}</button></div></div>`;
  }
  const voiceLog = {}; let ticking = 0;
  async function prove(i) {
    const me = await voiceKey(), key = await VO.secret(me, people()[i].kx); clearInterval(ticking); let win = -1;
    const draw = async () => { const now = Date.now(), w = Math.floor(now / VO.STEP);
      if (w !== win) { win = w; const mine = await VO.pictures(key, me.pub, now); if (win === w) show({ name: 'voice', i, mine }); }
      const l = $('#fmLeft'); if (view.name !== 'voice' || !view.mine) clearInterval(ticking); else if (l) l.textContent = T(`New pictures in ${VO.left(now)} seconds`, `${VO.left(now)} सेकंड में नई तस्वीरें`); };
    await draw(); await draw(); ticking = setInterval(draw, 1000);
  }
  async function heard(v, picks) {
    const p = people()[v.i], r = await VO.check(await VO.secret(await voiceKey(), p.kx), p.kx, picks, voiceLog[p.kx] = voiceLog[p.kx] || {});
    show({ name: 'voice', i: v.i, picks: [], r });
    speak(r.ok ? T(`This is ${p.name}'s phone.`, `यह ${p.name} का ही फ़ोन है।`) : T(`This is not ${p.name}. Hang up.`, `यह ${p.name} नहीं है। फ़ोन काटें।`));
  }

  /* ---------- APPROVE (checker decides) ---------- */
  function vApprove(v) {
    const r = v.request, who = v.who, risky = r.reasons.some(x => ['onCall', 'danger', 'lookalike', 'bankHold'].includes(x.k));
    return `<div class="card pad fm-focus"><p class="fm-kicker">${T('Payment request', 'भुगतान अनुरोध')} · ${T('from', 'से')} ${esc(who.name)} ✓</p>
      <h3 class="fm-big">${T(`${esc(who.name)} wants to pay ${rs(r.am)}`, `${esc(who.name)} ${rs(r.am)} भेजना चाहते हैं`)}</h3>
      <div class="upi-dir"><span class="upi-ico">${ic('wallet')}</span><span class="arrow">${ic('arrow')}</span><div><div class="upi-big">${esc(r.pn || '—')}</div><div class="mono hint" style="margin:0">${esc(r.pa)}</div></div></div>
      <div class="panel-title spaced"><span>${T('Why it was held', 'क्यों रोका गया')}</span></div>
      <ul class="fm-why">${r.reasons.map(x => `<li>${esc(reasonText(x.k, x.v))}</li>`).join('')}</ul>
      <p class="hint">${T(`Valid for ${minsLeft(r.exp)} more minutes.`, `${minsLeft(r.exp)} मिनट और मान्य।`)}</p>
      <div class="fm-note"><b>${T('Call before you decide', 'फ़ैसले से पहले फ़ोन करें')}</b><p>${T('Scammers tell people to keep the call secret and pay fast. Ask who asked for this money and why.', 'ठग लोगों से कॉल छिपाने और जल्दी भुगतान करने को कहते हैं। पूछें कि यह पैसा किसने और क्यों माँगा।')}</p>
        ${who.phone ? `<a class="btn light" href="tel:+${digits(who.phone)}"><svg><use href="#i-phone"/></svg><span>${T(`Call ${esc(who.name)}`, `${esc(who.name)} को फ़ोन करें`)}</span></a>` : ''}</div>
      ${risky ? `<label class="toggle"><input type="checkbox" id="fmSpoke"><i></i><span>${T(`I have spoken to ${esc(who.name)} and I am sure this is safe`, `मैंने ${esc(who.name)} से बात कर ली है और मुझे यक़ीन है कि यह सुरक्षित है`)}</span></label>` : ''}
      <div class="row gap wrap"><button class="btn bad xl" id="fmNo">✕ ${T("Don't pay", 'मना करें')}</button><button class="btn good xl" id="fmYes" ${risky ? 'disabled' : ''}>✓ ${T('Approve', 'मंज़ूर करें')}</button></div></div>`;
  }

  function vSent(v) {
    return `<div class="card pad fm-focus"><p class="fm-kicker">${v.kicker}</p><h3 class="fm-big">${v.title}</h3><p class="fm-lead">${v.text}</p>
      <div class="row gap wrap"><button class="btn primary" id="fmSendAgain"><svg><use href="#i-share"/></svg><span>${T('Open WhatsApp again', 'WhatsApp फिर खोलें')}</span></button><button class="btn ghost" id="fmCopyLink"><svg><use href="#i-copy"/></svg><span>${T('Copy link', 'लिंक कॉपी करें')}</span></button><button class="btn ghost" data-fm="home">${T('Done', 'हो गया')}</button></div></div>`;
  }
  function vNotice(v) {
    return `<div class="card pad fm-focus"><p class="fm-kicker">${esc(v.kicker || '')}</p><h3 class="fm-big">${esc(v.title)}</h3><p class="fm-lead">${esc(v.text)}</p>${v.act ? `<button class="btn primary xl" id="fmAct">${esc(v.act.t)}</button> ` : ''}<button class="btn ghost" data-fm="home">${T('Back', 'वापस')}</button></div>`;
  }

  /* ---------- events ---------- */
  function bind(v) {
    const on = (id, fn) => { const el = $(id); if (el) el.onclick = fn; };
    box().querySelectorAll('[data-fm]').forEach(b => b.onclick = () => show({ name: b.dataset.fm })); on('#fmAct', () => v.act.run());
    if (v.name === 'home') {
      on('#fmCheck', () => {
        const pa = $('#fmPa').value.trim(), pn = $('#fmPn').value.trim(), am = $('#fmAm').value.replace(/[,₹\s]/g, '');
        if (!pa) { $('#fmPa').focus(); return; }
        startPay({ pa, pn, am });
      });
      on('#fmInvite', invite);
      on('#fmBankKeep', () => bankKeep().catch(err => toast(String(err && err.message || err))));
      on('#fmBankLink', () => bankLink().catch(err => toast(String(err && err.message || err))));
      box().querySelectorAll('[data-bank]').forEach(b => b.onclick = () => handle(b.dataset.bank));
      on('#fmUnpair', () => show({ name: 'loosen', what: 'unpair' }));
      box().querySelectorAll('[data-undo]').forEach(b => b.onclick = () => { st.elder.changes = st.elder.changes.filter(x => x.request.id !== b.dataset.undo); save(); render(); toast(T('Cancelled. Nothing changed.', 'रद्द। कुछ नहीं बदला।')); });
      on('#fmLock', () => setLock().catch(e => { render(); toast(String(e && e.message || e), 4500); }));
      on('#fmPasteGo', () => { const t = M.extract($('#fmPasteIn').value); if (t) handle(t); else toast(whyBad('format')); });
      box().querySelectorAll('[data-ready]').forEach(b => b.onclick = () => show({ name: 'decided', id: b.dataset.ready, approve: true }));
      box().querySelectorAll('[data-open]').forEach(b => b.onclick = () => show({ name: 'hold', id: b.dataset.open }));
      box().querySelectorAll('[data-forget]').forEach(b => b.onclick = () => { st.elder.known.splice(+b.dataset.forget, 1); save(); render(); });
      box().querySelectorAll('[data-drop]').forEach(b => b.onclick = () => { if (confirm(T('Stop protecting this person?', 'इस व्यक्ति की सुरक्षा बंद करें?'))) { st.protects.splice(+b.dataset.drop, 1); save(); render(); } });
      const rule = (id, k, num) => { const el = $(id); if (el) el.onchange = () => { const to = num ? Math.max(0, +digits(el.value) || 0) : el.checked; if (st.elder.checker && M.loosens(st.elder.rules, k, to)) return show({ name: 'loosen', what: 'rule', val: { key: k, from: st.elder.rules[k], to } });
        st.elder.rules[k] = to; if (num) el.value = to; save(); toast(T('Saved', 'सहेजा गया')); }; };
      rule('#fmRLimit', 'perPayment', 1); rule('#fmRNew', 'newPayee', 1); rule('#fmROnCall', 'onCall'); rule('#fmRLook', 'lookalike'); rule('#fmRDanger', 'danger');
      ['#fmMyName', '#fmMyPhone'].forEach(id => { const el = $(id); if (el) el.onchange = () => { st.me.name = $('#fmMyName').value.trim(); st.me.phone = digits($('#fmMyPhone').value); save(); }; });
    }
    if (v.name === 'home') {
      box().querySelectorAll('[data-voice]').forEach(b => b.onclick = () => show({ name: 'voice', i: +b.dataset.voice, picks: [] }));
      box().querySelectorAll('[data-prove]').forEach(b => b.onclick = () => prove(+b.dataset.prove).catch(e => toast(String(e && e.message || e))));
    }
    if (v.name === 'voice' && v.picks && !v.r) {
      const redo = picks => { view = { ...v, picks }; render(); };
      box().querySelectorAll('[data-pic]').forEach(b => b.onclick = () => { const picks = [...v.picks, +b.dataset.pic]; if (picks.length < 3) { redo(picks); box().querySelector(`[data-pic="${b.dataset.pic}"]`).focus({ preventScroll: true }); } else heard(v, picks); });
      on('#fmBack', () => redo(v.picks.slice(0, -1))); on('#fmWont', () => show({ ...v, r: { ok: false, left: 1 } }));
    }
    if (v.name === 'voice') on('#fmAgain', () => show({ name: 'voice', i: v.i, picks: [] }));
    if (v.name === 'loosen') { on('#fmToldYes', () => { show({ name: 'notice', kicker: T('Nothing changed', 'कुछ नहीं बदला'), title: T('Hang up now', 'अभी फ़ोन काटें'), text: T('Only a scammer needs you to switch this off. Your protection is still on.', 'सिर्फ़ ठग ही इसे बंद करवाता है। आपकी सुरक्षा अब भी चालू है।') }); speak(T('Hang up now. Your protection is still on.', 'अभी फ़ोन काटें। आपकी सुरक्षा चालू है।')); }); on('#fmToldNo', () => askChange(v).catch(e => toast(String(e && e.message || e)))); }
    if (v.name === 'vet') { const sp = $('#fmSpoke'); sp.onchange = () => { $('#fmYes').disabled = !sp.checked; }; on('#fmYes', () => vetted(v, true)); on('#fmNo', () => vetted(v, false)); }
    if (v.name === 'pay') on('#fmRun', () => runCheck(v).catch(err => toast(String(err && err.message || err))));
    if (v.name === 'hold') {
      const it = st.elder.pending.find(p => p.request.id === v.id);
      on('#fmResend', () => it && sendRequest(it));
      on('#fmAlone', () => it && show({ name: 'loosen', what: 'pay', val: { id: it.request.id, am: it.request.am, pn: it.request.pn || it.request.pa } }));
      on('#fmCancel', () => { if (it) { it.status = 'cancelled'; save(); } show({ name: 'home' }); toast(T('Payment cancelled', 'भुगतान रद्द')); });
    }
    if (v.name === 'decided') {
      const it = st.elder.pending.find(p => p.request.id === v.id);
      if (it && it.request.bank && it.dec && (!it.bank || (it.bank.state === 'sending' && !inflight.has(it.request.id)))) sendToBank(it, v);
      on('#fmBankRetry', () => { it.bank = null; sendToBank(it, v); });
    }
    if (v.name === 'decided') on('#fmPayApproved', () => {
      const it = st.elder.pending.find(p => p.request.id === v.id); if (!it || it.status === 'paid') return;
      it.status = 'paid'; it.used = true; save(); release(it.pay, true); render();
    });
    if (v.name === 'invite') on('#fmAccept', () => accept(v).catch(err => toast(String(err && err.message || err))));
    if (v.name === 'approve') {
      const sp = $('#fmSpoke'); if (sp) sp.onchange = () => { $('#fmYes').disabled = !sp.checked; };
      on('#fmYes', () => decide(v, true)); on('#fmNo', () => decide(v, false));
    }
    if (v.name === 'sent') { on('#fmSendAgain', () => whatsapp(v.phone, v.msg)); on('#fmCopyLink', () => copy(v.link)); }
  }

  async function invite() {
    const name = $('#fmMyName').value.trim(), myPhone = digits($('#fmMyPhone').value), cName = $('#fmCName').value.trim(), cPhone = digits($('#fmCPhone').value);
    if (!name) { $('#fmMyName').focus(); toast(T('Write your name first', 'पहले अपना नाम लिखें')); return; }
    if (!cName) { $('#fmCName').focus(); toast(T("Write the checker's name", 'जाँचकर्ता का नाम लिखें')); return; }
    st.me.name = name; st.me.phone = myPhone;
    const me = await identity();
    const nonce = M.randomId(9);
    const token = await M.seal('inv', { name, phone: myPhone, alg: me.alg, pub: me.pub, checker: cName, n: nonce, at: Date.now(), ret: BASE, kx: (await voiceKey()).pub }, me);
    st.elder.invite = { name: cName, phone: cPhone, n: nonce, at: Date.now() }; save();
    const link = linkFor(token);
    const msg = T(`${name} would like you to be their family checker on KinShield. When a payment on their phone looks risky, you will be asked to approve it. Open this link to accept:`, `${name} चाहते हैं कि आप किनशील्ड पर उनके परिवार जाँचकर्ता बनें। जब उनके फ़ोन पर कोई भुगतान जोखिम वाला लगे, आपसे मंज़ूरी माँगी जाएगी। स्वीकार करने के लिए यह लिंक खोलें:`) + '\n' + link;
    whatsapp(cPhone, msg);
    show({ name: 'sent', phone: cPhone, msg, link, kicker: T('Invitation sent', 'न्योता भेजा गया'), title: T(`Now wait for ${esc(cName)}`, `अब ${esc(cName)} का इंतज़ार करें`), text: T(`When ${esc(cName)} accepts, they will send a link back. Tap it to finish.`, `${esc(cName)} स्वीकार करेंगे तो एक लिंक वापस भेजेंगे। पूरा करने के लिए उसे दबाएँ।`) });
  }

  async function accept(v) {
    const b = v.env.body, name = $('#fmAccName').value.trim();
    if (!name) { $('#fmAccName').focus(); return; }
    st.me.name = st.me.name || name;
    const me = await identity();
    const fp = v.fp;
    st.protects = st.protects.filter(p => p.pub !== b.pub);
    st.protects.unshift({ name: b.name, phone: b.phone || '', alg: b.alg, pub: b.pub, fp, at: Date.now(), ret: safeRet(b.ret) || '', kx: VO.good(b.kx) ? b.kx : null }); save();
    const token = await M.seal('acc', { name, alg: me.alg, pub: me.pub, n: b.n, to: b.pub, at: Date.now(), kx: (await voiceKey()).pub }, me);
    const link = linkFor(token, b.ret);
    const msg = T(`I accept. I will check your risky payments on KinShield. Tap this link to finish:`, `मैं स्वीकार करता हूँ। किनशील्ड पर आपके जोखिम वाले भुगतान मैं जाँचूँगा। पूरा करने के लिए यह लिंक दबाएँ:`) + '\n' + link;
    whatsapp(b.phone, msg);
    show({ name: 'sent', phone: b.phone, msg, link, kicker: T('Accepted', 'स्वीकार किया'), title: T(`You now protect ${esc(b.name)}`, `अब आप ${esc(b.name)} की सुरक्षा करते हैं`), text: T(`Send the reply to ${esc(b.name)} so their phone knows your key. Their payment requests will come to you on WhatsApp.`, `जवाब ${esc(b.name)} को भेजें ताकि उनका फ़ोन आपकी कुंजी जान ले। उनके भुगतान अनुरोध WhatsApp पर आएँगे।`) });
  }

  async function decide(v, ok) {
    if (ok) try { await owner(); } catch (e) { return toast(whyLock(), 4500); }
    const me = await identity();
    const token = await M.makeDecision(me, v.request, v.hash, ok);
    const ret = v.request.ret || v.who.ret;
    st.decisions.unshift({ id: v.request.id, ok, am: v.request.am, pn: v.request.pn, pa: v.request.pa, from: v.who.name, at: Date.now() });
    st.decisions = st.decisions.slice(0, 30); save();
    const link = linkFor(token, ret);
    const msg = (ok ? T(`Approved: you can pay ${rs(v.request.am)} to ${v.request.pn || v.request.pa}. Tap to continue:`, `मंज़ूर: आप ${v.request.pn || v.request.pa} को ${rs(v.request.am)} दे सकते हैं। आगे बढ़ने के लिए दबाएँ:`)
      : T(`Please do not pay ${rs(v.request.am)} to ${v.request.pn || v.request.pa}. If someone is on the phone, hang up. Tap to see:`, `कृपया ${v.request.pn || v.request.pa} को ${rs(v.request.am)} न भेजें। अगर कोई फ़ोन पर है, तो काट दें। देखने के लिए दबाएँ:`)) + '\n' + link;
    whatsapp(v.who.phone, msg);
    show({ name: 'sent', phone: v.who.phone, msg, link, kicker: ok ? '✓ ' + T('Approved', 'मंज़ूर') : '✕ ' + T('Refused', 'मना किया'), title: T(`Answer sent to ${esc(v.who.name)}`, `जवाब ${esc(v.who.name)} को भेजा`), text: T('Their phone checks your signature before it lets the payment through.', 'उनका फ़ोन भुगतान आगे बढ़ाने से पहले आपके हस्ताक्षर जाँचता है।') });
  }

  /* ---------- nobody to ask: one honest question, then a pause if it looks like a scam ---------- */
  const PAUSE = 15 * 60000;
  async function alone(p, why) {
    const now = await time();
    const bad = why.some(r => /onCall|danger|lookalike|remote|warned/.test(r.k)), key = (p.pa + '|' + p.am).toLowerCase(), e = st.elder;
    e.cool = (e.cool || []).filter(x => now - x.at < M.DAY);
    const seen = e.cool.find(x => x.key === key), left = seen ? Math.ceil((seen.at + PAUSE - now) / 60000) : 0;
    const out = $('#fmOut');
    if (bad && left > 0) { out.innerHTML = `<div class="fm-verdict careful"><b>${T(`Wait ${left} more minutes`, `${left} मिनट और रुकें`)}</b><p>${T('A real payment can wait 15 minutes. A scam usually can’t. Call someone you trust now.', 'असली भुगतान 15 मिनट रुक सकता है। ठगी अक्सर नहीं रुकती। अभी किसी भरोसेमंद को फ़ोन करें।')}</p></div>`; return; }
    out.innerHTML = `<div class="fm-verdict careful"><b>${T('Did someone on the phone or in a message ask you to pay this?', 'क्या फ़ोन या मैसेज पर किसी ने यह भुगतान करने को कहा?')}</b><div class="row gap wrap"><button class="btn bad" id="fmAskYes">${T('Yes, someone asked', 'हाँ, किसी ने कहा')}</button><button class="btn ghost" id="fmAskNo">${T('No, it’s my idea', 'नहीं, यह मेरा फ़ैसला है')}</button></div></div>`;
    $('#fmAskYes').onclick = () => { show({ name: 'notice', kicker: T('Not paid', 'भुगतान नहीं हुआ'), title: T('Hang up now', 'अभी फ़ोन काटें'), text: T('Then call that person or office on a number you already know. If you have paid already, call 1930.', 'फिर उस व्यक्ति या दफ़्तर को अपने पास के पुराने नंबर पर फ़ोन करें। भुगतान हो चुका हो तो 1930 पर फ़ोन करें।') }); speak(T('Hang up now.', 'अभी फ़ोन काटें।')); };
    $('#fmAskNo').onclick = () => { if (!bad || seen) return release(p); e.cool.push({ key, at: now }); save(); alone(p, why); };
  }

  /* ---------- weakening protection: slow on purpose ---------- */
  let late = false; // a change is due, but the time could not be confirmed
  const when = t => new Date(t).toLocaleString(H() ? 'hi-IN' : 'en-IN', { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
  function changeText(x) {
    const v = x.val || {}, who = st.elder.checker ? st.elder.checker.name : '';
    if (x.what === 'guard') return T(`Open ${v.app}`, `${v.app} खोलना`);
    if (x.what === 'unpair') return T(`Stop using ${who || 'the checker'}`, `${who || 'जाँचकर्ता'} को हटाना`);
    if (x.what === 'pay') return T(`Pay ${rs(v.am)} to ${v.pn} without an answer`, `जवाब के बिना ${v.pn} को ${rs(v.am)} देना`);
    const n = { perPayment: ['Limit for one payment', 'एक भुगतान की सीमा'], newPayee: ['Limit for someone new', 'नए व्यक्ति की सीमा'], onCall: ['Stop asking during phone calls', 'फ़ोन कॉल के दौरान न पूछना'], lookalike: ['Stop checking copied names', 'नक़ली नाम न जाँचना'], danger: ['Ignore scam signs', 'ठगी के संकेत अनदेखे करना'] }[v.key] || [v.key, v.key];
    return T(n[0], n[1]) + (typeof v.to === 'number' ? `: ${rs(v.from)} → ${v.to || v.key !== 'perPayment' ? rs(v.to) : T('no limit', 'कोई सीमा नहीं')}` : '');
  }
  const waitFor = v => v.what === 'pay' && !(st.elder.pending.find(p => p.request.id === v.val.id) || { reasons: [] }).reasons.some(r => /onCall|danger|lookalike|remote|warned/.test(r.k)) ? M.SOON : M.DAY;
  function vLoosen(v) {
    const h = waitFor(v) / 36e5, c = st.elder.checker;
    return `<div class="card pad fm-focus"><p class="fm-kicker">${esc(changeText(v))}</p><h3 class="fm-big">${T('Did someone on the phone ask you to do this?', 'क्या फ़ोन पर किसी ने आपसे यह करने को कहा?')}</h3>
      <p class="fm-lead">${T(`If not, it starts in ${h} hours. ${esc(c.name)} will be told now and can agree sooner.`, `अगर नहीं, तो यह ${h} घंटे में लागू होगा। ${esc(c.name)} को अभी बताया जाएगा, और वे मान जाएँ तो पहले भी हो सकता है।`)}</p>
      <div class="row gap wrap"><button class="btn bad xl" id="fmToldYes">${T('Yes, someone asked', 'हाँ, किसी ने कहा')}</button><button class="btn ghost xl" id="fmToldNo">${T('No, it’s my idea', 'नहीं, यह मेरा फ़ैसला है')}</button></div>
      <button class="tlink fm-small" data-fm="home">${T('Go back without changing', 'बिना बदले वापस जाएँ')}</button></div>`;
  }
  async function askChange(v) {
    const now = await clock(), e = st.elder, c = e.checker, made = await M.makeChange(await identity(), v.what, v.val, { from: st.me.name || T('Family member', 'परिवार सदस्य'), ret: BASE, wait: waitFor(v), now: now || undefined }); if (now) made.t0 = now;
    e.changes = e.changes.filter(x => !(x.what === v.what && JSON.stringify((x.val || {}).key || (x.val || {}).id) === JSON.stringify((v.val || {}).key || (v.val || {}).id))); e.changes.unshift(made); save();
    const text = changeText(made), link = linkFor(made.token);
    const msg = T(`KinShield: ${made.request.from} wants to change their protection. ${text}. If a scammer is behind this, you have until ${when(made.due)} to stop it. Please call them, then open:`, `किनशील्ड: ${made.request.from} अपनी सुरक्षा बदलना चाहते हैं। ${text}। अगर इसके पीछे कोई ठग है, तो रोकने के लिए आपके पास ${when(made.due)} तक का समय है। उन्हें फ़ोन करें, फिर यह खोलें:`) + '\n' + link;
    whatsapp(c.phone, msg);
    show({ name: 'sent', phone: c.phone, msg, link, kicker: T('Waiting', 'इंतज़ार'), title: T(`This starts ${when(made.due)}`, `यह ${when(made.due)} से लागू होगा`), text: T(`Nothing has changed yet. Send the message so ${esc(c.name)} knows.`, `अभी कुछ नहीं बदला है। संदेश भेजें ताकि ${esc(c.name)} को पता चले।`) });
  }
  function apply(x) {
    const e = st.elder; e.changes = e.changes.filter(y => y !== x);
    if (x.what === 'rule') e.rules[x.val.key] = x.val.to;
    if (x.what === 'unpair') { e.checker = null; e.changes = []; }
    if (x.what === 'pay') { const it = e.pending.find(p => p.request.id === x.val.id); if (it && it.status === 'waiting') { it.status = 'approved'; it.alone = true; } }
    save();
  }
  // "Set your phone's clock to tomorrow" must not work, so the time comes from the website, not the phone.
  async function clock() {
    if (NATIVE && NATIVE.now) return +NATIVE.now() || null; // Android's own counter, which changing the date does not move
    if (NATIVE || window.RakshakDesktop || !/^https?:$/.test(location.protocol)) return Date.now();
    try { const d = Date.parse((await fetch('data/alerts.json', { method: 'HEAD', cache: 'no-store', signal: AbortSignal.timeout(2500) })).headers.get('date')); return d || null; } catch (e) { return null; }
  }
  const time = async () => (await clock()) || Date.now(); // with no internet no UPI payment goes through anyway
  async function settle() {
    const over = M.due(st.elder.changes, Date.now()).length > 0, fresh = st.elder.changes.some(c => !c.t0);
    if (!over && !fresh) { late = false; return; }
    const now = await clock(); late = !now && over;
    if (now && fresh) { M.stamp(st.elder.changes, now); save(); }
    const ready = now ? M.due(st.elder.changes, now) : [];
    ready.forEach(apply); if (view.name === 'home') render();
  }
  // Guard stopped a payment app on their phone. Nobody hurries here either: call first, then answer
  function vGuardAsk(v, r, n) {
    return `<div class="card pad fm-focus"><p class="fm-kicker">${T('KinShield Guard stopped them', 'किनशील्ड गार्ड ने उन्हें रोका')}</p><h3 class="fm-big">${T(`${n} wants to open ${esc(r.val.app)}`, `${n} ${esc(r.val.app)} खोलना चाहते हैं`)}</h3>
      <p class="fm-lead"><b>${esc(RK.guardWhy(r.val, H()))}</b></p>
      <div class="fm-note"><b>${T('Call them first', 'पहले उन्हें फ़ोन करें')}</b><p>${T('If the line is busy, the scammer may still be talking to them. Say no, and keep calling.', 'अगर लाइन व्यस्त है, तो ठग अभी भी बात कर रहा हो सकता है। मना करें, और फ़ोन करते रहें।')}</p>${v.who.phone ? `<a class="btn light" href="tel:+${digits(v.who.phone)}">${T(`Call ${n}`, `${n} को फ़ोन करें`)}</a>` : ''}</div>
      <label class="toggle"><input type="checkbox" id="fmSpoke"><i></i><span>${T(`I have spoken to ${n} and nobody else was on the line`, `मैंने ${n} से बात की है और लाइन पर कोई और नहीं था`)}</span></label>
      <div class="row gap wrap"><button class="btn bad xl" id="fmNo">${T('No, stop them', 'नहीं, रोकें')}</button><button class="btn good xl" id="fmYes" disabled>${T('It’s fine, let them', 'ठीक है, जाने दें')}</button></div></div>`;
  }
  function vVet(v) {
    const r = v.request, n = esc(v.who.name), out = r.what === 'unpair';
    if (r.what === 'guard') return vGuardAsk(v, r, n);
    const text = out ? T(`${n} wants to stop using you as their checker`, `${n} आपको जाँचकर्ता से हटाना चाहते हैं`) : `${n}: ${esc(changeText(r))}`;
    return `<div class="card pad fm-focus"><p class="fm-kicker">${T('Change to protection', 'सुरक्षा में बदलाव')} ✓</p><h3 class="fm-big">${text}</h3>
      <p class="fm-lead">${T(`If you do nothing, this starts ${when(r.due)}.`, `आप कुछ न करें तो यह ${when(r.due)} से लागू होगा।`)}</p>
      <div class="fm-note"><b>${T('Call them first', 'पहले उन्हें फ़ोन करें')}</b><p>${T('Scammers ask people to switch protection off. Ask whose idea this was.', 'ठग लोगों से सुरक्षा बंद करवाते हैं। पूछें कि यह किसका विचार था।')}</p>${v.who.phone ? `<a class="btn light" href="tel:+${digits(v.who.phone)}">${T(`Call ${n}`, `${n} को फ़ोन करें`)}</a>` : ''}</div>
      <label class="toggle"><input type="checkbox" id="fmSpoke"><i></i><span>${T(`I have spoken to ${n} and it is their own idea`, `मैंने ${n} से बात की है और यह उनका अपना विचार है`)}</span></label>
      <div class="row gap wrap"><button class="btn bad xl" id="fmNo">${out ? T('Ask them to wait a week', 'एक हफ़्ता रुकने को कहें') : T('Don’t change it', 'न बदलें')}</button><button class="btn good xl" id="fmYes" disabled>${T('Allow it now', 'अभी होने दें')}</button></div></div>`;
  }
  async function vetted(v, ok) {
    if (ok) try { await owner(); } catch (e) { return toast(whyLock(), 4500); }
    const link = linkFor(await M.makeDecision(await identity(), v.request, v.hash, ok), v.request.ret || v.who.ret);
    const msg = (v.request.what === 'guard' ? (ok ? T('It’s fine, you can open it. KinShield Guard reads this answer by itself:', 'ठीक है, आप इसे खोल सकते हैं। किनशील्ड गार्ड यह जवाब ख़ुद पढ़ लेगा:') : T('No. Don’t pay. If someone is on the phone, hang up and call me:', 'नहीं। पैसे न भेजें। अगर कोई फ़ोन पर है, तो काटकर मुझे फ़ोन करें:')) : ok ? T('Yes, you can change this. Tap to finish:', 'हाँ, आप यह बदल सकते हैं। पूरा करने के लिए दबाएँ:') : T('Please don’t change this yet. If someone on the phone asked you to, hang up. Tap to see:', 'कृपया अभी यह न बदलें। अगर फ़ोन पर किसी ने कहा है, तो काट दें। देखने के लिए दबाएँ:')) + '\n' + link;
    whatsapp(v.who.phone, msg);
    show({ name: 'sent', phone: v.who.phone, msg, link, kicker: T('Answer sent', 'जवाब भेजा'), title: T(`Send this to ${esc(v.who.name)}`, `यह ${esc(v.who.name)} को भेजें`), text: T('Their phone checks your signature before anything changes.', 'कुछ भी बदलने से पहले उनका फ़ोन आपके हस्ताक्षर जाँचेगा।') });
  }

  /* ---------- a lost or borrowed phone must not be able to approve ---------- */
  const canLock = !!(window.PublicKeyCredential && navigator.credentials && window.isSecureContext);
  const whyLock = () => T('Your phone couldn’t confirm it’s you, so nothing was approved.', 'फ़ोन पुष्टि नहीं कर सका कि यह आप हैं, इसलिए कुछ मंज़ूर नहीं हुआ।');
  const rnd = n => crypto.getRandomValues(new Uint8Array(n));
  async function owner() { // the phone's own fingerprint, face or PIN
    if (!st.me.lock) return;
    const a = await navigator.credentials.get({ publicKey: { challenge: rnd(32), timeout: 60000, userVerification: 'required', allowCredentials: [{ type: 'public-key', id: M.unb64u(st.me.lock) }] } });
    if (!(new Uint8Array(a.response.authenticatorData)[32] & 4)) throw new Error('not verified');
  }
  async function setLock() {
    if (st.me.lock) { await owner().catch(() => { throw new Error(whyLock()); }); st.me.lock = ''; }
    else {
      const c = await navigator.credentials.create({ publicKey: { rp: { name: 'KinShield' }, user: { id: rnd(16), name: 'KinShield', displayName: 'KinShield' }, challenge: rnd(32), timeout: 60000,
        pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }], authenticatorSelection: { authenticatorAttachment: 'platform', userVerification: 'required', residentKey: 'discouraged' } } })
        .catch(() => { throw new Error(T('This phone has no screen lock KinShield can use. Set a phone PIN first.', 'इस फ़ोन में ऐसा स्क्रीन लॉक नहीं है। पहले फ़ोन पर PIN लगाएँ।')); });
      st.me.lock = M.b64u(c.rawId);
    }
    save(); render(); toast(T('Saved', 'सहेजा गया'));
  }

  /* ---------- incoming links ---------- */
  async function handle(token) {
    const held = M.openBank(token);
    if (held) {
      if (!st.elder.checker) return show({ name: 'notice', kicker: T('Family check', 'परिवार जाँच'), title: whyBad('nochecker'), text: T('Choose a family checker on this screen first, then link your bank.', 'पहले इस स्क्रीन पर परिवार जाँचकर्ता चुनें, फिर बैंक जोड़ें।') });
      const open = st.elder.pending.find(p => p.request.bank === held.tid && p.status === 'waiting' && p.request.exp > Date.now());
      if (open) return show({ name: 'hold', id: open.request.id });
      return show({ name: 'pay', pay: { pa: held.pa, pn: held.pn, am: held.am }, bank: held.tid });
    }
    const env = M.open(token);
    if (!env) return show({ name: 'notice', kicker: T('Not opened', 'नहीं खुला'), title: whyBad('format'), text: '' });
    const bad = why => show({ name: 'notice', kicker: T('Careful', 'सावधान'), title: T('This link was not accepted', 'यह लिंक स्वीकार नहीं हुआ'), text: whyBad(why) });
    if (env.type === 'inv') {
      if (!(await M.checkSelf(env, env.body.alg, env.body.pub))) return bad('signature');
      return show({ name: 'invite', env, fp: await M.fingerprint(env.body.pub) });
    }
    if (env.type === 'acc') {
      const me = await identity(), inv = st.elder.invite;
      if (!(await M.checkSelf(env, env.body.alg, env.body.pub)) || env.body.to !== me.pub || !inv || env.body.n !== inv.n) return bad('signature');
      st.elder.checker = { name: env.body.name || inv.name, phone: inv.phone, alg: env.body.alg, pub: env.body.pub, fp: await M.fingerprint(env.body.pub), at: Date.now(), kx: VO.good(env.body.kx) ? env.body.kx : null };
      st.elder.invite = null; save();
      speak(T(`${st.elder.checker.name} is now your family checker.`, `${st.elder.checker.name} अब आपके परिवार जाँचकर्ता हैं।`));
      return show({ name: 'notice', kicker: '✓ ' + T('All set', 'सब तैयार'), title: T(`${st.elder.checker.name} is now your family checker`, `${st.elder.checker.name} अब आपके परिवार जाँचकर्ता हैं`), text: T('Risky payments you make through KinShield will wait for their OK.', 'किनशील्ड से किए गए जोखिम वाले भुगतान उनकी मंज़ूरी का इंतज़ार करेंगे।') });
    }
    if (env.type === 'req') {
      for (const who of st.protects) {
        const r = await M.readRequest(token, who.alg, who.pub);
        if (r.ok) return show({ name: 'approve', request: r.request, hash: r.hash, who });
        if (r.why === 'expired') return bad('expired');
      }
      return bad('stranger');
    }
    if (env.type === 'chg') {
      for (const who of st.protects) { const r = await M.readRequest(token, who.alg, who.pub); if (r.ok) return show({ name: 'vet', request: r.request, hash: r.hash, who }); if (r.why === 'expired') return bad('expired'); }
      return bad('stranger');
    }
    if (env.type === 'alm') {
      const r = await RK.alarm.accept(token, people(), [st.me.phone]); if (!r.ok) return bad(r.why);
      if (RK.alarmDraw) RK.alarmDraw(); if (r.off) return show({ name: 'notice', kicker: '✓', title: T(`${r.by} took a warning back`, `${r.by} ने चेतावनी वापस ली`), text: T('It stops counting in a day.', 'यह एक दिन में हट जाएगी।') });
      return show({ name: 'notice', kicker: '✓ ' + T('Warning received', 'चेतावनी मिली'), title: r.pa.length + r.ph.length + r.sc.length ? RK.Alarm.why(r, H()) : T(`${r.by} needs you as a witness`, `${r.by} को आपकी गवाही चाहिए`), act: r.rec ? { t: T(`Confirm to ${r.by}`, `${r.by} को पुष्टि भेजें`), run: () => RK.confirmRecord(r.rec) } : null,
        text: (r.pa.length + r.ph.length ? T(`KinShield will step in if they contact you: ${[...r.pa, ...r.ph].join(', ')}. `, `वे संपर्क करें तो किनशील्ड बीच में आएगा: ${[...r.pa, ...r.ph].join(', ')}। `) : '') + (r.sc.length ? T('It also knows their script now, if they write from a new number. ', 'अब यह उनकी बातें भी पहचानेगा, अगर वे नए नंबर से लिखें। ') : '') + (r.rec ? T(`${r.by} is keeping a sealed record. Your confirmation helps prove it was not made up later.`, `${r.by} एक सील किया रिकॉर्ड रख रहे हैं। आपकी पुष्टि से साबित होगा कि यह बाद में नहीं बनाया गया।`) : '') });
    }
    if (env.type === 'wit') {
      const r = RK.record ? await RK.record.witness(token, people()) : { ok: false, why: 'format' }; if (!r.ok) return bad(r.why === 'unknown' ? 'norecord' : r.why); if (RK.caseDraw) RK.caseDraw();
      return show({ name: 'notice', kicker: '✓ ' + T('Confirmed', 'पुष्टि हुई'), title: T(`${r.by}’s phone is a witness to your record`, `${r.by} का फ़ोन आपके रिकॉर्ड का गवाह है`), text: T('It is part of the proof file now.', 'यह अब सबूत की फ़ाइल का हिस्सा है।') });
    }
    if (env.type === 'dec') {
      const c = st.elder.checker; if (!c) return bad('nochecker');
      const ch = await M.readDecision(token, c.alg, c.pub, st.elder.changes);
      if (ch.ok) {
        const x = ch.pending, done = ch.approve;
        if (done) apply(x); else { st.elder.changes = M.refuse(st.elder.changes, x); save(); }
        return done && x.what === 'pay' ? show({ name: 'decided', id: x.val.id, approve: true }) : show({ name: 'notice', kicker: done ? '✓ ' + T('Done', 'हो गया') : T('Not changed', 'नहीं बदला'), title: changeText(x), text: done ? T(`${c.name} agreed, so this is changed now.`, `${c.name} मान गए, इसलिए यह अभी बदल गया।`) : x.what === 'unpair' ? T(`${c.name} asked you to wait. It will still happen on ${when(x.due)} unless you cancel it.`, `${c.name} ने रुकने को कहा। रद्द न करें तो यह ${when(x.due)} को हो जाएगा।`) : T(`${c.name} said no.`, `${c.name} ने मना किया।`) });
      }
      if (ch.why !== 'unknown') return bad(ch.why);
      const r = await M.readDecision(token, c.alg, c.pub, st.elder.pending);
      if (!r.ok && r.why === 'unknown' && NATIVE && NATIVE.guardStatus && NATIVE.guardStatus()) { NATIVE.guardHear('#fm=' + token); return show({ name: 'notice', kicker: 'KinShield Guard', title: T('Answer received', 'जवाब मिला'), text: T('Open your payment app again.', 'अपना भुगतान ऐप फिर खोलें।') }); }
      if (!r.ok) return bad(r.why);
      if (r.pending.status === 'waiting') { r.pending.status = r.approve ? 'approved' : 'refused'; r.pending.dec = token; save(); }
      if (!r.approve) speak(T(`${c.name} said no. Do not pay. If someone is on the phone, hang up.`, `${c.name} ने मना किया है। भुगतान न करें। अगर कोई फ़ोन पर है, तो काट दें।`));
      else speak(T(`${c.name} approved this payment.`, `${c.name} ने यह भुगतान मंज़ूर किया।`));
      return show({ name: 'decided', id: r.pending.request.id, approve: r.approve });
    }
  }

  /* ---------- the bank (Sutradhar), when it serves this app ---------- */
  const bank = { here: false, signin: false, linked: false, guardian: '', keys: null, next: null, held: [] };
  async function bankProbe() {
    if (!/^https?:$/.test(location.protocol) || !/\/shield\//.test(location.pathname)) return;
    try {
      const r = await fetch('/api/family', { credentials: 'same-origin', headers: { Accept: 'application/json' } });
      if (r.status === 401 || r.status === 403) { Object.assign(bank, { here: true, signin: true }); }
      else if (r.ok) { const j = await r.json(); Object.assign(bank, { here: true, signin: false, linked: j.linked, guardian: j.guardian ? j.guardian.name : '', keys: j.linked ? [j.elder.pub, j.guardian.pub] : null, next: j.next || null, held: j.held || [], mine: j.linked && st.elder.checker ? (await identity()).pub : null }); }
    } catch (e) { }
    if (bank.here && view.name === 'home') render();
  }
  async function bankLink() {
    const me = await identity(), c = st.elder.checker;
    const r = await fetch('/api/family/link', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ elder: { alg: me.alg, pub: me.pub }, guardian: { alg: c.alg, pub: c.pub, name: c.name } }) });
    if (!r.ok) throw new Error((await r.json().catch(() => ({}))).detail || r.statusText);
    await bankProbe(); render();
    toast(bank.next ? T(`For your safety ${c.name} takes over in 24 hours`, `आपकी सुरक्षा के लिए ${c.name} 24 घंटे बाद ज़िम्मेदारी लेंगे`) : T(`Bank linked to ${c.name}`, `बैंक ${c.name} से जुड़ा`), 5000);
  }
  async function bankKeep() {
    const r = await fetch('/api/family/link', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: '{"keep":true}' });
    if (!r.ok) throw new Error(r.statusText);
    await bankProbe(); render();
  }
  const inflight = new Set(); // one send per request, however often the screen redraws
  async function sendToBank(it, v) {
    if (inflight.has(it.request.id)) return;
    inflight.add(it.request.id);
    it.bank = { state: 'sending' };
    try {
      const r = await fetch('/api/family/release', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ req: it.token, dec: it.dec }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.detail || r.statusText);
      it.bank = { state: 'done', approve: j.approve }; it.used = true; it.status = j.approve ? 'paid' : 'refused';
      speak(j.approve ? T('Your bank has released the payment.', 'बैंक ने भुगतान छोड़ दिया।') : T('Your bank has cancelled the payment. No money moved.', 'बैंक ने भुगतान रद्द कर दिया। पैसा नहीं गया।'));
    } catch (e) { it.bank = { state: 'error', msg: T('The bank did not accept this: ', 'बैंक ने स्वीकार नहीं किया: ') + (e.message || e) }; }
    inflight.delete(it.request.id);
    save(); if (view.name === 'decided' && view.id === it.request.id) render();
  }
  bankProbe();
  addEventListener('hashchange', () => { if (location.hash === '#family') bankProbe(); });

  /* ---------- entry points ---------- */
  function startPay(pay, shield, now) { // now: check at once if everything needed is already known
    RKApp.go('family');
    show({ name: 'pay', pay: { pa: pay.pa, pn: pay.pn || '', am: pay.am || '', auto: pay.auto || undefined, raw: pay.raw || undefined }, shield: shield || '' });
    if (now && NATIVE && +pay.am > 0) $('#fmRun').click();
  }
  // Add a "Pay safely" panel to every UPI QR result.
  new MutationObserver(() => {
    const r = window.RKApp && RKApp.last(), grid = document.querySelector('#result .res-grid');
    if (!r || r.kind !== 'upi' || !grid || grid.querySelector('.fm-panel')) return;
    const div = document.createElement('div'); div.className = 'glass pad fm-panel';
    const has = !!st.elder.checker;
    div.innerHTML = `<div class="panel-title"><span>${T('Pay with family check', 'परिवार की जाँच के साथ भुगतान')}</span></div>
      <p class="hint">${has ? T(`If this payment is risky, ${esc(st.elder.checker.name)} will be asked first.`, `अगर यह भुगतान जोखिम वाला है, पहले ${esc(st.elder.checker.name)} से पूछा जाएगा।`) : T('Set up a family checker so risky payments wait for someone you trust.', 'परिवार जाँचकर्ता चुनें, ताकि जोखिम वाले भुगतान किसी भरोसेमंद का इंतज़ार करें।')}</p>
      <button class="btn primary" id="fmFromQR"><svg><use href="#i-lock"/></svg><span>${T('Pay safely', 'सुरक्षित भुगतान')}</span></button>`;
    grid.prepend(div);
    div.querySelector('#fmFromQR').onclick = () => startPay({ ...r.upi, raw: r.text }, r.level);
  }).observe(document.getElementById('result'), { childList: true });

  // re-draw in the other language
  document.getElementById('langBtn').addEventListener('click', () => setTimeout(render, 0));
  addEventListener('hashchange', () => { if (location.hash === '#family' && !M.incoming) render(); });
  M.onIncoming = t => { M.incoming = null; RKApp.go('family'); handle(t).catch(e => toast(String(e && e.message || e))); };
  // a link that opened the app
  if (M.incoming) { const t = M.incoming; setTimeout(() => M.onIncoming(t), 0); }
  render(); settle(); setInterval(settle, 60000); addEventListener('hashchange', () => { if (location.hash === '#family') settle(); });
  window.RKFamily = { identity, linkFor, people, whatsapp, startPay, handle, state: () => st, show };
})();
