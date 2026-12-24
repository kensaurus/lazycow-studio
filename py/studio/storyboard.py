"""
FILE: py/studio/storyboard.py
PURPOSE: A reel's words beside its pictures: which line is read over which shot, and other pictures from the library
         for any shot. Most reels a person sent back had a line over a picture that does not show it (0.45.0).
OVERVIEW: board   each shot with its time, what the library sees in it, the lines read over it, and what the AI review said
                  about that moment, when there is a review of this very render.
          others  the clips that fit the line over one shot best: the same search a re-cut uses (studio.versions.pool),
                  so never one already in the reel, set aside, of another season, or with people the reel does not allow.
          swap    one shot's picture exchanged in the plan; the words, the lengths and the music stay. A reel that is
                  approved, booked or out is never changed, and a plan that would break a rule is not saved.
          The match number orders the list; it does not say whether a picture is right. Measured on 605 reviewed
          lines (20 Dec 2026), it could not tell the good pairs from the bad ones, so a person (or an agent that looks) picks.
DEPENDENCIES: studio.projects, studio.versions, studio.library, studio.reels, studio.ai (the lock and the last review)
USAGE: handle({"action": "board" | "others" | "swap", "slug": ..., "shot": 1, "id": 12}) from studio.service
"""
from __future__ import annotations

import json
import re

OVERLAP = 0.25  # a line counts as read over a shot when they share at least this many seconds (or half the shot)
ROLE = re.compile(r"^(?:auto|recut|swap):\s*|\s*\(match [^)]*\)\s*$")


def _reel(slug: str) -> dict:
    from studio.projects import load

    reel = load(slug) if re.fullmatch(r"[a-z0-9][a-z0-9-]*", slug or "") else None
    if not reel:
        raise ValueError(f"There is no reel called {slug}.")
    if not reel.get("shots"):
        raise ValueError(f"{slug} is an explainer: it is made of scenes, not of clips.")
    return reel


def _times(reel: dict) -> list[tuple[float, float]]:
    out, at = [], 0.0
    for s in reel["shots"]:
        out.append((at, at + float(s["sec"])))
        at += float(s["sec"])
    return out


def _lines(reel: dict, start: float, end: float) -> list[dict]:
    """The lines on screen for long enough during a shot to be read over it (the sign-off card is not a claim)."""
    out = []
    for b in reel.get("beats") or []:
        if b.get("kind") == "end":
            continue
        shared = min(end, float(b.get("endSec") or 0)) - max(start, float(b.get("startSec") or 0))
        if shared >= min(OVERLAP, (end - start) / 2):
            out.append({"kind": b.get("kind"), "ja": str(b.get("ja") or "").replace("\n", " "), "en": str(b.get("en") or "").replace("\n", " "), "sec": round(shared, 2)})
    return out


def _list(text: str | None) -> list:
    try:
        return json.loads(text or "[]")
    except ValueError:
        return []


def _seen(paths: list[str]) -> dict[str, dict]:
    """path (lower) -> {id, top, thumb}: what the library's search model saw in a file, and its small picture."""
    from studio.db import connect

    out = {}
    with connect() as con:
        for p in paths:
            r = con.execute("SELECT a.id, l.top, l.thumbs FROM assets a LEFT JOIN library l ON l.asset_id = a.id WHERE a.path = ? COLLATE NOCASE", (p,)).fetchone()
            if r:
                out[p.lower()] = {"id": r["id"], "top": [str(t) for t in _list(r["top"])][:3], "thumb": next(iter(_list(r["thumbs"])), None)}
    return out


def _file(src: str) -> tuple[str, bool]:
    """Where a shot's file is, and whether it is gone: one clip moved or deleted must not hide the whole storyboard, for
    that is when its shot needs another picture."""
    from studio.reels import resolve

    try:
        return str(resolve(src)), False
    except FileNotFoundError:
        return str(src), True


def board(slug: str) -> dict:
    from studio.ai import last_review, locked
    from studio.versions import _at

    reel = _reel(slug)
    found = [_file(s["src"]) for s in reel["shots"]]
    files = [f for f, _ in found]
    seen = _seen(files)
    try:
        review = (last_review({"slug": slug}) or {}).get("review") or {}
    except Exception:  # noqa: BLE001 - no review, or no render to review
        review = {}
    wrong: dict[int, str] = {}
    for m in (review.get("mismatches") or []) if review.get("current") else []:
        try:
            wrong.setdefault(_at(reel, float(m.get("at", 0))), str(m.get("shows") or "")[:200])
        except (TypeError, ValueError):
            continue
    shots = []
    for k, (s, (start, end), f) in enumerate(zip(reel["shots"], _times(reel), files)):
        role = str(s.get("role") or "")
        said = ROLE.sub("", role).strip() if role.startswith("auto:") else ""
        got = seen.get(f.lower()) or {}
        shots.append({"shot": k + 1, "id": got.get("id"), "path": f, "thumb": got.get("thumb"), "file": re.split(r"[\\/]", f)[-1], "at": round(start, 2), "sec": round(end - start, 2),
                      "shows": said or ", ".join(got.get("top") or []), "lines": _lines(reel, start, end), "wrong": wrong.get(k), "missing": found[k][1]})
    return {"slug": slug, "locked": locked(slug), "reviewed": bool(review.get("current")), "shots": shots}


