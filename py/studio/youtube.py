"""
FILE: py/studio/youtube.py
PURPOSE: Connect the project's YouTube channel once, then upload or schedule a reel's Short.
OVERVIEW: OAuth for an installed app (PKCE, loopback redirect to the studio), a stored
          refresh token, a resumable upload of the reel's youtube-shorts file with its
          approved title and description, and a read of what is on the channel.
          Every upload is written to the `posts` table, so one reel is never sent twice
          by accident and the home page can show what went out. The ranch's bilingual playlists
          (PLAYLISTS, from its overlay; none in any other project) are created on demand; public and scheduled videos are sorted into
          them by reel theme or title words, and a new upload joins its playlists.
DEPENDENCIES: Python stdlib (urllib, ctypes on Windows), certifi, studio.config, studio.posting, studio.reels
USAGE: python -m studio youtube status | auth-url | exchange --code C --state S |
       upload SLUG [--at 2026-11-08T19:00] [--privacy private|unlisted|public] [--force] | list |
       playlists | sort [--dry-run] | move --id POST_ID --at TIME | retitle --video ID --title TEXT
       server/review.mjs calls these for the Post panel.
TECHNICAL DETAILS: Google OAuth 2.0 for installed apps (code + PKCE S256, redirect
       http://127.0.0.1:4317/oauth/youtube). Scopes: youtube.upload, youtube.readonly.
       Upload: POST upload/youtube/v3/videos?uploadType=resumable, then PUT in 8 MB chunks.
       Scheduling: status.privacyStatus=private + status.publishAt (RFC 3339).
NOTES: The client id/secret come from STUDIO_YT_CLIENT_ID / STUDIO_YT_CLIENT_SECRET in the
       gitignored .env, or <data>/secrets/youtube_client.json (Google's download).
       The refresh token lives in <data>/secrets/youtube_token.bin: DPAPI-encrypted for this Windows user, or a marker pointing into the macOS Keychain / Linux Secret Service (owner-only file as last resort); encrypted for this
       Windows user (DPAPI); it is never printed. In Google's "Testing" mode the token
       lasts 7 days; publish the consent screen to make it last.
"""
from __future__ import annotations

import base64
import hashlib
import json
import os
import re
import secrets
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from contextlib import contextmanager
from datetime import datetime, timezone
from http.client import HTTPException
from pathlib import Path

from studio.config import DATA, RANCH, ROOT, own_dir, ranch_data
from studio.posting import aware, booked, posts, record, settle, with_offset

REDIRECT = "http://127.0.0.1:4317/oauth/youtube"  # the default; a Desktop client accepts any loopback port (redirect_uri())
# yt-analytics.readonly: watch time, % viewed, shares and subscribers per Short for studio.perf (a token from
# before it was added keeps working; press Connect YouTube again to allow it).
# openid + email: only to show which Google account is connected (the email in the id_token), nothing else.
# youtube.force-ssl: reading the comments on the channel's videos and answering them (studio.comments); YouTube
# allows comment calls only with it. A token from before it was added keeps working for everything else.
SCOPES = ("openid email https://www.googleapis.com/auth/youtube.upload https://www.googleapis.com/auth/youtube.readonly https://www.googleapis.com/auth/youtube"
          " https://www.googleapis.com/auth/yt-analytics.readonly https://www.googleapis.com/auth/youtube.force-ssl")


def redirect_uri(port: int | str | None = None) -> str:
    """Google's native-app flow: a Desktop client may return to 127.0.0.1 on any port, so the studio uses its own."""
    p = str(port or 4317)
    if not p.isdigit():
        raise ValueError("port must be a number")
    return f"http://127.0.0.1:{p}/oauth/youtube"
MANAGE = "https://www.googleapis.com/auth/youtube"  # playlists need it; upload and read do not
# Asked for only when the person connects that feature (incremental sign-in: include_granted_scopes keeps the rest):
# Search Console's queries for the website (studio.searchconsole) and the Google Business Profile's numbers and reviews
# (studio.gbp). A YouTube-only project never sees them on Google's consent screen.
EXTRA_SCOPES = {"search": "https://www.googleapis.com/auth/webmasters.readonly",
                "gbp": "https://www.googleapis.com/auth/business.manage"}


# A YouTube channel run as a Brand Account signs in as <name>-<digits>@pages.plusgoogle.com. Google refuses Search
# Console and the Business Profile to such an account ("Service unavailable"): those are allowed on a person's own
# Google account, kept beside the channels as a sign-in for Google tools only (no channel, no YouTube scopes).
BRAND_ACCOUNT = "@pages.plusgoogle.com"
TOOL_SCOPES = "openid email"


def scope_account(extra: str) -> str | None:
    """The connected account (main first) whose sign-in carries this extra feature's scope (EXTRA_SCOPES), or None."""
    global ACCOUNT
    keep = ACCOUNT
    try:
        for acct, f in _token_files():
            if not f.exists():
                continue
            ACCOUNT = acct
            try:
                if EXTRA_SCOPES[extra] in ((_load_token() or {}).get("scopes") or []):
                    return acct
            except (OSError, ValueError):
                continue
    finally:
        ACCOUNT = keep
    return None


def _tools_account() -> str | None:
    """Where Google tools (extra scopes) are asked for when the main sign-in is a Brand Account: the sign-in kept for
    tools if there is one, else a new id. None when the main sign-in can take them itself."""
    global ACCOUNT
    keep, out = ACCOUNT, None
    try:
        ACCOUNT = "main"
        main = _load_token() or {}
        if not str(main.get("account") or "").endswith(BRAND_ACCOUNT):
            return None
        for acct, f in _token_files()[1:]:
            ACCOUNT = acct
            if f.exists() and (_load_token() or {}).get("tools"):
                out = acct
                break
        return out or _next_account()
    finally:
        ACCOUNT = keep

# The ranch's bilingual playlists (shared/ranch/copy.json "youtube", part of the ranch overlay). A studio reel goes by
# its theme; any other video by words in its title. Any other project, and a clone, has none: their descriptions would
# name another place.
_RANCH: dict = (ranch_data("copy", {}) or {}).get("youtube") or {}
PLAYLISTS: list[dict] = list(_RANCH.get("playlists") or []) if RANCH else []
AUTH = "https://accounts.google.com/o/oauth2/v2/auth"
TOKEN = "https://oauth2.googleapis.com/token"
API = "https://www.googleapis.com/youtube/v3"
UPLOAD = "https://www.googleapis.com/upload/youtube/v3/videos"
SECRETS = DATA / "secrets"
CHUNK = 8 * 1024 * 1024  # a multiple of 256 KiB, as the resumable protocol asks
TRAVEL = "19"  # YouTube category: Travel & Events


# ---------- secrets: DPAPI on Windows, the Keychain on macOS, the Secret Service on Linux ----------
# On macOS and Linux the .bin file holds only a marker ("vault:<name>"); the token itself is in the
# operating system's store. Without one (a bare Linux server), the file is kept owner-only (0600).
# The name ends in a mark of the project's data folder: until 0.64.0 it was "facebook" for every project, so a second
# project's sign-in took the place of the first one's, which then posted to the wrong Page.

VAULT = "lazycow-studio"
MARK = b"vault:"


def _have(tool: str) -> bool:
    import shutil

    return shutil.which(tool) is not None


def _vault_put(name: str, data: bytes) -> bool:
    import base64
    import subprocess

    secret = base64.b64encode(data).decode("ascii")
    if sys.platform == "darwin" and _have("security"):
        # Said to `security` on its standard input: on the command line any program could read it in the process list.
        # It takes lines of up to 4,095 characters; a longer secret still goes the old way.
        said = f'add-generic-password -U -a "{name}" -s "{VAULT}:{name}" -w "{secret}"\n'
        if len(said) < 4000 and re.fullmatch(r"[\w.:@ -]+", name + VAULT):
            subprocess.run(["security", "-i"], input=said.encode(), capture_output=True)
            try:
                if _vault_get(name) == data:
                    return True
            except (OSError, ValueError):
                pass
        r = subprocess.run(["security", "add-generic-password", "-U", "-a", name, "-s", f"{VAULT}:{name}", "-w", secret], capture_output=True)
        return r.returncode == 0
    if sys.platform.startswith("linux") and _have("secret-tool"):
        r = subprocess.run(["secret-tool", "store", "--label", f"Lazycow Studio {name}", "service", VAULT, "key", name], input=secret.encode(), capture_output=True)
        return r.returncode == 0
    return False


def _vault_get(name: str) -> bytes:
    import base64
    import subprocess

    if sys.platform == "darwin":
        r = subprocess.run(["security", "find-generic-password", "-a", name, "-s", f"{VAULT}:{name}", "-w"], capture_output=True)
    else:
        r = subprocess.run(["secret-tool", "lookup", "service", VAULT, "key", name], capture_output=True)
    if r.returncode != 0 or not r.stdout.strip():
        raise OSError(f"the stored {name} is missing from this computer's key store; connect again")
    return base64.b64decode(r.stdout.strip())


def _vault_drop(name: str) -> None:
    """Take a secret out of the system's key store. Nothing to do on Windows, where the sealed file is all there is."""
    import subprocess

    if sys.platform == "darwin" and _have("security"):
        subprocess.run(["security", "delete-generic-password", "-a", name, "-s", f"{VAULT}:{name}"], capture_output=True)
    elif sys.platform.startswith("linux") and _have("secret-tool"):
        subprocess.run(["secret-tool", "clear", "service", VAULT, "key", name], capture_output=True)


def _own_name(name: str) -> str:
    """The name in the key store, one for each project's data folder; a name that has such a mark already keeps it."""
    if re.search(r"_[0-9a-f]{8}$", name):
        return name
    return f"{name}_{hashlib.sha256(str(SECRETS.resolve()).lower().encode()).hexdigest()[:8]}"


def _forget_secret(path: Path) -> None:
    """A disconnect: the file goes, and what it points at in the system's key store."""
    try:
        kept = path.read_bytes()
    except OSError:
        kept = b""
    if kept.startswith(MARK) and not _held_elsewhere(path, kept):
        _vault_drop(kept[len(MARK):].decode())
    path.unlink(missing_ok=True)


