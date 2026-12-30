"""
FILE: py/studio/templates.py
PURPOSE: A script from a template: the playful ones (guess, top three, this or that, two people texting, this + that) and the
         ones that teach a language (word of the day, one sound three words, say it after me…), beside the questions of
         studio.pull.
OVERVIEW: groups() and recipes() read shared/templates.json. make(req) puts the person's words into the template's scenes;
          example(recipe, learn, lang) is a finished set of words to start from. Nothing is saved here.
DEPENDENCIES: shared/templates.json, shared/tongues.json; studio.pull (line breaks, names, pictures), studio.lesson (how long
              a lesson scene needs).
USAGE: from studio import templates; templates.make({"recipe": "tones", "learn": "th", "lang": "en", "fields": {...}})
"""
from __future__ import annotations

import json
import re
import zlib
from functools import lru_cache

from studio import lesson
from studio.config import ROOT

_SLOT = re.compile(r"\{([a-z0-9]+)(?:\.([a-z]+))?(?:\|([ab]))?\}")
WORD = {"t": 60, "read": 60, "ja": 60}  # the parts of a taught word and the most letters of each


@lru_cache(maxsize=1)
def _data() -> dict:
    return json.loads((ROOT / "shared" / "templates.json").read_text(encoding="utf-8"))


def groups() -> list[dict]:
    return _data()["groups"]


def recipes() -> list[dict]:
    return _data()["recipes"]


def find(rid) -> dict | None:
    return next((r for r in recipes() if r["id"] == rid), None)


def tongues() -> list[dict]:
    """The languages a lesson can teach, with the names of their tones."""
    return [{"id": k, "name": v["name"], "say": v.get("say", ""), **({"tones": v["tones"]} if v.get("tones") else {})} for k, v in lesson.TONGUES.items()]


def example(recipe: dict, learn: str, lang: str) -> dict:
    """A finished set of words: the template's own for the taught language, the hints for a playful one."""
    if recipe["group"] != "language":
        return {k: f["hint"][lang] for k, f in recipe["fields"].items() if f.get("hint")}
    out = {}
    for k, v in (recipe.get("examples", {}).get(learn) or {}).items():
        out[k] = {"t": v["t"], "read": v["read"], "ja": v["means"][lang], **({"tones": v["tones"]} if v.get("tones") else {})} if "t" in v else v[lang]
    return out


def _clean(value, most: int) -> str:
    return re.sub(r"[ \t]+", " ", str(value or "")).strip()[:most] if isinstance(value, (str, int, float)) else ""


def _given(recipe: dict, fields, learn: str) -> dict:
    fields = fields if isinstance(fields, dict) else {}
    out = {}
    for k, f in recipe["fields"].items():
        v = fields.get(k)
        if f.get("type") == "word":
            v = v if isinstance(v, dict) else {"t": v}
            got = {p: _clean(v.get(p), n) for p, n in WORD.items()}
            known = (lesson.TONGUES.get(learn) or {}).get("tones") or {}
            tones = [x for x in v.get("tones") or [] if x in known][:8] if isinstance(v.get("tones"), list) else []
            out[k] = {**{p: x for p, x in got.items() if x}, **({"tones": tones} if tones else {})} if got["t"] else None
        else:
            out[k] = _clean(v, 120) or None
    return out


def _part(value, part: str | None):
    """What a slot stands for: the whole word, or the part of it that is asked for."""
    if value is None or part is None:
        return value
    if not isinstance(value, dict):
        return value
    if part == "says":
        return value.get("ja") or value.get("t") or ""
    keep = {"ask": ("t", "read"), "means": ("ja",), "plain": ("t", "read", "ja")}[part]
    return {k: value[k] for k in keep if value.get(k)}


