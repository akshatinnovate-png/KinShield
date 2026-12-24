"""kinshield serve | keys | backup | restore | check | ring | verify | proof | link | bulletin | ask | chase | redteam | bench"""
from __future__ import annotations

import argparse
import json
import sys


def main(argv=None) -> int:
    a = argparse.ArgumentParser(prog="kinshield", description="Was this payment the owner's own idea?")
    c = a.add_subparsers(dest="cmd", required=True)
    s = c.add_parser("serve", help="run the API"); s.add_argument("--dir", default="kinshield-data"); s.add_argument("--port", type=int, default=8100)
    s.add_argument("--host", default="127.0.0.1"); s.add_argument("--lab", action="store_true", help="add practice endpoints on synthetic data")
    s = c.add_parser("verify", help="check a receipt or proof pack without any network"); s.add_argument("file"); s.add_argument("--key", required=True, help="the bank's log_key, or a file holding its kinshield.json")
    s = c.add_parser("proof", help="check a victim's sealed record without any network"); s.add_argument("file"); s.add_argument("--paid", help='the bank\'s own time for the payment, like "2027-01-05 14:20" in India'); s.add_argument("--fingerprint", help="the fingerprint in the complaint, if you have one")
    s = c.add_parser("link", help="which of these sealed records describe the same gang? No network"); s.add_argument("files", nargs="+")
    s = c.add_parser("bulletin", help="check a scam bulletin without any network"); s.add_argument("file"); s.add_argument("--key", required=True, help="the circle's public key")
    s = c.add_parser("keys", help="who may call this service, and the key that signs the log").add_subparsers(dest="keys", required=True)
    x = s.add_parser("add", help="make an API key, shown once"); x.add_argument("name"); x.add_argument("--role", choices=("pay", "desk", "admin"), required=True)
    y = s.add_parser("end", help="stop an API key"); y.add_argument("name"); y.add_argument("--in-hours", type=float, default=0)
    for z in (x, y, s.add_parser("list"), s.add_parser("rotate-log", help="change the log's signing key. Old receipts stay valid. Restart the service after it")):
        z.add_argument("--dir", default="kinshield-data")
    for n, h in (("backup", "encrypted copy of a running service"), ("restore", "bring a backup back into an empty folder")):
        s = c.add_parser(n, help=h + ". Passphrase from KS_BACKUP_PASS, or asked for"); s.add_argument("file"); s.add_argument("--dir", default="kinshield-data")
    s = c.add_parser("check", help="recompute the whole log and look for changes"); s.add_argument("--dir", default="kinshield-data")
    s = c.add_parser("ask", help="a sourced safety answer"); s.add_argument("question", nargs="+")
    s = c.add_parser("chase", help="run the chase agent on a synthetic case"); s.add_argument("--seed", type=int, default=1003)
    s = c.add_parser("ring", help="compare suspicious accounts with other banks, in code").add_subparsers(dest="ring", required=True)
    x = s.add_parser("init", help="make this bank's keys and card"); x.add_argument("--dir", default="kinshield-data"); x.add_argument("--name", required=True); x.add_argument("--url", required=True)
    x = s.add_parser("join", help="give every bank the same cards"); x.add_argument("cards", nargs="+"); x.add_argument("--dir", default="kinshield-data")
    x.add_argument("--need", type=int, default=2, help="how many banks must help to make one code"); x.add_argument("--board", required=True, help="the member that counts the codes")
    x = s.add_parser("status"); x.add_argument("--dir", default="kinshield-data")
    s.add_parser("demo", help="three real bank processes on this computer")
    c.add_parser("redteam", help="attack our own check and choose fixes")
    s = c.add_parser("record", help="save real runs for the public Lab page"); s.add_argument("file")
    c.add_parser("bench", help="chase agent against simple rules")
    o = a.parse_args(argv)
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8")
    show = lambda x: print(json.dumps(x, ensure_ascii=False, indent=2))  # noqa: E731
    if o.cmd == "serve":
        import uvicorn
        from .server import create
        uvicorn.run(create(o.dir, lab=o.lab), host=o.host, port=o.port)
    elif o.cmd == "verify":
        from pathlib import Path
        from .codec import unb64
        from .translog import verify_with
        wk = json.loads(Path(o.key).read_text("utf-8")) if Path(o.key[:200]).is_file() else {"log_key": o.key}
        changes = wk.get("key_changes") or []
        key = changes[0]["old"] if changes else wk["log_key"]
        d = json.loads(Path(o.file).read_text("utf-8"))
        rs = d.get("receipts") or [d]
        ok = [verify_with(r, unb64(key), changes) for r in rs]
        for i, good in enumerate(ok, 1):
            print(f"receipt {i}: {'genuine and unchanged' if good else 'NOT VALID'}")
        return 0 if all(ok) else 1
    elif o.cmd == "proof":
        from datetime import datetime
        from pathlib import Path
        from .claim import IST
        from .record import verify as check
        r = check(json.loads(Path(o.file).read_text("utf-8")), round(datetime.fromisoformat(o.paid).replace(tzinfo=IST).timestamp() * 1000) if o.paid else None, o.fingerprint)
        show(r)
        return 0 if r["ok"] else 1
    elif o.cmd == "link":
        from pathlib import Path
        from .link import link
        from .record import verify as check
        rs = [check(json.loads(Path(f).read_text("utf-8"))) for f in o.files]
        for f, r in zip(o.files, rs):
            if not r["ok"]:
                print(f"{f}: left out, the record is not valid ({r['why']})")
        x, say = link(rs), {"upi": "UPI ID", "account": "account", "phone": "number"}
        for g in x["groups"]:
            print(("Linked: " if len(g) > 1 else "On its own: ") + ", ".join(o.files[i] for i in g))
        for n in x["links"]:
            print(f"  {o.files[n['a']]} and {o.files[n['b']]}: " + ", ".join(f"same script ({b['v']}% alike)" if b["k"] == "script" else f"{say[b['k']]} {b['v']}" for b in n["by"]))
        print("A shared mark is a lead, not proof. A scammer can name an innocent person's account.")
        return 0 if all(r["ok"] for r in rs) else 1
    elif o.cmd == "bulletin":
        from pathlib import Path
        from . import bulletin as bl
        from .codec import unb64
        t = Path(o.file).read_text("utf-8").strip()
        r = bl.read(t)
        if not r or not bl.genuine(t, unb64(o.key)):
            print("NOT GENUINE"); return 1
        names = {v: k for k, v in bl.KINDS.items()}
        print(f"Genuine. Bulletin {r['no']}, {len(r['scripts'])} scripts: " + (", ".join(names.get(s["kind"], "other") for s in r["scripts"]) or "none"))
        return 0
    elif o.cmd == "keys":
        from .access import Access
        from .server import rotate_log
        try:
            if o.keys == "rotate-log":
                print(f"New log key {rotate_log(o.dir)}. Restart the service to use it. Old receipts stay valid."); return 0
            acc = Access(o.dir)
            if o.keys == "add":
                print(f"{acc.add(o.name, o.role)}\nShown once. It can: {o.role}.")
            elif o.keys == "end":
                acc.end(o.name, o.in_hours); print(f"{o.name} stops {'now' if not o.in_hours else f'in {o.in_hours:g} hours'}.")
            else:
                show(acc.list())
        except (ValueError, FileNotFoundError) as e:
            print(f"Stopped: {e}"); return 1
    elif o.cmd in ("backup", "restore", "check"):
        import getpass
        import os
        from . import backup as B
        try:
            word = "" if o.cmd == "check" else os.environ.get("KS_BACKUP_PASS") or getpass.getpass("Passphrase: ")
            if o.cmd == "backup":
                print(f"Saved {B.backup(o.dir, o.file, word) / 1024:,.0f} KB, encrypted. Without the passphrase it cannot be opened, by you either."); return 0
            r = B.check(o.dir) if o.cmd == "check" else B.restore(o.file, o.dir, word)
            print(f"{r['entries']} log entries. " + ("Whole and unchanged." if not r["problems"] else "PROBLEMS: " + "; ".join(r["problems"])))
            if o.cmd == "restore":
                print("Decisions made after this backup are not in it. Banks in your circle that saw them will refuse to sign the shorter log, and will say so.")
            return 1 if r["problems"] else 0
        except (ValueError, FileNotFoundError) as e:
            print(f"Stopped: {e}"); return 1
    elif o.cmd == "ring":
        from pathlib import Path
        from .circle import CircleError
        from .ring import Node, demo
        try:
            if o.ring == "demo":
                demo()
            elif o.ring == "init":
                Node.init(Path(o.dir) / "ring", o.name, o.url)
                print(f"Send this file to the other banks: {Path(o.dir) / 'ring' / 'card.json'}")
            elif o.ring == "join":
                f = Node(Path(o.dir) / "ring").join([json.loads(Path(p).read_text("utf-8")) for p in o.cards], o.need, o.board)
                print(f"Read this to every other bank by phone. It must match: {f}")
            else:
                show(Node(Path(o.dir) / "ring").status())
        except (CircleError, FileExistsError, FileNotFoundError) as e:
            print(f"Stopped: {e}"); return 1
    elif o.cmd == "ask":
        from .knowledge import Knowledge
        show(Knowledge().ask(" ".join(o.question)))
    elif o.cmd == "chase":
        from .agents.chase import World, chase
        r, run, _ = chase(World(o.seed))
        for s in run.steps:
            print(f"{s['n']:>3}  {s['tool']:<10} {s['args'].get('account', ''):<8} {s['why']}")
        show(r)
    elif o.cmd == "record":
        from .lab import record
        record(o.file)
    elif o.cmd == "redteam":
        from .agents.redteam import harden
        show(harden())
    else:
        from .agents.chase import bench
        show(bench())
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
