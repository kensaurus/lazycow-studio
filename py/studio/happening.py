"""
FILE: py/studio/happening.py
PURPOSE: A reel about one thing that happened (a pizza evening, a room being rebuilt, the first snow), told with that
         day's own pictures and its own words (24 Dec 2026: viewers called theme reels monotonous. A theme asks the whole
         library for the same nine ideas and draws its lines from one bank; most days filmed were never shown).
OVERVIEW: found() lists what was filmed day by day (or folder by folder where a file has no date), the days with the
          most never-shown pictures first. make() turns chosen files, in the order given, into a draft: each may carry a
          line that starts on it, a length and a camera move. Photos travel (GLIDES: a real crop path over the photo,
          studio.shot.glide_clip) and are cut short; a 360 photo gets a camera of its own (studio.sphere); a video plays
          the seconds nobody was shown (studio.novelty). Look, type, colours, word motion and music are drawn against
          the reels around it, as Make reels does. The words are the maker's: nothing here knows what happened.
DEPENDENCIES: studio.seen, studio.novelty, studio.assemble, studio.service.vary_look, studio.projects
USAGE: from studio.happening import found, make; GET /api/happenings, POST /api/happenings; MCP find_happenings, make_happening
"""
from __future__ import annotations

import random
import re
import time
from pathlib import Path

from studio.assemble import _src, can_use, capture_day, why_not, words_on_sounds
from studio.guard import assert_copy
from studio.sphere import MIDDLE, PLANETS

PREFIX = "ev-"    # the planner reads a name's first word as the reel's theme; an event is a topic of its own (server/helper.mjs)
GLIDES = ("in", "out", "left", "right", "up", "down")  # over a flat photo, towards or away from what it shows
TURNS = tuple(dict.fromkeys([*(m for m, _ in MIDDLE), *sorted(PLANETS)]))  # the camera inside a 360 photo or video
PHOTO_SEC = 1.5   # a photo's longest time: past that a glide reads as a slideshow
VIDEO_SEC = (1.5, 3.0)
TURN_SEC = 2.5
LEAST, MOST = 4, 24
TWIN = 0.985      # two photos this alike are one picture saved twice (two frames of one burst read about 0.97)
SHOWN_ENOUGH = 3.0  # seconds of a video nobody was shown, so it still counts as new


def _where(row: dict) -> str:
    """What puts files together: the day (this place's time), else the folder they lie in."""
    return capture_day(row.get("captured")) or Path(row.get("path") or "").parent.name or "?"


def _clock(at: str | None) -> str:
    """One clock for photos (the camera's) and videos (UTC), so a day reads in the order it happened."""
    from studio.staging import _local

    t = _local(at)
    return t.strftime("%Y-%m-%dT%H:%M:%S") if t else ""


def _is360(row: dict) -> bool:
    from studio import sphere

    return bool(row.get("is360")) or sphere.is_equirect(row.get("width"), row.get("height"), row.get("path"))


def _unseen(duration: float, shown: list[tuple[float, float]]) -> float:
    """The seconds of a video outside every stretch a reel shows (stretches may overlap)."""
    free, at = 0.0, 0.0
    for a, b in sorted(shown):
        free += max(0.0, min(a, duration) - at)
        at = max(at, min(b, duration))
    return max(0.0, free + duration - at)


def _news(lib=None):
    """What nobody was shown: (rows by clip key, keys of pictures that are new, unseen seconds of each video)."""
    from studio import novelty, seen

    lib, projects, posts = seen._read(lib=lib)
    out = {k for rows in seen._shown_on(posts).values() for _, slug in rows if slug in projects
           for k, _ in seen.footage(projects[slug], lib.by_id)}
    near = seen.alike(sorted(out), lib.embs, among=list(lib.embs))
    shown = out | {k for s in out for k in near.get(s, [])}
    led = novelty.ledger()
    left = {}
    for k, r in lib.row.items():
        if r.get("kind") == "video":
            left[k] = _unseen(r.get("duration") or 0, led.shown(k, counted=False))
    return lib, {k for k in lib.row if k not in shown}, left


