"""
FILE: py/studio/contents.py
PURPOSE: What a project holds that is kept in files: app videos, photo posts, lines of text, comments and better cuts.
OVERVIEW: view() reads names and dates only, so the numbers on the tabs cost no page's own reading. Each number is the one
          its page shows: the same lists are counted (product.list_kits, stills.list_sets, wording.bank, comments, versions).
          The server adds the reels, the long videos and the posts (server/contents.mjs) and answers GET /api/contents.
          days(): how many clips were filmed and how many videos were made on each day, for the weeks of the pasture (server/game.mjs).
DEPENDENCIES: studio.product, studio.stills, studio.wording, studio.comments, studio.versions (imported when asked)
USAGE: from studio.contents import view (the footage service's "contents" command)
"""
from __future__ import annotations

import json
from collections import Counter
from datetime import datetime, timezone


def films_of(rendered: list[str]) -> int:
    """How many different videos an app has: one story in four shapes is one video ("social-9x16--tour", "store--tour")."""
    return len({pid.partition("--")[2] for pid in rendered})


def _day(t: float | None) -> str | None:
    return datetime.fromtimestamp(t, timezone.utc).isoformat(timespec="seconds") if t else None


def _apps() -> list[dict]:
    from studio import product

    out = []
    for k in product.list_kits():
        folder = product.HOME / k["name"] / "renders"
        at = max((f.stat().st_mtime for f in (folder / f"{pid}.json" for pid in k["rendered"]) if f.is_file()), default=None)
        out.append({"name": k["name"], "app": k["app"], "videos": films_of(k["rendered"]), "files": len(k["rendered"]), "newest": _day(at), "pic": k.get("logo") or k.get("thumb")})
    return out


def _photos() -> dict:
    from studio import stills

    made = sorted(((f.stat().st_mtime, f) for f in stills.OUT.glob("*/meta.json")), reverse=True) if stills.OUT.is_dir() else []
    pics = []  # the first picture of the newest three
    for _, f in made[:3]:
        meta = json.loads(f.read_text(encoding="utf-8"))
        if meta.get("slides"):
            pics.append({"id": meta["id"], "created": meta.get("created"), "f": meta["slides"][0]})
    return {"n": len(made), "newest": _day(made[0][0] if made else None), "pics": pics}


def _words() -> dict:
    from studio import wording

    rows = wording.bank()
    kept = [r for r in rows if r["status"] != "suggested"]
    return {"n": len(kept), "headlines": sum(1 for r in kept if r["kind"] == "hook"), "waiting": len(rows) - len(kept)}


def _comments() -> dict:
    from studio import comments

    counts = comments.view()["counts"]
    return {"n": sum(counts[s] for s in ("open", "answered", "skipped", "quiet")), "open": counts["open"]}


def _versions() -> dict:
    from studio import versions

    slugs = [p.name for p in versions.VERS.glob("*") if p.is_dir()] if versions.VERS.is_dir() else []
    waiting = any(m["status"] == "candidate" for s in slugs for m in versions.listing(s))
    return {"n": len(versions.todo()["ready"]) if waiting else 0}


def _days(rows: list[dict] | None) -> dict:
    """{"clips": {day: n}, "made": {day: n}}. A clip counts on the day it was filmed, where it was filmed; a video on the
    day it was first made (making it again keeps that day), a photo post and an app video too."""
    from studio import product, stills
    from studio.db import connect

    clips = Counter(str(r["captured"])[:10] for r in rows or [] if r.get("captured"))
    with connect() as con:
        made = Counter(str(r[0])[:10] for r in con.execute("SELECT created_at FROM drafts WHERE created_at IS NOT NULL"))
    for f in stills.OUT.glob("*/meta.json") if stills.OUT.is_dir() else []:
        made[datetime.fromtimestamp(f.stat().st_mtime).date().isoformat()] += 1
    for k in product.list_kits():
        first: dict[str, float] = {}  # a story in four shapes is one video, made when its first shape was
        for pid in k["rendered"]:
            f = product.HOME / k["name"] / "renders" / f"{pid}.json"
            if f.is_file():
                story = pid.partition("--")[2]
                first[story] = min(first.get(story, f.stat().st_mtime), f.stat().st_mtime)
        for t in first.values():
            made[datetime.fromtimestamp(t).date().isoformat()] += 1
    return {"clips": dict(sorted(clips.items())), "made": dict(sorted(made.items()))}


def view(rows: list[dict] | None = None) -> dict:
    """Every part by itself: one that cannot be read is None (not known), never 0. `rows`: the library's own clips."""
    out: dict = {}
    for key, read in (("apps", _apps), ("photos", _photos), ("words", _words), ("comments", _comments), ("versions", _versions), ("days", lambda: _days(rows))):
        try:
            out[key] = read()
        except Exception:  # noqa: BLE001 - a number that is missing must not stop the others
            out[key] = None
    return out
