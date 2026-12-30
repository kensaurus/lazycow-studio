"""
FILE: py/studio/keep.py
PURPOSE: Footage that does not stay: a camera, a sky or trail camera's computer, a recorder that deletes its films after some
         days. The studio copies the new ones here before they go (24 Dec 2026: a sky camera made two films a day, kept
         them for 14 days, and no reel had ever shown one).
OVERVIEW: <data>/keep.json lists the places: a folder on this computer or a drive, or a folder on another computer of
          yours reached with SSH (user@computer:folder, the key you already use; no password is asked or stored).
          run() lists each place, copies the files it has not copied before to <data>/kept/<id>/ exactly as they are, and
          hands the library a copy in <data>/imports/<id>/: the file itself, or, when the place says so, without its
          first and last seconds (title cards a camera writes into every film). "sources watch" runs it first, so the
          hourly look for new footage brings them in. Files there are only read. <data>/kept/<id>/.kept.json says which
          film became which file, so a camera that uses a name again adds a film (name-2.mp4) and never replaces one.
DEPENDENCIES: OpenSSH's sftp (part of Windows, macOS and Linux) for another computer; ffmpeg for the trimmed copy
USAGE: python -m studio keep list | add FROM [--label] [--match] [--skip-start] [--skip-end] | remove ID | run
NOTES: sftp is started without a shell, and every part of an address is checked (SSH_RX, a path without quotes or line
       breaks), so an address can never become an option or a command. A computer whose key is unknown is refused, not
       accepted. A place that cannot be reached is reported and tried again at the next look; nothing else waits for it.
       One film that cannot be copied (still being written, locked, too slow) never holds up the ones after it: the next
       look takes it last. A film is only taken when it has been still for STILL seconds. One look at a time (.lock).
"""
from __future__ import annotations

import filecmp
import fnmatch
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
import time
from datetime import datetime, timezone
from pathlib import Path

from studio.config import DATA, on_network
from studio.lock import only

FILE = DATA / "keep.json"
SSH_RX = re.compile(r"(?P<who>[A-Za-z0-9_][A-Za-z0-9_.-]{0,63}@[A-Za-z0-9][A-Za-z0-9.-]{0,253}):(?P<path>[^\"\\\r\n*?\[\]]{1,400})")
LS_RX = re.compile(r"^-\S+\s+\S+\s+\S+\s+\S+\s+(\d+)\s+(\S+\s+\S+\s+\S+)\s+(.+)$")  # sftp "ls -ln": one plain file
SAFE_NAME = re.compile(r"[^\"\\/:*?<>|\x00-\x1f]{1,200}")
ID_RX = re.compile(r"[a-z0-9][a-z0-9-]{0,60}")
DEVICE = re.compile(r"(con|prn|aux|nul|com\d|lpt\d)")  # names Windows keeps for itself
INDEX = ".kept.json"
SAME = 120           # one film's time as two listings give it (sftp says no seconds) differs by less than this,
DAY = 36 * 3600      # and an old film's by less than this: sftp says only the day of what is older than HALF
HALF = 170 * 86400
STILL = 300          # a film that changed less than this long ago may still be recording
MOST_SKIP = 60.0
MOST_FILES = 200     # one look copies at most this many, oldest first; the rest wait for the next
SSH = ["-o", "BatchMode=yes", "-o", "StrictHostKeyChecking=yes", "-o", "ConnectTimeout=10",
       "-o", "ServerAliveInterval=15", "-o", "ServerAliveCountMax=4"]  # a connection that died ends after a minute
TALK = {"LC_ALL": "en_US.UTF-8" if sys.platform == "darwin" else "C.UTF-8"}  # names as they are, months in English
QUIET = {"creationflags": 0x08000000} if os.name == "nt" else {}  # no console window flashes up on Windows


class Away(RuntimeError):
    """The other computer cannot be reached: the rest of its films wait too."""


class Slow(RuntimeError):
    """It did not finish in time. One film may be too large; two in a row, and the rest wait too."""


