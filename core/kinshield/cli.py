"""kinshield serve | ring | verify | ask | chase | redteam | bench"""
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
        from .translog import verify_receipt
        key = json.loads(Path(o.key).read_text("utf-8"))["log_key"] if Path(o.key[:200]).is_file() else o.key
        d = json.loads(Path(o.file).read_text("utf-8"))
        rs = d.get("receipts") or [d]
        ok = [verify_receipt(r, unb64(key)) for r in rs]
        for i, good in enumerate(ok, 1):
            print(f"receipt {i}: {'genuine and unchanged' if good else 'NOT VALID'}")
        return 0 if all(ok) else 1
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
