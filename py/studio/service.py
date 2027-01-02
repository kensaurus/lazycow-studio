"""
FILE: py/studio/service.py
PURPOSE: A long-lived helper for the editor, so CLIP loads once and searches are instant.
OVERVIEW: Reads one JSON request per line on stdin, writes one JSON reply per line.
          Commands: library, asset, ids, themes, assemble, save_project, project,
          overview (dashboard), review, audio_list, audio_fetch, autopilot, connections
          (list / connect / disconnect / start + finish a one-click sign-in / setup).
DEPENDENCIES: studio.library, studio.assemble, studio.projects, studio.reels
USAGE: started by server/review.mjs as `python -m studio service`
NOTES: Local only (stdin/stdout of a child process). Each request carries `_rid` (echoed in
       the reply) so a command's own `id` (an asset id) is never overwritten. Errors come
       back as {"error": ..., with file:line}.
"""
from __future__ import annotations

import json
import os
import re
import sqlite3
import subprocess
import sys
import threading
import time
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

from studio.picks import drew, settle


def _asset(asset_id: int) -> dict:
    from studio.db import connect
    from studio.library import VOCAB, _migrate, usage
    from studio.media import taken

    with connect() as con:
        _migrate(con)
        row = con.execute("SELECT * FROM assets WHERE id = ?", (asset_id,)).fetchone()
        if row is None:
            raise KeyError(f"no asset {asset_id}")
        a = dict(row)
        lib = con.execute("SELECT * FROM library WHERE asset_id = ?", (asset_id,)).fetchone()
    lib = dict(lib) if lib else {}
    tags = json.loads(lib.get("tags") or "[]") if lib else []
    return {
        "id": a["id"], "path": a["path"], "file": Path(a["path"]).name, "kind": a["kind"],
        "duration": a["duration"], "width": a["width"], "height": a["height"], "fps": a["fps"], "codec": a["codec"],
        "device": a["device"], "captured": taken(a["captured_at"], a["kind"]), "lat": a["lat"], "lon": a["lon"], "near": a["near_ranch"],
        "mb": round((a["size"] or 0) / 1e6, 1),
        "tags": [{"tag": t, "ja": VOCAB[t][1] if t in VOCAB else t, "score": round(s, 3)} for t, s in tags] if isinstance(tags, list) else [],
        "faces": lib.get("faces"), "sharp": lib.get("sharp"), "expo": lib.get("expo"), "orientation": lib.get("orientation"),
        "event": lib.get("event"), "season": lib.get("season"), "tod": lib.get("tod"),
        "thumbs": json.loads(lib.get("thumbs") or "[]"),
        "usedIn": usage().get(Path(a["path"]).name.lower(), []),
    }


def _subdirs(folder: Path, changed: float | None = None) -> int:
    """How many folders `folder` holds (one per network a reel was packaged for), 0 when it does not exist.
    One directory listing: os.scandir knows each entry's type from the listing itself, where Path.is_dir() stats
    every entry again - about 0.5 ms each on a Google Drive folder, 2,500 of them on every page load."""
    import os
    import time

    # Kept per folder for SUBDIRS_TTL seconds: on Google Drive a listing, and even a stat, costs about 8 ms, and 333 of
    # them were 2.7-2.9 s of the overview's 4.5 s (29 Nov 2026). A reel packaged just now shows its networks a minute later.
    # changed: when the reel was last rendered. A reel is packaged when it is rendered: one that has been still for a while
    # keeps its count longer (28 Dec 2026: 460 listings on Google Drive every 90 s were 2 s of the page that came next).
    now = time.monotonic()
    hit = _SUBDIRS.get(str(folder))
    if hit and now - hit[0] < (SUBDIRS_TTL if changed is None or time.time() - changed < 1800 else SUBDIRS_TTL_STILL):
        return hit[1]
    try:
        with os.scandir(folder) as it:
            n = sum(1 for e in it if e.is_dir())
    except OSError:
        n = 0
    _SUBDIRS[str(folder)] = (now, n)
    return n


SUBDIRS_TTL = 90.0
SUBDIRS_TTL_STILL = 900.0


_SUBDIRS: dict[str, tuple[float, int]] = {}


def _explainer_rows(explainer) -> list[dict]:
    """The script library with what the editor's list sorts and filters by: when each file last changed, how many facts
    it cites, and its topic (the script's own "topic", else the topic most of its cited facts have)."""
    from studio import mushi_link

    rows = explainer.scripts()
    try:
        from studio import facts as fx

        reg = fx.registry()
    except Exception:  # noqa: BLE001 - no registry: the list still shows, without topics
        reg = {}
    for row in rows:
        f = explainer.SCRIPTS / str(row.get("file") or "")
        try:
            row["updated"] = f.stat().st_mtime
            data = json.loads(f.read_text(encoding="utf-8-sig"))
        except (OSError, ValueError):
            continue
        if not isinstance(data, dict):
            continue
        if state := mushi_link.explainer_state(data, str(row.get("slug") or "")):
            row["mushi"] = state
        cited = [x for x in (data.get("facts") or []) if isinstance(x, str)]
        for sc in data.get("scenes") or []:
            if isinstance(sc, dict):
                cited += [x for x in (sc.get("facts") or []) if isinstance(x, str) and x not in cited]
        row["facts"] = len(cited)
        topics = [reg[x].get("topic") for x in cited if isinstance(reg.get(x), dict) and reg[x].get("topic")]
        topic = data.get("topic") if isinstance(data.get("topic"), str) else max(set(topics), key=topics.count) if topics else None
        if topic:
            row["topic"] = topic
    return rows


_KEPT: dict[str, tuple[int, int, dict]] = {}


def _files(folder: Path) -> dict[str, os.stat_result]:
    """The files of one folder with their times and sizes, in one listing: asking for each of four was four trips."""
    try:
        with os.scandir(folder) as it:
            return {e.name: e.stat() for e in it if not e.is_dir()}
    except OSError:
        return {}


_NOTHING: dict = {}  # the same empty record each time, so "nothing yet" is also the same as last time
_SAME: dict[tuple[str, str], tuple[float, tuple, object]] = {}


def _same(what: str, slug: str, of: tuple, work, seconds: float = 600.0):
    """work() for one reel, kept while everything it is worked out from (`of`) is the same as last time. Records from
    kept_projects() and the library are the same object until their file changes, so they are compared by identity."""
    hit = _SAME.get((what, slug))
    now = time.monotonic()
    if hit and now - hit[0] < seconds and len(hit[1]) == len(of) and all(a is b or (not isinstance(a, dict) and a == b) for a, b in zip(hit[1], of)):
        return hit[2]
    value = work()
    _SAME[(what, slug)] = (now, of, value)
    return value


def _read_kept(path: Path, st: os.stat_result | None = None) -> tuple[float | None, dict]:
    """(when it changed, its JSON), or (None, {}) when it is not there. Read again only when the file's time or size
    changed: the overview reads two files a reel, 900 of them, every time a page opens. Never change what it returns.
    st: what a listing of its folder already said."""
    try:
        st = st or path.stat()
    except OSError:
        _KEPT.pop(str(path), None)
        return None, {}
    hit = _KEPT.get(str(path))
    if not hit or hit[:2] != (st.st_mtime_ns, st.st_size):
        try:
            said = json.loads(path.read_text(encoding="utf-8"))
        except ValueError:
            said = {}
        hit = _KEPT[str(path)] = (st.st_mtime_ns, st.st_size, said if isinstance(said, dict) else {})
    return st.st_mtime, hit[2]


def pictures_pending(reel: dict, manifest: dict) -> bool:
    """The plan shows other files than the render does. An explainer has no shots, and an old render may list none."""
    def names(shots: list[dict], key: str) -> list[str]:
        return [re.split(r"[\\/]", str(s.get(key) or ""))[-1].lower() for s in shots]
    plan, made = reel.get("shots"), manifest.get("shots")
    return bool(plan and made and names(plan, "src") != names(made, "path"))


