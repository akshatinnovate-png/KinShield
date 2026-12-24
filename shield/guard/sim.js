/* The pretend phone. Everything Guard decides here comes from the same files the Android app runs; only the phone, the clock and the names are made up. */
(function () {
  'use strict';
  const RK = window.RK, M = RK.Mandate, $ = s => document.querySelector(s), esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const STRANGER = '+91 98123 45670', MIN = 6e4; let shift = 0, B, keys, call = null, tick = null, front = false, asked = null, run = 0;
  const now = () => Date.now() + shift, mem = () => { const m = {}; return { getItem: k => m[k] ?? null, setItem: (k, v) => { m[k] = v; }, removeItem: k => { delete m[k]; } }; };
  const wait = ms => new Promise(r => setTimeout(r, matchMedia('(prefers-reduced-motion: reduce)').matches ? ms / 3 : ms));
  const LOG = { bulletin: l => `New scam bulletin from the banks: ${l.n} scripts`, script: l => `${l.who} used a script the family had warned about`, alarm: l => `${l.who} warned this phone about a scammer`, msg: l => `Message from ${l.who} looked ${l.lvl === 'danger' ? 'like a scam' : 'odd'}${l.why && RK.TACTICS[l.why] ? ': ' + RK.TACTICS[l.why].en.toLowerCase() : ''}`, call: l => `${l.video ? 'Video call' : 'Call'} with ${l.who}, not in contacts`, remote: l => `${l.app} started`, ring: l => `${l.who} rang. The family had warned about it`, ask: l => `Asked one question before ${l.app}`, stop: l => `Stopped ${l.app}`, asked: l => `Asked ${l.who} to check`,
    said: l => ({ no: 'Asha said it was her own idea', yes: 'Asha said they asked her to pay', wait: 'Asha waited, then went on' }[l.a]), 'family-yes': l => `${l.who} signed a yes`, 'family-no': l => `${l.who} signed a no` };
  const time = t => new Date(t).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' });
  function draw() {
    $('#clock').textContent = time(now()); $('#big').textContent = time(now()).replace(/\s?[ap]m/i, ''); $('#oncall').hidden = !call;
    if (call) { const s = Math.floor((now() - call) / 1000); $('#oncall').textContent = `Video ${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; }
    $('#log').innerHTML = B.log().map(l => `<li><time>${time(l.at)}</time><span>${esc(LOG[l.k](l))}</span></li>`).join('') || '<li><time></time><span>Nothing yet</span></li>';
    if (tick) tick();
  }
  const kinOff = () => { asked = null; $('#kin').hidden = true; };
  function show(v) {
    const o = $('#over'); if (v.act === 'quiet' || !front) { o.hidden = true; tick = null; $('#payapp').hidden = !front; return draw(); }
    $('#payapp').hidden = false; o.hidden = false; tick = RK.guardScreen(o, v, act, { now, quick: true }); draw();
  }
  function open() { front = true; show(B.opened('PayApp')); }
  async function act(a) {
    if (a === 'home') { front = false; return show(B.look('PayApp')); }
    if (a === 'call') return note('Phone', 'Calling Rohan. On a real phone this opens the dialler.');
    if (a === 'ask') { const m = await B.ask('PayApp'); if (m) { asked = m; $('#kinText').textContent = RK.guardAsk(m).replace(' Please call me, then open this:', ''); $('#kin').hidden = false; if (innerWidth < 1120) $('#kin').scrollIntoView({ behavior: 'smooth', block: 'center' }); } return show(B.look('PayApp')); }
    show(B.said(a, 'PayApp'));
  }
  async function answer(yes) {
    if (!asked) return; const r = await M.readRequest(asked.token, keys.asha.alg, keys.asha.pub, now()); if (!r.ok) return kinOff();
    const token = await M.makeDecision(keys.rohan, r.request, r.hash, yes, now()); kinOff(); await msg('Rohan', (yes ? 'I called her. It’s fine. ' : 'No! Hang up. ') + 'https://kinshield/app.html#fm=' + token);
  }
  function note(who, text) { const d = document.createElement('div'); d.innerHTML = `<b>${esc(who)}</b><p>${esc(text)}</p>`; $('#notes').prepend(d); while ($('#notes').children.length > 3) $('#notes').lastChild.remove(); }
  async function msg(who, text, app = 'WhatsApp') { note(who, text); await B.event({ k: 'msg', key: who, app, title: who, texts: [{ t: text, at: now() }] }); if (front) show(B.opened('PayApp')); else draw(); }
  async function ring(who = STRANGER) { if (call) return; $('#over').hidden = true; call = now(); note(who, 'Incoming video call, answered'); await B.event({ k: 'call', key: 'c', app: 'WhatsApp', title: who, video: true, from: call }); if (front) show(B.opened('PayApp')); else draw(); }
  // it only rings: Guard speaks up if the family has warned about this number
  function bell() { const v = B.ring({ title: STRANGER, app: 'WhatsApp' }), o = $('#over'); note(STRANGER, 'Incoming video call'); if (v) { o.hidden = false; tick = null; RK.guardScreen(o, v, a => { if (a === 'close') o.hidden = true; else act(a); }, { now, quick: true }); } draw(); }
  async function hang() { if (!call) return; call = null; await B.event({ k: 'end', key: 'c' }); show(B.look('PayApp')); }
  function later(m) { shift += m * MIN; front ? show(B.opened('PayApp')) : draw(); }
  async function fresh() {
    run++; shift = 0; call = null; front = false; kinOff(); $('#notes').innerHTML = ''; keys = keys || { asha: await M.generateIdentity(), rohan: await M.generateIdentity() };
    const box = mem(); B = RK.guardBrain({ G: RK.GuardCore, M, analyze: t => RK.analyzeText(t, 'message'), heard: null, alarm: RK.Alarm({ store: box, now }), store: box, now, sign: async () => keys.asha, family: () => ({ me: 'Asha', checker: { name: 'Rohan', phone: '919800000000', alg: keys.rohan.alg, pub: keys.rohan.pub } }) });
    show({ act: 'quiet' }); return run;
  }
  // Rohan was cheated last week. His phone signs a warning about the number; Asha's phone reads it by itself
  const warnAsha = async () => { const t = await RK.Alarm({ store: mem(), now }).sound(keys.rohan, { ids: ['rbi.verify@ybl'], phones: [STRANGER] }); await msg('Rohan', 'This man cheated me. KinShield warning: https://kinshield/app.html#fm=' + t); };
  const STORY = {
    alarm: [[0, warnAsha], [2600, () => later(3 * 1440)], [900, bell], [4200, () => ring()], [1200, open]],
    arrest: [[0, () => ring()], [1500, () => msg(STRANGER, 'This is CBI. A case is registered on your Aadhaar. You are under digital arrest. Do not tell anyone.')], [2200, () => later(12)], [1500, open]],
    kyc: [[0, () => msg(STRANGER, 'Dear customer your SBI account will be blocked today. Update KYC now http://sbi-kyc-update.xyz or pay Rs 10 to verify@ybl')], [2000, () => later(9)], [1200, open]],
    remote: [[0, () => msg(STRANGER, 'Sir install AnyDesk from Play Store and tell me the 9 digit code, I will process your refund')], [2200, async () => { note('AnyDesk', 'AnyDesk is running'); await B.event({ k: 'remote', key: 'r', app: 'AnyDesk' }); draw(); }], [1500, open]],
    day: [[0, () => msg('Maa', 'Beta, please send 500 to the milkman')], [1300, () => msg('AD-HDFCBK', 'Rs.500.00 debited from A/c XX1234 to VPA milk@okaxis. Not you? Call 18002586161', 'Messages')], [1300, () => msg('+91 90000 11111', 'Hello, plumber here. I will come at 5.')], [1500, open]],
  };
  async function play(name) {
    document.querySelectorAll('[data-story]').forEach(b => b.setAttribute('aria-pressed', b.dataset.story === name)); const me = await fresh();
    if (innerWidth < 760) $('#phone').scrollIntoView({ behavior: 'smooth', block: 'start' });
    for (const [ms, f] of STORY[name]) { await wait(ms); if (run !== me) return; await f(); }
  }
  document.querySelectorAll('[data-story]').forEach(b => { b.onclick = () => play(b.dataset.story); });
  document.querySelectorAll('[data-do]').forEach(b => { b.onclick = { call: () => ring(), hang, later: () => later(5) }[b.dataset.do]; });
  document.querySelectorAll('[data-kin]').forEach(b => { b.onclick = () => answer(b.dataset.kin === '1'); });
  $('#send').onsubmit = e => { e.preventDefault(); msg(STRANGER, $('#txt').value); };
  $('#pay').onclick = open; $('#close').onclick = () => { front = false; show({ act: 'quiet' }); }; $('#chat').onclick = () => note('Chats', 'Opening a chat app is never stopped.'); 
  setInterval(() => B && draw(), 1000); fresh();
  window.GuardSim = { play, hang, later, open, answer, state: () => B.look('PayApp') };
})();
