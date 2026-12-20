# Rakshak: 3-minute pitch & live demo script

**One line:** Rakshak is a free AI shield that runs on the phone people already own. It catches scam calls *while they happen*, X-rays messages, links and UPI QR codes, reads medicine and food labels, and speaks the verdict in Hindi or English.

> Before presenting, check the latest I4C / MHA figures. The app uses 2024 data from the Ministry of Home Affairs' reply to the Lok Sabha (July 2025): ₹22,845 crore lost, 36.4 lakh fraud reports.

---

## 0:00 Hook (20 s)
"Raise your hand if someone in your family has got a call from 'the police', 'the bank' or 'customs'.
In 2024, Indians lost **₹22,845 crore** to cyber fraud. Most of it didn't go to hackers breaking into systems. It went to people who **talked** our parents into paying. No hardware can stop a phone call. Software can."

## 0:20 The problem (20 s)
- Scams don't attack computers. They attack trust, panic and fine print.
- The people most at risk are elderly people and first-time smartphone users. They are also the least likely to spot a fake link or read a 2 mm expiry date.
- Today's tools only tell you **who** is calling. Nothing tells you **what they are doing to you** while it happens.

## 0:40 LIVE DEMO 1: Call Shield (60 s). The showstopper.
1. Open **Call Shield**, then tap **'Digital arrest' call**. Turn the laptop volume up.
2. The "inspector" speaks. Point at the screen as the panel turns **yellow, then red**, phrases light up red, and tactic chips pop in: *Fake authority → Keeps you isolated → Asks for money*.
3. At 80+ the screen goes **red: SCAM DETECTED, HANG UP NOW**. It speaks the warning out loud.
4. Tap **Warn family**. It opens a ready-written WhatsApp warning.

> Even better: ask a judge to read a scam line out loud. Tap **Listen live** (Chrome, with internet for speech-to-text) and watch it flag *their* words.

## 1:40 LIVE DEMO 2: Scan anything (35 s)
- **'Refund' UPI QR**. "The QR says *receive ₹4,999 cashback*. Rakshak shows the truth: scanning it **sends** money. You never scan a QR to receive money."
- **Medicine strip**. "Expired 2 months ago. Do not take it." Read aloud for grandparents.
- **'Multigrain' biscuits**. Grade E, 16/100, palm oil, and the "Multigrain" claim is exposed.

## 2:15 LIVE DEMO 3: Scam or Safe? (15 s)
Hand the phone to a judge: "Swipe. Scam or safe?" This is how Rakshak teaches whole families, not just protects them.

## 2:30 Why it wins (30 s)
| | |
|---|---|
| **Reach** | Works on any ₹6,000 Android phone. ₹0 hardware. Installable app, works offline. |
| **New** | Spots scam *tactics* (11 of them) during the call, in **Hindi, Hinglish and English**, and also checks QR codes, links and labels. |
| **Private** | Messages, links and photos are checked on the device. No account, no stored recordings. Live call listening uses a speech service. |
| **Actionable** | Every verdict ends with a next step: hang up, call **1930**, report on **Sanchar Saathi (Chakshu)**, or warn family. |
| **Scales** | Pure software: ship to 1 billion phones tomorrow. A hardware project needs a factory. |

**Close:** "Rakshak means *protector*. We can't put a guard next to every grandparent's phone, but we can put one *inside* it."

---

## Judge Q&A cheat-sheet
- **"Is it really AI?"** It is an on-device, explainable model: weighted patterns for 11 scam tactics in 3 languages, tactic combinations (authority + secrecy + money scores much higher), link analysis (typo-squats, look-alike letters, fake domain endings, short links), UPI payload parsing, and OCR with Tesseract. It is explainable on purpose: it shows *why*, which builds trust. Next step: a small on-device language model for new scam scripts.
- **False alarms?** Real OTP messages, bank debit alerts, delivery updates and family messages all score 0. "Never share your OTP" counts as advice, not a threat. 12/12 on the quiz set.
- **Does it record calls?** No. Speech is only turned into text for analysis. No audio is stored.
- **Offline?** Messages, links, QR codes, the demos and labels all work offline after the first visit. Live call listening uses the browser's speech-to-text.
- **Business model?** Free for citizens. Banks, telecoms and government (I4C) could license it, and a warning inside UPI apps is planned.
- **SDGs:** 16 (Peace, Justice, Strong Institutions: fraud), 3 (Health: medicine and food), 10 (Reduced Inequalities: elderly and first-time users).

## Run it
```
start.bat        →  http://localhost:8090
```
Handy demo links: `?demo=arrest#call`, `?demo=kyc#call`, `?demo=hindi#call`, `?demo=qrBad`, `?demo=medExp`, `?demo=biscuit`, `?demo=kbc`, plus `&lang=hi` for Hindi and `&noboot` to skip the intro.
**Open the app once with internet before the event** so the offline cache and fonts load.
