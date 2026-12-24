/* guard.html inside the Android app. It has no screen: it decides, and hands Android the words to show. */
(function () {
  'use strict';
  const N = window.GuardNative; if (!N) return;
  const now = () => +N.now(), hi = (() => { try { return JSON.parse(localStorage.getItem('rk.set')).lang === 'hi'; } catch { return false; } })();
  document.documentElement.lang = hi ? 'hi' : 'en';
  const B = RK.guardHere(now), digits = s => String(s || '').replace(/\D/g, ''); let line = Promise.resolve();
  const view = (v, app) => { if (v && v.act !== 'quiet') { v.app = v.app || app || ''; v.say = RK.guardWords(v, { hi, now }); } return v; };
  const DO = {
    async event(e) { await B.event(e); const p = B.needsPeople(); return { watch: B.watch(), view: view(B.look(e.front), e.front), decoy: B.waits(), people: p ? view(p) : undefined }; },
    reply: a => ({ say: B.reply(a.chat) || '' }),
    ring: e => ({ view: view(B.ring(e)) }),
    opened: a => ({ view: view(B.opened(a.app), a.app) }),
    async ask(a) {
      const m = await B.ask(a.app).catch(() => null), v = view(B.look(a.app), a.app); if (!m) return { view: v };
      const base = document.querySelector('meta[name="rk-public"]').content, text = RK.guardAsk(m, hi);
      return { view: v, open: 'https://wa.me/' + digits(m.checker.phone) + '?text=' + encodeURIComponent(text + '\n' + base + '#fm=' + m.token) };
    },
  };
  for (const a of ['no', 'yes', 'wait']) DO[a] = x => ({ view: view(B.said(a, x.app), x.app) });
  // one at a time, in the order they happened
  window.KG = { call(id, fn, arg) { line = line.then(() => DO[fn](JSON.parse(arg))).then(r => N.done(id, JSON.stringify(r)), () => N.done(id, JSON.stringify({ watch: B.watch(), view: view(B.look()) }))); } };
  N.ready();
})();
