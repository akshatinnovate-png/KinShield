"""Family Mandate on the bank side: a held payment is released only by a family checker's signed approval.

tests/fixtures/family_js.json was made by the Rakshak app's own JavaScript (js/mandate-core.js, via
tests/make-family-fixture.cjs in that app), so these tests prove the bank accepts exactly what phones send."""
import base64
import hashlib
import json
import time
from pathlib import Path

import pytest
from cryptography.hazmat.primitives import hashes, serialization
from cryptography.hazmat.primitives.asymmetric import ec
from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PrivateKey
from cryptography.hazmat.primitives.asymmetric.utils import decode_dss_signature
from fastapi.testclient import TestClient

from sutradhar import family, web

@pytest.fixture(autouse=True)
def _unlink_family():
    """Family links change how step-ups behave (F1), so none may leak into other tests."""
    yield
    web.store._exec("DELETE FROM family_links")


FIX = json.loads((Path(__file__).parent / "fixtures" / "family_js.json").read_text())


def b64u(b: bytes) -> str:
    return base64.urlsafe_b64encode(b).rstrip(b"=").decode()


class Phone:
    """A phone's signing key, producing tokens the way js/mandate-core.js does."""

    def __init__(self, alg: str = "Ed25519"):
        self.alg = alg
        if alg == "Ed25519":
            self.k = Ed25519PrivateKey.generate()
            raw = self.k.public_key().public_bytes(serialization.Encoding.Raw, serialization.PublicFormat.Raw)
        else:
            self.k = ec.generate_private_key(ec.SECP256R1())
            raw = self.k.public_key().public_bytes(serialization.Encoding.X962, serialization.PublicFormat.UncompressedPoint)
        self.pub = b64u(raw)

    def key(self, **extra):
        return {"alg": self.alg, "pub": self.pub, **extra}

    def seal(self, t: str, body: dict) -> str:
        payload = b64u(json.dumps({"v": 1, "t": t, **body}).encode())
        msg = f"{t}.{payload}".encode()
        if self.alg == "Ed25519":
            sig = self.k.sign(msg)
        else:
            r, s = decode_dss_signature(self.k.sign(msg, ec.ECDSA(hashes.SHA256())))
            sig = r.to_bytes(32, "big") + s.to_bytes(32, "big")
        return f"{t}.{payload}.{b64u(sig)}"


def request(elder: Phone, txn: dict, **over):
    now = time.time() * 1000
    body = {"id": over.pop("id", "r" + str(time.time_ns())), "pa": txn["vpa"], "pn": "", "am": txn["amount"],
            "reasons": [{"k": "bankHold"}], "from": "Asha", "at": now, "exp": now + 30 * 60 * 1000, "bank": txn["id"], **over}
    tok = elder.seal("req", body)
    return tok, body["id"], b64u(hashlib.sha256(".".join(tok.split(".")[:2]).encode()).digest())


# ------------------------------------------------------------------ the browser's own tokens
@pytest.mark.parametrize("alg", ["Ed25519", "P256"])
def test_tokens_from_the_browser_code_verify(alg):
    f = FIX[alg]
    link = {"elder": f["elder"], "guardian": f["guardian"]}
    at = f["at"] / 1000 + 5
    yes = family.check_release(f["req"], f["yes"], link=link, txn=f["txn"], now=at)
    no = family.check_release(f["req"], f["no"], link=link, txn=f["txn"], now=at)
    assert yes == {"ok": True, "approve": True, "request_id": yes["request_id"]}
    assert no["ok"] and no["approve"] is False


