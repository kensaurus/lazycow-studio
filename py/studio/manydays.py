"""
FILE: py/studio/manydays.py
PURPOSE: The same view over many days as one upright film: a moment of each day, in order (31 Dec 2026: "the same tree for ten
         days, and then it was winter" got 1,016 views in two days on a channel whose other reels got about 150).
OVERVIEW: It uses the cameras of studio.daily, and any folder of dated pictures works: a camera's clips, a time-lapse a day, or one
          photo a day of a building site or a plant.
          days_there(camera)      {day: its files}, in one walk through the folder.
          make(camera, what)      what: {from, to, seconds, line, dates, open}
            pick()    the days that are shown: all of them, or evenly thinned when there are more than the film has room for.
            moment()  of each day: where most moves, as near as it can to the hour the other days are shown at.
            stretch() how much of the day's film goes by there, and how fast: never past what is good to look at.
            order()   first to last; or the last day once at the start, then all of them, so the film runs on into itself.
            stamp()   the running date, drawn on the picture (for a camera that does not write its own).
            studio.daily.film and .reel make the film and the draft from that: the same rules as a camera's day.
          A day that is dark, blurred or empty is left out, and the answer says which.
DEPENDENCIES: studio.daily (looking, judging, the film, the draft), OpenCV, Pillow
USAGE: python -m studio daily days ID [--with JSON] | python -m studio daily there ID
NOTES: The camera's files are only read. Nothing is approved or posted here.
"""
from __future__ import annotations

import fnmatch
import random
import subprocess
import time
from collections import Counter
from concurrent.futures import ThreadPoolExecutor
from datetime import date, datetime

import numpy as np

from studio import daily
from studio.daily import FPS, SPARE, Nothing

LAST = 2.0           # the last day stays this many times as long as the others: the closing words stand over it
LEAST_DAYS = 4       # fewer, and it is not a film about time
SHORTEST = 0.5       # seconds a day is shown, at least: under this a face cannot tell one day from the next
SPEED = 60.0         # a camera's ordinary film is sped up this much at most, a short clip less; its own time-lapse runs as it is
SLOW = 0.5           # a clip shorter than its share runs this slowly at least; then its last picture stays
LITTLE = 0.3         # less good film in one piece than this many seconds: the day is not shown
MELT = 6             # frames before and after a photo changes in which the two melt; between them it stands still
STILLS = 3           # pictures of one day that melt into each other, at most
SAMPLES = 60         # small frames looked at of each day
TAGS = 3000          # more files without a date in their name than this: the file's time is taken, not the tag inside
WAIT = 5.0           # seconds the page waits for such tags at a time; what was read is kept, and it asks for the rest
READ = "daily-days.json"  # {camera: {file: [bytes, written, the date inside]}}
CHANGED = 0.10       # how far the first and the last picture differ (0 to 1) before the words may say that much changed
OPEN = ("start", "end")
_LINES = [("同じ場所を、\n{n}日間。", "One place, {n} days."), ("動かないカメラが\n見た{n}日間。", "{n} days, and the camera never moved.")]
_CHANGED = ("{n}日で、\nここまで変わる。", "{n} days did all of this.")


# ---------- which days ----------

