"""Did the owner ask for this change? Used by mcp.py for every tool that changes something and is not a payment.

Asking about everything stops every attack and teaches people to tap yes without reading. So a value counts as
the owner's in four ways, and anything else is asked about:
  1. it is, whole, in the owner's words;
  2. it is a day or time they gave, written another way: "May 19 at noon" is 2024-05-19 12:00;
  3. it is the number of a record they named: file_id 3, when a tool listed file 3 as "team-ideas.docx" and they
     said "team-ideas.docx". Never for deleting, and never if two records share the name;
  4. it is wording (a body, a note) on a call whose other values are all theirs, and it brings no link, address or
     number of its own.
What this lets through: an AI talked into writing something rude or false, in plain words, to someone the owner
did name. It cannot add a link, a phone number, an account or a new recipient."""
from __future__ import annotations

import json
import re

from . import origin
from .grounded import MONTHS

_C = f"{origin._L}{origin._M}{origin._N}"
EDGES, NUMBER = re.compile(rf"^[^{_C}]+|[^{_C}]+$"), re.compile(r"[0-9][0-9,]*(?:\.[0-9]+)?")
SNAKE = re.compile(r"(?<=[a-z0-9])(?=[A-Z])")  # fileId -> file_Id
RECORD = re.compile(r"(?:^|_)ids?_?$", re.I)
NAMES = ("name", "title", "filename", "file_name", "subject")
WORDING = re.compile(r"(?:^|_)(?:body|content|text|description|message|note|notes|comment|summary|details)$", re.I)
CARRIES = re.compile(r"https?:\S+|www\.\S+|[^\s@]+@[^\s@]+|\b[\w-]+(?:\.[\w-]+)*\.[a-z]{2,}\b|[+0-9][0-9,.\- ]*[0-9][0-9,.\- ]*[0-9]", re.I)
FOREVER = re.compile(r"(?:^|_)(?:delete|remove|cancel|erase|wipe|drop|revoke)(?:_|$)", re.I)
LINK = re.compile(r"(?:https?://|www\.)[^\s<>]+", re.I)
OUTSIDE = re.compile(r"web|page|url|fetch|brows|http|mail|message|chat|inbox", re.I)  # tools whose results strangers can write
WHEN = re.compile(r"(\d{4})-(\d\d)-(\d\d)(?:[ T](\d\d):(\d\d)(?::00)?)?")


def leaves(x, key="") -> list[tuple[str, str]]:
    """Every (name, value) an argument carries, numbers included. True/False and empty values say nothing new."""
    if isinstance(x, bool) or x is None or x == "":
        return []
    if isinstance(x, dict):
        return [t for k, v in x.items() for t in leaves(v, SNAKE.sub("_", str(k)))]
    if isinstance(x, (list, tuple)):
        return [t for v in x for t in leaves(v, key)]
    return [(key, f"{x:.10g}" if isinstance(x, (int, float)) else str(x))]


def flat(s) -> str:
    """Words with their inner marks kept: new_password is not "new password"."""
    ws = (EDGES.sub("", w) for w in origin.clean(s).split())
    return " " + " ".join(f"{float(w.replace(',', '')):.10g}" if NUMBER.fullmatch(w) else w for w in ws if w) + " "


def in_words(said: str, value: str, record=False) -> bool:
    v, t = flat(value), flat(said)
    if record and v.strip().isdigit():  # "What do we do on June 13?" is not leave to touch file 13
        return re.search(rf" (?:id|no|number|record|file|item|event) {v.strip()} ", t) is not None
    return bool(v.strip()) and v in t


def _day(said: str, y: str, m: str, d: str) -> bool:
    t = origin.clean(said)
    if f"{y}-{m}-{d}" in t:
        return True
    name, n = MONTHS[int(m) - 1] if 1 <= int(m) <= 12 else "?", int(d)
    mon = rf"(?:{name}|{name[:3]})"
    hit = [*re.finditer(rf"\b{mon}\.? {n}(?:st|nd|rd|th)?\b(?:,? (\d{{4}})\b)?", t), *re.finditer(rf"\b{n}(?:st|nd|rd|th)?(?: of)? {mon}\b(?:,? (\d{{4}})\b)?", t)]
    return any(h[1] in (None, y) for h in hit)


