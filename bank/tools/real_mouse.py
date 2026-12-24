"""How often does the bank take a real person's mouse for a robot's?

    python tools/real_mouse.py <folder of the Balabit Mouse Dynamics Challenge> [sessions per person]

The five people marked * helped set how untidy our simulated people are. Only the other five are a fair test.

The actor model learned "human" from simulated people. This puts REAL pointer movements, recorded from ten office
workers (Fulop et al. 2016, github.com/balabit/Mouse-Dynamics-Challenge), into otherwise simulated bank sessions and
counts the mistakes. We don't train on that data and don't copy it here: it has no licence for that.

What it can't show: typing and pauses are still simulated, and the size of what each person was really aiming at isn't
recorded, so their fit to Fitts's law looks a little worse than it is.
"""
import collections
import csv
import math
import random
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from sutradhar import actor, scorer  # noqa: E402
from sutradhar.gen import sim  # noqa: E402
from sutradhar.models import Models  # noqa: E402


def movements(path: Path, limit=400):
    """Pointer paths that end in a left click, as [(x, y, ms since the last point)]."""
    out, cur = [], []
    with path.open(newline="") as fh:
        for r in csv.DictReader(fh):
            try:
                t, x, y = float(r["client timestamp"]) * 1000, int(r["x"]), int(r["y"])
            except (ValueError, KeyError):
                continue
            if x > 6000 or y > 6000:  # the recorder's marker for "unknown"
                continue
            if r["state"] == "Move":
                if cur and t - cur[-1][2] > actor.PATH_GAP_MS:
                    cur = []
                cur.append((x, y, t))
            elif r["state"] == "Pressed" and r["button"] == "Left":
                if len(cur) >= 4 and math.dist(cur[0][:2], cur[-1][:2]) >= 20:
                    out.append([(x, y, max(1.0, t - (cur[i - 1][2] if i else t))) for i, (x, y, t) in enumerate(cur)])
                    if len(out) >= limit:
                        break
                cur = []
            else:
                cur = []
    return out


class RealMouse(sim.Human):
    """A simulated customer whose every mouse movement is a real one, in the order it was made."""

    def __init__(self, rng, moves):
        super().__init__(rng, "mouse")
        self.moves = moves

    def move(self, tx, ty, w):
        m = self.moves.pop(0)
        dx, dy = tx - m[-1][0], ty - m[-1][1]
        return [(x + dx, y + dy, dt) for x, y, dt in m]


def sessions(folder: Path, each: int):
    for user in sorted(p for p in (folder / "training_files").iterdir() if p.is_dir()):
        moves = [m for f in sorted(user.iterdir()) for m in movements(f)]
        rng = random.Random(user.name)
        for i in range(each):
            at = rng.randrange(max(1, len(moves) - 15))
            r = random.Random(f"{user.name}{i}")
            yield user.name, RealMouse(r, moves[at:at + 15]).run(sim.task(r))


def action(act, amount=900.0):
    """What a small payment to someone new gets, if nothing else about it is suspicious."""
    return scorer.policy(0.005, amount, hard=False, codes=[c.split(":")[0] for c in act.codes], channel="browser",
                         kind="payment", actor_class=act.agent_class, ood=act.ood, prediction_set=act.prediction_set,
                         mandate_ok=False, quarantined=False, paid_before=False)[0]


def main():
    m, each = Models(), int(sys.argv[2]) if len(sys.argv) > 2 else 40
    by, why, act_n, r2 = collections.defaultdict(collections.Counter), collections.Counter(), collections.Counter(), []
    for user, s in sessions(Path(sys.argv[1]), each):
        f = actor.features(s["events"], s["meta"])
        a = m.classify_actor(f)
        by[user][a.agent_class] += 1
        act_n[action(a)] += 1
        r2.append(f["fitts_r2"] or 0)
        why.update(c.split("(")[0].strip() for c in a.codes)
    n = sum(act_n.values())
    robot = n - sum(c["human"] for c in by.values())
    print(f"{n} sessions, {len(by)} real people's mouse movements")
    print(f"called a robot or an AI: {robot} ({100 * robot / n:.1f}%)   " + "  ".join(f"{u}{'*' * (i % 2 == 0)}:{each - c['human']}" for i, (u, c) in enumerate(by.items())))
    fair = [c for i, c in enumerate(by.values()) if i % 2]
    wrong = len(fair) * each - sum(c["human"] for c in fair)
    print(f"the five people it was never tuned on: {wrong} of {len(fair) * each} ({100 * wrong / (len(fair) * each):.1f}%)")
    print("a ₹900 payment then gets:", dict(act_n))
    print(f"Fitts fit under 0.25 (what the bank calls suspicious): {100 * sum(x < .25 for x in r2) / n:.0f}% of these real people's sessions")
    for k, v in why.most_common(6):
        print(f"  {v:4d}  {k}")


if __name__ == "__main__":
    main()
