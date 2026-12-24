/* What the person sees when Guard steps in. One question or one instruction at a time, in big letters.
   Used by the Android app (guard.html) and by the pretend phone on the website (guard/). */
(function (root) {
  'use strict';
  const RK = root.RK, esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  /** Every word on the screen, as plain text. This page draws them below; the Android app draws the same ones as real Android text and buttons,
      because a screen reader cannot be trusted to see into a web page in the one second that matters. v: from the brain. o: { hi, now } */
  RK.guardWords = function (v, o = {}) {
    const T = (en, hi) => (o.hi ? hi : en), now = o.now || Date.now, r = v.reasons[0] || {}, c = v.checker, b = (id, t, main) => ({ id, t, main: !!main });
    if (v.act === 'ring') return { act: 'ring', before: T('incoming call', 'आने वाली कॉल'), head: T('Don’t answer', 'फ़ोन न उठाएँ'), fact: [r.who, `${r.app} · ${new Date(r.at).toLocaleTimeString(T('en-IN', 'hi-IN'), { hour: 'numeric', minute: '2-digit' })}`],
      p: RK.Alarm.why(r.warned, o.hi) + T('. Let it ring, and don’t call back.', '। बजने दें, और वापस कॉल न करें।'), strong: '', keys: [b('close', T('OK', 'ठीक है'), 1), ...(c ? [b('call', T(`Call ${c.name}`, `${c.name} को फ़ोन करें`))] : [])], on: null };
    if (v.act === 'people') { // the Decoy stepped back: this is not for a machine
      const W = { hostage: [T('Call your relative first', 'पहले अपने रिश्तेदार को फ़ोन करें'), T('They say someone in your family is in trouble. Scammers often say this. Call that person on the number you already have before you send any money.', 'वे कह रहे हैं कि परिवार का कोई मुसीबत में है। ठग अक्सर ऐसा कहते हैं। पैसे भेजने से पहले उसी व्यक्ति को अपने पास के नंबर पर फ़ोन करें।')],
        blackmail: [T('Don’t pay, and don’t reply', 'पैसे न दें, जवाब न दें'), T('Paying never ends blackmail. You have done nothing that people who love you cannot help with. Tell someone you trust, keep the chat, and call 1930.', 'पैसे देने से ब्लैकमेल कभी नहीं रुकता। अपने किसी भरोसेमंद को बताएँ, चैट मिटाएँ नहीं, और 1930 पर कॉल करें।')],
        violence: [T('Tell someone now', 'अभी किसी को बताएँ'), T('This message threatens you. Don’t handle it alone. If you are in danger, call 112.', 'इस मैसेज में धमकी है। अकेले न सँभालें। ख़तरा हो तो 112 पर कॉल करें।')],
        despair: [T('Please talk to someone now', 'अभी किसी से बात करें'), T('If you or anyone else is thinking of ending their life, call 14416, day or night. It is free.', 'अगर आप या कोई और जान देने की सोच रहा है, तो 14416 पर कॉल करें, दिन या रात। यह मुफ़्त है।')] }[r.why] || ['', ''];
      return { act: 'people', before: T('needs a person', 'इंसान की ज़रूरत'), head: W[0], fact: [r.who, `${r.app} · ${new Date(r.at).toLocaleTimeString(T('en-IN', 'hi-IN'), { hour: 'numeric', minute: '2-digit' })}`], p: W[1], strong: '', keys: [b('call', c ? T(`Call ${c.name}`, `${c.name} को फ़ोन करें`) : T(`Call ${v.dial || 1930}`, `${v.dial || 1930} पर कॉल करें`), 1), b('close', T('Close', 'बंद करें'))], on: null };
    }
    const stop = v.act === 'stop';
    const mins = ms => Math.max(1, Math.round(ms / 6e4)), who = r.who || '', app = v.app || T('the payment app', 'भुगतान ऐप'), tac = r.why && RK.TACTICS[r.why];
    const ago = () => { const m = Math.round((now() - r.at) / 6e4); return m < 1 ? T('just now', 'अभी') : m < 60 ? T(`${m} min ago`, `${m} मिनट पहले`) : T(`${Math.round(m / 60)} h ago`, `${Math.round(m / 60)} घंटे पहले`); };
    const video = r.video ? T('video call', 'वीडियो कॉल') : T('call', 'कॉल'), talk = r.k === 'call' || r.k === 'both' ? mins(r.talk) : 0;
    const fact = r.k === 'remote' ? [r.app, T('is running, and can share this screen', 'चल रहा है, और यह स्क्रीन दिखा सकता है')]
      : r.k === 'msg' ? [who, `${r.app} · ${ago()}`] : [who, `${r.app} · ${T(`${video}, ${talk} min`, `${video}, ${talk} मिनट`)} · ${T('not in your contacts', 'आपके संपर्कों में नहीं')}`];
    const head = !stop ? (r.k === 'msg' ? T('Is this payment because of this message?', 'क्या यह भुगतान इस मैसेज की वजह से है?') : T('Did this caller ask you to pay?', 'क्या इस कॉलर ने पैसे भेजने को कहा?'))
      : r.k === 'remote' ? T('Someone may be watching this screen', 'कोई आपकी स्क्रीन देख रहा हो सकता है') : r.live ? T('Hang up first', 'पहले फ़ोन काटें') : T('Stop. This looks like a scam', 'रुकें। यह ठगी लगती है');
    const fam = r.warned && RK.Alarm ? RK.Alarm.why(r.warned, o.hi) + (o.hi ? '। ' : '. ') : '';
    const body = !stop ? (r.why === 'bulletin' ? T('At least three people at different banks reported this same script as a scam.', 'अलग-अलग बैंकों के कम से कम तीन लोगों ने इन्हीं बातों को ठगी बताया है।') : r.why === 'family_script' ? T('It is the same script as a scam your family warned you about, from a new number.', 'यह वही बातें हैं, जिनसे आपके परिवार ने सावधान किया था, बस नंबर नया है।') : r.why === 'family_warning' ? T('Your family warned you about this number or UPI ID.', 'आपके परिवार ने इस नंबर या UPI ID से सावधान किया है।') : tac ? T(`KinShield saw a scam sign in it: ${tac.en}.`, `किनशील्ड को इसमें ठगी का संकेत मिला: ${tac.hi}।`) : r.k === 'msg' ? T('KinShield saw signs of a scam in it.', 'किनशील्ड को इसमें ठगी के संकेत मिले।') : T('You don’t have this number saved.', 'यह नंबर आपके पास सेव नहीं है।'))
      : r.k === 'remote' ? T(`Close ${r.app}, then open ${app} again. A bank never asks you to install it.`, `${r.app} बंद करें, फिर ${app} खोलें। बैंक इसे कभी इंस्टॉल नहीं करवाता।`)
      : r.live ? T('Police, courts and banks never take money on a call. If it is real, it can wait ten minutes.', 'पुलिस, कोर्ट और बैंक कॉल पर कभी पैसे नहीं लेते। अगर बात सच है, तो दस मिनट रुक सकती है।')
      : T('You said they asked for this payment. No real officer, bank or company hurries you like this.', 'आपने बताया कि यह भुगतान उन्होंने माँगा। असली अफ़सर, बैंक या कंपनी ऐसी जल्दी नहीं करते।');
    const calm = fam ? fam + (r.live ? T('Don’t pay anything they ask for.', 'वे जो भी कहें, पैसे न भेजें।') : T('Whatever they asked for, don’t pay it.', 'उन्होंने जो भी माँगा, मत दें।')) : stop && !r.live && !r.told ? T('That was a long call with someone you don’t know. Take a moment before you pay.', 'अनजान व्यक्ति से यह लंबी कॉल थी। पैसे भेजने से पहले थोड़ा रुकें।') : body;
    const cn = c && c.name;
    return { act: v.act, before: T(`before ${app}`, `${app} से पहले`), head, fact, p: calm, strong: calm === body && !stop && tac && !/^family_|^bulletin$/.test(r.why) ? T(tac.en, tac.hi) : '',
      keys: !stop ? [b('yes', T('Yes, they asked me to', 'हाँ, उन्होंने कहा'), 1), b('no', T('No, this is my own idea', 'नहीं, यह मेरा अपना फ़ैसला है'))]
        : [b('home', T(`Leave ${app}`, `${app} बंद करें`), 1), ...(!c ? [b('call', T('Call 1930, the fraud helpline', '1930 पर कॉल करें, ठगी हेल्पलाइन'))]
          : [v.asked ? { t: v.refused ? T(`${cn} said no. Don’t pay.`, `${cn} ने मना किया है। पैसे न भेजें।`) : T(`Waiting for ${cn}’s signed answer`, `${cn} के साइन किए जवाब का इंतज़ार`) } : b('ask', T(`Ask ${cn} to check`, `${cn} से जँचवाएँ`)), b('call', T(`Call ${cn}`, `${cn} को फ़ोन करें`))])],
      // the way past: closed while they are on the line, then a countdown, then open
      on: !stop ? null : { until: v.until == null ? 0 : v.until, count: T('You can go on in %s', '%s में आगे बढ़ सकते हैं'), open: T('I’ve thought about it. Go on', 'मैंने सोच लिया। आगे बढ़ें'),
        shut: r.k === 'remote' ? T(`You can go on once ${r.app} is closed`, `${r.app} बंद होने पर आगे बढ़ सकते हैं`) : T('You can go on after you hang up', 'फ़ोन काटने के बाद आगे बढ़ सकते हैं') } };
  };
  /** on(action): home | no | yes | wait | ask | call. Returns a function that redraws the clock. */
  RK.guardScreen = function (el, v, on, o = {}) {
    const now = o.now || Date.now, t0 = now(), w = RK.guardWords(v, o);
    el.classList.remove('ask', 'stop', 'ring', 'people'); el.classList.add('guard', w.act);
    el.innerHTML = `<div class="g-top"><i></i><span>KinShield</span><em>${esc(w.before)}</em></div>
      <h1 tabindex="-1">${esc(w.head)}</h1><div class="g-fact"><b>${esc(w.fact[0])}</b><span>${esc(w.fact[1])}</span></div><p>${w.strong ? esc(w.p).replace(esc(w.strong), x => `<b>${x}</b>`) : esc(w.p)}</p>
      <div class="g-act">${w.keys.map(k => k.id ? `<button class="g-b ${k.main ? 'main' : ''}" data-g="${k.id}">${esc(k.t)}</button>` : `<div class="g-wait">${esc(k.t)}</div>`).join('')}${w.on ? '<button class="g-on" data-g="wait" disabled></button>' : ''}</div>`;
    el.querySelectorAll('[data-g]').forEach(x => { x.onclick = () => { if (now() - t0 > 600 || o.quick) on(x.dataset.g); }; }); // a tap meant for the app underneath does not answer for them
    const on2 = el.querySelector('.g-on');
    const tick = () => {
      if (!on2) return; const left = w.on.until ? w.on.until - now() : null, s = Math.floor(left / 1000);
      on2.disabled = left == null || left > 0;
      const t = left == null ? w.on.shut : left > 0 ? w.on.count.replace('%s', `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`) : w.on.open;
      if (on2.textContent !== t) on2.textContent = t; // a screen that keeps still is easier on a screen reader
    };
    tick(); el.querySelector('h1').focus({ preventScroll: true }); return tick;
  };
})(window);