def found(limit: int = 30, each: int = 40, people: bool = False, where: str | None = None, lib=None) -> dict:
    """What was filmed, by day, with the most never-shown pictures first. where: one day or folder, with all its files."""
    from studio import seen

    lib, new, left = _news(lib)
    here = seen.there([r["path"] for r in lib.row.values()])
    groups: dict[str, list[dict]] = {}
    for k, r in lib.row.items():
        if r["path"] in here and can_use(r, people):
            groups.setdefault(_where(r), []).append({
                "id": r["id"], "kind": r["kind"], "at": r.get("captured"), "shows": list(r.get("top") or [])[:4],
                "new": k in new or left.get(k, 0) >= SHOWN_ENOUGH, "thumb": (r.get("thumbs") or [None])[0],
                **({"seconds": round(r.get("duration") or 0, 1), "unseen": round(left.get(k, 0), 1)} if r["kind"] == "video" else {}),
                **({"is360": True} if _is360(r) else {}),
                # its folder says it is from here, not the file itself: a stop on the way there looks the same (29 Dec 2026)
                **({"placeFrom": "folder"} if str(r.get("place") or "").startswith("ranch (") and "no home place" not in r["place"] else {})})
    out = []
    for name, items in groups.items():
        if where and name != where:
            continue
        items.sort(key=lambda x: (_clock(x["at"]), x["id"]))
        tags: dict[str, int] = {}
        for x in items:
            for t in x["shows"]:
                tags[t] = tags.get(t, 0) + 1
        out.append({"where": name, "files": len(items), "new": sum(x["new"] for x in items),
                    "videos": sum(x["kind"] == "video" for x in items), "shows": sorted(tags, key=lambda t: -tags[t])[:6],
                    "items": items if where else sorted(items, key=lambda x: not x["new"])[:each]})
    out.sort(key=lambda g: (-g["new"], g["where"]))
    return {"happenings": out[:limit], "days": len(out)}


def glide_path(name: str, focus: tuple[float, float]) -> dict:
    """The crop a photo's camera travels, start to end, round what the photo shows (focus, 0..1 in the photo):
    [right, down, zoom], right and down counted in frames away from the focus, zoom 1 the widest crop of the frame's
    shape. A sideways move ends on the focus, so the camera never leaves what the photo is about."""
    far, near = [0.0, 0.0, 1.0], [0.0, 0.0, 1.42]
    ends = {"in": (far, near), "out": (near, far), "left": ([0.42, 0.0, 1.15], [0.0, 0.0, 1.22]), "right": ([-0.42, 0.0, 1.15], [0.0, 0.0, 1.22]),
            "up": ([0.0, 0.3, 1.2], [0.0, -0.04, 1.26]), "down": ([0.0, -0.3, 1.2], [0.0, 0.04, 1.26])}[name]
    return {"focus": [round(v, 3) for v in focus], "from": ends[0], "to": ends[1]}


def _text(v, what: str, need: bool = False) -> dict | None:
    """{"ja", "en"} from what was sent, checked against the project's own rules for words."""
    v = v if isinstance(v, dict) else {}
    ja, en = (re.sub(r"[^\S\n]+", " ", str(v.get(k) or "")).strip() for k in ("ja", "en"))
    if not ja and not en:
        if need:
            raise ValueError(f"{what}: the words, as {{\"ja\", \"en\"}} (one of them is enough)")
        return None
    for t in (ja, en):
        if len(t) > 90:
            raise ValueError(f"{what}: 90 characters at most, so it can be read while the picture is up")
        assert_copy(t)
    return {"ja": ja or en, "en": en if ja else ""}


def _same_words(slug: str, hook: dict) -> str | None:
    """The reel that already opens on this headline."""
    from studio.projects import all_projects
    from studio.seen import said, same_words

    mine = said({"beats": [{"kind": "hook", **hook}]})[0]
    for p in all_projects():
        hooks = [b for b in p.get("beats") or [] if isinstance(b, dict) and b.get("kind") == "hook"]
        if p.get("slug") != slug and any(same_words(x, mine) for x in said({"beats": hooks[:1]})):
            return p["slug"]
    return None


def _season(chosen: list) -> str:
    """"summer" when most of the reel was filmed outdoors in summer, else "mixed": green says nothing to studio.seen, and a
    summer afternoon would be booked for January. Snow and autumn leaves it sees by itself."""
    all_, out = sum(s["sec"] for s, _ in chosen), sum(s["sec"] for s, r in chosen if r.get("season") == "summer" and "interior" not in (r.get("top") or []))
    return "summer" if out > all_ / 2 else "mixed"


