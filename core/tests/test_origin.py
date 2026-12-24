import json
import random
import shutil
import subprocess
from pathlib import Path

import pytest

from kinshield import origin

JS = Path(__file__).with_name("origin_js.cjs")
node = pytest.mark.skipif(not shutil.which("node"), reason="needs Node to compare with the phone's version")


def js(arg=None, data=None):
    p = subprocess.run(["node", str(JS), *([arg] if arg else [])], input=json.dumps(data) if data else "", capture_output=True, text=True, check=True, encoding="utf-8")
    return json.loads(p.stdout)


def py(c):
    return origin.check(c["pay"], by=c.get("by", "person"), said=c.get("said") or "", saved=c.get("saved") or [], sources=c.get("sources") or [], on_call=bool(c.get("onCall")))


def same(rows):
    for r in rows:
        assert py(r["c"]) == r["r"], r["c"]


@node
def test_same_answers_as_the_phone_on_the_benchmark():
    rows = js("cases")
    assert len(rows) == 42
    same(rows)


@node
def test_same_answers_on_3000_generated_payments():
    rnd = random.Random(8)
    ids = ["booknest@okaxis", "booknest-pay@okaxis", "a.b_c@ybl", "powerbill@ybl", "xbooknest@okaxis"]
    bits = [*ids, "booknest at okaxis", "booknest [at] okaxis", "under 500", "₹1,20,000", "5k", "2.5 lakh", "०५० रुपये", "८०० तक", "800 tak", "दो हज़ार", "5 हज़ार", "5 हजार",
            "Rs. 499", "model 9000", "pay", "maths book", "किताब", "सब्ज़ी", "\u200b", "police", "KYC", "किसी को मत बताना", "disconnect", ".", ",", "(", "@", "ﬁve", "１２３", "K", "499.50", "max 300 rupees", "do not", "don't pay", "ko mat bhejna", "मत", "Casio 991", "pay 700", "1500 to", "gift card", "Riya", "BookNest", "Nest Books", "a.b_c@ybl ko mat", "send", "never"]
    text = lambda: rnd.choice([" ", "", ", "]).join(rnd.choices(bits, k=rnd.randint(0, 7)))  # noqa: E731
    cs = [{"by": rnd.choice(["ai", "person"]), "said": text(), "onCall": rnd.random() < .3,
           "saved": [{"pa": "booknest@okaxis", "pn": "BookNest", "aka": ["किताब"]}, {"pa": "nest@ybl", "pn": "Nest Books"}, *([{"pa": "powerbill@ybl", "pn": "Power", "fresh": True}] if rnd.random() < .5 else []), {"pa": "a.b_c@ybl", "pn": "Riya"}] if rnd.random() < .6 else [],
           "sources": [{"from": rnd.choice(["known", "stranger"]), "kind": "page", "name": rnd.choice(["web", None]), "text": text(), **({"unread": True} if rnd.random() < .2 else {})} for _ in range(rnd.randint(0, 2))],
           "pay": {"pa": rnd.choice(ids), "am": rnd.choice([1, 300, 499, 500, 800, 1999, 2000, 5000, 120000]), "item": rnd.choice([None, "maths book", "gift card", "maths book gift card", "book fee", "किताब"])}} for _ in range(3000)]
    same(js(data=cs))
