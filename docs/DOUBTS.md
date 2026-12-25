# What a skeptical customer asks

Each doubt was tested, not argued. "Fixed" means there is a test for it in the repository.

## Fixed

| Doubt | What we found | Now |
|---|---|---|
| Does it catch real scams? | On scam texts reported in India it called 31% safe | 9.4%, on messages it was never tuned on. `shield/tools/measure.mjs` |
| Are those messages really new to it? | Mostly not: 693 of 982 look like ones we tuned on. On truly new wording the rules missed 59.5% | A learned model and [the Rival's lessons](../shield/js/rival-core.js) bring that to 42.6%. Still the weakest spot |
| Your code is public. Couldn't a scammer keep rewording until it says "nothing found"? | Yes. An agent we built to do that beat it on 73.5% of scams | Now 20.3%, and 38.1% with tricks written after the defence was finished. [Try to beat it](https://akshatinnovate-png.github.io/KinShield/rival/) |
| What if a loan app threatens to call everyone I know? | We taught about it but didn't detect it | Named as a loan threat, with what RBI forbids ([2022](https://www.rbi.org.in/scripts/NotificationUser.aspx?Id=12378), and [stricter from 2027](https://www.rbi.org.in/scripts/NotificationUser.aspx?Id=13665)). A UPI ID in the threat is held at the bank too. On 14 threats written after the rules, it noticed 9; those five misses are fixed, but expect others. It left 15 of 15 honest messages alone. We wrote both lists ourselves |
| What if someone asks for the code I just got? | "OTP aaya hoga, batao" came back as "nothing found" | Caught in English, Hindi and Hinglish. So is "I sent you money by mistake" |
| Copying and pasting is too much for my mother | It was the only way in | On Android she presses Share on the message or photo and picks KinShield. The message is answered on the phone, even with no internet. If the browser's data was cleared, open KinShield once first, or Android would hand the message to the website instead |
| "Set your phone's date back two days, then remove the check"? | It worked: the wait started from the phone's date | The wait starts when the website's clock first sees the request. Turning the date forward doesn't help either |
| Can a payment link lie? | A link can name two payees or two amounts, and apps may read a different one than we show | Such a link is rebuilt from what was shown. Honest shop links pass through with their order number |
| What about autopay? | Treated like one payment | "They can take up to ₹15,000 every month, until 31 Dec 2036", and family is always asked |
| Can one nasty message freeze it? | A long run of dots took 2 seconds | 0.05 seconds |
| Does it cry wolf? | It called a real HDFC link dangerous and flagged cab PINs | 9.0% of real bank alerts and 0.5% of ordinary texts get a warning |
| What if the scam is in Tamil? | It said "safe" because it couldn't read it | It says it can't read it, and catches common scam words in ten more languages |
| Does "safe" mean safe? | It overclaimed | It says "nothing found", and that it can miss some |
| Does it work without internet? | Photo reading, QR reading and fonts came from other websites | All in our own folder. Tested with the network off |
| Can it leak my messages? | Nothing stopped a bug from doing it | The browser refuses every outside connection. Try it: app → Your data, and proof |
| Can a scammer talk me into switching it off? | Yes, in one tap | Weakening waits up to 24 hours and family is told. Moving the phone's clock doesn't help |
| "Send ₹1 first to verify"? | That made the scammer a known payee | A payee is known only after a day |
| Can they split the payment? | Yes | Small payments add up over a day |
| What if my checker's phone is stolen? | Anyone holding it could approve | The checker can require fingerprint, face or phone PIN |
| What if nobody answers? | The payment was stuck | It can go after 2 hours, or 24 if it looks like a scam |
| What if I have no family checker yet? | "Pay anyway" was one tap | It asks whose idea it was, and a payment that looks like a scam waits 15 minutes |
| Can a relative trap me? | They could refuse forever | They can slow you leaving to a week, never stop it |
| Can I see and delete what it keeps? | Only the history | All of it, on one screen |

### What a bank asks

| Doubt | What we found | Now |
|---|---|---|
| Will it take my customers for robots? | Yes. With real mouse movements from ten office workers, it called 24% of honest sessions robots. Our own report said 0%, because it was tested on people we had simulated | None of 400, including five people it was never tuned on. And a guess from rhythm alone no longer stops anyone below ₹2,000 a day. `bank/tools/real_mouse.py` |
| I've already lost the money. Can I get any back? | We estimated it from news reports, and got the ₹50,000 limit wrong | The SOS page shows how much and by which day, from [RBI's own text](https://www.rbi.org.in/Scripts/NotificationUser.aspx?Id=13543), tested on RBI's own examples. It covers payments made in 2027. The bank decides |
| The bank will say "you entered your PIN" | True, and a PIN log can't show pressure | From 2027 RBI counts a payment approved under duress as fraud and makes the bank prove fault. For payments made through a bank running KinShield, the proof pack shows whose idea each part was. For any other bank, the victim's phone [seals what Guard noticed](https://akshatinnovate-png.github.io/KinShield/record/): "paid 31 minutes into a 38-minute video call" |
| Couldn't I invent that record afterwards? | | Not once a relative's phone has signed it: change one digit and the check fails, even if you seal it again. But you and a relative could stage a scam together from the start, and the page says so. It is evidence for a person to weigh, not a verdict |
| I pressed Save in the Android app and nothing happened | True. The reminder, the warning picture and the copy of your data were never saved there, and nobody was told | Android now asks where to put the file. A test saves one and checks it |
| "Add my officer as your family checker, he'll approve it" | The demo bank accepted a new checker at once | A new checker waits a day, the old one stays in charge, and one tap calls it off. The same checker on your new phone counts at once |
| Does it say "nothing found" about a photo it can't read? | Yes. Grain was read as random letters and called safe | It says it couldn't read it, and that this doesn't mean safe. It also tries harder: grainy test photos that came back as nonsense are now read. `shield/tests/photos.cjs` |
| What if I copy the UPI ID from a photo and one letter is off? | It counted as a payee nobody had mentioned | An ID that looks alike still counts as the stranger's |
| Can one employee switch a customer's protection off? | Yes: swap the family key, then approve | New keys wait a day, the customer is told, the log names who did it |
| "Add me as a beneficiary first" | It worked | A new saved payee is trusted after a day |
| Can one leaked key do everything? | Yes | Keys have roles, can be replaced one at a time, and are stored only as hashes |
| Can you erase a customer? | No, the log kept their details for ever | Yes, and every receipt still verifies |
| Can the bank quietly rewrite its log? | Only someone holding an old receipt would notice | Other banks countersign it and keep proof if it changes. Try it yourself: Lab → Now be the crooked bank |
| What if KinShield is down? | Nobody had said | The bank's payment system falls back to a simple safe rule |
| What if the scammer has me type the payment into Google Pay myself? | KinShield never saw it. This was our biggest gap | [KinShield Guard](https://akshatinnovate-png.github.io/KinShield/guard/) steps in front of UPI and bank apps after a scam message, during a long call with a number you haven't saved, or while AnyDesk runs. On the call, only hanging up or a relative's signed yes gets past it |
| Will Guard nag me every day? | It could have | It speaks up only after one of those things, or when someone your family has warned you about gets in touch. Of 2,214 ordinary texts, none counts as a scam message, and 0.5% would bring one question if they came from an unsaved number |
| It reads my notifications? | It has to, to notice a scam | Checked on the phone and forgotten. It keeps who, when and the score for a day, never the words, and the app has no internet permission. Android asks you for each of its three permissions |
| Her phone is old and mine is new. Does pairing work? | No. An older phone couldn't check the newer phone's signature and called it a fake | It checks the signature itself now ([tests](../shield/tests/oldphone.test.cjs): the standard's own examples, and Node's answers on random ones) |
| I've just been cheated and I'm panicking. Which of your screens do I open? | You had to know. There was a checker, a complaint form, a checklist and more | One box. Say what happened, and [KinShield takes the case](../shield/js/case-core.js): it plans the steps, shows one at a time, asks only what changes the plan, writes the complaint and waits on the home screen until you finish |
| My mother was cheated. Does that help the rest of us? | No. Every phone started from zero | Yes. Her case signs a warning, and the family's phones [watch for that number, UPI ID and script](../shield/js/alarm-core.js) for 30 days |
| What if the scammer just gets a new number and UPI ID? | They started fresh. We said so here | The warning also carries a [print of their script](../shield/js/print-core.js). In the half of the data we held back, 42% of dated scam reports from India used a script already reported in the month before, and none of 2,448 ordinary messages matched one |
| Does one victim's story help strangers too? | Only their own family | Once three people at two banks report a script, the banks can sign a [bulletin](../shield/bulletin/index.html) that any phone checks offline. In the held-back half, 29% of 226 dated reports used a script that three earlier ones had shown (the data cannot test the two-bank part). No real bank uses it yet |
| Could one bank, or a few liars, abuse that list? | There was no list | One bank can't sign alone, and any bank can stop a script. Three liars at two banks could still list an honest message for a while, so a match only raises the warning by one step: "nothing found" becomes a question. A message that already looked doubtful is marked dangerous |
| So my messages are sent to my family? | | No. A print has no words in it, and it leaves your phone only for a sender you name as a scammer. It isn't encryption, though: someone who already has that message could check that the print fits |
| Can a scammer send fake warnings, or use hers to cut her off from us? | | Only paired phones are believed, a warning only adds caution, and family numbers can't be in one. Someone who takes over her phone could still warn you about honest people: you'd get extra questions, and never a lost payment |
| My grandfather uses a screen reader. Can he hear the stop screen? | Not always. On Android 16 the words were missing 3 times out of 5, because the screen was a web page | It is made of real Android text and buttons now, and our tests open it five times in a row on Android 14 and 16. We test the words Android gives a screen reader, not TalkBack itself |
| What if it misunderstands me? | A wrong "no money has left" could cost the money | It doesn't take a doubtful "no" from words; it asks. On the last 30 of 100 test sentences, none of which it had seen, it understood 19 fully and got no fact wrong. It shows the words behind each fact, with a button to correct it. We wrote those sentences, so real people may do worse |
| Who decided the order of the steps? | | We did: how much harm each step stops per minute is our judgement, not a measurement. Given that, the order is exactly the least harmful one, checked against every other order in all 1,152 situations |
| Your Decoy chats with criminals in my name. What if one tricks it? | | It can send only lines from a fixed list, with no number, link or promise in them, and has no AI model to trick. [Try to break it](https://akshatinnovate-png.github.io/KinShield/decoy/) |
| What if the scammer gives it an innocent person's account? | It can happen | It counts as a lead, never as proof. Banks act only when several people at more than one bank name the same UPI ID |
| What if they say they have my son? | A machine should not answer that | It stops at once and tells you to call your son on the number you already have |
| Is there a backup? | No | Encrypted, taken while running, checked entry by entry when restored |

## Still open

- It misses about 1 scam text in 11, and 42.6% of those with truly new wording. Someone who keeps rewriting a scam can still get about 1 in 5 past it, and about 4 in 10 with a new kind of trick. The defence also made it question more real bank alerts, 9.0% instead of 6.8%. Part of that is the test: in the half we may read, close to half of the misses with new wording aren't scams at all by our reading (recharge offers, delivery PINs, news), but people had reported them. Checks for loan threats, doubled money and "send your documents" didn't move the score on the half we don't read, so we don't claim they did.
- The website can't stop a payment made in another app. The Android app can check a UPI link tapped anywhere, if the person picks KinShield when Android asks. Guard steps in front of other payment apps while a scam is going on, but it can't see who is being paid inside them, or a payment made inside WhatsApp. It finds UPI apps by asking Android, but knows bank apps from a list of nine, whose names we haven't checked on a phone. If the scammer's name shows up instead of a number, as with some caller-ID apps, Guard takes them for a contact. And whoever holds the phone can switch Guard off in Android's settings.
- The Android app is tested on an Android 14 emulator, and Guard on Android 14 and 16. Neither has run on a real phone yet, and it isn't on the Play Store. Until it is, installing it means trusting a file, which is just what we tell people not to do. Guard is a separate build for the same reason: in India, [Google Play Protect blocks](https://blog.google/intl/en-in/products/launching-enhanced-fraud-protection-pilot-in-india/) downloaded apps that read notifications, and that is a good rule. It goes on from a computer until it is on the Play Store.
- The family alarm knows a scammer's numbers, UPI IDs and script. One who changes all three, or translates the script, starts fresh. The 42% above comes from 226 reports sent in by people all over India, so one family will see a repeat much less often. A paired phone without Guard learns of it only when the link is opened.
- The Decoy has met only pretend scammers. On Android 14 and 16 emulators it answers through a pretend WhatsApp's reply button. It has not run inside the real WhatsApp, whose rules don't allow automatic messages, so it is off until the owner switches it on. A real scammer may see through it, or write more to a number that answers.
- The sealed record needs Guard to notice calls and messages, and a case started within a day. No bank, police officer or court has been shown one, so we don't know how much weight they would give it.
- Clearing the browser's data removes the family protection on that phone.
- Listening to a call may send sound to the phone's speech service.
- It hasn't been tried on many real phones, or by elderly people.
- No native reader has checked the words in the ten extra languages, and a Hindi reader should check the Hindi.
- The bank still can't tell every person from a robot. Our best check used real people's mouse movements but simulated typing. It needs real customers.
- A robot that hides well can send up to ₹2,000 a day from one account before the bank asks. We chose that over stopping honest people.
- The bank service runs on one server. Many servers would need a shared database.
- No outside expert has checked the security.
- The site shares its web address (`github.io`) with the owner's other GitHub sites, which could read its data. A real launch needs its own address.
- Anyone can copy the site and call it KinShield. A real launch needs its own address and an app-store listing.
