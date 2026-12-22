"""Family quorum: any t of n relatives make ONE ordinary Ed25519 signature (FROST, RFC 9591).

No phone ever holds the family's key, so stealing, bribing or fooling one relative approves nothing.
The bank needs no new code: it checks a normal 64-byte Ed25519 signature against one public key, and
cannot even tell which relatives signed. Keys come from a distributed ceremony (dkg_*), so there is
no dealer to trust either. Checked against the RFC's own test vectors in tests/test_crypto.py."""
from __future__ import annotations

import hashlib
import secrets
from dataclasses import dataclass, field

from .curve import L, ZERO, Point, base_mul, decode, enc_scalar, random_scalar, scalar

CTX = b"FROST-ED25519-SHA512-v1"


def _h(tag: bytes, m: bytes) -> int:
    return int.from_bytes(hashlib.sha512(tag + m).digest(), "little") % L


def _h1(m): return _h(CTX + b"rho", m)
def _h2(m): return _h(b"", m)  # plain Ed25519 challenge, which is why the result verifies anywhere
def _h3(m): return _h(CTX + b"nonce", m)
def _h4(m): return hashlib.sha512(CTX + b"msg" + m).digest()
def _h5(m): return hashlib.sha512(CTX + b"com" + m).digest()


class FrostError(ValueError):
    """`culprit` names the participant whose contribution was wrong, when that is known."""

    def __init__(self, why: str, culprit: int | None = None):
        super().__init__(why)
        self.culprit = culprit


@dataclass(frozen=True)
class KeyShare:
    id: int
    secret: int = field(repr=False)
    group_key: bytes
    threshold: int
    public_shares: dict[int, bytes]


@dataclass
class Nonces:
    hiding: int = field(repr=False)
    binding: int = field(repr=False)
    commitment: tuple[bytes, bytes]
    used: bool = False


def _poly(coeffs: list[int], x: int) -> int:
    r = 0
    for c in reversed(coeffs):
        r = (r * x + c) % L
    return r


def _commit_eval(commits: list[Point], x: int) -> Point:
    r = ZERO
    for c in reversed(commits):
        r = (x * r) + c
    return r


def lagrange(ids: list[int], i: int) -> int:
    if len(set(ids)) != len(ids) or i not in ids or 0 in ids:
        raise FrostError("bad signer set")
    num = den = 1
    for j in ids:
        if j != i:
            num, den = num * j % L, den * (j - i) % L
    return num * pow(den, L - 2, L) % L


# --------------------------------------------------------------------- key generation without a dealer
@dataclass
class DkgRound1:
    id: int
    commitments: list[bytes]
    proof: tuple[bytes, int]  # shows the sender knows its secret, which stops rogue-key attacks


def _pok(i: int, ctx: bytes, pub: bytes, r: bytes) -> int:
    return _h(CTX + b"dkg", i.to_bytes(2, "big") + len(ctx).to_bytes(2, "big") + ctx + pub + r)


def dkg_start(i: int, t: int, n: int, ctx: bytes) -> tuple[list[int], DkgRound1]:
    """Round 1, on phone i. Broadcast the result, keep the list secret."""
    if not (1 <= t <= n and 1 <= i <= n):
        raise FrostError("need 1 <= threshold <= members")
    coeffs = [random_scalar() for _ in range(t)]
    commits = [base_mul(c).encode() for c in coeffs]
    k = random_scalar()
    r = base_mul(k).encode()
    return coeffs, DkgRound1(i, commits, (r, (k + coeffs[0] * _pok(i, ctx, commits[0], r)) % L))


def dkg_shares(coeffs: list[int], n: int) -> dict[int, int]:
    """Round 2, on phone i: one secret number for each phone j. Send each one sealed (seal.py)."""
    return {j: _poly(coeffs, j) for j in range(1, n + 1)}


def dkg_finish(i: int, t: int, n: int, ctx: bytes, round1: list[DkgRound1], shares: dict[int, int]) -> KeyShare:
    """Check everything received and derive phone i's share. `shares[j]` is what phone j sent."""
    if sorted(p.id for p in round1) != list(range(1, n + 1)):
        raise FrostError("a member is missing")
    commits: dict[int, list[Point]] = {}
    for p in round1:
        if len(p.commitments) != t:
            raise FrostError("wrong number of commitments", p.id)
        try:
            commits[p.id] = [decode(c) for c in p.commitments]
            r = decode(p.proof[0])
        except ValueError as e:
            raise FrostError(f"bad point: {e}", p.id) from None
        if base_mul(p.proof[1]) != r + _pok(p.id, ctx, p.commitments[0], p.proof[0]) * commits[p.id][0]:
            raise FrostError("does not know its own secret (rogue key)", p.id)
    for j, s in shares.items():
        if base_mul(s) != _commit_eval(commits[j], i):
            raise FrostError("sent a share that does not match its commitments", j)
    if set(shares) != set(commits):
        raise FrostError("a share is missing")
    total = [ZERO] * t
    for c in commits.values():
        total = [a + b for a, b in zip(total, c)]
    pubs = {j: _commit_eval(total, j).encode() for j in range(1, n + 1)}
    return KeyShare(i, sum(shares.values()) % L, total[0].encode(), t, pubs)


