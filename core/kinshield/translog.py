"""Tamper-evident decision log: the Merkle tree used by web certificate transparency (RFC 9162).

Every decision becomes a leaf. The bank gives each customer a receipt: the leaf, a short path and a
signed root. Anyone can check it offline. If the bank later edits, removes or back-dates a decision,
either the receipt or the consistency proof between two roots stops working.

The leaf holds only a salted fingerprint of the decision. The decision itself sits beside the tree, so one
customer can be erased for good while every other receipt, and that customer's own, still verifies."""
from __future__ import annotations

import hashlib
import json
import secrets
import sqlite3
import threading
import time
from pathlib import Path

from .codec import b64, canon, unb64
from .signer import HybridKey, verify_hybrid


def leaf_hash(data: bytes) -> bytes:
    return hashlib.sha256(b"\0" + data).digest()


def sealed_leaf(entry: dict, salt: bytes) -> bytes:
    """What the tree stores. Without the salt nobody can guess-and-check who paid whom."""
    return canon({"v": 2, "c": b64(hashlib.sha256(b"kinshield/entry\0" + salt + canon(entry)).digest())})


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
        self.db.execute("PRAGMA secure_delete=ON")  # erased means overwritten, not just unlinked
        self.db.executescript("""CREATE TABLE IF NOT EXISTS leaf(i INTEGER PRIMARY KEY, body BLOB NOT NULL);
          CREATE TABLE IF NOT EXISTS node(level INTEGER, i INTEGER, h BLOB NOT NULL, PRIMARY KEY(level, i)) WITHOUT ROWID;
          CREATE TABLE IF NOT EXISTS open(i INTEGER PRIMARY KEY, salt BLOB NOT NULL, body BLOB NOT NULL);""")
        self.lock, self.witnessed = threading.RLock(), None

    @property
    def size(self) -> int:
        return self.db.execute("SELECT count(*) FROM leaf").fetchone()[0]

    def append(self, entry: dict) -> int:
        salt = secrets.token_bytes(32)
        body = sealed_leaf(entry, salt)
        with self.lock:
            self.db.execute("BEGIN IMMEDIATE")
            try:
                i = self.size
                self.db.execute("INSERT INTO leaf VALUES(?,?)", (i, body))
                self.db.execute("INSERT INTO open VALUES(?,?,?)", (i, salt, canon(entry)))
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
        return self._open(i)[0]

    def _open(self, i: int) -> tuple[dict, bytes | None]:
        r = self.db.execute("SELECT leaf.body, open.salt, open.body FROM leaf LEFT JOIN open USING(i) WHERE i=?", (i,)).fetchone()
        if not r:
            raise IndexError(i)
        if r[1] is not None:
            return json.loads(r[2]), r[1]
        old = json.loads(r[0])  # logs written before leaves were sealed hold the entry itself
        return ({"t": "erased"} if old.get("v") == 2 and "c" in old else old), None

    def leaf(self, i: int) -> bytes:
        r = self.db.execute("SELECT body FROM leaf WHERE i=?", (i,)).fetchone()
        if not r:
            raise IndexError(i)
        return r[0]

    def forget(self, leaves: list[int]) -> int:
        """Erase what these leaves say. The tree, its roots and everyone's receipts stay valid."""
        with self.lock:
            n = sum(self.db.execute("DELETE FROM open WHERE i=?", (i,)).rowcount for i in leaves)
            self.db.execute("PRAGMA wal_checkpoint(TRUNCATE)")
        return n

    def check(self) -> list[str]:
        """Recompute the whole tree from its leaves. An empty list means nothing was changed on disk."""
        bad, level, n = [], [], 0
        for i, body, salt, entry in self.db.execute("SELECT i, leaf.body, open.salt, open.body FROM leaf LEFT JOIN open USING(i) ORDER BY i"):
            if i != n:
                return [f"entry {n} is missing"]
            n += 1
            level.append(leaf_hash(body))
            if salt is not None and sealed_leaf(json.loads(entry), salt) != body:
                bad.append(f"entry {i} was changed")
        depth = 0
        while level:
            stored = [r[0] for r in self.db.execute("SELECT h FROM node WHERE level=? ORDER BY i", (depth,))]
            if stored != level:
                bad.append(f"the tree does not match its entries at level {depth}")
                break
            level = [node_hash(a, b) for a, b in zip(level[::2], level[1::2])]
            depth += 1
        return bad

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

    def head(self, now: float | None = None, size: int | None = None) -> dict:
        with self.lock:
            n = self.size if size is None else size
            h = {"origin": self.origin, "size": n, "root": b64(self.root(n)), "ts": int(now or time.time()), "key": self.key.id}
        return h | {"sig": b64(self.key.sign("tree-head", canon(h)))}

    def receipt(self, i: int) -> dict:
        entry, salt = self._open(i)
        if entry.get("t") == "erased" and "ts" not in entry:
            raise IndexError(i)
        w = self.witnessed  # prefer the newest head other banks also signed (ring.py)
        h = w["head"] if w and i < w["head"]["size"] else self.head()
        r = {"v": 2 if salt else 1, "entry": entry, "index": i, "path": [b64(p) for p in self.inclusion(i, h["size"])], "head": h}
        return r | ({"salt": b64(salt)} if salt else {}) | ({"witness": w["by"]} if w and h is w["head"] else {})


