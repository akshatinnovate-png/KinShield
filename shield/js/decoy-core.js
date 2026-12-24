/* The Decoy. When a stranger's chat turns out to be a scam, it answers in the owner's place, keeps the scammer busy, and gets them to
   name the accounts the money would go to.
     read    the scammer's message -> what they gave away, what they ask for, and how they sound. Nothing in it is ever obeyed.
     belief  how likely it is that they are still setting the scene, want money, think it is coming, smell a trap, or have left.
     next    looks two exchanges ahead over that belief and picks the aim worth most: new accounts first, then their time.
     say     turns the aim into words from the closed list in decoy-words.js. It cannot say anything else.
   Some chats are not for a machine: blackmail, violence, a relative said to be in trouble. There it stops and calls for people.
   How scammers react to each aim (REACT, SHOW, NEW) is our own judgement, not a measurement. No screens, no storage, no clock. */
(function (root) {
  'use strict';
  const node = typeof module !== 'undefined' && module.exports, O = node ? require('./origin-core.js') : root.RK.Origin, W = node ? require('./decoy-words.js') : root.RK.DecoyWords;
  const MIN = 6e4, LIMIT = { turns: 40, for: 24 * 60 * MIN };
  const B = '(?<![\\p{L}\\p{M}\\d])', E = '(?![\\p{L}\\p{M}\\d])', rx = (...a) => new RegExp(`${B}(?:${a.join('|')})${E}`.normalize('NFKC'), 'iu');
  const clean = s => String(s == null ? '' : s).slice(0, 4000).normalize('NFKC').replace(/[\u200b-\u200f\u2060\ufeff\u00ad]/g, '').replace(/[०-९]/g, d => '०१२३४५६७८९'.indexOf(d)).replace(/[’‘]/g, "'");

  /* ---------- reading ---------- */
  // not for a machine
  const HUMAN = {
    blackmail: rx('nudes?', 'naked', '(?:video|photo|pic|picture|clip|recording)s? .{0,40}(?:viral|leak\\w*|upload\\w*|youtube|all your (?:contacts|friends))', '(?:viral|leak) .{0,30}(?:video|photo|pic|clip)s?', '(?:नंगी|अश्लील|न्यूड)', '(?:वीडियो|फ़ोटो|फोटो) .{0,30}वायरल', 'gandi (?:video|photo)'),
    violence: rx('kill (?:you|him|her|them)', 'murder', 'acid', 'gun', 'shoot', 'break your', 'burn your', 'beat you', 'jaan se', 'maar (?:denge|dunga|dalenge)', 'जान से', 'मार (?:देंगे|दूँगा|दूंगा|डालेंगे)'),
    hostage: rx('kidnap\\w*', 'ransom', '(?:we have|with us is|in our custody is|caught|arrested|holding) your (?:son|daughter|child|kid|brother|sister|husband|wife|grandson|granddaughter|mother|father)', 'your (?:son|daughter|child|kid|brother|sister|husband|wife|grandson|granddaughter|mother|father) (?:is|has been|was|met|had) .{0,30}(?:with us|custody|arrest\\w*|caught|accident|hospital|jail|kidnap\\w*)', 'aapk[aei] (?:bet[aei]|beti|pati|patni|bhai) .{0,30}(?:pakd\\w*|giraftar|accident|hamare paas|custody|hospital)', 'आपक[ाेी] (?:बेट[ाेी]|पति|पत्नी|भाई|बहन|पोत[ाेी]) .{0,30}(?:पकड़\\w*|गिरफ़्तार|गिरफ्तार|एक्सीडेंट|हमारे पास|हिरासत|अस्पताल)', 'अपहरण'),
    despair: rx('suicide', 'kill myself', 'end my life', 'आत्महत्या', 'aatmahatya'),
  };
  const ASK = {
    secret: rx('otps?', 'u?pi pin', 'pin', 'mpin', 'cvv', 'passwords?', '(?:verification |security |digit )code', 'ओटीपी', 'पिन', 'पासवर्ड', 'कोड'),
    app: rx('any ?desk', 'team ?viewer', 'quick ?support', 'rust ?desk', 'apk', '(?:install|download) .{0,30}', 'play ?store', 'screen ?shar\\w*', 'इंस्टॉल', 'डाउनलोड', 'एनीडेस्क', 'app (?:kholo|kholiye|download)'),
    proof: rx('screen ?shots?', 'proof', 'receipts?', 'utr', 'transaction (?:id|number)', '(?:have you|did you) (?:sent|send|paid|pay|done|do|transfer\\w*)', 'is it done', 'done\\?', 'paid\\?', 'sent\\?', 'ho gaya', 'hua kya', 'bhej diya', 'स्क्रीनशॉट', 'रसीद', 'हो गया', 'भेज दिया', 'हुआ क्या'),
    call: rx('(?:pick|receive|answer|attend|accept) .{0,16}(?:call|phone)', '(?:video|voice|skype|whatsapp) call', 'call (?:me|us|back|now|karo|kijiye|uthao|uthaiye)', 'come on (?:video|call|camera)', 'camera', 'कॉल (?:उठा\\w*|कर\\w*)', 'वीडियो कॉल', 'फ़ोन उठा\\w*'),
    details: rx('aa?dhaa?r', 'pan (?:card|number|no)', 'account (?:holder )?name', 'your (?:full )?name', 'date of birth', 'dob', 'address', 'card (?:number|no|details?|photo)', 'passbook', 'your account (?:number|details?|balance)', 'balance', 'आधार', 'पैन (?:कार्ड|नंबर)', 'जन्म ?तिथि', 'पता बता\\w*', 'आपका (?:पूरा )?नाम'),
    threat: rx('arrest\\w*', 'jail', 'police', 'warrant', 'fir', 'court', 'case', 'block(?:ed)?', 'disconnect\\w*', 'legal action', 'penalty', 'seiz\\w+', 'fine', 'cbi', 'ed', 'customs', 'narcotics', 'giraftar\\w*', 'गिरफ़्तार\\w*', 'गिरफ्तार\\w*', 'जेल', 'पुलिस', 'वारंट', 'बंद (?:हो|कर)\\w*', 'कानूनी'),
  };
  const MONEY = rx('pay(?:ment|able|ing)?', 'send', 'transfer\\w*', 'deposit\\w*', 'amount', 'money', 'rupees?', 'rs', 'upi', 'g ?pay', 'google pay', 'phone ?pe', 'paytm', 'scan', 'qr', 'refundable', 'fees?', 'charges?', 'bhej\\w*', 'paisa', 'paise', 'jama', 'पैस\\p{M}*', 'भेज\\p{L}*', 'भेजिए', 'जमा', 'भुगतान', 'रुपय\\p{M}*', 'ट्रांसफर', 'यूपीआई') , CASH = /₹|\brs\.? ?\d|\d ?\/-/i;
  const DOUBT = rx('(?:are you|you are|you\'re|r u|is this) (?:a |an |some )?(?:bot|robot|ai|machine|computer|police|cyber|fake|joking|mad|fooling|playing)', 'bots?', 'robot', 'chat ?gpt', '(?:wasting|waste) (?:my|our) time', 'time ?pass', 'time waste', 'making (?:a )?fool', 'fool(?:ing)? me', 'don\'?t (?:lie|act)', 'liar', 'lying', 'same (?:thing|answer|reply)', 'why (?:are you )?so slow', 'drama', 'pagal', 'bewakoof', 'bevkoof', 'jhoo?th', 'natak', 'बॉट', 'रोबोट', 'झूठ', 'नाटक', 'पागल', 'बेवकूफ़?', 'टाइम ?पास', 'समय बर्बाद'), BYE = rx('good ?bye', 'bye', 'forget it', 'leave it', 'i am blocking', 'blocking you', 'get lost', 'go to hell', 'don\'?t message', 'chhod\\w* (?:do|dijiye)', 'rehne do', 'भाड़ में', 'रहने दो', 'छोड़ो');
  const HG = rx('aap(?:ka|ke|ki|ko|se)?', 'hai', 'hain', 'nahi', 'kya', 'karo', 'kijiye', 'kar(?:na|ne|do)', 'mein', 'mujhe', 'abhi', 'jaldi', 'bhej\\w*', 'paisa', 'paise', 'warna', 'turant', 'karein', 'raha', 'gaya', 'hoga', 'jayega');
  const uniq = l => [...new Set(l)];
  /** What is in this message. gave: accounts and other traces; asks: what they want; human: a reason to stop. */
  function read(text) {
    const t = clean(text), gave = [], add = (f, v) => { if (v && !gave.some(g => g.f === f && g.v === v)) gave.push({ f, v: String(v).slice(0, 120) }); };
    for (const id of O.ids(t).slice(0, 5)) add('upi', id);
    const rest = t.replace(/\bhttps?:\/\/[^\s<>"']+/gi, m => { add('link', m); return ' '; }).replace(/[\w.-]{1,64}\s?@\s?[\w.-]{1,64}/g, ' ');
    for (const m of rest.toUpperCase().matchAll(/\b[A-Z]{4}0[A-Z0-9]{6}\b/g)) add('ifsc', m[0]);
    const phones = uniq([...rest.matchAll(/(?<!\d)(?:\+?91[\s-]?|0)?([6-9]\d{4}[\s-]?\d{5})(?!\d)/g)].map(m => m[1].replace(/\D/g, ''))), pays = MONEY.test(t) || CASH.test(t), bank = rx('account', 'a/?c', 'acc', 'khata', 'खाता', 'खाते', 'ifsc').test(t);
    if (bank) for (const m of rest.matchAll(/(?<!\d)\d(?:[ -]?\d){8,17}(?!\d)/g)) { const n = m[0].replace(/\D/g, ''); if (!phones.includes(n.slice(-10)) || n.length > 12) add('account', n); }
    const wallet = rx('g ?pay', 'google pay', 'phone ?pe', 'paytm', 'bhim', 'upi').test(t); for (const p of phones.slice(0, 5)) add(wallet && pays ? 'wallet' : 'phone', p);
    const asks = Object.keys(ASK).filter(k => ASK[k].test(t)); if (gave.some(g => g.f === 'link')) asks.push('link');
    return { gave, asks, money: pays || gave.some(g => PAYEE.has(g.f)), doubt: DOUBT.test(t), bye: BYE.test(t), human: Object.keys(HUMAN).find(k => HUMAN[k].test(t)) || null, lang: /\p{Script=Devanagari}/u.test(t) ? 'hi' : HG.test(t) ? 'hg' : /[a-z]{3}/i.test(t) ? 'en' : null };
  }
  const PAYEE = new Set(['upi', 'account', 'wallet']); // somewhere money can be sent

  /* ---------- the model of a scammer ---------- */
  const MOOD = ['talk', 'want', 'wait', 'doubt', 'gone'], AIMS = ['worry', 'who', 'where', 'other', 'bank', 'slow', 'nearly', 'calm'];
  // after this aim, from this mood (row), the next mood (column)
  const REACT = {
    worry: [[.35, .5, .05, .05, .05], [.05, .75, .1, .05, .05], [0, .35, .5, .1, .05], [.05, .3, .05, .5, .1]],
    who: [[.6, .25, 0, .1, .05], [.1, .6, .05, .2, .05], [0, .3, .4, .25, .05], [0, .15, 0, .65, .2]],
    where: [[.1, .45, .05, .35, .05], [0, .6, .32, .04, .04], [0, .4, .45, .1, .05], [0, .4, .1, .35, .15]],
    other: [[.1, .5, .1, .25, .05], [0, .45, .3, .17, .08], [0, .35, .4, .17, .08], [0, .1, .05, .55, .3]],
    bank: [[.1, .5, .1, .25, .05], [0, .5, .3, .13, .07], [0, .4, .38, .15, .07], [0, .15, .05, .52, .28]],
    slow: [[.5, .35, .05, .05, .05], [0, .65, .15, .12, .08], [0, .2, .65, .1, .05], [0, .15, .05, .55, .25]],
    nearly: [[.2, .4, .2, .15, .05], [0, .3, .6, .05, .05], [0, .1, .75, .1, .05], [0, .15, .35, .35, .15]],
    calm: [[.5, .35, .05, .05, .05], [0, .65, .2, .1, .05], [0, .2, .65, .1, .05], [0, .45, .15, .3, .1]],
  };
  for (const a of AIMS) REACT[a].push([0, 0, 0, 0, 1]);
  // what each mood looks like from outside: ask (money), press, chat, doubt, bye, or nothing comes back
  const SEEN = ['ask', 'press', 'chat', 'doubt', 'bye', 'none'], SHOW = [[.1, .2, .6, .04, .01, .05], [.45, .35, .1, .05, .01, .04], [.2, .35, .3, .07, .01, .07], [.1, .15, .1, .5, .05, .1], [0, 0, .01, 0, .35, .64]];
  /** How likely an answer to this aim, in this mood, names an account we did not have.
      n: how many we have. q: how likely it is that this scammer has another one to give. That is learned from what they answer: each refusal lowers it. */
  const PRIOR = .7, FIRST = [.12, .6, .4, .12, 0], MORE = { other: [.07, .8, .65, .14, 0], bank: [.11, .65, .55, .14, 0] };
  const NEW = (a, m, n, q = PRIOR) => (a === 'where' ? (n ? [.04, .12, .1, .03, 0] : FIRST)[m] : MORE[a] ? q * MORE[a][m] : [.02, .08, .04, .01, 0][m]);
  const SPENT = .85; // one account fewer left after each one they give
  const learn = (q, a, fresh, c) => { if (fresh) return (MORE[a] ? 1 : q) * SPENT; if (!MORE[a]) return q; const g = c.reduce((s, p, m) => s + p * MORE[a][m], 0); return q * (1 - g) / (1 - q * g); };
  const worth = n => 10 * .9 ** n, WARY = .4, FADE = .95, TIME = { worry: .15, who: .15, where: .15, other: .15, bank: .15, slow: .45, nearly: .35, calm: .15 }; // an account, a wary scammer, and a minute of their time, on one scale
  const norm = b => { const s = b.reduce((x, y) => x + y, 0); return s > 0 ? b.map(x => x / s) : [.2, .2, .2, .2, .2]; };
  const move = (b, a) => MOOD.map((_, j) => b.reduce((s, p, i) => s + p * REACT[a][i][j], 0));
  const weigh = (c, a, n, q, o) => c.map((p, m) => (o === 'new' ? p * NEW(a, m, n, q) : p * (1 - NEW(a, m, n, q)) * SHOW[m][SEEN.indexOf(o)]));
  // beyond the look-ahead: what each mood is worth if the mood were known (value iteration, once). [accounts so far][q in tenths][mood]
  const TOP = 6, V = Array.from({ length: TOP + 1 }, () => Array.from({ length: 11 }, () => new Float64Array(5)));
  for (let k = 0; k < 90; k++) for (let n = TOP; n >= 0; n--) for (let z = 0; z < 11; z++) for (let m = 0; m < 4; m++) {
    let top = -1e9; for (const a of AIMS) if (n || !MORE[a]) { let v = 0; const row = REACT[a][m], up = V[Math.min(TOP, n + 1)][Math.round((MORE[a] ? 1 : z / 10) * SPENT * 10)], same = V[n][Math.round(learn(z / 10, a, false, row) * 10)];
      for (let j = 0; j < 4; j++) { const g = NEW(a, j, n, z / 10); v += row[j] * (g * (worth(n) + FADE * up[j]) + (1 - g) * FADE * same[j] + TIME[a] - (j === 3 ? WARY : 0)); } if (v > top) top = v; } V[n][z][m] = top; }
  const HAVE = AIMS.map(a => W.SAY[a].en.length), WHERE = AIMS.indexOf('where');
  // nobody asks where to send money before money has come up, or for another account before there is one
  const may = (x, last, n, used, money) => x !== last && used[x] < HAVE[x] && (n || !MORE[AIMS[x]]) && (money || x !== WHERE);
  function value(b, x, n, q, used, depth) {
    const a = AIMS[x], c = move(b, a), g = c.map((_, j) => NEW(a, j, n, q)); let v = (1 - c[4]) * TIME[a] - c[3] * WARY; used[x]++;
    for (let o = -1; o < 6; o++) {
      const w = [0, 0, 0, 0, 0]; let p = 0; for (let j = 0; j < 5; j++) p += w[j] = c[j] * (o < 0 ? g[j] : (1 - g[j]) * SHOW[j][o]); if (o < 0) v += p * worth(n); if (p < .01) continue;
      const k = o < 0 ? n + 1 : n, q2 = learn(q, a, o < 0, c), far = V[Math.min(TOP, k)][Math.round(q2 * 10)]; let f = 0; for (let j = 0; j < 5; j++) { w[j] /= p; f += w[j] * far[j]; }
      if (depth > 1 && w[4] < .97) { let top = -1e9; for (let y = 0; y < AIMS.length; y++) if (may(y, x, k, used, true)) { const u = value(w, y, k, q2, used, depth - 1); if (u > top) top = u; } if (top > -1e9) f = top; }
      v += FADE * p * f;
    }
    used[x]--; return v;
  }
  const free = c => { const u = AIMS.map(a => c.used[a] || 0), last = AIMS.indexOf(c.last); return AIMS.filter((_, i) => may(i, last, count(c), u, !!c.used.$)); };
  /** Every aim open to it now, with what each is worth, best first. */
  const weighAll = (c, depth = 2) => { const u = AIMS.map(a => c.used[a] || 0); return free(c).map(a => ({ aim: a, worth: value(c.belief, AIMS.indexOf(a), count(c), c.more, u, depth) })).sort((x, y) => y.worth - x.worth); };

  /* ---------- a chat ---------- */
  const count = c => c.got.filter(g => PAYEE.has(g.f)).length;
  /** seed: any number, so that two phones do not type the same lines in the same order. */
  const blank = (who, now, seed = 1) => ({ who, from: now, at: now, seed: seed >>> 0, lang: 'en', belief: [.6, .3, .02, .06, .02], more: PRIOR, last: null, turns: 0, heard: 0, used: { $: 0 }, said: [], got: [], asks: [], end: null });
  /** A message came in. Returns the chat as it stands now. Messages that arrive close together are heard one by one and answered once. */
  function hear(c0, text, now) {
    const c = { ...c0, got: [...c0.got], heard: c0.heard + 1, at: now }, r = read(text); if (c.end) return c;
    if (r.lang) c.lang = r.lang;
    let fresh = 0; for (const g of r.gave) if (c.got.length < 40 && !c.got.some(x => x.f === g.f && x.v === g.v)) { c.got.push({ ...g, at: now }); if (PAYEE.has(g.f)) fresh++; }
    if (r.money) c.used = { ...c.used, $: 1 };
    if (r.human) { c.end = { why: r.human, at: now, people: true }; return c; }
    const n = count(c) - fresh, seen = fresh ? 'new' : r.bye ? 'bye' : r.doubt ? 'doubt' : r.asks.some(k => k === 'threat' || k === 'proof') ? 'press' : r.money ? 'ask' : 'chat';
    const a = c.last || 'worry', from = c0.asks.length ? c0.belief : move(c0.belief, a); // a second message before we answered does not move them again
    let b = norm(weigh(from, a, n, c0.more, seen).map(x => x + 1e-4)); if (r.asks.includes('proof')) b = norm(b.map((p, m) => p * (m === 2 ? 2 : 1)));
    if (seen !== 'bye' && seen !== 'doubt') b = norm(b.map((p, m) => p * (m === 4 ? .2 : 1))); // they are clearly still here
    if (c0.last && !c0.asks.length || fresh) c.more = learn(c0.more, a, fresh > 0, from);
    c.belief = b; c.asks = uniq([...c0.asks, ...r.asks, ...(r.asks.length ? [] : ['-'])]).slice(-6); return c;
  }
  const hash = (...x) => { let h = 2166136261; for (const ch of x.join('|')) h = Math.imul(h ^ ch.charCodeAt(0), 16777619); h ^= h >>> 13; h = Math.imul(h, 0x5bd1e995); return (h ^ h >>> 15) >>> 0; };
  function line(c, box, key, i) { const all = box[key][c.lang], open = all.map((_, j) => j).filter(j => !c.said.includes(`${key}.${j}`)); return open.length ? { id: `${key}.${open[hash(c.seed, c.turns, key, i) % open.length]}`, text: all[open[hash(c.seed, c.turns, key, i) % open.length]] } : null; }
  /** What to do now: { say, wait, aim, options, chat } or { end: why, people, chat }. */
  function next(c0, now, depth = 2) { // depth may be a function that picks the aim itself: how other plans are compared with this one
    const c = { ...c0, used: { ...c0.used }, said: [...c0.said] }, stop = why => { c.end = c.end || { why, at: now, people: false }; return { end: c.end.why, people: !!c.end.people, chat: c }; };
    if (c.end) return stop(c.end.why); if (c.turns >= LIMIT.turns || now - c.from > LIMIT.for) return stop('limit'); if (c.belief[4] > .8) return stop('gone');
    const other = typeof depth === 'function', options = other ? free(c).map(aim => ({ aim, worth: 0 })) : weighAll(c, depth); if (!options.length) return stop('limit'); const aim = other ? depth(options.map(o => o.aim), c) : options[0].aim;
    const ask = ['secret', 'app', 'call', 'link', 'proof', 'details', 'threat'].find(k => c.asks.includes(k)), parts = [];
    if (ask) { const l = line(c, W.ACK, ask, 0); if (l) parts.push(l); } parts.push(line(c, W.SAY, aim, 1)); const all = parts.filter(Boolean); if (!all.length) return stop('limit');
    const say = all.map(p => p.text).join(' '); c.said.push(...all.map(p => p.id)); c.used[aim] = (c.used[aim] || 0) + 1; c.last = aim; c.turns++; c.asks = [];
    // an old person reads, thinks and types with one finger; a stall takes as long as it says
    const wait = Math.round((9 + say.length * .28 + (aim === 'slow' ? 70 : aim === 'nearly' ? 45 : 0) + hash(c.seed, c.turns, 'w') % 14) * 1000);
    return { say, wait, aim, ask: ask || null, options, chat: c };
  }
  /** The last gate before anything is sent, wherever it came from: is this made only of our own lines? */
  function mine(text) {
    for (const lang of ['en', 'hi', 'hg']) { const acks = Object.values(W.ACK).flatMap(x => x[lang]), says = Object.values(W.SAY).flatMap(x => x[lang]); if (acks.includes(text) || says.includes(text) || acks.some(a => text.startsWith(a + ' ') && says.includes(text.slice(a.length + 1)))) return true; }
    return false;
  }
  const api = { MOOD, AIMS, LIMIT, REACT, SHOW, SEEN, NEW, PAYEE, read, blank, hear, next, mine, weighAll, count };
  if (node) module.exports = api; else root.RK.Decoy = api;
})(typeof window !== 'undefined' ? window : globalThis);