def _overview() -> dict:
    """Every reel the studio knows, newest first, with where it stands in the review flow."""
    from studio.config import DATA
    from studio.reels import DRAFTS, all_reels
    try:  # the house reels; none without the ranch overlay
        from studio.reel_specs import REELS
    except ModuleNotFoundError:
        REELS = []
    from studio.review_actions import list_drafts

    house = {r["slug"] for r in REELS}
    status = {r["slug"][len("story-"):]: r for r in list_drafts() if r["slug"].startswith("story-")}
    rows = _library_rows()
    from collections import Counter

    from studio.asking import mark
    from studio.levels import _record, fixed_at
    from studio.versions import with_versions, used_at
    from studio.wording import signature

    reels_all, versioned = all_reels(look=True), with_versions()
    sigs = Counter(signature(r.get("beats") or []) for r in reels_all)
    hooks = Counter(next((b["ja"].replace("\n", "") for b in r.get("beats") or [] if b.get("kind") == "hook"), "") for r in reels_all)
    out = []
    from studio import novelty, seen

    tags, by_id = {k: set(r.get("top") or ()) for k, r in rows.items()}, {r["id"]: r.get("path") or "" for r in rows.values() if r.get("id") is not None}
    led = novelty.ledger()  # one ledger for every card's freshness (how new it is next to the reels seen around it)
    sound_fixes = _record()
    # Only which reels are approved or out matters to a shot's "also in ..." note: the same set, the same notes.
    out_now = frozenset(s for s, r in status.items() if r.get("status") in OUT_STATUS)

    def card(reel: dict) -> dict:
        slug = reel["slug"]
        try:
            fresh = _same("fresh", slug, (reel, led), lambda: novelty.freshness(reel, led))
        except Exception:  # an odd old project never stops the overview
            fresh = None
        folder = DATA / "renders" / f"story-{slug}"
        manifest = folder / "manifest.json"
        files = listed.get(slug) or {}
        _, audio = _read_kept(folder / "audio.json", files["audio.json"]) if "audio.json" in files else (None, _NOTHING)
        row = status.get(slug) or {}
        rendered_at, man = _read_kept(manifest, files["manifest.json"]) if "manifest.json" in files else (None, _NOTHING)
        rendered = rendered_at is not None
        stats = man.get("stats", {})
        faces_used = {str(s.get("file") or "").lower(): s.get("faces") or 0 for s in man.get("shots") or [] if isinstance(s, dict)}
        return {
            "slug": slug,
            "title": reel.get("title_ja", ""),
            "theme": reel.get("theme") or slug.split("-")[0],
            "house": slug in house,
            "seconds": round(sum(float(s.get("sec") or 0) for s in (reel.get("explainer") or {}).get("scenes") or []) if reel.get("kind") == "explainer"
                             else sum(float(s.get("sec") or 0) for s in reel.get("shots") or []), 1),
            "clips": len((reel.get("explainer") or {}).get("scenes") or []) if reel.get("kind") == "explainer" else len(reel.get("shots") or []),
            # The video type the console's filter reads (server/ui/js/22-console.js vxType): explainer, site walk, long cut, reel.
            "type": video_type(reel),
            "fresh": fresh and fresh["score"], "freshParts": fresh and fresh["parts"], "family": fresh and fresh["family"],
            "rendered": rendered,
            "updated": rendered_at,
            "hook": str(folder / "hook.jpg") if "hook.jpg" in files else None,
            "end": str(folder / "end.jpg") if "end.jpg" in files else None,
            "status": row.get("status") or ("rendered" if rendered else "draft"),
            "notes": row.get("notes") or "",
            "faces": stats.get("faces", 0) or 0,
            "consent": bool(row.get("consent")),
            "lufs": stats.get("lufs"),
            "music": (audio.get("music") or {}).get("title"),
            "sfx": len(audio.get("sfx") or []),
            "channels": _subdirs(DRAFTS / slug, rendered_at),
            "madeBy": reel.get("made_by", "house reel" if slug in house else ""),
            "style": reel.get("style", "column"),
            "look": reel.get("look"),
            "variant": reel.get("variant"),  # the cut: None (short loop), b-explainer, site-walk; Review labels it
            "checks": _same("checks", slug, (reel, rows, man, out_now), lambda: shot_checks(reel, rows, faces_used, status)),
            "bpm": reel.get("bpm"),
            "season": reel.get("season") if reel.get("season") in ("spring", "summer", "autumn", "winter") else None,  # when it may be posted; None: what its pictures show
            "seasonSeen": seen.season(reel, seen.footage(reel, by_id, man or None), tags),  # the season the daily plan holds it to
            "blurFaces": bool(reel.get("blurFaces")),
            # Words: other reels with exactly these words, other reels with this headline, and new words not rendered yet.
            "sameWords": sigs[signature(reel.get("beats") or [])] - 1,
            "sameHook": hooks[next((b["ja"].replace("\n", "") for b in reel.get("beats") or [] if b.get("kind") == "hook"), "")] - 1,
            "wordsPending": bool(rendered and man.get("beats") and (signature(man["beats"]) != signature(reel.get("beats") or []) or man.get("series") != mark(reel))),
            "ask": (reel.get("ask") or {}).get("ja"), "answer": (reel.get("answer") or {}).get("ja"),  # studio.asking: the question it ends on, the one it answers
            # Other pictures in the plan than in the render (a swapped shot that is not rendered yet): not ready to approve.
            "picturesPending": rendered and pictures_pending(reel, man),
            # When this reel last got new words: a booking made before then holds the old words on its network.
            "wordsAt": (reel.get("words") or {}).get("redrawn"),
            # When its sound was last moved onto the level by a noticeable amount (studio.levels): the same rule.
            "soundAt": fixed_at(slug, sound_fixes),
            # When a person made another version the reel (studio.versions): bookings made before hold the earlier one.
            "versionAt": used_at(slug) if slug in versioned else None,
            # When an explainer's script last changed between renders (studio.explainer.script_changed_at): the same rule.
            "scriptAt": (man.get("explainer") or {}).get("changedAt"),
            "hookText": next((b["ja"].replace("\n", " ") for b in reel.get("beats") or [] if b.get("kind") == "hook"), ""),
            # Every other line on its screen, so a video is found by a word anywhere in it (the wall's search, list_reels).
            "words": " ".join(str(b.get("ja") or "").replace("\n", "") for b in reel.get("beats") or [] if b.get("kind") != "hook").strip()[:600],
            # Who made it and why it looks this way (Track A writes made: {by, at, steer}); Review and the editor show it.
            "made": _made_view(reel.get("made") or man.get("made"), reel),
        }

    # The networks' folders of all reels side by side: on a Google Drive folder one listing waits about 10 ms, and one
    # after the other they were 6 s of the first page after a start.
    slugs = [str(r.get("slug")) for r in reels_all]
    with ThreadPoolExecutor(16) as many:
        listed = dict(zip(slugs, many.map(lambda s: _files(DATA / "renders" / f"story-{s}"), slugs)))
        list(many.map(lambda s: _subdirs(DRAFTS / s, listed[s]["manifest.json"].st_mtime if "manifest.json" in listed[s] else None), slugs))
    for reel in reels_all:
        try:
            out.append(card(reel))
        except Exception as err:  # noqa: BLE001 - one damaged reel or record is left out and named, the page still opens
            print(f"the reel {reel.get('slug')} could not be read: {type(err).__name__}: {err}", file=sys.stderr, flush=True)
    out.sort(key=lambda r: (r["house"], -(r["updated"] or 0)))
    return {"reels": out, "library": _library_counts(), "filmNext": _film_next()}


def video_type(reel: dict) -> str:
    """One word for what kind of video a reel record is: "explainer" (studio.explainer), "walk" (a site walk),
    "long" (the long cut for LinkedIn and Facebook) or "reel" (the short loop)."""
    if reel.get("kind") == "explainer":
        return "explainer"
    return {"site-walk": "walk", "one-take": "walk", "b-explainer": "long"}.get(reel.get("variant") or "", "reel")


def _made_view(made, reel: dict | None = None) -> dict | None:
    """The overview's short form of a reel's made data: who made it, and the steer's mode and why (EN and JA); with the
    reel, also how it was cut (studio.arcs: mood, arc and the shots' treatments) for Review."""
    reel = reel or {}
    cut = ({"mood": reel["mood"], "arc": reel.get("arc"),
            "treat": [s["treat"] for s in reel.get("shots") or [] if isinstance(s, dict) and s.get("treat")],
            "shots": len(reel.get("shots") or []),
            "moments": sum(1 for s in reel.get("shots") or [] if isinstance(s, dict) and s.get("moment"))}
           if isinstance(reel.get("mood"), str) else None)
    if not isinstance(made, dict):
        return {"cut": cut} if cut else None
    steer = made.get("steer") if isinstance(made.get("steer"), dict) else {}
    out = {"by": made.get("by"), "at": made.get("at"), "mode": steer.get("mode"), "why": steer.get("why"), "whyJa": steer.get("whyJa")}
    kind = made.get("premise") if isinstance(made.get("premise"), dict) else None
    if kind:  # what kind of reel it was drawn as (studio.premise), and any part its footage could not carry
        video = (made.get("kind") or {}).get("name") if isinstance(made.get("kind"), dict) else None  # studio.kinds: an advert, a vlog ...
        out["kind"] = {"words": kind.get("words"), "wordsJa": kind.get("wordsJa"), **({"video": video} if video else {}),
                       "fellBack": [str(f).split(":", 1)[0] for f in kind.get("fellBack") or []], "fellBackWhy": kind.get("fellBack") or []}
    left = (reel.get("words") or {}).get("leftOut") if isinstance(reel.get("words"), dict) else None
    if left:  # line places left empty: no approved line suited the shots under them (studio.wording.draw)
        out["leftOut"] = left
    return {**out, "cut": cut} if cut else out


_COUNTS: dict = {"at": 0.0, "mark": None, "data": {}, "rows": {}, "ours": []}


def _library_mark() -> tuple:
    """How many clips the library has, the newest one, and the reels that use them: a cheap look that says whether the
    rows below are still right."""
    from studio import novelty
    from studio.db import connect

    try:
        with connect() as con:
            return (*con.execute("SELECT COUNT(*), MAX(asset_id) FROM library").fetchone(), *novelty._stamp())
    except sqlite3.Error:
        return ()


