# KinShield: abstract

<!-- Made by docs/report/build.cjs from the report's first page. Edit report.html, not this file. -->

**Team GoingAgain**, Gulmohur High School · Class IX, Junior Division · Theme 6: Cyber Fraud Defense & Safe Digital Payments

In a "digital arrest", a criminal's words become a frightened person's payment. When a web page hides instructions for an AI shopping agent, a criminal's words become the agent's payment. We treat these as one problem: hijacked intent. The PIN is correct, the signature is genuine, and the idea belongs to someone else. Existing checks ask who is paying and whether they are allowed, so both attacks can pass.

KinShield adds the missing question. Its Origin Check traces the payee, amount and item of a payment back to the owner's own words. A payee that came from a stranger is never paid silently. Under pressure, the payment waits until a relative approves it with a digital signature on their own phone. On Android, it steps in front of the payment app while a scam is going on. Its Decoy can answer the scammer's chat for the victim, waste their time and get them to name their own accounts. If money has gone, the victim says what happened. KinShield plans the steps, writes the complaint, seals a record the bank can check, and warns the family's phones, which then know that scammer's script even from a new number. After three reports of a script, banks can add it to a signed list that any phone checks offline.

On 42 payments we wrote ourselves, where the trick had already worked, it stopped 23 of 25 attacks and left 10 of 17 honest payments untouched. On AgentDojo, a public test from ETH Zurich, the same idea stopped 531 of 552 replayed attacks on AI agents. We also measure what it misses: its message checker finds nothing wrong in about 1 of every 8 scam texts reported in India. KinShield is free, runs on phones families already own, and works today as a prototype.

---

300 words. Full report: [KinShield-YIP-Round1-Report.pdf](KinShield-YIP-Round1-Report.pdf)
