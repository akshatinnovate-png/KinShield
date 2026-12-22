"""Signatures. Everyday tokens use Ed25519. Evidence that must hold up for years also carries ML-DSA-65
(FIPS 204), and BOTH must verify, so a later break of either one does not let anyone forge old records."""
from __future__ import annotations

import hashlib
from dataclasses import dataclass, field

from cryptography.exceptions import InvalidSignature
from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PrivateKey, Ed25519PublicKey
from cryptography.hazmat.primitives.asymmetric.mldsa import MLDSA65PrivateKey, MLDSA65PublicKey


@dataclass(frozen=True)
class Key:
    seed: bytes = field(repr=False)

    @classmethod
    def generate(cls) -> "Key":
        return cls(Ed25519PrivateKey.generate().private_bytes_raw())

    @property
    def public(self) -> bytes:
        return Ed25519PrivateKey.from_private_bytes(self.seed).public_key().public_bytes_raw()

    def sign(self, domain: str, msg: bytes) -> bytes:
        return Ed25519PrivateKey.from_private_bytes(self.seed).sign(_dom(domain, msg))


def _dom(domain: str, msg: bytes) -> bytes:
    """Domain separation: a signature made for one purpose is useless for any other."""
    return b"kinshield/" + domain.encode() + b"\0" + msg


def verify(public: bytes, domain: str, msg: bytes, sig: bytes) -> bool:
    try:
        Ed25519PublicKey.from_public_bytes(public).verify(sig, _dom(domain, msg))
        return True
    except (InvalidSignature, ValueError):
        return False


@dataclass(frozen=True)
class HybridKey:
    seed: bytes = field(repr=False)  # 64 bytes

    @classmethod
    def generate(cls) -> "HybridKey":
        return cls(Ed25519PrivateKey.generate().private_bytes_raw() + MLDSA65PrivateKey.generate().private_bytes_raw())

    @property
    def public(self) -> bytes:
        return Key(self.seed[:32]).public + MLDSA65PrivateKey.from_seed_bytes(self.seed[32:]).public_key().public_bytes_raw()

    @property
    def id(self) -> str:
        return hashlib.sha256(self.public).hexdigest()[:16]

    def sign(self, domain: str, msg: bytes) -> bytes:
        return Key(self.seed[:32]).sign(domain, msg) + MLDSA65PrivateKey.from_seed_bytes(self.seed[32:]).sign(_dom(domain, msg))


def verify_hybrid(public: bytes, domain: str, msg: bytes, sig: bytes) -> bool:
    if not verify(public[:32], domain, msg, sig[:64]):
        return False
    try:
        MLDSA65PublicKey.from_public_bytes(public[32:]).verify(sig[64:], _dom(domain, msg))
        return True
    except (InvalidSignature, ValueError):
        return False
