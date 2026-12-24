"""What a bank's own auditor would try: a rogue employee, a rewritten history, a stolen backup, an outage, an erased customer."""
import json
import sqlite3
import time

import httpx
import pytest
from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PrivateKey
from fastapi.testclient import TestClient

from kinshield import backup as B
from kinshield import cli
from kinshield.client import Client
from kinshield.codec import b64, unb64
from kinshield.engine import DAY, BadRequest, Engine, change_message, family_message
from kinshield.server import create, rotate_log
from kinshield.signer import HybridKey
from kinshield.translog import canon, sealed_leaf, verify_receipt, verify_with, verify_witness
from test_ring import NAMES, Net, leaks

NOW = 1.8e9
THREAT = [{"from": "stranger", "name": "call", "text": "CBI here, pay mule@ybl"}]
pay = lambda who="asha", pa="mule@ybl", paise=5_000_000, **m: {"owner": who, "pay": {"pa": pa, "paise": paise}, **m}  # noqa: E731


def person():
    k = Ed25519PrivateKey.generate()
    return k, b64(k.public_key().public_bytes_raw())


@pytest.fixture
def e(tmp_path):
    e = Engine(tmp_path / "e", HybridKey.generate(), on_event=lambda k, b: e.told.append((k, b)))
    e.told, (e.fam, e.fam_pub) = [], person()
    e.enrol("asha", family_key=e.fam_pub, saved=[{"pa": "milk@ybl", "pn": "Milk"}], now=NOW)
    return e


# ---------------------------------------------------------------- the rogue employee
def test_an_employee_cannot_swap_the_family_key_and_approve(e):
    thief, pub = person()
    e.enrol("asha", family_key=pub, via="desk-7", now=NOW)
    h = e.decide(pay(sources=THREAT, on_call=True), now=NOW + 60)["hold"]
    with pytest.raises(BadRequest, match="not signed by the family"):
        e.answer(h["id"], "approve", thief.sign(family_message(h | {"verdict": "approve"})), now=NOW + 90)
    assert e.answer(h["id"], "refuse", e.fam.sign(family_message(h | {"verdict": "refuse"})), now=NOW + 90)["state"] == "refused"  # the real family still can
    kind, said = e.told[0]
    assert kind == "owner.changed" and said["changed"] == ["family_key"] and said["from"] == NOW + DAY  # the customer hears about it a day before
    assert e.log.entry(0)["via"] == "desk-7"  # and the log names the key that did it
    assert e.owner("asha", NOW + DAY + 1)["family_key"] == pub  # an honest change does happen


def test_the_family_can_cancel_or_hurry_a_change(e):
    _, pub = person()
    e.enrol("asha", family_key=pub, now=NOW)
    e.enrol("asha", family_key=e.fam_pub, now=NOW + 5)  # put the old one back
    assert e.owner("asha", NOW + 9 * DAY)["family_key"] == e.fam_pub
    new = {"family_key": pub}
    with pytest.raises(BadRequest):
        e.enrol("asha", family_key=pub, proof=b64(person()[0].sign(change_message("asha", new))), now=NOW)
    e.enrol("asha", family_key=pub, proof=b64(e.fam.sign(change_message("asha", new))), now=NOW)
    assert e.owner("asha", NOW)["family_key"] == pub


def test_erasing_and_adding_again_is_no_shortcut(e):
    e.erase("asha", now=NOW)
    e.enrol("asha", family_key=person()[1], now=NOW + 1)
    assert e.owner("asha", NOW + 2)["family_key"] is None and e.owner("asha", NOW + 2 + DAY)["family_key"]


def test_add_me_as_a_beneficiary_first(e):
    """Banks trust saved payees, so scammers ask to be saved first."""
    before = e.decide(pay(on_call=True), now=NOW)["act"]
    both = [{"pa": "milk@ybl"}, {"pa": "mule@ybl", "pn": "Officer"}]
    e.enrol("asha", family_key=e.fam_pub, saved=both, now=NOW)
    assert e.decide(pay(on_call=True), now=NOW + 60)["act"] == before != "pay"
    e.enrol("asha", family_key=e.fam_pub, saved=both, now=NOW + 3600)  # sending the list again neither restarts nor skips the wait
    trust = lambda t: [s["pa"] for s in e.owner("asha", t)["saved"] if t - s["at"] >= DAY]  # noqa: E731
    assert trust(NOW + 3600) == ["milk@ybl"] and trust(NOW + DAY) == ["milk@ybl", "mule@ybl"]


