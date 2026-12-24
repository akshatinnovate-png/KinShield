/* The family alarm on the Family screen: what this phone has been warned about, by whom, and one tap to pass it on. alarm-core.js holds the rules. */
(function () {
  'use strict';
  const at = document.getElementById('alarmCard'); if (!at || !RK.alarm || !window.RKFamily) return;
  const F = window.RKFamily, esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const H = () => document.documentElement.lang === 'hi', T = (en, hi) => (H() ? hi : en), ten = p => String(p || '').replace(/\D/g, '').slice(-10), mine = () => [F.state().me.phone, ...F.people().map(p => p.phone)];
  RK.paired = phone => F.people().some(p => ten(p.phone) === ten(phone));
  /** Sign a warning about a scammer. Returns { link, what } or null when nobody is paired or there is nothing to warn about. */
  RK.sound = async (ids, phones) => {
    if (!F.people().length) return null; const token = await RK.alarm.sound(await F.identity(), { ids, phones, own: mine() }); if (!token) return null;
    const b = RK.Mandate.open(token).body; draw(); return { link: F.linkFor(token), what: [...b.pa, ...b.ph] };
  };
  const words = link => T(`KinShield warning: a scammer used this number or UPI ID. Your phone will watch for it once you open this, or by itself if it has Guard:\n${link}`, `किनशील्ड चेतावनी: एक ठग ने यह नंबर या UPI ID इस्तेमाल की। इसे खोलने पर, या गार्ड हो तो अपने आप, आपका फ़ोन इस पर नज़र रखेगा:\n${link}`);
  let ready = null, note = ''; // a signed link waiting for a tap: { link, what, not }
  const left = a => Math.max(1, Math.ceil(((a.off || a.first + RK.Alarm.KEEP) - Date.now()) / 864e5)), days = n => T(n === 1 ? '1 more day' : `${n} more days`, `${n} दिन और`);
  function draw() {
    const l = RK.alarm.list(), P = F.people(), go = ready ? P.filter(p => p.pub !== ready.not) : [];
    if (at.contains(document.activeElement) && document.activeElement.tagName === 'INPUT') return;
    at.innerHTML = `<div class="panel-title"><span>${T('Family alarm', 'परिवार की चेतावनी')}</span></div>
      <p class="fm-lead">${T('Warn your family about a scammer once, and their phones watch for that number or UPI ID for 30 days.', 'ठग के बारे में एक बार बताएँ, और परिवार के फ़ोन 30 दिन उस नंबर या UPI ID पर नज़र रखेंगे।')}</p>
      ${!P.length ? `<p class="hint">${T('Choose a family checker on this screen first. Phones accept warnings only from family.', 'पहले इसी स्क्रीन पर परिवार जाँचकर्ता चुनें। फ़ोन सिर्फ़ परिवार की चेतावनी मानते हैं।')}</p>`
      : ready ? `<div class="fm-note" role="status"><b>${esc(note)}</b><p>${esc(ready.what.join(', '))}</p></div><div class="row gap wrap">${go.map(p => `<button class="btn primary" data-send="${esc(p.pub)}">${T(`Send to ${esc(p.name)}`, `${esc(p.name)} को भेजें`)}</button>`).join('')}<button class="btn ghost" data-done>${T('Done', 'हो गया')}</button></div>`
      : `<form id="alForm" style="margin-top:14px"><label class="lbl" for="alIn">${T('The scammer’s number or UPI ID', 'ठग का नंबर या UPI ID')}</label><div class="row gap wrap"><input class="input" id="alIn" autocomplete="off" placeholder="98123 45670, name@bank" style="flex:1 1 14em"><button class="btn primary">${T('Make a warning', 'चेतावनी बनाएँ')}</button></div><p class="hint" id="alBad" role="alert"></p></form>`}
      ${l.length ? `<div class="panel-title spaced"><span>${T('Watching for', 'इन पर नज़र')}</span></div>` + l.map((a, i) => `<div class="fm-row static"><b>${esc(a.k === 'ph' ? a.v.replace(/(\d{5})/, '$1 ') : a.v)}</b><small>${esc(RK.Alarm.why(a, H()))}${T('. ', '। ')}${a.off ? T('Stops in a day', 'एक दिन में हटेगी') : days(left(a))}</small><span class="row gap wrap">${!a.off && a.hop < RK.Alarm.HOPS - 1 && P.some(p => p.pub !== a.pub) ? `<button class="tlink" data-pass="${i}">${T('Pass it on', 'आगे भेजें')}</button>` : ''}${a.off ? '' : `<button class="tlink" data-calm="${i}">${T('It was a mistake', 'यह ग़लती थी')}</button>`}</span></div>`).join('') : ''}`;
    const on = (s, f) => at.querySelectorAll(s).forEach(b => { b.onclick = () => f(b.dataset); }), sign = async x => { ready = x; document.activeElement.blur(); draw(); const b = at.querySelector('[data-send]'); if (b) b.focus({ preventScroll: true }); };
    on('[data-done]', () => { ready = null; draw(); }); on('[data-send]', d => F.whatsapp(P.find(p => p.pub === d.send).phone, ready.off ? T('KinShield: I take this warning back. ', 'किनशील्ड: यह चेतावनी अब वापस ली जाती है। ') + ready.link : words(ready.link)));
    on('[data-pass]', async d => { const a = l[d.pass], t = await RK.alarm.sound(await F.identity(), { ids: a.k === 'pa' ? [a.v] : [], phones: a.k === 'ph' ? [a.v] : [], own: mine() }, a.pub ? a : null); if (t) { note = T('Ready. Who should know?', 'तैयार है। किसे बताएँ?'); sign({ link: F.linkFor(t), what: [a.v], not: a.pub }); } });
    on('[data-calm]', async d => { const a = l[d.calm], t = await RK.alarm.calm(a.pub ? null : await F.identity(), a); if (t) { note = T('It stops in a day. Tell those you warned:', 'यह एक दिन में हटेगी। जिन्हें बताया था, उन्हें बताएँ:'); sign({ link: F.linkFor(t), what: [a.v], off: true }); } else draw(); });
    const f = at.querySelector('#alForm'); if (f) f.onsubmit = async e => { e.preventDefault(); const r = RK.Case.read(f.querySelector('input').value, Date.now()), a = await (document.activeElement.blur(), RK.sound(r.ids, r.phones)); if (a) { note = T('Ready. Who should know?', 'तैयार है। किसे बताएँ?'); sign(a); } else at.querySelector('#alBad').textContent = T('That is not an Indian mobile number or a UPI ID, or it belongs to your own family.', 'यह भारतीय मोबाइल नंबर या UPI ID नहीं है, या आपके परिवार का ही है।'); };
  }
  RK.alarmDraw = draw; draw(); addEventListener('hashchange', () => { if (location.hash === '#family') draw(); }); new MutationObserver(draw).observe(document.documentElement, { attributes: true, attributeFilter: ['lang'] });
  // pairing happens on the same screen: the card must notice it
  const fm = document.getElementById('fm'); let was = F.people().length; if (fm) new MutationObserver(() => { const n = F.people().length; if (n !== was) { was = n; draw(); } }).observe(fm, { childList: true });
})();
