"""
FILE: py/studio/drawn.py
PURPOSE: A moving drawing in an explainer (scene kind "draw"): what it may show, and everything wrong with one in plain words.
OVERVIEW: check(scene) -> errors. The names (skies, grounds, things, motions) stand in shared/drawings.json; src/drawn.tsx draws
          them. words(scene) -> the text standing in the drawing (bubbles, labels), for the fact guard.
          starts(scene) -> when something appears, so a sound can go with it (studio.explainer_sound.heard).
          look(scene) -> warnings: words on a face, on a thermometer or on each other, off the frame, under the title or the
          captions, and a thing in front of somebody's face, each with a free place where there is one. The outlines come from
          shared/drawings.json "shapes", which scripts/drawing-shapes.mjs takes from the drawings themselves.
DEPENDENCIES: shared/drawings.json
USAGE: {"kind": "draw", "sec": 5, "ja": "...", "say": "...", "sky": "night", "ground": "snow", "things": [
          {"is": "hare", "x": 15, "y": 78, "do": "hop", "to": {"x": 80, "by": 3}},
          {"is": "bubble", "x": 60, "y": 45, "text": "こっち！", "at": 2}]}
NOTES: x and y are per cent of the frame; the title takes the top fifth and the captions the band from 78 to 86, so things
       that matter stand between. Checked before a render: an unknown name would be an empty picture.
"""
from __future__ import annotations

import json
import math
from functools import lru_cache

from studio.config import ROOT

TOP = 19  # per cent down: the title is above this
OUT = 40             # a thing may start or end this far outside the frame, to walk in or out
RANGES = {"size": (0.1, 6), "turn": (-1080, 1080), "at": (0, 10), "until": (0, 10), "n": (1, 40), "bend": (-60, 60), "stop": (0, 24), "over": (0.1, 10),
          "wide": (0, 80), "tall": (0, 100), "every": (0.3, 20), "value": (0, 24), "fade": (0, 1)}
FLAGS = ("flip", "lit", "bare", "face", "back")


@lru_cache(maxsize=1)
def table() -> dict:
    return json.loads((ROOT / "shared" / "drawings.json").read_text(encoding="utf-8"))


def _num(v) -> bool:
    return isinstance(v, (int, float)) and not isinstance(v, bool)


def _things(scene: dict) -> list[dict]:
    got = scene.get("things")
    return [t for t in got if isinstance(t, dict)] if isinstance(got, list) else []


def words(scene: dict) -> list[str]:
    return [t["text"] for t in _things(scene) if isinstance(t.get("text"), str) and t["text"].strip()]


def starts(scene: dict) -> list[float]:
    return sorted({round(float(t["at"]), 2) for t in _things(scene) if _num(t.get("at")) and t["at"] > 0})


def _place(where: str, box: dict, errors: list[str], need: bool = True) -> None:
    for k in ("x", "y"):
        v = box.get(k)
        if v is None and not need:
            continue
        if not _num(v) or not -OUT <= v <= 100 + OUT:
            errors.append(f"{where}.{k}: a number, 0 to 100 (per cent {'across' if k == 'x' else 'down'}; up to {OUT} outside to walk in)")


def _one_of(where: str, v, allowed, errors: list[str]) -> None:
    if v is not None and (not isinstance(v, str) or v not in allowed):
        errors.append(f"{where}: one of {', '.join(allowed)} (got {json.dumps(v, ensure_ascii=False)[:40]})")


