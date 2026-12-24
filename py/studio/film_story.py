"""
FILE: py/studio/film_story.py
PURPOSE: An app film that explains: one feature step by step, or a tour of several. A person or an AI writes the scenes;
         this turns them into the same kind of storyboard as studio.film, timed to the voice.
OVERVIEW: check(kit, stories) -> the stories, cleaned, or what is wrong with them in plain words.
          board(...) -> the film. A scene shows a picture or recording of the kit and may press or type on it: the pointer
          goes to `at`, the picture changes to `to`, and the camera settles on `look`, where the result is.
DEPENDENCIES: studio.film (beats, colours, cuts), shared/film-language.json
USAGE: from studio import film_story; film_story.board(story, pics, direction, colors, preset, fps, end, said, limit)
NOTES: An action needs the screen before and the screen after it: a press that changes nothing is not shown as one.
       Typed text is the real text of the second picture, uncovered from the left, so it can never say something else.
"""
from __future__ import annotations

import math
import random
import re

from studio import film

KINDS = ("feature", "tour", "teaser")
DO = ("tap", "type", "look")
AS = ("app", "full", "words", "pile", "wall", "storm", "roll")
MANY = ("pile", "wall", "storm")  # several pictures at once: prints on a table, a wall of screens, pieces flying past
ID = re.compile(r"^[a-z0-9]+(?:-[a-z0-9]+)*$")
MOST = {"stories": 8, "scenes": 16, "words": 60, "say": 220, "title": 60, "pics": 8, "others": 8}
WHOLE = {"x": 0.0, "y": 0.0, "w": 1.0, "h": 1.0}
TEMPO = {"en": 14.0, "ja": 6.0}  # letters a second, for a line that is only read


def _box(v, where: str, wrong: list[str]) -> dict | None:
    if v is None:
        return None
    try:
        x, y, w, h = (float(v[k]) for k in ("x", "y", "w", "h"))
    except (TypeError, KeyError, ValueError):
        wrong.append(f"{where} must be {{x, y, w, h}}, each from 0 to 1 of the picture")
        return None
    if not (0 <= x < 1 and 0 <= y < 1 and 0.01 <= w <= 1 and 0.005 <= h <= 1 and x + w <= 1.001 and y + h <= 1.001):
        wrong.append(f"{where} is outside the picture")
        return None
    return {k: round(n, 4) for k, n in (("x", x), ("y", y), ("w", w), ("h", h))}


def _scene(v, where: str, screens: dict, clips: dict, wrong: list[str]) -> dict:
    if not isinstance(v, dict):
        wrong.append(f"{where} must be an object")
        return {}
    known = ("pic", "to", "do", "at", "look", "words", "say", "as", "from", "sec", "speed", "hold", "lift", "pics", "others")
    wrong += [f"{where}.{k} is not a field of a scene ({', '.join(known)})" for k in v if k not in known]
    out: dict = {}
    for k in ("words", "say"):
        text = re.sub(r"\s+", " ", str(v.get(k) or "")).strip()
        if len(text) > MOST[k]:
            wrong.append(f"{where}.{k} is {len(text)} letters; at most {MOST[k]}")
        if text:
            out[k] = text
    for k in ("pic", "to"):
        if v.get(k):
            out[k] = str(v[k])
            if out[k] not in screens and (k == "to" or out[k] not in clips):
                wrong.append(f"{where}.{k}: there is no {'picture' if k == 'to' else 'picture or recording'} called {out[k]} in this app")
    for k, allowed in (("do", DO), ("as", AS)):
        if v.get(k):
            out[k] = str(v[k])
            if out[k] not in allowed:
                wrong.append(f"{where}.{k} must be one of {', '.join(allowed)}")
    for k in ("at", "look"):
        if box := _box(v.get(k), f"{where}.{k}", wrong):
            out[k] = box
    for k, lo, hi in (("from", 0, 600), ("sec", 0.5, 30), ("speed", 0.5, 8), ("hold", 0, 5)):
        if v.get(k) is not None:
            if isinstance(v[k], bool) or not isinstance(v[k], (int, float)) or not lo <= v[k] <= hi:
                wrong.append(f"{where}.{k} must be a number from {lo} to {hi}")
            else:
                out[k] = round(float(v[k]), 2)
    if box := _box(v.get("lift"), f"{where}.lift", wrong):
        out["lift"] = box
    if v.get("pics") is not None:
        out["pics"] = [str(x) for x in v["pics"]] if isinstance(v["pics"], list) else []
        gone = [x for x in out["pics"] if x not in screens]
        if gone or not 2 <= len(out["pics"]) <= MOST["pics"]:
            wrong.append(f"{where}.pics: 2 to {MOST['pics']} pictures of this app{', not ' + ', '.join(gone) if gone else ''}")
    if v.get("others") is not None:
        out["others"] = [re.sub(r"\s+", " ", str(x)).strip()[:30] for x in v["others"]] if isinstance(v["others"], list) else []
        if not 3 <= len([x for x in out["others"] if x]) == len(out["others"]) <= MOST["others"]:
            wrong.append(f"{where}.others: 3 to {MOST['others']} short lines")
    if out.get("as") in MANY and not out.get("pics"):
        wrong.append(f"{where}: {out['as']} needs pics, the pictures to show")
    if out.get("as") == "roll" and not out.get("others"):
        wrong.append(f"{where}: roll needs others, the lines that run past")
    if not out.get("pic") and out.get("as") not in ("words", "roll", *MANY):
        out["as"] = "words"
    if out.get("as") in ("words", "roll", *MANY) and not out.get("words"):
        wrong.append(f"{where} has no picture, so it needs words" if out["as"] == "words" else f"{where} needs words")
    if out.get("do") in ("tap", "type"):
        if not out.get("at"):
            wrong.append(f"{where}: say where it is pressed or typed (at)")
        if not out.get("to") and out.get("pic") not in clips:
            wrong.append(f"{where}: an action needs the screen that comes after it (to)")
    return out


