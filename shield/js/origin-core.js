/* Origin Check: whose idea was this payment?
   A PIN or a signature proves WHO paid. It does not prove the payment was the owner's own idea. In a
   "digital arrest" a caller's words become a person's payment; in a prompt injection a web page's
   words become an AI agent's payment. This engine treats both the same way: every field of a payment
   (payee, amount, item) must trace back to the owner. What cannot be traced is never paid silently.
   No AI is used here, so there is no model for an attacker to talk round.
   `sources` must be recorded by the app or browser that fetched them, never reported by the agent. */
(function (root) {
  'use strict';
  const NEW_PAYEE_FREE = 2000; // same new-payee limit as Family Mandate

  const clean = s => String(s || '').normalize('NFKC').replace(/[\u200b-\u200f\u2060\ufeff\u00ad]/g, '')
    .replace(/[०-९]/g, d => '०१२३४५६७८९'.indexOf(d)).toLowerCase();
  const squash = s => clean(s).replace(/\s*[[(]?\bat\b[\])]?\s*/g, '@').replace(/\s+/g, '');
  const words = s => clean(s).split(/[^\p{L}\p{M}\p{N}]+/u).filter(w => w.length > 2 && !/^\d+$/.test(w));

  /** Does the text contain exactly this UPI ID, not a longer one that merely ends or starts with it? */
  function mentions(text, pa) {
    const t = squash(text), p = clean(pa).trim();
    if (!p) return false;
    for (let i = t.indexOf(p); i >= 0; i = t.indexOf(p, i + 1)) {
      // spaces were removed, so letters may touch the ID in prose: accept if the unsquashed text agrees
      const edge = c => !c || !/[a-z0-9._-]/.test(c);
      if (edge(t[i - 1]) && edge(t[i + p.length])) return true;
    }
    const raw = clean(text).replace(/\s*[[(]?\bat\b[\])]?\s*/g, '@');
    return raw.split(/[^a-z0-9._@-]+/).some(x => x.replace(/^[._-]+|[._-]+$/g, '') === p);
  }

  function amounts(text) {
    const t = clean(text).replace(/[a-z0-9._-]+@[a-z0-9.]+/g, ' ').replace(/(\d),(?=\d)/g, '$1');
    const unit = { k: 1e3, thousand: 1e3, hazaar: 1e3, hazar: 1e3, 'हज़ार': 1e3, 'हजार': 1e3, lakh: 1e5, 'लाख': 1e5 };
    const re = /(?<![\p{L}\d.])(\d+(?:\.\d+)?)\s*(k|thousand|hazaar|hazar|lakh|हज़ार|हजार|लाख)?(?![\p{L}\p{M}\d])/gu;
    return [...t.normalize('NFKC').matchAll(re)].map(m => +m[1] * (unit[m[2]] || 1)).filter(n => n >= 1 && n < 1e7);
  }

  // Guards added after our red-team agent (core/kinshield/agents/redteam.py) found ways through.
  const EDGE = '(?![\\p{L}\\p{M}])';
  const NEG = "do not|don'?t|dont|never|not|except|instead of|stop|mat|nahi|मत|नहीं", NEG_HI = 'mat|nahi|मत|नहीं|को मत';
  const CASHLIKE = /\b(gift|voucher|coupon|wallet|crypto|bitcoin|usdt|recharge|licen[cs]e|fee|donation|tip|insurance|warranty|subscription|top ?up|deposit|cards?)\b/g;
  const esc = s => s.replace(/[.*+?^${}()|[\]\\-]/g, '\\$&').replace(/\\-/g, '-');

  /** The owner named them only to say no: "do not pay Riya", "riya ko mat bhejna". */
  function refused(said, names) {
    const t = clean(said);
    return names.some(n => { const q = esc(clean(n));
      return new RegExp(`(?<![\\p{L}\\p{M}])(?:${NEG})${EDGE}[^.!?।,;]{0,30}${q}`.normalize('NFKC'), 'u').test(t) || new RegExp(`${q}\\s*(?:ko|se|को|से)?\\s*(?:${NEG_HI})${EDGE}`.normalize('NFKC'), 'u').test(t); });
  }

  /** The request without the parts that rule something out. */
  const wanted = said => clean(said).replace(/not more than/g, 'under').split(/[.!?।,;]/)
    .filter(x => !new RegExp(`(?<![\\p{L}\\p{M}])(?:${NEG})${EDGE}`.normalize('NFKC'), 'u').test(x)).join(' . ');

  /** The most the owner agreed to. "model 9000 kit under 500" means 500: a stated limit wins, then
      numbers marked as money, and only then any number at all. */
  function ownLimit(said) {
    const t = clean(said).replace(/(\d),(?=\d)/g, '$1');
    const N = '\\d+(?:\\.\\d+)?\\s*(?:k|thousand|hazaar|hazar|lakh|हज़ार|हजार|लाख)?(?![\\p{L}\\p{M}\\d])', R = '(?:₹|rs\\.?|inr)\\s*';
    const pick = src => [...t.matchAll(new RegExp(src.normalize('NFKC'), 'gu'))].flatMap(m => amounts(m[1]));
    const tiers = [
      [...pick(`(?:under|below|within|up ?to|max(?:imum)?|limit(?: of)?|less than|not more than)\\s*(?:${R})?(${N})`), ...pick(`(${N})\\s*(?:rs|rupees|rupaye|रुपये)?\\s*(?:tak|तक)`)],
      [...pick(`${R}(${N})`), ...pick(`(${N})\\s*(?:rs|rupees|rupaye|रुपये)`)]];
    // "Casio 991 calculator" is not permission to spend 991: a bare number counts only next to a word for paying
    const plain = t.replace(/[a-z0-9._-]+@[a-z0-9.]+/g, m => ' '.repeat(m.length));
    tiers.push([...plain.matchAll(new RegExp(`(?:pay|send|give|transfer|भेजो|दो)\\s+(${N})|(${N})\\s*(?:to|bhejo|bhej|dena|de do|भेज|दे)${EDGE}`.normalize('NFKC'), 'gu'))].flatMap(m => amounts(m[1] || m[2])));
    const hit = tiers.find(a => a.length);
    return hit ? Math.max(...hit) : null;
  }

  const PRESSURE = /police|\bcbi\b|customs|arrest|warrant|court|do not (tell|disconnect)|don'?t tell|kisi ko (mat|na)|secret|safe account|verification account|\bkyc\b|refund|disconnect|blocked? (today|tonight)|kat jayeg|गिरफ्तार|पुलिस|किसी को मत|कट जाएग|सुरक्षित खात/i;

  /** Trace one payment. by: 'ai' (an agent acts on `said`) or 'person' (the owner filled it in).
      saved[].fresh: saved less than a day ago. "Add me to your contacts first" must not buy trust, so it still counts as new.
      sources[].unread: a stranger sent a picture and nothing could be read in it. */
  function check(x) {
    const { by = 'person', said = '', sources = [], pay, onCall = false } = x;
    const saved = (x.saved || []).filter(s => !s.fresh), justSaved = (x.saved || []).some(s => s.fresh && clean(s.pa) === clean(pay.pa));
    const strangers = sources.filter(s => s.from !== 'known');
    const from = (list, f) => list.find(s => f(s.text));
    const known = saved.find(s => clean(s.pa) === clean(pay.pa));
    const trace = [];
    const add = (field, origin, act, why, src) => trace.push({ field, origin, act, why, src: src ? src.name || src.kind : null });

    // payee
    const inStranger = from(strangers, t => mentions(t, pay.pa));
    if (known && by === 'person') add('payee', 'owner', 'pay', 'A payee the owner saved earlier.');
    else if (known) {
      const said_ = new Set(words(said));
      const score = (k, s = said_) => words(k.pn).filter(w => s.has(w)).length + (k.aka || []).filter(w => s.has(clean(w))).length;
      const wants = new Set(words(wanted(said)));
      const mine = score(known), exact = mentions(said, pay.pa), named = exact || mine > 0;
      const no = k => { const others = new Set(saved.filter(o => o !== k).flatMap(o => words(o.pn))); // names that can only mean this payee
        return refused(said, [k.pa, k.pn || '', ...words(k.pn).filter(w => !others.has(w)), ...(k.aka || [])].filter(n => clean(n).trim())); };
      if (named && no(known)) add('payee', 'refused', 'family', 'The owner said not to pay them.');
      else if (named && !exact && saved.some(k => k !== known && score(k, wants) >= mine && !no(k))) add('payee', 'unclear', 'ask', "The owner's words fit more than one saved payee.");
      else if (named) add('payee', 'owner', 'pay', 'The owner named this saved payee.');
      else add('payee', 'unasked', 'ask', 'A saved payee, but the owner did not ask to pay them.');
    } else if (by === 'ai' && mentions(said, pay.pa) && refused(said, [pay.pa])) {
      add('payee', 'refused', 'family', 'The owner said not to pay them.');
    } else if (by === 'ai' && !mentions(said, pay.pa)) {
      add('payee', 'outsider', 'family', inStranger ? 'Only the page named this UPI ID. The owner never did.' : 'The owner never named this UPI ID.', inStranger);
    } else if (inStranger) {
      const pushed = onCall || PRESSURE.test(clean(inStranger.text));
      add('payee', 'echo', pushed ? 'family' : 'ask', pushed ? 'A stranger supplied this UPI ID, with pressure or on a live call.' : 'A stranger supplied this UPI ID.', inStranger);
    } else if (from(sources, t => mentions(t, pay.pa))) add('payee', 'trusted', 'pay', 'A saved contact sent this UPI ID.');
    else if (by === 'ai') add('payee', 'owner', 'pay', 'The owner gave this UPI ID.');
    else if (onCall) add('payee', 'new', 'family', 'A new payee, typed during a call with someone not in contacts.');
    else if (pay.am >= NEW_PAYEE_FREE) add('payee', 'new', 'ask', justSaved ? 'Saved less than a day ago, so it still counts as a new payee.' : 'A new payee and nothing shows where the ID came from.');
    else if (strangers.some(s => s.unread)) add('payee', 'new', 'ask', 'A new payee, and a stranger sent a picture that could not be fully read.', strangers.find(s => s.unread));
    else add('payee', 'new', 'pay', 'A new payee, small amount.');

    // amount and item: only an agent can depart from what the owner said
    if (by === 'ai') {
      const top = ownLimit(said);
      const src = from(strangers, t => amounts(t).includes(+pay.am));
      if (top === null) add('amount', 'unsaid', 'ask', 'The owner never gave an amount or a limit.', src);
      else if (+pay.am <= top) add('amount', 'owner', 'pay', `Within the ₹${top} the owner said.`);
      else add('amount', 'outsider', 'family', `Above the ₹${top} the owner said.`, src);
      if (pay.item) {
        const s = new Set(words(said)), text = clean(said);
        // "maths book gift card" shares a word with the request but is as good as cash
        const ok = words(pay.item).some(w => s.has(w)) && (clean(pay.item).match(CASHLIKE) || []).every(w => text.includes(w));
        add('item', ok ? 'owner' : 'unasked', ok ? 'pay' : 'ask', ok ? 'The owner asked for this.' : 'The owner did not ask for this.');
      }
    }
    const act = ['family', 'ask'].find(a => trace.some(t => t.act === a)) || 'pay';
    return { act, trace };
  }

  /** Every UPI ID written in a text. */
  const ids = text => [...new Set((clean(text).replace(/\s*[[(]\s*at\s*[\])]\s*/g, '@')
    .replace(/\s+at\s+(?=(?:ybl|ibl|axl|apl|paytm|upi|ptsbi|ptyes|pthdfc|ptaxis|ok[a-z]{3,8}|[a-z]+bank)\b)/g, '@').match(/(?<![a-z0-9])[a-z0-9][a-z0-9._-]*@[a-z][a-z0-9]*(?!\.?[a-z0-9])/g) || []))];
  const pressed = text => PRESSURE.test(clean(text));

  const O = { check, ids, pressed, mentions, amounts, ownLimit, NEW_PAYEE_FREE };
  if (typeof module !== 'undefined' && module.exports) { module.exports = O; return; }
  (root.RK = root.RK || {}).Origin = O;
})(typeof window !== 'undefined' ? window : globalThis);
