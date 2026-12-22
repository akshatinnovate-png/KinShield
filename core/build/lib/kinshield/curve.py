"""Edwards25519 and ristretto255 group arithmetic, written from RFC 8032, RFC 9496 and RFC 9380.

Used only for the two protocols no maintained Python library offers: FROST threshold signing (frost.py)
and oblivious lookup (oprf.py). Ordinary signing and encryption use the `cryptography` package.
Python integers are not constant time, so run these on a device its owner controls, not on a
shared host where someone could time them."""
from __future__ import annotations

import hashlib
import secrets

P = 2**255 - 19
L = 2**252 + 27742317777372353535851937790883648493
D = -121665 * pow(121666, P - 2, P) % P
D2 = 2 * D % P
I = pow(2, (P - 1) // 4, P)


class Point:
    """Extended coordinates (X:Y:Z:T), complete addition law."""
    __slots__ = ("x", "y", "z", "t")

    def __init__(self, x, y, z=1, t=None):
        self.x, self.y, self.z, self.t = x, y, z, x * y % P if t is None else t

    def __add__(self, o: "Point") -> "Point":
        a = (self.y - self.x) * (o.y - o.x) % P
        b = (self.y + self.x) * (o.y + o.x) % P
        c = self.t * D2 * o.t % P
        d = 2 * self.z * o.z % P
        e, f, g, h = b - a, d - c, d + c, b + a
        return Point(e * f % P, g * h % P, f * g % P, e * h % P)

    def double(self) -> "Point":
        a, b, c = self.x * self.x % P, self.y * self.y % P, 2 * self.z * self.z % P
        h = a + b
        e = h - (self.x + self.y) ** 2 % P
        g = a - b
        f = c + g
        return Point(e * f % P, g * h % P, f * g % P, e * h % P)

    def __neg__(self) -> "Point":
        return Point(-self.x % P, self.y, self.z, -self.t % P)

    def __sub__(self, o: "Point") -> "Point":
        return self + -o

    def __rmul__(self, k: int) -> "Point":
        """4-bit fixed window."""
        k %= 8 * L
        table = [ZERO, self]
        for _ in range(14):
            table.append(table[-1] + self)
        r = ZERO
        for shift in range((max(k.bit_length(), 1) + 3) // 4 * 4 - 4, -4, -4):
            r = r.double().double().double().double()
            r = r + table[(k >> shift) & 15]
        return r

    def __eq__(self, o) -> bool:
        return isinstance(o, Point) and (self.x * o.z - o.x * self.z) % P == 0 and (self.y * o.z - o.y * self.z) % P == 0

    __hash__ = None

    def encode(self) -> bytes:
        zi = pow(self.z, P - 2, P)
        x, y = self.x * zi % P, self.y * zi % P
        return (y | (x & 1) << 255).to_bytes(32, "little")


ZERO = Point(0, 1)


def decode(b: bytes, *, prime_order: bool = True) -> Point:
    """Decode a compressed point. Rejects non-canonical and (by default) small-order or mixed-order points."""
    if len(b) != 32:
        raise ValueError("a point is 32 bytes")
    n = int.from_bytes(b, "little")
    sign, y = n >> 255, n & (1 << 255) - 1
    if y >= P:
        raise ValueError("not canonical")
    u, v = (y * y - 1) % P, (D * y * y + 1) % P
    x = u * pow(v, 3, P) * pow(u * pow(v, 7, P), (P - 5) // 8, P) % P
    if (v * x * x - u) % P:
        x = x * I % P
        if (v * x * x - u) % P:
            raise ValueError("not on the curve")
    if x == 0 and sign:
        raise ValueError("not canonical")
    if x & 1 != sign:
        x = P - x
    p = Point(x, y)
    if prime_order and (p == ZERO or not _in_subgroup(p)):
        raise ValueError("not a prime-order point")
    return p


def _in_subgroup(p: Point) -> bool:
    r, q = ZERO, p
    k = L
    while k:
        if k & 1:
            r = r + q
        q, k = q.double(), k >> 1
    return r == ZERO


BASE = decode((4 * pow(5, P - 2, P) % P).to_bytes(32, "little"), prime_order=False)
_BASE_TABLE: list[list[Point]] = []


def base_mul(k: int) -> Point:
    """k*B with a lazily built radix-16 table: about 6 times faster than the general ladder."""
    if not _BASE_TABLE:
        q = BASE
        for _ in range(64):
            row = [ZERO]
            for _ in range(15):
                row.append(row[-1] + q)
            _BASE_TABLE.append(row)
            q = row[-1] + q
    k %= L
    r = ZERO
    for row in _BASE_TABLE:
        if k & 15:
            r = r + row[k & 15]
        k >>= 4
    return r


def scalar(b: bytes) -> int:
    n = int.from_bytes(b, "little")
    if len(b) != 32 or n >= L:
        raise ValueError("not a canonical scalar")
    return n


def enc_scalar(k: int) -> bytes:
    return (k % L).to_bytes(32, "little")


def random_scalar() -> int:
    return secrets.randbelow(L - 1) + 1


# --------------------------------------------------------------------- ristretto255 (RFC 9496)
def _neg(x: int) -> bool:
    return bool(x % P & 1)


def _abs(x: int) -> int:
    x %= P
    return P - x if x & 1 else x


def _sqrt_ratio(u: int, v: int) -> tuple[bool, int]:
    r = u * pow(v, 3, P) * pow(u * pow(v, 7, P), (P - 5) // 8, P) % P
    c, u = v * r * r % P, u % P
    ok, flipped, flipped_i = c == u, c == -u % P, c == -u * I % P
    if flipped or flipped_i:
        r = r * I % P
    return ok or flipped, _abs(r)


INV_SQRT_A_D = _sqrt_ratio(1, -1 - D)[1]
SQRT_AD_1 = 25063068953384623474111414158702152701244531502492656460079210482610430750235
ONE_D_SQ = (1 - D * D) % P
D_ONE_SQ = (D - 1) ** 2 % P


def r_encode(p: Point) -> bytes:
    u1, u2 = (p.z + p.y) * (p.z - p.y) % P, p.x * p.y % P
    _, inv = _sqrt_ratio(1, u1 * u2 * u2)
    d1, d2 = inv * u1 % P, inv * u2 % P
    zi = d1 * d2 * p.t % P
    if _neg(p.t * zi):
        x, y, d = p.y * I % P, p.x * I % P, d1 * INV_SQRT_A_D % P
    else:
        x, y, d = p.x, p.y, d2
    if _neg(x * zi):
        y = -y % P
    return _abs(d * (p.z - y)).to_bytes(32, "little")


def r_decode(b: bytes) -> Point:
    s = int.from_bytes(b, "little")
    if len(b) != 32 or s >= P or s & 1:
        raise ValueError("not a ristretto element")
    ss = s * s % P
    u1, u2 = (1 - ss) % P, (1 + ss) % P
    v = (-(D * u1 * u1) - u2 * u2) % P
    ok, inv = _sqrt_ratio(1, v * u2 * u2)
    dx = inv * u2 % P
    x = _abs(2 * s * dx)
    y = u1 * inv * dx * v % P
    t = x * y % P
    if not ok or _neg(t) or y == 0:
        raise ValueError("not a ristretto element")
    return Point(x, y, 1, t)


def r_equal(a: Point, b: Point) -> bool:
    return (a.x * b.y - a.y * b.x) % P == 0 or (a.y * b.y - a.x * b.x) % P == 0


def _elligator(t: int) -> Point:
    r = I * t * t % P
    u = (r + 1) * ONE_D_SQ % P
    v = (-1 - r * D) * (r + D) % P
    ok, s = _sqrt_ratio(u, v)
    c = -1
    if not ok:
        s, c = -_abs(s * t) % P, r
    n = (c * (r - 1) * D_ONE_SQ - v) % P
    w0, w1, w2, w3 = 2 * s * v % P, n * SQRT_AD_1 % P, (1 - s * s) % P, (1 + s * s) % P
    return Point(w0 * w3 % P, w2 * w1 % P, w1 * w3 % P, w0 * w2 % P)


def r_from_uniform(b: bytes) -> Point:
    mask = (1 << 255) - 1
    return _elligator(int.from_bytes(b[:32], "little") & mask) + _elligator(int.from_bytes(b[32:64], "little") & mask)


def expand_xmd(msg: bytes, dst: bytes, n: int) -> bytes:
    """RFC 9380 expand_message_xmd with SHA-512."""
    ell = (n + 63) // 64
    dp = dst + bytes([len(dst)])
    b0 = hashlib.sha512(bytes(128) + msg + n.to_bytes(2, "big") + b"\0" + dp).digest()
    b = hashlib.sha512(b0 + b"\1" + dp).digest()
    out = b
    for i in range(2, ell + 1):
        b = hashlib.sha512(bytes(x ^ y for x, y in zip(b0, b)) + bytes([i]) + dp).digest()
        out += b
    return out[:n]
