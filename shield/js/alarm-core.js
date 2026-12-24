/* The family alarm. When a scammer cheats one person, everyone they are paired with should be safe from the same scammer a minute later.
   The victim's phone signs a short warning: their UPI IDs, phone numbers and the print of their script (print-core.js), nothing about the victim.
   A new number with the same script is recognised, and from then on that number counts too. It travels as an ordinary WhatsApp message,
   so there is no server. A phone takes it only from someone it is already paired with. Guard reads it from the notification without a tap.
   A warning can only ever make a phone more careful, so the worst a false one can do is ask the family once too often. It runs out after 30 days
   however often it is passed on, goes three people deep at most, and taking one back works like all loosening here: a day later, and only by whoever sent it. */
(function (root) {
  'use strict';
  const node = typeof module !== 'undefined' && module.exports, DAY = 864e5, KEEP = 30 * DAY, HOPS = 3, EACH = 40, KEY = 'ks.alarm';
  const O = node ? require('./origin-core.js') : root.RK.Origin, M = node ? require('./mandate-core.js') : root.RK.Mandate, P = node ? require('./print-core.js') : root.RK.Print;
  const tail = s => { const d = String(s || '').replace(/\D/g, '').slice(-10); return /^[6-9]\d{9}$/.test(d) ? d : null; }, isId = s => typeof s === 'string' && /^[a-z0-9._-]{2,64}@[a-z][a-z0-9.]{1,31}$/i.test(s);
  const isHead = h => typeof h === 'string' && /^[\w-]{43}$/.test(h);
  const text = s => String(s || '').normalize('NFKC').replace(/[०-९]/g, d => '०१२३४५६७८९'.indexOf(d));

  /** d: { store, now, record }. An entry: k 'pa'|'ph', v the ID or number, by and pub who warned ('' is this phone), hop how far it came, first when it happened, off when it ends early */
  function make(d) {
    const now = d.now || Date.now;
    // `raw` also holds the ones taken back, so that an old message read again cannot bring them to life
    const raw = () => { try { const l = JSON.parse(d.store.getItem(KEY) || '[]'); return Array.isArray(l) ? l.filter(a => now() - a.first < KEEP) : []; } catch { return []; } }, all = () => raw().filter(a => !(a.off && now() >= a.off));
    const save = l => { try { d.store.setItem(KEY, JSON.stringify(l.slice(0, 300))); } catch { /* storage full: this phone simply knows less */ } };
    /** Remember one signed warning. pub: who signed it ('' is this phone). Returns how many entries are new here. */
    function put(b, by, pub) {
      let l = raw(), n = 0; const first = Math.min(b.first, now());
      for (const [k, v] of [...b.pa.map(v => ['pa', v.toLowerCase()]), ...b.ph.map(v => ['ph', v]), ...(b.sc || []).map(v => ['sc', v])]) {
        const had = l.find(a => a.k === k && a.v === v && a.pub === pub); if (had) { if (first > had.first) { had.first = first; delete had.off; } continue; }
        if (!l.some(a => a.k === k && a.v === v && !a.off)) n++;
        l.unshift({ k, v, by, pub, hop: b.hop, first, at: now() });
      }
      const mine = l.filter(a => a.pub === pub); if (mine.length > EACH) l = l.filter(a => a.pub !== pub || mine.indexOf(a) < EACH); // nobody can flood another phone
      save(l); return n;
    }
    const strongest = l => l.sort((a, b) => a.hop - b.hop || b.first - a.first)[0] || null;
    return {
      list: all, clear: () => d.store.removeItem(KEY),
      /** Is this UPI ID, phone number, or anything written in this text, something the family warned about? */
      payee: pa => { const t = String(pa || '').trim().toLowerCase(); return t ? strongest(all().filter(a => a.k === 'pa' ? O.mentions(t, a.v) : tail(t.split('@')[0]) === a.v)) : null; },
      phone: who => { const p = tail(who); return p && !/[a-z\u0900-\u097f]/i.test(who) ? strongest(all().filter(a => a.k === 'ph' && a.v === p)) : null; },
      inText(s) { const t = text(s), nums = [...t.matchAll(/(?<!\d)(?:\+?91[\s-]?|0)?([6-9]\d{4}[\s-]?\d{5})(?!\d)/g)].map(m => tail(m[1])); return strongest(all().filter(a => a.k === 'pa' ? O.mentions(t, a.v) : nums.includes(a.v))); },
      /** Is one of these prints the script of someone the family warned about? */
      script(ps) { if (!P) return null; let best = null, n = 0; for (const a of all()) if (a.k === 'sc') for (const p of [].concat(ps || [])) { const x = P.like(a.v, p); if (x >= P.SAME && x > n) { best = a; n = x; } } return best && { ...best, like: n }; },
      /** That script came from a new number. Remember the number for as long as the script itself. */
      learn(who, a) { const v = tail(who), l = raw(); if (!v || !a || l.some(x => x.k === 'ph' && x.v === v && x.pub === a.pub)) return; l.unshift({ k: 'ph', v, by: a.by, pub: a.pub, hop: a.hop, first: a.first, at: now(), via: a.v, ...(a.off ? { off: a.off } : {}) });
        const few = l.filter(x => x.via).slice(0, 20); save(l.filter(x => !x.via || few.includes(x))); }, // a gang with many numbers must not push out the warnings themselves
      /** Sign a warning. id: this phone's key. x: { scripts: prints, ids, phones, own: numbers that must never be in it, rec: the fingerprint of the sealed record }. With `pass`, hand on one that was received. */
      async sound(id, x, pass) {
        const own = new Set((x.own || []).map(tail)), pa = [...new Set((x.ids || []).filter(isId).map(v => v.toLowerCase()))].slice(0, 5), ph = [...new Set((x.phones || []).map(tail).filter(p => p && !own.has(p)))].slice(0, 5);
        const sc = P ? (x.scripts || []).filter(P.is).filter((p, i, l) => !l.slice(0, i).some(q => P.same(p, q))).slice(0, pa.length + ph.length > 4 ? 1 : 2) : []; // Android may cut a notification at 1,024 letters, and Guard reads the warning from there
        const hop = pass ? pass.hop + 1 : 0; const rec = !pass && isHead(x.rec) ? { rec: x.rec } : {}; if ((!(pa.length + ph.length + sc.length) && !rec.rec) || hop >= HOPS) return null;
        const b = { pa, ph, ...(sc.length ? { sc } : {}), hop, first: pass ? pass.first : now(), ...rec }; if (!pass) put(b, '', '');
        return M.seal('alm', b, id);
      },
      /** Take a warning back, or stop trusting one that came in. Either way it is a day before anything gets weaker. */
      async calm(id, a) { const l = raw(); for (const x of l) if (((x.k === a.k && x.v === a.v) || (a.k === 'sc' && x.via === a.v)) && x.pub === a.pub && !x.off) x.off = now() + DAY; save(l); return a.pub || !id ? null : M.seal('alm', { pa: a.k === 'pa' ? [a.v] : [], ph: a.k === 'ph' ? [a.v] : [], ...(a.k === 'sc' ? { sc: [a.v] } : {}), hop: 0, first: a.first, off: 1 }, id); },
      /** A warning arrived. people: everyone this phone is paired with. Their own numbers can never be warned about, or a coached victim could cut the family off. */
      async accept(token, people, ownPhones = []) {
        const env = M.open(token); if (!env || env.type !== 'alm') return { ok: false, why: 'format' };
        const b = env.body, sc = b.sc == null ? [] : b.sc, list = v => Array.isArray(v) && v.length <= 5; let who = null;
        for (const p of people || []) if (p && p.pub && await M.verify(p.alg, p.pub, env.signed, env.sig)) { who = p; break; }
        if (!who) return { ok: false, why: 'stranger' };
        if (!list(b.pa) || !list(b.ph) || !b.pa.every(isId) || !b.ph.every(p => tail(p) === p) || !Number.isInteger(b.hop) || b.hop < 0 || b.hop >= HOPS || !(b.first > 0) || (b.rec != null && !isHead(b.rec)) || !list(sc) || sc.length > 3 || (sc.length && !(P && sc.every(P.is)))) return { ok: false, why: 'format' };
        if (b.off) { const l = raw(); let n = 0; for (const a of l) if (a.pub === who.pub && !a.off && a.first <= b.first && (a.k === 'pa' ? b.pa.includes(a.v) : a.k === 'sc' ? sc.includes(a.v) : b.ph.includes(a.v) || sc.includes(a.via))) { a.off = now() + DAY; n++; } save(l); return { ok: true, off: true, by: who.name, n }; }
        if (now() - b.first >= KEEP) return { ok: false, why: 'expired' };
        const family = new Set([...people.map(p => tail(p.phone)), ...ownPhones.map(tail)]), ph = b.ph.filter(p => !family.has(p)); if (!(b.pa.length + ph.length + sc.length) && !b.rec) return { ok: false, why: 'format' };
        if (b.rec && d.record) d.record.hold(b.rec, who); // this phone is now a witness: it can say when it knew
        return { ok: true, rec: b.rec || null, by: who.name, hop: b.hop, pa: b.pa, ph, sc, n: put({ ...b, ph }, who.name, who.pub) };
      },
    };
  }
  /** What a person reads. a: an entry, or { by, hop } */
  make.why = (a, hi) => (a.via || a.k === 'sc' ? (!a.by ? (hi ? 'वही बातें, जिनसे आपके साथ ठगी हुई थी' : 'The same script as the scammer who cheated you') : a.hop ? (hi ? `वही बातें, जिनसे ${a.by} के जानने वाले को ठगा गया` : `The same script as a scammer who cheated someone ${a.by} knows`) : (hi ? `वही बातें, जिनसे ${a.by} ने सावधान किया था` : `The same script as the scammer ${a.by} warned you about`)) : !a.by ? (hi ? 'आपने बताया था कि यहाँ ठगी हुई' : 'You said this scammer cheated you') : a.hop ? (hi ? `${a.by} के जानने वाले को इसी ठग ने ठगा` : `This scammer cheated someone ${a.by} knows`) : (hi ? `${a.by} ने इस ठग से सावधान किया है` : `${a.by} warned you about this scammer`));
  make.HOPS = HOPS; make.KEEP = KEEP;
  if (node) { module.exports = make; return; }
  const RK = root.RK; RK.Alarm = make;
  try { RK.alarm = make({ store: root.localStorage, record: RK.record }); } catch { return; }
  // the message checker asks the family's warnings too
  if (RK.analyzeText && !RK.analyzeText.warned) {
    const plain = RK.analyzeText; RK.analyzeText = function (t, kind, opt) {
      const r = plain(t, kind, opt), a = RK.alarm.inText(t), s = !a && P && RK.alarm.list().some(x => x.k === 'sc') ? RK.alarm.script(P.all(t)) : null; if (!a && !s) return r; r.unwarned = r.level;
      if (s) { r.level = r.level === 'safe' ? 'careful' : 'danger'; r.score = Math.max(r.score, r.level === 'danger' ? 90 : 55); r.warned = s; r.top = 'family_script'; r.tactics = [{ id: 'family_script', w: 7, hits: [] }, ...r.tactics]; return r; }
      r.level = 'danger'; r.score = Math.max(r.score, 90); r.warned = a; r.top = 'family_warning'; r.tactics = [{ id: 'family_warning', w: 9, hits: [a.v] }, ...r.tactics]; return r;
    }; RK.analyzeText.warned = true;
    const upi = RK.analyzeUPI; RK.analyzeUPI = function (p) { const r = upi(p), a = RK.alarm.payee(r.upi && r.upi.pa); if (a) { r.level = 'danger'; r.score = Math.max(r.score, 90); r.warned = a; r.top = 'family_warning'; r.tactics = [{ id: 'family_warning', w: 9, hits: [a.v] }, ...r.tactics.filter(t => t.id !== 'family_warning')]; } return r; };
  }
})(typeof window !== 'undefined' ? window : globalThis);
