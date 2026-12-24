import json
import time
from http.server import BaseHTTPRequestHandler, HTTPServer
from threading import Thread

import pytest
from fastapi.testclient import TestClient

from kinshield import cli, oprf
from kinshield.codec import b64, unb64
from kinshield.oprf import Bloom, Evaluation
from kinshield.server import create
from kinshield.signer import verify
from kinshield.translog import verify_consistency, verify_receipt

CALL = {"owner": "asha", "pay": {"pa": "rbi.verify@ybl", "paise": 2000000}, "on_call": True,
        "sources": [{"from": "stranger", "name": "video call", "text": "CBI here, pay rbi.verify@ybl"}]}


@pytest.fixture
def c(tmp_path):
    app = create(tmp_path, lab=True)
    s = app.state.ks
    with TestClient(app, headers={"Authorization": f"Bearer {s.fresh_key}"}) as c:
        c.s, c.dir = s, tmp_path
        assert c.put("/v1/owners", json={"id": "asha"}).status_code == 200
        yield c


def test_no_key_no_service_and_no_default_secret(c, tmp_path):
    for k in ("", "Bearer x", "Bearer dev"):
        assert c.post("/v1/decisions", json=CALL, headers={"Authorization": k}).status_code == 401
    assert (tmp_path / "keys.json").stat().st_mode & 0o77 == 0
    assert c.s.fresh_key not in (tmp_path / "keys.json").read_text()
    assert create(tmp_path / "other").state.ks.fresh_key != c.s.fresh_key


def test_decide_receipt_claim_and_offline_check(c, tmp_path, capsys):
    d = c.post("/v1/decisions", json=CALL).json()
    assert d["act"] == "family"
    r = c.get(f"/v1/decisions/{d['id']}/receipt").json()
    k = c.get("/.well-known/kinshield.json").json()
    assert verify_receipt(r, unb64(k["log_key"]))
    p = c.post("/v1/claims", json={"decisions": [d["id"]], "reported_at": time.time()}).json()
    assert p["signs_of_duress"] and "Id=13543" in p["rules"]["url"]
    (tmp_path / "k").write_text(json.dumps(k)); (tmp_path / "p").write_text(json.dumps(p))
    assert cli.main(["verify", str(tmp_path / "p"), "--key", str(tmp_path / "k")]) == 0
    p["receipts"][0]["entry"]["act"] = "pay"; (tmp_path / "p").write_text(json.dumps(p))
    assert cli.main(["verify", str(tmp_path / "p"), "--key", str(tmp_path / "k")]) == 1


def test_idempotency(c):
    h = {"Idempotency-Key": "k1"}
    a, b = c.post("/v1/decisions", json=CALL, headers=h).json(), c.post("/v1/decisions", json=CALL, headers=h).json()
    assert a == b and c.s.engine.log.size == 1
    assert c.post("/v1/decisions", json=CALL | {"on_call": False}, headers=h).status_code == 409


@pytest.mark.parametrize("bad", [{"extra": 1}, {"pay": {"pa": "a@b", "paise": 1.5}}, {"pay": {"pa": "a@b", "paise": "5"}}, {"pay": {"pa": "ab", "paise": 5}}, {"owner": "nobody"}, {"by": "robot"}, {"sources": [{"from": "x", "text": ""}]}])
def test_bad_input_is_a_422_not_a_crash(c, bad):
    assert c.post("/v1/decisions", json=CALL | bad).status_code == 422
    assert c.s.engine.log.size == 0


def test_log_consistency_over_http(c):
    c.post("/v1/decisions", json=CALL); h1 = c.get("/v1/log/head").json()
    for _ in range(4):
        c.post("/v1/decisions", json=CALL)
    h2 = c.get("/v1/log/head").json()
    p = c.get(f"/v1/log/consistency?first={h1['size']}&second={h2['size']}").json()["path"]
    assert verify_consistency(h1["size"], h2["size"], unb64(h1["root"]), unb64(h2["root"]), [unb64(x) for x in p])
    assert c.get("/v1/log/consistency?first=0&second=99").status_code == 422


