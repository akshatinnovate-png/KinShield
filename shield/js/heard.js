/* What strangers told this phone, in as few bytes as possible: UPI IDs, when, and whether there was
   pressure. Never the message itself. Kept for a day, on this device only. When a payment is about to
   be made, Origin Check uses it here and the bank receives only the verdict. */
(function (root) {
  'use strict';
  const KEY = 'ks.heard', DAY = 864e5, CALL = 36e5;
  const make = (store, O, now = Date.now) => {
    const read = () => { try { return JSON.parse(store.getItem(KEY) || '[]').filter(h => now() - h.at < DAY); } catch { return []; } };
    const save = l => { try { store.setItem(KEY, JSON.stringify(l.slice(0, 40))); } catch { /* storage full or off: the check simply knows less */ } };
    return {
      add(text, kind, danger) {
        const ids = O.ids(text), call = kind === 'call';
        if (ids.length || (call && danger)) save([{ at: now(), kind, ids: ids.slice(0, 20), hot: danger || O.pressed(text) }, ...read()]);
      },
      /** Whose idea is this payment? saved: [{pa, pn}]. Returns { act, trace }. */
      check(pa, am, saved) {
        const l = read(), names = { call: 'phone call', qr: 'QR code', msg: 'message' };
        const sources = l.map(h => ({ from: 'stranger', kind: h.kind, name: names[h.kind] || 'message', text: h.ids.join(' , ') + (h.hot ? ' , arrest' : '') }));
        const r = O.check({ by: 'person', saved, sources, onCall: l.some(h => h.kind === 'call' && h.hot && now() - h.at < CALL), pay: { pa, am } });
        // a payee saved only after a stranger named it is not the owner's own
        const late = saved.find(s => s.pa.toLowerCase() === pa.toLowerCase()), src = late && l.find(h => h.ids.includes(pa.toLowerCase()) && (late.at || 0) > h.at - CALL);
        if (src && r.act === 'pay') return { act: src.hot ? 'family' : 'ask', trace: [{ field: 'payee', origin: 'echo', act: src.hot ? 'family' : 'ask', why: 'This payee was saved after a stranger supplied the UPI ID.', src: names[src.kind] || 'message' }] };
        return r;
      },
      clear: () => store.removeItem(KEY),
    };
  };
  if (typeof module !== 'undefined' && module.exports) { module.exports = make; return; }
  root.RK.Heard = make(root.localStorage, root.RK.Origin);
})(typeof window !== 'undefined' ? window : globalThis);