def _library_rows() -> dict:
    """file name (lower) -> library row; read again as soon as clips were added or a reel changed (_library_mark), and
    every five minutes for what the mark does not see (new tags on old clips)."""
    import time

    old = time.time() - _COUNTS["at"]
    mark = _library_mark() if 0.5 < old <= 300 else _COUNTS["mark"]
    if old > 300 or mark != _COUNTS["mark"]:
        _COUNTS["mark"] = _library_mark()
        from studio.library import items

        rows = items("", {}, limit=100000)
        ranch = [r for r in rows if r["place"].startswith("ranch")]
        _COUNTS["rows"] = {r["file"].lower(): r for r in rows}
        _COUNTS["ours"] = ranch
        _COUNTS["data"] = {
            "ranch": len(ranch),
            "videos": sum(r["kind"] == "video" for r in ranch),
            "unused": sum(not r["usedIn"] for r in ranch),
            "newest": max((r["captured"] or "" for r in ranch), default=""),
            # The newest catalog ids (ids only grow): the page counts "N new since your last visit" from these.
            "recentIds": sorted((r["id"] for r in ranch if r.get("id") is not None), reverse=True)[:300],
        }
        _COUNTS["at"] = time.time()
    return _COUNTS["rows"]


_FILM = {"at": 0.0, "data": [], "asked": False, "child": 0.0}


def _themes_changed() -> None:
    """A theme saved or deleted: what to film next and the footage health (both per theme, kept ten minutes) are worked
    out again on the next ask, so the theme badges and the runway show the new theme at once, not ten minutes later."""
    _FILM.update(at=0.0, asked=True, child=0.0)  # worked out now: not the kept answer, nor one begun before the change
    _FOOTAGE.pop("data", None)
    _FOOTAGE["themes"] = _FOOTAGE.get("themes", 0) + 1  # a count begun before this change is not kept


def _film_file() -> Path:
    from studio.config import DATA

    return DATA / "film-next.json"


def _film_kept() -> list | None:
    """The last answer on disk, when it was for the same themes."""
    from studio.assemble import THEMES

    try:
        kept = json.loads(_film_file().read_text(encoding="utf-8"))
        return kept["data"] if kept["themes"] == sorted(THEMES) and isinstance(kept["data"], list) else None
    except (OSError, ValueError, KeyError, TypeError):
        return None


def film_refresh() -> list:
    """Work out what to film next (one picture search per theme) and keep the answer on disk."""
    from studio.assemble import THEMES, film_next

    data = film_next()
    try:
        tmp = _film_file().with_suffix(f".{os.getpid()}.tmp")
        tmp.write_text(json.dumps({"themes": sorted(THEMES), "data": data}, ensure_ascii=False), encoding="utf-8")
        tmp.replace(_film_file())
    except OSError:
        pass  # a full or read-only disk: the answer still shows, only the next start is slower
    return data


def _film_next() -> list:
    """What to film next, kept ten minutes. Its searches load the picture models, about 20 s in a fresh helper, and the
    reel list carries it: every page was blank for half a minute after a restart (37 s on 15 Dec 2026). So a fresh helper
    answers with what the last one kept, and a process of its own works out the new answer."""
    import time

    now = time.time()
    if now - _FILM["at"] <= 600:
        return _FILM["data"]
    if not _FILM["asked"]:
        _FILM["asked"] = True
        kept = _film_kept()
        if kept is not None:
            try:
                subprocess.Popen([sys.executable, "-c", "from studio.service import film_refresh; film_refresh()"],
                                 stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
                                 creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0))
                _FILM.update(data=kept, at=now - 600 + 90, child=now)  # looked at again in 90 s
                return kept
            except OSError:
                pass
    if _FILM["child"]:
        begun, _FILM["child"] = _FILM["child"], 0.0
        try:
            fresh = _film_kept() if _film_file().stat().st_mtime >= begun else None
        except OSError:
            fresh = None
        if fresh is not None:
            _FILM.update(data=fresh, at=now)
            return fresh
    _FILM.update(data=film_refresh(), at=now)
    return _FILM["data"]


def _library_counts() -> dict:
    _library_rows()
    return _COUNTS["data"]


_FIT: dict = {}


def _theme_fit(keys: list[str] | None, faces: bool) -> dict:
    """How many different clips each theme's next reel would find (studio.assemble.theme_fit, BL-145), kept while the
    library, the reels and the themes stay the same (and at most two minutes)."""
    import time

    from studio.assemble import MIN_SHOTS, THEMES, theme_fit

    want = sorted(k for k in (keys if keys is not None else list(THEMES)) if k in THEMES)
    sig = json.dumps([want, faces, _library_counts(), _reels_stamp(), {k: THEMES[k].get("slots") for k in want}], default=str)
    if _FIT.get("sig") != sig or time.time() - _FIT.get("at", 0) > 120:
        data = theme_fit(want, faces)  # kept from when it is worked out: a slow one was too old to use again when it was done
        _FIT.update(sig=sig, at=time.time(), data=data)
    return {"fit": _FIT["data"], "need": MIN_SHOTS}


WEAK_MATCH = 0.20  # the bottom ~5% of picks (1,579 shots, Nov 2026); editor.html roleText uses the same line
OUT_STATUS = {"approved", "posted", "scheduled", "planned", "queued", "published"}  # reels the audience sees, or will


def shot_checks(reel: dict, rows: dict | None = None, rendered_faces: dict | None = None, status: dict | None = None) -> list[dict]:
    """Per shot, what a reviewer may want to know. Signals, not verdicts.
    look=True only for what is worth a look before approving: a likely filler shot, or a
    clip that matches its line poorly. The rest are notes the editor shows on the shot:
    a face in the used moment (the card has its own consent line for that), someone
    possibly in frame, and a clip already in 2+ other reels that are approved or out
    (drafts and rejected reels do not count: nobody sees them).
    rendered_faces: file -> faces found in the moment actually used (from the render
    manifest), which the library's keyframes can miss. status: slug -> review row."""
    import re

    rows = rows if rows is not None else _library_rows()
    rendered_faces = rendered_faces or {}
    status = status or {}
    # A line that says what its shots do not show ("no buildings" over the lodge): a look on each of those shots.
    from studio.wording import picture_fits

    facts = []
    for s in reel["shots"]:
        r = rows.get(Path(s["src"]).name.lower())
        facts.append({"season": r.get("season"), "tod": r.get("tod"), "tags": set(r["top"]) if isinstance(r.get("top"), list) else None} if r else None)
    starts, t = [], 0.0
    for s in reel["shots"]:
        starts.append((t, t + float(s.get("sec") or 0)))
        t += float(s.get("sec") or 0)
    misfit: dict[int, str] = {}
    for b in reel.get("beats") or []:
        if b.get("kind") not in ("hook", "line") or "startSec" not in b:
            continue
        under = [i for i, (a, z) in enumerate(starts) if a < b["endSec"] and z > b["startSec"]]
        if under and not picture_fits(b.get("ja", ""), [facts[i] for i in under]):
            for i in under:
                misfit.setdefault(i, b["ja"].replace("\n", "")[:16])
    out = []
    for i, s in enumerate(reel["shots"]):
        name = Path(s["src"]).name
        r = rows.get(name.lower())
        flags, look = [], False
        if rendered_faces.get(name.lower()):
            flags.append("a face in the used moment (consent)")
        if r:
            if ((r.get("faces") or 0) > 0 or r.get("person", 0) > 0.3) and not flags:
                flags.append("someone may be in frame")
            if r.get("junk", 0) > 0.25 and not r.get("kept"):
                flags.append("may be a filler shot")
                look = True
            seen = [x for x in r.get("usedIn") or [] if x != reel.get("slug") and (status.get(x) or {}).get("status") in OUT_STATUS]
            if len(seen) >= 2:
                flags.append(f"also in {len(seen)} reels that are approved or out")
        m = re.search(r"match ([0-9.]+)", s.get("role", ""))
        if m and float(m.group(1)) < WEAK_MATCH:
            flags.append("weak match to its line")
            look = True
        if i in misfit:
            flags.append(f"the words over it (「{misfit[i]}」) say something this picture does not show")
            look = True
        if flags:
            out.append({"i": i, "file": Path(s["src"]).name, "flags": flags, "look": look})
    return out


TEXT_STYLES = ("column", "centre", "lower", "split")  # shared/story-layout.mjs STYLES


