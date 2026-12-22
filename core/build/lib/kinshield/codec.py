"""Canonical JSON and base64url. One value has exactly one encoding, so signatures cannot be replayed in another shape."""
import base64
import json


def b64(b: bytes) -> str:
    return base64.urlsafe_b64encode(b).rstrip(b"=").decode()


def unb64(s: str) -> bytes:
    b = base64.b64decode(s + "=" * (-len(s) % 4), altchars=b"-_", validate=True)
    if b64(b) != s:
        raise ValueError("not canonical base64url")
    return b


def canon(obj) -> bytes:
    _check(obj)
    return json.dumps(obj, sort_keys=True, separators=(",", ":"), ensure_ascii=False, allow_nan=False).encode()


def _check(o) -> None:
    if isinstance(o, float):
        raise TypeError("no floats in signed data: use integer paise")
    if isinstance(o, dict):
        for k, v in o.items():
            if not isinstance(k, str):
                raise TypeError("keys must be text")
            _check(v)
    elif isinstance(o, (list, tuple)):
        for v in o:
            _check(v)
