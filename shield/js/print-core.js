/* The script print. A scammer changes the number and the UPI ID every day, but not the script. This turns a message into 96 bytes that two
   phones can compare. It holds no words, names, numbers or links.
     words   links, numbers, names of accounts and filler words go; look-alike letters, l33t, stray hyphens and word endings are evened out.
     runs    every run of five letters in what is left. A swapped word or a typo spoils a few of them, not all.
     print   for each of 128 fixed shuffles of all possible runs, six bits of whichever of ours comes first (MinHash, Broder 1997).
             Two prints agree in a place about as often as the two messages share runs.
   This is not encryption (arXiv 2302.13635): someone who has a message, or guesses it well, can test whether a print fits it. So a print leaves the
   phone only for a sender the owner names as a scammer. Spam filters have shared digests like this since 2004 (Damiani et al., after Nilsimsa). */
(function (root) {
  'use strict';
  const K = 128, BITS = 6, LEAST = 6, SAME = .32, AB = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
  const LOOK = { а: 'a', е: 'e', о: 'o', р: 'p', с: 'c', у: 'y', х: 'x', і: 'i', ѕ: 's', ј: 'j', ԁ: 'd', ɡ: 'g', в: 'b', н: 'h', к: 'k', м: 'm', т: 't', α: 'a', ο: 'o', ε: 'e', ρ: 'p', ν: 'v', ι: 'i', κ: 'k', τ: 't', υ: 'u' }, LEET = { 0: 'o', 1: 'i', 3: 'e', 4: 'a', 5: 's', 7: 't', '@': 'a', $: 's' };
  const FILLER = new Set('a an the is are was be been am to of in on at for by and or if it its this that you your u ur we our i me my he she they them will shall can has have had do does did not no so as from with please pls plz sir madam dear hi hello ko ka ke ki se me mein hai h hain ho par pe aur ya ye yeh wo aap apka apke apki aapka aapke aapki kar karo kare kijiye है हैं के की का को में से पर और या यह आप आपका आपके आपकी कर करें'.split(' '));
  const stem = w => { if (/[^a-z]/.test(w)) return w; w = w.replace(/(.)\1+/g, '$1'); return w.length > 5 ? w.replace(/(?:ing|ed|es|s)$/, '') : w.length > 3 ? w.replace(/s$/, '') : w; };
  /** The words that make it this script and not another. */
  function words(text) {
    const t = [...String(text == null ? '' : text).slice(0, 6000).normalize('NFKC').toLowerCase().replace(/[\u200b-\u200f\u2060\ufeff\u00ad]/g, '')
      .replace(/https?:\/\/\S+|www\.\S+|\b[\w-]{1,64}\.(?:com|in|net|org|xyz|info|top|co|ly|me|cc|app|link|site|online|club|shop|page)\b(?:\/\S*)?/g, ' ').replace(/[\w.-]{1,64}@[\w.-]{1,64}/g, ' ')
      .normalize('NFKD').replace(/[\u0300-\u036f]/g, '').normalize('NFC')].map(c => (Object.hasOwn(LOOK, c) ? LOOK[c] : c)).join('').replace(/(?<=[a-z])[-.'’_*](?=[a-z])/g, '');
    const out = []; for (let w of t.split(/[^\p{L}\p{M}\d@$]+/u)) {
      if (/[a-z]/.test(w) && /[\d@$]/.test(w)) { const l = w.replace(/[^a-z]/g, '').length; if (l > 1 && l * 2 >= w.length) w = w.replace(/[0134570@$]/g, c => LEET[c]); }
      w = w.replace(/[@$]/g, ''); if (/\p{Nd}/u.test(w) || [...w].length < 2 || FILLER.has(w)) continue; out.push(stem(w)); }
    return out;
  }
  const runs = w => { const s = w.join(' '), f = new Set(); for (let i = 0; i + 5 <= s.length; i++) f.add(s.slice(i, i + 5)); return f; };
  const mix = h => { h ^= h >>> 16; h = Math.imul(h, 0x85ebca6b); h ^= h >>> 13; h = Math.imul(h, 0xc2b2ae35); return (h ^ h >>> 16) >>> 0; }, hash = s => { let h = 0x811c9dc5; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193); return mix(h); };
  const SALT = Array.from({ length: K }, (_, i) => mix(Math.imul(i + 1, 0x9e3779b1)));
  /** The print of a message, as 128 letters, or null when it is too short to be anyone's script. */
  function make(text) {
    const w = words(text); if (w.length < LEAST) return null; const f = [...runs(w)].map(hash); if (f.length < 24) return null; let out = '';
    for (let i = 0; i < K; i++) { let min = 0xffffffff; for (const h of f) { const x = mix(h ^ SALT[i]); if (x < min) min = x; } out += AB[min & 63]; } return out;
  }
  /** The prints to look for in a message that has just arrived: all of it, and stretches of 20, 40 and 80 words, in case the script is wrapped in harmless text. */
  function all(text) {
    const t = String(text == null ? '' : text).slice(0, 6000), w = t.split(/\s+/), out = new Set([make(t)]);
    for (const n of [20, 40, 80]) if (w.length > n * 1.25) for (let i = 0; i < w.length; i += n / 2) { out.add(make(w.slice(i, i + n).join(' '))); if (i + n >= w.length) break; } out.delete(null); return [...out].slice(0, 200);
  }
  const is = p => typeof p === 'string' && /^[\w-]{128}$/.test(p);
  /** How much of the two scripts is shared, 0 to 1. Two prints agree by luck in one place of 64, which is taken off. */
  function like(a, b) { if (!is(a) || !is(b)) return 0; let n = 0; for (let i = 0; i < K; i++) n += a[i] === b[i]; return Math.max(0, (n / K - 1 / 64) / (1 - 1 / 64)); }
  const same = (a, b) => like(a, b) >= SAME;
  const api = { make, all, is, like, same, words, SAME, LEAST, BITS };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else (root.RK = root.RK || {}).Print = api;
})(typeof window !== 'undefined' ? window : globalThis);
