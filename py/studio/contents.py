"""
FILE: py/studio/contents.py
PURPOSE: What a project holds that is kept in files: app videos, photo posts, lines of text, comments and better cuts.
OVERVIEW: view() reads names and dates only, so the numbers on the tabs cost no page's own reading. Each number is the one
          its page shows: the same lists are counted (product.list_kits, stills.list_sets, wording.bank, comments, versions).
          The server adds the reels, the long videos and the posts (server/contents.mjs) and answers GET /api/contents.
DEPENDENCIES: studio.product, studio.stills, studio.wording, studio.comments, studio.versions (imported when asked)
USAGE: from studio.contents import view (the footage service's "contents" command)
"""
from __future__ import annotations

import json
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


def view() -> dict:
    """Every part by itself: one that cannot be read is None (not known), never 0."""
    out: dict = {}
    for key, read in (("apps", _apps), ("photos", _photos), ("words", _words), ("comments", _comments), ("versions", _versions)):
        try:
            out[key] = read()
        except Exception:  # noqa: BLE001 - a number that is missing must not stop the others
            out[key] = None
    return out
