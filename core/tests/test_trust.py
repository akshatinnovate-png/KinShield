import copy
import time

import pytest
from hypothesis import given, settings, strategies as st

from kinshield import translog
from kinshield.grant import Denied, Grant, Ledger, check
from kinshield.seal import BoxKey, seal, unseal
from kinshield.signer import HybridKey, Key, verify, verify_hybrid


def test_sealed_message_round_trip_and_tamper():
    k, other = BoxKey.generate(), BoxKey.generate()
    box = seal(b"yes", k.public, "approve:t1")
    assert unseal(box, k, "approve:t1") == b"yes"
    assert len(box) == len(seal(b"no, do not pay this, call me", k.public, "approve:t1"))
    for args in ((box, other, "approve:t1"), (box, k, "approve:t2"), (box[:-1] + bytes([box[-1] ^ 1]), k, "approve:t1"), (b"xx", k, "")):
        with pytest.raises(ValueError):
            unseal(*args)


def test_both_signatures_must_hold():
    k = HybridKey.generate()
    s = k.sign("a", b"m")
    assert verify_hybrid(k.public, "a", b"m", s)
    assert not verify_hybrid(k.public, "b", b"m", s)
    for i in (3, 100, len(s) - 1):
        assert not verify_hybrid(k.public, "a", b"m", s[:i] + bytes([s[i] ^ 1]) + s[i + 1:])
    assert not verify(k.public[:32], "b", b"m", s[:64])


@pytest.fixture(scope="module")
def log(tmp_path_factory):
    lg = translog.Log(tmp_path_factory.mktemp("l") / "log.db", HybridKey.generate())
    for i in range(70):
        lg.append({"i": i})
    return lg


def test_every_inclusion_and_consistency_proof(log):
    roots = [None] + [log.root(n) for n in range(1, 71)]
    for n in range(1, 71):
        for i in range(n):
            leaf = translog.leaf_hash(translog.canon(log.entry(i)))
            p = log.inclusion(i, n)
            assert translog.verify_inclusion(leaf, i, n, p, roots[n])
            assert not translog.verify_inclusion(leaf, (i + 1) % n, n, p, roots[n]) or n == 1
        for m in range(1, n + 1):
            c = log.consistency(m, n)
            assert translog.verify_consistency(m, n, roots[m], roots[n], c)
            if m < n:
                assert not translog.verify_consistency(m, n, roots[n], roots[n], c)


def test_edited_history_is_caught(log, tmp_path):
    r = log.receipt(7)
    assert translog.verify_receipt(r, log.key.public)
    bad = copy.deepcopy(r); bad["entry"]["i"] = 8
    assert not translog.verify_receipt(bad, log.key.public) and not translog.verify_receipt(r, HybridKey.generate().public)
    fake = translog.Log(tmp_path / "f.db", log.key)  # the bank itself rewrites one old decision
    for i in range(75):
        fake.append({"i": 999 if i == 7 else i})
    assert not translog.verify_consistency(70, 75, log.root(), fake.root(), fake.consistency(70, 75))


def _grant():
    owner, agent, helper = Key.generate(), Key.generate(), Key.generate()
    g = Grant.issue(owner, agent.public, "g1", max=50000, total=80000, until=int(time.time()) + 3600, payees=["books@okaxis", "milk@ybl"])
    return owner, agent, helper, g


def deny(code, req, owner, led=None, **k):
    with pytest.raises(Denied) as e:
        check(req, owner.public, led or Ledger(), **k)
    assert e.value.code == code


def test_grant_limits():
    owner, agent, helper, g = _grant()
    led, a = Ledger(), g.held_by(agent)
    ok = a.pay("books@okaxis", 45000, "n1")
    assert check(ok, owner.public, led)["left"] == 35000
    deny("G5", ok, owner, led)
    deny("G7", a.pay("books@okaxis", 45000, "n2"), owner, led)
    deny("G6", a.pay("books@okaxls", 100, "n3"), owner, led)
    deny("G4", a.pay("books@okaxis", 100, "n4"), owner, led, now=time.time() + 7200)
    deny("G1", ok, helper)
    led.revoked.add("g1"); deny("G3", a.pay("milk@ybl", 100, "n5"), owner, led)
    with pytest.raises(Denied):
        g.held_by(helper)
    with pytest.raises(ValueError):
        a.narrow(helper.public, maxx=5)


def test_helper_can_narrow_but_never_widen():
    owner, agent, helper, g = _grant()
    h = g.held_by(agent).narrow(helper.public, payees=["milk@ybl", "thief@ybl"], max=99999999, total=6000).held_by(helper)
    check(h.pay("milk@ybl", 5000, "1"), owner.public, Ledger())
    deny("G6", h.pay("thief@ybl", 5000, "2"), owner)
    deny("G6", h.pay("books@okaxis", 5000, "3"), owner)
    deny("G7", h.pay("milk@ybl", 6001, "4"), owner)
    r = h.pay("milk@ybl", 5000, "5")
    r["grant"] = r["grant"][:1]  # drop the narrowing block
    deny("G2", r, owner)
    forged = copy.deepcopy(h.pay("milk@ybl", 5000, "6")); forged["grant"][0]["limits"]["max"] = 10**9
    deny("G1", forged, owner)


lim = st.fixed_dictionaries({}, optional={"max": st.integers(1, 200), "total": st.integers(1, 300), "payees": st.lists(st.sampled_from("abc"), max_size=3)})


@settings(max_examples=60, deadline=None)
@given(st.lists(lim, max_size=3), st.sampled_from("abc"), st.integers(1, 250))
def test_property_anything_a_chain_allows_the_owner_allowed(chain, pa, amt):
    owner, k = Key.generate(), Key.generate()
    g = Grant.issue(owner, k.public, "g", max=100, total=150, until=2_000_000_000, payees=["a", "b"]).held_by(k)
    for m in chain:
        n = Key.generate()
        g = g.narrow(n.public, **m).held_by(n)
    want = pa in "ab" and amt <= 100 and all(amt <= m.get("max", amt) and amt <= m.get("total", amt) and pa in m.get("payees", [pa]) for m in chain)
    try:
        check(g.pay(pa, amt, "n"), owner.public, Ledger()); got = True
    except Denied:
        got = False
    assert got == want