def _held_elsewhere(path: Path, kept: bytes) -> bool:
    """An entry named before 0.64.0 can be the sign-in of another project as well: then only this project's file goes.
    Not sure counts as yes. An entry left behind is harmless; one taken away signs the other project out."""
    name = kept[len(MARK):].decode()
    if _own_name(name) == name:
        return False
    listed = Path(os.environ.get("STUDIO_HOME") or Path.home() / ".lazycow") / "workspaces.json"
    try:
        said = json.loads(listed.read_text(encoding="utf-8"))
        others = [Path((w.get("env") or {}).get("STUDIO_DATA") or "") / "secrets" for w in [*(said.get("list") or []), *(said.get("gone") or [])] if w.get("id") != "main"]
    except FileNotFoundError:
        return False  # the only project there is
    except (OSError, ValueError, AttributeError, TypeError):
        return True
    here = path.parent.resolve()
    if here in [o.resolve() for o in others]:
        return True  # the first project is not in that list by its folder, and it may hold the same entry
    for o in others:
        try:
            if (o / path.name).read_bytes() == kept:
                return True
        except FileNotFoundError:
            continue
        except OSError:
            return True
    return False


def _write_secret(path: Path, data: bytes) -> None:
    """Owner-only on macOS and Linux (0700 folder, 0600 file); Windows keeps its own ACLs."""
    path.parent.mkdir(parents=True, exist_ok=True)
    if sys.platform != "win32":
        os.chmod(path.parent, 0o700)
        fd = os.open(path, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600)
        with os.fdopen(fd, "wb") as f:
            f.write(data)
        os.chmod(path, 0o600)
    else:
        path.write_bytes(data)


def _protect(data: bytes, name: str = "youtube_token") -> bytes:
    if sys.platform != "win32":
        name = _own_name(name)
        return MARK + name.encode() if _vault_put(name, data) else data
    import ctypes
    from ctypes import wintypes

    class Blob(ctypes.Structure):
        _fields_ = [("cbData", wintypes.DWORD), ("pbData", ctypes.POINTER(ctypes.c_char))]

    src = Blob(len(data), ctypes.cast(ctypes.create_string_buffer(data, len(data)), ctypes.POINTER(ctypes.c_char)))
    out = Blob()
    if not ctypes.windll.crypt32.CryptProtectData(ctypes.byref(src), None, None, None, None, 0, ctypes.byref(out)):
        raise OSError("could not encrypt the sign-in for this Windows user")
    try:
        return ctypes.string_at(out.pbData, out.cbData)
    finally:
        ctypes.windll.kernel32.LocalFree(out.pbData)


def _unprotect(data: bytes) -> bytes:
    if sys.platform != "win32":
        return _vault_get(data[len(MARK):].decode()) if data.startswith(MARK) else data
    import ctypes
    from ctypes import wintypes

    class Blob(ctypes.Structure):
        _fields_ = [("cbData", wintypes.DWORD), ("pbData", ctypes.POINTER(ctypes.c_char))]

    src = Blob(len(data), ctypes.cast(ctypes.create_string_buffer(data, len(data)), ctypes.POINTER(ctypes.c_char)))
    out = Blob()
    if not ctypes.windll.crypt32.CryptUnprotectData(ctypes.byref(src), None, None, None, None, 0, ctypes.byref(out)):
        raise OSError("the stored sign-in belongs to another Windows user; connect again")
    try:
        return ctypes.string_at(out.pbData, out.cbData)
    finally:
        ctypes.windll.kernel32.LocalFree(out.pbData)


ACCOUNT = "main"  # which of this project's YouTube accounts the calls act as (use()); "main" is the one Shorts post to
ACCOUNT_RX = re.compile(r"main|a[0-9]{1,3}")


def use(account: str | None) -> None:
    """Act as one of this project's YouTube accounts: "main" (the channel Shorts post to) or a2, a3, ... (more channels
    connected with "Connect another account": a personal channel for long videos, a second brand)."""
    global ACCOUNT
    acct = account or "main"
    if not ACCOUNT_RX.fullmatch(acct):
        raise RuntimeError("account: main, or a2, a3, ... (python -m studio youtube accounts)")
    ACCOUNT = acct


def _token_path() -> Path:
    return SECRETS / ("youtube_token.bin" if ACCOUNT == "main" else f"youtube_token-{ACCOUNT}.bin")


def _token_files() -> list[tuple[str, Path]]:
    extra = [(p.stem.split("-", 1)[1], p) for p in SECRETS.glob("youtube_token-a*.bin") if ACCOUNT_RX.fullmatch(p.stem.split("-", 1)[1])]
    return [("main", SECRETS / "youtube_token.bin"), *sorted(extra, key=lambda x: int(x[0][1:]))]


def accounts() -> list[dict]:
    """Every YouTube account connected in this project, main first: id, Google account, channel."""
    global ACCOUNT
    keep, out = ACCOUNT, []
    try:
        for acct, f in _token_files():
            if not f.exists():
                continue
            ACCOUNT = acct
            try:
                tok = _load_token() or {}
            except (OSError, ValueError) as err:
                out.append({"id": acct, "error": str(err)[:200]})
                continue
            ch = tok.get("channel") or {}
            out.append({"id": acct, "email": tok.get("account"), "channel": ch.get("title"), "handle": ch.get("handle"),
                        "channelId": ch.get("id"), "since": tok.get("since"), "shorts": acct == "main",
                        **({"tools": [e for e, s in EXTRA_SCOPES.items() if s in (tok.get("scopes") or [])]} if tok.get("tools") else {})})
    finally:
        ACCOUNT = keep
    return out


def channel_accounts() -> list[dict]:
    """The accounts that are YouTube channels: accounts() without a sign-in made for Google tools only (Search Console,
    the Maps listing). 2 Dec 2026: such a sign-in has no channel, so channel checks and comments counted it as missing
    YouTube permissions."""
    return [a for a in accounts() if "tools" not in a]


def _signin_ended() -> bool:
    """Whether Google refused the sign-in that is saved now (_note_ended). A newer token file makes the note void."""
    try:
        at = (json.loads((DATA / "perf" / "google-signin.json").read_text(encoding="utf-8")).get(ACCOUNT) or {}).get("at")
        return bool(at) and datetime.fromisoformat(at).timestamp() >= int(_token_path().stat().st_mtime)
    except (OSError, ValueError, AttributeError):
        return False


def _note_ended(tok: dict, error: str) -> None:
    """Keep that Google ended this account's sign-in, for the Problems list (server/problems.mjs readErrors): the sign-in
    kept for Google tools reads only the Maps listing and Search Console, so no other check would ever say it is gone.
    25 Dec 2026: it was, for days, and nothing said so. Nothing clears the note: _signin_ended compares it."""
    try:
        f = DATA / "perf" / "google-signin.json"
        try:
            had = json.loads(f.read_text(encoding="utf-8"))
        except (OSError, ValueError):
            had = {}
        had = had if isinstance(had, dict) else {}
        if _signin_ended():
            return  # the same sign-in, said before: "at" stays the first time it was refused, not the last try
        had[ACCOUNT] = {"error": error[:200], "code": "auth", "at": datetime.now(timezone.utc).isoformat(timespec="seconds"),
                        "account": ACCOUNT, "tools": [e for e, s in EXTRA_SCOPES.items() if s in (tok.get("scopes") or [])] if tok.get("tools") else []}
        f.parent.mkdir(parents=True, exist_ok=True)
        f.write_text(json.dumps(had, ensure_ascii=False), encoding="utf-8")
    except (OSError, ValueError):
        pass  # a note that cannot be kept must not hide the error itself


def _next_account() -> str:
    """The id a newly connected account gets: main when the project has none yet, else a2, a3, ..."""
    have = {a for a, f in _token_files() if f.exists()}
    if "main" not in have:
        return "main"
    k = 2
    while f"a{k}" in have:
        k += 1
    return f"a{k}"


def _load_token() -> dict | None:
    p = _token_path()
    if not p.exists():
        return None
    return json.loads(_unprotect(p.read_bytes()).decode("utf-8"))


def _save_token(tok: dict) -> None:
    name = "youtube_token" if ACCOUNT == "main" else f"youtube_token-{ACCOUNT}"
    _write_secret(_token_path(), _protect(json.dumps(tok).encode("utf-8"), name))


# The Google app every project can use (Settings › YouTube › "Use this Google app in every project"): kept in the studio
# home beside workspaces.json, so a project made in the studio can connect its own YouTube accounts without its own app.
HOME_APP = Path(os.environ.get("STUDIO_HOME") or Path.home() / ".lazycow") / "youtube_client.json"


def _app_file() -> Path | None:
    for p in (SECRETS / "youtube_client.json", own_dir(ROOT) / "youtube_client.json", HOME_APP):
        if p.exists():
            return p
    return None


def share_app(on: bool = True) -> dict:
    """Use this project's Google app in every project (a copy in the studio home), or stop (the copy is removed;
    projects with their own app keep it)."""
    if on:
        mine = SECRETS / "youtube_client.json"
        if not mine.exists():
            raise RuntimeError("This project has no Google app of its own to share: add the app file first.")
        HOME_APP.parent.mkdir(parents=True, exist_ok=True)
        _write_secret(HOME_APP, mine.read_bytes())
    else:
        HOME_APP.unlink(missing_ok=True)
    return app_info()


def client() -> tuple[str, str] | None:
    cid, sec = os.environ.get("STUDIO_YT_CLIENT_ID", ""), os.environ.get("STUDIO_YT_CLIENT_SECRET", "")
    if cid and sec:
        return cid, sec
    p = _app_file()
    if p:
        raw = json.loads(p.read_text(encoding="utf-8"))
        app = raw.get("installed") or raw.get("web") or {}
        if app.get("client_id") and app.get("client_secret"):
            return app["client_id"], app["client_secret"]
    return None


def app_info() -> dict:
    """Which Google app the studio signs in with: where it comes from and its Cloud project. Never the secret."""
    if os.environ.get("STUDIO_YT_CLIENT_ID") and os.environ.get("STUDIO_YT_CLIENT_SECRET"):
        cid = os.environ["STUDIO_YT_CLIENT_ID"]
        return {"set": True, "source": "env", "type": "unknown", "project": None, "projectNumber": cid.split("-")[0]}
    p = _app_file()
    if not p:
        return {"set": False}
    raw = json.loads(p.read_text(encoding="utf-8"))
    kind = "desktop" if "installed" in raw else "web" if "web" in raw else "unknown"
    app = raw.get("installed") or raw.get("web") or {}
    return {"set": bool(app.get("client_id")), "source": "studio" if p == HOME_APP else "file", "type": kind, "project": app.get("project_id"),
            "projectNumber": (app.get("client_id") or "").split("-")[0] or None, "shared": HOME_APP.exists()}