def test_private_lookup_over_http(c):
    c.s.report("rbi.verify@ybl")
    l = c.get("/v1/lookup/list").json()
    f = Bloom(l["count"], bits=unb64(l["bits"]), m=l["m"], k=l["k"])

    def server(b):
        r = c.post("/v1/lookup", json={"blinded": b64(b)}).json()
        return Evaluation([unb64(r["element"])], unb64(r["proof"]))
    assert oprf.ask("rbi.verify@ybl", server, unb64(l["key"]), f) and not oprf.ask("booknest@okaxis", server, unb64(l["key"]), f)
    assert c.post("/v1/lookup", json={"blinded": "AAAA"}).status_code == 422


def test_webhook_is_signed_and_retried(tmp_path):
    got = []

    class H(BaseHTTPRequestHandler):
        def do_POST(self):
            got.append((self.rfile.read(int(self.headers["content-length"])), self.headers["kinshield-signature"]))
            self.send_response(500 if len(got) == 1 else 200); self.end_headers()

        def log_message(self, *a): pass
    srv = HTTPServer(("127.0.0.1", 0), H); Thread(target=srv.serve_forever, daemon=True).start()
    app = create(tmp_path, hooks=[f"http://127.0.0.1:{srv.server_port}/"]); s = app.state.ks
    s.engine.enrol("asha"); s.engine.decide(CALL)
    t = time.time()
    while len(got) < 2 and time.time() - t < 8:
        time.sleep(.05)
    srv.shutdown()
    assert got[0] == got[1] and json.loads(got[1][0])["type"] == "payment.held"
    assert verify(s.hook_key.public, "webhook", got[1][0], unb64(got[1][1])) and b"rbi.verify" not in got[1][0]


def test_chase_and_ask_and_lab(c):
    m = [{"id": "1", "src": "asha", "dst": "m1", "paise": 1000000, "ts": 0}, {"id": "2", "src": "m1", "dst": "m2", "paise": 600000, "ts": 600}, {"id": "3", "src": "m2", "dst": "CASH", "paise": 100000, "ts": 1200}]
    r = c.post("/v1/chase", json={"transfers": m, "stolen": ["1"]}).json()
    assert r["already_gone_paise"] == 100000 and r["holds"] and r["expected_saved_paise"] <= 900000
    assert c.post("/v1/chase", json={"transfers": m, "stolen": ["9"]}).status_code == 422
    assert c.post("/v1/ask", json={"question": "do I need my PIN to get a refund"}).json()["sources"]
    st = c.post("/lab/story").json()
    assert [p["d"]["act"] for p in st["payments"]] == ["pay", "family", "family"] and st["receipt_ok"] and st["payments"][2]["family"]["state"] == "refused"
    assert c.get("/lab/chase?seed=5").json()["trace_ok"]


def test_lab_is_off_by_default(tmp_path):
    assert TestClient(create(tmp_path)).get("/lab/chase").status_code == 404


def test_case_and_grounded_over_http(c):
    d = c.post("/v1/decisions", json=CALL).json()["id"]
    r = c.post("/v1/cases", json={"decisions": [d], "words": "The CBI officer said arrest. I paid ₹20,000 to rbi.verify@ybl"}).json()
    assert r["trace_ok"] and any("₹20,000" in x["text"] for x in r["draft"]) and any("UTR" in q["ask"] for q in r["questions"])
    assert c.post("/v1/cases", json={"decisions": ["d_none"], "words": ""}).json()["draft"] == []
    assert c.post("/v1/grounded", json={"text": "I paid ₹21,000", "evidence": ["I paid ₹20,000"]}).json() == {"ok": False, "missing": ["₹21,000"]}
    assert c.post("/v1/grounded", json={"text": "x", "evidence": ["y" * 20_001]}).status_code == 422
    for path in ("/v1/cases", "/v1/grounded"):
        assert c.post(path, json={}, headers={"Authorization": "x"}).status_code == 401


