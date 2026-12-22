"""Cross-platform task runner: the Makefile's targets for machines without `make` (e.g. Windows).

    python tasks.py start     # everything in one go: installs what is missing, runs, opens the browser
    python tasks.py setup     # .venv + Python packages + Node packages + Playwright's Chromium
    python tasks.py run       # http://localhost:8000  (add --port 8100 to change it)
    python tasks.py test
    python tasks.py e2e       # needs `run` going in another terminal
    python tasks.py fast      # optional: build the Rust hot path (needs Rust from rustup.rs)
    python tasks.py models    # dataset -> train -> ONNX export -> evaluation
    python tasks.py seed      # reset the demo world

Real-browser data collection (`make collect`) is Linux-only and is not offered here.
"""
from __future__ import annotations

import argparse
import os
import shutil
import subprocess
import sys
import time
import urllib.request
import webbrowser
from pathlib import Path

ROOT = Path(__file__).resolve().parent
VENV = ROOT / ".venv"
PY = VENV / ("Scripts/python.exe" if os.name == "nt" else "bin/python")


def sh(cmd: list, cwd: Path = ROOT, env: dict | None = None) -> None:
    print("›", " ".join(str(c) for c in cmd), flush=True)
    r = subprocess.run([str(c) for c in cmd], cwd=cwd, env={**os.environ, **(env or {})})
    if r.returncode:
        sys.exit(r.returncode)


def tool(name: str) -> str:
    path = shutil.which(name)
    if not path:
        sys.exit(f"'{name}' was not found on PATH. Install it first (see README: Run it).")
    return path


def need_venv() -> None:
    if not PY.exists():
        sys.exit("No .venv yet: run `python tasks.py setup` first.")


def setup(_):
    if sys.version_info < (3, 11):
        sys.exit(f"Python 3.11 or newer is needed (this is {sys.version.split()[0]}).")
    if shutil.which("uv"):
        sh([tool("uv"), "venv", "-q", str(VENV)])
        sh([tool("uv"), "pip", "install", "-q", "--python", PY, "-e", ".[dev]"])
    else:
        if not PY.exists():
            sh([sys.executable, "-m", "venv", VENV])
        sh([PY, "-m", "pip", "install", "-q", "--upgrade", "pip"])
        sh([PY, "-m", "pip", "install", "-q", "-e", ".[dev]"])
    node = ROOT / "generators" / "node"
    sh([tool("npm"), "install", "--silent"], cwd=node)
    sh([tool("npx"), "playwright", "install", "chromium"], cwd=node)
    print("\nSetup done. Next: python tasks.py run, then open http://localhost:8000")


def run(a):
    need_venv()
    print(f"Open http://localhost:{a.port}/  (use localhost, not 127.0.0.1). Ctrl+C stops it.")
    sh([PY, "-m", "uvicorn", "sutradhar.web:app", "--port", a.port, "--no-access-log"])


def answers(port: str) -> bool:
    """True when a KinShield bank is serving on this port."""
    try:
        with urllib.request.urlopen(f"http://localhost:{port}/sutradhar/api/decisions?limit=1", timeout=3) as r:
            return r.status == 200
    except OSError:
        return False


def start(a):
    """One step for people who only want to use it. Needs Python, nothing else."""
    url = f"http://localhost:{a.port}/"
    if not a.check and answers(a.port):
        print(f"KinShield is already running at {url}")
        webbrowser.open(url)
        return
    if sys.version_info < (3, 11):
        sys.exit(f"KinShield needs Python 3.11 or newer (this is {sys.version.split()[0]}). Get it from python.org.")
    done, want = VENV / ".kinshield-ready", (ROOT / "pyproject.toml").read_text(encoding="utf-8")
    if not PY.exists() or not done.exists() or done.read_text(encoding="utf-8") != want:
        print("First start: downloading what KinShield needs. This takes a few minutes.", flush=True)
        if not PY.exists():
            sh([sys.executable, "-m", "venv", VENV])
        sh([PY, "-m", "pip", "install", "-q", "--disable-pip-version-check", "-e", "."])
        done.write_text(want, encoding="utf-8")
    server = subprocess.Popen([str(PY), "-m", "uvicorn", "sutradhar.web:app", "--port", a.port, "--no-access-log"], cwd=ROOT)
    try:
        for _ in range(120):
            if server.poll() is not None:
                sys.exit(f"KinShield could not start. Is something else using port {a.port}? Try: python tasks.py start --port 8100")
            if answers(a.port):
                break
            time.sleep(1)
        else:
            sys.exit("KinShield did not start within two minutes. The messages above say why.")
        if a.check:
            for path in ("", "shield/app.html", "sutradhar/panel", "demo", "login", "shield/lab/", "core/.well-known/kinshield.json", "core/lab/chase?seed=1"):
                with urllib.request.urlopen(url + path, timeout=30) as r:
                    print(r.status, r.url)
            return
        print(f"\nKinShield is running at {url}\nKeep this window open. Close it to stop.", flush=True)
        webbrowser.open(url)
        server.wait()
    finally:
        server.terminate()


def test(_):
    need_venv()
    sh([PY, "-m", "pytest", "-q"])


def e2e(a):
    sh([tool("node"), "e2e/flow.js"],
       env={"NODE_PATH": str(ROOT / "generators" / "node" / "node_modules"), "BASE": f"http://localhost:{a.port}"})


def fast(_):
    need_venv()
    tool("cargo")
    maturin = VENV / ("Scripts/maturin.exe" if os.name == "nt" else "bin/maturin")
    sh([maturin, "develop", "--release", "-q"], cwd=ROOT / "fastpath", env={"VIRTUAL_ENV": str(VENV)})


def models(_):
    need_venv()
    for mod in ("sutradhar.gen.build", "sutradhar.train", "sutradhar.export_onnx", "sutradhar.evaluate"):
        sh([PY, "-m", mod])
    print("\nResults: results/results.md")


def seed(_):
    need_venv()
    sh([PY, "-m", "sutradhar.seed", "--reset"])


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = ap.add_subparsers(dest="task", required=True)
    for name, fn in [("start", start), ("setup", setup), ("run", run), ("pitch", run), ("test", test), ("e2e", e2e),
                     ("fast", fast), ("models", models), ("seed", seed)]:
        p = sub.add_parser(name)
        if fn in (start, run, e2e):
            p.add_argument("--port", default="8000")
        if fn is start:
            p.add_argument("--check", action="store_true", help="start, open the main pages, stop (used by CI)")
        p.set_defaults(fn=fn)
    a = ap.parse_args()
    try:
        a.fn(a)
    except KeyboardInterrupt:
        pass


if __name__ == "__main__":
    main()
