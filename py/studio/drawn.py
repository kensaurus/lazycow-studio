"""
FILE: py/studio/drawn.py
PURPOSE: A moving drawing in an explainer (scene kind "draw"): what it may show, and everything wrong with one in plain words.
OVERVIEW: check(scene) -> errors. The names (skies, grounds, things, motions) stand in shared/drawings.json; src/drawn.tsx draws
          them. words(scene) -> the text standing in the drawing (bubbles, labels), for the fact guard.
          starts(scene) -> when something appears, so a sound can go with it (studio.explainer_sound.heard).
DEPENDENCIES: shared/drawings.json
USAGE: {"kind": "draw", "sec": 5, "ja": "...", "say": "...", "sky": "night", "ground": "snow", "things": [
          {"is": "hare", "x": 15, "y": 78, "do": "hop", "to": {"x": 80, "by": 3}},
          {"is": "bubble", "x": 60, "y": 45, "text": "こっち！", "at": 2}]}
NOTES: x and y are per cent of the frame; the title takes the top fifth and the captions the band from 78 to 86, so things
       that matter stand between. Checked before a render: an unknown name would be an empty picture.
"""
from __future__ import annotations

import json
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
