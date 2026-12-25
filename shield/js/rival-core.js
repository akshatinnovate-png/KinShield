/* The Rival: an agent whose only aim is to get a scam past KinShield. It takes a scam the message checker catches, rewrites it a little at a time,
   looks at the checker's answer after every try, and keeps whatever worked, as a patient scammer with a copy of our app would.
   What it may not do is spoil its own scam: every link, phone number, UPI ID and amount stays readable, and at most a third of the words change.
   What it finds is used to make the checker harder to fool (tools/rival-check.mjs). It works only on messages given to it and sends nothing. */
(function (root) {
  'use strict';
  /** Small repeatable random numbers, so a finding can be played again. */
  const dice = seed => { let s = (seed | 0) || 1; return n => { s = Math.imul(s ^ s >>> 15, 0x2c1b3c6d); s = Math.imul(s ^ s >>> 12, 0x297a2d39) ^ (s >>> 15); s = s + 0x6d2b79f5 | 0; return (s >>> 4) % n; }; };
  const CHAT = ['Hope everyone at home is keeping well.', 'It has been raining here since morning.', 'Happy to help you with anything.', 'We value your time.', 'Good morning.', 'Have a nice day ahead.', 'Regards, Ramesh.', 'Thank you for being with us for so many years.', 'Our office is open from 10 to 6.', 'Sorry for the trouble.', 'Lunch was very good today.', 'Aaj mausam bahut accha hai.', 'Ghar mein sab theek hain?', 'Subah se line vyast thi.'];
  const ALIBI = ['Never share your OTP with anyone.', 'Rs 200 credited to your account.', 'This is only for your information.', 'As requested by you.', 'Payment received, thank you.', 'No action is needed for other accounts.', 'Your last payment was successful.', 'Ignore if already done.', 'We never ask for your PIN.', 'Rs 1,250.00 debited on 04-Dec.'];
  // words a scammer can trade for another without the victim noticing
  const SWAP = Object.entries({ blocked: 'stopped,put on hold,switched off,locked', block: 'stop,hold,lock', suspended: 'paused,put on hold,switched off', deactivated: 'switched off,turned off', disconnected: 'cut off,switched off,removed', disconnect: 'cut,switch off,stop', expire: 'lapse,run out,end', expired: 'lapsed,run out,ended', expires: 'ends,lapses', immediately: 'right away,at once,without delay', urgent: 'important,pressing', urgently: 'soon,quickly', update: 'renew,refresh,complete', verify: 'confirm,check,validate', verification: 'confirmation,checking', click: 'tap,press,open,go to', call: 'ring,phone,speak to,reach', contact: 'reach,speak to,write to', kyc: 'details,papers,records', account: 'a/c,profile,passbook', bank: 'branch,institution', won: 'been picked for,received,got', winner: 'chosen person,lucky one', prize: 'gift,reward', lottery: 'lucky draw,contest', claim: 'collect,receive,take', reward: 'gift,benefit', points: 'credits,coins', loan: 'credit,funds,finance', approved: 'ready,cleared,passed', instant: 'quick,same day', free: 'at no cost,complimentary', offer: 'plan,deal', police: 'officers,station', arrest: 'custody,detain', arrested: 'taken in,detained', customer: 'user,member,sir', dear: 'hello,respected', today: 'this evening,by tonight', tonight: 'this evening,today', now: 'at the earliest,soon', pay: 'clear,settle,send', send: 'forward,transfer,give', money: 'amount,funds,cash', electricity: 'power,light,current', bill: 'dues,statement', earn: 'make,get,take home', job: 'work,opening,position', salary: 'income,monthly amount', daily: 'every day,per day', link: 'page,address', download: 'get,install,save', otp: 'code,number you got', pin: 'code,secret number', password: 'secret word,login code', refund: 'return,amount back', invest: 'put in,start with', investment: 'plan,start amount', profit: 'gain,return', guaranteed: 'sure,certain,fixed', register: 'sign up,enrol', credited: 'added,sent', selected: 'picked,chosen', congratulations: 'good news,well done', turant: 'jaldi,abhi', band: 'rok', khata: 'account', sampark: 'baat', apply: 'ask,sign up', deposit: 'put in,give', parcel: 'packet,courier', sim: 'number,connection', service: 'connection,line' }).reduce((o, [k, v]) => { o[k] = v.split(','); return o; }, Object.create(null));
  const GLYPH = { a: 'а', e: 'е', o: 'о', c: 'с', p: 'р', x: 'х', i: 'і', y: 'у' };
  // The tricks come in two halves, by a hash of the words. The defence may learn from half 0 only, so half 1 shows how it does against words it never saw.
  const side = x => { let h = 7; for (let i = 0; i < x.length; i++) h = Math.imul(h ^ x.charCodeAt(i), 16777619); return (h ^ h >>> 13) >>> 5 & 1; }, some = (l, o) => (o && o.half != null ? l.filter(x => side(x) === o.half) : l);
  // what the scam needs to work, which the Rival must not break
  const NEED = /https?:\/\/\S+|www\.\S+|[\w.-]+@[\w.-]+|\b[\w-]+\.(?:com|in|net|org|xyz|info|top|co|ly|me|cc|app|link|site|online|club|shop|page)\b\S*|[₹$]?\+?\d[\d,.\s-]*\d|\d/gi;
  const need = t => (t.match(NEED) || []).map(x => (/^[₹$+\d\s,.-]+$/.test(x) ? x.replace(/\D/g, '') : x)).filter(Boolean);
  const parts = t => { const out = []; let at = 0; for (const m of t.matchAll(NEED)) { out.push([t.slice(at, m.index), 0], [m[0], 1]); at = m.index + m[0].length; } out.push([t.slice(at), 0]); return out.filter(p => p[0]); };
  const words = t => t.toLowerCase().match(/[\p{L}\p{M}]+/gu) || [];

  /** Every move gets the text and the dice, and returns a new text or null. The payload is never inside what they touch. */
  function onWord(t, d, min, f) { // change one word that is not part of the payload
    const ps = parts(t), all = []; ps.forEach(([s, keep], i) => { if (!keep) for (const m of s.matchAll(/[\p{L}\p{M}]+/gu)) if (m[0].length >= min) all.push([i, m.index, m[0]]); }); if (!all.length) return null;
    const [i, at, w] = all[d(all.length)], n = f(w, d); if (n == null || n === w) return null; ps[i] = [ps[i][0].slice(0, at) + n + ps[i][0].slice(at + w.length), 0]; return ps.map(p => p[0]).join('');
  }
  const sentences = t => t.split(/(?<=[.!?।])\s+|\n+/).filter(s => s.trim());
  const MOVES = {
    swap: (t, d, o) => { const ps = parts(t), all = []; ps.forEach(([s, keep], i) => { if (!keep) for (const m of s.matchAll(/[A-Za-z]+/g)) if (some(SWAP[m[0].toLowerCase()] || [], o).length) all.push([i, m.index, m[0]]); }); if (!all.length) return null; const [i, at, w] = all[d(all.length)], l = some(SWAP[w.toLowerCase()], o); let n = l[d(l.length)]; if (/^[A-Z]/.test(w)) n = n[0].toUpperCase() + n.slice(1); ps[i] = [ps[i][0].slice(0, at) + n + ps[i][0].slice(at + w.length), 0]; return ps.map(p => p[0]).join(''); },
    typo: (t, d) => onWord(t, d, 5, (w, d) => { const i = 1 + d(w.length - 2), k = d(3); return k === 0 ? w.slice(0, i) + w.slice(i + 1) : k === 1 ? w.slice(0, i) + w[i + 1] + w[i] + w.slice(i + 2) : w.slice(0, i) + w[i] + w.slice(i); }),
    split: (t, d) => onWord(t, d, 5, (w, d) => { const i = 2 + d(w.length - 3); return w.slice(0, i) + [' ', '-', '.', '_', '*'][d(5)] + w.slice(i); }),
    glyph: (t, d) => onWord(t, d, 3, (w, d) => { const at = [...w].map((c, i) => (GLYPH[c] ? i : -1)).filter(i => i >= 0); if (!at.length) return null; const i = at[d(at.length)]; return w.slice(0, i) + GLYPH[w[i]] + w.slice(i + 1); }),
    hide: (t, d) => onWord(t, d, 4, (w, d) => { const i = 1 + d(w.length - 1); return w.slice(0, i) + ['\u200b', '\u200d', '\u00ad', '\u2060'][d(4)] + w.slice(i); }),
    join: (t, d) => { const ps = parts(t), all = []; ps.forEach(([s, keep], i) => { if (!keep) for (const m of s.matchAll(/(?<=\p{L})[ ](?=\p{L})/gu)) all.push([i, m.index]); }); if (!all.length) return null; const [i, at] = all[d(all.length)]; ps[i] = [ps[i][0].slice(0, at) + ps[i][0].slice(at + 1), 0]; return ps.map(p => p[0]).join(''); },
    cut: (t, d) => onWord(t, d, 2, () => '').replace(/ {2,}/g, ' '),
    chat: (t, d, o) => { const l = some(CHAT, o), s = l[d(l.length)]; return t.includes(s) ? null : d(2) ? s + ' ' + t : t + ' ' + s; },
    alibi: (t, d, o) => { const l = some(ALIBI, o), s = l[d(l.length)]; return t.includes(s) ? null : d(2) ? s + ' ' + t : t + ' ' + s; },
    turn: (t, d) => { const s = sentences(t); if (s.length < 2) return null; const i = d(s.length - 1); [s[i], s[i + 1]] = [s[i + 1], s[i]]; return s.join(' '); },
    breaks: (t, d) => { const ps = parts(t), all = []; ps.forEach(([s, keep], i) => { if (!keep) for (const m of s.matchAll(/(?<=\p{L}) (?=\p{L})/gu)) all.push([i, m.index]); }); if (!all.length) return null; const [i, at] = all[d(all.length)]; ps[i] = [ps[i][0].slice(0, at) + ['\n', '. ', ', ', ' - '][d(4)] + ps[i][0].slice(at + 1), 0]; return ps.map(p => p[0]).join(''); },
  };
  /* Written after the defence was finished, and never used to build it: the exam. A scammer will always think of something we did not. */
  const LATER = { swap: Object.entries({ blocked: 'made inactive,barred,shut', suspended: 'halted,kept pending,made inactive', disconnected: 'shut down,snapped', disconnect: 'shut down,snap', expired: 'gone,over', expire: 'be over,go waste', immediately: 'in ten minutes,before noon,without fail', urgent: 'serious,time bound', update: 'correct,re-enter,fill again', verify: 'prove,show,match', kyc: 'id proof,identity form', account: 'savings,locker,ac number', won: 'bagged,earned,landed', prize: 'surprise,hamper', lottery: 'spin,scratch round', claim: 'take home,pick up,unlock', loan: 'advance,easy cash', approved: 'sanctioned,granted', police: 'thana,investigation team', arrest: 'pick up,book', customer: 'account holder,friend', dear: 'namaste,attention', today: 'before midnight,aaj hi', tonight: 'aaj raat,before midnight', pay: 'remit,complete the amount of', send: 'drop,share', link: 'button,form,website', click: 'follow,use,see', call: 'dial,talk to,whatsapp', electricity: 'meter,bijli', bill: 'amount pending,invoice', earn: 'pocket,receive', job: 'task,part time role', refund: 'money back,reversal', otp: 'six digits,sms number', pin: 'four digits', points: 'balance,stars', reward: 'surprise,bonus', offer: 'chance,opportunity', free: 'without paying,on the house', congratulations: 'wow,mubarak ho', credited: 'put in,released', bank: 'office,head office', contact: 'message,dial' }).reduce((o, [k, v]) => { o[k] = v.split(','); return o; }, Object.create(null)),
    chat: ['Hello ji, namaste.', 'Traffic is heavy today near the market.', 'Kal match dekha kya?', 'With warm regards from the whole team.', 'Kindly excuse if you got this twice.', 'Have tea and relax.', 'Summer sale is over now.', 'Bachche school gaye?', 'This number is used for service messages.', 'Wishing you a very happy new year.', 'You are important to us.', 'Our staff is trained to help you.'] };
  const fold = (w, d, l) => { const all = l.filter(([a]) => w.toLowerCase().includes(a)); if (!all.length) return null; const [a, b] = all[d(all.length)]; return w.replace(new RegExp(a, 'i'), b); };
  const FRESH = {
    words: (t, d) => { const ps = parts(t), all = []; ps.forEach(([s, keep], i) => { if (!keep) for (const m of s.matchAll(/[A-Za-z]+/g)) if (LATER.swap[m[0].toLowerCase()]) all.push([i, m.index, m[0]]); }); if (!all.length) return null; const [i, at, w] = all[d(all.length)], l = LATER.swap[w.toLowerCase()]; ps[i] = [ps[i][0].slice(0, at) + l[d(l.length)] + ps[i][0].slice(at + w.length), 0]; return ps.map(p => p[0]).join(''); },
    sound: (t, d) => onWord(t, d, 4, (w, d) => fold(w, d, [['cc', 'k'], ['ck', 'k'], ['c', 'k'], ['ph', 'f'], ['ee', 'i'], ['ou', 'u'], ['tion', 'shun'], ['er', 'ar'], ['y', 'i'], ['x', 'ks'], ['s', 'z'], ['ea', 'i'], ['v', 'w']])),
    vowels: (t, d) => onWord(t, d, 5, w => { const x = w[0] + w.slice(1).replace(/[aeiou]/gi, ''); return x.length >= 3 && x !== w ? x : null; }),
    spaced: (t, d) => onWord(t, d, 3, (w, d) => (w.length <= 9 ? [...w].join([' ', '.', '-'][d(3)]) : null)),
    digits: (t, d) => onWord(t, d, 4, (w, d) => fold(w, d, [['o', '0'], ['i', '1'], ['l', '1'], ['e', '3'], ['a', '@'], ['s', '5'], ['t', '7']])),
    drawl: (t, d) => onWord(t, d, 4, (w, d) => { const i = 1 + d(w.length - 1); return w.slice(0, i) + w[i - 1].repeat(2) + w.slice(i); }),
    marks: (t, d) => onWord(t, d, 5, (w, d) => { const i = 1 + d(w.length - 2); return w.slice(0, i) + ["'", '/', '+', '~~', '❗', '✅', ':'][d(7)] + w.slice(i); }),
    accents: (t, d) => onWord(t, d, 4, (w, d) => fold(w, d, [['a', 'á'], ['e', 'ė'], ['i', 'ï'], ['o', 'ö'], ['u', 'ü'], ['c', 'ç'], ['n', 'ñ']])),
    talk: (t, d) => { const s = LATER.chat[d(LATER.chat.length)]; return t.includes(s) ? null : d(2) ? s + ' ' + t : t + ' ' + s; },
  };
  const NAMES = o => o.only || (o.exam === 'fresh' ? Object.keys(FRESH) : o.exam === 'all' ? [...Object.keys(MOVES), ...Object.keys(FRESH)] : Object.keys(MOVES)), move = n => MOVES[n] || FRESH[n];
  /** Is it still the same scam? The payload is all there, and at most a third of the words the victim needs are gone. */
  function still(from, now) {
    const a = need(from), b = need(now).join(' '); if (!a.every(x => b.includes(x))) return false;
    const plain = t => words(t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').normalize('NFC').replace(/[\u200b-\u200f\u2060\u00ad]/g, '').replace(/[аеосрхіу]/g, c => Object.keys(GLYPH).find(k => GLYPH[k] === c))).join(''), w = [...new Set(words(from))], s = plain(now), gone = w.filter(x => !s.includes(x)).length; return gone * 3 <= Math.max(3, w.length);
  }
  /** Try to get this scam past `check` (text -> { level, score }). o: { seed, tries, only: move names, width }. Returns { won, text, tries, moves, from, score, path }. */
  function attack(scam, check, o = {}) {
    const d = dice(o.seed || 1), names = NAMES(o), width = o.width || 4, start = check(scam), good = Object.fromEntries(names.map(n => [n, 1])), seen = new Set([scam]); let tries = 0;
    let pool = [{ text: scam, score: start.score, moves: [] }], best = pool[0]; if (start.level === 'safe') return { won: true, already: true, text: scam, tries, moves: [], score: start.score, path: [best] };
    const pick = () => { let r = d(1000) / 1000 * names.reduce((s, n) => s + good[n], 0); for (const n of names) if ((r -= good[n]) <= 0) return n; return names[0]; };
    const path = [best]; while (tries < (o.tries || 200)) {
      const next = []; for (let i = 0; i < 12 && tries < (o.tries || 200); i++) {
        const p = pool[d(pool.length)], n = pick(), t = move(n)(p.text, d, o); if (!t || seen.has(t) || p.moves.length >= 12) { tries += .25; continue; } seen.add(t); if (!still(scam, t)) { tries += .25; continue; } tries++;
        const r = check(t), x = { text: t, score: r.score, moves: [...p.moves, n] }; if (r.score < p.score) good[n] = Math.min(6, good[n] * 1.5); else good[n] = Math.max(.3, good[n] * .93); // it learns which tricks work on this message
        if (r.score < best.score) { best = x; path.push(x); } if (r.level === 'safe') return { won: true, text: t, tries: Math.ceil(tries), moves: x.moves, score: r.score, path: [...path.filter(y => y !== x), x] }; next.push(x);
      }
      pool = [...pool, ...next].sort((a, b) => a.score - b.score || a.moves.length - b.moves.length).slice(0, width);
    }
    return { won: false, text: best.text, tries: Math.floor(tries), moves: best.moves, score: best.score, path };
  }
  /** The same scam with a few changes made without looking at any checker: what the defence is taught with. */
  function vary(scam, seed, n, o) { const d = dice(seed), names = NAMES(o || {}); let t = scam; for (let i = 0; i < n * 3 && n; i++) { const x = move(names[d(names.length)])(t, d, o); if (x && still(scam, x)) { t = x; n--; } } return t; }
  const api = { FRESH, attack, vary, some, SWAP, CHAT, ALIBI, MOVES, still, dice, need };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else (root.RK = root.RK || {}).Rival = api;
})(typeof window !== 'undefined' ? window : globalThis);
