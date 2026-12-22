"""The money chase: where is the stolen money now, where will it be next, and what should be held?

1. Trace. Every rupee leaving an account carries the same share of stolen money as the account held
   (the "haircut" rule), so stolen money is never lost or double counted.
2. Forecast with Fick's laws. Flux runs down the concentration gradient: J = k_ij*c_i - k_ji*c_j, and
   dc/dt = -div J. With k_ij = k_ji this is ordinary Fickian diffusion; money moves one way far more
   than back, so each direction gets its own rate, learned from past transfers. Cash-out is a sink.
3. Hold. Choose where to place a few holds, given how long each bank takes to act, to save the most
   expected money. Each path the money can take is either caught or not, so the value of a set of
   holds is a coverage function; greedy choice is therefore at least 63% (1 - 1/e) of the best plan.
4. Hold only the stolen part. A hold is a lien on an amount, not a frozen account, so a shopkeeper who
   was unknowingly paid with stolen money keeps the rest of their balance."""
from __future__ import annotations

import math
from collections import defaultdict
from dataclasses import dataclass

import numpy as np

CASH = "CASH"  # an ATM, a crypto exchange, a merchant abroad: money that arrives here is gone


@dataclass(frozen=True)
class Transfer:
    id: str
    src: str
    dst: str
    paise: int
    ts: float


@dataclass
class Trace:
    tainted: dict[str, float]          # stolen paise now in each account
    balance: dict[str, float]
    total: float
    hops: dict[str, int]
    path: list[dict]                   # every transfer that carried stolen money

    @property
    def gone(self) -> float:
        return self.tainted.get(CASH, 0.0)


def trace(transfers: list[Transfer], stolen: list[str], opening: dict[str, float] | None = None) -> Trace:
    """`stolen` lists the ids of the reported payments. `opening` holds balances before the first transfer."""
    want, bal, bad = set(stolen), defaultdict(float, opening or {}), defaultdict(float)
    hops, path, total = {}, [], 0.0
    for t in sorted(transfers, key=lambda t: (t.ts, t.id)):
        if t.paise <= 0:
            raise ValueError(f"{t.id}: amount must be positive")
        if t.id in want:
            carried, h = float(t.paise), 0
            total += t.paise
            # the reported payment itself is all stolen money, whatever the victim's account held
        else:
            have = max(bal[t.src], t.paise)  # an unknown opening balance counts as clean money
            carried = min(bad[t.src], bad[t.src] * t.paise / have)
            bad[t.src] -= carried
            h = hops.get(t.src, 0)
        bal[t.src] = max(bal[t.src] - t.paise, 0.0)
        bal[t.dst] += t.paise
        if carried > 0:
            bad[t.dst] += carried
            hops[t.dst] = min(hops.get(t.dst, 10**6), h + 1)
            path.append({"id": t.id, "src": t.src, "dst": t.dst, "paise": t.paise, "stolen": round(carried), "ts": t.ts, "hop": h + 1})
    return Trace({k: v for k, v in bad.items() if v > 0.5}, dict(bal), total, hops, path)


class Rates:
    """k_ij: the share of account i's money that moves to j per hour, learned from history."""

    def __init__(self, prior_per_h: float = 0.0):
        self.moved: dict[tuple[str, str], float] = defaultdict(float)
        self.held: dict[str, float] = defaultdict(float)  # paise-hours of balance
        self.prior = prior_per_h

    @classmethod
    def learn(cls, transfers: list[Transfer], opening: dict[str, float] | None = None, until: float | None = None) -> "Rates":
        r, bal, last = cls(), defaultdict(float, opening or {}), {}
        ts = sorted(transfers, key=lambda t: (t.ts, t.id))
        for t in ts:
            for a in (t.src, t.dst):
                r.held[a] += bal[a] * (t.ts - last.get(a, t.ts)) / 3600
                last[a] = t.ts
            r.moved[t.src, t.dst] += t.paise
            bal[t.src] = max(bal[t.src] - t.paise, 0.0)
            bal[t.dst] += t.paise
        end = until or (ts[-1].ts if ts else 0)
        for a, b in bal.items():
            r.held[a] += b * (end - last.get(a, end)) / 3600
        return r

    def k(self, i: str, j: str, cap: float = 60.0) -> float:
        m = self.moved.get((i, j), 0.0)
        return min(m / max(self.held.get(i, 0.0), m / cap), cap) if m else 0.0

    def matrix(self, extra: list[str] = ()) -> tuple[list[str], np.ndarray]:
        names = sorted({a for e in self.moved for a in e} | set(extra) | {CASH})
        at = {n: i for i, n in enumerate(names)}
        K = np.zeros((len(names), len(names)))
        for (i, j) in self.moved:
            if i != CASH and i != j:
                K[at[i], at[j]] = self.k(i, j)
        return names, K


