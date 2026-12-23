"""
FILE: py/studio/picks.py
PURPOSE: What the studio drew for a reel, with the chance each draw had, and what a person changed afterwards: so a later
         look at the numbers can tell the studio's own picks from a person's, and correct for how often it picks a thing.
OVERVIEW: odds     project["odds"] = {"look": {"v": "ember", "p": 0.12}, "mood": ..., ...}: each choice made by a weighted
                   draw. The chance is among the options of that one draw (studio.novelty.draw_share); a reel drawn again
                   because it was too like the others says so in made.sameness.tries. Each clip's chance is in its trace step.
          settle   takes out the choices something other than the draw decided in the end (a preset, a genre, what worked)
          view     each choice with what the reel has now: kept, or changed by a person (GET /api/log reels[].choices)
          note_swap / leaning   a picture a person exchanged in the storyboard (<data>/swaps.jsonl), and the small effect
                   it has on later picks (BL-278): the same clip for the same search line, once LEAN_MIN reels agree,
                   moves its match by LEAN_STEP a reel, LEAN_MAX at most (one draw's spread is 0.03), for LEAN_DAYS.
                   Off with "Use what worked" (learn.steer_on).
DEPENDENCIES: studio.config, studio.learn (steer_on), studio.premise (what a reel became)
NOTES: Written for docs/research/2026-11-09-reel-learning.md 4.2 (BL-235). A swap never changes other reels' plans, only
       later draws; a reel sent back for "wrong clip" is the strong signal (novelty.wrong_clip) and works without this.
"""
from __future__ import annotations

import json
import math
from datetime import datetime, timedelta
from pathlib import Path

from studio.config import DATA

LOG = DATA / "swaps.jsonl"
LEAN_MIN, LEAN_STEP, LEAN_MAX, LEAN_DAYS = 2, 0.015, 0.03, 180


def _now(project: dict, what: str):
    if what in ("format", "cut", "sound", "text"):
        from studio.premise import of

        return of(project).get(what)
    if what == "music":
        m = project.get("music")
        return m.get("id") if isinstance(m, dict) else m
    return project.get(what)


def drew(project: dict, what: str, value, p: float) -> None:
    project.setdefault("odds", {})[what] = {"v": value, "p": round(float(p), 4)}


def settle(project: dict) -> dict:
    """Called once when the studio is done making the reel: what stays was drawn, and is on the reel."""
    project["odds"] = {k: d for k, d in (project.get("odds") or {}).items() if _now(project, k) == d["v"]}
    return project


def _name(path) -> str:
    return Path(str(path).replace("\\", "/")).name.lower()


def view(project: dict) -> list[dict]:
    """[{what, drew, p, kept}]: every logged draw of a reel, and whether the reel still has it."""
    out = [{"what": k, "drew": d["v"], "p": d["p"], "kept": _now(project, k) == d["v"]} for k, d in (project.get("odds") or {}).items()]
    has = {_name(s.get("src", "")) for s in project.get("shots") or []}
    return out + [{"what": "clip", "slot": s["slot"], "drew": s["picked"], "p": s["p"], "kept": _name(s["picked"]) in has}
                  for s in project.get("trace") or [] if s.get("picked") and s.get("p") is not None and not s.get("dropped")]


def note_swap(slug: str, shot: int, slot: str, words: str, was: str, now: str, p: float | None = None) -> None:
    """One line per exchange. slot: the search line the first clip was drawn for, "" when it was not drawn. Never raises."""
    row = {"at": datetime.now().astimezone().isoformat(timespec="seconds"), "slug": slug, "shot": shot, "slot": slot, "for": words,
           "from": _name(was), "to": _name(now), **({"p": p} if p is not None else {})}
    try:
        with LOG.open("a", encoding="utf-8") as fh:
            fh.write(json.dumps(row, ensure_ascii=False) + "\n")
    except OSError:
        pass


def leaning(now: datetime | None = None) -> dict[tuple[str, str], float]:
    """{(search line, clip): what its match gains or loses}. A shot exchanged several times counts once, from its first
    clip to its last; one put back counts nothing."""
    try:
        lines = LOG.read_text(encoding="utf-8").splitlines()
    except OSError:
        return {}
    since = (now or datetime.now().astimezone()) - timedelta(days=LEAN_DAYS)
    shots: dict[tuple, dict] = {}
    for line in lines:
        try:
            r = json.loads(line)
            if datetime.fromisoformat(r["at"]) < since:
                continue
            first = shots.setdefault((r["slug"], r["shot"]), {"slot": r.get("slot") or "", "from": r["from"]})
            first["to"] = r["to"]
        except (AttributeError, KeyError, TypeError, ValueError):
            continue
    reels: dict[tuple[str, str], set] = {}
    for (slug, _), s in shots.items():
        if s["slot"] and s["from"] != s["to"]:
            reels.setdefault((s["slot"], s["from"]), set()).add((slug, -1))
            reels.setdefault((s["slot"], s["to"]), set()).add((slug, 1))
    out = {}
    for key, votes in reels.items():
        n = sum(v for _, v in votes)
        if abs(n) >= LEAN_MIN:
            out[key] = math.copysign(min(LEAN_MAX, LEAN_STEP * abs(n)), n)
    if not out:
        return {}
    from studio.learn import steer_on

    return out if steer_on() else {}
