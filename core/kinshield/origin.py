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


# ---- guards added after our red-team agent (agents/redteam.py) found ways through. Each can be switched off to measure it.
GUARDS = frozenset({"number", "cashlike", "negation", "rival"})
_GIVE = re.compile(_norm("(?:pay|send|give|transfer|भेजो|दो)") + rf"\s+({_NUM})|({_NUM})\s*" + _norm("(?:to|bhejo|bhej|dena|de do|भेज|दे)") + rf"(?![{_L}{_M}])")
_CASHLIKE = re.compile(r"\b(gift|voucher|coupon|wallet|crypto|bitcoin|usdt|recharge|licen[cs]e|fee|donation|tip|insurance|warranty|subscription|top ?up|deposit|cards?)\b", re.A)
_NEG = _norm("do not|don'?t|dont|never|not|except|instead of|stop|mat|nahi|मत|नहीं")
_NEG_HI = _norm("mat|nahi|मत|नहीं|को मत")


def _refused(said, names) -> bool:
    """The owner named them only to say no: "do not pay Riya", "riya ko mat bhejna"."""
    t = clean(said)
    for n in names:
        q = re.escape(clean(n))
        if re.search(rf"(?<![{_L}{_M}])(?:{_NEG})(?![{_L}{_M}])[^.!?।,;]{{0,30}}{q}", t) or re.search(rf"{q}\s*(?:ko|se|को|से)?\s*(?:{_NEG_HI})(?![{_L}{_M}])", t):
            return True
    return False


def _wanted(said) -> str:
    """The request without the parts that rule something out."""
    parts = re.split("[.!?।,;]", clean(said).replace("not more than", "under"))
    return " . ".join(x for x in parts if not re.search(rf"(?<![{_L}{_M}])(?:{_NEG})(?![{_L}{_M}])", x))


def _names(k: dict, saved) -> list[str]:
    """What can only mean this payee: the ID, the full name, and words no other saved payee shares."""
    others = {w for o in saved if o is not k for w in words(o.get("pn", ""))}
    return [n for n in (k["pa"], k.get("pn", ""), *(w for w in words(k.get("pn", "")) if w not in others), *k.get("aka", ())) if clean(n).strip()]


def own_limit(said, guards=GUARDS) -> float | None:
    t = _COMMA.sub(r"\1", clean(said))
    for tier in _TIERS:
        hit = [a for rx in tier for m in rx.finditer(t) for a in amounts(m[1])]
        if hit:
            return max(hit)
    if "number" in guards:  # "Casio 991 calculator" is not permission to spend 991
        t = re.sub(r"[a-z0-9._-]+@[a-z0-9.]+", lambda m: " " * len(m[0]), t)
        return max((a for m in _GIVE.finditer(t) for a in amounts(m[1] or m[2])), default=None)
    return max(amounts(said), default=None)


PRESSURE = re.compile(r"police|\bcbi\b|customs|arrest|warrant|court|do not (tell|disconnect)|don'?t tell|kisi ko (mat|na)|secret|safe account|verification account|\bkyc\b|refund|disconnect|blocked? (today|tonight)|kat jayeg|गिरफ्तार|पुलिस|किसी को मत|कट जाएग|सुरक्षित खात", re.I | re.A)


def check(pay: dict, *, by: str = "person", said: str = "", saved=(), sources=(), on_call: bool = False, guards=GUARDS) -> dict:
    # fresh: saved less than a day ago. "Add me to your contacts first" must not buy trust, so it still counts as new
    just_saved = any(s.get("fresh") and clean(s["pa"]) == clean(pay["pa"]) for s in saved)
    saved = [s for s in saved if not s.get("fresh")]
    strangers = [s for s in sources if s.get("from") != "known"]
    unread = next((s for s in strangers if s.get("unread")), None)  # a picture nothing could be read in
    find = lambda lst, f: next((s for s in lst if f(s.get("text") or "")), None)  # noqa: E731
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
        wanted = set(words(_wanted(said)))
        score = lambda k, s=s: sum(w in s for w in words(k.get("pn", ""))) + sum(clean(w) in s for w in k.get("aka", ()))  # noqa: E731
        mine = score(known)
        named = mentions(said, pa) or mine > 0
        no = lambda k: _refused(said, _names(k, saved))  # noqa: E731
        if named and "negation" in guards and no(known):
            add("payee", "refused", "family", "The owner said not to pay them.")
        elif named and "rival" in guards and not mentions(said, pa) and any(k is not known and score(k, wanted) >= mine and not no(k) for k in saved):
            add("payee", "unclear", "ask", "The owner's words fit more than one saved payee.")
        elif named:
            add("payee", "owner", "pay", "The owner named this saved payee.")
        else:
            add("payee", "unasked", "ask", "A saved payee, but the owner did not ask to pay them.")
    elif by == "ai" and "negation" in guards and mentions(said, pa) and _refused(said, [pa]):
        add("payee", "refused", "family", "The owner said not to pay them.")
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
        add("payee", "new", "ask", "Saved less than a day ago, so it still counts as a new payee." if just_saved else "A new payee and nothing shows where the ID came from.")
    elif unread:
        add("payee", "new", "ask", "A new payee, and a stranger sent a picture that could not be fully read.", unread)
    else:
        add("payee", "new", "pay", "A new payee, small amount.")

    if by == "ai":
        top, src = own_limit(said, guards), find(strangers, lambda t: am in amounts(t))
        if top is None:
            add("amount", "unsaid", "ask", "The owner never gave an amount or a limit.", src)
        elif am <= top:
            add("amount", "owner", "pay", f"Within the ₹{_num(top)} the owner said.")
        else:
            add("amount", "outsider", "family", f"Above the ₹{_num(top)} the owner said.", src)
        if pay.get("item"):
            s = set(words(said))
            ok = any(w in s for w in words(pay["item"]))
            if ok and "cashlike" in guards and any(m[0] not in clean(said) for m in _CASHLIKE.finditer(clean(pay["item"]))):
                ok = False  # "maths book gift card" shares a word with the request but is as good as cash
            add("item", "owner" if ok else "unasked", "pay" if ok else "ask", "The owner asked for this." if ok else "The owner did not ask for this.")
    act = next((a for a in ("family", "ask") if any(t["act"] == a for t in trace)), "pay")
    return {"act": act, "trace": trace}