def vary_look(project: dict, theme_style: str, rng, theme_look: str | None = None, night: bool = False, learned: bool = False, skip: tuple = (),
              turn: dict | None = None) -> dict:
    """A different look for each new version of a theme: another text layout than the theme's own,
    a type pairing, colours, word motion and grade (studio.typekits),
    the effects (whooshes, riser, hit) on three times in four, and a picture look (shared/looks.json):
    a theme with its own look keeps it half the time, else any look or the plain house picture
    (firelight, `ember`, only for night and fire themes).
    Clips and words already differ by seed.
    learned (opt-in): the layout and look are drawn from what has worked (studio.learn.steer_draw) once
    enough posts are measured; until then, and on its explore turns, the random choice above stands.
    turn: what studio.learn explore_turn settled before the reel was made ({}: it follows what worked); left out, the
    look's own draw decides. A headline or length it tried leaves the look as drawn."""
    from studio.staging import LOOKS

    layouts = [s for s in TEXT_STYLES if s != theme_style]
    project["style"] = rng.choice(layouts)
    drew(project, "style", project["style"], 1 / len(layouts))
    project["sfx"] = rng.random() < 0.75
    # mirror folds people in two: chosen by hand, for landscapes. print (the photo dump) sets each shot as a print on a
    # background, a border, and Instagram shows reels "with borders" less often (Help Center, read 7 Dec 2026): by hand only.
    looks = [k for k in LOOKS if (night or k != "ember") and k not in ("mirror", "print", *skip)]
    # Any look or the plain picture, the ones seen least around now more often (studio.novelty: 0.6 x ln(1 + exposure),
    # one Gumbel draw at tau 0.35): a uniform choice let a look run three reels in a row.
    from studio import novelty

    led = novelty.ledger()
    # capped at 1.0, so even the most worn look keeps about e^-2.9 = 1/18 of a fresh one's chance: every look stays reachable
    options = [(-min(1.0, led.penalty("look", lv or "plain")), lv) for lv in [None, *looks]]
    own = bool(theme_look) and rng.random() < 0.5
    project["look"] = theme_look if own else options[novelty.gumbel_pick(options, rng, 0.35, k=len(options))][1]
    chance = {lv: novelty.draw_share(options, i, 0.35, k=len(options)) * (0.5 if theme_look else 1.0) for i, (_, lv) in enumerate(options)}
    drew(project, "look", project["look"], chance.get(project["look"], 0.0) + (0.5 if theme_look and project["look"] == theme_look else 0.0))
    # Type pairing, colours, word motion and grade (shared/type-kits.json): drawn per reel, avoiding the last few reels'
    # (owner, 2026-11-12: "make the reels more creative and randomized for styles"); the editor can change each.
    from studio.typekits import pick, recent

    kit_p: dict = {}
    project.update(pick(rng, recent(), kit_p))
    for k, p in kit_p.items():
        drew(project, k, project[k], p)
    if night:
        project["grade"] = "house"  # the house look keeps a night's dark; a tint would lift it
    if learned:
        from studio.learn import steer_draw, tried

        # Steered by YouTube's own numbers: the only network with enough views per post to learn from (29 Nov review:
        # the pooled model's effects came from one Facebook post).
        d = tried(project, turn) or steer_draw(theme_style, rng, night=night, looks=looks, network="youtube",
                                               explore=None if turn is None else bool(turn))
        if d["mode"] == "learned" or "look" in d.get("picks", {}):  # not this draw's choice any more: how it was chosen is in made.steer
            project["odds"].pop("style" if d["mode"] == "learned" and d.get("changes") == "style" and d["style"] else "look", None)
        if d["mode"] == "learned":  # one change: the layout or the look (learn.steer_draw "changes"); the other stays as drawn
            if d.get("changes") == "style" and d["style"]:
                project["style"] = d["style"]
            else:
                project["look"] = d["look"]
        elif d["mode"] == "explore" and "look" in d["picks"]:
            project["look"] = d["look"]
        steer = {k: d[k] for k in ("mode", "why", "whyJa", "picks") if k in d}
    else:
        steer = {"mode": "random", "why": "Picked at random: Use what worked was off for this run.",
                 "whyJa": "ランダム：この回は「効いたものを使う」がオフでした。"}
    # Why it looks like this (Track A, 24 Nov): kept on the reel as made.steer; _autopilot adds who made it and when.
    project["made"] = {**(project.get("made") or {}), "steer": steer}
    return project


# Make reels' cuts (POST /api/autopilot cut, the MCP make_reels tool) and the variant each makes (shared/spec.json).
CUTS = {"short": None, "long": "b-explainer", "walk": "site-walk", "take": "one-take"}


def drop_draft(slug: str) -> None:
    """Remove the project file a first attempt saved when making the reel again then failed: it was never rendered."""
    from studio import projects

    (projects.DIR / f"{slug}.json").unlink(missing_ok=True)


