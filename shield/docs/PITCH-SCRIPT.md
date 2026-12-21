# Rakshak: Pitch Script (SDG Innovation Challenge)

**Total time: 4 minutes + Q&A.** Slide numbers refer to `Rakshak-Pitch-Deck.pptx`.
Words in *italics* are stage directions. **Bold** words are the ones to stress.

> Before you go on stage: open https://saharshkumar7.github.io/Rakshak-v2/ on the laptop **once with internet**, turn the volume up, and have the **Call Shield** screen ready in a second tab.

---

## 0:00 – 0:45 · The story (slides 1–2)

*Walk to the centre. Don't touch the clicker. Two seconds of silence.*

"Good morning.

I want to start with a phone call.

*(Slide 2)* Kamla ji is sixty-eight. A retired teacher. The kind of person who still keeps every bill in a file.

At **ten o'clock** one morning, her phone rings. A man in a **police uniform** on video. He says a parcel in her name had **drugs**. He knows her **Aadhaar number**.

He says: *'Don't tell your son. If you hang up, police will come to your door.'*

For **nine hours**, she doesn't hang up.

By evening, she has moved **thirty-eight lakh rupees**, her whole life's savings, into an *'RBI safe account'*.

*(Pause. Look at the judges.)*

The next morning, the number is switched off.

Kamla ji did everything right. She was careful. She was honest. She only made one mistake: **she trusted**."

---

## 0:45 – 1:15 · The problem (slides 3–4)

*(Slide 3)* "And she is not alone. In 2024, Indians lost **twenty-two thousand eight hundred crore rupees** to cyber fraud. More than **thirty-six lakh** complaints. And those are only the people who reported it.

*(Slide 4)* Here's what I realised: **scams don't hack phones. They hack trust.**

They create **panic**, so you can't think. They hide in **fine print**: a fake link, a QR code that takes money instead of giving it, a 2-millimetre expiry date. And by the time you understand, **help comes too late**.

Today's apps can tell you **who** is calling. Nothing tells you **what they are doing to you**, while it's happening, in your own language."

---

## 1:15 – 2:30 · The solution + LIVE DEMO (slides 5–6)

*(Slide 5)* "So we built **Rakshak**. It means *protector*.

Rakshak is a free AI shield that runs on the phone people **already own**. You can **paste a message**, **put a call on speaker**, or **point the camera** at a QR code or a medicine strip. And if it's already too late, there's a red button: **'I was scammed'**. Every answer is one word: **SAFE, CAREFUL or DANGER**, spoken out loud in Hindi or English.

Let me show you."

*(Switch to the browser → Call Shield → tap "'Digital arrest' call". Step back from the laptop.)*

*Let the scammer's voice play. As the panel turns yellow, then red, point at the screen:*

"Watch the words light up: **fake authority… keeps you isolated… asks for money**…"

*When the screen turns red and the alarm sounds, stop talking. Let Rakshak say "Hang up now." Count to two.*

"That is the moment Kamla ji **never got**. A voice beside her saying: *stop. This is a scam. Hang up.*

And with one tap, her son gets a WhatsApp message: *'Someone is trying to scam Maa.'*"

*(Optional, if time: show the 'Refund' UPI QR demo in Scan, which shows "scanning this will SEND ₹4,999", or let a judge play one card of "Scam or Safe?".)*

---

## 2:30 – 3:15 · Why it wins (slides 8–17, move fast: pick 3)

"Three things make Rakshak different.

**One: it explains.** It doesn't just say 'danger'. It shows the exact words and tells you why, because a warning you don't understand is a warning you ignore.

**Two: it's private and free.** Messages and photos are checked **on the phone itself**, even offline. No sign-up. No ads. *(Slide 17)* A hardware device costs a thousand rupees and takes years to reach a crore people. Rakshak costs **zero** and reaches them with **a link**.

**Three: it helps after the worst happens.** *(Point to SOS.)* If you've already been scammed, Rakshak walks you through the **first hour**: call **1930**, block your bank, save evidence, and it even **writes your complaint** for you."

*(If judges look technical, add: "We used Kano to decide features, MoSCoW to prioritise, Lean Canvas for the model, and Porter's Five Forces to find our gap: trust, language and zero data collection.")*

---

## 3:15 – 3:45 · Impact & SDGs (slides 15–16)

*(Slide 15)* "Rakshak serves **four SDGs**. **SDG 16**, because fraud money funds organised crime. **SDG 3**, because it catches expired medicine. **SDG 10**, because it's built for people technology usually leaves behind. And **SDG 4**, because it teaches families to spot scams themselves.

