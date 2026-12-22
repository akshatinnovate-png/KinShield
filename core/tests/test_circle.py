import pytest

from kinshield import oprf
from kinshield.circle import Board, CircleError, compare, found

W = "2027-W01"


@pytest.fixture(scope="module")
def banks():
    return found(["North", "South", "East"], 2)


def board(bs, **k):
    return Board({b.name: b.key.public for b in bs}, **k)


def test_same_id_same_code_whoever_helps(banks):
    n, s, e = banks
    codes = {n.code("Mule.1@ybl", W, [n, s]), s.code("mule.1@ybl ", W, [e, s]), e.code("mule.1@ybl", W, [n, e])}
    assert len(codes) == 1
    assert n.code("mule.2@ybl", W, [n, s]) not in codes and n.code("mule.1@ybl", "2027-W02", [n, s]) not in codes


def test_three_banks_see_together_what_none_sees_alone(banks):
    b = board(banks)
    r = [b.post(x.post("mule.1@ybl", 1, W, [x, banks[(i + 1) % 3]])) for i, x in enumerate(banks)]
    assert [x["mule"] for x in r] == [False, False, True] and r[2] == {"banks": 3, "people_at_least": 3, "mule": True}
    again = banks[0].post("mule.1@ybl", 1, W, banks[:2])
    assert b.post(again)["people_at_least"] == 3  # repeating yourself does not add victims


def test_one_bank_cannot_accuse_alone(banks):
    b = board(banks)
    assert not b.post(banks[0].post("rival.shop@ybl", 99, W, banks[:2]))["mule"]


def test_helpers_never_see_the_id_and_cannot_link(banks):
    n, s, _ = banks
    s.saw.clear()
    for _ in range(3):
        n.code("mule.1@ybl", W, [n, s])
    assert len(set(s.saw)) == 3


def test_guessing_is_limited_and_a_cheat_is_named():
    n, s = found(["North", "South"], 2, limit=3)
    n.limit = 10
    for i in range(3):
        n.code(f"guess{i}@ybl", W, [n, s])
    with pytest.raises(CircleError, match="used its 3"):
        n.code("guess4@ybl", W, [n, s])
    real, s.limit = s.help, 99
    s.help = lambda *a: oprf.evaluate(12345, [a[2]])
    with pytest.raises(CircleError) as e:
        n.code("x@ybl", W, [n, s])
    assert e.value.culprit == "South"
    s.help = real
    with pytest.raises(CircleError):
        n.code("x@ybl", W, [n])


def test_board_refuses_forgeries_and_nosy_banks(banks):
    b = board(banks)
    p = banks[0].post("mule.1@ybl", 1, W, banks[:2])
    for bad in (p | {"people": "5+"}, p | {"bank": "South"}, p | {"bank": "Nobody"}):
        with pytest.raises(CircleError):
            b.post(bad)
    b.post(p)
    with pytest.raises(CircleError, match="only about codes it posted"):
        b.seen("South", W, p["code"])


def test_comparison_is_repeatable():
    c = compare(300)
    assert c == compare(300) and c["victims_before_noticed_alone"] > 4


def test_the_engine_listens_to_the_circle_and_seals_the_hold(tmp_path):
    import json

    from kinshield.codec import b64, unb64
    from kinshield.engine import Engine
    from kinshield.seal import BoxKey, unseal
    from kinshield.signer import HybridKey
    e = Engine(tmp_path, HybridKey.generate(), circle=lambda pa: {"banks": 3, "mule": pa == "mule.1@ybl"})
    box = BoxKey.generate()
    e.enrol("a", box_key=b64(box.public)); e.enrol("b", saved=[{"pa": "mule.1@ybl", "pn": "Friend"}])
    h = e.decide({"owner": "a", "pay": {"pa": "mule.1@ybl", "paise": 100}})["hold"]
    got = json.loads(unseal(unb64(h["sealed"]), box, "hold:" + h["id"]))
    assert got["pa"] == "mule.1@ybl" and "3 banks" in got["why"]
    with pytest.raises(ValueError):
        unseal(unb64(h["sealed"]), box, "hold:h_other")
    assert e.decide({"owner": "b", "pay": {"pa": "mule.1@ybl", "paise": 100}})["act"] == "family"  # even a saved payee
    assert e.decide({"owner": "a", "pay": {"pa": "shop@ybl", "paise": 100}})["act"] == "pay"
