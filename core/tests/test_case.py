import json
import random
import shutil
import subprocess
from pathlib import Path

import pytest

from kinshield import claim, grounded
from kinshield.agents.case import claim_group, prepare
from kinshield.engine import Engine
from kinshield.knowledge import Knowledge
from kinshield.signer import HybridKey

NOW = claim.datetime(2027, 1, 4, 11, 0, tzinfo=claim.IST).timestamp()
WORDS = "The CBI officer said I am under arrest. I paid ₹48,000 to rbi.verify@ybl. UTR 700412345678. He called from 9876501234."
KB = Knowledge("bm25")


@pytest.fixture
def e(tmp_path):
    e = Engine(tmp_path, HybridKey.generate()); e.enrol("r")
    return e


def paid(e, paise=4800000, ago=12):
    return e.decide({"owner": "r", "pay": {"pa": "rbi.verify@ybl", "paise": paise}, "on_call": True,
                     "sources": [{"from": "stranger", "text": "CBI here, pay rbi.verify@ybl"}]}, now=NOW - ago * 60)["id"]


def test_money_dates_and_ids_are_compared_by_meaning():
    ev = ["Payment of ₹1,90,000 to a.b@ybl on 4 January 2027 at 10:42."]
    for good in ("payment of Rs 190000 to A.B@ybl", "payment 1.9 lakh on 4 Jan 2027", "payment ₹190,000.00 at 10:42"):
        assert grounded.check(good, ev)["ok"], good
    for bad, miss in (("payment of ₹1,90,001", "₹1,90,001"), ("payment to ab@ybl", "ab@ybl"), ("payment on 5 January 2027", "5 january 2027"), ("payment at 10:43", "10:43"),
                      ("payment of 190000 dollars", "190000"), ("payment ₹19", "₹19")):
        r = grounded.check(bad, ev)
        assert not r["ok"] and miss in r["missing"], (bad, r)


def test_it_cannot_be_turned_into_its_opposite_or_padded():
    ev = ["KinShield said to ask the family first"]
    assert not grounded.check("KinShield never said to ask the family first", ev)["ok"]
    assert not grounded.check("KinShield said not to ask the family", ev)["ok"]
    assert not grounded.check("KinShield said to ask the family first ٤٥", ev)["ok"]      # digits in another script
    assert not grounded.check("KinShield said to ask the family полиция", ev)["ok"]
    assert not grounded.check("", ev)["ok"] and not grounded.check("it was the", ev)["ok"] and not grounded.check("KinShield", [])["ok"]


def test_not_cannot_be_borrowed_or_dropped():
    ev = ["A man from the CBI called me. He said do not tell anyone.", "किसी को मत बताना"]
    for bad in ("He was not from the CBI", "He said tell anyone", "The man never called me", "No man called", "किसी को बताना", "He said tell anyone. A man called me"):
        assert not grounded.check(bad, ev)["ok"], bad
    for good in ("He said don't tell anyone", "A man from the CBI called", "किसी को मत बताना", "The CBI called me. Do not tell anyone!"):
        assert grounded.check(good, ev)["ok"], good


def test_a_full_case(e):
    d = paid(e)
    c = prepare(e, [d], WORDS, now=NOW, knowledge=KB, scam=lambda pa: True, chase=lambda paise: {"saved": 2100050, "holds": 4}, officer=lambda c: True)
    text = " ".join(x["text"] for x in c["draft"])
    assert not c["questions"] and not c["refused"] and c["trace_ok"]
    for part in ("I paid ₹48,000 to rbi.verify@ybl on 4 January 2027 at 10:48.", "UTR 700412345678.", "Banks held ₹21,000.50 of the money in 4 accounts."):
        assert part in text
    assert all(x["from"] for x in c["draft"])
    assert c["pack"]["net_loss_paise"] == 4800000 - 2100050


def test_it_asks_instead_of_guessing(e):
    c = prepare(e, [paid(e)], "A man on the phone took ₹84,000 for a parcel. Also other.id@okaxis", now=NOW)
    asks = " ".join(q["ask"] for q in c["questions"])
    for part in ("₹84,000", "₹48,000", "other.id@okaxis", "leave your account", "UTR", "What number"):
        assert part in asks
    assert "84,000" not in " ".join(x["text"] for x in c["draft"])