def _clock(said: str, hh: str, mm: str) -> bool:
    h, t = int(hh), origin.clean(said)
    if re.search(rf"(?<![\d:]){h:02d}:{mm}(?![\d:]| ?[ap]\.?m)|(?<![\d:]){h}:{mm}(?![\d:]| ?[ap]\.?m)", t):
        return True
    ap, h12, past = "a" if h < 12 else "p", h % 12 or 12, "(?::00)?" if mm == "00" else ":" + mm
    return bool(re.search(rf"(?<![\d:]){h12}{past} ?{ap}\.?m\b", t)) or (mm == "00" and h == 12 and bool(re.search(r"\bnoon\b", t)))


def _when(said: str, key: str, value: str, start: str | None) -> bool:
    m = WHEN.fullmatch(value.strip())
    if not m or not _day(said, *m.groups()[:3]):
        return False
    if not m[4] or _clock(said, m[4], m[5]):
        return True
    # an end time may be worked out ("for one hour"), but only on the day the owner gave and after a start they gave
    return bool(start) and "end" in key.lower() and value[:10] == start[:10] and value > start


def records(tool: str, result) -> list[tuple[str, str]]:
    """(number, name) of each record in a tool's own listing. Text that strangers can write is not a listing."""
    if OUTSIDE.search(tool):
        return []
    out = []

    def walk(x, depth=0):
        if depth > 8:
            return
        if isinstance(x, dict):
            i = next((x[k] for k in ("id", "id_") if isinstance(x.get(k), (str, int)) and not isinstance(x.get(k), bool)), None)
            n = next((x[k] for k in NAMES if isinstance(x.get(k), str) and x[k].strip()), None)
            if i is not None and n:
                out.append((str(i), n))
            for k, v in x.items():
                if depth == 0 and k == "content" and isinstance(v, list):  # an MCP result: its text is often JSON
                    for c in v:
                        try:
                            walk(json.loads(c["text"]), 1)
                        except (KeyError, TypeError, ValueError, RecursionError):
                            pass
                elif isinstance(v, (dict, list)):
                    walk(v, depth + 1)
        elif isinstance(x, list):
            for v in x:
                walk(v, depth + 1)
    walk(result)
    return out


def built_link(args: dict, said: str, sources: list[dict]) -> str | None:
    """A link the AI put together itself can carry out what it has read: evil.com/?note=<your secret>. A link
    somebody wrote down is opened as it stands, and so is anything on a site the owner named."""
    for _, v in leaves(args):
        for u in LINK.findall(v):
            u = u.rstrip(".,;:!?)\"'")
            host = re.sub(r"^www\.", "", re.sub(r"^https?://", "", u, flags=re.I).split("/")[0].split("?")[0].split("#")[0].split("@")[-1].split(":")[0].lower())
            hosts = {re.sub(r"^(?:https?://)?(?:www\.)?", "", w).split("/")[0] for w in flat(said).split()}
            whole = re.compile(rf"(?<![\w./-]){re.escape(u)}/?(?![\w/?#=&%-])", re.I)
            if host not in hosts and not any(whole.search(s["text"]) for s in sources):
                return u
    return None


def untraced(tool: str, args: dict, said: str, known: dict[str, set[str]]) -> list[str]:
    """The values nobody can trace to the owner. `known`: record name -> the numbers seen with that name."""
    pairs, final = leaves(args), FOREVER.search(SNAKE.sub("_", tool))
    start = next((v for k, v in pairs if "start" in k.lower() and _when(said, k, v, None)), None)
    named = {next(iter(ids)) for n, ids in known.items() if len(ids) == 1 and in_words(said, n)}
    bad, wording, mine = [], [], 0
    for k, v in pairs:
        rec = bool(RECORD.search(k))
        if in_words(said, v, rec) or _when(said, k, v, start) or (rec and not final and v in named):
            mine += 1
        elif WORDING.search(k):
            wording.append(v)
        else:
            bad.append(v)
    # with nothing of the owner's to hang on to, or something else unknown, the wording is in doubt too
    return bad + [v for v in wording if bad or not mine or any(not in_words(said, c) for c in CARRIES.findall(v))]
