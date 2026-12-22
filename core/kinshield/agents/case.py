"""The case agent: from "I was scammed" to a complaint that is ready to send.

It reads the bank's receipts and the victim's own words, notices when they disagree, asks only for what is
missing, checks the payee, starts the chase if the money may still be moving, works out possible
compensation, and writes the complaint. Every sentence cites its evidence and must pass grounded.check.
That includes sentences from an outside writer such as a language model: what it cannot support is thrown
out and listed. The agent never sends anything. A person reads the draft and approves it."""
from __future__ import annotations

import re
from datetime import datetime
from typing import Callable

from .. import claim, grounded
from ..origin import PRESSURE
from ..translog import verify_receipt
from .runtime import Call, Done, Run, Tool, check_trace

MOVING_H = 24  # after this the money has usually been cashed out, so banks are asked in writing instead
ADVICE = {"pay": "KinShield saw nothing wrong", "ask": "KinShield asked to check first", "family": "KinShield said to ask the family first", "stop": "KinShield stopped the payment"}
UTR = re.compile(r"(?<!\d)\d{12}(?!\d)")
rs = lambda p: f"₹{claim_group(p)}"  # noqa: E731


def claim_group(paise: int) -> str:
    """Indian digit grouping: 19000000 paise -> 1,90,000."""
    n, dec = divmod(paise, 100)
    s = str(n)
    head, tail = s[:-3], s[-3:]
    head = re.sub(r"(?<=\d)(?=(\d\d)+$)", ",", head)
    return (head + "," if head else "") + tail + (f".{dec:02d}" if dec else "")


def when(ts: float) -> str:
    t = datetime.fromtimestamp(ts, claim.IST)
    return f"{t.day} {t:%B %Y} at {t:%H:%M}"


class Planner:
    def __init__(self, decisions: list[str], words: str, now: float, can_chase: bool):
        self.todo, self.words, self.now, self.can_chase = list(decisions), words.strip(), now, can_chase
        self.ev: dict[str, dict] = {}
        self.records, self.questions, self.trail, self.disputed = [], [], None, []
        self.asked, self.looked, self.stage = False, set(), "read"
        if self.words:
            self._add("words", "The victim’s own words", self.words)

    def _add(self, i, title, text):
        self.ev[i] = {"title": title, "text": text}

    # ------------------------------------------------------------ what to do next
    def next(self):
        if self.todo:
            return Call("receipt", {"decision": self.todo[0]}, "Get the bank's sealed record of this payment, and check nobody changed it.")
        if self.stage == "read":
            self.stage = "look"
            self._compare()
        for pa in self._payees():
            if pa not in self.looked:
                return Call("lookup", {"pa": pa}, f"See if {pa} has been reported before.")
        if not self.asked:
            hot = bool(PRESSURE.search(self.words.lower()))
            return Call("advise", {"question": "digital arrest police video call" if hot else "money lost to fraud call 1930"}, "The victim describes threats. Find the official advice on that." if hot else "Find the official advice on reporting a loss.")
        if self.records and self.can_chase and self.trail is None:
            age = (self.now - min(r["ts"] for r in self.records)) / 3600
            if age <= MOVING_H:
                return Call("chase", {"paise": self.lost}, f"It was paid {age * 60:.0f} minutes ago, so the money may still be moving. Start the chase now.")
            self.trail = {}
        return Done(f"The draft is ready. {len(self.questions)} thing{'s are' if len(self.questions) != 1 else ' is'} still missing." if self.questions else "The draft is ready and nothing is missing.")

    def see(self, call, out):
        bad = isinstance(out, Exception)
        if call.tool == "receipt":
            d = self.todo.pop(0)
            if bad:
                self.questions.append({"ask": f"The bank's record for {d} could not be checked. Can your bank send it again?", "why": str(out)})
                return
            self.records.append(out)
            why = " ".join(f["why"] for f in out["found"] if f["act"] == out["act"] and out["act"] != "pay")
            self._add(d, "Bank record, checked", f"Payment of {rs(out['pay']['paise'])} to {out['pay']['pa']} on {when(out['ts'])}. {ADVICE[out['act']]}. {why}".strip())
        elif call.tool == "lookup":
            self.looked.add(call.args["pa"])
            if not bad and out:
                self._add("list:" + call.args["pa"], "Scam list", f"{call.args['pa']} was already reported for fraud.")
        elif call.tool == "advise":
            self.asked = True
            if not bad and out and out.get("answer"):
                c = out["sources"][0]
                self._add("advice", c["source"], out["answer"])
        elif call.tool == "chase":
            self.trail = {} if bad or not out else out
            if self.trail:
                n = self.trail["holds"]
                self._add("trail", "Answers from the banks", f"Banks held {rs(self.trail['saved'])} of the money in {n} account{'s' * (n != 1)}.")

    @property
    def lost(self) -> int:
        return sum(r["pay"]["paise"] for r in self.records)

    def _payees(self) -> list[str]:
        said = [k[4:] for k in grounded.facts(self.words)[0] if k.startswith("upi:")]
        return list(dict.fromkeys([r["pay"]["pa"] for r in self.records] + said))[:10]

    def _compare(self):
        """Where the memory of a frightened person and the bank's record differ, ask. Never pick one silently."""
        ask = lambda q, why: self.questions.append({"ask": q, "why": why})  # noqa: E731
        hard = grounded.facts(self.words)[0]
        said = {int(k[4:]) for k in hard if k.startswith("inr:")}
        real = {r["pay"]["paise"] for r in self.records}
        if said and real and not said & (real | {self.lost}):
            ask(f"You wrote {', '.join(rs(x) for x in sorted(said))}, but the bank recorded {', '.join(rs(x) for x in sorted(real))}. Which is right?", "The draft uses the bank's figure.")
            self.disputed = [f"inr:{x}" for x in sorted(said)]
        for pa in {k[4:] for k in hard if k.startswith("upi:")} - {r["pay"]["pa"] for r in self.records}:
            ask(f"You also mention {pa}. Did you send money there too?", "The bank has no record of it here.")
        if not re.search(r"\b(paid|sent|transferred|debited)\b", self.words.lower()):
            ask("Did the money leave your account?", "The bank's record shows the payment was checked, not that it went through.")
        if not UTR.search(self.words):
            ask("What is the 12-digit UTR number? It is in your bank's SMS or your payment app.", "Banks use it to find the payment quickly.")
        if not re.search(r"(?<!\d)(?:91)?[6-9]\d{9}(?!\d)", re.sub(r"(?<=\d)[ -](?=\d)", "", UTR.sub("", self.words))):
            ask("What number did they call or message from?", "It helps the police link cases.")

    # ------------------------------------------------------------ writing
    def lines(self) -> list[dict]:
        out = []
        add = lambda text, *src: out.append({"text": text, "from": list(src)})  # noqa: E731
        paid = re.search(r"\b(paid|sent|transferred)\b", self.words.lower())
        for r in self.records:
            what = f"{rs(r['pay']['paise'])} to {r['pay']['pa']} on {when(r['ts'])}."
            if paid:
                add(f"I {paid[1]} {what}", "words", r["id"])
            else:
                add("Payment of " + what, r["id"])
        for u in UTR.findall(self.words)[:5]:
            if re.search(r"\butr\b", self.words.lower()):
                add(f"UTR {u}.", "words")
        threats = [s.strip() for s in re.split(r"(?<=[.!?।])\s+|\n+", self.words) if PRESSURE.search(s.lower())]
        for s in list(dict.fromkeys(threats))[:12]:  # enough for a complaint; the full statement is attached anyway
            add(s, "words")
        for r in self.records:
            if r["act"] != "pay":
                add(f"{ADVICE[r['act']]}.", r["id"])
                for f in r["found"]:
                    if f["act"] == r["act"]:
                        add(f["why"], r["id"])
        for i in self.ev:
            if i.startswith("list:"):
                add(self.ev[i]["text"], i)
        if self.trail:
            add(self.ev["trail"]["text"], "trail")
        return out


