"""The scam bulletin. Most of this is one bank, or a crowd of liars, trying to get something onto it."""
import json
import random
import shutil
import subprocess
from pathlib import Path

import pytest
from test_ring import NAMES, Net

from kinshield import bulletin as bl
from kinshield.circle import CircleError
from kinshield.codec import b64, unb64
from kinshield.prints import make, words

CBI = "This is Inspector Sharma from CBI Mumbai. A parcel in your name with 5 passports was seized. You are under digital arrest. Do not tell your family."
AGAIN = "Hello mam, Inspector Verma from CBI Delhi. One parcel in your name with 12 passports has been seized. U are under d1gital arrest, dont tell your family"
BILL = "Dear customer your electricity connection will be disconnected tonight because last month bill was not updated. Contact the officer now"
HONEST = "North Bank: your new debit card has been sent to your registered address by courier and will arrive in 7 days. No action is needed"


@pytest.fixture
def net(tmp_path):
    n = Net(tmp_path)
    n.rounds()
    assert all(x.ready for x in n.nodes.values())
    return n


def scripts(b):
    return [s["p"] for s in bl.read(b["all"])["scripts"]] if b else None


def test_the_bank_makes_the_same_print_as_the_phone():
    if not shutil.which("node"):
        pytest.skip("needs Node")
    r = random.Random(4)
    pool = (CBI + " " + AGAIN + " " + BILL + " " + HONEST + " आपका बिजली कनेक्शन आज रात काट दिया जाएगा क्योंकि पिछले महीने का बिल अपडेट नहीं हुआ உங்கள் கணக்கு இன்று முடக்கப்படும் "
            "http://a.b/c?d www.x.in sbi-kyc.xyz/a a.b@ybl ₹5,000 98123-45670 U.R.G.E.N.T y0ur acc0unt $ecure p@ssword ＦＲＥＥ 𝐩𝐫𝐢𝐳𝐞 ассоunt ο İstanbul ΣΑΣ ß ﬁne café e\u0301 re\u200bfund २५००० १२ x² ½ 😀 👨‍👩‍👧 don't can’t _under_ -dash- WWW.BIG.COM Kiss glasses processing booked ʼn ǆ").split(" ")
    glue = [" "] * 12 + ["\u00a0", "\u3000", "\n", "\t", "", "-", ".", "\ufeff", "\u200d", "\x1f", "\x85", "\u2028", "\u180e", "/", "@"]
    texts = [CBI, AGAIN, BILL, HONEST, "", "a" * 7000, "ab " * 3000, "😀" * 3001 + CBI] + ["".join(x + r.choice(glue) for x in r.choices(pool, k=r.randint(1, 60))) for _ in range(6000)]
    js = json.loads(subprocess.run(["node", str(Path(__file__).with_name("prints_js.cjs"))], input=json.dumps(texts), capture_output=True, text=True, check=True, encoding="utf-8").stdout)
    for t, (w, p) in zip(texts, js):
        assert words(t) == w, repr(t)
        assert make(t) == p, repr(t)
    assert sum(p is not None for _, p in js) > 3000


def test_three_victims_at_two_banks_and_every_phone_is_warned(net):
    n, s, e = (net[x] for x in NAMES)
    n.met(make(CBI), "asha", "authority"); n.met(make(CBI), "asha", "authority"); s.met(make(AGAIN), "joseph", "authority")
    net.rounds(2)
    assert n.bulletin() is None  # two people are not enough, however often one of them reports
    s.met(make(AGAIN), "meena", "authority"); e.met(make(BILL), "gita", "account")
    net.rounds(2)
    b = n.bulletin()
    assert len(scripts(b)) == 1 and bl.near(scripts(b)[0], bl.table([make(CBI)])).all()  # the bill has one victim, so it waits
    assert bl.read(b["all"])["scripts"][0]["kind"] == bl.KINDS["authority"]
    assert {x.bulletin()["all"] for x in (n, s, e)} == {b["all"]} and all(bl.genuine(b[k], unb64(b["key"])) for k in ("all", "top")) and len(b["top"]) < 1024
    from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PublicKey
    Ed25519PublicKey.from_public_bytes(unb64(b["key"])).verify(unb64(b["all"].split(".")[-1]), bl.SAYS + b["all"].rpartition(".")[0].encode())  # an ordinary signature, checked by ordinary code
    wire = b"".join(w for _, w in net.wire)
    assert not any(x in wire for x in (b"asha", b"joseph", b"meena", b"gita", b"passport"))  # no customer's name, and no word of a message, ever left a bank
    assert n.st["share"]["group"] != n.st["share"]["bulletin"]["group"]


