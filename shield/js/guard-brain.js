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
    let st = { S: G.blank(), asks: [], log: [], chats: {}, prints: [] };
    try { const x = JSON.parse(d.store.getItem(KEY)); if (x && x.S && x.log) st = { chats: {}, prints: [], ...x }; } catch { /* first run, or unreadable: start clean */ }
    const save = () => { st.prints = st.prints.filter(x => now() - x.at < G.T.keep).sort((a, b) => b.hot - a.hot || b.at - a.at).slice(0, 16); st.log = st.log.filter(l => now() - l.at < G.T.keep).slice(0, 60); st.asks = st.asks.filter(a => now() < a.request.exp).slice(0, 10); for (const [k, c] of Object.entries(st.chats)) if (now() - c.at > G.T.keep) delete st.chats[k]; try { d.store.setItem(KEY, JSON.stringify(st)); } catch { /* full: it still works until restarted */ } };
    const note = (k, x = {}) => { st.log.unshift({ k, at: now(), ...x }); };
    const move = e => { st.S = G.event(st.S, e, now()); };
    const top = r => (r.tactics || []).filter(t => !['wording', 'disguise'].includes(t.id))[0], word = r => (top(r) ? top(r).id : null), kindOf = r => ((r.tactics || []).find(t => !['wording', 'disguise', 'bulletin', 'family_script', 'family_warning'].includes(t.id)) || {}).id;

    const name = e => String(e.title || '').replace(/[\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g, '').replace(/^~\s*/, '').trim().slice(0, 60) || '?';
    /** e, from Android: {k:'msg', key, app, title, uri, texts:[{t, at}]} | {k:'call', key, app, title, uri, video, from} | {k:'remote', key, app} | {k:'end', key} */
    async function event(e) {
      const kind = G.kindOf(e.title, e.uri), who = name(e); if (e.k === 'took') { took(e.chat); save(); return watch(); }
      if (e.k === 'msg') for (const { t, at, n } of e.texts || []) {
        const when = Math.min(at || now(), now()), text = String(t || '').slice(0, 6000);
        if ((n || when) <= (seen[e.key] || 0)) continue; seen[e.key] = n || when; // Android shows the same message again whenever the chat changes
        if (d.D && d.D.mine(text)) continue; // our own answer, shown again by the chat app
        if (await answer(text)) continue;
        const parts = d.P && kind === 'number' && !kin(who) ? d.P.all(text) : [], p = parts.length ? d.P.make(text) || parts[0] : null, byNumber = d.alarm && d.alarm.phone(who), known = p && d.alarm && !(byNumber && !byNumber.via) ? d.alarm.script(parts) : null; // a relative may pass a scam message on
        if (known && !byNumber) { d.alarm.learn(who, known); note('script', { who, by: known.by }); warned(); }
        const w = byNumber || known, r = plainly(d.analyze(text), kind, who), hot = r.level === 'danger' || !!w, why = known || (w && w.via) ? 'family_script' : w ? 'family_warning' : word(r);
        if (p) { const bad = hot || !!st.chats[e.chat], had = st.prints.find(x => x.who === who && d.P.same(x.p, p)); if (had) had.hot = had.hot || bad; else st.prints.unshift({ who, at: when, p, hot: bad, app: e.app, ...(kindOf(r) ? { w: kindOf(r) } : {}), ...(parts.length > 1 ? { parts: parts.slice(0, 40) } : {}) }); } // the print, never the words. Kept for a day even if nothing looked wrong: a relative's warning may come later
        if (hot || kind === 'number') d.heard && d.heard.add(text, 'msg', hot);
        if (hot || (r.level === 'careful' && kind === 'number')) { const had = st.S.msgs.length; move({ k: 'msg', kind, who, app: e.app, at: when, n, lvl: hot ? 'danger' : r.level, why }); if (st.S.msgs.length > had || had === 30) note('msg', { who, app: e.app, lvl: hot ? 'danger' : r.level, why }); }
        bait(e, who, kind, text, hot);
      }
      else if (e.k === 'call') { const had = st.S.calls.length; const w = d.alarm && d.alarm.phone(who); move({ ...e, who, kind, ...(w ? { warned: brief(w) } : {}) }); if (st.S.calls.length > had) note('call', { who, app: e.app, video: !!e.video, ...(w ? { warned: w.by || true } : {}) }); }
      else if (e.k === 'remote') { const had = st.S.remote.length; move(e); if (st.S.remote.length > had) note('remote', { app: e.app }); }
      else if (e.k === 'end' || e.k === 'sync') move(e);
      save(); return watch();
    }
    const watch = () => G.watch(st.S, now()), prints = () => st.prints.filter(x => now() - x.at < G.T.keep);

    /* ---------- the Decoy (decoy-core.js): it answers a scammer in the owner's place ---------- */
    // due: chats with an answer to send, and when. people: a chat that needs a person, to be shown once
    let due = {}, people = null;
    const decoy = () => { try { const x = JSON.parse(d.store.getItem('ks.decoy')); return x && x.on && d.D ? x : null; } catch { return null; } }; // off unless the owner switched it on; read each time, so off means off at once
    const talking = () => st.S.calls.some(c => c.to == null) || st.S.remote.length > 0; // someone has the owner's ear or screen: a message now would give it away
    const ended = (c, why) => { c.end = { why, at: now(), people: false }; note('decoy-end', { who: c.who, why, got: d.D.count(c) }); };
    /** Only a scam, only from a number that isn't saved, only in a one-to-one chat Android lets us answer. */
    function bait(e, who, kind, text, hot) {
      const o = decoy(); if (!o || !e.can || e.group || kind !== 'number' || !e.chat) return;
      let c = st.chats[e.chat]; const r = d.D.read(text), human = r.human; if (!c && !hot && !(human && (r.money || human === 'hostage'))) return; // one alarming word in an ordinary message is not a scam
      if (!c) { c = { ...d.D.blank(who, now(), Math.floor(now() / 1000)), app: e.app }; if (!human) note('decoy', { who }); }
      if (c.end) return; if ((o.stop || {})[e.chat] >= c.from) { st.chats[e.chat] = c; return ended(c, 'owner'); }
      c = st.chats[e.chat] = { ...d.D.hear(c, text, now()), app: e.app }; delete due[e.chat];
      if (c.end) { note('decoy-people', { who, why: c.end.why }); if (c.end.people) people = { act: 'people', now: now(), reasons: [{ k: 'people', who, app: e.app, at: now(), why: c.end.why }] }; return; }
      due[e.chat] = now() + (d.D.next(c, now()).wait || 0);
    }
    /** The wait is over. Decide again, with everything that has happened since, and return the words to send, or null. */
    function reply(chat) {
      const o = decoy(), c = st.chats[chat]; delete due[chat]; if (!o || !c || c.end || !c.asks.length) return null; // nothing new to answer
      if ((o.stop || {})[chat] >= c.from) { ended(c, 'owner'); save(); return null; } if (talking()) { save(); return null; }
      const r = d.D.next(c, now()); st.chats[chat] = { ...r.chat, app: c.app }; if (r.end) { note('decoy-end', { who: c.who, why: r.end, got: d.D.count(c) }); save(); return null; }
      if (!d.D.mine(r.say)) return null; save(); return r.say;
    }
    /** The owner opened the chat: it is theirs again. */
    const took = chat => { const c = st.chats[chat]; delete due[chat]; if (c && !c.end) ended(c, 'owner'); };
    const waits = () => Object.entries(due).map(([chat, t]) => ({ chat, wait: Math.max(0, t - now()) }));
    const needsPeople = () => { const p = people; people = null; if (p) { const c = (d.family ? d.family() : {}).checker, why = p.reasons[0].why; p.dial = { despair: '14416', violence: '112', blackmail: '1930' }[why] || (c ? '' : '1930'); p.checker = c && !p.dial ? { name: c.name, phone: c.phone } : null; } return p; }; // who to call depends on what it is: nobody should have to tell family about blackmail first

    /** The phone is ringing, and the family has warned about this very number: the one moment when the whole scam can still not happen. null for any other call. */
    function ring(e) {
      const who = name(e), w = d.alarm && G.kindOf(e.title, e.uri) === 'number' && d.alarm.phone(who); if (!w) return null;
      const c = (d.family ? d.family() : {}).checker; note('ring', { who }); save();
      return { act: 'ring', now: now(), reasons: [{ k: 'ring', who, app: e.app, at: now(), warned: brief(w) }], checker: c ? { name: c.name, phone: c.phone } : null };
    }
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
      const r = v.reasons[0], val = { app, k: r.k, who: r.who || r.app, mins: Math.round((r.talk || 0) / 6e4), video: !!r.video, ...(r.warned || /^family_/.test(r.why || '') ? { warned: true } : {}) };
      const made = await M.makeChange(await d.sign(), 'guard', val, { from: f.me, now: now(), wait: G.T.wait, ret: d.ret });
      st.asks.unshift({ request: { ...made.request, exp: now() + M.REQ_TTL }, hash: made.hash, ids: v.reasons.map(x => x.id) }); note('asked', { who: f.checker.name, token: made.token }); save();
      return { token: made.token, val, checker: f.checker };
    }
    // a son who writes "don't pay scam@ybl" is not the scammer
    const plainly = (r, kind, who) => (r.listed && (kind === 'saved' || kin(who)) ? { ...r, level: r.unlisted, tactics: r.tactics.filter(t => t.id !== 'bulletin') } : r.warned && kind === 'saved' ? { ...r, level: r.unwarned, tactics: r.tactics.filter(t => t.id !== 'family_warning' && t.id !== 'family_script') } : r);
    const brief = w => ({ by: w.by, hop: w.hop, ...(w.via ? { via: 1 } : {}) }), end10 = s => String(s || '').replace(/\D/g, '').slice(-10), kin = who => { const f = d.family ? d.family() : {}, t = end10(who); return t.length === 10 && [...(f.people || (f.checker ? [f.checker] : [])).map(p => p.phone), ...(f.phones || [])].some(p => end10(p) === t); };
    /** A new scam bulletin. Was one of its scripts sent to this phone earlier today? */
    function news(r) {
      note('bulletin', { n: r.n, no: r.no });
      for (const x of st.prints) if (!kin(x.who) && d.bulletin.match([x.p, ...(x.parts || [])])) move({ k: 'msg', kind: 'number', who: x.who, app: x.app || '', at: x.at, n: 'b' + x.at, lvl: x.hot ? 'danger' : 'careful', why: 'bulletin' });
      save();
    }
    /** What is already going on with a number that has just turned out to be a known scammer's */
    const warned = () => { const whos = {}; for (const x of [...st.S.calls, ...st.S.msgs]) { const w = d.alarm.phone(x.who); if (w) whos[x.who] = brief(w); } move({ k: 'warn', whos }); };
    /** A signed warning from someone in the family. Taken in at once, even in the middle of a call with that very scammer. */
    async function warning(token) {
      if (!d.alarm) return false; const f = d.family ? d.family() : {}, r = await d.alarm.accept(token, f.people || (f.checker ? [f.checker] : []), f.phones || []); if (!r.ok) return false;
      if (r.off) { note('calm', { who: r.by }); save(); return true; }
      for (const x of st.prints) { const s = d.alarm.phone(x.who) ? null : d.alarm.script([x.p, ...(x.parts || [])]); if (s) { d.alarm.learn(x.who, s); note('script', { who: x.who, by: s.by }); } } // the same script reached this phone earlier today
      warned(); if (r.n) note('alarm', { who: r.by, n: r.n }); save(); return true;
    }
    /** Is this message the checker's signed answer to something this phone asked? */
    async function answer(text) {
      if (d.bulletin && d.bulletin.offer && /kb1\./.test(text)) { const r = await d.bulletin.offer(text); if (r.ok) { if (r.fresh) news(r); return true; } }
      const token = M.extract(text); if (token && token.startsWith('alm.')) return warning(token);
      if (token && token.startsWith('wit.')) { if (!d.record) return false; const f = d.family ? d.family() : {}, r = await d.record.witness(token, f.people || []); if (r.ok) { note('witness', { who: r.by }); save(); } return r.ok; } if (!token || !token.startsWith('dec.')) return false;
      const c = (d.family ? d.family() : {}).checker; if (!c || !st.asks.length) return false;
      const r = await M.readDecision(token, c.alg, c.pub, st.asks, now()); if (!r.ok) return false;
      r.pending.used = true;
      if (r.approve) { move({ k: 'family', ids: r.pending.ids }); st.asks = []; } else r.pending.refused = true;
      // the signed answer itself is kept, in case it is needed as proof
      note(r.approve ? 'family-yes' : 'family-no', { who: c.name, token, alg: c.alg, pub: c.pub }); save(); return true;
    }
    return { event, prints, reply, waits, needsPeople, chats: () => st.chats, ring, opened, look, said, ask, answer, watch, log: () => st.log, clear() { st = { S: G.blank(), asks: [], log: [], chats: {}, prints: [] }; d.store.removeItem(KEY); } };
  }
  if (typeof module !== 'undefined' && module.exports) { module.exports = make; return; }
  const RK = root.RK; RK.guardBrain = make;

  /** What the relative reads, both in the message and on KinShield's own screen. */
  RK.guardWhy = (v, hi) => { const T = (en, h) => (hi ? h : en), call = v.video ? T('video call', 'वीडियो कॉल') : T('call', 'कॉल');
    if (v.warned && v.warned.via && v.k !== 'remote') return T(`${v.who} is using the same script as a scammer the family warned about`, `${v.who} वही बातें कह रहा है, जिनसे परिवार सावधान कर चुका है`);
    if (v.warned && v.k !== 'remote') return T(`${v.who} got in touch, a scammer the family already warned about`, `${v.who} ने संपर्क किया, इस ठग से परिवार पहले ही सावधान कर चुका है`);
    return v.k === 'remote' ? T(`${v.who} is running and can share the screen`, `${v.who} चल रहा है और स्क्रीन दिखा सकता है`) : v.k === 'msg' ? T(`${v.who} sent a message that looks like a scam`, `${v.who} ने ठगी जैसा मैसेज भेजा`) : T(`${v.mins} min ${call} with ${v.who}, a number not saved`, `${v.who} से ${v.mins} मिनट की ${call}, नंबर सेव नहीं है`); };
  RK.guardAsk = (m, hi) => (hi ? `किनशील्ड: मैं ${m.val.app} खोलना चाहता/चाहती हूँ और मेरे फ़ोन ने मुझे रोका है। ${RK.guardWhy(m.val, true)}। कृपया मुझे फ़ोन करें, फिर यह खोलें:` : `KinShield stopped me before I opened ${m.val.app}. ${RK.guardWhy(m.val, false)}. Please call me, then open this:`);

  /** On a real phone: this phone's own key and family, straight from Family Mandate's storage. */
  RK.guardHere = (now, store = root.localStorage) => make({ G: RK.GuardCore, M: RK.Mandate, D: RK.Decoy, P: RK.Print, analyze: t => RK.analyzeText(t, 'message'), bulletin: RK.bulletin, heard: RK.Heard, record: RK.Record && RK.Record({ store, now }), alarm: RK.Alarm && RK.Alarm({ store, now, record: RK.Record && RK.Record({ store, now }) }), store, now,
    ret: (document.querySelector('meta[name="rk-public"]') || {}).content || 'https://akshatinnovate-png.github.io/KinShield/app.html',
    family() { try { const f = JSON.parse(store.getItem('rk.fm')); return { me: f.me.name || 'Family member', checker: f.elder.checker, people: [f.elder.checker, ...(f.protects || [])].filter(Boolean), phones: [f.me.phone] }; } catch { return {}; } },
    sign: () => new Promise((ok, bad) => { const r = indexedDB.open('rk-fm', 1); r.onerror = () => bad(r.error); r.onupgradeneeded = () => r.result.createObjectStore('keys');
      r.onsuccess = () => { const q = r.result.transaction('keys').objectStore('keys').get('me'); q.onsuccess = () => (q.result ? ok(q.result) : bad(new Error('no key'))); q.onerror = () => bad(q.error); }; }) });
})(typeof window !== 'undefined' ? window : globalThis);