def check(kit: dict, stories) -> tuple[list[dict], list[str]]:
    """The stories as they are kept, and everything that is wrong with them."""
    wrong: list[str] = []
    if not isinstance(stories, list):
        return [], ["stories must be a list of {id, kind, title, scenes}"]
    if len(stories) > MOST["stories"]:
        wrong.append(f"At most {MOST['stories']} stories an app")
    screens = {s["id"]: s for s in kit.get("screens", []) if s.get("after")}
    clips = {r["id"]: r for r in kit.get("recordings", [])}
    out, had = [], set()
    for i, s in enumerate(stories[: MOST["stories"]]):
        where = f"stories[{i}]"
        if not isinstance(s, dict):
            wrong.append(f"{where} must be an object")
            continue
        sid, kind = str(s.get("id") or ""), str(s.get("kind") or "feature")
        if not ID.match(sid) or len(sid) > 30 or sid in had:
            wrong.append(f"{where}.id must be short, of its own, in lowercase letters, digits and single dashes")
        had.add(sid)
        if kind not in KINDS:
            wrong.append(f"{where}.kind must be one of {', '.join(KINDS)}")
        scenes = s.get("scenes") if isinstance(s.get("scenes"), list) else []
        if not 1 <= len(scenes) <= MOST["scenes"]:
            wrong.append(f"{where} needs 1 to {MOST['scenes']} scenes")
        end = s.get("end") if isinstance(s.get("end"), dict) else {}
        out.append({"id": sid, "kind": kind, "title": re.sub(r"\s+", " ", str(s.get("title") or sid)).strip()[: MOST["title"]],
                    "scenes": [_scene(x, f"{where}.scenes[{n}]", screens, clips, wrong) for n, x in enumerate(scenes[: MOST["scenes"]])],
                    **({"end": {k: re.sub(r"\s+", " ", str(end[k])).strip()[: MOST["say" if k == "say" else "words"]] for k in ("say", "words") if end.get(k)}} if end.get("say") or end.get("words") else {})})
    return out, wrong


def phrases(text: str, lang: str, wide: bool) -> list[str]:
    """A spoken line in pieces short enough to be read under the picture, broken where it breathes."""
    most = (22 if wide else 18) if lang == "ja" else (46 if wide else 36)
    out: list[str] = []
    for part in re.findall(r"[^、。！？]+[、。！？]*|[、。！？]+" if lang == "ja" else r"\S.*?(?:[.!?,;:](?=\s|$)|$)", text):
        part = part.strip()
        if out and len(out[-1]) + len(part) + 1 <= most:
            out[-1] += part if lang == "ja" else " " + part
            continue
        if len(part) <= most:
            out.append(part)
            continue
        out += [film.spoken(x.split("\n"), lang) for x in film.wrap(part, math.ceil(len(part) / most * 1.15), lang, most)]
    return [x for x in out if x]


