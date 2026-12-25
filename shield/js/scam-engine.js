/* Rakshak — scam detection engine (runs fully on the device, nothing is uploaded).
   analyzeText(text)  → messages, call transcripts, screenshots
   analyzeUrl(url)    → phishing / look-alike link X-ray
   analyzeQR(payload) → UPI QR codes ("scan to receive money" trap) and QR links */
(function () {
  const RK = window.RK = window.RK || {};
  const COMPILED = RK.PATTERNS.map(([tactic, w, src, neg]) => ({ tactic, w, re: new RegExp(src, 'gi'), neg: !!neg }));
  const CAP = 6.5;

  /* ---------- helpers ---------- */
  function lev(a, b) {
    if (a === b) return 0;
    const m = a.length, n = b.length; if (!m || !n) return m || n;
    let prev = Array.from({ length: n + 1 }, (_, j) => j);
    for (let i = 1; i <= m; i++) {
      const cur = [i];
      for (let j = 1; j <= n; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = cur;
    }
    return prev[n];
  }
  const deLeet = s => s.replace(/0/g, 'o').replace(/1/g, 'l').replace(/3/g, 'e').replace(/4/g, 'a').replace(/5/g, 's').replace(/7/g, 't').replace(/rn/g, 'm').replace(/vv/g, 'w').replace(/-/g, '');
  function negated(text, idx) {
    let before = text.slice(Math.max(0, idx - 40), idx);
    const cut = Math.max(before.lastIndexOf('.'), before.lastIndexOf('!'), before.lastIndexOf('?'), before.lastIndexOf('\n'), before.lastIndexOf('।'));
    if (cut >= 0) before = before.slice(cut + 1);
    return /(?:\bnever\b|\bnot\b|\bdon'?t\b|\bdo not\b|\bno one\b|\bnobody\b|\bkabhi\b|\bmat\b|नहीं|कभी|मत)/i.test(before);
  }

  /* ---------- URLs ---------- */
  const BASES = (() => {
    const set = new Set();
    Object.values(RK.BRANDS).forEach(list => list.forEach(d => { const b = d.split('.')[0]; if (b.length >= 5) set.add(b); }));
    return [...set];
  })();
  const URL_RE = new RegExp("(?:https?:\\/\\/[^\\s<>\"'`]+|\\b(?:www\\.)?(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\\.){1,12}(?:" + RK.TLDS + ")\\b(?:[\\/?#][^\\s<>\"'`]*)?)", 'gi');

  RK.extractUrls = function (text) {
    const out = []; let m; URL_RE.lastIndex = 0;
    while ((m = URL_RE.exec(text))) {
      if (m.index > 0 && /[@\w]/.test(text[m.index - 1])) continue; // e-mail addresses / mid-word
      if (!/^https?:/i.test(m[0]) && /^[\w.-]*@/.test(text.slice(m.index + m[0].length))) continue; // the front half of a UPI ID or e-mail
      const raw = m[0].replace(/[),.;:!?'"\]]+$/, '');
      if (!/[a-z]/i.test(raw.split(/[\/?#]/)[0].replace(/^https?:\/\//i, ''))) continue;
      out.push({ raw, s: m.index, e: m.index + raw.length });
    }
    return out;
  };

  RK.analyzeUrl = function (raw) {
    const u = raw.trim().replace(/[),.;:!?'"\]]+$/, '');
    const hasScheme = /^[a-z][a-z0-9+.-]*:\/\//i.test(u);
    let url;
    try { url = new URL(hasScheme ? u : 'http://' + u); } catch (e) { return null; }
    const host = url.hostname.toLowerCase().replace(/^www\./, '');
    const labels = host.split('.');
    const two = ['bank', 'fin', 'co', 'gov', 'org', 'net', 'ac', 'nic', 'res', 'edu', 'gen', 'firm', 'ind'];
    const reg = labels.length >= 3 && two.includes(labels[labels.length - 2]) ? labels.slice(-3).join('.') : labels.slice(-2).join('.');
    const regLabel = reg.split('.')[0];
    const tld = labels[labels.length - 1];
    const path = (url.pathname + url.search).toLowerCase();
    const reasons = []; let w = 0;
    const add = (pts, k, v) => { w += pts; reasons.push({ k, v, pts }); };

    let officialBrand = null;
    for (const [brand, list] of Object.entries(RK.BRANDS)) for (const d of list) if (d.includes('.') && (host === d || host.endsWith('.' + d))) officialBrand = officialBrand || brand;
    const gov = /\.(gov|nic)\.in$|\.gov$/.test(host), bank = /\.(bank|fin)\.in$/.test(host); // only regulated banks and lenders can own these

    if (officialBrand || gov || bank) {
      add(-3, gov ? 'gov' : 'official', officialBrand ? officialBrand.toUpperCase() : host);
      if (/\.apk(\?|$)/.test(path)) add(3, 'apk');
    } else {
      if (/^\d{1,3}(\.\d{1,3}){3}$/.test(host)) add(3.5, 'ip');
      if (host.includes('xn--')) add(4, 'puny');
      if (RK.SHORTENERS.includes(host) || RK.SHORTENERS.includes(reg)) add(2, 'short');
      if (RK.BAD_TLDS.includes(tld)) add(2, 'tld', '.' + tld);
      let brandHit = null;
      for (const brand of Object.keys(RK.BRANDS)) {
        if (brand.length < 3) continue;
        if (host.includes(brand) || deLeet(host).includes(brand) || (brand.length >= 4 && path.includes(brand))) { brandHit = brand; break; }
      }
      if (brandHit) add(4.2, 'brand', brandHit.toUpperCase());
      else {
        const parts = [regLabel, ...regLabel.split('-')].filter(x => x.length >= 4);
        outer: for (const part of parts) {
          const norm = deLeet(part), plain = part.replace(/-/g, '');
          for (const b of BASES) {
            const d = lev(norm, b), tol = b.length >= 8 ? 2 : b.length >= 6 ? 1 : 0;
            if ((d > 0 && d <= tol) || (d === 0 && plain !== b)) { add(4.2, 'typo', b); break outer; }
          }
        }
      }
      const lure = host.match(RK.LURE_WORDS);
      if (lure) add(1.5, 'lure', lure[0]);
      if ((host.match(/-/g) || []).length >= 2) add(1, 'hyphen');
      if (labels.length >= 5) add(1, 'deep');
      if (/^[^\/]*@/.test(u.replace(/^[a-z]+:\/\//i, ''))) add(2.5, 'at');
      if (/\.apk(\?|$)/.test(path)) add(4, 'apk');
      if (/^http:\/\//i.test(u)) add(0.7, 'http');
      if (w === 0) add(0.6, 'unknown', host);
    }
    return { raw: u, host, reg, w, reasons, official: !!(officialBrand || gov || bank) };
  };

  /* ---------- core scorer ---------- */
  function score(tac, urls) {
    let s = 0;
    for (const id in tac) s += Math.min(CAP, tac[id].w);
    const has = id => tac[id] && tac[id].w > 0;
    if (has('authority') && (has('money') || has('credentials') || has('secrecy'))) s += 2;
    if (has('secrecy') && has('money')) s += 2;
    if (has('bait') && has('money')) s += 1.5;
    if (has('account') && has('link')) s += 1.5;
    if (has('account') && has('urgency')) s += 1;
    if (has('family') && has('money')) s += 1.5;
    if (has('remote') && (has('account') || has('money') || has('credentials') || has('authority'))) s += 2;
    if (has('urgency') && (has('link') || has('credentials'))) s += 1;
    if (urls.length && urls.every(u => u.official) && !has('credentials') && !has('money') && !has('remote')) s -= 1.5;
    const v = Math.round(100 * (1 - Math.exp(-Math.max(0, s) / 6.2)));
    return Math.max(0, Math.min(99, v));
  }
  const levelOf = v => (v >= 60 ? 'danger' : v >= 28 ? 'careful' : 'safe');

  function pack(kind, text, tac, spans, urls, extra) {
    const v = score(tac, urls);
    const tactics = Object.entries(tac).filter(([, t]) => t.w > 0).map(([id, t]) => ({ id, w: t.w, hits: [...new Set(t.hits)].slice(0, 4) })).sort((a, b) => b.w - a.w);
    return Object.assign({ kind, text, score: v, level: levelOf(v), tactics, top: tactics[0] ? tactics[0].id : null, spans, urls, at: Date.now() }, extra || {});
  }

  function read(text, kind, opt) {
    text = String(text || '');
    const tac = {}; const spans = [];
    const hit = (id, w, s, e, phrase) => {
      const t = tac[id] || (tac[id] = { w: 0, hits: [], n: 0 });
      t.w += w; t.n++;
      t.hits.push(phrase.trim().slice(0, 48));
      if (s != null) spans.push({ s, e, t: id });
    };
    for (const p of COMPILED) {
      p.re.lastIndex = 0; let m, seen = 0;
      while ((m = p.re.exec(text))) {
        if (!m[0].length) { p.re.lastIndex++; continue; }
        if (p.neg && negated(text, m.index)) continue;
        if (spans.some(x => m.index < x.e && m.index + m[0].length > x.s)) continue;
        hit(p.tactic, seen ? Math.min(0.3, p.w * 0.15) : p.w, m.index, m.index + m[0].length, m[0]);
        seen++;
      }
    }
    // A real OTP message ("123456 is your OTP. Do not share") is information, not an attack.
    const otpInfo = RK.OTP_DELIVERY.test(text) && !['money', 'authority', 'bait', 'remote', 'qrtrap', 'family', 'secrecy'].some(k => tac[k]);
    if (otpInfo && tac.credentials) delete tac.credentials;

    // "Share PIN 2214 to start the ride": the code is in the message, so it is meant for the driver, not taken from you
    if (kind !== 'call' && tac.credentials && /\b(?:otp|pin|code)\b\D{0,12}\b\d{4,6}\b/i.test(text) && /parcel|deliver|order|pick-?up|ride|driver|cab\b/i.test(text) && !/bank|upi|refund|cancel|kyc/i.test(text)) delete tac.credentials;
    if (kind !== 'call' && tac.credentials && /\bshare (?:the |your )?(?:otp|pin|code) (?:to|when)[^.\n]{0,24}\b(?:start|board|ride|trip)\b/i.test(text) && !/bank|upi|refund|cancel|kyc/i.test(text)) delete tac.credentials;
    // the bank sending you a code and saying "tell nobody" is the opposite of a scammer asking for it. Any sign of someone asking ends that benefit
    const mistake = /mistake|by error|wrong(?:ly)?\b|galti|return|wapas|refund|ग़लती|गलती|वापस/i.test(text);
    if (kind === 'message' && RK.justInfo && RK.justInfo(text) && !['authority', 'remote', 'qrtrap', 'family'].some(k => tac[k])) {
      const only = Object.keys(tac).length === 1;
      if (RK.CODE_MESSAGE.test(text) || (only && tac.secrecy && /(?:\b(?:otp|pin|cvv|password|code)\b|ओटीपी|पिन|पासवर्ड|कोड)[^.।\n]{0,24}(?:kisi|किसी)/i.test(text))) for (const k of ['credentials', 'secrecy', 'money', 'account']) delete tac[k];
      // "salary of Rs 45,000 credited" is a payslip, "salary up to Rs 45,000" is an advert
      if (only && tac.bait && !mistake && RK.isReceipt(text) && /\b(?:salary|payroll|payslip)\b|वेतन|सैलरी/i.test(text)) delete tac.bait;
    }
    // a receipt ("Rs 500 debited", "Deposit Rs 12,500 to A/c") reports money, it does not ask for it
    // unless the same message asks: "collecting the refundable deposit, kindly send 2000" is no receipt
    if (RK.isReceipt && RK.isReceipt(text) && !/\b(?:please|kindly|pls|plz|must|collecting)\b[^.!?\n]{0,40}\b(?:send|pay|transfer|deposit|remit)\b/i.test(text) && tac.money && Object.keys(tac).length === 1) delete tac.money;

    const urls = [];
    for (const x of RK.extractUrls(text)) {
      const a = RK.analyzeUrl(x.raw);
      if (!a) continue;
      a.s = x.s; a.e = x.e; urls.push(a);
      spans.push({ s: x.s, e: x.e, t: a.w >= 2 ? 'link' : a.official ? 'official' : 'linkInfo' });
      if (a.w >= 2) {
        const t = tac.link || (tac.link = { w: 0, hits: [], n: 0 });
        t.w = Math.max(t.w, a.w); t.n++; t.hits.push(a.host);
      }
    }
    // what the message is doing, however it is spelled. Adds to what the exact phrases found; never takes away.
    if (RK.meaning) for (const [id, pts, words] of RK.meaning(text, urls)) {
      const t = tac[id] || (tac[id] = { w: 0, hits: [], n: 0 });
      t.w = Math.max(t.w, Math.min(CAP, t.w * 0.5 + pts)); t.n++; if (words) t.hits.push(words);
    }
    // news that asks nothing of you ("your card expires in 01/2027, a new one is on its way") is weaker evidence than a demand
    if (kind !== 'call' && !urls.length && !/\d{8,}|\b(?:call|click|contact|update|verify|share|send|pay|visit|download|reply|link|kyc|transfer|join|claim|recharge|register|apply|install)\b|[\u0900-\u097f]/i.test(text)) for (const k of ['account', 'urgency']) if (tac[k]) tac[k].w *= 0.5;
    if (urls.length && tac.link == null && urls.some(u => !u.official) && Object.keys(tac).length) {
      // an unknown link inside an already-suspicious message adds a little risk
      tac.link = { w: 1, hits: urls.filter(u => !u.official).map(u => u.host), n: 1 };
    }
    // a language this app cannot fully read is never called safe
    const unread = RK.unread ? RK.unread(text) : null;
    if (unread) for (const [id, pts, words] of unread.partial) {
      const t = tac[id] || (tac[id] = { w: 0, hits: [], n: 0 });
      t.w = Math.min(CAP, t.w + pts); t.n++; t.hits.push(words);
    }
    spans.sort((a, b) => a.s - b.s);
    const res = pack(kind, text, tac, spans, urls, { otpInfo });
    if (unread) { res.unread = { name: unread.name, hi: unread.hi }; if (res.level === 'safe') res.level = 'careful'; }
    // last, the learned model. It can only turn "nothing found" into "careful"
    if (kind === 'message' && res.level === 'safe' && !opt.rulesOnly && RK.learned && !otpInfo && RK.learned(text, urls) > 0) {
      res.level = 'careful'; res.score = 30; res.learned = true; res.top = 'wording';
      res.tactics.unshift({ id: 'wording', w: 2.2, hits: [] });
    }
    return res;
  }
  const RANK = { safe: 0, careful: 1, danger: 2 };
  /** Judges the message as it came, and again with any disguise undone. The more careful answer stands. */
  RK.analyzeText = function (text, kind = 'message', opt = {}) {
    text = String(text || ''); const res = read(text, kind, opt);
    if (kind !== 'message' || opt.asIs || !RK.readings || res.level === 'danger') return res;
    const { list, did } = RK.readings(text); let best = null;
    for (const x of list) { const r = read(x.text, kind, opt); if (RANK[r.level] > RANK[(best || res).level]) { best = r; best.how = x.how; } }
    if (best) Object.assign(res, { level: best.level, score: best.score, tactics: best.tactics, top: best.top, learned: best.learned, seenThrough: best.how });
    // letters hidden inside a word, or taken from another alphabet, are never an accident
    if (did.hidden + did.letters) { res.tactics = [...res.tactics, { id: 'disguise', w: 2.2, hits: [] }]; if (res.level === 'safe') Object.assign(res, { level: 'careful', score: 30, top: 'disguise' }); }
    return res;
  };

  /* ---------- QR codes ---------- */
  RK.analyzeUPI = function (payload) {
    const q = payload.slice(payload.indexOf('?') + 1);
    const P = new URLSearchParams(q);
    const upi = { pa: P.get('pa') || '', pn: P.get('pn') || '', am: P.get('am') || '', tn: P.get('tn') || '', mode: P.get('mode') || '' };
    const words = (upi.pn + ' . ' + upi.tn);
    const r = RK.analyzeText(words, 'upi');
    const tac = {}; r.tactics.forEach(t => (tac[t.id] = { w: t.w, hits: t.hits }));
    const add = (id, w, h) => { const t = tac[id] || (tac[id] = { w: 0, hits: [] }); t.w += w; t.hits.push(h); };
    if (/refund|cash ?back|prize|reward|lottery|kbc|receive|credit|bonus|won|winning|gift|इनाम|रिफ़ंड/i.test(words)) add('qrtrap', 5, upi.tn || upi.pn);
    const personal = /@(ybl|ibl|axl|paytm|ptyes|ptaxis|okaxis|oksbi|okhdfcbank|okicici|upi|apl|yapl|fbl|jupiteraxis|slc|kotak|icici|sbi|hdfcbank)$/i.test(upi.pa) || /^\d{10}@/.test(upi.pa);
    if (/bank|rbi|sbi|police|govt|government|income ?tax|customer ?care|support|helpdesk|cyber|court|customs|electricity|bijli/i.test(upi.pn) && personal) add('authority', 3.2, upi.pn);
    const auto = RK.autopay && RK.autopay(payload);
    if (auto) { upi.auto = auto; add('autopay', 3.2, '₹' + (upi.am || '?')); }
    else if (upi.am && +upi.am > 0) add('qrtrap', +upi.am >= 2000 ? 1.6 : 0.8, '₹' + upi.am);
    const res = pack('upi', payload, tac, [], [], { upi });
    return res;
  };

  RK.analyzeQR = function (payload) {
    payload = String(payload || '').trim();
    if (/^upi:\/\//i.test(payload)) return RK.analyzeUPI(payload);
    const r = RK.analyzeText(payload, 'qr');
    r.qr = true;
    return r;
  };

  RK._internals = { lev, deLeet, negated, score };
})();
