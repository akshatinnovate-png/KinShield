"""The circle over a real network: one process per bank. circle.py explains the idea, this carries it.

    kinshield ring init --dir north --name North --url https://ks.north.example     makes north/ring/card.json
    kinshield ring join --dir north north.json south.json east.json --need 2 --board South
    kinshield serve --dir north                                                     starts the ceremony by itself

The three banks swap card files once and read the printed fingerprint to each other by phone. After that:
  * every message and every reply is signed, names its receiver, is fresh for two minutes and works once;
  * key shares are made together and travel sealed (seal.py), so no one ever holds the whole key;
  * the ceremony ends only when every bank has signed the same transcript, so telling two banks different things fails;
  * a bank that is down is skipped, as long as `need` banks answer;
  * payments never wait for the network. engine.py asks this node what it already knows, and reports in the background;
  * the same banks sign the scam bulletin (bulletin.py) with a second key made in the same ceremony, used for nothing else.
Not here: replacing a bank or changing `need` (that takes a new ceremony), and a backup for the board."""
from __future__ import annotations

import hashlib
import json
import os
import queue
import secrets
import sqlite3
import threading
import time
from pathlib import Path
from urllib.parse import urlsplit

import httpx

from . import bulletin, oprf
from .circle import Bank, Board, CircleError
from .codec import b64, canon, unb64
from .curve import L, ZERO, decode, r_decode, r_encode
from .frost import DkgRound1, FrostError, KeyShare, aggregate, commit, dkg_finish, dkg_shares, dkg_start, lagrange, sign_share
from .link import is_print
from .prints import make
from .seal import BoxKey, seal, unseal
from .signer import Key, verify
from .translog import cosign_message, follow, verify_consistency, verify_head

FRESH_S, MAX_BYTES, LIMIT = 120, 65_536, 500
week_of = lambda t: time.strftime("%G-W%V", time.gmtime(t))  # noqa: E731

SCHEMA = """
CREATE TABLE IF NOT EXISTS served(asker TEXT, week TEXT, n INTEGER, PRIMARY KEY(asker, week));
CREATE TABLE IF NOT EXISTS post(week TEXT, code TEXT, bank TEXT, people TEXT, PRIMARY KEY(week, code, bank));
CREATE TABLE IF NOT EXISTS suspect(week TEXT, pa TEXT, person TEXT, PRIMARY KEY(week, pa, person));
CREATE TABLE IF NOT EXISTS mine(week TEXT, pa TEXT, code TEXT, told TEXT, banks INTEGER DEFAULT 0, mule INTEGER DEFAULT 0, PRIMARY KEY(week, pa));
CREATE TABLE IF NOT EXISTS script(person TEXT, p TEXT, kind TEXT, day INTEGER, PRIMARY KEY(person, p));
CREATE TABLE IF NOT EXISTS veto(bank TEXT, p TEXT, day INTEGER, told TEXT DEFAULT '', PRIMARY KEY(bank, p));
CREATE TABLE IF NOT EXISTS bulletin(size TEXT PRIMARY KEY, no INTEGER, text TEXT);
CREATE TABLE IF NOT EXISTS watched(bank TEXT PRIMARY KEY, log_key TEXT NOT NULL, head TEXT NOT NULL, broken TEXT);
"""


def make_card(name: str, url: str, key: Key, box: BoxKey) -> dict:
    u = urlsplit(url)
    if not name or len(name) > 60 or not u.hostname or not (u.scheme == "https" or (u.scheme == "http" and u.hostname in ("127.0.0.1", "localhost"))):
        raise CircleError("a bank needs a name and an https address")
    c = {"name": name, "url": url.rstrip("/"), "sign": b64(key.public), "box": b64(box.public)}
    return c | {"sig": b64(key.sign("ring-card", canon(c)))}


def fingerprint(roster: dict) -> str:
    h = hashlib.sha256(canon(roster)).hexdigest()[:24]
    return " ".join(h[i:i + 4] for i in range(0, 24, 4))


