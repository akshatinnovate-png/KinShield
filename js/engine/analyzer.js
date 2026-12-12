/* LabelLens — analysis engine.
   Takes raw OCR text → finds expiry / mfg dates, recognises medicines,
   flags harmful food ingredients, reads the nutrition table and scores the product. */
(function () {
  const LL = window.LL = window.LL || {};
  const DAY = 86400000;
  const MON = { JAN:1, FEB:2, MAR:3, APR:4, MAY:5, JUN:6, JUL:7, AUG:8, SEP:9, OCT:10, NOV:11, DEC:12 };
  const MON_RE = 'JAN(?:UARY)?|FEB(?:RUARY)?|MAR(?:CH)?|APR(?:IL)?|MAY|JUNE?|JULY?|AUG(?:UST)?|SEPT?(?:EMBER)?|OCT(?:OBER)?|NOV(?:EMBER)?|DEC(?:EMBER)?';
  const monNum = s => MON[s.slice(0, 3)];

  /* ---------------- text clean-up (length preserving) ---------------- */
  function clean(raw) {
    const orig = (raw || '').replace(/\r/g, '');
    let t = orig.replace(/[“”]/g, '"').replace(/[‘’`´]/g, "'").replace(/[–—−]/g, '-');
    let up = t.toUpperCase();
    if (up.length !== t.length) up = t; // safety for odd unicode
    else t = up;
    // OCR confuses O/0, I/1, S/5 inside date-like tokens: 12/2O25 → 12/2025
    t = t.replace(/(?<![A-Z])[0-9OILSZ]{1,4}(?:\s?[\/\-\.]\s?[0-9OILSZ]{1,4}){1,2}(?![A-Z])/g, m =>
      ((m.match(/\d/g) || []).length >= 2) ? m.replace(/O/g, '0').replace(/[IL]/g, '1').replace(/S/g, '5').replace(/Z/g, '2') : m);
    t = t.replace(new RegExp('(' + MON_RE + ')([\\s\\.\\-\\/,\']*)([0-9OIS]{2,4})', 'g'), (m, a, b, c) =>
      ((c.match(/\d/g) || []).length >= 2) ? a + b + c.replace(/O/g, '0').replace(/I/g, '1').replace(/S/g, '5') : m);
    return { orig: orig.length === t.length ? orig : t, T: t };
  }

  /* ---------------- dates ---------------- */
  const y4 = y => (y < 100 ? 2000 + y : y);
  function validDate(d) { return d.y >= 2000 && d.y <= 2049 && d.mo >= 1 && d.mo <= 12 && (!d.d || (d.d >= 1 && d.d <= 31)); }

  function findDates(T) {
    const out = [], used = [];
    const free = (s, e) => !used.some(([a, b]) => s < b && e > a);
    const pats = [
      // 15/03/2026, 15-03-26, 15.03.2026
      { re: /(?<![\d])(\d{1,2})\s?[\/\-\.]\s?(\d{1,2})\s?[\/\-\.]\s?(\d{4}|\d{2})(?!\d)/g,
        f: m => { let d = +m[1], mo = +m[2]; if (mo > 12 && d <= 12) [d, mo] = [mo, d]; return { d, mo, y: y4(+m[3]) }; } },
      // 15 MAR 2026, 15-MAR-26
      { re: new RegExp('(?<![\\d])(\\d{1,2})\\s*[\\/\\-\\.\\s]?\\s*(' + MON_RE + ')\\.?\\s*[\\/\\-\\.\\s,\']\\s*(\\d{4}|\\d{2})(?!\\d)', 'g'),
        f: m => ({ d: +m[1], mo: monNum(m[2]), y: y4(+m[3]) }) },
      // MAR 2026, MAR.26, MAR-2026
      { re: new RegExp('(?<![A-Z])(' + MON_RE + ')\\.?\\s*[\\/\\-\\.\\s,\']?\\s*(\\d{4}|\\d{2})(?!\\d)', 'g'),
        f: m => ({ d: null, mo: monNum(m[1]), y: y4(+m[2]) }) },
      // 03/2026, 03-26, 03.2026
      { re: /(?<![\d\/\.\-])(\d{1,2})\s?[\/\-\.]\s?(\d{4}|\d{2})(?![\d\/\.\-])(?!\s*(?:MG|G\b|ML|KG|%|MCG|IU))/g,
        f: m => ({ d: null, mo: +m[1], y: y4(+m[2]), weak: m[2].length === 2 }) },
      // 03 2026 (space separated, 4-digit year)
      { re: /(?<![\d])(\d{1,2})\s(20[2-4]\d)(?!\d)/g, f: m => ({ d: null, mo: +m[1], y: +m[2], weak: true }) }
    ];
    for (const p of pats) {
      let m; p.re.lastIndex = 0;
      while ((m = p.re.exec(T))) {
        const s = m.index, e = s + m[0].length;
        if (!free(s, e)) continue;
        const d = p.f(m);
        if (!validDate(d)) continue;
        used.push([s, e]);
        out.push(Object.assign(d, { start: s, end: e, raw: m[0].trim() }));
      }
    }
    return out.sort((a, b) => a.start - b.start);
  }

  const KW_RE = [
    { type: 'exp', re: /\bE[XK][PFR](?![A-Z]{2})|EXPIRY|EXPIRES|EXPIRATION|USE\s*BY|USE\s*BEFORE|BEST\s*BEFORE|BEST\s*BY|\bBB\b|VALID\s*(?:TILL|UPTO|UNTIL)|\bE\.\s?D\b/g },
    { type: 'mfg', re: /\bMFG(?!\.?\s*LIC)|\bMFD(?!\.?\s*(?:BY|AND|FOR|LIC))|MANUFACTURED(?!\s*(?:BY|AND|FOR))|MANUFACTURING\s*DATE|DATE\s*OF\s*(?:MFG|MANUF|PACK)|\bPKD\b(?!\.?\s*BY)|PACKED\s*(?:ON|DATE)|PACKING\s*DATE|\bM\.\s?D\b|\bDOM\b|\bPROD\b|PRODUCTION/g }
  ];

  function findExpiry(T) {
    // relative phrase: "BEST BEFORE 6 MONTHS FROM MFG"
    let rel = null, T2 = T;
    const relRe = /(?:BEST\s*BEFORE|USE\s*(?:BY|WITHIN)|CONSUME\s*WITHIN|SHELF\s*LIFE)[^0-9\n]{0,15}(\d{1,2})\s*(MONTHS?|DAYS?|YEARS?)/;
    const rm = relRe.exec(T);
    if (rm) {
      rel = { n: +rm[1], unit: rm[2][0] };
      T2 = T.slice(0, rm.index) + ' '.repeat(rm[0].length) + T.slice(rm.index + rm[0].length);
    }
    const dates = findDates(T2);
    const events = [];
    for (const k of KW_RE) { let m; k.re.lastIndex = 0; while ((m = k.re.exec(T2))) events.push({ kind: 'kw', type: k.type, pos: m.index }); }
    dates.forEach(d => events.push({ kind: 'date', pos: d.start, d }));
    events.sort((a, b) => a.pos - b.pos);
    let queue = [];
    for (const ev of events) {
      if (ev.kind === 'kw') { queue.push(ev); continue; }
      queue = queue.filter(k => ev.pos - k.pos < 90);
      if (queue.length) { ev.d.type = queue.shift().type; ev.d.labeled = true; }
      else ev.d.type = 'none';
    }
    const exps = dates.filter(d => d.type === 'exp');
    const mfgs = dates.filter(d => d.type === 'mfg');
    const none = dates.filter(d => d.type === 'none' && !d.weak);
    const key = d => d.y * 10000 + d.mo * 100 + (d.d || 0);
    let exp = exps.sort((a, b) => key(b) - key(a))[0] || null;
    let mfg = mfgs.sort((a, b) => key(a) - key(b))[0] || null;
    let guessed = false;
    if (exp && mfg && key(exp) < key(mfg)) [exp, mfg] = [mfg, exp];
    if (!exp && rel && mfg) {
      const base = new Date(mfg.y, mfg.mo - 1, mfg.d || 1);
      if (rel.unit === 'M') base.setMonth(base.getMonth() + rel.n);
      else if (rel.unit === 'Y') base.setFullYear(base.getFullYear() + rel.n);
      else base.setDate(base.getDate() + rel.n);
      exp = { y: base.getFullYear(), mo: base.getMonth() + 1, d: mfg.d ? base.getDate() : null, computed: true, raw: rm[0] };
    }
    if (!exp && none.length) {
      const cand = none.filter(d => !mfg || key(d) > key(mfg)).sort((a, b) => key(b) - key(a));
      if (cand.length) { exp = cand[0]; guessed = true; }
      if (!mfg && none.length >= 2) { const lo = none.sort((a, b) => key(a) - key(b))[0]; if (lo !== exp) mfg = lo; }
    }
    const toDate = (d, end) => d.d ? new Date(d.y, d.mo - 1, d.d, end ? 23 : 0, end ? 59 : 0) : (end ? new Date(d.y, d.mo, 0, 23, 59) : new Date(d.y, d.mo - 1, 1));
    return {
      expiry: exp ? Object.assign({}, exp, { date: toDate(exp, true), guessed }) : null,
      mfg: mfg ? Object.assign({}, mfg, { date: toDate(mfg, false) }) : null,
      rel, dates
    };
  }

  /* ---------------- medicines ---------------- */
  function lev(a, b) {
    const m = a.length, n = b.length; if (!m) return n; if (!n) return m;
    let prev = Array.from({ length: n + 1 }, (_, i) => i);
    for (let i = 1; i <= m; i++) {
      const cur = [i];
      for (let j = 1; j <= n; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = cur;
    }
    return prev[n];
  }

  const COMMON = new Set(['TABLET', 'TABLETS', 'CAPSULE', 'CAPSULES', 'REPLACE', 'CONTAINS', 'CONTROL', 'STORAGE', 'MOISTURE', 'CHILDREN', 'PHYSICIAN', 'DIRECTED', 'EXCIPIENTS', 'COLOURS', 'PROTECT', 'CALCIUM', 'PROTEIN', 'SODIUM']);
  function detectMeds(T) {
    const words = T.match(/[A-Z][A-Z0-9\-]{2,}/g) || [];
    const set = new Set(words);
    const flat = T.replace(/\s+/g, ' ');
    const res = [];
    for (const med of LL.MEDICINES) {
      let best = 0, hit = null;
      for (const k of med.keys) {
        const K = k.toUpperCase(); let s = 0;
        if (K.includes(' ')) { if (flat.includes(K)) s = 3; }
        else if (set.has(K) || (K.length >= 4 && words.some(w => w.startsWith(K) && w.length <= K.length + 4 && /[\-\d]/.test(w.slice(K.length, K.length + 1))))) s = 3;
        else if (K.length >= 7) {
          const tol = K.length >= 9 ? 2 : 1;
          for (const w of words) if (!COMMON.has(w) && Math.abs(w.length - K.length) <= tol && lev(w, K) <= tol) { s = 2; break; }
        }
        if (s > best) { best = s; hit = k; }
      }
      if (best) res.push({ med, score: best + (med.keys[0] === hit ? 0.5 : 0), hit });
    }
    return res.sort((a, b) => b.score - a.score);
  }

  function medDetails(T, meds) {
    let strength = null, form = null;
    if (meds.length) {
      const idx = T.search(new RegExp(meds[0].hit.toUpperCase().replace(/[-]/g, '\\-').slice(0, 6)));
      const seg = idx >= 0 ? T.slice(idx, idx + 120) : T;
      const sm = seg.match(/(\d+(?:\.\d+)?)\s*(MG|MCG|IU|G)\b/) || T.match(/(\d+(?:\.\d+)?)\s*(MG|MCG|IU)\b/);
      if (sm) strength = sm[1] + ' ' + sm[2].toLowerCase();
    }
    const fm = T.match(/\b(TABLETS?|CAPSULES?|SYRUP|SUSPENSION|INJECTION|DROPS|OINTMENT|CREAM|GEL|SACHETS?|INHALER|GRANULES)\b/);
    if (fm) form = fm[1].replace(/S$/, '').toLowerCase();
    const bm = T.match(/(?:B\.?\s?NO|BATCH\s*(?:NO)?|LOT\s*(?:NO)?)\s*\.?\s*[:\-]?\s*([A-Z0-9][A-Z0-9\-\/]{2,14})/);
    const pm = T.match(/M\.?\s?R\.?\s?P\.?[^0-9\n]{0,14}(\d{1,5}(?:\.\d{1,2})?)/) || T.match(/(?:RS\.?|₹|INR)\s*(\d{1,5}(?:\.\d{1,2})?)/);
    const warnings = [];
    for (const w of LL.MED_WARNINGS) {
      const m = T.match(w.re);
      if (m) warnings.push({ icon: w.icon, level: w.level, en: w.en.replace(/\{(\d)\}/g, (_, i) => m[i] || ''), hi: w.hi.replace(/\{(\d)\}/g, (_, i) => m[i] || '') });
    }
    // drop the weaker duplicate "prescription" warning when H1 found
    if (warnings.some(w => w.en.startsWith('Schedule H1'))) {
      const i = warnings.findIndex(w => w.en.startsWith('Prescription')); if (i >= 0) warnings.splice(i, 1);
    }
    return { strength, form, batch: bm ? bm[1] : null, mrp: pm ? pm[1] : null, warnings };
  }

  /* ---------------- mode ---------------- */
  function detectMode(T, meds) {
    let food = 0, med = 0;
    const fw = [/INGREDIENT/, /NUTRITION/, /ENERGY/, /KCAL/, /PROTEIN/, /CARBOHYDRATE/, /TOTAL\s*FAT/, /SUGARS?\b/, /FSSAI/, /NET\s*(WT|WEIGHT|QUANTITY|QTY|VOL)/, /SERV(ING|E)/, /SODIUM/, /BISCUIT|CHIPS|SNACK|NAMKEEN|DRINK|BEVERAGE|JUICE|COOKIE|CHOCOLATE|NOODLE|WAFER/, /EMULSIFIER|INS\s*\d{3}/, /VEGETARIAN/, /ALLERGEN/, /PER\s*100\s*(G|ML)/];
    const mw = [/TABLETS?\b|CAPSULES?\b/, /\bI\.\s?P\.?(?![A-Z])/, /\bU\.?S\.?P\b|\bB\.P\.(?![A-Z])/, /SCHEDULE/, /DOSAGE|PHYSICIAN/, /COMPOSITION|EACH\s*(FILM|UNCOATED|ENTERIC|COATED|TABLET|CAPSULE|ML|SACHET|HARD)/, /\d\s*MG\b/, /B\.?\s?NO\b|BATCH/, /M\.?\s?L\.?\s?NO|MFG\.?\s*LIC/, /PHARMA|LABORATOR|\bDRUG/, /\bRX\b/];
    fw.forEach(r => { if (r.test(T)) food++; });
    mw.forEach(r => { if (r.test(T)) med++; });
    meds.forEach(m => { med += m.med.cat === 'vitamin' ? 0.4 : (m.score >= 3 ? 2.5 : 1); });
    if (food === 0 && med === 0) return 'unknown';
    return med > food ? 'medicine' : 'food';
  }

  /* ---------------- food ---------------- */
  function mask(T, re) { return T.replace(re, m => ' '.repeat(m.length)); }

  function ingredientSection(T) {
    const i = T.search(/INGRED[IE]?[AE]?NTS?|INGREDIENT/);
    if (i < 0) return null;
    const rest = T.slice(i + 10);
    const stop = rest.search(/NUTRITION|NUTRITIONAL|ALLERGEN|CONTAINS\s*(WHEAT|MILK|NUTS?|SOY|GLUTEN)|NET\s*(WT|WEIGHT|QTY|QUANTITY|VOL)|BEST\s*BEFORE|\bMFD\b|\bMFG\b|\bPKD\b|STORE\s|FSSAI|MARKETED|MANUFACTURED|CUSTOMER\s*CARE|PER\s*100\s*(G|ML)|ENERGY/);
    const len = 10 + (stop >= 0 ? stop : Math.min(rest.length, 900));
    return { start: i, end: i + len, text: T.slice(i, i + len) };
  }

  function nutritionSection(T) {
    const i = T.search(/NUTRITION|NUTRITIONAL|NUTRIENT|PER\s*100\s*(G|ML)|ENERGY/);
    return i < 0 ? null : T.slice(i, i + 1400);
  }

  const NUM = '(\\d{1,4}(?:[.,]\\d{1,2})?)';
  const NUTS = {
    energy: 'ENERGY[^0-9\\n]{0,18}' + NUM + '\\s*(KCAL|KJ|CAL)?',
    protein: 'PROTEINS?[^0-9\\n]{0,14}' + NUM + '\\s*(MG|G)?',
    carbs: 'CARBOHYDRATES?[^0-9\\n]{0,14}' + NUM + '\\s*(MG|G)?',
    addedSugar: 'ADDED\\s*SUGARS?[^0-9\\n]{0,12}' + NUM + '\\s*(MG|G)?',
    sugar: '(?<!ADDED\\s{0,3})(?:TOTAL\\s*)?(?<!ADDED\\s{0,3})SUGARS?(?!\\s*FREE)[^0-9\\n]{0,12}' + NUM + '\\s*(MG|G)?',
    satFat: 'SATURATED\\s*(?:FAT(?:TY\\s*ACIDS)?S?)?[^0-9\\n]{0,12}' + NUM + '\\s*(MG|G)?',
    transFat: 'TRANS\\s*(?:FAT(?:TY\\s*ACIDS)?S?)?[^0-9\\n]{0,12}' + NUM + '\\s*(MG|G)?',
    fat: '(?<!SATURATED\\s{0,3}|TRANS\\s{0,3})(?:TOTAL\\s*)?(?<!SATURATED\\s{0,3}|TRANS\\s{0,3})\\bFATS?\\b(?!\\s*FREE)[^0-9\\n]{0,12}' + NUM + '\\s*(MG|G)?',
    sodium: 'SODIUM[^0-9\\n]{0,12}' + NUM + '\\s*(MG|G)?',
    salt: '\\bSALT[^0-9\\n]{0,10}' + NUM + '\\s*(MG|G)\\b',
    fibre: 'FIB(?:RE|ER)[^0-9\\n]{0,12}' + NUM + '\\s*(MG|G)?'
  };

  /* OCR often drops tiny decimal points (9.7g → 97g, 0.4g → 04g) and reads "g" as "9".
     Build every plausible reading, in order of preference. */
  function candidates(raw, unit) {
    const s = raw.replace(',', '.'), out = [];
    const add = v => { v = Math.round(v * 100) / 100; if (isFinite(v) && v >= 0 && !out.includes(v)) out.push(v); };
    const variants = [s];
    if (!unit && !s.includes('.') && s.length >= 2 && s.endsWith('9')) variants.unshift(s.slice(0, -1)); // trailing "g" read as 9
    for (const x of variants) {
      if (x.includes('.')) { add(parseFloat(x)); continue; }
      if (x.length >= 2 && x[0] === '0') { add(+x / Math.pow(10, x.length - 1)); continue; } // 04 → 0.4
      add(+x);
      if (x.length >= 2) add(+x / 10);
      if (x.length >= 3) add(+x / 100);
    }
    return out;
  }

  function parseNutrition(T) {
    const sec = nutritionSection(T);
    const src = (sec || T).replace(/[¢©®]/g, '').replace(/\s+/g, ' ');
    const raw = {}, n = {};
    for (const [k, re] of Object.entries(NUTS)) {
      const r = new RegExp(re.replace(/\\s\*\(MG\|G\)\?$/, sec ? '\\s*(MG|G)?' : '\\s*(MG|G)\\b'));
      const m = src.match(r);
      if (m) raw[k] = { s: m[1], u: m[2] || '' };
    }
    // energy
    if (raw.energy) {
      let v = parseFloat(raw.energy.s.replace(',', '.'));
      if (raw.energy.u === 'KJ') v /= 4.184;
      if (v > 950) v /= 10;
      if (v > 0 && v <= 950) n.energy = Math.round(v);
    }
    // gram nutrients → candidate lists
    const C = {};
    for (const k of ['protein', 'carbs', 'fat', 'sugar', 'addedSugar', 'satFat', 'transFat', 'fibre']) {
      if (!raw[k]) continue;
      let c = candidates(raw[k].s, raw[k].u);
      if (raw[k].u === 'MG') c = c.map(v => v / 1000);
      c = c.filter(v => v <= 100);
      if (c.length) C[k] = c;
    }
    // choose protein / carbs / fat together so that calories add up to the printed energy
    const P = C.protein || [null], Cb = C.carbs || [null], F = C.fat || [null];
    let best = null;
    P.forEach((p, ip) => Cb.forEach((c, ic) => F.forEach((f, iF) => {
      const sum = (p || 0) + (c || 0) + (f || 0);
      if (sum > 105) return;
      let cost = (ip + ic + iF) * 0.06;
      if (n.energy && (p != null || c != null || f != null) && p != null && c != null && f != null) {
        const calc = 4 * p + 4 * c + 9 * f;
        cost += Math.abs(calc - n.energy) / Math.max(n.energy, 40);
      }
      if (!best || cost < best.cost) best = { cost, p, c, f };
    })));
    if (best) { if (best.p != null) n.protein = best.p; if (best.c != null) n.carbs = best.c; if (best.f != null) n.fat = best.f; }
    const pickBelow = (k, max) => { if (!C[k]) return; const ok = C[k].filter(v => max == null || v <= max + 0.05); n[k] = ok.length ? ok[0] : C[k][C[k].length - 1]; };
    pickBelow('sugar', n.carbs);
    pickBelow('addedSugar', n.sugar != null ? n.sugar : n.carbs);
    pickBelow('satFat', n.fat);
    pickBelow('transFat', n.satFat != null ? n.satFat : n.fat);
    pickBelow('fibre', n.carbs != null ? 100 - n.carbs - (n.protein || 0) - (n.fat || 0) + 2 : null);
    for (const k of Object.keys(n)) if (k !== 'energy') n[k] = Math.round(n[k] * 10) / 10;
    // sodium / salt
    if (raw.sodium) {
      let v = parseFloat(raw.sodium.s.replace(',', '.'));
      if (raw.sodium.u === 'G' || (!raw.sodium.u && v < 10)) v *= 1000;
      if (v <= 8000) n.sodium = Math.round(v);
    }
    if (raw.salt) { let v = parseFloat(raw.salt.s.replace(',', '.')); if (raw.salt.u === 'MG') v /= 1000; if (v <= 20) n.salt = v; }
    if (n.sodium == null && n.salt != null) n.sodium = Math.round(n.salt * 400);
    if (n.addedSugar != null && (n.sugar == null || n.sugar < n.addedSugar)) n.sugar = n.addedSugar;
    const drink = /PER\s*100\s*ML|100\s*ML/.test(src);
    const nm = T.match(/NET\s*(?:WT|WEIGHT|QUANTITY|QTY|CONTENTS?|VOL(?:UME)?)\.?\s*[:\-]?\s*(\d+(?:\.\d+)?)\s*(KG|GMS?|G|ML|LTRS?|LITRES?|L)\b/);
    let net = null;
    if (nm) {
      let v = parseFloat(nm[1]); const u = nm[2];
      if (u === 'KG' || u.startsWith('L')) v *= 1000;
      net = { v, unit: /ML|^L/.test(u) ? 'ml' : 'g' };
    }
    return { n, drink: drink || (net && net.unit === 'ml'), net, found: Object.keys(n).length };
  }

  function levels(n, drink) {
    const th = drink
      ? { sugar: [2.5, 11.25], fat: [1.5, 8.75], satFat: [0.75, 2.5], sodium: [120, 300] }
      : { sugar: [5, 22.5], fat: [3, 17.5], satFat: [1.5, 5], sodium: [120, 600] };
    const out = {};
    for (const k of Object.keys(th)) if (n[k] != null) out[k] = n[k] > th[k][1] ? 'high' : n[k] > th[k][0] ? 'med' : 'low';
    return out;
  }

  const LAST = new Set(['sugar', 'glucose', 'fructose', 'palm']);
  let INS_MAP = null;

  function analyzeFood(T) {
    if (!INS_MAP) {
      INS_MAP = {};
      LL.INGREDIENTS.forEach(i => (i.ins || []).forEach(c => { INS_MAP[c] = i; }));
    }
    const sec = ingredientSection(T);
    let S, off = 0;
    if (sec) { S = sec.text; off = sec.start; }
    else {
      S = mask(T, /^.*(TOTAL\s*SUGAR|ADDED\s*SUGAR|SUGARS?\s*[\(\d]|NUTRITION|ENERGY|PROTEIN|CARBOHYDRATE|SODIUM|\bFAT\b).*$/gm);
      S = mask(S, /NO\s*ADDED\s*SUGAR|SUGAR\s*-?\s*FREE|LESS\s*SUGAR|ZERO\s*SUGAR/g);
    }
    const list = [...LL.INGREDIENTS].sort((a, b) => LAST.has(a.id) - LAST.has(b.id));
    const spans = [], found = new Map();
    const add = (ing, s, e, txt) => {
      spans.push({ s, e, level: ing.level, id: ing.id });
      if (!found.has(ing.id)) found.set(ing.id, { ing, count: 0, match: txt.trim() });
      found.get(ing.id).count++;
    };
    for (const ing of list) {
      const re = new RegExp(ing.re, 'g'); let m;
      while ((m = re.exec(S))) {
        if (!m[0].length) { re.lastIndex++; continue; }
        const s = m.index + off, e = s + m[0].length;
        if (spans.some(x => s < x.e && e > x.s)) continue;
        add(ing, s, e, m[0]);
      }
    }
    // INS / E numbers
    const insRe = /(?:INS|\bE)\s*-?\s*(\d{3,4})\s*([A-D])?(?![\d])|(?<=[\(,\s\/])(\d{3})\s*([A-D])?(?=\s*[\),\/\(]|\s*,|\s*$)(?!\s*(?:G\b|MG|KCAL|KJ|ML|%|KG))/gm;
    if (sec) {
      let m;
      while ((m = insRe.exec(S))) {
        const code = (m[1] || m[3]) + ((m[2] || m[4]) || '');
        const ing = INS_MAP[code] || INS_MAP[m[1] || m[3]];
        if (!ing) continue;
        const s = m.index + off, e = s + m[0].length;
        if (spans.some(x => s < x.e && e > x.s)) continue;
        add(ing, s, e, m[0]);
      }
    }
    // first ingredient
    let first = null;
    if (sec) {
      const body = sec.text.replace(/^INGRED\w*\s*[:\-.]?\s*/, '');
      const f = body.split(/[,;(]/)[0].replace(/\d+(\.\d+)?\s*%/, '').trim();
      if (f.length > 1) {
        first = { text: f, ing: null };
        for (const ing of list) if (new RegExp(ing.re).test(f)) { first.ing = ing; break; }
      }
    }
    const nut = parseNutrition(T);
    const lv = levels(nut.n, nut.drink);
    const flags = [...found.values()];
    const bad = flags.filter(f => f.ing.level !== 'green');
    const good = flags.filter(f => f.ing.tag === 'good');
    const neutral = flags.filter(f => f.ing.level === 'green' && f.ing.tag !== 'good');

    // ---- score ----
    let score = null, breakdown = [];
    if (flags.length || nut.found) {
      score = 100;
      const pen = (pts, why) => { if (pts) { score += pts; breakdown.push({ pts, why }); } };
      let sugarPen = 0, colourPen = 0, otherPen = 0, goodPts = 0;
      for (const f of flags) {
        if (f.ing.sugar) sugarPen += f.ing.pts;
        else if (f.ing.tag === 'colour') colourPen += f.ing.pts;
        else if (f.ing.tag === 'good') goodPts += f.ing.pts;
        else otherPen += f.ing.pts;
      }
      pen(Math.max(sugarPen, -16), 'sugars');
      pen(Math.max(colourPen, -18), 'colours');
      pen(otherPen, 'additives');
      pen(Math.min(goodPts, 10), 'good');
      if (first && first.ing) {
        if (first.ing.sugar) pen(-8, 'firstSugar');
        else if (first.ing.id === 'maida') pen(-4, 'firstMaida');
        else if (first.ing.tag === 'good') pen(4, 'firstGood');
      }
      const n = nut.n;
      if (lv.sugar === 'high') pen(-18, 'nSugar'); else if (lv.sugar === 'med') pen(-6, 'nSugar');
      if (lv.satFat === 'high') pen(-14, 'nSat'); else if (lv.satFat === 'med') pen(-5, 'nSat');
      if (lv.fat === 'high') pen(lv.satFat ? -5 : -12, 'nFat');
      if (lv.sodium === 'high') pen(-14, 'nSalt'); else if (lv.sodium === 'med') pen(-4, 'nSalt');
      if (n.transFat != null && n.transFat > 0.2) pen(-15, 'nTrans');
      if (n.energy != null && !nut.drink && n.energy > 500) pen(-5, 'nEnergy');
      if (n.fibre != null) { if (n.fibre >= 6) pen(6, 'nFibre'); else if (n.fibre >= 3) pen(3, 'nFibre'); }
      if (n.protein != null && !nut.drink && n.protein >= 10) pen(5, 'nProtein');
      score = Math.max(0, Math.min(100, Math.round(score)));
    }
    const grade = score == null ? null : score >= 80 ? 'A' : score >= 65 ? 'B' : score >= 50 ? 'C' : score >= 35 ? 'D' : 'E';

    // sugar in teaspoons
    let tsp = null;
    if (nut.n.sugar != null) {
      tsp = { per100: Math.round(nut.n.sugar / 4 * 10) / 10 };
      if (nut.net && nut.net.v <= 3000) tsp.pack = Math.round(nut.n.sugar * nut.net.v / 100 / 4 * 10) / 10;
    }

    // claim check
    const has = id => found.has(id);
    const sugarNames = flags.filter(f => f.ing.sugar).map(f => f.ing);
    const claims = [];
    for (const c of LL.CLAIMS) {
      if (!c.re.test(T)) continue;
      let ok = true, why = null;
      switch (c.id) {
        case 'healthy': if (score != null && score < 50) { ok = false; why = 'lowScore'; } break;
        case 'grain': if ((first && first.ing && first.ing.id === 'maida') || (has('maida') && !has('wholegrain') && !has('millet'))) { ok = false; why = 'maidaFirst'; } break;
        case 'nosugar': if (sugarNames.some(s => s.id !== 'jaggery')) { ok = false; why = 'hasSugar'; } else if (flags.some(f => f.ing.tag === 'sweetener')) { ok = false; why = 'sweetener'; } break;
        case 'natural': if (flags.some(f => f.ing.tag === 'colour' || f.ing.id === 'artflavour')) { ok = false; why = 'artificial'; } break;
        case 'baked': if (has('palm') || has('trans')) { ok = false; why = 'palm'; } break;
        case 'notrans': if (has('trans') || has('interest')) { ok = false; why = 'transInside'; } break;
        case 'protein': if (nut.n.protein != null && nut.n.protein < 10) { ok = false; why = 'lowProtein'; } break;
      }
      claims.push({ claim: c, ok, why });
    }
    return { flags, bad, good, neutral, sugarNames, first, nut, levels: lv, score, grade, breakdown, tsp, claims, spans, hasIngredients: !!sec };
  }

  /* ---------------- main ---------------- */
  LL.analyze = function (rawText, modeHint) {
    const { orig, T } = clean(rawText);
    const meds = detectMeds(T);
    const autoMode = detectMode(T, meds);
    const mode = modeHint && modeHint !== 'auto' ? modeHint : autoMode;
    const ex = findExpiry(T);
    const now = new Date();
    let daysLeft = null, status = 'unknown';
    if (ex.expiry) {
      daysLeft = Math.floor((ex.expiry.date - now) / DAY);
      const soon = mode === 'food' ? 7 : 60;
      status = daysLeft < 0 ? 'expired' : daysLeft <= soon ? 'soon' : 'ok';
    }
    const r = { mode, autoMode, text: orig, T, expiry: ex.expiry, mfg: ex.mfg, rel: ex.rel, daysLeft, status, at: Date.now() };
    const hl = [];
    if (ex.expiry && ex.expiry.start != null) hl.push({ s: ex.expiry.start, e: ex.expiry.end, cls: status === 'expired' ? 'hl-red' : status === 'soon' ? 'hl-amber' : 'hl-green' });
    if (ex.mfg && ex.mfg.start != null) hl.push({ s: ex.mfg.start, e: ex.mfg.end, cls: 'hl-blue' });
    if (mode === 'medicine' || (mode === 'unknown' && meds.length)) {
      r.meds = meds;
      Object.assign(r, medDetails(T, meds));
      meds.forEach(m => {
        const K = m.hit.toUpperCase(); let i = T.indexOf(K);
        if (i >= 0) hl.push({ s: i, e: i + K.length, cls: 'hl-brand' });
      });
    }
    if (mode === 'food' || mode === 'unknown') {
      r.food = analyzeFood(T);
      r.food.spans.forEach(s => hl.push({ s: s.s, e: s.e, cls: s.level === 'red' ? 'hl-red' : s.level === 'amber' ? 'hl-amber' : 'hl-green' }));
    }
    r.highlights = hl;
    r.useful = !!(ex.expiry || (r.meds && r.meds.length) || (r.food && (r.food.flags.length >= 2 || r.food.nut.found >= 3)));
    return r;
  };

  /* Build an analysable label text from an Open Food Facts product */
  LL.offToText = function (p) {
    const n = p.nutriments || {};
    const g = k => n[k + '_100g'];
    const lines = [];
    if (p.product_name) lines.push(p.product_name);
    lines.push('INGREDIENTS: ' + (p.ingredients_text_en || p.ingredients_text || ''));
    lines.push('NUTRITION INFORMATION PER 100 ' + (/ml|l\b/i.test(p.quantity || '') ? 'ML' : 'G'));
    if (g('energy-kcal') != null) lines.push('ENERGY ' + g('energy-kcal') + ' KCAL');
    if (g('proteins') != null) lines.push('PROTEIN ' + g('proteins') + ' G');
    if (g('carbohydrates') != null) lines.push('CARBOHYDRATE ' + g('carbohydrates') + ' G');
    if (g('sugars') != null) lines.push('TOTAL SUGARS ' + g('sugars') + ' G');
    if (g('fat') != null) lines.push('TOTAL FAT ' + g('fat') + ' G');
    if (g('saturated-fat') != null) lines.push('SATURATED FAT ' + g('saturated-fat') + ' G');
    if (g('trans-fat') != null) lines.push('TRANS FAT ' + g('trans-fat') + ' G');
    if (g('sodium') != null) lines.push('SODIUM ' + Math.round(g('sodium') * 1000) + ' MG');
    if (g('fiber') != null) lines.push('DIETARY FIBRE ' + g('fiber') + ' G');
    const q = (p.quantity || '').match(/(\d+(?:\.\d+)?)\s*(g|kg|ml|l)\b/i);
    if (q) lines.push('NET QUANTITY ' + q[1] + ' ' + q[2].toUpperCase());
    return lines.join('\n');
  };

  LL._internals = { clean, findDates, findExpiry, detectMeds, parseNutrition, analyzeFood };
})();