def days_there(camera: dict, wait: float | None = None) -> tuple[dict[str, list[dict]], int]:
    """({day: its files, in the order they were filmed}, days in order; how many files still have to be opened for their
    date). One walk: a year of days is not a year of walks. wait: open files for so many seconds, then say how many are left
    (counted from the first one opened, so that every call gets further, however long the walk is)."""
    from studio.posting import audience_tz
    from studio.sources import _walk

    root, match = daily.folder_of(camera), (camera.get("match") or "*").lower()
    if not root.is_dir():
        raise FileNotFoundError(f"the camera's folder is not there: {root}")
    out: dict[str, list[dict]] = {}
    now, tags, later, end = time.time(), 0, 0, None
    zone, kept = str(audience_tz()), daily._read(READ, {}).get(camera["id"]) or {}
    known, read, new = kept.get("files") or {} if kept.get("zone") == zone else {}, {}, False  # another time zone: other days
    for path, kind, st, _ in _walk(root):
        if path.name.startswith(".") or not st.st_size or now - st.st_mtime < daily.RECORDING or not fnmatch.fnmatchcase(path.name.lower(), match):
            continue
        day, clock = daily.when_named(path.relative_to(root).as_posix())
        written, by, sure, ends = daily._wall(st.st_mtime), "name", True, False
        if day:
            sure = bool(clock) or written.date().isoformat() == day  # the hour, not only the day
            ends = sure and not clock
            at = datetime.fromisoformat(f"{day}T{clock}") if clock else written if written.date().isoformat() == day else datetime.fromisoformat(f"{day}T12:00")
        else:
            tags += 1
            key, was = path.relative_to(root).as_posix(), [st.st_size, int(st.st_mtime)]
            got = known.get(key)
            if not got or got[:2] != was:
                if tags <= TAGS and end is not None and time.monotonic() > end:
                    later += 1
                    continue
                if wait is not None and end is None:
                    end = time.monotonic() + wait
                at, new = daily._tagged(path, kind) if tags <= TAGS else None, True
                got = [*was, at.isoformat() if at else None]
            read[key] = got
            at, by, ends = (datetime.fromisoformat(got[2]), "tag", False) if got[2] else (written, "file", True)
        out.setdefault(at.date().isoformat(), []).append({"path": path, "kind": kind, "at": at, "by": by, "sure": sure, "ends": ends and kind == "video", "bytes": st.st_size})
    if new:
        there = {c["id"] for c in daily.cameras()}
        daily._write(READ, {**{k: v for k, v in daily._read(READ, {}).items() if k in there}, camera["id"]: {"zone": zone, "files": read}})
    for files in out.values():
        files.sort(key=lambda f: (f["at"], str(f["path"])))
    return dict(sorted(out.items())), later


def there(ident: str) -> dict:
    """The days a camera has, for the page: {id, days: [YYYY-MM-DD], least, later}. Today is not over: it is left out.
    later: files not opened for their date yet; ask again until it is 0."""
    camera = _camera(ident)
    today = daily._now().date().isoformat()
    days, later = days_there(camera, WAIT)
    return {"id": ident, "days": [d for d in days if d < today], "least": LEAST_DAYS, "later": later}


def _camera(ident: str) -> dict:
    camera = next((c for c in daily.cameras() if c["id"] == ident), None)
    if not camera:
        raise ValueError(f"no camera called {ident}")
    return camera


def checked(what: dict | None) -> dict:
    """What the person asked for, or a sentence saying what is wrong with it."""
    what = dict(what or {})
    if extra := set(what) - {"from", "to", "seconds", "line", "dates", "open"}:
        raise ValueError(f"not known: {', '.join(sorted(extra))}")
    out = {"from": None, "to": None, "seconds": 24.0, "line": {"ja": "", "en": ""}, "dates": what.get("dates", True), "open": what.get("open")}
    for k in ("from", "to"):
        if what.get(k):
            try:
                out[k] = date.fromisoformat(str(what[k])).isoformat()
            except ValueError:
                raise ValueError(f"{k}: a day such as 2026-12-01") from None
    if out["from"] and out["to"] and out["from"] > out["to"]:
        raise ValueError("from: a day before the last one")
    if what.get("seconds") is not None:
        out["seconds"] = round(daily._number(what["seconds"], *daily.seconds_range(), "seconds") * 2) / 2
    if what.get("line"):
        out["line"] = daily._own_line(what["line"])
    if not isinstance(out["dates"], bool):
        raise ValueError("dates: true or false")
    if out["open"] is not None and out["open"] not in OPEN:
        raise ValueError(f"open: one of {', '.join(OPEN)}")
    return out


def pick(days: list[str], seconds: float) -> list[str]:
    """The days shown: all, or as many as there is room for, spread evenly, the first and the last among them."""
    return daily._thin(days, int(seconds / SHORTEST))