*(Slide 16)* If just **ten lakh** people use Rakshak, we estimate about **ninety-four crore rupees** a year stays with families instead of criminals. And the cost to protect one more family is **zero**."

---

## 3:45 – 4:00 · The close (slide 21)

*Step forward. Slow down. Lower your voice slightly.*

"Every one of us has a Kamla ji. A grandmother. A father. A neighbour who answers every call politely.

*(Pause.)*

We can't put a guard beside every grandparent.

**But we can put one inside their phone.**

This is Rakshak. **Know before you trust.**

Thank you. *Dhanyavaad.*"

*Stop. Smile. Wait for the applause before saying anything else.*

---

## 60-second version (for corridor judges or a quick round)

"In 2024, Indians lost twenty-two thousand crore rupees to scams, mostly from calls and messages that **pressure** people into paying: fake police, fake KYC, fake prizes. The victims are often elderly and first-time smartphone users.

Rakshak is a free AI shield on the phone they already have. Put a call on speaker and it **listens**, highlights every scam trick live, and sounds an alarm: *'Hang up now.'* It checks messages, links and UPI QR codes, reads medicine expiry dates, and if you've already been scammed, it guides you to 1930 and writes your complaint.

It explains every warning in Hindi or English, it asks for no account, and it costs **zero rupees** per family. *(Hand them the phone.)* Try the quiz: can you tell which message is a scam?"

---

## Judge Q&A: prepared answers

**"Is this really AI?"**
"It's an on-device, *explainable* AI engine: 45 weighted pattern groups for 11 scam tactics in English, Hindi and Hinglish, plus tactic combinations (police + secrecy + money scores far higher), link analysis for look-alike domains, a UPI QR parser and OCR. We chose explainable on purpose: it shows *why*, and that builds trust. Next step: a small on-device language model to learn new scam scripts."

**"What about false alarms?"**
"In our test set, every everyday message (real OTPs, bank debit alerts, delivery updates, family chats) scored **zero**. A real OTP message that says 'never share this code' is recognised as advice, not a threat. *(Offer: "Give me any message and I'll test it live.")*"

**"Does it record my calls? What about privacy?"**
"We store no recordings and ask for no account. Messages, links and photos are checked on the device. Live call listening needs speech-to-text: the Windows app does that offline, while the website uses the browser's speech service and the Android app uses the phone's. Those may process the audio online, and we say so on our home page."

**"How is this different from Truecaller or Google's spam warnings?"**
"Those tell you *who* is calling, using number databases. Rakshak understands *what* is being said: the tactics. A scammer calling from a new number still sounds like a scammer. It also covers links, UPI QR codes, medicine and food, and helps after fraud. And it's built for elderly users, in Hindi."

**"How will you reach elderly people who don't install apps?"**
"Through their children. Our early adopters are adult children who set it up for their parents. Plus warning images shared in family WhatsApp groups, senior-citizen clubs, schools (NSS/NCC) and police cyber cells. There's also an installable web app, so no Play Store is needed."

**"How will it make money?"**
"Citizens never pay. Revenue comes from those who lose money and trust to fraud: an SDK for banks and UPI apps, licensed awareness editions for police and government, and CSR grants for digital inclusion."

**"Where do your numbers come from?"**
"Loss and complaint figures are for 2024, from the Ministry of Home Affairs' reply to the Lok Sabha in July 2025. The impact chart is an estimate with stated assumptions; you can change them live in the app's Impact calculator."

**"What's next?"**
"A 100-family pilot with senior-citizen clubs and a school, five more Indian languages, a WhatsApp helpline bot, and a bank/UPI-app integration that warns *before* a risky payment."

**"Why does software beat hardware here?"**
"Scams change every week. Software updates in minutes, costs nothing per person, and reaches crores of phones overnight. A device has to be manufactured, shipped, repaired, and still can't read a WhatsApp message."

---

## Delivery tips

- **Memorise the first 45 seconds and the last 15.** Read nothing there.
- During the demo, **stop talking** when the alarm fires. The silence is the most powerful moment of the pitch.
- Speak **slower** than feels natural. Pause after every number.
- Look at a different judge for each of the three "why it wins" points.
- **Slide 7 ("SCAM DETECTED") is your backup.** Skip it if the live demo worked; show it in silence if it did not.
- If the internet fails: every demo works offline after one visit, and the Windows app runs without internet.
- Kamla ji is a **composite story** built from publicly reported cases. If asked, say so honestly; it makes you more credible, not less.
