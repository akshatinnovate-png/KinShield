# rag/aegis-edge

A copy of [AegisEdge](https://github.com/akshatinnovate-png/aegisedge) (commit cf3b8d0, MIT), our own offline hybrid RAG engine: backend, tests, scripts and console.
KinShield runs it inside its own process with sync and mesh turned off, through `core/kinshield/knowledge.py`.

One change from the original: `requirements.txt` pins `tokenizers<1`, because version 1.0 removed a method AegisEdge uses.

    pip install -r rag/aegis-edge/requirements.txt     # about 300 MB, optional
    cd rag/aegis-edge && python -m pytest -q           # needs requirements-dev.txt

Without it, KinShield answers from a small built-in BM25 index and says so.