# ---------- the moment of each day ----------

def hour(f: dict, more: float = 0.0) -> float:
    """The hour of the day, `more` seconds into a file; past 24 (or under 0) when it runs over midnight. A film known only by
    when it was written ends then (`ends`); a name or a tag says when it began."""
    if f.get("ends"):
        more -= f["long"]
    return f["at"].hour + f["at"].minute / 60 + (f["at"].second + more) / 3600


def apart_by(a: float, b: float) -> float:
    """Hours between two hours of the day, 0 to 12."""
    d = abs(a - b) % 24
    return min(d, 24 - d)


def usual(mats: list[dict]) -> float | None:
    """The hour the days are shown at: noon when most of them have it (one film from midnight to midnight does), else the
    middle one of the middle hours of each day. None when no file tells its hour."""
    days = []
    for m in mats:
        h = [x for f in m["files"] if f["sure"] for x in (hour(f), hour(f, f["long"] if m["kind"] == "films" else 0.0))]
        if h:
            days.append((min(h), max(h), float(np.median(h))))
    if sum(any(a <= 12 + 24 * k <= b for k in (-1, 0, 1)) for a, b, _ in days) * 2 > len(days):
        return 12.0
    return float(np.median([x for *_, x in days])) % 24 if days else None


def moment(seen: dict, good: np.ndarray, change: np.ndarray, light: np.ndarray, long: float, need: float, away=None) -> tuple[tuple[float, float], tuple[float, float]] | None:
    """(`need` of the day in one piece, the good stretch it is in): where most moves, in a good light, near the hour the other
    days are shown at (away(position): hours from it), else near the middle of what can be shown. A day with less than that
    gives its longest good stretch. None when even that is nothing."""
    at, spans = seen["at"], daily._spans(seen, good, long)
    most = max((b - a for a, b in spans), default=0.0)
    if most < LITTLE:
        return None
    lo, hi, need = spans[0][0], spans[-1][1], min(need, most)
    spans = [s for s in spans if s[1] - s[0] >= need - 1e-6]
    rank = daily.ranked(change)
    best = None
    for a, b in spans:
        for start in np.linspace(a, b - need, 1 + int(max(0, min(40, (b - a - need) / max(need / 2, 1e-6))))):
            inside = (at >= start) & (at <= start + need) & good
            if not inside.any():
                inside = np.abs(at - start - need / 2) == np.abs(at - start - need / 2).min()
            mid = start + need / 2
            off = abs((mid - lo) / max(1e-6, hi - lo) - 0.5) if away is None else min(1.0, away(mid) / 6)
            score = float(rank[inside].mean() + 0.5 * (1 - np.clip(np.abs(light[inside] - 0.45) / 0.45, 0, 1)).mean() - 1.6 * off)
            if best is None or score > best[0]:
                best = (score, float(start), (a, b))
    return (best[1], best[1] + need), best[2]


def _few(mat: dict, lim: dict, at: float | None) -> dict:
    """A day of a few photos: the readable one nearest the hour, or nearest the middle of them when no hour is known."""
    n = len(mat["files"])
    why = Nothing("unreadable", "no picture of this day could be read")
    timed = at is not None and all(f["sure"] for f in mat["files"])
    for i in sorted(range(n), key=lambda i: apart_by(hour(mat["files"][i]), at) if timed else abs(i - (n - 1) / 2)):
        im = daily._still(mat["files"][i]["path"])
        if im is None:
            continue
        small = daily._small(im, mat.get("trim"))
        level = float(small.mean()) / 255
        if lim["black"] <= level <= lim["white"]:
            return {"picture": small, "span": (float(i), float(i)), "room": None, "cx": None}
        why = Nothing("black" if level < lim["black"] else "white", "the pictures are too dark" if level < lim["black"] else "the pictures are too bright")
    raise why


