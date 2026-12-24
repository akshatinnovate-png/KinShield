/* The sealed record: proof of pressure that a victim can hand to any bank.
   RBI counts a payment made "under coercion or duress" as fraud from 1 January 2027 (RBI/2026-27/167), and a PIN log cannot show pressure. This can.
     write   When a case opens, what Guard noticed is copied in: who called and for how long, which messages, every stop, every answer from family.
             Then what the owner says and does. Each line carries the fingerprint of everything before it, so no line can be changed, moved or removed later.
     witness The warning to the family carries only that fingerprint. A relative's phone signs when it received it. From then on, not even the owner can rewrite those lines.
     check   Anyone with the file can check it, offline, without trusting us: verify() here and core/kinshield/record.py must give identical answers.
   The words of messages are never in it. It shows what a phone noted and when, not that the owner tells the truth, and it says so. */
(function (root) {
  'use strict';
  const node = typeof module !== 'undefined' && module.exports, M = node ? require('./mandate-core.js') : root.RK.Mandate, KEY = 'ks.record', WITS = 'ks.recwit', HELD = 'ks.held', DAY = 864e5, MIN = 6e4;
  const link = (h, line) => M.sha256(h + '\n' + line), isInt = Number.isSafeInteger, str = (v, n = 200) => typeof v === 'string' && v.length <= n, plain = o => !!o && typeof o === 'object' && !Array.isArray(o);

  /* ---------- on the phone ---------- */
  function make(d) {
    const now = d.now || Date.now, get = (k, x) => { try { return JSON.parse(d.store.getItem(k)) ?? x; } catch { return x; } }, put = (k, v) => { try { d.store.setItem(k, JSON.stringify(v)); return true; } catch { return false; } };
    const load = () => { const r = get(KEY, null); return r && Array.isArray(r.lines) && Array.isArray(r.heads) && r.lines.length === r.heads.length ? r : null; };
    let line = Promise.resolve(); const turn = f => (line = line.then(f, f)); // one at a time: two lines must never claim the same place
    async function write(items) { // [{ k, at, …, id }]: the same id with the same content is written once
      const r = load() || { lines: [], heads: [], seen: {} };
      if (!r.lines.length) items = [{ k: 'open', n: M.randomId(18), at: now() }, ...items]; // the random part keeps anyone from guessing the content from its fingerprint
      for (const x of items) {
        const { id, ...e } = x, s = JSON.stringify(e); if (id) { const same = JSON.stringify({ ...e, at: 0 }); if (r.seen[id] === same) continue; r.seen[id] = same; }
        if (r.lines.length >= 400) break; r.heads.push(await link(r.heads.at(-1) || '', s)); r.lines.push(s);
      }
      put(KEY, r); return r;
    }
    return {
      add: (k, x = {}, id) => turn(() => write([{ k, at: now(), ...x, id }])),
      /** Copy in what this phone noticed in the last day. guard: ks.guard, family: rk.fm. Safe to call again and again. */
      gather: (guard, family) => turn(() => {
        const S = (guard && guard.S) || {}, out = [], c = family && family.elder && family.elder.checker, young = t => now() - t < DAY;
        for (const x of S.calls || []) if (young(x.from)) out.push({ k: 'call', c: x.key + '@' + x.from, at: x.from, who: x.who, app: x.app, video: !!x.video, to: x.to, ...(x.warned ? { warned: 1 } : {}), id: 'c' + x.key + x.from });
        for (const x of S.msgs || []) if (young(x.at)) out.push({ k: 'msg', at: x.at, who: x.who, app: x.app, lvl: x.lvl, why: x.why || '', id: 'm' + x.id });
        for (const x of S.remote || []) out.push({ k: 'remote', at: x.at, app: x.app, id: 'r' + x.key + x.at });
        for (const l of (guard && guard.log) || []) if (young(l.at)) {
          if (l.k === 'stop' || l.k === 'ask') out.push({ k: 'guard', at: l.at, act: l.k, app: l.app || '', id: 'g' + l.k + l.at }); if (l.k === 'said') out.push({ k: 'said', at: l.at, a: l.a, id: 's' + l.at });
          if (l.token && l.k === 'asked') out.push({ k: 'asked', at: l.at, who: l.who, req: l.token, id: 'q' + l.at }); if (l.token && l.pub) out.push({ k: 'answer', at: l.at, who: l.who, dec: l.token, alg: l.alg, pub: l.pub, id: 'a' + l.at });
        }
        for (const x of (guard && guard.prints) || []) if (x.hot && young(x.at)) out.push({ k: 'script', at: x.at, who: x.who, p: x.p, ...(x.w ? { w: x.w } : {}), id: 'n' + x.at + x.p.slice(0, 16) }); // the print of a script, not its words
        for (const c of Object.values((guard && guard.chats) || {})) if (young(c.at) && c.turns) { // what a scammer gave away to the Decoy
          for (const g of c.got) out.push({ k: 'got', at: g.at, who: c.who, f: g.f, v: g.v, id: 'w' + c.from + g.f + g.v }); out.push({ k: 'decoy', at: c.at, who: c.who, app: c.app || '', from: c.from, n: c.turns, id: 'y' + c.from });
        }
        for (const p of (family && family.elder && family.elder.pending) || []) if (p.token && young(p.request.at)) { // payments KinShield itself was holding
          out.push({ k: 'asked', at: p.request.at, who: c ? c.name : '', req: p.token, id: 'p' + p.request.id }); if (p.dec && c) { const e = M.open(p.dec); out.push({ k: 'answer', at: e ? e.body.at : now(), who: c.name, dec: p.dec, alg: c.alg, pub: c.pub, id: 'd' + p.request.id }); }
        }
        return write(out.sort((a, b) => a.at - b.at));
      }),
      /** Did the phone notice anything by itself? A file with only the owner's words would read as "nothing happened", so the app doesn't offer one. */
      noticed: () => { const r = load(); return !!r && r.lines.some(s => /^\{"k":"(call|msg|remote|guard|answer|got)"/.test(s)); },
      size: () => { const r = load(); return r ? r.lines.length : 0; }, head: () => { const r = load(); return r ? r.heads.at(-1) : null; }, idle: () => turn(() => { }),
      clear: () => turn(() => { d.store.removeItem(KEY); d.store.removeItem(WITS); }),
      /** A relative's phone says when it received the fingerprint. */
      async witness(token, people) {
        const e = M.open(token); if (!e || e.type !== 'wit') return { ok: false, why: 'format' };
        for (const p of people || []) if (p && await M.verify(p.alg, p.pub, e.signed, e.sig)) {
          const r = load(), l = get(WITS, []), i = r ? r.heads.indexOf(e.body.h) : -1; if (i < 0) return { ok: false, why: 'unknown' };
          put(WITS, [...l.filter(w => w.pub !== p.pub || w.line !== i), { name: p.name, alg: p.alg, pub: p.pub, token, line: i }].slice(-20)); return { ok: true, by: p.name, at: e.body.at, lines: i + 1 }; } // kept apart from the lines: Guard may hear this while the app is writing
        return { ok: false, why: 'stranger' };
      },
      wits: () => { return load() ? get(WITS, []).map(w => ({ name: w.name, at: (M.open(w.token) || { body: {} }).body.at, lines: w.line + 1 })) : []; },
      /** The file for the bank. */
      file: (id, name) => turn(async () => { const r = load(); if (!r) return null; return { kinshield: 'record', v: 1, name: String(name || '').slice(0, 60), alg: id.alg, pub: id.pub, lines: r.lines, seal: await M.seal('rec', { h: r.heads.at(-1), n: r.lines.length, at: now() }, id), wits: get(WITS, []).map(({ name, alg, pub, token }) => ({ name, alg, pub, token })) }; }),
      /* the relative's side */
      hold(h, who) { const l = get(HELD, []); if (!/^[\w-]{43}$/.test(h || '') || l.some(x => x.h === h)) return; put(HELD, [{ h, by: who.name, pub: who.pub, at: now() }, ...l].slice(0, 40)); },
      held: () => get(HELD, []).filter(x => now() - x.at < 30 * DAY),
      confirm: (id, x) => M.seal('wit', { h: x.h, at: x.at }, id),
    };
  }

  /* ---------- anywhere else ---------- */
  const LONG = v => (v ? 10 : 20) * MIN; // the same minutes after which Guard itself stops a payment
  const canon = t => { const p = String(t).split('.'); return p.length === 3 && /^[a-z]{3}$/.test(p[0]) && p.slice(1).every(x => { try { return M.b64u(M.unb64u(x)) === x; } catch { return false; } }); };
  const whole = o => (typeof o === 'string' ? !/[\ud800-\udfff]/u.test(o) : !o || typeof o !== 'object' || Object.entries(o).every(([k, v]) => whole(k) && whole(v))); // no half characters: other programs read them differently
  const SIZE = { Ed25519: 32, P256: 65 }, signed = async (alg, pub, e) => { try { const b = M.unb64u(pub); if (M.b64u(b) !== pub || b.length !== SIZE[alg]) return false; } catch { return false; } return M.verify(alg, pub, e.signed, e.sig); };
  const token = (t, type) => { const e = str(t, 6000) && canon(t) ? M.open(t) : null; return e && e.type === type && plain(e.body) && whole(e.body) ? e : null; };
  const SHAPE = { open: e => str(e.n), call: e => str(e.c) && str(e.who) && str(e.app) && typeof e.video === 'boolean' && (e.to === null || (isInt(e.to) && e.to >= e.at)), msg: e => str(e.who) && str(e.app) && ['danger', 'careful'].includes(e.lvl) && str(e.why), remote: e => str(e.app),
    guard: e => ['stop', 'ask'].includes(e.act) && str(e.app), said: e => str(e.a), asked: e => str(e.who) && str(e.req, 6000), answer: e => str(e.who) && str(e.dec, 6000) && str(e.alg) && str(e.pub), told: e => str(e.t, 2000), script: e => str(e.who) && typeof e.p === 'string' && /^[\w-]{128}$/.test(e.p), got: e => str(e.who) && str(e.f) && str(e.v), decoy: e => str(e.who) && str(e.app) && isInt(e.from) && e.from >= 0 && e.from <= e.at && isInt(e.n) && e.n > 0, fact: e => str(e.f), done: e => str(e.s), undo: e => str(e.s), warned: () => true };
  /** x: { paidAt } when the bank knows the moment of the payment better than the owner; { known }, a fingerprint someone already holds, such as the one in the complaint.
      known comes back as how many lines it vouches for (0: not from this record). Returns what the file shows, and everything wrong with it. */
  async function verify(f, x = {}) {
    const no = (why, line = null) => ({ ok: false, why, line });
    if (!plain(f) || f.kinshield !== 'record' || f.v !== 1 || !Array.isArray(f.lines) || !f.lines.length || f.lines.length > 400 || !str(f.name) || !str(f.alg) || !str(f.pub) || !Array.isArray(f.wits) || f.wits.length > 20) return no('format');
    const L = [], heads = []; let h = '';
    for (const [i, s] of f.lines.entries()) { let e; try { if (!str(s, 12000)) throw 0; e = JSON.parse(s); if (!whole(e)) throw 0; } catch { return no('line', i + 1); }
      if (!plain(e) || !Object.hasOwn(SHAPE, String(e.k)) || !isInt(e.at) || e.at < 0 || !SHAPE[e.k](e) || (e.k === 'open') !== (i === 0)) return no('line', i + 1); h = await link(h, s); heads.push(h); L.push(e); }
    const S = token(f.seal, 'rec'); if (!S || !isInt(S.body.at)) return no('seal'); if (!(await signed(f.alg, f.pub, S))) return no('seal'); if (S.body.n !== L.length || S.body.h !== h) return no('changed');
    const covered = () => Math.max(0, ...out.witnesses.map(w => w.lines)), out = { ok: true, why: '', line: null, name: f.name, lines: L.length, sealed: S.body.at, key: await M.fingerprint(f.pub), fingerprint: h, witnesses: [], answers: [], doubts: [], calls: [], signs: [], got: [], decoy: [], scripts: [], told: { ids: [], phones: [] }, paid: null, during: null, strength: 'none', known: str(x.known) && x.known ? heads.indexOf(x.known.trim()) + 1 : null }, doubt = (k, v) => out.doubts.push({ k, v });
    for (const w of f.wits) { const e = plain(w) && str(w.name) && str(w.alg) && str(w.pub) ? token(w.token, 'wit') : null, i = e ? heads.indexOf(e.body.h) : -1;
      if (!e || i < 0 || !isInt(e.body.at) || !(await signed(w.alg, w.pub, e))) doubt('witness', plain(w) && str(w.name) ? w.name : ''); else if (w.pub === f.pub) doubt('self', w.name); else out.witnesses.push({ name: w.name, key: await M.fingerprint(w.pub), at: e.body.at, lines: i + 1 }); }
    // family answers: the owner's phone signed the question, the relative's phone signed the answer to exactly that question
    const asked = new Map(); for (const e of L) if (e.k === 'asked') { const q = token(e.req, 'req') || token(e.req, 'chg'); if (q && await signed(f.alg, f.pub, q)) asked.set(await M.sha256(q.signed), q.body); else doubt('question', e.who); }
    for (const [n, e] of L.entries()) if (e.k === 'answer') { const a = token(e.dec, 'dec'), q = a && asked.get(a.body.h);
      if (!q || !isInt(a.body.at) || typeof a.body.ok !== 'boolean' || e.pub === f.pub || !(await signed(e.alg, e.pub, a))) { doubt('answer', e.who); continue; }
      const v = plain(q.val) ? q.val : null; out.answers.push({ line: n + 1, who: e.who, key: await M.fingerprint(e.pub), yes: a.body.ok, at: a.body.at, about: q.t === 'req' ? { pa: str(q.pa) ? q.pa : '', paise: typeof q.am === 'number' && q.am >= 0 && q.am < 1e12 ? Math.round(q.am * 100) : 0 } : { app: v && str(v.app) ? v.app : '', who: v && str(v.who) ? v.who : '' } }); }
    // the calls, each as it stood last
    const calls = new Map(), seen = covered(); L.forEach((e, i) => { if (e.k === 'call') calls.set(e.c, { ...e, i }); });
    const each = [...calls.values()].sort((a, b) => a.at - b.at || a.i - b.i); for (const e of each) out.calls.push({ who: e.who, app: e.app, video: e.video, from: e.at, to: e.to, warned: e.warned === 1 });
    // when was it paid? The bank's own time wins over what the owner remembers
    const F = {}; for (const e of L) if (e.k === 'fact') { if (e.v == null) delete F[e.f]; else F[e.f] = e; } const said = F.at && isInt(F.at.v) ? F.at : null;
    if (isInt(x.paidAt)) out.paid = { at: x.paidAt, by: 'bank' }; else if (said) out.paid = { at: said.v, by: said.near === true ? 'about' : 'owner' };
    const P = out.paid && out.paid.at, end = c => (c.to === null ? S.body.at : c.to), sign = (k, v, i) => { const s = out.signs.find(s => s.k === k && s.v === v); if (s) s.seen = s.seen || i < seen; else out.signs.push({ k, v, seen: i < seen }); }; // seen: a witness's phone vouches for that line
    // what the phone noticed by itself, before the payment if its time is known. What the owner says never counts as a sign
    const before = t => P == null || t <= P;
    out.calls.forEach((c, n) => { const i = each[n].i; if (P != null && c.from <= P && P <= end(c) && !out.during) out.during = { who: c.who, app: c.app, video: c.video, minute: Math.floor((P - c.from) / MIN), of: Math.floor((end(c) - c.from) / MIN) }; if (before(c.from) && (P == null ? end(c) : Math.min(P, end(c))) - c.from >= LONG(c.video)) sign('call', c.who, i); if (c.warned && before(c.from)) sign('known', c.who, i); if (out.during && !out.signs.some(s => s.k === 'during')) out.signs.unshift({ k: 'during', v: c.who, seen: i < seen }); });
    L.forEach((e, i) => { if (!before(e.at)) return; if (e.k === 'msg' && e.lvl === 'danger') sign('msg', e.why, i); if (e.k === 'remote') sign('remote', e.app, i); if (e.k === 'guard' && e.act === 'stop') sign('stopped', e.app, i); });
    for (const a of out.answers) if (!a.yes && before(a.at)) sign('refused', a.who, a.line - 1);
    // what a scammer gave the Decoy, and how long it kept them
    L.forEach((e, i) => { if (e.k === 'got') { const g = out.got.find(g => g.f === e.f && g.v === e.v); if (!g) out.got.push({ f: e.f, v: e.v, who: e.who, at: e.at, seen: i < seen }); } if (e.k === 'decoy') { const d = out.decoy.find(d => d.who === e.who && d.from === e.from), x = { who: e.who, app: e.app, from: e.from, minutes: Math.floor((e.at - e.from) / MIN), answers: e.n }; if (d) Object.assign(d, x); else out.decoy.push(x); } });
    for (const [i, e] of L.entries()) if (e.k === 'script' && !out.scripts.some(s => s.p === e.p)) out.scripts.push({ who: e.who, p: e.p, w: str(e.w) ? e.w : '', at: e.at, seen: i < seen });
    for (const k of ['ids', 'phones']) if (F[k] && Array.isArray(F[k].v)) out.told[k] = F[k].v.filter(v => str(v)).slice(0, 20);
    const kinds = new Set(out.signs.map(s => s.k)); out.strength = kinds.has('remote') || kinds.size >= 2 ? 'strong' : kinds.size ? 'some' : 'none';
    if (!out.witnesses.length) doubt('nowitness', ''); else if (seen < L.length) doubt('later', L.length - seen);
    if (L[0].at > S.body.at + 10 * MIN || out.witnesses.some(w => w.at + 10 * MIN < L[0].at)) doubt('clock', '');
    if (P != null && L[0].at - P > 2 * DAY) doubt('late', Math.floor((L[0].at - P) / DAY));
    return out;
  }
  make.verify = verify; make.LINES = 400;
  if (node) { module.exports = make; return; }
  root.RK.Record = make; try { root.RK.record = make({ store: root.localStorage }); } catch { /* private window without storage */ }
})(typeof window !== 'undefined' ? window : globalThis);
