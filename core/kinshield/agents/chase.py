"""The chase agent: from a 1930 report to holds on the stolen money, while the money is still moving.

It starts knowing one thing: which account received the payment. Banks answer one question at a time and
each answer costs minutes, so what to ask next matters. At every step the agent
  1. traces what it has seen (flow.trace) and forecasts the rest (rates learned from past cases);
  2. asks for a hold wherever stolen money is still likely to be when the bank gets to it;
  3. otherwise looks inside the account through which the most unseen stolen money has probably passed;
  4. re-plans when an answer surprises it, and stops when no action is worth a rupee more.
It proposes holds for the stolen amount only, and a bank officer approves each one."""
from __future__ import annotations

import math
from dataclasses import dataclass, field
from functools import lru_cache

import numpy as np

from ..flow import CASH, Transfer, trace
from .runtime import Call, Done, Run, Tool

ASK_MIN = 2.0  # minutes for a bank to return a statement


# --------------------------------------------------------------------- a synthetic world to practise in
@dataclass
class World:
    """Synthetic mule network. The agent never sees inside it except through tools."""
    seed: int = 0
    layers: int = 4
    amount: int = 9_00_000_00
    report_after: float = 12.0  # minutes
    now: float = 0.0
    transfers: list[Transfer] = field(default_factory=list)
    holds: dict[str, tuple[float, int]] = field(default_factory=dict)
    kept: dict[str, int] = field(default_factory=dict)

    def __post_init__(self):
        r = np.random.default_rng(self.seed)
        self.r, self.queue, self.n = r, [], 0
        self.layer = {"m0": 0}
        self.delay = {}
        self.clean: dict[str, int] = {}
        self._emit("victim", "m0", self.amount, 0.0)
        self.first = self.transfers[0].id
        self._step(self.report_after)

    def _name(self, layer: int) -> str:
        a = f"{'shop' if self.r.random() < .15 else 'm'}{len(self.layer)}"
        self.layer[a] = layer
        self.clean[a] = int(self.r.integers(2_000, 60_000)) * 100 if a[0] == "s" else 0
        return a

    def bank_delay(self, a: str) -> float:
        return self.delay.setdefault(a, float(np.random.default_rng([self.seed, *a.encode()]).uniform(4, 25)))

    def _emit(self, src, dst, paise, t):
        self.n += 1
        self.transfers.append(Transfer(f"t{self.n}", src, dst, paise, t * 60))
        if dst != CASH and dst[0] == "m":  # a mule splits what it gets and moves it on
            left, parts = paise, int(self.r.integers(2, 5))
            for i in range(parts):
                p = left if i == parts - 1 else int(left * self.r.uniform(.2, .6))
                left -= p
                self.queue.append((t + float(self.r.exponential(9 * (1 + self.layer[dst]))) + 1, dst, p))

    def _step(self, until: float):
        while self.queue:
            self.queue.sort()
            if self.queue[0][0] > until:
                break
            t, src, p = self.queue.pop(0)
            h = self.holds.get(src)
            if h and t >= h[0]:
                block = min(p, h[1] - self.kept.get(src, 0))
                self.kept[src] = self.kept.get(src, 0) + max(block, 0)
                p -= max(block, 0)
                if p <= 0:
                    continue
            lay = self.layer[src] + 1
            self._emit(src, CASH if lay >= self.layers or self.r.random() < .12 * lay else self._name(lay), p, t)
        self.now = max(self.now, until)

    # ---- tools
    def statement(self, account: str) -> list[dict]:
        self._step(self.now + ASK_MIN)
        return [{"id": t.id, "src": t.src, "dst": t.dst, "paise": t.paise, "ts": t.ts} for t in self.transfers if account in (t.src, t.dst)]

    def hold(self, account: str, paise: int) -> dict:
        """Asks the bank for a lien. It lands after that bank's own delay and never exceeds `paise`."""
        at = self.now + self.bank_delay(account)
        self.holds[account] = (at, paise)
        return {"account": account, "lands_in_min": round(at - self.now, 1)}

    def finish(self, horizon: float = 24 * 60) -> dict:
        self._step(horizon)
        for a, (at, cap) in self.holds.items():  # stolen money resting in a held account (for example a shop) is kept too
            t = trace(self.transfers, [self.first], {k: float(v) for k, v in self.clean.items()})
            if a[0] == "s":
                self.kept[a] = min(int(t.tainted.get(a, 0)), cap)
        saved = min(sum(self.kept.values()), self.amount)
        over = sum(max(cap - self.kept.get(a, 0), 0) for a, (_, cap) in self.holds.items() if a[0] == "s")
        return {"saved": saved, "share": saved / self.amount, "holds": len(self.holds), "innocent_locked": over}