def test_a_picture_nobody_could_read_makes_a_new_payee_worth_a_question(e):
    e.enrol("asha", family_key=e.fam_pub, saved=[{"pa": "milk@ybl", "pn": "Milk"}], now=NOW)
    blur = {"sources": [{"from": "stranger", "kind": "photo", "unread": True}]}
    ask = lambda pa, **m: e.decide(pay(pa=pa, paise=150_000, **m), now=NOW)["act"]  # noqa: E731
    assert ask("lucky.draw@ybl") == "pay" and ask("lucky.draw@ybl", **blur) == "ask" and ask("milk@ybl", **blur) == "pay"
    with pytest.raises(ValueError):  # words that are simply missing are still an error
        e.decide(pay(sources=[{"from": "stranger", "kind": "page"}]), now=NOW)


# ---------------------------------------------------------------- keys
@pytest.fixture
def web(tmp_path):
    app = create(tmp_path / "s")
    with TestClient(app) as c:
        c.s, c.dir = app.state.ks, tmp_path / "s"
        c.as_ = lambda k: {"Authorization": f"Bearer {k}"}
        c.admin = c.as_(c.s.fresh_key)
        c.put("/v1/owners", json={"id": "asha"}, headers=c.admin)
        yield c


def test_each_key_opens_only_its_own_door(web):
    k = {r: web.as_(web.post("/v1/keys", json={"name": r + "-1", "role": r}, headers=web.admin).json()["key"]) for r in ("pay", "desk")}
    d = web.post("/v1/decisions", json=pay(), headers=k["pay"]).json()["id"]
    assert web.post("/v1/decisions", json=pay(), headers=k["desk"]).status_code == 403
    for r in k:
        assert web.put("/v1/owners", json={"id": "asha", "family_key": person()[1]}, headers=k[r]).status_code == 403
        assert web.delete("/v1/owners/asha", headers=k[r]).status_code == 403 and web.get("/v1/keys", headers=k[r]).status_code == 403
        assert web.get(f"/v1/decisions/{d}/receipt", headers=k[r]).status_code == 200
    assert web.delete("/v1/keys/first", headers=web.admin).status_code == 422  # never locked out
    web.delete("/v1/keys/pay-1?in_hours=1", headers=web.admin)
    assert web.post("/v1/decisions", json=pay(), headers=k["pay"]).status_code == 200  # time to move over
    assert web.s.access.who(k["pay"]["Authorization"][7:], now=time.time() + 3601) is None
    raw = b"".join(p.read_bytes() for p in web.dir.rglob("*") if p.is_file())
    assert not any(h["Authorization"][7:].encode() in raw for h in [*k.values(), web.admin])


def test_old_receipts_outlive_the_log_key(web, tmp_path, capsys):
    did = web.post("/v1/decisions", json=pay(), headers=web.admin).json()["id"]
    old_r, pinned = web.s.engine.receipt(did), web.s.key.public
    rotate_log(web.dir); rotate_log(web.dir)
    with TestClient(create(web.dir)) as c:
        wk = c.get("/.well-known/kinshield.json").json()
        new_r = c.get(f"/v1/decisions/{did}/receipt", headers=web.admin).json()
        assert not verify_receipt(new_r, pinned)
        assert verify_with(new_r, pinned, wk["key_changes"]) and verify_with(old_r, pinned, wk["key_changes"])
        (tmp_path / "wk").write_text(json.dumps(wk)); (tmp_path / "r").write_text(json.dumps(old_r))
        assert cli.main(["verify", str(tmp_path / "r"), "--key", str(tmp_path / "wk")]) == 0
        # a stranger's key, and a stolen old key used after the change
        forged = wk["key_changes"][:1] + [wk["key_changes"][1] | {"new": b64(HybridKey.generate().public)}]
        assert not verify_with(new_r, pinned, forged)
        late = json.loads(json.dumps(old_r)); web.s.engine.log.key = web.s.key
        late["head"] = web.s.engine.log.head(now=time.time() + 99)
        assert verify_receipt(late | {"path": [b64(p) for p in web.s.engine.log.inclusion(old_r["index"], late["head"]["size"])]}, pinned)
        assert not verify_with(late, pinned, wk["key_changes"])


