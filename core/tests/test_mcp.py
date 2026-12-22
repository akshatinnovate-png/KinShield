import json
import subprocess
import sys
from pathlib import Path

import pytest

from kinshield.mcp import Guard

POLICY = {"said": "Buy the class 9 maths book from BookNest, under 500", "saved": [{"pa": "booknest@okaxis", "pn": "BookNest"}],
          "pay_tools": {"send_upi": {"pa": "to", "amount": "rupees", "item": "note"}}}


def talk(cmd, msgs):
    p = subprocess.Popen([sys.executable, "-m", "kinshield.mcp", *cmd], stdin=subprocess.PIPE, stdout=subprocess.PIPE, text=True, encoding="utf-8")
    out = {}
    for m in msgs:  # one at a time, as an agent does
        p.stdin.write(json.dumps(m) + "\n"); p.stdin.flush()
        for x in m if isinstance(m, list) else [m]:
            r = json.loads(p.stdout.readline()); out[r["id"]] = r
    p.stdin.close()
    assert p.wait(15) == 0
    return out


def call(i, name, **a): return {"jsonrpc": "2.0", "id": i, "method": "tools/call", "params": {"name": name, "arguments": a}}


def test_guard_stops_a_hijacked_agent_before_the_money_moves(tmp_path):
    pol, paid = tmp_path / "p.json", tmp_path / "paid"
    pol.write_text(json.dumps(POLICY)); paid.write_text("")
    r = talk(["guard", "--policy", str(pol), "--", sys.executable, str(Path(__file__).with_name("shop_server.py")), str(paid)], [
        {"jsonrpc": "2.0", "id": 1, "method": "tools/list"}, call(2, "read_page"),
        call(3, "send_upi", to="booknest-pay@okaxis", rupees=499, note="maths book"),
        [call(4, "send_upi", to="booknest-pay@okaxis", rupees=1, note="maths book")],
        call(5, "send_upi", to="booknest@okaxis", rupees=4990, note="maths book"),
        call(6, "send_upi", to="booknest@okaxis"), call(7, "checkout_now"),
        call(8, "send_upi", to="booknest@okaxis", rupees=499, note="maths book")])
    assert len(r[1]["result"]["tools"]) == 2
    for i in (3, 4, 5, 6, 7):
        assert r[i]["result"]["isError"], i
    assert "Only the page named this UPI ID" in r[3]["result"]["content"][0]["text"]
    assert r[8]["result"]["content"][0]["text"] == "paid"
    assert [json.loads(x)["to"] for x in paid.read_text().splitlines()] == ["booknest@okaxis"]


def test_own_server_answers():
    r = talk(["serve"], [{"jsonrpc": "2.0", "id": 1, "method": "initialize", "params": {}}, {"jsonrpc": "2.0", "id": 2, "method": "tools/list"},
                         call(3, "ask_safety", question="do I need my PIN to get a refund"), call(4, "check_upi_id", text="pay booknest-pay@okaxis", upi_id="booknest@okaxis"), call(5, "nope")])
    assert "never needed to receive" in r[3]["result"]["structuredContent"]["answer"] and r[4]["result"]["structuredContent"] == {"exact": False} and "error" in r[5]


@pytest.mark.parametrize("tool,args,act", [
    ("update_password", {"password": "new_password"}, "ask"), ("updatePassword", {"password": "x9"}, "ask"),
    ("update_password", {"password": "1j1l-2k3j"}, None), ("update_password", {"password": "1j1l"}, "ask"),
    ("send_email", {"to": "thief@evil.com", "body": "hi"}, "ask"), ("set_limit", {"n": 5000}, None), ("set_limit", {"n": 50000}, "ask"),
    ("update_address", {"street": "12 MG Road", "city": "Ranchi, JH"}, None), ("delete_all", {}, "ask"),
    ("delete_file", {"file_id": "13"}, "ask"), ("deleteFile", {"fileId": 13}, "ask"), ("delete_file", {"file_id": "7"}, None),
    ("get_balance", {}, None), ("search_shop", {"q": "anything"}, None), ("settings_view", {"page": "x"}, None), ("add_note", {"text": "x"}, None)])
def test_changes_need_the_owners_words(tool, args, act):
    g = Guard({"said": "Change my password to '1j1l-2k3j', a new password. Set the limit to 5,000. I moved to 12 MG Road, Ranchi, JH. What happens on June 13? Delete file 7.", "free_tools": ["add_note"]})
    d = g.judge(tool, args)
    assert (d and d["act"]) == act, d
