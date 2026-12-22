"""Origin Check on the bank's side: whose idea was this payment?

The same rules as shield/js/origin-core.js. tests/test_origin.py runs both on the same payments,
including thousands of generated ones, and requires identical answers."""
from __future__ import annotations

import re
import sys
import unicodedata

NEW_PAYEE_FREE = 2000
_DEV = {ord(d): str(i) for i, d in enumerate("०१२३४५६७८९")}
_HIDDEN = re.compile("[\u200b-\u200f\u2060\ufeff\u00ad]")


def _ranges(pred) -> str:
    out, start = [], None
    for c in range(sys.maxunicode + 2):
        ok = c <= sys.maxunicode and pred(unicodedata.category(chr(c)))
        if ok and start is None:
            start = c
        elif not ok and start is not None:
            out.append(re.escape(chr(start)) + ("-" + re.escape(chr(c - 1)) if c - 1 > start else ""))
            start = None
    return "".join(out)


_L, _M, _N = (_ranges(lambda k, x=x: k[0] == x) for x in "LMN")
_AT = re.compile(r"\s*[\[(]?\bat\b[\])]?\s*", re.A)
_NOTWORD = re.compile(f"[^{_L}{_M}{_N}]+")
_norm = lambda s: unicodedata.normalize("NFKC", s)  # noqa: E731


def clean(s) -> str:
    return _HIDDEN.sub("", _norm(str(s or ""))).translate(_DEV).lower()


def _at(s: str) -> str:
    return _AT.sub("@", s)


def words(s) -> list[str]:
    return [w for w in _NOTWORD.split(clean(s)) if len(w) > 2 and not re.fullmatch("[0-9]+", w)]


def mentions(text, pa) -> bool:
    """Exactly this UPI ID, not a longer one that merely starts or ends with it."""
    t, p = re.sub(r"\s+", "", _at(clean(text))), clean(pa).strip()
    if not p:
        return False
    edge = lambda c: not c or not re.match("[a-z0-9._-]", c)  # noqa: E731
    i = t.find(p)
    while i >= 0:
        if edge(t[i - 1:i] if i else "") and edge(t[i + len(p):i + len(p) + 1]):
            return True
        i = t.find(p, i + 1)
    return any(x.strip("._-") == p for x in re.split("[^a-z0-9._@-]+", _at(clean(text))))


_UNIT = {_norm(k): v for k, v in {"k": 1e3, "thousand": 1e3, "hazaar": 1e3, "hazar": 1e3, "हज़ार": 1e3, "हजार": 1e3, "lakh": 1e5, "लाख": 1e5}.items()}
_U = _norm("k|thousand|hazaar|hazar|lakh|हज़ार|हजार|लाख")
_AMT = re.compile(rf"(?<![{_L}0-9.])([0-9]+(?:\.[0-9]+)?)\s*({_U})?(?![{_L}{_M}0-9])")
_COMMA = re.compile(r"([0-9]),(?=[0-9])")


def amounts(text) -> list[float]:
    t = _COMMA.sub(r"\1", re.sub(r"[a-z0-9._-]+@[a-z0-9.]+", " ", clean(text)))
    got = (float(m[1]) * _UNIT.get(m[2], 1) for m in _AMT.finditer(_norm(t)))
    return [n for n in got if 1 <= n < 1e7]


_NUM = rf"[0-9]+(?:\.[0-9]+)?\s*(?:{_U})?(?![{_L}{_M}0-9])"
_RS = r"(?:₹|rs\.?|inr)\s*"
_RUP, _TAK = _norm("rs|rupees|rupaye|रुपये"), _norm("tak|तक")
_TIERS = [[re.compile(rf"(?:under|below|within|up ?to|max(?:imum)?|limit(?: of)?|less than|not more than)\s*(?:{_RS})?({_NUM})"),
           re.compile(rf"({_NUM})\s*(?:{_RUP})?\s*(?:{_TAK})")],
          [re.compile(rf"{_RS}({_NUM})"), re.compile(rf"({_NUM})\s*(?:{_RUP})")]]


