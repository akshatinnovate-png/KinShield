"""API keys with roles. Only hashes are stored, so a stolen disk or backup gives no working key.

    pay     what the payment system needs: check a payment, read and answer a hold
    desk    what the fraud desk needs: receipts, claims, complaints, the chase
    admin   everything, including customers' keys, erasing a customer, and these keys"""
from __future__ import annotations

import hashlib
import re
import secrets
import sqlite3
import time
from pathlib import Path

ROLES = ("pay", "desk", "admin")
_hash = lambda key: hashlib.sha256(key.encode()).hexdigest()  # noqa: E731


class Access:
    def __init__(self, directory: str | Path, first_hash: str | None = None):
        self.db = sqlite3.connect(str(Path(directory) / "access.db"), check_same_thread=False, isolation_level=None)
        self.db.execute("CREATE TABLE IF NOT EXISTS api(name TEXT PRIMARY KEY, h TEXT UNIQUE NOT NULL, role TEXT NOT NULL, made REAL NOT NULL, ends REAL, used REAL)")
        if first_hash and not self.db.execute("SELECT 1 FROM api").fetchone():
            self.db.execute("INSERT INTO api VALUES('first', ?, 'admin', ?, NULL, NULL)", (first_hash, time.time()))

    def add(self, name: str, role: str) -> str:
        if role not in ROLES:
            raise ValueError("role is " + ", ".join(ROLES))
        if not re.fullmatch(r"[A-Za-z0-9_.-]{1,40}", name):
            raise ValueError("a name is letters, digits, dot, dash or underscore")
        key = "ks_" + secrets.token_urlsafe(32)
        try:
            self.db.execute("INSERT INTO api VALUES(?,?,?,?,NULL,NULL)", (name, _hash(key), role, time.time()))
        except sqlite3.IntegrityError:
            raise ValueError("that name was used before") from None  # names appear in the log, so one name is one key for ever
        return key

    def end(self, name: str, in_hours: float = 0, now: float | None = None) -> None:
        """Stop a key now, or after a while so that every machine can move to the new one first."""
        now = now or time.time()
        r = self.db.execute("SELECT role FROM api WHERE name=? AND (ends IS NULL OR ends>?)", (name, now)).fetchone()
        if not r:
            raise ValueError("no such working key")
        if r[0] == "admin" and not self.db.execute("SELECT 1 FROM api WHERE role='admin' AND name<>? AND ends IS NULL", (name,)).fetchone():
            raise ValueError("this is the last admin key. Add another first")
        self.db.execute("UPDATE api SET ends=? WHERE name=?", (now + in_hours * 3600, name))

    def list(self) -> list[dict]:
        return [dict(zip(("name", "role", "made", "ends", "used"), r)) for r in self.db.execute("SELECT name, role, made, ends, used FROM api ORDER BY made")]

    def who(self, key: str, now: float | None = None) -> tuple[str, str] | None:
        """(name, role) of a working key. The lookup is on a hash of 256 random bits, so its timing tells nothing."""
        now = now or time.time()
        r = self.db.execute("SELECT name, role, used FROM api WHERE h=? AND (ends IS NULL OR ends>?)", (_hash(key), now)).fetchone()
        if r and (r[2] or 0) < now - 60:
            self.db.execute("UPDATE api SET used=? WHERE name=?", (now, r[0]))
        return r and r[:2]