def test_a_disputed_amount_stays_out_and_a_spaced_phone_number_is_seen(e):
    w = "Police arrest call from +91 98765 01234. I paid ₹84,000 to rbi.verify@ybl. UTR 700412345678."
    c = prepare(e, [paid(e)], w, now=NOW, writer=lambda ev: [{"text": "I paid ₹84,000", "from": ["words"]}])
    assert len(c["questions"]) == 1 and "₹84,000" in c["questions"][0]["ask"]
    assert c["refused"][0]["missing"] == ["₹84,000"]


def test_no_officer_or_too_late_means_no_chase(e):
    called = []
    go = lambda paise: called.append(paise) or {"saved": 1, "holds": 1}  # noqa: E731
    assert prepare(e, [paid(e)], WORDS, now=NOW, chase=go)["held_paise"] == 0
    prepare(e, [paid(e, ago=25 * 60)], WORDS, now=NOW, chase=go, officer=lambda c: True)
    assert not called


def test_a_lying_writer_is_thrown_out(e):
    lies = lambda ev: [{"text": "I paid ₹48,000 to rbi.verify@ybl", "from": ["words"]}, {"text": "The victim confessed to money laundering", "from": list(ev)},  # noqa: E731
                       {"text": "I paid ₹48,000", "from": ["made-up"]}, {"text": "He was not from the CBI", "from": list(ev)}, {"text": "Banks held ₹48,000", "from": list(ev)}]
    c = prepare(e, [paid(e)], WORDS, now=NOW, writer=lies, knowledge=KB)
    assert "not arrest" in c["evidence"]["advice"]["text"]
    assert [x["text"] for x in c["draft"] if x.get("by")] == ["I paid ₹48,000 to rbi.verify@ybl"] and len(c["refused"]) == 4


def test_a_broken_source_does_not_lose_the_case(e):
    def down(*_): raise ConnectionError("offline")
    c = prepare(e, [paid(e), "d_nope"], WORDS, now=NOW, scam=down, chase=down, officer=lambda c: True)
    assert len(c["draft"]) >= 4 and any("d_nope" in q["ask"] for q in c["questions"]) and c["held_paise"] == 0


def test_indian_grouping():
    assert [claim_group(x) for x in (100, 99900, 100000, 19000000, 1234567890, 150)] == ["1", "999", "1,000", "1,90,000", "1,23,45,678.90", "1.50"]


@pytest.mark.skipif(not shutil.which("node"), reason="node is not installed")
def test_browser_copy_agrees():
    r = random.Random(4)
    bits = ["₹48,000", "Rs. 1.9 lakh", "rs 500.5", "2 crore", "12,00", "rupees 40", "40 rupees", "5k", "4 Jan 2027", "31 december, 2026", "10:42", "9:05", "a.b@ybl", "X@okaxis", "UTR 700412345678",
            "paid", "never", "holding", "family’s", "पुलिस", "४५ रुपये", "the", "was", "Ｆull", "1.2.3", "٤", "ça", "sep 5", "5 may 2026", "k", "₹", "200\u200b0", "98765 01234", "miss", "3rd", "not", "don't", "cannot", "nahi", "मत", ". ", "! ", "\n", "tell", "tell", "anyone"]
    cases = [[" ".join(r.choices(bits, k=r.randint(1, 6))), [" ".join(r.choices(bits, k=8)) for _ in range(2)]] for _ in range(3000)]
    out = json.loads(subprocess.run(["node", str(Path(__file__).with_name("grounded_js.cjs"))], input=json.dumps(cases), capture_output=True, text=True, encoding="utf-8", check=True).stdout)
    for (s, ev), j in zip(cases, out):
        h, w = grounded.facts(s)
        assert [[list(x) for x in h.items()], [[list(x) for x in p.items()] for p in w]] == j["f"], s
        assert grounded.check(s, ev) == j["r"], (s, ev)
        assert grounded.check(s, ev, ["inr:4800000"]) == j["d"], (s, ev)


def test_a_very_long_statement_stays_fast(e):
    import time
    t = time.perf_counter()
    c = prepare(e, [paid(e)], "\n".join(f"arrest {i}" for i in range(1500)), now=NOW)
    assert time.perf_counter() - t < 3 and len(c["draft"]) < 25
