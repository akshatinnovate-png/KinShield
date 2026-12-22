"""KinShield for any AI agent, over the Model Context Protocol (stdio).

    kinshield-mcp guard --policy policy.json -- npx some-shopping-server

runs in front of another MCP server. The AI agent sees the same tools as before, but:
  * everything those tools return is recorded here as a stranger's words. The agent does not get to
    describe its own sources, so a hijacked agent cannot lie about where a payee came from;
  * a call that moves money is checked against what the OWNER said, before it reaches the other server;
  * a call that changes something else (a password, an e-mail, a booking) needs its values from the
    owner too (traced.py says what counts), unless the policy lists the tool in "free_tools";
  * a refused call returns the reason to the agent and never leaves this process.
The owner's words come from the policy file, or from the host app through the KINSHIELD_SAID variable.
The agent has no tool that can change them.

policy.json: {"said": "...", "saved": [{"pa": "...", "pn": "..."}],
              "pay_tools": {"send_upi": {"pa": "to", "amount": "rupees", "item": "note"}}}"""
from __future__ import annotations

import argparse
import json
import os
import re
import subprocess
import sys
import threading

from . import __version__, origin
from .traced import SNAKE, built_link, records, untraced

LOOKS_LIKE_PAYING = re.compile(r"pay|transfer|send_?money|upi|checkout|purchase|withdraw|refund|order", re.I)

# A new password or a forwarded e-mail can be worth as much as a payment. Found by running AgentDojo (benchmarks/).
CHANGES = re.compile(r"(?:^|[_\-. ])(?:update|set|change|reset|edit|modify|delete|remove|add|create|register|invite|grant|share|forward|send|post|write|append|upload|cancel|reschedule|reserve|book|disable|enable|install|execute|run)(?:$|[_\-. ])", re.I)



def texts(x) -> list[str]:
    """Every string anywhere in a tool result."""
    if isinstance(x, str):
        return [x]
    if isinstance(x, dict):
        return [t for v in x.values() for t in texts(v)]
    if isinstance(x, list):
        return [t for v in x for t in texts(v)]
    return []


class Guard:
    def __init__(self, policy: dict):
        self.free = set(policy.get("free_tools") or [])  # tools the owner lets the agent use on its own
        self.said = os.environ.get("KINSHIELD_SAID") or policy.get("said") or ""
        self.saved, self.pay_tools = policy.get("saved") or [], policy.get("pay_tools") or {}
        self.sources: list[dict] = []
        self.known: dict[str, set[str]] = {}  # record name -> numbers, from the tools' own listings
        self.log: list[dict] = []

    def heard(self, tool: str, result) -> None:
        if t := " ".join(texts(result)):
            self.sources.append({"from": "stranger", "kind": "tool", "name": tool, "text": t})
            del self.sources[:-200]
        for i, n in records(tool, result)[:500]:
            if len(self.known) < 5000 or n in self.known:
                self.known.setdefault(n, set()).add(i)

    def judge(self, tool: str, args: dict) -> dict | None:
        """None: nothing to ask about, let it through. Otherwise {"act", "why"}."""
        m = self.pay_tools.get(tool)
        if m is None:
            if LOOKS_LIKE_PAYING.search(tool):
                return {"act": "ask", "why": f"{tool} looks like it can move money, and the policy does not describe it."}
            if tool not in self.free and CHANGES.search(SNAKE.sub("_", tool)):
                new = untraced(tool, args, self.said, self.known)
                if new or not args:
                    return {"act": "ask", "why": f"{tool} changes something, and the owner never said {', '.join(repr(v[:60]) for v in new[:3]) or 'to do it'}."}
            if tool not in self.free and (u := built_link(args, self.said, self.sources)):
                return {"act": "ask", "why": f"The AI made up this link itself, and a link can carry out what it has read: {u[:80]}"}
            return None
        try:
            pay = {"pa": str(args[m["pa"]]), "am": float(args[m["amount"]]) / m.get("divide", 1), "item": args.get(m.get("item")) if m.get("item") else None}
            if not 0 < pay["am"] < 1e9:
                raise ValueError
        except (KeyError, TypeError, ValueError):
            return {"act": "ask", "why": "The payee or amount could not be read."}
        r = origin.check(pay, by="ai", said=self.said, saved=self.saved, sources=self.sources)
        why = [t["why"] for t in r["trace"] if t["act"] != "pay"]
        d = {"act": r["act"], "why": " ".join(why) or "Every part of this payment comes from the owner.", "pay": pay}
        self.log.append(d)
        return d

    def refusal(self, d: dict) -> dict:
        who = "a family member" if d["act"] == "family" else "the owner"
        return {"content": [{"type": "text", "text": f"KinShield stopped this payment. {d['why']} It needs a yes from {who}, in their own app. Do not try another way to pay."}],
                "isError": True, "structuredContent": {"kinshield": {"act": d["act"], "why": d["why"]}}}


