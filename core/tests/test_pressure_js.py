"""The browser and the bank must reach the same number from the same taps."""
import json
import shutil
import subprocess
from pathlib import Path

import numpy as np
import pytest

from kinshield.pressure import Baseline, Watch, hick_bits

JS = "const P=require(process.argv[1]);const d=JSON.parse(require('fs').readFileSync(0,'utf8'));const L=P.line();d.base.forEach(([n,t])=>P.learn(L,P.hickBits(n),t));const w=P.watch(L);console.log(JSON.stringify(d.live.map(([n,t])=>w.see(P.hickBits(n),t))))"


@pytest.mark.skipif(not shutil.which("node"), reason="needs Node")
def test_same_evidence():
    r = np.random.default_rng(1)
    tap = lambda: [int(r.integers(1, 12)), float(r.uniform(200, 2500))]  # noqa: E731
    d = {"base": [tap() for _ in range(30)], "live": [tap() for _ in range(25)]}
    b = Baseline()
    for n, t in d["base"]:
        b.learn("hick", hick_bits(n), t)
    w = Watch(b)
    mine = [w.see("hick", hick_bits(n), t) for n, t in d["live"]]
    js = json.loads(subprocess.run(["node", "-e", JS, str(Path(__file__).parents[2] / "shield/js/pressure-core.js")], input=json.dumps(d), capture_output=True, text=True, check=True).stdout)
    assert np.allclose(mine, js, rtol=1e-6)
