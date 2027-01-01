"""
FILE: py/studio/gphotos.py
PURPOSE: Bring footage in from Google Photos (library and albums) with the Photos Picker API.
OVERVIEW: Since 2025-03-31 an app cannot read a Google Photos library on its own. The Picker
          API lets the owner pick photos and videos (from the library or an album) in Google
          Photos; the studio then downloads exactly those, originals for photos (=d) and the
          high-quality transcode for videos (=dv), into <data>/imports/google-photos/<date>/,
          and runs the library ingest and tagging on them.
DEPENDENCIES: studio.youtube (OAuth helpers, OS key-store token storage), studio.config, studio.ingest,
              studio.library; Python stdlib only for HTTP.
USAGE: python -m studio gphotos status | auth-url [--port 4317] | exchange --code C --state S | session |
       poll --id ID | import --id ID     (server/review.mjs: /api/gphotos/*)
TECHNICAL DETAILS: scope photospicker.mediaitems.readonly; POST /v1/sessions, GET
       /v1/sessions/{id} (mediaItemsSet, pollingConfig), GET /v1/mediaItems?sessionId=,
       baseUrl downloads with the bearer token (valid 60 minutes), DELETE the session after.
NOTES: Google removes the location from what it hands over. In a project with a home place, a new import therefore
       waits for one answer, "were these taken here?" (places, say_place): no reel uses it before that. On 29 Nov 2026
       an album with a few photos of other places had reached 21 reels. An import from before this rule stays trusted.
       Already-imported items (by Google id) are skipped.
"""
from __future__ import annotations

import base64
import hashlib
import json
import os
import secrets
import sys
import time
import urllib.parse
from datetime import date, datetime
from pathlib import Path

from studio.config import DATA
from studio.youtube import SECRETS, _call, _email_from, _google_error, _json, _protect, _unprotect, _write_secret, client
from studio.youtube import redirect_uri as youtube_redirect

# openid + email: only to show and check which Google account was connected (the email in the id_token).
SCOPE = "openid email https://www.googleapis.com/auth/photospicker.mediaitems.readonly"


def expected_account() -> str:
    """The Google account whose Photos the studio reads (STUDIO_GPHOTOS_ACCOUNT); empty = any."""
    return (os.environ.get("STUDIO_GPHOTOS_ACCOUNT") or "").strip().lower()



def redirect_uri(port: int | str | None = None) -> str:
    """Back to this studio, on the port it runs on (studio.youtube redirect_uri: a Desktop client takes any)."""
    return youtube_redirect(port).replace("/oauth/youtube", "/oauth/gphotos")


API = "https://photospicker.googleapis.com/v1"
IMPORTS = DATA / "imports" / "google-photos"
INDEX = DATA / "imports" / "google-photos-index.json"
SAID = DATA / "imports" / "google-photos-place.json"  # {folder: {answer: ask | here | away, at}}; studio.config.held_imports reads it


def _token_path() -> Path:
    return SECRETS / "gphotos_token.bin"


def _load() -> dict | None:
    p = _token_path()
    return json.loads(_unprotect(p.read_bytes()).decode("utf-8")) if p.exists() else None


def _save(tok: dict) -> None:
    _write_secret(_token_path(), _protect(json.dumps(tok).encode("utf-8"), "gphotos_token"))