def test_three_victims_at_one_bank_are_not_enough(net):
    for who in "abcdefgh":
        net["North"].met(make(CBI), who)
    net.rounds(2)
    assert net["North"].bulletin() is None


def test_an_honest_notice_never_gets_on_and_one_bank_can_take_a_script_off(net):
    n, s, e = (net[x] for x in NAMES)
    (net.dirs["North"] / "notices.txt").write_text(HONEST + "\n\nshort\n", "utf-8")
    for x, who in ((s, "liar1"), (s, "liar2"), (e, "liar3"), (n, "a"), (s, "b"), (e, "c")):
        x.met(make(HONEST if who.startswith("liar") else CBI), who)
    net.rounds(2)
    assert scripts(n.bulletin()) == [make(CBI)]
    e.stop_script(make(AGAIN))  # the same script in other words
    net.rounds(2)
    assert scripts(n.bulletin()) == [] and {x["bank"] for x in n.bulletin()["stopped_by"]} == {"East"}
    net.now += (bl.KEEP_DAYS + 1) * 86400
    for x, who in ((n, "d"), (s, "f"), (s, "g")):
        x.met(make(CBI), who)
    net.rounds(3)
    assert scripts(s.bulletin()) == [make(CBI)]


def agreed(net, change=lambda b: b, who="North"):
    """What a crooked bank would send to get South's half of a signature."""
    n, l = net[who], [make(CBI)]
    heard = {x: net[x]._bulletin(who, "heard", {"prints": l}) for x in NAMES}
    b = change({"no": n.st.get("signed", 0) + 1, "day": n.today, "prints": l, "heard": heard})
    return n.ask("South", "agree", b)


def test_a_crooked_bank_gets_no_signature(net):
    n, l = net["North"], [make(CBI)]
    net["South"].met(l[0], "real")
    lie = lambda bank, rows, day=n.today: {"day": day, "rows": rows, "sig": b64(n.key.sign("heard", bl.heard_message(bank, day, l, rows)))}  # noqa: E731
    r = agreed(net)
    assert "texts" in r  # an honest request is answered, and says nothing is on the list yet: one victim
    assert bl.build(bl.circle_id(n.pen_share.group_key), 1, n.today, l, {"South": [["1", "-"]]})[0].split(".")[-2:] == ["0", "0"]
    bad = {
        "counts for another bank": lambda b: b | {"no": 5, "heard": b["heard"] | {"East": lie("East", [["5+", "-"]])}},
        "a changed count": lambda b: b | {"no": 5, "heard": b["heard"] | {"South": b["heard"]["South"] | {"rows": [["5+", "-"]]}}},
        "an outsider": lambda b: b | {"no": 5, "heard": {"West": lie("West", [["5+", "-"]])}},
        "an old count": lambda b: b | {"no": 5, "heard": {"North": lie("North", [["5+", "-"]], n.today - 9)}},
        "a used number": lambda b: b | {"no": 1},
        "a number far ahead": lambda b: b | {"no": 10**8},
        "another day": lambda b: b | {"no": 5, "day": n.today + 30},
        "the same script twice": lambda b: b | {"no": 5, "prints": l + l},
        "words in place of a print": lambda b: b | {"no": 5, "prints": ["x" * 127 + " "]},
        "nothing": lambda b: {},
    }
    for name, f in bad.items():
        with pytest.raises(CircleError):
            agreed(net, f)
            pytest.fail(name)
    with pytest.raises(CircleError):
        n.ask("South", "sign", {"nonces": [{}, {}]})  # an answer for other nonces than its own
    with pytest.raises(CircleError, match="nothing was agreed"):
        n.ask("South", "sign", {"nonces": [{}, {}]})  # and asking again finds nothing to sign
    with pytest.raises(CircleError):
        n.ask("South", "bulletin", {"a": "kb1.a.x", "t": ""})


def test_a_lie_still_needs_a_victim_at_another_bank(net):
    n = net["North"]
    for i in range(9):
        n.met(make(BILL), f"made-up-{i}")
    net.rounds(2)
    assert n.bulletin() is None