def _autopilot(themes: list[str], since: str | None, faces: bool, cut: str | None = "short", vary: bool = False, learned: bool = False,
               by: str = "person", preset: dict | None = None, shape: dict | None = None, kind: dict | None = None, asks: bool = False,
               video: str | None = None) -> list[dict]:
    """Propose one reel per theme from the newest footage. Rendering is queued by the server.
    cut "long" makes the 40-60 s explainer for LinkedIn and Facebook instead of the short loop; cut "walk" the 25-40 s
    site walk (few long, calm shots, like a camera time-lapse: assemble.walk_theme);
    vary gives each reel a different text layout and effects (vary_look).
    by: "auto" when the studio made it by itself from new footage (review.mjs autoDrafts), else "person". Every reel
    keeps made: {by, at, steer: {mode, why, whyJa, picks}} (the Review page says why it looks the way it does).
    preset: a choice from Learn › What to try next ("Make a reel like this": look, style, recipe, mode); what it names
    replaces the drawn choice, and the reel's why says so.
    30 Nov 2026: a run by "auto" never uses a clip over the cap (assemble strict_cap); a theme whose footage is worn out
    is skipped and returned as {"theme", "skipped": why} (no slug), so review.mjs autoDrafts can record why.
    shape (7 Dec 2026, studio.arcs): {"mood", "arc", "treatments"} asked for every short reel of the run; a mood or arc
    left out is drawn, treatments False keeps every shot plain.
    kind (7 Dec 2026, studio.premise): {"format", "sound", "text"}, each "auto" (drawn against what was seen around
    now), a value, or left out (the plain one); cut "auto" draws the cut too. Each reel keeps made.premise: what was
    drawn, in words, and any part its footage could not carry (set back to the plain one).
    asks (28 Dec 2026, studio.asking): each reel answers the question that waits and ends on a new one, where its footage
    allows it; off unless the run says so.
    video (29 Dec 2026, studio.kinds): the kind of video, such as vlog; "none" for no kind; left out, the project's own
    kinds take turns. It fills the parts the run left on "auto", and the mood, arc and treatments it did not name."""
    import random
    from datetime import date, datetime, timedelta

    from studio import novelty
    from studio.assemble import THEMES, WALK_LOOKS, WornFootage, assemble
    from studio.projects import load, save
    from studio.staging import RECIPES

    open_cut = cut is None  # nobody named one: the kind of video decides, and without a kind it is the short loop
    cut = cut if cut in CUTS or cut == "auto" else "short"
    from studio import kinds as vk
    from studio import premise as pm
    since = since or (date.today() - timedelta(days=60)).isoformat()
    made = []
    if not THEMES:
        raise ValueError("This project has no themes yet. Add one in Make › New video › New theme (a headline, a few lines "
                         "and what to film), or POST /api/themes, then make reels.")
    from studio import genres

    from studio.projects import all_projects

    asked_cut = cut
    for key in themes or list(THEMES):
        if key not in THEMES:
            continue
        video_now = None if video == "none" else video or vk.turn(vk.of_project(), all_projects())  # this batch's reels count too
        shape_now = vk.shape(video_now, shape)
        cut = genres.cut_for(key, "auto" if open_cut and video_now else asked_cut)  # a genre preset's theme (BL-195): one take is made as one take
        base = f"{key}-{date.today().strftime('%m%d')}" + {"long": "-long", "walk": "-walk", "take": "-take"}.get(cut, "")  # "auto": no suffix
        slug, n = base, 2
        while load(slug):
            slug, n = f"{base}-{n}", n + 1
        # A preset's recipe, else the theme's genre recipe (BL-195 presets use BL-183's myth and quiz), picks and times the reel.
        asked_recipe = (preset or {}).get("recipe") or genres.defaults(key).get("recipe")
        own_recipe = asked_recipe if asked_recipe in RECIPES else THEMES[key].get("recipe") if THEMES[key].get("recipe") in RECIPES else None
        kind_asked = {**{k: (kind or {}).get(k) or ("auto" if video_now else None) for k in ("format", "sound", "text")}, "cut": cut}  # a named cut stands, and the other parts are drawn to suit it

        says = genres.words_for(key)
        if says == "theme":  # somebody's own lines: every one of them is shown, and no format is drawn that has words of its own
            kind_asked.update({k: plain if kind_asked[k] in (None, "auto") else kind_asked[k] for k, plain in (("format", "none"), ("text", "captions"))})

        # Does this reel try something (studio.learn explore_turn)? Settled once, before its clips and words are picked.
        turn = None
        if vary and learned and not preset:
            from studio.learn import TRY_SECONDS, explore_turn
            from studio.wording import hook_patterns

            turn = explore_turn(random.Random(), hook_patterns(key), TRY_SECONDS if cut in ("short", "auto") else (), network="youtube")

        def draw_kind() -> dict:
            return pm.draw(random.Random(), pm.recent(all_projects(), skip=slug), kind_asked, own_recipe, vk.lean(video_now))

        def made_with(p: dict) -> dict:
            recipe = asked_recipe if asked_recipe in RECIPES else (p["format"] if p["format"] in RECIPES and not own_recipe else None)
            return assemble(THEMES[key], slug, allow_faces=faces, since=since, variant=CUTS[p["cut"]],
                            recipe=recipe,  # a preset's recipe (or the drawn format) picks and times the reel too
                            strict_cap=by == "auto", mood=shape_now.get("mood"), arc=shape_now.get("arc"),
                            treatments=shape_now.get("treatments", True) is not False, turn=turn, words=says,
                            sound=p["sound"] if p["sound"] != "music" else None, text=p["text"] if p["text"] != "captions" else None)

        def build() -> dict:
            fell, tried = [], {}
            failed: set[str] = set()  # drawn formats this footage could not carry
            worked: set[str] = set()  # cuts it had enough clips for

            def another(p: dict) -> dict:
                failed.add(p["format"])
                return pm.next_format(p, failed, random.Random(), pm.recent(all_projects(), skip=slug))

            def attempt(p: dict) -> tuple[dict, dict]:
                """The reel made with p, or with what is left once a drawn cut or format has too few clips (WornFootage
                too). A cut or format somebody named is not given up here: its error is the answer."""
                while True:
                    try:
                        project = made_with(p)
                        worked.add(p["cut"])
                        return project, p
                    except RuntimeError as err:
                        swap = kind_asked["format"] == "auto" and not own_recipe and p["format"] != "none"
                        if cut == "auto" and p["cut"] in ("walk", "take", "long") and not (swap and p["cut"] in worked):
                            fell.append(f"cut: {err}")  # not enough long clips for a walk or one take: the short loop instead
                            tried["cut"] = p["cut"]
                            p = pm.fits({**p, "cut": "short"}, own_recipe)
                        elif swap:  # a field report wants longer videos of one day: too few of them is no reason to make no reel
                            fell.append(f"format: {err}")
                            p = another(p)
                        else:
                            raise

            project, p = attempt(draw_kind())
            # What this footage could not carry goes back to the plain part, and the reel is made again, with other clips:
            # so it is checked again too. A theme's own recipe has no plain part to go back to.
            # A drawn format that failed is replaced by another one before the reel goes without.
            while bad := [b for b in pm.check(project, p) if not (own_recipe and b.startswith("format:"))]:
                fell += bad
                tried.update({line.split(":", 1)[0]: p[line.split(":", 1)[0]] for line in bad if line.split(":", 1)[0] in pm.PARTS})
                lost = p["format"] if any(b.startswith("format:") for b in bad) else None
                p = {**pm.fallback(p, [b for b in bad if not b.startswith("format:")]), "format": p["format"]}
                if lost:
                    p = another(p) if kind_asked["format"] == "auto" else pm.fits({**p, "format": "none"})
                if own_recipe:
                    p["format"] = own_recipe
                project, p = attempt(p)
            if failed:
                tried["format"] = sorted(failed)
            # The cut and format are the ones the reel was made with; its sound and text are read from what it became.
            fixed = {"cut": p["cut"], "format": p["format"] if p["format"] in pm.FORMATS or p["format"] in RECIPES else "none"}
            cut_now = fixed["cut"] if fixed["cut"] in CUTS else "short"
            project.update({"theme": key, "music": project.get("music") or "auto", "sfx": cut_now == "short" and project.get("music") != "off", "made_by": project["made_by"].replace("assembler", "autopilot")})
            if vary:
                night = bool({"night", "fire"} & set(THEMES[key].get("boost", {}).get("tags", [])))
                vary_look(project, THEMES[key].get("style", "column"), random.Random(project["seed"]), THEMES[key].get("look"), night, learned, turn=turn)
                if cut_now != "short" or project.get("music") == "off":
                    project["sfx"] = False  # a long cut, a walk, one take, or a theme that plays its clips' own sound
            genres.apply_make(project, key)  # the genre's music off, look, recipe and kicker (after Vary: the genre is the point)
            if preset:
                asked = _apply_preset(project, preset)
                if asked:
                    project["made"] = {"steer": asked}
            if cut_now in ("walk", "take") and project.get("look") not in WALK_LOOKS:
                project["look"] = None  # Vary the look and presets draw punch, glitch or freeze too: a site walk stays calm
            if project.get("look") == "split":  # a split pair plays as filmed (studio.arcs): Vary or a preset chose it late
                from studio.arcs import strip

                strip(project)
            used = {**pm.of(project), **fixed}  # read last: a genre can switch the music off above
            project["premiseWhy"] = {**{k: used[k] for k in pm.PARTS}, "words": pm.words(used), "wordsJa": pm.words(used, ja=True), "drawn": p.get("drawn", []),
                                     **({"fellBack": fell} if fell else {}), **({"tried": tried} if tried else {}),
                                     # 14 Dec 2026: the cut leaned to long takes because the channel's other uploads beat the studio's
                                     **({"leaned": p["leaned"]} if p.get("leaned") else {})}
            for k, d in p.get("odds", {}).items():
                drew(project, k, d["v"], d["p"])
            return settle(project)  # a preset, a genre or a long cut decided some of them after the draw

        # BL-186 sameness gate (novelty.same_as_recent): a reel too like the reels booked around now is drawn again
        # with a new seed, up to SAME_TRIES times; the least alike draw is kept and its numbers go on made.sameness.
        best, skipped = None, None
        for _ in range(novelty.SAME_TRIES):
            try:
                project = build()
            except WornFootage as err:  # only by "auto": a slot only clips over the cap could fill
                skipped = str(err)
                break
            except Exception:
                drop_draft(slug)
                raise
            same = {**novelty.same_as_recent(project), "tries": (best[1]["tries"] + 1) if best else 1}
            # One that passes the gate beats one that does not (a third of the same kind in a row fails it whatever its numbers).
            if best is None or (same["too"], same["max"] + same["mean"]) < (best[1]["too"], best[1]["max"] + best[1]["mean"]):
                best = (project, same)
            else:
                best = (best[0], {**best[1], "tries": same["tries"]})
            if not same["too"]:
                break
        if best is None:  # the first draw already needed a capped clip: no reel for this theme this time
            drop_draft(slug)
            made.append({"theme": key, "cut": cut, "skipped": skipped})
            continue
        project, same = best
        if cut == "auto" and project.get("variant") == CUTS["long"]:
            # Drawn, not asked for: the name was taken before the draw. Posting tells the long cut (LinkedIn, Facebook) from
            # a Short by "-long" in its name (autoplan.mjs isLong), so without it this one was booked as a Short.
            drop_draft(slug)
            base, n = f"{base}-long", 2
            slug = base
            while load(slug):
                slug, n = f"{base}-{n}", n + 1
            project["slug"] = slug
        steer = (project.get("made") or {}).get("steer") or {"mode": "theme", "why": "The theme's own look: Vary the look was off.",
                                                              "whyJa": "テーマ本来の見た目（「見た目を変える」がオフ）。"}
        why_kind = project.pop("premiseWhy", None)
        project["made"] = {"by": "auto" if by == "auto" else "person", "at": datetime.now().astimezone().isoformat(timespec="seconds"), "steer": steer,
                           "sameness": same, **({"premise": why_kind} if why_kind else {}),
                           **({"kind": {"id": video_now, "name": vk.KINDS[video_now]["name"]}} if video_now else {})}
        save(project)
        if all(p["slug"] == slug for p in all_projects()):
            from studio.storyboard import first_reel

            project = first_reel(slug) or project
        novelty.forget()  # the next theme's reel is judged against this one too
        if steer.get("mode") in ("learned", "explore", "results"):
            from studio.learn import note_lesson

            note_lesson("reel", slug, mode=steer.get("mode"), why=steer.get("why"), whyJa=steer.get("whyJa"), by=project["made"]["by"],
                              picks=steer.get("picks") or {})
        kind_made = {k: (why_kind or {}).get(k) or pm.of(project)[k] for k in pm.PARTS}
        asked = {}
        if asks:
            from studio.asking import for_run

            asked = {"question": for_run(slug)}
        made.append({**asked, "slug": slug, "theme": key, "cut": kind_made["cut"], "clips": len(project["shots"]), "style": project.get("style"), "sfx": project.get("sfx"),
                     "steer": steer.get("mode"), "premise": pm.key(kind_made), **({"kind": video_now} if video_now else {})})
    return made


def _kind_of(req: dict) -> dict:
    """POST /api/autopilot format, sound, text (studio.premise): "auto", one of its values, or left out (the plain one).
    An unknown name is refused, not ignored."""
    from studio import premise as pm

    out = {}
    for part in ("format", "sound", "text"):
        v = req.get(part)
        if v in (None, ""):
            continue
        if v != "auto" and v not in pm.PARTS[part]:
            raise ValueError(f"unknown {part} {v!r}: auto, or one of {', '.join(pm.PARTS[part])}")
        out[part] = v
    return out


def _diversity(cmd: str, req: dict) -> object:
    """BL-186. theme_plan: the next n themes to make, by Gumbel-top-k over how recently each was seen (the autopilot's
    daily drafts; was a fixed rotation). plan_inputs: each named reel's freshness and clip names, for Plan posts' order
    and spacing. diverse: k reels picked by MMR (fresh first, then unlike each other), from the named ones or every
    reel of a status (GET /api/reels/diverse, the MCP pick_diverse_reels tool)."""
    import random

    from studio import novelty
    from studio.projects import all_projects

    led = novelty.ledger()
    if cmd == "theme_plan":
        themes = [str(t) for t in req.get("themes") or [] if t]
        return novelty.plan_themes(themes, int(req.get("n") or len(themes)), random.Random(req.get("seed")), led)
    projects = {p["slug"]: p for p in all_projects() if p.get("slug")}
    slugs = [str(s).removeprefix("story-") for s in req.get("slugs") or []]
    if cmd == "plan_inputs":
        from studio.asking import must_follow

        after = must_follow()  # a reel that answers a question goes out after the reel that asks it
        return {s: {"fresh": novelty.freshness(projects[s], led)["score"], "clips": novelty.uses(projects[s])["clip"], **({"after": after[s]} if s in after else {})}
                for s in slugs if s in projects}
    if not slugs and req.get("status"):
        from studio.review_actions import list_drafts

        want = str(req["status"])
        slugs = [r["slug"].removeprefix("story-") for r in list_drafts() if r.get("status") == want]
    pool = [projects[s] for s in (slugs or list(projects)) if s in projects]
    k = max(1, min(int(req.get("k") or 10), 200))
    return {"picked": novelty.pick_diverse(pool, k, float(req.get("lam") or 0.7), led), "from": len(pool), "k": k}


