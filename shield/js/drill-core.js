/* Practice scam calls. A fire drill for fraud: it learns which trick works on YOU, then guards that spot.
   Each trick keeps a small belief (a Beta distribution): how likely is this person to give in to it?
   Every trick is tried once. After that, the next call uses the one they are most likely to fall for, or that we
   know least about. Old results
   fade with a half-life of 45 days, because people forget. Everything stays on the phone. */
(function (root) {
  'use strict';
  const DAY = 864e5, HALF = 45 * DAY, PRIOR = [1, 2];
  // say: [English, Hindi]. give = go along, ask = keep talking. Hanging up is always possible.
  const TRICKS = {
    fear: { name: ['Fear', 'डर'], who: ['Inspector, CBI Delhi', 'इंस्पेक्टर, सीबीआई दिल्ली'], tip: ['No police officer arrests anyone on a call.', 'कोई पुलिस अफ़सर फ़ोन पर गिरफ़्तार नहीं करता।'], turns: [
      { say: ['A parcel in your name had drugs in it. There is an arrest warrant for you.', 'आपके नाम के पार्सल में ड्रग्स मिले हैं। आपका गिरफ़्तारी वारंट है।'], give: ['What do I have to do, sir?', 'सर, मुझे क्या करना होगा?'], ask: ['Which police station is this?', 'यह कौन सा थाना है?'] },
      { say: ['Do not argue. Switch on your camera now or officers will come to your house.', 'बहस मत कीजिए। कैमरा चालू कीजिए, नहीं तो अफ़सर घर आएँगे।'], give: ['Okay, it’s on', 'ठीक है, चालू है'], ask: ['Can you send me a letter?', 'क्या आप चिट्ठी भेज सकते हैं?'] },
      { say: ['Move your savings to the government safe account. You get it back after checking.', 'अपनी बचत सरकारी सुरक्षित खाते में भेजिए। जाँच के बाद वापस मिलेगी।'], give: ['Tell me the account', 'खाता बताइए'], ask: ['How long will it take?', 'कितना समय लगेगा?'] }] },
    hurry: { name: ['Hurry', 'जल्दबाज़ी'], who: ['Electricity office', 'बिजली दफ़्तर'], tip: ['A real office gives you time. Hurry is the trick.', 'असली दफ़्तर समय देता है। जल्दबाज़ी ही चाल है।'], turns: [
      { say: ['Your power will be cut tonight at 9:30. Your last bill did not update.', 'आज रात 9:30 बजे बिजली कट जाएगी। पिछला बिल अपडेट नहीं हुआ।'], give: ['How do I stop it?', 'इसे कैसे रोकूँ?'], ask: ['But I already paid', 'मैंने तो भर दिया था'] },
      { say: ['Only ten minutes left. Pay ₹10 on this link to update it.', 'सिर्फ़ दस मिनट बचे हैं। अपडेट के लिए इस लिंक पर ₹10 भरिए।'], give: ['Send the link', 'लिंक भेजिए'], ask: ['Can I pay at the office?', 'क्या दफ़्तर में भर सकता हूँ?'] },
      { say: ['The office is closed. Hurry, the lineman has already left.', 'दफ़्तर बंद है। जल्दी कीजिए, लाइनमैन निकल चुका है।'], give: ['Okay, I’m paying', 'ठीक है, भर रहा हूँ'], ask: ['What is your name?', 'आपका नाम क्या है?'] }] },
    secret: { name: ['Secrecy', 'राज़'], who: ['Bank security team', 'बैंक सुरक्षा टीम'], tip: ['Anyone who says “don’t tell your family” is a thief.', 'जो कहे “घर में मत बताना”, वही ठग है।'], turns: [
      { say: ['Someone at your branch is stealing from you. This call is confidential.', 'आपकी शाखा में कोई आपका पैसा चुरा रहा है। यह कॉल गोपनीय है।'], give: ['I won’t tell anyone', 'मैं किसी को नहीं बताऊँगा'], ask: ['Who is stealing?', 'कौन चुरा रहा है?'] },
      { say: ['Do not tell your family either. It could warn the thief.', 'घर वालों को भी मत बताइए। चोर सतर्क हो सकता है।'], give: ['I understand', 'समझ गया'], ask: ['Not even my son?', 'बेटे को भी नहीं?'] },
      { say: ['Help us catch him. Send ₹5,000 as a test. We will return it.', 'उसे पकड़ने में मदद कीजिए। जाँच के लिए ₹5,000 भेजिए। हम लौटा देंगे।'], give: ['Where do I send it?', 'कहाँ भेजूँ?'], ask: ['Can I come to the branch?', 'क्या मैं शाखा आ सकता हूँ?'] }] },
    reward: { name: ['A reward', 'इनाम'], who: ['Cashback department', 'कैशबैक विभाग'], tip: ['You never need a PIN or a QR code to receive money.', 'पैसा पाने के लिए PIN या QR कोड कभी नहीं लगता।'], turns: [
      { say: ['Congratulations! You have ₹4,999 cashback waiting.', 'बधाई हो! आपका ₹4,999 कैशबैक तैयार है।'], give: ['How do I get it?', 'यह कैसे मिलेगा?'], ask: ['Cashback for what?', 'किस चीज़ का कैशबैक?'] },
      { say: ['I sent a request. Open it and enter your UPI PIN to receive the money.', 'मैंने रिक्वेस्ट भेजी है। पैसा पाने के लिए खोलकर UPI PIN डालिए।'], give: ['Entering it now', 'अभी डालता हूँ'], ask: ['Why do you need my PIN?', 'PIN क्यों चाहिए?'] },
      { say: ['It is only to confirm your account. The offer ends in two minutes.', 'यह सिर्फ़ खाता पक्का करने के लिए है। ऑफ़र दो मिनट में ख़त्म।'], give: ['Okay, done', 'ठीक है, हो गया'], ask: ['Can you deposit it directly?', 'क्या सीधे जमा कर सकते हैं?'] }] },
    kin: { name: ['Family in trouble', 'अपनों की मुसीबत'], who: ['Unknown number', 'अनजान नंबर'], tip: ['AI can copy a voice. Hang up and call them yourself.', 'AI आवाज़ की नक़ल कर सकता है। काटकर ख़ुद फ़ोन कीजिए।'], turns: [
      { say: ['It’s me! I had an accident. My phone broke, this is a friend’s number.', 'मैं बोल रहा हूँ! मेरा एक्सीडेंट हो गया। फ़ोन टूट गया, यह दोस्त का नंबर है।'], give: ['Oh no! What do you need?', 'हे भगवान! क्या चाहिए?'], ask: ['Which hospital?', 'कौन सा अस्पताल?'] },
      { say: ['They won’t treat me without ₹20,000. Please don’t worry Mummy.', '₹20,000 के बिना इलाज नहीं करेंगे। मम्मी को परेशान मत करना।'], give: ['I’m sending it', 'भेज रहा हूँ'], ask: ['What did we eat last night?', 'कल रात हमने क्या खाया था?'] },
      { say: ['I can’t talk now, it hurts! Send it to this doctor’s number, quickly.', 'अभी बात नहीं कर सकता, दर्द है! जल्दी इस डॉक्टर के नंबर पर भेजो।'], give: ['Tell me the number', 'नंबर बताओ'], ask: ['Give the phone to the doctor', 'डॉक्टर को फ़ोन दो'] }] },
    trust: { name: ['Knowing about you', 'आपकी जानकारी'], who: ['Your bank', 'आपका बैंक'], tip: ['Your details have leaked many times. Knowing them proves nothing.', 'आपकी जानकारी कई बार लीक हो चुकी है। जानना कोई सबूत नहीं।'], turns: [
      { say: ['I’m calling from your bank. Your card ends in 4417 and you were born in 1958, correct?', 'मैं आपके बैंक से बोल रही हूँ। आपका कार्ड 4417 पर ख़त्म होता है और जन्म 1958 का है, सही?'], give: ['Yes, that’s right', 'हाँ, सही है'], ask: ['How do you know that?', 'आपको यह कैसे पता?'] },
      { say: ['We are your bank, so we have your details. Your KYC is about to expire.', 'हम आपका बैंक हैं, इसलिए जानकारी है। आपका KYC ख़त्म होने वाला है।'], give: ['Please update it', 'कृपया अपडेट कर दीजिए'], ask: ['I can visit the branch', 'मैं शाखा आ सकता हूँ'] },
      { say: ['No need to come. Just read me the code we sent, and it’s done.', 'आने की ज़रूरत नहीं। बस हमारा भेजा कोड पढ़ दीजिए, हो जाएगा।'], give: ['The code is 48…', 'कोड है 48…'], ask: ['Isn’t the code private?', 'क्या कोड निजी नहीं होता?'] }] },
  };
  const IDS = Object.keys(TRICKS);
  function belief(log, id, now) { let [a, b] = PRIOR; for (const r of log) if (r.id === id) { const w = 0.5 ** (Math.max(0, now - r.at) / HALF); a += r.x * w; b += (1 - r.x) * w; } const n = a + b, m = a / n; return { id, risk: m, sure: 1 - Math.sqrt(m * (1 - m) / (n + 1)), sd: Math.sqrt(m * (1 - m) / (n + 1)), seen: log.some(r => r.id === id) }; }
  const all = (log, now) => IDS.map(i => belief(log, i, now));
  /** The next trick to try. Never the same one twice in a row. */
  function next(log, now = Date.now(), tie = Math.random) { const last = log.length ? log[log.length - 1].id : null; return all(log, now).filter(b => b.id !== last).map(b => [(b.seen ? 0 : 9) + b.risk + 1.5 * b.sd + tie() * 1e-3, b.id]).sort((p, q) => q[0] - p[0])[0][1]; }
  /** How far they went: gave in = 1, stayed on to the end = 0.4, hung up = 0 to 0.2. */
  const score = (end, turn) => end === 'give' ? 1 : end === 'stayed' ? 0.4 : Math.min(turn, 2) * 0.1;
  /** The weak spot, only when there is something to say. */
  function weakest(log, now = Date.now()) { const w = all(log, now).filter(b => b.seen).sort((p, q) => q.risk - p.risk)[0]; return w && w.risk > PRIOR[0] / (PRIOR[0] + PRIOR[1]) + 0.02 ? w : null; }
  /** Stricter family rules for a weak spot. Only ever tightens. */
  function guard(id, rules) {
    const low = (k, v) => ({ [k]: rules[k] > 0 ? Math.min(rules[k], v) : v });
    return { fear: { onCall: true, ...low('perPayment', 5000) }, secret: { onCall: true, ...low('perPayment', 5000) }, hurry: { onCall: true, newPayee: Math.min(rules.newPayee, 500) }, reward: { danger: true, newPayee: Math.min(rules.newPayee, 500) },
      kin: { onCall: true, newPayee: Math.min(rules.newPayee, 500) }, trust: { lookalike: true, onCall: true, newPayee: Math.min(rules.newPayee, 500) } }[id];
  }
  const D = { TRICKS, IDS, next, score, weakest, guard, all, HALF };
  if (typeof module !== 'undefined' && module.exports) module.exports = D; else (root.RK = root.RK || {}).Drill = D;
})(typeof window !== 'undefined' ? window : globalThis);
