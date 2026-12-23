/* What rules can't spell out, learned from messages people really reported. A small linear model, 32 KB, that runs on the phone.
   It sees words only: links, numbers and names of people are left out, because the rules judge those better and because
   the public data hides them behind tags. It may add caution. It can never remove a warning, and never says "danger". */
(function () {
  const RK = window.RK = window.RK || {}, N = 1 << 15;
  const hash = s => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); h ^= h >>> 15; return (Math.imul(h, 2246822507) >>> 0) % N; };
  /** The words the model reads. Same function for training and for use. */
  RK.words = function (text) {
    return RK.plain(String(text).slice(0, 4000)).toLowerCase().replace(/(?:https?:\/\/|www\.)\S{1,300}/g, ' ').replace(/[\w.-]{1,60}@[\w.-]{1,60}/g, ' ').replace(/\b[a-z0-9-]{1,60}(?:\.[a-z0-9-]{1,30}){1,4}\/\S{0,300}/g, ' ')
      .replace(/\ba\s?\/\s?c\b/g, ' account ').replace(/[^\p{L}\p{M}\p{N}@$]+/gu, ' ').split(' ')
      .map(w => (/\d/.test(w) ? (/^[a-z]+[0134577]+[a-z]+[0134577a-z]*$/.test(w) && w.length > 3 ? w.replace(/0/g, 'o').replace(/1/g, 'i').replace(/3/g, 'e').replace(/4/g, 'a').replace(/5/g, 's').replace(/7/g, 't') : '') : w)).filter(w => w && w.length < 30).slice(0, 200);
  };
  RK.features = function (text) {
    const w = RK.words(text), f = new Set();
    w.forEach((x, i) => { f.add(hash('1' + x)); if (i) f.add(hash('2' + w[i - 1] + ' ' + x)); if (x.length > 4) { const p = '^' + x + '$'; for (let k = 0; k + 4 <= p.length; k++) f.add(hash('4' + p.slice(k, k + 4))); } });
    return { f: [...f], n: w.length };
  };
  /** Does it give you somewhere to go: a link that isn't an official one, a mobile number, an e-mail, or "message me"? Scams need one. */
  RK.hook = (t, urls) => (urls || RK.extractUrls(t).map(x => RK.analyzeUrl(x.raw))).some(a => a && !a.official) || /(?:^|\D)(?:\+?91[\s-]?|0)?[6-9]\d{4}[\s-]?\d{5}(?!\d)|[^\s@]{1,64}@[a-z0-9-]{1,40}\.[a-z]|\b(?:whats ?app|telegram)\b/i
    .test(t.replace(/\b(?:sms|forward this sms)\b[^.\n]{0,24}\bto\s+\+?\d{10,12}\b/gi, ' ').replace(/\b\d{10}@[a-z]{2,12}\b(?!\.)/gi, ' ')); // "SMS BLOCK to 73…" is how real banks do it, and a UPI ID is not a phone number to ring
  let W = null;
  const load = m => { const s = atob(m.w); W = new Int8Array(s.length); for (let i = 0; i < s.length; i++) W[i] = s.charCodeAt(i); };
  /** How much this reads like the scams people reported. Above 0 means "take care". null: too few words to judge. */
  RK.learned = function (text, urls) {
    const m = RK.MODEL; if (!m) return null; if (!W) load(m);
    const { f, n } = RK.features(text); if (n < m.least) return null;
    if (RK.isReceipt(text)) return null; // the rules judge receipts, fake ones too ("Not you? Call 98…"). Asking the model as well only added false alarms
    let s = 0; for (const i of f) s += W[i];
    return s * m.scale / Math.sqrt(f.length) + m.bias - (RK.hook(text, urls) ? m.cut : m.quiet);
  };
  RK.FEATURES = N;
})();