def _video_of(req: dict) -> str | None:
    """POST /api/autopilot kind: a kind of video (studio.kinds), "none", or left out (the project's own take turns)."""
    from studio.kinds import KINDS

    v = req.get("kind")
    if v in (None, "", "auto"):
        return None
    if v != "none" and v not in KINDS:
        raise ValueError(f"unknown kind {v!r}: none, or one of {', '.join(KINDS)}")
    return v


def _shape_of(req: dict) -> dict:
    """The mood, arc and treatments a make request asks for (studio.arcs); an unknown name is refused, not ignored."""
    from studio.arcs import ARCS, MOODS

    out = {}
    for key, known in (("mood", tuple(MOODS)), ("arc", ARCS)):
        v = req.get(key)
        if v in (None, "", "any"):
            continue
        if v not in known:
            raise ValueError(f"unknown {key} {v!r}: one of {', '.join(known)}, or leave it out to draw one")
        out[key] = v
    if req.get("treatments") is False:
        out["treatments"] = False
    return out


def _apply_preset(project: dict, preset: dict) -> dict | None:
    """Results' "Make a reel like this": set the look, text layout and recipe it names (known ones only); the why.
    mode "asked": an agent named them (MCP make_reels recipe), not Results; the why says so and no lesson is noted."""
    from studio.staging import LOOKS, RECIPES

    picks, en, ja = {}, [], []
    look = preset.get("look")
    if look == "plain" or look in LOOKS:
        project["look"] = None if look == "plain" else look
        picks["look"] = look
        en.append("the plain picture" if look == "plain" else f"the {look.capitalize()} look")
        ja.append("加工なしの画" if look == "plain" else f"{look.capitalize()} の見た目")
    style = preset.get("style")
    if style in TEXT_STYLES:
        project["style"] = style
        picks["style"] = style
        en.append(f"the {style} text layout")
        ja.append(f"文字の配置 {style}")
    recipe = preset.get("recipe")
    if recipe == "none" or recipe in RECIPES:
        if recipe == "none":
            project.pop("recipe", None)
        else:
            project["recipe"] = recipe
        picks["recipe"] = recipe
        en.append("no recipe" if recipe == "none" else f"the {recipe} recipe")
        ja.append("レシピなし" if recipe == "none" else f"レシピ {recipe}")
    if not picks:
        return None
    if preset.get("mode") == "asked":
        return {"mode": "asked", "picks": picks, "from": "asked", "why": "Asked for: " + ", ".join(en) + ".", "whyJa": "指定：" + "、".join(ja) + "。"}
    return {"mode": preset.get("mode") if preset.get("mode") in ("learned", "explore") else "learned", "picks": picks, "from": "results",
            "why": "Made from Learn › What to try next: " + ", ".join(en) + ".", "whyJa": "結果の「次に試すこと」から：" + "、".join(ja) + "。"}


_FOOTAGE: dict = {}


def _reels_stamp() -> tuple:
    """How many reel files there are and when the newest changed: a reel made or changed uses clips (library usage)."""
    from studio import novelty

    return novelty._stamp()


