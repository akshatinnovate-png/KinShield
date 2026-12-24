"""Check a victim's sealed record, the file KinShield's phone app makes when someone has been cheated.

The bank needs nothing from us and no internet. verify() gives exactly the same answer as shield/js/record-core.js;
tests/test_record.py runs both on the same files, genuine and altered.

What a good file shows: these lines were noted by the phone that holds this key, nobody changed them since the relative's
phone signed for them, and the relative really answered that question at that time. What it cannot show: that the owner tells
the truth, or whose keys these are. Ring the relative on a number you already have and compare the key."""
from __future__ import annotations

import hashlib
import json

from cryptography.exceptions import InvalidSignature
from cryptography.hazmat.primitives import hashes
from cryptography.hazmat.primitives.asymmetric import ec
from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PublicKey
from cryptography.hazmat.primitives.asymmetric.utils import encode_dss_signature

from .codec import b64, unb64
from .link import is_print

MIN, DAY, LINES = 60_000, 86_400_000, 400
_TYPES = ("req", "chg", "dec", "wit", "rec")


def _sha(s: str) -> str:
    return b64(hashlib.sha256(s.encode()).digest())


def _int(v) -> bool:
    return isinstance(v, int) and not isinstance(v, bool) and abs(v) <= 2**53 - 1


def _str(v, n: int = 200) -> bool:
    return isinstance(v, str) and len(v.encode("utf-16-le")) // 2 <= n  # a phone counts UTF-16 units


def _load(s: str):
    def bad(_):
        raise ValueError
    x = json.loads(s, parse_constant=bad, parse_float=lambda t: int(float(t)) if float(t).is_integer() and abs(float(t)) <= 2**53 - 1 else float(t))
    json.dumps(x, ensure_ascii=False).encode()  # no half characters
    return x


def _signed(alg, pub, msg: str, sig: str) -> bool:
    try:
        k, s = unb64(pub), unb64(sig)
        if alg == "Ed25519":
            Ed25519PublicKey.from_public_bytes(k).verify(s, msg.encode())
        elif alg == "P256" and len(s) == 64 and len(k) == 65:
            ec.EllipticCurvePublicKey.from_encoded_point(ec.SECP256R1(), k).verify(encode_dss_signature(int.from_bytes(s[:32], "big"), int.from_bytes(s[32:], "big")), msg.encode(), ec.ECDSA(hashes.SHA256()))
        else:
            return False
        return True
    except (InvalidSignature, ValueError, TypeError):
        return False


def _token(t, kind: str):
    """One of the app's signed links: type.payload.signature. Returns (body, what was signed, signature) or None."""
    try:
        if not _str(t, 6000):
            return None
        k, p, s = t.split(".")
        if k != kind or k not in _TYPES or not p or not s:
            return None
        body = _load(unb64(p).decode())
        unb64(s)
        return (body, f"{k}.{p}", s) if isinstance(body, dict) and body.get("t") == k and _int(body.get("v")) and body["v"] == 1 else None
    except (ValueError, UnicodeError, RecursionError):
        return None


_SHAPE = {
    "open": lambda e: _str(e.get("n")),
    "call": lambda e: _str(e.get("c")) and _str(e.get("who")) and _str(e.get("app")) and isinstance(e.get("video"), bool) and "to" in e and (e["to"] is None or (_int(e["to"]) and e["to"] >= e["at"])),
    "msg": lambda e: _str(e.get("who")) and _str(e.get("app")) and e.get("lvl") in ("danger", "careful") and _str(e.get("why")),
    "remote": lambda e: _str(e.get("app")), "guard": lambda e: e.get("act") in ("stop", "ask") and _str(e.get("app")), "said": lambda e: _str(e.get("a")),
    "asked": lambda e: _str(e.get("who")) and _str(e.get("req"), 6000), "answer": lambda e: _str(e.get("who")) and _str(e.get("dec"), 6000) and _str(e.get("alg")) and _str(e.get("pub")),
    "told": lambda e: _str(e.get("t"), 2000), "script": lambda e: _str(e.get("who")) and is_print(e.get("p")), "got": lambda e: _str(e.get("who")) and _str(e.get("f")) and _str(e.get("v")),
    "decoy": lambda e: _str(e.get("who")) and _str(e.get("app")) and _int(e.get("from")) and 0 <= e["from"] <= e["at"] and _int(e.get("n")) and e["n"] > 0, "fact": lambda e: _str(e.get("f")), "done": lambda e: _str(e.get("s")), "undo": lambda e: _str(e.get("s")), "warned": lambda e: True,
}


