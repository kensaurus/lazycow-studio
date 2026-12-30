"""
FILE: py/studio/whole.py
PURPOSE: What only shows when a script is seen as a whole: a plain colour at the end of a film full of pictures, an end
         picture from another season than the words, and scenes that all stand the same way (the look of a slideshow).
OVERVIEW: look(script, media, rows) -> [warning]; media and rows are what studio.explainer.check already read.
          Each is advice. A script that names several seasons is about the year, so its end picture may be from any of them.
DEPENDENCIES: studio.drawn (how large a drawn thing is), studio.brand (north or south of the equator)
USAGE: from studio import whole; warnings.extend(whole.look(script, media, rows))
"""
from __future__ import annotations

import re

from studio import lesson

SEASONS = {  # the words that name one, and the months a picture of it may be from (a month on either side is still right)
    "winter": (r"雪|冬|霜|氷点下|つらら|しもやけ|\bsnow|\bwinter|\bfrost", {11, 12, 1, 2, 3, 4}),
    "spring": (r"春|桜|雪解け|\bspring\b|\bblossom", {2, 3, 4, 5, 6}),
    "summer": (r"夏|猛暑|蝉|\bsummer", {5, 6, 7, 8, 9}),
    "autumn": (r"秋|紅葉|落ち葉|\bautumn|\bfall colou?rs", {8, 9, 10, 11, 12}),
}
SAME = 4  # this many scenes alike, and not one other between the first and the end


def _south() -> bool:
    """No place written down: the north, as studio.library reads months."""
    from studio.brand import home_place

    return float((home_place() or {}).get("lat") or 0) < 0


def _pictured(s: dict) -> bool:
    return bool(s.get("src")) or s.get("kind") == "draw" or any(isinstance(s.get(k), dict) and s[k].get("src") for k in ("left", "right"))


def named(script: dict) -> tuple[set[str], set[str]]:
    """The seasons a script names at all, and the ones it is about: in its title, its first or its last scene, or in two scenes. A study done one summer,
    told in one line, does not make a summer film."""
    scenes = [s for s in script.get("scenes") or [] if isinstance(s, dict)]
    lines = [str(script.get("title") or "")] + [" ".join(str(s.get(k) or "") for k in ("ja", "en", "say")) for s in scenes]
    has = {k: [i for i, t in enumerate(lines) if re.search(rx, t, re.I)] for k, (rx, _) in SEASONS.items()}
    return {k for k, at in has.items() if at}, {k for k, at in has.items() if len(at) > 1 or set(at) & {0, 1, len(lines) - 1}}


def _stands(s: dict) -> tuple[float, float, float] | None:
    """Where the largest thing of a drawn scene stands, and its height in per cent of the picture."""
    from studio.drawn import _things, table

    best = None
    for o in _things(s):
        shape = table()["shapes"].get(o.get("is"))
        if shape and not o.get("to"):
            ys = [p[1] for p in shape["edge"]]
            tall = (max(ys) - min(ys)) * float(o.get("size") or 1) / 19.2
            if not best or tall > best[2]:
                best = (float(o["x"]), float(o["y"]) + (max(ys) + min(ys)) / 2 * float(o.get("size") or 1) / 19.2, tall)
    return best


def look(script: dict, media: list[dict], rows: dict) -> list[str]:
    scenes = [s for s in script.get("scenes") or [] if isinstance(s, dict)]
    if len(scenes) < 3:
        return []
    out, end = [], scenes[-1]
    at = f"scene {len(scenes)} ({end.get('kind')})"
    if end.get("kind") == "end" and not _pictured(end) and sum(map(_pictured, scenes[:-1])) > (len(scenes) - 1) / 2:
        out.append(f"{at}: a plain colour after a film of pictures looks unfinished; give it a picture (src)")
    said, about = named(script)
    if len(said) == 1 and about:
        season = next(iter(about))
        months = SEASONS[season][1] if not _south() else {(m + 5) % 12 + 1 for m in SEASONS[season][1]}
        for m in media:
            got = re.match(r"\d{4}-(\d\d)", str((rows.get(m["id"]) or {}).get("captured_at") or "")) if m["scene"] == len(scenes) - 1 else None
            if got and int(got[1]) not in months:
                out.append(f"{at}: the words are about {season}, and library id {m['id']} was taken in month {int(got[1])}; choose a picture of the season")
    middle = scenes[1:-1] if end.get("kind") == "end" else scenes[1:]
    kinds, clips = {s.get("kind") for s in middle}, {m["scene"] for m in media if m.get("kind") == "video"}
    drawn = [_stands(s) for s in scenes if s.get("kind") == "draw"]
    if len(middle) >= SAME and len(kinds) == 1 and not kinds & {"draw", *lesson.SCENES} and len(clips) < len(middle) / 2:
        out.append(f"scenes 2 to {len(middle) + 1}: all are \"{next(iter(kinds))}\", so they look alike; show one idea another way (a number, a pair, a drawn scene)")
    elif len(drawn) >= SAME and all(drawn) and all(max(d[k] for d in drawn) - min(d[k] for d in drawn) <= gap for k, gap in ((0, 8), (1, 8))) and max(d[2] for d in drawn) <= 1.35 * min(d[2] for d in drawn):
        out.append(f"{len(drawn)} drawn scenes have their largest thing at the same place and size; come closer in one, or move it to a side in another")
    return out