def prepare(engine, decisions: list[str], words: str, *, now: float, knowledge=None, scam=None, chase: Callable[[int], dict] | None = None,
            officer: Callable[[Call], bool] = lambda c: False, writer: Callable[[dict], list[dict]] | None = None) -> dict:
    """`chase(paise)` asks real or practice banks and needs `officer` to agree. `writer(evidence)` may add
    lines [{text, from:[evidence ids]}]; each must pass the same check as ours."""
    key = engine.log.key.public

    def receipt(decision: str) -> dict:
        r = engine.receipt(decision)
        if not verify_receipt(r, key):
            raise ValueError("the record does not match its seal")
        return r["entry"]

    def safe(f):
        def g(**k):
            try:
                return f(**k)
            except Exception as e:  # noqa: BLE001 - one failed source must not lose the whole case; the planner sees the error
                return e
        return g
    tools = [Tool("receipt", safe(receipt), {"decision": str}), Tool("lookup", safe(lambda pa: bool(scam and scam(pa))), {"pa": str}),
             Tool("advise", safe(lambda question: knowledge and knowledge.ask(question)), {"question": str})]
    if chase:
        tools.append(Tool("chase", safe(chase), {"paise": int}, needs_person=True))
    p = Planner(decisions, words, now, bool(chase))
    run = Run.of(*tools, approve=officer, max_calls=60, clock=lambda: int(now))
    run.loop(p)
    extra = [{**x, "by": "writer"} for x in (writer(p.ev) if writer else [])]
    kept, refused = [], []
    for line in p.lines() + extra:
        src = [s for s in line.get("from", []) if s in p.ev and s != "advice"]  # general advice proves nothing about this case
        r = grounded.check(line["text"], [p.ev[s]["text"] for s in src], p.disputed)
        (kept if r["ok"] else refused).append({**line, "from": src} | ({} if r["ok"] else {"missing": r["missing"] or ["any evidence"]}))
    saved = (p.trail or {}).get("saved", 0)
    good = [r["id"] for r in p.records]
    return {"draft": kept, "refused": refused, "questions": p.questions, "disputed": p.disputed, "evidence": p.ev, "lost_paise": p.lost, "held_paise": saved,
            "pack": claim.pack([engine.receipt(d) for d in good], key, reported_at=now, recovered=saved) if good else None,
            "steps": [{k: s[k] for k in ("n", "at", "tool", "args", "why", "status", "hash")} for s in run.steps], "trace_ok": check_trace(run.steps),
            "send": "Read it, correct it, then call 1930 or use cybercrime.gov.in. KinShield does not send it for you."}
