/* The Rival attacks the real checker, live. "Without the defence" is the same checker told to read the message only as it was sent. */
(function () {
  'use strict';
  const RK = window.RK, R = RK.Rival, $ = s => document.querySelector(s), esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const now = t => RK.analyzeText(t, 'message'), bare = t => RK.analyzeText(t, 'message', { asIs: true });
  const EG = [['Electricity', 'Dear consumer, your electricity will be disconnected tonight at 9:30 pm because your last bill was not updated. Please call our electricity officer 9000012345 immediately.'],
    ['Bank account', 'Dear SBI user, your YONO account has been suspended today. Please update your PAN card, click on the link.'],
    ['SIM card', 'Dear customer, your SIM document verification is pending. Your service will be stopped within 24 hours. Contact customer care 9000012345.'],
    ['Easy job', 'Part time job from home. Earn Rs 5000 daily by liking videos. Message HR on WhatsApp 9000012345.']];
  const SAID = { swap: 'swapped a word', words: 'swapped a word', typo: 'misspelled a word', split: 'cut a word in two', join: 'ran words together', glyph: 'used a letter from another alphabet', hide: 'hid an invisible letter', cut: 'dropped a word', chat: 'added small talk', talk: 'added small talk', alibi: 'added a harmless line', turn: 'moved a sentence', breaks: 'broke up a line', sound: 'spelled it by sound', vowels: 'left out vowels', spaced: 'spread out the letters', digits: 'used digits as letters', drawl: 'stretched a word', marks: 'put a mark inside a word', accents: 'added accents' };
  const tell = m => [...new Set(m.map(x => SAID[x]))].join(', '), cap = s => s[0].toUpperCase() + s.slice(1), show = t => t.replace(/[\u00ad\u200b-\u200f\u2060]/g, '\u2423');
  function marked(from, t) { const had = new Set(from.toLowerCase().split(/\s+/)); return show(t).split(/(\s+)/).map(w => (/\S/.test(w) && !had.has(w.toLowerCase()) ? `<mark>${esc(w)}</mark>` : esc(w))).join(''); }
  let run = 0, scam = EG[0][1]; const slow = !matchMedia('(prefers-reduced-motion:reduce)').matches, wait = ms => new Promise(r => setTimeout(r, slow ? ms : 0));
  async function side(id, check, mine) {
    const el = $('#' + id), T = $(`#${id}T`), V = $(`#${id}V`), H = $(`#${id}H`), from = scam; el.className = 'side'; T.innerHTML = esc(from); V.textContent = 'Caught, as it was sent'; H.textContent = '';
    if (check(from).level === 'safe') { V.textContent = 'Missed, before the Rival even started'; el.classList.add('lost'); return; }
    await wait(60); if (mine !== run) return; const r = R.attack(from, check, { seed: mine * 7, tries: 200, exam: 'all' }); // a new plan every time it is sent in
    for (const p of r.path.slice(1)) { if (mine !== run) return; T.innerHTML = marked(from, p.text); V.textContent = 'Caught, still trying'; H.textContent = `Suspicion ${p.score} of 100`; await wait(520); } if (mine !== run) return;
    T.innerHTML = marked(from, r.text); el.classList.add(r.won ? 'lost' : 'held'); V.textContent = r.won ? `Beaten in ${r.tries} tries` : `Still caught after ${r.tries} tries`; H.textContent = r.moves.length ? (r.won ? cap(`the Rival ${tell(r.moves)}.`) : `Its best attempt: the Rival ${tell(r.moves)}.`) : 'Nothing it tried lowered the suspicion.';
  }
  function start(t) { scam = t.trim(); $('#no').textContent = ''; $('#txt').value = scam; $('#you').value = scam; mine(); if (now(scam).level === 'safe') { run++; $('#no').textContent = 'KinShield finds nothing in this one as it is, so the Rival has nothing to beat. Try a message that asks for something.'; return; } const k = ++run; side('a', bare, k); side('b', now, k); }
  function mine() {
    const t = $('#you').value, r = now(t), same = R.still(scam, t), u = RK.undo(t), d = $('#says'); $('#count').textContent = t.trim() === scam ? 'Not changed yet' : same ? 'Still the same scam' : 'No longer the same scam';
    const top = (r.tactics || []).map(x => RK.TACTICS[x.id]).filter(Boolean)[0], seen = u.changed && t.trim() !== scam && r.level !== 'safe' ? `<p class="seen">It reads: ${esc(u.text)}</p>` : '';
    if (!t.trim()) d.innerHTML = '<div class="tell"><b>Nothing to read yet.</b><p>Write your version on the left.</p></div>';
    else if (r.level !== 'safe') d.innerHTML = seen + `<div class="tell ask"><b>${r.level === 'danger' ? 'Caught: danger.' : 'Caught: be careful.'}</b><p>${top ? esc(top.en) + '.' : ''}</p></div>`;
    else if (now(scam).level === 'safe') d.innerHTML = '<div class="tell"><b>Nothing found.</b><p>It found nothing in the message you started from either.</p></div>';
    else if (!same) d.innerHTML = '<div class="tell"><b>Nothing found, but it doesn’t count.</b><p>A link, number or too many words are gone, so the scam no longer works.</p></div>';
    else d.innerHTML = '<div class="tell"><b>You beat it.</b><p>That is a real hole. Send your version to the team and it becomes the next thing we fix.</p></div>';
  }
  $('#egs').innerHTML = EG.map(([n], i) => `<button type="button" class="btn" data-i="${i}">${n}</button>`).join(''); $('#egs').onclick = e => { const b = e.target.closest('[data-i]'); if (b) start(EG[b.dataset.i][1]); };
  $('#go').onsubmit = e => { e.preventDefault(); if ($('#txt').value.trim()) { start($('#txt').value); if (innerWidth <= 1000) $('#arena').scrollIntoView({ block: 'start' }); } };
  $('#you').oninput = mine; $('#undo').onclick = () => { $('#you').value = scam; mine(); }; let help = 0;
  $('#hint').onclick = () => { const x = R.vary($('#you').value, Date.now() % 1e6 + ++help, 1, { exam: 'all' }); $('#you').value = x; mine(); };
  start(scam);
})();