def check(scene: dict) -> list[str]:
    t, errors = table(), []
    for k, name in (("sky", "skies"), ("ground", "grounds"), ("weather", "weathers")):
        _one_of(k, scene.get(k), t[name], errors)
    if scene.get("horizon") is not None and not (_num(scene["horizon"]) and 30 <= scene["horizon"] <= 100):
        errors.append("horizon: 30 to 100 (per cent down, where the ground begins)")
    look = scene.get("look")
    if look is not None:
        if not isinstance(look, dict) or not _num(look.get("zoom")) or not 0.5 <= look["zoom"] <= 4:
            errors.append('look: {"x": 50, "y": 60, "zoom": 1.6, "from": 1, "by": 1.5}, zoom from 0.5 to 4')
        else:
            _place("look", look, errors)
            for k, (lo, hi) in {"from": (0, 10), "by": (0.05, 10)}.items():
                if look.get(k) is not None and not (_num(look[k]) and lo <= look[k] <= hi):
                    errors.append(f"look.{k}: a number from {lo:g} to {hi:g}")
    things = scene.get("things")
    if not isinstance(things, list) or not 1 <= len(things) <= t["most"]:
        return [*errors, f"things: a list of 1 to {t['most']} things to draw"]
    sec = float(scene["sec"]) if _num(scene.get("sec")) else 10.0
    for i, o in enumerate(things, 1):
        at = f"things[{i}]"
        if not isinstance(o, dict):
            errors.append(f"{at}: not an object")
            continue
        if not isinstance(o.get("is"), str) or o["is"] not in t["things"]:
            errors.append(f"{at}.is: one of {', '.join(t['things'])} (got {json.dumps(o.get('is'), ensure_ascii=False)[:40]})")
            continue
        at = f"things[{i}] ({o['is']})"
        _place(at, o, errors)
        for k, (lo, hi) in RANGES.items():
            if o.get(k) is not None and not (_num(o[k]) and lo <= o[k] <= hi):
                errors.append(f"{at}.{k}: a number from {lo:g} to {hi:g}")
        for k in FLAGS:
            if o.get(k) is not None and not isinstance(o[k], bool):
                errors.append(f"{at}.{k}: true or false")
        _one_of(f"{at}.do", o.get("do"), t["motions"], errors)
        _one_of(f"{at}.mood", o.get("mood"), t["moods"], errors)
        _one_of(f"{at}.pose", o.get("pose"), t["poses"], errors)
        kinds = {"stream": t["bits"], "trail": t["prints"], "band": t["bands"]}.get(o["is"])
        if kinds:
            _one_of(f"{at}.of", o.get("of"), kinds, errors)
        elif o.get("of") is not None:
            errors.append(f"{at}.of: only a stream, a trail or a band is made of something; take it out")
        if o["is"] in t["text"] and not (isinstance(o.get("text"), str) and 0 < len(o["text"].strip()) <= 30):
            errors.append(f"{at}.text: its words, at most 30 letters")
        if o["is"] in t["whole"] and o["is"] != "band" and not isinstance(o.get("to"), dict):
            errors.append(f'{at}.to: where it goes, {{"x": 80, "y": 60}}')
        if isinstance(o.get("to"), dict):
            _place(f"{at}.to", o["to"], errors, need=False)
            for k, (lo, hi) in {"size": RANGES["size"], "turn": RANGES["turn"], "from": (0, 10), "by": (0.05, 10)}.items():
                if o["to"].get(k) is not None and not (_num(o["to"][k]) and lo <= o["to"][k] <= hi):
                    errors.append(f"{at}.to.{k}: a number from {lo:g} to {hi:g}")
        elif o.get("to") is not None:
            errors.append(f'{at}.to: {{"x": 80, "y": 60, "by": 1.5}}')
        if o.get("do") == "orbit" and not (isinstance(o.get("around"), dict) and _num(o["around"].get("x")) and _num(o["around"].get("y"))):
            errors.append(f'{at}.around: what it goes round, {{"x": 50, "y": 50}}')
        if o.get("back") is True and not isinstance(o.get("around"), dict):
            errors.append(f'{at}.around: what it turns its back to, {{"x": 50, "y": 50}}')
        if _num(o.get("at")) and o["at"] >= sec:
            errors.append(f"{at}.at: it appears at {o['at']:g} s, after the scene is over ({sec:g} s)")
        if o["is"] in t["text"] and _num(o.get("y")) and o["y"] < TOP and o.get("to") is None:
            errors.append(f"{at}.y: {o['y']:g} is under the title; put words at {TOP} or lower")
    if not errors and not moves(scene):
        errors.append("things: nothing moves. Give one of them to, do, at, or a stream")
    return errors


def moves(scene: dict) -> bool:
    return any(o.get("to") or o.get("do") or o.get("at") or o.get("is") in ("stream", "trail", "campfire", "candle", "lamp") for o in _things(scene))


# ---------- where things stand, before a render ----------
W, H = 1080, 1920
WORDS = ("label", "bubble")
READ = ("thermometer", "clock", "scale")  # things a viewer reads: words on them hide what they show
LONG = 0.8          # seconds: shorter than this is something passing by
CAPTIONS = (1496, 1600)  # px down: the spoken words, one row (src/Explainer.tsx)
SIT = 46            # px a sitting person's face is lower than a standing one's


def _ease(t: float) -> float:
    u = max(0.0, min(1.0, t))
    return u * u * (3 - 2 * u)


def _placed(o: dict, t: float) -> tuple[float, float, float, float]:
    """x and y in px, size and turn at t seconds (src/drawn.tsx placed, without the small bobbing)."""
    m, at = o.get("to") if isinstance(o.get("to"), dict) else {}, float(o.get("at") or 0)
    q = _ease((t - at - float(m.get("from", 0.3))) / max(0.05, float(m.get("by", 1.4)))) if m else 0.0
    x, y, size, turn = (float(o.get(k, d)) + (float(m.get(k, o.get(k, d))) - float(o.get(k, d))) * q for k, d in (("x", 50), ("y", 50), ("size", 1), ("turn", 0)))
    if o.get("do") == "orbit" and isinstance(o.get("around"), dict):
        a = (t - at) / float(o.get("every") or 3) * 2 * math.pi + math.radians(float(o.get("turn") or 0))
        x, y, turn = o["around"]["x"] + math.cos(a) * float(o.get("wide", 25)), o["around"]["y"] + math.sin(a) * float(o.get("tall", 10)), 0.0
    return x / 100 * W, y / 100 * H, size, turn


