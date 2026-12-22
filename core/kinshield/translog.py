"""Tamper-evident decision log: the Merkle tree used by web certificate transparency (RFC 9162).

Every decision becomes a leaf. The bank gives each customer a receipt: the leaf, a short path and a
signed root. Anyone can check it offline. If the bank later edits, removes or back-dates a decision,
either the receipt or the consistency proof between two roots stops working."""
from __future__ import annotations

import hashlib
import json
import sqlite3
import threading
import time
from pathlib import Path

from .codec import b64, canon, unb64
from .signer import HybridKey, verify_hybrid


def leaf_hash(data: bytes) -> bytes:
    return hashlib.sha256(b"\0" + data).digest()


def node_hash(a: bytes, b: bytes) -> bytes:
    return hashlib.sha256(b"\1" + a + b).digest()


def _split(n: int) -> int:
    return 1 << (n - 1).bit_length() - 1


def verify_inclusion(leaf: bytes, index: int, size: int, path: list[bytes], root: bytes) -> bool:
    if not 0 <= index < size:
        return False
    fn, sn, r = index, size - 1, leaf
    for p in path:
        if sn == 0:
            return False
        if fn & 1 or fn == sn:
            r = node_hash(p, r)
            while not fn & 1 and fn:
                fn, sn = fn >> 1, sn >> 1
        else:
            r = node_hash(r, p)
        fn, sn = fn >> 1, sn >> 1
    return sn == 0 and r == root


def verify_consistency(m: int, n: int, old: bytes, new: bytes, path: list[bytes]) -> bool:
    """True only if the log of size n still contains the log of size m, unchanged."""
    if m == n:
        return old == new and not path
    if not 0 < m < n or not path:
        return False
    path = list(path)
    if m & (m - 1) == 0:
        path.insert(0, old)
    fn, sn = m - 1, n - 1
    while fn & 1:
        fn, sn = fn >> 1, sn >> 1
    fr = sr = path[0]
    for c in path[1:]:
        if sn == 0:
            return False
        if fn & 1 or fn == sn:
            fr, sr = node_hash(c, fr), node_hash(c, sr)
            while not fn & 1 and fn:
                fn, sn = fn >> 1, sn >> 1
        else:
            sr = node_hash(sr, c)
        fn, sn = fn >> 1, sn >> 1
    return sn == 0 and fr == old and sr == new


class Log:
    """Append-only log in SQLite. Full subtrees are cached, so append and proofs take O(log n)."""

    def __init__(self, path: str | Path, key: HybridKey, origin: str = "kinshield"):
        self.key, self.origin = key, origin
        self.db = sqlite3.connect(str(path), check_same_thread=False, isolation_level=None)
        self.db.execute("PRAGMA journal_mode=WAL")
        self.db.executescript("""CREATE TABLE IF NOT EXISTS leaf(i INTEGER PRIMARY KEY, body BLOB NOT NULL);
          CREATE TABLE IF NOT EXISTS node(level INTEGER, i INTEGER, h BLOB NOT NULL, PRIMARY KEY(level, i)) WITHOUT ROWID;""")
        self.lock = threading.RLock()

    @property
    def size(self) -> int:
        return self.db.execute("SELECT count(*) FROM leaf").fetchone()[0]

    def append(self, entry: dict) -> int:
        body = canon(entry)
        with self.lock:
            self.db.execute("BEGIN IMMEDIATE")
            try:
                i = self.size
                self.db.execute("INSERT INTO leaf VALUES(?,?)", (i, body))
                h, level, k = leaf_hash(body), 0, i
                self.db.execute("INSERT INTO node VALUES(0,?,?)", (k, h))
                while k & 1:
                    h = node_hash(self._node(level, k - 1), h)
                    level, k = level + 1, k >> 1
                    self.db.execute("INSERT INTO node VALUES(?,?,?)", (level, k, h))
                self.db.execute("COMMIT")
            except BaseException:
                self.db.execute("ROLLBACK")
                raise
        return i

    def entry(self, i: int) -> dict:
        r = self.db.execute("SELECT body FROM leaf WHERE i=?", (i,)).fetchone()
        if not r:
            raise IndexError(i)
        return json.loads(r[0])

    def _node(self, level: int, i: int) -> bytes:
        return self.db.execute("SELECT h FROM node WHERE level=? AND i=?", (level, i)).fetchone()[0]

    def _hash(self, lo: int, hi: int) -> bytes:
        n = hi - lo
        if n & (n - 1) == 0 and lo % n == 0:
            return self._node(n.bit_length() - 1, lo // n)
        k = _split(n)
        return node_hash(self._hash(lo, lo + k), self._hash(lo + k, hi))

    def root(self, size: int | None = None) -> bytes:
        size = self.size if size is None else size
        return self._hash(0, size) if size else hashlib.sha256().digest()

    def inclusion(self, i: int, size: int) -> list[bytes]:
        if not 0 <= i < size <= self.size:
            raise IndexError(i)

        def go(i, lo, hi):
            if hi - lo == 1:
                return []
            k = _split(hi - lo)
            return go(i, lo, lo + k) + [self._hash(lo + k, hi)] if i < k else go(i - k, lo + k, hi) + [self._hash(lo, lo + k)]
        return go(i, 0, size)

    def consistency(self, m: int, n: int) -> list[bytes]:
        if not 0 < m <= n <= self.size:
            raise IndexError(m)

        def go(m, lo, hi, whole):
            n = hi - lo
            if m == n:
                return [] if whole else [self._hash(lo, hi)]
            k = _split(n)
            if m <= k:
                return go(m, lo, lo + k, whole) + [self._hash(lo + k, hi)]
            return go(m - k, lo + k, hi, False) + [self._hash(lo, lo + k)]
        return go(m, 0, n, True)

    def head(self, now: float | None = None) -> dict:
        with self.lock:
            n = self.size
            h = {"origin": self.origin, "size": n, "root": b64(self.root(n)), "ts": int(now or time.time()), "key": self.key.id}
        return h | {"sig": b64(self.key.sign("tree-head", canon(h)))}

    def receipt(self, i: int) -> dict:
        h = self.head()
        return {"v": 1, "entry": self.entry(i), "index": i, "path": [b64(p) for p in self.inclusion(i, h["size"])], "head": h}


def verify_head(head: dict, public: bytes) -> bool:
    body = {k: v for k, v in head.items() if k != "sig"}
    return verify_hybrid(public, "tree-head", canon(body), unb64(head["sig"]))


def verify_receipt(r: dict, public: bytes) -> bool:
    """Needs only the receipt and the bank's published key: no network and no trust in the bank's server."""
    try:
        h = r["head"]
        return verify_head(h, public) and verify_inclusion(leaf_hash(canon(r["entry"])), r["index"], h["size"],
                                                           [unb64(p) for p in r["path"]], unb64(h["root"]))
    except (KeyError, TypeError, ValueError):
        return False
