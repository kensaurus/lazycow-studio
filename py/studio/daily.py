"""
FILE: py/studio/daily.py
PURPOSE: A camera's day as one upright time-lapse, made by itself and waiting in Review (28 Dec 2026: one channel's camera
         time-lapses got a median of 1,035 views, its other reels 148). Off until a person turns a camera on.
OVERVIEW: <data>/daily.json holds the cameras of this project and the limits (LIMITS: every number a day is judged by).
          A camera is a folder on this computer, or a place whose films the studio keeps already (studio.keep, "keep:<id>").
          make(camera, day):
            material()  the day's files, in the order they were filmed: films (a security camera's clips, one long film, a
                        time-lapse the camera made itself) or stills taken every few minutes, whichever shows more of the day.
            look()      small frames through the whole day; black, blown out, blurred and frozen ones are set aside.
            choose()    the stretch where most moves and the light changes, and the slowest speed at which it moves enough.
            column()    which upright part of a wide picture: where things move, or where the person said.
            film()      the time-lapse, in two files that run on from each other (a "one take" holds two long shots:
                        reels.SHOT_MAX), put into the library so the words can be checked against the picture.
            reel()      the draft: the film's own date, a line of approved words (or the person's own), music, the end card.
          A day with nothing to show makes nothing and says why ({"state": "nothing", "why", "code"}). What became of each day
          is in <data>/daily-runs.json; due() names the days that still want a look. server/daily.mjs has the timer and the
          second tries.
DEPENDENCIES: ffmpeg, OpenCV, studio.keep, studio.ingest, studio.library, studio.wording, studio.reels (the rules)
USAGE: python -m studio daily list | save JSON | remove ID | make ID [--day YYYY-MM-DD] [--again]
       one film of many days: python -m studio daily days ID [--with JSON] (studio.manydays)
NOTES: The camera's files are only read. Nothing is approved or posted here.
"""
from __future__ import annotations

import contextlib
import fnmatch
import json
import os
import random
import re
import subprocess
import sys
import time
from collections import deque
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta
from pathlib import Path

import numpy as np

from studio.config import DATA, ffmpeg_bin, on_network
from studio.keep import DEVICE, ID_RX, QUIET, STILL as RECORDING
from studio.lock import only

FILE, RUNS = "daily.json", "daily-runs.json"
PREFIX = "day-"      # one topic to the week's plan (server/helper.mjs themeOf): "days between the same theme" spaces them
MANY = "days-"       # a film of many days (studio.manydays): a topic of its own
VARIANT = "one-take"
FPS = 30
SIZE = (1080, 1920)
SPARE = 1.0          # seconds each file runs on past its shot: the cut to the next one is a short dissolve
JOIN = 8             # frames in which the next shot comes in over the one before (shared/looks.json "overlap"): it shows the same moments
CLOSEST = 0.1        # seconds between two frames that are looked at, at least
W, H = 320, 180      # the small frames a day is judged by
KEEP_RUNS = 60
# Every number a day is judged by: (what it is without a setting, the least, the most). Changed with save({"limits": {...}}).
LIMITS: dict[str, tuple[float, float, float]] = {
    "black": (0.07, 0.0, 0.5),       # darker than this (0 to 1): night, a covered lens
    "white": (0.96, 0.5, 1.0),       # brighter: the sun in the lens, a lamp
    "blur": (0.2, 0.0, 1.0),         # detail against the day's usual: less is a wet lens, or a camera that was moved
    "frozen": (0.12, 0.0, 5.0),      # change from the frame before (0 to 255): less is a camera that hung
    "moves": (4.0, 0.5, 30.0),       # what the finished film should change in a tenth of a second (opening.LIVELY)
    "still": (1.0, 0.0, 10.0),       # under this, and with the light the same all through, nothing happened
    "light": (0.08, 0.0, 1.0),       # how far the light must change for a day in which little moves
    "slowest": (8, 1, 600),          # the least a camera's ordinary film is sped up
    "fastest": (3600, 10, 20000),
    "ownFilmSec": (180, 0, 3600),    # up to this much film a day in up to ownFilms files: the camera's own time-lapse, played near its own speed
    "ownFilms": (3, 0, 20),
    "stillsPerSec": (2.5, 0.5, 30),  # the fewest stills a second; they melt into each other
    "samples": (480, 60, 3000),      # small frames looked at
    "files": (3000, 50, 50000),      # more than this many files a day are thinned out evenly
    "daysBack": (2, 0, 14),          # after the computer was off: this many days before the last one are still made
    "waiting": (3, 1, 30),           # this many of a camera's drafts wait for a yes: no more until one is looked at
    "minutes": (40, 5, 600),         # a day that takes longer is given up and tried again later
}
WHOLE = {k for k, (d, _, _) in LIMITS.items() if isinstance(d, int)}
SIDES = ("left", "top", "right", "bottom")
CUT_MOST = 40  # percent of the picture that may be cut off at one side
CAMERA = {"on": False, "seconds": 24.0, "hour": 20, "crop": "auto", "trim": dict.fromkeys(SIDES, 0.0), "blur": True, "match": "", "line": {"ja": "", "en": ""}}
CROPS = {"left": 0.0, "middle": 50.0, "right": 100.0}
_D = r"(?<!\d)(20\d\d)[-_./]?(0[1-9]|1[0-2])[-_./]?(0[1-9]|[12]\d|3[01])(?!\d{1,3}(?!\d))"
DATE_RX = re.compile(_D + r"(?:[-_./T ]*([01]\d|2[0-3])[-_.:h]?([0-5]\d)(?:[-_.:m]?([0-5]\d))?(?!\d))?")
CLOCK_RX = re.compile(r"(?<!\d)([01]\d|2[0-3])[-_.:h]?([0-5]\d)(?:[-_.:m]?([0-5]\d))?(?!\d)")


class Nothing(Exception):
    """This day makes no reel. code: a name for the page; the text says it in words."""

    def __init__(self, code: str, why: str):
        super().__init__(why)
        self.code = code


# ---------- settings ----------

def _read(name: str, empty):
    try:
        v = json.loads((DATA / name).read_text(encoding="utf-8"))
        return v if isinstance(v, type(empty)) else empty
    except (OSError, ValueError):
        return empty


def _write(name: str, value) -> None:
    DATA.mkdir(parents=True, exist_ok=True)
    part = (DATA / name).with_suffix(".part")
    part.write_text(json.dumps(value, ensure_ascii=False, indent=1), encoding="utf-8")
    part.replace(DATA / name)


def seconds_range() -> tuple[float, float]:
    """How long the film may be: the present rules for one take (two shots)."""
    from studio.reels import LENGTH_RULE, SHOT_MAX

    lo, hi = LENGTH_RULE[VARIANT]
    return float(lo), float(min(hi, 2 * SHOT_MAX[VARIANT]))


def _number(v, lo: float, hi: float, what: str) -> float:
    if isinstance(v, bool) or not isinstance(v, (int, float)) or not lo <= v <= hi:  # NaN is refused too
        raise ValueError(f"{what}: from {lo:g} to {hi:g}")
    return float(v)


def limits(stored: dict | None = None) -> dict:
    """The limits in force: this project's own over the usual ones. One that is out of range counts as the usual one."""
    own = (stored if stored is not None else _read(FILE, {})).get("limits")
    out = {}
    for k, (usual, lo, hi) in LIMITS.items():
        v = own.get(k) if isinstance(own, dict) else None
        ok = isinstance(v, (int, float)) and not isinstance(v, bool) and lo <= v <= hi
        out[k] = v if ok else usual
    return out


