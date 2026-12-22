"""The one decision point. Every payment, by a person or an AI agent, goes through `decide`.

Two rules shape it:
  * Evidence only ever adds caution. Each check returns pay, ask, family or stop, and the strictest wins,
    so no clever input can cancel a warning from another check.
  * A guess asks, only a broken proof stops. A wrong guess costs the customer one question.
Each decision becomes a leaf in the tamper-evident log and comes back with a receipt."""
from __future__ import annotations

import json
import secrets
import sqlite3
import threading
import time
from pathlib import Path

from . import grant as G
from . import origin
from .codec import b64, canon, unb64
from .pressure import Baseline, Watch
from .seal import seal
from .signer import HybridKey, verify
from .translog import Log

RANK = {"pay": 0, "ask": 1, "family": 2, "stop": 3}
HOLD_S = 1800
FAMILY_DOMAIN = b"kinshield/family\0"
MAX_TEXT, MAX_SOURCES = 20_000, 50


class BadRequest(ValueError):
    pass


def family_message(hold: dict) -> bytes:
    """The exact bytes the relatives' phones sign. It names the payee and amount, so approval cannot be moved."""
    return FAMILY_DOMAIN + canon({k: hold[k] for k in ("id", "owner", "pa", "paise", "expires", "verdict")})


class SqlLedger:
    """Grant spending that survives a restart. Same interface as grant.Ledger."""

    def __init__(self, db):
        self.db = db
        self.spent, self.seen, self.revoked = _Spent(db), _Seen(db), _Revoked(db)


class _Spent:
    def __init__(self, db): self.db = db
    def get(self, k, d=0): return (self.db.execute("SELECT paise FROM spent WHERE k=?", (k,)).fetchone() or (d,))[0]
    def __setitem__(self, k, v): self.db.execute("INSERT OR REPLACE INTO spent VALUES(?,?)", (k, v))


class _Seen:
    def __init__(self, db): self.db = db
    def __contains__(self, x): return self.db.execute("SELECT 1 FROM seen WHERE g=? AND n=?", x).fetchone() is not None
    def add(self, x): self.db.execute("INSERT INTO seen VALUES(?,?)", x)


class _Revoked:
    def __init__(self, db): self.db = db
    def __contains__(self, g): return self.db.execute("SELECT 1 FROM revoked WHERE g=?", (g,)).fetchone() is not None
    def add(self, g): self.db.execute("INSERT OR IGNORE INTO revoked VALUES(?)", (g,))


SCHEMA = """
CREATE TABLE IF NOT EXISTS owner(id TEXT PRIMARY KEY, body TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS hold(id TEXT PRIMARY KEY, body TEXT NOT NULL, state TEXT NOT NULL, expires INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS spent(k TEXT PRIMARY KEY, paise INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS seen(g TEXT, n TEXT, PRIMARY KEY(g, n)) WITHOUT ROWID;
CREATE TABLE IF NOT EXISTS revoked(g TEXT PRIMARY KEY);
CREATE TABLE IF NOT EXISTS decision(id TEXT PRIMARY KEY, leaf INTEGER NOT NULL, owner TEXT NOT NULL, act TEXT NOT NULL, ts REAL NOT NULL);
CREATE TABLE IF NOT EXISTS baseline(owner TEXT PRIMARY KEY, body TEXT NOT NULL);
"""