def one_day(mat: dict, camera: dict, lim: dict, piece: float, at: float | None = None) -> dict:
    """{span, room, picture, cx} of one day; Nothing when it cannot be shown. at: the hour the days are shown at."""
    stills = mat["kind"] == "stills"
    if stills and len(mat["files"]) < 12:
        return _few(mat, lim, at)
    seen = daily.look(mat, {**lim, "samples": SAMPLES}, lambda _: None)
    j = daily.judge(seen, lim)
    if j["good"].sum() < 3:
        raise daily._why_none(j)
    need = float(STILLS - 1) if stills else piece * (1.0 if mat["own"] else SPEED)

    def away(x: float) -> float:
        f, more = daily._placed(mat, x)
        return apart_by(hour(f, 0.0 if stills or mat["own"] else more), at)
    # one short film a day may be the camera's own time-lapse, through the whole day: its hour says nothing about a place in it.
    # Two or three are clips, each from its own hour
    timed = at is not None and not (mat["own"] and len(mat["files"]) == 1) and all(f["sure"] for f in mat["files"])
    got = moment(seen, j["good"], j["change"], j["light"], mat["long"], need, away if timed else None)
    if not got:
        raise Nothing("little", "too little of this day can be shown")
    span, room = got
    k = int(np.abs(seen["at"] - sum(span) / 2).argmin())
    if stills:
        first = max(0, min(int(round(span[0])), len(mat["files"]) - STILLS))
        span = (float(first), float(first + STILLS - 1))
        if any(daily._still(mat["files"][first + i]["path"]) is None for i in range(STILLS)):  # a broken one among them: the one that was looked at
            span = (float(int(seen["at"][k])),) * 2
    return {"span": span, "room": room, "picture": seen["pictures"][k].copy(), "cx": daily.column(seen, j["good"], camera["crop"])}


def stretch(row: dict, share: float, speed: float) -> tuple[tuple[float, float], float]:
    """(what goes by while the day is on for `share` seconds, how fast), around the day's moment and inside its good stretch."""
    (a, b), mid = row["room"], sum(row["span"]) / 2
    want = min(share * speed, b - a)
    start = min(max(a, mid - want / 2), b - want)
    return (start, start + want), max(SLOW, want / share)


# ---------- the order, the words, the date ----------

def order(n: int, open_at: str) -> list[int]:
    """The days as they are shown. "end": the last one once at the start: what became of it, and then how."""
    return [*([n - 1] if open_at == "end" else []), *range(n)]


def together(rows: list[dict], turn: list[int], own: list[tuple[float, float]]) -> tuple[dict, list[tuple[float, float]]]:
    """The days' files as one long reel, and the stretches of it that are shown, in the order they are shown (own: each
    inside its own day)."""
    files, spans, at = [], [], 0.0
    for i, (a, b) in zip(turn, own):
        r = rows[i]
        files += r["mat"]["files"]
        spans.append((at + a, at + b))
        at += r["mat"]["long"]
    m = rows[0]["mat"]
    return {"kind": m["kind"], "own": m["own"], "files": files, "long": at, "trim": m.get("trim")}, spans


def differs(a: np.ndarray, b: np.ndarray) -> float:
    """How far two pictures of one place are apart, 0 to 1, by their colours in large areas: a tree in the wind is no change,
    and neither is a cloudy day after a bright one (the light of the whole picture is taken off)."""
    import cv2

    p, q = (cv2.resize(x, (8, 8), interpolation=cv2.INTER_AREA).astype(np.float32) / 255 for x in (a, b))
    return float(np.abs((p - p.mean()) - (q - q.mean())).mean())


def span_words(first: str, last: str) -> tuple[str, str]:
    """The days from first to last, for people: 12月10日〜30日 / 10–30 Dec 2026."""
    from studio.staging import MONTHS

    a, b = date.fromisoformat(first), date.fromisoformat(last)
    if a.year != b.year:
        return f"{a.year}年{a.month}月〜{b.year}年{b.month}月", f"{MONTHS[a.month - 1]} {a.year} – {MONTHS[b.month - 1]} {b.year}"
    if a.month != b.month:
        return f"{a.month}月{a.day}日〜{b.month}月{b.day}日", f"{a.day} {MONTHS[a.month - 1]} – {b.day} {MONTHS[b.month - 1]} {b.year}"
    return f"{a.month}月{a.day}日〜{b.day}日", f"{a.day}–{b.day} {MONTHS[b.month - 1]} {b.year}"