def _address(source: str) -> bool:
    """Is this an address a place may have? Says so without looking at it: looking at a network folder signs in there."""
    return bool(SSH_RX.fullmatch(source)) or (not on_network(source) and Path(source).is_absolute())


def load() -> list[dict]:
    """The places. The file can come from a backup, so an id or a folder add() would refuse is left out here too."""
    try:
        rows = json.loads(FILE.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return []
    return [r for r in rows if isinstance(r, dict) and isinstance(r.get("id"), str) and ID_RX.fullmatch(r["id"]) and not DEVICE.fullmatch(r["id"])
            and isinstance(r.get("from"), str) and _address(r["from"])] if isinstance(rows, list) else []


def _film(f) -> bool:
    """A film as _look writes it. The file can come from a backup or be half there."""
    return (isinstance(f, dict) and all(isinstance(f.get(k), str) and SAFE_NAME.fullmatch(f[k]) for k in ("name", "file")) and type(f.get("bytes")) is int
            and (f.get("at") is None or type(f["at"]) in (int, float)) and (f.get("given") is None or isinstance(f["given"], str)))


def _index(ident: str) -> dict:
    """{from, films: [{name, bytes, at, file, given}], seen, late, damaged}: what this place had, and the file each film is
    kept under. A file in the folder nobody wrote down (a look that was cut off) counts as kept and is still handed over;
    when the list itself is damaged it is not, or everything a person threw out would come back."""
    folder = DATA / "kept" / ident
    d, damaged = {}, False
    try:
        d = json.loads((folder / INDEX).read_text(encoding="utf-8"))
        rows = d["films"]
        films = [f for f in rows if _film(f)]
        damaged = len(films) != len(rows)
    except FileNotFoundError:
        films = []
    except (ValueError, KeyError, TypeError):
        d, films, damaged = {}, [], True
    known = {f["file"].lower() for f in films}
    for p in sorted(folder.glob("*")) if folder.is_dir() else []:
        if p.is_file() and not p.name.startswith(".") and p.name.lower() not in known and (st := p.stat()).st_size:
            films.append({"name": p.name, "bytes": st.st_size, "at": st.st_mtime, "file": p.name, "given": p.name if damaged else None})
    seen, late = d.get("seen"), d.get("late")
    return {"from": d.get("from") if isinstance(d.get("from"), str) else None, "films": films, "damaged": damaged,
            "seen": seen if isinstance(seen, dict) else {}, "late": [x for x in late if isinstance(x, str)] if isinstance(late, list) else []}


def _write(ident: str, index: dict) -> None:
    path = DATA / "kept" / ident / INDEX
    part = path.with_suffix(".part")
    part.write_text(json.dumps({k: v for k, v in index.items() if k != "damaged"}, ensure_ascii=False, indent=1), encoding="utf-8")
    part.replace(path)


def _free(folder: Path, name: str) -> Path:
    """name in this folder, or name-2, name-3 …: what is there is never replaced."""
    stem, end = os.path.splitext(name)
    return next(p for i in range(1, 100000) if not os.path.lexists(p := folder / (name if i == 1 else f"{stem}-{i}{end}")))


def _place(part: Path, folder: Path, name: str) -> Path:
    """Moves a finished file to its free name. The name is taken first ("x" fails when it is there), so on no system does
    the move replace another film."""
    while True:
        out = _free(folder, name)
        try:
            out.open("x").close()
        except FileExistsError:
            continue
        part.replace(out)
        return out


def _numbered(file: str, name: str) -> bool:
    """Is file the name _free gave a film called name: name itself, name-2, name-3 …?"""
    stem, end = os.path.splitext(name)
    return bool(re.fullmatch(re.escape(stem) + r"(-\d+)?" + re.escape(end), file, re.IGNORECASE))


def _save(rows: list[dict]) -> None:
    FILE.parent.mkdir(parents=True, exist_ok=True)
    part = FILE.with_suffix(".part")
    part.write_text(json.dumps(rows, ensure_ascii=False, indent=1), encoding="utf-8")
    part.replace(FILE)


def _seconds(v, what: str) -> float:
    try:
        s = float(v or 0)
    except (TypeError, ValueError):
        s = -1.0
    if not 0 <= s <= MOST_SKIP:
        raise ValueError(f"{what}: 0 to {MOST_SKIP:.0f} seconds")
    return round(s, 1)


def add(source: str, label: str = "", match: str = "", skip_start=0, skip_end=0, local: bool = False) -> dict:
    """A place to copy from. match: only files whose name fits (*-vertical.mp4). local: this computer only (an agent asks)."""
    source = str(source or "").strip()
    ssh = SSH_RX.fullmatch(source)
    if ssh and local:
        raise ValueError("a folder on another computer is added by a person: Make > Footage > Sources > A camera that deletes its films")
    if on_network(source):
        raise ValueError("a network folder: connect it as a drive first, or use user@computer:folder")
    if not ssh:
        if not Path(source).is_absolute() or not Path(source).is_dir():
            raise ValueError("from: a folder on this computer, or user@computer:folder")
        here, data = Path(source).resolve(), Path(DATA).resolve()
        if here.is_relative_to(data) or data.is_relative_to(here):
            raise ValueError("that is the studio's own data folder")
    match = str(match or "").strip()
    if len(match) > 80 or re.search(r"[\\/\r\n\"]", match):
        raise ValueError("match: a file name with *, such as *-vertical.mp4")
    label = re.sub(r"[\x00-\x1f]", " ", str(label or "")).strip()[:60] or re.split(r"[\\/:]", source.rstrip("\\/:"))[-1][:60] or "camera"
    rows = [r for r in load() if r["from"] != source]
    base = re.sub(r"[^a-z0-9]+", "-", label.lower()).strip("-")[:40].strip("-") or "camera"
    base = f"camera-{base}" if DEVICE.fullmatch(base) else base
    taken = {r["id"] for r in rows} | {p.name.lower() for d in ("imports", "kept") for p in (DATA / d).glob("*")}
    old = next((r["id"] for r in load() if r["from"] == source), None) or _before(source, {r["id"] for r in rows})
    ident = old or next(n for i in range(1, 1000) if (n := base if i == 1 else f"{base}-{i}") not in taken)
    row = {"id": ident, "from": source, "label": label, "match": match, "skipStart": _seconds(skip_start, "skipStart"),
           "skipEnd": _seconds(skip_end, "skipEnd"), "added": datetime.now(timezone.utc).replace(microsecond=0).isoformat()}
    _save([*rows, row])
    return row


def _before(source: str, used: set[str]) -> str | None:
    """The id this folder had before it was removed: its films are here already."""
    for p in sorted((DATA / "kept").glob(f"*/{INDEX}")):
        try:
            if ID_RX.fullmatch(p.parent.name) and p.parent.name not in used and _index(p.parent.name)["from"] == source:
                return p.parent.name
        except OSError:
            continue
    return None


def remove(ident: str) -> dict:
    """Stops copying. What was copied stays."""
    rows = load()
    kept = [r for r in rows if r["id"] != ident]
    _save(kept)
    return {"removed": len(rows) - len(kept)}


def _sftp(who: str, lines: list[str], cwd: Path | None = None, timeout: float = 60) -> str:
    exe = shutil.which("sftp")
    if not exe:
        raise Away("this computer has no sftp (OpenSSH)")
    try:
        done = subprocess.run([exe, *SSH, "-b", "-", who], input="\n".join(lines) + "\n", capture_output=True, text=True,
                              encoding="utf-8", errors="replace", timeout=timeout, cwd=cwd, check=False,
                              env={**os.environ, **TALK}, **QUIET)
    except subprocess.TimeoutExpired:
        raise Slow("the other computer did not answer in time") from None
    if done.returncode:
        last = [x for x in done.stderr.splitlines() if x.strip()][-1:] or ["no answer"]
        raise (Away if done.returncode == 255 else RuntimeError)(last[0].strip()[:200])  # 255: no connection
    return done.stdout


def _remote(path: str) -> str:
    return path[2:] or "." if path.startswith("~/") else "." if path == "~" else path


def _when(text: str) -> float | None:
    """The time in a listing: "Dec 23 17:02" (this year's, or last year's when that has not come yet) or "Dec 23  2025"."""
    try:
        month, day, rest = text.split()
        now = time.localtime()
        clock = ":" in rest
        at = time.mktime(time.strptime(f"{month} {day} {now.tm_year if clock else rest} {rest if clock else '12:00'}", "%b %d %Y %H:%M"))
        if not clock and at > time.time() - HALF:
            return None  # sftp leaves the clock out for what is old, or still to come: that camera's clock is ahead
        return at if at < time.time() + DAY else time.mktime(time.strptime(f"{month} {day} {now.tm_year - 1} {rest}", "%b %d %Y %H:%M"))
    except (ValueError, OverflowError):
        return None


def _listing(row: dict) -> tuple[list[tuple[str, int, float | None]], int]:
    """The footage there now, (name, bytes, time) by name: the oldest first where names are dates. And how many films have
    a name that cannot be used here."""
    from studio.sources import kind_of

    if ssh := SSH_RX.fullmatch(row["from"]):
        out = _sftp(ssh["who"], [f'cd "{_remote(ssh["path"])}"', "ls -ln"])
        found = [(m[3], int(m[1]), _when(m[2])) for x in out.splitlines() if (m := LS_RX.match(x.strip()))]
    else:
        with os.scandir(row["from"]) as it:
            found = [(e.name, (st := e.stat()).st_size, st.st_mtime) for e in it if e.is_file(follow_symlinks=False)]
    match = str(row.get("match") or "*").lower()
    films = [f for f in found if f[1] > 0 and not f[0].startswith(".") and kind_of(Path(f[0])) and fnmatch.fnmatchcase(f[0].lower(), match)]
    good = [f for f in films if SAFE_NAME.fullmatch(f[0]) and not f[0].startswith("-")]
    return sorted(good, key=lambda f: f[0]), len(films) - len(good)


def _had(films: list[dict], name: str, size: int, at: float | None) -> bool:
    """Is this very film kept? A camera that starts its names again writes another film under a name we know."""
    near = DAY if at is not None and time.time() - at > HALF else SAME
    return any(f["name"] == name and f["bytes"] == size and (at is None or f["at"] is None or abs(f["at"] - at) < near) for f in films)


def _still(index: dict, name: str, size: int, at: float | None) -> bool:
    """Has this film stopped growing? By its own time, or, when that says nothing (none, or a clock that is ahead), because
    it was the same at an earlier look."""
    now = time.time()
    was = index["seen"].get(name)
    first = was[2] if isinstance(was, list) and len(was) == 3 and was[:2] == [size, at] and type(was[2]) in (int, float) else now
    if now - min(first, at if at is not None else now) >= STILL:
        index["seen"].pop(name, None)
        return True
    index["seen"][name] = [size, at, first]
    return False


def _fetch(row: dict, name: str, size: int, folder: Path) -> Path:
    """One file copied whole: it gets a name of its own only once every byte is here."""
    with tempfile.TemporaryDirectory(dir=folder, prefix=".part-") as tmp:
        part = Path(tmp) / "file"
        if ssh := SSH_RX.fullmatch(row["from"]):
            _sftp(ssh["who"], [f'cd "{_remote(ssh["path"])}"', f'get -p "{name}" file'], cwd=Path(tmp),
                  timeout=min(7200, max(1800, size / 200_000)))
        else:
            shutil.copy2(Path(row["from"]) / name, part)
        if part.stat().st_size != size:
            raise RuntimeError(f"{name} is still being written")  # the next look takes it
        return _place(part, folder, name)


def _handed(ident: str, src: Path, films: list[dict]) -> str | None:
    """The file this film already is in the library, when the last look was cut off before it wrote that down."""
    folder, given, at = DATA / "imports" / ident, {f["given"] for f in films}, src.stat().st_mtime
    return next((p.name for p in (sorted(folder.glob("*")) if folder.is_dir() else []) if p.name not in given
                 and (_numbered(p.name, src.name) or _numbered(p.name, f"{src.stem}-cut.mp4")) and (st := p.stat()).st_size and abs(st.st_mtime - at) < 2), None)


SHORT = "(too short"


def _short(row: dict) -> str:
    """Written down in place of a file name for a film with nothing left between its two cuts, with those cuts: it is
    looked at again when they change. Until 29 Dec 2026 such a film was a fault in the console for good."""
    return f"{SHORT} without {_seconds(row.get('skipStart'), 'skipStart'):g} + {_seconds(row.get('skipEnd'), 'skipEnd'):g} s)"


def _hand_over(row: dict, src: Path) -> str:
    """The library's copy: the file itself, or a video without the seconds at both ends that are not footage."""
    from studio.config import ffmpeg_bin
    from studio.media import probe_video
    from studio.sources import kind_of

    folder = DATA / "imports" / row["id"]
    folder.mkdir(parents=True, exist_ok=True)
    a, b = _seconds(row.get("skipStart"), "skipStart"), _seconds(row.get("skipEnd"), "skipEnd")
    if kind_of(src) != "video" or not (a or b):
        try:
            os.link(src, out := _free(folder, src.name))  # one file under two names: no second copy on the disk
            return out.name
        except OSError:
            part = folder / f".{src.name}.part"
            shutil.copy2(src, part)
            return _place(part, folder, src.name).name
    long = float(probe_video(src).get("duration") or 0)
    if not long:
        raise RuntimeError(f"{src.name}: this file cannot be read as a film")
    if long - a - b < 1.5:
        return _short(row)  # no fault, and nothing a person can mend: the camera made a film of a few seconds
    part = folder / f".{src.name}.part.mp4"
    done = subprocess.run([str(ffmpeg_bin()), "-y", "-v", "error", "-ss", f"{a}", "-i", str(src), "-t", f"{long - a - b:.3f}", "-map", "0:v:0", "-map", "0:a:0?",
                           "-c:v", "libx264", "-crf", "15", "-preset", "medium", "-pix_fmt", "yuv420p", "-c:a", "aac", "-aac_coder", "fast", "-b:a", "192k", "-map_metadata", "0",
                           "-movflags", "+faststart", str(part)], capture_output=True, text=True, encoding="utf-8", errors="replace", check=False, **QUIET)
    if done.returncode:
        part.unlink(missing_ok=True)
        raise RuntimeError(f"{src.name}: {done.stderr.strip()[-200:]}")
    shutil.copystat(src, part)
    return _place(part, folder, f"{src.stem}-cut.mp4").name


def _look(row: dict, res: dict, say) -> None:
    """One place: what is new there comes here, then goes to the library. res fills up as it goes."""
    folder = DATA / "kept" / row["id"]
    folder.mkdir(parents=True, exist_ok=True)
    with only(folder, ".lock", 0) as mine:
        if not mine:
            raise RuntimeError("another look is copying from here now")
        for old in folder.glob(".part-*"):  # half a film from a look that was cut off
            shutil.rmtree(old, ignore_errors=True)
        _bring(row, res, say, folder)


def _bring(row: dict, res: dict, say, folder: Path) -> None:
    index = {**_index(row["id"]), "from": row["from"]}
    films = index["films"]

    def wrong(e: Exception) -> None:
        res.setdefault("error", str(e)[:240])  # the first one says it; the others have the same reason or wait

    odd = slow = 0
    try:
        there, odd = _listing(row)
        here = {f[0] for f in there}
        res["there"] = len(there) + odd
        new = [f for f in there if not _had(films, *f)]
        index["seen"] = {k: v for k, v in index["seen"].items() if k in {f[0] for f in new}}
        ready = [f for f in new if _still(index, *f)]
        res["waiting"] = len(new) - len(ready)
        index["late"] = [x for x in index["late"] if x in {f[0] for f in new}]
        ready.sort(key=lambda f: (f[0] in index["late"], f[0]))  # what failed before goes last, or it could hold up the rest for ever
        for i, (name, size, at) in enumerate(ready[:MOST_FILES]):  # all of them first: these are the ones that will be gone
            say(f"PROGRESS {i}/{min(len(ready), MOST_FILES)} copying {name} from {row['label']}")
            try:
                out = _fetch(row, name, size, folder)
                slow = 0
            except Away:
                raise
            except (OSError, RuntimeError, ValueError) as e:
                index["late"] = [x for x in index["late"] if x != name] + [name]
                slow = slow + 1 if isinstance(e, Slow) else 0
                if slow > 1:
                    raise
                wrong(e)
                continue
            # The same film with another time on it is not a second film.
            twin = next((f for f in films if f["bytes"] == size and (f["name"] == name or (f["name"] not in here and _numbered(f["file"], name))) and (folder / f["file"]).is_file()
                         and filecmp.cmp(folder / f["file"], out, shallow=False)), None)
            if twin:
                out.unlink()
                twin.update(name=name, at=at)
            else:
                films.append({"name": name, "bytes": size, "at": at, "file": out.name, "given": None})
            _write(row["id"], index)
    except (OSError, RuntimeError, ValueError) as e:
        wrong(e)
    for f in films:
        src = folder / f["file"]
        if (f["given"] and (not f["given"].startswith(SHORT) or f["given"] == _short(row))) or not src.is_file():  # given once: a film a person deletes from imports/ does not come back
            continue
        try:
            f["given"] = _handed(row["id"], src, films) or _hand_over(row, src)
            res["copied"] += not f["given"].startswith(SHORT)
            _write(row["id"], index)  # now, not at the end: a look that is cut off here brings nothing twice
        except (OSError, RuntimeError, ValueError) as e:  # its original is safe here; the next look tries again
            wrong(e)
    if odd:
        wrong(RuntimeError(f"{odd} {'film has a name' if odd == 1 else 'films have names'} that cannot be used here"))
    if index["damaged"]:
        wrong(RuntimeError("the list of kept films was damaged and is made again; films that were here already are not brought in again"))
    _write(row["id"], index)


def run(say=print) -> dict:
    """Copies what is new at every place. {copied, places: [{id, label, copied, there, error?}]}"""
    out = []
    for row in load():
        res = {"id": row["id"], "label": str(row.get("label") or row["id"]), "copied": 0, "there": 0, "waiting": 0}
        try:
            _look({**row, "label": res["label"]}, res, say)
        except Exception as e:  # noqa: BLE001 - a full disk, a folder that cannot be made, anything: the next place and the look for new footage still run
            res["error"] = str(e)[:240]
        out.append(res)
    state = {"at": datetime.now(timezone.utc).replace(microsecond=0).isoformat(), "copied": sum(r["copied"] for r in out), "places": out}
    if out:
        try:
            (DATA / "keep-last.json").write_text(json.dumps(state, ensure_ascii=False, indent=1), encoding="utf-8")
        except OSError as e:
            say(f"could not note this look: {e}")
    return state


def view() -> dict:
    """The places, each with how its last look went and how many files it brought."""
    try:
        last = json.loads((DATA / "keep-last.json").read_text(encoding="utf-8"))
    except (OSError, ValueError):
        last = {"at": None, "places": []}
    by = {p["id"]: p for p in last.get("places") or []}
    return {"at": last.get("at"), "places": [
        {**r, "kept": sum(1 for p in (DATA / "kept" / r["id"]).glob("*") if p.is_file() and not p.name.startswith(".")), "error": (by.get(r["id"]) or {}).get("error"), "waiting": (by.get(r["id"]) or {}).get("waiting") or 0,
         "far": bool(SSH_RX.fullmatch(r["from"]))} for r in load()]}
