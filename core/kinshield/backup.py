"""Encrypted backup of a running service, and a restore that says plainly what it could not bring back.

The file holds the bank's signing keys, so it is always encrypted: scrypt turns the passphrase into a key, and
AES-256-GCM seals the whole archive, so a changed or cut file is refused and never half-restored."""
from __future__ import annotations

import io
import json
import os
import secrets
import sqlite3
import tarfile
import tempfile
from pathlib import Path

from cryptography.exceptions import InvalidTag
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
from cryptography.hazmat.primitives.kdf.scrypt import Scrypt

from .codec import unb64
from .signer import HybridKey
from .translog import Log

MAGIC = b"KSBACKUP1"
# engine before log: a decision that lands in between is then in the log but not the engine, never the reverse
DBS = ("engine.db", "log.db", "access.db", "idem.db", "ring/ring.db")
FILES = ("keys.json", "scam-ids.txt", "ring/node.json", "ring/card.json")


def _key(passphrase: str, salt: bytes) -> bytes:
    if len(passphrase) < 12:
        raise ValueError("use a passphrase of at least 12 characters")
    return Scrypt(salt=salt, length=32, n=2 ** 16, r=8, p=1).derive(passphrase.encode())


def backup(directory: str | Path, target: str | Path, passphrase: str) -> int:
    """Safe while the service is running: SQLite copies a consistent moment of each database."""
    d, target, salt, nonce = Path(directory), Path(target), secrets.token_bytes(16), secrets.token_bytes(12)
    if not (d / "keys.json").exists():
        raise ValueError("that folder is not a KinShield service")
    key, buf = _key(passphrase, salt), io.BytesIO()
    with tempfile.TemporaryDirectory() as tmp, tarfile.open(fileobj=buf, mode="w:gz") as tar:
        os.chmod(tmp, 0o700)
        for n in DBS:
            if (d / n).exists():
                src, dst = sqlite3.connect(str(d / n)), sqlite3.connect(str(Path(tmp) / "x.db"))
                with dst:
                    src.backup(dst)
                src.close(); dst.close()
                tar.add(Path(tmp) / "x.db", n); (Path(tmp) / "x.db").unlink()
        for n in FILES:
            if (d / n).exists():
                tar.add(d / n, n)
    out = MAGIC + salt + nonce + AESGCM(key).encrypt(nonce, buf.getvalue(), MAGIC + salt)
    part = target.with_name(target.name + ".part")
    fd = os.open(part, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600)
    with os.fdopen(fd, "wb") as f:
        f.write(out); f.flush(); os.fsync(f.fileno())
    os.replace(part, target)
    return len(out)


def restore(source: str | Path, directory: str | Path, passphrase: str) -> dict:
    d, raw = Path(directory), Path(source).read_bytes()
    if d.exists() and any(d.iterdir()):
        raise ValueError("restore into an empty folder, so nothing is overwritten")
    if raw[:9] != MAGIC:
        raise ValueError("that is not a KinShield backup")
    salt, nonce = raw[9:25], raw[25:37]
    try:
        plain = AESGCM(_key(passphrase, salt)).decrypt(nonce, raw[37:], MAGIC + salt)
    except InvalidTag:
        raise ValueError("wrong passphrase, or the file was changed") from None
    d.mkdir(parents=True, exist_ok=True)
    with tarfile.open(fileobj=io.BytesIO(plain)) as tar:
        for m in tar:
            if m.isfile() and m.name in DBS + FILES:
                (d / m.name).parent.mkdir(exist_ok=True)
                fd = os.open(d / m.name, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
                with os.fdopen(fd, "wb") as f:
                    f.write(tar.extractfile(m).read())
    return check(d)


def check(directory: str | Path) -> dict:
    """Is this folder whole and unchanged? Reads every entry of the log."""
    d = Path(directory)
    log = Log(d / "log.db", HybridKey(unb64(json.loads((d / "keys.json").read_text())["log"])))
    bad = log.check()
    for n in DBS:
        if (d / n).exists() and (r := sqlite3.connect(str(d / n)).execute("PRAGMA quick_check").fetchone()[0]) != "ok":
            bad.append(f"{n}: {r}")
    lost = sqlite3.connect(str(d / "engine.db")).execute("SELECT count(*) FROM decision WHERE leaf>=?", (log.size,)).fetchone()[0]
    if lost:
        bad.append(f"{lost} decisions are missing from the log")
    return {"entries": log.size, "problems": bad}