def test_browser_tokens_refused_for_another_payment_or_too_late():
    f = FIX["Ed25519"]
    link = {"elder": f["elder"], "guardian": f["guardian"]}
    at = f["at"] / 1000 + 5
    assert family.check_release(f["req"], f["yes"], link=link, txn={**f["txn"], "amount": 49999}, now=at)["why"] == "amount_mismatch"
    assert family.check_release(f["req"], f["yes"], link=link, txn={**f["txn"], "vpa": "x@ybl"}, now=at)["why"] == "payee_mismatch"
    assert family.check_release(f["req"], f["yes"], link=link, txn={**f["txn"], "id": "t_other"}, now=at)["why"] == "other_payment"
    assert family.check_release(f["req"], f["yes"], link=link, txn=f["txn"], now=at + 3600)["why"] == "expired"


# ------------------------------------------------------------------ forgeries
def test_forged_and_swapped_tokens_are_refused():
    elder, guardian, scammer = Phone(), Phone("P256"), Phone()
    txn = {"id": "t1", "vpa": "safe@ybl", "amount": 50000.0}
    link = {"elder": elder.key(), "guardian": guardian.key()}
    req, rid, h = request(elder, txn)
    good = guardian.seal("dec", {"id": rid, "h": h, "ok": True, "at": 0})
    assert family.check_release(req, good, link=link, txn=txn)["ok"]
    # a scammer signs the approval
    fake = scammer.seal("dec", {"id": rid, "h": h, "ok": True, "at": 0})
    assert family.check_release(req, fake, link=link, txn=txn)["why"] == "approval_signature"
    # a scammer signs the request
    sreq, srid, sh = request(scammer, txn)
    assert family.check_release(sreq, good, link=link, txn=txn)["why"] == "request_signature"
    # "No" edited into "Yes" keeps the old signature
    no = guardian.seal("dec", {"id": rid, "h": h, "ok": False, "at": 0})
    t, p, s = no.split(".")
    body = json.loads(base64.urlsafe_b64decode(p + "==")); body["ok"] = True
    assert family.check_release(req, f"{t}.{b64u(json.dumps(body).encode())}.{s}", link=link, txn=txn)["why"] == "approval_signature"
    # an approval for a small payment reused on a big one
    small_txn = {"id": "t1", "vpa": "safe@ybl", "amount": 50000.0}
    req2, rid2, h2 = request(elder, small_txn)
    assert family.check_release(req2, good, link=link, txn=small_txn)["why"] == "not_this_request"
    assert family.check_release("garbage", good, link=link, txn=txn)["why"] == "format"


# ------------------------------------------------------------------ through the bank
def _login(client, user="asha"):
    client.get("/login")
    r = client.post("/login", data={"username": user, "password": "demo1234"}, follow_redirects=False)
    assert r.status_code in (302, 303)


def _held(user="asha", amount=25000.0):
    p = web.store._one("SELECT * FROM principals WHERE username=?", user)
    vpa = web.store._one("SELECT vpa FROM payees LIMIT 1")["vpa"]
    tid = web.store.create_txn(principal_id=p["id"], channel="browser", vpa=vpa, amount=amount, mcc=None, status="held")
    return web.store.txn(tid), p


def test_bank_releases_and_refuses_held_payments_on_family_answers():
    client = TestClient(web.app, base_url="http://bank.local")
    _login(client)
    elder, guardian = Phone(), Phone("P256")
    assert client.post("/api/family/link", json={"elder": elder.key(), "guardian": elder.key()}).status_code == 400
    r = client.post("/api/family/link", json={"elder": elder.key(), "guardian": guardian.key(name="Rohan")})
    assert r.status_code == 200 and r.json()["linked"] and r.json()["guardian"]["name"] == "Rohan"

    txn, p = _held()
    assert any(h["id"] == txn["id"] for h in client.get("/api/family").json()["held"])
    before = web.store.principal(p["id"])["balance"]
    req, rid, h = request(elder, txn)
    yes = guardian.seal("dec", {"id": rid, "h": h, "ok": True, "at": 0})
    r = client.post("/api/family/release", json={"req": req, "dec": yes})
    assert r.status_code == 200 and r.json()["txn"]["status"] == "completed"
    assert web.store.principal(p["id"])["balance"] == pytest.approx(before - txn["amount"])

    # the same approval cannot settle a second payment, nor the same one twice
    txn2, _ = _held()
    assert client.post("/api/family/release", json={"req": req, "dec": yes}).status_code == 404
    req2, rid2, h2 = request(elder, txn2, id=rid)  # reusing the request id
    yes2 = guardian.seal("dec", {"id": rid, "h": h2, "ok": True, "at": 0})
    assert client.post("/api/family/release", json={"req": req2, "dec": yes2}).status_code == 409

    # a refusal cancels it
    req3, rid3, h3 = request(elder, txn2)
    no = guardian.seal("dec", {"id": rid3, "h": h3, "ok": False, "at": 0})
    r = client.post("/api/family/release", json={"req": req3, "dec": no})
    assert r.status_code == 200 and r.json()["txn"]["status"] == "rejected"