# ---------------------------------------------------------------- the erased customer
def test_erased_means_erased_and_proofs_still_hold(web):
    web.put("/v1/owners", json={"id": "ravi-7731"}, headers=web.admin)
    d1 = web.post("/v1/decisions", json=pay("ravi-7731", "ravis.secret@ybl", sources=THREAT, on_call=True), headers=web.admin | {"Idempotency-Key": "k1"}).json()["id"]
    d2 = web.post("/v1/decisions", json=pay(), headers=web.admin).json()["id"]
    his = web.s.engine.receipt(d1)
    disk = lambda: b"".join(p.read_bytes() for p in web.dir.rglob("*") if p.is_file())  # noqa: E731
    assert b"ravi-7731" in disk() and b"ravis.secret" in disk()
    assert web.delete("/v1/owners/ravi-7731", headers=web.admin).json()["erased_entries"] == 1
    assert b"ravi-7731" not in disk() and b"ravis.secret" not in disk()
    pk = web.s.key.public
    assert verify_receipt(his, pk) and verify_receipt(web.s.engine.receipt(d2), pk) and web.s.engine.log.check() == []
    assert web.get(f"/v1/decisions/{d1}/receipt", headers=web.admin).status_code == 422
    assert web.s.engine.log.entry(web.s.engine.log.size - 1)["t"] == "erased"  # that it happened is on record, who it was is not
    # without the salt, guessing who paid whom cannot be confirmed from the public leaf
    assert web.s.engine.log.leaf(his["index"]) != sealed_leaf(his["entry"], b"\0" * 32) and b"ravi" not in web.s.engine.log.leaf(his["index"])


def test_logs_from_before_still_work(tmp_path):
    from kinshield.translog import Log, leaf_hash
    log = Log(tmp_path / "l", HybridKey.generate())
    body = canon({"t": "decision", "id": "d_old", "ts": 1})
    log.db.execute("INSERT INTO leaf VALUES(0,?)", (body,)); log.db.execute("INSERT INTO node VALUES(0,0,?)", (leaf_hash(body),))
    log.append({"t": "new"})
    assert all(verify_receipt(log.receipt(i), log.key.public) for i in (0, 1)) and log.check() == []


# ---------------------------------------------------------------- the backup
def test_backup_opens_only_with_the_passphrase_and_comes_back_whole(web, tmp_path):
    did = web.post("/v1/decisions", json=pay(), headers=web.admin).json()["id"]
    f, word = tmp_path / "b", "correct horse battery"
    B.backup(web.dir, f, word)
    raw = f.read_bytes()
    assert b"asha" not in raw and b"api_sha256" not in raw and f.stat().st_mode & 0o77 == 0
    with pytest.raises(ValueError, match="wrong passphrase"):
        B.restore(f, tmp_path / "x", "correct horse staple")
    (tmp_path / "cut").write_bytes(raw[:-9] + bytes([raw[-9] ^ 1]) + raw[-8:])
    with pytest.raises(ValueError, match="changed"):
        B.restore(tmp_path / "cut", tmp_path / "x", word)
    with pytest.raises(ValueError, match="empty"):
        B.restore(f, web.dir, word)
    r = B.restore(f, tmp_path / "new", word)
    assert r["problems"] == [] and r["entries"] == web.s.engine.log.size
    with TestClient(create(tmp_path / "new")) as c:
        assert c.get("/healthz").json()["ok"] and verify_receipt(c.get(f"/v1/decisions/{did}/receipt", headers=web.admin).json(), web.s.key.public)
        assert c.post("/v1/decisions", json=pay(), headers=web.admin).status_code == 200


@pytest.mark.parametrize("sql", ["UPDATE open SET body=replace(body,'5000000','50')", "DELETE FROM leaf WHERE i=0", "UPDATE node SET h=zeroblob(32) WHERE level=1"])
def test_editing_the_database_is_noticed(web, sql):
    for _ in range(3):
        web.post("/v1/decisions", json=pay(), headers=web.admin)
    assert B.check(web.dir)["problems"] == []
    x = sqlite3.connect(str(web.dir / "log.db")); x.execute(sql); x.commit(); x.close()
    assert B.check(web.dir)["problems"]


