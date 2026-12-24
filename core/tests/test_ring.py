import base64
import json
import re

import httpx
import pytest

from kinshield import oprf
from kinshield.circle import CircleError
from kinshield.codec import b64, canon
from kinshield.ring import FRESH_S, LIMIT, Node, demo, week_of

NAMES = ["North", "South", "East"]


class Net:
    """Carries bytes between nodes, keeps a copy of everything, and can cut a bank off."""

    def __init__(self, tmp, need=2, names=NAMES):
        self.now, self.wire, self.down, self.dirs = 1.8e9, [], set(), {n: tmp / n for n in names}
        cards = [Node.init(d, n, f"https://{n.lower()}.example") for n, d in self.dirs.items()]
        self.nodes = {n: self.open(n) for n in names}
        self.prints = {n.join(cards, need, "South") for n in self.nodes.values()}
        self.cards = cards

    def open(self, name):
        return Node(self.dirs[name], clock=lambda: self.now, client=httpx.Client(transport=httpx.MockTransport(self.carry)))

    def carry(self, req):
        name = req.url.host.split(".")[0].capitalize()
        if name in self.down:
            raise httpx.ConnectError("down")
        self.wire.append((name, req.content))
        try:
            r = self.nodes[name].receive(req.content)
        except CircleError as e:
            return httpx.Response(403, text=str(e))
        self.wire.append(("reply", r))
        return httpx.Response(200, content=r)

    def rounds(self, n=4):
        for _ in range(n):
            for x in self.nodes.values():
                x.tick()

    def __getitem__(self, n): return self.nodes[n]


@pytest.fixture
def net(tmp_path):
    n = Net(tmp_path)
    assert len(n.prints) == 1
    n.rounds()
    assert all(x.ready for x in n.nodes.values()), [x.status() for x in n.nodes.values()]
    return n


