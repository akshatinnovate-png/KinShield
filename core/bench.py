"""How fast is it? python bench.py   (one process, one core)"""
import statistics
import tempfile
import time

from kinshield import frost, oprf
from kinshield.engine import Engine
from kinshield.seal import BoxKey, seal, unseal
from kinshield.signer import HybridKey
from kinshield.translog import verify_receipt


def ms(f, n):
    t = []
    for _ in range(n):
        a = time.perf_counter(); f(); t.append((time.perf_counter() - a) * 1000)
    return f"{statistics.median(t):8.2f} ms   p99 {sorted(t)[int(n * .99) - 1]:8.2f} ms"


e = Engine(tempfile.mkdtemp(), HybridKey.generate()); e.enrol("asha")
req = {"owner": "asha", "pay": {"pa": "rbi.verify@ybl", "paise": 2000000}, "on_call": True, "sources": [{"from": "stranger", "text": "This is CBI. Pay rbi.verify@ybl"}]}
print("decide, log and commit    ", ms(lambda: e.decide(req), 2000))
d = e.decide(req)["id"]
print("make a receipt            ", ms(lambda: e.receipt(d), 200))
r = e.receipt(d)
print("check a receipt           ", ms(lambda: verify_receipt(r, e.log.key.public), 200))
q = frost.Quorum(["a", "b", "c"], 2)
print("2-of-3 family signature   ", ms(lambda: q.sign([1, 3], b"x"), 100))
s = oprf.ScamList(); s.add("a@b"); p = s.publish()
print("private lookup, both sides", ms(lambda: oprf.ask("a@b", s.answer, s.pk, p), 100))
k = BoxKey.generate()
print("seal and open a message   ", ms(lambda: unseal(seal(b"yes", k.public, "x"), k, "x"), 200))
