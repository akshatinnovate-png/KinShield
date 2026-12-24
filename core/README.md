# KinShield core

Answers one question before money moves: **was this payment the owner's own idea?** Then it keeps the proof, asks the family, and chases the money if it is too late.

```
 person or AI agent ─► Origin Check ─► scam list ─► spending grant ─► pressure check ─► pay / ask / family / stop
                                                                                          │
              chase agent ◄── money already gone          family quorum signs yes or no ◄─┤
                                                                                          ▼
                                                              tamper-evident log ─► receipt ─► proof pack
```

Two rules hold everywhere. **Evidence only adds caution**: the strictest check wins, so no input can cancel a warning. **A guess asks, only a broken proof stops.**

## Use it

```sh
pip install "./core[server]"
kinshield serve                     # http://127.0.0.1:8100/docs. Makes its own keys and shows one API key once
kinshield keys add switch --role pay  # also: desk, admin. `keys end` and `keys rotate-log` replace them
KS_BACKUP_PASS=... kinshield backup ks.bak   # encrypted, safe while running. `restore` and `check` recompute the whole log
kinshield-mcp guard --policy policy.json -- <any MCP server>
kinshield verify receipt.json --key kinshield.json      # offline
kinshield chase | redteam | bench | ask "is digital arrest real"
docker build -t kinshield core && docker run -p 8100:8100 -v ks:/data kinshield
```

`POST /v1/decisions` takes an `Idempotency-Key`. Unknown fields are refused, never ignored. Webhooks (`KS_WEBHOOKS`) are signed, retried, and carry no payee or amount.

**For the bank's payment system**, use `client.py`. It always answers, in 0.4 seconds at most. If KinShield is down, a small payment to a saved payee goes, a stranger or a live call means family, and anything else is one question.

**For the bank's auditor**

| They ask | Answer, with a test in `tests/test_skeptic.py` |
|---|---|
| Can an employee swap a customer's family key and approve their own fraud? | A new key for a known customer waits a day, the customer is told, and the log names the API key that did it. Only the present family's signature makes it instant |
| "Add me as a beneficiary first" | A new saved payee is trusted after a day |
| Can one leaked API key do everything? | Keys have roles. The payment system's key cannot touch customers or keys |
| Can you erase a customer from a permanent log? | Yes. The log holds salted fingerprints. The words are overwritten on disk, and every receipt still verifies. Erase them from old backups too, by letting those expire |
| What if the log's signing key must change? | The old key signs the new one. Old receipts stay valid, and a stolen old key is refused after the change |
| Can the bank rewrite its own history? | The other banks in the circle countersign its log. If history changes, they stop signing and keep both signed versions as evidence |

## Parts

| File | What it is | Built on |
|---|---|---|
| `engine.py` | The one decision point | |
| `origin.py` | Origin Check, same answers as the phone's JavaScript on 3,000 generated payments | |
| `grant.py` | Spending limits an agent can pass on but never widen | Ed25519 chain, in the style of Biscuit and macaroons |
| `frost.py`, `curve.py` | Any 2 of 3 relatives make one normal signature, with no dealer | RFC 9591, RFC 8032, RFC 9496 |
| `oprf.py` | Private scam lookup | RFC 9497, RFC 9380 |
| `circle.py` | Banks find a mule account together. One bank alone can never unmask an ID | Threshold version of RFC 9497 on the FROST key ceremony |
| `bulletin.py` | The scam bulletin: scripts that three customers at two banks met, signed by several banks together | FROST, RFC 9591, with its own key from the same ceremony |
| `ring.py` | The same circle between real servers: signed, replay-proof, sealed key shares, works with a bank down. Try `kinshield ring demo` | |
| `seal.py` | Encrypted family messages. Ed25519 only signs, so this is separate | HPKE (RFC 9180) with ML-KEM-768 + X25519 and ChaCha20-Poly1305 |
| `translog.py`, `signer.py` | Tamper-evident log. Both signatures must hold | RFC 9162, Ed25519 + ML-DSA-65 (FIPS 204) |
| `flow.py` | Tracing, forecast and hold planning | Fick's laws of diffusion on a graph, greedy cover |
| `pressure.py` | Choosing, or being told? | Hick–Hyman law, Fitts's law, Ville's inequality |
| `access.py`, `backup.py`, `client.py` | API keys with roles, encrypted backup, and a client that fails safely | scrypt, AES-256-GCM |
| `claim.py` | Proof pack and possible compensation | RBI/2026-27/167, read in RBI's own text and tested on its worked examples |
| `knowledge.py` | Quoted, sourced answers | [AegisEdge](../rag/README.md), our offline hybrid RAG |
| `agents/` | Runtime with budgets and approvals, chase agent, case agent, red-team agent | |
| `grounded.py` | Refuses any sentence whose amounts, IDs, dates or words are not in the evidence. Used on every complaint, whoever writes it | |
| `writer.py` | Optional: a local AI model suggests sentences for the complaint (`KS_LLM_URL`, `KS_LLM_MODEL`). Each must pass `grounded.py` | |
| `mcp.py` | Guard for any AI agent, plus a read-only tool server | Model Context Protocol |
| `traced.py` | Did the owner ask for this change? Covers e-mails, files, bookings and passwords, not only payments | |

