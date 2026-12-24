/* Rakshak — app controller: screens, Call Shield, Scan, Check, Result, Quiz, Shield Log */
(function () {
  const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const store = { get: (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch (e) { return d; } }, set: (k, v) => localStorage.setItem(k, JSON.stringify(v)) };
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const QP = new URLSearchParams(location.search);

  const set = Object.assign({ lang: 'en', speak: true, slow: false, gName: '', gPhone: '' }, store.get('rk.set', {}));
  if (QP.get('lang') === 'hi') set.lang = 'hi';
  const L = () => set.lang;
  const S = (k, v) => { let s = (RK.S[L()] && RK.S[L()][k]) ?? RK.S.en[k] ?? k; if (v && typeof s === 'string') s = s.replace(/\{(\w)\}/g, (_, x) => v[x] ?? ''); return s; };
  const tl = o => (o ? o[L()] || o.en : '');
  const LEVEL_COL = { safe: '#2dffb3', careful: '#ffc53d', danger: '#ff2e63' };
  const GRAD = { safe: 'gSafe', careful: 'gWarn', danger: 'gBad' };
  const saveSet = () => store.set('rk.set', set);

  /* ================= toast ================= */
  let toastT;
  function toast(msg, ms = 2600) { const t = $('#toast'); t.textContent = msg; t.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('on'), ms); }

  /* ================= language ================= */
  function applyLang() {
    document.documentElement.lang = L();
    LL.lang = L();
    $$('[data-i]').forEach(el => {
      const k = el.dataset.i;
      if (el.dataset.en == null) el.dataset.en = el.textContent;
      el.textContent = L() === 'hi' && RK.HI[k] ? RK.HI[k] : el.dataset.en;
    });
    $$('[data-ph]').forEach(el => { if (el.dataset.phEn == null) el.dataset.phEn = el.placeholder; el.placeholder = L() === 'hi' ? RK.HI[el.dataset.ph] : el.dataset.phEn; });
    $('#recLang').value = L() === 'hi' ? 'hi-IN' : 'en-IN';
    buildDemos();
    if (cur === 'quiz' && quiz) renderQuiz();
    if (cur === 'log') renderLog();
    if (cur === 'result' && lastRes) renderResult(lastRes, { silent: true });
  }
  $('#langBtn').onclick = () => { set.lang = L() === 'en' ? 'hi' : 'en'; saveSet(); LL.stopSpeak(); applyLang(); FX.sfx('pop'); };
  function muteIcon() { $('#muteBtn use').setAttribute('href', FX.muted ? '#i-mute' : '#i-sound'); }
  $('#muteBtn').onclick = () => { FX.setMuted(!FX.muted); muteIcon(); if (FX.muted) LL.stopSpeak(); };

  /* ================= navigation ================= */
  let cur = null;
  function go(name, opts = {}) {
    if (!document.getElementById('s-' + name)) name = 'home';
    if (cur === 'scan' && name !== 'scan') stopCam();
    if (cur === name && !opts.force) return;
    const prev = cur; cur = name;
    const swap = () => {
      $$('.screen').forEach(s => s.classList.toggle('on', s.id === 's-' + name));
      $$('.nav-btn').forEach(b => b.classList.toggle('on', b.dataset.go === name));
      scrollTo({ top: 0, behavior: 'instant' in document.documentElement.style ? 'instant' : 'auto' });
      FX.reveal($('#s-' + name));
    };
    if (false) { const vt = go._vt = document.startViewTransition(swap); ['ready', 'finished', 'updateCallbackDone'].forEach(k => vt[k] && vt[k].catch(() => { })); vt.finished.finally(() => { go._vt = null; }); } else swap();
    if (name !== 'result' && name !== 'call') FX.setMood('calm');
    if (name === 'home') countStats();
    if (name === 'log') renderLog();
    if (name === 'quiz' && !quiz) startQuiz();
    if (name === 'call') orbLoop();
    if (prev) FX.sfx('whoosh');
    if (location.hash !== '#' + name) history.replaceState(null, '', location.pathname + location.search + '#' + name);
  }
  document.addEventListener('click', e => {
    const b = e.target.closest('[data-go]'); if (!b) return;
    if (b.dataset.go === cur && b.closest('#nav, #dock')) scrollTo({ top: 0, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); // the tab you are on takes you back to the top
    go(b.dataset.go);
    if (b.dataset.demo) setTimeout(() => playCall(b.dataset.demo), 500);
  });

  /* ================= boot ================= */
  function boot() {
    const el = $('#boot');
    if (!el) return Promise.resolve();
    if (sessionStorage.getItem('rk.booted') || QP.has('noboot')) { el.remove(); return Promise.resolve(); }
    sessionStorage.setItem('rk.booted', '1');
    const logs = ['loading scam-pattern engine · 11 tactics + learned wording', 'loading link X-ray · 45 brands', 'loading UPI trap detector', 'loading label engine · 45 medicines', 'shield online ✓'];
    logs.forEach((l, i) => setTimeout(() => { $('#bootLog').textContent = '> ' + l; }, 250 + i * 330));
    setTimeout(() => FX.scramble($('#bootTitle'), 'RAKSHAK', 900), 200);
    const done = () => { el.classList.add('out'); setTimeout(() => el.remove(), 900); };
    el.addEventListener('click', () => { FX.sfx('boot'); done(); }, { once: true });
    return new Promise(r => setTimeout(() => { done(); r(); }, 2150));
  }

  /* ================= home stats ================= */
  function countStats() {
    $$('.num[data-count]').forEach(el => {
      const to = +el.dataset.count, p = el.dataset.prefix || '', s = el.dataset.suffix || '';
      el.dataset.v = 0;
      FX.count(el, to, 1800, v => p + Math.round(v).toLocaleString('en-IN') + s);
    });
  }

  /* ================= speech ================= */
  // Android app: WebView has no speechSynthesis, so speak through the native bridge
  const NATIVE = window.RakshakNative && typeof window.RakshakNative.speak === 'function' ? window.RakshakNative : null;
  if (NATIVE) {
    LL.speak = function (text, lang = LL.lang) {
      NATIVE.speak(text, lang === 'hi' ? 'hi-IN' : 'en-IN', LL.voice.slow ? 0.8 : 1.0, 1.0, true);
      LL.voice.speaking = true; clearTimeout(LL._nt);
      LL._nt = setTimeout(() => { LL.voice.speaking = false; }, 1500 + text.length * 70);
      return true;
    };
    LL.stopSpeak = function () { NATIVE.stop(); LL.voice.speaking = false; };
  }
  function speak(text, lang) {
    if (FX.muted && !set.speak) return;
    LL.voice.slow = set.slow;
    LL.speak(text, lang || L());
  }

  /* ================= log ================= */
  const getLog = () => store.get('rk.log', []);
  function addLog(entry) {
    const log = getLog(); log.unshift(Object.assign({ at: Date.now() }, entry));
    store.set('rk.log', log.slice(0, 80));
  }
  function moneyIn(text) {
    let max = 0; const re = /(?:₹|rs\.?|inr)\s?([\d,]{3,})|([\d,]{4,})\s?(?:रुपये|रुपए|rupees)/gi; let m;
    while ((m = re.exec(text || ''))) { const v = +(m[1] || m[2]).replace(/,/g, ''); if (v > max && v < 1e9) max = v; }
    return max;
  }

  /* ================= gauge ================= */
  function gaugeSVG(value, level, label) {
    const R = 120, C = 2 * Math.PI * R, arc = C * 0.75;
    return `<div class="gauge"><svg viewBox="0 0 300 300">
      <circle class="g-glow" cx="150" cy="150" r="90"/>
      <circle class="g-track" cx="150" cy="150" r="${R}" stroke-dasharray="${arc} ${C}" transform="rotate(135 150 150)"/>
      <circle class="g-ticks" cx="150" cy="150" r="${R - 22}" stroke-dasharray="1 7.9" transform="rotate(135 150 150)" style="stroke-dasharray:1 ${(2 * Math.PI * (R - 22) * 0.75 / 40 - 1).toFixed(2)};"/>
      <circle class="g-arc" cx="150" cy="150" r="${R}" stroke="url(#${GRAD[level]})" stroke-dasharray="${arc} ${C}" stroke-dashoffset="${arc}" data-to="${arc * (1 - (value || 0) / 100)}" transform="rotate(135 150 150)"/>
    </svg><div class="g-num"><b class="mono"${value == null ? '>?' : ` data-g="${value}">0`}</b><span>${esc(label)}</span></div></div>`;
  }
  function animateGauge(root) {
    const a = root.querySelector('.g-arc'), n = root.querySelector('[data-g]');
    if (!a) return;
    requestAnimationFrame(() => requestAnimationFrame(() => { a.style.strokeDashoffset = a.dataset.to; }));
    if (n) FX.count(n, +n.dataset.g, 1500);
  }

  /* ================= highlight ================= */
  function markup(text, spans) {
    let out = '', i = 0;
    for (const sp of spans || []) {
      if (sp.s < i) continue;
      let end = sp.e; while (end < text.length && /[a-z]/i.test(text[end - 1]) && /[a-z]/i.test(text[end])) end++; // finish the word
      const tac = RK.TACTICS[sp.t];
      const c = tac ? tac.color : sp.t === 'official' ? '#2dffb3' : '#ffc53d';
      out += esc(text.slice(i, sp.s)) + `<mark class="${sp.t}" style="--c:${c}">${esc(text.slice(sp.s, end))}</mark>`;
      i = end;
    }
    return out + esc(text.slice(i));
  }
  const tacName = id => (RK.TACTICS[id] ? RK.TACTICS[id][L()] || RK.TACTICS[id].en : id);

  /* ================= RESULT ================= */
  let lastRes = null;
  function showResult(r, opts = {}) {
    lastRes = r;
    if (!opts.noLog) {
      const k = r.kind === 'call' ? 'call' : r.kind === 'upi' || r.qr ? 'qr' : r.kind === 'label' ? 'label' : 'msg';
      addLog({ k, level: r.level, score: r.score, title: resultTitle(r), money: r.level === 'danger' ? moneyIn(r.text) : 0 });
      RK.Heard?.add(r.kind === 'upi' ? r.upi.pa : r.text, k, r.level === 'danger' || (r.tactics || []).some(t => t.id === 'debt'));
    }
    go('result', { force: true });
    renderResult(r, opts);
  }
  function resultTitle(r) {
    if (r.kind === 'label') return r.title;
    if (r.kind === 'upi') return 'UPI · ' + (r.upi.pn || r.upi.pa);
    if (r.level === 'safe') return r.otpInfo ? S('otpHead') : S('safeHead');
    if (r.unread && r.score < 28) return S('unreadHead', { l: L() === 'hi' ? r.unread.hi : r.unread.name });
    return tl(RK.TACTICS[r.top] && RK.TACTICS[r.top].head) || S('careful');
  }

  function renderResult(r, { silent } = {}) {
    const lv = r.level;
    FX.setMood(lv);
    const isLabel = r.kind === 'label';
    const title = resultTitle(r);
    let sub = isLabel ? r.sub : lv === 'safe' ? (r.otpInfo ? S('otpSub') : r.kind === 'upi' ? S('upiSafeSub') : S('safeSub')) : lv === 'careful' ? S('carefulSub') : S('dangerSub');
    if (r.kind === 'upi' && lv === 'safe') sub = S('upiSafeSub');
    if (r.unread) sub = r.score < 28 ? S('unreadSub') : sub + ' ' + S('unreadPart', { l: L() === 'hi' ? r.unread.hi : r.unread.name });
    const gLabel = isLabel && r.gaugeLabel ? r.gaugeLabel : S('riskScore');
    const lvIco = ic(lv === 'danger' ? 'xcircle' : lv === 'careful' ? 'alert' : 'checkcircle');
    let html = `<div class="glass verdict" data-spot>
      ${gaugeSVG(isLabel ? r.gaugeValue : r.unread && !r.tactics.length ? null : r.score, lv, gLabel)}
      <div class="v-copy">
        <span class="v-level">${lvIco} ${esc(S(lv === 'safe' && !isLabel ? 'clear' : lv))}</span>
        <h2 class="v-title" id="vTitle"></h2>
        <p class="v-sub">${esc(sub)}</p>
        <div class="v-actions">
          <button class="btn primary" id="vSpeak"><svg><use href="#i-speak"/></svg><span>${esc(S('speak'))}</span></button>
          ${lv !== 'safe' ? `<button class="btn ghost" id="vFam"><svg><use href="#i-share"/></svg><span>${esc(S('warnFam'))}</span></button>` : ''}
          <button class="btn ghost" id="vAgain">↺ <span>${esc(S('again'))}</span></button>
        </div>
      </div></div><div class="res-grid">`;

    if (isLabel) html += r.html;
    else {
      // flags
      html += `<div class="glass pad"><div class="panel-title"><span>${esc(r.tactics.length ? S('flags') : S('noFlags'))}</span><span class="mono">${r.tactics.length}</span></div>`;
      r.tactics.forEach((t, i) => {
        const T = RK.TACTICS[t.id];
        html += `<div class="flag" style="--c:${T.color};animation-delay:${0.25 + i * 0.12}s"><div class="fi">${ic(T.icon)}</div><div><b>${esc(T[L()] || T.en)}</b><p>${esc(tl(T.why))}</p>${t.hits.length ? `<div class="said">${t.hits.map(h => `<span>“${esc(h)}”</span>`).join('')}</div>` : ''}</div></div>`;
      });
      if (!r.tactics.length) html += `<p class="hint">${r.unread ? esc(S('unreadSub')) : '✓ ' + esc(S('todoSafe')[0])}</p>`;
      html += `</div>`;
      // x-ray
      if (r.kind === 'upi') {
        const u = r.upi;
        html += `<div class="glass pad"><div class="panel-title"><span>${esc(S('upiTitle'))}</span></div>
          <p class="hint">${esc(S('upiSend'))}</p>
          <div class="upi-dir"><span class="upi-ico">${ic('wallet')}</span><span class="arrow">${ic('arrow')}</span><div><div class="upi-big">${esc(u.pn || '—')}</div><div class="mono hint" style="margin:0">${esc(u.pa)}</div></div></div>
          ${u.am ? `<div class="kv" style="margin-top:12px"><span>${esc(S('upiAmt'))}</span><b>₹${esc(u.am)}</b></div>` : ''}
          ${u.tn ? `<div class="kv" style="margin-top:10px"><span>NOTE</span><b>${esc(u.tn)}</b></div>` : ''}
          <p class="hint">📲 ${esc(S('upiNote'))}</p></div>`;
      } else {
        html += `<div class="glass pad"><div class="panel-title"><span>${esc(S('xray'))}</span></div><div class="xray-text">${markup(r.text, r.spans)}</div>`;
        if (r.urls && r.urls.length) {
          html += `<div class="panel-title spaced"><span>${esc(S('linkX'))}</span></div>`;
          r.urls.forEach(u => {
            const i = u.host.lastIndexOf(u.reg);
            const host = i >= 0 ? esc(u.host.slice(0, i)) + `<span class="reg">${esc(u.reg)}</span>` : esc(u.host);
            const lvU = u.official ? 'safe' : u.w >= 2 ? 'danger' : 'careful';
            html += `<div class="url" style="border-color:${LEVEL_COL[lvU]}55"><div class="row gap"><span class="tl-dot ${lvU}"></span><div class="url-host">${host}</div></div><ul>${u.reasons.map(x => `<li>${esc(urlReason(x))}</li>`).join('')}</ul></div>`;
          });
        }
        html += `</div>`;
      }
    }
    // todo + help
    const todo = isLabel ? (r.todo || []) : S(lv === 'danger' ? 'todoDanger' : lv === 'careful' ? 'todoCareful' : 'todoSafe');
    html += `<div class="glass pad full"><div class="res-grid" style="margin:0"><div><div class="panel-title"><span>${esc(S('todo'))}</span></div><ul class="todo">${todo.map(x => `<li>${esc(x)}</li>`).join('')}</ul></div>`;
    if (!isLabel && lv !== 'safe') html += `<div><div class="panel-title"><span>${esc(S('helpL'))}</span></div><div class="help">${RK.HELP[L()].map(([i, b, s]) => `<a href="${b === '1930' ? 'tel:1930' : 'https://' + b}" target="_blank" rel="noopener"><span class="help-ico">${ic(i)}</span><div><b>${b}</b><small>${esc(s)}</small></div></a>`).join('')}</div></div>`;
    html += `</div></div></div>`;

    const root = $('#result'); root.innerHTML = html;
    $('#vTitle').textContent = title;
    animateGauge(root);
    $('#vSpeak').onclick = () => { if (LL.voice.speaking) LL.stopSpeak(); else speak(speechFor(r)); };
    $('#vAgain').onclick = () => go(r.kind === 'call' ? 'call' : r.kind === 'message' ? 'check' : 'scan');
    if ($('#vFam')) $('#vFam').onclick = () => warnFamily(r);
    if (!silent) {
      const [x, y] = FX.centerOf(root.querySelector('.gauge'));
      setTimeout(() => {
        FX.sfx(lv); void x; void y;
      }, 350);
      if (set.speak) setTimeout(() => speak(speechFor(r)), 900);
    }
  }
  function urlReason(x) {
    const m = { official: 'urlOfficial', gov: 'urlGov', ip: 'urlIp', puny: 'urlPuny', short: 'urlShort', tld: 'urlTld', brand: 'urlBrand', typo: 'urlTypo', lure: 'urlLure', hyphen: 'urlHyphen', deep: 'urlDeep', at: 'urlAt', apk: 'urlApk', http: 'urlHttp', unknown: 'urlUnknown' }[x.k];
    return S(m, { v: x.v || '' });
  }
  function speechFor(r) {
    if (r.kind === 'label') return r.speech;
    const hi = L() === 'hi';
    const lvw = S(r.level === 'safe' ? 'clear' : r.level);
    if (r.unread && !r.tactics.length) return resultTitle(r) + '. ' + S('unreadSub');
    if (r.level === 'safe') return lvw + '. ' + (r.otpInfo ? S('otpSub') : r.kind === 'upi' ? S('upiSafeSub') : S('safeSub'));
    if (r.top === 'wording') return lvw + '. ' + tl(RK.TACTICS.wording.why);
    const head = tl(RK.TACTICS[r.top].head);
    const names = r.tactics.slice(0, 3).map(t => tacName(t.id)).join(', ');
    return hi ? `${lvw}! यह ${head} लगता है। संकेत: ${names}। ${S('todoDanger')[0]} ${r.level === 'danger' ? 'पैसे कट गए हों तो 1930 पर कॉल करें।' : ''}`
      : `${lvw}! This looks like a ${head}. Red flags: ${names}. ${r.level === 'danger' ? S('todoDanger')[0] + ' If money was taken, call 1930.' : S('carefulSub')}`;
  }
  function warnFamily(r) {
    const k = r.kind === 'call' ? S('kCall') : r.kind === 'upi' || r.qr ? S('kQR') : r.kind === 'label' ? S('kLabel') : S('kMsg');
    const h = resultTitle(r);
    const f = r.tactics ? r.tactics.slice(0, 3).map(t => tacName(t.id)).join(', ') : '';
    const msg = S('fam', { k, h, s: r.kind === 'label' ? r.gaugeValue : r.score, f: f || h });
    const phone = (set.gPhone || '').replace(/\D/g, '');
    if (!phone) toast(S('setGuardian'), 3500);
    window.open('https://wa.me/' + phone + '?text=' + encodeURIComponent(msg), '_blank', 'noopener');
  }
  $('#resBack').onclick = () => history.length > 1 ? go(lastRes && lastRes.kind === 'call' ? 'call' : lastRes && lastRes.kind === 'message' ? 'check' : 'scan') : go('home');

  /* ================= CHECK ================= */
  const msgIn = $('#msgIn');
  let liveT;
  msgIn.addEventListener('input', () => {
    clearTimeout(liveT);
    liveT = setTimeout(() => {
      const v = msgIn.value.trim();
      const r = v ? RK.analyzeText(v) : { score: 0, level: 'safe' };
      $('#lmFill').style.width = Math.max(2, r.score) + '%';
      $('#lmFill').style.backgroundSize = (180 * 100 / Math.max(2, r.score)) + 'px 100%';
      FX.count($('#lmVal'), r.score, 400);
      FX.setMood(!v ? 'calm' : r.level === 'safe' ? 'calm' : r.level);
    }, 180);
  });
  $('#checkBtn').onclick = () => {
    const v = msgIn.value.trim();
    if (!v) { msgIn.focus(); FX.shake($('.composer'), 0.5); return; }
    FX.sfx('scan');
    showResult(RK.analyzeText(v, 'message'));
  };
  $('#pasteBtn').onclick = async () => {
    try { msgIn.value = await navigator.clipboard.readText(); msgIn.dispatchEvent(new Event('input')); } catch (e) { msgIn.focus(); }
  };

  function buildDemos() {
    // message samples
    $('#msgSamples').innerHTML = Object.entries(RK.MESSAGES).map(([k, m]) => `<button class="chip" data-msg="${k}"><span class="dot ${m.safe ? 'ok' : ''}"></span>${esc(tl(m.tag))}</button>`).join('');
    $$('#msgSamples [data-msg]').forEach(b => b.onclick = () => typeInto(RK.MESSAGES[b.dataset.msg].text));
    // demo calls
    $('#demoCalls').innerHTML = Object.entries(RK.CALLS).map(([k, c]) => `<button class="chip" data-call="${k}"><span class="dot ${c.safe ? 'ok' : ''}"></span>${esc(tl(c.title))}</button>`).join('');
    $$('#demoCalls [data-call]').forEach(b => b.onclick = () => playCall(b.dataset.call));
    // scan demos
    const D = [
      ['sms', '💬', { en: 'Scam SMS screenshot', hi: 'ठगी SMS स्क्रीनशॉट' }, { en: 'Fake KYC link', hi: 'नकली KYC लिंक' }],
      ['qrBad', '📲', { en: "'Refund' UPI QR", hi: "'रिफ़ंड' UPI QR" }, { en: 'Payment trap', hi: 'भुगतान जाल' }],
      ['qrOk', '🏪', { en: 'Shop UPI QR', hi: 'दुकान UPI QR' }, { en: 'Normal payment', hi: 'सामान्य भुगतान' }],
      ['medExp', '💊', { en: 'Medicine strip', hi: 'दवा की पट्टी' }, { en: 'Check expiry', hi: 'एक्सपायरी जाँच' }],
      ['biscuit', '🍪', { en: "'Multigrain' biscuits", hi: "'मल्टीग्रेन' बिस्कुट" }, { en: 'Food label', hi: 'खाने का लेबल' }],
      ['makhana', '🌰', { en: 'Roasted makhana', hi: 'भुना मखाना' }, { en: 'Healthy snack', hi: 'सेहतमंद नाश्ता' }]
    ];
    $('#scanDemos').innerHTML = D.map(([k, e, a, b]) => `<button class="demo" data-scan="${k}"><span class="e">${ic(e)}</span><b>${esc(tl(a))}</b><small>${esc(tl(b))}</small></button>`).join('');
    $$('#scanDemos [data-scan]').forEach(b => b.onclick = () => runScan(makeDemo(b.dataset.scan)));
  }
  async function typeInto(text) {
    msgIn.value = ''; msgIn.focus();
    const step = Math.max(1, Math.round(text.length / 60));
    for (let i = 0; i < text.length; i += step) { msgIn.value = text.slice(0, i + step); if (i % 6 === 0) FX.sfx('type'); if (i % (step * 4) === 0) msgIn.dispatchEvent(new Event('input')); await sleep(12); }
    msgIn.value = text; msgIn.dispatchEvent(new Event('input'));
  }

  /* ================= CALL SHIELD ================= */
  const call = { active: false, mode: null, text: '', score: 0, shown: 0, tactics: new Set(), series: [], alarmed: false, t0: 0, rec: null, stream: null, analyser: null, level: 0, talking: false, token: 0, lastRes: null };
  const orb = $('#orb'), ox = orb.getContext('2d'), spark = $('#spark'), sx = spark.getContext('2d');
  let orbRaf = null;
  function orbLoop() {
    if (orbRaf) return;
    const data = new Uint8Array(256);
    const tick = t => {
      if (cur !== 'call') { orbRaf = null; return; }
      orbRaf = requestAnimationFrame(tick);
      const D = Math.min(2, devicePixelRatio || 1), w = orb.clientWidth, h = orb.clientHeight;
      if (orb.width !== w * D) { orb.width = w * D; orb.height = h * D; }
      ox.setTransform(D, 0, 0, D, 0, 0); ox.clearRect(0, 0, w, h);
      let lvl = 0;
      if (call.analyser) { call.analyser.getByteTimeDomainData(data); let s = 0; for (const v of data) s += Math.abs(v - 128); lvl = Math.min(1, s / data.length / 25); }
      else if (call.extLevel) lvl = call.extLevel;
      else if (call.talking) lvl = 0.35 + 0.35 * Math.abs(Math.sin(t / 90)) * Math.random();
      call.level += (lvl - call.level) * 0.2;
      call.shown += (call.score - call.shown) * 0.08;
      const risk = call.shown / 100;
      const col = risk >= 0.6 ? [214, 51, 29] : risk >= 0.28 ? [21, 23, 28] : (FX.light ? [21, 23, 28] : [243, 244, 239]);
      const c = `rgb(${col})`, cx0 = w / 2, cy0 = h / 2, R = w * 0.3;
      // clean risk ring: grey track + coloured progress, and a calm voice-level waveform inside
      const RR = w * 0.42, track = FX.light ? 'rgba(16,24,40,.08)' : 'rgba(255,255,255,.10)';
      ox.lineCap = 'round'; ox.lineWidth = 20;
      ox.strokeStyle = track; ox.beginPath(); ox.arc(cx0, cy0, RR, Math.PI * 0.75, Math.PI * 2.25); ox.stroke();
      if (risk > 0.005) { ox.strokeStyle = c; ox.beginPath(); ox.arc(cx0, cy0, RR, Math.PI * 0.75, Math.PI * 0.75 + Math.PI * 1.5 * Math.min(1, risk)); ox.stroke(); }
      const bars = 9, bw = 5, gap = 5, total = bars * bw + (bars - 1) * gap, time = t / 1000;
      ox.fillStyle = `rgba(${col},.85)`;
      for (let i = 0; i < bars; i++) {
        const k = 1 - Math.abs(i - (bars - 1) / 2) / ((bars - 1) / 2);
        const hgt = 4 + (call.level * 30 + (call.active ? 3 : 0)) * (0.35 + 0.65 * k) * (0.6 + 0.4 * Math.abs(Math.sin(time * 6 + i * 1.3)));
        const x = cx0 - total / 2 + i * (bw + gap), y = cy0 + R * 0.62 - hgt / 2;
        ox.beginPath(); ox.roundRect ? ox.roundRect(x, y, bw, hgt, 2.5) : ox.rect(x, y, bw, hgt); ox.fill();
      }
      $('#callScore').textContent = Math.round(call.shown);
      if (call.active) $('#callTimer').textContent = new Date(Date.now() - call.t0).toISOString().slice(14, 19);
    };
    orbRaf = requestAnimationFrame(tick);
  }
  function drawSpark() {
    const D = Math.min(2, devicePixelRatio || 1), w = spark.clientWidth, h = spark.clientHeight;
    spark.width = w * D; spark.height = h * D; sx.setTransform(D, 0, 0, D, 0, 0); sx.clearRect(0, 0, w, h);
    const s = call.series; if (s.length < 1) return;
    const pts = [0, ...s], step = w / Math.max(6, pts.length - 1);
    const y = v => h - 4 - (v / 100) * (h - 8);
    const grad = sx.createLinearGradient(0, h, 0, 0); grad.addColorStop(0, '#2dffb3'); grad.addColorStop(0.45, '#ffc53d'); grad.addColorStop(0.8, '#ff2e63');
    sx.beginPath(); pts.forEach((v, i) => i ? sx.lineTo(i * step, y(v)) : sx.moveTo(0, y(v)));
    sx.strokeStyle = grad; sx.lineWidth = 2.5; sx.shadowColor = '#ff2e63'; sx.shadowBlur = 8; sx.stroke(); sx.shadowBlur = 0;
    sx.lineTo((pts.length - 1) * step, h); sx.lineTo(0, h); sx.closePath();
    const f = sx.createLinearGradient(0, 0, 0, h); f.addColorStop(0, 'rgba(255,46,99,.25)'); f.addColorStop(1, 'rgba(255,46,99,0)'); sx.fillStyle = f; sx.fill();
    sx.setLineDash([3, 5]); sx.strokeStyle = 'rgba(255,46,99,.5)'; sx.lineWidth = 1; sx.beginPath(); sx.moveTo(0, y(80)); sx.lineTo(w, y(80)); sx.stroke(); sx.setLineDash([]);
  }
  function resetCall(name, num) {
    call.token++;
    stopListening();
    Object.assign(call, { active: true, text: '', score: 0, tactics: new Set(), series: [], alarmed: false, t0: Date.now(), talking: false, lastRes: null });
    $('#transcript').innerHTML = '';
    $('#callChips').innerHTML = '';
    $('#callerName').textContent = name; $('#callerNum').textContent = num;
    setCallState(S('listening'), 'calm');
    FX.setMood('calm'); drawSpark();
  }
  function setCallState(txt) { $('#callState').textContent = txt; }
  function addBubble(who, html, interim) {
    const tr = $('#transcript'); const empty = tr.querySelector('.empty'); if (empty) empty.remove();
    const b = document.createElement('div'); b.className = 'bub ' + who + (interim ? ' interim' : '');
    b.innerHTML = `<small>${who === 'u' ? S('you') : S('caller')}</small><span class="bt">${html}</span>`;
    tr.appendChild(b); tr.scrollTop = tr.scrollHeight; return b;
  }
  function evaluateCall(lineText, bubble) {
    const r = RK.analyzeText(call.text, 'call'); call.lastRes = r;
    if (bubble && lineText != null) { const lr = RK.analyzeText(lineText); bubble.querySelector('.bt').innerHTML = markup(lineText, lr.spans); }
    call.score = r.score; call.series.push(r.score); drawSpark();
    r.tactics.forEach(t => {
      if (call.tactics.has(t.id)) return;
      call.tactics.add(t.id);
      const T = RK.TACTICS[t.id];
      const ch = document.createElement('span'); ch.className = 'tchip'; ch.style.setProperty('--c', T.color);
      ch.innerHTML = ic(T.icon) + '<span>' + esc(T[L()] || T.en) + '</span>'; $('#callChips').appendChild(ch);
      FX.sfx('flag');
    });
    const lv = r.score >= 60 ? 'danger' : r.score >= 28 ? 'careful' : 'calm';
    FX.setMood(lv);
    setCallState(r.score >= 80 ? S('hangup') : r.score >= 28 ? S('watch') : S('calm'));
    if (r.score >= 80 && !call.alarmed) { call.alarmed = true; triggerAlarm(r); return true; }
    return false;
  }
  function typeText(el, text, cps) {
    return new Promise(res => {
      let i = 0; const tk = call.token;
      const iv = setInterval(() => {
        if (tk !== call.token) { clearInterval(iv); return res(); }
        i += 2; el.textContent = text.slice(0, i); if (i % 6 === 0) FX.sfx('type');
        $('#transcript').scrollTop = 1e6;
        if (i >= text.length) { clearInterval(iv); res(); }
      }, 1000 / cps * 2);
    });
  }
  function ttsLine(text, who, lang) {
    return new Promise(res => {
      if (NATIVE) {
        if (FX.muted) return res();
        NATIVE.speak(text, lang, 1.05, who === 'c' ? 0.75 : 1.25, true);
        return setTimeout(res, 1200 + text.length * 62);
      }
      const synth = window.speechSynthesis;
      if (FX.muted || !synth) return res();
      const u = new SpeechSynthesisUtterance(text); u.lang = lang; u.rate = 1.08; u.pitch = who === 'c' ? 0.75 : 1.25;
      const vs = synth.getVoices().filter(v => v.lang.replace('_', '-').toLowerCase().startsWith(lang.slice(0, 2)));
      if (vs.length) u.voice = vs[who === 'c' ? 0 : Math.min(1, vs.length - 1)];
      u.onend = u.onerror = () => res(); synth.speak(u);
      setTimeout(res, 2500 + text.length * 95);
    });
  }
  async function playCall(key) {
    const c = RK.CALLS[key]; if (!c) return;
    if (cur !== 'call') go('call');
    FX.audioCtx(); window.speechSynthesis && speechSynthesis.cancel();
    resetCall(tl(c.title), tl(c.caller)); call.mode = 'demo';
    const tk = call.token;
    $('#recDot').classList.add('on');
    const lang = /[ऀ-ॿ]/.test(c.lines[0][1]) ? 'hi-IN' : 'en-IN';
    await sleep(500);
    for (const [who, text] of c.lines) {
      if (tk !== call.token) return;
      const b = addBubble(who, ''); const span = b.querySelector('.bt');
      call.talking = who === 'c';
      await Promise.all([typeText(span, text, 38), ttsLine(text, who, lang)]);
      call.talking = false;
      if (tk !== call.token) return;
      call.text += ' ' + text;
      if (evaluateCall(text, b)) return;
      await sleep(350);
    }
    if (tk !== call.token) return;
    endCall(true);
  }
  function endCall(natural) {
    call.token++; call.active = false; call.talking = false;
    stopListening();
    $('#recDot').classList.remove('on');
    window.speechSynthesis && speechSynthesis.cancel();
    const r = call.lastRes;
    if (natural && r) {
      if (r.level === 'safe') { setCallState(S('callEnded') + ' · ' + S('safeHead')); FX.setMood('safe'); FX.sfx('safe'); const [x, y] = FX.centerOf(orb); FX.shock(x, y, '#2dffb3'); FX.burst(x, y, ['#2dffb3', '#22e4ff', '#fff'], 80); }
      addLog({ k: 'call', level: r.level, score: r.score, title: $('#callerName').textContent, money: 0 }); RK.Heard?.add(call.text, 'call', r.level === 'danger');
    } else setCallState(S('callEnded'));
  }
  $('#stopCall').onclick = () => endCall(false);

  // live microphone
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  const ANDROID = window.RakshakNative && typeof window.RakshakNative.startListening === 'function' ? window.RakshakNative : null;
  const DESKTOP = window.RakshakDesktop || null;
  let interimB = null;
  // one handler for every engine: text arrives as interim (still speaking) or final (sentence done)
  function onHeard(t, isFinal) {
    t = (t || '').trim(); if (!t || !call.active || call.mode !== 'live') return;
    if (isFinal) {
      if (interimB) { interimB.remove(); interimB = null; }
      const b = addBubble('c', esc(t)); call.text += ' ' + t; evaluateCall(t, b);
    } else {
      if (!interimB) interimB = addBubble('c', '', true);
      interimB.querySelector('.bt').textContent = t;
      const peek = RK.analyzeText(call.text + ' ' + t, 'call'); call.score = Math.max(call.score, peek.score);
    }
  }
  window.RKNativeSR = {
    onResult: (t, f) => onHeard(t, !!f),
    onLevel: v => { call.extLevel = Math.max(0, Math.min(1, (v + 2) / 12)); },
    onError: m => { if (m === 'permission') { toast(S('micDenied'), 4000); endCall(false); } }
  };
  if (DESKTOP && DESKTOP.onResult) DESKTOP.onResult((t, f) => onHeard(t, f));
  $('#micBtn').onclick = async () => {
    if (call.mode === 'live' && call.active) { endCall(true); return; }
    const lang = $('#recLang').value;
    if (!ANDROID && !DESKTOP && !SR) { toast(S('noSR'), 4000); return; }
    if (DESKTOP && lang === 'hi-IN') {
      toast(L() === 'hi' ? 'हिंदी में लाइव सुनने के लिए Chrome खुल रहा है…' : 'Opening Chrome for live Hindi listening…', 4000);
      DESKTOP.openExternal(document.querySelector('meta[name="rk-public"]').content + '#call'); return;
    }
    // prefer the browser's own on-device listening; otherwise say where the sound goes, once
    let local = false;
    if (!ANDROID && !DESKTOP && SR.available) try { const o = { langs: [lang], processLocally: true }, a = await SR.available(o); local = a === 'available'; if (a === 'downloadable' && SR.install) SR.install(o).catch(() => { }); } catch (e) { }
    if (!local && !DESKTOP && !set.micOk) {
      if (!confirm(L() === 'hi' ? 'कॉल सुनने के लिए आपका फ़ोन आवाज़ को अपनी बोली सेवा को भेज सकता है (Chrome और Android में Google)। किनशील्ड इसे नहीं रखता। आगे बढ़ें?' : 'To hear the call, your phone may send the sound to its speech service (Google, on Chrome and Android). KinShield doesn’t keep it. Go on?')) return;
      set.micOk = true; saveSet();
    }
    resetCall(L() === 'hi' ? 'लाइव कॉल' : 'Live call', lang === 'hi-IN' ? 'हिंदी' : 'English');
    call.mode = 'live'; call.extLevel = 0; interimB = null;
    if (!ANDROID) { // Android's recogniser needs the mic to itself; elsewhere also draw the live waveform
      try {
        call.stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        const a = FX.audioCtx(); if (a) { const src = a.createMediaStreamSource(call.stream); call.analyser = a.createAnalyser(); call.analyser.fftSize = 512; src.connect(call.analyser); }
      } catch (e) { if (!DESKTOP) { toast(S('micDenied'), 4000); call.active = false; return; } }
    }
    if (ANDROID) { ANDROID.startListening(lang); call.rec = { stop: () => ANDROID.stopListening() }; }
    else if (DESKTOP) {
      const ok = await DESKTOP.startListening(lang);
      if (!ok) { toast(L() === 'hi' ? 'इस कंप्यूटर पर वाक् पहचान नहीं मिली' : 'Speech recognition is not available on this PC', 4000); endCall(false); return; }
      call.rec = { stop: () => DESKTOP.stopListening() };
    } else {
      const rec = new SR(); call.rec = rec; if (local) rec.processLocally = true;
      rec.lang = lang; rec.continuous = true; rec.interimResults = true;
      rec.onresult = ev => {
        let interim = '';
        for (let i = ev.resultIndex; i < ev.results.length; i++) {
          const t = ev.results[i][0].transcript.trim(); if (!t) continue;
          if (ev.results[i].isFinal) onHeard(t, true); else interim += t + ' ';
        }
        if (interim) onHeard(interim, false);
      };
      rec.onerror = e => { if (e.error === 'not-allowed') toast(S('micDenied'), 4000); };
      rec.onend = () => { if (call.active && call.mode === 'live' && call.rec === rec) try { rec.start(); } catch (e) { } };
      rec.start();
    }
    $('#recDot').classList.add('on');
    $('#micBtn span').textContent = L() === 'hi' ? 'सुनना बंद करें' : 'Stop listening';
  };
  function stopListening() {
    if (call.rec) { const r = call.rec; call.rec = null; try { r.stop(); } catch (e) { } }
    if (call.stream) { call.stream.getTracks().forEach(t => t.stop()); call.stream = null; }
    call.analyser = null; call.extLevel = 0;
    const s = $('#micBtn span'); if (s) s.textContent = L() === 'hi' ? (RK.HI.listen) : 'Listen live';
  }

  /* ================= ALARM ================= */
  function triggerAlarm(r) {
    call.talking = false; window.speechSynthesis && speechSynthesis.cancel();
    const a = $('#alarm');
    const title = L() === 'hi' ? 'ठगी पकड़ी गई' : 'SCAM DETECTED';
    $('#alarmTitle').textContent = title; $('#alarmTitle').dataset.text = title;
    $('#alarmSub').textContent = L() === 'hi' ? 'अभी फ़ोन काटें' : 'HANG UP NOW';
    $('#alarmHead').textContent = tl(RK.TACTICS[r.top].head) + ' · ' + r.score + '/100';
    $('#alarmWhy').innerHTML = r.tactics.slice(0, 5).map(t => `<li>${ic(RK.TACTICS[t.id].icon)} ${esc(tacName(t.id))}</li>`).join('');
    a.hidden = false;
    FX.setMood('danger'); FX.sfx('danger');
    navigator.vibrate && navigator.vibrate([300, 120, 300, 120, 600]);
    setTimeout(() => speak(L() === 'hi' ? `ख़तरा! यह ${tl(RK.TACTICS[r.top].head)} है। अभी फ़ोन काटें। कोई पैसा न भेजें, कोई कोड न बताएँ।` : `Danger! This is a ${tl(RK.TACTICS[r.top].head)}. Hang up now. Do not send any money or share any code.`), 1300);
    call.alarmRes = r;
  }
  function closeAlarm() { $('#alarm').hidden = true; }
  $('#alarmHang').onclick = () => { closeAlarm(); endCall(false); setCallState(L() === 'hi' ? 'शाबाश! आप बच गए।' : 'Well done. You stayed safe.'); FX.setMood('safe'); FX.sfx('safe'); addLog({ k: 'call', level: 'danger', score: call.alarmRes.score, title: $('#callerName').textContent, money: moneyIn(call.text) }); RK.Heard?.add(call.text, 'call', true); const [x, y] = FX.centerOf(orb); FX.burst(x, y, ['#2dffb3', '#22e4ff', '#fff'], 100); };
  $('#alarmFamily').onclick = () => warnFamily(call.alarmRes);
  $('#alarmDetails').onclick = () => { closeAlarm(); endCall(false); showResult(call.alarmRes, { silent: true }); };

  /* ================= SCAN ================= */
  const video = $('#cam'), still = $('#still'), vp = $('#vp');
  let stream = null, qrLoop = null, busy = false;
  async function startCam() {
    try {
      stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1080 } }, audio: false });
      video.srcObject = stream; await video.play();
      vp.classList.remove('still'); $('#vpEmpty').hidden = true; $('#snapBtn').disabled = false;
      liveStart();
    } catch (e) { toast(S('camErr'), 3500); }
  }
  /* ---- LIVE camera: reads whatever is in front of the lens, continuously ---- */
  const hud = $('#liveHud'); let camT = null, liveRes = null, liveGen = 0;
  const hi = () => L() === 'hi';
  function liveStart() {
    const g = ++liveGen; liveRes = null;
    hud.hidden = false; hud.className = 'live-hud'; hud.innerHTML = `<div class="lh-top"><span class="lh-dot"></span>${hi() ? 'लाइव' : 'LIVE'}</div><b class="lh-title">${hi() ? 'कैमरा किसी मैसेज, QR या लेबल की ओर करें' : 'Point at a message, QR code or label'}</b>`;
    const tick = async () => {
      if (g !== liveGen || !stream) return;
      if (!busy && cur === 'scan' && video.readyState >= 2) {
        try {
          const snap = LL.snapshot(video, 1280);
          const code = await findQR(snap);
          if (g !== liveGen) return;
          if (code && !busy) { const c = LL.snapshot(video); c._qr = code; runScan(c); return; }
          const { text, conf } = await LL.ocr.read(snap, '11');
          if (g !== liveGen || busy) return;
          liveUpdate(conf >= LL.ocr.CLEAR ? text : '');
        } catch (e) { if (LL.ocr.status === 'error') hud.querySelector('.lh-title').textContent = hi() ? 'पढ़ने वाला टूल नहीं मिला। एक बार इंटरनेट चालू करें।' : 'The reading tool is missing. Turn the internet on once.'; }
      }
      if (g === liveGen && stream) camT = setTimeout(tick, 350);
    };
    tick();
  }
  function liveUpdate(text) {
    const clean = text.replace(/\s+/g, ' ').trim();
    if (clean.length < 18) { hud.className = 'live-hud'; hud.querySelector('.lh-title').textContent = hi() ? 'पढ़ रहे हैं… कैमरा पास और स्थिर रखें' : 'Reading… hold steady and closer'; return; }
    const sr = RK.analyzeText(text, 'message'), lr = LL.analyze(text, 'auto');
    const labelish = lr && lr.useful && ((lr.meds && lr.meds.length) || lr.expiry || (lr.food && lr.food.score != null));
    const r = (sr.score >= 28 && !sr.learned) || !labelish ? sr : labelResult(lr);
    liveRes = r;
    const lv = r.level, score = r.kind === 'label' ? r.gaugeValue : r.score;
    const title = r.kind === 'label' ? r.title : r.level === 'safe' ? (hi() ? 'ठगी के संकेत नहीं' : 'No scam signs') : resultTitle(r);
    const chips = (r.tactics || []).slice(0, 3).map(t => `<span>${ic(RK.TACTICS[t.id].icon)} ${esc(tacName(t.id))}</span>`).join('');
    const prev = hud.dataset.lv; hud.dataset.lv = lv;
    hud.className = 'live-hud ' + lv;
    hud.innerHTML = `<div class="lh-top"><span class="lh-dot"></span>${hi() ? 'लाइव' : 'LIVE'} · <b>${esc(S(lv === 'safe' && r.kind !== 'label' ? 'clear' : lv))}</b><em class="mono">${score}</em></div><b class="lh-title">${esc(title)}</b>${chips ? `<div class="lh-chips">${chips}</div>` : ''}<button class="btn sm light" id="lhOpen">${hi() ? 'पूरी रिपोर्ट' : 'Full report'} →</button>`;
    $('#lhOpen').onclick = () => { if (liveRes) { stopCam(); showResult(liveRes); } };
    FX.setMood(lv === 'safe' ? 'calm' : lv);
    if (prev !== lv) { FX.sfx(lv === 'danger' ? 'flag' : 'tick'); if (lv === 'danger') { navigator.vibrate && navigator.vibrate(200); } }
  }
  function stopCam() {
    liveGen++; clearTimeout(camT); hud.hidden = true; delete hud.dataset.lv;
    if (stream) { stream.getTracks().forEach(t => t.stop()); stream = null; }
    $('#vpEmpty').hidden = false; $('#snapBtn').disabled = true;
  }
  $('#camBtn').onclick = startCam;
  $('#snapBtn').onclick = () => { if (stream) runScan(LL.snapshot(video)); };
  const readPhoto = f => { const img = new Image(), end = () => { if (typeof f !== 'string') URL.revokeObjectURL(img.src); }; img.onload = () => { runScan(LL.snapshot(img)); end(); }; img.onerror = () => { end(); finishScan(noRead()); }; img.src = typeof f === 'string' ? f : URL.createObjectURL(f); };
  const onFile = e => { const f = e.target.files[0]; if (!f) return; readPhoto(f); e.target.value = ''; };
  // In the Android app: a UPI link someone tapped, or something shared to us. Android hands it over once
  function takeNative() {
    let j = null; try { j = JSON.parse(window.RakshakNative.take()); } catch (e) { }
    if (!j || !j.data) return false;
    const run = () => {
      const fam = j.kind === 'text' && RK.Mandate && RK.Mandate.extract(j.data); // a relative's signed link, shared from WhatsApp
      if (fam) RK.Mandate.onIncoming(fam);
      else if (j.kind === 'text' && RK.takeBulletin && RK.takeBulletin(j.data)) return;
      else if (j.kind === 'photo') { go('scan'); readPhoto(j.data); }
      else if (j.kind === 'pay') { const r = RK.analyzeQR(j.data); if (r.level === 'danger' || r.kind !== 'upi') showResult(r); else RKFamily.startPay({ ...r.upi, raw: j.data }, r.level, true); }
      else { go('check'); msgIn.value = j.data; showResult(RK.analyzeText(j.data, 'message')); }
    };
    if (document.readyState === 'complete') setTimeout(run, 0); else addEventListener('load', () => setTimeout(run, 0));
    return true;
  }
  window.RKNative = { arrived: takeNative, noUpi: () => toast(L() === 'hi' ? 'इस फ़ोन पर कोई UPI ऐप नहीं मिला।' : 'No UPI app found on this phone.', 5000) };
  // something sent here with the phone's Share button: read it once, delete it, check it
  async function takeShared() {
    history.replaceState(null, '', location.pathname + '#check');
    let text = '', photo = null;
    try { const box = await caches.open('kinshield-shared'), a = await box.match('shared-text'), b = await box.match('shared-photo'); text = a ? await a.text() : ''; photo = b ? await b.blob() : null; await caches.delete('kinshield-shared'); } catch (e) { }
    if (photo) { go('scan'); readPhoto(photo); }
    else if (text && RK.takeBulletin && RK.takeBulletin(text)) return;
    else if (text) { msgIn.value = text; showResult(RK.analyzeText(text, 'message')); }
    else { go('check'); toast(L() === 'hi' ? 'शेयर किया हुआ कुछ नहीं मिला। यहाँ पेस्ट करें।' : 'Nothing arrived. Please paste it here.', 4000); }
  }
  $('#fileIn').onchange = onFile; $('#fileIn2').onchange = onFile;

  const loadJsQR = () => LL.script('vendor/jsqr.min.js').then(() => window.jsQR);
  async function findQR(canvas) {
    if (canvas._qr) return canvas._qr;
    try { if ('BarcodeDetector' in window) { const r = await new BarcodeDetector({ formats: ['qr_code'] }).detect(canvas); if (r.length) return r[0].rawValue; return null; } } catch (e) { }
    try { const J = await loadJsQR(); const x = canvas.getContext('2d'); const d = x.getImageData(0, 0, canvas.width, canvas.height); const r = J(d.data, d.width, d.height, { inversionAttempts: 'attemptBoth' }); return r ? r.data : null; } catch (e) { return null; }
  }

  function pipeStep(k, p) {
    $$('.pipe-step').forEach(s => { const i = +s.dataset.k; s.classList.toggle('done', i < k); s.classList.toggle('on', i === k); });
    $('#pipeBar').style.width = (p * 100) + '%';
  }
  async function runScan(canvas) {
    if (busy) return; busy = true;
    if (cur !== 'scan') go('scan');
    still.width = canvas.width; still.height = canvas.height; still.getContext('2d').drawImage(canvas, 0, 0);
    vp.classList.add('still', 'busy'); $('#vpEmpty').hidden = true; $('#pipe').hidden = false;
    FX.sfx('scan');
    try {
      pipeStep(0, 0.1); await sleep(450);
      pipeStep(1, 0.3);
      const qr = await findQR(canvas);
      if (qr) { $('#hudMode').textContent = 'QR'; pipeStep(2, 0.7); await sleep(350); pipeStep(3, 0.9); await sleep(350); if (RK.takeBulletin && RK.Bulletin.find(qr)) { pipeStep(4, 1); RK.takeBulletin(qr); return; } finishScan(RK.analyzeQR(qr)); return; }
      let text = '', lr = null;
      if (canvas._lines) { await sleep(500); text = canvas._lines.join('\n'); lr = LL.analyze(text, 'auto'); }
      else {
        if (!LL.ocr.worker) toast(S('ocrLoading'), 6000);
        try { lr = await LL.readLabel(canvas, { progress: p => pipeStep(1, 0.3 + p * 0.35) }); text = lr.text || ''; }
        catch (e) { finishScan(noRead(L() === 'hi' ? 'फ़ोटो पढ़ने वाला टूल अभी इस फ़ोन पर नहीं है' : 'The photo reader isn’t on this phone yet', L() === 'hi' ? 'एक बार इंटरनेट चालू करके दोबारा करें। उसके बाद यह बिना इंटरनेट भी चलेगा। या मैसेज को यहाँ लिखकर जाँचें।' : 'Turn the internet on once and try again. After that it works without internet. Or type the message in instead.')); return; }
      }
      pipeStep(2, 0.75); await sleep(350);
      const sr = RK.analyzeText(text, 'message');
      pipeStep(3, 0.9); await sleep(350);
      const labelish = lr && lr.useful && ((lr.meds && lr.meds.length) || lr.expiry || (lr.food && lr.food.score != null));
      $('#hudMode').textContent = labelish && (sr.score < 28 || sr.learned) ? (lr.mode === 'medicine' ? 'MEDICINE' : 'FOOD') : 'TEXT';
      const clear = canvas._lines || (lr && lr.conf >= LL.ocr.CLEAR); // letters guessed out of grain must never become "nothing found"
      const named = RK.Origin.ids(text).length > 0;
      if (sr.score >= 28 && !named) RK.Heard?.unread(); // a scam photo whose UPI ID was too smudged to read
      if (!clear && sr.score < 28) finishScan(noRead());
      else if ((sr.score >= 28 && !(sr.learned && labelish)) || (!labelish && (named || text.trim().length > 25))) finishScan(sr);
      else if (labelish) finishScan(labelResult(lr));
      else finishScan(noRead());
    } finally {
      busy = false; vp.classList.remove('busy'); $('#pipe').hidden = true;
      if (stream) vp.classList.remove('still');
    }
  }
  function finishScan(r) { pipeStep(4, 1); showResult(r); }
  function noRead(title = S('noRead'), sub = S('noReadSub')) { RK.Heard?.unread(); return { kind: 'label', level: 'careful', gaugeValue: null, gaugeLabel: '', title, sub, html: '', todo: [sub], speech: title + '. ' + sub, text: '', tactics: [] }; }

  /* label (medicine / food) → unified result */
  function labelResult(r) {
    const hi = L() === 'hi', out = { kind: 'label', text: r.text, tactics: [] };
    const kv = (k, v) => `<div class="kv"><span>${esc(k)}</span><b>${esc(v)}</b></div>`;
    if (r.mode === 'medicine' || (r.meds && r.meds.length && !(r.food && r.food.score != null))) {
      const m = r.meds && r.meds[0] ? r.meds[0].med : null;
      const st = r.status;
      out.level = st === 'expired' ? 'danger' : st === 'soon' ? 'careful' : st === 'ok' ? 'safe' : 'careful';
      out.gaugeValue = st === 'expired' ? 96 : st === 'soon' ? 55 : st === 'ok' ? 6 : 40;
      out.gaugeLabel = S('riskScore');
      const name = m ? (hi ? m.hiName : m.name) : (hi ? 'दवा' : 'Medicine');
      out.title = name + ' · ' + S(st === 'expired' ? 'medExpired' : st === 'soon' ? 'medSoon' : st === 'ok' ? 'medOk' : 'medUnknown');
      const span = r.daysLeft != null ? LL.fmtSpan(r.daysLeft) : '';
      out.sub = st === 'expired' ? (hi ? `यह दवा ${span} पहले एक्सपायर हो चुकी है। इसे न खाएँ।` : `This medicine expired ${span} ago. Do not take it.`)
        : st === 'soon' ? (hi ? `सिर्फ़ ${span} बचे हैं। जल्दी इस्तेमाल करें या बदलें।` : `Only ${span} left. Use it soon or replace it.`)
        : st === 'ok' ? (hi ? `एक्सपायरी में ${span} बाक़ी हैं।` : `${span} left before expiry.`) : S('noReadSub');
      let h = `<div class="glass pad"><div class="panel-title"><span>${hi ? 'दवा की जानकारी' : 'Medicine details'}</span></div><div class="tiles">`;
      if (r.expiry) h += kv(S('expiry'), LL.fmtDate(r.expiry.date, !!r.expiry.d));
      if (r.mfg) h += kv(S('mfg'), LL.fmtDate(r.mfg.date, !!r.mfg.d));
      if (r.strength) h += kv(S('strength'), r.strength);
      if (r.batch) h += kv(S('batch'), r.batch);
      h += `</div>${m ? `<div class="flag" style="--c:#22e4ff;margin-top:12px"><div class="fi">${ic('pill')}</div><div><b>${esc(S('usedFor'))}</b><p>${esc(hi ? m.hi : m.en)}</p><p style="margin-top:6px">⚠️ ${esc(hi ? m.chi : m.cen)}</p></div></div>` : ''}</div>`;
      h += `<div class="glass pad"><div class="panel-title"><span>${esc(S('warnings'))}</span></div>${(r.warnings || []).map(w => `<div class="flag" style="--c:#ffc53d"><div class="fi">${ic('info')}</div><div><p style="color:var(--ink)">${esc(hi ? w.hi : w.en)}</p></div></div>`).join('') || `<p class="hint">—</p>`}</div>`;
      out.html = h;
      out.todo = st === 'expired' ? (hi ? ['इस दवा को न खाएँ।', 'इसे फेंकने से पहले पट्टी काट दें ताकि कोई दोबारा इस्तेमाल न करे।', 'नई दवा लेते समय एक्सपायरी ज़रूर देखें।'] : ['Do not take this medicine.', 'Cut the strip before throwing it away so nobody reuses it.', 'Check the expiry date when you buy a new one.'])
        : (hi ? ['डॉक्टर की बताई मात्रा ही लें।', 'ठंडी, सूखी जगह पर रखें।'] : ['Take only the dose your doctor advised.', 'Store in a cool, dry place.']);
      out.speech = `${S(out.level)}. ${name}. ${out.sub} ${m ? (hi ? 'यह ' + m.hi : 'It is used for ' + m.en) : ''}`;
      out.title = out.title;
      return out;
    }
    // food
    const f = r.food, sc = f.score ?? 50;
    out.level = r.status === 'expired' ? 'danger' : sc >= 65 ? 'safe' : sc >= 40 ? 'careful' : 'danger';
    out.gaugeValue = sc; out.gaugeLabel = S('health');
    out.title = `${f.grade || '?'} · ${S(sc >= 65 ? 'foodGood' : sc >= 40 ? 'foodMid' : 'foodBad')}`;
    const bad = f.bad.slice(0, 5);
    out.sub = hi ? `सेहत स्कोर ${sc}/100। ${bad.length ? 'इसमें है: ' + bad.map(b => b.ing.hi).join(', ') + '।' : 'कोई बड़ी हानिकारक चीज़ नहीं मिली।'}`
      : `Health score ${sc}/100. ${bad.length ? 'Contains: ' + bad.map(b => b.ing.name).join(', ') + '.' : 'No major harmful ingredients found.'}`;
    const gc = { A: '#2dffb3', B: '#9bff6b', C: '#ffc53d', D: '#ff8a3d', E: '#ff2e63' }[f.grade] || '#888';
    let h = `<div class="glass pad"><div class="panel-title"><span>${esc(S('ingredients'))}</span><span class="grade" style="background:${gc}">${f.grade || '?'}</span></div>`;
    h += f.bad.map((b, i) => `<div class="flag" style="--c:${b.ing.level === 'red' ? '#ff2e63' : '#ffc53d'};animation-delay:${0.2 + i * 0.08}s"><div class="fi">${ic(b.ing.level === 'red' ? 'xcircle' : 'alert')}</div><div><b>${esc(hi ? b.ing.hi : b.ing.name)}</b><p>${esc(hi ? b.ing.hiWhy : b.ing.en)}</p></div></div>`).join('') || `<p class="hint">✓</p>`;
    h += `</div><div class="glass pad">`;
    if (f.tsp && (f.tsp.pack || f.tsp.per100)) {
      const n = f.tsp.pack || f.tsp.per100;
      h += `<div class="panel-title"><span>${esc(S('sugarTsp', { n }))}</span></div><div class="cubes">${Array.from({ length: Math.min(40, Math.round(n)) }, (_, i) => `<i style="animation-delay:${i * 0.03}s"></i>`).join('')}</div>`;
    }
    const cl = (f.claims || []).filter(c => !c.ok);
    if (cl.length) h += `<div class="panel-title spaced"><span>${esc(S('claims'))}</span></div>` + cl.map(c => `<div class="flag" style="--c:#ff5ccd"><div class="fi">${ic('search')}</div><div><b>${esc(hi ? c.claim.hi : c.claim.en)}</b><p>${esc(claimWhy(c.why))}</p></div></div>`).join('');
    h += `</div>`;
    out.html = h;
    out.todo = sc >= 65 ? (hi ? ['अच्छा विकल्प। संतुलित मात्रा में खाएँ।'] : ['Good choice. Enjoy in sensible portions.']) : (hi ? ['इसे रोज़ न खाएँ।', 'कम चीनी, बिना पाम ऑयल वाला विकल्प चुनें।', 'मीठे पैकेट वाले दावों पर भरोसा न करें; पीछे का लेबल पढ़ें।'] : ['Not for every day.', 'Pick an option with less sugar and no palm oil.', "Don't trust the front of the pack. The back label tells the truth."]);
    out.speech = `${S(out.level)}. ${out.sub}`;
    return out;
  }

  const CLAIM_WHY = {
    lowScore: ['Its health score is low, so "healthy" is misleading.', 'इसका सेहत स्कोर कम है, इसलिए "हेल्दी" कहना भ्रामक है।'],
    maidaFirst: ['Mostly refined flour (maida). The "grain" part is tiny.', 'ज़्यादातर मैदा है। "ग्रेन" वाला हिस्सा बहुत कम है।'],
    hasSugar: ['It still contains sugar under another name.', 'इसमें दूसरे नाम से चीनी मौजूद है।'],
    sweetener: ['Sugar is replaced with artificial sweeteners.', 'चीनी की जगह कृत्रिम स्वीटनर है।'],
    artificial: ['Contains artificial colours or flavours.', 'इसमें कृत्रिम रंग या फ़्लेवर हैं।'],
    palm: ['Contains palm oil or hydrogenated fat.', 'इसमें पाम ऑयल या हाइड्रोजनेटेड फ़ैट है।'],
    transInside: ['Contains hydrogenated fat, a source of trans fat.', 'इसमें हाइड्रोजनेटेड फ़ैट है, जो ट्रांस फ़ैट का स्रोत है।'],
    lowProtein: ['Protein is under 10 g per 100 g.', 'प्रोटीन 100 ग्राम में 10 ग्राम से कम है।']
  };
  const claimWhy = k => (CLAIM_WHY[k] ? CLAIM_WHY[k][L() === 'hi' ? 1 : 0] : '');

  /* demo canvases */
  function makeDemo(k) {
    if (LL.SAMPLES[k]) return LL.SAMPLES[k]();
    if (k === 'sms') return smsShot(RK.MESSAGES.kyc);
    if (k === 'qrBad') return qrCard('upi://pay?pa=9876500000@ybl&pn=SBI%20Refund%20Desk&am=4999&tn=Cashback%20refund%20-%20scan%20to%20receive', 'Scan to RECEIVE ₹4,999 cashback', '#d6336c');
    if (k === 'qrOk') return qrCard('upi://pay?pa=sharmagrocery@okaxis&pn=Sharma%20Grocery%20Store', 'Sharma Grocery Store', '#2b8a3e');
  }
  function smsShot(m) {
    const c = document.createElement('canvas'); c.width = 720; c.height = 900; c._lines = [];
    const x = c.getContext('2d');
    x.fillStyle = '#0f1115'; x.fillRect(0, 0, 720, 900);
    x.fillStyle = '#1c1f26'; x.fillRect(0, 0, 720, 120);
    x.fillStyle = '#fff'; x.font = '600 34px Inter, sans-serif'; x.fillText(m.from, 110, 75);
    x.fillStyle = '#3b82f6'; x.beginPath(); x.arc(60, 62, 30, 0, 7); x.fill();
    x.fillStyle = '#9aa3b2'; x.font = '24px Inter, sans-serif'; x.fillText('Today 10:42 AM', 270, 180);
    x.fillStyle = '#262a33'; const bx = 40, by = 210, bw = 560;
    x.font = '30px Inter, sans-serif';
    const words = m.text.split(' '); let line = '', lines = [];
    for (const w of words) { const t = line ? line + ' ' + w : w; if (x.measureText(t).width > bw - 50 && line) { lines.push(line); line = w; } else line = t; }
    lines.push(line);
    x.beginPath(); x.roundRect ? x.roundRect(bx, by, bw, lines.length * 44 + 40, 28) : x.rect(bx, by, bw, lines.length * 44 + 40); x.fill();
    x.fillStyle = '#e8ecf3'; lines.forEach((l, i) => x.fillText(l, bx + 25, by + 52 + i * 44));
    c._lines = [m.text];
    return c;
  }
  function qrCard(payload, label, color) {
    const c = document.createElement('canvas'); c.width = 720; c.height = 900; c._qr = payload;
    const x = c.getContext('2d');
    x.fillStyle = color; x.fillRect(0, 0, 720, 900);
    x.fillStyle = '#fff'; x.beginPath(); x.roundRect ? x.roundRect(110, 170, 500, 500, 30) : x.rect(110, 170, 500, 500); x.fill();
    let seed = [...payload].reduce((a, ch) => (a * 31 + ch.charCodeAt(0)) >>> 0, 7);
    const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
    const N = 29, s = 15, ox0 = 142, oy0 = 202;
    x.fillStyle = '#111';
    for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
      const inF = (a, b) => i >= a && i < a + 7 && j >= b && j < b + 7;
      if (inF(0, 0) || inF(N - 7, 0) || inF(0, N - 7)) continue;
      if (rnd() > 0.52) x.fillRect(ox0 + i * s, oy0 + j * s, s, s);
    }
    [[0, 0], [N - 7, 0], [0, N - 7]].forEach(([a, b]) => { x.fillRect(ox0 + a * s, oy0 + b * s, 7 * s, 7 * s); x.fillStyle = '#fff'; x.fillRect(ox0 + (a + 1) * s, oy0 + (b + 1) * s, 5 * s, 5 * s); x.fillStyle = '#111'; x.fillRect(ox0 + (a + 2) * s, oy0 + (b + 2) * s, 3 * s, 3 * s); });
    x.fillStyle = '#fff'; x.font = '700 40px Inter, sans-serif'; x.textAlign = 'center'; x.fillText('UPI · BHIM', 360, 110);
    x.font = '600 32px Inter, sans-serif'; x.fillText(label, 360, 750);
    return c;
  }

  /* ================= QUIZ ================= */
  let quiz = null;
  function startQuiz() {
    const cards = [...RK.QUIZ].sort(() => Math.random() - 0.5).slice(0, 8);
    quiz = { cards, i: 0, score: 0, streak: 0, best: 0, answered: false };
    $('#quizBtns').hidden = false;
    renderQuiz();
  }
  function renderQuiz() {
    const q = quiz, deck = $('#deck');
    $('#qScore').textContent = q.score; $('#qStreak').textContent = q.streak;
    $('#qProg').style.width = (q.i / q.cards.length * 100) + '%';
    if (q.i >= q.cards.length) return quizEnd();
    deck.innerHTML = '';
    for (let k = Math.min(q.i + 2, q.cards.length - 1); k >= q.i; k--) {
      const c = q.cards[k], el = document.createElement('div');
      el.className = 'qcard' + (k === q.i + 1 ? ' back1' : k === q.i + 2 ? ' back2' : '');
      el.innerHTML = `<div class="qmeta"><span>#${k + 1}/${q.cards.length}</span><span>💬 SMS</span></div><div class="qtext">${esc(c.text)}</div><span class="stamp s">${esc(S('scam').toUpperCase ? RK.S[L()].danger : 'SCAM')}</span><span class="stamp k">${esc(S('safe'))}</span>`;
      el.querySelector('.stamp.s').textContent = L() === 'hi' ? RK.HI.scam : 'SCAM';
      el.querySelector('.stamp.k').textContent = L() === 'hi' ? RK.HI.safe : 'SAFE';
      deck.appendChild(el);
      if (k === q.i) dragCard(el);
    }
  }
  function dragCard(el) {
    let sx0 = 0, dx = 0, down = false;
    el.onpointerdown = e => { if (quiz.answered) return; down = true; sx0 = e.clientX; el.setPointerCapture(e.pointerId); el.style.transition = 'none'; };
    el.onpointermove = e => {
      if (!down) return; dx = e.clientX - sx0;
      el.style.transform = `translateX(${dx}px) rotate(${dx / 18}deg)`;
      el.querySelector('.stamp.s').style.opacity = Math.max(0, -dx / 120); el.querySelector('.stamp.k').style.opacity = Math.max(0, dx / 120);
    };
    el.onpointerup = () => {
      if (!down) return; down = false; el.style.transition = '';
      if (Math.abs(dx) > 110) answer(dx < 0); else { el.style.transform = ''; el.querySelectorAll('.stamp').forEach(s => (s.style.opacity = 0)); }
      dx = 0;
    };
  }
  function answer(saidScam) {
    const q = quiz; if (!q || q.answered || q.i >= q.cards.length) return;
    q.answered = true;
    const c = q.cards[q.i], ok = saidScam === c.scam;
    const el = $('#deck .qcard:last-child');
    el.style.transform = `translateX(${saidScam ? -1 : 1}00px) rotate(${saidScam ? -6 : 6}deg)`;
    if (ok) { q.score += 100 + q.streak * 20; q.streak++; q.best = Math.max(q.best, q.streak); FX.sfx('safe'); }
    else { q.streak = 0; FX.sfx('careful'); }
    const r = RK.analyzeText(c.text);
    setTimeout(() => {
      el.classList.add('reveal'); el.style.transform = '';
      el.style.borderColor = ok ? '#2dffb3' : '#ff2e63';
      el.innerHTML = `<div class="qres" style="color:${ok ? '#2dffb3' : '#ff6b8e'}">${ok ? '✓ ' + esc(S('correct')) : '✕ ' + esc(S('wrong'))}</div>
        <div class="v-level" style="--accent:${c.scam ? '#ff2e63' : '#2dffb3'}">${esc(c.scam ? S('wasScam') : S('wasSafe'))}</div>
        <div class="qtext" style="font-size:16px">${markup(c.text, r.spans)}</div>
        ${r.tactics.length ? `<div class="qwhy">${esc(S('engineSaw'))} ${r.tactics.map(t => ic(RK.TACTICS[t.id].icon) + ' ' + esc(tacName(t.id))).join(' · ')}</div>` : ''}
        <button class="btn primary" id="qNext">→</button>`;
      $('#qScore').textContent = q.score; $('#qStreak').textContent = q.streak;
      $('#qNext').onclick = nextCard; $('#qNext').focus();
    }, 380);
  }
  function nextCard() { quiz.i++; quiz.answered = false; FX.sfx('whoosh'); renderQuiz(); }
  function quizEnd() {
    const q = quiz, correct = Math.round(q.score > 0 ? q.cards.filter((_, i) => true).length : 0);
    const max = q.cards.length * 100;
    const pct = Math.min(1, q.score / (max * 1.3));
    const rank = S('quizRank')[Math.min(4, Math.floor(pct * 5))];
    const best = Math.max(store.get('rk.quizBest', 0), q.score); store.set('rk.quizBest', best);
    $('#quizBtns').hidden = true;
    $('#deck').innerHTML = `<div class="glass quiz-end"><div class="big mono">${q.score}</div><h3>${esc(S('quizDone'))} ${esc(rank)}</h3><p class="hint">${L() === 'hi' ? 'सबसे लंबी लय' : 'Best streak'} ${q.best}, ${L() === 'hi' ? 'सर्वश्रेष्ठ' : 'high score'} ${best}</p><div class="v-actions" style="justify-content:center"><button class="btn primary" id="qAgain">↺ ${esc(S('playAgain'))}</button><button class="btn ghost" id="qShare"><svg><use href="#i-share"/></svg>${esc(S('share'))}</button></div></div>`;
    $('#qProg').style.width = '100%';
    FX.sfx('safe'); FX.setMood('safe'); const [x, y] = FX.centerOf($('#deck')); FX.shock(x, y, '#2dffb3'); FX.burst(x, y, ['#2dffb3', '#22e4ff', '#7c5cff', '#ff5ccd', '#fff'], 160, 1.3);
    $('#qAgain').onclick = startQuiz;
    $('#qShare').onclick = () => window.open('https://wa.me/?text=' + encodeURIComponent((L() === 'hi' ? `मैंने किनशील्ड 'ठगी या सही?' क्विज़ में ${q.score} अंक पाए! क्या आप ठगी पहचान सकते हैं?` : `I scored ${q.score} on the KinShield "Scam or Safe?" quiz! Can you spot a scam?`) + ' ' + location.href.split('#')[0] + '#quiz'), '_blank', 'noopener');
    void correct;
  }
  $('#qScam').onclick = () => answer(true);
  $('#qSafe').onclick = () => answer(false);
  addEventListener('keydown', e => {
    if (cur !== 'quiz' || !quiz) return;
    if (e.key === 'ArrowLeft') answer(true); else if (e.key === 'ArrowRight') answer(false);
    else if (e.key === 'Enter' && quiz.answered && $('#qNext')) nextCard();
  });

  /* ================= LOG ================= */
  function renderLog() {
    const log = getLog();
    FX.count($('#lsChecks'), log.length);
    FX.count($('#lsBlocked'), log.filter(x => x.level === 'danger').length);
    FX.count($('#lsMoney'), log.reduce((a, x) => a + (x.money || 0), 0), 1200, v => '₹' + Math.round(v).toLocaleString('en-IN'));
    const best = store.get('rk.quizBest', 0); $('#lsQuiz').textContent = best || '—';
    const ico = { msg: ic('message'), call: ic('phone'), qr: ic('qr'), label: ic('pill') };
    $('#timeline').innerHTML = log.length ? log.map(x => `<div class="tl-item"><span class="tl-dot ${x.level}"></span><div><b>${ico[x.k] || '•'} ${esc(x.title)}</b><small>${new Date(x.at).toLocaleString(L() === 'hi' ? 'hi-IN' : 'en-IN', { dateStyle: 'medium', timeStyle: 'short' })}</small></div><em>${x.score ?? ''}</em></div>`).join('') : `<p class="hint">${esc(S('emptyLog'))}</p>`;
    $('#gName').value = set.gName; $('#gPhone').value = set.gPhone;
    $('#setSpeak').checked = set.speak; $('#setSlow').checked = set.slow; $('#setLite').checked = FX.lite;
  }
  $('#gName').onchange = e => { set.gName = e.target.value.trim(); saveSet(); toast(S('saved')); };
  $('#gPhone').onchange = e => { set.gPhone = e.target.value.replace(/[^\d]/g, ''); e.target.value = set.gPhone; saveSet(); toast(S('saved')); };
  $('#setSpeak').onchange = e => { set.speak = e.target.checked; saveSet(); };
  $('#setSlow').onchange = e => { set.slow = e.target.checked; saveSet(); };
  $('#setLite').onchange = e => FX.setLite(e.target.checked);
  $('#clearLog').onclick = () => { if (confirm(S('clearConfirm'))) { store.set('rk.log', []); RK.Heard?.clear(); renderLog(); } };

  /* ================= start ================= */
  FX.start(); muteIcon(); applyLang();
  if (window.RakshakNative || window.RakshakDesktop || location.protocol === 'file:') $$('.web-only').forEach(e => { e.hidden = true; });
  else if (/Android/i.test(navigator.userAgent)) $('#shareTip').hidden = false; // iPhones don't let web apps join the Share menu
  addEventListener('pointerdown', () => FX.audioCtx(), { once: true });
  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('sw.js').catch(() => { });
  const start = (location.hash || '#home').slice(1);
  boot().then(() => {
    go(start, { force: true });
    const paste = sessionStorage.getItem('rk.paste') || ''; sessionStorage.setItem('rk.paste', '');
    if (paste) { $('#askIn').value = paste; const run = () => setTimeout(() => $('#askForm').requestSubmit(), 0); document.readyState === 'complete' ? run() : addEventListener('load', run); return; } // features.js owns the form
    if (QP.has('shared')) { takeShared(); return; }
    if (takeNative()) return;
    const d = QP.get('demo');
    if (d && RK.CALLS[d]) setTimeout(() => playCall(d), 600);
    else if (d && RK.MESSAGES[d]) { go('check'); typeInto(RK.MESSAGES[d].text); }
    else if (d) setTimeout(() => runScan(makeDemo(d)), 400);
  });
  addEventListener('hashchange', () => go(location.hash.slice(1)));
  window.RKApp = { go, showResult, playCall, runScan, makeDemo, last: () => lastRes };
})();