# --------------------------------------------------------------------- the agent
class Planner:
    """`half_life` is minutes for half the stolen money to leave an account, learned from past cases."""

    def __init__(self, first: dict, clock, bank_delay, half_life: float | None = None, max_holds: int = 40):
        self.clock, self.delay, self.max_holds = clock, bank_delay, max_holds
        self.k = math.log(2) / (half_life or learned_half_life())
        self.known = {first["id"]: Transfer(**first)}
        self.first, self.held, self.looked, self.lands = first["id"], {}, {}, {}
        self.beliefs: list[dict] = []

    def _trace(self):
        return trace(list(self.known.values()), [self.first])

    def _last_in(self, a):
        return max(t.ts for t in self.known.values() if t.dst == a) / 60

    def next(self):
        now, t = self.clock(), self._trace()
        best = None
        for a, c in t.tainted.items():
            if a == CASH or c < 100_00:
                continue
            seen = max(self.looked.get(a, -1e9), self._last_in(a))
            stop = min(now, self.lands.get(a, now))  # nothing leaves once a hold has landed
            here = c * math.exp(-self.k * max(stop - seen, 0))
            if a not in self.held and len(self.held) < self.max_holds:
                gain = here * math.exp(-self.k * self.delay(a))
                best = max(best or (0,), (gain, "hold", a, c, here), key=lambda x: x[0])
            unseen = c - here
            if unseen > 0 and now - self.looked.get(a, -1e9) > 3:
                gain = unseen * .35 * math.exp(-self.k * ASK_MIN)  # we catch part of what we find
                best = max(best or (0,), (gain, "look", a, c, here), key=lambda x: x[0])
        if best is None or best[0] < 500_00:
            return Done("Nothing left that is worth asking a bank for.")
        gain, what, a, c, here = best
        rs = lambda p: f"₹{p / 100:,.0f}"  # noqa: E731
        if what == "hold":
            return Call("hold", {"account": a, "paise": int(c)}, f"About {rs(here)} of stolen money is probably still in {a}. Hold up to {rs(c)}, not the account.")
        return Call("statement", {"account": a}, f"About {rs(c - here)} has probably left {a} already. Find out where it went.")

    def see(self, call, out):
        if isinstance(out, Exception):
            self.looked[call.args.get("account", "")] = self.clock()
        elif call.tool == "hold":
            a = call.args["account"]
            self.held[a] = out  # None means the officer said no: do not ask again
            if out:
                self.lands[a] = self.clock() + out["lands_in_min"]
        else:
            self.looked[call.args["account"]] = self.clock()
            new = [Transfer(**d) for d in out if d["id"] not in self.known]
            self.known.update({t.id: t for t in new})
            self.beliefs.append({"at_min": round(self.clock(), 1), "account": call.args["account"], "found": len(new)})


@lru_cache(1)
def learned_half_life(cases: int = 60) -> float:
    """From closed cases (seeds never used in bench): money that left mule accounts over money-minutes held there."""
    moved = held = 0.0
    for seed in range(cases):
        w = World(seed)
        w._step(24 * 60)
        got = {t.dst: t.ts / 60 for t in w.transfers}
        for t in w.transfers:
            if t.src[0] == "m":
                moved += t.paise
                held += t.paise * (t.ts / 60 - got[t.src])
    return math.log(2) * held / moved


def tools(w: World) -> list[Tool]:
    return [Tool("statement", w.statement, {"account": str}, about="Ask a bank what left an account"),
            Tool("hold", w.hold, {"account": str, "paise": int}, needs_person=True, about="Ask a bank to hold an amount")]


def chase(w: World, approve=lambda c: True, **k) -> tuple[dict, Run, Planner]:
    f = w.transfers[0]
    p = Planner({"id": f.id, "src": f.src, "dst": f.dst, "paise": f.paise, "ts": f.ts}, lambda: w.now, w.bank_delay, **k)
    run = Run.of(*tools(w), approve=approve, clock=lambda: int(w.now * 60))
    run.loop(p)
    return w.finish(), run, p


def by_hand(w: World, wait: bool = True) -> dict:
    """Baselines with the same tools and delays: follow the trail account by account, holding each as it is reached.
    With wait=False it fires each hold and moves on at once, which is the strongest simple rule."""
    todo, seen = ["m0"], set()
    while todo and w.now < 24 * 60 and len(w.holds) < 40:
        a = todo.pop(0)
        if a in seen or a == CASH:
            continue
        seen.add(a)
        got = sum(t["paise"] for t in w.statement(a) if t["dst"] == a)
        w.hold(a, got)
        if wait:
            w._step(w.now + w.bank_delay(a))  # waits for each bank before moving on
        todo += [t["dst"] for t in w.statement(a) if t["src"] == a]
    return w.finish()


def first_only(w: World) -> dict:
    w.hold("m0", w.amount)
    return w.finish()


def bench(n: int = 200, start: int = 1000) -> dict:
    out = {"first account only": [], "one account at a time": [], "same trail, no waiting": [], "chase agent": []}
    for s in range(start, start + n):
        out["first account only"].append(first_only(World(s))["share"])
        out["one account at a time"].append(by_hand(World(s))["share"])
        out["same trail, no waiting"].append(by_hand(World(s), wait=False)["share"])
        out["chase agent"].append(chase(World(s))[0]["share"])
    return {k: {"mean": round(float(np.mean(v)), 3), "low": round(float(np.quantile(v, .1)), 3), "high": round(float(np.quantile(v, .9)), 3)} for k, v in out.items()} | {
        "runs": n, "note": "Synthetic mule networks written by us. It compares strategies; it does not predict real recovery."}
