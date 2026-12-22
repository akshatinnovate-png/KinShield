"""Grounded answers. The retrieval engine is AegisEdge (../rag/aegis-edge), our own offline hybrid RAG:
dense ONNX embeddings + sparse terms + rank fusion + MaxSim reranking, on Qdrant, with no network.

Answers are quotes with a source, never generated text, and the system says "I don't know" when
nothing matches. If AegisEdge's packages are not installed, a small BM25 index answers instead and
says so in `engine`."""
from __future__ import annotations

import asyncio
import json
import math
import os
import re
import sys
import tempfile
import threading
from collections import Counter
from importlib import resources
from pathlib import Path

HI = re.compile("[\u0900-\u097f]")
_WORD = re.compile("[a-z0-9]+|[\u0900-\u097f]+")
_STOP = set("a an the is are was i my me you your to of in on for and or it do does did how what when who will can if at by with from this that be have has not no am they he she we should would said says told tell someone there s t".split()) | set("है हैं का की के में से को और या मैं मुझे क्या कैसे ने पर तो वह यह हो".split())


def _stem(w: str) -> str:
    for s in ("ing", "ed", "es", "s"):
        if len(w) > len(s) + 3 and w.endswith(s):
            return w[:-len(s)]
    return w


def tokens(s: str) -> list[str]:
    return [_stem(w) for w in _WORD.findall(s.lower()) if w not in _STOP]


def load_cards() -> list[dict]:
    d = json.loads(resources.files("kinshield").joinpath("data/guidance.json").read_text("utf-8"))
    return [c | {"checked_on": d["checked_on"]} for c in d["cards"]]


class Bm25:
    name = "bm25"

    def __init__(self, docs: dict[str, str]):
        self.tf = {k: Counter(tokens(v)) for k, v in docs.items()}
        self.df = Counter(w for t in self.tf.values() for w in t)
        self.avg = sum(sum(t.values()) for t in self.tf.values()) / max(len(self.tf), 1)

    def search(self, q: str, k: int = 5) -> list[tuple[str, float]]:
        n, out = len(self.tf), []
        for d, t in self.tf.items():
            ln = sum(t.values())
            s = sum(math.log(1 + (n - self.df[w] + .5) / (self.df[w] + .5)) * t[w] * 2.2 / (t[w] + 1.2 * (.25 + .75 * ln / self.avg)) for w in set(tokens(q)) if w in t)
            if s:
                out.append((d, s))
        return sorted(out, key=lambda x: -x[1])[:k]


class Aegis:
    """Runs an AegisEdge node inside this process, on its own thread."""
    name = "aegis-edge"

    def __init__(self, docs: dict[str, list[str]], where: str | None = None, state: str | None = None):
        root = Path(where or os.environ.get("KS_AEGIS_DIR") or Path(__file__).resolve().parents[2] / "rag" / "aegis-edge")
        if not (root / "aegis" / "node.py").exists():
            raise ImportError("AegisEdge is not here")
        if str(root) not in sys.path:
            sys.path.insert(0, str(root))
        from aegis.config import Settings
        from aegis.node import EdgeNode
        s = Settings()
        models = Path(os.environ.get("KS_MODEL_DIR") or Path(tempfile.gettempdir()) / "kinshield-aegis-models")
        s.data_dir = Path(state or tempfile.mkdtemp(prefix="ks-aegis-"))
        s.inference.model_dir, s.policy_file = str(models), str(root / "config" / "policy.yaml")
        s.sync.enabled = s.mesh_enabled = False  # nothing leaves this machine
        self.loop = asyncio.new_event_loop()
        threading.Thread(target=self.loop.run_forever, daemon=True, name="aegis").start()
        self.node = self._run(self._boot(EdgeNode, s))
        # The embedder reads 128 tokens, so one card becomes several short entries.
        self.of = {self._run(self.node.remember(t, collection="semantic", source=k)).id: k for k, parts in docs.items() for t in parts if t.strip()}

    async def _boot(self, cls, s):
        return cls(s)

    def _run(self, coro):
        return asyncio.run_coroutine_threadsafe(coro, self.loop).result(60)

    def search(self, q: str, k: int = 5) -> list[tuple[str, float]]:
        best: dict[str, float] = {}
        for x in self._run(self.node.pipeline.search(q, k=3 * k, collection="semantic")).results:
            if (d := self.of.get(x["id"])) is not None:
                best[d] = max(best.get(d, -1e9), float(x["score"]))
        return sorted(best.items(), key=lambda x: -x[1])[:k]

    def close(self) -> None:
        self.loop.call_soon_threadsafe(self.loop.stop)


class Knowledge:
    def __init__(self, engine: str = "auto", cards: list[dict] | None = None):
        self.cards = {c["id"]: c for c in cards or load_cards()}
        docs = {k: f"{c['text']} {c.get('hi', '')} {c.get('tags', '')}" for k, c in self.cards.items()}
        self.bm25, self.aegis, self.why_not = Bm25(docs), None, None
        if engine != "bm25":
            try:
                self.aegis = Aegis({k: [c["text"], HI.sub("", c.get("tags", "")), c.get("hi", "") + " " + " ".join(re.findall("[\u0900-\u097f ]+", c.get("tags", "")))] for k, c in self.cards.items()})
            except Exception as e:  # noqa: BLE001 - optional engine: report the reason, keep answering
                if engine == "aegis":
                    raise ImportError(str(e)) from e
                self.why_not = f"{type(e).__name__}: {e}"

    @property
    def engine(self) -> str:
        return (self.aegis or self.bm25).name

    def ask(self, q: str, k: int = 3) -> dict:
        words = set(tokens(q))
        ranked = (self.aegis or self.bm25).search(q, 8)
        lex = dict(self.bm25.search(q, 20))
        # Answer only when the best card shares real vocabulary with the question; embeddings always return something.
        hits = [(d, s) for d, s in ranked if lex.get(d, 0) >= 2.0 and self._cover(d, words) >= .25]
        if not hits:
            return {"answer": None, "say": "I don't know. For a money loss call 1930 or your bank.", "sources": [], "engine": self.engine}
        hi = bool(HI.search(q))
        text = lambda c: c.get("hi") if hi and c.get("hi") else c["text"]  # noqa: E731
        top = self.cards[hits[0][0]]
        return {"answer": text(top), "engine": self.engine,
                "sources": [{"id": d, "text": text(self.cards[d]), "source": self.cards[d]["source"], "url": self.cards[d]["url"],
                             "status": self.cards[d]["status"], "checked_on": self.cards[d]["checked_on"]} for d, _ in hits[:k]]}

    def _cover(self, d: str, words: set[str]) -> float:
        return sum(w in self.bm25.tf[d] for w in words) / max(len(words), 1)
