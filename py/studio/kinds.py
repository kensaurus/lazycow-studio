"""
FILE: py/studio/kinds.py
PURPOSE: The kind of video a reel is made as (an advert, a vlog, background music ...), and what that means for the
         generator: which cut, format, sound, text, mood and arc it is drawn from.
OVERVIEW: shared/video-kinds.json lists the kinds, in groups to choose from. A project picks up to MOST of them (the setting drafts.kinds: the first
          question of the setup chat, Settings, set_kinds over MCP). Each new reel is made as one of them: the one made
          least lately, so three kinds take turns. A kind only fills what the request left open: a cut, sound or mood that
          somebody named stands. What the footage cannot carry falls back as for any reel (studio.premise.check).
DEPENDENCIES: studio.config
USAGE: from studio.kinds import turn, lean, KINDS
"""
from __future__ import annotations

import json
import random

from studio.config import ROOT

FILE: dict = json.loads((ROOT / "shared" / "video-kinds.json").read_text(encoding="utf-8"))
KINDS: dict[str, dict] = {k["id"]: k for k in FILE["kinds"]}
MOST = 3     # kinds a project makes: with more, no viewer can say what the channel is about
RECENT = 12  # the turns are counted over this many reels


def clean(ids) -> list[str]:
    """The kinds asked for, each once; an unknown name is refused, not ignored."""
    if not isinstance(ids, list) or not all(isinstance(x, str) for x in ids):
        raise ValueError("kinds: a list of kinds")
    out = list(dict.fromkeys(ids))
    if odd := [x for x in out if x not in KINDS]:
        raise ValueError(f"kinds: there is no {odd[0][:40]!r}; one of {', '.join(KINDS)}")
    if len(out) > MOST:
        raise ValueError(f"kinds: at most {MOST}")
    return out


def of_project() -> list[str]:
    from studio.live import settings

    return [k for k in settings()["drafts"]["kinds"] if k in KINDS]


def turn(ids: list[str], projects: list[dict], skip: str | None = None, rng: random.Random | None = None) -> str | None:
    """Whose turn it is: the kind the last RECENT reels were made as least often. Equal ones: the one made longest ago,
    then the order the person chose them in."""
    if not ids:
        return None
    made = sorted((p for p in projects if p.get("made_at") and p.get("shots") and p.get("slug") != skip),
                  key=lambda p: str(p["made_at"]), reverse=True)
    lately = [k for p in made if (k := ((p.get("made") or {}).get("kind") or {}).get("id"))][:RECENT]
    return min(ids, key=lambda k: (lately.count(k), -(lately.index(k) if k in lately else len(lately)), ids.index(k)))


def lean(kind: str | None) -> dict[str, dict[str, float]]:
    """{part: {value: weight}} for studio.premise.draw: only these values, the heavier the likelier."""
    make = KINDS[kind]["make"] if kind else {}
    return {p: make[p] for p in ("cut", "format", "sound", "text") if make.get(p)}


def shape(kind: str | None, asked: dict | None) -> dict:
    """The mood, arc and treatments of a reel of this kind; what the request named stands."""
    make = KINDS[kind]["make"] if kind else {}
    return {**{k: make[k] for k in ("mood", "arc", "treatments") if k in make}, **(asked or {})}


def view() -> dict:
    """GET /api/kinds: the groups, every kind in words, and which ones this project makes."""
    return {"groups": FILE["groups"], "kinds": [{k: v for k, v in x.items() if k != "words"} for x in KINDS.values()], "chosen": of_project(), "most": MOST}
