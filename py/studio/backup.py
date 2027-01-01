"""
FILE: py/studio/backup.py
PURPOSE: A copy of what the studio cannot make again: the catalog (footage index, approvals, bookings, results), every
         reel's plan, the word bank and the project's settings, in one zip a person can keep on another disk.
OVERVIEW: make() copies the catalog through SQLite's own backup call (safe while the studio writes), adds the project's
          JSON files, checks the copy, then puts the zip in place and removes the oldest ones. restore() checks a zip,
          keeps a backup of what is there now, and puts the files back.
DEPENDENCIES: studio.config, studio.db
USAGE: npm run backup -- now | status | restore FILE [--project ID] (scripts/backup.mjs finds the studio's Python). The
       studio runs `now` once a day (server/review.mjs tickBackup).
NOTES: Not in a backup: footage and finished videos (large, and the footage is yours already), and keys and sign-ins
       (.env, <data>/secrets): they are locked to this computer, so a restored studio asks you to sign in again.
       The catalog is never copied as a plain file: a copy taken in the middle of a write can be broken.
       A backup belongs to a project by its id ("main", or the id in workspaces.json), never by its name: two names in
       Japanese look the same once they are made safe for a file name. A restore goes to the project the zip names.
"""
from __future__ import annotations

import json
import os
import re
import secrets
import shutil
import signal
import socket
import sqlite3
import subprocess
import sys
import tempfile
import threading
import time
import zipfile
import zlib
from contextlib import contextmanager
from datetime import datetime, timedelta
from pathlib import Path

from studio.config import DATA, PLAN, PROJECTS, ROOT
from studio.db import catalog_path

SETTINGS_FILE = DATA / "backup.json"
LAST_FILE = DATA / "backup-last.json"
NOT_STATE = ("restore-next.json", "restore-doing.json", "restore-last.json")  # the press of "Put it back" and how it went (server/put-back.mjs)
KEEP_BEFORE = 5  # copies of what was there before a restore
DEFAULTS = {"on": True, "folder": "", "keep": 7}
FORMAT = "lazycow-backup"
BUSY = 20.0  # seconds to wait for another program that is writing to the catalog
PROJECT_ID = re.compile(r"[a-z0-9-]{1,60}")
PROJECT = "main"  # whose folders this process works on (command() sets it)
# What .env says about the main project only: never another project's (server/review.mjs MAIN_ONLY).
MAIN_ONLY = ("STUDIO_EXTRA_SOURCES", "STUDIO_TAKEOUT", "STUDIO_YT_CHANNEL", "STUDIO_GBP_LOCATION", "STUDIO_LINKEDIN_PAGE", "STUDIO_WEBSITE_ENV")
# State kept in folders under the data folder. Everything else there is a cache, a render or footage.
STATE_DIRS = ("ai/reviews", "engage", "explainers", "imports", "perf", "stills", "versions")
APP_PARTS = ("files", "voice")  # of an app video (data/product/<app>): its pictures, recordings and own voice; the videos are made again
APP_KINDS = (".json", ".png", ".jpg", ".mp4", ".wav", ".woff2", ".woff", ".ttf", ".otf")
# Never in a backup: sign-ins and keys. They are files right in the data folder (<data>/secrets is in no list above). Only
# those names are looked at: a reel may be called "secret-garden", and its plan must be in the backup.
# shortlinks.json and visits.json hold the API key of the person's own Shlink, Umami, Plausible or Google Analytics.
PRIVATE = re.compile(r"secret|token|credential|password|oauth|facebook_app|\.env|^(shortlinks|visits)\.json$", re.I)


def _private(name: str) -> bool:
    parts = name.split("/")
    return parts[0] == "data" and len(parts) == 2 and bool(PRIVATE.search(parts[1]))


class BackupError(RuntimeError):
    """A reason a person can act on."""