def _index() -> dict:
    """{Google's id: the file} of everything imported. One that does not read counts as empty: the files are still here, and
    an import knows them by name and time."""
    try:
        got = json.loads(INDEX.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return {}
    return got if isinstance(got, dict) else {}


def status() -> dict:
    tok = None
    try:
        tok = _load()
    except OSError:
        pass
    index = _index()
    return {"app": bool(client()), "connected": bool(tok) and not tok.get("ended"), "ended": bool((tok or {}).get("ended")), "account": (tok or {}).get("account"), "expected": expected_account() or None,
            "imported": len(index), "ask": places()}


def _said() -> dict:
    from studio.config import import_answers

    return import_answers(IMPORTS, SAID)


def _say(folder: str, answer: str, session: str = "") -> None:
    was = _said()
    session = session or was.get(folder, {}).get("session", "")
    said = {**was, folder: {"answer": answer, "at": datetime.now().astimezone().isoformat(timespec="seconds"), **({"session": session} if session else {})}}
    SAID.parent.mkdir(parents=True, exist_ok=True)
    part = SAID.with_suffix(".part")
    part.write_text(json.dumps(said, indent=1), encoding="utf-8")
    part.replace(SAID)


def _folder_today(session: str = "") -> Path:
    """Today's import folder. A project with a home place asks where each import was taken, so each import has a folder of
    its own: an answer is about the pictures that were shown. Only the same pick, started again, goes on in its folder."""
    from studio.brand import home_place

    day = date.today().strftime("%Y%m%d")
    if home_place() is None:
        return IMPORTS / day
    said, n, name = _said(), 1, day
    while (IMPORTS / name).exists() or name in said:
        if said.get(name, {}).get("answer") == "ask" and said[name].get("session", "") == session:
            break
        n += 1
        name = f"{day}-{n}"
    if name not in said:
        _say(name, "ask", session)  # before the first download: a stopped import is asked about too
    return IMPORTS / name


def places() -> list[dict]:
    """Imports still waiting for "were these taken here?": [{folder, items: [{id, file, kind, thumb, out}]}]. out: set aside
    already. An import with nothing in the library (all skipped, or not tagged yet) is not asked about."""
    waiting = [k for k, v in _said().items() if v.get("answer") == "ask"]
    if not waiting:
        return []
    from studio.db import connect
    from studio.library import _migrate

    out = []
    with connect() as con:
        _migrate(con)
        aside = {r[0] for r in con.execute("SELECT path FROM vetoes")}
        for folder in sorted(waiting):
            root = str(IMPORTS / folder).lower() + os.sep
            rows = con.execute("SELECT a.id, a.path, a.kind, l.thumbs FROM assets a JOIN library l ON l.asset_id = a.id "
                               "WHERE substr(lower(a.path), 1, ?) = ? ORDER BY a.captured_at, a.id", (len(root), root)).fetchall()
            if rows:
                out.append({"folder": folder, "items": [{"id": r["id"], "file": Path(r["path"]).name, "kind": r["kind"],
                                                         "thumb": (json.loads(r["thumbs"] or "[]") or [None])[0], "out": r["path"] in aside} for r in rows]})
    return out


def say_place(folder: str, answer: str) -> dict:
    """The person's answer for one import. here: reels may use it (what was set aside stays aside); away: never;
    ask: takes the answer back."""
    if answer not in ("here", "away", "ask"):
        raise ValueError("answer: here, away or ask")
    if folder not in _said():
        raise ValueError("no such import")
    _say(folder, answer)
    return {"folder": folder, "answer": answer, "ask": places()}


def auth_url(port: int | str | None = None) -> str:
    redirect = redirect_uri(port)
    c = client()
    if not c:
        raise RuntimeError("no Google app yet: see README › Posting to YouTube, step 3")
    verifier = secrets.token_urlsafe(64)[:96]
    challenge = base64.urlsafe_b64encode(hashlib.sha256(verifier.encode()).digest()).rstrip(b"=").decode()
    state = secrets.token_urlsafe(24)
    SECRETS.mkdir(parents=True, exist_ok=True)
    # Every sign-in page opened in the last hour stays valid (a newer one must not void an older one the person is on).
    pend = [x for x in _pendings() if time.time() - x.get("at", 0) < 3600][-4:]
    pend.append({"state": state, "verifier": verifier, "at": time.time(), "redirect": redirect})
    (SECRETS / "gphotos_pending.json").write_text(json.dumps(pend), encoding="utf-8")
    q = {"client_id": c[0], "redirect_uri": redirect, "response_type": "code", "scope": SCOPE, "access_type": "offline",
         "prompt": "select_account consent", "state": state, "code_challenge": challenge, "code_challenge_method": "S256"}
    if expected_account():
        q["login_hint"] = expected_account()  # the chooser opens on the right account
    return "https://accounts.google.com/o/oauth2/v2/auth?" + urllib.parse.urlencode(q)


def _pendings() -> list[dict]:
    try:
        raw = json.loads((SECRETS / "gphotos_pending.json").read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return []
    return raw if isinstance(raw, list) else [raw] if isinstance(raw, dict) else []


def exchange(code: str, state: str) -> dict:
    pend_path = SECRETS / "gphotos_pending.json"
    all_pend = _pendings()
    if not all_pend:
        raise RuntimeError("no sign-in was started from the studio")
    pend = next((x for x in all_pend if secrets.compare_digest(x.get("state", ""), state or "")), None)
    if pend is None or time.time() - pend.get("at", 0) > 3600:  # an hour to finish signing in
        raise RuntimeError("sign-in state did not match or expired; start again")
    rest = [x for x in all_pend if x is not pend]
    if rest:
        pend_path.write_text(json.dumps(rest), encoding="utf-8")
    else:
        pend_path.unlink(missing_ok=True)
    cid, sec = client() or ("", "")
    form = urllib.parse.urlencode({"code": code, "client_id": cid, "client_secret": sec, "redirect_uri": pend.get("redirect") or redirect_uri(),
                                   "grant_type": "authorization_code", "code_verifier": pend["verifier"]}).encode()
    st, _, body = _call("POST", "https://oauth2.googleapis.com/token", data=form, headers={"content-type": "application/x-www-form-urlencoded"})
    if st != 200:
        raise RuntimeError(_google_error(st, body))
    j = _json(body)
    if not j.get("refresh_token"):
        raise RuntimeError("Google returned no refresh token; remove the studio's access in your Google account and connect again")
    account = (_email_from(j.get("id_token")) or "").lower() or None
    if expected_account() and account != expected_account():
        raise RuntimeError(f"that was {account or 'another account'}, not {expected_account()}: connect again and choose {expected_account()}")
    _save({"refresh_token": j["refresh_token"], "access_token": j["access_token"], "account": account,
           "expires": time.time() + int(j.get("expires_in", 3600)) - 60})
    return {"connected": True, "account": account}


import threading  # noqa: E402

_ACCESS = threading.Lock()


def _access() -> str:
    with _ACCESS:  # import workers share one refresh
        return _access_now()


def _access_now() -> str:
    tok = _load()
    if not tok:
        raise RuntimeError("Google Photos is not connected")
    if tok.get("expires", 0) > time.time():
        return tok["access_token"]
    cid, sec = client() or ("", "")
    form = urllib.parse.urlencode({"client_id": cid, "client_secret": sec, "refresh_token": tok["refresh_token"], "grant_type": "refresh_token"}).encode()
    st, _, body = _call("POST", "https://oauth2.googleapis.com/token", data=form, headers={"content-type": "application/x-www-form-urlencoded"})
    if st != 200:
        if _json(body).get("error") == "invalid_grant":  # Google ended it: every page says so from now on, not "connected"
            _save({**tok, "ended": True})
            raise RuntimeError("Google ended the sign-in to Google Photos. Sign in again under Footage, Add footage.")
        raise RuntimeError(_google_error(st, body) + " (connect Google Photos again)")
    j = _json(body)
    tok.update(access_token=j["access_token"], expires=time.time() + int(j.get("expires_in", 3600)) - 60)
    _save(tok)
    return tok["access_token"]


def _api(method: str, path: str, body: dict | None = None) -> dict:
    st, _, raw = _call(method, f"{API}/{path}", data=json.dumps(body).encode() if body is not None else None,
                       headers={"authorization": f"Bearer {_access()}", "content-type": "application/json"})
    if st not in (200, 204):
        raise RuntimeError(_google_error(st, raw))
    return _json(raw)


def session() -> dict:
    s = _api("POST", "sessions", {})
    return {"id": s["id"], "pickerUri": s["pickerUri"].rstrip("/") + "/autoclose", "mediaItemsSet": s.get("mediaItemsSet", False)}


def poll(session_id: str) -> dict:
    s = _api("GET", f"sessions/{session_id}")
    return {"id": session_id, "mediaItemsSet": bool(s.get("mediaItemsSet")), "pollingConfig": s.get("pollingConfig", {})}


def _safe_name(name: str) -> str:
    keep = "".join(ch if ch.isalnum() or ch in "._-" else "_" for ch in name)
    return keep[:120] or "item"


def _fetch(url: str, dest: Path, timeout: int = 900) -> int:
    """Download to `dest` in 4 MB pieces (a trip's 4K clips run to gigabytes: never held in memory). The HTTP status."""
    import shutil
    import urllib.error
    import urllib.request

    from studio.youtube import _tls

    part = dest.with_name(dest.name + ".part")
    req = urllib.request.Request(url, headers={"authorization": f"Bearer {_access()}"})
    try:
        with urllib.request.urlopen(req, timeout=timeout, context=_tls()) as r, open(part, "wb") as out:
            shutil.copyfileobj(r, out, 4 * 1024 * 1024)
            status = r.status
            # Reading in pieces, Python says nothing when the line drops half way: the file just ends early.
            size = r.headers.get("content-length")
            if size and str(size).isdigit() and out.tell() != int(size):
                raise OSError(f"the download stopped at {out.tell()} of {size} bytes")
    except urllib.error.HTTPError as err:
        part.unlink(missing_ok=True)
        return err.code
    except Exception:
        part.unlink(missing_ok=True)
        raise
    part.replace(dest)
    return status


def import_session(session_id: str) -> dict:
    """Download every picked item once, then catalog and tag them."""
    items, token = [], ""
    while True:
        q = urllib.parse.urlencode({"sessionId": session_id, "pageSize": 100, **({"pageToken": token} if token else {})})
        page = _api("GET", f"mediaItems?{q}")
        items += page.get("mediaItems", [])
        token = page.get("nextPageToken", "")
        if not token:
            break
    index = _index()
    folder = _folder_today(session_id)
    folder.mkdir(parents=True, exist_ok=True)
    waiting = [IMPORTS / k for k, v in _said().items() if v.get("answer") == "ask" and k != folder.name]
    new_paths, skipped = [], 0
    from studio import eyes

    n = 3 if eyes.settings()["on"] else 2  # the closer look, when on, follows the tagging (BL-246)
    print(f"STAGE 1/{n} downloading {len(items)} picked items", flush=True)
    import threading
    from concurrent.futures import ThreadPoolExecutor
    from http.client import HTTPException

    lock = threading.Lock()
    taken: set[str] = set()
    done = [0]

    def one(it: dict) -> None:
        nonlocal skipped
        if it["id"] in index and Path(index[it["id"]]).exists():
            with lock:
                skipped += 1
            return
        mf = it.get("mediaFile", {})
        if not mf.get("baseUrl"):
            print(f"skip {mf.get('filename') or it['id']}: Google has no file for it yet", file=sys.stderr)
            return
        video = it.get("type") == "VIDEO" or mf.get("mimeType", "").startswith("video/")
        url = mf["baseUrl"] + ("=dv" if video else "=d")
        name = _safe_name(mf.get("filename") or it["id"])
        if video and not name.lower().endswith((".mp4", ".mov")):
            name += ".mp4"
        when = it.get("createTime")
        ts = datetime.fromisoformat(when.replace("Z", "+00:00")).timestamp() if when else None
        with lock:  # one file name per item, even with two cameras' IMG_0001
            dest = folder / name
            if dest.name.lower() in taken:
                dest = folder / f"{dest.stem}_{it['id'][-6:]}{dest.suffix}"
            taken.add(dest.name.lower())
        # An earlier, interrupted import left this very item (same name, its capture time as the file time): keep it.
        # Picked again after a stopped import: it is in that import's folder, which still waits for its answer.
        for there in (dest, *(w / dest.name for w in waiting)) if ts is not None else ():
            if there.exists() and abs(there.stat().st_mtime - ts) < 1 and there.stat().st_size > 0:
                with lock:
                    index[it["id"]] = str(there)
                    new_paths.append(there)
                return
        try:
            st = _fetch(url, dest)
        except (OSError, RuntimeError, HTTPException) as err:  # RuntimeError: the sign-in ended half way; what came down is kept
            print(f"skip {mf.get('filename')}: {err}", file=sys.stderr)
            return
        if st != 200:
            print(f"skip {mf.get('filename')}: HTTP {st}", file=sys.stderr)
            return
        if ts is not None:
            os.utime(dest, (ts, ts))
        with lock:
            index[it["id"]] = str(dest)
            new_paths.append(dest)
            done[0] += 1
            print(f"PROGRESS {done[0] + skipped}/{len(items)} {name}", flush=True)

    _access()  # refresh the sign-in once, before the workers share it
    with ThreadPoolExecutor(max_workers=6) as pool:
        list(pool.map(one, items))
    INDEX.parent.mkdir(parents=True, exist_ok=True)
    part = INDEX.with_suffix(".part")
    part.write_text(json.dumps(index, indent=1), encoding="utf-8")
    part.replace(INDEX)
    try:
        _api("DELETE", f"sessions/{session_id}")
    except RuntimeError:
        pass
    print(f"STAGE 2/{n} looking at the new videos and photos", flush=True)
    looked, copies = None, 0
    if new_paths:
        from studio import library
        from studio.ingest import ingest

        ingest(IMPORTS, do_hash=False, do_proxy=False, paths=new_paths)
        copies = library.set_aside_copies(new_paths)
        library.scan()
        looked = eyes.after_tagging(f"3/{n}")
    return {"picked": len(items), "downloaded": len(new_paths), "skipped": skipped, "failed": len(items) - len(new_paths) - skipped, "copies": copies, "folder": str(folder),
            **({"look": looked} if looked is not None else {})}
