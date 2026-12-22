import itertools
import math

import numpy as np
import pytest

from kinshield.flow import CASH, Chase, Rates, Trace, Transfer, flux, spread, trace
from kinshield.pressure import Baseline, Watch, fitts_bits, hick_bits


# ------------------------------------------------------------------ money
def T(i, s, d, rs, t): return Transfer(i, s, d, rs * 100, t)


def test_trace_conserves_stolen_money_and_spares_clean_money():
    ts = [T("1", "asha", "m1", 100, 0), T("2", "m1", "m2", 60, 1), T("3", "m1", "shop", 40, 2), T("4", "m2", CASH, 30, 3), T("5", "shop", "x", 20, 4)]
    r = trace(ts, ["1"], {"asha": 50000, "shop": 6000})
    assert sum(r.tainted.values()) == pytest.approx(10000)
    assert r.gone == pytest.approx(3000)
    assert r.tainted["x"] == pytest.approx(800)   # 40 of the shop's 100 was stolen, so 40% of the 20 it paid out
    assert r.balance["shop"] - r.tainted["shop"] == pytest.approx(8000 - 3200)


def test_trace_conserves_on_random_graphs():
    rng = np.random.default_rng(1)
    for _ in range(50):
        ts = [T(str(i), *map(str, rng.choice(8, 2, replace=False)), int(rng.integers(1, 500)), i) for i in range(60)]
        bad = [str(i) for i in rng.choice(20, 2, replace=False)]
        r = trace(ts, bad)
        assert sum(r.tainted.values()) == pytest.approx(r.total, abs=10)


def test_fick_reduces_to_ordinary_diffusion_when_rates_are_equal():
    n, D = 9, 0.7  # a line of cells
    K = np.zeros((n, n))
    for i in range(n - 1):
        K[i, i + 1] = K[i + 1, i] = D
    c = np.zeros(n); c[4] = 100
    assert np.allclose(flux(K, c)[4, 5], -D * (c[5] - c[4]))      # J = -D dc/dx
    x = c.copy()
    for _ in range(20000):                                        # brute-force small steps
        x = x + 2 / 20000 * D * (np.append(x[1:], x[-1]) - 2 * x + np.append(x[0], x[:-1]))
    got = spread(K, c, 2.0)
    assert np.allclose(got, x, atol=1e-2) and got.sum() == pytest.approx(100)
    assert np.allclose(spread(K, c, 1e4), 100 / n, atol=1e-6)     # equilibrium is flat


def _random_chase(rng, n=7):
    names = [f"a{i}" for i in range(n)] + [CASH]
    K = rng.random((n + 1, n + 1)) * (rng.random((n + 1, n + 1)) < .35) * 2
    np.fill_diagonal(K, 0); K[-1] = 0
    ch = Chase.__new__(Chase)
    ch.t = Trace({"a0": 1e6}, {}, 1e6, {}, []); ch.h, ch.names, ch.K = 24.0, names, K
    ch.at = {a: i for i, a in enumerate(names)}
    ch.c0 = np.eye(n + 1)[0] * 1e6
    ch.delay = {a: float(rng.random()) for a in names}
    return ch


def test_hold_plan_is_within_its_guarantee_of_the_best_plan():
    rng, worst = np.random.default_rng(5), 1.0
    for _ in range(25):
        ch = _random_chase(rng)
        p = ch.plan(3)
        best = max(ch.caught(list(s))[0] for s in itertools.combinations(ch.names[:-1], 3))
        worst = min(worst, p.saved / max(best, 1))
    assert worst >= 1 - 1 / math.e
    assert worst > 0.95  # in practice far closer than the guarantee


def test_benefit_of_a_hold_shrinks_as_holds_are_added():
    rng = np.random.default_rng(6)
    for _ in range(40):
        ch = _random_chase(rng, 5)
        a, b, x = rng.choice(ch.names[:-1], 3, replace=False)
        f = lambda *s: ch.caught(list(s))[0]  # noqa: E731
        assert f(a, x) - f(a) >= f(a, b, x) - f(a, b) - 1e-3 and f(a, x) >= f(a) - 1e-3


def test_rates_learn_from_history():
    h = [T("0", "bank", "m", 1000, 0)] + [T(str(i), "m", CASH, 100, 360 * i) for i in range(1, 11)]
    k = Rates.learn(h).k("m", CASH)
    assert 1 < k < 4  # emptied in about an hour


# ------------------------------------------------------------------ pressure
def person(rng, a=6.1, b=.22, s=.25):
    return lambda n: math.exp(a + b * hick_bits(n) + rng.normal(0, s))


def _base(rng, tap, n=60):
    b = Baseline()
    for _ in range(n):
        k = int(rng.integers(1, 12)); b.learn("hick", hick_bits(k), tap(k))
    return b


def test_false_alarms_stay_under_the_promised_rate():
    rng, hits = np.random.default_rng(2), 0
    for _ in range(400):
        tap = person(rng); w = Watch(_base(rng, tap), alpha=.05)
        for _ in range(60):
            k = int(rng.integers(1, 12)); w.see("hick", hick_bits(k), tap(k))
        hits += w.alarm
    assert hits / 400 <= .05


def test_being_told_is_noticed_and_explained():
    rng, hits, taps = np.random.default_rng(3), 0, []
    for _ in range(100):
        w = Watch(_base(rng, person(rng)))
        for i in range(25):
            k = int(rng.integers(4, 12)); w.see("hick", hick_bits(k), math.exp(6.05 + rng.normal(0, .25)))
            if w.alarm:
                taps.append(i + 1); break
        hits += w.alarm
    assert hits >= 85 and np.median(taps) <= 15 and "as if told" in w.why()


def test_new_customer_is_never_judged():
    w = Watch(Baseline())
    for _ in range(50):
        w.see("hick", 1, 99999)
    assert w.evidence == 1 and not w.alarm


def test_baseline_survives_saving():
    rng = np.random.default_rng(4); b = _base(rng, person(rng)); c = Baseline.from_dict(b.to_dict())
    assert c.lines["hick"].z(2, 900) == b.lines["hick"].z(2, 900) and fitts_bits(300, 100) == 2