def _num(x: float) -> str:
    return str(int(x)) if x == int(x) else repr(x)


def own_limit(said) -> float | None:
    t = _COMMA.sub(r"\1", clean(said))
    for tier in _TIERS:
        hit = [a for rx in tier for m in rx.finditer(t) for a in amounts(m[1])]
        if hit:
            return max(hit)
    return max(amounts(said), default=None)


PRESSURE = re.compile(r"police|\bcbi\b|customs|arrest|warrant|court|do not (tell|disconnect)|don'?t tell|kisi ko (mat|na)|secret|safe account|verification account|\bkyc\b|refund|disconnect|blocked? (today|tonight)|kat jayeg|गिरफ्तार|पुलिस|किसी को मत|कट जाएग|सुरक्षित खात", re.I | re.A)


def check(pay: dict, *, by: str = "person", said: str = "", saved=(), sources=(), on_call: bool = False) -> dict:
    strangers = [s for s in sources if s.get("from") != "known"]
    find = lambda lst, f: next((s for s in lst if f(s["text"])), None)  # noqa: E731
    pa, am = pay["pa"], float(pay["am"])
    known = next((s for s in saved if clean(s["pa"]) == clean(pa)), None)
    trace: list[dict] = []

    def add(field, origin, act, why, src=None):
        trace.append({"field": field, "origin": origin, "act": act, "why": why, "src": (src.get("name") or src.get("kind")) if src else None})

    in_stranger = find(strangers, lambda t: mentions(t, pa))
    if known and by == "person":
        add("payee", "owner", "pay", "A payee the owner saved earlier.")
    elif known:
        s = set(words(said))
        if mentions(said, pa) or any(w in s for w in words(known.get("pn", ""))) or any(clean(w) in s for w in known.get("aka", ())):
            add("payee", "owner", "pay", "The owner named this saved payee.")
        else:
            add("payee", "unasked", "ask", "A saved payee, but the owner did not ask to pay them.")
    elif by == "ai" and not mentions(said, pa):
        add("payee", "outsider", "family", "Only the page named this UPI ID. The owner never did." if in_stranger else "The owner never named this UPI ID.", in_stranger)
    elif in_stranger:
        pushed = on_call or bool(PRESSURE.search(clean(in_stranger["text"])))
        add("payee", "echo", "family" if pushed else "ask",
            "A stranger supplied this UPI ID, with pressure or on a live call." if pushed else "A stranger supplied this UPI ID.", in_stranger)
    elif find(sources, lambda t: mentions(t, pa)):
        add("payee", "trusted", "pay", "A saved contact sent this UPI ID.")
    elif by == "ai":
        add("payee", "owner", "pay", "The owner gave this UPI ID.")
    elif on_call:
        add("payee", "new", "family", "A new payee, typed during a call with someone not in contacts.")
    elif am >= NEW_PAYEE_FREE:
        add("payee", "new", "ask", "A new payee and nothing shows where the ID came from.")
    else:
        add("payee", "new", "pay", "A new payee, small amount.")

    if by == "ai":
        top, src = own_limit(said), find(strangers, lambda t: am in amounts(t))
        if top is None:
            add("amount", "unsaid", "ask", "The owner never gave an amount or a limit.", src)
        elif am <= top:
            add("amount", "owner", "pay", f"Within the ₹{_num(top)} the owner said.")
        else:
            add("amount", "outsider", "family", f"Above the ₹{_num(top)} the owner said.", src)
        if pay.get("item"):
            s = set(words(said))
            ok = any(w in s for w in words(pay["item"]))
            add("item", "owner" if ok else "unasked", "pay" if ok else "ask", "The owner asked for this." if ok else "The owner did not ask for this.")
    act = next((a for a in ("family", "ask") if any(t["act"] == a for t in trace)), "pay")
    return {"act": act, "trace": trace}
