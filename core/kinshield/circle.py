"""The circle: banks find a mule account together, without telling each other whom their customers pay.

One victim at each of three banks looks like nothing at any of them. To compare, every bank turns a
suspicious UPI ID into a code and posts only the code. Equal IDs give equal codes, so the board can count.
A plain hash would be useless here, because UPI IDs are easy to guess and anyone could hash them all. So the
code needs a secret key that no bank has: it is split by the dealer-free ceremony in frost.py, and making one
code takes the help of `t` banks (a threshold version of the RFC 9497 function in oprf.py).
  * A helper sees a blinded point, never the ID, and proves it used its real share. A cheat is named.
  * Each helper answers a limited number of requests per bank per week, which stops mass guessing.
  * Codes change every week, so nobody can follow an account over time.
  * The board tells a bank only about codes that bank itself posted.
What still leaks: a bank that posts a guess learns whether others posted it too. Posts are signed and
counted, so that costs its allowance and leaves its name."""
from __future__ import annotations

from collections import Counter, defaultdict
from dataclasses import dataclass, field

import numpy as np

from . import oprf
from .codec import b64, canon
from .curve import L, ZERO, decode, r_decode, r_encode
from .frost import dkg_finish, dkg_shares, dkg_start, lagrange
from .signer import Key, verify


class CircleError(ValueError):
    def __init__(self, why: str, culprit: str | None = None):
        super().__init__(why)
        self.culprit = culprit


@dataclass
class Bank:
    name: str
    id: int
    share: object = field(repr=False)  # frost.KeyShare
    t: int
    limit: int = 500
    key: Key = field(default_factory=Key.generate, repr=False)
    served: Counter = field(default_factory=Counter)
    saw: list[bytes] = field(default_factory=list, repr=False)  # for the demo and tests: all a helper ever receives

    def help(self, asker: str, week: str, blinded: bytes) -> oprf.Evaluation:
        if self.served[asker, week] >= self.limit:
            raise CircleError(f"{asker} has used its {self.limit} requests for this week", asker)
        self.served[asker, week] += 1
        self.saw.append(blinded)
        return oprf.evaluate(self.share.secret, [blinded])

    def code(self, pa: str, week: str, helpers: list["Bank"]) -> bytes:
        """`helpers` may include this bank. Each needs only (asker, week, blinded) over the network."""
        if len(helpers) < self.t:
            raise CircleError(f"needs {self.t} banks")
        helpers = helpers[:self.t]
        x = b"week:" + week.encode() + b"|" + oprf.canon(pa)
        r, b = oprf.blind(x)
        ids, z = [h.id for h in helpers], ZERO
        for h in helpers:
            ev = h.help(self.name, week, b)
            pub = r_encode(decode(self.share.public_shares[h.id]))
            if len(ev.elements) != 1 or not oprf.verify([b], ev.elements, pub, ev.proof):
                raise CircleError(f"{h.name} gave a wrong answer", h.name)
            z = z + (lagrange(ids, h.id) % L) * r_decode(ev.elements[0])
        return oprf.finalize(x, r, r_encode(z))[:32]

    def post(self, pa: str, people: int, week: str, helpers: list["Bank"]) -> dict:
        """`people` is how many different customers a stranger tried to send there."""
        body = {"bank": self.name, "week": week, "code": b64(self.code(pa, week, helpers)), "people": "1" if people < 2 else "2-4" if people < 5 else "5+"}
        return body | {"sig": b64(self.key.sign("circle", canon(body)))}


def found(names: list[str], t: int, limit: int = 500) -> list[Bank]:
    """The key ceremony. In real use each step runs at its own bank and shares travel sealed (seal.py)."""
    n, ctx = len(names), b"kinshield-circle"
    st = {i: dkg_start(i, t, n, ctx) for i in range(1, n + 1)}
    sent = {i: dkg_shares(c, n) for i, (c, _) in st.items()}
    r1 = [m for _, m in st.values()]
    return [Bank(nm, i, dkg_finish(i, t, n, ctx, r1, {j: sent[j][i] for j in st}), t, limit) for i, nm in enumerate(names, 1)]


class Board:
    """Can be run by anyone: it holds codes, not IDs, and cannot forge a post."""

    def __init__(self, keys: dict[str, bytes], need_banks: int = 2, need_people: int = 3, limit: int = 500):
        self.keys, self.need_banks, self.need_people, self.limit = keys, need_banks, need_people, limit
        self.posts: dict[str, dict[tuple[str, str], str]] = defaultdict(dict)  # week -> (code, bank) -> people
        self.count: Counter = Counter()

    def post(self, p: dict) -> dict:
        from .codec import unb64
        body = {k: p.get(k) for k in ("bank", "week", "code", "people")}
        if p.get("bank") not in self.keys or body["people"] not in ("1", "2-4", "5+") or not verify(self.keys[p["bank"]], "circle", canon(body), unb64(p["sig"])):
            raise CircleError("not signed by a member bank")
        w, at = self.posts[p["week"]], (p["code"], p["bank"])
        if at not in w:
            if self.count[p["bank"], p["week"]] >= self.limit:
                raise CircleError("weekly limit reached", p["bank"])
            self.count[p["bank"], p["week"]] += 1
        w[at] = p["people"]
        return self.seen(p["bank"], p["week"], p["code"])

    def seen(self, bank: str, week: str, code: str) -> dict:
        w = self.posts[week]
        if (code, bank) not in w:
            raise CircleError("a bank can ask only about codes it posted", bank)
        rows = [v for (c, _), v in w.items() if c == code]
        people = sum({"1": 1, "2-4": 2, "5+": 5}[v] for v in rows)
        return {"banks": len(rows), "people_at_least": people, "mule": len(rows) >= self.need_banks and people >= self.need_people}


def compare(trials: int = 2000, banks: int = 8, seed: int = 7) -> dict:
    """Synthetic. How many people are hit before the third report is seen, if banks work alone or together.
    Honest shops also get a few mistaken reports, and the same rule judges them."""
    r = np.random.default_rng(seed)
    size = r.dirichlet(np.ones(banks) * 2, trials)
    alone, shops_alone, shops_together = [], 0, 0
    for s in size:
        seen, n = np.zeros(banks), 0
        while seen.max() < 3:
            seen[r.choice(banks, p=s)] += 1; n += 1
        alone.append(n)
        errs = np.bincount(r.choice(banks, size=r.poisson(.3), p=s), minlength=banks)
        shops_alone += errs.max() >= 3
        shops_together += errs.sum() >= 3  # a bank that sees three itself still acts, so both rules count
    return {"banks": banks, "victims_before_noticed_alone": float(np.mean(alone)), "victims_before_noticed_together": 3.0,
            "honest_flagged_alone": float(shops_alone / trials), "honest_flagged_together": float(shops_together / trials)}
