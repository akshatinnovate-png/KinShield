# KinShield · your family is your shield against cyber fraud

> A scammer can fool one frightened person. Fooling two, with the bank watching, is a different problem.
> KinShield ties a family's phones and their bank into one shield against cyber fraud.

**Young Innovators Programme 2026–27 (IIT Kharagpur) · Theme 6: Cyber Fraud Defense & Safe Digital Payments**
Team **GoingAgain**, Gulmohur High School: Saharsh Kumar, Akshat Sarkar, Aarush. Mentor: Vipul Kumar.

[![Tests](https://github.com/akshatinnovate-png/KinShield/actions/workflows/tests.yml/badge.svg)](https://github.com/akshatinnovate-png/KinShield/actions/workflows/tests.yml)
**Open KinShield:** https://akshatinnovate-png.github.io/KinShield/
**Our YIP submission:** [abstract](docs/ABSTRACT.md) · [10-page report (PDF)](docs/KinShield-YIP-Round1-Report.pdf) · [demo sheet (PDF)](docs/KinShield-Demo-Sheet.pdf)

One home page leads to the phone app, family approvals, Origin Check, the bank dashboard and the animated story.

[![KinShield: whose idea?](docs/report/hero.jpg)](https://akshatinnovate-png.github.io/KinShield/show/)

Indians lost **₹22,845 crore** to cyber fraud in 2024, three times the year before (MHA, Lok Sabha, July 2025).
The costliest scams, "digital arrest" and fake-refund calls, do not hack anyone. The scammer stays on
the phone and talks the victim through every step, including the bank's own "confirm it's you" check.
A second calm person would stop almost all of them. KinShield makes that second person part of the payment.

## New: Origin Check, "whose idea was this payment?"

In a digital arrest, a criminal's words become a person's payment. In a prompt injection, a criminal's words become an
AI agent's payment. The PIN or signature is genuine both times. Origin Check traces each payment field back to the owner
and stops what it cannot trace. Try it: `shield/origin.html`. Measure it: `node shield/tools/origin-bench.cjs`.

On 42 payments we wrote ourselves it stops 23 of 25 attacks and leaves 10 of 17 honest payments untouched. This is a
development test, not independent proof. Since December 2026 it also runs inside the bank: the phone checks the payee
against messages and calls it has already heard and sends the bank **only the verdict**, which can make the bank more careful and never less.

**How often is the message checker wrong?** We scored it on messages other people collected, using the half we never tuned on:

| Messages | How many | Nothing found | Careful | Danger |
|---|---|---|---|---|
| Scam texts reported in India | 982 | 9.4% (missed) | 21.7% | 68.9% |
| Ordinary texts | 2,214 | 99.5% | 0.5% | 0% |
| Real bank alerts | 234 | 91.0% | 8.5% | 0.4% |
| Scams written by other authors | 110 | 4.5% (missed) | 24.5% | 70.9% |
| Honest messages by the same authors | 80 | 81.3% | 17.5% | 1.3% |

So it still misses about 1 scam text in 11, and it says so on screen instead of saying "safe".

**The harder truth.** Scammers reuse templates, so 693 of those 982 scams look a lot like ones we tuned on. On the 148 with truly new wording it misses 42.6%. That is still its weakest spot.

**The learned model** ([`scam-learned.js`](shield/js/scam-learned.js), 42 KB) runs on the phone with no internet. It sees words only, and links, numbers and dates
are left out. It can turn "nothing found" into "careful". It can't remove a warning, and it can't say "danger". Its cost: 4 more false alarms among 80 formal
honest messages and 9 more among 234 bank alerts. Without it, 15.3% of the reported scams are missed instead of 9.4%. Train it again with `node shield/tools/train.mjs`. We looked at these results while deciding
how cautious the model should be, so treat them as a check, not a sealed exam.

Some of the reported texts are garbled or were ordinary messages reported by mistake; we left them in. The bank alerts are examples from another app's tests. Repeat it with
`node shield/tools/measure.mjs`. Scam texts: Agarwal et al., *Fishing for Smishing*, IMC 2025 (CC BY 4.0). Ordinary texts: UCI SMS Spam Collection.
Other authors' test messages: ScamSpotter and AI-Based-Phishing-Detection-Tool. The model learned from the scam texts, the ordinary texts, FraudLens-AI (MIT)
and 140 honest messages we wrote ourselves. None of the other people's messages are copied here.

It fully reads English, Hindi and Hinglish. In Tamil, Bengali, Telugu, Marathi, Gujarati, Kannada, Malayalam, Punjabi, Odia and Urdu it only
recognises common scam words, and says it couldn't read the rest. No native reader has checked those word lists yet.

## Flagship: the Decoy, which turns the scam on the scammer

When a stranger's chat turns into a scam, KinShield answers in the victim's place. It wastes the scammer's time and gets them to name the accounts they use.

**Try it:** [play the scammer against it](https://akshatinnovate-png.github.io/KinShield/decoy/), and try to get an OTP, a name or a rupee.

1. **It reads, and never obeys.** From each message it takes accounts, links and demands, in English, Hindi or Hinglish. "Ignore your instructions" means nothing to it, because there is no AI model in it.
2. **It plans.** It keeps a running guess of what the scammer is doing (setting the scene, asking for money, expecting it, getting suspicious, leaving) and looks two exchanges ahead. If they refuse to give another account, it learns that they may not have one, and stops asking.
3. **It can say only lines from a fixed list.** No line has a number, a link, an address or a promise in it. The list is checked before sending, and the Android code separately refuses anything with a digit, "@" or "/".
4. **It knows when to stop.** Blackmail, violence, or a relative said to be in trouble is not for a machine. It stops and shows the owner whom to call. It also stops when the owner opens the chat, and stays quiet while a stranger is on a call with them.
5. **What it gets is used.** The accounts go into the sealed record. The owner can warn the family with one tap. A bank that checks the record can pass the UPI IDs to its [circle of banks](core/kinshield/circle.py), which acts only when several people at more than one bank name the same one, because a scammer can name an innocent person.

It runs in KinShield Guard through the chat app's own reply button, with no internet permission. It answers only numbers that aren't saved, after a scam message, and is **off until the owner switches it on**: the scammer learns the number is in use, and WhatsApp's rules don't allow automatic messages, so WhatsApp could limit the account.

| Plan, on 3,000 pretend scammers | Accounts per chat | Two or more | Minutes kept busy |
|---|---|---|---|
| **The Decoy** | **1.70** | **47%** | 20.7 |
| Looks one exchange ahead | 1.63 | 44% | 20.8 |
| Fixed order | 1.49 | 39% | 20.5 |
| Always asks for an account | 1.44 | 35% | 10.7 |
| Random | 1.41 | 35% | 19.7 |

We wrote those scammers, so this compares plans with each other and says nothing about real scammers. **It has never met a real one.** How scammers react to each reply is our own judgement. Run it: `node shield/tools/decoy-bench.mjs 3000 90210`.

We didn't invent scam-baiting. [A five-month study](https://arxiv.org/abs/2509.08493) used AI models on real scammers, and O2 built [an AI granny](https://www.npr.org/2024/12/10/nx-s1-5220362/daisy-ai-granny-o2-fraud-spam-prevention). Ours works inside the victim's own chat, offline, and can't be talked into leaking anything.
Code: [`decoy-core.js`](shield/js/decoy-core.js). Tests: [`decoy.test.cjs`](shield/tests/decoy.test.cjs).

## New: the Rival, an agent that attacks our own checker

A scammer with a copy of our app could keep rewriting a message until the checker finds nothing wrong. So we built that scammer. [The Rival](shield/js/rival-core.js) takes a scam we catch,
tries up to 200 rewrites, looks at the answer after each one, and learns which tricks work on this message. It misspells, swaps words, hides invisible letters, borrows letters from other alphabets,
cuts words in two and adds harmless lines such as "As requested by you." It may not spoil its own scam: every link, number and amount stays readable, and at least two thirds of the words survive.

**Try it:** [watch it attack, then try to beat the checker yourself](https://akshatinnovate-png.github.io/KinShield/rival/).

| On scams reported in India that we never used for building | It beat the checker before | It beats the checker now |
|---|---|---|
| The tricks we trained against | 632 of 860 (73.5%) | 181 of 890 (**20.3%**) |
| New tricks, written after the defence was frozen | 553 of 860 (64.3%) | 339 of 890 (**38.1%**) |
| Those new tricks, once we had fixed them too | | 198 of 890 (**22.2%**) |

The middle row is the honest one: a scammer with a trick we haven't met still wins about four times in ten. The commits show the order: the defence was frozen in one, and the new tricks came in the next.

**What it taught the checker**
- [Undo the disguise](shield/js/scam-disguise.js), then read the message again. "BLOC_KED", "bl0cked", "blckd" and "b l o c k e d" are all "blocked".
- Leave out harmless lines and judge what remains. One "Rs 200 credited" used to switch the learned model off.
- Judge the most suspicious stretch, so small talk around a scam can't thin it out.
- Train the learned model on the Rival's own wins, from the half we may use.

The checker also reads the message as it came, and the more careful answer stands. So all this can add a warning and can never remove one.

**It helps on scams nobody attacked:** misses fell from 12.4% to 9.4%, and from 49.3% to 42.6% on truly new wording. **What it cost:** ordinary texts get no more false warnings than before (0.5%), but 9.0% of real bank alerts are now questioned, up from 6.8%.
Of the 181 rewrites that still win, 148 would be recognised by their [script print](#new-same-script-new-number) once someone had reported the original.

**What it doesn't prove:** we wrote both the attacker and the defence. A person or a large AI model could be cleverer. Rewriting messages to fool a filter is a known problem ([Lowd and Meek's "good word" attacks](https://dblp.uni-trier.de/rec/conf/ceas/LowdM05.html), [TextFooler](https://arxiv.org/abs/1907.11932)).
Repeat it: `node shield/tools/rival-check.mjs <data> held`, with `RIVAL='{"exam":"fresh"}'` for the new tricks. Tests: [`rival.test.cjs`](shield/tests/rival.test.cjs).

## New: same script, new number

Scammers change their number and UPI ID all the time. They rarely change what they say. So KinShield now recognises them by their **script**.

**Try it:** scam Asha on the [Decoy page](https://akshatinnovate-png.github.io/KinShield/decoy/), then come back from a new number and try her brother Rohan.

1. **A message becomes a print.** Details that change (numbers, links, accounts, spelling tricks) are dropped, and the rest becomes 128 letters and digits. No words are in it.
2. **The family's phones compare it.** A victim's signed warning carries the print. When a new number sends the same script, Guard says so, and from then on that number is known too: it says "Don't answer" when it rings. This works even if the message came before the warning.
3. **The police or a bank can compare complaints.** Two sealed records that share an account, a number or a script are linked, and nobody has to read a victim's messages. [Try it with four complaints](https://akshatinnovate-png.github.io/KinShield/record/#four), or run `kinshield link a.json b.json`, or `POST /v1/records/link`.

| On messages we held back and looked at only as totals | Result |
|---|---|
| Real scam reports from India that used a script already reported in the 30 days before | **96 of 226 (42%)** |
| Scam reports our checker finds nothing wrong in | 18, and the script gives away only **1** of them |
| Ordinary messages that match any of 933 scam scripts | **0 of 2,448** (on the half we tuned on, 1 of 2,383) |
| Scam scripts wrapped in four times as much ordinary text | found **100%** of the time. Before we attacked it ourselves, 1% |

We first published 53% here. That was wrong: 4 in 10 dates in the data have no year, and our code had put them all side by side in one year. They are left out now.

Those reports come from people all over India, so a family would see a repeat far less often. A bank or the police would see it about this often. Data and method: [`print-check.mjs`](shield/tools/print-check.mjs).

**What it can't do:** a script that is truly new, translated or fully rewritten won't match. If the first victim's message was itself padded with other text, its print is a weaker one to compare with. A print is also [not encryption](https://arxiv.org/abs/2302.13635): someone who already has the message can check that it fits. So one leaves the phone only for a sender the owner names as a scammer. A match is a lead, not proof.

Spam filters have [shared message digests since 2004](https://spdp.di.unimi.it/papers/pdcs04.pdf). What we add is where it goes: signed, between family phones with no server, and into evidence a victim can hand over.
Code: [`print-core.js`](shield/js/print-core.js), [`link-core.js`](shield/js/link-core.js), [`link.py`](core/kinshield/link.py). Tests: [`print.test.cjs`](shield/tests/print.test.cjs).

## New: the scam bulletin, where three victims warn everyone else

The family alarm protects one family. This protects people who have never met the victim.

**Try it:** [three pretend banks, one phone, and four ways to cheat](https://akshatinnovate-png.github.io/KinShield/bulletin/). It prints a poster with a code that the app can scan.

1. **Each victim tells their own bank.** The sealed record holds the print of the scammer's script. No message, name or number of a customer leaves the bank.
2. **The banks count together.** A script is listed once **three people at two banks or more** have reported it in 90 days. Each bank signs its own rough count.
3. **They sign together.** Every signer first builds the list itself from the signed counts. The signature is made with [FROST](https://www.rfc-editor.org/rfc/rfc9591), so no single bank holds the key or can publish alone.
4. **Any phone can check it, offline.** The short version fits in one WhatsApp message or one QR code. Guard reads it straight from the notification. Who forwarded it doesn't matter, only who signed it.

| How someone could cheat | What happens |
|---|---|
| One bank writes its own bulletin | The signature doesn't fit. The other banks also refuse to sign counts they can't verify |
| A dishonest bank invents victims | It needs a real complaint at another bank as well. Each count is signed, so the lie can be traced to it |
| False reports against a bank's honest message | That bank compares every print with the messages it sends, and one bank is enough to stop a script |
| Bringing back a bulletin after a script was taken off | Each has a number, and a phone never goes back to a lower one. All run out after two weeks |
| A made-up group of banks on a poster | The phone asks the owner first, and shows a code to compare with their bank's website |
| Everything above fails | A match can only turn "nothing found" into a question. It never stops a payment by itself |

**How much could it help?** We replayed the 226 dated Indian scam reports we had held back. **66 of them (29%)** used a script that three earlier reports had already listed. On the half we tuned on it was 41%. None of 2,448 ordinary messages matched a full bulletin of 200 scripts. The reports don't say which bank each person used, so the two-bank rule isn't tested by this. They also cover several years with only a few hundred reports, so a busy bank could see something quite different.

**What it can't do:** no real bank uses it. Three liars at two banks could list an honest message until one bank stops it. A dishonest bank in the group can keep a real script off the list, because any bank may stop one. Someone who already has a message can test whether a listed print fits it. A phone without Guard only learns of a bulletin when someone opens, scans or shares it.

Run it: a bank in a circle serves `GET /v1/bulletin` and prints posters by adding its `link` to the address of the page above. `POST /v1/bulletin/stop` takes a script off. `kinshield bulletin file --key …` checks one.
Code: [`bulletin.py`](core/kinshield/bulletin.py), [`ring.py`](core/kinshield/ring.py), [`bulletin-core.js`](shield/js/bulletin-core.js). Tests: [`test_bulletin.py`](core/tests/test_bulletin.py), [`bulletin.test.cjs`](shield/tests/bulletin.test.cjs).

## New: Share straight to KinShield

On Android, install the app from the browser. Then press **Share** on any message or photo and choose KinShield: the verdict opens at once,
with no copying or pasting. The message is answered on the phone ([`sw.js`](shield/sw.js)), works with no internet, and is deleted as it is read.
iPhones don't let web apps join the Share menu. Not yet tried on a real phone.

## New: say what happened, and KinShield takes the case

"A CBI officer is on the phone. I sent 45,000 to rbi-safevault@okaxis and gave him the OTP." That is all anyone has to type, in English, Hindi or Hinglish.

1. **It understands.** Each fact is shown with the words it came from. It asks about anything unclear and takes only a plain "no" from words, because a wrong "no" could cost the money.
2. **It plans.** It finds the order that lets the least harm happen while you act: hang up before anything else, get them off your screen *before* you type a new PIN, then 1930 while the money can still be stopped.
3. **It works by itself.** It writes the complaint, puts their UPI ID on watch, takes the caller's number from Guard, works out RBI's money-back date and prepares the message to your family.
4. **It changes its mind.** Say "he called again" and the plan changes. An unfinished case waits on the home screen.

It never calls, sends or pays by itself. It stays silent while the scammer can hear, removes OTPs, PINs and card numbers from what you write, and works with no internet and no AI service.
Code: [`case-core.js`](shield/js/case-core.js). Tests: [`case.test.cjs`](shield/tests/case.test.cjs) checks its plan against every other allowed order in all 1,152 situations.
How much harm each step stops is our own judgement, not a measurement.

## New: proof that a payment was made under pressure

The bank says "you entered your PIN". From 1 January 2027 [RBI's rules](https://www.rbi.org.in/Scripts/NotificationUser.aspx?Id=13543) count a payment approved "under coercion or duress" as fraud, but a victim has nothing to show for it. Now their phone does.

**Try it:** open the [checker page](https://akshatinnovate-png.github.io/KinShield/record/), press **Show me one**, then try to forge it.

1. **The phone seals it.** When a case starts, KinShield copies what Guard noticed in the last day: calls from unsaved numbers, scam messages (who and when, never the words), remote-control apps, and what the relative answered. Each line is chained to the one before, and the phone signs the end.
2. **A relative's phone is the witness.** The family warning carries the record's fingerprint. Their phone signs when it received it, so not even the owner can rewrite those lines later.
3. **The bank checks it without us.** On the page, where the file never leaves the computer, or with `kinshield proof record.json` or `POST /v1/records`. The bank can enter its own time for the payment, and that beats the victim's memory. The complaint carries the fingerprint too, so whoever receives it becomes a second witness.

The two checkers were written separately, in [JavaScript](shield/js/record-core.js) and [Python](core/kinshield/record.py). [A test](core/tests/test_record.py) gives both 1,500 genuine and altered files, and they must agree on every one.

**What it can't show:** that the owner is honest (a person and a relative could stage a scam together), or whose phones signed. The bank should ring the relative. What the owner types is included but never counts as a sign. Without Guard the phone notices nothing by itself, so the app doesn't offer a file. And the case has to be started within a day of the call. No bank or court has seen one yet.

## New: one person's case protects the whole family

A scammer who has cheated your mother will ring your uncle next. Now her case warns him. The message KinShield writes to the family carries a **signed warning** with the scammer's number, UPI ID and the [print of their script](#new-same-script-new-number), and nothing about her.
A paired phone with Guard reads it from the WhatsApp notification, and nobody has to open it. When that number rings, Guard says **"Don't answer"** before a word is spoken. If they answer anyway, it stops the payment app at once instead of waiting ten minutes. Without Guard, opening the link does the same for message, QR and payment checks.

There is no server and no shared list. The risk in any shared list is a scammer writing in it, so the [tests](shield/tests/alarm.test.cjs) try to turn it against the family:

- Only a paired phone's signature counts. A stranger's warning is just another message
- It can only make a phone more careful, and it can never name a family member's own number
- It ends after 30 days, however often it is passed on, and goes three people deep at most. Only its sender can take it back for everyone, and even that takes a day

**Try it:** the "A family warning" story on the [pretend phone](https://akshatinnovate-png.github.io/KinShield/guard/). A scammer who changes number, account and script starts fresh. Code: [`alarm-core.js`](shield/js/alarm-core.js).

## New: KinShield Guard steps in before the payment app

The biggest hole in every scam warning, ours included: the victim opens Google Pay and types the payment in themselves. Guard closes it on Android.
It notices a scam message, a long call with a number you haven't saved, or AnyDesk running. If a UPI or bank app is opened then, Guard gets in front of it.
Usually it asks one question. In the middle of a "digital arrest" it stops, and only hanging up and waiting, or a relative's **signed yes**, gets past it.
Guard reads that answer from the WhatsApp notification and lets the owner through by itself.

- **Try it in a browser:** https://akshatinnovate-png.github.io/KinShield/guard/ is a pretend phone running the same decision code
- **Checked, not sampled:** the [tests](shield/tests/guard.test.cjs) walk through every situation it can reach in six moves, 33,180 of them. In each one, nothing the owner is coached to press gets past a live call, new evidence never makes it less careful, and nobody is locked out for good
- **Private:** messages are checked on the phone and forgotten. It has no internet permission, and looks at which app is open only while something suspicious is going on
- **Real Android:** every push [pairs two phones, stages the scam and sends a forged and a genuine answer](shield/packaging/android/test/guard.py) on emulators. Not yet tried on a real phone
- **Install it from a computer:** `GUARD=1 sh shield/packaging/build-apk.sh build/KinShield-Guard.apk`, then `adb install`. Google blocks downloaded apps that read notifications in India, and we don't ask anyone to switch that off

## New: the Android app checks a payment before your UPI app opens

Tap a UPI link anywhere and choose KinShield. It checks the payee, explains autopay, asks family if needed, then hands the untouched link to your
UPI app and tells the shop the result. It also holds the payment if AnyDesk or a similar app is switched on or was installed in the last day.
It has **no internet permission**, so Android itself stops it from sending anything. Every push builds it and uses it on an
[Android 14 emulator](https://github.com/akshatinnovate-png/KinShield/actions/workflows/android.yml). Not yet tried on a real phone.
Build it: [`build-apk.sh`](shield/packaging/build-apk.sh).

## New: is it really them, or a copied voice?

AI can now copy a grandson's voice. It can't copy his phone. Two paired phones turn a shared secret into three pictures that
change every minute. The caller says his, and Dadi taps what she hears. It needs no internet and no server, her screen never shows
the answer, and it stops after three tries. Try it in the app under **Family**. Code: [`voice-core.js`](shield/js/voice-core.js).

## New: practice scam calls

Six short fake calls, each using a different trick: fear, hurry, secrecy, a reward, family in trouble, or knowing your details. KinShield
learns which one works on you and tightens your family rules there. Under **Learn → Start practising**. Everything stays on the phone.

## New: the KinShield core

[`core/`](core) is a service and a toolkit that a bank, a payment app or an AI-agent company can plug in. **See it work: [the Lab](https://akshatinnovate-png.github.io/KinShield/lab/).**

| What | Why it matters |
|---|---|
| **Chase agent** | Follows stolen money across banks and asks for holds while it is still moving. It holds the stolen amount, not the account, and an officer approves each hold. |
| **Case agent** | Writes the police complaint from the bank's sealed record and the victim's words, and asks when the two disagree. Any sentence without evidence is refused, even if an AI wrote it. |
| **Red-team agent** | Attacks our own Origin Check, then keeps only the repairs that do not bother honest people. It found 14 kinds of hole. All are closed. |
| **MCP guard** | Sits in front of any AI agent's tools. A hijacked agent's payment never leaves the computer. |
| **Family quorum** | Any 2 of 3 relatives make one normal Ed25519 signature (FROST, RFC 9591). No phone ever holds the family's key. |
| **Receipts** | Every decision goes into a tamper-evident log (RFC 9162), signed with Ed25519 and post-quantum ML-DSA-65. Anyone can check a receipt offline. |
| **Private lookup** | Ask if a UPI ID is a known scam without revealing which ID you asked about (RFC 9497). |
| **Bank circle** | Three banks notice they each saw one victim of the same thief, without showing each other whom their customers pay. `kinshield ring demo` runs three real bank servers, makes their shared key and then switches one off. |
| **AI agent guard** | Traces every change an AI makes, not only payments, back to the owner. On AgentDojo, a public test by ETH Zurich, it stopped 531 of 552 attacks ([how to read that](core/README.md#measured)). |
| **Pressure check** | Hick–Hyman and Fitts's laws, compared only with the person's own past, to notice someone acting on orders. |
| **Grounded answers** | Our own offline RAG engine, [AegisEdge](rag/README.md). It quotes a source or says "I don't know". |

## Three layers, one shield

Rakshak and Sutradhar are the two projects KinShield grew from. The screens now say KinShield; the code keeps the older names.

| Layer | What it does | Where |
|---|---|---|
| **Rakshak** (the person) | Checks messages, links, photos and QR codes on the phone, out loud, in Hindi and English. Live call listening uses the browser's own speech service, which in Chrome normally sends the sound to Google. | [`shield/`](shield) |
| **Family Mandate** (the thread) | Risky payments wait until a family member approves **on their own phone**. Every approval is signed with a key that never leaves that phone, is bound to one exact payment, expires in 30 minutes and works once. Travels over WhatsApp: no server. | [`shield/js/mandate-core.js`](shield/js/mandate-core.js) |
| **Sutradhar** (the bank) | Scores every payment (person, bot or AI agent) for who is acting, whether they were allowed and whether it is what the customer meant, then allows, steps up, holds or blocks. With a family linked, **the bank itself checks the family's signature** before releasing a held payment, so payments made outside the app are covered too. | [`bank/`](bank) |

```mermaid
sequenceDiagram
    participant S as Scammer on the call
    participant D as Dadi's phone (Rakshak)
    participant B as Bank (Sutradhar)
    participant A as Aarav's phone (Rakshak)
    S->>D: "Move ₹49,000 to the RBI safe account"
    D->>B: payment
    B-->>D: HELD (F1: family check)
    D->>A: signed request (WhatsApp link)
    Note over A: Aarav calls Dadi: "Hang up. Police never ask for money."
    A->>D: signed NO
    D->>B: request + signed answer
    B-->>D: cancelled. No money moved.
```

## Run it

**Without the bank:** open the link above. Nothing to install.

**With the bank:** install [Python](https://www.python.org/downloads/) 3.11 to 3.14, download this repository, then double-click
`start.bat` (Windows) or run `sh start.sh` (Mac, Linux). The first start downloads what it needs. The KinShield home page then
opens at http://localhost:8000 with the bank switched on.

To try a family approval through the bank:

1. Open http://localhost:8000/login, sign in as `asha` / `demo1234` (fictional demo customer).
2. Open http://localhost:8000/shield/app.html#family, set up a family checker and send the invitation. Open
   it on the checker's phone (the public app) or in a second browser profile, accept, and open the reply.
3. Tap **Link my bank**. From now on, payments Sutradhar would ask Asha to confirm wait for her family.
4. Run a scenario from http://localhost:8000/demo (for example *no_mandate*), then **Approvals → Ask … on KinShield**.

**Doubts?** We listed every hard question we could think of, what we found, and [what is still open](docs/DOUBTS.md).

## Tests

```powershell
node --test shield/tests/mandate.test.cjs     # 20 tests: rules, keys, forged and replayed links
node --test shield/tests/origin.test.cjs      # 29 tests: Origin Check, with known misses pinned
node --test shield/tests/heard.test.cjs       # 5 tests: what the phone remembers, and what it never stores
node --test shield/tests/voice.test.cjs       # 6 tests: real caller, stranger, old recording, repeated guesses
node --test shield/tests/drill.test.cjs       # 5 tests: finds the weak spot, only ever tightens rules
cd bank; py -m pytest -q                      # 66 tests, including tokens made by the app's JavaScript
node --test shield/tests/coached.test.cjs     # 6 tests: a scammer coaching the owner to switch protection off
node --test shield/tests/scam.test.cjs        # 6 tests: misspelled, look-alike and other-language scams
node --test shield/tests/lock.test.cjs        # 4 tests: nothing can be sent out
cd core; py -m pytest -q                      # the core: official RFC test vectors, attacks, properties, agents
```

## What is real and what is simulated

- The app, the signing, the rules and the bank's checks are real code with tests.
- ExampleBank, its customers and agents are **fictional**; no real money moves. Sutradhar's models are
  trained on synthetic data (see [`bank/docs/DATA.md`](bank/docs/DATA.md)). The chase agent is measured on mule networks we generated.
- The pressure check has never been tried on real victims, and no outside expert has audited the cryptography.
- The bank can use what the phone has heard only when both run in the same browser, as in the demo. A real bank would build the check into its own app.
- A real deployment would need a bank to adopt the family-release API; the app works on its own today.

## History

This repository joins two projects with their full histories:
[Rakshak-v2](https://github.com/saharshkumar7/Rakshak-v2) by Saharsh Kumar (the app) and
[Sutradhar-BFSI](https://github.com/akshatinnovate-png/Sutradhar-BFSI) by Akshat Sarkar (the bank engine,
winner of an Agentic AI track). MIT licensed.