def _twins(rows: list[dict]) -> tuple[int, int] | None:
    """The places of two photos that are one picture saved twice (a website copy and the original)."""
    import numpy as np

    from studio.db import connect

    ids = [r["id"] for r in rows if r["kind"] == "photo"]
    with connect() as con:
        embs = {i: np.frombuffer(b, dtype=np.float32) for i, b in con.execute(
            f"SELECT asset_id, emb FROM library WHERE emb IS NOT NULL AND asset_id IN ({','.join('?' * len(ids))})", ids)}
    embs = {i: e / (np.linalg.norm(e) or 1) for i, e in embs.items()}
    at = [(n, embs[r["id"]]) for n, r in enumerate(rows) if r["id"] in embs]
    return next(((a, b) for k, (a, x) in enumerate(at) for b, y in at[k + 1:] if float(x @ y) >= TWIN), None)


def _spot(v) -> bool:
    """[across, down], 0..1 in the picture."""
    return isinstance(v, (list, tuple)) and len(v) == 2 and all(isinstance(x, (int, float)) and 0 <= x <= 1 for x in v)


def _clip(n: int, c: dict, row: dict, rng: random.Random, before: str | None, led) -> dict:
    """One file as a shot: its length on the half-second grid, and how its picture moves."""
    name = f"clip {n + 1}"
    photo, turns = row["kind"] == "photo", _is360(row)
    sec = c.get("sec")
    if sec is not None and not (isinstance(sec, (int, float)) and 0.5 <= sec <= 4):
        raise ValueError(f"{name}: sec is 0.5 to 4 seconds")
    longest = 4.0 if turns else PHOTO_SEC if photo else min(4.0, (row.get("duration") or 0) - 0.3)
    sec = float(sec) if sec is not None else TURN_SEC if turns else rng.choice((1.0, PHOTO_SEC)) if photo else rng.choice((2.0, 2.5, VIDEO_SEC[1]))
    shot = {"src": _src(row["path"]), "sec": max(0.5, int(min(sec, longest) * 2) / 2), "role": f"chosen: {row.get('file') or row['id']}"}
    move = c.get("move")
    allowed = TURNS if turns else GLIDES if photo else ()
    if move is not None and move not in allowed:
        raise ValueError(f"{name}: move is one of {', '.join(allowed)}" if allowed else f"{name}: a video moves by itself; leave move out")
    if turns or photo:
        move = move or rng.choice([m for m in allowed if m != before])
        if turns:
            shot["move"] = [move, 1 if n % 2 == 0 else -1]
            if _spot(c.get("focus")):  # what the camera ends on, across the whole turn (0.5: straight ahead)
                shot["move"] += [None, None, round(float(c["focus"][0]), 3)]
        else:
            from studio.shot import flat_photo
            from studio.stills import focal_point

            focus = c.get("focus")
            if not _spot(focus):
                focus = focal_point(flat_photo(Path(row["path"])))
            shot["glide"] = {"name": move, **glide_path(move, (float(focus[0]), float(focus[1])))}
    elif c.get("start") is not None:
        start = float(c["start"])
        if not 0 <= start <= (row.get("duration") or 0) - shot["sec"]:
            raise ValueError(f"{name}: start is inside the video ({row.get('duration') or 0:.0f} s)")
        shot["start"] = round(start, 2)
    if c.get("quiet") is True and not photo:
        shot["quiet"] = True
    return shot