def set_app(text: str) -> dict:
    """Save the app Google gives you (the JSON from Google Cloud › Clients › Download). Desktop type recommended."""
    try:
        raw = json.loads(text)
    except ValueError:
        raise ValueError("That is not the file Google gives you: in Google Cloud open Clients, press the download icon, and pick that .json file.")
    if "installed" not in raw and "web" not in raw:
        raise ValueError("That file is not an OAuth client. In Google Cloud create a client of type Desktop app and download its JSON.")
    app = raw.get("installed") or raw.get("web")
    if not str(app.get("client_id", "")).endswith(".apps.googleusercontent.com") or not app.get("client_secret"):
        raise ValueError("The file is missing its client ID or secret. Download it again from Google Cloud › Clients.")
    if "web" in raw:
        raise ValueError("This client is the Web type. Create one of type Desktop app instead: it works on any port and needs no redirect list.")
    keep = {"installed": {k: app[k] for k in ("client_id", "client_secret", "project_id", "auth_uri", "token_uri") if k in app}}
    SECRETS.mkdir(parents=True, exist_ok=True)
    if _token_path().exists():  # a sign-in belongs to the app that made it
        _forget_secret(_token_path())
    _write_secret(SECRETS / "youtube_client.json", json.dumps(keep).encode("utf-8"))
    return app_info()


def forget_app() -> dict:
    disconnect()
    for p in (SECRETS / "youtube_client.json",):
        p.unlink(missing_ok=True)
    return app_info()


def disconnect() -> None:
    """Sign out: ask Google to revoke the studio's access, then forget the token."""
    try:
        tok = _load_token()
    except OSError:
        tok = None
    if tok and tok.get("refresh_token"):
        _call("POST", "https://oauth2.googleapis.com/revoke", data=urllib.parse.urlencode({"token": tok["refresh_token"]}).encode(),
              headers={"content-type": "application/x-www-form-urlencoded"}, timeout=20)
    _forget_secret(_token_path())


def expected_channel() -> str:
    """The channel this project posts to (STUDIO_YT_CHANNEL: an @handle or a UC… id), or "" for any."""
    return os.environ.get("STUDIO_YT_CHANNEL", "").strip()


def channel_mismatch(ch: dict | None) -> str | None:
    """A plain sentence when the signed-in channel is not the project's channel, else None."""
    want = expected_channel()
    if not want or not ch:
        return None
    have = {str(ch.get("id", "")).lower(), str(ch.get("handle", "")).lower().lstrip("@")}
    if want.lower().lstrip("@") in have:
        return None
    return (f"You signed in to the channel \"{ch.get('title')}\" ({ch.get('handle') or ch.get('id')}), but this project posts to {want}. "
            f"Press Connect YouTube again and pick the Google account that owns {want} (a channel you only manage cannot be used by apps).")


def _email_from(id_token: str | None) -> str | None:
    """The account's email from the id_token Google returned on this TLS call (shown, never trusted for access)."""
    if not id_token or id_token.count(".") != 2:
        return None
    part = id_token.split(".")[1]
    try:
        return json.loads(base64.urlsafe_b64decode(part + "=" * (-len(part) % 4))).get("email")
    except (ValueError, TypeError):
        return None


# ---------- HTTP ----------

def _call(method: str, url: str, *, data: bytes | None = None, headers: dict | None = None, timeout: int = 120):
    req = urllib.request.Request(url, data=data, method=method, headers=headers or {})
    try:
        with urllib.request.urlopen(req, timeout=timeout, context=_tls()) as r:
            body = r.read()
            return r.status, dict(r.headers), body
    except urllib.error.HTTPError as err:
        try:
            return err.code, dict(err.headers), err.read()
        except (OSError, HTTPException):  # its words stopped on the way: the status alone says enough
            return err.code, dict(err.headers), b""


def _tls():
    try:
        import certifi
        import ssl

        return ssl.create_default_context(cafile=certifi.where())
    except Exception:
        return None


def _json(body: bytes) -> dict:
    try:
        return json.loads(body.decode("utf-8") or "{}")
    except ValueError:
        return {}


def _google_error(status: int, body: bytes) -> str:
    j = _json(body)
    err = j.get("error")
    if isinstance(err, dict):
        reasons = ",".join(e.get("reason", "") for e in err.get("errors", []) if e.get("reason"))
        return f"YouTube {status}: {err.get('message', '')}{f' ({reasons})' if reasons else ''}"
    if isinstance(err, str):
        return f"Google {status}: {err} {j.get('error_description', '')}".strip()
    return f"YouTube {status}"


# ---------- OAuth ----------

def auth_url(port: int | str | None = None, hint: str | None = None, account: str = "main", extra: tuple[str, ...] = ()) -> str:
    """Google's own sign-in, always with the account chooser (prompt=select_account) so the person picks the
    account that owns the channel; `hint` (an email) preselects it. Consent is asked again so a refresh token
    is always returned. account: "main" (again), an existing id (sign it in again), or "new" (another channel).
    extra: features whose scope is asked for too ("search", "gbp": EXTRA_SCOPES), on top of what was granted."""
    acct = _next_account() if account == "new" else account
    if not ACCOUNT_RX.fullmatch(acct or ""):
        raise RuntimeError("account: main, new, or a2, a3, ...")
    tools = bool(extra) and acct == "main" and (_tools_account() or "")
    if tools:
        acct = tools  # a Brand Account cannot hold Search Console or the Business Profile: ask the person's own account
    c = client()
    if not c:
        raise RuntimeError("No Google app yet: open Settings › General › YouTube and add the app file from your own Google Cloud project.")
    verifier = secrets.token_urlsafe(64)[:96]
    challenge = base64.urlsafe_b64encode(hashlib.sha256(verifier.encode()).digest()).rstrip(b"=").decode()
    state = secrets.token_urlsafe(24)
    redirect = redirect_uri(port)
    SECRETS.mkdir(parents=True, exist_ok=True)
    (SECRETS / "youtube_pending.json").write_text(json.dumps({"state": state, "verifier": verifier, "at": time.time(), "redirect": redirect,
                                                            "account": acct, "tools": bool(tools), "extra": [e for e in extra if e in EXTRA_SCOPES]}), encoding="utf-8")
    q = {
        "client_id": c[0], "redirect_uri": redirect, "response_type": "code",
        "scope": " ".join([TOOL_SCOPES if tools else SCOPES, *(EXTRA_SCOPES[e] for e in extra if e in EXTRA_SCOPES)]),
        "access_type": "offline", "prompt": "select_account consent", "state": state,
        "code_challenge": challenge, "code_challenge_method": "S256", "include_granted_scopes": "true",
    }
    if hint and "@" in hint:
        q["login_hint"] = hint.strip()
    return AUTH + "?" + urllib.parse.urlencode(q)


_BOX = {"youtube": "YouTube", "search": "Search Console", "gbp": "Google Business Profile"}


def _granted(scopes: list[str]) -> set[str]:
    yt = "https://www.googleapis.com/auth/youtube"
    return {e for e, s in EXTRA_SCOPES.items() if s in scopes} | ({"youtube"} if {yt + ".upload", yt + ".readonly"} <= set(scopes) else set())


def _unticked(asked: set[str], tok: dict) -> tuple[set[str], bool]:
    """(what this sign-in has no permission for, may it replace the one that is there). Google's last page has a box for each
    permission, all empty at first, and signs the person in with none ticked (25 Dec 2026: "signed in", and nothing could be
    read). A sign-in that still works is never replaced by one that can do less for the same account."""
    try:
        old = _load_token() or {}
    except (OSError, ValueError, RuntimeError):
        old = {}  # one that cannot be read (damaged, or another Windows user's) is what connecting again repairs
    has = _granted(tok["scopes"])
    kept = _granted(old.get("scopes") or []) if old.get("account") == tok["account"] and not _signin_ended() else set()
    missing = (asked | kept) - has
    return missing, not kept - has and "youtube" not in missing and bool(has or not asked)


def exchange(code: str, state: str) -> dict:
    pend_path = SECRETS / "youtube_pending.json"
    if not pend_path.exists():
        raise RuntimeError("no sign-in was started from the studio")
    pend = json.loads(pend_path.read_text(encoding="utf-8"))
    # Checked before the pending sign-in is used up: a stray or forged return (wrong state) must not cancel
    # the sign-in the owner is in the middle of. A matching state is single-use.
    if not secrets.compare_digest(str(pend.get("state", "")), state or ""):
        raise RuntimeError("sign-in state did not match; start again from the studio")
    pend_path.unlink(missing_ok=True)
    if time.time() - pend.get("at", 0) > 900:
        raise RuntimeError("sign-in took longer than 15 minutes; start again")
    use(pend.get("account") or "main")
    cid, sec = client() or ("", "")
    form = urllib.parse.urlencode({
        "code": code, "client_id": cid, "client_secret": sec, "redirect_uri": pend.get("redirect") or REDIRECT,
        "grant_type": "authorization_code", "code_verifier": pend["verifier"],
    }).encode()
    status, _, body = _call("POST", TOKEN, data=form, headers={"content-type": "application/x-www-form-urlencoded"})
    if status != 200:
        raise RuntimeError(_google_error(status, body))
    j = _json(body)
    if not j.get("refresh_token"):
        raise RuntimeError("Google returned no refresh token; remove the studio's access in your Google account and connect again")
    tok = {"refresh_token": j["refresh_token"], "access_token": j["access_token"], "expires": time.time() + int(j.get("expires_in", 3600)) - 60,
           "scopes": j.get("scope", "").split(), "account": _email_from(j.get("id_token")), "since": time.time(),
           "project": (app_info().get("project") or None)}
    if pend.get("tools"):  # a sign-in for Google tools only: no channel to read or check
        if str(tok["account"] or "").endswith(BRAND_ACCOUNT):
            raise RuntimeError("Pick your own Google account, not the channel's Brand Account: Google allows Search Console"
                               " and the Business Profile only on a person's account.")
        tok["tools"] = True
    missing, better = _unticked(set(pend.get("extra") or []) | (set() if pend.get("tools") else {"youtube"}), tok)
    unticked = RuntimeError(f"Google gave no permission for {' or '.join(n for e, n in _BOX.items() if e in missing)}."
                            " Sign in again and tick every box on Google's last page.")
    if not better:
        raise unticked
    if pend.get("tools"):
        _save_token(tok)
        if missing:
            raise unticked
        return {"connected": True, "channel": None, "account": ACCOUNT, "tools": True}
    _save_token(tok)
    ch = channel()
    wrong = channel_mismatch(ch) if ACCOUNT == "main" else None  # the project's own channel binds Shorts, not the others
    if wrong:  # never keep a sign-in that would post to the wrong channel
        disconnect()
        raise RuntimeError(wrong)
    tok["channel"] = ch
    _save_token(tok)
    if missing:  # the channel is connected; what was asked for on top is not
        raise unticked
    return {"connected": True, "channel": ch, "account": ACCOUNT}


