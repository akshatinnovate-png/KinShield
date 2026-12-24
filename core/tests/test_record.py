"""The phone's checker and the bank's checker must agree on every sealed record, genuine or altered."""
import json
import shutil
import subprocess
from collections import Counter
from pathlib import Path

import pytest

from kinshield.link import link
from kinshield.record import verify


@pytest.fixture(scope="module")
def made():
    if not shutil.which("node"):
        pytest.skip("needs Node")
    return json.loads(subprocess.run(["node", str(Path(__file__).with_name("record_files.cjs")), "1500"], capture_output=True, text=True, check=True, encoding="utf-8").stdout)


@pytest.fixture(scope="module")
def files(made):
    return made["files"]


def test_the_same_complaints_are_linked_on_the_phone_and_at_the_bank(files, made):
    seen = Counter()
    for s in made["sets"]:
        got = link([verify(files[i]["file"], files[i]["paidAt"], files[i]["known"]) for i in s["of"]])
        assert got == s["says"], s["of"]
        seen.update(b["k"] for x in got["links"] for b in x["by"])
        seen["alone"] += any(len(g) == 1 for g in got["groups"])
    assert all(seen[k] > 5 for k in ("upi", "account", "phone", "script", "alone")), seen


def test_same_answer_on_every_file(files):
    for i, x in enumerate(files):
        assert verify(x["file"], x["paidAt"], x["known"]) == x["says"], (i, x["harm"])
    seen = Counter(x["says"]["why"] or x["says"]["strength"] for x in files)
    assert {"strong", "some", "none", "changed", "seal", "line", "format"} <= set(seen), seen
    assert any(x["says"].get("known") == 0 for x in files) and any((x["says"].get("known") or 0) > 1 for x in files)
    assert any(x["says"]["ok"] and x["says"]["got"] and x["says"]["decoy"] and x["says"]["scripts"] for x in files)
    doubts = {d["k"] for x in files if x["says"]["ok"] for d in x["says"]["doubts"]}
    assert {"witness", "self", "question", "answer", "nowitness", "later", "clock"} <= doubts, doubts


def test_genuine_files_pass_and_every_changed_line_is_caught(files):
    whole = [x["file"] for x in files if x["harm"] == -1]
    assert len(whole) == 500 and all(verify(f)["ok"] for f in whole)
    for f in whole[:60]:
        for i, s in enumerate(f["lines"]):
            for bad in (f["lines"][:i] + f["lines"][i + 1:], f["lines"][:i] + [s.replace("0", "1", 1) if "0" in s else s + " "] + f["lines"][i + 1:], f["lines"][:i] + [s, s] + f["lines"][i + 1:]):
                assert not verify({**f, "lines": bad})["ok"]


@pytest.mark.parametrize("junk", [None, 1, "x", [], {}, {"kinshield": "record", "v": 1}, {"kinshield": "record", "v": 1, "lines": ["{}"], "name": "", "alg": "", "pub": "", "wits": []}])
def test_junk(junk):
    assert not verify(junk)["ok"]


def test_a_print_with_words_in_it_is_not_a_print(files):
    f = next(x["file"] for x in files if x["harm"] == -1 and any('"k":"script"' in s for s in x["file"]["lines"]))
    i = next(i for i, s in enumerate(f["lines"]) if '"k":"script"' in s)
    for p in ("x", "a" * 127 + "\n", "a" * 127 + "<", "a" * 129):
        bad = json.dumps({**json.loads(f["lines"][i]), "p": p})
        assert verify({**f, "lines": f["lines"][:i] + [bad] + f["lines"][i + 1:]}) == {"ok": False, "why": "line", "line": i + 1}