def make(req: dict, rng_seed: int | None = None) -> dict:
    """A draft from the files somebody chose. {slug?, title, clips: [{id, sec?, start?, quiet?, move?, focus?, line?: {ja, en}}],
    caption?, tags?, look?, style?, sound?, mood?}. quiet leaves a video's own sound out (somebody talks in it).
    Returns the saved project."""
    from studio import seen
    from studio.novelty import ledger
    from studio.projects import DIR, load, save
    from studio.reels import _seconds_twice, check_reel, off_site
    from studio.service import vary_look
    from studio.sound import draw_track, library
    from studio.staging import LOOKS

    seed = int(time.time() * 1000) % 2_147_483_647 if rng_seed is None else rng_seed
    rng = random.Random(seed)
    title = _text(req.get("title"), "title", need=True)
    clips = [c for c in req.get("clips") or [] if isinstance(c, dict)]
    if not LEAST <= len(clips) <= MOST:
        raise ValueError(f"clips: {LEAST} to {MOST} files, in the order they are shown")
    slug = str(req.get("slug") or f"{time.strftime('%m%d')}-{seed % 1000:03d}")
    slug = slug if slug.startswith(PREFIX) else PREFIX + slug
    if not re.fullmatch(r"[a-z0-9][a-z0-9-]{0,59}", slug) or ((DIR / f"{slug}.json").exists() and not (req.get("replace") is True and only_planned(slug))):
        raise ValueError("slug: lowercase letters, digits and dashes, and not one a reel has already (replace: true plans a reel of this kind again that was never rendered)")
    if twin := _same_words(slug, title):
        raise ValueError(f"title: {twin} already opens on these words. Say what happened this time.")
    rows = {r["id"]: r for r in seen._items()}
    chosen, before, led = [], None, ledger(skip=slug)
    lines: list[tuple[int, dict]] = []
    for n, c in enumerate(clips):
        row = rows.get(c.get("id")) if type(c.get("id")) is int else None
        why = "is not a file in this project's library" if not row else why_not(row, bool(req.get("people")), picked=True) or ("was filmed somewhere else" if off_site(Path(row["path"])) else "")
        if why:
            raise ValueError(f"clip {n + 1}: {c.get('id')} {why}")
        if not seen.there([row["path"]]):
            raise ValueError(f"clip {n + 1}: {row.get('file')} is not where it was (moved, deleted, or its drive is off)")
        shot = _clip(n, c, row, rng, before, led)
        before = (shot.get("move") or [None])[0] or (shot.get("glide") or {}).get("name")
        chosen.append((shot, row))
        if _seconds_twice([s for s, _ in chosen]):
            raise ValueError(f"clip {n + 1}: {row.get('file')} is in this reel already; the same video may come again at other seconds, with a start on each")
        if line := _text(c.get("line"), f"clip {n + 1}: line"):
            lines.append((n, line))
    if twin := _twins([r for _, r in chosen]):
        raise ValueError(f"clip {twin[1] + 1}: {chosen[twin[1]][1].get('file')} is the same picture as clip {twin[0] + 1}")
    held = [{"cand": r, "sec": s["sec"], "n": n} for n, (s, r) in enumerate(chosen)]
    if chosen[-1][1]["kind"] == "video" or _is360(chosen[-1][1]):  # the end card needs a picture that stays a while
        held[-1]["sec"] = max(held[-1]["sec"], min(3.0, _room(*chosen[-1])))
    _lengthen(held, chosen)
    for (s, _), h in zip(chosen, held):
        s["sec"] = h["sec"]
    beats = _timed(title, lines, [s["sec"] for s, _ in chosen])
    tags = [t for t in req.get("tags") or [] if isinstance(t, str) and re.fullmatch(r"#\S{1,40}", t)][:8]
    said = [x for _, x in lines]
    caption = _text_long(req.get("caption"), title, said)
    project = {"slug": slug, "title_ja": title["ja"].replace("\n", ""), "season": _season(chosen), "shots": [s for s, _ in chosen], "beats": beats,
               "bed": None, "tags": tags or _tags(), "yt_title": title["ja"].replace("\n", "") + (f"｜{beats[-1]['ja']}" if beats[-1]["ja"] else ""),
               "bpm": None, "made_by": "one thing that happened (vet in the editor)", "seed": seed, "variety": 0.0, "made_at": time.strftime("%Y-%m-%dT%H:%M:%S"),
               "theme": None, "recipe": None, "kicker": None, "loop": False, "happening": True, "pushes": "few", "ambience": True, "words": {"fresh": True, "from": "maker"},
               "posts": {**caption, "zh": ""}}
    # letters opens on black: here the first frame is the first picture of what happened.
    vary_look(project, "", rng, night=all(r.get("tod") == "night" for _, r in chosen), skip=("letters",))
    if req.get("look", "auto") != "auto":
        if req["look"] not in (None, "plain", *LOOKS):
            raise ValueError("look: one of plain, " + ", ".join(LOOKS))
        project["look"] = None if req["look"] in (None, "plain") else req["look"]
    if req.get("style"):
        if req["style"] not in ("column", "centre", "lower", "split"):
            raise ValueError("style: column, centre, lower or split")
        project["style"] = req["style"]
    days = {capture_day(r.get("captured")) for _, r in chosen}
    if len(days) == 1 and None not in days:
        project["captureDay"] = days.pop()
    if req.get("mood") in ("calm", "steady", "lively"):
        project["mood"] = req["mood"]
    sound = req.get("sound") if req.get("sound") in ("music", "ambient", "under") else "music"
    if sound == "ambient":
        project.update(music="off", sfx=False)
    elif any(t["kind"] == "music" and t.get("license") in ("CC0", "PDM") for t in library()):
        track = draw_track(project, sum(s["sec"] for s in project["shots"]))
        project["music"] = {"id": track["id"], "start": None}
        if sound == "under":
            from studio.premise import UNDER_VOLUME

            project["music"]["volume"] = UNDER_VOLUME
        else:
            project["beats"] = words_on_sounds(project["beats"], project["shots"], track)
    project["sound"] = sound
    if wrong := check_reel(project):
        raise ValueError("; ".join(wrong))
    save(project)
    return load(slug)