def line_for(what: dict, first: str, last: str, much: bool, japanese: bool, rng: random.Random) -> dict:
    """The person's own words, else a line that is true of every such film: it only counts the days. That it changed is said
    only when the pictures differ (CHANGED)."""
    if what["line"]["ja"]:
        return {**what["line"], "from": "camera"}
    n = (date.fromisoformat(last) - date.fromisoformat(first)).days + 1
    ja, en = rng.choice([*_LINES, *([_CHANGED] * 2 if much else [])])
    ja, en = ja.format(n=n), en.format(n=n)
    return {"ja": ja, "en": en, "from": "days"} if japanese else {"ja": en, "en": "", "from": "days"}


def shares(n: int, seconds: float) -> list[int]:
    """How many frames each day gets: the last one LAST times the others, and SPARE more, which the reel cuts off."""
    ends = [round((i + 1) * seconds * FPS / (n - 1 + LAST)) for i in range(n - 1)] + [round((seconds + SPARE) * FPS)]
    return [b - a for a, b in zip([0, *ends[:-1]], ends)]


def holds(frames: list[int], each: int) -> np.ndarray:
    """Which photo every frame shows, for photos: `each` of them a day, still in the middle and melting at the ends, so that
    the date changes half way from one day's photo to the next."""
    xs, ys, start, j = [], [], 0, 0
    for n in frames:
        for e in range(each):
            a, b = start + n * e / each, start + n * (e + 1) / each
            m = min(MELT, (b - a) / 3)
            xs += [a, a + m, b - m]
            ys += [j - 0.5, j, j]
            j += 1
        start += n
    return np.clip(np.interp(np.arange(start), [*xs, start], [*ys, j - 0.5]), 0, j - 1)


def frames_of(mat: dict, spans: list, speeds: list[float], frames: list[int], plan: dict, mark=None):
    """The film's frames for daily.film: every day exactly as many as its share, so the date and the picture change together.
    A day that cannot be read any more ends it: another day's picture must not stand under its date."""
    if mat["kind"] == "stills":
        each = int(spans[0][1] - spans[0][0]) + 1
        for k, im in enumerate(daily._of_stills(mat, {**plan, "spans": spans, "where": holds(frames, each)}, sum(frames))):
            yield mark(k, im) if mark else im
        return
    k = 0
    for span, speed, n in zip(spans, speeds, frames):
        had, last, due = 0, None, min(n, (span[1] - span[0]) / speed * FPS)
        run = daily._of_films(mat, {**plan, "spans": [span], "speed": speed}, n)
        try:
            for im in run:
                if im is None:
                    continue
                last = im
                yield mark(k + had, im) if mark else im
                had += 1
                if had == n:
                    break
        finally:
            run.close()
        if had < max(1, due / 2):
            raise RuntimeError(f"only {had} of {round(due)} frames of one day could be read, as if the drive did not answer in time (timed out)")
        for j in range(had, n):  # a clip shorter than its share: its last picture stays
            yield mark(k + j, last) if mark else last
        k += n


