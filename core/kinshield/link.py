"""Are these complaints about one gang?

Takes victims' sealed records, already checked by record.verify, and looks for what they share: an account, a phone number, or the script.
The script is compared by its print (shield/js/print-core.js), so whoever runs this reads nobody's messages. Gives the same answer as
shield/js/link-core.js. A shared mark is a lead for an investigator, not proof: a scammer can name an innocent person's account."""
from __future__ import annotations

import re

SAME, PLACES = .32, 128


def is_print(p) -> bool:
    return isinstance(p, str) and re.fullmatch(r"[A-Za-z0-9_-]{128}", p) is not None


def like(a, b) -> float:
    """How much of two scripts is shared, 0 to 1. Two prints agree by luck in one place of 64, which is taken off."""
    if not is_print(a) or not is_print(b):
        return 0
    return max(0, (sum(x == y for x, y in zip(a, b)) / PLACES - 1 / 64) / (1 - 1 / 64))


def _marks(r: dict) -> dict:
    out = {"upi": {v.lower() for v in r["told"]["ids"]}, "account": set(), "phone": set(), "script": [s["p"] for s in r["scripts"]]}
    phones = [c["who"] for c in r["calls"]] + [s["who"] for s in r["scripts"]] + r["told"]["phones"]
    for g in r["got"]:
        phones.append(g["who"])
        if g["f"] == "upi":
            out["upi"].add(g["v"].lower())
        elif g["f"] == "account":
            out["account"].add(g["v"])
        elif g["f"] in ("phone", "wallet"):
            phones.append(g["v"])
    for p in phones:
        d = re.sub(r"[^0-9]", "", p)
        if 10 <= len(d) <= 13:
            out["phone"].add(d[-10:])
    return out


def link(rs: list[dict]) -> dict:
    """rs: checked records. Returns {"groups": [[0, 2], [1]], "links": [{"a", "b", "by": [{"k", "v"}]}]}. For a script, v is how much of it matches, in percent."""
    marks, at, links = [_marks(r) if r["ok"] else None for r in rs], list(range(len(rs))), []

    def top(i):
        while at[i] != i:
            i = at[i]
        return i
    for a in range(len(rs)):
        for b in range(a + 1, len(rs)):
            if not marks[a] or not marks[b]:
                continue
            by = [{"k": k, "v": v} for k in ("upi", "account", "phone") for v in sorted(marks[a][k] & marks[b][k], key=lambda s: s.encode("utf-16-be"))]
            best = max((like(p, q) for p in marks[a]["script"] for q in marks[b]["script"]), default=0)
            if best >= SAME:
                by.append({"k": "script", "v": int(best * 100 + .5)})
            if by:
                links.append({"a": a, "b": b, "by": by})
                x, y = top(a), top(b)
                at[max(x, y)] = min(x, y)
    groups: dict[int, list[int]] = {}
    for i, m in enumerate(marks):
        if m:
            groups.setdefault(top(i), []).append(i)
    return {"groups": list(groups.values()), "links": links}
