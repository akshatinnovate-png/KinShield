"""A check on writing: may this sentence be said, given this evidence?

A complaint to the police must not contain anything nobody recorded, whoever wrote it: a template, a
person in a panic or a language model. A sentence passes only if every amount, UPI ID, date, time and
number in it, and every meaningful word, is in the evidence it cites. "Not" is special: it cannot be
borrowed from another sentence, or dropped, so "do not tell anyone" never becomes "tell anyone".

It cannot tell who did what to whom: "A paid B" and "B paid A" use the same words. So a person reads
the draft before it is sent. The browser copy is shield/js/grounded-core.js."""
from __future__ import annotations

import re
import unicodedata

from .origin import _HIDDEN, _L, _M as _MARK, _N

MONTHS = "january february march april may june july august september october november december".split()
_M = "|".join(m[:3] + "(?:" + m[3:] + ")?" if len(m) > 3 else m for m in MONTHS)
SCALE = {"lakh": 10**5, "lac": 10**5, "crore": 10**7, "thousand": 10**3, "k": 10**3}
UPI = re.compile(r"[a-z0-9][a-z0-9._-]*@[a-z][a-z0-9]*", re.A)
DAY = re.compile(rf"\b(\d{{1,2}}) ({_M}),? (\d{{4}})\b", re.A)
TIME = re.compile(r"\b(\d{1,2}):(\d{2})\b", re.A)
MONEY = re.compile(r"(?:(₹|\brs\b\.?|\binr\b|\brupees\b) ?)?(\d[\d,]*(?:\.\d+)?)(?: ?(lakh|lac|crore|thousand|k)s?\b)?( ?rupees\b)?", re.A)
WORD = re.compile(f"[{_L}{_MARK}{_N}]+")  # every script counts: a word we cannot read must still be in the evidence
END = re.compile(r"[.!?।\n]+")
NOT = set("not no never nothing nobody none neither nor without cannot नहीं नही मत न ना बिना".split())
GLUE = set("a an the i me my we our he she his her they their it its is was were are be been to of in on at by for from and or as with that this these those then so s".split())


def _norm(s: str) -> str:
    return re.sub(r"[^\S\n]+", " ", _HIDDEN.sub("", unicodedata.normalize("NFKC", s)).lower().replace("’", "'").replace("cannot", "can not").replace("n't", " not"))


def _stem(w: str) -> str:
    for e in ("ing", "ed", "es", "s"):
        if len(w) > len(e) + 2 and w.endswith(e):
            return w[:-len(e)]
    return w


def facts(text: str) -> tuple[dict[str, str], list[dict[str, str]]]:
    """Hard facts, then the meaningful words of each sentence, all with how they were written."""
    hard: dict[str, str] = {}

    def take(rx, f):
        nonlocal s
        def one(m):
            k = f(m)
            if k is None:
                return m.group(0)
            hard.setdefault(k, m.group(0).strip())
            return " "
        s = rx.sub(one, s)

    def money(m):
        whole, _, part = m[2].replace(",", "").partition(".")
        if not (m[1] or m[3] or m[4]):
            return "num:" + whole + ("." + part if part else "")
        paise = int(whole + (part + "00")[:2]) if len(part) <= 2 else None
        if m[3]:  # 1.9 lakh, worked out in whole numbers
            return f"inr:{int(whole + part) * SCALE[m[3]] * 100 // 10 ** len(part)}"
        return f"inr:{paise}" if paise is not None else "num:" + m[2]
    s = _norm(text)
    take(UPI, lambda m: "upi:" + m[0])
    take(DAY, lambda m: f"day:{m[3]}-{[x[:3] for x in MONTHS].index(m[2][:3]) + 1:02d}-{int(m[1]):02d}")
    take(TIME, lambda m: f"time:{int(m[1])}:{m[2]}")
    take(MONEY, money)
    return hard, [{_stem(w): w for w in WORD.findall(x) if w not in GLUE} for x in END.split(s)]


def check(sentence: str, evidence: list[str], disputed=()) -> dict:
    """`disputed` facts (e.g. "inr:8400000") count as missing even if someone wrote them. {ok, missing}.
    `missing` lists what the evidence does not contain, in the writer's own words."""
    hard, soft = facts(sentence)
    have, yes, nos = set(), set(), []
    for e in evidence:
        h, parts = facts(e)
        have |= set(h)
        for p in parts:
            if NOT & set(p):
                nos.append(set(p))
            else:
                yes |= set(p)
    have -= set(disputed)
    missing = [v for k, v in hard.items() if k not in have]
    for p in soft:
        if NOT & set(p):  # a "not" may only be used where the evidence used it: one sentence must hold it all
            left = min(({k for k in p if k not in n} for n in nos), key=len, default=set(p))
            missing += [v for k, v in p.items() if k in (left and left | NOT)]
        else:             # and a word the evidence only used with "not" cannot be used without it
            missing += [v for k, v in p.items() if k not in yes]
    return {"ok": bool(hard or any(soft)) and not missing, "missing": list(dict.fromkeys(missing))}