def test_one_customer_cannot_release_anothers_payment():
    client = TestClient(web.app, base_url="http://bank.local")
    _login(client, "rahul")
    elder, guardian = Phone(), Phone()
    client.post("/api/family/link", json={"elder": elder.key(), "guardian": guardian.key()})
    txn, _ = _held("asha")
    req, rid, h = request(elder, txn)
    yes = guardian.seal("dec", {"id": rid, "h": h, "ok": True, "at": 0})
    assert client.post("/api/family/release", json={"req": req, "dec": yes}).status_code == 404
    assert web.store.txn(txn["id"])["status"] == "held"


def test_linked_family_turns_a_step_up_into_a_family_hold():
    client = TestClient(web.app, base_url="http://bank.local")
    _login(client)
    elder, guardian = Phone(), Phone()
    client.post("/api/family/link", json={"elder": elder.key(), "guardian": guardian.key(name="Rohan")})
    p = web.store._one("SELECT * FROM principals WHERE username='asha'")
    t, _ = _held()
    d = {"decision_id": "d-f1-test", "action": "step_up", "reason_codes": ["M0: no mandate"], "session_id": None}
    import asyncio
    asyncio.run(web.apply_decision(d, t["id"], p["id"]))
    assert d["action"] == "hold" and d["reason_codes"][0].startswith("F1: held for Rohan")
    assert web.store.txn(t["id"])["status"] == "held"


def test_a_new_checker_waits_a_day_and_the_old_one_stays_in_charge():
    """A scammer on the phone says: "add my officer as your checker, he will approve it"."""
    client = TestClient(web.app, base_url="http://bank.local")
    _login(client)
    link = lambda e, g=None, **m: client.post("/api/family/link", json={"elder": e.key(), "guardian": g.key(name=m["name"])} if g else m).json()  # noqa: E731
    asha, new_phone, rohan, officer = Phone(), Phone(), Phone(), Phone()
    pid = web.store._one("SELECT id FROM principals WHERE username='asha'")["id"]
    assert link(asha, rohan, name="Rohan")["next"] is None
    got = link(asha, officer, name="Officer")
    assert got["guardian"]["name"] == "Rohan" and got["next"]["name"] == "Officer"
    assert link(asha, officer, name="Officer")["next"]["at"] == got["next"]["at"]  # asking again changes nothing
    assert link(asha, keep=True)["next"] is None
    assert link(new_phone, rohan, name="Rohan")["elder"]["pub"] == new_phone.key()["pub"]  # same checker, customer's new phone: at once
    assert link(asha, unlink=True)["linked"] and web.store.family_link(pid)["next"]["link"] is None  # removing waits too
    now = time.time()
    link(asha, officer, name="Officer")
    assert web.store.family_link(pid, now + 86000)["guardian"]["name"] == "Rohan"
    assert web.store.family_link(pid, now + 86500)["guardian"]["name"] == "Officer"


def test_family_api_needs_a_login():
    client = TestClient(web.app, base_url="http://bank.local")
    assert client.get("/api/family").status_code in (401, 403)