def _fill(node, words: dict, tongue: str):
    """The template with the person's words in it. A slot that stands alone keeps its shape; None is left out of a list."""
    if isinstance(node, dict):
        return {k: _fill(v, words, tongue) for k, v in node.items() if k != "mix"}
    if isinstance(node, list):
        return [x for v in node if (x := _fill(v, words, tongue)) is not None]
    if not isinstance(node, str):
        return node
    if alone := _SLOT.fullmatch(node):
        name, part, who = alone.groups()
        got = _part(words.get(name), part)
        if who and got is not None:
            return {"who": who, **(got if isinstance(got, dict) else {"ja": got})}
        return got
    return _SLOT.sub(lambda m: tongue if m[1] == "tongue" else str(_part(words.get(m[1]), m[2] or "says") or ""), node)


def _worded(scene: dict) -> dict:
    """A plain line in a list or a side becomes the object a scene holds."""
    for key in ("options", "items", "parts"):
        if isinstance(scene.get(key), list):
            scene[key] = [{"ja": x} if isinstance(x, str) else x for x in scene[key]]
    if isinstance(scene.get("whole"), str):
        scene["whole"] = {"ja": scene["whole"]}
    return scene


def _head(text: str, room: tuple[float, int]) -> str:
    """The first line of a lesson scene, large: on two even lines before its letters get small."""
    from studio import pull

    return next((got for per in ((6.5, 8, 10) if room[0] < 13 else (11.5, 13.5, 15.5)) for got, fits in [pull._broken(text, (min(per, room[0]), room[1]))] if fits), pull._broken(text, room)[0])


def _skin(recipe: dict, scripts: list[dict]) -> dict:
    """The look, of those that suit this template, that the scripts here use least: two lessons made in a row differ."""
    used = [s.get("skin") for s in scripts]
    return {"skin": min(recipe["skins"], key=used.count)} if recipe.get("skins") else {}