def _seen(scene: dict, t: float, sec: float) -> tuple[float, float, float]:
    """How the camera stands at t seconds: zoom, and the point it goes to (src/drawn.tsx paint). Words do not move with it."""
    k = scene.get("look")
    if not isinstance(k, dict):
        return 1 + 0.045 * t / max(0.1, sec), W / 2, H * 0.62
    return 1 + (float(k["zoom"]) - 1) * _ease((t - float(k.get("from", 0.2))) / float(k.get("by") or 1.6)), k["x"] / 100 * W, k["y"] / 100 * H


def _there(o: dict, t: float) -> bool:
    return float(o.get("at") or 0) <= t < float(o.get("until", 99)) and float(o.get("fade", 1)) >= 0.4


def _onto(o: dict, scene: dict, t: float, sec: float, points: list) -> list[tuple[float, float]]:
    """Points of a drawing, in its own pixels, as they stand on the screen."""
    x, y, size, turn = _placed(o, t)
    zoom, cx, cy = _seen(scene, t, sec)
    c, s, flip = math.cos(math.radians(turn)) * size, math.sin(math.radians(turn)) * size, -1 if o.get("flip") else 1
    return [(cx + (x + a * flip * c - b * s - cx) * zoom, cy + (y + a * flip * s + b * c - cy) * zoom) for a, b in points]


def _face(o: dict) -> list | None:
    """Middle and radius of its face, in its own pixels; None when it has none (now)."""
    shape = table()["shapes"].get(o.get("is")) or {}
    if not shape.get("face") or (shape.get("asked") and not (o.get("face") or o.get("mood") == "watch")) or (o.get("is") == "sun" and o.get("face") is False):
        return None
    a, b, r = shape["face"]
    return [a, b + (SIT if o.get("pose") == "sit" and o["is"] == "person" else 0), r]


def _box(o: dict, t: float) -> tuple[float, float, float, float]:
    """Left, top, right and bottom of a label or a bubble, in px."""
    from studio.explainer import text_em

    x, y, size, _ = _placed(o, t)
    px, rows = 58 * size, str(o.get("text") or "").split("\n")
    w, h = max(map(text_em, rows)) * px, len(rows) * 1.25 * px
    if o["is"] == "bubble":
        w, h = w + 1.24 * px, h + 0.6 * px
    return x - w / 2, y - h / 2, x + w / 2, y + h / 2


def _cut(shape: list, box: tuple) -> float:
    """The area of a convex outline that lies inside a box."""
    for axis, edge, keep in ((0, box[0], 1), (0, box[2], -1), (1, box[1], 1), (1, box[3], -1)):
        out = []
        for a, b in zip(shape, shape[1:] + shape[:1]):
            da, db = (a[axis] - edge) * keep, (b[axis] - edge) * keep
            if da >= 0:
                out.append(a)
            if (da >= 0) != (db >= 0):
                out.append(tuple(a[k] + (b[k] - a[k]) * da / (da - db) for k in (0, 1)))
        shape = out
        if len(shape) < 3:
            return 0.0
    return _area(shape)


def _area(shape: list) -> float:
    return abs(sum(a[0] * b[1] - b[0] * a[1] for a, b in zip(shape, shape[1:] + shape[:1]))) / 2


def _inside(shape: list, p: tuple) -> bool:
    turns = [(b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]) for a, b in zip(shape, shape[1:] + shape[:1])]
    return all(v >= 0 for v in turns) or all(v <= 0 for v in turns)


def _round(face: list) -> list[tuple[float, float]]:
    return [(face[0] + face[2] * k * math.cos(a), face[1] + face[2] * k * math.sin(a)) for k in (0.4, 0.95) for a in (i * math.pi / 4 for i in range(8))]


def _title(scene: dict) -> tuple[float, float, float, float]:
    """Where the title stands: it is as wide as its longest line, in the middle or, on a slab, at the left; both are kept free."""
    from studio.explainer import text_em

    rows = str(scene.get("ja") or "").replace("*", "").split("\n")
    px = max(66, min(92, 864 / max(1.0, *map(text_em, rows))))
    wide = max(map(text_em, rows)) * px + 76
    en = 14 + 48 * math.ceil(text_em(scene["en"]) * 38 / 940) if isinstance(scene.get("en"), str) and scene["en"].strip() else 0
    return 540 - wide / 2, 200, 540 + wide / 2, 210 + 36 + len(rows) * px * 1.28 + en