def _fp(pub: str) -> str:
    return _sha(pub)[:8].upper().replace("-", "X").replace("_", "X")


def verify(f, paid_at: int | None = None, known: str | None = None) -> dict:
    """paid_at: the bank's own time for the payment, in milliseconds. It wins over what the owner remembers.
    known: a fingerprint someone already holds, such as the one in the complaint. It comes back as how many lines it vouches for (0: not from this record)."""
    no = lambda why, line=None: {"ok": False, "why": why, "line": line}  # noqa: E731
    if (not isinstance(f, dict) or f.get("kinshield") != "record" or not _int(f.get("v")) or f["v"] != 1 or not isinstance(f.get("lines"), list) or not 0 < len(f["lines"]) <= LINES
            or not all(_str(f.get(k)) for k in ("name", "alg", "pub")) or not isinstance(f.get("wits"), list) or len(f["wits"]) > 20):
        return no("format")
    L, heads, h = [], [], ""
    for i, s in enumerate(f["lines"]):
        try:
            e = _load(s) if _str(s, 12000) else None
            good = isinstance(e, dict) and isinstance(e.get("k"), str) and e["k"] in _SHAPE and _int(e.get("at")) and e["at"] >= 0 and _SHAPE[e["k"]](e) and (e["k"] == "open") == (i == 0)
        except (ValueError, TypeError, RecursionError):
            good = False
        if not good:
            return no("line", i + 1)
        h = _sha(h + "\n" + s)
        heads.append(h)
        L.append(e)
    seal = _token(f.get("seal"), "rec")
    if not seal or not _int(seal[0].get("at")) or not _signed(f["alg"], f["pub"], seal[1], seal[2]):
        return no("seal")
    sealed = seal[0]["at"]
    if seal[0].get("n") != len(L) or seal[0].get("h") != h:
        return no("changed")
    wits, answers, doubts, signs, calls = [], [], [], [], []
    doubt = lambda k, v: doubts.append({"k": k, "v": v})  # noqa: E731
    for w in f["wits"]:
        named = isinstance(w, dict) and _str(w.get("name"))
        e = _token(w.get("token"), "wit") if named and _str(w.get("alg")) and _str(w.get("pub")) else None
        i = heads.index(e[0]["h"]) if e and e[0].get("h") in heads else -1
        if not e or i < 0 or not _int(e[0].get("at")) or not _signed(w["alg"], w["pub"], e[1], e[2]):
            doubt("witness", w["name"] if named else "")
        elif w["pub"] == f["pub"]:
            doubt("self", w["name"])
        else:
            wits.append({"name": w["name"], "key": _fp(w["pub"]), "at": e[0]["at"], "lines": i + 1})
    asked = {}
    for e in L:
        if e["k"] == "asked":
            q = _token(e["req"], "req") or _token(e["req"], "chg")
            if q and _signed(f["alg"], f["pub"], q[1], q[2]):
                asked[_sha(q[1])] = q[0]
            else:
                doubt("question", e["who"])
    for n, e in enumerate(L):
        if e["k"] != "answer":
            continue
        a = _token(e["dec"], "dec")
        q = asked.get(a[0].get("h")) if a and isinstance(a[0].get("h"), str) else None
        if q is None or not _int(a[0].get("at")) or not isinstance(a[0].get("ok"), bool) or e["pub"] == f["pub"] or not _signed(e["alg"], e["pub"], a[1], a[2]):
            doubt("answer", e["who"])
            continue
        v = q.get("val") if isinstance(q.get("val"), dict) else {}
        am, text = q.get("am"), lambda x: x if _str(x) else ""  # noqa: E731
        about = {"pa": text(q.get("pa")), "paise": int(am * 100 + .5) if isinstance(am, (int, float)) and not isinstance(am, bool) and 0 <= am < 1e12 else 0} if q["t"] == "req" else {"app": text(v.get("app")), "who": text(v.get("who"))}
        answers.append({"line": n + 1, "who": e["who"], "key": _fp(e["pub"]), "yes": a[0]["ok"], "at": a[0]["at"], "about": about})
    last = {}
    for i, e in enumerate(L):
        if e["k"] == "call":
            last[e["c"]] = {**e, "i": i}
    each, seen = sorted(last.values(), key=lambda e: (e["at"], e["i"])), max([0, *(w["lines"] for w in wits)])
    calls = [{"who": e["who"], "app": e["app"], "video": e["video"], "from": e["at"], "to": e["to"], "warned": _int(e.get("warned")) and e["warned"] == 1} for e in each]
    facts = {}
    for e in L:
        if e["k"] == "fact":
            if e.get("v") is None:
                facts.pop(e["f"], None)
            else:
                facts[e["f"]] = e
    said = facts.get("at")
    paid = {"at": paid_at, "by": "bank"} if _int(paid_at) else {"at": said["v"], "by": "about" if said.get("near") is True else "owner"} if said and _int(said["v"]) else None
    p, during = paid and paid["at"], None

    def sign(k, v, i, first=False):
        s = next((s for s in signs if s["k"] == k and s["v"] == v), None)
        if s:
            s["seen"] = s["seen"] or i < seen
        else:
            signs.insert(0 if first else len(signs), {"k": k, "v": v, "seen": i < seen})
    before = lambda t: p is None or t <= p  # noqa: E731
    for c, e in zip(calls, each):
        end = sealed if c["to"] is None else c["to"]
        if p is not None and c["from"] <= p <= end and not during:
            during = {"who": c["who"], "app": c["app"], "video": c["video"], "minute": (p - c["from"]) // MIN, "of": (end - c["from"]) // MIN}
        if before(c["from"]) and (end if p is None else min(p, end)) - c["from"] >= (10 if c["video"] else 20) * MIN:
            sign("call", c["who"], e["i"])
        if c["warned"] and before(c["from"]):
            sign("known", c["who"], e["i"])
        if during and not any(s["k"] == "during" for s in signs):
            sign("during", c["who"], e["i"], True)
    for i, e in enumerate(L):
        if before(e["at"]):
            if e["k"] == "msg" and e["lvl"] == "danger":
                sign("msg", e["why"], i)
            if e["k"] == "remote":
                sign("remote", e["app"], i)
            if e["k"] == "guard" and e["act"] == "stop":
                sign("stopped", e["app"], i)
    for a in answers:
        if not a["yes"] and before(a["at"]):
            sign("refused", a["who"], a["line"] - 1)
    got, decoy = [], []  # what a scammer gave the Decoy, and how long it kept them
    for i, e in enumerate(L):
        if e["k"] == "got" and not any(g["f"] == e["f"] and g["v"] == e["v"] for g in got):
            got.append({"f": e["f"], "v": e["v"], "who": e["who"], "at": e["at"], "seen": i < seen})
        if e["k"] == "decoy":
            x = {"who": e["who"], "app": e["app"], "from": e["from"], "minutes": (e["at"] - e["from"]) // MIN, "answers": e["n"]}
            d = next((d for d in decoy if d["who"] == x["who"] and d["from"] == x["from"]), None)
            decoy.append(x) if d is None else d.update(x)
    scripts = []
    for i, e in enumerate(L):
        if e["k"] == "script" and not any(s["p"] == e["p"] for s in scripts):
            scripts.append({"who": e["who"], "p": e["p"], "w": e["w"] if _str(e.get("w")) else "", "at": e["at"], "seen": i < seen})
    told = {k: [v for v in facts[k]["v"] if _str(v)][:20] if k in facts and isinstance(facts[k]["v"], list) else [] for k in ("ids", "phones")}
    kinds = {s["k"] for s in signs}
    if not wits:
        doubt("nowitness", "")
    elif seen < len(L):
        doubt("later", len(L) - seen)
    if L[0]["at"] > sealed + 10 * MIN or any(w["at"] + 10 * MIN < L[0]["at"] for w in wits):
        doubt("clock", "")
    if p is not None and L[0]["at"] - p > 2 * DAY:
        doubt("late", (L[0]["at"] - p) // DAY)
    return {"ok": True, "why": "", "line": None, "name": f["name"], "lines": len(L), "sealed": sealed, "key": _fp(f["pub"]), "fingerprint": h, "witnesses": wits, "answers": answers,
            "doubts": doubts, "calls": calls, "signs": signs, "got": got, "decoy": decoy, "scripts": scripts, "told": told, "paid": paid, "during": during, "strength": "strong" if "remote" in kinds or len(kinds) >= 2 else "some" if kinds else "none",
            "known": (heads.index(known.strip()) + 1 if known.strip() in heads else 0) if _str(known) and known else None}