def handle(req: dict) -> object:
    cmd = req.get("cmd")
    if "studio.assemble" in sys.modules:  # a theme saved by another process (or by hand) is seen on the next request
        sys.modules["studio.assemble"].load_themes()
    if "studio.reels" in sys.modules:  # and so is a network switched on or off
        from studio import reels

        reels.channels_now()
    if cmd == "library":
        from studio.library import items

        rows = items(req.get("query", ""), req.get("filters") or {}, req.get("limit", 300))
        events = sorted({r["event"] for r in rows if r["event"]})
        return {"items": rows, "events": events}
    if cmd == "asset":
        return _asset(int(req["id"]))
    if cmd in ("explainer_check", "explainer_save", "explainer_list", "explainer_add", "explainer_script", "explainer_discard", "explainer_lines", "explainer_voice", "explainer_film", "explainer_mix", "explainer_humanize"):
        # Explainers (studio.explainer): check a script, save it as a draft, the script library, a folder of scripts.
        from studio import explainer

        if cmd == "explainer_check":
            res = explainer.check(req.get("script"))
            res.pop("media", None)
            return res
        if cmd == "explainer_save":
            return explainer.draft(req.get("script"), agent=req.get("agent") is True, replace=req.get("replace") is not False)
        if cmd in ("explainer_lines", "explainer_voice"):
            from studio import explainer_sound

            return explainer_sound.asked_lines(req.get("script")) if cmd == "explainer_lines" else explainer_sound.record(str(req.get("line") or ""), req.get("file"))
        if cmd == "explainer_film":  # a film made elsewhere, taken in: the script to finish for it
            from studio import finished

            return finished.start(str(req.get("path") or ""), str(req.get("name") or ""), str(req.get("lang") or "en"))
        if cmd == "explainer_mix":  # its type, places and motion as drawn, and the choices there are (studio.mix)
            from studio import mix

            return mix.view(req.get("script") or {})
        if cmd == "explainer_humanize":  # the lines that read as machine-written, written again to choose from (studio.tells)
            from studio import tells

            return tells.humanize(req.get("script") or {})
        if cmd == "explainer_discard":
            return explainer.discard(str(req.get("slug") or ""))
        if cmd == "explainer_add":
            return explainer.add(str(req["path"]))
        if cmd == "explainer_script":
            return {"slug": req.get("slug"), "script": explainer.script_of(str(req.get("slug") or ""))}
        from studio import sound, voice

        tracks = [{"id": t["id"], "title": t.get("title") or t["id"]} for t in sound.library() if t["kind"] == "music" and t.get("license") in ("CC0", "PDM")]
        from studio import paid_voice

        return {"scripts": _explainer_rows(explainer), "voices": voice.voices(), "paid": paid_voice.lists(), "liked": voice.liked(), "music": tracks}
    if cmd == "tricks":  # films carried by one picture idea (studio.trick)
        from studio import trick

        if req.get("action") == "rough":
            return trick.rough(req.get("script") or {})
        return trick.view(str(req.get("lang") or "en"), max(0, min(40, int(req.get("turn") or 0))), req.get("set") or None)
    if cmd == "pulls":
        # What makes a viewer stay and press (studio.pull): the recipes and people's questions, one question kept or taken
        # off, a whole script from a question (not saved).
        from studio import pull, templates

        action = req.get("action")
        if action == "script":
            made = pull.start(req)
            from studio import lesson, voice

            taught = lesson.tongue(made)
            if taught and voice.liked().get(taught):  # the voice this project keeps for that language
                made["voice"] = {**({"kind": "computer"} if not isinstance(made.get("voice"), dict) else made["voice"]), "learn": {"id": voice.liked()[taught]}}
            from studio import explainer

            res = explainer.check(made)
            return {"script": made, "ok": res["ok"], "errors": res["errors"], "warnings": res["warnings"], "seconds": res["seconds"], "pull": res["pull"]}
        if action == "keep":
            pull.keep(req.get("q"))
        elif action == "drop":
            pull.drop(req.get("q"))
        w, lang = pull.words(), "ja" if req.get("lang") == "ja" else "en"
        more = [{**{k: v for k, v in r.items() if k != "examples"}, "examples": {t: templates.example(r, t, lang) for t in r.get("examples") or {"": 0}}} for r in templates.recipes()]
        return {"recipes": [*({"group": "ask", **r} for r in w["recipes"]), *more], "groups": templates.groups(), "tongues": templates.tongues(), "marks": w["marks"], "questions": pull.questions(lang=lang)}
    if cmd == "explainer_facts":
        # The fact registry scripts cite (studio.facts), read only, for the explainer editor's fact chips and its Facts
        # tab. A studio without the registry (an older one, or a public clone with no facts) says so.
        try:
            from studio import facts as fx
        except ImportError:
            return {"available": False, "facts": [], "topics": []}
        reg = fx.registry()
        return {"available": True, "facts": list(reg.values()), "topics": list(getattr(fx, "TOPICS", ()))}
    if cmd == "ids":
        from studio.db import connect

        with connect() as con:
            out = {}
            for p in req.get("paths", []):
                row = con.execute("SELECT id FROM assets WHERE lower(path) = lower(?)", (p,)).fetchone()
                out[p] = row["id"] if row else None
        return out
    if cmd == "footage":
        import time as _t

        from studio import footage

        # The count takes 5 s, and this service answers one request at a time: the server asks with peek, counts in a
        # process of its own and hands the answer in (counted, for the state it was begun on). 25 Dec 2026: Review and
        # Words, opened right after Today, waited 4 s behind it.
        if "counted" in req:
            was, _, themes = req["of"].rpartition(" ")
            if themes == str(_FOOTAGE.get("themes", 0)):  # a theme saved meanwhile: shown once, not kept
                _FOOTAGE.update(data=req["counted"], at=_t.time(), stamp=was)
            return req["counted"]
        # Kept ten minutes, and counted again as soon as a reel is made or changed (BL-134: the estimate stayed put
        # while reels were being made from the clips it counted), or when clips come in (1 Jan 2027: three more arrived
        # from a phone, and "left out" still spoke of the four before them).
        stamp = " ".join(map(str, (*_reels_stamp(), json.dumps(_library_counts(), default=str))))  # text: it travels through JavaScript and back, and must come back unchanged
        if req.get("fresh") or not _FOOTAGE.get("data") or _t.time() - _FOOTAGE.get("at", 0) > 600 or _FOOTAGE.get("stamp") != stamp:
            if req.get("peek"):
                return {"count": f"{stamp} {_FOOTAGE.get('themes', 0)}"}
            _FOOTAGE.update(data=footage.report(), at=_t.time(), stamp=stamp)
        return _FOOTAGE["data"]
    if cmd == "moments":  # how much of the footage is read into moments (studio.moments)
        from studio import moments

        return moments.status()
    if cmd == "footage_places":  # where the footage was filmed, on a ~100 m grid (read only, kept ten minutes)
        import time as _t

        from studio import footage

        if req.get("fresh") or not _FOOTAGE.get("places") or _t.time() - _FOOTAGE.get("placesAt", 0) > 600:
            _FOOTAGE.update(places=footage.places(), placesAt=_t.time())
        return _FOOTAGE["places"]
    if cmd == "themes":
        from studio import genres
        from studio.assemble import theme_list

        rows = theme_list()
        for key, row in rows.items():  # a theme made from a genre preset (BL-195): its genre and what it sets
            g = genres.defaults(key) if row.get("own") else {}
            if g:
                row.update(genre=g.get("preset"), look=g.get("look", row.get("look")), recipe=g.get("recipe", row.get("recipe")),
                           **({"music": "off"} if g.get("music") == "off" else {}), **({"cut": g["cut"]} if g.get("cut") else {}))
        return rows
    if cmd == "genres":
        from studio import genres

        return genres.view()
    if cmd == "genre_apply":  # a genre preset saved as this project's own theme (BL-195)
        from studio import genres

        out = genres.apply(str(req.get("id") or ""), str(req.get("key") or "") or None, "ja" if req.get("lang") == "ja" else "en")
        _themes_changed()
        return out
    if cmd in ("box_look", "box_add", "box_save"):  # a story box: a file with stories to film (studio.storybox)
        from studio import storybox

        lang = "ja" if req.get("lang") == "ja" else "en"
        try:
            if cmd == "box_look":
                return storybox.look(req.get("text"), lang)
            if cmd == "box_save":
                return storybox.pack(req)
            out = storybox.add(req.get("text"), req.get("picks"), lang)
        except storybox.BoxError as e:
            return {"refused": e.said()}
        if out["added"]:
            _themes_changed()
        return out
    if cmd == "theme_check":  # an agent's theme, checked before a person sees it (server/setup.mjs): saves nothing
        from studio.assemble import clean_theme

        return clean_theme(str(req.get("key") or ""), req.get("theme") or {})
    if cmd == "theme_save":
        from studio.assemble import save_theme

        saved = save_theme(str(req.get("key") or ""), req.get("theme") or {})
        _themes_changed()
        return {"key": req.get("key"), "theme": saved}
    if cmd == "theme_delete":
        from studio.assemble import delete_theme

        if not delete_theme(str(req.get("key") or "")):
            raise ValueError(f"no theme {req.get('key')} of this project to delete (built-in themes cannot be deleted)")
        from studio import genres, storybox

        genres.forget(str(req.get("key") or ""))
        storybox.forget(str(req.get("key") or ""))
        _themes_changed()
        return {"deleted": req.get("key")}
    if cmd == "perf_read":  # scores and predictions read the reel list: the warm one here, not a cold process
        from studio import perf

        if req.get("action") not in ("scores", "predictions", "get"):
            raise ValueError("action: scores, predictions or get")
        # get: one reel's posts and readings (Learn › Latest posts asks for six; a cold process each took seconds).
        return perf.run(req["action"], {"slug": str(req.get("slug") or "")} if req["action"] == "get" else {})
    if cmd == "live":
        from studio import live

        return live.run(str(req.get("action") or ""), req)
    if cmd == "brand":
        from studio import brand

        return brand.view()
    if cmd == "brand_save":
        from studio import brand

        return brand.save_brand(req.get("brand") or {})
    if cmd == "assemble":
        from studio.assemble import THEMES, assemble

        if req.get("theme") not in THEMES:
            raise ValueError(f"no theme {req.get('theme')} in this project: GET /api/themes lists them, or add one in Make › New video › New theme")
        from studio import genres

        variant = CUTS.get(genres.cut_for(req["theme"], "short"))
        project = assemble(THEMES[req["theme"]], req["slug"], allow_faces=bool(req.get("faces")), since=req.get("since"), variant=variant, words=genres.words_for(req["theme"]))
        if genres.apply_make(project, req["theme"]):  # a genre preset's theme: its music off, look, recipe, kicker (BL-195)
            from studio.projects import save

            save(project)
        if "look" in req:  # a picture look other than the theme's (shared/looks.json); None = the plain house picture
            from studio.projects import save
            from studio.staging import LOOKS

            if req["look"] not in (None, *LOOKS):
                raise ValueError("look: one of " + ", ".join(LOOKS) + " or null")
            project["look"] = req["look"]
            save(project)
        return project
    if cmd == "save_project":
        from studio.projects import save
        from studio.ingest import is_output
        from studio.reels import check_reel, off_site, resolve
        from studio.guard import problems as copy_problems

        from studio.projects import keep_ai

        project = keep_ai(req["project"])
        issues = check_reel(project)
        for s in project.get("shots", []) + project.get("layers", []):  # V2 layers pass the same gates as shots
            src = resolve(s["src"])
            if off_site(src):
                issues.append(f"{Path(s['src']).name}: nothing places it at the ranch (GPS, folder or event date)")
            if is_output(src):
                issues.append(f"{Path(s['src']).name} is a finished edit, not footage")
        for b in project.get("beats", []):
            for key in ("ja", "en"):
                for p in copy_problems(b.get(key, "")):
                    issues.append(f"caption '{b.get(key)}': {p}")
        save(project)
        return {"saved": project["slug"], "problems": issues}
    if cmd == "storyboard":  # a reel's words beside its pictures, other pictures for a shot, and the swap
        from studio import storyboard

        return storyboard.handle(req)
    if cmd == "place_sound":  # the quiet bed of the clips' own sound under a reel (studio.sound.ambience), on or off
        from studio.projects import load, save

        project = load(req["slug"])
        if not project or project.get("kind") == "explainer" or len(project.get("shots") or []) < 2:
            raise ValueError(f"{req['slug']}: only a reel cut from two clips or more can have the place's sound under it")
        project["ambience"] = bool(req.get("on"))
        save(project)
        return {"slug": req["slug"], "ambience": project["ambience"]}
    if cmd == "project":
        from studio.reels import get_reel

        return get_reel(req["slug"])
    if cmd == "contents":  # what the project holds in files (studio.contents), for the numbers on the tabs
        from studio import contents

        return contents.view(_library_rows() and _COUNTS["ours"])
    if cmd == "overview":
        return _overview()
    if cmd == "backup_lost":
        from studio import backup

        return backup.lost()
    if cmd == "review_list":
        # Every draft's review status, for the server's approval checks (read here, not by starting Python each time).
        from studio.review_actions import list_drafts

        return list_drafts()
    if cmd == "seen":
        # What each network's viewers have seen (studio.seen): `book` for the week planner, else the page's report.
        from studio import seen

        return seen.book() if req.get("book") else seen.report()
    if cmd == "unused":  # why each approved video is not booked (studio.unused)
        from studio import unused

        return unused.why(req.get("days"), req.get("ready"), req.get("slug"), req.get("paused"))
    if cmd == "look":  # contact sheets for an assistant that can see (studio.look_at)
        from studio import look_at

        return look_at.reel(req["reel"]) if req.get("reel") else look_at.pictures(req.get("ids") or [], bool(req.get("people")))
    if cmd == "daily":  # a camera's day as a Short (studio.daily); the making itself runs as a process of its own
        from studio import daily

        act = req.get("action")
        if act in ("there", "check"):  # one film of many days: the days a camera has; what was asked, checked
            from studio import manydays

            return manydays.there(str(req.get("id"))) if act == "there" else manydays.checked(req.get("many"))
        return daily.due() if act == "due" else daily.save(req.get("camera") or {}) if act == "save" else daily.remove(str(req.get("id"))) if act == "remove" else daily.view()
    if cmd in ("happenings", "happening_make"):
        # A reel about one thing that happened, from the pictures of that day (studio.happening).
        from studio import happening

        if cmd == "happening_make":
            return happening.make(req.get("reel") or {})
        return happening.found(int(req.get("limit") or 30), int(req.get("each") or 40), bool(req.get("people")), req.get("where") or None)
    if cmd in ("theme_plan", "plan_inputs", "diverse"):
        return _diversity(cmd, req)
    if cmd == "paused_looks":
        # Looks learned picks leave out for now: sent back PAUSE_AFTER+ times in PAUSE_DAYS (studio.learn.paused_looks).
        from studio.learn import PAUSE_AFTER, PAUSE_DAYS, paused_looks

        return {"looks": sorted(paused_looks()), "after": PAUSE_AFTER, "days": PAUSE_DAYS}
    if cmd == "reject_reasons":
        # Why reels were sent back lately (review queue reasons): counts for Check, read-only.
        from studio.review_actions import reasons

        return reasons(int(req.get("days") or 30))
    if cmd == "otio":  # the finished reel as a cut list for another editor (studio.otio)
        from studio import otio

        return otio.export(req["slug"])
    if cmd == "review":
        from studio.review_actions import list_drafts

        return next((r for r in list_drafts() if r["slug"] == f"story-{req['slug']}"), None)
    if cmd == "audio_list":
        from studio.sound import library

        return library()
    if cmd == "audio_fetch":
        from studio.sound import fetch

        kind = req.get("kind", "music")
        return fetch(kind, str(req.get("query", ""))[:120], n=int(req.get("n", 4)))
    if cmd == "veto":
        from studio.library import veto

        _themes_changed()  # the count of usable clips is not the same any more
        return veto(int(req["id"]), bool(req.get("on", True)), str(req.get("note", "")))
    if cmd == "keep":
        from studio.library import keep

        _themes_changed()
        return keep(int(req["id"]), bool(req.get("on", True)))
    if cmd == "alternate":
        from studio.assemble import alternate_opening

        return alternate_opening(req["slug"], moving=bool(req.get("moving")))
    if cmd == "opening":
        from studio import pull
        from studio.opening import check

        return {**check(str(req["slug"])), "pull": pull.of_reel(str(req["slug"]))}
    if cmd == "openings":
        from studio.openings import handle as openings

        return openings(req)
    if cmd == "asks":
        from studio.asking import handle as asks

        return asks(req)
    if cmd == "credit":
        from studio import credit

        return credit.save(req["set"]) if isinstance(req.get("set"), dict) else credit.view()
    if cmd == "posts":
        from studio import posting

        action = req.get("action", "list")
        if action == "stop":
            # Every booking from a day on: a dry run says what would happen (the real run is a task, `posts stop`).
            nets = req.get("networks") or None
            return posting.stop_from(str(req.get("from") or ""), list(nets) if nets else None, dry_run=True, slugs=list(req.get("slugs") or []) or None,
                                      over_cap=int(req["overCap"]) if req.get("overCap") else None)
        if action == "stopped":
            return posting.stopped(int(req["id"]), str(req.get("from") or ""), str(req.get("how") or "removed by hand"))
        if action == "calendar":  # every booking as one calendar file (server/calendar.mjs)
            return {"ics": posting.calendar(str(req.get("name") or ""), ja=bool(req.get("ja")))}
        if action == "fits":  # will it post? length, shape, words and hashtags beside what the network takes (studio.willpost)
            from studio import willpost

            return willpost.check(req["slug"], req["network"]) if req.get("network") else willpost.check_all(req["slug"])
        if action == "plan":
            return {"id": posting.plan(req["slug"], req["network"], req["at"])}
        if action == "handing":  # your Chrome is about to press Schedule (server/review.mjs startHelperSchedule)
            return posting.handing(req["slug"], req["network"], req["at"], int(req["id"]) if req.get("id") else None)
        if action == "handed":
            posting.handed(int(req["id"]), str(req.get("unsure") or ""), req.get("note"))
        elif action == "done":
            posting.done(int(req["id"]), req.get("url", ""), req.get("at"))
        elif action == "booked":
            posting.booked(int(req["id"]), req.get("url", ""), req.get("at"))
        elif action == "notthere":
            posting.not_there(int(req["id"]))
        elif action == "link":
            posting.link(int(req["id"]), req.get("url", ""))
        elif action == "drop":
            posting.drop(int(req["id"]))
        elif action == "replaced":
            posting.settle(int(req["id"]), "replaced", note="replaced by a new render")
        elif action == "skip":
            posting.skip(req["slug"], bool(req.get("on", True)))
        elif action == "move":
            posting.move(int(req["id"]), str(req["at"]))
            from studio.asking import follow_move

            follow_move(int(req["id"]))  # its answer goes along, when it would now come first
        return posting.posts()
    if cmd == "connections":
        # Accounts page: which networks the studio can post to itself. Secrets go in, never come back out.
        from studio import publish

        action = req.get("action", "list")
        port = int(req.get("port") or 4317)
        if action == "start":  # one-click sign-in: the network's own page; the browser comes back to /oauth/<network>
            return publish.start(req["network"], req.get("fields") or {}, port)
        if action == "finish":
            publish.finish(req["network"], req.get("params") or {}, port)
        elif action == "setup":
            publish.setup(req["network"], req.get("fields") or {})
        elif action == "connect":
            publish.connect(req["network"], req.get("fields") or {})
        elif action == "disconnect":
            publish.disconnect(req["network"])
        return publish.connections(port)
    if cmd == "plugins":
        # Networks other people wrote (studio.plugins). "turn" comes from Settings on this computer only (server/routes/plugins.mjs).
        from studio import plugins

        if req.get("action") == "turn":
            return plugins.turn(str(req["id"]), req.get("on") is True, str(req.get("hash") or ""))
        return plugins.listing()
    if cmd == "profiles":
        from studio.config import project_file

        kit = project_file("profiles.json")
        return json.loads(kit.read_text(encoding="utf-8")) if kit.is_file() else {}
    if cmd == "log":
        from studio.activity import summary

        return summary()
    if cmd == "yt_status":
        from studio.youtube import status

        return status()
    if cmd == "package":
        # Files for one or more networks of a reel that is already rendered (a network added later, new text).
        from studio.reels import CHANNELS, package

        only = [c for c in req.get("channels") or [] if c in CHANNELS]
        if not only:
            raise ValueError("channels: one or more of " + ", ".join(CHANNELS))
        return {"slug": req["slug"], "made": package(req["slug"], only)}
    if cmd == "cover":
        from studio.reels import set_cover

        return set_cover(req["slug"], float(req["t"]))
    if cmd == "autopilot":
        from studio.learn import steer_on

        # learned: what the run says (Make reels' "Use what worked"); not said (MCP, API, older pages): the setting.
        learned = req.get("learned")
        return _autopilot(req.get("themes") or [], req.get("since"), bool(req.get("faces")), req.get("cut") if req.get("cut") in CUTS or req.get("cut") == "auto" else None, bool(req.get("vary")),
                          steer_on() if learned is None else bool(learned), "auto" if req.get("by") == "auto" else "person",
                          req.get("preset") if isinstance(req.get("preset"), dict) else None, _shape_of(req), _kind_of(req), req.get("asks") is True, _video_of(req))
    if cmd == "fit":
        keys = req.get("themes")
        return _theme_fit([str(k) for k in keys] if isinstance(keys, list) else None, bool(req.get("faces")))
    if cmd == "kinds":
        from studio import kinds

        return kinds.view()
    if cmd == "ping":
        return {"ok": True}
    raise ValueError(f"unknown command {cmd}")


