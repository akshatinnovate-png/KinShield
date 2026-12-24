/* guard.html inside the Android app. #brain has no screen and decides; #show draws what it decided. */
(function () {
  'use strict';
  const N = window.GuardNative; if (!N) return;
  const now = () => +N.now(), hi = (() => { try { return JSON.parse(localStorage.getItem('rk.set')).lang === 'hi'; } catch { return false; } })();
  document.documentElement.lang = hi ? 'hi' : 'en';
  if (location.hash === '#show') {
    let tick = null, was = ''; const show = () => { const v = JSON.parse(N.view()), same = RK.guardSame(v); if (same === was) return; was = same; document.body.style.background = v.act === 'stop' ? '#b92612' : '#ffbf1f'; tick = RK.guardScreen(document.getElementById('g'), v, a => N.act(a), { hi, now }); };
    window.KG = { show }; show(); setInterval(() => tick && tick(), 500); return;
  }
  const B = RK.guardHere(now), digits = s => String(s || '').replace(/\D/g, ''); let line = Promise.resolve();
  const DO = {
    async event(e) { await B.event(e); return { watch: B.watch(), view: B.look() }; },
    opened: a => ({ view: B.opened(a.app) }),
    async ask(a) {
      const m = await B.ask(a.app).catch(() => null), v = B.look(a.app); if (!m) return { view: v };
      const base = document.querySelector('meta[name="rk-public"]').content, text = RK.guardAsk(m, hi);
      return { view: v, open: 'https://wa.me/' + digits(m.checker.phone) + '?text=' + encodeURIComponent(text + '\n' + base + '#fm=' + m.token) };
    },
  };
  for (const a of ['no', 'yes', 'wait']) DO[a] = x => ({ view: B.said(a, x.app) });
  // one at a time, in the order they happened
  window.KG = { call(id, fn, arg) { line = line.then(() => DO[fn](JSON.parse(arg))).then(r => N.done(id, JSON.stringify(r)), () => N.done(id, JSON.stringify({ watch: B.watch(), view: B.look() }))); } };
  N.ready();
})();
