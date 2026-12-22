import copy

import pytest

from kinshield.agents.chase import World, bench, chase
from kinshield.agents.redteam import HELD_BACK, attack, harden, rates
from kinshield.agents.runtime import Call, Refused, Run, Tool, check_trace
from kinshield.flow import trace
from kinshield.origin import GUARDS


def test_runtime_keeps_an_agent_inside_its_tools():
    did = []
    r = Run.of(Tool("look", lambda a: a, {"a": str}), Tool("hold", lambda a: did.append(a), {"a": str}, needs_person=True), max_calls=3)
    assert r.do(Call("look", {"a": "x"}, "")) == "x"
    for bad in (Call("delete", {}, ""), Call("look", {"a": 1}, ""), Call("look", {"a": "x", "b": "y"}, "")):
        with pytest.raises(Refused):
            r.do(bad)
    assert r.do(Call("hold", {"a": "m"}, "")) is None and did == []  # nobody approved it
    r.do(Call("look", {"a": "y"}, ""))
    with pytest.raises(Refused, match="budget"):
        r.do(Call("look", {"a": "z"}, ""))
    assert check_trace(r.steps) and r.steps[-1]["status"] == "refused"
    bad = copy.deepcopy(r.steps); bad[1]["why"] = "edited"
    assert not check_trace(bad)


def test_chase_beats_every_simple_rule():
    b = bench(60)
    assert b["chase agent"]["mean"] > b["same trail, no waiting"]["mean"] + .08 > b["one account at a time"]["mean"]


def test_chase_never_asks_to_hold_more_than_the_stolen_money():
    for seed in range(40):
        w = World(seed)
        _, run, p = chase(w)
        t = trace(list(p.known.values()), [p.first])
        for s in run.steps:
            if s["tool"] == "hold":
                got = sum(x["paise"] for x in [vars(k) for k in p.known.values()] if x["dst"] == s["args"]["account"])
                assert s["args"]["paise"] <= got
        assert sum(t.tainted.values()) == pytest.approx(w.amount, abs=5) and "worth" in run.steps[-1]["why"]


def test_officer_who_says_no_is_obeyed():
    w = World(3)
    r, run, _ = chase(w, approve=lambda c: False)
    assert r["saved"] == 0 and not w.holds and all(s["status"] != "done" for s in run.steps if s["tool"] == "hold")


def test_red_team_finds_holes_without_guards_and_none_it_knows_with_them():
    assert len(attack(frozenset(), 2500)) >= 8
    assert attack(GUARDS, 2500, seed=77) == {}
    assert rates(GUARDS, HELD_BACK, 500)["honest_disturbed"] <= .02


def test_harden_chooses_the_guards_we_ship():
    assert harden()["guards"] == sorted(GUARDS)