def verify_head(head: dict, public: bytes) -> bool:
    body = {k: v for k, v in head.items() if k != "sig"}
    return verify_hybrid(public, "tree-head", canon(body), unb64(head["sig"]))


def verify_receipt(r: dict, public: bytes) -> bool:
    """Needs only the receipt and the bank's published key: no network and no trust in the bank's server."""
    try:
        h = r["head"]
        body = sealed_leaf(r["entry"], unb64(r["salt"])) if r.get("v") == 2 else canon(r["entry"])
        return verify_head(h, public) and verify_inclusion(leaf_hash(body), r["index"], h["size"],
                                                           [unb64(p) for p in r["path"]], unb64(h["root"]))
    except (KeyError, TypeError, ValueError):
        return False


# ------------------------------------------------------------------ changing the signing key
def hand_over(old: HybridKey, new: HybridKey, now: float | None = None) -> dict:
    """The old key names the new one, and the new one accepts. Both signatures are needed."""
    m = {"old": b64(old.public), "new": b64(new.public), "ts": int(now or time.time())}
    return m | {"old_sig": b64(old.sign("key-change", canon(m))), "new_sig": b64(new.sign("key-change", canon(m)))}


def follow(pinned: bytes, changes: list[dict]) -> dict[str, tuple[bytes, int | None]]:
    """Every key to trust, starting from one you already do: {id: (key, last second it was in use)}.
    A change that the key before it did not sign is ignored, so a stranger cannot insert their own."""
    out, cur = {}, pinned
    ident = lambda k: hashlib.sha256(k).hexdigest()[:16]  # noqa: E731
    for c in changes:
        try:
            m = {k: c[k] for k in ("old", "new", "ts")}
            new = unb64(c["new"])
            if unb64(c["old"]) == cur and verify_hybrid(cur, "key-change", canon(m), unb64(c["old_sig"])) and verify_hybrid(new, "key-change", canon(m), unb64(c["new_sig"])):
                out[ident(cur)] = (cur, m["ts"])
                cur = new
        except (KeyError, TypeError, ValueError):
            continue
    out[ident(cur)] = (cur, None)
    return out


def verify_with(r: dict, pinned: bytes, changes: list[dict] = ()) -> bool:
    """verify_receipt for a bank that has changed its key since `pinned` was written down."""
    try:
        key, until = follow(pinned, list(changes))[r["head"]["key"]]
        return (until is None or r["head"]["ts"] <= until) and verify_receipt(r, key)
    except (KeyError, TypeError):
        return False


# ------------------------------------------------------------------ other banks sign it too
def cosign_message(witness: str, of: str, head: dict) -> bytes:
    return canon({"witness": witness, "of": of, "size": head["size"], "root": head["root"], "key": head["key"]})


def verify_witness(r: dict, of: str, banks: dict[str, bytes], need: int = 1) -> list[str]:
    """Which of these banks also saw this exact history. Empty unless at least `need` did."""
    from .signer import verify
    try:
        ok = sorted({w["bank"] for w in r.get("witness", []) if w["bank"] != of and w["bank"] in banks
                     and verify(banks[w["bank"]], "cosign", cosign_message(w["bank"], of, r["head"]), unb64(w["sig"]))})
    except (KeyError, TypeError, ValueError):
        return []
    return ok if len(ok) >= need else []
