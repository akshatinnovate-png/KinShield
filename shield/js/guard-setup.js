/* The Guard card on the Family screen. In the Guard build it shows the three Android switches and what Guard noticed today.
   Everywhere else it says what Guard is and links to the pretend phone. */
(function () {
  'use strict';
  const N = window.RakshakNative, at = document.getElementById('guardCard'); if (!at) return;
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const T = (en, hi) => (document.documentElement.lang === 'hi' ? hi : en), status = () => { try { return JSON.parse(N.guardStatus()); } catch { return null; } };
  const row = l => ({ bulletin: T(`New scam bulletin from the banks: ${l.n} ${l.n === 1 ? 'script' : 'scripts'}`, `बैंकों की नई ठगी सूचना: ${l.n} तरह की ठगी`), script: T(`${l.who} used a script your family warned about`, `${l.who} ने वही बातें कहीं, जिनसे परिवार ने सावधान किया था`), decoy: T(`The Decoy is answering ${l.who}`, `डिकॉय ${l.who} को जवाब दे रहा है`), 'decoy-end': T(`The Decoy finished with ${l.who}${l.got ? `, and got ${l.got} ${l.got === 1 ? 'account' : 'accounts'}` : ''}`, `डिकॉय की ${l.who} से बात ख़त्म${l.got ? `, ${l.got} खाते मिले` : ''}`), 'decoy-people': T(`The Decoy stopped with ${l.who}. This needs you`, `डिकॉय ${l.who} पर रुक गया। यहाँ आपकी ज़रूरत है`), witness: T(`${l.who}’s phone confirmed your record`, `${l.who} के फ़ोन ने आपके रिकॉर्ड की पुष्टि की`), ring: T(`${l.who} rang. Your family had warned you`, `${l.who} ने कॉल की। परिवार ने पहले ही सावधान किया था`), alarm: T(`${l.who} warned you about a scammer`, `${l.who} ने एक ठग से सावधान किया`), calm: T(`${l.who} took a warning back`, `${l.who} ने चेतावनी वापस ली`), msg: T(`Message from ${l.who} looked like a scam`, `${l.who} का मैसेज ठगी जैसा था`), call: T(`Call with ${l.who}, not in your contacts`, `${l.who} से कॉल, संपर्कों में नहीं`), remote: T(`${l.app} started`, `${l.app} शुरू हुआ`), ask: T(`Asked before ${l.app}`, `${l.app} से पहले पूछा`), stop: T(`Stopped ${l.app}`, `${l.app} रोका`), asked: T(`Asked ${l.who} to check`, `${l.who} से जँचवाया`), said: T('You answered', 'आपने जवाब दिया'), 'family-yes': T(`${l.who} said yes`, `${l.who} ने हाँ कहा`), 'family-no': T(`${l.who} said no`, `${l.who} ने मना किया`) }[l.k] || l.k);
  let was = '';
  function draw() {
    const s = N && N.guardStatus ? status() : null, head = `<div class="panel-title"><span>KinShield Guard</span>${s && s.hear && s.see && s.show ? `<span class="fm-ok">✓ ${T('On', 'चालू')}</span>` : ''}</div>`;
    let h;
    if (!s) {
      h = head + `<p class="fm-lead">${T('On Android, Guard steps in front of your payment app if you open it while a scammer is on the line.', 'एंड्रॉइड पर, ठग से बात करते समय अगर आप भुगतान ऐप खोलें, तो गार्ड बीच में आ जाता है।')}</p>`
        + (N ? `<p class="hint">${T('This copy of the app does not include it. Google blocks apps that read notifications unless they come from the Play Store or a computer, so Guard is a separate build.', 'ऐप की इस कॉपी में गार्ड नहीं है। Google ऐसे ऐप तभी चलने देता है जब वे Play Store या कंप्यूटर से आएँ, इसलिए गार्ड अलग बिल्ड है।')}</p>` : `<a class="btn primary" href="guard/">${T('Try it on a pretend phone', 'नक़ली फ़ोन पर आज़माएँ')}</a>`);
    } else {
      const step = (k, t, p) => `<button class="fm-row" data-guard="${k}"><b>${s[k] ? '✓ ' : ''}${t}</b><small>${s[k] ? T('On', 'चालू') : p}</small></button>`;
      h = head + `<p class="fm-lead">${T('Steps in front of your payment app if you open it while a scammer is on the line.', 'ठग से बात करते समय अगर आप भुगतान ऐप खोलें, तो गार्ड बीच में आ जाता है।')}</p>`
        + step('hear', T('Read notifications', 'नोटिफ़िकेशन पढ़ना'), T('To spot scam messages and calls from strangers. Messages are checked on this phone and not kept.', 'ठगी के मैसेज और अनजान कॉल पहचानने के लिए। मैसेज इसी फ़ोन पर जाँचे जाते हैं, रखे नहीं जाते।'))
        + step('see', T('See which app is open', 'कौन सा ऐप खुला है, देखना'), T('To notice your payment app. Guard looks only after something suspicious happens.', 'आपका भुगतान ऐप पहचानने के लिए। गार्ड तभी देखता है जब कुछ संदिग्ध हो।'))
        + step('show', T('Appear in front of other apps', 'दूसरे ऐप के ऊपर दिखना'), T('To step in before you pay.', 'भुगतान से पहले बीच में आने के लिए।'));
      let log = []; try { log = JSON.parse(localStorage.getItem('ks.guard')).log || []; } catch { }
      h += `<div class="panel-title spaced"><span>${T('Noticed today', 'आज क्या देखा')}</span></div>` + (log.slice(0, 20).map(l => `<div class="fm-row static"><b>${esc(row(l))}</b><small>${new Date(l.at).toLocaleTimeString(T('en-IN', 'hi-IN'), { hour: 'numeric', minute: '2-digit' })}</small></div>`).join('') || `<p class="hint">${T('Nothing. Most days should look like this.', 'कुछ नहीं। ज़्यादातर दिन ऐसे ही होने चाहिए।')}</p>`);
    }
    if (h === was) return; was = h; at.innerHTML = h; at.querySelectorAll('[data-guard]').forEach(b => { b.onclick = () => N.guardSetup(b.dataset.guard); });
  }
  draw(); setInterval(() => { if (!document.hidden && document.getElementById('s-family').classList.contains('on')) draw(); }, 1500); new MutationObserver(draw).observe(document.documentElement, { attributes: true, attributeFilter: ['lang'] });
})();
