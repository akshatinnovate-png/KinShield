/* Undoes a disguise before the message is judged. Scammers hide letters, borrow them from other alphabets, cut words in two ("BLOC_KED"), run them
   together, misspell them, and wrap the demand in harmless sentences ("As requested by you."). The checker reads the message as it came AND as it
   reads once that is undone, and keeps the more careful answer. So this can add a warning and can never remove one. */
(function (root) {
  'use strict';
  const RK = root.RK = root.RK || {}, W = RK.WORDS || { scam: '', plain: '' }, SCAM = new Set(W.scam.split(' ').filter(Boolean)), KNOWN = new Set([...SCAM, ...W.plain.split(' '), ...'aiurnckmdy']);
  // every scam word with one letter left out, to find a misspelling without comparing against the whole list
  const LESS = new Map(), cuts = w => { const o = [w]; for (let i = 0; i < w.length; i++) o.push(w.slice(0, i) + w.slice(i + 1)); return o; };
  for (const w of SCAM) if (w.length >= 5) for (const c of cuts(w)) if (!LESS.has(c)) LESS.set(c, w);
  const SHAPE = /(https?:\/\/\S+|www\.\S+|[\w.-]+@[\w.-]+|\b[\w-]+(?:\.[\w-]+)*\.(?:com|in|net|org|xyz|info|top|co|ly|me|cc|app|link|site|online|club|shop|page)\b\S*)/i; // links and addresses are left exactly as they are
  const HIDDEN = /[\u00ad\u200b-\u200f\u2060\ufeff]/g, LATIN = 'a-zA-Z', ALIKE = /[\u0370-\u03ff\u0400-\u04ff\u0500-\u052f]/;
  // how a word sounds when read quickly: "akount", "accnt", "acc0unt" and "acccount" are all "account"
  const SOUNDS = [[/ph/g, 'f'], [/ck|cc|[cq]/g, 'k'], [/x/g, 'ks'], [/z/g, 's'], [/w/g, 'v'], [/tion|shun/g, 'sn'], [/(.)\1+/g, '$1']], DIGIT = { 0: 'o', 1: 'i', 3: 'e', 4: 'a', 5: 's', 7: 't', '@': 'a', $: 's' };
  const letters = w => w.toLowerCase().replace(/[013457@$]/g, c => DIGIT[c]), key = w => { let k = w; for (const [a, b] of SOUNDS) k = k.replace(a, b); return (k[0] + k.slice(1).replace(/[aeiouy]/g, '')).replace(/(.)\1+/g, '$1'); }, BYKEY = new Map();
  for (const w of SCAM) if (w.length >= 5) { const k = key(w); if (k.length >= 4 || (k.length === 3 && w.length >= 6)) BYKEY.set(k, BYKEY.has(k) ? null : w); }
  const heard = w => { const l = letters(w).replace(/(.)\1\1+/g, '$1$1'); if (l.length < 4 || KNOWN.has(l)) return KNOWN.has(l) ? l : null; const once = l.replace(/(.)\1+/g, '$1'); return SCAM.has(once) ? once : (l.length >= 5 && fix(l) !== l && fix(l)) || BYKEY.get(key(l)) || null; };
  const fix = w => { if (w.length < 5 || KNOWN.has(w)) return w; for (const c of cuts(w)) if (LESS.has(c)) return LESS.get(c); return w; };
  // "immediatelycontact", "yourserviceThank": words run together, up to three of them, one of which may be misspelled
  function halves(w, deep = 1) {
    if (w.length < 7 || w.length > 40 || KNOWN.has(w)) return null; let next = null;
    for (let i = w.length - 2; i >= 2; i--) { const a = w.slice(0, i), b = w.slice(i); if (!KNOWN.has(a)) continue; if (KNOWN.has(b) && (SCAM.has(a) || SCAM.has(b))) return [a, b]; if (next) continue; const f = fix(b); if (f !== b) next = [a, f]; else if (deep && a.length > 2) { const r = halves(b, 0); if (r) next = [a, ...r]; } }
    return next;
  }
  /** The message with the disguise undone, and what was undone. */
  function undo(text) {
    const did = { hidden: 0, letters: 0, cut: 0, spelled: 0 };
    let t = text.replace(new RegExp(`(?<=[${LATIN}])[\\u00ad\\u200b-\\u200f\\u2060\\ufeff]+(?=[${LATIN}])`, 'g'), () => (did.hidden++, '')).replace(HIDDEN, '').replace(/(?<=[\u0900-\u097f])[-_*.~|](?=[\u0900-\u097f])/g, () => (did.cut++, ''));
    t = t.replace(/[\p{L}\p{M}]+/gu, w => { if (/[À-ɏ]/.test(w) && !ALIKE.test(w)) return RK.plain(w); if (!/[a-z]/i.test(w) || !ALIKE.test(w)) return w; const p = RK.plain(w); if (p !== w && /^[a-z]+$/i.test(p)) { did.letters++; return p; } return w; });
    // b l o c k e d, K.Y.C, cus'tomer, ac✅count: letters pulled apart, or a mark dropped inside a word
    const close = (x, min) => { const j = x.replace(/[^\p{L}\d@$]/gu, ''), h = /^[a-z\d@$]+$/i.test(j) && j.length >= min && (SCAM.has(j.toLowerCase()) ? j.toLowerCase() : heard(j)); if (!h || !SCAM.has(h)) return x; did.cut++; return h; };
    const out = t.split(SHAPE).map((part, i) => {
      if (i % 2) return part;
      part = part.replace(/(?<![\p{L}\d])[a-z\d@$](?:([ .\-*_])[a-z\d@$])(?:\1[a-z\d@$]){1,12}(?![\p{L}\d])/giu, x => close(x, 3))
        .replace(/(?<![\p{L}\d])[a-z\d@$]+(?:(?:['’+:~]|[^\p{L}\p{M}\d\s\x20-\x7e\u2010-\u2027]){1,3}[a-z\d@$]+){1,3}(?![\p{L}\d])/giu, x => close(x, 5))
        .replace(/(?<![\p{L}\d@$])(?=[a-z\d@$]*[a-z])(?=[a-z\d@$]*[\d@$])[a-z\d@$]{4,20}(?![\p{L}\d@$])/giu, x => { if (/\d{3}|^\d+[a-z]{1,3}$/i.test(x)) return x; const h = heard(x); if (!h || !SCAM.has(h)) return x; did.spelled++; return h; });
      // word, gap, word, gap … read left to right, so a word cut in three is put back too
      const bit = part.split(/([a-z]+)/i); // odd places hold words, even places hold what is between them
      const glued = k => /^(?:[-_*.~|]{1,2}|\s)$/.test(bit[k]) && !/[\p{L}\d]$/u.test(bit[k]);
      for (let k = 1; k < bit.length; k += 2) {
        if (/[\p{L}\p{M}\d]$/u.test(bit[k - 1]) || /^[\p{L}\p{M}\d]/u.test(bit[k + 1])) continue; // part of a code or of a word in another script
        // BLOC_KED, pen ding, upd-ate, mon.ey: back together when that makes a word scams use, unless both pieces are words of their own
        for (const n of [2, 1]) { if (k + 2 * n >= bit.length || !Array.from({ length: n }, (_, q) => glued(k + 1 + 2 * q)).every(Boolean) || /^\d/.test(bit[k + 2 * n + 1])) continue;
          const w = Array.from({ length: n + 1 }, (_, q) => bit[k + 2 * q].toLowerCase()), j = w.join(''); if (j.length > 20 || (w.every(x => KNOWN.has(x)) && !(SCAM.has(j) && j.length >= 6))) continue;
          const to = SCAM.has(j) ? j : j.length > 5 && SCAM.has(fix(j)) ? fix(j) : null; if (!to || (n === 2 && KNOWN.has(w[0]) && KNOWN.has(w[2]))) continue;
          did.cut++; bit.splice(k, 2 * n + 1, to); break; }
        const l = bit[k].toLowerCase(); if (l.length < 5 || KNOWN.has(l)) continue;
        const f = fix(l) === l && heard(l) || fix(l), h = f === l && halves(l); if (f !== l) { did.spelled++; bit[k] = f; } else if (h) { did.cut++; bit[k] = h.join(' '); }
      }
      return bit.join('');
    }).join('');
    return { text: out, did, changed: out !== text };
  }
  // sentences that only make a message look harmless. Alone they ask for nothing, so taking them out loses no evidence
  const ALIBI = /\b(?:never|do ?n[o']t|not)\b[^.!?]{0,20}\b(?:share|ask|tell|disclose)\b|\b(?:for (?:your )?information|as requested|no action|ignore|already done|thank(?:s| you)|payment received|successful(?:ly)?|debited|credited|received|as per your)\b/i;
  const WANTS = /https?:|www\.|\d{7,}|[\w.-]@|\b(?:call|click|contact|update|verify|send|pay|visit|download|link|kyc|transfer|join|claim|register|apply|install|block\w*|suspend\w*|refund|mistake|wrong\w*|not you)\b/i;
  const CLOSER = /\s+(?=(?:Rs\.?|INR|₹|Your|You|As|Never|Do|Don['’]?t|We|Payment|No|Not|Ignore|This|It|Thanks?|If)\b[^.!?।\n]{4,70}(?:\.\d[^.!?।\n]{0,30})?[.!?]?\s*$)/; // a last remark, tacked on without a full stop before it
  const sentences = t => { const l = t.split(/(?<=[.!?।])\s+(?!\d)|\n+/).map(s => s.trim()).filter(Boolean), end = l.pop() || '', at = CLOSER.exec(end); return [...l, ...(at && ALIBI.test(end.slice(at.index)) ? [end.slice(0, at.index), end.slice(at.index).trim()] : [end])].filter(Boolean); };
  /** Other ways to read the same message: disguise undone, harmless sentences left out. Never the message as it came. */
  RK.readings = function (text) {
    const seen = new Set([text]), out = [], put = (t, how) => { if (t && !seen.has(t)) { seen.add(t); out.push({ text: t, how }); } }, u = undo(text.slice(0, 4000)); put(u.text, 'undone');
    const s = sentences(u.text), gone = s.filter(x => ALIBI.test(x) && !WANTS.test(x)), left = s.filter(x => !gone.includes(x)).join(' ');
    // "Rs 500 debited from A/c XX1234. Not you? Call 1800…" is one honest alert, so without its first half it is judged only if it sends you to a stranger
    if (left && gone.length && (RK.hook(left) || !gone.some(x => /\b(?:a\/?c|acct|card|ca no)\b/i.test(x)))) put(left, 'alibi');
    return { list: out, did: u.did };
  };
  RK.undo = undo;
})(typeof window !== 'undefined' ? window : globalThis);
