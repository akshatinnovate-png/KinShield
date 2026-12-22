"""Each installation gets its own secrets, and an older database keeps working."""
import json
import os
import stat
import subprocess
import sys


def _load(var, **env):
    code = "import json; from sutradhar import config as c; print(json.dumps([c.SALT, c.SESSION_SECRET]))"
    clean = {k: v for k, v in os.environ.items() if k not in ("SUTRADHAR_SALT", "SUTRADHAR_SESSION_SECRET")}
    r = subprocess.run([sys.executable, "-c", code], env=clean | {"SUTRADHAR_VAR": str(var)} | env, capture_output=True, text=True, check=True)
    return json.loads(r.stdout)


def test_secrets_are_random_kept_and_private(tmp_path):
    a, b = _load(tmp_path / "a"), _load(tmp_path / "b")
    assert a == _load(tmp_path / "a") and not set(a) & set(b) and all(len(x) == 64 for x in a)
    if os.name == "posix":
        assert stat.S_IMODE((tmp_path / "a" / "secrets.json").stat().st_mode) == 0o600
    assert _load(tmp_path / "a", SUTRADHAR_SALT="mine")[0] == "mine"


def test_an_older_database_keeps_its_salt_but_not_its_session_secret(tmp_path):
    (tmp_path / "sutradhar.db").touch()
    salt, session = _load(tmp_path)
    assert salt == "dev-only-salt-change-me" and len(session) == 64