def flux(K: np.ndarray, c: np.ndarray) -> np.ndarray:
    """Fick's first law on a graph: net flow i -> j."""
    f = K * c[:, None]
    return f - f.T


def spread(K: np.ndarray, c: np.ndarray, hours: float, held: set[int] = frozenset()) -> np.ndarray:
    """Fick's second law, solved exactly (uniformisation) rather than in small steps. Held accounts keep what they have."""
    if hours <= 0:
        return c.copy()
    K = K.copy()
    if held:
        K[list(held)] = 0
    out = K.sum(1)
    q = out.max(initial=0)
    if q == 0:
        return c.copy()
    parts = max(1, math.ceil(q * hours / 200))  # keeps exp(-qt) away from underflow
    a = q * hours / parts
    for _ in range(parts):
        term, w = c.copy(), math.exp(-a)
        total, acc, n = w * term, w, 0
        while acc < 1 - 1e-12 and n < 2000:
            n += 1
            term = term + (term @ K - term * out) / q
            w *= a / n
            acc += w
            total = total + w * term
        c = total / acc
    return c


@dataclass
class Hold:
    account: str
    lien_paise: int
    act_within_min: float
    adds_paise: int


@dataclass
class Plan:
    holds: list[Hold]
    saved: float
    saved_if_nothing: float
    total: float
    horizon_h: float
    innocent_paise_left_free: int


class Chase:
    def __init__(self, t: Trace, rates: Rates, delay_h: dict[str, float] | float = 0.5, horizon_h: float = 24.0):
        self.t, self.h = t, horizon_h
        self.names, self.K = rates.matrix(list(t.tainted))
        self.at = {n: i for i, n in enumerate(self.names)}
        self.c0 = np.array([t.tainted.get(n, 0.0) for n in self.names])
        self.delay = {n: (delay_h.get(n, 0.5) if isinstance(delay_h, dict) else delay_h) for n in self.names}

    def at_time(self, hours: float) -> dict[str, float]:
        c = spread(self.K, self.c0, hours)
        return {n: float(v) for n, v in zip(self.names, c) if v > 0.5}

    def caught(self, holds: list[str]) -> tuple[float, np.ndarray]:
        """Expected paise under a hold at the horizon."""
        c, now, active = self.c0, 0.0, set()
        for a in sorted(set(holds), key=lambda a: self.delay[a]):
            step = min(self.delay[a], self.h)
            c, now = spread(self.K, c, step - now, active), step
            active.add(self.at[a])
        c = spread(self.K, c, self.h - now, active)
        return float(sum(c[i] for i in active)), c

    def plan(self, budget: int = 5) -> Plan:
        """Lazy greedy: a hold's benefit only shrinks as others are added, so stale upper bounds prune the search."""
        reach = spread((self.K > 0) * 1.0, (self.c0 > 0) * 1.0, 50.0) > 0
        cand = [n for n, r in zip(self.names, reach) if r and n != CASH]
        gain = {n: self.caught([n])[0] for n in cand}
        chosen: list[str] = []
        value, holds = 0.0, []
        while cand and len(chosen) < budget:
            fresh: set[str] = set()
            while True:
                best = max(cand, key=lambda n: (gain[n], n))
                if best in fresh or not chosen:
                    break
                gain[best] = self.caught([*chosen, best])[0] - value
                fresh.add(best)
            if gain[best] < 100:  # under one rupee
                break
            chosen.append(best); cand.remove(best)
            value += gain[best]
            holds.append((best, gain[best]))
        value, c = self.caught(chosen)
        return Plan([Hold(a, int(math.ceil(c[self.at[a]])), round(self.delay[a] * 60, 1), int(g)) for a, g in holds], value, 0.0,
                    self.t.total, self.h, int(sum(max(self.t.balance.get(a, 0) - self.t.tainted.get(a, 0), 0) for a in chosen)))