def settings() -> dict:
    try:
        saved = json.loads(SETTINGS_FILE.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        saved = {}
    out = {**DEFAULTS, **{k: v for k, v in saved.items() if k in DEFAULTS}} if isinstance(saved, dict) else dict(DEFAULTS)
    out["keep"] = max(1, min(60, int(out["keep"]))) if str(out["keep"]).isdigit() else DEFAULTS["keep"]
    return out


def _raw_settings() -> dict:
    try:
        saved = json.loads(SETTINGS_FILE.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return {}
    return saved if isinstance(saved, dict) else {}


def _own_name(create: bool = False) -> str | None:
    """How this studio's backups of this project start. The six characters are this data folder's own: two computers may
    keep their backups in one cloud folder, and neither may prune the other's."""
    raw = _raw_settings()
    tag = str(raw.get("tag") or "")
    if not re.fullmatch(r"[0-9a-f]{6}", tag):
        if not create:
            return None
        tag = secrets.token_hex(3)
        _write_json(SETTINGS_FILE, {**raw, "tag": tag})
    return f"{PROJECT}-{tag}"


def save_settings(change: dict) -> dict:
    new = settings()
    if "on" in change:
        if not isinstance(change["on"], bool):
            raise BackupError("on: true or false")
        new["on"] = change["on"]
    if "keep" in change:
        if isinstance(change["keep"], bool) or not isinstance(change["keep"], int) or not 1 <= change["keep"] <= 60:
            raise BackupError("keep: how many backups to keep, 1 to 60")
        new["keep"] = change["keep"]
    if "folder" in change:
        raw = str(change["folder"] or "").strip()
        if raw:
            at = Path(raw)
            if not at.is_absolute() or not at.is_dir():
                raise BackupError(f"There is no folder at {raw}. Make it first, or pick another.")
        new["folder"] = raw
    _write_json(SETTINGS_FILE, {**_raw_settings(), **new})
    return new


def folder() -> Path:
    own = settings()["folder"]
    return Path(own) if own else DATA / "backups"


def _write_json(path: Path, value: dict) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_name(path.name + ".tmp")
    tmp.write_text(json.dumps(value, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    os.replace(tmp, path)


def _words() -> Path:
    from studio.wording import WORDS

    return WORDS


def _state_files() -> list[tuple[str, Path]]:
    """(name in the zip, file) for every state file there is now."""
    out: list[tuple[str, Path]] = []
    skip = {SETTINGS_FILE.name, LAST_FILE.name, *NOT_STATE}
    for f in sorted(DATA.glob("*.json")) + sorted(DATA.glob("*.jsonl")):
        if f.name not in skip and f.is_file():
            out.append((f"data/{f.name}", f))
    for d in STATE_DIRS:
        for f in sorted((DATA / d).rglob("*.json")) + sorted((DATA / d).rglob("*.jsonl")):
            if f.is_file():
                out.append((f"data/{f.relative_to(DATA).as_posix()}", f))
    for kit in sorted((DATA / "product").glob("[a-z0-9]*/kit.json")):
        out += [(f"data/{f.relative_to(DATA).as_posix()}", f) for f in [kit, *(f for part in APP_PARTS for f in sorted((kit.parent / part).glob("*")))] if f.is_file() and f.suffix in APP_KINDS]
    out += [(f"projects/{f.name}", f) for f in sorted(PROJECTS.glob("*.json")) if f.is_file()]
    if _words().is_file() and _words().parent != DATA:
        out.append(("words.json", _words()))
    if PLAN.is_file() and PLAN.parent != DATA:
        out.append(("reels.json", PLAN))
    return [(name, f) for name, f in out if not _private(name)]


def _places() -> dict[str, Path]:
    """Where each part of a zip goes back to."""
    return {"data/": DATA, "projects/": PROJECTS, "words.json": _words(), "reels.json": PLAN}


def _check_catalog(path: Path) -> int:
    """Open a copied catalog read-only, let SQLite check it, and say how many posts it holds."""
    con = sqlite3.connect(f"{path.resolve().as_uri()}?mode=ro", uri=True)
    try:
        said = con.execute("PRAGMA integrity_check").fetchone()[0]
        if said != "ok":
            raise BackupError(f"The copied catalog did not pass SQLite's check: {said}")
        has = con.execute("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'posts'").fetchone()
        return int(con.execute("SELECT COUNT(*) FROM posts").fetchone()[0]) if has else 0
    finally:
        con.close()


def _locked(err: sqlite3.Error) -> bool:
    return (getattr(err, "sqlite_errorcode", 0) & 0xFF) in (sqlite3.SQLITE_BUSY, sqlite3.SQLITE_LOCKED)


def _sqlite_copy(src: sqlite3.Connection, dst: sqlite3.Connection, wait: float) -> None:
    """SQLite's own copy, whole or not at all. By itself Python asks a locked catalog again for ever: this stops."""
    end = time.monotonic() + wait

    def asked(state: int, _left: int, _all: int) -> None:
        if state in (sqlite3.SQLITE_BUSY, sqlite3.SQLITE_LOCKED) and time.monotonic() > end:
            raise sqlite3.OperationalError("another program is writing to the catalog")

    src.backup(dst, progress=asked)


def _copy_catalog(to: Path) -> None:
    src = sqlite3.connect(f"{catalog_path().resolve().as_uri()}?mode=ro", uri=True, timeout=1)
    dst = sqlite3.connect(to)
    try:
        _sqlite_copy(src, dst, 120)
    finally:
        dst.close()
        src.close()


def backups() -> list[dict]:
    """This project's backups, newest first."""
    at, own = folder(), _own_name()
    if not own or not at.is_dir():
        return []
    mine = [f for f in at.iterdir() if re.fullmatch(rf"lazycow-backup-{own}-\d{{8}}-\d{{6}}\.zip", f.name) and f.is_file()]
    return [{"file": str(f), "name": f.name, "bytes": f.stat().st_size,
             "at": datetime.strptime(f.name[-19:-4], "%Y%m%d-%H%M%S").astimezone().isoformat(timespec="seconds")}
            for f in sorted(mine, key=lambda f: f.name[-19:], reverse=True)]


def _before() -> list[dict]:
    """What was there before each restore, newest first: the way back."""
    at = folder()
    if not at.is_dir():
        return []
    mine = [f for f in at.iterdir() if re.fullmatch(rf"before-restore-{re.escape(PROJECT)}-\d{{8}}-\d{{6}}\.zip", f.name) and f.is_file()]
    return [{"file": str(f), "name": f.name, "bytes": f.stat().st_size} for f in sorted(mine, key=lambda f: f.name[-19:], reverse=True)]


def status() -> dict:
    last, have, own = _last() or None, backups(), settings()
    for b in have:  # a copy made after the trouble began holds the trouble: the page offers the ones before it
        b["good"] = not _after_trouble(b["name"], last or {})
    # On the disk that holds the originals, a backup survives a mistake but not a dead disk.
    same = os.path.splitdrive(str(folder().resolve()))[0].lower() == os.path.splitdrive(str(DATA.resolve()))[0].lower() if os.name == "nt" \
        else _device(folder()) == _device(DATA)
    return {"settings": own, "folder": str(folder()), "sameDisk": same, "backups": have, "before": _before(), "last": last}


def _device(path: Path) -> int | None:
    while not path.exists() and path != path.parent:
        path = path.parent
    try:
        return path.stat().st_dev
    except OSError:
        return None


def make() -> dict:
    """One backup now. Raises BackupError with the reason; the last result is kept either way."""
    started = datetime.now().astimezone()
    try:
        out = _make(started)
    except (BackupError, OSError, sqlite3.Error, zipfile.BadZipFile) as err:
        why = str(err) or type(err).__name__
        _write_json(LAST_FILE, {"ok": False, "at": started.isoformat(timespec="seconds"), "error": why[:300], **_known(_last())})
        raise BackupError(why) from err
    _write_json(LAST_FILE, {"ok": True, "at": started.isoformat(timespec="seconds"), **out})
    return out


def _last() -> dict:
    try:
        last = json.loads(LAST_FILE.read_text(encoding="utf-8"))
        return last if isinstance(last, dict) else {}
    except (OSError, ValueError):
        return {}


def _known(last: dict) -> dict:
    """What a failed try, or one in trouble, hands on: the last good copy, its posts and its catalog's number."""
    good = last.get("good") or (str(last.get("name") or "")[-19:-4] if last.get("ok") else "")
    return {k: v for k, v in {"posts": last.get("posts"), "lost": last.get("lost"), "catalog": last.get("catalog"), "good": good, "hurt": last.get("hurt")}.items() if v}


def _after_trouble(name: str, last: dict) -> bool:
    return bool((last.get("lost") or last.get("hurt")) and last.get("good") and name[-19:-4] > last["good"])


def _catalog_id(give: bool = False) -> int:
    """The number of this catalog (0: none yet). A catalog that was emptied and made anew has none, one whose posts a person
    deleted keeps it. It is copied and put back with the catalog."""
    if not catalog_path().is_file():
        return 0
    con = sqlite3.connect(catalog_path(), timeout=BUSY)
    try:
        got = int(con.execute("PRAGMA application_id").fetchone()[0])
        if not got and give:
            got = secrets.randbelow(2**31 - 2) + 1
            con.execute(f"PRAGMA application_id = {got}")
            con.commit()
        return got
    finally:
        con.close()


def lost() -> int:
    """How many posts the last good copy held, when the catalog of now is another one than it was copied from; else 0."""
    last = _last()
    had = int(last.get("lost") or last.get("posts") or 0)
    return had if had and last.get("catalog") and _catalog_id() != last["catalog"] else 0


def _hurt() -> bool:
    """A file with the person's own lists or settings that no longer reads."""
    for f in DATA.glob("*.json"):
        if f.name not in {SETTINGS_FILE.name, LAST_FILE.name, *NOT_STATE}:
            try:
                json.loads(f.read_text(encoding="utf-8-sig"))
            except ValueError:
                return True
            except OSError:
                continue
    return False


def _make(started: datetime) -> dict:
    own = settings()["folder"]
    if own and not Path(own).is_dir():
        raise BackupError(f"The backup folder {own} is not there. Is its disk connected?")
    final = _free(folder(), f"lazycow-backup-{_own_name(create=True)}-", started)
    had, before = lost(), _known(_last())
    number = before.get("catalog") if had else _catalog_id(give=True)
    added, posts = _write_zip(final, started)
    # While the catalog is lost or a file is damaged, the copies of now must not push out the good ones from before it:
    # those stay, and only the newer ones take turns. The studio says what happened (server/problems.mjs).
    if had or _hurt():
        earlier = next((b["name"][-19:-4] for b in backups() if b["name"] != final.name), "")  # not known which was the last good one: all of them stay
        told = {"good": before.get("good") or earlier, **({"lost": had} if had else {"hurt": True})}
    else:
        told = {"good": final.name[-19:-4]}
    gone = 0
    # The one just made always stays, also when an older one carries a later date (the computer's clock was wrong once).
    turns = [b for b in backups() if b["name"] != final.name and not (len(told) > 1 and told["good"] and not _after_trouble(b["name"], told))]
    for old in turns[settings()["keep"] - 1:]:
        Path(old["file"]).unlink(missing_ok=True)
        gone += 1
    return {"file": str(final), "name": final.name, "bytes": final.stat().st_size, "files": added, "posts": posts, "removed": gone, "catalog": number, **told}


def _free(at: Path, start: str, when: datetime) -> Path:
    """A name with the time in it that no file has yet: two in one second must not write over each other."""
    while (at / f"{start}{when:%Y%m%d-%H%M%S}.zip").exists():
        when += timedelta(seconds=1)
    return at / f"{start}{when:%Y%m%d-%H%M%S}.zip"


def _write_zip(final: Path, started: datetime, catalog: bool = True) -> tuple[int, int | None]:
    """Everything as it is now, checked, then put in place whole: (state files in it, posts in its catalog)."""
    final.parent.mkdir(parents=True, exist_ok=True)
    part = final.with_suffix(".zip.part")
    added, posts = 0, None
    with tempfile.TemporaryDirectory(prefix="lazycow-backup-") as tmp:
        copied = Path(tmp) / "catalog.sqlite"
        if catalog and catalog_path().is_file():
            _copy_catalog(copied)
            posts = _check_catalog(copied)
        try:
            with zipfile.ZipFile(part, "w", zipfile.ZIP_DEFLATED, compresslevel=6) as z:
                if posts is not None:
                    z.write(copied, "catalog.sqlite")
                for name, f in _state_files():
                    try:
                        z.writestr(name, f.read_bytes())
                        added += 1
                    except FileNotFoundError:
                        continue  # removed since it was listed: the studio is working
                z.writestr("backup.json", json.dumps({"format": FORMAT, "version": 1, "made": started.isoformat(timespec="seconds"),
                                                      "project": PROJECT, "name": os.environ.get("STUDIO_WORKSPACE", ""), "studio": _studio_version(), "files": added, "posts": posts}, indent=2))
            with zipfile.ZipFile(part) as z:
                bad = z.testzip()
            if bad:
                raise BackupError(f"The backup could not be read back ({bad}).")
            os.replace(part, final)
        finally:
            part.unlink(missing_ok=True)
    return added, posts


def _studio_version() -> str:
    try:
        return str(json.loads((ROOT / "package.json").read_text(encoding="utf-8")).get("version") or "")
    except (OSError, ValueError):
        return ""


def _target(name: str) -> Path | None:
    """Where a file in the zip goes, or None for one that has no business there (a path that climbs out, a key)."""
    if _private(name) or "\\" in name or ":" in name or name.startswith("/") or ".." in name.split("/"):
        return None
    if name.startswith("data/product/"):
        p = name.split("/")
        fits = (len(p) == 4 and p[3] == "kit.json") or (len(p) == 5 and p[3] in APP_PARTS and p[4].endswith(APP_KINDS))
        return DATA.joinpath(*p[1:]) if fits else None
    if name.startswith("data/") and "/" in name[5:] and not name[5:].startswith(tuple(f"{d}/" for d in STATE_DIRS)):
        return None
    for start, to in _places().items():
        if name == start:
            return to
        if start.endswith("/") and name.startswith(start) and name.endswith((".json", ".jsonl")):
            return to / name[len(start):]
    return None


def refuse_while_running(wait: float = 0) -> None:
    """A running studio would write over what is put back (and its Python helper holds the catalog open). `wait`: seconds it may
    still take to close (a restart: the new studio puts the copy back while the old one lets go)."""
    end = time.monotonic() + wait
    while True:
        try:
            return _refuse_while_running()
        except BackupError:
            if time.monotonic() >= end:
                raise
            time.sleep(0.3)


def _refuse_while_running() -> None:
    port = int(os.environ.get("STUDIO_PORT", "") if os.environ.get("STUDIO_PORT", "").isdigit() else "4317")
    try:
        socket.create_connection(("127.0.0.1", port), timeout=10).close()
    except ConnectionRefusedError:
        return  # nobody there; a studio that hangs and answers nothing is still running
    except OSError:
        pass
    raise BackupError(f"Lazycow Studio is running (port {port} is in use). Close it first, then restore.")


@contextmanager
def _finish_first():
    """Ctrl+C waits for the end of this: stopped in the middle, a restore would leave old plans beside a new catalog. A
    handler that does nothing, not SIG_IGN: the process started inside would inherit that."""
    if threading.current_thread() is not threading.main_thread():
        yield
        return
    before = signal.signal(signal.SIGINT, lambda *_: None)
    try:
        yield
    finally:
        signal.signal(signal.SIGINT, before)


def _read_info(z: zipfile.ZipFile) -> dict:
    try:
        info = json.loads(z.read("backup.json"))
    except (KeyError, ValueError) as err:
        raise BackupError("This is not a Lazycow backup (it has no backup.json).") from err
    except (zipfile.BadZipFile, zlib.error, EOFError) as err:
        raise BackupError("The backup is damaged: a file inside it cannot be read.") from err
    if not isinstance(info, dict) or info.get("format") != FORMAT or info.get("version") != 1:
        raise BackupError("This backup was made by a newer Lazycow Studio. Update the studio, then restore it.")
    return info


def _open(file: str) -> zipfile.ZipFile:
    src = Path(file)
    if not src.is_file():
        raise BackupError(f"There is no file at {file}.")
    try:
        return zipfile.ZipFile(src)
    except zipfile.BadZipFile as err:
        raise BackupError("This is not a Lazycow backup (the file is not a zip, or it is damaged).") from err


def restore(file: str, *, other_project: bool = False) -> dict:
    """Put a backup back. What is there now is backed up first; files made since the backup stay. Either all of it is put
    back or nothing is. `other_project`: the person named the project to restore into, so the zip may be of another."""
    with _open(file) as z, tempfile.TemporaryDirectory(prefix="lazycow-restore-") as tmp:
        info, names = _read_info(z), z.namelist()
        if info.get("project") != PROJECT and not other_project:
            raise BackupError(f"This backup is of the project \"{info.get('project')}\", not \"{PROJECT}\".")
        try:
            bad = z.testzip()
        except (zipfile.BadZipFile, zlib.error, EOFError) as err:
            bad = str(err)
        if bad:
            raise BackupError("The backup is damaged: a file inside it cannot be read.")
        copied = None
        if "catalog.sqlite" in names:
            copied = Path(tmp) / "catalog.sqlite"
            with z.open("catalog.sqlite") as a, copied.open("wb") as b:
                shutil.copyfileobj(a, b)
            try:
                _check_catalog(copied)
            except sqlite3.Error as err:
                raise BackupError("The backup is damaged: its catalog cannot be read.") from err
        put = [(n, _target(n)) for n in names if n not in ("catalog.sqlite", "backup.json") and not n.endswith("/")]
        refused = [n for n, to in put if to is None]
        if refused:
            raise BackupError(f"The backup holds a file that does not belong in one ({refused[0]}). Nothing was restored.")
        posts = {}
        if copied:  # also for the way back (before-restore-): what went out in between must not go out again
            posts = _carry_posts(copied, catalog_path(), info.get("made"))
        # Its own name, outside the rotation: pruning must not delete the very file being restored.
        now = datetime.now().astimezone()
        broken = _broken_catalog()
        try:
            kept = _free(folder(), f"before-restore-{PROJECT}-", now)
            _write_zip(kept, now, catalog=not broken)
        except (OSError, sqlite3.Error) as err:
            raise BackupError(f"What is there now could not be saved first ({err}). Nothing was restored.") from err
        try:
            ready = [(to, z.read(name)) for name, to in put]
            with _finish_first():
                aside = _put_back(ready, copied, broken, now)
        except (OSError, sqlite3.Error) as err:
            raise BackupError(f"The restore stopped: {err}. Everything is as it was before. A copy of that is in {kept}.") from err
        except _HalfDone as err:
            raise BackupError(f"The restore stopped half way: {err}. What was there before is in {kept}: restore that file to go back.") from err
    # The catalog is another one now because a person wished it: not a lost one.
    if last := _last():
        _write_json(LAST_FILE, {k: v for k, v in last.items() if k not in ("lost", "hurt", "catalog")})
    for old in [b for b in _before() if b["name"] not in (Path(file).name, kept.name)][KEEP_BEFORE - 1:]:
        Path(old["file"]).unlink(missing_ok=True)
    return {"restored": len(put) + (1 if copied else 0), "project": PROJECT, "made": info.get("made"), "before": str(kept), **posts,
            **({"damaged": str(aside)} if aside else {})}


# What a network was told cannot be taken back by an older catalog: these states are carried over from the one there is now.
TOLD = ("posted", "scheduled", "missing", "replaced", "dropped")


def _posts_of(path: Path) -> list[dict] | None:
    """The posting log in a catalog; None when there is none to read."""
    if not path.is_file():
        return None
    con = sqlite3.connect(f"{path.resolve().as_uri()}?mode=ro", uri=True, timeout=BUSY)
    con.row_factory = sqlite3.Row
    try:
        return [dict(r) for r in con.execute("SELECT * FROM posts")]
    except sqlite3.DatabaseError as err:
        if _locked(err):
            raise BackupError("Another program is writing to the catalog. Close it, then restore. Nothing was changed.") from err
        return None
    finally:
        con.close()


def _carry_posts(copied: Path, live: Path, made: str | None) -> dict:
    """An older posting log must not post a second time what went out since the backup. In the copy that will be put back:
    every post the catalog of now knows a network was told about keeps that state ("carried"), and one that still waits
    there although its time has passed since the backup becomes "maybe out" when the catalog of now cannot say what became
    of it ("look": a person looks on the network first)."""
    from studio import posting

    now_rows = _posts_of(live)
    key = lambda r: (r["slug"], r["network"], r.get("created"))  # noqa: E731 - an id is given out again after a delete
    told = {key(r): r for r in now_rows or [] if r["network"] != "all" and (r["status"] in TOLD or posting.in_doubt(r))}
    since, now = posting.aware(made), datetime.now().astimezone()
    carried = look = 0
    con = sqlite3.connect(copied)
    con.row_factory = sqlite3.Row
    try:
        cols = [c[1] for c in con.execute("PRAGMA table_info(posts)")]
        if not cols:
            return {}
        for r in [dict(x) for x in con.execute("SELECT * FROM posts")]:
            new = told.pop(key(r), None)
            if new:
                change = {c: new[c] for c in cols if c != "id" and c in new and new[c] != r[c]}
                if change:
                    con.execute(f"UPDATE posts SET {', '.join(f'{c} = ?' for c in change)} WHERE id = ?", (*change.values(), r["id"]))
                    carried += 1
            elif now_rows is None and r["status"] == "queued" and since and (at := posting.aware(r["at"])) and since <= at <= now:
                con.execute("UPDATE posts SET status = 'failed', note = ? WHERE id = ?",
                            (posting.MAYBE + "it was due after this backup was made. Look on the network before you post it again.", r["id"]))
                look += 1
        used = {x[0] for x in con.execute("SELECT id FROM posts")}
        for new in told.values():
            mine = [c for c in cols if c in new and (c != "id" or new["id"] not in used)]
            con.execute(f"INSERT INTO posts ({', '.join(mine)}) VALUES ({', '.join('?' for _ in mine)})", [new[c] for c in mine])
            carried += 1
        con.commit()
    finally:
        con.close()
    return {"carried": carried, "look": look}


class _HalfDone(RuntimeError):
    """A restore that failed, and whose undo failed too."""


def _broken_catalog() -> bool:
    """The catalog that is there now cannot be read: the very reason to restore one, so it must not stop the restore."""
    if not catalog_path().is_file():
        return False
    try:
        # As a writer, for a moment: SQLite then undoes a write that a crash cut short, and another program that is writing
        # is found here, before any file is changed.
        con = sqlite3.connect(catalog_path(), timeout=BUSY)
        try:
            con.execute("BEGIN IMMEDIATE")
            con.rollback()
        finally:
            con.close()
        _check_catalog(catalog_path())
    except sqlite3.OperationalError as err:
        if _locked(err):
            raise BackupError("Another program is writing to the catalog: a job of the studio, or a second studio. Close it, then restore. "
                              "Nothing was changed.") from err
        raise BackupError(f"The catalog cannot be opened ({err}). Nothing was changed.") from err
    except (BackupError, sqlite3.DatabaseError):
        return True
    return False


def _put_back(files: list[tuple[Path, bytes]], copied: Path | None, broken: bool, now: datetime) -> Path | None:
    """Every file, then the catalog; on any failure everything goes back to how it was, and the failure is raised. Returns
    where a damaged catalog was moved to."""
    staged = [(to, to.with_name(to.name + ".restoring")) for to, _ in files]
    done: list[tuple[Path, bytes | None]] = []
    aside: list[tuple[Path, Path]] = []
    live = catalog_path()
    try:
        for (to, part), (_, content) in zip(staged, files, strict=True):  # all written before one is swapped: a full disk changes nothing
            to.parent.mkdir(parents=True, exist_ok=True)
            part.write_bytes(content)
        for to, part in staged:
            done.append((to, to.read_bytes() if to.is_file() else None))
            os.replace(part, to)
        if copied:
            if broken:  # set aside with its journal, never written into
                for end in ("", "-journal", "-wal", "-shm"):
                    f = live.with_name(live.name + end)
                    if f.is_file():
                        to = live.with_name(f"{live.name}.damaged-{now:%Y%m%d-%H%M%S}{end}")
                        aside.append((f, to))
                        os.replace(f, to)
            _replace_catalog(copied, live)
    except BaseException:
        try:
            for to, was in reversed(done):
                if was is None:
                    to.unlink(missing_ok=True)
                elif not to.is_file() or to.read_bytes() != was:  # the one that could not be swapped is still itself
                    to.write_bytes(was)
            for f, to in aside:
                if to.is_file():
                    os.replace(to, f)
        except OSError as err:
            raise _HalfDone(str(err)) from err
        raise
    finally:
        for _, part in staged:
            part.unlink(missing_ok=True)
    return aside[0][1] if aside else None


def _replace_catalog(copied: Path, live: Path) -> None:
    """SQLite's own copy, the other way: one transaction, so a failure leaves the catalog as it was."""
    live.parent.mkdir(parents=True, exist_ok=True)
    new, old = sqlite3.connect(copied), sqlite3.connect(live, timeout=1)
    try:
        _sqlite_copy(new, old, BUSY)
    finally:
        old.close()
        new.close()


def _projects_file() -> Path:
    return Path(os.environ.get("STUDIO_HOME") or Path.home() / ".lazycow") / "workspaces.json"


def project_env(project: str) -> dict:
    """The environment of another project of this studio, as server/review.mjs projectEnv makes it."""
    try:
        listed = json.loads(_projects_file().read_text(encoding="utf-8")).get("list") or []
    except (OSError, ValueError, AttributeError):
        listed = []
    found = {str(w.get("id")): w.get("env") or {} for w in listed if isinstance(w, dict) and w.get("id") != "main"}
    if project not in found:
        raise BackupError(f"This studio has no project \"{project}\". Make it in the studio first. Then run this again with --project and "
                          f"the id of the project to restore into ({', '.join(['main', *found])}).")
    own = {k: str(v) for k, v in found[project].items() if re.fullmatch(r"STUDIO_[A-Z_]+", k) and k != "STUDIO_HOME"}
    if not own.get("STUDIO_DATA"):
        raise BackupError(f"The project \"{project}\" has no data folder in {_projects_file()}.")
    return {**os.environ, **dict.fromkeys(MAIN_ONLY, ""), **own}


def command(action: str, file: str | None = None, project: str | None = None, inside: str | None = None, at_start: bool = False) -> dict:
    """`python -m studio backup`. `at_start`: the studio is starting and waits for this (server/put-back.mjs). `inside`: this process already has that project's folders (the studio and the second run
    below say so). Otherwise the project is the one asked for, the one the zip names, or the main one."""
    global PROJECT
    for given in (project, inside):
        if given is not None and not PROJECT_ID.fullmatch(given):
            raise BackupError("--project: a project's id, as in workspaces.json (small letters, numbers and -).")
    if inside is None:
        target = project
        if target is None and action == "restore":
            with _open(file or "") as z:
                target = str(_read_info(z).get("project"))
        target = target or "main"
        if target != "main":  # the folders are read when Python starts (studio.config): run again with that project's
            args = [sys.executable, "-m", "studio", "backup", action, *([str(Path(file).resolve())] if file else []), "--inside", target,
                    *(["--project", project] if project else [])]
            env = project_env(target)
            with _finish_first():  # Ctrl+C reaches the second process too, which knows when it may stop
                ran = subprocess.run(args, env=env, capture_output=True, encoding="utf-8", errors="replace")
            said = [line for line in ran.stdout.splitlines() if line.startswith("RESULT ")]
            if not said:
                raise BackupError((ran.stderr.strip().splitlines() or ["It stopped without an answer."])[-1][:300])
            out = json.loads(said[-1][7:])
            if out.get("error"):
                raise BackupError(out["error"])
            return out
        inside = "main"
    PROJECT = inside
    if action == "now":
        return make()
    if action == "restore":
        refuse_while_running(60 if at_start else 0)
        return restore(file or "", other_project=project is not None)
    if action == "settings":  # the change as JSON on stdin (POST /api/backup/settings)
        save_settings(json.loads(sys.stdin.read() or "{}"))
    return status()
