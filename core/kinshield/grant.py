"""Spending grants for AI agents: capabilities that can be narrowed by anyone and widened by no one.

The owner signs a grant naming who may be paid, how much, for what and until when. An agent can hand
a helper agent a smaller slice by adding a block, offline, without asking the owner or the bank.
Every block must hold, so a chain can only shrink. The last holder signs each payment, so a stolen
copy of the grant is useless without its key."""
from __future__ import annotations

import time
from dataclasses import dataclass, field

from .codec import b64, canon, unb64
from .signer import Key, verify

FIELDS = {"payees", "max", "total", "until", "from", "items", "depth"}


class Denied(Exception):
    def __init__(self, code: str, why: str):
        super().__init__(why)
        self.code = code


def _limits(d: dict) -> dict:
    unknown = set(d) - FIELDS
    if unknown:
        raise ValueError(f"unknown limit: {', '.join(sorted(unknown))}")  # never ignore a limit we do not understand
    return d


@dataclass
class Grant:
    """`max` and `total` are in paise. `holder` is the secret key of whoever holds the grant now."""
    blocks: list[dict]
    holder: Key = field(repr=False)

    @classmethod
    def issue(cls, owner: Key, agent_pub: bytes, gid: str, **limits) -> "Grant":
        for need in ("max", "total", "until"):
            if need not in limits:
                raise ValueError(f"a grant needs {need}")
        body = {"v": 1, "gid": gid, "limits": _limits(limits), "next": b64(agent_pub)}
        g = cls.__new__(cls)
        g.blocks, g.holder = [body | {"sig": b64(owner.sign("grant", canon(body)))}], None
        return g

    def held_by(self, key: Key) -> "Grant":
        if b64(key.public) != self.blocks[-1]["next"]:
            raise Denied("G2", "this grant belongs to another agent")
        return Grant(self.blocks, key)

    def narrow(self, helper_pub: bytes, **limits) -> "Grant":
        body = {"prev": self.blocks[-1]["sig"], "limits": _limits(limits), "next": b64(helper_pub)}
        g = Grant.__new__(Grant)
        g.blocks, g.holder = [*self.blocks, body | {"sig": b64(self.holder.sign("grant", canon(body)))}], None
        return g

    def pay(self, pa: str, paise: int, nonce: str, item: str | None = None, now: float | None = None) -> dict:
        body = {"pa": pa.strip().lower(), "paise": int(paise), "nonce": nonce, "ts": int(now or time.time()), "item": item}
        return {"grant": self.blocks, "pay": body, "sig": b64(self.holder.sign("spend", self.blocks[-1]["sig"].encode() + canon(body)))}


class Ledger:
    """What the bank must remember: money already used and nonces already seen. Swap for a database table."""

    def __init__(self):
        self.spent: dict[str, int] = {}
        self.seen: set[tuple[str, str]] = set()
        self.revoked: set[str] = set()


def check(req: dict, owner_pub: bytes, ledger: Ledger, now: float | None = None, spend: bool = True) -> dict:
    """The bank's side. Raises Denied with a code, or records the spend and returns the effective limits."""
    now = time.time() if now is None else now
    try:
        blocks, pay = req["grant"], req["pay"]
        gid, key = blocks[0]["gid"], owner_pub
        for i, b in enumerate(blocks):
            body = {k: v for k, v in b.items() if k != "sig"}
            if i and b["prev"] != blocks[i - 1]["sig"]:
                raise Denied("G1", "the grant was cut and joined")
            if not verify(key, "grant", canon(body), unb64(b["sig"])):
                raise Denied("G1", "the grant was changed" if i else "the owner did not sign this grant")
            _limits(b["limits"])
            key = unb64(b["next"])
        if not verify(key, "spend", blocks[-1]["sig"].encode() + canon(pay), unb64(req["sig"])):
            raise Denied("G2", "whoever sent this does not hold the grant")
        limits = [b["limits"] for b in blocks]
        pa, amt = pay["pa"], pay["paise"]
        if type(amt) is not int or amt <= 0:
            raise Denied("G0", "bad amount")
    except (KeyError, TypeError, ValueError, IndexError, AttributeError) as e:
        raise Denied("G0", f"not a valid grant: {e}") from None
    if gid in ledger.revoked:
        raise Denied("G3", "the owner cancelled this grant")
    if abs(now - pay["ts"]) > 300:
        raise Denied("G4", "this request is stale")
    if (gid, pay["nonce"]) in ledger.seen:
        raise Denied("G5", "this request was already used")
    for i, m in enumerate(limits):
        if m.get("until", now) < now or m.get("from", now) > now:
            raise Denied("G4", "outside the time the owner allowed")
        if "payees" in m and pa not in [p.lower() for p in m["payees"]]:
            raise Denied("G6", f"{pa} is not on the list")
        if amt > m.get("max", amt):
            raise Denied("G7", f"over the limit of ₹{m['max'] / 100:,.0f} for one payment")
        if "items" in m and pay.get("item") not in m["items"]:
            raise Denied("G8", "not something the owner asked for")
        if len(blocks) - 1 - i > m.get("depth", 99):
            raise Denied("G9", "passed on to more helpers than allowed")
    # each block has its own running total, so a helper's slice cannot use up more than it was given
    totals = [(f"{gid}/{i}/{blocks[i]['sig'][:16]}", m["total"]) for i, m in enumerate(limits) if "total" in m]
    for k, cap in totals:
        if ledger.spent.get(k, 0) + amt > cap:
            raise Denied("G7", f"over the total of ₹{cap / 100:,.0f}")
    if spend:
        ledger.seen.add((gid, pay["nonce"]))
        for k, _ in totals:
            ledger.spent[k] = ledger.spent.get(k, 0) + amt
    return {"gid": gid, "depth": len(blocks) - 1, "left": min(cap - ledger.spent.get(k, 0) for k, cap in totals)}