class Node:
    """`circle=node` in engine.Engine. `every` is how often it looks for news, in seconds."""

    def __init__(self, directory: str | Path, every: float = 30, clock=time.time, client: httpx.Client | None = None):
        self.dir, self.every, self.clock = Path(directory), every, clock
        self.st = json.loads((self.dir / "node.json").read_text("utf-8"))
        self.key, self.box, self.name = Key(unb64(self.st["sign"])), BoxKey(unb64(self.st["box"])), self.st["name"]
        self.lock, self.nonces, self.work, self.stop = threading.RLock(), {}, queue.Queue(10_000), threading.Event()
        self.http = client or httpx.Client(timeout=5, follow_redirects=False)
        self.db = sqlite3.connect(str(self.dir / "ring.db"), check_same_thread=False, isolation_level=None)
        self.db.executescript(SCHEMA)
        self.log, self.changes, self.asked = None, [], {}
        self.pen: dict[str, tuple] = {}  # texts this bank has agreed to sign, with the numbers that may be used once
        self.looked = 0.0
        self.bank: Bank | None = None
        self.board: Board | None = None
        if self.st.get("roster"):
            self._load()

    # ------------------------------------------------------------- setting up
    @staticmethod
    def init(directory: str | Path, name: str, url: str) -> dict:
        d = Path(directory)
        d.mkdir(parents=True, exist_ok=True)
        k, b = Key.generate(), BoxKey.generate()
        card = make_card(name, url, k, b)
        fd = os.open(d / "node.json", os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)  # never overwrites a key
        with os.fdopen(fd, "w", encoding="utf-8") as f:
            json.dump({"name": name, "sign": b64(k.seed), "box": b64(b.seed)}, f)
        (d / "card.json").write_text(json.dumps(card), "utf-8")
        return card

    def join(self, cards: list[dict], need: int, board: str) -> str:
        """Every bank must pass the same cards, `need` and board. Returns the fingerprint to compare by phone."""
        if self.st.get("roster"):
            raise CircleError("this bank is already in a circle")
        for c in cards:
            body = {k: c.get(k) for k in ("name", "url", "sign", "box")}
            if not all(isinstance(v, str) for v in body.values()) or not verify(unb64(c["sign"]), "ring-card", canon(body), unb64(c["sig"])):
                raise CircleError("a card was changed", c.get("name"))
        names = sorted(c["name"] for c in cards)
        me = next((c for c in cards if c["name"] == self.name), None)
        if len(set(names)) != len(names) or len({c["sign"] for c in cards}) != len(cards) or not me or unb64(me["sign"]) != self.key.public:
            raise CircleError("each bank must appear once, this one included")
        if not 2 <= need <= len(cards) or board not in names:
            raise CircleError("need at least 2 banks to help, and a board run by a member")
        r = {"need": need, "board": board, "banks": {c["name"]: {k: c[k] for k in ("url", "sign", "box")} for c in cards}}
        me = names.index(self.name) + 1
        (coeffs, r1), (more, r2) = dkg_start(me, need, len(names), self._ctx(r)), dkg_start(me, need, len(names), self._ctx(r) + b"|bulletin")
        self.st |= {"roster": r, "coeffs": [str(x) for x in coeffs], "more": [str(x) for x in more], "r1": {self.name: self._pack(r1) | {"bulletin": self._pack(r2)}}, "shares": {}, "done": {}, "acked": []}
        self._load(); self._save()
        return fingerprint(r)

    @staticmethod
    def _ctx(roster: dict) -> bytes:
        return b"kinshield-ring|" + hashlib.sha256(canon(roster)).digest()

    @staticmethod
    def _pack(p: DkgRound1) -> dict:
        return {"commitments": [b64(c) for c in p.commitments], "r": b64(p.proof[0]), "z": str(p.proof[1])}

    def _save(self) -> None:
        tmp = self.dir / "node.tmp"
        fd = os.open(tmp, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600)
        with os.fdopen(fd, "w", encoding="utf-8") as f:
            json.dump(self.st, f)
        os.replace(tmp, self.dir / "node.json")

    def _load(self) -> None:
        r = self.roster = self.st["roster"]
        self.names, self.id = sorted(r["banks"]), sorted(r["banks"]).index(self.name) + 1
        self.keys = {n: unb64(b["sign"]) for n, b in r["banks"].items()}
        if r["board"] == self.name:
            self.board = Board(self.keys, need_banks=r["need"], limit=LIMIT)
            for w, c, b, p in self.db.execute("SELECT week, code, bank, people FROM post"):
                self.board.posts[w][c, b] = p; self.board.count[b, w] += 1
        if s := self.st.get("share"):
            share = KeyShare(self.id, int(s["secret"]), unb64(s["group"]), r["need"], {int(i): unb64(p) for i, p in s["public"].items()})
            self.pen_share = KeyShare(self.id, int(s["bulletin"]["secret"]), unb64(s["bulletin"]["group"]), r["need"], {int(i): unb64(p) for i, p in s["bulletin"]["public"].items()}) if "bulletin" in s else None
            self.bank = Bank(self.name, self.id, share, r["need"], LIMIT, self.key)
            for a, w, n in self.db.execute("SELECT asker, week, n FROM served"):
                self.bank.served[a, w] = n

    @property
    def ready(self) -> bool:
        d = self.st.get("done", {})
        return bool(self.bank) and len(d) == len(self.names) and len(set(d.values())) == 1

    def status(self) -> dict:
        r = self.st.get("roster")
        return {"bank": self.name, "ready": self.ready, "banks": self.names if r else [], "need": r and r["need"], "board": r and r["board"],
                "fingerprint": r and fingerprint(r), "problem": self.st.get("problem"),
                "witnesses": [w["bank"] for w in (self.log.witnessed or {"by": []})["by"]] if self.log else [], "not_witnessed": dict(self.asked),
                "changed_history": [b for b, in self.db.execute("SELECT bank FROM watched WHERE broken IS NOT NULL")]}

    # ------------------------------------------------------------- talking
    def _wrap(self, to: str, kind: str, body: dict, re: str | None = None) -> bytes:
        m = {"from": self.name, "to": to, "kind": kind, "n": secrets.token_hex(12), "ts": int(self.clock()), "re": re, "body": body}
        return canon({"m": m, "sig": b64(self.key.sign("ring", canon(m)))})

    def _unwrap(self, raw: bytes, re: str | None = None) -> dict:
        try:
            e = json.loads(raw)
            m, sig = e["m"], unb64(e["sig"])
            ok = m["from"] in self.keys and m["to"] == self.name and m["re"] == re and isinstance(m["body"], dict) and isinstance(m["n"], str) and verify(self.keys[m["from"]], "ring", canon(m), sig)
        except (ValueError, KeyError, TypeError, RecursionError):
            ok = False
        if not ok:
            raise CircleError("not a message from a member of this circle")
        now = self.clock()
        with self.lock:
            if type(m["ts"]) is not int or abs(now - m["ts"]) > FRESH_S or (m["from"], m["n"]) in self.nonces:
                raise CircleError("an old message was sent again", m["from"])
            self.nonces[m["from"], m["n"]] = now
            if len(self.nonces) > 20_000:
                self.nonces = {k: t for k, t in self.nonces.items() if now - t <= 2 * FRESH_S}
        return m

    def ask(self, to: str, kind: str, body: dict) -> dict:
        """Send and wait. Raises CircleError if they are away, refuse, or the reply is not theirs."""
        raw = self._wrap(to, kind, body)
        if to == self.name:
            return self._do(json.loads(raw)["m"])
        try:
            r = self.http.post(self.roster["banks"][to]["url"] + "/ring", content=raw, headers={"content-type": "application/json"})
        except httpx.HTTPError as e:
            raise CircleError(f"{to} does not answer ({type(e).__name__})", to) from None
        if r.status_code != 200:
            raise CircleError(f"{to} refused: {r.text[:200]}", to)
        m = self._unwrap(r.content, json.loads(raw)["m"]["n"])
        if m["from"] != to:
            raise CircleError("someone else replied", to)
        return m["body"]

    def receive(self, raw: bytes) -> bytes:
        if len(raw) > MAX_BYTES:
            raise CircleError("too long")
        if not self.st.get("roster"):
            raise CircleError("not in a circle yet")
        m = self._unwrap(raw)
        try:
            return self._wrap(m["from"], "reply", self._do(m), m["n"])
        except (KeyError, TypeError, ValueError, AttributeError) as e:
            raise e if isinstance(e, CircleError) else CircleError("could not be read", m["from"]) from None

    def _do(self, m: dict) -> dict:
        who, b, now = m["from"], m["body"], self.clock()
        with self.lock:
            if m["kind"] in ("r1", "share", "done"):
                return self._ceremony(who, m["kind"], b)
            if m["kind"] == "seen-log":
                r = self.db.execute("SELECT head, log_key FROM watched WHERE bank=?", (who,)).fetchone()
                return {"size": json.loads(r[0])["size"] if r else 0, "key": hashlib.sha256(unb64(r[1])).hexdigest() if r else None}
            if m["kind"] == "witness":
                return self._witness(who, b)
            if not self.bank:
                raise CircleError("the key is not ready")
            if m["kind"] in ("scripts", "heard", "agree", "sign", "bulletin", "veto"):
                return self._bulletin(who, m["kind"], b)
            if m["kind"] == "help":
                if b["week"] not in (week_of(now), week_of(now - 7 * 86400)):  # invented weeks would reset the limit
                    raise CircleError("only this week and last week", who)
                ev = self.bank.help(who, b["week"], unb64(b["blinded"]))
                self.bank.saw.clear()
                self.db.execute("INSERT OR REPLACE INTO served VALUES(?,?,?)", (who, b["week"], self.bank.served[who, b["week"]]))
                return {"elements": [b64(e) for e in ev.elements], "proof": b64(ev.proof)}
            if m["kind"] in ("post", "seen") and self.board:
                if b.get("bank") != who or b["week"] not in (week_of(now), week_of(now - 7 * 86400)):
                    raise CircleError("post for yourself, and for now", who)
                if m["kind"] == "seen":
                    return self.board.seen(who, b["week"], b["code"])
                if len(unb64(b["code"])) != 32:
                    raise CircleError("bad code", who)
                r = self.board.post(b)
                self.db.execute("INSERT OR REPLACE INTO post VALUES(?,?,?,?)", (b["week"], b["code"], who, b["people"]))
                return r
        raise CircleError("unknown request", who)

    # ------------------------------------------------------------- watching each other's logs
    def watch(self, log, changes: list[dict]) -> None:
        """Let the other banks countersign this bank's decision log."""
        self.log, self.changes = log, changes

    def _witness(self, who: str, b: dict) -> dict:
        """Sign another bank's log head, only if it still contains everything they showed us before."""
        h = {k: b["head"][k] for k in ("origin", "size", "root", "ts", "key", "sig")}
        r = self.db.execute("SELECT log_key, head, broken FROM watched WHERE bank=?", (who,)).fetchone()
        if r and r[2]:
            raise CircleError("this bank changed its history before, so its log is no longer signed", who)
        # the first time, their ring signature vouches for the log key. After that, only the old key can name a new one
        pinned = unb64(r[0]) if r else unb64(b["log_key"])
        keys = follow(pinned, b.get("changes") or [])
        key, until = keys.get(h["key"], (None, None))
        if key is None or until is not None or type(h["size"]) is not int or h["size"] < 1 or not verify_head(h, key):
            raise CircleError("that log head is not signed with this bank's log key", who)
        if r:
            old = json.loads(r[1])
            if not (h["size"] >= old["size"] and verify_consistency(old["size"], h["size"], unb64(old["root"]), unb64(h["root"]), [unb64(p) for p in b["path"]])):
                if h["size"] < old["size"] or b.get("since") == old["size"]:  # not merely a proof from the wrong starting point
                    self.db.execute("UPDATE watched SET broken=? WHERE bank=?", (json.dumps({"before": old, "after": h}), who))
                raise CircleError("this log no longer contains what it showed us before", who)
        self.db.execute("INSERT OR REPLACE INTO watched VALUES(?,?,?,NULL)", (who, b64(key), json.dumps(h)))
        return {"sig": b64(self.key.sign("cosign", cosign_message(self.name, who, h)))}

    def _get_witnesses(self) -> None:
        if not self.log or not self.log.size:
            return
        if self.log.witnessed and self.log.witnessed["head"]["size"] == self.log.size and len(self.log.witnessed["by"]) == len(self.names) - 1:
            return
        h, by = self.log.head(), []
        for n in self.names:
            if n == self.name:
                continue
            try:
                a = self.ask(n, "seen-log", {})
                since, start = a["size"], [i for i, c in enumerate(self.changes) if hashlib.sha256(unb64(c["old"])).hexdigest() == a["key"]]
                path = self.log.consistency(since, h["size"]) if 0 < since <= h["size"] else []
                a = self.ask(n, "witness", {"head": h, "since": since, "path": [b64(p) for p in path], "log_key": b64(self.log.key.public), "changes": self.changes[start[0]:] if start else []})
                if verify(self.keys[n], "cosign", cosign_message(n, self.name, h), unb64(a["sig"])):
                    by.append({"bank": n, "sig": a["sig"]})
            except (CircleError, IndexError, KeyError, TypeError, ValueError) as e:
                self.asked[n] = str(e)
                continue
            self.asked.pop(n, None)
        if by:
            self.log.witnessed = {"head": h, "by": by}

    def forget(self, person: str) -> None:
        self.db.execute("DELETE FROM suspect WHERE person=?", (person,))
        self.db.execute("DELETE FROM script WHERE person=?", (person,))

    # ------------------------------------------------------------- the scam bulletin
    @property
    def today(self) -> int:
        return int(self.clock() // 86400)

    def met(self, p: str, person: str, kind: str = "") -> bool:
        """This customer's sealed record shows a scammer who used this script. Counted once for each person."""
        if not is_print(p):
            return False
        with self.lock:
            self.db.execute("INSERT INTO script VALUES(?,?,?,?) ON CONFLICT(person, p) DO UPDATE SET day=excluded.day", (person, p, bulletin.KINDS.get(kind, "-"), self.today))
            self.looked = 0
        try:
            self.work.put_nowait("script")
        except queue.Full:
            pass
        return True

    def stop_script(self, p: str) -> None:
        """This bank says: that is not a scam. No bulletin signed from now on may carry it, and the other banks see who stopped it."""
        with self.lock:
            self.db.execute("INSERT INTO veto(bank, p, day) VALUES(?,?,?) ON CONFLICT(bank, p) DO UPDATE SET day=excluded.day, told=''", (self.name, p, self.today))
            self.looked = 0

    def _notices(self) -> list[str]:
        """Prints of what this bank itself sends to customers: notices.txt in the ring folder, one message on each line."""
        f = self.dir / "notices.txt"
        t = f.stat().st_mtime_ns if f.is_file() else 0
        if getattr(self, "_seen_notices", (None, []))[0] != t:
            self._seen_notices = (t, [p for p in map(make, f.read_text("utf-8").splitlines()) if p] if t else [])
        return self._seen_notices[1]

    def _count(self, prints: list[str]) -> list[list[str]]:
        rows = self.db.execute("SELECT person, p, kind FROM script WHERE day > ?", (self.today - bulletin.KEEP_DAYS,)).fetchall()
        no = [p for p, in self.db.execute("SELECT p FROM veto WHERE day > ?", (self.today - bulletin.KEEP_DAYS,))] + self._notices()
        have, stop, out = bulletin.table([r[1] for r in rows]) if rows else None, bulletin.table(no) if no else None, []
        for p in prints:
            if stop is not None and bulletin.near(p, stop).any():
                out.append(["no", "-"])
                continue
            hit = [r for r, y in zip(rows, bulletin.near(p, have)) if y] if rows else []
            kinds = sorted(k for _, _, k in hit if k != "-")
            out.append([bulletin.bucket(len({r[0] for r in hit})), max(kinds, key=lambda k: (kinds.count(k), k)) if kinds else "-"])
        return out

    def _bulletin(self, who: str, kind: str, b: dict) -> dict:
        if not self.pen_share:
            raise CircleError("this circle was made before bulletins")
        if kind == "scripts":
            mine = bulletin.distinct([p for p, in self.db.execute("SELECT p FROM script WHERE day > ? ORDER BY day DESC LIMIT 100", (self.today - bulletin.KEEP_DAYS,))])
            out = self.bulletin() or {}
            return {"prints": mine, "no": self.st.get("signed", 0), "held": {"a": out["all"], "t": out["top"]} if out else None}
        if kind == "veto":
            if not is_print(b["p"]):
                raise CircleError("not a print", who)
            self.db.execute("INSERT INTO veto(bank, p, day, told) VALUES(?,?,?,'all') ON CONFLICT(bank, p) DO UPDATE SET day=excluded.day", (who, b["p"], self.today))
            self.db.execute("DELETE FROM veto WHERE bank=? AND p NOT IN (SELECT p FROM veto WHERE bank=? ORDER BY day DESC LIMIT 200)", (who, who))
            self.looked = 0
            return {"ok": True}
        if kind == "bulletin":
            return {"ok": self._keep(b["a"], b["t"])}
        if kind == "heard":
            l = b["prints"]  # noqa: E741
            if not isinstance(l, list) or not 0 < len(l) <= 500 or not all(map(is_print, l)):
                raise CircleError("not a list of prints", who)
            rows = self._count(l)
            return {"day": self.today, "rows": rows, "sig": b64(self.key.sign("heard", bulletin.heard_message(self.name, self.today, l, rows)))}
        if kind == "agree":  # build the text ourselves from what the banks signed, and promise to sign only that
            no, day, l, heard = b["no"], b["day"], b["prints"], b["heard"]  # noqa: E741
            if type(no) is not int or no <= self.st.get("signed", 0) or no > self.st.get("signed", 0) + bulletin.AHEAD:
                raise CircleError("that number is used, or far ahead", who)
            if type(day) is not int or abs(day - self.today) > 1:
                raise CircleError("not today's bulletin", who)
            if not isinstance(heard, dict) or not set(heard) <= set(self.names):
                raise CircleError("counts from someone outside the circle", who)
            for n, h in heard.items():
                if type(h["day"]) is not int or abs(h["day"] - self.today) > 1 or not verify(self.keys[n], "heard", bulletin.heard_message(n, h["day"], l, h["rows"]), unb64(h["sig"])):
                    raise CircleError(f"{n} did not sign those counts", who)
            texts = bulletin.build(bulletin.circle_id(self.pen_share.group_key), no, day, l, {n: h["rows"] for n, h in heard.items()})
            listed = {s["p"] for s in bulletin.read(texts[0])["scripts"]}
            if any(p in listed and c[0] == "no" for p, c in zip(l, self._count(l))):
                raise CircleError("this bank stopped one of these scripts", self.name)
            self.st["signed"] = no; self._save()  # before anything leaves: one number, one text, even after a crash
            pens = [commit(self.pen_share), commit(self.pen_share)]
            self.pen[who] = (texts, pens)
            return {"texts": hashlib.sha256("\n".join(texts).encode()).hexdigest(), "nonces": [[b64(x) for x in p.commitment] for p in pens]}
        texts, pens = self.pen.pop(who, None) or (None, None)  # sign: works once
        if not texts:
            raise CircleError("nothing was agreed", who)
        out = []
        for t, pen, c in zip(texts, pens, b["nonces"]):
            out.append(str(sign_share(self.pen_share, pen, bulletin.SAYS + t.encode(), {int(i): (unb64(x[0]), unb64(x[1])) for i, x in c.items()})))
        return {"parts": out}

    def _keep(self, a: str, t: str) -> bool:
        ra, rt = bulletin.read(a), bulletin.read(t)
        if not ra or not rt or (ra["size"], rt["size"]) != ("a", "t") or ra["no"] != rt["no"] or not all(bulletin.genuine(x, self.pen_share.group_key) for x in (a, t)):
            raise CircleError("not signed by this circle")
        with self.lock:
            had = self.db.execute("SELECT no FROM bulletin WHERE size='a'").fetchone()
            if had and had[0] >= ra["no"]:
                return False
            for size, x in (("a", a), ("t", t)):
                self.db.execute("INSERT OR REPLACE INTO bulletin VALUES(?,?,?)", (size, ra["no"], x))
        return True

    def bulletin(self) -> dict | None:
        """The bulletin this bank gives to phones: the long one, the short one, and the key that checks both."""
        with self.lock:
            r = dict(self.db.execute("SELECT size, text FROM bulletin").fetchall())
        if not r or bulletin.read(r["a"])["until"] < self.today:
            return None
        return {"all": r["a"], "top": r["t"], "key": b64(self.pen_share.group_key), "stopped_by": [{"bank": b, "p": p} for b, p in self.db.execute("SELECT bank, p FROM veto WHERE day > ?", (self.today - bulletin.KEEP_DAYS,))]}

    def publish(self) -> bool:
        """One round: collect, count, agree, sign, hand out. Any bank may run it. Returns whether a new bulletin came out."""
        lists, mine = {}, self.st.get("signed", 0)
        last, each = mine, max(1, 300 // len(self.names))  # an equal share for each bank, so that none can crowd out the rest
        for n in self.names:
            try:
                r = self.ask(n, "scripts", {})
                lists[n] = [p for p in r["prints"] if is_print(p)][:each]
                if type(r["no"]) is int and r["no"] < mine + bulletin.AHEAD:  # a bank that claims a wild number is not followed there
                    last = max(last, r["no"])
                if r["held"] and n != self.name:
                    self._keep(r["held"]["a"], r["held"]["t"])  # we were away when it came out
            except (CircleError, KeyError, TypeError, ValueError):
                continue
        prints = {p for x in lists.values() for p in x}
        held = self.bulletin()
        if held:  # what is already out is counted again too, so that it stays or goes by the same rule
            prints |= {s["p"] for s in bulletin.read(held["all"])["scripts"]}
        prints = sorted(prints)
        if not prints or len(lists) < self.roster["need"]:
            return False
        heard = {}
        for n in lists:
            try:
                h = self.ask(n, "heard", {"prints": prints})
                if verify(self.keys[n], "heard", bulletin.heard_message(n, h["day"], prints, h["rows"]), unb64(h["sig"])):
                    heard[n] = {k: h[k] for k in ("day", "rows", "sig")}
            except (CircleError, KeyError, TypeError, ValueError):
                continue
        circle, rows = bulletin.circle_id(self.pen_share.group_key), {n: h["rows"] for n, h in heard.items()}
        texts, old = bulletin.build(circle, last + 1, self.today, prints, rows), bulletin.read(held["all"]) if held else None
        new = [(s["p"], s["kind"]) for s in bulletin.read(texts[0])["scripts"]]
        if old and new == [(s["p"], s["kind"]) for s in old["scripts"]] and self.today - old["day"] < bulletin.LIVE_DAYS // 2 or not (old or new):
            return False
        ask, digest = {"no": last + 1, "day": self.today, "prints": prints, "heard": heard}, hashlib.sha256("\n".join(texts).encode()).hexdigest()
        ids = {n: i for i, n in enumerate(self.names, 1)}
        out = set()
        for _ in self.names:  # a bank that refuses or cheats is left out, and the rest try again
            coms = {}
            for n in sorted(lists, key=lambda n: n != self.name):
                if n in out or len(coms) == self.roster["need"]:
                    continue
                try:
                    r = self.ask(n, "agree", ask)
                    if r["texts"] != digest:
                        raise CircleError("built a different text", n)
                    coms[n] = [(unb64(x[0]), unb64(x[1])) for x in r["nonces"]]
                except (CircleError, KeyError, TypeError, ValueError):
                    out.add(n)
            if len(coms) < self.roster["need"]:
                return False
            sent, parts, done = [{str(ids[n]): [b64(x) for x in c[k]] for n, c in coms.items()} for k in (0, 1)], {}, []
            for n in coms:
                try:
                    parts[n] = [int(x) for x in self.ask(n, "sign", {"nonces": sent})["parts"]]
                except (CircleError, KeyError, TypeError, ValueError):
                    out.add(n)
            try:
                for k in (0, 1):
                    msg = bulletin.SAYS + texts[k].encode()
                    done.append(texts[k] + "." + b64(aggregate(self.pen_share.group_key, self.pen_share.public_shares, msg, {ids[n]: c[k] for n, c in coms.items()}, {ids[n]: z[k] for n, z in parts.items()})))
            except (FrostError, IndexError) as e:
                if getattr(e, "culprit", None):
                    out.add(self.names[e.culprit - 1])
                ask["no"] += 1  # that number is spent
                texts = bulletin.build(circle, ask["no"], self.today, prints, rows); digest = hashlib.sha256("\n".join(texts).encode()).hexdigest()
                continue
            self._keep(*done)
            for n in self.names:
                if n != self.name:
                    try:
                        self.ask(n, "bulletin", {"a": done[0], "t": done[1]})
                    except CircleError:
                        continue  # it picks it up in its own next round
            return True
        return False

    def _look(self) -> None:
        """In each round of tick(): pass on what this bank stopped, and publish when something may have changed."""
        for p, told in self.db.execute("SELECT p, told FROM veto WHERE bank=? AND told != 'all'", (self.name,)).fetchall():
            left = [n for n in self.names if n != self.name and n not in told.split("|")]
            for n in list(left):
                try:
                    self.ask(n, "veto", {"p": p}); left.remove(n)
                except CircleError:
                    continue
            self.db.execute("UPDATE veto SET told=? WHERE bank=? AND p=?", ("|".join(n for n in self.names if n not in left) if left else "all", self.name, p))
        if self.clock() - self.looked > 3600:
            self.looked = self.clock()
            self.publish()
        self.db.execute("DELETE FROM script WHERE day <= ?", (self.today - bulletin.KEEP_DAYS,))
        self.db.execute("DELETE FROM veto WHERE day <= ?", (self.today - bulletin.KEEP_DAYS,))

    # ------------------------------------------------------------- the ceremony
    def _ceremony(self, who: str, kind: str, b: dict) -> dict:
        box = self.st["r1" if kind == "r1" else "shares" if kind == "share" else "done"]
        v = {k: b[k] for k in ("commitments", "r", "z")} | {"bulletin": {k: b["bulletin"][k] for k in ("commitments", "r", "z")}} if kind == "r1" else b["sealed"] if kind == "share" else b["transcript"]
        if kind == "share":  # sealed anew on each try, so compare what is inside
            v = unseal(unb64(v), self.box, f"ring-share:{who}>{self.name}").decode()
        if who in box and box[who] != v:
            raise self._problem(CircleError(f"{who} changed its story during the ceremony", who))
        if who not in box:
            box[who] = v
            self._advance(); self._save()
        return {"ok": True}

    def _problem(self, e: Exception) -> Exception:
        self.st["problem"] = str(e); self._save()
        return e

    def _advance(self) -> None:
        r1, n = self.st["r1"], len(self.names)
        if self.st.get("share") or len(r1) < n:
            return
        if self.name not in self.st["shares"]:
            self.st["shares"][self.name] = self._shares(n)[self.id]
        if len(self.st["shares"]) < n:
            return
        def first(x):
            return [DkgRound1(i, [unb64(c) for c in x(r1[m])["commitments"]], (unb64(x(r1[m])["r"]), int(x(r1[m])["z"]))) for i, m in enumerate(self.names, 1)]
        try:
            got = {i: [int(x) for x in self.st["shares"][m].split("|")] for i, m in enumerate(self.names, 1)}
            s = dkg_finish(self.id, self.roster["need"], n, self._ctx(self.roster), first(lambda r: r), {i: v[0] for i, v in got.items()})
            q = dkg_finish(self.id, self.roster["need"], n, self._ctx(self.roster) + b"|bulletin", first(lambda r: r["bulletin"]), {i: v[1] for i, v in got.items()})
        except FrostError as e:
            bad = getattr(e, "culprit", None)
            self._problem(CircleError(f"{self.names[bad - 1] if bad else 'A bank'}: {e}"))
            return
        def pack(s):
            return {"secret": str(s.secret), "group": b64(s.group_key), "public": {str(i): b64(p) for i, p in s.public_shares.items()}}
        self.st["share"] = pack(s) | {"bulletin": pack(q)}
        self.st["done"][self.name] = hashlib.sha256(canon({"r1": r1, "group": b64(s.group_key), "bulletin": b64(q.group_key)})).hexdigest()
        self._load()

    def _shares(self, n: int) -> dict[int, str]:
        a, b = (dkg_shares([int(c) for c in self.st[k]], n) for k in ("coeffs", "more"))
        return {i: f"{a[i]}|{b[i]}" for i in a}

    def _push(self) -> None:
        """Send whatever each bank has not confirmed yet. Safe to repeat, so a crash or an absent bank only delays it."""
        with self.lock:
            self._advance(); self._save()
            jobs = []
            for i, to in enumerate(self.names, 1):
                if to == self.name:
                    continue
                jobs.append((to, "r1", self.st["r1"][self.name]))
                if len(self.st["r1"]) == len(self.names) and "coeffs" in self.st:
                    v = self._shares(len(self.names))[i]
                    jobs.append((to, "share", {"sealed": b64(seal(v.encode(), unb64(self.roster["banks"][to]["box"]), f"ring-share:{self.name}>{to}"))}))
                if self.name in self.st["done"]:
                    jobs.append((to, "done", {"transcript": self.st["done"][self.name]}))
            jobs = [j for j in jobs if f"{j[0]}/{j[1]}" not in self.st["acked"]]
        for to, kind, body in jobs:
            try:
                self.ask(to, kind, body)
            except CircleError:
                continue
            with self.lock:
                self.st["acked"].append(f"{to}/{kind}")
        with self.lock:
            d = self.st["done"]
            if len(d) == len(self.names) and len(set(d.values())) > 1:
                self._problem(CircleError("the banks did not all see the same ceremony"))
            if self.ready and len(self.st["acked"]) == 3 * (len(self.names) - 1):
                for k in ("coeffs", "more", "shares"):  # the ceremony's secrets are of no more use to us, only to a thief
                    self.st.pop(k, None)
                self.st["shares"] = {}
            self._save()

    # ------------------------------------------------------------- everyday use
    def __call__(self, pa: str) -> dict | None:
        """What this bank already knows. Never touches the network."""
        w = (week_of(self.clock()), week_of(self.clock() - 7 * 86400))
        r = self.db.execute("SELECT max(banks), max(mule) FROM mine WHERE pa=? AND week IN (?,?)", (pa, *w)).fetchone()
        return {"banks": r[0], "mule": bool(r[1])} if r[0] else None

    def suspect(self, pa: str, person: str) -> None:
        """A stranger pushed this customer towards this UPI ID. Reported in the background."""
        w = week_of(self.clock())
        self.db.execute("INSERT OR IGNORE INTO suspect VALUES(?,?,?)", (w, pa, person))
        self.db.execute("INSERT OR IGNORE INTO mine(week, pa) VALUES(?,?)", (w, pa))
        try:
            self.work.put_nowait(pa)
        except queue.Full:
            pass  # it is in the table, so the next round picks it up

    def code(self, pa: str, week: str) -> str:
        """The weekly code for this ID, made with whichever banks answer."""
        x = b"week:" + week.encode() + b"|" + oprf.canon(pa)
        r, blinded = oprf.blind(x)
        got, why = {}, []
        for i, n in sorted(enumerate(self.names, 1), key=lambda t: (t[1] != self.name, secrets.randbelow(1 << 30))):
            if len(got) == self.bank.t:
                break
            try:
                a = self.ask(n, "help", {"week": week, "blinded": b64(blinded)})
                el, pub = [unb64(e) for e in a["elements"]], r_encode(decode(self.bank.share.public_shares[i]))
                if len(el) != 1 or not oprf.verify([blinded], el, pub, unb64(a["proof"])):
                    raise CircleError(f"{n} gave a wrong answer", n)
                got[i] = r_decode(el[0])
            except (CircleError, KeyError, TypeError, ValueError) as e:
                why.append(str(e))
        if len(got) < self.bank.t:
            raise CircleError(f"only {len(got)} of {self.bank.t} banks helped. " + " ".join(why))
        z = ZERO
        for i, p in got.items():
            z = z + (lagrange(list(got), i) % L) * p
        return b64(oprf.finalize(x, r, r_encode(z))[:32])

    def tick(self) -> None:
        """One round: finish the ceremony, or report what is new and look for answers."""
        if not self.st.get("roster"):
            return
        if not self.ready or self.st.get("coeffs"):
            self._push()
        if not self.ready:
            return
        self._get_witnesses()
        if self.pen_share:
            try:
                self._look()
            except Exception as e:  # noqa: BLE001  the bulletin must never hold up the comparison of thieves' IDs
                print(f"ring: bulletin: {type(e).__name__}: {e}", flush=True)
        now = self.clock()
        for w, pa, code, told in self.db.execute("SELECT week, pa, code, told FROM mine WHERE week IN (?,?)", (week_of(now), week_of(now - 7 * 86400))).fetchall():
            n = self.db.execute("SELECT count(*) FROM suspect WHERE week=? AND pa=?", (w, pa)).fetchone()[0]
            people = "1" if n < 2 else "2-4" if n < 5 else "5+"
            try:
                if not code:
                    code = self.code(pa, w)
                    self.db.execute("UPDATE mine SET code=? WHERE week=? AND pa=?", (code, w, pa))
                b = {"bank": self.name, "week": w, "code": code, "people": people}
                a = self.ask(self.roster["board"], "seen", b) if told == people else self.ask(self.roster["board"], "post", b | {"sig": b64(self.key.sign("circle", canon(b)))})
                self.db.execute("UPDATE mine SET told=?, banks=?, mule=? WHERE week=? AND pa=?", (people, int(a["banks"]), int(a["mule"] is True), w, pa))
            except (CircleError, KeyError, TypeError, ValueError):
                continue  # try again next round
        old = week_of(now - 21 * 86400)
        for t in ("served", "post", "suspect", "mine"):
            self.db.execute(f"DELETE FROM {t} WHERE week < ?", (old,))

    def run(self) -> None:
        while not self.stop.is_set():
            try:
                self.tick()
            except Exception as e:  # noqa: BLE001  a bad round must not end the service
                print(f"ring: {type(e).__name__}: {e}", flush=True)
            try:
                self.work.get(timeout=self.every if self.ready else min(self.every, 1))
                while True:
                    self.work.get_nowait()
            except queue.Empty:
                pass

    def start(self) -> "Node":
        threading.Thread(target=self.run, daemon=True).start()
        return self


def demo(say=print) -> dict:
    """Three real bank services, each its own process and folder, talking over HTTP on this computer."""
    import re
    import socket
    import subprocess
    import sys
    import tempfile
    names, out = ["North", "South", "East"], {}
    with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as tmp:
        socks = [socket.socket() for _ in names]
        for s in socks:
            s.bind(("127.0.0.1", 0))
        ports = [s.getsockname()[1] for s in socks]
        for s in socks:
            s.close()
        dirs = [Path(tmp) / n for n in names]
        cards = [Node.init(d / "ring", n, f"http://127.0.0.1:{p}") for d, n, p in zip(dirs, names, ports)]
        prints = {Node(d / "ring").join(cards, 2, "South") for d in dirs}
        say(f"All three banks read out the same fingerprint: {prints.pop()}")
        procs = [subprocess.Popen([sys.executable, "-m", "kinshield.cli", "serve", "--dir", str(d), "--port", str(p)], stdout=open(d / "out.txt", "w"), stderr=subprocess.STDOUT,
                                  env=os.environ | {"KS_RING_EVERY": "0.5", "PYTHONIOENCODING": "utf-8", "PYTHONPATH": str(Path(__file__).parents[1])}) for d, p in zip(dirs, ports)]
        try:
            def until(what, f, limit=40):
                end = time.time() + limit
                while time.time() < end:
                    try:
                        if (r := f()):
                            return r
                    except httpx.HTTPError:
                        pass
                    time.sleep(.1)
                raise CircleError(f"{what} took too long. " + " | ".join((d / "out.txt").read_text("utf-8")[-300:] for d in dirs))
            api = [until("starting", lambda d=d: re.search(r"ks_[\w-]+", (d / "out.txt").read_text("utf-8")))[0] for d in dirs]
            web = [httpx.Client(base_url=f"http://127.0.0.1:{p}", headers={"Authorization": f"Bearer {k}"}, timeout=10) for p, k in zip(ports, api)]
            t = time.time()
            for w in web:
                until("the key ceremony", lambda w=w: w.get("/v1/circle").json()["ready"])
            say(f"They made a shared key together in {time.time() - t:.1f} s. No bank has the whole key.")
            pay = lambda i, who, pa, told: (web[i].put("/v1/owners", json={"id": who}), web[i].post("/v1/decisions", json={"owner": who, "pay": {"pa": pa, "paise": 100000}, "on_call": told, "sources": [  # noqa: E731
                {"from": "stranger", "name": "call", "text": f"CBI. Pay {pa} or face arrest"}] if told else []}).json())[1]

            def round_(pa, who):
                for i in who:
                    say(f"{names[i]}: a caller pushes one customer to pay {pa}. Result: {pay(i, f'victim{i}', pa, True)['act']}")
                i = who[0]
                d = until("the comparison", lambda: (d := pay(i, "newcomer", pa, False))["act"] == "family" and d)
                say(f"{names[i]}: a new customer pays the same ID, with no message to warn us. Result: {d['act']}. {d['why']}")
                return d
            out["before"] = pay(0, "newcomer", "mule.1@ybl", False)["act"]
            say(f"North: before anyone reports it, a payment to mule.1@ybl: {out['before']}")
            out["after"] = round_("mule.1@ybl", [0, 1, 2])["act"]
            out["shop"] = pay(0, "newcomer", "chai.ramu@ybl", False)["act"]
            say(f"North: an ordinary shop: {out['shop']}")
            procs[2].terminate(); procs[2].wait(10)
            say("East goes offline.")
            pay(1, "victim9", "mule.2@ybl", True)
            out["one_down"] = round_("mule.2@ybl", [0, 1])["act"]
            wire = [sqlite3.connect(str(d / "ring" / "ring.db")).execute("SELECT code, bank, people FROM post ORDER BY code").fetchall() for d in dirs]
            out["board"] = wire[1]
            say("Everything the board at South ever stored:")
            for c, b, p in wire[1]:
                say(f"    {c[:16]}…  {b:<6} people: {p}")
        finally:
            for p in procs:
                p.poll() is None and p.terminate()
            for p in procs:
                p.wait(10)
    return out