def access_token() -> str:
    tok = _load_token()
    if not tok:
        raise RuntimeError("YouTube is not connected")
    if tok.get("access_token") and tok.get("expires", 0) > time.time():
        return tok["access_token"]
    cid, sec = client() or ("", "")
    form = urllib.parse.urlencode({"client_id": cid, "client_secret": sec, "refresh_token": tok["refresh_token"], "grant_type": "refresh_token"}).encode()
    status, _, body = _call("POST", TOKEN, data=form, headers={"content-type": "application/x-www-form-urlencoded"})
    if status != 200:
        msg = _google_error(status, body)
        if "invalid_grant" in msg:
            _note_ended(tok, msg)
            # Google: an External app in "Testing" gets refresh tokens that expire after 7 days.
            days = (time.time() - tok.get("since", time.time())) / 86400
            msg += (" (the sign-in expired after about a week: your Google app is probably still in Testing. In Google Cloud open"
                    " Google Auth Platform › Audience, press Publish app, then press Connect YouTube again)" if 6 <= days <= 8
                    else " (the sign-in expired or was removed; press Connect YouTube again)")
        raise RuntimeError(msg)
    j = _json(body)
    tok.update(access_token=j["access_token"], expires=time.time() + int(j.get("expires_in", 3600)) - 60)
    _save_token(tok)
    return tok["access_token"]


def _get(path: str, **params) -> dict:
    status, _, body = _call("GET", f"{API}/{path}?{urllib.parse.urlencode(params)}", headers={"authorization": f"Bearer {access_token()}"})
    if status != 200:
        raise RuntimeError(_google_error(status, body))
    return _json(body)


def _post(path: str, resource: dict, **params) -> dict:
    status, _, body = _call("POST", f"{API}/{path}?{urllib.parse.urlencode(params)}", data=json.dumps(resource).encode("utf-8"),
                            headers={"authorization": f"Bearer {access_token()}", "content-type": "application/json; charset=UTF-8"})
    if status not in (200, 201):
        msg = _google_error(status, body)
        if "insufficient" in msg.lower() or status == 403 and "scope" in msg.lower():
            msg += " (press Connect YouTube again to allow playlists)"
        raise RuntimeError(msg)
    return _json(body)


def channel() -> dict:
    items = _get("channels", part="snippet,contentDetails", mine="true").get("items", [])
    if not items:
        raise RuntimeError("this Google account has no YouTube channel; pick the channel this project posts to when signing in")
    c = items[0]
    return {"id": c["id"], "title": c["snippet"]["title"], "handle": c["snippet"].get("customUrl", ""),
            "uploads": c["contentDetails"]["relatedPlaylists"]["uploads"]}


def status() -> dict:
    info = app_info()
    out = {"app": bool(client()), "appInfo": info, "connected": False}
    tok = None
    try:
        tok = _load_token()
    except OSError as err:
        out["error"] = str(err)
    if tok:
        scopes = tok.get("scopes") or []
        out.update(connected=True, channel=tok.get("channel"), playlists=MANAGE in scopes, account=tok.get("account"),
                   analytics="https://www.googleapis.com/auth/yt-analytics.readonly" in scopes, since=tok.get("since"))
    return out


# ---------- the Short ----------

def _folder(slug: str) -> Path:
    from studio.reels import DRAFTS

    return DRAFTS / slug / "youtube-shorts"


# ---------- metadata rules (BL-252): tags, the other language, chapters, the link ----------
TAGS_MAX = 500  # YouTube's cap on the tags field (YouTube Data API videos resource: snippet.tags)


def tags_length(tags: list[str]) -> int:
    """How YouTube counts the tags field: each tag's characters, 2 more for the quotes round a tag with a space, and
    the commas between tags."""
    return sum(len(t) + (2 if " " in t else 0) for t in tags) + max(0, len(tags) - 1)


def fit_tags(tags: list[str], limit: int = TAGS_MAX) -> list[str]:
    """Tags in their order, without #, < > or commas (YouTube refuses them), each once (case ignored), as many as fit
    the 500-character cap; a long tag that does not fit is skipped so a shorter one after it can still go in."""
    out: list[str] = []
    seen: set[str] = set()
    for raw in tags:
        tag = re.sub(r"[<>,]", "", str(raw or "")).strip().lstrip("#").strip()[:100]
        key = tag.casefold()
        if not tag or key in seen or tags_length([*out, tag]) > limit:
            continue
        out.append(tag)
        seen.add(key)
    return out


def chapters_ok(marks: list[dict]) -> bool:
    """YouTube shows chapters only when there are at least three, the first at 0:00 and each 10 s or longer."""
    ats = [float(m.get("at", -1)) for m in marks]
    return len(ats) >= 3 and ats[0] == 0 and all(b - a >= 10 for a, b in zip(ats, ats[1:]))


def strip_chapters(description: str) -> str:
    """The description without its chapter list (a "Chapters" heading and the timestamp lines under it), for a video
    whose chapters YouTube would not show: a list it ignores only reads as clutter."""
    out, skipping = [], False
    for line in description.split("\n"):
        if line.strip() == "Chapters":
            skipping = True
            continue
        if skipping and re.match(r"^\s*\d{1,2}(:\d{2}){1,2}\s", line):
            continue
        skipping = False
        out.append(line)
    return re.sub(r"\n{3,}", "\n\n", "\n".join(out)).strip()


def localizations(default_lang: str, other: dict) -> dict:
    """snippet.localizations for the other language: {"en": {"title", "description"}} when the default is Japanese and
    the reel has English words, {"ja": ...} the other way round; {} when there is no second text."""
    title, desc = str(other.get("title") or "").strip(), str(other.get("description") or "").strip()
    lang = "en" if default_lang == "ja" else "ja"
    if not title or _lang_of(title) != lang:
        return {}
    return {lang: {"title": title[:100], "description": (desc or title)[:4900]}}


def link_line(campaign: str) -> str:
    """The project's website with the studio's tags (utm_source=youtube, utm_campaign=<campaign>), or "" when the
    project has no website."""
    from studio.brand import brand

    link = brand().get("link") or ""
    if not link:
        return ""
    camp = re.sub(r"[^a-z0-9-]+", "-", campaign.lower()).strip("-")
    return f"{link}{'&' if '?' in link else '?'}utm_source=youtube&utm_medium=social&utm_campaign={camp}"


def link_first(description: str, campaign: str) -> str:
    """A long video's description with the project's link on its first line (YouTube shows about two lines above
    "more"). Only on the project's own channel (the "main" account): a personal channel's long videos are not the
    business's to advertise. Shorts keep the link where it is: links in Shorts descriptions do not open."""
    line = link_line(campaign)
    if not line or ACCOUNT != "main" or line.split("?")[0] in description.split("\n", 1)[0]:
        return description
    return f"{line}\n\n{description}"


def _english(slug: str) -> str:
    """The reel's own English words (its post's `en`), or ""."""
    try:
        from studio.projects import load
        from studio.reels import REELS, post_of

        reel = load(slug) or next((r for r in REELS if r["slug"] == slug), None) or {}
        if "posts" not in reel and reel.get("beats") and RANCH:
            return str(post_of(reel).get("en") or "").strip()
        return str((reel.get("posts") or {}).get("en") or "").strip()
    except Exception:  # noqa: BLE001 - no English is a valid answer
        return ""


def music_credit(credits: str) -> str:
    """The music line for the description, with the licence credits.txt names; "" when the video has no music of ours. A
    bed studio.ai made for this reel is credited as AI-made, never as CC0."""
    rows = credits.splitlines()
    line = next((l for l in rows if l.startswith("Music:")), "")
    if not line or line.startswith("Music: none"):
        return ""
    licence = re.sub(r"https?://\S+", "", next((l for l in rows if l.startswith("Licence:")), "").removeprefix("Licence:")).strip()
    name = "AI-generated music" if "AI-GENERATED" in licence else licence
    return line.replace(".wav", "").replace(".mp3", "") + (f" ({name})" if name else "")


def metadata(slug: str) -> dict:
    """Title and description from the approved post text, plus the reel's hashtags and the music credit; the tags
    fitted to YouTube's cap and the reel's English words as the English version (BL-252)."""
    from studio.projects import load

    folder = _folder(slug)
    text = (folder / "post.txt").read_text(encoding="utf-8")
    title = text.split("TITLE:", 1)[1].split("\n", 1)[0].strip() if "TITLE:" in text else slug
    desc = text.split("DESCRIPTION:", 1)[1].strip() if "DESCRIPTION:" in text else text.strip()
    project = load(slug) or {}
    tags = project.get("tags") or []
    if not tags:
        from studio.reels import REELS

        tags = next((r.get("tags", []) for r in REELS if r["slug"] == slug), [])
    credit = ""
    credits = folder / "credits.txt"
    if credits.exists():
        credit = music_credit(credits.read_text(encoding="utf-8"))
    place = _RANCH.get("placeLine") if RANCH else ""  # the ranch's address line; no other project gets it
    parts = [desc, *([place] if place else [])]
    if credit:
        parts.append(credit)
    if tags:
        from studio.reels import yt_tags

        parts.append(" ".join(yt_tags(tags) if RANCH else tags))  # BL-057: searchable first, the brand tag last
    words = [t.lstrip("#") for t in tags] + (list(_RANCH.get("words") or []) if RANCH else [])
    lang = _lang_of(title)
    en = _english(slug)
    other = {"title": en.split("\n")[0], "description": "\n\n".join([en, *parts[1:]])} if en else {}
    return {
        "title": title[:100],
        "description": "\n\n".join(parts)[:4900],
        "tags": fit_tags(words),
        "lang": lang,
        "localizations": localizations(lang, other),
        "video": next(iter(sorted(folder.glob("*.mp4"))), None),
    }