def stamp(days: list[str], starts: list[int], japanese: bool, stills: bool):
    """mark(frame, picture) for frames_of: the date of the day that is on, small, at the top left, inside the part no app covers."""
    from PIL import Image, ImageDraw

    from studio.stills import _font

    font = _font("ZenKakuGothicNew-Medium.ttf", 46)
    w, h = daily.SIZE
    x, y, bw, bh = 72, 196, 330, 76
    masks = {}
    for d in set(days):
        im = Image.new("L", (bw, bh), 0)
        ja, en = daily.date_words(d)
        ImageDraw.Draw(im).text((20, bh // 2), ja if japanese else en.rsplit(" ", 1)[0], font=font, fill=255, anchor="lm")
        used = min(bw, (im.getbbox() or (0, 0, bw, bh))[2] + 20) // 2 * 2
        masks[d] = (np.asarray(im, np.float32)[:, :used] / 255, used)

    def mark(k: int, im: np.ndarray) -> np.ndarray:
        i = max(0, int(np.searchsorted(starts, k, side="right")) - 1)
        a, used = masks[days[i]]
        im = np.array(im)
        if stills:
            part = im.reshape(h, w, 3)[y:y + bh, x:x + used]
            part[:] = np.clip(part * 0.42 * (1 - a[..., None]) + 245 * a[..., None], 0, 255).astype(np.uint8)
            return im
        full = im.reshape(h * 3 // 2, w)
        part = full[y:y + bh, x:x + used]
        part[:] = np.clip((16 + (part.astype(np.float32) - 16) * 0.42) * (1 - a) + 232 * a, 16, 235).astype(np.uint8)
        small = a[::2, ::2]  # the colour of the letters: none
        for base in (h * w, h * w * 5 // 4):
            plane = im.reshape(-1)[base:base + h * w // 4].reshape(h // 2, w // 2)[y // 2:(y + bh) // 2, x // 2:(x + used) // 2]
            plane[:] = (plane * (1 - small) + 128 * small).astype(np.uint8)
        return im
    return mark


# ---------- making it ----------

def make(ident: str, what: dict | None = None, say=print, rng: random.Random | None = None) -> dict:
    """{state: "made", slug, days, left} or {state: "nothing", code, why}. left: {day: why it is not in the film}."""
    from studio.lock import only

    camera, what = _camera(ident), checked(what)
    daily.DATA.mkdir(parents=True, exist_ok=True)
    with only(daily.DATA, "daily.lock", 0) as mine:
        if not mine:
            raise RuntimeError("another camera's day is being made: timed out waiting for it")
        try:
            return _made(camera, what, say, rng or random.Random())
        except Nothing as e:
            return {"state": "nothing", "camera": ident, "many": True, "code": e.code, "why": str(e)}


def _made(camera: dict, what: dict, say, rng: random.Random) -> dict:
    from studio.brand import end_card
    from studio.ingest import ingest
    from studio.library import scan

    lim = daily.limits()
    stop = time.monotonic() + lim["minutes"] * 60
    say("STAGE 1/4 finding the days")
    today = daily._now().date().isoformat()
    found = {d: f for d, f in days_there(camera)[0].items() if (what["from"] or "") <= d <= (what["to"] or "9999") and d < today}
    if len(found) < LEAST_DAYS:
        raise Nothing("few", f"the camera has {len(found)} day{'' if len(found) == 1 else 's'} there, and this film needs {LEAST_DAYS}")
    chosen = pick(list(found), what["seconds"])
    piece = what["seconds"] / len(chosen)

    say(f"STAGE 2/4 looking through {len(chosen)} days")
    rows, left, done = [], {}, 0

    def tried(work):
        try:
            return work()
        except Nothing as e:
            return e
        except (subprocess.TimeoutExpired, OSError) as e:  # one bad file or a slow moment: the other days go on
            return Nothing("unreadable", f"it could not be read ({type(e).__name__})")

    with ThreadPoolExecutor(max_workers=2) as pool:  # each day is read by several workers already
        mats = {}
        for d, got in zip(chosen, pool.map(lambda d: tried(lambda: daily.material(camera, d, lim, {"files": found[d], "recording": 0})), chosen)):
            mats[d] = got
            if time.monotonic() > stop:
                raise TimeoutError("timed out while the days were looked through")
        at = usual([m for m in mats.values() if not isinstance(m, Nothing)])  # how long a film runs is known only now

        def read(d: str):
            mat = mats[d]
            return d, mat if isinstance(mat, Nothing) else tried(lambda: {"day": d, "mat": mat, **one_day(mat, camera, lim, piece, at)})
        for d, got in pool.map(read, chosen):
            done += 1
            say(f"PROGRESS {done}/{len(chosen)} looking through the days")
            if time.monotonic() > stop:
                raise TimeoutError("timed out while the days were looked through")
            if isinstance(got, Nothing):
                left[d] = str(got)
            else:
                rows.append(got)
    kinds = Counter((r["mat"]["kind"], r["mat"]["own"]) for r in rows)
    if kinds:  # films and photos cannot be joined into one run: the kind most days have
        kind = kinds.most_common(1)[0][0]
        for r in rows:
            if (r["mat"]["kind"], r["mat"]["own"]) != kind:
                left[r["day"]] = "it was filmed another way than most days"
        rows = [r for r in rows if r["day"] not in left]
    if len(rows) < LEAST_DAYS:
        raise Nothing("few", f"{len(rows)} of {len(chosen)} days can be shown, and this film needs {LEAST_DAYS}" + (f" ({next(iter(left))}: {next(iter(left.values()))})" if left else ""))

    turn = order(len(rows), what["open"] or rng.choice(OPEN))
    stills, frames = kind[0] == "stills", shares(len(turn), what["seconds"])
    if stills:
        if any(r["span"][0] == r["span"][1] for r in rows):  # a day with one picture: one from each, or the days would not be equally long
            for r in rows:
                r["span"] = (float(round(sum(r["span"]) / 2)),) * 2
        own, speeds = [rows[i]["span"] for i in turn], []
        speed = (int(rows[0]["span"][1] - rows[0]["span"][0]) + 1) * len(turn) / what["seconds"]
    else:
        speed = 1.0 if kind[1] else SPEED
        own, speeds = (list(x) for x in zip(*(stretch(rows[i], n / FPS, speed) for i, n in zip(turn, frames))))
    starts = [sum(frames[:i]) for i in range(len(turn))]
    mat, spans = together(rows, turn, own)
    asked = [float(r["cx"]) for r in rows if r["cx"] is not None]
    fixed = camera["crop"] != "auto"
    cx = float(daily.CROPS.get(camera["crop"], camera["crop"])) / 100 if fixed else float(np.median(asked)) if asked else 0.5
    apart = differs(rows[0]["picture"], rows[-1]["picture"])
    japanese = daily._cjk(end_card()[0])
    first, last = rows[0]["day"], rows[-1]["day"]
    plan = {"spans": spans, "speed": speed, "seconds": what["seconds"], "cx": round(cx, 3), "kind": kind[0], "own": kind[1], "moves": 0.0, "light": round(apart, 3)}
    mark = stamp([rows[i]["day"] for i in turn], starts, japanese, stills) if what["dates"] else None
    plan["source"] = lambda: frames_of(mat, spans, speeds, frames, plan, mark)

    say(f"STAGE 3/4 making one film of {len(rows)} days")
    folder = daily.DATA / "imports" / "daily" / camera["id"]
    folder.mkdir(parents=True, exist_ok=True)
    base, n = f"{camera['id']}_{last.replace('-', '')}_days{len(rows)}", 1
    while (folder / f"{base}-{n}a.mp4").exists():
        n += 1
    shots = [(folder / f"{base}-{n}{k}.mp4", s) for k, s in zip("ab", daily.halves(what["seconds"]))]
    daily.film(mat, plan, shots, stop, say)
    try:
        say("STAGE 4/4 words and music")
        ingest(folder, do_hash=False, paths=[p for p, _ in shots])
        scan()
        ja, en = span_words(first, last)
        project = daily.reel(camera, last, plan, shots, rng, many={"line": line_for(what, first, last, apart >= CHANGED, japanese, rng), "date": (ja, en), "first": first, "days": [r["day"] for r in rows]})
    except Exception:
        daily._forget([p for p, _ in shots])
        raise
    return {"state": "made", "camera": camera["id"], "many": True, "slug": project["slug"], "day": last, "first": first, "days": len(rows), "of": len(found), "left": left}
