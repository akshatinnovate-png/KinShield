/* The scam bulletin on a phone. Banks publish the prints of scripts that several of their customers met (core/kinshield/bulletin.py), as one line
   of text signed by several banks together. The phone checks it with one public key and no internet, so any route will do: a poster, a WhatsApp
   forward, a relative. Who brought it does not matter, only who signed it.
     kb1.<a: all | t: the five most reported>.<circle>.<number>.<day>.<last day>.<kinds>.<prints>.<signature>
   A match makes a message at most one step more serious: from nothing found to a question, never straight to a stop. The phone does not know who
   complained, and three liars could put an honest message on the list. An older bulletin can never replace a newer one, and each runs out after two weeks. */
(function (root) {
  'use strict';
  const node = typeof module !== 'undefined' && module.exports, DAY = 864e5, KEY = 'ks.bulletin', LIVE = 14, TOP = 5, SAYS = 'KinShield scam bulletin\n';
  const M = node ? require('./mandate-core.js') : root.RK.Mandate, P = node ? require('./print-core.js') : root.RK.Print;
  const KINDS = ['authority', 'secrecy', 'money', 'credentials', 'remote', 'bait', 'account', 'urgency', 'qrtrap', 'family', 'autopay', 'debt', 'wording', 'link'];
  const SHAPE = 'kb1\\.([at])\\.([\\w-]{8})\\.([1-9]\\d{0,8})\\.([1-9]\\d{0,5})\\.([1-9]\\d{0,5})\\.([A-N-]{1,200}|0)\\.([\\w-]{128,25600}|0)(?:\\.([\\w-]{86}))?';
  const ONE = new RegExp(`^${SHAPE}$`), INSIDE = new RegExp(`(?:[#?&]kb=([\\w-]{43})\\.|(?<![\\w.-]))(${SHAPE.replace('(?:\\.([\\w-]{86}))?', '\\.([\\w-]{86})')})(?![\\w-])`);

  /** What a bulletin says, or null. Checks its shape, not its signature. */
  function read(t) {
    const m = typeof t === 'string' && ONE.exec(t); if (!m) return null; const kinds = m[6] === '0' ? '' : m[6], body = m[7] === '0' ? '' : m[7];
    if (body.length !== kinds.length * 128 || m[5] - m[4] !== LIVE || (m[1] === 't' && kinds.length > TOP)) return null;
    return { size: m[1], circle: m[2], no: +m[3], day: +m[4], until: +m[5], scripts: [...kinds].map((k, i) => ({ kind: KINDS[k.charCodeAt(0) - 65] || '', p: body.slice(i * 128, i * 128 + 128) })), sig: m[8] || null };
  }
  async function circleId(key) { const b = M.unb64u(key), all = new Uint8Array(7 + b.length); all.set(new TextEncoder().encode('circle:')); all.set(b, 7); return M.b64u(await (root.crypto || globalThis.crypto).subtle.digest('SHA-256', all)).slice(0, 8); }
  async function genuine(t, key) {
    const r = read(t); if (!r || !r.sig || !/^[\w-]{43}$/.test(key || '')) return false;
    return await circleId(key) === r.circle && M.verify('Ed25519', key, SAYS + t.slice(0, -87), r.sig);
  }
  /** The bulletin inside a link, a poster's code or a forwarded message: { text, key }. key is null unless a link carried it. */
  function find(text) { const m = INSIDE.exec(String(text || '').slice(0, 30000)); return m ? { text: m[2], key: m[1] || null } : null; }
  const link = (key, text, base = '') => `${base}#kb=${key}.${text}`;

  /** d: { store, now } */
  function make(d) {
    const now = d.now || Date.now, today = () => Math.floor(now() / DAY);
    const all = () => { try { const l = JSON.parse(d.store.getItem(KEY) || '[]'); return Array.isArray(l) ? l.filter(c => c && c.key && !(c.off && now() >= c.off)).map(c => { for (const s of ['a', 't']) { const r = read(c[s]); if (!r || r.until < today()) delete c[s]; } return c; }) : []; } catch { return []; } };
    const save = l => { try { d.store.setItem(KEY, JSON.stringify(l)); } catch { /* storage full: this phone simply knows less */ } };
    const live = c => { const seen = [], out = []; for (const s of ['t', 'a']) if (c[s]) for (const x of read(c[s]).scripts) if (!seen.includes(x.p)) { seen.push(x.p); out.push(x); } return out; };
    async function take(t, key) { // the signature is checked before anything is kept
      const r = read(t), i = all().findIndex(c => c.key === key); if (i < 0) return { ok: false, why: 'unknown' }; if (!(await genuine(t, key))) return { ok: false, why: 'signature' };
      if (r.day > today() + 1) return { ok: false, why: 'clock' }; if (r.until < today()) return { ok: false, why: 'expired' };
      const l = all(), c = l.find(x => x.key === key); if (!c) return { ok: false, why: 'unknown' }; const no = s => (c[s] ? read(c[s]).no : 0), out = x => ({ ok: true, circle: c.id, no: r.no, n: live(c).length, fresh: x });
      if (r.no < Math.max(no('a'), no('t')) || r.no < (c.top || 0) || r.no <= no(r.size) || (r.size === 't' && r.no === no('a'))) return out(false); // the same one again, or an old one that would bring back a script the banks took off
      c[r.size] = t; c.top = r.no; if (r.size === 'a' || r.scripts.length < TOP) delete c[r.size === 'a' ? 't' : 'a']; // a short one with room left is the whole list
      save(l); return out(true);
    }
    return {
      circles: () => all().map(c => ({ id: c.id, key: c.key, off: c.off || null, no: c.top || 0, scripts: live(c).length, until: Math.max(0, ...['a', 't'].filter(s => c[s]).map(s => read(c[s]).until)) * DAY, text: c.t || c.a || null })),
      /** Something arrived that may hold a bulletin. Takes it when this phone already trusts the circle. why 'new': genuine, but from a circle this phone has never met, so the owner must be asked. */
      async offer(text) {
        const f = find(text); if (!f) return { ok: false, why: 'format' }; const r = read(f.text); if (!r) return { ok: false, why: 'format' };
        for (const c of all()) if (c.id === r.circle) return take(f.text, c.key);
        if (!f.key) return { ok: false, why: 'unknown', circle: r.circle }; if (!(await genuine(f.text, f.key))) return { ok: false, why: 'signature' };
        return { ok: false, why: r.until < today() ? 'expired' : 'new', key: f.key, text: f.text, circle: r.circle, n: r.scripts.length };
      },
      /** The owner said yes to a circle. */
      async trust(key, text) { const l = all(), had = l.find(c => c.key === key); if (had) delete had.off; else { if (l.length >= 5) return { ok: false, why: 'full' }; l.push({ id: await circleId(key), key, since: now() }); } save(l); return take(text, key); },
      /** Stop listening to a circle. Like every loosening here it takes a day, so a caller cannot talk someone out of it on the spot. */
      drop(key) { const l = all(); for (const c of l) if (c.key === key && !c.off) c.off = now() + DAY; save(l); },
      keep(key) { const l = all(); for (const c of l) if (c.key === key) delete c.off; save(l); },
      /** Is one of these prints a script on a bulletin? */
      match(ps) { let best = null, n = 0; const mine = [].concat(ps || []); if (!mine.length) return null; for (const c of all()) for (const x of live(c)) for (const p of mine) { const y = P.like(x.p, p); if (y >= P.SAME && y > n) { n = y; best = { ...x, circle: c.id, like: y }; } } return best; },
    };
  }
  Object.assign(make, { read, genuine, find, link, circleId, KINDS, LIVE, TOP, SAYS });
  if (node) { module.exports = make; return; }
  const RK = root.RK; RK.Bulletin = make;
  // a scanned poster opens the app as app.html#kb=…  Take it before app.js reads the address, like mandate-core.js does
  const caught = () => { if (!/^#kb=/.test(root.location.hash)) return; make.incoming = root.location.hash; try { root.history.replaceState(null, '', root.location.pathname + root.location.search + '#family'); } catch { /* the address stays long */ } if (make.onIncoming) make.onIncoming(); };
  if (document.getElementById('bulletinCard')) { caught(); root.addEventListener('hashchange', caught); }
  try { RK.bulletin = make({ store: root.localStorage }); } catch { return; }
  /** The message checker, for a phone that keeps this bulletin. Says one step more, never less. */
  make.checks = (plain, bulletin) => (t, kind, opt) => {
    const r = plain(t, kind, opt), s = !r.warned && bulletin.circles().some(c => c.scripts) ? bulletin.match(P.all(t)) : null; if (!s) return r;
    r.unlisted = r.level; r.level = r.level === 'safe' ? 'careful' : 'danger'; r.score = Math.max(r.score, r.level === 'danger' ? 90 : 55); r.listed = s; r.top = 'bulletin'; r.tactics = [{ id: 'bulletin', w: 6, hits: [] }, ...(r.tactics || [])]; return r;
  };
  if (RK.analyzeText && !RK.analyzeText.listed) { const w = RK.analyzeText.warned; RK.analyzeText = make.checks(RK.analyzeText, RK.bulletin); RK.analyzeText.warned = w; RK.analyzeText.listed = true; }
})(typeof window !== 'undefined' ? window : globalThis);