def _address(source: str) -> bool:
    """A folder on this computer, or a place the studio keeps films from. Says so without looking at it."""
    if source.startswith("keep:"):
        return bool(ID_RX.fullmatch(source[5:]))
    return bool(source) and not on_network(source) and Path(source).is_absolute()


def cameras() -> list[dict]:
    """The cameras as saved. The file can come from a backup, so what save() would refuse is left out here too."""
    rows = _read(FILE, {}).get("cameras")
    out = []
    for r in rows if isinstance(rows, list) else []:
        with contextlib.suppress(ValueError, TypeError, AttributeError):
            if ID_RX.fullmatch(r["id"]) and not DEVICE.fullmatch(r["id"]) and _address(r["from"]):
                out.append({**CAMERA, **_checked(r), "id": r["id"], "from": r["from"], "label": str(r.get("label") or r["id"])[:60],
                            "since": r["since"] if re.fullmatch(r"\d{4}-\d\d-\d\d", str(r.get("since"))) else None})
    return out


def _checked(given: dict) -> dict:
    """The settings of one camera that were sent, each checked."""
    out = {}
    for k in ("on", "blur"):
        if given.get(k) is not None:
            if not isinstance(given[k], bool):
                raise ValueError(f"{k}: true or false")
            out[k] = given[k]
    if given.get("seconds") is not None:
        lo, hi = seconds_range()
        out["seconds"] = round(_number(given["seconds"], lo, hi, "seconds") * 2) / 2
    if given.get("hour") is not None:
        out["hour"] = int(_number(given["hour"], 0, 23, "hour"))
    if given.get("crop") is not None:
        c = given["crop"]
        if c not in ("auto", *CROPS):
            c = _number(c, 0, 100, "crop: auto, left, middle, right, or a place across the picture")
        out["crop"] = c
    if given.get("trim") is not None:
        t = given["trim"]
        if not isinstance(t, dict) or set(t) - set(SIDES):
            raise ValueError(f"trim: {', '.join(SIDES)}, each in percent")
        out["trim"] = {k: round(_number(t.get(k, 0), 0, CUT_MOST, f"trim {k}"), 1) for k in SIDES}
    if given.get("match") is not None:
        out["match"] = str(given["match"]).strip()
        if len(out["match"]) > 80 or re.search(r"[\\/\r\n\"]", out["match"]):
            raise ValueError("match: a file name with *, such as *-vertical.mp4")
    if given.get("line") is not None:
        out["line"] = _own_line(given["line"])
    return out


def _own_line(v) -> dict:
    """The person's own words for this camera, by the rules every line on screen keeps."""
    from studio.film import wrap
    from studio.guard import assert_copy
    from studio.wording import ROW_MAX, ROWS_MAX, fits_screen

    v = {"ja": v} if isinstance(v, str) else v if isinstance(v, dict) else {}
    out = {k: re.sub(r"[^\S\n]+", " ", str(v.get(k) or "")).strip()[:200] for k in ("ja", "en")}
    if not out["ja"]:
        out = {"ja": out["en"], "en": ""}
    for t in out.values():
        if t:
            assert_copy(t)
    if out["ja"] and not fits_screen(out["ja"]):
        japanese = _cjk(out["ja"])
        out["ja"] = "\n".join(wrap(out["ja"].replace("\n", "" if japanese else " "), ROWS_MAX, "ja" if japanese else "en", ROW_MAX if japanese else 2 * ROW_MAX))
    if out["ja"] and not fits_screen(out["ja"]):
        raise ValueError("line: too long to be read while it is up; make it shorter")
    return out


def folder_of(camera: dict) -> Path:
    src = camera["from"]
    return DATA / "imports" / src[5:] if src.startswith("keep:") else Path(src)


def save(given: dict) -> dict:
    """Adds a camera (from, label) or changes one (id), or the limits ({"limits": {name: number, or null for the usual one}})."""
    if not isinstance(given, dict):
        raise ValueError("a camera's settings, or limits")
    stored, rows = _read(FILE, {}), cameras()
    if given.get("limits") is not None:
        if not isinstance(given["limits"], dict):
            raise ValueError("limits: {name: number}")
        own = dict(stored.get("limits") or {})
        for k, v in given["limits"].items():
            if k not in LIMITS:
                raise ValueError(f"limits.{k}: one of {', '.join(LIMITS)}")
            own.pop(k, None)
            if v is not None:
                v = _number(v, *LIMITS[k][1:], f"limits.{k}")
                own[k] = int(v) if k in WHOLE else v
        stored["limits"] = own
    row = None
    if given.get("id") or given.get("from"):
        source = str(given.get("from") or "").strip()
        row = next((r for r in rows if r["id"] == given.get("id") or (source and r["from"] == source)), None)
        if not row:
            row = {**CAMERA, **_new(source, given, rows), "since": None}
            rows.append(row)
        was = row["on"]
        row.update(_checked(given))
        if given.get("label"):
            row["label"] = _label(given["label"])
        if row["on"] and not was:
            row["since"] = _now().date().isoformat()  # what was filmed before it was turned on is not made up for
    elif given.get("limits") is None:
        raise ValueError("from: a camera's folder, or limits")
    _write(FILE, {**stored, "cameras": rows})
    return {"camera": row, "limits": limits()}


def _label(v) -> str:
    return re.sub(r"[\x00-\x1f]", " ", str(v or "")).strip()[:60]


def _new(source: str, given: dict, rows: list[dict]) -> dict:
    from studio import keep

    if source.startswith("keep:"):
        place = next((p for p in keep.load() if p["id"] == source[5:]), None)
        if not place:
            raise ValueError("from: no camera with that name is kept here")
        return {"id": place["id"], "from": source, "label": _label(given.get("label")) or str(place.get("label") or place["id"])}
    if not _address(source) or not Path(source).is_dir():
        raise ValueError("from: a folder on this computer")
    here, data = Path(source).resolve(), Path(DATA).resolve()
    if here.is_relative_to(data) or data.is_relative_to(here):
        raise ValueError("that is the studio's own data folder")
    label = _label(given.get("label")) or re.split(r"[\\/:]", source.rstrip("\\/:"))[-1][:60] or "camera"
    base = re.sub(r"[^a-z0-9]+", "-", label.lower()).strip("-")[:40].strip("-") or "camera"
    base = f"camera-{base}" if DEVICE.fullmatch(base) else base
    taken = {r["id"] for r in rows} | {p["id"] for p in keep.load()}
    return {"id": next(n for i in range(1, 1000) if (n := base if i == 1 else f"{base}-{i}") not in taken), "from": source, "label": label}


def remove(ident: str) -> dict:
    """Forgets a camera. Its reels and its films stay."""
    rows = cameras()
    kept = [r for r in rows if r["id"] != ident]
    _write(FILE, {**_read(FILE, {}), "cameras": kept})
    return {"removed": len(rows) - len(kept)}


# ---------- days ----------

def _now() -> datetime:
    return _wall(time.time())


def _wall(at: float) -> datetime:
    """The clock where it is filmed (STUDIO_TZ, else this computer's) at a moment, without a zone."""
    from studio.posting import audience_tz

    return datetime.fromtimestamp(at, audience_tz()).replace(tzinfo=None)


def last_day(hour: int, now: datetime) -> str:
    """The newest day that is over for a camera: from noon on, the hour belongs to that same day (20:00 makes today's);
    an hour in the morning makes the whole day before."""
    day = now.date() if now.hour >= hour else now.date() - timedelta(days=1)
    return (day - timedelta(days=1 if hour < 12 else 0)).isoformat()


