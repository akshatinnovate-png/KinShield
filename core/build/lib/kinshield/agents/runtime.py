"""How KinShield's own agents are allowed to act.

An agent here is a loop: look, decide, act, look again. What it decides is up to its planner (rules,
search or a language model). What it can DO is fixed by this file:
  * it sees only the tools it was given, with checked arguments;
  * every call uses up a time and call budget;
  * a tool marked `needs_person` is only proposed. A person approves it, or it does not happen;
  * every step is hash-chained, so the trace cannot be edited later and can be replayed."""
from __future__ import annotations

import hashlib
from dataclasses import dataclass, field
from typing import Any, Callable

from ..codec import canon


@dataclass(frozen=True)
class Tool:
    name: str
    run: Callable[..., Any]
    args: dict[str, type]
    needs_person: bool = False
    about: str = ""


@dataclass(frozen=True)
class Call:
    tool: str
    args: dict
    why: str


@dataclass(frozen=True)
class Done:
    why: str


class Refused(Exception):
    pass


@dataclass
class Run:
    tools: dict[str, Tool]
    approve: Callable[[Call], bool] = lambda c: False  # no person present means no
    max_calls: int = 200
    clock: Callable[[], int] = lambda: 0  # seconds, for the trace
    steps: list[dict] = field(default_factory=list)
    calls: int = 0

    @classmethod
    def of(cls, *tools: Tool, **k) -> "Run":
        return cls({t.name: t for t in tools}, **k)

    def do(self, c: Call) -> Any:
        t = self.tools.get(c.tool)
        if t is None:
            self._note(c, "refused", "no such tool")
            raise Refused(f"{c.tool}: not one of this agent's tools")
        if set(c.args) != set(t.args) or any(type(c.args[k]) is not v for k, v in t.args.items()):
            self._note(c, "refused", "bad arguments")
            raise Refused(f"{c.tool}: bad arguments")
        if self.calls >= self.max_calls:
            self._note(c, "refused", "out of budget")
            raise Refused("out of budget")
        self.calls += 1
        if t.needs_person and not self.approve(c):
            self._note(c, "not approved", None)
            return None
        out = t.run(**c.args)
        self._note(c, "done", out)
        return out

    def finish(self, d: Done) -> None:
        self._note(Call("finish", {}, d.why), "done", None)

    def _note(self, c: Call, status: str, out: Any) -> None:
        prev = self.steps[-1]["hash"] if self.steps else "0" * 64
        s = {"n": len(self.steps) + 1, "at": self.clock(), "tool": c.tool, "args": c.args, "why": c.why, "status": status,
             "saw": hashlib.sha256(repr(out).encode()).hexdigest()[:16], "prev": prev}
        self.steps.append(s | {"hash": hashlib.sha256(canon(s)).hexdigest()})

    def loop(self, planner, state=None) -> Any:
        """planner.next() -> Call or Done; planner.see(call, result)."""
        while True:
            a = planner.next()
            if isinstance(a, Done):
                self.finish(a)
                return planner
            try:
                planner.see(a, self.do(a))
            except Refused as e:
                if self.calls >= self.max_calls:
                    self.finish(Done(str(e)))
                    return planner
                planner.see(a, e)


def check_trace(steps: list[dict]) -> bool:
    prev = "0" * 64
    for s in steps:
        body = {k: v for k, v in s.items() if k != "hash"}
        if s["prev"] != prev or hashlib.sha256(canon(body)).hexdigest() != s["hash"]:
            return False
        prev = s["hash"]
    return True