def _on(word: dict, scene: dict, t: float, sec: float) -> tuple[str, str] | None:
    """What a label or a bubble stands on at t seconds: (what, how to say it). None when it stands free."""
    box, names = _box(word, t), table()["things"]
    wide, tall = box[2] - box[0], box[3] - box[1]
    over = lambda b: min(box[2], b[2]) - max(box[0], b[0]) > 0.1 * wide and min(box[3], b[3]) - max(box[1], b[1]) > 0.15 * tall  # noqa: E731
    if box[0] < 14 or box[2] > W - 14:
        return "edge", "run off the side of the picture"
    if over(_title(scene)):
        return "title", "stand under the title"
    if str(scene.get("say") or "").strip() and over((140, CAPTIONS[0], W - 140, CAPTIONS[1])):
        return "captions", "stand under the captions"
    for o in _things(scene):
        if o is word or not _there(o, t):
            continue
        if o.get("is") in WORDS:
            if o.get("text") and over(_box(o, t)):
                return f"{o['is']}-{o['text']}", f"stand on 「{o['text']}」"
            continue
        shape = table()["shapes"].get(o.get("is"))
        if not shape:
            continue
        name, face = names[o["is"]]["en"], _face(o)
        if face and sum(box[0] <= x <= box[2] and box[1] <= y <= box[3] for x, y in _onto(o, scene, t, sec, _round(face))) >= 4:
            return o["is"], f"cover the face of the {name}"
        edge = _onto(o, scene, t, sec, shape["edge"])
        on = _cut(edge, box)
        if (o["is"] in READ and on > 0.12 * wide * tall) or on > 0.55 * max(1.0, _area(edge)):
            return o["is"], f"stand on the {name}" if o["is"] in READ else f"hide the {name}"
    return None


def _free(word: dict, scene: dict, times: list[float], sec: float) -> str:
    """The nearest place where these words stand free, in the script's own numbers."""
    if isinstance(word.get("to"), dict):
        return ""
    for d in range(3, 46, 3):
        for a in (i * math.pi / 8 for i in range(16)):
            x, y = round(word["x"] + d * math.cos(a)), round(word["y"] + d * math.sin(a) * W / H)
            if TOP <= y <= (76 if scene.get("say") else 88) and not any(_on({**word, "x": x, "y": y}, {**scene, "things": [o for o in _things(scene) if o is not word]}, t, sec) for t in times):
                return f"; x {x}, y {y} is free"
    return ""


def look(scene: dict) -> list[str]:
    """What stands on something it should not, for longer than a moment: said before a render, never a block."""
    if check(scene):
        return []
    sec, step, things = float(scene["sec"]) if _num(scene.get("sec")) else 4.0, 0.2, _things(scene)
    times, out = [round(i * step + 0.1, 2) for i in range(int(sec / step))], []
    for word in (o for o in things if o["is"] in WORDS):
        seen: dict[str, list] = {}
        for t in times:
            if _there(word, t) and (got := _on(word, scene, t, sec)):
                seen.setdefault(got[0], [got[1]]).append(t)
        if not seen:
            continue
        says, *when = max(seen.values(), key=len)
        if len(when) * step >= min(LONG, 0.6 * sec) and not (says.startswith("stand on 「") and any(f"「{word['text']}」" in x and says[10:-1] in x for x in out)):
            shown = [t for t in times if _there(word, t)]
            out.append(f"the words 「{word['text']}」 {says}{_free(word, scene, shown[::3], sec)}")
    for i, o in enumerate(things):
        face = _face(o)
        if not face:
            continue
        hidden: dict[str, int] = {}
        for t in times:
            if not _there(o, t):
                continue
            dots = [p for p in _onto(o, scene, t, sec, _round(face))]
            for n in things[i + 1:]:
                shape = table()["shapes"].get(n["is"])
                if shape and n["is"] != "ring" and _there(n, t) and sum(_inside(edge, p) for edge in [_onto(n, scene, t, sec, shape["edge"])] for p in dots) >= 7:
                    hidden[n["is"]] = hidden.get(n["is"], 0) + 1
            if str(scene.get("say") or "").strip() and sum(CAPTIONS[0] < y < CAPTIONS[1] and 200 < x < W - 200 for x, y in dots) >= 7:
                hidden[""] = hidden.get("", 0) + 1
        for name, n in hidden.items():
            if n * step >= LONG:
                whose = table()["things"][o["is"]]["en"]
                out.append(f"the {table()['things'][name]['en']} stands in front of the face of the {whose}; move one of them, or list the {whose} after it" if name
                           else f"the captions cover the face of the {whose}; move it up")
    return out
