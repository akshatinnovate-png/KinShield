/* What strangers told this phone, in as few bytes as possible: UPI IDs, when, and whether there was
   pressure. Never the message itself. Kept for a day, on this device only. When a payment is about to
   be made, Origin Check uses it here and the bank receives only the verdict. */
(function (root) {
  'use strict';
  const KEY = 'ks.heard', DAY = 864e5, CALL = 36e5;
  // A photo reader mixes up letters that look alike, and so does someone copying an ID out of a photo
  const shape = pa => pa.toLowerCase().replace(/rn/g, 'm').replace(/vv/g, 'w').replace(/[._-]/g, '').replace(/[1i|]/g, 'l').replace(/0/g, 'o').replace(/5/g, 's').replace(/8/g, 'b').replace(/2/g, 'z');
  /** The same ID, give or take one misread letter. */
  function alike(a, b) {
    a = shape(a); b = shape(b);
    if (a === b) return true;
    if (Math.min(a.length, b.length) < 9 || Math.abs(a.length - b.length) > 1) return false;
    let i = 0, j = 0; while (a[i] && a[i] === b[i]) i++;
    while (j < Math.min(a.length, b.length) - i && a[a.length - 1 - j] === b[b.length - 1 - j]) j++;
    return Math.max(a.length, b.length) - i - j <= 1;
  }
  /** warned(pa): has the family warned about this payee? (alarm-core.js) */
  const make = (store, O, now = Date.now, warned = () => null) => {
    const read = () => { try { return JSON.parse(store.getItem(KEY) || '[]').filter(h => now() - h.at < DAY); } catch { return []; } };
    const save = l => { try { store.setItem(KEY, JSON.stringify(l.slice(0, 40))); } catch { /* storage full or off: the check simply knows less */ } };
    return {
      add(text, kind, danger) {
        const ids = O.ids(String(text || '').replace(/\s?[©®]\s?/g, '@')), call = kind === 'call';
        if (ids.length || (call && danger)) save([{ at: now(), kind, ids: ids.slice(0, 20), hot: danger || O.pressed(text) }, ...read()]);
      },
      /** A photo was checked and nothing could be read in it. For an hour, a new payee is worth a question. */
      unread() { save([{ at: now(), kind: 'photo', ids: [], hot: false, unread: true }, ...read()]); },
      /** Whose idea is this payment? saved: [{pa, pn, at}]. Returns { act, trace }. */
      check(pa, am, saved) {
        const l = read().filter(h => !h.unread || now() - h.at < CALL), names = { call: 'phone call', qr: 'QR code', msg: 'message', photo: 'photo' };
        const sources = l.map(h => ({ from: 'stranger', kind: h.kind, name: names[h.kind] || 'message', unread: !!h.unread,
          text: h.ids.concat(h.ids.some(x => alike(x, pa)) ? pa : []).join(' , ') + (h.hot ? ' , arrest' : '') }));
        if (warned(pa)) sources.push({ from: 'stranger', kind: 'family', name: 'family warning', unread: false, text: pa + ' , arrest' });
        // a payee saved less than a day ago is not the owner's own yet: a stranger may have asked for that too
        return O.check({ by: 'person', saved: saved.map(s => ({ ...s, fresh: (s.at || 0) > now() - DAY })), sources, onCall: l.some(h => h.kind === 'call' && h.hot && now() - h.at < CALL), pay: { pa, am } });
      },
      clear: () => store.removeItem(KEY),
    };
  };
  if (typeof module !== 'undefined' && module.exports) { module.exports = make; return; }
  root.RK.Heard = make(root.localStorage, root.RK.Origin, Date.now, pa => root.RK.alarm && root.RK.alarm.payee(pa));
})(typeof window !== 'undefined' ? window : globalThis);
