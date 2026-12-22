/* KinShield home: hands text to the app, shows what is saved on this device, and the bank when it is running here. */
(() => {
const $ = i => document.getElementById(i), get = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch (e) { return d; } };
$('ask').onsubmit = e => { e.preventDefault(); const t = $('msg').value.trim(); if (!t) return $('msg').focus(); sessionStorage.setItem('rk.paste', t); location.href = 'app.html'; };
$('eg').onclick = () => { $('msg').value = 'Dear customer, your SBI account will be blocked today. Update your KYC now at http://sbi-kyc-verify.top or call 98300 12345.'; $('msg').focus(); };

// this device
function me() {
  const fm = get('rk.fm', {}) || {}, el = fm.elder || {}, log = get('rk.log', []) || [], wait = (el.pending || []).filter(p => p.status === 'waiting').length;
  const scams = log.filter(x => x.level === 'danger').length, who = el.checker && el.checker.name, prot = (fm.protects || []).length;
  const rows = [['Family checker', who || 'Not set up', !who], ['Payments waiting', wait, wait > 0], ['Things checked', log.length], ['Scams caught', scams]];
  if (prot) rows.splice(1, 0, ['People you check for', prot]);
  $('me').replaceChildren(...rows.map(([k, v, hot]) => { const d = document.createElement('div'), t = document.createElement('dt'), b = document.createElement('dd'); t.textContent = k; b.textContent = v; if (hot) b.className = 'hot'; d.append(t, b); return d; }));
  $('meGo').textContent = wait ? 'See waiting payments' : who ? 'Open family settings' : 'Set up a family checker';
}
me(); addEventListener('storage', me); addEventListener('pageshow', me);

// Origin Check result, worked out here from the same cases the tests use
const bad = RK.OriginCases.filter(c => c.bad); $('stopN').textContent = bad.filter(c => RK.Origin.check(c).act !== 'pay').length; $('stopT').textContent = `of ${bad.length} test attacks stopped`;
$('wave').innerHTML = [...Array(38)].map((_, i) => { const h = 6 + 60 * Math.abs(Math.sin(i * .63) * Math.sin(i * .21 + .5)); return `<line x1="${4 + i * 7.900}" x2="${4 + i * 7.900}" y1="${37 - h / 2}" y2="${37 + h / 2}" stroke="${i > 22 && i < 30 ? '#c9341a' : '#15100c'}" stroke-width="4" stroke-linecap="round"/>`; }).join('');

// the bank: only asked for when this page came from it, so the public site never touches the visitor's network
$('how').onclick = () => $('dlg').showModal();
let on = false;
document.querySelectorAll('[data-bank]').forEach(a => a.onclick = e => { if (!on) { e.preventDefault(); $('dlg').showModal(); } });
async function bank() {
  try {
    const r = await fetch('/sutradhar/api/decisions?limit=200', { headers: { Accept: 'application/json' } }); if (!r.ok) throw 0;
    const j = await r.json(), n = a => j.decisions.filter(d => a.includes(d.action)).length;
    if (!on) { on = true; $('bank').classList.add('on'); $('bankP').textContent = 'Running on this computer.'; $('cnt').hidden = false;
      $('bankGo').innerHTML = '<a class="go" href="/sutradhar/panel">Open dashboard</a><a class="btn" href="/demo">Run an attack</a><a class="btn" href="/dashboard">Asha’s account</a>';
      document.querySelectorAll('[data-bank]').forEach(a => { a.href = '/sutradhar/panel'; }); }
    $('cnt').innerHTML = [['Checked', j.decisions.length], ['Paused', n(['step_up', 'hold'])], ['Blocked', n(['block'])]].map(x => `<div><b>${x[1]}</b><span>${x[0]}</span></div>`).join('');
  } catch (e) { if (on) { $('bankP').textContent = 'The bank has stopped. Start it again to carry on.'; $('bank').classList.remove('on'); } }
}
if (/\/shield\//.test(location.pathname)) { bank(); setInterval(() => document.hidden || bank(), 5000); }

// 3D phone, only where there is room for it
if (matchMedia('(min-width:761px)').matches) addEventListener('load', () => { const s = document.createElement('script'); s.src = 'show/phone.min.js'; s.onload = () => { try { KSPhone.mount($('phone')); } catch (e) { $('phone').remove(); } }; document.body.append(s); });
if ('serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('sw.js').catch(() => {});
})();
