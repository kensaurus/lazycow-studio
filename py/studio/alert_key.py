"""
FILE: py/studio/alert_key.py
PURPOSE: The address alerts go to, and its key (server/notify.mjs), kept sealed like the studio's sign-ins. Whoever has an
         ntfy topic or a webhook address can read or fake the alerts, so it is a secret and is in no backup.
OVERVIEW: save {address, key}, read and drop one sealed file, <data>/secrets/alerts.bin: DPAPI on Windows, the Keychain
          on macOS, the Secret Service on Linux (studio.youtube _protect). Each project has its own.
DEPENDENCIES: studio.config (DATA), studio.youtube (_protect, _unprotect, _write_secret, _vault_drop)
USAGE: python -m studio.alert_key save|read|drop   (request JSON on stdin); prints RESULT {"ok": true, "data": {...}}
NOTES: read answers with the address in the clear, to the server that started it and nobody else. No error names it.
"""
from __future__ import annotations

import hashlib
import json
import sys

from studio.config import DATA

FILE = DATA / "secrets" / "alerts.bin"


def _entry() -> str:
    """Its name in the computer's own key store, one for each project's data folder."""
    return f"alerts_{hashlib.sha256(str(DATA.resolve()).lower().encode()).hexdigest()[:8]}"


def save(req: dict) -> dict:
    from studio.youtube import _protect, _write_secret

    address, key = req.get("address"), req.get("key") or ""
    if not isinstance(address, str) or not address or not isinstance(key, str):
        raise ValueError("address and key")
    _write_secret(FILE, _protect(json.dumps({"address": address, "key": key}).encode(), _entry()))
    return {"saved": True}


def read(_req: dict | None = None) -> dict:
    from studio.youtube import _unprotect

    try:
        got = json.loads(_unprotect(FILE.read_bytes()).decode())
        return {"address": got["address"], "key": got["key"]}
    except (OSError, ValueError, KeyError, TypeError):  # another user's file, or an entry the key store no longer has
        raise ValueError("The saved address can no longer be read on this computer. Type it again.") from None


def drop(_req: dict | None = None) -> dict:
    from studio.youtube import _vault_drop

    FILE.unlink(missing_ok=True)
    _vault_drop(_entry())
    return {"saved": False}


def main(argv: list[str] | None = None) -> int:
    argv = sys.argv[1:] if argv is None else argv
    try:
        out = {"ok": True, "data": {"save": save, "read": read, "drop": drop}[argv[0]](json.loads(sys.stdin.read() or "{}"))}
    except (IndexError, KeyError):
        out = {"ok": False, "error": "usage: python -m studio.alert_key save|read|drop", "code": "bad_input", "status": 400}
    except ValueError as err:
        out = {"ok": False, "error": str(err) if "\n" not in str(err) else "bad request", "code": "alerts_key", "status": 409}
    except OSError as err:
        out = {"ok": False, "error": f"The address could not be kept ({type(err).__name__}).", "code": "alerts_key", "status": 500}
    sys.stdout.write("RESULT " + json.dumps(out, ensure_ascii=False) + "\n")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