def only_planned(slug: str) -> bool:
    """A reel of this kind that nobody has watched or said anything about: never rendered, no review of it."""
    from studio import ai

    return slug.startswith(PREFIX) and not ai.master(slug).exists() and ai.review_status(slug) in (None, "", "draft")


def _room(shot: dict, row: dict) -> float:
    """How long this file can stay, on the half-second grid: a video ends, and earlier when it starts later."""
    if row["kind"] == "photo":
        return 9.0
    return int(((row.get("duration") or 0) - (shot.get("start") or 0) - 0.3) * 2) / 2


def _lengthen(held: list[dict], chosen: list) -> None:
    """A reel under 8 s gets its missing half seconds on what moves by itself first, then on the photos."""
    order = sorted(range(len(held)), key=lambda i: "glide" in chosen[i][0])
    while sum(h["sec"] for h in held) < 8:
        grown = False
        for i in order:
            s, r = chosen[i]
            most = PHOTO_SEC if "glide" in s else min(4.0, _room(s, r))
            if held[i]["sec"] + 0.5 <= most:
                held[i]["sec"] += 0.5
                grown = True
            if sum(h["sec"] for h in held) >= 8:
                return
        if not grown:
            raise ValueError("clips: these files hold less than 8 seconds together; choose more")


def _timed(title: dict, lines: list[tuple[int, dict]], secs: list[float]) -> list[dict]:
    """The headline from the first frame, each line from the cut of its own picture, the project's name on the last one."""
    from studio.brand import end_card

    starts = [sum(secs[:i]) for i in range(len(secs))]
    total, end_at = sum(secs), max(starts[-1] + 0.1, sum(secs) - 3.0)
    marks = [(starts[n], x) for n, x in lines if 0 < n and starts[n] < end_at - 0.9]
    if len(marks) < len(lines):
        raise ValueError("line: the first picture carries the title and the last one the project's name; put lines on the ones between")
    bounds = [0.0, *(t for t, _ in marks), end_at]
    if short := next((i for i in range(len(bounds) - 1) if bounds[i + 1] - bounds[i] < 1.4), None):
        raise ValueError(f"line {short}: it would be up for {bounds[short + 1] - bounds[short]:.1f} s; give it pictures for 1.4 s or more")
    beats = [{"kind": "hook", **title, "startSec": 0.0, "endSec": round(bounds[1] - 0.2, 2)}]
    beats += [{"kind": "line", **x, "startSec": round(t + 0.1, 2), "endSec": round(bounds[i + 2] - 0.2, 2)} for i, (t, x) in enumerate(marks)]
    ja, en = end_card()
    return [*beats, {"kind": "end", "ja": ja, "en": en, "startSec": round(end_at, 2), "endSec": round(total, 2)}]


def _text_long(v, title: dict, said: list[dict]) -> dict:
    """The caption: what was sent, else the title and the lines."""
    v = v if isinstance(v, dict) else {}
    out = {}
    for k in ("ja", "en"):
        own = [x[k].replace("\n", "" if k == "ja" else " ") for x in (title, *said) if x.get(k)]
        text = str(v.get(k) or "").strip()[:1500] or (("" if k == "ja" else " ").join([own[0] + "\n", *own[1:]]) if own else "")
        out[k] = assert_copy(text) if text else ""
    out["x"] = out["ja"][:130]
    return out


def _tags() -> list[str]:
    """The tags this project's last reels carry most."""
    from collections import Counter

    from studio.projects import all_projects

    return [t for t, _ in Counter(t for p in all_projects() for t in p.get("tags") or []).most_common(4)]