# ---------------------------------------------------------------- the outage
def test_when_kinshield_is_down_payments_go_on_but_not_unprotected():
    calls, up = [], [False]

    def host(r):
        calls.append(1)
        if not up[0]:
            raise httpx.ReadTimeout("slow")
        return httpx.Response(200, json={"id": "d_1", "act": "ask"})
    c = Client("http://x", "k", rest=.3, http=httpx.Client(base_url="http://x", transport=httpx.MockTransport(host)))
    small, big = pay(paise=50_000), pay()
    assert c.decide(small, known=True)["act"] == "pay" and c.decide(small)["act"] == "ask" and c.decide(big, known=True)["act"] == "ask"
    assert c.decide(small | {"on_call": True}, known=True)["act"] == "family" and c.decide(small | {"by": "ai"}, known=True)["act"] == "family"
    n = len(calls)
    assert all(c.decide(small, known=True)["down"] == "not answering" for _ in range(200)) and len(calls) == n  # nobody waits for a dead service
    up[0] = True; time.sleep(.35)
    assert "down" not in c.decide(big) and c.fails == 0


def test_a_wrong_key_is_an_error_not_an_outage(web):
    c = Client("http://x", "k", http=web)
    web.headers["Authorization"] = "Bearer wrong"
    with pytest.raises(ValueError, match="401"):
        c.decide(pay())


def test_health_says_no_when_it_cannot_decide(web):
    assert web.get("/healthz").status_code == 200
    web.s.engine.db.close()
    assert web.get("/healthz").status_code == 503


# ---------------------------------------------------------------- the bank that rewrites its history
@pytest.fixture
def circle(tmp_path):
    net = Net(tmp_path / "ring")
    net.rounds()
    net.e = {n: Engine(tmp_path / n, HybridKey.generate()) for n in NAMES}
    for n, e in net.e.items():
        e.enrol("asha.verma"); net[n].watch(e.log, [])
        net.ids = [e.decide(pay("asha.verma", "mule.1@ybl"))["id"] for _ in range(3)]
    net.rounds(1)
    return net


def test_other_banks_countersign_and_a_receipt_carries_it(circle):
    e, keys = circle.e["East"], circle["East"].keys
    r = e.receipt(circle.ids[0])
    assert verify_receipt(r, e.log.key.public) and verify_witness(r, "East", keys, need=2) == ["North", "South"]
    assert verify_witness(r, "North", keys, need=2) == []  # their signature names whose log it was
    r["witness"] = r["witness"][:1] * 2
    assert verify_witness(r, "East", keys, need=2) == []  # one bank twice is one bank
    assert not leaks(b"\n".join(w for _, w in circle.wire), "mule.1", "asha.verma")


def test_a_rewritten_history_is_refused_for_good(circle, tmp_path):
    old = circle.e["East"]
    fake = Engine(tmp_path / "fake", old.log.key); fake.enrol("asha")
    for _ in range(6):
        did = fake.decide(pay(paise=100))["id"]  # same key, a kinder story
    circle["East"].watch(fake.log, []); circle.rounds(1)
    assert fake.log.witnessed is None and circle["North"].status()["changed_history"] == ["East"]
    assert verify_witness(fake.receipt(did), "East", circle["East"].keys) == []
    circle["East"].watch(old.log, []); old.log.witnessed = None; circle.rounds(1)
    assert old.log.witnessed is None and "changed its history" in circle["East"].status()["not_witnessed"]["North"]
    proof = json.loads(circle["North"].db.execute("SELECT broken FROM watched WHERE bank='East'").fetchone()[0])
    assert proof["before"]["sig"] and proof["after"]["sig"]  # both signed by East: evidence anyone can check


def test_a_new_log_key_needs_the_old_ones_signature(circle):
    from kinshield.translog import hand_over
    log, node = circle.e["East"].log, circle["East"]
    was, new = log.key, HybridKey.generate()
    log.key = new; log.append({"t": "x"}); log.witnessed = None
    circle.rounds(1)
    assert log.witnessed is None
    node.watch(log, [hand_over(was, new)]); circle.rounds(1)
    assert len(log.witnessed["by"]) == 2 and circle["North"].status()["changed_history"] == []
    assert unb64(log.witnessed["head"]["sig"])


def test_one_bank_away_does_not_stop_the_others(circle):
    circle.down.add("South"); log = circle.e["East"].log; log.append({"t": "x"})
    circle["East"].tick()
    assert [w["bank"] for w in log.witnessed["by"]] == ["North"] and log.witnessed["head"]["size"] == log.size
    circle.down.clear(); circle["East"].tick()
    assert len(log.witnessed["by"]) == 2