def test_it_survives_an_absent_bank_a_restart_and_goes_stale(net):
    net.down.add("East")
    net["North"].met(make(CBI), "a"); net["North"].met(make(CBI), "b"); net["South"].met(make(CBI), "c")
    net.rounds(2)
    b = net["North"].bulletin()
    assert len(scripts(b)) == 1
    for x in NAMES:
        net.nodes[x] = net.open(x)
    net.down.clear()
    net["East"].looked = 0
    net.rounds(1)
    assert net["East"].bulletin()["all"] == b["all"] and net["North"].bulletin()["all"] == b["all"]  # nothing new, so no new number
    net.now += 8 * 86400
    net.rounds(2)
    b2 = net["East"].bulletin()
    assert bl.read(b2["all"])["no"] > bl.read(b["all"])["no"] and scripts(b2) == scripts(b)  # renewed before it runs out
    net.now += (bl.KEEP_DAYS + 5) * 86400
    assert net["North"].bulletin() is None
    net["North"].forget("a")
    assert not net["North"].db.execute("SELECT 1 FROM script WHERE person='a'").fetchone()


def test_a_bank_that_sends_a_wrong_half_is_named_and_passed_over(net):
    from dataclasses import replace
    net["North"].met(make(CBI), "a"); net["North"].met(make(CBI), "b"); net["South"].met(make(CBI), "c")
    net["East"].pen_share = replace(net["East"].pen_share, secret=12345)
    assert net["North"].publish() and len(scripts(net["South"].bulletin())) == 1


def test_a_bank_cannot_crowd_out_the_others(net):
    a, b = make(CBI), make(AGAIN)
    for name, who, p in (("North", "a", a), ("South", "b", b), ("South", "c", b)):
        net[name].met(p, who)
    # one print just close enough to a real one and first in the alphabet, and three thousand of junk
    trap = next(t for k in range(30, 128) if bl.near(a, bl.table([t := "-" * (128 - k) + a[128 - k:]])).any())
    assert trap < a and not bl.near(trap, bl.table([b])).any()
    net["East"].met(trap, "made-up")
    net["East"].db.executemany("INSERT INTO script VALUES(?,?,?,?)", [(f"x{i}", ("-" * 6 + f"{i:04d}" + "Zz" * 64)[:128], "-", net["East"].today) for i in range(3000)])
    net.rounds(2)
    assert any(bl.near(b, bl.table([p])).any() for p in scripts(net["North"].bulletin()))


def test_wild_numbers_and_nonsense_do_not_stop_the_others(net):
    real = net["East"]._bulletin
    answers = [{"prints": [], "no": 10**9, "held": None}, {"prints": [], "no": "x", "held": None}, {"prints": 7, "no": 1, "held": None}, {"prints": [None, "a", make(CBI)[:-1]], "no": -5, "held": {"a": 1, "t": 2}}, {}]
    for i, bad in enumerate(answers):
        net["East"]._bulletin = lambda who, kind, b, bad=bad: bad if kind in ("scripts", "heard") else real(who, kind, b)
        text = f"{CBI} case {'abcdefgh'[i] * 9} {'mnopqrst'[i] * 7}" if i else CBI
        net["North"].met(make(text), f"n{i}"); net["North"].met(make(text), f"m{i}"); net["South"].met(make(text), f"s{i}")
        net["North"].looked = 0
        net.rounds(1)
        out = net["North"].bulletin()
        assert scripts(out) and bl.read(out["all"])["no"] < 100
    net["North"]._look = lambda: 1 / 0  # even a fault of our own leaves the rest of the round alone
    net["North"].suspect("mule@ybl", "p1"); net["South"].suspect("mule@ybl", "p2")
    net.rounds(3)
    assert net["North"]("mule@ybl")["banks"] == 2


def test_reading_junk():
    good = f"kb1.t.abcdefgh.1.20000.20014.A.{'a' * 128}"
    assert bl.read(good) and bl.read(good + "." + "A" * 86)
    for bad in (None, 1, "", good + "\n", good[:-1], good.replace("A.", "AB."), good.replace(".1.", ".01."), good.replace("20014", "20015"), good.replace("kb1", "kb2"), f"kb1.t.abcdefgh.1.20000.20014.AAAAAA.{'a' * 768}", good.replace("20000", "२००००")):
        assert bl.read(bad) is None, bad