def synthetic(slug: str) -> bool:
    """YouTube's status.containsSyntheticMedia ("altered or synthetic content"): true when the reel carries an
    AI note that needs a label (studio.ai.needs_label: an AI voice, a living photo or, since 30 Nov 2026, AI music,
    which YouTube's help page lists). Slow motion, sharpening and added sound effects do not set it."""
    from studio.ai import needs_label
    from studio.projects import load

    try:  # an explainer read by the natural voice (studio.explainer.stage)
        audio = json.loads((DATA / "renders" / f"story-{slug}" / "audio.json").read_text(encoding="utf-8"))
        if (audio.get("voice") or {}).get("made"):
            return True
    except (OSError, ValueError, AttributeError):
        pass
    return any(needs_label(n) for n in ((load(slug) or {}).get("ai") or []))


def _rfc3339(local_iso: str) -> str:
    """'2026-11-08T19:00' in this PC's time zone -> UTC RFC 3339."""
    dt = datetime.fromisoformat(local_iso)
    if dt.tzinfo is None:
        dt = dt.astimezone()
    if dt.timestamp() < time.time() + 15 * 60:
        raise RuntimeError("a scheduled time must be at least 15 minutes from now")
    return dt.astimezone(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def delete_video(video_id: str) -> None:
    """Delete one of this channel's videos (a scheduled Short that is being replaced). Already gone counts as done."""
    if not re.fullmatch(r"[A-Za-z0-9_-]{6,20}", str(video_id or "")):
        raise RuntimeError("no YouTube video id on this booking")
    code, _, body = _call("DELETE", f"{API}/videos?id={video_id}", headers={"authorization": f"Bearer {access_token()}"})
    if code in (200, 204, 404):
        return
    raise RuntimeError(_google_error(code, body))


# videos.update replaces the whole part it is sent (developers.google.com/youtube/v3/docs/videos/update): these are the
# writable fields that go back as YouTube holds them, so changing one field never clears another.
STATUS_FIELDS = ("privacyStatus", "publishAt", "selfDeclaredMadeForKids", "embeddable", "license", "publicStatsViewable", "containsSyntheticMedia")
SNIPPET_FIELDS = ("title", "description", "tags", "categoryId", "defaultLanguage", "defaultAudioLanguage")


def _one(video_id: str, part: str) -> dict:
    if not re.fullmatch(r"[A-Za-z0-9_-]{6,20}", str(video_id or "")):
        raise RuntimeError("no YouTube video id")
    items = _get("videos", part=part, id=video_id).get("items", [])
    if not items:
        raise RuntimeError(f"YouTube has no video {video_id} on this channel")
    return items[0]


def _moment(rfc: str | None) -> datetime | None:
    return datetime.fromisoformat(rfc.replace("Z", "+00:00")) if rfc else None


def reschedule(video_id: str, at: str) -> dict:
    """Another publish time for a Short still waiting to go out (private, with publishAt): videos.update part=status,
    50 units. Refused for a video that is out, or a time under 15 minutes ahead."""
    st = _one(video_id, "status").get("status") or {}
    if st.get("privacyStatus") != "private" or not st.get("publishAt"):
        raise RuntimeError(f"{video_id} is {st.get('privacyStatus') or 'unknown'} with no publish time: only a Short still waiting to go out moves")
    new = {k: st[k] for k in STATUS_FIELDS if k in st}
    new["publishAt"] = _rfc3339(at)
    got = (_put("videos", {"id": video_id, "status": new}, part="status").get("status") or {})
    if _moment(got.get("publishAt")) != _moment(new["publishAt"]):
        raise RuntimeError(f"YouTube kept {got.get('publishAt')} for {video_id}, not {new['publishAt']}")
    return {"id": video_id, "publishAt": got["publishAt"], "was": st["publishAt"]}


UNSCHEDULE_WAITS = (0, 3, 10, 30)  # seconds before each re-read after taking a Short off its schedule (1 unit each)


def unschedule(video_id: str) -> dict:
    """Take a Short off its schedule and keep it (posting.stop_from, "stop the bookings from tomorrow", 29 Nov 2026):
    private with no publish time, by videos.update part=status (50 units). The video is never deleted, so it can be
    booked again later. A video that is out (public or unlisted) is refused and left as it is; one already private with no
    publish time counts as done."""
    st = _one(video_id, "status").get("status") or {}
    if st.get("privacyStatus") != "private":
        raise RuntimeError(f"{video_id} is {st.get('privacyStatus') or 'unknown'} on YouTube: it is out already, so it was left as it is")
    if not st.get("publishAt"):
        return {"id": video_id, "privacy": "private", "publishAt": None, "was": None}
    # videos.update clears a field it is not sent: every other writable status field goes back as YouTube holds it.
    new = {k: st[k] for k in STATUS_FIELDS if k in st and k != "publishAt"}
    new["privacyStatus"] = "private"
    _put("videos", {"id": video_id, "status": new}, part="status")
    # The update's own answer still carries the old publishAt (seen live 29 Nov 2026 on 14 Shorts that a re-read showed
    # cleared): read the video again (1 unit) and judge by that. The re-read lags too: on the second stop run (29 Nov
    # evening) all 10 re-reads still showed the publish time, and a read a minute later showed every one cleared. So
    # read again after each of UNSCHEDULE_WAITS seconds until it shows the change.
    for wait in UNSCHEDULE_WAITS:
        time.sleep(wait)
        got = _one(video_id, "status").get("status") or {}
        if not got.get("publishAt") and got.get("privacyStatus") == "private":
            break
    if got.get("publishAt") or got.get("privacyStatus") != "private":
        raise RuntimeError(f"YouTube kept {video_id} {got.get('privacyStatus') or '?'} with publish time {got.get('publishAt')}")
    return {"id": video_id, "privacy": "private", "publishAt": None, "was": st["publishAt"]}


TITLE_LINE = re.compile(r"^TITLE:.*$", re.M)
TITLE_NETS = ("youtube-shorts", "youtube")


def local_title(slug: str, title: str) -> list[str]:
    """The reel's own copies of its YouTube title, set to `title`, so a re-upload (publish.replace, the automatic swap)
    or a new package never brings an old title back: the project's yt_title (reels.package writes post.txt from it),
    the TITLE line of its YouTube post.txt in the drafts folder (metadata() reads it) and in each ready copy, and the
    render manifest's copy of that post text (the Post panel). Returns the files changed."""
    from studio.config import READY
    from studio.projects import load, save
    from studio.reels import DRAFTS

    changed: list[str] = []
    swap = lambda text: TITLE_LINE.sub(lambda _: f"TITLE: {title}", text, count=1)  # noqa: E731
    project = load(slug)
    if project is not None and project.get("yt_title") != title:
        project["yt_title"] = title
        changed.append(str(save(project)))
    for folder in [DRAFTS / slug, *sorted(READY.glob(f"*_{slug}"))]:
        for net in TITLE_NETS:
            p = folder / net / "post.txt"
            if p.is_file():
                text = p.read_text(encoding="utf-8")
                if swap(text) != text:
                    p.write_text(swap(text), encoding="utf-8")
                    changed.append(str(p))
    manifest = DATA / "renders" / f"story-{slug}" / "manifest.json"
    if manifest.is_file():
        m = json.loads(manifest.read_text(encoding="utf-8"))
        hit = False
        for ch in m.get("channels") or []:
            if ch.get("name") in TITLE_NETS and swap(ch.get("post") or "") != (ch.get("post") or ""):
                ch["post"], hit = swap(ch["post"]), True
        if hit:
            manifest.write_text(json.dumps(m, ensure_ascii=False, indent=2), encoding="utf-8")
            changed.append(str(manifest))
    return changed


def retitle(video_id: str, title: str) -> dict:
    """A new title for one of the channel's videos: videos.update part=snippet, 50 units. Description, tags, category
    and languages go back unchanged. The title passes the project's copy rules (studio.guard) first. A video the studio
    uploaded (its posting-log row names the reel) then gets the same title in the reel's own files (local_title)."""
    from studio.guard import assert_copy

    title = " ".join(str(title or "").split())
    if not title or len(title) > 100 or "<" in title or ">" in title:
        raise RuntimeError("a YouTube title is 1-100 characters, without < or >")
    assert_copy(title)
    sn = _one(video_id, "snippet").get("snippet") or {}
    new = {k: sn[k] for k in SNIPPET_FIELDS if k in sn}
    new["title"] = title
    got = (_put("videos", {"id": video_id, "snippet": new}, part="snippet").get("snippet") or {})
    if got.get("title") != title:
        raise RuntimeError(f"YouTube kept the title {got.get('title')!r} for {video_id}")
    slug = next((p["slug"] for p in posts() if p["network"] == "youtube" and p["remote_id"] == video_id), None)
    return {"id": video_id, "title": title, "was": sn.get("title"), "slug": slug, "local": local_title(slug, title) if slug else []}


def move(post_id: int, at: str) -> dict:
    """Move a Short booked on YouTube to another time: YouTube first (reschedule), then the same posting-log row (still
    scheduled; the time stored with its offset, posting.booked), so the log never holds a time YouTube does not."""
    row = next((p for p in posts() if int(p["id"]) == int(post_id)), None)
    if not row or row["network"] != "youtube" or row["status"] != "scheduled":
        raise RuntimeError(f"booking {post_id} is not a Short scheduled on YouTube")
    was = aware(row["at"])
    if not was or was.timestamp() < time.time() + 15 * 60:
        raise RuntimeError(f"booking {post_id} goes out at {row['at']}: too close to move")
    out = reschedule(row["remote_id"] or "", at)
    stored = with_offset(_moment(out["publishAt"]).astimezone(datetime.fromisoformat(with_offset(at)).tzinfo).isoformat(timespec="minutes"))
    booked(post_id, at=stored)
    settle(post_id, "scheduled", note=f"private until {stored} (moved from {row['at']})")
    return {**out, "postId": post_id, "slug": row["slug"], "at": stored, "from": row["at"]}


def ready_to_upload(slug: str) -> None:
    """Asked before an old Short is deleted for a new one: signed in, the right channel, and the new file is there."""
    access_token()
    wrong = channel_mismatch((_load_token() or {}).get("channel"))
    if wrong:
        raise RuntimeError(wrong)
    video = metadata(slug)["video"]
    if not video or not video.exists():
        raise RuntimeError(f"no YouTube file for {slug}; render it first")


def upload(slug: str, at: str | None = None, privacy: str = "private", force: bool = False) -> dict:
    if privacy not in ("private", "unlisted", "public"):
        raise RuntimeError("privacy: private, unlisted or public")
    from studio.publish import NotApproved, assert_approved

    try:
        assert_approved(slug)  # only approved reels go out, on YouTube too
    except NotApproved as err:
        raise RuntimeError(str(err)) from err
    tok = _load_token() or {}
    wrong = channel_mismatch(tok.get("channel"))
    if wrong:
        raise RuntimeError(wrong)
    done = [p for p in posts() if p["slug"] == slug and p["network"] == "youtube" and p["status"] in ("scheduled", "posted")]
    if done and not force:
        raise RuntimeError(f"{slug} is already on YouTube: {done[0]['url']}")
    if not force:
        _look_first(slug)
    meta = metadata(slug)
    video: Path | None = meta["video"]
    if not video or not video.exists():
        raise RuntimeError(f"no YouTube file for {slug}; render it first")
    st = {"privacyStatus": privacy, "selfDeclaredMadeForKids": False, "containsSyntheticMedia": synthetic(slug), "embeddable": True}
    if at:
        st.update(privacyStatus="private", publishAt=_rfc3339(at))
    resource = {
        "snippet": {"title": meta["title"], "description": meta["description"], "tags": meta["tags"],
                    "categoryId": TRAVEL, "defaultLanguage": meta["lang"], "defaultAudioLanguage": meta["lang"]},
        "status": st,
        **({"localizations": meta["localizations"]} if meta["localizations"] else {}),
    }
    with _kept(slug, at) as keep:
        result = _resumable(video, resource)
    vid = result["id"]
    url = f"https://youtube.com/shorts/{vid}"
    keep(vid, url, f"{privacy if not at else 'private until ' + at}")
    if at or privacy == "public":
        try:
            if MANAGE in ((_load_token() or {}).get("scopes") or []):
                mine = _my_playlists()
                for key in playlist_keys(meta["title"], _theme_of(slug)):
                    p = next(x for x in PLAYLISTS if x["key"] == key)
                    if p["title"] in mine:
                        _post("playlistItems", {"snippet": {"playlistId": mine[p["title"]]["id"], "resourceId": {"kind": "youtube#video", "videoId": vid}}}, part="snippet")
        except Exception as err:  # the upload stands; the playlist can be fixed with "Sort into playlists"
            print(f"playlist: {err}", file=sys.stderr)
    return {"id": vid, "url": url, "privacy": result.get("status", {}).get("privacyStatus"),
            "publishAt": result.get("status", {}).get("publishAt"), "title": meta["title"]}


def _since(row, made: str | None) -> bool:
    """Was this row written for the film built at `made`? A series uses the folders vlog-1, vlog-2, ... again for its next film."""
    return not made or datetime.fromisoformat(dict(row).get("created") or "1970-01-01") >= datetime.fromisoformat(made)


def _keep_aside(d: Path, made: str | None) -> None:
    """An earlier film's record in the same folder: kept beside, never reused, its video not touched."""
    try:
        old = json.loads((d / "uploaded.json").read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return
    if old and old.get("made") != made:
        (d / "uploaded.json").replace(d / f"uploaded-{old.get('id') or 'earlier'}.json")


def _look_first(slug: str, made: str | None = None) -> None:
    """An upload whose answer was lost may be on the channel already: a person looks before it goes up a second time
    (posting.not_there() when it is not). made: only rows of the film built then count."""
    from studio import posting

    if any(p["slug"] == slug and p["network"] == "youtube" and posting.in_doubt(p) and _since(p, made) for p in posts()):
        raise RuntimeError(f"{slug} may be on YouTube already: the last upload got no answer. Look in YouTube Studio first; "
                           'then press "It is there" or "It is not there" beside the video')


def found_long(row, url: str, at: str | None = None) -> None:
    """A person found a long video on the channel after its answer was lost: uploaded.json is written as the upload would
    have done, so the page and the series links know it. Nothing happens for a film built since, or a link without an id."""
    vid = re.search(r"(?:youtu\.be/|v=|/shorts/|/video/)([\w-]{11})", url or "")
    n = re.fullmatch(r"vlog-(\d+)", row["slug"])
    if not vid or not n:
        return
    d = _vlog_dir(int(n[1]))
    try:
        info = json.loads((d / "youtube.json").read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return
    if _uploaded(int(n[1]), info.get("made")) or not _since(row, info.get("made")):
        return
    _keep_aside(d, info.get("made"))
    meta = info.get("youtube") or {}
    out = {"id": vid[1], "url": f"https://youtu.be/{vid[1]}", "privacy": None, "publishAt": at, "title": meta.get("title"), "account": ACCOUNT,
           "note": "found on YouTube by a person", "at": datetime.now().astimezone().isoformat(timespec="seconds"), "made": info.get("made"),
           **({"series": meta.get("series"), "captions": None} if meta.get("template") else {})}
    (d / "uploaded.json").write_text(json.dumps(out, ensure_ascii=False, indent=1), encoding="utf-8")


@contextmanager
def _kept(slug: str, at: str | None):
    """Around one upload. The posting log gets its row right before the last piece goes, so a lost answer or a studio that
    stops there leaves "maybe out" and the plan does not upload the video a second time. Yields keep(id, url, note), which
    writes the video YouTube made; an upload YouTube surely does not have leaves no row."""
    from studio import posting
    from studio.connectors import kit

    row: list[int] = []
    when = at or datetime.now().isoformat(timespec="minutes")

    def last_piece():
        if not row:
            row.append(posting.handing(slug, "youtube", when)["id"])

    def keep(vid: str, url: str, note: str) -> None:
        status = "scheduled" if at else "posted"
        if row:
            settle(row[0], status, url, vid, note)
        else:
            record(slug, "youtube", status, when, vid, url, note=note)

    try:
        with kit.telling(last_piece):
            yield keep
    except Exception as err:
        if row:
            posting.handed(row[0], str(err) if isinstance(err, kit.Unsure) else "")
        raise


def _resumable(video: Path, resource: dict) -> dict:
    """YouTube's resumable upload in 8 MB pieces: the video resource it returns. After a lost answer or a server error the
    upload is asked how much of the file arrived ("Resume an interrupted upload" in YouTube's guide) and goes on from there,
    so a video is never sent as a second upload. No answer about the last piece: kit.Unsure."""
    from studio.connectors import kit

    size = video.stat().st_size
    print("STAGE 1/2 asking YouTube for an upload slot", flush=True)
    status_, headers, body = _call(
        "POST", f"{UPLOAD}?uploadType=resumable&part=snippet,status{',localizations' if resource.get('localizations') else ''}",
        data=json.dumps(resource).encode("utf-8"),
        headers={"authorization": f"Bearer {access_token()}", "content-type": "application/json; charset=UTF-8",
                 "x-upload-content-length": str(size), "x-upload-content-type": "video/mp4"},
    )
    location = {k.lower(): v for k, v in headers.items()}.get("location")
    if status_ != 200 or not location:
        raise RuntimeError(_google_error(status_, body))
    print(f"STAGE 2/2 uploading {video.name}", flush=True)
    sent, tries, asking, last = 0, 0, False, False
    with video.open("rb") as f:
        while True:
            f.seek(sent)
            chunk = b"" if asking else f.read(CHUNK)
            if not last and sent + len(chunk) >= size:
                kit.going_out()  # YouTube makes the video when it has the last piece
                last = True
            try:
                code, hdrs, body = _call("PUT", location, data=chunk, timeout=60 if asking else 600,
                                         headers={"authorization": f"Bearer {access_token()}", "content-length": str(len(chunk)),
                                                  "content-range": f"bytes */{size}" if asking else f"bytes {sent}-{sent + len(chunk) - 1}/{size}"})
            except Exception as err:  # noqa: BLE001 - no answer: asked below what arrived
                if not (kit.lost_line(err) or last):
                    raise
                code, hdrs, body = 0, {}, b""
            if code in (200, 201):
                made = _json(body)
                if made.get("id"):
                    print(f"PROGRESS {size // 1024}/{size // 1024} uploading {video.name}", flush=True)
                    return made
            elif code == 308:  # the part that arrived; no Range: nothing yet
                m = re.search(r"-(\d+)$", {k.lower(): v for k, v in hdrs.items()}.get("range") or "")
                got = int(m.group(1)) + 1 if m else 0
                if got > sent:
                    tries = 0
                    print(f"PROGRESS {got // 1024}/{size // 1024} uploading {video.name}", flush=True)
                fresh, sent = got > sent or asking, got
                if fresh and sent < size:
                    asking = False
                    continue
            elif 0 < code < 500:
                raise kit.lost("YouTube") if asking and last else RuntimeError(_google_error(code, body))
            tries += 1
            if tries > 4:
                raise kit.lost("YouTube") if last else RuntimeError("could not reach YouTube: the upload did not finish")
            time.sleep(2 ** (tries - 1))
            asking = True


def _set_thumbnail(video_id: str, image: Path) -> None:
    """A custom thumbnail (YouTube allows it once the channel is verified by phone; 2 MB at most)."""
    data = image.read_bytes()
    if len(data) > 2 * 1024 * 1024:
        raise RuntimeError("the thumbnail is over 2 MB")
    code, _, body = _call("POST", f"https://www.googleapis.com/upload/youtube/v3/thumbnails/set?videoId={video_id}", data=data,
                          headers={"authorization": f"Bearer {access_token()}", "content-type": "image/jpeg"})
    if code != 200:
        raise RuntimeError(_google_error(code, body))


def _vlog_dir(n: int) -> Path:
    return DATA / "renders" / "vlogs" / f"vlog-{int(n)}"


def _uploaded(n: int, made: str | None = None) -> dict | None:
    """What uploaded.json says went to YouTube for long video n, but only when it is this build's upload (`made`, the
    build's stamp in youtube.json): the series reuses the folders vlog-1, vlog-2, ... of earlier plans, and a record
    of an earlier film must never be taken for this one (its video is someone else's link, left as it is)."""
    try:
        up = json.loads((_vlog_dir(n) / "uploaded.json").read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return None
    if made is not None and up.get("made") != made:
        return None
    return up


def _lang_of(text: str) -> str:
    """A long video's language for YouTube, from its title: "ja" when it has kana or kanji, else "en". Every long video
    was declared English (17 Nov), so a Japanese video was offered to English-speaking viewers first."""
    return "ja" if re.search(r"[぀-ヿ一-鿿]", text or "") else "en"


def upload_vlog(n: int, privacy: str = "unlisted", at: str | None = None, force: bool = False) -> dict:
    """A long video (studio.vlog part n) to the channel of the account in use (use()): its title, description with
    chapters, tags and thumbnail. privacy: private, unlisted (only people with the link) or public; `at` schedules it
    (private until then, then public). The upload is written to the posts table as vlog-<n>, so it is not sent twice.
    A series episode (youtube.json has a link template) is sent once per build: its description carries the links
    already known (the part before, the series playlist) and leaves out the others until link_series; its spoken
    words go up as English captions (subtitles.srt). An earlier film's record in the same folder is kept aside as
    uploaded-<id>.json; that video is not touched."""
    if privacy not in ("private", "unlisted", "public"):
        raise RuntimeError("privacy: private, unlisted or public")
    d = _vlog_dir(n)
    video, info_path = d / "master.mp4", d / "youtube.json"
    if not video.exists() or not info_path.exists():
        raise RuntimeError(f"part {n} is not built yet")
    slug = f"vlog-{int(n)}"
    info = json.loads(info_path.read_text(encoding="utf-8"))
    meta = info.get("youtube") or {}
    if not meta.get("title"):
        raise RuntimeError(f"part {n} has no YouTube title yet; build it again")
    series = bool(meta.get("template"))
    if series:
        same = _uploaded(n, info.get("made"))
        if same and not force:
            raise RuntimeError(f"part {n} is already on YouTube: {same['url']}")
        if not force:
            _look_first(slug, info.get("made"))
            mine = [p for p in posts() if p["slug"] == slug and p["network"] == "youtube" and p["status"] in ("scheduled", "posted") and _since(p, info.get("made"))]
            if mine:  # marked by a person without its link
                raise RuntimeError(f"part {n} is already on YouTube: {mine[0]['url'] or 'its link is not known here'}")
        _keep_aside(d, info.get("made"))
    else:
        done = [p for p in posts() if p["slug"] == slug and p["network"] == "youtube" and p["status"] in ("scheduled", "posted")]
        if done and not force:
            raise RuntimeError(f"part {n} is already on YouTube: {done[0]['url']}")
        if not force:
            _look_first(slug)
    description = str(meta.get("description") or "")
    if series:
        from studio import vlog

        description = vlog.fill_links(meta["template"], _series_links(n))
    if meta.get("chapters") is not None and not chapters_ok(meta["chapters"]):
        description = strip_chapters(description)
    description = link_first(description, slug)
    st = {"privacyStatus": privacy, "selfDeclaredMadeForKids": False, "embeddable": True}
    if at:
        st.update(privacyStatus="private", publishAt=_rfc3339(at))
    lang = _lang_of(meta["title"])
    resource = {"snippet": {"title": meta["title"][:100], "description": description[:5000],
                            "tags": fit_tags([str(t) for t in (meta.get("tags") or [])]), "categoryId": TRAVEL,
                            "defaultLanguage": lang, "defaultAudioLanguage": lang}, "status": st}
    with _kept(slug, at) as keep:
        result = _resumable(video, resource)
    vid = result["id"]
    url = f"https://youtu.be/{vid}"
    note = f"{ACCOUNT}: " + (f"private until {at}, then public" if at else privacy)
    thumb = d / "thumbnail.jpg"
    if thumb.exists():
        try:
            _set_thumbnail(vid, thumb)
        except Exception as err:  # the upload stands; YouTube keeps its own frame
            note += f"; thumbnail not set ({str(err)[:120]})"
    captions = None
    if series and (d / "subtitles.srt").exists():
        try:
            # The captions' language from their own words (speech.py can now keep Japanese: STUDIO_WHISPER_LANGUAGE).
            cap_lang = _lang_of((d / "subtitles.srt").read_text(encoding="utf-8", errors="replace"))
            captions = upload_captions(vid, d / "subtitles.srt", cap_lang, "日本語" if cap_lang == "ja" else "English")["id"]
        except Exception as err:  # the upload stands; the .srt can be added in Studio
            note += f"; captions not added ({str(err)[:120]})"
    keep(vid, url, note)
    out = {"id": vid, "url": url, "privacy": result.get("status", {}).get("privacyStatus"), "publishAt": result.get("status", {}).get("publishAt"),
           "title": meta["title"], "account": ACCOUNT, "note": note, "at": datetime.now().astimezone().isoformat(timespec="seconds"),
           "made": info.get("made"), **({"series": meta.get("series"), "captions": captions} if series else {})}
    (d / "uploaded.json").write_text(json.dumps(out, ensure_ascii=False, indent=1), encoding="utf-8")  # the Long videos page reads it
    return out


# ---------- a series of long videos: playlist, links, captions, comments ----------

def _series_parts() -> list[dict]:
    """The series episodes of the plan, in order: [{n, of, title, made, template, uploaded}], uploaded only when it is
    this build's upload (_uploaded)."""
    try:
        plan = json.loads((DATA / "vlog-plan.json").read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return []
    out = []
    for v in plan.get("videos", []):
        if not v.get("series"):
            continue
        try:
            info = json.loads((_vlog_dir(v["n"]) / "youtube.json").read_text(encoding="utf-8"))
        except (OSError, ValueError):
            info = {}
        yt = info.get("youtube") or {}
        out.append({"n": v["n"], "of": v["series"]["of"], "title": yt.get("title") or v["title"], "episode": v.get("episode") or v["title"].split(": ", 1)[-1],
                    "made": info.get("made"), "template": yt.get("template"), "tags": yt.get("tags") or [], "uploaded": _uploaded(v["n"], info.get("made")) if info else None})
    return out


def _series_state() -> dict:
    try:
        return json.loads((DATA / "vlog-series.json").read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return {}


def _series_links(n: int) -> dict:
    """The links a series episode's description can carry now: the parts before and after (when this build's upload
    of them exists) and the series playlist (once made)."""
    parts = {p["n"]: p for p in _series_parts()}
    link = lambda k: (parts.get(k) or {}).get("uploaded", {}) and parts[k]["uploaded"].get("url")  # noqa: E731
    pl = _series_state().get("playlist")
    return {"prev": link(n - 1) or None, "next": link(n + 1) or None, "playlist": f"https://www.youtube.com/playlist?list={pl}" if pl else None}


def _put(path: str, resource: dict, **params) -> dict:
    status, _, body = _call("PUT", f"{API}/{path}?{urllib.parse.urlencode(params)}", data=json.dumps(resource).encode("utf-8"),
                            headers={"authorization": f"Bearer {access_token()}", "content-type": "application/json; charset=UTF-8"})
    if status != 200:
        raise RuntimeError(_google_error(status, body))
    return _json(body)


OPENNESS = {"private": 0, "unlisted": 1, "public": 2}


def series_playlist(title: str, ids: list[str], description: str = "", privacy: str = "private") -> dict:
    """The series playlist, in episode order: found by its title on the channel or made (playlists.insert, 50 units),
    then each video not in it yet added at its position (playlistItems.insert, 50 units each). A playlist sorted by
    YouTube refuses positions (manualSortRequired): the rest are added without one, in order. A playlist shows whoever
    can open it every unlisted video in it, so it is never more open than asked: a found one that is gets closed
    (playlists.update)."""
    if privacy not in ("private", "unlisted", "public"):
        raise RuntimeError("privacy: private, unlisted or public")
    mine = _my_playlists()
    if title in mine:
        pid, created = mine[title]["id"], False
        if OPENNESS.get(mine[title].get("privacy") or "public", 2) > OPENNESS[privacy]:
            _put("playlists", {"id": pid, "snippet": {"title": title[:150], "description": description[:5000]}, "status": {"privacyStatus": privacy}},
                 part="snippet,status")
    else:
        made = _post("playlists", {"snippet": {"title": title[:150], "description": description[:5000], "defaultLanguage": "en"},
                                   "status": {"privacyStatus": privacy}}, part="snippet,status")
        pid, created = made["id"], True
    have = _members(pid)
    added, positioned = [], True
    for k, vid in enumerate(ids):
        if vid in have:
            continue
        item = {"snippet": {"playlistId": pid, "resourceId": {"kind": "youtube#video", "videoId": vid}}}
        if positioned:
            try:
                _post("playlistItems", {"snippet": {**item["snippet"], "position": k}}, part="snippet")
                added.append(vid)
                continue
            except RuntimeError as err:
                if "manualSortRequired" not in str(err):
                    raise
                positioned = False
        _post("playlistItems", item, part="snippet")
        added.append(vid)
    return {"id": pid, "url": f"https://www.youtube.com/playlist?list={pid}", "created": created, "added": added, "positioned": positioned,
            "privacy": privacy}


def link_series(title: str | None = None, dry_run: bool = False, privacy: str | None = None) -> dict:
    """Once every episode of the series is on YouTube (this build's uploads): the series playlist in order
    (series_playlist), then each episode's description with its real links to the part before, the part after and
    the playlist (videos.update, 50 units each). videos.update replaces the whole snippet, so the video's own title,
    category, tags and languages are read first (videos.list) and sent back with the new description; nothing else
    changes. Only videos this build uploaded are touched. dry_run: the descriptions, with no call to YouTube.
    privacy: the playlist's; by default the most private of the parts' (13 Nov: it was always public, and a public
    playlist shows anyone its unlisted videos; the owner had asked for the trip to stay unlisted)."""
    from studio import vlog

    parts = _series_parts()
    if not parts:
        raise RuntimeError("the plan has no series: plan one first (vlog plan --series)")
    missing = [p["n"] for p in parts if not p["uploaded"] or not p["template"]]
    if missing:
        raise RuntimeError(f"upload these parts of the series first (built now, not on YouTube yet): {', '.join(map(str, missing))}")
    try:
        name = json.loads((DATA / "vlog-plan.json").read_text(encoding="utf-8")).get("name") or "The trip"
    except (OSError, ValueError):
        name = "The trip"
    title = (title or f"{name} · the series").strip()[:150]
    ids = [p["uploaded"]["id"] for p in parts]
    url = {p["n"]: p["uploaded"]["url"] for p in parts}
    if privacy is None:
        # A part booked for later (publishAt) is private until then: the playlist waits with it.
        seen = ["private" if p["uploaded"].get("publishAt") else (p["uploaded"].get("privacy") or "private") for p in parts]
        privacy = min(seen, key=lambda s: OPENNESS.get(s, 0))
    if privacy not in OPENNESS:
        raise RuntimeError("privacy: private, unlisted or public")
    if dry_run:
        pl = "https://www.youtube.com/playlist?list=(made on the real run)"
        return {"dryRun": True, "playlist": {"title": title, "url": pl, "privacy": privacy}, "descriptions": {
            p["n"]: vlog.fill_links(p["template"], {"prev": url.get(p["n"] - 1), "next": url.get(p["n"] + 1), "playlist": pl}) for p in parts}}
    lines = "\n".join(f"Part {p['n']} of {p['of']}: {p['episode']}" for p in parts)
    pl = series_playlist(title, ids, description=f"{name}, in order.\n\n{lines}", privacy=privacy)
    state = {**_series_state(), "playlist": pl["id"], "title": title, "at": datetime.now().astimezone().isoformat(timespec="seconds")}
    (DATA / "vlog-series.json").write_text(json.dumps(state, ensure_ascii=False, indent=1), encoding="utf-8")
    updated = []
    for p in parts:
        vid = p["uploaded"]["id"]
        desc = vlog.fill_links(p["template"], {"prev": url.get(p["n"] - 1), "next": url.get(p["n"] + 1), "playlist": pl["url"]})
        items = _get("videos", part="snippet", id=vid).get("items", [])
        if not items:
            raise RuntimeError(f"part {p['n']} ({vid}) is not on this channel; connect the account it was uploaded to")
        cur = items[0]["snippet"]
        snippet = {"title": cur.get("title") or p["title"], "categoryId": cur.get("categoryId") or TRAVEL, "description": desc[:5000],
                   "tags": cur.get("tags") or p["tags"], **{k: cur[k] for k in ("defaultLanguage", "defaultAudioLanguage") if cur.get(k)}}
        _put("videos", {"id": vid, "snippet": snippet}, part="snippet")
        up = dict(p["uploaded"], linked=state["at"], playlist=pl["id"])
        (_vlog_dir(p["n"]) / "uploaded.json").write_text(json.dumps(up, ensure_ascii=False, indent=1), encoding="utf-8")
        updated.append(p["n"])
    return {"playlist": pl, "updated": updated}


def upload_captions(video_id: str, srt: Path, language: str = "en", name: str = "English") -> dict:
    """A caption track from an .srt file (captions.insert, 400 units): what people say in the clips, for viewers with
    the sound off and for search."""
    data = srt.read_bytes()
    if not data.strip():
        raise RuntimeError("the subtitles file is empty")
    meta = json.dumps({"snippet": {"videoId": video_id, "language": language, "name": name, "isDraft": False}}).encode("utf-8")
    boundary = "lazycow" + secrets.token_hex(8)
    body = (f"--{boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n".encode() + meta
            + f"\r\n--{boundary}\r\nContent-Type: application/octet-stream\r\n\r\n".encode() + data + f"\r\n--{boundary}--\r\n".encode())
    code, _, out = _call("POST", "https://www.googleapis.com/upload/youtube/v3/captions?uploadType=multipart&part=snippet", data=body,
                         headers={"authorization": f"Bearer {access_token()}", "content-type": f"multipart/related; boundary={boundary}"})
    if code not in (200, 201):
        raise RuntimeError(_google_error(code, out))
    return _json(out)


def post_comment(video_id: str, text: str) -> dict:
    """A comment on the channel's own video (commentThreads.insert, 50 units). Pinning it is done in YouTube Studio:
    the API has no way to pin."""
    t = str(text or "").strip()
    if not t:
        raise RuntimeError("no comment text")
    made = _post("commentThreads", {"snippet": {"videoId": video_id, "topLevelComment": {"snippet": {"textOriginal": t[:1000]}}}}, part="snippet")
    return {"id": made.get("id"), "videoId": video_id}


def series_comments(dry_run: bool = False) -> dict:
    """On each episode of the series (this build's uploads), one comment that says where it sits and where to go next
    ("Part 2 of 4. Next: Part 3, The River Crossing and a Birthday <link>"), for the person to pin in Studio. A part
    that already has its comment is skipped. YouTube refuses comments on private videos: run this once they are
    public or unlisted."""
    parts = _series_parts()
    if not parts or any(not p["uploaded"] for p in parts):
        raise RuntimeError("upload every part of the series first, then link it (youtube link-series)")
    pl = _series_state().get("playlist")
    url = {p["n"]: p["uploaded"]["url"] for p in parts}
    texts = {}
    for p in parts:
        n, of = p["n"], p["of"]
        nxt = next((q for q in parts if q["n"] == n + 1), None)
        tail = (f"Next: Part {n + 1}, {nxt['episode']} {url[n + 1]}" if nxt else
                f"That's the whole series. Watch it from Part 1: {f'https://www.youtube.com/playlist?list={pl}' if pl else url[parts[0]['n']]}")
        texts[n] = f"Part {n} of {of}: {p['episode']}. {tail}"
    if dry_run:
        return {"dryRun": True, "comments": texts}
    done = []
    for p in parts:
        if p["uploaded"].get("comment"):
            continue
        c = post_comment(p["uploaded"]["id"], texts[p["n"]])
        up = dict(p["uploaded"], comment=c["id"])
        (_vlog_dir(p["n"]) / "uploaded.json").write_text(json.dumps(up, ensure_ascii=False, indent=1), encoding="utf-8")
        done.append(p["n"])
    return {"commented": done, "comments": texts}


def _theme_of(slug: str | None) -> str | None:
    if not slug:
        return None
    from studio.projects import load

    project = load(slug) or {}
    return project.get("theme") or slug.split("-")[0]


def playlist_keys(title: str, theme: str | None) -> list[str]:
    """Which bilingual playlists a video belongs in: its reel's theme, then words in its title."""
    low = title.lower()
    keys = [p["key"] for p in PLAYLISTS if theme and theme in p["themes"]]
    keys += [p["key"] for p in PLAYLISTS if any(w.lower() in low for w in p["words"])]
    return list(dict.fromkeys(keys))


def _my_playlists() -> dict[str, dict]:
    out, token = {}, ""
    while True:
        page = _get("playlists", part="snippet,contentDetails,status", mine="true", maxResults="50", **({"pageToken": token} if token else {}))
        for p in page.get("items", []):
            out[p["snippet"]["title"]] = {"id": p["id"], "count": p["contentDetails"]["itemCount"], "privacy": (p.get("status") or {}).get("privacyStatus")}
        token = page.get("nextPageToken", "")
        if not token:
            return out


def _members(playlist_id: str) -> set[str]:
    ids, token = set(), ""
    while True:
        page = _get("playlistItems", part="contentDetails", playlistId=playlist_id, maxResults="50", **({"pageToken": token} if token else {}))
        ids |= {i["contentDetails"]["videoId"] for i in page.get("items", [])}
        token = page.get("nextPageToken", "")
        if not token:
            return ids


def playlists() -> dict:
    """The studio's playlists as they are on the channel: id, count, members."""
    mine = _my_playlists()
    out = []
    for p in PLAYLISTS:
        found = mine.get(p["title"])
        out.append({"key": p["key"], "title": p["title"], "id": found["id"] if found else None, "count": found["count"] if found else 0,
                    "url": f"https://www.youtube.com/playlist?list={found['id']}" if found else None,
                    "members": sorted(_members(found["id"])) if found else []})
    return {"playlists": out}


def sort_into_playlists(dry_run: bool = False) -> dict:
    """Create any missing playlist (public) and add every public or scheduled video where it belongs.
    A private video with no release time is left out: it is private on purpose."""
    mine = _my_playlists()
    by_key = {p["key"]: p for p in PLAYLISTS}
    ids = {p["key"]: mine[p["title"]]["id"] for p in PLAYLISTS if p["title"] in mine}
    members = {k: _members(v) for k, v in ids.items()}
    plan, skipped = [], []
    for v in list_videos(50):
        if v["privacy"] != "public" and not v.get("publishAt"):
            skipped.append(v["title"])
            continue
        for key in playlist_keys(v["title"], _theme_of(v.get("slug"))):
            if v["id"] not in members.get(key, set()):
                plan.append((key, v))
    created, added = [], []
    for key, v in plan:
        if key not in ids:
            created.append(by_key[key]["title"])
            ids[key] = None
            if not dry_run:
                made = _post("playlists", {"snippet": {"title": by_key[key]["title"], "description": by_key[key]["description"], "defaultLanguage": "ja"},
                                           "status": {"privacyStatus": "public"}}, part="snippet,status")
                ids[key] = made["id"]
        if not dry_run:
            _post("playlistItems", {"snippet": {"playlistId": ids[key], "resourceId": {"kind": "youtube#video", "videoId": v["id"]}}}, part="snippet")
        added.append({"video": v["title"], "playlist": by_key[key]["title"]})
    return {"created": created, "added": added, "skippedPrivate": skipped, "dryRun": dry_run}


def list_videos(n: int = 15) -> list[dict]:
    """What is on the channel now, newest first, with our reel slug where we sent it."""
    tok = _load_token() or {}
    ch = tok.get("channel") or channel()
    items = _get("playlistItems", part="contentDetails", playlistId=ch["uploads"], maxResults=str(n)).get("items", [])
    ids = [i["contentDetails"]["videoId"] for i in items]
    if not ids:
        return []
    vids = _get("videos", part="snippet,status,statistics", id=",".join(ids)).get("items", [])
    ours = {p["remote_id"]: p["slug"] for p in posts() if p["network"] == "youtube" and p["remote_id"]}
    out = []
    for v in vids:
        out.append({
            "id": v["id"], "url": f"https://youtube.com/shorts/{v['id']}", "title": v["snippet"]["title"],
            "thumb": (v["snippet"].get("thumbnails", {}).get("medium") or {}).get("url"),
            "privacy": v["status"]["privacyStatus"], "publishAt": v["status"].get("publishAt"),
            "published": v["snippet"].get("publishedAt"), "views": int(v.get("statistics", {}).get("viewCount", 0) or 0),
            "likes": int(v.get("statistics", {}).get("likeCount", 0) or 0), "slug": ours.get(v["id"]),
            "processing": v["status"].get("uploadStatus"),
        })
    return out
