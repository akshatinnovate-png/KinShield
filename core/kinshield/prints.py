"""The print of a scam script, exactly as shield/js/print-core.js makes it, so that a bank can check its own honest notices
against a scam bulletin (bulletin.py). tests/test_bulletin.py compares the two programs on thousands of messages."""
from __future__ import annotations

import re
import unicodedata

import numpy as np

AB, K = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_", 128
LOOK = dict(zip("аеорсухіѕјԁɡвнкмтαοερνικτυ", "aeopcyxisjdgbhkmtaoepviktu"))
LEET = dict(zip("0134570@$", "oieastoas"))
FILLER = frozenset(("a an the is are was be been am to of in on at for by and or if it its this that you your u ur we our i me my he she they them will shall can has have had do does did not no so as from with please "
                    "pls plz sir madam dear hi hello ko ka ke ki se me mein hai h hain ho par pe aur ya ye yeh wo aap apka apke apki aapka aapke aapki kar karo kare kijiye "
                    "है हैं के की का को में से पर और या यह आप आपका आपके आपकी कर करें").split())
_S = "[^\\t-\\r \u00a0\u1680\u2000-\u200a\u2028\u2029\u202f\u205f\u3000\ufeff]"  # what JavaScript calls \S
_LINK = re.compile(rf"https?://{_S}+|www\.{_S}+|\b[\w-]{{1,64}}\.(?:com|in|net|org|xyz|info|top|co|ly|me|cc|app|link|site|online|club|shop|page)\b(?:/{_S}*)?", re.ASCII)
_ID = re.compile(r"[\w.-]{1,64}@[\w.-]{1,64}", re.ASCII)
_JOIN = re.compile(r"(?<=[a-z])[-.'’_*](?=[a-z])")


def _stem(w: str) -> str:
    if re.search("[^a-z]", w):
        return w
    w = re.sub(r"(.)\1+", r"\1", w)
    return re.sub("(?:ing|ed|es|s)$", "", w, count=1) if len(w) > 5 else re.sub("s$", "", w) if len(w) > 3 else w


def words(text: str) -> list[str]:
    t = text.encode("utf-16-le", "surrogatepass")[:12_000].decode("utf-16-le", "replace")
    t = re.sub("[\u200b-\u200f\u2060\ufeff\u00ad]", "", unicodedata.normalize("NFKC", t).lower())
    t = unicodedata.normalize("NFKD", _ID.sub(" ", _LINK.sub(" ", t)))
    t = _JOIN.sub("", "".join(LOOK.get(c, c) for c in unicodedata.normalize("NFC", re.sub("[\u0300-\u036f]", "", t))))
    t = "".join(c if c in "@$0123456789" or unicodedata.category(c)[0] in "LM" else " " for c in t)
    out = []
    for w in t.split(" "):
        if re.search("[a-z]", w) and re.search(r"[0-9@$]", w):
            n = len(re.sub("[^a-z]", "", w))
            if n > 1 and n * 2 >= len(w.encode("utf-16-le")) // 2:
                w = "".join(LEET.get(c, c) for c in w)
        w = re.sub("[@$]", "", w)
        if len(w) < 2 or w in FILLER or re.search("[0-9]", w):
            continue
        out.append(_stem(w))
    return out


def _mix(h: np.ndarray) -> np.ndarray:
    h = h ^ h >> np.uint32(16)
    h = h * np.uint32(0x85EBCA6B)
    h = h ^ h >> np.uint32(13)
    h = h * np.uint32(0xC2B2AE35)
    return h ^ h >> np.uint32(16)


_SALT = _mix(np.arange(1, K + 1, dtype=np.uint32) * np.uint32(0x9E3779B1))


def make(text: str) -> str | None:
    """128 letters, or None when the message is too short to be anyone's script."""
    w = words(text)
    if len(w) < 6:
        return None
    u = " ".join(w).encode("utf-16-le")
    f = {u[i:i + 10] for i in range(0, len(u) - 9, 2)}
    if len(f) < 24:
        return None
    units, h = np.frombuffer(b"".join(f), dtype="<u2").reshape(-1, 5).astype(np.uint32), np.full(len(f), 0x811C9DC5, np.uint32)
    for i in range(5):
        h = (h ^ units[:, i]) * np.uint32(0x01000193)
    return "".join(AB[x & 63] for x in _mix(_mix(h)[None, :] ^ _SALT[:, None]).min(axis=1))