def test_the_phone_and_the_bank_agree(net):
    """What the banks sign here, the phone's own program takes. What the page's banks sign, this checker takes. And both build the same list."""
    if not shutil.which("node"):
        pytest.skip("needs Node")
    net["North"].met(make(CBI), "a", "authority"); net["South"].met(make(CBI), "b", "authority"); net["East"].met(make(CBI), "c")
    net.rounds(2)
    b, r = net["North"].bulletin(), random.Random(9)
    base = [make(" ".join(r.choices(["parcel", "officer", "meter", "deposit", "lottery", "invest", "police", "society", "voucher", "plumber", "refund", "scanner"], k=14))) for _ in range(40)]
    blur = lambda p: "".join(c if r.random() < .8 else r.choice("abcXYZ09-_") for c in p)  # noqa: E731
    builds = []
    for i in range(250):
        raw = [blur(r.choice(base)) for _ in range(r.randint(1, 12))]
        l = sorted(set(raw))  # noqa: E741
        builds.append({"raw": raw, "prints": l, "no": i + 1, "day": 20000 + i, "rows": {n: [[r.choice(["0", "1", "1", "2-4", "5+", "no"]), r.choice("ABCN-")] for _ in l] for n in r.sample(["East", "North", "South", "west", "ऋण"], r.randint(1, 5))}})
    q = {"key": b["key"], "day": net["North"].today, "message": AGAIN, "builds": builds, "texts": [b["top"], f"#kb={b['key']}.{b['top']}", b["all"], b["all"], b["all"].replace(".a.", ".t.")]}
    o = json.loads(subprocess.run(["node", str(Path(__file__).with_name("bulletin_js.cjs"))], input=json.dumps(q), capture_output=True, text=True, check=True, encoding="utf-8").stdout)
    assert [x.get("why") or (x.get("new", False), x["ok"], x["fresh"]) for x in o["offers"]] == ["unknown", (True, True, True), (False, True, True), (False, True, False), "signature"]
    assert o["hit"]["kind"] == "authority"
    for x, (d, t) in zip(builds, o["builds"]):
        assert d == bl.distinct(x["raw"]) and tuple(t) == bl.build("abcdefgh", x["no"], x["day"], x["prints"], x["rows"])
    m = o["made"]
    assert bl.genuine(m["all"], unb64(m["key"])) and bl.genuine(m["top"], unb64(m["key"])) and len(bl.read(m["all"])["scripts"]) == 1 and not bl.genuine(m["all"], unb64(b["key"]))


def test_from_three_sealed_records_to_a_phone(tmp_path):
    """Three bank services. A victim hands each one a sealed record, made by the phone's own program, and a bulletin comes out."""
    if not shutil.which("node"):
        pytest.skip("needs Node")
    from fastapi.testclient import TestClient

    from kinshield.server import create
    made = json.loads(subprocess.run(["node", str(Path(__file__).with_name("record_files.cjs")), "120"], capture_output=True, text=True, check=True, encoding="utf-8").stdout)
    files = [(x["file"], [s["p"] for s in x["says"]["scripts"]]) for x in made["files"] if x["harm"] == -1 and x["says"]["scripts"]]
    p, group = max(((p, [f for f, l in files if bl.near(p, bl.table(l)).any()]) for _, l in files for p in l), key=lambda t: len(t[1]))
    assert len(group) >= 3
    n = Net(tmp_path / "n"); n.rounds(6)
    web = {}
    for name in NAMES:
        app = create(tmp_path / name)
        app.state.ks.ring = n[name]
        web[name] = TestClient(app, headers={"Authorization": f"Bearer {app.state.ks.fresh_key}"})
    for i, (name, f) in enumerate(zip(NAMES, group)):
        assert web[name].post("/v1/records", json={"record": f, "customer": f"cust-{i}"}).json()["scripts_counted"] >= 1
    n.rounds(2)
    b = web["East"].get("/v1/bulletin").json()
    assert any(bl.near(p, bl.table([s["p"]])).any() for s in bl.read(b["all"])["scripts"]) and not any(f"cust-{i}".encode() in w for i in range(3) for _, w in n.wire)


def test_the_service_gives_it_to_phones_and_one_bank_can_stop_a_script(tmp_path):
    from fastapi.testclient import TestClient

    from kinshield.server import create
    app = create(tmp_path / "s")
    s, c = app.state.ks, TestClient(app)
    assert c.get("/v1/bulletin").status_code == 404
    n = Net(tmp_path / "n"); n.rounds(6); s.ring = n["North"]
    h = {"Authorization": f"Bearer {s.fresh_key}"}
    assert c.get("/v1/bulletin").status_code == 404
    for x, who in zip(NAMES, "abc"):
        n[x].met(make(CBI), who)
    n.rounds(2)
    b = c.get("/v1/bulletin").json()
    assert bl.genuine(b["all"], unb64(b["key"])) and b["link"].endswith(b["top"])
    assert c.post("/v1/bulletin/stop", json={"message": CBI}).status_code == 401
    assert c.post("/v1/bulletin/stop", json={"message": "too short"}, headers=h).status_code == 422
    assert c.post("/v1/bulletin/stop", json={"message": AGAIN}, headers=h).json()["stopped"] == make(AGAIN)
    n.rounds(2)
    assert bl.read(c.get("/v1/bulletin").json()["all"])["scripts"] == []
