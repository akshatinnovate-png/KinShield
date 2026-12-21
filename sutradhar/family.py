"""Family Mandate, bank side: release a held payment only on a family member's signed approval.

The customer's phone (the Rakshak app) and a family checker's phone exchange signed links:
  req  the customer's phone asks to make one payment          signed by the customer's key
  dec  the checker approves or refuses exactly that request   signed by the checker's key
Token format (shared with js/mandate-core.js): "<type>.<base64url JSON>.<base64url signature>",
where the signature covers "<type>.<base64url JSON>". Keys are Ed25519, or ECDSA P-256 with a raw
r||s signature (what WebCrypto produces) on browsers without Ed25519.

The bank does not take the phone's word for it: it checks both signatures against keys the
customer registered, that the request names this exact payment, that it is in time, that the
approval answers this request (by hash) and that the request was never used before."""
from __future__ import annotations

import hashlib
import json
import re
import time

from cryptography.exceptions import InvalidSignature
from cryptography.hazmat.primitives import hashes
from cryptography.hazmat.primitives.asymmetric import ec
from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PublicKey
from cryptography.hazmat.primitives.asymmetric.utils import encode_dss_signature

from .crypto.keys import b64u, b64u_dec

VERSION = 1
ALGS = ("Ed25519", "P256")
_TOKEN = re.compile(r"^(inv|acc|req|dec)\.([\w-]+)\.([\w-]+)$")
_PUB = re.compile(r"^[\w-]{40,100}$")


def open_token(token: str) -> dict | None:
    m = _TOKEN.match(str(token or "").strip())
    if not m:
        return None
    try:
        body = json.loads(b64u_dec(m.group(2)))
    except (ValueError, TypeError):
        return None
    if not isinstance(body, dict) or body.get("t") != m.group(1) or body.get("v") != VERSION:
        return None
    return {"type": m.group(1), "body": body, "signed": f"{m.group(1)}.{m.group(2)}", "sig": m.group(3)}


def verify(alg: str, pub: str, message: str, sig: str) -> bool:
    try:
        raw_pub, raw_sig = b64u_dec(pub), b64u_dec(sig)
        if alg == "Ed25519":
            Ed25519PublicKey.from_public_bytes(raw_pub).verify(raw_sig, message.encode())
        elif alg == "P256":
            if len(raw_sig) != 64:
                return False
            key = ec.EllipticCurvePublicKey.from_encoded_point(ec.SECP256R1(), raw_pub)
            der = encode_dss_signature(int.from_bytes(raw_sig[:32], "big"), int.from_bytes(raw_sig[32:], "big"))
            key.verify(der, message.encode(), ec.ECDSA(hashes.SHA256()))
        else:
            return False
        return True
    except (InvalidSignature, ValueError, TypeError):
        return False


def request_hash(env: dict) -> str:
    return b64u(hashlib.sha256(env["signed"].encode()).digest())


def valid_key(k: dict | None) -> bool:
    return bool(k) and k.get("alg") in ALGS and bool(_PUB.match(str(k.get("pub", ""))))


def check_release(req_token: str, dec_token: str, *, link: dict, txn: dict, now: float | None = None) -> dict:
    """Decide whether a (request, decision) pair may settle or cancel `txn`.

    link: {"elder": {alg, pub}, "guardian": {alg, pub, name}} as the customer registered it.
    Returns {"ok": True, "approve": bool, "request_id": str} or {"ok": False, "why": code}.
    Nonce consumption is left to the caller, after this returns ok."""
    now_ms = (now if now is not None else time.time()) * 1000
    req, dec = open_token(req_token), open_token(dec_token)
    if not req or req["type"] != "req" or not dec or dec["type"] != "dec":
        return {"ok": False, "why": "format"}
    e, g = link["elder"], link["guardian"]
    if not verify(e["alg"], e["pub"], req["signed"], req["sig"]):
        return {"ok": False, "why": "request_signature"}
    if not verify(g["alg"], g["pub"], dec["signed"], dec["sig"]):
        return {"ok": False, "why": "approval_signature"}
    r, d = req["body"], dec["body"]
    if r.get("bank") != txn["id"]:
        return {"ok": False, "why": "other_payment"}
    if str(r.get("pa", "")).strip().lower() != str(txn["vpa"]).lower():
        return {"ok": False, "why": "payee_mismatch"}
    try:
        if abs(float(r.get("am")) - float(txn["amount"])) > 0.005:
            return {"ok": False, "why": "amount_mismatch"}
        if now_ms > float(r.get("exp")):
            return {"ok": False, "why": "expired"}
    except (TypeError, ValueError):
        return {"ok": False, "why": "format"}
    if d.get("id") != r.get("id") or d.get("h") != request_hash(req):
        return {"ok": False, "why": "not_this_request"}
    return {"ok": True, "approve": d.get("ok") is True, "request_id": str(r["id"])}


WHY = {
    "format": "These are not RakshaSutra family links.",
    "request_signature": "The request was not signed by this customer's registered phone.",
    "approval_signature": "The approval was not signed by the registered family checker.",
    "other_payment": "The approval is for a different payment.",
    "payee_mismatch": "The approval names a different payee.",
    "amount_mismatch": "The approval names a different amount.",
    "expired": "The family request has expired. Ask again.",
    "not_this_request": "The answer does not match the request it claims to answer.",
    "used": "This family approval was already used.",
}
