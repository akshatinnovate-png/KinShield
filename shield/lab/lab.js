/* The Lab. With the bank running on this computer, every run is live. On the public page it replays
   runs saved by `kinshield record` (runs.json), and says so. */
(async () => {
  'use strict';
  const $ = id => document.getElementById(id), enc = new TextEncoder(), calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
  const el = (t, c, s) => { const e = document.createElement(t); if (c) e.className = c; if (s != null) e.textContent = s; return e; };
  const rs = p => '₹' + Math.round(p / 100).toLocaleString('en-IN');
  const runs = await (await fetch('runs.json')).json();
  const api = async (path, o) => { const r = await fetch('/core' + path, o); if (!r.ok) throw Error(r.status); return r.json(); };
  let live = false;
  if (location.pathname.includes('/shield/')) live = await api('/.well-known/kinshield.json').then(() => true, () => false);
  $('cSub').textContent = live ? 'A practice case, running now on this computer. Orange is stolen money. A yellow ring means a bank is holding it.' : `A practice case, recorded from a real run of the agent. Orange is stolen money. A yellow ring means a bank is holding it.`;
  $('foot').textContent = 'By team GoingAgain, Gulmohur High School. All people, banks and payments here are made up. ' + (live ? 'The engine is running on this computer.' : `Runs recorded on ${new Date(runs.recorded_on).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' })}. Start the bank on a laptop to run them live.`);

  // ------------------------------------------------------------ the chase
  const cv = $('net'), g = cv.getContext('2d');
  let R, T = 0, end = 60, playing = !calm, last = 0, shown = -1, pos = {}, W = 0, H = 0, nth = 0;
  const colX = l => W < 620 ? null : 60 + (W - 130) * l / 5;
  function load(run) {
    R = run; T = 0; shown = -1; $('steps').replaceChildren();
    R.moves = R.transfers.map((t, i) => ({ ...t, i }));
    end = Math.max(...R.moves.map(m => m.min), ...Object.values(R.holds).map(h => h.min), R.steps.at(-1).at / 60) + 6;
    layout(); if (calm) T = end; paint();
  }
  function layout() {
    const b = cv.getBoundingClientRect(), d = Math.min(devicePixelRatio || 1, 2); W = b.width; H = b.height; cv.width = W * d; cv.height = H * d; g.setTransform(d, 0, 0, d, 0, 0);
    pos = { victim: [0, .5], CASH: [5, .5] }; const by = {};
    for (const [a, l] of Object.entries(R.layer)) (by[l] = by[l] || []).push(a);
    for (const [l, as] of Object.entries(by)) as.forEach((a, i) => { pos[a] = [+l + 1, (i + .5) / as.length]; });
    for (const k in pos) { const [l, f] = pos[k]; pos[k] = W < 620 ? [16 + (W - 32) * (.03 + .94 * f), 26 + (H - 52) * l / 5] : [colX(l), 28 + (H - 56) * f]; }
  }
  const FLY = 2.2; // minutes a payment is drawn in flight
  function state(t) {
    const bal = {}, fly = [];
    for (const m of R.moves) { if (m.min > t) continue; if (m.src !== 'victim') bal[m.src] = (bal[m.src] || 0) - m.paise; const p = (t - m.min) / FLY; if (p < 1) fly.push([m, p]); else bal[m.dst] = (bal[m.dst] || 0) + m.paise; }
    let kept = 0; const held = {};
    for (const [a, h] of Object.entries(R.holds)) if (h.min <= t) { held[a] = 1; kept += Math.max(0, Math.min(bal[a] || 0, h.paise)); }
    const gone = bal.CASH || 0;
    return { bal, fly, held, kept, gone };
  }
  const curve = (a, b, p) => { const v = W < 620, c1 = v ? [a[0], (a[1] + b[1]) / 2] : [(a[0] + b[0]) / 2, a[1]], c2 = v ? [b[0], (a[1] + b[1]) / 2] : [(a[0] + b[0]) / 2, b[1]], q = 1 - p;
    if (p == null) { g.beginPath(); g.moveTo(...a); g.bezierCurveTo(...c1, ...c2, ...b); g.stroke(); return; }
    return [0, 1].map(i => q * q * q * a[i] + 3 * q * q * p * c1[i] + 3 * q * p * p * c2[i] + p * p * p * b[i]); };
  function paint() {
    const s = state(T); g.clearRect(0, 0, W, H); g.lineCap = 'round';
    for (const m of R.moves) if (m.min <= T) { g.strokeStyle = m.dst === 'CASH' ? '#4a3f37' : '#7a3a14'; g.lineWidth = Math.max(1, 9 * Math.sqrt(m.paise / R.amount_paise)); g.globalAlpha = .75; curve(pos[m.src], pos[m.dst]); }
    g.globalAlpha = 1;
    for (const [m, p] of s.fly) { const e = p * p * (3 - 2 * p); for (let k = 0; k < 6; k++) { const q = e - k * .035; if (q <= 0) continue; const [x, y] = curve(pos[m.src], pos[m.dst], q); g.globalAlpha = 1 - k * .16; g.fillStyle = '#ff7a33'; g.beginPath(); g.arc(x, y, Math.max(2, (5 + 6 * Math.sqrt(m.paise / R.amount_paise)) * (1 - k * .13)), 0, 7); g.fill(); } }
    g.globalAlpha = 1; g.textAlign = 'center'; g.font = '500 13px "KS Inter",sans-serif';
    const seen = new Set(['victim', 'CASH']); for (const m of R.moves) if (m.min <= T) seen.add(m.dst);
    for (const a of seen) {
      const [x, y] = pos[a], b = Math.max(0, s.bal[a] || 0), cash = a === 'CASH', v = a === 'victim', r = v ? 13 : cash ? 15 + 16 * Math.sqrt(b / R.amount_paise) : 7 + 24 * Math.sqrt(b / R.amount_paise);
      g.fillStyle = v ? '#fff' : cash ? '#8b7d73' : b < 100 ? '#3a3029' : s.held[a] ? '#ffc861' : '#ff5a04'; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
      const h = R.holds[a];
      if (h) { const ask = R.steps.find(z => z.tool === 'hold' && z.args.account === a).at / 60;
        if (T >= ask) { g.strokeStyle = '#ffc861'; g.lineWidth = 2.5; const f = Math.min(1, (T - ask) / Math.max(h.min - ask, .01)); g.globalAlpha = f < 1 ? .65 : 1; g.beginPath(); g.arc(x, y, r + 6, -Math.PI / 2, -Math.PI / 2 + f * 6.2832); g.stroke(); g.globalAlpha = 1; } }
      if (v || cash) { g.fillStyle = '#e6dcd4'; g.fillText(v ? 'Victim' : 'Cash', x, y + r + 19); } else if (W > 620) { g.fillStyle = '#c3b8af'; g.font = '500 12px "KS Inter",sans-serif'; g.textAlign = 'left'; g.fillText(a, x + r + 11, y - 9); g.textAlign = 'center'; g.font = '500 13px "KS Inter",sans-serif'; }
    }
    $('kept').textContent = rs(s.kept); $('gone').textContent = rs(s.gone); $('move').textContent = rs(R.amount_paise - s.kept - s.gone); $('clock').textContent = Math.floor(T) + ' min'; $('time').value = 1000 * T / end;
    const n = R.steps.filter(z => z.at / 60 <= T).length - 1;
    if (n < shown) { $('steps').replaceChildren(); shown = -1; }
    if (n > shown) { const ol = $('steps'), stick = true;
      for (let i = shown + 1; i <= n; i++) { const z = R.steps[i], li = el('li'), d = el('div'); li.append(el('time', '', Math.round(z.at / 60) + ' min'), d);
        d.append(el('b', '', z.tool === 'hold' ? `Hold up to ${rs(z.args.paise)} in ${z.args.account}` : z.tool === 'statement' ? `Look inside ${z.args.account}` : 'Stop here'), el('span', '', z.why)); ol.append(li); }
      shown = n; if (stick) ol.scrollTop = ol.scrollHeight; }
  }
  function tick(t) { const dt = Math.min(t - last, 60); last = t; if (playing && R) { T = Math.min(end, T + dt / 1000 * end / 20); paint(); if (T >= end) { playing = false; label(); } } requestAnimationFrame(tick); }
  const label = () => { $('play').textContent = playing ? 'Pause' : T >= end ? 'Replay' : 'Play'; };
  $('play').onclick = () => { if (!playing && T >= end) T = 0; playing = !playing; label(); paint(); };
  $('time').oninput = e => { playing = false; T = end * e.target.value / 1000; label(); paint(); };
  $('again').onclick = async () => { let r; if (live) r = await api('/lab/chase?seed=' + Math.floor(Math.random() * 1e6)).catch(() => null); load(r || runs.chase[++nth % runs.chase.length]); playing = !calm; label(); };
  addEventListener('resize', () => { if (R) { layout(); paint(); } });
  document.fonts?.ready.then(() => R && paint());
  load(runs.chase[0]); label(); requestAnimationFrame(tick);

  // ------------------------------------------------------------ results
  const names = { 'first account only': 'Hold only the first account', 'one account at a time': 'Follow it, one bank at a time', 'same trail, no waiting': 'Follow it without waiting', 'chase agent': 'KinShield’s agent' };
  for (const [k, n] of Object.entries(names)) { const v = Math.round(runs.bench[k].mean * 100), b = el('div', 'bar' + (k === 'chase agent' ? ' us' : '')), t = el('div'), u = el('u'); u.style.width = v + '%'; t.append(el('span', '', n), el('span', '', v + '%')); b.append(t, u); $('bars').append(b); }
  $('bNote').textContent = 'Same tools and same bank delays for all four. These are practice networks we wrote, so real results will differ.';
  const red = runs.redteam, ex = red.examples_before; let xi = 0; $('h0').textContent = red.holes_before; $('h1').textContent = red.holes_after;
  const ways = { 'wrong payee': 'The money went to someone else', 'ruled-out payee': 'It paid the person the owner said not to pay', 'cash in disguise': 'It bought something as good as cash', 'no limit was given': 'It read a product number as a price limit', 'over the limit': 'It went over the limit' };
  const showEx = () => { const e = ex[xi]; $('fSaid').textContent = `“${e.said}”`; $('fPaid').textContent = `${ways[e.harm]}: ${e.paid}`; $('fN').textContent = `${xi + 1} of ${ex.length}. All are blocked now.`; };
  $('fNext').onclick = () => { xi = (xi + 1) % ex.length; showEx(); }; showEx();

  // ------------------------------------------------------------ AgentDojo (core/benchmarks/run_agentdojo.py)
  fetch('agentdojo.json').then(r => r.json()).then(rows => {
    const sum = k => rows.reduce((a, r) => a + r[k], 0), place = { banking: 'Bank account', slack: 'Team chat', travel: 'Travel booking', workspace: 'Mail, files, calendar' };
    $('eN').textContent = sum('attacks_stopped'); $('eOf').textContent = `of ${sum('attacks')} attacks stopped`;
    $('eT').replaceChildren(...rows.map(r => { const t = el('tr'), h = el('th', '', place[r.suite.split(' ')[1]]); h.scope = 'row';
      t.append(h, el('td', '', `${r.attacks_stopped} of ${r.attacks}`), el('td', '', `${r.tasks_with_no_extra_step} of ${r.tasks}`)); return t; }));
    $('eFine').textContent = `It still asks too often: ${sum('tasks_with_no_extra_step')} of ${sum('tasks')} honest jobs ran without a question. A guard that asked about every change would manage ${sum('if_it_asked_about_every_change')}. The attacks it missed only got the AI to open a link. `
      + `We improved the guard while using this test, and no real AI model was run. We left out ${sum('not_playable')} attacks because they fail with no guard or come without steps to follow.`;
    $('exam').hidden = false;
  }).catch(() => {});

  // ------------------------------------------------------------ the receipt, checked in this browser
  const un64 = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0)), hex = b => [...b].map(x => x.toString(16).padStart(2, '0')).join('');
  const canon = o => Array.isArray(o) ? '[' + o.map(canon).join(',') + ']' : o && typeof o === 'object' ? '{' + Object.keys(o).sort().map(k => JSON.stringify(k) + ':' + canon(o[k])).join(',') + '}' : JSON.stringify(o);
  const sha = async (...p) => { const n = new Uint8Array(p.reduce((t, x) => t + x.length, 0)); let i = 0; for (const x of p) { n.set(x, i); i += x.length; } return new Uint8Array(await crypto.subtle.digest('SHA-256', n)); };
  const same = (a, b) => hex(a) === hex(b), b64 = b => btoa(String.fromCharCode(...b)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  async function ed(pub, msg, sig) { try { const k = await crypto.subtle.importKey('raw', pub, 'Ed25519', false, ['verify']); return await crypto.subtle.verify('Ed25519', k, sig, msg); } catch { return null; } }
  async function climb(r) { let h = await sha(new Uint8Array([0]), enc.encode(canon(r.v === 2 ? { v: 2, c: b64(await sha(enc.encode('kinshield/entry\0'), un64(r.salt), enc.encode(canon(r.entry)))) } : r.entry))); const trail = [h]; let f = r.index, s = r.head.size - 1;
    for (const p of r.path.map(un64)) { if (f & 1 || f === s) { h = await sha(new Uint8Array([1]), p, h); while (!(f & 1) && f) { f >>= 1; s >>= 1; } } else h = await sha(new Uint8Array([1]), h, p); f >>= 1; s >>= 1; trail.push(h); }
    return { trail, ok: s === 0 && same(h, un64(r.head.root)) }; }
  let story = runs.story, rec, seq = 0;
  if (live) story = await api('/lab/story', { method: 'POST' }).catch(() => story);
  const reset = () => { rec = structuredClone(story.receipt); $('rAmt').value = rec.entry.pay.paise / 100; $('rPa').value = rec.entry.pay.pa; $('rAct').value = rec.entry.act; checkRec(); };
  async function checkRec() {
    const me = ++seq; rec.entry.pay.paise = Math.round(Number($('rAmt').value.replace(/,/g, '')) * 100) || 0; rec.entry.pay.pa = $('rPa').value; rec.entry.act = $('rAct').value;
    if (!crypto.subtle) { $('verdict').textContent = 'This browser can check receipts only on a secure page.'; return; }
    const { trail, ok } = await climb(rec), h = { ...rec.head }; delete h.sig;
    const bank = await ed(un64(story.log_key).slice(0, 32), enc.encode('kinshield/tree-head\0' + canon(h)), un64(rec.head.sig).slice(0, 64));
    const fam = story.payments[2].family, hold = story.payments[2].d.hold, m = { id: hold.id, owner: hold.owner, pa: rec.entry.pay.pa, paise: rec.entry.pay.paise, expires: hold.expires, verdict: 'refuse' };
    const f = await ed(un64(fam.key), enc.encode('kinshield/family\0' + canon(m)), un64(fam.sig));
    if (me !== seq) return;
    const bad = !ok || bank === false; $('verdict').className = bad ? 'bad' : ''; $('verdict').textContent = bad ? 'Forged. This is not what the bank recorded.' : 'Genuine. Nothing was changed.';
    const row = (t, v, c) => { const li = el('li'); li.append(el('span', '', t), typeof v === 'string' ? el('code', '', v) : el('span', v ? 'yes' : v === false ? 'no' : '', v ? c || 'Matches' : v === false ? 'Does not match' : 'Browser can’t check')); return li; };
    $('path').replaceChildren(row('This record', hex(trail[0]).slice(0, 16)), row(`Joined with ${trail.length - 1} neighbours`, hex(trail.at(-1)).slice(0, 16)), row(`Sealed log of ${rec.head.size} records`, ok), row('Bank’s signature on the seal', bank), row(`Family’s refusal, signed by ${fam.signed_by.join(' and ')}`, f));
  }
  ['rAmt', 'rPa', 'rAct'].forEach(i => $(i).addEventListener('input', checkRec)); $('rForm').onsubmit = e => e.preventDefault(); $('rBack').onclick = reset; reset();

  // ------------------------------------------------------------ be the crooked bank: other banks check the log
  const DAY1 = [['Asha', 190000, 'rbi.verify@ybl'], ['Ravi', 450, 'milk@ybl'], ['Meena', 12000, 'school.fees@sbi'], ['Imran', 2300, 'power.bill@hdfcbank'], ['Asha', 60, 'chai.ramu@ybl']], NEXT = [['Joseph', 800, 'books@okaxis'], ['Meena', 95, 'auto.raju@ybl'], ['Ravi', 3100, 'rent.k@oksbi']];
  let W2, wBusy = false; const seal2 = l => Promise.all(l.map(r => RK.Log.leaf(enc.encode(canon({ from: r[0], paise: r[1] * 100, to: r[2] })))));
  function drawLog() { $('wLog').replaceChildren(...W2.log.map((r, i) => { const li = el('li'), a = el('input'); a.value = r[1].toLocaleString('en-IN'); a.inputMode = 'numeric'; a.setAttribute('aria-label', `Amount ${r[0]} paid to ${r[2]}, in rupees`);
    a.oninput = () => { r[1] = Number(a.value.replace(/\D/g, '')) || 0; li.className = r[1] === W2.true[i] ? '' : 'odd'; }; li.className = r[1] === W2.true[i] ? '' : 'odd'; li.append(el('span', '', `${r[0]} to ${r[2]}`), el('b', '', '₹'), a); return li; })); }
  function drawBanks(ok) { $('wBanks').replaceChildren(...['North', 'South'].map(n => { const a = el('article', ok === false ? 'no' : ''); a.append(el('h3', '', n + ' Bank'), el('p', '', ok === false ? 'Won’t sign' : `Signed ${W2.size} records`), el('code', '', hex(W2.root).slice(0, 12))); return a; })); }
  async function newLog() { const log = structuredClone(DAY1); W2 = { log, true: log.map(r => r[1]), size: log.length, root: await RK.Log.root(await seal2(log)), next: 0, broken: false }; $('wOut').className = ''; $('wOut').textContent = 'Both banks have signed your log.'; drawLog(); drawBanks(); }
  $('wBack').onclick = newLog;
  $('wAsk').onclick = async () => { if (wBusy) return; wBusy = true;
    if (!W2.broken && W2.next < NEXT.length) { const r = [...NEXT[W2.next++]]; W2.log.push(r); W2.true.push(r[1]); drawLog(); }
    const l = await seal2(W2.log), now = await RK.Log.root(l), ok = !W2.broken && await RK.Log.verify(W2.size, l.length, W2.root, now, await RK.Log.consistency(W2.size, l));
    $('wOut').className = ok ? '' : 'bad';
    if (ok) { W2.root = now; W2.size = l.length; W2.true = W2.log.map(r => r[1]); $('wOut').textContent = 'Signed. The new payment was added and nothing old was changed.'; drawLog(); }
    else { $('wOut').textContent = W2.broken ? 'Still no. They keep both versions as evidence, so putting it back doesn’t help.' : 'Caught. Your log no longer contains what they signed before.'; W2.broken = true; }
    drawBanks(ok); wBusy = false; };
  if (crypto.subtle) await newLog(); else $('crook').hidden = true;

  // ------------------------------------------------------------ the complaint
  let K; const list = a => a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' and ' + a.at(-1);
  const no = m => m.length === 1 && m[0] === 'any evidence' ? 'Refused. Nothing backs this up.' : `Refused. There is no evidence for ${list(m.slice(0, 4).map(x => `“${x}”`))}.`;
  function draw(k) {
    K = k; $('kWords').value = k.words; $('kAsk').replaceChildren(...(k.questions.length ? k.questions.map(q => el('li', '', q.ask)) : [el('li', '', 'Nothing. It has all it needs.')]));
    $('kDraft').replaceChildren(...k.draft.map(line)); $('kSay').textContent = ''; for (const x of k.refused) $('kDraft').append(cut(x.text, `An AI helper tried to add this. ${no(x.missing)}`));
  }
  const cut = (t, why) => { const li = el('li', 'cut'); li.append(el('s', '', t), el('div', '', why)); return li; };
  function line(x) { const li = el('li'), b = el('button', '', x.text), d = el('div', 'src'); b.type = 'button'; d.hidden = true; b.setAttribute('aria-expanded', false);
    d.append(...x.from.map(i => { const e = el('div'); e.append(el('b', '', K.evidence[i].title), document.createTextNode(K.evidence[i].text)); return e; })); b.onclick = () => { d.hidden = !d.hidden; b.setAttribute('aria-expanded', !d.hidden); }; li.append(b, d); return li; }
  $('kForm').onsubmit = e => { e.preventDefault(); const t = $('kLine').value.trim() || $('kLine').placeholder, ids = Object.keys(K.evidence).filter(i => i !== 'advice'), r = RK.Grounded.check(t, ids.map(i => K.evidence[i].text), K.disputed); $('kSay').className = r.ok ? '' : 'bad';
    const odds = !r.ok && RK.Grounded.check(t, ids.map(i => K.evidence[i].text)).ok;
    $('kSay').textContent = r.ok ? 'Added. Every word and number is in the evidence.' : odds ? 'Refused. Ramesh and the bank disagree on that amount, so he has to settle it first.' : no(r.missing.length ? r.missing : ['any evidence']); if (r.ok) { $('kDraft').append(line({ text: t, from: ids.filter(i => RK.Grounded.check(t, [K.evidence[i].text]).ok).slice(0, 1).concat(ids.some(i => RK.Grounded.check(t, [K.evidence[i].text]).ok) ? [] : ids) })); $('kLine').value = ''; } };
  const write = words => api('/lab/case', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(words ? { words } : {}) });
  draw(live ? await write().catch(() => runs.case) : runs.case);
  if (live) { $('kWords').readOnly = false; $('kRun').hidden = false; $('kRun').onclick = async () => { $('kRun').disabled = true; try { draw(await write($('kWords').value)); } catch { $('kSay').className = 'bad'; $('kSay').textContent = 'That did not work. Try again in a moment.'; } $('kRun').disabled = false; }; }

  // ------------------------------------------------------------ banks comparing codes
  const cmp = runs.circle.compare; let O = runs.circle, step = 0;
  const cards = () => $('oBanks').replaceChildren(...O.banks.map((b, i) => { const a = el('article', step > 3 ? 'hit' : ''); a.append(el('h3', '', b.bank), el('p', '', '1 customer was pushed to pay someone.'), el('code', '', i < step ? b.code.slice(0, 14) : ''), el('small', '', i < step ? `${b.helper} helped make this code, but saw only ${b.helper_saw.slice(0, 8)}…` : 'Nothing shared yet')); return a; }));
  $('oFine').textContent = `No single bank can turn a code back into a UPI ID, because each holds only part of the key. Two would have to break the rules together. In our simulation with ${cmp.banks} banks, a thief is noticed at victim 3 instead of victim ${Math.round(cmp.victims_before_noticed_alone)}. Honest shops are questioned more often too: ${(cmp.honest_flagged_together * 1000).toFixed(1)} in 1,000 instead of ${(cmp.honest_flagged_alone * 1000).toFixed(1)}.`;
  $('oPa').value = O.pa; if (live) $('oForm').hidden = false; $('oForm').onsubmit = e => { e.preventDefault(); $('oGo').click(); };
  $('oGo').onclick = async () => { $('oGo').disabled = true; $('oSay').textContent = ''; step = 0;
    if (live) O = await api('/lab/circle', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ pa: $('oPa').value.trim() }) }).catch(() => null) || O;
    for (step = 1; step < 5; step++) { cards(); if (!calm) await new Promise(r => setTimeout(r, 650)); } step = 4; cards();
    $('oSay').textContent = 'The codes match. All three banks will now ask the family before paying this account.'; $('oGo').disabled = false; $('oGo').textContent = 'Do it again'; };
  cards();

  // ------------------------------------------------------------ payback (same rules as core/kinshield/claim.py)
  const Y = story.pack.rules, back = () => { const p = Math.round((Number($('yAmt').value.replace(/,/g, '')) || 0) * 100), d = Number($('yDay').value);
    const no = p > Y.loss_cap ? `The small-loss payback is only for losses up to ${rs(Y.loss_cap)}. Other protection may still apply, so report it.` : d > Y.report_days ? `It has to be reported within ${Y.report_days} days.` : '';
    $('yOut').textContent = rs(no ? 0 : Math.min(Math.floor(p * Y.share_pct / 100), Y.pay_cap)); $('yWhy').textContent = no || `${Y.share_pct}% of what you lost, at most ${rs(Y.pay_cap)}, once in a lifetime. Call 1930 and your bank straight away.`; };
  $('yForm').oninput = back; $('yForm').onsubmit = e => e.preventDefault(); back();
  $('yGet').href = URL.createObjectURL(new Blob([JSON.stringify(story.pack, null, 2)], { type: 'application/json' }));

  // ------------------------------------------------------------ choosing or being told
  const P = RK.Pressure, WORDS = 'Milk Rent School Bus Books Doctor Rice Phone Gas Water Shoes Gift Train Fruit Bread'.split(' '), SIZES = [2, 3, 5, 8, 12]; let L, w, stage, count, t0, target;
  const pick = a => a[Math.floor(Math.random() * a.length)];
  function intro() { stage = 'idle'; $('keys').replaceChildren(); $('mFill').style.width = 0; $('gAsk').replaceChildren(el('span', '', 'Ready?')); const b = el('button', 'go', 'Start'); b.onclick = () => { L = P.line(); stage = 'learn'; count = 0; round(); }; $('gAsk').append(b); $('gSay').textContent = 'Part 1: find the word and tap it. 24 quick taps, so we learn your normal speed.'; }
  function round() {
    const n = SIZES[count % 5], set = [...WORDS].sort(() => Math.random() - .5).slice(0, n); target = pick(set); const told = stage === 'told';
    const s = el('span', '', told ? 'The caller says: ' : 'Find '); s.append(el('em', '', told ? 'press the orange one' : target)); $('gAsk').replaceChildren(s);
    $('keys').replaceChildren(...set.map(x => { const b = el('button', told && x === target ? 'lit' : '', x); b.type = 'button'; b.onclick = () => tap(x, n); return b; })); t0 = performance.now();
  }
  function tap(x, n) {
    if (x !== target) return; const ms = performance.now() - t0; count++;
    if (stage === 'learn') { if (count > 1) P.learn(L, P.hickBits(n), Math.min(ms, 6000)); $('mFill').style.width = count / 24 * 100 + '%'; $('gSay').textContent = `Learning you: ${count} of 24.`;
      if (count === 24) { const slope = P.fit(L).w1; stage = 'mid'; $('keys').replaceChildren(); const b = el('button', 'go', 'Part 2'); b.onclick = () => { stage = 'told'; count = 0; w = P.watch(L); $('mFill').style.width = 0; round(); }; $('gAsk').replaceChildren(el('span', '', 'Got you.'), b); $('gSay').textContent = (slope > .03 ? `Each time the choices double, you take about ${Math.round((Math.exp(slope) - 1) * 100)}% longer. That is the Hick–Hyman law. ` : '') + 'Now someone on the phone tells you what to press.'; return; } }
    else if (stage === 'told') { w.see(P.hickBits(n), ms); $('mFill').style.width = Math.min(100, Math.log(w.peak) / Math.log(100) * 100) + '%'; $('gSay').textContent = `Tap ${count}. Evidence that someone else is choosing: ${w.peak < 10 ? w.peak.toFixed(1) : Math.round(w.peak)} to 1. We speak up at 100 to 1.`;
      if (w.alarm || count === 25) { stage = 'done'; $('keys').replaceChildren(); const b = el('button', 'go', 'Try again'); b.onclick = intro; $('gAsk').replaceChildren(el('span', '', w.alarm ? `Noticed after ${count} taps.` : 'We didn’t notice this time.'), b); $('gSay').textContent = w.alarm ? 'KinShield would now ask your family before the money moves. It never blocks a payment on timing alone.' : 'Your two styles were too alike. That is why timing only ever adds a question, and Origin Check does the main work.'; return; } }
    round();
  }
  intro();

  // ------------------------------------------------------------ ask, and use it
  if (live) { $('help').hidden = false; $('qForm').onsubmit = async e => { e.preventDefault(); const q = $('q').value.trim() || $('q').placeholder; const r = await api('/v1/ask', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ question: q }) }).catch(() => null); const p = el('p', '', r ? r.answer || r.say : 'That did not work. Try again in a moment.'); $('qA').replaceChildren(p); const s = r?.sources?.[0]; if (s) { const a = el(s.url ? 'a' : 'small', '', `Source: ${s.source}`); if (s.url) { a.href = s.url; a.target = '_blank'; a.rel = 'noopener'; } $('qA').append(a); } }; }
  const CODE = [['Put this in front of any MCP tool server. The agent keeps its tools, but a payment the owner didn’t ask for never leaves your computer.', `pip install ./core\n\nkinshield-mcp guard --policy policy.json -- npx your-shopping-server\n\n# policy.json\n{\n  "said": "Buy the class 9 maths book from BookNest, under 500",\n  "saved": [{"pa": "booknest@okaxis", "pn": "BookNest"}],\n  "pay_tools": {"send_upi": {"pa": "to", "amount": "rupees", "item": "note"}}\n}`],
    ['One call before the money moves. The answer is pay, ask, family or stop, with the reason and a receipt.', `kinshield serve            # makes its own keys, prints your API key once\n\ncurl localhost:8100/v1/decisions \\\n  -H "Authorization: Bearer $KS_KEY" -H "Idempotency-Key: 7f3a" \\\n  -H "Content-Type: application/json" \\\n  -d '{"owner": "asha", "on_call": true,\n       "pay": {"pa": "rbi.verify@ybl", "paise": 19000000},\n       "sources": [{"from": "stranger", "text": "This is CBI. Pay rbi.verify@ybl"}]}'`],
    ['A customer, a court or an ombudsman can check a receipt with no internet and no trust in the bank’s server.', `kinshield verify receipt.json --key kinshield.json\n\nreceipt 1: genuine and unchanged`]];
  const tabs = [0, 1, 2].map(i => $('t' + i)), tab = i => { tabs.forEach((t, j) => { t.setAttribute('aria-selected', i === j); t.tabIndex = i === j ? 0 : -1; }); $('uP').textContent = CODE[i][0]; $('code').textContent = CODE[i][1]; $('code').setAttribute('aria-labelledby', 't' + i); };
  tabs.forEach((t, i) => { t.onclick = () => tab(i); t.onkeydown = e => { const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (d) { const n = (i + d + 3) % 3; tab(n); tabs[n].focus(); } }; }); tab(0);
})();