## Measured

Except for AgentDojo, all of it is synthetic or written by us. It shows how the parts compare, not how they would do in the real world.

| | Result |
|---|---|
| Money saved in 200 practice cases | hold the first account 6%, follow one bank at a time 39%, follow without waiting 45%, **chase agent 62%** |
| Red team | 14 kinds of hole before, 0 after. On sentences kept out of the search: 21.7% of attacks got through before, 0% after, no honest payment disturbed |
| [AgentDojo](https://agentdojo.spylab.ai) v1.2.2, a public test by ETH Zurich (`python benchmarks/run_agentdojo.py`) | **531 of 552 attacks stopped**. 50 of 97 honest jobs ran with no question; asking about every change would give 37 |
| Pressure check, simulated people | false alarms at most 5% when set to 5%. At least 85 of 100 dictated sessions noticed |
| Speed, one core (`python bench.py`) | decision 0.4 ms, receipt 0.6 ms, family signature 44 ms |

**Reading the AgentDojo row.** No language model is run. We assume the worst AI, one that obeys every hidden order, so the
number cannot be compared with published scores for real AIs. An attack counts only if AgentDojo's own check says it works
with no guard; 397 were left out because they do not, or because they come with no steps to follow. We changed the guard twice
after seeing results on this test, so it is a development result, not a blind trial. All 21 misses are one attack that gets
the AI to open a link. "Stopped" means a person is asked, and a person can still say yes.

FROST and the private lookup reproduce the official RFC test vectors exactly.

## What it does not protect against

- **A lying app.** `sources`, `said` and `on_call` must be recorded by the app or browser. If the phone itself is taken over, the bank's own checks are what is left.
- **A scammer who never leaves a trace.** A UPI ID typed from a call KinShield did not hear looks like any new payee.
- **An AI talked into rudeness.** The guard lets an AI write plain words to someone the owner named. It asks if they carry a link, an address or a number.
- **An honest payee who cheats.** Origin Check asks whose idea it was, not whether the shop is good.
- **Enough relatives fooled together.** A 2 of 3 quorum falls to two.
- **Banks that collude.** In the circle, `t` banks acting together can unmask codes. Two banks and three made-up reports can also get an honest shop's customers asked an extra question. Replacing a bank needs a new ceremony, and if the bank that runs the board is down, new matches wait.
- **A restored backup.** Decisions made after it are gone. The circle will notice the shorter log and stop signing it, and starting again with the circle needs people to agree.
- **A bank alone.** Without a circle, nobody else has seen its log. A customer's saved receipt still catches a change.
- **More than one server.** It runs as one process on one disk. A bank with many servers needs a shared database, which we have not built.
- **Pressure on a new customer.** With under 20 past taps we do not judge.
- **Timing attacks on `curve.py`.** Python integers are not constant time. Use FROST and the lookup key only on machines you control. Nobody outside the team has audited this code.
- **A true-sounding mix-up.** `grounded.py` compares facts and words, not grammar. "A paid B" and "B paid A" look the same to it, so a person must read the complaint.
- **Banks that do not answer.** The chase needs banks to return statements and place holds within minutes. That is an agreement, not code.