def _shot(reel: dict, n: object) -> int:
    if not isinstance(n, int) or isinstance(n, bool) or not 1 <= n <= len(reel["shots"]):
        raise ValueError(f"shot: a number from 1 to {len(reel['shots'])}")
    return n - 1


def others(slug: str, shot: int, words: str = "", limit: int = 3) -> dict:
    from studio.versions import _rank, pool

    reel = _reel(slug)
    k = _shot(reel, shot)
    start, end = _times(reel)[k]
    lines = _lines(reel, start, end)
    said = max(lines, key=lambda x: x["sec"], default={})
    query = (words or "").strip()[:200] or said.get("en") or said.get("ja") or ROLE.sub("", str(reel["shots"][k].get("role") or "")).strip()
    if not query:
        return {"slug": slug, "shot": shot, "for": "", "now": None, "others": []}
    used = {re.split(r"[\\/]", _file(s["src"])[0])[-1].lower() for s in [*reel["shots"], *(reel.get("layers") or [])] if s.get("src")}
    before, found = pool(reel, k, query, used=used)
    best = sorted(found, key=_rank, reverse=True)[:max(1, min(12, int(limit)))]
    return {"slug": slug, "shot": shot, "for": query, "now": round(before, 3) if before is not None else None,
            "others": [{"id": p["id"], "path": p["path"], "thumb": next(iter(p.get("thumbs") or []), None), "file": p["file"], "kind": p["kind"], "seconds": p.get("duration"), "shows": ", ".join(p.get("top") or []),
                        "match": p.get("match"), "usedIn": len(p.get("usedIn") or [])} for p in best]}


def swap(slug: str, shot: int, asset: int, words: str = "") -> dict:
    """The reel with one shot's picture exchanged, saved. The clip must be one the search would offer for this reel."""
    from studio import picks
    from studio.ai import locked
    from studio.assemble import _src
    from studio.projects import save
    from studio.reels import check_reel
    from studio.versions import swapped

    reel = _reel(slug)
    k = _shot(reel, shot)
    if locked(slug):
        raise ValueError(f"{slug} is approved, booked or already out, so its pictures stay. recut_reels (Review › Better versions) makes a new cut beside it.")
    found = others(slug, shot, words, limit=12)
    pick = next((p for p in found["others"] if p["id"] == asset), None)
    if not pick:
        raise ValueError(f"Clip {asset} is not one of the pictures offered for shot {shot}. Ask for the others again and choose one of them.")
    new = json.loads(json.dumps(reel))
    new["shots"][k] = swapped(new["shots"][k], _src(pick["path"]), f"swap: {found['for'][:80]} (match {pick['match']})")
    had = set(check_reel(reel))
    broken = [p for p in check_reel(new) if p not in had]
    if broken:
        raise ValueError(f"That picture does not work in shot {shot}: {'; '.join(broken)}.")
    if locked(slug):  # approved while the search ran
        raise ValueError(f"{slug} was approved a moment ago, so its pictures stay.")
    save(new)
    was = re.split(r"[\\/]", str(reel["shots"][k]["src"]))[-1]
    role = str(reel["shots"][k].get("role") or "")
    drawn = next((s for s in reel.get("trace") or [] if str(s.get("picked") or "").lower() == was.lower()), {})
    picks.note_swap(slug, shot, ROLE.sub("", role).strip() if role.startswith("auto:") else "", found["for"], was, pick["file"], drawn.get("p"))
    return {"slug": slug, "shot": shot, "from": was, "to": pick["file"]}


def handle(req: dict) -> dict:
    act, slug = req.get("action"), str(req.get("slug") or "")
    if act == "board":
        return board(slug)
    if act == "locked":  # any video, an explainer too: may it be made again?
        from studio.ai import locked

        return {"slug": slug, "locked": locked(slug)}
    if act == "others":
        return others(slug, req.get("shot"), str(req.get("words") or ""), req.get("limit") or 3)
    if act == "swap":
        return swap(slug, req.get("shot"), req.get("id"), str(req.get("words") or ""))
    raise ValueError(f"storyboard: unknown action {act}")
