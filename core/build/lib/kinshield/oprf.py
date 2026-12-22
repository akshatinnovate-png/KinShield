"""Private scam lookup: ask "is this UPI ID a known scam?" without telling anyone which ID you asked about.

A verifiable oblivious PRF (RFC 9497, ristretto255-SHA512). The phone blinds the ID, the server
raises it to its key, the phone unblinds and looks the result up in a published filter. The server
sees one random group element, so it cannot build a list of whom families pay. The DLEQ proof stops
it from using a special key to tag one family. Checked against the RFC's test vectors."""
from __future__ import annotations

import hashlib
import math
from dataclasses import dataclass

from .curve import L, ZERO, base_mul, expand_xmd, enc_scalar, r_decode, r_encode, r_equal, r_from_uniform, random_scalar, scalar

SUITE = b"ristretto255-SHA512"
BASE_MODE, VERIFIABLE = 0, 1


def _ctx(mode: int) -> bytes:
    return b"OPRFV1-" + bytes([mode]) + b"-" + SUITE


def _lp(b: bytes) -> bytes:
    return len(b).to_bytes(2, "big") + b


def _to_scalar(msg: bytes, dst: bytes) -> int:
    return int.from_bytes(expand_xmd(msg, dst, 64), "little") % L


def _to_group(msg: bytes, mode: int):
    return r_from_uniform(expand_xmd(msg, b"HashToGroup-" + _ctx(mode), 64))


def derive_key(seed: bytes, info: bytes, mode: int = VERIFIABLE) -> int:
    for c in range(256):
        k = _to_scalar(seed + _lp(info) + bytes([c]), b"DeriveKeyPair" + _ctx(mode))
        if k:
            return k
    raise ValueError("no key")


def blind(x: bytes, mode: int = VERIFIABLE, r: int | None = None) -> tuple[int, bytes]:
    r = r or random_scalar()
    return r, r_encode(r * _to_group(x, mode))


def _composites(k: int | None, pk: bytes, cs: list[bytes], ds: list[bytes]):
    ctx = _ctx(VERIFIABLE)
    seed = hashlib.sha512(_lp(pk) + _lp(b"Seed-" + ctx)).digest()
    m, z = ZERO, ZERO
    for i, (c, d) in enumerate(zip(cs, ds)):
        di = _to_scalar(_lp(seed) + i.to_bytes(2, "big") + _lp(c) + _lp(d) + b"Composite", b"HashToScalar-" + ctx)
        m = m + di * r_decode(c)
        if k is None:
            z = z + di * r_decode(d)
    return m, (k * m if k is not None else z)


def _challenge(pk, m, z, t2, t3) -> int:
    t = b"".join(_lp(x) for x in (pk, r_encode(m), r_encode(z), r_encode(t2), r_encode(t3))) + b"Challenge"
    return _to_scalar(t, b"HashToScalar-" + _ctx(VERIFIABLE))


@dataclass
class Evaluation:
    elements: list[bytes]
    proof: bytes = b""


def evaluate(k: int, blinded: list[bytes], mode: int = VERIFIABLE, r: int | None = None) -> Evaluation:
    """Server side. It learns nothing about the input."""
    out = [r_encode(k * r_decode(b)) for b in blinded]
    if mode == BASE_MODE:
        return Evaluation(out)
    pk = r_encode(base_mul(k))
    m, z = _composites(k, pk, blinded, out)
    r = r or random_scalar()
    c = _challenge(pk, m, z, base_mul(r), r * m)
    return Evaluation(out, enc_scalar(c) + enc_scalar(r - c * k))


def finalize(x: bytes, r: int, evaluated: bytes, blinded: bytes = b"", pk: bytes | None = None, proof: bytes = b"") -> bytes:
    """Phone side. With `pk`, refuses an answer that was not made with the published key."""
    if pk is not None and not verify([blinded], [evaluated], pk, proof):
        raise ValueError("the server did not use its published key")
    n = r_encode(pow(r, L - 2, L) * r_decode(evaluated))
    return hashlib.sha512(_lp(x) + _lp(n) + b"Finalize").digest()


def verify(blinded: list[bytes], evaluated: list[bytes], pk: bytes, proof: bytes) -> bool:
    try:
        c, s = scalar(proof[:32]), scalar(proof[32:])
        b = r_decode(pk)
        m, z = _composites(None, pk, blinded, evaluated)
    except ValueError:
        return False
    return _challenge(pk, m, z, base_mul(s) + c * b, s * m + c * z) == c


class Bloom:
    """The published list. Holds PRF outputs only, so reading it reveals no UPI IDs."""

    def __init__(self, n: int, fp: float = 1e-6, bits: bytes | None = None, m: int = 0, k: int = 0):
        self.m = m or max(64, math.ceil(-n * math.log(fp) / math.log(2) ** 2))
        self.k = k or max(1, round(self.m / max(n, 1) * math.log(2)))
        self.bits = bytearray(bits or bytes((self.m + 7) // 8))

    def _at(self, y: bytes):
        a, b = int.from_bytes(y[:16], "big"), int.from_bytes(y[16:32], "big") | 1
        return ((a + i * b) % self.m for i in range(self.k))

    def add(self, y: bytes) -> None:
        for i in self._at(y):
            self.bits[i >> 3] |= 1 << (i & 7)

    def __contains__(self, y: bytes) -> bool:
        return all(self.bits[i >> 3] >> (i & 7) & 1 for i in self._at(y))


def canon(vpa: str) -> bytes:
    return b"vpa:" + vpa.strip().lower().encode()


class ScamList:
    """Server: holds the key and publishes the filter."""

    def __init__(self, key: int | None = None):
        self.k = key or random_scalar()
        self.pk = r_encode(base_mul(self.k))
        self.outputs: list[bytes] = []

    def _prf(self, x: bytes) -> bytes:
        n = r_encode(self.k * _to_group(x, VERIFIABLE))
        return hashlib.sha512(_lp(x) + _lp(n) + b"Finalize").digest()

    def add(self, vpa: str) -> None:
        y = self._prf(canon(vpa))
        if y not in self.outputs:
            self.outputs.append(y)

    def publish(self, fp: float = 1e-6) -> Bloom:
        b = Bloom(max(len(self.outputs), 1), fp)
        for y in self.outputs:
            b.add(y)
        return b

    def answer(self, blinded: bytes) -> Evaluation:
        return evaluate(self.k, [blinded])


def ask(vpa: str, server_answer, pk: bytes, published: Bloom) -> bool:
    """Phone: `server_answer(blinded) -> Evaluation`."""
    x = canon(vpa)
    r, b = blind(x)
    ev = server_answer(b)
    return finalize(x, r, ev.elements[0], b, pk, ev.proof) in published


__all__ = ["ScamList", "Bloom", "ask", "blind", "evaluate", "finalize", "verify", "derive_key", "canon", "r_equal"]