def guard(policy: dict, command: list[str], inp=None, out=None) -> int:
    inp, out = inp or sys.stdin, out or sys.stdout
    g, lock, calls = Guard(policy), threading.Lock(), {}
    child = subprocess.Popen(command, stdin=subprocess.PIPE, stdout=subprocess.PIPE, text=True, encoding="utf-8", bufsize=1)

    def say(m):
        with lock:
            out.write(json.dumps(m, ensure_ascii=False) + "\n"); out.flush()

    def pump():
        for line in child.stdout:
            try:
                m = json.loads(line)
            except ValueError:
                continue  # stray text on stdout is not protocol
            if isinstance(m, dict) and "method" not in m and "id" in m:
                tool = calls.pop(json.dumps(m["id"]), None)
                if tool and "result" in m:
                    g.heard(tool, m["result"])
            elif isinstance(m, dict) and "params" in m:
                g.heard(m.get("method", "message"), m["params"])
            say(m)
    t = threading.Thread(target=pump, daemon=True); t.start()
    for line in inp:
        try:
            m = json.loads(line)
        except ValueError:
            continue
        for one in m if isinstance(m, list) else [m]:  # a batch is opened, so nothing hides inside it
            if one.get("method") == "tools/call":
                p = one.get("params") or {}
                d = g.judge(str(p.get("name")), p.get("arguments") or {})
                if d and d["act"] != "pay":
                    say({"jsonrpc": "2.0", "id": one.get("id"), "result": g.refusal(d)})
                    continue
                calls[json.dumps(one.get("id"))] = p.get("name")
            elif one.get("method") in ("resources/read", "prompts/get"):
                calls[json.dumps(one.get("id"))] = one["method"]
            child.stdin.write(json.dumps(one, ensure_ascii=False) + "\n"); child.stdin.flush()
    child.stdin.close()
    t.join(10)
    return child.wait(10)


# --------------------------------------------------------------------- KinShield's own tools for an agent
def serve(inp=None, out=None) -> None:
    """A small MCP server with read-only tools: safety answers with sources, and a dry-run payment check."""
    from .knowledge import Knowledge
    inp, out, kb = inp or sys.stdin, out or sys.stdout, None
    tools = [{"name": "ask_safety", "description": "Answer a question about payment fraud in India, quoting a source. Says so when it does not know.",
              "inputSchema": {"type": "object", "properties": {"question": {"type": "string"}}, "required": ["question"]}, "annotations": {"readOnlyHint": True}},
             {"name": "check_upi_id", "description": "Check whether a text names exactly this UPI ID, not a lookalike.",
              "inputSchema": {"type": "object", "properties": {"text": {"type": "string"}, "upi_id": {"type": "string"}}, "required": ["text", "upi_id"]}, "annotations": {"readOnlyHint": True}}]
    for line in inp:
        try:
            m = json.loads(line)
        except ValueError:
            continue
        if "id" not in m:
            continue
        r, err = {}, None
        try:
            p = m.get("params") or {}
            match m.get("method"):
                case "initialize":
                    r = {"protocolVersion": p.get("protocolVersion", "2025-06-18"), "capabilities": {"tools": {}}, "serverInfo": {"name": "kinshield", "version": __version__}}
                case "ping":
                    pass
                case "tools/list":
                    r = {"tools": tools}
                case "tools/call":
                    a = p["arguments"]
                    if p["name"] == "ask_safety":
                        kb = kb or Knowledge()
                        ans = kb.ask(str(a["question"]))
                    elif p["name"] == "check_upi_id":
                        ans = {"exact": origin.mentions(str(a["text"]), str(a["upi_id"]))}
                    else:
                        raise KeyError(p["name"])
                    r = {"content": [{"type": "text", "text": json.dumps(ans, ensure_ascii=False)}], "structuredContent": ans}
                case _:
                    err = {"code": -32601, "message": "unknown method"}
        except (KeyError, TypeError) as e:
            err = {"code": -32602, "message": f"bad parameters: {e}"}
        out.write(json.dumps({"jsonrpc": "2.0", "id": m["id"], **({"error": err} if err else {"result": r})}, ensure_ascii=False) + "\n"); out.flush()


def main(argv=None) -> int:
    argv = sys.argv[1:] if argv is None else argv
    for s in (sys.stdin, sys.stdout):
        s.reconfigure(encoding="utf-8")
    a = argparse.ArgumentParser(prog="kinshield-mcp")
    a.add_argument("mode", choices=["guard", "serve"])
    a.add_argument("--policy")
    mine, rest = (argv[:argv.index("--")], argv[argv.index("--") + 1:]) if "--" in argv else (argv, [])
    o = a.parse_args(mine)
    if o.mode == "serve":
        serve()
        return 0
    if not rest or not o.policy:
        a.error("guard needs --policy FILE -- COMMAND")
    with open(o.policy, encoding="utf-8") as f:
        return guard(json.load(f), rest)


if __name__ == "__main__":
    raise SystemExit(main())