def _subs(text: str, sec: float, start: float, fps: float, lang: str, wide: bool) -> list[dict]:
    bits = phrases(text, lang, wide)
    total, at, out = sum(map(len, bits)) or 1, start, []
    for x in bits:
        n = sec * len(x) / total
        out.append({"text": x, "at": round(at * fps), "to": round((at + n) * fps)})
        at += n
    if out:
        out[-1]["to"] += round(0.3 * fps)
    return out


def board(story: dict, pics: dict[str, dict], d: dict, colors: list[dict], p: dict, fps: float, app: dict, end: dict,
          said: dict[str, float] | None = None, limit: float = 0.0) -> dict:
    """The film. pics: each picture and recording by its id: {"src", "w", "h", "device", "clip"? (its seconds)}. app: {name, tagline}."""
    lang, wide = d["lang"], p["width"] > 1.2 * p["height"]
    b = film._Board(d, colors, fps, random.Random(d["seed"]))
    said = said or {}
    ground = colors[0]
    steps = [i for i, s in enumerate(story["scenes"]) if s.get("do") in ("tap", "type")]
    numbered = story["kind"] == "feature" and len(steps) > 1
    last: dict | None = None

    def picture(pid: str, s: dict | None = None) -> dict:
        x = pics[pid]
        out = {"src": x["src"], "w": x["w"], "h": x["h"], "crop": dict(WHOLE)}
        if x.get("clip") and s is not None:
            start, rate = min(s.get("from", 0.0), max(0.0, x["clip"] - 0.5)), s.get("speed", 1.0)
            run = min(s.get("sec") or x["clip"], x["clip"] - start)
            out.update(clip=max(1, math.floor(run / rate * fps)), start=round(start * fps), rate=rate)
        return out

    for i, s in enumerate(story["scenes"]):
        words, say, do = s.get("words", ""), s.get("say", ""), s.get("do", "")
        clip = pics.get(s.get("pic", ""), {}).get("clip")
        voice = said.get(say, 0.0)
        told = voice or (len(say) / TEMPO[lang] if say else 0.0)
        least = {"tap": 3.4, "type": 3.8}.get(do, 2.6) + (0.9 if s.get("lift") else 0.0)  # the lifted part is there to be read
        lead = 0.12
        run = min(s.get("sec") or clip, clip - min(s.get("from", 0.0), clip - 0.5)) / s.get("speed", 1.0) if clip else 0.0
        sec = max(least, told + 0.55 if say else 0.0, film.read_time([words]) if words else 0.0, run) + s.get("hold", 0.0)
        beats = max(2, math.ceil(sec * fps / b.beat - 0.1))
        per = (10 if wide else 9) if lang == "ja" else (15 if wide else 17)
        common = {"lines": film.wrap(words, 3, lang, per) if words else [], "say": say, "sub": _subs(say, told, lead, fps, lang, wide and s.get("as") in ("full", "words", "roll", *MANY)) if say else []}  # beside a phone the lines are shorter
        if s.get("as") == "words":
            b.add("type", beats, b.paint(), **{**common, "lines": film.wrap(words, 4, lang, 7 if lang == "ja" else 12)}, big=False)
            last = None
            continue
        if s.get("as") == "roll":
            b.add("roll", max(beats, 5), b.paint(), **{**common, "lines": film.wrap(words, 3, lang, 7 if lang == "ja" else 13)}, roll=s["others"], hits=[round(b.beat * 2)])
            last = None
            continue
        if s.get("as") in MANY:
            many = [picture(x) for x in s["pics"]]
            b.add(s["as"], beats, b.paint(), **common, pics=many, hits=[round(b.beat * 0.5 * k) for k in range(len(many))])
            last = None
            continue
        first = picture(s["pic"], s)
        if s.get("as") == "full":
            a = s.get("at") or WHOLE
            z = s.get("look") or a
            b.add("macro", beats, b.paint(), pics=[first], cam=[{"at": 0, "rect": a, "z": 1.0}, *([{"at": round(b.beat * beats * 0.45), "rect": z, "z": 1.0}] if z != a else [])],
                  how="tabs" if d["words"] == "tabs" else "mark", **{k: v for k, v in common.items()}, high=True)
            last = None
            continue
        shot = {"pics": [first], "device": pics[s["pic"]]["device"], "cam": [], "enter": last is None, **common}
        dur = beats * b.beat
        if numbered and i in steps:
            shot["step"] = steps.index(i) + 1
        here, there = s.get("at"), s.get("look")
        if do in ("tap", "type") and here:
            # The pointer arrives while the line names the thing, and the result has the rest of the scene.
            at = round(min(dur * (0.4 if do == "tap" else 0.3), dur - 1.5 * fps))
            length = round(min(1.3 * fps, dur * 0.3)) if do == "type" else 0
            shot["act"] = {"kind": do, "rect": here, "at": at, "len": length}
            shot["cam"] = [{"at": 0, "rect": WHOLE if last is None else here, "z": 1.0}, *([{"at": round(0.35 * fps), "rect": here, "z": 1.0}] if last is None else [])]
            if s.get("to"):
                shot["pics"].append(picture(s["to"]))
                shot["cam"].append({"at": at + length + round(0.3 * fps), "rect": there or WHOLE, "z": 1.0})
            elif there:
                shot["cam"].append({"at": at + round(0.4 * fps), "rect": there, "z": 1.0})
        else:
            shot["cam"] = [{"at": 0, "rect": here or WHOLE, "z": 1.0}, *([{"at": round(min(dur * 0.42, 1.1 * fps)), "rect": there, "z": 1.0}] if there else [])]
        if s.get("lift"):  # the part that matters comes off the screen, once the camera has settled on it
            shot["lift"] = {"rect": s["lift"], "at": min(shot["cam"][-1]["at"] + round(0.75 * fps), round(dur - 1.2 * fps))}
        same = last is not None and last["device"] == shot["device"]
        if same and last["pics"][-1]["src"] != first["src"]:
            shot["prev"] = {"pic": last["pics"][-1], "rect": last["cam"][-1]["rect"], "end": last["dur"] - 1}
        shot["enter"] = not same
        # A wide frame has room: the phone crosses to the other side, and the ground takes a new colour behind it.
        roomy = wide and first["h"] > first["w"]
        if roomy:
            shot["side"] = -last.get("side", -1) if same else 1
            if same:
                shot["was"] = {"side": last.get("side", 1), "paint": last["paint"]}
        last = b.add("demo", beats, b.paint() if roomy else ground, {"how": "hard", "frames": 0, "way": 1} if same else None, **shot)
    closing = (story.get("end") or {}).get("say") or end["say"]
    n = max(5, math.ceil(max(said.get(closing, 0.0) + 0.7, 3.2) * fps / b.beat))
    ending = d.get("ending") or "icon"
    around = [picture(x) for x in dict.fromkeys(s.get("to") or s.get("pic") for s in story["scenes"] if s.get("pic") and s.get("as") != "full") if x in pics and not pics[x].get("clip")]
    if ending in ("pieces", "phone") and not around:
        ending = "icon"
    b.add("end", n, ground, b.cut(big=True), pics=around[-1:] if ending == "phone" else around[:4] if ending == "pieces" else [], ending=ending, lines=[app["name"]], how=d["words"], say=closing,
          hits=[round(b.beat * k) for k in range(3)])
    total = b.at * b.beat / fps
    if (p.get("minSec") or 0) + 0.2 > total:
        b.reach((p["minSec"] + 0.2) * fps / b.beat)
    if limit and total > limit:
        raise ValueError(f"This story takes {total:.0f} s and {p['label']} allows {limit:.0f} s. Make the lines shorter, or take a scene out.")
    kinds = film.LANG["type"][lang][d["type"]]
    return {"bpm": d["bpm"], "beat": round(b.beat, 4), "shots": b.shots, "durationInFrames": b.shots[-1]["from"] + b.shots[-1]["dur"], "lang": lang, "seed": d["seed"],
            "type": {k: kinds.get(k) for k in ("display", "weight", "body", "track", "lead", "upper")}, "pattern": d["pattern"], "texture": d["texture"], "paints": colors[:6], "story": story["id"]}