def deal(t: int, n: int, secret: int | None = None, coeffs: list[int] | None = None) -> list[KeyShare]:
    """Trusted-dealer key generation. For tests and for recovering from a paper backup."""
    poly = [secret if secret is not None else random_scalar()] + (coeffs or [random_scalar() for _ in range(t - 1)])
    s = {i: _poly(poly, i) for i in range(1, n + 1)}
    pubs = {i: base_mul(v).encode() for i, v in s.items()}
    return [KeyShare(i, v, base_mul(poly[0]).encode(), t, pubs) for i, v in s.items()]


# --------------------------------------------------------------------- signing
def commit(share: KeyShare, rand: tuple[bytes, bytes] | None = None) -> Nonces:
    """Round 1 of signing, on each approving phone. The nonces work exactly once."""
    a, b = rand or (secrets.token_bytes(32), secrets.token_bytes(32))
    sk = enc_scalar(share.secret)
    h, d = _h3(a + sk), _h3(b + sk)
    return Nonces(h, d, (base_mul(h).encode(), base_mul(d).encode()))


def _setup(group_key: bytes, msg: bytes, commitments: dict[int, tuple[bytes, bytes]]):
    ids = sorted(commitments)
    enc = b"".join(enc_scalar(i) + commitments[i][0] + commitments[i][1] for i in ids)
    prefix = group_key + _h4(msg) + _h5(enc)
    rho = {i: _h1(prefix + enc_scalar(i)) for i in ids}
    r, each = ZERO, {}
    for i in ids:
        try:
            each[i] = decode(commitments[i][0]) + rho[i] * decode(commitments[i][1])
        except ValueError as e:
            raise FrostError(f"bad commitment: {e}", i) from None
        r = r + each[i]
    rb = r.encode()
    return ids, rho, each, rb, _h2(rb + group_key + msg)


def sign_share(share: KeyShare, nonces: Nonces, msg: bytes, commitments: dict[int, tuple[bytes, bytes]]) -> int:
    """Round 2, on each approving phone. `msg` must be shown to the relative before this runs."""
    if nonces.used:
        raise FrostError("these nonces were used already; signing twice would leak the key share")
    if commitments.get(share.id) != nonces.commitment:
        raise FrostError("my commitment was replaced")
    if len(commitments) < share.threshold:
        raise FrostError(f"needs {share.threshold} relatives, got {len(commitments)}")
    ids, rho, _, _, c = _setup(share.group_key, msg, commitments)
    nonces.used = True
    return (nonces.hiding + nonces.binding * rho[share.id] + lagrange(ids, share.id) * share.secret * c) % L


def aggregate(group_key: bytes, public_shares: dict[int, bytes], msg: bytes,
              commitments: dict[int, tuple[bytes, bytes]], shares: dict[int, int]) -> bytes:
    """Combine the answers. Any wrong share is caught and its sender is named."""
    ids, _, each, rb, c = _setup(group_key, msg, commitments)
    if set(shares) != set(ids):
        raise FrostError("an answer is missing")
    for i in ids:
        if base_mul(shares[i]) != each[i] + (c * lagrange(ids, i) % L) * decode(public_shares[i]):
            raise FrostError("gave a wrong signature share", i)
    return rb + enc_scalar(sum(shares.values()))


class Quorum:
    """All the phones in one process: used by the demo bank, the tests and the benchmarks."""

    def __init__(self, names: list[str], threshold: int, ctx: bytes = b"kinshield-family"):
        n = len(names)
        self.names = dict(enumerate(names, 1))
        started = {i: dkg_start(i, threshold, n, ctx) for i in self.names}
        sent = {i: dkg_shares(c, n) for i, (c, _) in started.items()}
        r1 = [m for _, m in started.values()]
        self.shares = {i: dkg_finish(i, threshold, n, ctx, r1, {j: sent[j][i] for j in self.names}) for i in self.names}
        self.group_key, self.threshold = self.shares[1].group_key, threshold

    def sign(self, who: list[int], msg: bytes) -> bytes:
        nonces = {i: commit(self.shares[i]) for i in who}
        coms = {i: n.commitment for i, n in nonces.items()}
        z = {i: sign_share(self.shares[i], nonces[i], msg, coms) for i in who}
        return aggregate(self.group_key, self.shares[1].public_shares, msg, coms, z)


__all__ = ["KeyShare", "Quorum", "FrostError", "commit", "sign_share", "aggregate", "deal", "dkg_start", "dkg_shares", "dkg_finish", "scalar", "Point"]