def own_stdin():
    """The requests, on a handle no child process gets. ffmpeg reads whatever input it inherits: started while a second
    request waited in the pipe, it swallowed that request, and the page asked until its time was up (25 Dec 2026)."""
    if sys.stdin is not sys.__stdin__:
        return sys.stdin  # handed in by the caller: no handle a program could inherit
    mine = open(os.dup(0), encoding=sys.stdin.encoding, errors=sys.stdin.errors)
    nothing = os.open(os.devnull, os.O_RDONLY)
    os.dup2(nothing, 0)
    os.close(nothing)
    return mine


MODEL_AFTER_S = 20.0


def main() -> None:
    requests = own_stdin()  # before anything can start a program
    from studio import library

    # Ready at once: most pages need no picture model. It loads (12 s) when the first pages have had their answers, or
    # with the first search if that comes sooner.
    later = threading.Timer(MODEL_AFTER_S, library._model)
    later.daemon = True
    later.start()
    sys.stdout.write(json.dumps({"ready": True}) + "\n")
    sys.stdout.flush()
    for line in requests:
        line = line.strip()
        if not line:
            continue
        try:
            req = json.loads(line)
            reply = {"_rid": req.get("_rid"), "ok": True, "data": handle(req)}
        except Exception as exc:  # reply with the error; the editor shows it
            import traceback

            where = traceback.extract_tb(exc.__traceback__)[-1]
            tech = f"{type(exc).__name__} ({Path(where.filename).name}:{where.lineno})"
            # ValueError / RuntimeError carry sentences written for people (a wrong ID, a network refusing):
            # show just that sentence. Anything else is a bug: keep the type and place so it can be fixed.
            plain = isinstance(exc, (ValueError, RuntimeError)) and str(exc)
            reply = {"_rid": (req.get("_rid") if isinstance(req, dict) else None), "ok": False,
                     "error": str(exc) if plain else f"{type(exc).__name__}: {exc} ({Path(where.filename).name}:{where.lineno})",
                     "input": isinstance(exc, ValueError), "detail": tech}
        sys.stdout.write(json.dumps(reply, ensure_ascii=False, default=str) + "\n")
        sys.stdout.flush()