def leaks(wire, *names):
    """Which names can be read in this traffic, as sent or inside anything base64. A name needs a dot in it: four plain
    letters turn up in 60 KB of encrypted text by chance, about once in 270 runs."""
    assert all("." in n for n in names)
    seen = [wire]
    for x in re.findall(rb"[A-Za-z0-9+/_-]{12,}", wire):
        for cut in range(4):  # a name can start at any place in the text
            y = x[cut:].translate(bytes.maketrans(b"+/", b"-_"))
            seen.append(base64.urlsafe_b64decode(y[:len(y) // 4 * 4]))
    return [n for n in names if any(n.encode() in y for y in seen)]


def test_the_leak_check_itself_finds_a_leak():
    hidden = base64.b64encode(b"xx customer asha.verma pays").rstrip(b"=")
    assert leaks(b'{"v":"' + hidden + b'"}', "asha.verma", "mule.1") == ["asha.verma"] and leaks(b"to mule.1@ybl", "mule.1") == ["mule.1"]


def test_no_secret_crosses_the_wire_or_stays_behind(net):
    for n in NAMES:
        net[n].suspect("mule.1@ybl", "asha.verma")
    net.rounds(2)
    wire = b"".join(w for _, w in net.wire)
    secrets_ = [json.loads((net.dirs[n] / "node.json").read_text()) for n in NAMES]
    assert not leaks(wire, "mule.1", "asha.verma")
    for s in secrets_:
        assert s["share"]["secret"].encode() not in wire and "coeffs" not in s and s["shares"] == {}
    assert len({s["share"]["group"] for s in secrets_}) == 1
    assert all((net.dirs[n] / "node.json").stat().st_mode & 0o77 == 0 for n in NAMES)
    assert all(net[n]("mule.1@ybl") == {"banks": 3, "mule": True} for n in NAMES)
    assert net["North"]("shop@ybl") is None


def test_it_survives_a_bank_away_a_restart_and_a_new_week(net):
    net.down.add("East")
    net["North"].suspect("m@ybl", "a"); net["North"].suspect("m@ybl", "b"); net["South"].suspect("m@ybl", "c")
    net.rounds(2)
    assert net["North"]("m@ybl")["mule"]
    for n in NAMES:
        net.nodes[n] = net.open(n)
    net.down.clear()
    assert net["North"]("m@ybl")["mule"] and net["South"].board.seen("North", week_of(net.now), net["North"].db.execute("SELECT code FROM mine").fetchone()[0])["banks"] == 2
    net.now += 15 * 86400
    assert net["North"]("m@ybl") is None  # two weeks later it is forgotten


def test_too_few_banks_means_no_code_and_payments_carry_on(net):
    net.down |= {"East", "South"}
    net["North"].suspect("m@ybl", "a")
    net["North"].tick()
    assert net["North"]("m@ybl") is None
    with pytest.raises(CircleError, match="only 1 of 2"):
        net["North"].code("m@ybl", week_of(net.now))


def test_replays_forgeries_and_detours_are_refused(net):
    a, b, c = (net[n] for n in NAMES)
    raw = a._wrap("South", "help", {"week": week_of(net.now), "blinded": b64(oprf.blind(b"x")[1])})
    assert b.receive(raw)
    with pytest.raises(CircleError, match="sent again"):
        b.receive(raw)
    with pytest.raises(CircleError):
        c.receive(raw)  # meant for South
    e = json.loads(raw); e["m"]["from"] = "East"
    late = a._wrap("South", "seen", {})
    net.now += FRESH_S + 5
    for bad in (canon(e), late, b"{}", b"[" * 9000, b"\xff", canon({"m": {"from": ["x"]}, "sig": "AA"}), b"x" * 70_000):
        with pytest.raises(CircleError):
            b.receive(bad)
    for kind, body in (("help", {}), ("help", {"week": week_of(net.now), "blinded": "AA"}), ("post", {"bank": "North", "week": week_of(net.now), "code": 5}), ("drop", {}), ("r1", {})):
        with pytest.raises(CircleError):
            b.receive(a._wrap("South", kind, body))


def test_guessing_stays_limited_even_with_made_up_weeks_and_restarts(net):
    a = net["North"]
    ask = lambda w: a.ask("East", "help", {"week": w, "blinded": b64(oprf.blind(b"g")[1])})  # noqa: E731
    with pytest.raises(CircleError, match="only this week"):
        ask("1999-W01")
    net["East"].bank.served["North", week_of(net.now)] = LIMIT - 1
    ask(week_of(net.now))
    net.nodes["East"] = net.open("East")
    with pytest.raises(CircleError, match="has used its"):
        ask(week_of(net.now))


def test_a_bank_that_cheats_is_passed_over(net):
    from types import SimpleNamespace
    s = net["South"].bank.share
    net["South"].bank.share = SimpleNamespace(secret=12345, public_shares=s.public_shares)
    net.down.add("East")
    with pytest.raises(CircleError, match="South gave a wrong answer"):
        net["North"].code("m@ybl", week_of(net.now))
    net.down.clear()
    codes = {net["North"].code("m@ybl", week_of(net.now)) for _ in range(4)}  # East steps in every time
    assert len(codes) == 1


def test_nor_about_the_key_that_signs_bulletins(tmp_path):
    from kinshield.frost import dkg_start
    n = Net(tmp_path)
    evil = n["East"]
    n["North"].receive(evil._wrap("North", "r1", evil.st["r1"]["East"] | {"bulletin": evil._pack(dkg_start(evil.id, 2, 3, evil._ctx(evil.roster) + b"|bulletin")[1])}))
    n.rounds(5)
    assert not any(n[x].ready for x in NAMES) and n["North"].status()["problem"]


def test_a_bank_cannot_tell_two_stories_in_the_ceremony(tmp_path):
    from kinshield.frost import dkg_start
    n = Net(tmp_path)
    evil = n["East"]
    other = evil._pack(dkg_start(evil.id, 2, 3, evil._ctx(evil.roster))[1]) | {"bulletin": evil.st["r1"]["East"]["bulletin"]}
    n["North"].receive(evil._wrap("North", "r1", other))
    n.rounds(5)
    assert not any(n[x].ready for x in NAMES) and n["North"].status()["problem"]


def test_bad_cards_and_second_joins_are_refused(tmp_path):
    n = Net(tmp_path)
    with pytest.raises(CircleError, match="already"):
        n["North"].join(n.cards, 2, "South")
    d = tmp_path / "West"; c = Node.init(d, "West", "https://west.example")
    with pytest.raises(FileExistsError):
        Node.init(d, "West", "https://west.example")
    w = Node(d)
    for cards, need, board in ((n.cards, 2, "South"), ([c, n.cards[0] | {"url": "https://evil.example"}], 2, "West"), ([c, c], 2, "West"), ([c, n.cards[0]], 1, "West"), ([c, n.cards[0]], 2, "Bank X")):
        with pytest.raises(CircleError):
            w.join(cards, need, board)
    with pytest.raises(CircleError):
        Node.init(tmp_path / "x", "X", "http://plain.example")
    other = Net(tmp_path / "o")
    assert other.prints != n.prints


def test_three_real_processes():
    r = demo(lambda *_: None)
    assert (r["before"], r["after"], r["shop"], r["one_down"]) == ("pay", "family", "pay", "family")
    assert len(r["board"]) == 5 and all(len(c) == 43 for c, _, _ in r["board"])