def make(req: dict, find_picture=None, taken=None, goes_on=None) -> dict:
    """A whole script from one template and the person's words. Nothing is saved."""
    from studio import explainer, explainer_sound, pull
    from studio.brand import brand

    recipe = find(req.get("recipe"))
    if not recipe:
        raise ValueError(f"recipe: one of {', '.join(r['id'] for r in recipes())}")
    lang = "ja" if req.get("lang") == "ja" else "en"
    teaches = recipe["group"] == "language"
    learn = str(req.get("learn") or "") if teaches else ""
    if teaches and learn not in lesson.TONGUES:
        raise ValueError("Choose the language you teach first." if lang == "en" else "まず、教える言語を選んでください。")
    given = _given(recipe, req.get("fields"), learn)
    if gone := [f["label"][lang] for k, f in recipe["fields"].items() if not f.get("optional") and given[k] is None]:
        raise ValueError(("Still empty: " if lang == "en" else "まだ空です：") + ("; " if lang == "en" else "、").join(gone) + ("." if lang == "en" else ""))
    if short := [f["label"][lang] for k, f in recipe["fields"].items() if f.get("type") == "word" and given[k] and not given[k].get("ja")]:
        raise ValueError(("Say what it means: " if lang == "en" else "意味を書いてください：") + ("; " if lang == "en" else "、").join(short) + ("." if lang == "en" else ""))
    tongue = lesson.TONGUES[learn]["name"][lang] if learn else ""
    here = explainer.scripts() if taken is None else []
    taken = {s["slug"] for s in here} if taken is None else taken
    find_picture, goes_on = find_picture or pull.find_picture, goes_on or pull._goes_on
    head = next((v for k, v in given.items() if k in ("question", "open") and v), None)
    word = next((v for v in given.values() if isinstance(v, dict)), None)
    look = _clean(req.get("look"), 160) or (head if isinstance(head, str) and not teaches else "") or ""
    draft = {"scenes": [], **({"learn": {"lang": learn}} if learn else {}), "lang": lang, "voice": {"kind": "computer"}}
    for spec in recipe["scenes"]:
        text = spec["text"]
        if isinstance(text, dict) and "field" in text:
            text = given.get(text["field"]) or text["else"]
        said = _fill(text[lang] if isinstance(text, dict) else text, given, tongue) or ""
        src = find_picture(look, spec["sec"], bool(spec.get("look"))) if look and (spec.get("look") or spec.get("pic")) else None
        if spec.get("make"):
            scene = _worded(_fill(spec["make"], given, tongue))
            kind = scene["kind"]
            if spec["make"].get("mix"):  # the right one moves, always to the same place for the same words
                n = zlib.crc32(json.dumps(scene["options"], ensure_ascii=False).encode()) % len(scene["options"])
                scene["options"].insert(n, scene["options"].pop(0))
                scene["answer"] = n + 1
            if kind == "compare":
                for side in ("left", "right"):
                    scene[side]["ja"] = _head(scene[side]["ja"], (12.5, 2))
            scene["ja"] = (_head if lesson.is_lesson({"kind": kind}) else lambda *a: pull._broken(*a)[0])(said, explainer.SCENES[kind]["room"])
        else:
            kinds = spec["kinds"]
            kind, line = next(((k, b[0]) for k in kinds for b in [pull._broken(said, explainer.SCENES[k]["room"])] if b[1]), (kinds[-1], pull._broken(said, explainer.SCENES[kinds[-1]]["room"])[0]))
            scene = {"kind": kind, "ja": line}
        scene = {"kind": kind, "sec": spec["sec"], "ja": scene.pop("ja"), "en": "", **({"role": spec["role"]} if spec.get("role") else {}), **{k: v for k, v in scene.items() if k != "kind"}}
        if lesson.is_lesson(scene):  # as long as its words need
            need = lesson.least(scene, explainer_sound._guess({**draft, "scenes": [scene]}, scene))
            scene["sec"] = min(explainer.SCENE_SEC[1], max(spec["sec"], round(need * 2 + 0.49) / 2))
        if not src and draft["scenes"]:
            src = goes_on(draft["scenes"][-1].get("src"), scene["sec"])
        if src and "src" in explainer.SCENES[kind].get("media", {}):
            scene["src"] = src
        draft["scenes"].append(scene)
    short = explainer.SECONDS[0] - sum(s["sec"] for s in draft["scenes"])
    if short > 0:
        draft["scenes"][-1]["sec"] += round(short + 0.25, 1)
    draft["scenes"][-1]["lines"] = [n for n in (brand().get("name") if lang == "ja" else brand().get("nameEn") or brand().get("name"),) if n]
    plain = lambda t: pull._plain(t)  # noqa: E731
    heads = [f"{w['t']}{' (' + w['read'] + ')' if w.get('read') else ''} = {w['ja']}" for w in given.values() if isinstance(w, dict)]
    lines = heads or [plain(v) for k, v in given.items() if isinstance(v, str) and k not in ("press", "wrong1", "wrong2")]
    title = plain(head) if head else f"{word['t']} = {word['ja']}" if word else plain(draft["scenes"][0]["ja"])
    if learn and tongue.lower() not in title.lower():
        title = f"{title} | {tongue}"
    ask = plain(given.get("press") or "")
    body = "\n".join([plain(draft["scenes"][0]["ja"]), "", *lines, *(["", ask] if ask else [])])
    named = {"th": "thai", "ja": "japanese", "en": "english", "ko": "korean", "zh": "chinese", "vi": "vietnamese"}.get(learn, lesson.TONGUES[learn]["name"]["en"].lower() if learn else "")
    return {"slug": pull._name(title if not teaches else f"{named} {word['ja']}" if word and not pull._CJK.search(word["ja"]) else "", f"{recipe['id']}{'-' + learn if learn else ''}", taken),
            "title": f"{title[:90]} #Shorts", "recipe": recipe["id"], "accent": "#c8321f", **_skin(recipe, here), "music": "auto", **draft, "yt": body, "ig": body, "tags": [f"#learn{named}"] if named else []}
