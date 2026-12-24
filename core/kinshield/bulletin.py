"""The scam bulletin: the first few victims of a script protect everyone who hears it next.

A bank that receives a customer's sealed record (record.py) holds the print of the scammer's script, never its words. The banks of a
circle (ring.py) compare prints and publish the ones that several customers met. The bulletin is one short line of text. A phone
checks it with one public key and no internet, so it may arrive by any route: a WhatsApp forward, a poster, a relative.

  who may add a script      3 customers, at 2 banks at least. Each bank signs how many of its own customers met it.
  who may stop one          any bank. A script that looks like its own honest notices is stopped by itself.
  who signs                 `need` banks together (frost.py). No bank holds the key, so none can publish alone, and each signer
                            first builds the same text itself from the signed counts.
  what a phone does with it more care with messages from unsaved numbers, never less. A newer number always replaces an older one.

What it cannot stop: people who lie to their own banks. Three false complaints at two banks could list an honest message until a bank
notices. And a dishonest bank can keep a real script off, since any bank
may stop one. That is why a match only ever adds a question, a bank can stop a script alone, and nothing lasts longer than two weeks."""
from __future__ import annotations

import hashlib
import re
from collections import Counter

import numpy as np

from .codec import b64, canon, unb64
from .link import PLACES, SAME, is_print

KINDS = dict(zip(("authority", "secrecy", "money", "credentials", "remote", "bait", "account", "urgency", "qrtrap", "family", "autopay", "debt", "wording", "link"), "ABCDEFGHIJKLMN"))
MOST, TOP, KEEP_DAYS, LIVE_DAYS, AHEAD = 200, 5, 90, 14, 1000  # scripts in the long one, in the short one, how long a complaint counts, how long a bulletin does, how far numbers may jump
NEED_PEOPLE, NEED_BANKS, SAYS = 3, 2, b"KinShield scam bulletin\n"
AT_LEAST = {"0": 0, "1": 1, "2-4": 2, "5+": 5}
bucket = lambda n: "0" if n < 1 else "1" if n < 2 else "2-4" if n < 5 else "5+"  # noqa: E731


def circle_id(group_key: bytes) -> str:
    return b64(hashlib.sha256(b"circle:" + group_key).digest())[:8]


def table(prints: list[str]) -> np.ndarray:
    return np.frombuffer("".join(prints).encode(), dtype=np.uint8).reshape(-1, PLACES)


def near(p: str, t: np.ndarray) -> np.ndarray:
    """For each print in the table: is it the same script as p?"""
    return ((t == np.frombuffer(p.encode(), dtype=np.uint8)).mean(axis=1) - 1 / 64) / (1 - 1 / 64) >= SAME


def distinct(prints: list[str]) -> list[str]:
    """One print for each script, always the same one whoever does it."""
    out: list[str] = []
    for p in sorted(set(prints)):
        if not out or not near(p, table(out)).any():
            out.append(p)
    return out


def heard_message(bank: str, day: int, prints: list[str], rows: list[list[str]]) -> bytes:
    """What a bank signs: for each print, how many of its customers met it ('no' stops it) and what kind of scam they saw."""
    return canon({"bank": bank, "day": day, "of": hashlib.sha256("".join(prints).encode()).hexdigest(), "rows": rows})


def build(circle: str, no: int, day: int, prints: list[str], rows: dict[str, list[list[str]]]) -> tuple[str, str]:
    """The long and the short text for these counts. Every signer runs this itself. rows: bank -> [[count, kind], ...]"""
    if not (type(no) is int and type(day) is int and 0 < no < 1e9 and 0 < day < 1e6) or not prints or len(prints) > 500 or not all(map(is_print, prints)) or sorted(set(prints)) != prints:
        raise ValueError("not a sorted list of different prints")
    if any(len(r) != len(prints) or any(len(c) != 2 or c[0] not in (*AT_LEAST, "no") or not re.fullmatch("[A-N-]", c[1]) for c in r) for r in rows.values()):
        raise ValueError("counts do not fit the list")
    good = []
    for i, p in enumerate(prints):
        col = [rows[b][i] for b in sorted(rows)]
        if any(c[0] == "no" for c in col):
            continue
        people, banks = sum(AT_LEAST[c[0]] for c in col), sum(c[0] != "0" for c in col)
        if people >= NEED_PEOPLE and banks >= NEED_BANKS:
            kinds = Counter(c[1] for c in col if c[1] != "-")
            good.append((-people, p, min(kinds, key=lambda k: (-kinds[k], k)) if kinds else "-"))
    good.sort()
    # one entry for each script: the print most people met speaks for it
    kept: list = []
    for g in good:
        if not kept or not near(g[1], table([k[1] for k in kept])).any():
            kept.append(g)
        if len(kept) == MOST:
            break

    def text(size: str, l: list) -> str:  # noqa: E741
        return f"kb1.{size}.{circle}.{no}.{day}.{day + LIVE_DAYS}.{''.join(x[2] for x in l) or '0'}.{''.join(x[1] for x in l) or '0'}"
    return text("a", kept), text("t", kept[:TOP])


_SHAPE = re.compile(r"kb1\.([at])\.([\w-]{8})\.([1-9][0-9]{0,8})\.([1-9][0-9]{0,5})\.([1-9][0-9]{0,5})\.([A-N-]{1,200}|0)\.([\w-]{128,25600}|0)(?:\.([\w-]{86}))?", re.ASCII)


def read(text: str) -> dict | None:
    """What a bulletin says. Checks its shape, not its signature."""
    m = _SHAPE.fullmatch(text) if isinstance(text, str) else None
    if not m:
        return None
    kinds, body = "" if m[6] == "0" else m[6], "" if m[7] == "0" else m[7]
    if len(body) != len(kinds) * PLACES or int(m[5]) - int(m[4]) != LIVE_DAYS or (m[1] == "t" and len(kinds) > TOP):
        return None
    return {"size": m[1], "circle": m[2], "no": int(m[3]), "day": int(m[4]), "until": int(m[5]), "scripts": [{"kind": k, "p": body[i * PLACES:(i + 1) * PLACES]} for i, k in enumerate(kinds)], "sig": m[8]}


def genuine(text: str, group_key: bytes) -> bool:
    from cryptography.exceptions import InvalidSignature
    from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PublicKey
    r = read(text)
    if not r or not r["sig"] or r["circle"] != circle_id(group_key):
        return False
    try:
        Ed25519PublicKey.from_public_bytes(group_key).verify(unb64(r["sig"]), SAYS + text.rpartition(".")[0].encode())
        return True
    except (InvalidSignature, ValueError):
        return False
