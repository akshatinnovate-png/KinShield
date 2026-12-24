/* The checker page. Reads the file here, in this tab, and sends it nowhere. The example is made fresh with real keys by the same code the phones run. */
(function () {
  'use strict';
  const RK = window.RK, M = RK.Mandate, $ = s => document.querySelector(s), MIN = 6e4; let file = null, genuine = null, paidAt = null, known = '';
  async function draw(say) {
    const r = await RK.Record.verify(file, { ...(paidAt == null ? {} : { paidAt }), known }); $('#done').hidden = false; RK.recordView($('#view'), file, r); $('#note').textContent = say || ''; $('#back').hidden = file === genuine; $('#forge').hidden = file !== genuine || !r.ok; document.querySelectorAll('.tools form').forEach(f => { f.hidden = !r.ok; });
  }
  async function open(f, say) { genuine = file = f; paidAt = null; known = ''; $('#paid').value = ''; $('#fp').value = ''; await draw(say); $('#note').scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); }
  async function read(blob) { let f = null; if (blob.size < 6e6) try { f = JSON.parse(await blob.text()); } catch { /* not a record: said below */ } await open(f, blob.name); }
  $('#file').onchange = e => { if (e.target.files[0]) read(e.target.files[0]); e.target.value = ''; };
  addEventListener('dragover', e => { e.preventDefault(); document.body.classList.add('drop'); }); addEventListener('dragleave', e => { if (!e.relatedTarget) document.body.classList.remove('drop'); });
  addEventListener('drop', e => { e.preventDefault(); document.body.classList.remove('drop'); if (e.dataTransfer.files[0]) read(e.dataTransfer.files[0]); });
  $('#time').onsubmit = e => { e.preventDefault(); const t = Date.parse($('#paid').value); paidAt = Number.isNaN(t) ? null : t; draw(paidAt == null ? '' : 'Using your bank’s time for the payment.'); };
  $('#print').onsubmit = e => { e.preventDefault(); known = $('#fp').value.trim(); draw(known ? 'Compared. See “Who can vouch for it”.' : ''); };
  $('#forge').onclick = () => { // what a dishonest bank clerk, or a scammer, would want: the payment an hour later, after the call
    file = JSON.parse(JSON.stringify(genuine)); let i = file.lines.findIndex(s => { try { const e = JSON.parse(s); return e.k === 'fact' && e.f === 'at'; } catch { return false; } }); if (i < 0) i = file.lines.length - 1;
    const e = JSON.parse(file.lines[i]); if (typeof e.v === 'number') e.v += 60 * MIN; else e.at += 60 * MIN; file.lines[i] = JSON.stringify(e); draw('One number in one line was changed.');
  };
  $('#back').onclick = () => { file = genuine; draw('The original again.'); };
  $('#demo').onclick = async () => {
    const mem = () => { const m = {}; return { getItem: k => m[k] ?? null, setItem: (k, v) => { m[k] = v; }, removeItem: k => { delete m[k]; } }; }, asha = await M.generateIdentity(), rohan = await M.generateIdentity(), WHO = '+91 98123 45670';
    let t = Date.now() - 20 * MIN; const now = () => t, from = t - 47 * MIN, her = RK.Record({ store: mem(), now }), his = RK.Record({ store: mem(), now }), people = [{ name: 'Rohan', phone: '919800000002', alg: rohan.alg, pub: rohan.pub }];
    const ask = await M.makeChange(asha, 'guard', { app: 'PayApp', k: 'call', who: WHO, mins: 12, video: true }, { from: 'Asha', now: from + 12 * MIN }), no = await M.makeDecision(rohan, ask.request, ask.hash, false, from + 14 * MIN);
    await her.gather({ S: { calls: [{ key: 'c', who: WHO, app: 'WhatsApp', video: true, from, to: from + 38 * MIN }], msgs: [{ id: 'm', at: from + 2 * MIN, who: WHO, app: 'WhatsApp', lvl: 'danger', why: 'authority' }] },
      log: [{ k: 'stop', at: from + 12 * MIN, app: 'PayApp' }, { k: 'asked', at: from + 12 * MIN, who: 'Rohan', token: ask.token }, { k: 'family-no', at: from + 14 * MIN, who: 'Rohan', token: no, alg: rohan.alg, pub: rohan.pub }] }, null);
    await her.add('told', { t: 'A man from the CBI kept me on video. He made me pay 49,000 from my other phone.' }); await her.add('fact', { f: 'paid', v: true }); await her.add('fact', { f: 'amount', v: 49000 }); await her.add('fact', { f: 'at', v: from + 31 * MIN }); await her.add('fact', { f: 'ids', v: ['rbi.verify@ybl'] });
    const warn = await RK.Alarm({ store: mem(), now }).sound(asha, { ids: ['rbi.verify@ybl'], phones: [WHO], rec: her.head() }); t += 3 * MIN;
    await RK.Alarm({ store: mem(), now, record: his }).accept(warn, [{ name: 'Asha', phone: '919800000001', alg: asha.alg, pub: asha.pub }]); await her.witness(await his.confirm(rohan, his.held()[0]), people); t += 6 * MIN; await her.add('done', { s: 'c1930' });
    await open(await her.file(asha, 'Asha'), 'An example. Asha and Rohan are made up. The keys and signatures are real, made in your browser just now.');
  };
  if (location.hash === '#example') $('#demo').click();
})();
