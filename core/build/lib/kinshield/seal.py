"""Sealed family messages: HPKE (RFC 9180) with ML-KEM-768 + X25519 and ChaCha20-Poly1305.

Ed25519 only signs. Hiding a message needs key agreement, so this is the other half. The hybrid
key exchange stays safe unless BOTH X25519 and ML-KEM are broken, which protects against someone
recording messages today to open them with a quantum computer later. Messages are padded, so their
length does not tell a watcher whether the answer was yes or no."""
from __future__ import annotations

import hashlib
from dataclasses import dataclass, field

from cryptography.exceptions import InvalidTag
from cryptography.hazmat.primitives import hpke
from cryptography.hazmat.primitives.asymmetric.mlkem import MLKEM768PrivateKey, MLKEM768PublicKey
from cryptography.hazmat.primitives.asymmetric.x25519 import X25519PrivateKey, X25519PublicKey

SUITE = hpke.Suite(hpke.KEM.MLKEM768_X25519, hpke.KDF.HKDF_SHA256, hpke.AEAD.CHACHA20_POLY1305)
BLOCK = 256
MAGIC = b"KS1"


@dataclass(frozen=True)
class BoxKey:
    """64-byte ML-KEM seed + 32-byte X25519 key."""
    seed: bytes = field(repr=False)

    @classmethod
    def generate(cls) -> "BoxKey":
        return cls(MLKEM768PrivateKey.generate().private_bytes_raw() + X25519PrivateKey.generate().private_bytes_raw())

    def _keys(self):
        return MLKEM768PrivateKey.from_seed_bytes(self.seed[:64]), X25519PrivateKey.from_private_bytes(self.seed[64:])

    @property
    def public(self) -> bytes:
        m, x = self._keys()
        return m.public_key().public_bytes_raw() + x.public_key().public_bytes_raw()


def _info(context: str, public: bytes) -> bytes:
    return MAGIC + hashlib.sha256(public).digest() + context.encode()


def seal(message: bytes, public: bytes, context: str) -> bytes:
    """`context` says what the message is for (e.g. "approve:t_91"). It must match on opening."""
    n = len(message) + 4
    padded = len(message).to_bytes(4, "big") + message + bytes(-n % BLOCK)
    key = hpke.MLKEM768X25519PublicKey(MLKEM768PublicKey.from_public_bytes(public[:-32]), X25519PublicKey.from_public_bytes(public[-32:]))
    return MAGIC + SUITE.encrypt(padded, key, _info(context, public))


def unseal(box: bytes, key: BoxKey, context: str) -> bytes:
    if box[:3] != MAGIC:
        raise ValueError("not a KinShield message")
    try:
        p = SUITE.decrypt(box[3:], hpke.MLKEM768X25519PrivateKey(*key._keys()), _info(context, key.public))
    except InvalidTag:
        raise ValueError("changed in transit, or meant for someone else") from None
    n = int.from_bytes(p[:4], "big")
    if n > len(p) - 4 or any(p[4 + n:]):
        raise ValueError("bad padding")
    return p[4:4 + n]
