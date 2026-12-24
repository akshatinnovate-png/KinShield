/* KinShield Guard: when to step in front of a payment app.
   It knows four things about this phone: which messages looked like a scam, who is on the line, whether another
   app can see the screen, and whom the family has warned about. It never holds the words of a message. No screens, no storage and no clock in here, so every
   situation it can get into can be tested (tests/guard.test.cjs walks through all of them).
     ask   one question: is this payment because of them?
     stop  someone is working on this person right now. Only hanging up and waiting, or a relative's signature, gets past it. */
(function (root) {
  'use strict';
  const MIN = 6e4;
  const T = { danger: 120 * MIN, careful: 15 * MIN, some: 3 * MIN, long: 20 * MIN, video: 10 * MIN, after: 15 * MIN, longAfter: 30 * MIN, gap: 180 * MIN, wait: 10 * MIN, breath: 2 * MIN, pass: 15 * MIN, keep: 1440 * MIN };
  const RANK = { quiet: 0, ask: 1, stop: 2 };
  const blank = () => ({ msgs: [], calls: [], remote: [], said: {}, hold: null, free: null });

  /** Who is this, from what a notification shows? number: not in the contacts. sender: a business name like AD-HDFCBK. */
  function kindOf(title, uri) {
    const t = String(title || '').replace(/[\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g, '').trim();
    if (/^content:\/\/com\.android\.contacts\//.test(uri || '')) return 'saved';
    if (/^~/.test(t) || /^\+?[\d\s().-]{7,}$/.test(t)) return 'number';
    if (/^[A-Z]{2}-[A-Z0-9]{3,9}(?:-[A-Z])?$/i.test(t)) return 'sender';
    return t ? 'saved' : 'number'; // Android and WhatsApp show the number itself when they have no name for it
  }

  /** Something happened. Returns the new state; the old one is left alone. */
  function event(S0, e, now) {
    const S = JSON.parse(JSON.stringify(S0)), young = x => now - (x.to == null ? (x.at || now) : x.to) < T.keep;
    S.msgs = S.msgs.filter(young); S.calls = S.calls.filter(young); S.remote = S.remote.filter(young);
    if (e.k === 'msg' && (e.lvl === 'danger' || (e.lvl === 'careful' && e.kind === 'number'))) {
      const id = `m:${e.who}:${e.n || Math.min(e.at || now, now)}`; if (S.msgs.some(m => m.id === id)) return S; // the phone restarted and showed it again
      S.msgs = [{ id, who: e.who, app: e.app, at: Math.min(e.at || now, now), lvl: e.lvl, why: e.why || null }, ...S.msgs].slice(0, 30);
    } else if (e.k === 'call' && e.kind === 'number' && !S.calls.some(c => c.key === e.key && c.to == null)) {
      S.calls = [{ key: e.key, who: e.who, app: e.app, video: !!e.video, from: Math.min(e.from || now, now), to: null, ...(e.warned ? { warned: e.warned } : {}) }, ...S.calls].slice(0, 30);
    } else if (e.k === 'call') { for (const c of S.calls) if (c.key === e.key && c.to == null && e.video) c.video = true; } // a voice call that became a video call
    else if (e.k === 'warn') { // the family's warning arrived while this was already going on. whos: { name as shown: who warned }
      for (const c of S.calls) if (e.whos[c.who]) c.warned = e.whos[c.who]; for (const m of S.msgs) if (e.whos[m.who]) { m.lvl = 'danger'; m.why = e.whos[m.who].via ? 'family_script' : 'family_warning'; }
    }
    else if (e.k === 'end') { for (const c of S.calls) if (c.key === e.key && c.to == null) c.to = now; S.remote = S.remote.filter(r => r.key !== e.key); }
    else if (e.k === 'sync') { for (const c of S.calls) if (c.to == null && !e.keys.includes(c.key)) c.to = now; S.remote = S.remote.filter(x => e.keys.includes(x.key)); } // after a restart: only what is still there is live
    else if (e.k === 'remote' && !S.remote.some(r => r.key === e.key)) S.remote.push({ key: e.key, app: e.app, at: now });
    else if (e.k === 'said') { for (const r of verdict(S, now).reasons) if (r.act === 'ask') S.said[r.id] = e.yes ? 'yes' : 'no'; }
    else if (e.k === 'opened') { // the payment app came to the front
      const stops = verdict(S, now).reasons.filter(r => r.act === 'stop').map(r => r.id);
      if (!stops.length) S.hold = null;
      else if (!S.hold || stops.some(id => !S.hold.ids.includes(id))) S.hold = { at: now, ids: stops };
    } else if (e.k === 'wait') { // the person asks to go on by themselves
      const t = verdict(S, now).act === 'stop' ? until(S, now) : null; if (t != null && now >= t) { S.free = { ids: verdict(S, now).reasons.map(r => r.id), until: now + T.pass }; S.hold = null; }
    } else if (e.k === 'family') { S.free = { ids: e.ids, until: now + T.pass }; S.hold = null; } // the signature was checked before this
    const ids = new Set(reasons(S, now).map(r => r.id)); for (const id of Object.keys(S.said)) if (!ids.has(id)) delete S.said[id];
    return S;
  }

  /** Everything worth saying about this moment, before anyone's answers are taken into account. */
  function reasons(S, now) {
    const out = [], people = {};
    for (const m of S.msgs) if (now - m.at < (m.lvl === 'danger' ? T.danger : T.careful)) out.push({ id: m.id, act: 'ask', k: 'msg', who: m.who, app: m.app, at: m.at, why: m.why, lvl: m.lvl });
    const hot = out.filter(r => r.lvl === 'danger');
    for (const c of S.calls) if (now - (c.to == null ? now : c.to) < T.gap) (people[c.who] = people[c.who] || []).push(c);
    for (const [who, cs] of Object.entries(people)) { // hanging up and ringing again does not start from zero
      const live = cs.some(c => c.to == null), talk = cs.reduce((s, c) => s + (c.to == null ? now : c.to) - c.from, 0), video = cs.some(c => c.video);
      const end = live ? now : Math.max(...cs.map(c => c.to)), first = Math.min(...cs.map(c => c.from)), base = { k: 'call', who, app: cs[0].app, live, talk, video, end };
      const warned = (cs.find(c => c.warned) || {}).warned; // this number has already cheated someone close: no minutes to wait for
      if (warned && (live || now - end < T.after)) { out.push({ ...base, id: `w:${who}:${first}`, act: 'stop', warned }); if (!live) continue; }
      if (talk >= (video ? T.video : T.long) && now - end < T.longAfter) out.push({ ...base, id: `c:${who}:${first}:long`, act: 'stop' });
      else if (talk >= T.some && now - end < T.after) out.push({ ...base, id: `c:${who}:${first}`, act: 'ask' });
      if (live && hot.length) out.push({ ...base, id: `b:${who}:${hot[0].id}`, act: 'stop', k: 'both', why: hot[0].why, msg: hot[0].who });
    }
    for (const r of S.remote) out.push({ id: 'r:' + r.key, act: 'stop', k: 'remote', app: r.app, live: true });
    return out;
  }

  /** quiet, ask or stop, with the reasons, strongest first. */
  function verdict(S, now) {
    const freed = S.free && now < S.free.until ? S.free.ids : [];
    const rs = reasons(S, now).filter(r => !freed.includes(r.id) && !(r.act === 'ask' && S.said[r.id] === 'no')).map(r => (S.said[r.id] === 'yes' ? { ...r, act: 'stop', told: true } : r))
      .sort((a, b) => RANK[b.act] - RANK[a.act]);
    return { act: rs.length ? rs[0].act : 'quiet', reasons: rs };
  }

  /** When may the person go on without a relative? null while they are still on the line or the screen is shared. */
  function until(S, now) {
    const rs = verdict(S, now).reasons.filter(r => r.act === 'stop');
    if (!rs.length) return now;
    if (rs.some(r => r.live)) return null;
    return Math.max(S.hold ? S.hold.at : now, ...rs.map(r => r.end || 0)) + (rs.every(r => r.k === 'call' && !r.told && !r.warned) && !reasons(S, now).some(r => r.lvl === 'danger') ? T.breath : T.wait);
  }

  /** How long the phone still needs to look at which app is in front. 0 means it does not look at all. */
  function watch(S, now) {
    const ends = [...S.msgs.map(m => m.at + (m.lvl === 'danger' ? T.danger : T.careful)), ...S.calls.map(c => (c.to == null ? now + T.keep : c.to + T.longAfter)), ...S.remote.map(() => now + T.keep)].filter(t => t > now);
    return ends.length ? Math.max(...ends) : 0;
  }

  const api = { T, RANK, blank, kindOf, event, reasons, verdict, until, watch };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else (root.RK = root.RK || {}).GuardCore = api;
})(typeof window !== 'undefined' ? window : globalThis);