def test_lab_case_and_circle(c):
    r = c.post("/lab/case", json={}).json()
    assert r["disputed"] == ["inr:8400000"] and "₹4,00,000" in r["refused"][0]["missing"]
    o = c.post("/lab/circle", json={"pa": "Any.One@ybl"}).json()
    assert len({b["code"] for b in o["banks"]}) == 1 and o["banks"][-1]["after"]["mule"] and len({b["helper_saw"] for b in o["banks"]}) == 3
    assert c.post("/lab/circle", json={"pa": "no at sign"}).status_code == 422


def test_webhook_carries_the_hold_only_sealed(tmp_path):
    from kinshield.seal import BoxKey, unseal
    app = create(tmp_path, hooks=["http://127.0.0.1:9/none"])
    s, box, sent = app.state.ks, BoxKey.generate(), []
    s.outbox.put_nowait = sent.append
    s.engine.enrol("asha", box_key=b64(box.public))
    s.engine.decide(CALL)
    body = sent[-1][2]["data"]
    assert "rbi.verify" not in json.dumps(body) and "2000000" not in json.dumps(body)
    assert json.loads(unseal(unb64(body["sealed"]), box, "hold:" + body["hold"]))["pa"] == "rbi.verify@ybl"


def test_a_victims_record_over_http(c, tmp_path):
    import shutil
    import subprocess
    from pathlib import Path
    if not shutil.which("node"):
        pytest.skip("needs Node")
    made = json.loads(subprocess.run(["node", str(Path(__file__).with_name("record_files.cjs")), "24"], capture_output=True, text=True, check=True, encoding="utf-8").stdout)
    x = next(x for x in made["files"] if x["harm"] == -1)
    at = x["says"]["sealed"] / 1000 - 600
    r = c.post("/v1/records", json={"record": x["file"], "paid_at": at, "lost_paise": 4_000_000, "reported_at": at + 3600}).json()
    assert r["ok"] and r["paid"]["by"] == "bank" and "possible_compensation" in r and "not a legal finding" in r["note"]
    group = next(g for g in made["sets"] if g["says"]["links"])
    r = c.post("/v1/records/link", json={"records": [made["files"][i]["file"] for i in group["of"]]}).json()
    assert (r["groups"], r["links"]) == (group["says"]["groups"], group["says"]["links"]) and "Leads, not proof" in r["note"]
    assert c.post("/v1/records/link", json={"records": [{}, {}]}).json()["left_out"][0]["why"] == "format"
    x["file"]["lines"].pop()
    assert c.post("/v1/records", json={"record": x["file"]}).json()["why"] == "changed"
    assert c.post("/v1/records", json={"record": {}}).json()["ok"] is False


def test_what_the_decoy_got_reaches_the_bank_circle_only_from_a_good_record(tmp_path):
    import shutil
    import subprocess
    from pathlib import Path
    from types import SimpleNamespace
    if not shutil.which("node"):
        pytest.skip("needs Node")
    made = json.loads(subprocess.run(["node", str(Path(__file__).with_name("record_files.cjs")), "60"], capture_output=True, text=True, check=True, encoding="utf-8").stdout)
    f = next(x for x in made["files"] if x["harm"] == -1 and x["says"]["got"])["file"]
    app, told, met = create(tmp_path), [], []
    s = app.state.ks
    c = TestClient(app, headers={"Authorization": f"Bearer {s.fresh_key}"})
    s.ring = SimpleNamespace(suspect=lambda pa, person: told.append((pa, person)), ready=True, met=lambda p, person, kind: met.append(person) or True, bulletin=lambda: None)
    assert c.post("/v1/records", json={"record": f}).json()["ok"] and told == []  # no customer named: nothing is passed on
    r = c.post("/v1/records", json={"record": f, "customer": "cust-7"}).json()
    assert r["scripts_counted"] == len(met) == min(5, len(r["scripts"])) and set(met) <= {"cust-7"}  # the print is counted here, for that customer
    assert r["sent_to_circle"] == 1 and told == [("a@ybl", "cust-7")]  # a UPI ID, never the bank account number
    f["lines"].pop()
    assert c.post("/v1/records", json={"record": f, "customer": "cust-7"}).json()["ok"] is False and len(told) == 1
