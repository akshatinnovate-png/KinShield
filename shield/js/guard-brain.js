/* KinShield Guard: what turns the phone's notifications into guard-core events.
   Every message is read by the same checker as the rest of the app, on this phone, and then forgotten. What stays, for a day:
   who sent it, when, and how it scored. UPI IDs a stranger sent go to Heard, so Origin Check knows a payee was not the owner's idea.
   A relative's signed answer is recognised in the notification itself, so the phone opens up without anyone copying a link. */
(function (root) {
  'use strict';
  const KEY = 'ks.guard';
  /** d: { G, M, analyze, heard, store, now, sign(): identity, family(): {me, checker} } */
  function make(d) {
    const { G, M } = d, now = d.now || Date.now, seen = {};
    let st = { S: G.blank(), asks: [], log: [] };
    try { const x = JSON.parse(d.store.getItem(KEY)); if (x && x.S && x.log) st = x; } catch { /* first run, or unreadable: start clean */ }
    const save = () => { st.log = st.log.filter(l => now() - l.at < G.T.keep).slice(0, 60); st.asks = st.asks.filter(a => now() < a.request.exp).slice(0, 10); try { d.store.setItem(KEY, JSON.stringify(st)); } catch { /* full: it still works until restarted */ } };
    const note = (k, x = {}) => { st.log.unshift({ k, at: now(), ...x }); };
    const move = e => { st.S = G.event(st.S, e, now()); };
    const top = r => (r.tactics || []).filter(t => t.id !== 'wording')[0], word = r => (top(r) ? top(r).id : null);

    /** e, from Android: {k:'msg', key, app, title, uri, texts:[{t, at}]} | {k:'call', key, app, title, uri, video, from} | {k:'remote', key, app} | {k:'end', key} */
    async function event(e) {
      const kind = G.kindOf(e.title, e.uri), who = String(e.title || '').replace(/[\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g, '').replace(/^~\s*/, '').trim().slice(0, 60) || '?';
      if (e.k === 'msg') for (const { t, at, n } of e.texts || []) {
        const when = Math.min(at || now(), now()), text = String(t || '').slice(0, 6000);
        if ((n || when) <= (seen[e.key] || 0)) continue; seen[e.key] = n || when; // Android shows the same message again whenever the chat changes
        if (await answer(text)) continue;
        const r = d.analyze(text), hot = r.level === 'danger';
        if (hot || kind === 'number') d.heard && d.heard.add(text, 'msg', hot);
        if (hot || (r.level === 'careful' && kind === 'number')) { const had = st.S.msgs.length; move({ k: 'msg', kind, who, app: e.app, at: when, n, lvl: r.level, why: word(r) }); if (st.S.msgs.length > had || had === 30) note('msg', { who, app: e.app, lvl: r.level, why: word(r) }); }
      }
      else if (e.k === 'call') { const had = st.S.calls.length; move({ ...e, who, kind }); if (st.S.calls.length > had) note('call', { who, app: e.app, video: !!e.video }); }
      else if (e.k === 'remote') { const had = st.S.remote.length; move(e); if (st.S.remote.length > had) note('remote', { app: e.app }); }
      else if (e.k === 'end' || e.k === 'sync') move(e);
      save(); return watch();
    }
    const watch = () => G.watch(st.S, now());

    /** A payment app came to the front. Returns what to show, or { act: 'quiet' }. */
    function opened(app) {
      move({ k: 'opened' }); const v = look(app);
      if (v.act !== 'quiet' && !(st.log[0] && st.log[0].k === v.act && now() - st.log[0].at < 6e4)) note(v.act, { app });
      save(); return v;
    }
    function look(app) {
      const v = G.verdict(st.S, now()), f = d.family ? d.family() : {}, a = st.asks[0];
      return { act: v.act, app, now: now(), reasons: v.reasons.slice(0, 4), until: v.act === 'stop' ? G.until(st.S, now()) : null, checker: f.checker ? { name: f.checker.name, phone: f.checker.phone } : null, asked: !!a, refused: !!(a && a.refused) };
    }
    /** The owner answered. a: 'no' (not because of them), 'yes' (they asked me to), 'wait' (go on after the wait). */
    function said(a, app) {
      if (a === 'wait') move({ k: 'wait' }); else { move({ k: 'said', yes: a === 'yes' }); if (a === 'yes') move({ k: 'opened' }); }
      const v = look(app); note('said', { a, let: v.act === 'quiet' }); save(); return v;
    }

    /** Ask the family checker. Returns the signed request to send them. */
    async function ask(app) {
      const f = d.family(), v = G.verdict(st.S, now()); if (!f.checker || v.act === 'quiet') return null;
      const r = v.reasons[0], val = { app, k: r.k, who: r.who || r.app, mins: Math.round((r.talk || 0) / 6e4), video: !!r.video };
      const made = await M.makeChange(await d.sign(), 'guard', val, { from: f.me, now: now(), wait: G.T.wait, ret: d.ret });
      st.asks.unshift({ request: { ...made.request, exp: now() + M.REQ_TTL }, hash: made.hash, ids: v.reasons.map(x => x.id) }); note('asked', { who: f.checker.name }); save();
      return { token: made.token, val, checker: f.checker };
    }
    /** Is this message the checker's signed answer to something this phone asked? */
    async function answer(text) {
      const token = M.extract(text); if (!token || !token.startsWith('dec.')) return false;
      const c = (d.family ? d.family() : {}).checker; if (!c || !st.asks.length) return false;
      const r = await M.readDecision(token, c.alg, c.pub, st.asks, now()); if (!r.ok) return false;
      r.pending.used = true;
      if (r.approve) { move({ k: 'family', ids: r.pending.ids }); st.asks = []; } else r.pending.refused = true;
      note(r.approve ? 'family-yes' : 'family-no', { who: c.name }); save(); return true;
    }
    return { event, opened, look, said, ask, answer, watch, log: () => st.log, clear() { st = { S: G.blank(), asks: [], log: [] }; d.store.removeItem(KEY); } };
  }
  if (typeof module !== 'undefined' && module.exports) { module.exports = make; return; }
  const RK = root.RK; RK.guardBrain = make;

  /** What the relative reads, both in the message and on KinShield's own screen. */
  RK.guardWhy = (v, hi) => { const T = (en, h) => (hi ? h : en), call = v.video ? T('video call', 'वीडियो कॉल') : T('call', 'कॉल');
    return v.k === 'remote' ? T(`${v.who} is running and can share the screen`, `${v.who} चल रहा है और स्क्रीन दिखा सकता है`) : v.k === 'msg' ? T(`${v.who} sent a message that looks like a scam`, `${v.who} ने ठगी जैसा मैसेज भेजा`) : T(`${v.mins} min ${call} with ${v.who}, a number not saved`, `${v.who} से ${v.mins} मिनट की ${call}, नंबर सेव नहीं है`); };
  RK.guardAsk = (m, hi) => (hi ? `किनशील्ड: मैं ${m.val.app} खोलना चाहता/चाहती हूँ और मेरे फ़ोन ने मुझे रोका है। ${RK.guardWhy(m.val, true)}। कृपया मुझे फ़ोन करें, फिर यह खोलें:` : `KinShield stopped me before I opened ${m.val.app}. ${RK.guardWhy(m.val, false)}. Please call me, then open this:`);

  /** On a real phone: this phone's own key and family, straight from Family Mandate's storage. */
  RK.guardHere = (now, store = root.localStorage) => make({ G: RK.GuardCore, M: RK.Mandate, analyze: t => RK.analyzeText(t, 'message'), heard: RK.Heard, store, now,
    ret: (document.querySelector('meta[name="rk-public"]') || {}).content || 'https://akshatinnovate-png.github.io/KinShield/app.html',
    family() { try { const f = JSON.parse(store.getItem('rk.fm')); return { me: f.me.name || 'Family member', checker: f.elder.checker }; } catch { return {}; } },
    sign: () => new Promise((ok, bad) => { const r = indexedDB.open('rk-fm', 1); r.onerror = () => bad(r.error); r.onupgradeneeded = () => r.result.createObjectStore('keys');
      r.onsuccess = () => { const q = r.result.transaction('keys').objectStore('keys').get('me'); q.onsuccess = () => (q.result ? ok(q.result) : bad(new Error('no key'))); q.onerror = () => bad(q.error); }; }) });
})(typeof window !== 'undefined' ? window : globalThis);
