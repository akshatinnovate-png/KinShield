/* What the person sees when Guard steps in. One question or one instruction at a time, in big letters.
   Used by the Android app (guard.html) and by the pretend phone on the website (guard/). */
(function (root) {
  'use strict';
  const RK = root.RK, esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  /** v: from the brain. on(action): home | no | yes | wait | ask | call. o: { hi, now } . Returns a function that redraws the clock. */
  /** Everything on the screen that a person could notice. The same twice: leave the screen alone, or a screen reader loses its place. */
  RK.guardSame = v => JSON.stringify([v.act, v.app, v.until, v.checker, v.asked, v.refused, (v.reasons || []).slice(0, 1).map(r => [r.id, r.act, r.k, r.who, r.app, r.live, r.video, r.told, r.why, r.at, Math.max(1, Math.round((r.talk || 0) / 6e4))])]);
  RK.guardScreen = function (el, v, on, o = {}) {
    const T = (en, hi) => (o.hi ? hi : en), now = o.now || Date.now, r = v.reasons[0] || {}, c = v.checker, stop = v.act === 'stop', t0 = now();
    const mins = ms => Math.max(1, Math.round(ms / 6e4)), who = esc(r.who), app = esc(v.app || T('the payment app', 'भुगतान ऐप')), tac = r.why && RK.TACTICS[r.why];
    const ago = () => { const m = Math.round((now() - r.at) / 6e4); return m < 1 ? T('just now', 'अभी') : m < 60 ? T(`${m} min ago`, `${m} मिनट पहले`) : T(`${Math.round(m / 60)} h ago`, `${Math.round(m / 60)} घंटे पहले`); };
    const video = r.video ? T('video call', 'वीडियो कॉल') : T('call', 'कॉल'), talk = r.k === 'call' || r.k === 'both' ? mins(r.talk) : 0;
    const fact = r.k === 'remote' ? [esc(r.app), T('is running, and can share this screen', 'चल रहा है, और यह स्क्रीन दिखा सकता है')]
      : r.k === 'msg' ? [who, `${esc(r.app)} · ${ago()}`] : [who, `${esc(r.app)} · ${T(`${video}, ${talk} min`, `${video}, ${talk} मिनट`)} · ${T('not in your contacts', 'आपके संपर्कों में नहीं')}`];
    const head = !stop ? (r.k === 'msg' ? T('Is this payment because of this message?', 'क्या यह भुगतान इस मैसेज की वजह से है?') : T('Did this caller ask you to pay?', 'क्या इस कॉलर ने पैसे भेजने को कहा?'))
      : r.k === 'remote' ? T('Someone may be watching this screen', 'कोई आपकी स्क्रीन देख रहा हो सकता है') : r.live ? T('Hang up first', 'पहले फ़ोन काटें') : T('Stop. This looks like a scam', 'रुकें। यह ठगी लगती है');
    const body = !stop ? (tac ? T(`KinShield saw a scam sign in it: <b>${esc(tac.en)}</b>.`, `किनशील्ड को इसमें ठगी का संकेत मिला: <b>${esc(tac.hi)}</b>।`) : r.k === 'msg' ? T('KinShield saw signs of a scam in it.', 'किनशील्ड को इसमें ठगी के संकेत मिले।') : T('You don’t have this number saved.', 'यह नंबर आपके पास सेव नहीं है।'))
      : r.k === 'remote' ? T(`Close ${esc(r.app)}, then open ${app} again. A bank never asks you to install it.`, `${esc(r.app)} बंद करें, फिर ${app} खोलें। बैंक इसे कभी इंस्टॉल नहीं करवाता।`)
      : r.live ? T('Police, courts and banks never take money on a call. If it is real, it can wait ten minutes.', 'पुलिस, कोर्ट और बैंक कॉल पर कभी पैसे नहीं लेते। अगर बात सच है, तो दस मिनट रुक सकती है।')
      : T('You said they asked for this payment. No real officer, bank or company hurries you like this.', 'आपने बताया कि यह भुगतान उन्होंने माँगा। असली अफ़सर, बैंक या कंपनी ऐसी जल्दी नहीं करते।');
    const calm = stop && !r.live && !r.told ? T('That was a long call with someone you don’t know. Take a moment before you pay.', 'अनजान व्यक्ति से यह लंबी कॉल थी। पैसे भेजने से पहले थोड़ा रुकें।') : body;
    const b = (id, cls, t) => `<button class="g-b ${cls}" data-g="${id}">${t}</button>`, cn = c && esc(c.name);
    el.classList.remove('ask', 'stop'); el.classList.add('guard', v.act);
    el.innerHTML = `<div class="g-top"><i></i><span>KinShield</span><em>${T(`before ${app}`, `${app} से पहले`)}</em></div>
      <h1 tabindex="-1">${head}</h1><div class="g-fact"><b>${fact[0]}</b><span>${fact[1]}</span></div><p>${calm}</p>
      <div class="g-act">${stop ? b('home', 'main', T(`Leave ${app}`, `${app} बंद करें`)) + (c ? (v.asked ? `<div class="g-wait">${v.refused ? T(`${cn} said no. Don’t pay.`, `${cn} ने मना किया है। पैसे न भेजें।`) : T(`Waiting for ${cn}’s signed answer`, `${cn} के साइन किए जवाब का इंतज़ार`)}</div>` : b('ask', '', T(`Ask ${cn} to check`, `${cn} से जँचवाएँ`))) + b('call', '', T(`Call ${cn}`, `${cn} को फ़ोन करें`)) : b('call', '', T('Call 1930, the fraud helpline', '1930 पर कॉल करें, ठगी हेल्पलाइन'))) + '<button class="g-on" data-g="wait" disabled></button>'
        : b('yes', 'main', T('Yes, they asked me to', 'हाँ, उन्होंने कहा')) + b('no', '', T('No, this is my own idea', 'नहीं, यह मेरा अपना फ़ैसला है'))}</div>`;
    el.querySelectorAll('[data-g]').forEach(x => { x.onclick = () => { if (now() - t0 > 600 || o.quick) on(x.dataset.g); }; }); // a tap meant for the app underneath does not answer for them
    const on2 = el.querySelector('.g-on');
    const tick = () => {
      if (!on2) return; const left = v.until == null ? null : v.until - now();
      on2.disabled = left == null || left > 0;
      const t = left == null ? (r.k === 'remote' ? T(`You can go on once ${r.app} is closed`, `${r.app} बंद होने पर आगे बढ़ सकते हैं`) : T('You can go on after you hang up', 'फ़ोन काटने के बाद आगे बढ़ सकते हैं'))
        : left > 0 ? T(`You can go on in ${Math.floor(left / 6e4)}:${String(Math.floor(left / 1000) % 60).padStart(2, '0')}`, `${Math.floor(left / 6e4)}:${String(Math.floor(left / 1000) % 60).padStart(2, '0')} में आगे बढ़ सकते हैं`) : T('I’ve thought about it. Go on', 'मैंने सोच लिया। आगे बढ़ें');
      if (on2.textContent !== t) on2.textContent = t; // a screen that keeps still is easier on a screen reader
    };
    tick(); el.querySelector('h1').focus({ preventScroll: true }); return tick;
  };
})(window);
