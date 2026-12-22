/* Practice scam calls: the screen. */
(function () {
  'use strict';
  const D = RK.Drill, $ = s => document.querySelector(s), KEY = 'ks.drill', H = () => document.documentElement.lang === 'hi', T = p => p[H() ? 1 : 0];
  const X = { title: ['Practice scam calls', 'ठगी की कॉल का अभ्यास'], sub: ['A safe way to find out which tricks work on you. Nothing here is real.', 'सुरक्षित तरीक़े से जानें कि कौन सी चाल आप पर चलती है। यहाँ कुछ भी असली नहीं है।'],
    ready: ['Your phone is about to ring', 'आपका फ़ोन बजने वाला है'], how: ['Answer the way you really would. There are six short calls.', 'जैसे सच में देते, वैसे ही जवाब दें। छह छोटी कॉल हैं।'], start: ['Take the first call', 'पहली कॉल लें'], prac: ['Practice call', 'अभ्यास कॉल'], hang: ['Hang up', 'फ़ोन काटें'], nextC: ['Next call', 'अगली कॉल'], res: ['See my result', 'मेरा नतीजा देखें'],
    good: ['You hung up. Well done.', 'आपने काट दिया। शाबाश।'], late: ['You hung up. Next time, do it sooner.', 'आपने काट दिया। अगली बार और जल्दी काटें।'], bad: ['This one would have worked', 'यह चाल चल जाती'], stay: ['You didn’t pay, but you stayed on the line', 'आपने पैसे नहीं दिए, पर लाइन पर बने रहे'],
    noWeak: ['No trick worked on you today', 'आज आप पर कोई चाल नहीं चली'], noWeakP: ['Practise again in a month. People forget.', 'एक महीने बाद फिर अभ्यास करें। लोग भूल जाते हैं।'], again: ['Practise again', 'फिर अभ्यास करें'], fix: ['Guard me there', 'वहाँ मेरी सुरक्षा बढ़ाएँ'], risk: ['Our best guess so far for each trick', 'हर चाल के लिए अब तक का हमारा अनुमान'], done: ['Done. KinShield will now ask your family sooner.', 'हो गया। किनशील्ड अब परिवार से जल्दी पूछेगा।'] };
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  const load = () => { try { return JSON.parse(localStorage.getItem(KEY)) || []; } catch { return []; } }, keep = l => { try { localStorage.setItem(KEY, JSON.stringify(l.slice(-60))); } catch { /* still works for this visit */ } };
  let log = load().filter(r => D.TRICKS[r.id]), v = { s: 'start' };
  const say = t => { try { LL.speak(t, H() ? 'hi' : 'en'); } catch { /* no voice on this device */ } }, hush = () => { try { speechSynthesis.cancel(); } catch { /* none */ } };
  function end(kind) { hush(); const x = D.score(kind, v.turn); log.push({ id: v.id, x, at: Date.now() }); keep(log); v = { ...v, s: 'after', kind, x }; draw(); }
  function call() { v = { s: 'call', id: D.next(log), turn: 0, n: (v.n || 0) + 1, lines: [] }; line(); }
  function line() { const t = D.TRICKS[v.id].turns[v.turn]; v.lines.push(['c', T(t.say)]); draw(); say(T(t.say)); }
  function draw() {
    const el = $('#drill'); if (!el) return; $('#drT').textContent = T(X.title); $('#drS').textContent = T(X.sub);
    const K = v.id && D.TRICKS[v.id]; let h;
    if (v.s === 'start') h = `<div class="dr-card"><h3>${T(X.ready)}</h3><p>${T(X.how)}</p><button class="btn primary xl" id="drGo">${T(X.start)}</button></div>`;
    else if (v.s === 'call') { const t = K.turns[v.turn], b = [`<button data-a="give">${esc(T(t.give))}</button>`, `<button data-a="ask">${esc(T(t.ask))}</button>`]; if (v.turn % 2) b.reverse();
      h = `<div class="dr-card dr-call"><p class="dr-top"><span>${T(X.prac)}</span><span>${v.n} / 6</span></p><h3>${esc(T(K.who))}</h3><div class="dr-lines" aria-live="polite">${v.lines.map(([w, s]) => `<p class="${w}">${esc(s)}</p>`).join('')}</div><div class="dr-say">${b.join('')}</div><button class="dr-hang" data-a="hang">${T(X.hang)}</button></div>`; }
    else if (v.s === 'after') h = `<div class="dr-card ${v.kind === 'give' ? 'dr-bad' : v.kind === 'stayed' ? 'dr-mid' : 'dr-ok'}"><h3>${T(v.kind === 'give' ? X.bad : v.kind === 'stayed' ? X.stay : v.turn ? X.late : X.good)}</h3><p>${esc(T(K.tip))}</p><button class="btn ghost xl" id="drGo">${T(v.n < 6 ? X.nextC : X.res)}</button></div>`;
    else { const w = D.weakest(log), all = D.all(log, Date.now()).sort((a, b) => b.risk - a.risk);
      h = `<div class="card dr-card dr-res"><h3>${w ? (H() ? `आप पर सबसे ज़्यादा चलती है: ${T(D.TRICKS[w.id].name)}` : `What works on you: ${T(D.TRICKS[w.id].name).toLowerCase()}`) : T(X.noWeak)}</h3><p>${w ? esc(T(D.TRICKS[w.id].tip)) : T(X.noWeakP)}</p><h4>${T(X.risk)}</h4>${all.map(b => `<div class="dr-bar"><span>${T(D.TRICKS[b.id].name)}</span><i>${b.seen ? `<u style="width:${Math.round(b.risk * 100)}%"></u>` : ''}</i><b>${T(!b.seen ? ['Not tried', 'जाँचा नहीं'] : b.risk > .42 ? ['Likely', 'संभव है'] : b.risk > .3 ? ['Maybe', 'शायद'] : ['Unlikely', 'कम संभव'])}</b></div>`).join('')}
        <div class="row gap wrap">${w ? `<button class="btn primary" id="drFix">${T(X.fix)}</button>` : ''}<button class="btn ghost" id="drGo">${T(X.again)}</button></div></div>`; }
    el.innerHTML = h; el.parentElement.classList.toggle('dr-on', v.s === 'call');
    const go = $('#drGo'); if (go) go.onclick = () => { if (v.s === 'after' && v.n >= 6) { v = { s: 'result' }; draw(); } else { if (v.s === 'result') v = {}; call(); } };
    el.querySelectorAll('[data-a]').forEach(b => b.onclick = () => { const a = b.dataset.a; if (a !== 'ask') return end(a); v.lines.push(['m', b.textContent]); if (v.turn === 2) return end('stayed'); v.turn++; line(); });
    const fix = $('#drFix'); if (fix) fix.onclick = () => { const id = D.weakest(log).id; if (RK.Mandate.tighten(r => D.guard(id, r))) { const p = document.createElement('p'); p.className = 'dr-done'; p.setAttribute('role', 'status'); p.textContent = T(X.done); fix.replaceWith(p); } };
  }
  document.getElementById('langBtn').addEventListener('click', () => setTimeout(draw, 0));
  document.addEventListener('click', e => { if (e.target.closest('[data-go]') && v.s === 'call') { hush(); v = { s: 'start' }; draw(); } });
  draw();
})();