def runs() -> dict:
    out = _read(RUNS, {})
    return {k: {d: r for d, r in v.items() if isinstance(r, dict)} for k, v in out.items() if isinstance(v, dict)}


def note(ident: str, day: str, **what) -> dict:
    all_ = runs()
    days = all_.setdefault(ident, {})
    days[day] = {"at": _now().isoformat(timespec="seconds"), **what}
    all_[ident] = dict(sorted(days.items())[-KEEP_RUNS:])
    _write(RUNS, all_)
    return days[day]


def unseen(ident: str) -> list[str]:
    """This camera's drafts that nobody has said yes or no to."""
    from studio import ai
    from studio.projects import kept_projects

    return [p["slug"] for p in kept_projects() if (p.get("daily") or {}).get("camera") == ident and ai.review_status(p["slug"]) in (None, "", "draft", "rendered")]


def due(now: datetime | None = None) -> list[dict]:
    """The days that still want a look, newest first: [{camera, day}]. One that made nothing is named again (films can come
    late); make() sees at once when there is nothing new. Too many drafts waiting: none."""
    now, lim, done, out = now or _now(), limits(), runs(), []
    for c in cameras():
        if not c["on"]:
            continue
        last = datetime.fromisoformat(last_day(c["hour"], now))
        days = [(last - timedelta(days=i)).date().isoformat() for i in range(int(lim["daysBack"]) + 1)]
        days = [d for d in days if d >= (c["since"] or d) and (done.get(c["id"], {}).get(d) or {}).get("state") != "made"]
        if days and len(unseen(c["id"])) < lim["waiting"]:
            out += [{"camera": c["id"], "day": d} for d in days]
    return sorted(out, key=lambda x: x["day"], reverse=True)


def view() -> dict:
    """The cameras, what became of their last days, the places that could be turned on, and the limits."""
    from studio import keep

    rows, done, lim, now = cameras(), runs(), limits(), _now()
    known = {r["from"] for r in rows}
    out = []
    for r in rows:
        waiting = unseen(r["id"])
        days = [{"day": d, **v} for d, v in sorted((done.get(r["id"]) or {}).items(), reverse=True)]
        out.append({**r, "runs": days[:7], "waiting": waiting, "held": len(waiting) >= lim["waiting"], "there": folder_of(r).is_dir(), "day": last_day(r["hour"], now)})
    out += [{**CAMERA, "id": p["id"], "from": f"keep:{p['id']}", "label": str(p.get("label") or p["id"]), "since": None, "runs": [], "waiting": [],
             "held": False, "there": (DATA / "imports" / p["id"]).is_dir(), "day": last_day(CAMERA["hour"], now), "new": True}
            for p in keep.load() if f"keep:{p['id']}" not in known]
    lo, hi = seconds_range()
    return {"cameras": out, "limits": lim, "ranges": {k: {"usual": d, "min": a, "max": b} for k, (d, a, b) in LIMITS.items()}, "seconds": {"min": lo, "max": hi}}


# ---------- the day's material ----------

def when_named(rel: str) -> tuple[str | None, str | None]:
    """(day, clock) a file's name or its folders give: 2026-12-27.mp4, IMG_20261227_063000.jpg, 2026/12/27/cam-06-30-00.jpg.
    The name counts before the folders: an album of a trip is filed under the day it was made."""
    name = rel.rsplit("/", 1)[-1]
    stem = name.rsplit(".", 1)[0]
    for text in (stem, rel.rsplit(".", 1)[0]):
        found = None
        for m in DATE_RX.finditer(text):
            with contextlib.suppress(ValueError):
                datetime(int(m[1]), int(m[2]), int(m[3]))
                found = m
        if not found:
            continue
        day = f"{found[1]}-{found[2]}-{found[3]}"
        if found[4]:
            return day, f"{found[4]}:{found[5]}:{found[6] or '00'}"
        rest = CLOCK_RX.search(stem) if text != stem else CLOCK_RX.search(stem[found.end():])
        return day, f"{rest[1]}:{rest[2]}:{rest[3] or '00'}" if rest else None
    return None, None


def _tagged(path: Path, kind: str) -> datetime | None:
    """The time in the file itself, where it was filmed."""
    from studio.media import exif_photo, probe_video, taken
    from studio.staging import _local

    got = (probe_video(path) if kind == "video" else exif_photo(path)).get("captured_at")
    t = _local(taken(got, kind)) if got and str(got)[:4] >= "1990" else None
    return t.replace(tzinfo=None) if t else None


def day_files(camera: dict, day: str, lim: dict) -> dict:
    """The day's files in the order they were filmed: {files: [{path, kind, at, by}], recording}. by: where the date is from
    (its name, the file's own tag, or the file's time)."""
    from studio.sources import _walk

    root, match = folder_of(camera), (camera.get("match") or "*").lower()
    if not root.is_dir():
        raise FileNotFoundError(f"the camera's folder is not there: {root}")
    noon = datetime.fromisoformat(day)
    near = ((noon - timedelta(days=1)).timestamp(), (noon + timedelta(days=3)).timestamp())
    out, recording, now = [], 0, time.time()
    for path, kind, st, _ in _walk(root):
        if path.name.startswith(".") or not fnmatch.fnmatchcase(path.name.lower(), match):
            continue
        named, clock = when_named(path.relative_to(root).as_posix())
        if named and named != day:
            continue
        if not named and not near[0] <= st.st_mtime <= near[1]:
            continue
        by, at = "name", None
        written = _wall(st.st_mtime)
        if named:
            at = datetime.fromisoformat(f"{day}T{clock}") if clock else written if written.date().isoformat() == day else noon
        else:
            at, by = _tagged(path, kind), "tag"
            if not at:
                at, by = written, "file"
            if at.date().isoformat() != day:
                continue
        if not st.st_size:
            continue
        if now - st.st_mtime < RECORDING:
            recording += 1
            continue
        out.append({"path": path, "kind": kind, "at": at, "by": by, "bytes": st.st_size})
    out.sort(key=lambda f: (f["at"], str(f["path"])))
    return {"files": out, "recording": recording}


def _thin(rows: list, most: int) -> list:
    return rows if len(rows) <= most else [rows[i] for i in np.linspace(0, len(rows) - 1, most).round().astype(int)]


def material(camera: dict, day: str, lim: dict, found: dict | None = None) -> dict:
    """What the day's film is made of: {kind, files, long, own}. long is counted in seconds of film, or in stills. own: the
    camera's own time-lapse. Films and stills together: the ones that cover more of the day."""
    from studio.media import is_camera_file, probe_video

    found = found or day_files(camera, day, lim)
    films = _thin([f for f in found["files"] if f["kind"] == "video"], int(lim["files"]))
    stills = _thin([f for f in found["files"] if f["kind"] == "photo"], int(lim["files"]))

    def measured(f: dict) -> dict | None:
        if not is_camera_file(f["path"]):
            return None
        got = probe_video(f["path"])
        d = float(got.get("duration") or 0)
        return {**f, "long": d, "size": (got.get("width"), got.get("height"))} if d > 0.2 and not got.get("refused") else None

    with ThreadPoolExecutor(max_workers=4) as pool:
        films = [f for f in pool.map(measured, films) if f]
    seconds = sum(f["long"] for f in films)
    own = bool(films) and seconds <= lim["ownFilmSec"] and len(films) <= lim["ownFilms"]
    span = (stills[-1]["at"] - stills[0]["at"]).total_seconds() if len(stills) > 1 else 0.0
    if films and (own or seconds >= span or not stills):
        return {"kind": "films", "files": films, "long": seconds, "own": own, "trim": camera.get("trim")}
    if stills := [{**f, "long": 1.0} for f in stills if is_camera_file(f["path"])]:
        return {"kind": "stills", "files": stills, "long": float(len(stills)), "own": False, "trim": camera.get("trim")}
    if found["recording"]:
        raise Nothing("recording", "the camera is still writing the day's films")
    raise Nothing("empty", "the camera has nothing from this day")


