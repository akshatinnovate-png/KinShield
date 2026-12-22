"""Is this person choosing, or being told?

A PIN proves who is there. It cannot tell a person who is deciding from one who is obeying a voice on
the phone. Decision timing can hint at it:
  Hick-Hyman law  T = a + b*log2(n + 1)      time to pick among n options grows with n. Someone who is
                                             told which one to press stops paying that cost.
  Fitts's law     T = a + b*log2(D/W + 1)    time to reach a button grows with distance over size.
                                             Shaking or hesitant hands leave the person's own line.
  Typing rhythm   gaps between groups of letters: a UPI ID that is being dictated comes in bursts.

Each person is compared only with their own past. The evidence is a likelihood ratio that is allowed to
be read after every tap: by Ville's inequality, if the person's own baseline still describes them, it
reaches 1/alpha with probability at most alpha, however long we watch. It never blocks a payment. It
only adds a question or a relative.

Only durations are used. No keys, text or positions are stored."""
from __future__ import annotations

import math
from dataclasses import dataclass, field

import numpy as np

KINDS = ("hick", "fitts", "gap")
MIN_N = 20


@dataclass
class Line:
    """Online Bayesian line fit on log time, so one slow tap cannot dominate. Stores six numbers."""
    n: int = 0
    P: np.ndarray = field(default_factory=lambda: np.diag([1 / 100.0, 1 / 100.0]))
    q: np.ndarray = field(default_factory=lambda: np.zeros(2))
    yy: float = 0.0

    def add(self, bits: float, ms: float) -> None:
        x, y = np.array([1.0, bits]), math.log(ms)
        self.n += 1
        self.P = self.P + np.outer(x, x)
        self.q = self.q + x * y
        self.yy += y * y

    def z(self, bits: float, ms: float) -> float:
        """How unusual this time is for this person, in standard deviations, including our own uncertainty."""
        x = np.array([1.0, bits])
        w = np.linalg.solve(self.P, self.q)
        s2 = max((self.yy - w @ self.q) / max(self.n - 2, 1), 0.01)
        t = (math.log(ms) - w @ x) / math.sqrt(s2 * (1 + x @ np.linalg.solve(self.P, x)))
        v = max(self.n - 2, 3)  # Student-t to normal (Wallace 1959), so small samples do not raise false alarms
        return math.copysign(math.sqrt(v * math.log1p(t * t / v)) * (8 * v + 1) / (8 * v + 3), t)

    def slope(self) -> float:
        return float(np.linalg.solve(self.P, self.q)[1])


@dataclass
class Baseline:
    lines: dict[str, Line] = field(default_factory=lambda: {k: Line() for k in KINDS})

    def learn(self, kind: str, bits: float, ms: float) -> None:
        if ms > 0 and math.isfinite(ms):
            self.lines[kind].add(bits, ms)

    @property
    def ready(self) -> bool:
        return self.lines["hick"].n >= MIN_N

    def to_dict(self) -> dict:
        return {k: {"n": v.n, "P": v.P.tolist(), "q": v.q.tolist(), "yy": v.yy} for k, v in self.lines.items()}

    @classmethod
    def from_dict(cls, d: dict) -> "Baseline":
        return cls({k: Line(v["n"], np.array(v["P"]), np.array(v["q"]), v["yy"]) for k, v in d.items()})


def hick_bits(options: int) -> float:
    return math.log2(options + 1)


def fitts_bits(distance: float, width: float) -> float:
    return math.log2(distance / max(width, 1) + 1)


# What being told could look like: faster, slower, or erratic. Averaging them keeps the guarantee.
ALTS = [(-1.5, 1.0), (1.5, 1.0), (0.0, 2.5)]


class Watch:
    """One payment session."""

    def __init__(self, base: Baseline, alpha: float = 0.01):
        self.base, self.alpha = base, alpha
        self.log_e = {k: np.zeros(len(ALTS)) for k in KINDS}
        self.peak, self.n = 0.0, 0
        self.seen: list[dict] = []

    def see(self, kind: str, bits: float, ms: float) -> float:
        line = self.base.lines[kind]
        if line.n < MIN_N or not (ms > 0 and math.isfinite(ms)):
            return self.evidence
        z = line.z(bits, ms)
        self.n += 1
        self.log_e[kind] += [(z * z - ((z - m) / s) ** 2) / 2 - math.log(s) for m, s in ALTS]
        self.seen.append({"kind": kind, "z": round(z, 2)})
        self.peak = max(self.peak, self.evidence)
        return self.evidence

    @property
    def evidence(self) -> float:
        """An average of martingales is a martingale, so the bound holds for the combined number too."""
        flat = np.concatenate([self.log_e[k] for k in KINDS])
        m = flat.max()
        return float(math.exp(min(m + math.log(np.exp(flat - m).mean()), 700)))

    @property
    def alarm(self) -> bool:
        return self.peak >= 1 / self.alpha

    def why(self) -> str | None:
        if not self.alarm:
            return None
        k = max(KINDS, key=lambda k: self.log_e[k].max())
        up = [s["z"] for s in self.seen if s["kind"] == k]
        slow = float(np.mean(up)) > 0
        return {"hick": "choosing is unlike this person: " + ("much slower than usual" if slow else "picks at once however many options there are, as if told which"),
                "fitts": "hand movements are unlike this person's usual ones",
                "gap": "typing stops and starts, as if the text is being read out"}[k]