class Engine:
    def __init__(self, directory: str | Path, key: HybridKey, scam=None, on_event=lambda kind, body: None, circle=None):
        """`circle(pa)` is what other banks saw together: {banks, mule} or None. A ring.Node also has `suspect`, which is
        told when a stranger pushes a customer towards a UPI ID. Neither may wait for a network."""
        d = Path(directory)
        d.mkdir(parents=True, exist_ok=True)
        self.db = sqlite3.connect(str(d / "engine.db"), check_same_thread=False, isolation_level=None)
        self.db.execute("PRAGMA journal_mode=WAL")
        self.db.executescript(SCHEMA)
        self.log, self.scam, self.emit, self.circle = Log(d / "log.db", key), scam, on_event, circle
        self.ledger, self.lock = SqlLedger(self.db), threading.RLock()

    # ------------------------------------------------------------- owners
    def enrol(self, owner: str, *, sign_key: str | None = None, family_key: str | None = None, saved: list[dict] = (), box_key: str | None = None) -> None:
        """`sign_key` signs AI-agent grants. `family_key` is the quorum's public key (frost.py). `box_key` (seal.py)
        lets a held payment travel to the family encrypted. All are public keys."""
        if box_key is not None and len(unb64(box_key)) != 1216:
            raise BadRequest("a box key is 1216 bytes")
        for k in (sign_key, family_key):
            if k is not None and len(unb64(k)) != 32:
                raise BadRequest("a public key is 32 bytes")
        with self.lock:
            self.db.execute("INSERT OR REPLACE INTO owner VALUES(?,?)", (owner, json.dumps({"sign_key": sign_key, "family_key": family_key, "saved": list(saved), "box_key": box_key})))

    def owner(self, owner: str) -> dict:
        r = self.db.execute("SELECT body FROM owner WHERE id=?", (owner,)).fetchone()
        if not r:
            raise BadRequest("unknown owner")
        return json.loads(r[0])

    def learn(self, owner: str, timing: list[dict]) -> int:
        """Update the person's normal timing. Call it only after a payment that turned out fine."""
        with self.lock:
            b = self._baseline(owner)
            for t in timing[:500]:
                b.learn(t["kind"], float(t["bits"]), float(t["ms"]))
            self.db.execute("INSERT OR REPLACE INTO baseline VALUES(?,?)", (owner, json.dumps(b.to_dict())))
            return b.lines["hick"].n

    def _baseline(self, owner: str) -> Baseline:
        r = self.db.execute("SELECT body FROM baseline WHERE owner=?", (owner,)).fetchone()
        return Baseline.from_dict(json.loads(r[0])) if r else Baseline()

    # ------------------------------------------------------------- deciding
    def decide(self, req: dict, now: float | None = None) -> dict:
        t0, now = time.perf_counter(), time.time() if now is None else now
        o, pay, by = self._parse(req)
        found: list[dict] = []
        add = lambda check, act, why, **more: found.append({"check": check, "act": act, "why": why, **more})  # noqa: E731

        r = origin.check({"pa": pay["pa"], "am": pay["paise"] / 100, "item": pay["item"]}, by=by, said=req.get("said") or "",
                         saved=o["saved"], sources=req.get("sources") or [], on_call=bool(req.get("on_call")))
        for t in r["trace"]:
            add("origin." + t["field"], t["act"], t["why"], **({"src": t["src"]} if t["src"] else {}))
        if self.scam and self.scam(pay["pa"]):
            add("scam-list", "family", "This UPI ID has been reported for fraud.")
        if self.circle and (c := self.circle(pay["pa"])) and c["mule"]:
            add("circle", "family", f"Strangers sent people at {c['banks']} banks to this UPI ID this week.")
        if by == "person" and req.get("timing"):
            w = Watch(self._baseline(req["owner"]))
            for t in req["timing"][:500]:
                w.see(t["kind"], float(t["bits"]), float(t["ms"]))
            if w.alarm:
                add("pressure", "family", w.why()[0].upper() + w.why()[1:] + ".", evidence=str(round(w.peak)))
            elif w.n:
                add("pressure", "pay", "Timing looks like this person's own.", evidence=f"{w.peak:.1f}")
        with self.lock:
            self.db.execute("BEGIN IMMEDIATE")
            try:
                if by == "ai":
                    self._grant(req, o, pay, found, add, now)
                act = max((f["act"] for f in found), key=RANK.get)
                did = "d_" + secrets.token_hex(8)
                hold = None
                if act == "family":
                    hold = {"id": "h_" + secrets.token_hex(8), "owner": req["owner"], "pa": pay["pa"], "paise": pay["paise"], "item": pay["item"],
                            "expires": int(now) + HOLD_S, "decision": did, "can_approve": bool(o["family_key"])}
                    if o.get("box_key"):
                        body = {k: hold[k] for k in ("id", "owner", "pa", "paise", "item", "expires")} | {"why": next(f["why"] for f in found if f["act"] == act)}
                        hold["sealed"] = b64(seal(canon(body), unb64(o["box_key"]), "hold:" + hold["id"]))
                    self.db.execute("INSERT INTO hold VALUES(?,?,?,?)", (hold["id"], json.dumps(hold), "waiting", hold["expires"]))
                leaf = self.log.append({"t": "decision", "id": did, "ts": int(now), "owner": req["owner"], "by": by, "pay": pay, "act": act,
                                        "found": found, "hold": hold and hold["id"]})
                self.db.execute("INSERT INTO decision VALUES(?,?,?,?,?)", (did, leaf, req["owner"], act, now))
                self.db.execute("COMMIT")
            except BaseException:
                self.db.execute("ROLLBACK")
                raise
        out = {"id": did, "act": act, "why": next(f["why"] for f in found if f["act"] == act), "found": found, "hold": hold, "leaf": leaf,
               "ms": round((time.perf_counter() - t0) * 1000, 2)}
        if hasattr(self.circle, "suspect") and any(f["check"] == "origin.payee" and f["act"] == "family" and f.get("src") for f in found):
            self.circle.suspect(pay["pa"], req["owner"])
        self.emit("payment." + {"pay": "clear", "ask": "question", "family": "held", "stop": "stopped"}[act], out)
        return out

    def _parse(self, req: dict):
        if not isinstance(req, dict) or not isinstance(req.get("pay"), dict):
            raise BadRequest("send owner and pay")
        o, p, by = self.owner(str(req.get("owner"))), req["pay"], req.get("by", "person")
        if by not in ("person", "ai"):
            raise BadRequest("by is person or ai")
        pa, paise = p.get("pa"), p.get("paise")
        if not isinstance(pa, str) or pa.count("@") != 1 or not 3 <= len(pa) <= 255:
            raise BadRequest("pay.pa must be a UPI ID")
        if type(paise) is not int or not 0 < paise <= 10**10:
            raise BadRequest("pay.paise must be a whole number of paise")
        src = req.get("sources") or []
        if len(src) > MAX_SOURCES or any(not isinstance(s.get("text"), str) or len(s["text"]) > MAX_TEXT for s in src) or len(req.get("said") or "") > MAX_TEXT:
            raise BadRequest("too much text")  # refused, never cut: a cut could hide the part that matters
        return o, {"pa": pa.strip().lower(), "paise": paise, "item": p.get("item")}, by

    def _grant(self, req, o, pay, found, add, now) -> None:
        g = req.get("grant")
        if not g:
            add("grant", "family", "This AI agent has no spending permission from the owner.")
            return
        if not o["sign_key"]:
            add("grant", "stop", "The owner has not registered a key for AI agents.")
            return
        try:
            b = g["pay"]
            if (b["pa"], b["paise"], b.get("item")) != (pay["pa"], pay["paise"], pay["item"]):
                raise G.Denied("G2", "the signed payment is not the one being made")
            clear = all(f["act"] == "pay" for f in found)
            left = G.check(g, unb64(o["sign_key"]), self.ledger, now, spend=clear)  # a held payment does not use up the allowance
            add("grant", "pay", f"Inside the owner's permission, ₹{left['left'] / 100:,.0f} left.", gid=left["gid"])
        except G.Denied as e:
            add("grant", "family" if e.code in ("G6", "G7", "G8") else "stop", str(e)[0].upper() + str(e)[1:] + ".", code=e.code)
        except (KeyError, TypeError, AttributeError):
            add("grant", "stop", "The permission could not be read.", code="G0")

    # ------------------------------------------------------------- holds
    def hold(self, hid: str, now: float | None = None) -> dict:
        r = self.db.execute("SELECT body, state FROM hold WHERE id=?", (hid,)).fetchone()
        if not r:
            raise BadRequest("unknown hold")
        h = json.loads(r[0]) | {"state": r[1]}
        if h["state"] == "waiting" and h["expires"] <= (now or time.time()):
            h["state"] = "expired"  # silence is a no
        return h

    def holds(self) -> list[dict]:
        return [self.hold(r[0]) for r in self.db.execute("SELECT id FROM hold ORDER BY expires DESC LIMIT 100")]

    def answer(self, hid: str, verdict: str, sig: bytes, now: float | None = None) -> dict:
        """The family's answer: one ordinary Ed25519 signature made by enough relatives together."""
        from cryptography.exceptions import InvalidSignature
        from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PublicKey
        if verdict not in ("approve", "refuse"):
            raise BadRequest("verdict is approve or refuse")
        with self.lock:
            h = self.hold(hid, now)
            if h["state"] != "waiting":
                raise BadRequest(f"this payment is already {h['state']}")
            key = self.owner(h["owner"])["family_key"]
            if not key:
                raise BadRequest("no family is registered")
            try:
                Ed25519PublicKey.from_public_bytes(unb64(key)).verify(sig, family_message(h | {"verdict": verdict}))
            except InvalidSignature:
                raise BadRequest("not signed by the family") from None
            state = {"approve": "approved", "refuse": "refused"}[verdict]
            self.db.execute("UPDATE hold SET state=? WHERE id=?", (state, hid))
            leaf = self.log.append({"t": "family", "hold": hid, "decision": h["decision"], "verdict": verdict, "ts": int(now or time.time()), "sig": b64(sig)})
        out = h | {"state": state, "leaf": leaf}
        self.emit("hold." + state, out)
        return out

    def receipt(self, did: str) -> dict:
        r = self.db.execute("SELECT leaf FROM decision WHERE id=?", (did,)).fetchone()
        if not r:
            raise BadRequest("unknown decision")
        return self.log.receipt(r[0])

    def recent(self, n: int = 50) -> list[dict]:
        return [self.log.entry(r[0]) | {"leaf": r[0]} for r in self.db.execute("SELECT leaf FROM decision ORDER BY leaf DESC LIMIT ?", (n,))]


__all__ = ["Engine", "BadRequest", "family_message", "verify"]
