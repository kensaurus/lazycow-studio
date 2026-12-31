"""
FILE: py/studio/typekits.py
PURPOSE: A reel's type pairing, colours, word motion, end card and colour grade (shared/type-kits.json): each new reel draws one of
         each, so reels stop all looking alike; the person can change any of them in the reel editor.
OVERVIEW: pick() draws by weight with the reel's own seeded rng and gives what the last few reels used a quarter of its
          chance, so two reels in a row rarely share a style. The first entry of each list is the house style; a reel
          without these fields renders as before. grade_filter() is the ffmpeg filter for a grade (laid before the house
          look in studio.shot, through the per-shot colour filter).
USAGE: from studio.typekits import pick, grade_filter, recent
"""
from __future__ import annotations

import json
from functools import lru_cache

from studio.config import ROOT

FIELDS = {"typeKit": "kits", "palette": "palettes", "motion": "motions", "ending": "endings", "grade": "grades"}
RECENT = 4  # how many of the newest reels count as "just used"


@lru_cache(maxsize=1)
def table() -> dict:
    return json.loads((ROOT / "shared" / "type-kits.json").read_text(encoding="utf-8"))


def grade_filter(grade: str | None) -> str:
    """The ffmpeg filter of a grade; "" for the house grade or an unknown name."""
    return next((g["filter"] for g in table()["grades"] if g["id"] == grade), "")


def grade_lut(grade: str | None) -> tuple[str, float] | None:
    """The colour preset (studio.lut) a grade is made of, with its strength; None for a filter grade or the house look."""
    g = next((g for g in table()["grades"] if g["id"] == grade), None)
    return (g["lut"], float(g.get("strength", 1.0))) if g and g.get("lut") else None


def grade_natural(grade: str | None) -> bool:
    """"As it was filmed": light evened gently, and no dark corners, no grain, no shade over the lower half (src/Story.tsx).
    It is never drawn (weight 0): a person chooses it, and a standing camera's films have it (31 Dec 2026: over nineteen days
    of snow the usual look came out grey)."""
    return any(g["id"] == grade and g.get("natural") for g in table()["grades"])


def recent(n: int = RECENT) -> list[dict]:
    """The style fields of the n newest reels (by file time), newest first."""
    from studio.projects import kept_projects

    return [{k: r.get(k) for k in FIELDS} for r in kept_projects(newest=n)]


def pick(rng, recent_styles: list[dict] | None = None, chance: dict | None = None) -> dict:
    """One of each (typeKit, palette, motion, ending, grade), weighted, seeded by rng; a value one of the recent reels used gets a
    quarter of its weight. chance: a dict that gets the chance each drawn value had. Night and fire themes keep the house grade (their dark is graded by the house look)."""
    used = recent_styles or []
    out = {}
    for field, key in FIELDS.items():
        rows = table()[key]
        weights = [float(r.get("weight", 1)) * (0.25 if any(u.get(field) == r["id"] for u in used) else 1.0) for r in rows]
        out[field] = rng.choices([r["id"] for r in rows], weights=weights, k=1)[0]
        if chance is not None:
            chance[field] = sum(w for r, w in zip(rows, weights) if r["id"] == out[field]) / sum(weights)
    return out
