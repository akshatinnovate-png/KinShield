/* The checker page. Reads the file here, in this tab, and sends it nowhere. The example is made fresh with real keys by the same code the phones run. */
(function () {
  'use strict';
  const RK = window.RK, M = RK.Mandate, $ = s => document.querySelector(s), MIN = 6e4; let file = null, genuine = null, paidAt = null, known = '';
  async function draw(say) {
    const r = await RK.Record.verify(file, { ...(paidAt == null ? {} : { paidAt }), known }); $('#done').hidden = false; RK.recordView($('#view'), file, r); $('#note').textContent = say || ''; $('#back').hidden = file === genuine; $('#forge').hidden = file !== genuine || !r.ok; document.querySelectorAll('.tools form').forEach(f => { f.hidden = !r.ok; });
  }
  async function open(f, say) { genuine = file = f; paidAt = null; known = ''; $('#paid').value = ''; $('#fp').value = ''; await draw(say); $('#note').scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); }
  async function read(blob) { let f = null; if (blob.size < 6e6) try { f = JSON.parse(await blob.text()); } catch { /* not a record: said below */ } await open(f, blob.name); }
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])), WORDS = ['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine'], word = n => (n && WORDS[n]) || String(n);
  /** Several complaints at once: which of them are the same gang? */
  async function compare(files, say) {
    const rs = []; for (const f of files) rs.push(await RK.Record.verify(f.data)); const x = RK.link(rs), named = i => esc((rs[i].ok && rs[i].name) || files[i].file), big = x.groups.filter(g => g.length > 1).sort((a, b) => b.length - a.length), bad = rs.flatMap((r, i) => (r.ok ? [] : [i]));
    const MARK = { upi: v => `UPI ID ${esc(v)}`, account: v => `bank account ${esc(v)}`, phone: v => `phone number ${esc(v)}`, script: v => `the same script, ${v}% alike` }, el = $('#gang');
    el.className = 'gang'; el.innerHTML = `<h2>${!big.length ? 'Nothing links these complaints.' : big.length === 1 ? `${word(big[0].length)} of these ${word(files.length).toLowerCase()} complaints point to one gang.` : `These ${word(files.length).toLowerCase()} complaints point to ${big.length} gangs.`}</h2>
      <p>${big.length ? 'Each line is something two sealed records share. Scripts are compared by their print, so nobody read a message. Treat these as leads: a scammer can name an innocent person’s account.' : 'They share no account, phone number or script. That doesn’t prove they are separate.'}</p>
      <ul>${x.links.map(l => `<li><span>${named(l.a)}</span><em><b>${l.by.map(b => MARK[b.k](b.v)).join('<br>')}</b></em><span>${named(l.b)}</span></li>`).join('')}${x.groups.filter(g => g.length === 1).map(g => `<li class="alone"><span>${named(g[0])}</span><em>shares nothing with the others</em></li>`).join('')}${bad.map(i => `<li class="alone"><span>${named(i)}</span><em>left out: this record has been changed or is not a KinShield record</em></li>`).join('')}</ul>
      <div class="go">${files.map((f, i) => `<button class="btn" data-i="${i}">Open ${named(i)}</button>`).join('')}</div>`;
    el.hidden = false; $('#done').hidden = true; $('#note').textContent = say; el.querySelectorAll('[data-i]').forEach(b => { b.onclick = () => open(files[b.dataset.i].data, 'One of the complaints above.'); }); $('#note').scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  }
  async function take(list) { list = [...list].slice(0, 100); if (list.length < 2) { $('#gang').hidden = true; if (list[0]) read(list[0]); return; } const files = []; for (const b of list) { let data = null; if (b.size < 6e6) try { data = JSON.parse(await b.text()); } catch { /* said on the page */ } files.push({ file: b.name, data }); } compare(files, `${files.length} files.`); }
  $('#file').onchange = e => { take(e.target.files); e.target.value = ''; };
  addEventListener('dragover', e => { e.preventDefault(); document.body.classList.add('drop'); }); addEventListener('dragleave', e => { if (!e.relatedTarget) document.body.classList.remove('drop'); });
  addEventListener('drop', e => { e.preventDefault(); document.body.classList.remove('drop'); take(e.dataTransfer.files); });
  $('#time').onsubmit = e => { e.preventDefault(); const t = Date.parse($('#paid').value); paidAt = Number.isNaN(t) ? null : t; draw(paidAt == null ? '' : 'Using your bank’s time for the payment.'); };
  $('#print').onsubmit = e => { e.preventDefault(); known = $('#fp').value.trim(); draw(known ? 'Compared. See “Who can vouch for it”.' : ''); };
  $('#forge').onclick = () => { // what a dishonest bank clerk, or a scammer, would want: the payment an hour later, after the call
    file = JSON.parse(JSON.stringify(genuine)); let i = file.lines.findIndex(s => { try { const e = JSON.parse(s); return e.k === 'fact' && e.f === 'at'; } catch { return false; } }); if (i < 0) i = file.lines.length - 1;
    const e = JSON.parse(file.lines[i]); if (typeof e.v === 'number') e.v += 60 * MIN; else e.at += 60 * MIN; file.lines[i] = JSON.stringify(e); draw('One number in one line was changed.');
  };
  $('#back').onclick = () => { file = genuine; draw('The original again.'); };
  $('#many').onclick = async () => { // four made-up victims. What reaches this page is what their phones sealed
    const store = () => { const m = {}; return { getItem: k => m[k] ?? null, setItem: (k, v) => { m[k] = v; }, removeItem: k => { delete m[k]; } }; }, t = Date.now(), files = [];
    for (const [name, who, text, id] of [
      ['Asha, Kolkata', '+91 98123 45670', 'This is Inspector Sharma from CBI Mumbai. A parcel in your name with 5 passports was seized. You are under digital arrest. Do not tell your family.', 'rbi.verify@ybl'],
      ['Joseph, Kochi', '+91 90000 11111', 'Hello sir, Inspector Verma from CBI Delhi. One parcel in your name with 12 passports has been seized. U are under d1gital arrest, dont tell your family', 'safe.hold@okaxis'],
      ['Meena, Jaipur', '+91 90000 33333', 'Dear customer your electricity connection will be disconnected tonight because last month bill was not updated. Contact the officer now.', 'SAFE.hold@okaxis'],
      ['Harpreet, Ludhiana', '+91 90000 44444', 'Congratulations! Your number has won 25 lakh rupees in the lucky draw. Send the processing charge to claim your prize.', 'kbc.winner@paytm']]) {
      const s = store(), key = await M.generateIdentity(); await RK.guardBrain({ G: RK.GuardCore, M, P: RK.Print, analyze: t => RK.analyzeText(t, 'message'), heard: null, alarm: null, store: s, now: () => t, sign: async () => key }).event({ k: 'msg', key: 'm', app: 'WhatsApp', title: who, texts: [{ t: text, at: t }] });
      const r = RK.Record({ store: store(), now: () => t }); await r.gather(JSON.parse(s.getItem('ks.guard')), null); await r.add('fact', { f: 'ids', v: [id] }); files.push({ file: name, data: await r.file(key, name) });
    }
    await compare(files, 'An example. All four people are made up. The keys, seals and prints are real, made in your browser just now.');
  };
  $('#demo').onclick = async () => { $('#gang').hidden = true;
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
  if (location.hash === '#example') $('#demo').click(); if (location.hash === '#four') $('#many').click();
})();
