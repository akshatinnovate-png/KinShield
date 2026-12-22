"""The circle over a real network: one process per bank. circle.py explains the idea, this carries it.

    kinshield ring init --dir north --name North --url https://ks.north.example     makes north/ring/card.json
    kinshield ring join --dir north north.json south.json east.json --need 2 --board South
    kinshield serve --dir north                                                     starts the ceremony by itself

The three banks swap card files once and read the printed fingerprint to each other by phone. After that:
  * every message and every reply is signed, names its receiver, is fresh for two minutes and works once;
  * key shares are made together and travel sealed (seal.py), so no one ever holds the whole key;
  * the ceremony ends only when every bank has signed the same transcript, so telling two banks different things fails;
  * a bank that is down is skipped, as long as `need` banks answer;
  * payments never wait for the network. engine.py asks this node what it already knows, and reports in the background.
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

from . import oprf
from .circle import Bank, Board, CircleError
from .codec import b64, canon, unb64
from .curve import L, ZERO, decode, r_decode, r_encode
from .frost import DkgRound1, FrostError, KeyShare, dkg_finish, dkg_shares, dkg_start, lagrange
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
        coeffs, r1 = dkg_start(names.index(self.name) + 1, need, len(names), self._ctx(r))
        self.st |= {"roster": r, "coeffs": [str(x) for x in coeffs], "r1": {self.name: self._pack(r1)}, "shares": {}, "done": {}, "acked": []}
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

    # ------------------------------------------------------------- the ceremony
    def _ceremony(self, who: str, kind: str, b: dict) -> dict:
        box = self.st["r1" if kind == "r1" else "shares" if kind == "share" else "done"]
        v = {k: b[k] for k in ("commitments", "r", "z")} if kind == "r1" else b["sealed"] if kind == "share" else b["transcript"]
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
            self.st["shares"][self.name] = str(dkg_shares([int(c) for c in self.st["coeffs"]], n)[self.id])
        if len(self.st["shares"]) < n:
            return
        first = [DkgRound1(i, [unb64(c) for c in r1[m]["commitments"]], (unb64(r1[m]["r"]), int(r1[m]["z"]))) for i, m in enumerate(self.names, 1)]
        try:
            s = dkg_finish(self.id, self.roster["need"], n, self._ctx(self.roster), first, {i: int(self.st["shares"][m]) for i, m in enumerate(self.names, 1)})
        except FrostError as e:
            bad = getattr(e, "culprit", None)
            self._problem(CircleError(f"{self.names[bad - 1] if bad else 'A bank'}: {e}"))
            return
        self.st["share"] = {"secret": str(s.secret), "group": b64(s.group_key), "public": {str(i): b64(p) for i, p in s.public_shares.items()}}
        self.st["done"][self.name] = hashlib.sha256(canon({"r1": r1, "group": b64(s.group_key)})).hexdigest()
        self._load()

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
                    v = str(dkg_shares([int(c) for c in self.st["coeffs"]], len(self.names))[i])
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
                for k in ("coeffs", "shares"):  # the ceremony's secrets are of no more use to us, only to a thief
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