# ---------- looking ----------

def _raw(path: Path, at: float, long: float | None, vf: str, size: tuple[int, int], pix: str, timeout: float) -> list[np.ndarray]:
    """The frame at `at`, or all of `long` seconds from there, as ffmpeg gives them: size[1] x size[0] ("bgr24"), or half
    as high again ("yuv420p")."""
    from studio.formats import seek_input

    done = subprocess.run([str(ffmpeg_bin()), "-v", "error", *seek_input(path, at, long), "-an", "-sn", *(["-frames:v", "1"] if long is None else []), "-vf", vf, "-pix_fmt", pix, "-f", "rawvideo", "-"], capture_output=True, timeout=timeout, check=False, **QUIET)
    w, h = size
    shape = (h, w, 3) if pix == "bgr24" else (h * 3 // 2, w)
    n = int(np.prod(shape))
    return [np.frombuffer(done.stdout, np.uint8, n, i * n).reshape(shape) for i in range(len(done.stdout) // n)]


def _still(path: Path) -> np.ndarray | None:
    """A photo as BGR, upright."""
    import cv2

    from studio.shot import open_photo

    try:
        return cv2.cvtColor(np.asarray(open_photo(path).convert("RGB")), cv2.COLOR_RGB2BGR)
    except Exception as e:  # noqa: BLE001 - half a picture, a broken one: the day has others
        print(f"daily: {path.name} was passed over ({type(e).__name__})", file=sys.stderr, flush=True)
        return None


def cut_edges(trim: dict | None) -> str:
    """The camera's edges cut off, as the first step of ffmpeg's filters; nothing when none are."""
    if not trim or not any(trim.values()):
        return ""
    a, b, c, d = (trim.get(k, 0) / 100 for k in SIDES)
    return f"crop=iw*{1 - a - c:.4f}:ih*{1 - b - d:.4f}:iw*{a:.4f}:ih*{b:.4f},"


def _inside(w: int, h: int, trim: dict | None) -> tuple[int, int, int, int]:
    """What is left of a picture of w x h without its edges: (x, y, w, h). x and y are even, as video wants them."""
    if not trim or not any(trim.values()):
        return 0, 0, w, h
    a, b, c, d = (int(np.ceil(n * trim.get(k, 0) / 100 - 1e-6)) for k, n in zip(SIDES, (w, h, w, h)))
    a, b = (a + 1) // 2 * 2, (b + 1) // 2 * 2
    return a, b, w - a - c, h - b - d


def inner(im: np.ndarray, trim: dict | None) -> np.ndarray:
    if not trim or not any(trim.values()):
        return im
    x, y, w, h = _inside(im.shape[1], im.shape[0], trim)
    return im[y:y + h, x:x + w]


def _small(im: np.ndarray, trim: dict | None = None) -> np.ndarray:
    import cv2

    return cv2.resize(inner(im, trim), (W, H), interpolation=cv2.INTER_AREA)


def look(mat: dict, lim: dict, say) -> dict:
    """Small frames through the day: {at: place on the day's reel (seconds of film, or number of stills), pictures}."""
    n, cut = int(lim["samples"]), cut_edges(mat.get("trim"))
    if mat["kind"] == "stills":
        picks = [int(i) for i in np.unique(np.linspace(0, len(mat["files"]) - 1, min(n, len(mat["files"]))).round())]

        def read(i: int):
            im = _still(mat["files"][i]["path"])
            return [] if im is None else [(float(i), _small(im, mat.get("trim")))]
        jobs = [(read, i) for i in picks]
    else:
        step, jobs, base = max(CLOSEST, mat["long"] / n), [], 0.0  # closer together, one frame would be read twice and look frozen
        for f in mat["files"]:
            if step >= 2.0:  # far apart: one short jump each, never the whole film
                first = int(np.ceil((base - 0.5 * step) / step))
                spots = [(k + 0.5) * step - base for k in range(max(0, first), int((base + f["long"]) / step) + 1) if 0 <= (k + 0.5) * step - base < f["long"] - 0.1]
                jobs += [(lambda a, f=f, base=base: [(base + a, x) for x in _raw(f["path"], a, None, f"{cut}scale={W}:{H}", (W, H), "bgr24", 120)], a) for a in spots]
            else:
                def sweep(_, f=f, base=base):
                    got = _raw(f["path"], 0.0, f["long"], f"fps={1 / step:.4f},{cut}scale={W}:{H}", (W, H), "bgr24", 900)
                    return [(base + min(f["long"], (k + 0.5) * step), x) for k, x in enumerate(got)]
                jobs.append((sweep, 0))
            base += f["long"]
    at, pictures = [], []
    with ThreadPoolExecutor(max_workers=4) as pool:
        for k, got in enumerate(pool.map(lambda j: j[0](j[1]), jobs)):
            for a, im in got:
                at.append(a)
                pictures.append(im)
            if k % 20 == 0:
                say(f"PROGRESS {k}/{len(jobs)} looking through the day")
    if len(pictures) < 6:
        raise Nothing("unreadable" if len(mat["files"]) >= 6 or mat["kind"] == "films" else "little", "hardly any picture of this day could be read")
    order = np.argsort(np.array(at), kind="stable")
    return {"at": np.array(at)[order], "pictures": np.stack([pictures[i] for i in order])}


def judge(seen: dict, lim: dict) -> dict:
    """Which of them can be shown, and how much changes at each: {good, light, tone, change, bad: {black, white, blurred, frozen}}."""
    import cv2

    gray = np.stack([cv2.cvtColor(p, cv2.COLOR_BGR2GRAY) for p in seen["pictures"]])
    light = gray.mean(axis=(1, 2)) / 255
    detail = np.array([cv2.Laplacian(g, cv2.CV_32F).var() for g in gray])
    f = gray.astype(np.float32)
    f -= f.mean(axis=(1, 2), keepdims=True)  # a cloud before the sun is a change of light, not movement
    change = np.zeros(len(f), np.float32)
    whole = np.zeros(len(f), np.float32)
    change[1:] = np.abs(f[1:] - f[:-1]).mean(axis=(1, 2))
    whole[1:] = np.abs(gray[1:].astype(np.int16) - gray[:-1].astype(np.int16)).mean(axis=(1, 2))
    change[0], whole[0] = change[1], whole[1]
    black, white = light < lim["black"], light > lim["white"]
    lit = ~(black | white)
    usual = float(np.median(detail[lit])) if lit.any() else 0.0
    blurred = lit & (detail < lim["blur"] * usual)
    frozen = lit & ~blurred & _in_a_row(whole < lim["frozen"], 3)  # one frame saved twice is no hung camera
    bad = {k: int(v.sum()) for k, v in (("black", black), ("white", white), ("blurred", blurred), ("frozen", frozen))}
    tone = seen["pictures"][:, : H // 2].mean(axis=(1, 2)) / 255  # the colour of the upper half: the sky, mostly
    return {"good": lit & ~blurred & ~frozen, "light": light, "tone": tone, "change": change, "bad": bad}


def _in_a_row(v: np.ndarray, least: int) -> np.ndarray:
    """Only the stretches of True that are at least this long."""
    out, start = np.zeros(len(v), bool), None
    for i, on in enumerate([*v, False]):
        if on and start is None:
            start = i
        elif not on and start is not None:
            out[start:i], start = i - start >= least, None
    return out


def _why_none(j: dict) -> Nothing:
    n = len(j["good"])
    most = max(j["bad"], key=j["bad"].get)
    says = {"black": "the pictures are black", "white": "the pictures are white", "blurred": "the pictures are blurred", "frozen": "the picture stood still: did the camera hang?"}
    return Nothing(most, f"{says[most]} ({j['bad'][most]} of {n} looked at)")


# ---------- choosing ----------

def _moves(a: np.ndarray, b: np.ndarray, cx: float) -> float:
    """How much changes between two small frames, in the upright part, counted as studio.opening does."""
    import cv2

    w = min(W, H * 9 // 16)
    x = int(round((W - w) * cx))
    p, q = (cv2.resize(cv2.cvtColor(im[:, x:x + w], cv2.COLOR_BGR2GRAY), (54, 96), interpolation=cv2.INTER_AREA).astype(np.int16) for im in (a, b))
    return float(np.abs(p - q).mean())


def column(seen: dict, mask: np.ndarray, crop) -> float:
    """Where across a wide picture the upright part lies, 0 (left) to 1 (right): the person's place, else where most moves
    and most is to be seen, a little rather in the middle."""
    if crop != "auto":
        return float(CROPS.get(crop, crop)) / 100
    pics = seen["pictures"][mask][:, H // 8: -(H // 8)].astype(np.float32).mean(axis=3)  # a camera writes its clock at the top or bottom
    if len(pics) < 3:
        return 0.5
    pics = pics[np.linspace(0, len(pics) - 1, min(120, len(pics))).round().astype(int)]
    level = pics - pics.mean(axis=(1, 2), keepdims=True)
    moves = np.abs(np.diff(level, axis=0)).mean(axis=0)
    moves = np.minimum(moves, max(3 * np.median(moves), np.percentile(moves, 95)) + 1e-6).mean(axis=0)  # a small bright thing that flickers does not pull the picture there
    edges = np.abs(np.diff(pics.mean(axis=0), axis=1, append=0)).mean(axis=0)
    edges[-1] = edges[-2]
    w = min(W, H * 9 // 16)
    share = moves / (moves.mean() + 1e-6) + 0.5 * edges / (edges.mean() + 1e-6)
    sums = np.convolve(share, np.ones(w), "valid") / w
    middle = np.abs(np.arange(len(sums)) / max(1, len(sums) - 1) - 0.5) * 2
    return float(np.argmax(sums - 0.3 * middle) / max(1, len(sums) - 1))


def _spans(seen: dict, good: np.ndarray, long: float) -> list[tuple[float, float]]:
    """The stretches of the day's reel around good frames, joined up."""
    at = seen["at"]
    edge = np.concatenate([[0.0], (at[1:] + at[:-1]) / 2, [long]])
    out: list[list[float]] = []
    for i in np.flatnonzero(good):
        if out and abs(out[-1][1] - edge[i]) < 1e-6:
            out[-1][1] = edge[i + 1]
        else:
            out.append([edge[i], edge[i + 1]])
    return [(float(a), float(b)) for a, b in out]


def _cut(spans: list[tuple[float, float]], start: float, long: float) -> list[tuple[float, float]]:
    """From `start` on (counted over the good stretches only), `long` of them."""
    out, done = [], 0.0
    for a, b in spans:
        x, y = max(a, a + start - done), min(b, a + start + long - done)
        if y - x > 1e-6:
            out.append((x, y))
        done += b - a
    return out


def _ladder(lo: float, hi: float) -> list[float]:
    out = [lo]
    while out[-1] * 1.4 < hi:
        out.append(out[-1] * 1.4)
    return [*out, hi] if hi > out[-1] * 1.01 else out


def ranked(v: np.ndarray) -> np.ndarray:
    """Each number's place among the others, 0 to 1. Equal ones share a place: which comes first differs between processors."""
    line = np.sort(v)
    return (np.searchsorted(line, v, "left") + np.searchsorted(line, v, "right") - 1) / 2 / max(1, len(v) - 1)


def choose(seen: dict, j: dict, mat: dict, camera: dict, lim: dict, pair) -> dict:
    """The stretch and its speed: {spans, speed, seconds, moves, light, cx, score, skipped}. Speed is film seconds, or
    stills, for each second of the finished film. For every speed the best stretch of that length: where most moves, the
    light changes and the picture is neither dim nor glaring. The slowest speed wins at which the film moves enough
    (limits.moves); when none does, the one that moves most. pair(place, later) reads two small frames of a film."""
    good, at = j["good"], seen["at"]
    if good.sum() < 6:
        raise _why_none(j)
    spans = _spans(seen, good, mat["long"])
    total = sum(b - a for a, b in spans)
    least, most = seconds_range()
    stills = mat["kind"] == "stills"
    slowest = lim["stillsPerSec"] if stills else 1.0 if mat["own"] else lim["slowest"]
    seconds = min(camera["seconds"], np.floor((total / slowest - SPARE) * 2) / 2)
    if seconds < least:
        need = (least + SPARE) * slowest
        unit = "stills" if stills else "seconds of film"
        raise Nothing("little", f"{total:.0f} {unit} can be shown and a film needs {need:.0f}" + (f" ({', '.join(f'{v} {k}' for k, v in j['bad'].items() if v)} of {len(good)} looked at)" if any(j["bad"].values()) else ""))
    fastest = max(slowest, min(FPS if stills else lim["fastest"], total / (seconds + SPARE)))
    idx = np.flatnonzero(good)
    rank = ranked(j["change"][idx])
    light, tone = j["light"][idx], j["tone"][idx]
    place = np.concatenate([[0.0], np.cumsum([b - a for a, b in spans])])
    real = np.array([next((place[k] + p - a for k, (a, b) in enumerate(spans) if a <= p <= b), 0.0) for p in at[idx]])  # over the good stretches
    comfort = 1 - np.clip(np.abs(light - 0.45) / 0.45, 0, 1)
    cx = column(seen, good, camera["crop"])
    tried = []
    for speed in _ladder(slowest, fastest):
        long = (seconds + SPARE) * speed
        best = None
        for start in np.unique(np.concatenate([[0.0], np.clip(real, 0, total - long)])):
            inside = (real >= start) & (real <= start + long)
            if inside.sum() < 2:
                continue
            first = (real >= start) & (real <= start + max(speed, 1e-6))
            turn = float(np.ptp(light[inside]) + np.ptp(tone[inside], axis=0).max())
            jumps = len(_cut(spans, start, long)) - 1
            score = float(rank[inside].mean() + min(1.0, 1.2 * turn) + 0.5 * comfort[inside].mean() + (0.2 * rank[first].mean() if first.any() else 0.0) - 0.05 * jumps)
            if best is None or score > best["score"] + 1e-9:
                best = {"start": float(start), "score": round(score, 3), "light": round(turn, 3)}
        if best is None:  # a stretch shorter than two of the frames looked at
            best = {"start": float(np.clip(real[int(rank.argmax())] - long / 2, 0, total - long)), "score": 0.0, "light": 0.0}
        cut = _cut(spans, best["start"], long)
        moves = _film_moves(seen, idx, cut, speed, cx, pair, stills)
        tried.append({**best, "spans": cut, "speed": speed, "moves": round(moves, 2)})
        if moves >= lim["moves"]:
            break
    pick = tried[-1] if tried[-1]["moves"] >= lim["moves"] else max(tried, key=lambda t: t["moves"])
    if pick["moves"] < lim["still"] and pick["light"] < lim["light"]:
        raise Nothing("still", f"nothing moved and the light stayed the same (movement {pick['moves']:.1f}, {lim['still']:g} is the least)")
    shown = [i for i in idx if any(a <= at[i] <= b for a, b in pick["spans"])]
    if camera["crop"] == "auto" and len(shown) >= 3:
        mask = np.zeros(len(at), bool)
        mask[shown] = True
        cx = column(seen, mask, "auto")
    return {**pick, "seconds": float(seconds), "cx": round(cx, 3), "bad": j["bad"], "looked": len(good), "tried": [[round(t["speed"], 2), t["moves"]] for t in tried]}


def _film_moves(seen: dict, idx: np.ndarray, cut: list, speed: float, cx: float, pair, stills: bool) -> float:
    """What the finished film changes in a tenth of a second at this speed, at a few places of the stretch."""
    lag, at, pics = 0.1 * speed, seen["at"], seen["pictures"]
    inside = [i for i in idx if any(a <= at[i] <= b for a, b in cut)]
    if stills:  # they melt into each other: a slow film shows a part of the step in a tenth of a second
        step = [(i, i + max(1, int(round(lag / max(1e-6, float(np.median(np.diff(at)))))))) for i in inside]
        got = [_moves(pics[a], pics[b], cx) * min(1.0, lag / max(1e-6, at[b] - at[a])) for a, b in _thin([s for s in step if s[1] < len(at)], 24)]
    else:
        long = sum(b - a for a, b in cut)
        spots = [_cut(cut, long * (k + 0.5) / 8, lag) for k in range(8)]
        with ThreadPoolExecutor(max_workers=4) as pool:
            two = pool.map(lambda s: pair(s[0][0], s[-1][1]) if s else None, spots)
            got = [_moves(*t, cx) for t in two if t]
    return float(np.median(got)) if got else 0.0


# ---------- the film ----------

def _placed(mat: dict, at: float) -> tuple[dict, float]:
    """The file a place on the day's reel lies in, and where in it."""
    base = 0.0
    for f in mat["files"]:
        if at < base + f["long"]:
            return f, max(0.0, at - base)
        base += f["long"]
    return mat["files"][-1], max(0.0, mat["files"][-1]["long"] - 0.05)


def pairs(mat: dict):
    def read(at: float, later: float):
        two = []
        for t in (at, later):
            f, a = _placed(mat, t)
            got = _raw(f["path"], min(a, max(0.0, f["long"] - 0.2)), None, f"{cut_edges(mat.get('trim'))}scale={W}:{H}", (W, H), "bgr24", 120)
            if not got:
                return None
            two.append(got[0])
        return two
    return read


def crop_box(w: int, h: int, cx: float, trim: dict | None = None) -> tuple[int, int, int, int]:
    """The largest upright 9:16 part of a picture without its cut edges, at cx across it (or in the middle of its height):
    (w, h, x, y), even."""
    left, top, w, h = _inside(w, h, trim)
    cw, ch = (int(h * 9 / 16), h) if w * 16 > h * 9 else (w, int(w * 16 / 9))
    cw, ch = cw // 2 * 2, ch // 2 * 2
    return cw, ch, left + int((w - cw) * cx) // 2 * 2, top + (h - ch) // 4 * 2


def _of_stills(mat: dict, plan: dict, count: int):
    """count frames from the stills: neighbours melt into each other, and a camera's jumps in brightness are evened out.
    plan["where"]: which still each frame shows (2.5: half way from the third to the fourth); every one of them must open."""
    import cv2

    spots = np.concatenate([np.arange(int(np.ceil(a)), int(np.floor(b)) + 1) for a, b in plan["spans"]]) if plan["spans"] else np.array([])
    spots = np.unique(np.clip(spots, 0, len(mat["files"]) - 1)).astype(int)
    where = plan["where"] if "where" in plan else np.linspace(0, len(spots) - 1, count)

    def read(i: int):
        im = _still(mat["files"][spots[i]]["path"])
        if im is None:
            return None
        w, h, x, y = crop_box(im.shape[1], im.shape[0], plan["cx"], mat.get("trim"))
        return cv2.resize(im[y:y + h, x:x + w], SIZE, interpolation=cv2.INTER_AREA if h > SIZE[1] else cv2.INTER_CUBIC)

    with ThreadPoolExecutor(max_workers=4) as pool:
        wait, nxt, have, levels, last = deque(), 0, {}, deque(maxlen=7), None
        for p in where:
            a, b = int(np.floor(p)), min(len(spots) - 1, int(np.floor(p)) + 1)
            while nxt < len(spots) and len(wait) < 12:
                wait.append((nxt, pool.submit(read, nxt)))
                nxt += 1
            while wait and wait[0][0] <= b:
                i, job = wait.popleft()
                im = job.result()
                if im is None and "where" in plan:
                    raise RuntimeError(f"{mat['files'][spots[i]]['path'].name} could not be read again, as if the drive did not answer in time (timed out)")
                im = last if im is None else im
                if im is not None:
                    level = float(im.mean()) + 1e-3
                    levels.append(level)
                    gain = float(np.clip(np.median(levels) / level, 0.85, 1.15))
                    # between days the light is no jump of the camera's: snow is brighter than grass, and that is the film
                    im = cv2.convertScaleAbs(im, alpha=gain) if abs(gain - 1) > 0.01 and "where" not in plan else im
                have[i] = last = im
                while nxt < len(spots) and len(wait) < 12:
                    wait.append((nxt, pool.submit(read, nxt)))
                    nxt += 1
            for old in [k for k in have if k < a]:
                del have[old]
            x, y = have.get(a), have.get(b)
            x = y if x is None else x
            if x is None:
                continue
            part = p - a
            yield x if y is None or part < 0.02 else cv2.addWeighted(x, 1 - part, y, part, 0)


JUMP = 16  # sped up more than this, single frames are fetched; below it the film is read through


def _of_films(mat: dict, plan: dict, count: int):
    """count frames from the films, as plain 8-bit video (studio.shot.hdr_prefix)."""
    from studio.formats import seek_input
    from studio.shot import hdr_prefix

    speed, base, pieces = plan["speed"], 0.0, []
    for f in mat["files"]:  # the stretches, file by file
        for a, b in plan["spans"]:
            x, y = max(a, base), min(b, base + f["long"])
            if y - x > 0.02:
                pieces.append((f, x - base, y - base))
        base += f["long"]
    ways: dict[str, str] = {}

    def way(f: dict) -> str:
        key = str(f["path"])
        if key not in ways:
            w, h, x, y = crop_box(*f["size"], plan["cx"], mat.get("trim"))
            ways[key] = f"{hdr_prefix(f['path'])}crop={w}:{h}:{x}:{y},scale={SIZE[0]}:{SIZE[1]}:flags=lanczos,format=yuv420p"
        return ways[key]

    if speed > JUMP:
        spots, left = [], 0.0
        for f, a, b in pieces:
            t = a + left
            while t < b:
                spots.append((f, min(t, f["long"] - 0.1)))
                t += speed / FPS
            left = t - b
        spots = _thin(spots, count)

        def one(s):
            got = _raw(s[0]["path"], s[1], None, way(s[0]), SIZE, "yuv420p", 120)
            return got[0] if got else None
        with ThreadPoolExecutor(max_workers=4) as pool:
            wait = deque()
            for s in spots:
                wait.append(pool.submit(one, s))
                if len(wait) >= 16:
                    yield wait.popleft().result()
            while wait:
                yield wait.popleft().result()
        return
    w, h = SIZE
    for f, a, b in pieces:
        run = subprocess.Popen([str(ffmpeg_bin()), "-v", "error", *seek_input(f["path"], a, b - a), "-an", "-sn",
                                "-vf", f"{way(f)},setpts=(PTS-STARTPTS)/{speed:.5f},fps={FPS}", "-pix_fmt", "yuv420p", "-f", "rawvideo", "-"],
                               stdout=subprocess.PIPE, stderr=subprocess.DEVNULL, **QUIET)
        try:
            while len(raw := run.stdout.read(w * h * 3 // 2)) == w * h * 3 // 2:
                yield np.frombuffer(raw, np.uint8)
        finally:
            run.kill()
            run.stdout.close()
            run.wait()


def film(mat: dict, plan: dict, outs: list[tuple[Path, float]], end: float, say) -> None:
    """Writes the time-lapse into its files: outs is [(file, seconds of its shot)]; each runs SPARE seconds on, and the next
    comes in where it does on the timeline, so the join is not seen."""
    count = int(round((sum(s for _, s in outs) + SPARE) * FPS))
    stills = mat["kind"] == "stills"
    ways = [int(round(sum(s for _, s in outs[:k]) * FPS)) - (JOIN if k else 0) for k in range(len(outs))]
    ends = [a + int(round((s + SPARE) * FPS)) for a, (_, s) in zip(ways, outs)]
    pix = ["-pix_fmt", "bgr24"] if stills else ["-pix_fmt", "yuv420p", "-color_range", "tv"]
    vf = ["-vf", "scale=out_color_matrix=bt709:out_range=tv,format=yuv420p"] if stills else []
    parts = [p.with_name(f".{p.stem}.part.mp4") for p, _ in outs]
    runs_ = [subprocess.Popen([str(ffmpeg_bin()), "-y", "-v", "error", "-f", "rawvideo", *pix, "-s", f"{SIZE[0]}x{SIZE[1]}", "-r", str(FPS), "-i", "-", *vf,
                               "-c:v", "libx264", "-preset", "medium", "-crf", "16", "-pix_fmt", "yuv420p", "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709",
                               "-movflags", "+faststart", str(p)], stdin=subprocess.PIPE, stderr=subprocess.PIPE, **QUIET) for p in parts]
    done, last = 0, None
    try:
        for im in plan["source"]() if plan.get("source") else (_of_stills if stills else _of_films)(mat, plan, count):
            im = last if im is None else im
            if im is None:
                continue
            last = np.ascontiguousarray(im)
            _feed(runs_, ways, ends, done, last)
            done += 1
            if done % FPS == 0:
                say(f"PROGRESS {done}/{count} making the time-lapse")
            if time.monotonic() > end:
                raise TimeoutError("timed out while the time-lapse was made")
            if done >= count:
                break
        if done < count - 2 * FPS:
            raise RuntimeError(f"only {done} of {count} frames could be read, as if the drive did not answer in time (timed out)")
        for k in range(done, count):  # the last frames of a film are missing now and then
            _feed(runs_, ways, ends, k, last)
        for run, part in zip(runs_, parts):
            run.stdin.close()
            said = run.stderr.read().decode("utf-8", "replace").strip()
            if run.wait() or not part.exists():
                raise RuntimeError(f"the time-lapse could not be written: {said[-200:]}")
        for part, (out, _) in zip(parts, outs):
            os.replace(part, out)
    finally:
        for run, part in zip(runs_, parts):
            with contextlib.suppress(OSError):
                run.stdin.close()
            if run.poll() is None:
                run.kill()
            run.stderr.close()
            run.wait()
            part.unlink(missing_ok=True)


def _feed(runs_: list, ways: list[int], ends: list[int], k: int, im: np.ndarray) -> None:
    for run, a, b in zip(runs_, ways, ends):
        if a <= k < b:
            try:
                run.stdin.write(im.data)
            except OSError as e:
                raise RuntimeError(f"the time-lapse could not be written: {e}") from None


# ---------- the draft ----------

def date_words(day: str) -> tuple[str, str]:
    from studio.staging import MONTHS

    d = datetime.fromisoformat(day)
    return f"{d.month}月{d.day}日", f"{d.day} {MONTHS[d.month - 1]} {d.year}"


def _cjk(text: str) -> bool:
    return bool(re.search(r"[\u3040-\u30ff\u3400-\u9fff]", text))


def words(camera: dict, facts: list, rng: random.Random, skip: str) -> dict:
    """The line over the film: the person's own for this camera, else an approved headline about nothing but what the film
    shows, the ones used least first. {ja, en, from}; from "date" when none is: then the date stands alone."""
    from studio import novelty
    from studio.wording import TOPICS, _key, _usable, bank, picture_fits, topics_of, usage

    if camera["line"]["ja"]:
        return {**camera["line"], "from": "camera"}
    seen = " ".join(w for f in facts if f for w in (*(f.get("tags") or ()), f.get("tod") or "", f.get("season") or ""))

    def shown(row: dict) -> bool:  # "Do your shopping before you come" clashes with no picture, and says nothing about this one
        about = row["topics"] or topics_of(f"{row['ja']} {row.get('en') or ''}", english=True)
        return bool(about) and all(any(w in seen for w in TOPICS[t][1]) for t in about)

    rows = [r for r in bank() if r["kind"] == "hook" and _usable(r, {_now().month}) and shown(r) and picture_fits(r["ja"], facts)] if facts and all(facts) else []
    if not rows:
        return {"ja": "", "en": "", "from": "date"}
    used, led = usage(), novelty.ledger(skip=skip)
    weight = [1 / (1 + used.get(_key(r["ja"]), {}).get("reels", 0)) / (1 + led.exposure("line", _key(r["ja"]))) ** 2 for r in rows]
    r = rng.choices(rows, weights=weight, k=1)[0]
    return {"ja": r["ja"], "en": r.get("en") or "", "from": "bank"}


def halves(seconds: float) -> list[float]:
    """Two shots on the half-second grid, neither past what one take may hold."""
    first = int(seconds + 0.5) // 2 * 1.0
    first = max(first, seconds - first)
    return [first, seconds - first]


def reel(camera: dict, day: str, plan: dict, shots: list[tuple[Path, float]], rng: random.Random, many: dict | None = None) -> dict:
    """The draft of one day, saved. It keeps every rule a reel has (reels.check_reel). many: of many days, up to this one
    (studio.manydays): {line, date: (ja, en), first, days: [every day shown]}."""
    from studio.assemble import WALK_END, WALK_LOOKS, _src
    from studio.brand import end_card
    from studio.guard import assert_copy
    from studio.happening import _tags
    from studio.projects import load, save as save_project
    from studio.reels import check_reel
    from studio.service import TEXT_STYLES, vary_look
    from studio.sound import draw_track, library
    from studio.typekits import table
    from studio.wording import shot_facts

    base = f"{MANY if many else PREFIX}{camera['id'][:36].strip('-')}-{day[2:].replace('-', '')}"
    slug, n = base, 2
    while load(slug):
        slug, n = f"{base}-{n}", n + 1
    # push: the camera stands still. The usual slow zoom would begin anew at the join, and the picture would jump there.
    rows = [{"src": _src(str(p)), "sec": s, "start": 0.0, "push": 0.0, "role": f"chosen: {camera['label']}, {day}"} for p, s in shots]
    facts = shot_facts(rows)
    line = many["line"] if many else words(camera, facts, rng, slug)
    ja, en = many["date"] if many else date_words(day)
    end_ja, end_en = end_card()
    japanese = _cjk(line["ja"] or end_ja)
    date = {"ja": ja, "en": en} if japanese else {"ja": en, "en": ""}
    head = {"ja": line["ja"], "en": line["en"]} if line["ja"] else date
    total = sum(s for _, s in shots)
    end_at = round(total - WALK_END, 2)
    beats = [{"kind": "hook", **head, "startSec": 0.0, "endSec": round(end_at - 0.2, 2)}, {"kind": "end", "ja": end_ja, "en": end_en, "startSec": end_at, "endSec": round(total, 2)}]
    flat = head["ja"].replace("\n", "" if japanese else " ")
    said = {"ja": f"{date['ja']}\n{flat}" if line["ja"] else date["ja"], "en": (f"{en}\n{line['en']}" if line["en"] else en) if japanese else ""}
    for t in (*said.values(), head["ja"], head["en"]):
        assert_copy(t)
    dark = bool(facts) and all((f or {}).get("tod") == "night" for f in facts)
    project = {"slug": slug, "title_ja": f"{flat}｜{date['ja']}" if line["ja"] else date["ja"], "season": "summer" if any((f or {}).get("season") == "summer" for f in facts) else "mixed",
               "shots": rows, "beats": beats, "bed": None, "tags": _tags(), "yt_title": f"{flat}｜{date['ja']}" if line["ja"] else f"{date['ja']}｜{end_ja}", "bpm": None,
               "made_by": "a camera's days (vet in the editor)" if many else "a camera's day (vet in the editor)", "seed": rng.randrange(2 ** 31), "variety": 0.0, "made_at": time.strftime("%Y-%m-%dT%H:%M:%S"),
               "theme": None, "recipe": None, "kicker": date if line["ja"] and not many else None, "loop": True, "variant": VARIANT, "captureDay": day, "sound": "music",
               "stabilize": "off", "blurFaces": camera["blur"], "words": {"fresh": True, "from": line["from"]}, "posts": {**said, "zh": "", "x": said["ja"][:130]},
               "daily": {"camera": camera["id"], "label": camera["label"], "day": day, **{k: plan[k] for k in ("speed", "moves", "light", "cx", "kind", "own")}, **({"first": many["first"], "days": many["days"]} if many else {})}}
    vary_look(project, "", rng, night=dark, skip=("letters",))
    if project.get("look") not in WALK_LOOKS or project.get("look") == "ember":
        project["look"] = None  # one held shot stays calm (assemble.WALK_LOOKS), and firelight over a sky is not true
    # The place is the picture: no mood over it, and no card that darkens the last day (31 Dec 2026: white snow came out grey).
    if not dark:
        project["grade"] = "natural"
    if project["style"] == "lower":  # the words stand in the sky, not over the place
        project["style"] = rng.choice([s for s in TEXT_STYLES if s != "lower"])
    if project.get("ending") == "card":
        project["ending"] = rng.choice([e["id"] for e in table()["endings"] if e["id"] != "card"])
    for k in ("grade", "ending", "style"):
        (project.get("odds") or {}).pop(k, None)  # not the draw's choice any more
    project["sfx"] = False
    project["colorMatch"] = False  # both shots are one film: matched each on its own, the colour would jump at the cut
    if any(t["kind"] == "music" and t.get("license") in ("CC0", "PDM") for t in library()) and (track := draw_track(project, total)):
        project["music"] = {"id": track["id"], "start": None}
    fast = f"{plan['speed']:.0f} stills a second" if plan["kind"] == "stills" else f"{plan['speed']:.1f} times as fast"
    why, why_ja = f"{camera['label']} on {day}, {fast}.", f"「{camera['label']}」の{date_words(day)[0]}の映像です。"
    if many:
        why, why_ja = f"{camera['label']}: a moment of each of {len(many['days'])} days, {en}.", f"「{camera['label']}」の{len(many['days'])}日分を、1本につなぎました（{ja}）。"
    project["made"] = {"by": "auto", "at": datetime.now().astimezone().isoformat(timespec="seconds"),
                       "steer": {"mode": "theme", "why": why, "whyJa": why_ja}}
    if wrong := check_reel(project):
        raise ValueError("; ".join(wrong))
    save_project(project)
    return project


def make(ident: str, day: str | None = None, again: bool = False, say=print) -> dict:
    """One camera's day. {state: "made", slug} or {state: "nothing", code, why, same?}; what breaks is noted and raised."""
    camera = next((c for c in cameras() if c["id"] == ident), None)
    if not camera:
        raise ValueError(f"no camera called {ident}")
    day = day or last_day(camera["hour"], _now())
    datetime.strptime(day, "%Y-%m-%d")
    DATA.mkdir(parents=True, exist_ok=True)
    with only(DATA, "daily.lock", 0) as mine:
        if not mine:
            raise RuntimeError("another camera's day is being made: timed out waiting for it")
        was = (runs().get(ident) or {}).get(day) or {}
        if was.get("state") == "made" and not again:
            return {**was, "camera": ident, "day": day, "same": True}
        stamp = None
        try:
            lim = limits()
            say("STAGE 1/4 finding the day's films")
            found = day_files(camera, day, lim)
            stamp = f"{len(found['files'])}-{sum(f['bytes'] for f in found['files'])}-{found['recording']}"
            if was.get("state") == "nothing" and was.get("stamp") == stamp and not again:
                return {**was, "camera": ident, "day": day, "same": True}
            project = _made(camera, day, lim, found, say)
        except Nothing as e:
            return {**note(ident, day, state="nothing", code=e.code, why=str(e), stamp=stamp), "camera": ident, "day": day}
        except Exception as e:
            note(ident, day, state="failed", why=str(e)[:240] or type(e).__name__)
            raise
        return {**note(ident, day, state="made", slug=project["slug"], words=project["words"]["from"]), "camera": ident, "day": day}


def _made(camera: dict, day: str, lim: dict, found: dict, say) -> dict:
    from studio.ingest import ingest
    from studio.library import scan

    end = time.monotonic() + lim["minutes"] * 60
    mat = material(camera, day, lim, found)
    say(f"STAGE 2/4 looking through {len(mat['files'])} {'stills' if mat['kind'] == 'stills' else 'films'}")
    seen = look(mat, lim, say)
    plan = {**choose(seen, judge(seen, lim), mat, camera, lim, pairs(mat)), "kind": mat["kind"], "own": mat["own"]}
    del seen
    say(f"STAGE 3/4 making the time-lapse ({plan['speed']:.1f}x)")
    folder = DATA / "imports" / "daily" / camera["id"]
    folder.mkdir(parents=True, exist_ok=True)
    first, _ = _placed(mat, plan["spans"][0][0])
    base, n = f"{camera['id']}_{day.replace('-', '')}_{first['at']:%H%M%S}", 1
    while (folder / f"{base}-{n}a.mp4").exists():
        n += 1
    shots = [(folder / f"{base}-{n}{k}.mp4", s) for k, s in zip("ab", halves(plan["seconds"]))]
    film(mat, plan, shots, end, say)
    try:
        say("STAGE 4/4 words and music")
        ingest(folder, do_hash=False, paths=[p for p, _ in shots])
        scan()
        return reel(camera, day, plan, shots, random.Random())
    except Exception:
        _forget([p for p, _ in shots])
        raise


def _forget(paths: list[Path]) -> None:
    """The films of a draft that was not made: gone from the disk and the library, so another try starts clean."""
    from studio.db import connect

    for p in paths:
        with contextlib.suppress(OSError):
            p.unlink(missing_ok=True)
    with contextlib.suppress(Exception), connect() as con:
        for p in paths:
            for (i,) in con.execute("SELECT id FROM assets WHERE path = ?", (str(p),)).fetchall():
                con.execute("DELETE FROM library WHERE asset_id = ?", (i,))
                con.execute("DELETE FROM assets WHERE id = ?", (i,))
