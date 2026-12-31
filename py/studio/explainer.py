"""
FILE: py/studio/explainer.py
PURPOSE: Explainers as a video type: a script of scenes (facts, drawn graphics, a few library pictures) rendered with the
         Explainer-9x16 composition (src/Explainer.tsx) and handed to the SAME pipeline as every reel: one project per
         explainer (projects/<slug>.json with kind "explainer"), its render in renders/story-<slug>/ (manifest, hook.jpg,
         <slug>_9x16.mp4), a drafts row that a person approves, the network folders posting reads, the daily plan, perf.
OVERVIEW: check(script) -> errors and warnings in plain words (unknown kind, a field missing, a library id that is not
          there, a clip past the end of its file, text too long for its place on the page, the fact guard, and in the
          ranch workspace the campsite rule: nothing may suggest staying or sleeping indoors). parse_lib("lib:123@4+6")
          reads a library reference. stage(script, slug) cuts every picture from the library into
          public/explainer/<slug>/ (1080x1920 full, 1440x1080 card, 1440x648 pair), people-free check as a warning
          (person >= 0.05 or a face). check() also runs studio.facts: fact ids the script cites (the fact registry),
          every number on screen grounded in a cited fact, repeats across the other recent explainers, stock filler.
          draft(script) saves the script (<data>/explainers/scripts) and the project;
          add(folder) does that for every *.json in a folder. build(slug) renders, normalises to -14 LUFS, packages one
          folder per network (9:16 for each), writes the manifest and the drafts row ("rendered": a person approves).
          sheet(script) renders one still with every scene's settled frame (Explainer-Sheet), the preview before a render.
DEPENDENCIES: studio.reels (CHANNELS, DRAFTS, file_prefix, covers, verify), studio.sound (choose_music CC0/PDM, synth,
              credits), studio.remotion, studio.guard, studio.projects, studio.db, ffmpeg, Pillow
USAGE: python -m studio explainer check FILE... | add PATH [--render] [--queue URL] | build SLUG | sheet FILE|SLUG | list |
       facts [--check] | approve-checked [--dry]
NOTES: Skins (BL-184): a script may name "skin" (SKINS, shared/explainer-skins.json); without one, draft() draws the
       skin seen least around now (pick_skin: studio.novelty exposure kind "skin", a seeded draw among near-ties) and
       keeps it on the project (skin, skinDrawn), so a new render looks the same; stage() passes it to the composition.
       The script format is docs/handbook.md "Explainers" and SCENES below; a scene kind added to src/Explainer.tsx is
       added here too (test_explainer.py checks both lists agree). Only approved explainers are posted, as every reel
       (publish.assert_approved reads the same drafts row). Approving stays with a person unless they turn on Runs by
       itself › "Approve explainers that pass the fact check" (studio.live "explainers.approve", off by default): then
       approve_checked() approves, before each daily plan, only what why_not_approve() clears, and says why the rest wait.
"""
from __future__ import annotations

import hashlib
import json
import re
import shutil
import subprocess
import unicodedata
from datetime import datetime
from pathlib import Path

from studio import breaks, drawn, explainer_ja, finished, kana, lesson, mix, tells, trick, whole
from studio.config import DATA, RANCH, RANCH_BRAND, ROOT, ffmpeg_bin, own_dir, shelf
from studio.media import only_footage, taken

KIND = "explainer"
SCRIPTS = DATA / "explainers" / "scripts"
SHEETS = DATA / "explainers" / "sheets"
PUBLIC = own_dir(ROOT) / "public" / "explainer"
SLUG = re.compile(r"^[a-z0-9][a-z0-9-]{0,59}$")
APP = re.compile(r"^app:([a-z0-9][a-z0-9-]{0,39})/([a-z0-9][a-z0-9-]{0,59})$")  # a picture of an app added under App videos: app:<kit>/<screen id>
LIB = re.compile(r"^lib:(\d+)(?:@(\d+(?:\.\d+)?)\+(\d+(?:\.\d+)?))?$")
HEX = re.compile(r"^#[0-9a-fA-F]{6}$")
FPS = 30
SECONDS = (15, 60)  # the whole film: long enough to explain, short enough for Shorts and Reels
SCENE_SEC = (2.0, 10.0)
PERSON_MAX = 0.05  # the library's person score at or over this, or any face: said as a warning, never a block
# Picture sizes the composition shows each field at (cover and end fill the screen; a card is 4:3; a pair photo 2.2:1).
SHAPES = {"full": (1080, 1920), "card": (1440, 1080), "pair": (1440, 648), "half": (800, 1000), "screen": (900, 1950)}  # half: one side of an inout split
ICONS = ("tent", "car", "kotatsu", "laptop", "wifi", "shower", "fire", "star", "snowflake", "mountain", "mug", "sun", "moon",
         "toilet", "dumbbell", "parking")
MASCOT = (True, False, "tl", "tr", "bl", "br")
# How a closing picture is shown (src/Explainer.tsx BrightEnd). "shade" is the dark card every film had until 30 Dec 2026.
ENDINGS = ("page", "print", "stamp", "split", "shade")
TOD = ("morning", "day", "dusk", "night")  # a report scene's 朝 昼 夕 夜 mark
# Visual styles (BL-184): shared/explainer-skins.json, drawn by src/Explainer.tsx. A script names one ("skin"), or the
# studio draws the least-seen one around now (pick_skin), so explainers seen in the same weeks do not look alike.
SKIN_TABLE: dict = json.loads((ROOT / "shared" / "explainer-skins.json").read_text(encoding="utf-8"))
SKINS: tuple[str, ...] = tuple(SKIN_TABLE["skins"])
SKIN_TIE = 0.25  # exposures this close to the least-seen skin's count as a tie: the seeded draw picks among them

# Every scene kind: its required fields, its list (name, fewest, most) and where its words sit on the page.
# room = (em per written line, most lines) for the headline at its smallest size (src/Explainer.tsx fitSize: 72 %).
SCENES: dict[str, dict] = {
    "cover": {"need": (), "media": {"src": "full"}, "room": (13.3, 3)},  # no picture: the accent colour fills the screen
    "number": {"need": ("value",), "media": {"src": "full"}, "room": (15.6, 2)},
    "tally": {"need": ("count",), "room": (15.6, 2)},
    "checklist": {"need": ("items",), "list": ("items", 1, 4), "room": (17.3, 2)},
    "nogo": {"need": ("items",), "list": ("items", 1, 4), "room": (17.3, 2)},
    "card": {"need": ("src",), "media": {"src": "card"}, "room": (17.3, 2)},
    "route": {"need": ("from", "to"), "room": (17.3, 2)},
    "pair": {"need": ("left", "right"), "room": (17.3, 2)},
    "thermo": {"need": ("value",), "room": (17.3, 2)},
    "compare": {"need": ("left", "right"), "media": {"src": "full"}, "room": (17.3, 2)},
    "clock": {"need": ("hours",), "list": ("hours", 3, 6), "room": (17.3, 2)},
    "bars": {"need": ("bars",), "list": ("bars", 2, 5), "room": (17.3, 2)},
    "icons": {"need": ("items",), "list": ("items", 3, 6), "room": (17.3, 2)},
    "steps": {"need": ("steps",), "media": {"src": "full"}, "list": ("steps", 2, 4), "room": (17.3, 2)},
    "quote": {"need": (), "media": {"src": "full"}, "room": (13.4, 4)},  # number, quote, type, steps, compare and myth: footage behind the words when src is there
    # BL-184: seven more (research 29 Nov §4c). Every number they show is checked against the cited facts (studio.facts).
    "capacity": {"need": ("value", "of"), "room": (17.3, 2)},  # `of` slots fill one by one with a drawn icon, `value` of them
    "elevation": {"need": ("value",), "room": (15.6, 2)},  # a profile line climbs; a marker lands on the value
    "plan": {"need": ("pins",), "list": ("pins", 1, 6), "room": (17.3, 2)},  # a drawn site plan, numbered pins, a key under it
    "myth": {"need": ("myth", "fact"), "media": {"src": "full"}, "room": (17.3, 3)},  # the myth struck through, the fact stamped under it
    "type": {"need": (), "media": {"src": "full"}, "room": (9.0, 3)},  # kinetic type only: one big phrase, its weight animates in
    "report": {"need": ("src",), "media": {"src": "full"}, "room": (17.3, 2)},  # footage, its capture date, 朝昼夕夜 from the library
    "inout": {"need": ("left", "right"), "room": (17.3, 2)},  # a split: outside | inside, a photo or a drawn icon each side
    "screen": {"need": ("src",), "media": {"src": "screen"}, "room": (15.6, 2)},  # an app's screen, whole, under the words
    "draw": {"need": ("things",), "room": (13.0, 2)},  # a moving drawing with a few words on top (studio.drawn, src/drawn.tsx)
    "end": {"need": (), "media": {"src": "full"}, "room": (16.0, 2)},
}
SCENES.update(lesson.SCENES)  # a word, tones, say it after me, a quiz, a talk, building a word, a countdown (studio.lesson)
# Networks an explainer goes to: every network that takes a 9:16 file, and Bluesky (it shows vertical video too).
VERTICAL_TOO = ("bluesky",)
NOT_FOR = ("xiaohongshu", "gbp", "linkedin", "kensaurus", "zenn", "note")  # need words or shapes an explainer has not got


# ---------- reading a script ----------
def text_em(s: str) -> float:
    """Width of one written line in em: full-width (Japanese, Korean, and units such as ℃) 1, a mark over or under a letter 0,
    a space 0.3, anything else 0.56 (src/Explainer.tsx textEm)."""
    out = 0.0
    for c in str(s or "").replace("*", ""):
        o = ord(c)
        if o > 0x2FF and unicodedata.category(c)[0] == "M":
            continue
        out += 1.0 if (0x3000 <= o <= 0x9FFF or 0xFF00 <= o <= 0xFFEF or 0x2100 <= o <= 0x214F or 0xAC00 <= o <= 0xD7A3) else 0.3 if c == " " else 0.56
    return out


def parse_lib(ref) -> dict | None:
    """'lib:1246' -> {id: 1246}; 'lib:752@2+8' -> {id: 752, start: 2.0, len: 8.0};
    'app:my-app/home' -> {id: 'app:my-app/home'}; anything else -> None."""
    if APP.match(str(ref or "").strip()):
        return {"id": str(ref).strip()}
    m = LIB.match(str(ref or "").strip())
    if not m:
        return None
    out = {"id": int(m.group(1))}
    if m.group(2) is not None:
        out.update(start=float(m.group(2)), len=float(m.group(3)))
    return out


def _words(x) -> bool:
    return isinstance(x, dict) and isinstance(x.get("ja"), str) and bool(x["ja"].strip()) and isinstance(x.get("en", ""), str)


def _media_fields(scene: dict) -> list[tuple[str, str, str]]:
    """(label, ref, shape) for every picture a scene asks for."""
    spec = SCENES.get(scene.get("kind"), {})
    out = [(k, scene.get(k), shape) for k, shape in (spec.get("media") or {}).items() if scene.get(k) or k in spec["need"]]
    if scene.get("kind") in ("pair", "inout"):
        for side in ("left", "right"):
            if isinstance(scene.get(side), dict) and scene[side].get("src"):
                out.append((f"{side}.src", scene[side]["src"], "pair" if scene["kind"] == "pair" else "half"))
    return out


def _app_row(ref: str) -> dict | None:
    """The picture 'app:<kit>/<screen>' names, as a library row. None when the app or the picture is not there."""
    from studio import product

    kit, screen = APP.match(ref).groups()
    try:
        got = next((s for s in product.load_kit(kit)["screens"] if s["id"] == screen), None)
    except product.KitError:
        return None
    return {"id": ref, "path": str(product.HOME / kit / "files" / got["after"]["file"]), "kind": "photo", "art": bool(got.get("art"))} if got else None


def lib_rows(ids) -> dict[int, dict]:
    """The library rows for these ids: path, kind, duration, person score, faces. Read only."""
    ids = list(ids)  # read twice below: a generator was empty the second time, and every clip "not in the library"
    apps = {i for i in ids if isinstance(i, str)}
    found = {i: row for i in apps if (row := _app_row(i))}
    ids = sorted({int(i) for i in ids if i not in apps})
    if not ids:
        return found
    from studio.db import connect

    out: dict[int, dict] = {}
    with connect() as con:
        have_lib = bool(con.execute("SELECT name FROM sqlite_master WHERE type='table' AND name='library'").fetchone())
        q = ("SELECT a.id, a.path, a.kind, a.duration, a.width, a.height, a.captured_at" + (", l.person, l.faces, l.tod FROM assets a LEFT JOIN library l ON l.asset_id = a.id"
             if have_lib else ", NULL AS person, NULL AS faces, NULL AS tod FROM assets a") + f" WHERE a.id IN ({','.join('?' * len(ids))})")
        for r in con.execute(q, ids):
            out[int(r["id"])] = dict(r)
    return {**out, **found}


def _indoor_words() -> list[str]:
    """The campsite rule (ranch workspace only): words that would say people stay or sleep indoors. The ranch is a campsite
    with a kotatsu coworking lounge, not lodging: people sleep in their own tent or car; the lounge is for warming up and
    working. The list lives in the ranch overlay (shared/ranch/brand.json noIndoorStay)."""
    return [str(w) for w in (RANCH_BRAND.get("noIndoorStay") or []) if str(w).strip()] if RANCH else []


def _texts(script: dict) -> list[tuple[str, str]]:
    """(where, text) for every word the explainer shows or posts."""
    out = [(k, script[k]) for k in ("title", "yt", "ig", "bsky", "x") if isinstance(script.get(k), str)]
    for i, s in enumerate(script.get("scenes") or []):
        if not isinstance(s, dict):
            continue
        at = f"scene {i + 1} ({s.get('kind')})"

        def add(where, v):
            if isinstance(v, str):
                out.append((f"{at} {where}", v))
            elif isinstance(v, dict):
                for k in ("ja", "en", "value", "at"):
                    if isinstance(v.get(k), str):
                        out.append((f"{at} {where}.{k}", v[k]))
                if isinstance(v.get("label"), dict):
                    add(f"{where}.label", v["label"])
        for k in ("ja", "en", "say", "kicker", "big", "source", "note", "via", "by", "unit"):
            add(k, s.get(k))
        for j, text in enumerate(drawn.words(s)):
            add(f"things[{j + 1}].text", text)
        for where, text in lesson.texts(s):
            add(where, text)
        for k in ("label", "from", "to", "left", "right", "compare", "myth", "fact"):
            if isinstance(s.get(k), dict):
                add(k, s[k])
                for j, line in enumerate(s[k].get("items") or []):
                    add(f"{k}.items[{j + 1}]", line)
        for k in ("items", "hours", "bars", "steps", "pins"):
            for j, it in enumerate(s.get(k) or []):
                add(f"{k}[{j + 1}]", it)
        for j, line in enumerate(s.get("lines") or []):
            add(f"lines[{j + 1}]", line)
    return out


def _room(where: str, text: str, per_line: float, lines: int, errors: list[str]) -> None:
    """Too long for its place: more written lines than fit, or one line wider than the page at the smallest size."""
    rows = str(text or "").split("\n")
    if len(rows) > lines:
        errors.append(f"{where}: {len(rows)} lines, at most {lines} fit here (split the idea, or shorten it)")
    for row in rows:
        if text_em(row) > per_line + 1e-6:
            errors.append(f"{where}: 「{row.replace('*', '')}」 is too long for one line here (about {text_em(row):.0f} of {per_line:.0f} wide); "
                          "break it with \\n or say it shorter")


def head_errors(script: dict) -> list[str]:
    """What is wrong with a script's name, title, captions and tags."""
    errors: list[str] = []
    if not SLUG.match(str(script.get("slug") or "")):
        errors.append('slug: lowercase letters, digits and dashes, starting with a letter or digit (e.g. "winter-cold-101")')
    for k in ("title", "yt", "ig"):
        if not (isinstance(script.get(k), str) and script[k].strip()):
            errors.append(f'{k}: missing ({ {"title": "the video title on YouTube", "yt": "the YouTube description", "ig": "the Instagram and Facebook caption"}[k]})')
    if isinstance(script.get("title"), str) and len(script["title"]) > 100:
        errors.append(f"title: {len(script['title'])} characters; YouTube takes at most 100")
    tags = script.get("tags", [])
    if not isinstance(tags, list) or not all(isinstance(t, str) and t.strip() for t in tags):
        errors.append('tags: a list of words, e.g. ["冬キャンプ", "群馬"]')
    return errors


def word_errors(script: dict) -> list[str]:
    """What the fact guard and the project's own rules refuse in any word of a script."""
    from studio.guard import problems

    errors: list[str] = []
    for where, text in _texts(script):
        if text.count("*") % 2:
            errors.append(f"{where}: an odd number of * (each *marked* part needs one on both sides)")
        for p in problems(text):
            errors.append(f"{where}: the fact guard refuses it ({p.replace('banned:', 'a banned word: ')})")
        low = text.lower()
        for w in _indoor_words():
            if w.lower() in low:
                errors.append(f"{where}: 「{w}」 says people stay indoors; the lounge is for warming up and working, people sleep in their own tent or car")
    return errors


def music_errors(script: dict, music_ids: set[str] | None = None) -> list[str]:
    """What is wrong with the music a script asks for; [] when it can be played."""
    errors = []
    music = script.get("music", "auto")
    if not (music in ("auto", "made", "off") or (isinstance(music, dict) and isinstance(music.get("id"), str))):
        errors.append('music: "auto" (a CC0 or public-domain track from the audio library, or one written for it when there is none), "made" (always written for it), "off", or {"id": "<file name in the audio library>"}')
    elif isinstance(music, dict):
        if music_ids is None:
            from studio.sound import library

            music_ids = {t["id"] for t in library() if t["kind"] == "music" and t.get("license") in ("CC0", "PDM")}
        if music["id"] not in music_ids:
            errors.append(f"music: {music['id']} is not a CC0 or public-domain track in the audio library (Make › Audio lists them)")
    return errors


def check(script, lib: dict[int, dict] | None = None, music_ids: set[str] | None = None, *, facts: dict | None = None,
          others: list[dict] | None = None) -> dict:
    """Everything wrong with a script before anything renders. {ok, errors: [str], warnings: [str], seconds, slug, scenes,
    media: [{scene, field, id, shape, kind, start, len}], facts: [cited ids], sources: {scene number: auto source line},
    repeats: {facts, lines, opener}, pull: what makes a viewer stay and press (studio.pull.read), advice only}. lib: library rows by id (read from the catalog when None); music_ids: the audio
    library's music ids (read when None and the script names one); facts: the fact registry (studio.facts.registry()
    when None); others: the other recent explainers to count repeats in (studio.facts.recent() when None, [] for none)."""
    from studio import facts as fx

    errors: list[str] = []
    warnings: list[str] = []
    if not isinstance(script, dict):
        return {"ok": False, "errors": ["the script is not a JSON object ({ ... })"], "warnings": [], "seconds": 0, "slug": None, "scenes": 0, "media": [],
                "facts": [], "sources": {}, "repeats": {"facts": [], "lines": [], "opener": []}, "pull": {"parts": [], "good": 0, "of": 0, "opens": "none"}}
    if finished.is_finished(script):  # made elsewhere: studio.finished reads the film itself
        return finished.check(script, lib, facts=facts, others=others)
    if trick.is_trick(script):  # carried by one picture idea: studio.trick
        return trick.check(script, lib, facts=facts, others=others)
    slug = str(script.get("slug") or "")
    errors.extend(head_errors(script))
    if script.get("accent") is not None and not HEX.match(str(script["accent"])):
        errors.append('accent: a colour like "#c8321f"')
    if script.get("skin") not in (None, "", "auto") and script.get("skin") not in SKINS:
        errors.append(f'skin: one of {", ".join(SKINS)}, or leave it out (the studio picks the one seen least lately)')
    errors.extend(music_errors(script, music_ids))
    errors.extend(mix.errors(script))
    from studio import explainer_sound

    learn = script.get("learn")
    if learn is not None and not (isinstance(learn, dict) and learn.get("lang") in lesson.TONGUES):
        errors.append(f'learn: the language this film teaches, {{"lang": one of {", ".join(lesson.TONGUES)}}}')
    taught = lesson.tongue(script) if isinstance(script.get("scenes"), list) else ""
    for mine, theirs in zip((errors, warnings), explainer_sound.checks(script) if isinstance(script.get("scenes"), list) else ([], [])):
        mine.extend(theirs)
    if isinstance(script.get("yt"), str) and re.search(r"(^|\s)#\S", script["yt"]):
        warnings.append("yt: hashtags go in tags; the studio adds them under the description (here they would show twice)")
    scenes = script.get("scenes")
    media: list[dict] = []
    total = 0.0
    if not isinstance(scenes, list) or not scenes:
        errors.append("scenes: a list of scenes, from a cover to an end")
        scenes, script = [], {**script, "scenes": []}
    elif not 3 <= len(scenes) <= 12:
        errors.append(f"scenes: {len(scenes)}; an explainer has 3 to 12")
    for i, s in enumerate(scenes):
        at = f"scene {i + 1}"
        if not isinstance(s, dict):
            errors.append(f"{at}: not an object")
            continue
        kind = s.get("kind")
        spec = SCENES.get(kind)
        at = f"scene {i + 1} ({kind})"
        if not spec:
            errors.append(f"{at}: unknown kind; one of {', '.join(SCENES)}")
            continue
        sec = s.get("sec")
        if not isinstance(sec, (int, float)) or isinstance(sec, bool) or not SCENE_SEC[0] <= sec <= SCENE_SEC[1]:
            errors.append(f"{at}: sec must be a number of seconds, {SCENE_SEC[0]:g} to {SCENE_SEC[1]:g}")
        else:
            total += float(sec)
            if sec > (10 if lesson.is_lesson(s) else 7):  # the viewer thinks, listens and speaks in these
                warnings.append(f"{at}: {sec:g} s is long for one idea; viewers swipe on at about 6 s")
        if not (isinstance(s.get("ja"), str) and s["ja"].strip()):
            errors.append(f"{at}: ja (the words on screen) is missing")
        if s.get("en") is not None and not isinstance(s.get("en"), str):
            errors.append(f"{at}: en must be text")
        for f in spec["need"]:
            if s.get(f) in (None, "", []):
                errors.append(f"{at}: {f} is missing")
        if "list" in spec:
            name, lo, hi = spec["list"]
            got = s.get(name)
            if isinstance(got, list) and not lo <= len(got) <= hi:
                errors.append(f"{at}: {name} has {len(got)}; {lo} to {hi} fit")
        if i == 0 and kind not in ("cover", "draw") and kind not in lesson.SCENES:
            warnings.append(f"{at}: the first scene is usually the cover (its frame is what the feed shows)")
        if i == len(scenes) - 1 and kind != "end":
            warnings.append(f"{at}: the last scene is usually the end card")
        per, lines = spec["room"]
        _room(f"{at} ja", s.get("ja") or "", per, lines, errors)
        if isinstance(s.get("en"), str) and len(s["en"]) > 110:
            errors.append(f"{at} en: {len(s['en'])} characters; about 100 fit under the main line")
        if isinstance(s.get("kicker"), str) and len(s["kicker"]) > 44:
            warnings.append(f"{at} kicker: {len(s['kicker'])} characters; the end is cut off past about 42")
        if isinstance(s.get("source"), str) and text_em(s["source"]) > (60 if kind != "cover" else 54):
            errors.append(f"{at} source: too long for its two lines; keep the source short (who measured it, when)")
        if s.get("mascot") is not None and (kind not in ("cover", "end") or s["mascot"] not in MASCOT):
            errors.append(f'{at}: mascot is for the cover or end, true or a corner "tl", "tr", "bl", "br"')
        if s.get("ending") is not None and (kind != "end" or s["ending"] not in ENDINGS):
            errors.append(f'{at}: ending is for the end, one of {", ".join(ENDINGS)}')
        elif s.get("ending") not in (None, "shade") and not s.get("src"):
            errors.append(f"{at}: ending {s['ending']} shows a picture; give the end a src, or leave ending out")
        _check_kind(at, kind, s, errors, warnings)
        if lesson.is_lesson(s):
            errors.extend(lesson.check(at, s, taught, text_em))
        else:
            warnings.extend(kana.look(at, s))
        if kind == "draw":
            warnings.extend(f"{at}: {w}" for w in drawn.look(s))
        if isinstance(s.get("ja"), str):
            warnings.extend(f"{at}: the line breaks inside a phrase: {w}; break it where a reader pauses" for w in breaks.bad(s["ja"], SCENES.get(kind, {"room": (0, 0)})["room"][0]))
        for field, ref, shape in _media_fields(s):
            got = parse_lib(ref)
            if not got:
                errors.append(f'{at} {field}: pictures come from the library: "lib:<id>" for a photo, "lib:<id>@<start>+<seconds>" for a clip (got {json.dumps(ref, ensure_ascii=False)[:60]})')
                continue
            media.append({"scene": i, "field": field, "shape": shape, "sec": float(sec) if isinstance(sec, (int, float)) else 0.0, **got})
    if scenes and not SECONDS[0] <= total <= SECONDS[1]:
        errors.append(f"length {total:g} s; an explainer runs {SECONDS[0]} to {SECONDS[1]} s")
    errors.extend(word_errors(script))
    if media:
        rows = lib if lib is not None else lib_rows(m["id"] for m in media)
        for m in media:
            at = f"scene {m['scene'] + 1} {m['field']}"
            row = rows.get(m["id"])
            if not row:
                errors.append(f"{at}: {m['id']} is not a picture of an app here (Make › App videos)" if isinstance(m["id"], str)
                              else f"{at}: library id {m['id']} is not in the library (Footage › Library shows each clip's id)")
                continue
            m["kind"] = row.get("kind")
            if row.get("kind") == "photo" and "start" in m:
                errors.append(f"{at}: {m['id']} is a photo; write lib:{m['id']} without @start+seconds")
            if row.get("kind") == "video":
                dur = float(row.get("duration") or 0)
                start, length = m.get("start", 0.0), m.get("len", min(dur, m["sec"] + 1))
                m["start"], m["len"] = start, length
                if dur and start + length > dur + 0.05:
                    errors.append(f"{at}: {start:g}+{length:g} s runs past the end of the clip ({dur:.1f} s)")
                if length < m["sec"]:
                    warnings.append(f"{at}: the clip is {length:g} s for a {m['sec']:g} s scene; its last frame is held")
            if (row.get("person") or 0) >= PERSON_MAX or (row.get("faces") or 0) > 0:
                warnings.append(f"{at}: library id {m['id']} may show people (person {float(row.get('person') or 0):.2f}, faces {int(row.get('faces') or 0)}); "
                                "check the frame before approving")
            if row.get("path") and not Path(row["path"]).exists():
                errors.append(f"{at}: the file for library id {m['id']} cannot be read now (is its drive connected?)")
    if len(scenes) > 2:
        warnings.extend(whole.look(script, media, rows if media else {}))
        for field in ("title", "yt", "ig", "bsky", "x"):
            if isinstance(script.get(field), str) and not lesson.tongue(script) and (found := kana.sure(script[field])):
                warnings.append(f"{field}: reads like a children's book: {'; '.join(found[:4])}. Use the usual kanji")
    reg = fx.registry() if facts is None else facts
    if others is None:
        others = fx.recent(exclude=slug)
    found = fx.lint({**script, "scenes": scenes}, facts=reg, others=others)
    errors.extend(found["errors"])
    warnings.extend(found["warnings"])
    signs = tells.film(script)
    warnings.extend(tells.told(signs))
    filled = fx.with_sources({"scenes": [s if isinstance(s, dict) else {} for s in scenes]}, reg)["scenes"]
    sources = {i + 1: f["source"] for i, (s, f) in enumerate(zip(scenes, filled)) if isinstance(s, dict) and f.get("source") != s.get("source")}
    # warningsJa: the same warnings in the same order, for a page read in Japanese (an unknown one stays English).
    return {"ok": not errors, "errors": errors, "warnings": warnings, "warningsJa": [explainer_ja.ja(w) or w for w in warnings], "signs": signs, "seconds": round(total, 2), "slug": slug or None,
            "scenes": len(scenes), "media": media, "facts": fx.all_cited(script), "sources": sources, "repeats": found["repeats"],
            "pull": _pull(script, media, others)}


def _pull(script: dict, media: list[dict], others: list[dict]) -> dict:
    from studio import brand, pull

    own, first = brand.brand(), next((m for m in media if m["scene"] == 0), None)
    opens = next(iter(script.get("scenes") or []), None)
    moving = True if isinstance(opens, dict) and opens.get("kind") == "draw" else None if first and isinstance(first["id"], str) else bool(first) and first.get("kind") == "video"  # an app's picture cannot move
    return pull.read(script, others=others, names=[own.get("name"), own.get("nameEn"), str(own.get("handle") or "").lstrip("@"), *_app_names(media)], moving=moving)


def _app_names(media: list[dict]) -> list[str]:
    """What the apps on the pictures are called: in a project with several apps the brand is the app, not the project."""
    from studio import product

    out: set[str] = set()
    for kit in {m.group(1) for x in media if (m := APP.match(str(x["id"])))}:
        try:
            out.add(str((product.load_kit(kit).get("app") or {}).get("name") or ""))
        except product.KitError:
            pass
    return sorted(out - {""})


def _check_kind(at: str, kind: str, s: dict, errors: list[str], warnings: list[str]) -> None:
    num = lambda v: isinstance(v, (int, float)) and not isinstance(v, bool)  # noqa: E731
    if kind == "number" and not num(s.get("value")):
        errors.append(f"{at}: value must be a number")
    if kind == "draw":
        errors.extend(f"{at} {e}" for e in drawn.check(s))
    if s.get("say") is not None and not (isinstance(s["say"], str) and len(s["say"].strip()) <= 160):  # empty: the words on screen are read
        errors.append(f"{at}: say is the line the voice reads, at most 160 letters")
    if kind == "tally" and not (isinstance(s.get("count"), int) and 1 <= s["count"] <= 45):
        errors.append(f"{at}: count must be a whole number, 1 to 45")
    if kind in ("checklist", "nogo"):
        for j, it in enumerate(s.get("items") or []):
            if not _words(it):
                errors.append(f"{at} items[{j + 1}]: needs ja (and en)")
            else:
                _room(f"{at} items[{j + 1}]", it["ja"], 18.0, 1, errors)
    if kind == "card" and s.get("label") is not None:
        if not _words(s["label"]):
            errors.append(f"{at} label: needs ja (and en)")
        else:
            _room(f"{at} label", s["label"]["ja"], 23.0, 2, errors)
    if kind == "route":
        for k in ("from", "to"):
            if s.get(k) is not None and not _words(s[k]):
                errors.append(f"{at} {k}: needs ja (and en)")
            elif _words(s.get(k)):
                _room(f"{at} {k}", s[k]["ja"], 9.0 if k == "from" else 14.0, 1, errors)
    if kind == "pair":
        for k in ("left", "right"):
            v = s.get(k)
            if v is None:
                continue
            if not _words(v):
                errors.append(f"{at} {k}: needs ja (and en)")
                continue
            if not v.get("src") and v.get("icon") not in ICONS:
                errors.append(f"{at} {k}: a photo (src) or a drawn icon, one of {', '.join(ICONS)}")
            _room(f"{at} {k}", v["ja"], 22.0, 1, errors)
        if isinstance(s.get("left"), dict) and isinstance(s.get("right"), dict) and bool(s["left"].get("src")) != bool(s["right"].get("src")):
            errors.append(f"{at}: both sides a photo, or both a drawn icon")
    if kind == "thermo":
        if not num(s.get("value")):
            errors.append(f"{at}: value must be a number (degrees)")
        c = s.get("compare")
        if c is not None and not (isinstance(c, dict) and num(c.get("value"))):
            errors.append(f"{at} compare: {{\"value\": <number>, \"label\": {{\"ja\", \"en\"}}}}")
        for k, v in (("label", s.get("label")), ("compare.label", (c or {}).get("label") if isinstance(c, dict) else None)):
            if v is not None:
                if not _words(v):
                    errors.append(f"{at} {k}: needs ja (and en)")
                else:
                    _room(f"{at} {k}", v["ja"], 12.0 if c else 26.0, 2, errors)
        for k in ("min", "max"):
            if s.get(k) is not None and not num(s[k]):
                errors.append(f"{at}: {k} must be a number")
        if num(s.get("min")) and num(s.get("max")) and s["min"] >= s["max"]:
            errors.append(f"{at}: min must be under max")
    if kind == "compare":
        for k in ("left", "right"):
            v = s.get(k)
            if v is None:
                continue
            if not (_words(v) and isinstance(v.get("value"), str) and v["value"].strip()):
                errors.append(f'{at} {k}: {{"value": "1,444 m", "ja": ..., "en": ...}}')
                continue
            if text_em(v["value"]) > 7.5:
                errors.append(f"{at} {k}.value: 「{v['value']}」 is too wide to read big; at most about 7 characters")
            _room(f"{at} {k}", v["ja"], 12.5, 2, errors)
    if kind == "clock":
        prev = None
        for j, h in enumerate(s.get("hours") or []):
            if not (_words(h) and isinstance(h.get("at"), str) and re.match(r"^([01]?\d|2[0-3]):[0-5]\d$", h["at"])):
                errors.append(f'{at} hours[{j + 1}]: {{"at": "07:00", "ja": ..., "en": ...}}')
                continue
            _room(f"{at} hours[{j + 1}]", h["ja"], 13.0, 1, errors)
            if isinstance(h.get("en"), str) and len(h["en"]) > 30:
                warnings.append(f"{at} hours[{j + 1}] en: {len(h['en'])} characters; the end may be cut off past about 30")
            mins = int(h["at"].split(":")[0]) * 60 + int(h["at"].split(":")[1])
            if prev is not None and mins <= prev:
                warnings.append(f"{at} hours[{j + 1}]: {h['at']} is not after the hour before; the hand goes round to it")
            prev = mins
    if kind == "bars":
        bars = s.get("bars") or []
        room = {2: 13.0, 3: 10.0, 4: 8.4, 5: 7.2}.get(len(bars), 7.2)
        for j, b in enumerate(bars):
            if not (_words(b) and num(b.get("value"))):
                errors.append(f'{at} bars[{j + 1}]: {{"value": 12, "ja": ..., "en": ...}}')
                continue
            if b["value"] < 0:
                errors.append(f"{at} bars[{j + 1}]: bars grow up from zero; a temperature below zero is a thermo scene")
            _room(f"{at} bars[{j + 1}]", b["ja"], room, 2, errors)
        if bars and all(_words(b) and num(b.get("value")) for b in bars) and max(b["value"] for b in bars) <= 0:
            errors.append(f"{at}: at least one bar must be above zero")
    if kind == "icons":
        items = s.get("items") or []
        room = 15.0 if len(items) == 4 else 9.8
        for j, it in enumerate(items):
            if not _words(it) or it.get("icon") not in ICONS:
                errors.append(f"{at} items[{j + 1}]: {{\"icon\": one of {', '.join(ICONS)}, \"ja\": ..., \"en\": ...}}")
                continue
            _room(f"{at} items[{j + 1}]", it["ja"], room, 2, errors)
    if kind == "steps":
        for j, st in enumerate(s.get("steps") or []):
            if not _words(st):
                errors.append(f"{at} steps[{j + 1}]: needs ja (and en)")
            else:
                _room(f"{at} steps[{j + 1}]", st["ja"], 19.0, 2, errors)
    if kind == "quote" and isinstance(s.get("by"), str) and len(s["by"]) > 40:
        errors.append(f"{at} by: {len(s['by'])} characters; keep the attribution under 40")
    if kind == "capacity":
        of, val = s.get("of"), s.get("value")
        if not (isinstance(of, int) and not isinstance(of, bool) and 1 <= of <= 12):
            errors.append(f"{at}: of must be a whole number, 1 to 12 (the slots drawn)")
        elif not (isinstance(val, int) and not isinstance(val, bool) and 0 <= val <= of):
            errors.append(f"{at}: value must be a whole number, 0 to {of} (the slots filled)")
        if s.get("icon") is not None and s["icon"] not in ICONS:
            errors.append(f"{at}: icon is one of {', '.join(ICONS)}")
        if isinstance(s.get("unit"), str) and text_em(s["unit"]) > 3:
            errors.append(f"{at} unit: 「{s['unit']}」 is too wide beside the count; at most about 3 characters")
    if kind == "elevation":
        if not num(s.get("value")):
            errors.append(f"{at}: value must be a number (the height)")
        if s.get("base") is not None and not num(s["base"]):
            errors.append(f"{at}: base must be a number (where the line starts)")
        elif num(s.get("base")) and num(s.get("value")) and s["base"] >= s["value"]:
            errors.append(f"{at}: base must be under value; the line climbs to the value")
        for k, room in (("from", 12.0), ("to", 14.0)):
            if s.get(k) is not None and not _words(s[k]):
                errors.append(f"{at} {k}: needs ja (and en)")
            elif _words(s.get(k)):
                _room(f"{at} {k}", s[k]["ja"], room, 1, errors)
        shown = f"{s['value']:,}" if num(s.get("value")) else ""
        if text_em(shown + str(s.get("unit") or "m")) > 9:
            errors.append(f"{at}: 「{shown}{s.get('unit') or 'm'}」 is too wide to read big; at most about 8 characters")
    if kind == "plan":
        pins = s.get("pins") or []
        room = 15.0 if len(pins) <= 3 else 9.5
        for j, pin in enumerate(pins):
            if not _words(pin):
                errors.append(f'{at} pins[{j + 1}]: {{"ja": ..., "en": ..., "icon"?: one of {", ".join(ICONS[:4])}…, "x"?: 0-100, "y"?: 0-100}}')
                continue
            _room(f"{at} pins[{j + 1}]", pin["ja"], room, 1, errors)
            if pin.get("icon") is not None and pin["icon"] not in ICONS:
                errors.append(f"{at} pins[{j + 1}]: icon is one of {', '.join(ICONS)}")
            xy = [pin.get("x"), pin.get("y")]
            if any(v is not None for v in xy) and not all(num(v) and 0 <= v <= 100 for v in xy):
                errors.append(f"{at} pins[{j + 1}]: x and y together, each 0 to 100 (per cent across and down the plan), or neither")
            if isinstance(pin.get("en"), str) and len(pin["en"]) > (40 if len(pins) <= 3 else 22):
                warnings.append(f"{at} pins[{j + 1}] en: {len(pin['en'])} characters; the end may be cut off past about {40 if len(pins) <= 3 else 22}")
    if kind == "myth":
        for k in ("myth", "fact"):
            v = s.get(k)
            if v is None:
                continue
            if not _words(v):
                errors.append(f"{at} {k}: needs ja (and en)")
            else:
                _room(f"{at} {k}", v["ja"], 17.0, 2, errors)
                if isinstance(v.get("en"), str) and len(v["en"]) > 80:
                    errors.append(f"{at} {k}.en: {len(v['en'])} characters; about 70 fit under the main line")
    if kind == "type" and isinstance(s.get("en"), str) and len(s["en"]) > 60:
        errors.append(f"{at} en: {len(s['en'])} characters; under the big type keep it under 60")
    if kind == "report":
        if s.get("tod") is not None and s["tod"] not in TOD:
            errors.append(f"{at}: tod is one of {', '.join(TOD)} (or leave it out: the library says when the clip was shot)")
        if s.get("stamp") is not None and not isinstance(s["stamp"], bool):
            errors.append(f"{at}: stamp is true or false (the capture date in the corner)")
        if s.get("plain") is not None and not isinstance(s["plain"], bool):
            errors.append(f"{at}: plain is true or false (a drawing full screen, without the camcorder marks)")
    if kind == "inout":
        for k in ("left", "right"):
            v = s.get(k)
            if v is None:
                continue
            if not _words(v):
                errors.append(f"{at} {k}: needs ja (and en)")
                continue
            if not v.get("src") and v.get("icon") not in ICONS:
                errors.append(f"{at} {k}: a photo (src) or a drawn icon, one of {', '.join(ICONS)}")
            _room(f"{at} {k}", v["ja"], 10.0, 2, errors)
            items = v.get("items")
            if items is not None and not (isinstance(items, list) and all(isinstance(x, str) for x in items)):
                errors.append(f"{at} {k}.items: a list of short lines")
            elif isinstance(items, list):
                if len(items) > 3:
                    errors.append(f"{at} {k}.items: {len(items)}; at most 3 fit under each side")
                for j, line in enumerate(items):
                    _room(f"{at} {k}.items[{j + 1}]", line, 14.0, 1, errors)
        if isinstance(s.get("left"), dict) and isinstance(s.get("right"), dict) and bool(s["left"].get("src")) != bool(s["right"].get("src")):
            errors.append(f"{at}: both sides a photo, or both a drawn icon")
    if kind == "end":
        lines = s.get("lines")
        if lines is not None and not (isinstance(lines, list) and all(isinstance(x, str) for x in lines)):
            errors.append(f"{at} lines: a list of short lines")
        elif isinstance(lines, list):
            if len(lines) > 3:
                errors.append(f"{at} lines: {len(lines)}; at most 3 fit under the words")
            for j, line in enumerate(lines):
                _room(f"{at} lines[{j + 1}]", line, 30.0, 1, errors)


def beats_of(script: dict) -> list[dict]:
    """The explainer's words as reel beats (the overview's headline, word repeats, the Review card's words)."""
    out, t = [], 0.0
    scenes = [s for s in script.get("scenes") or [] if isinstance(s, dict)]
    for i, s in enumerate(scenes):
        sec = float(s.get("sec") or 0)
        kind = "hook" if i == 0 else "end" if i == len(scenes) - 1 and s.get("kind") == "end" else "line"
        ja = str(s.get("ja") or "").replace("*", "")
        if ja:
            out.append({"kind": kind, "ja": ja, "en": str(s.get("en") or ""), "startSec": round(t, 2), "endSec": round(t + sec, 2)})
        t += sec
    return out


def seconds_of(script: dict) -> float:
    return round(sum(float(s.get("sec") or 0) for s in script.get("scenes") or [] if isinstance(s, dict)), 2)


def _tags(script: dict) -> list[str]:
    return [t if t.startswith("#") else f"#{t}" for t in dict.fromkeys(str(x).strip() for x in script.get("tags") or [] if str(x).strip())]


# ---------- the skin (BL-184) ----------
def pick_skin(slug: str, led=None) -> str:
    """The skin people have seen least around now (studio.novelty exposure kind "skin", this explainer left out), drawn
    with a seed from the slug among the near-ties (within SKIN_TIE), so the same explainer always gets the same answer
    and explainers drafted together differ."""
    import random

    from studio import novelty

    led = novelty.ledger(skip=slug) if led is None else led
    exp = {k: led.exposure("skin", k, without=slug) for k in SKINS}
    low = min(exp.values())
    return random.Random(f"skin:{slug}").choice([k for k in SKINS if exp[k] <= low + SKIN_TIE])


def with_ending(script: dict, kept: dict | None = None, led=None) -> dict:
    """The script with a way to show its closing picture: its own; else the one it was given before; else, for a new
    film, the one people have seen least around now. A film from before endings had a name keeps its dark card, so a
    new render looks the same; a drawn film and a lesson end in their own way."""
    import random

    from studio import novelty

    scenes = script.get("scenes") or []
    end = scenes[-1] if scenes and isinstance(scenes[-1], dict) else {}
    if end.get("kind") != "end" or not end.get("src") or end.get("ending") or any(s.get("kind") == "draw" or lesson.is_lesson(s) for s in scenes):
        return script
    if isinstance(kept, dict):
        was = next((s.get("ending") for s in reversed(kept.get("scenes") or []) if isinstance(s, dict) and s.get("kind") == "end"), None)
        if was not in ENDINGS:
            return script
    else:
        led = novelty.ledger(skip=script["slug"]) if led is None else led
        exp = {k: led.exposure("ending", k, without=script["slug"]) for k in ENDINGS if k != "shade"}
        low = min(exp.values())
        was = random.Random(f"ending:{script['slug']}").choice([k for k, n in exp.items() if n <= low + SKIN_TIE])
    return {**script, "scenes": [*scenes[:-1], {**end, "ending": was}]}


def skin_of(script: dict, old: dict | None = None, led=None) -> tuple[str, bool]:
    """(skin, drawn): the script's own skin; else the one drawn for this explainer before (kept, so a new render of the
    same script looks the same); else a new draw (pick_skin)."""
    own = script.get("skin")
    if own in SKINS:
        return own, False
    if old and old.get("skinDrawn") and old.get("skin") in SKINS:
        return old["skin"], True
    return pick_skin(str(script.get("slug") or ""), led), True


# ---------- drafts ----------
def project_of(script: dict, led=None) -> dict:
    """The reel record an explainer rides the pipeline as (projects/<slug>.json), with its skin (skin_of)."""
    from studio.projects import load

    old = load(script["slug"]) or {}
    skin, drawn = (None, False) if finished.is_finished(script) or trick.is_trick(script) else skin_of(script, old if is_explainer(old) else None, led)
    return {
        "slug": script["slug"], "kind": KIND, "theme": KIND, "title_ja": script["title"], "yt_title": script["title"],
        "shots": [], "beats": beats_of(script), "tags": _tags(script), "music": script.get("music", "auto"),
        "posts": {"ja": script["ig"], "en": "", "x": script.get("x") or script["title"]},
        "explainer": script, "made": old.get("made") or {"by": "explainer", "at": datetime.now().astimezone().isoformat(timespec="seconds")},
        "skin": skin, "skinDrawn": drawn, "mix": mix.of(script, skin, old if is_explainer(old) else None, led),
    }


def is_explainer(reel: dict | None) -> bool:
    return bool(reel) and reel.get("kind") == KIND


_TOLD: dict[str, set] = {}  # the signs an agent has been told about, by script: it is sent back once, never for ever


def _new_signs(slug: str, signs: list[dict], kept) -> list[dict]:
    """The signs an agent has not been told about and that were not in the script before it came."""
    key = lambda s: (s["id"], s["text"] or s["found"])
    if not signs:
        return []
    had = _TOLD.setdefault(slug, set()) | ({key(s) for s in tells.film(kept)} if isinstance(kept, dict) else set())
    new = [s for s in signs if key(s) not in had]
    _TOLD[slug] |= {key(s) for s in new}
    return new


def draft(script, *, lib: dict | None = None, agent: bool = False, replace: bool = True) -> dict:
    """Check a script; when it passes, keep it in the script library and save its project (a draft: not rendered, not
    approved). {slug, ok, errors, warnings, seconds, saved}, and unapproved: true when a yes given before is taken back.

    A person's yes is for the video they saw. An agent never writes over an approved or booked one, and never lifts "ask me
    before it goes out" from a script that has it. When a person changes an approved one, it waits for their yes again.
    An agent's script with wording that reads as machine-written comes back once with what to change (refused: "wording"). A script saved without `ask` keeps the one it had: only false lifts it. replace=False: a slug in use is refused."""
    from studio.ai import locked
    from studio.db import connect
    from studio.projects import load, save

    res = check(script, lib=lib)
    out = {"slug": res["slug"], "ok": res["ok"], "errors": res["errors"], "warnings": res["warnings"], "warningsJa": res.get("warningsJa", []), "seconds": res["seconds"], "saved": False}
    if not res["ok"]:
        return out
    old = load(script["slug"])
    if old and not is_explainer(old):
        out.update(ok=False, errors=[f"slug {script['slug']} is a reel already; give the explainer its own slug"])
        return out
    file = SCRIPTS / f"{script['slug']}.json"
    kept = (read_script(file)[0] if file.is_file() else None) or (old or {}).get("explainer") or None
    if kept and not replace:
        out.update(ok=False, refused="taken", errors=[f"there is a script called {script['slug']} already: give this one another slug"])
        return out
    if agent and locked(script["slug"]):
        out.update(ok=False, refused="locked", errors=[f"{script['slug']} is approved, booked or already out, so it is not written over: give this one another slug"])
        return out
    if agent and (new := _new_signs(script["slug"], res.get("signs") or [], kept)):
        # An agent can write the line again at once, so it does, before a person has to read it. One it was told to keep goes in
        # the second time; a phrase that is right for this trade is switched off in Settings (studio.tells).
        out.update(ok=False, refused="wording", signs=new, errors=["these lines read as machine-written. Write them again as a person who was there would say them, with every fact kept, and save "
                                                                   "once more. A line that has to stay as it is goes in the second time: " + " ".join(tells.told(new)[:8])])
        return out
    if isinstance(kept, dict) and kept.get("ask") and (agent or "ask" not in script):
        script = {**script, "ask": True}
    script = finished.settle(script) if finished.is_finished(script) else script if trick.is_trick(script) else with_ending(script, kept)
    if isinstance(kept, dict) and fingerprint(kept) != fingerprint(script):
        with connect() as con:
            n = con.execute("UPDATE drafts SET status = 'rendered' WHERE slug = ? AND status = 'approved'", (f"story-{script['slug']}",)).rowcount
        if n:
            out["unapproved"] = True
    SCRIPTS.mkdir(parents=True, exist_ok=True)
    file.write_text(json.dumps(script, ensure_ascii=False, indent=1), encoding="utf-8")
    save(project_of(script))
    out["saved"] = True
    return out


def read_script(path: Path) -> tuple[dict | None, str | None]:
    try:
        return json.loads(Path(path).read_text(encoding="utf-8-sig")), None
    except (OSError, UnicodeDecodeError) as err:
        return None, f"cannot read {Path(path).name}: {err}"
    except json.JSONDecodeError as err:
        return None, f"{Path(path).name} is not valid JSON: line {err.lineno}, column {err.colno}: {err.msg}"


def add(path) -> dict:
    """Every *.json script in a folder (or one file) becomes a draft. {made: [slug], failed: [{file, slug, errors}],
    warnings: {slug: [str]}}. Nothing renders here: the caller queues the renders (one at a time)."""
    p = Path(path)
    files = sorted(p.glob("*.json")) if p.is_dir() else [p] if p.is_file() and p.suffix.lower() == ".json" else []
    if not files:
        raise FileNotFoundError(f"no .json scripts in {p}")
    scripts = []
    for f in files:
        data, err = read_script(f)
        scripts.append((f, data, err))
    ids = [m["id"] for _, d, _ in scripts if isinstance(d, dict) for s in d.get("scenes") or [] if isinstance(s, dict)
           for _, ref, _ in _media_fields(s) if (m := parse_lib(ref))]
    lib = lib_rows(ids)
    made, failed, warn = [], [], {}
    seen = set()
    for f, data, err in scripts:
        if err:
            failed.append({"file": f.name, "slug": None, "errors": [err]})
            continue
        if isinstance(data, dict) and data.get("slug") in seen:
            failed.append({"file": f.name, "slug": data.get("slug"), "errors": [f"slug {data.get('slug')} is used by another script in this folder"]})
            continue
        r = draft(data, lib=lib)
        if r["ok"]:
            made.append(r["slug"])
            seen.add(r["slug"])
            if r["warnings"]:
                warn[r["slug"]] = r["warnings"]
        else:
            failed.append({"file": f.name, "slug": r["slug"], "errors": r["errors"]})
    return {"made": made, "failed": failed, "warnings": warn}


def scripts() -> list[dict]:
    """The script library for the console's Explainer picker: each script's slug, title, length, scene kinds, and whether
    it is made (a project) and its review status."""
    from studio.db import connect
    from studio.projects import load

    out = []
    with connect() as con:  # one question for all of them: asked one by one, the list took a second and a half
        status = {r["slug"]: r["status"] for r in con.execute("SELECT slug, status FROM drafts")}
    for f in sorted(SCRIPTS.glob("*.json")) if SCRIPTS.exists() else []:
        data, err = read_script(f)
        if err or not isinstance(data, dict):
            out.append({"slug": f.stem, "file": f.name, "error": err or "not a script"})
            continue
        proj = load(str(data.get("slug") or f.stem))
        out.append({"slug": data.get("slug") or f.stem, "file": f.name, "title": data.get("title", ""), "seconds": seconds_of(data),
                    "kinds": [s.get("kind") for s in data.get("scenes") or [] if isinstance(s, dict)],
                    "made": is_explainer(proj), "status": status.get(f"story-{data.get('slug') or f.stem}") if is_explainer(proj) else None,
                    "skin": (proj or {}).get("skin") if is_explainer(proj) else data.get("skin"), "skinDrawn": bool((proj or {}).get("skinDrawn")),
                    "mix": {k: v for k, v in ((proj or {}).get("mix") or {}).items() if isinstance(v, str)},
                    "rendered": (DATA / "renders" / f"story-{data.get('slug') or f.stem}" / "manifest.json").exists()})
    return out


def discard(slug: str) -> dict:
    """Take a draft that was never made into a video out of the console: its script and its project move to
    explainers/removed (nothing is erased; saving the returned script again puts it back). One that was made, approved or
    booked stays: a review rejects it, and what was posted keeps its record."""
    from studio import projects
    from studio.db import connect

    if not re.fullmatch(r"[a-z0-9][a-z0-9-]*", slug or ""):
        raise ValueError("slug")
    script, proj = script_of(slug), projects.load(slug)
    if script is None:
        return {"slug": slug, "removed": False, "error": "no explainer with that name"}
    with connect() as con:
        made = con.execute("SELECT 1 FROM drafts WHERE slug = ?", (f"story-{slug}",)).fetchone()
    if made or (DATA / "renders" / f"story-{slug}" / "manifest.json").exists():
        return {"slug": slug, "removed": False, "error": "this one was already made into a video: reject it in Review instead"}
    bin_ = DATA / "explainers" / "removed" / f"{slug}-{datetime.now():%Y%m%d-%H%M%S-%f}"
    bin_.mkdir(parents=True)
    for src, name in ((SCRIPTS / f"{slug}.json", "script.json"), (projects.DIR / f"{slug}.json" if proj else None, "project.json")):
        if src and src.exists():
            shutil.move(str(src), str(bin_ / name))
    return {"slug": slug, "removed": True, "script": script, "kept": str(bin_)}


def script_of(slug: str) -> dict | None:
    from studio.projects import load

    proj = load(slug)
    if is_explainer(proj):
        return proj["explainer"]
    f = SCRIPTS / f"{slug}.json"
    return read_script(f)[0] if f.exists() else None


# ---------- staging the pictures and the sound ----------
def report_stamp(row: dict) -> tuple[str | None, str | None]:
    """A report scene's corner stamp from a library row: ("2026.11.03", "morning"). The date is when the file was
    captured (a record of the picture, not a claim, so the fact check does not read it); the time of day is the
    library's own (day, dusk, night: from the picture), a day clip shot before 10:00 is morning."""
    from studio.staging import _local

    when = _local(taken(row.get("captured_at"), row.get("kind")))  # a UTC stamp in the audience's zone (STUDIO_TZ), like the reels' date stamp
    tod = row.get("tod") if row.get("tod") in TOD else None
    if when and tod in (None, "day") and 4 <= when.hour < 10:
        tod = "morning"
    elif when and not tod:
        tod = "morning" if 4 <= when.hour < 10 else "day" if when.hour < 16 else "dusk" if when.hour < 19 else "night"
    return (when.strftime("%Y.%m.%d") if when else None), tod



def _vf(shape: str) -> str:
    w, h = SHAPES[shape]
    return f"scale={w}:{h}:force_original_aspect_ratio=increase,crop={w}:{h}"


def _app_only(src: Path, size: tuple[int, int]) -> tuple[int, int, int, int]:
    """Where the app's own screen stands in a store picture, in pixels: the whole picture when it cannot be told."""
    from studio import pictures

    try:
        s = pictures.read([(src, True)])[0]["screen"]
    except Exception:  # noqa: BLE001 - a picture that cannot be read closely is shown whole, as before
        s = None
    w, h = size
    return (round(s["x"] * w), round(s["y"] * h), round((s["x"] + s["w"]) * w), round((s["y"] + s["h"]) * h)) if s and s["w"] > 0.3 and s["h"] > 0.2 else (0, 0, w, h)


def _wider_than_tall(src: Path) -> bool:
    from PIL import Image

    with Image.open(src) as im:
        return im.width > im.height


def _whole(photo, w: int, h: int):
    """A computer's screen on an upright picture: whole, on a blurred copy of itself. Cut to fill, it would keep a strip
    of its middle, which on most desktop screens is empty."""
    from PIL import Image, ImageDraw, ImageEnhance, ImageFilter, ImageOps

    back = ImageEnhance.Brightness(ImageOps.fit(photo, (w // 4, h // 4)).filter(ImageFilter.GaussianBlur(24)).resize((w, h))).enhance(0.72)
    front = ImageOps.contain(photo, (w - 80, h // 2))
    mask = Image.new("L", front.size, 0)
    ImageDraw.Draw(mask).rounded_rectangle((0, 0, front.width - 1, front.height - 1), 18, fill=255)
    back.paste(front, ((w - front.width) // 2, max(620, (h - front.height) // 2)), mask)  # under a cover's headline
    return back


def _cut(row: dict, m: dict, dest_dir: Path) -> str:
    """One picture, cut once (named by what it is, so a second render reuses it). Returns its name in dest_dir."""
    src = Path(row["path"])
    w, h = SHAPES[m["shape"]]
    if row.get("kind") == "photo":
        poster = bool(row.get("art")) and m["shape"] == "screen"  # a store picture: its own frame and headline would say it all twice
        wide = m["shape"] == "full" and isinstance(m["id"], str) and _wider_than_tall(src)
        name = f"{re.sub(r'[^a-z0-9-]+', '-', str(m['id']))}-{m['shape']}{'-app' if poster else '-whole' if wide else ''}.jpg"
        dest = dest_dir / name
        if not dest.exists() or (isinstance(m["id"], str) and dest.stat().st_mtime < src.stat().st_mtime):
            from PIL import ImageOps

            from studio.shot import open_photo

            # A screen is shown whole: cutting an app's screen to fit would lose its buttons.
            photo = open_photo(src).convert("RGB")
            if poster:
                photo = photo.crop(_app_only(src, photo.size))
            # Behind a headline an app picture keeps its foot: a store picture's own headline is at its top.
            fit = _whole(photo, w, h) if wide else ImageOps.contain(photo, (w, h)) if m["shape"] == "screen" else ImageOps.fit(photo, (w, h), centering=(0.5, 1.0 if isinstance(m["id"], str) else 0.5))
            fit.save(dest, "JPEG", quality=90)
        return name
    start, length = float(m.get("start", 0)), float(m.get("len") or m["sec"] + 1)
    hold = max(0.0, m["sec"] + 0.5 - length)
    name = f"{m['id']}-{start:g}-{length:g}-{m['shape']}{'-h' if hold else ''}.mp4"
    dest = dest_dir / name
    if not dest.exists():
        vf = _vf(m["shape"]) + f",fps={FPS},format=yuv420p" + (f",tpad=stop_mode=clone:stop_duration={hold:.2f}" if hold else "")
        tmp = dest.with_suffix(".part.mp4")
        r = subprocess.run([str(ffmpeg_bin()), "-v", "error", "-y", "-ss", f"{start:g}", *only_footage(src), "-i", str(src), "-t", f"{length:g}", "-an", "-vf", vf,
                            "-c:v", "libx264", "-preset", "fast", "-crf", "20", str(tmp)], capture_output=True, text=True, encoding="utf-8", errors="replace", timeout=600)
        if r.returncode != 0 or not tmp.exists():
            raise RuntimeError(f"could not cut library id {m['id']}: {(r.stderr or '').strip()[-300:]}")
        tmp.replace(dest)
    return name


def _pencil() -> Path:
    """A soft pencil scratch for paper scenes, made here with ffmpeg (no third-party rights), kept in the audio folder."""
    from studio.sound import LIB

    out = LIB / "sfx" / "synth_pencil.wav"
    if not out.exists():
        out.parent.mkdir(parents=True, exist_ok=True)
        subprocess.run([str(ffmpeg_bin()), "-v", "error", "-y", "-f", "lavfi", "-i",
                        "anoisesrc=d=0.9:c=white:a=0.45,highpass=f=2200,lowpass=f=8000,tremolo=f=13:d=0.85,afade=t=in:d=0.05,afade=t=out:st=0.55:d=0.35",
                        "-ar", "48000", "-ac", "2", str(out)], check=True, capture_output=True, timeout=60)
    return out


def stage(script: dict, slug: str | None = None, lib: dict | None = None, sound: bool = True) -> tuple[dict, dict]:
    """Remotion props for a checked script: every lib: picture cut into public/explainer/<slug>/, its music, effects and
    voice (studio.explainer_sound) beside them. Returns (props, audio) where audio is what credits.txt says."""
    from studio.facts import with_sources
    from studio.sound import choose_music

    slug = slug or script["slug"]
    res = check(script, lib=lib, others=[])  # repeats are a writing-time check: a later explainer never blocks this render
    if not res["ok"]:
        raise ValueError("the script does not pass its checks: " + "; ".join(res["errors"][:5]))
    folder = PUBLIC / shelf(slug)
    folder.mkdir(parents=True, exist_ok=True)
    rows = lib if lib is not None else lib_rows(m["id"] for m in res["media"])
    scenes = with_sources(script)["scenes"]  # a number's source line from its first cited fact, where none is written
    breaks.settle(scenes)
    for k, m in enumerate(res["media"]):
        print(f"PROGRESS {k}/{len(res['media'])} cutting library id {m['id']}", flush=True)
        name = f"explainer/{shelf(slug)}/{_cut(rows[m['id']], m, folder)}"
        sc = scenes[m["scene"]]
        if m["field"] == "src":
            sc["src"] = name
            if APP.match(str(m["id"])) and sc.get("kind") not in ("screen", "card", "report"):
                sc["screenshot"] = True  # words on an app's screen: the drawing puts the screen, or the part under a headline, out of focus
        else:
            sc[m["field"].split(".")[0]]["src"] = name
    for sc in scenes:
        if sc.get("kind") in ("pair", "inout"):
            for side in ("left", "right"):
                sc[side].setdefault("icon", "tent" if side == "left" else "kotatsu")
    from studio import explainer_sound

    explainer_sound.time_lessons(script, scenes)  # when each part appears; the voice, where there is one, moves it
    for m in res["media"]:  # a report says when its clip was shot: the library's capture date and time of day
        sc, row = scenes[m["scene"]], rows.get(m["id"]) or {}
        if sc.get("kind") == "report" and m["field"] == "src":
            stamp, tod = report_stamp(row)
            if stamp and sc.get("stamp", True):
                sc["shot"] = stamp
            if not sc.get("tod") and tod:
                sc["tod"] = tod
    from studio.projects import load

    old = load(slug)
    skin, _ = skin_of(script, old if is_explainer(old) else None)
    props = {"scenes": scenes, "accent": script.get("accent") or "#c8321f", "snow": bool(script.get("snow")), "skin": skin}
    if mixed := mix.of(script, skin, old if is_explainer(old) else None):
        props["mix"] = mixed
    if taught := lesson.tongue(script):
        props["learn"] = {"lang": taught}
    audio: dict = {}
    spoken: list[dict] = []
    if sound:
        want = explainer_sound.settings(script)
        track = None if want["music"] == "made" else choose_music({"slug": slug, "theme": KIND, "music": want["music"]}, res["seconds"])
        if not track and want["music"] != "off":
            track = explainer_sound.music(slug, scenes, folder)
        if track:
            ext = Path(track["file"]).suffix.lower()
            dest = folder / f"music{ext}"
            shutil.copy2(track["file"], dest)
            vol = script["music"].get("volume") if isinstance(script.get("music"), dict) else None
            props["music"] = {"src": f"explainer/{shelf(slug)}/music{ext}", "volume": float(vol if vol is not None else 0.6), "start": float(track.get("start") or 0)}
            audio["music"] = track
        said, notes = explainer_sound.voice(script, scenes, folder)  # before the effects: they follow the words of a lesson
        if want["effects"] != "off":
            explainer_sound.effects(slug, scenes, folder, want["effects"])
            shutil.copy2(_pencil(), folder / "pencil.wav")
            props["effects"], props["pencil"] = f"explainer/{shelf(slug)}/effects.wav", f"explainer/{shelf(slug)}/pencil.wav"
            audio["sfx"] = [{"name": "effects"}, {"name": "pencil"}]
        spoken = said
        if said:
            audio["voice"] = {"made": explainer_sound.made_voice(script)}
            props["voice"] = [{"src": f"explainer/{shelf(slug)}/{Path(x['file']).name}", "at": x["at"], "sec": x["sec"]} for x in said]
        for note in notes:
            print(f"NOTE {note}", flush=True)
    if subs := explainer_sound.subs(script, scenes, spoken):
        props["subs"] = subs
    return props, audio


# ---------- render, package, review row ----------
def _remotion_still(composition: str, props: Path, out: Path) -> bool:
    from studio.remotion import render_cmd

    cmd = render_cmd(composition, props, out)
    cmd[2] = "still"  # npx remotion still src/index.ts <id> <out> --props --public-dir
    log = out.with_suffix(".log")
    r = subprocess.run(cmd, cwd=ROOT, capture_output=True, text=True, encoding="utf-8", errors="replace", timeout=900)
    log.write_text((r.stdout or "") + (r.stderr or ""), encoding="utf-8")
    return r.returncode == 0 and out.exists()


def sheet(script: dict, out: Path | None = None) -> Path:
    """The preview: one still with every scene's settled frame (Explainer-Sheet). Cuts the pictures it needs first."""
    if finished.is_finished(script):
        raise ValueError("this film is finished already: play it instead of a preview")
    if trick.is_trick(script):
        raise ValueError("this film has a rough that plays at once: open it in Make › Explainers")
    props, _ = stage(script, sound=False)
    SHEETS.mkdir(parents=True, exist_ok=True)
    out = out or SHEETS / f"{script['slug']}.jpg"
    pj = SHEETS / f"{script['slug']}.props.json"
    pj.write_text(json.dumps(props, ensure_ascii=False), encoding="utf-8")
    print("STAGE 2/2 drawing every scene once", flush=True)
    if not _remotion_still("Explainer-Sheet", pj, out):
        raise RuntimeError(f"the preview did not render; see {out.with_suffix('.log')}")
    return out


def wants(spec: dict, seconds: float) -> bool:
    """Does this network get an explainer? Every switched-on network that takes a 9:16 file (or vertical video), within
    its length limit."""
    if spec.get("off") or spec.get("manual") or spec.get("stillsOnly") or spec["id"] in NOT_FOR:
        return False
    if spec.get("maxSec") and seconds > spec["maxSec"]:
        return False
    return any(f["aspect"] == "9x16" for f in spec.get("files", [])) or spec["id"] in VERTICAL_TOO


def _link(channel: str) -> str:
    from studio.brand import brand

    b = brand()
    return f"{b['link']}{'&' if '?' in b['link'] else '?'}utm_source={channel}&utm_medium=social&utm_campaign=explainer" if b.get("link") else ""


# A caption line that only sends people to the profile's link ("くわしくはプロフィールのリンクから。", "Link in bio.").
PROFILE_LINK = re.compile(r"^[^\n]{0,30}(?:プロフィール[^\n]{0,8}リンク|link in (?:the |our |my )?(?:bio|profile))[^\n]{0,12}$", re.I | re.M)


def without_profile_link(text: str) -> str:
    """The caption without a line that points at the profile's link, for a post that carries the link itself."""
    return re.sub(r"\n{3,}", "\n\n", PROFILE_LINK.sub("", text)).strip() or text.strip()


def post_text(reel: dict, channel: str) -> str:
    """Each network's text from the script: the title and the YouTube description for Shorts, the caption for Instagram,
    Facebook, TikTok and Threads, a short line with the link for Bluesky and X."""
    from studio.reels import _fit, x_length

    sc = reel["explainer"]
    tags = reel.get("tags") or []
    ig = sc["ig"].strip()
    cap = ig if "#" in ig else "\n\n".join(p for p in (ig, " ".join(tags[:5])) if p)
    link = _link(channel)
    if link and channel in ("threads", "pinterest", "line-voom", "line-oa"):  # the link is in the post (or its first reply)
        ig = without_profile_link(ig)
    if channel == "youtube-shorts":
        from studio.facts import sources_block

        cites = sources_block(sc)  # 出典 / Sources: each cited fact's publisher and page, so viewers can check
        return f"TITLE: {sc['title']}\n\nDESCRIPTION:\n{sc['yt'].strip()}\n" + (f"\n{cites}\n" if cites else "")
    if channel == "threads":
        return "\n\n".join(p for p in (ig, *(["――― 最初の返信に貼るリンク / first reply ―――\n" + link] if link else []))) + "\n"
    if channel == "pinterest":
        return "\n\n".join(p for p in (f"TITLE: {sc['title']}", f"DESCRIPTION:\n{ig}", *([f"LINK: {link}"] if link else []))) + "\n"
    if channel == "bluesky":
        line = (sc.get("bsky") or sc["title"]).strip()
        tagline = " ".join(tags[:2])
        return _fit("\n".join(p for p in (line, link) if p), 300 - len(tagline) - 1) + ("\n" + tagline if tagline else "") + "\n"
    if channel == "x":
        return _fit("\n".join(p for p in ((sc.get("x") or sc["title"]).strip(), link) if p), 280, x_length) + "\n"
    if channel in ("line-voom", "line-oa"):
        return "\n\n".join(p for p in (ig, link) if p) + "\n"
    if channel in ("instagram", "facebook", "tiktok"):
        return cap + "\n"
    from studio.reels import within

    words = without_profile_link(ig) if link else ig
    return within("\n\n".join(p for p in (words, link, "" if "#" in ig else " ".join(tags[:5])) if p), channel)


# What comes after a post's own words in post.txt: Pinterest's link field, the link for Threads' first reply.
NOT_THE_POST = re.compile(r"^(?:LINK:|――― )", re.M)
MOST = {"pinterest": 500, "threads": 500}  # letters in the post itself; Pinterest's is its description


def with_voice_line(text: str, channel: str, lang: str) -> str:
    """The post says a computer reads it (the natural voice's licence asks for that), inside the words that are posted. On X
    and Bluesky, where the letters are counted, it is left out when it does not fit: natural_voice.LABEL is in the credits
    beside the video."""
    from studio.natural_voice import tell
    from studio.reels import x_length

    after = NOT_THE_POST.search(text)
    post, rest = (text[:after.start()], "\n" + text[after.start():]) if after else (text, "")
    line = tell(lang)
    if channel in MOST:
        head, mark, words = post.rpartition("DESCRIPTION:\n")
        room = MOST[channel] - len(line) - 2
        words = words.strip()
        post = head + mark + (words if len(words) <= room else words[:room - 1].rstrip() + "…")
    out = post.rstrip("\n") + ("\n" if channel in ("x", "bluesky") else "\n\n") + line + "\n" + rest
    from studio.networks import text_max

    if channel not in (*MOST, "x", "bluesky") and len(out.strip()) > (text_max(channel) or len(out)):
        return text
    if (channel == "x" and x_length(out.strip()) > 280) or (channel == "bluesky" and len(out.strip()) > 300):
        return text
    return out


def package(slug: str, only: list[str] | None = None) -> list[str]:
    """One draft folder per network: the 9:16 master (scaled where a network wants another size), its cover, the post
    text and credits.txt. Same folders and names as a reel's (studio.reels.package), so posting reads them unchanged."""
    from studio import explainer_sound
    from studio.credit import with_credit
    from studio.guard import assert_copy
    from studio.held import remove
    from studio.reels import CHANNEL_SPEC, CHANNELS, DRAFTS, _cover, _in_step, _place, file_prefix, get_reel
    from studio.sound import credits

    reel = get_reel(slug)
    out = DATA / "renders" / f"story-{slug}"
    master = out / f"{slug}_9x16.mp4"
    if not master.exists():
        raise FileNotFoundError(f"render first: {master}")
    seconds = seconds_of(reel["explainer"])
    audio_path = out / "audio.json"
    audio = json.loads(audio_path.read_text(encoding="utf-8")) if audio_path.exists() else {}
    made = []
    for channel, spec in CHANNELS.items():
        if (only and channel not in only) or not wants({**spec, "id": channel}, seconds):
            continue
        from studio.shortlinks import shorten_text  # the project's own Shlink, when set up and on (BL-249)

        text = shorten_text(post_text(reel, channel), channel, slug)
        if (audio.get("voice") or {}).get("made"):
            text = with_voice_line(text, channel, explainer_sound.lang_of(reel["explainer"]))
        assert_copy(text)  # the project's rules are for its own words; the studio's line comes after
        text = with_credit(text, channel)
        folder = DRAFTS / slug / channel
        folder.mkdir(parents=True, exist_ok=True)
        try:
            for old in [*folder.glob("*.mp4"), *folder.glob("cover*.jpg")]:
                remove(old)
        except PermissionError as err:
            print(f"NOTE {channel}: the earlier copy could not be replaced ({err.strerror or err}); the other networks were made", flush=True)
            continue
        files = [f for f in spec.get("files", []) if f["aspect"] == "9x16"] or [{"aspect": "9x16", "w": 1080, "h": 1920}]
        for f in files:
            dest = folder / f"{file_prefix()}_{slug}_{f['w']}x{f['h']}.mp4"
            if (f["w"], f["h"]) == (1080, 1920):
                _place(master, dest)
            else:
                subprocess.run([str(ffmpeg_bin()), "-y", "-i", str(master), "-vf", f"scale={f['w']}:{f['h']}:flags=lanczos,setsar=1", "-c:v", "libx264",
                                "-preset", "medium", "-crf", "17", "-r", str(CHANNEL_SPEC["fps"]), "-c:a", "copy", "-map_metadata", "-1", str(dest)],
                               check=True, capture_output=True, timeout=600)
        cw, ch = spec["cover"]
        _cover(master, float(reel.get("coverAt", 1.0)), folder / f"cover_{cw}x{ch}.jpg", (cw, ch))
        (folder / "post.txt").write_text(text, encoding="utf-8")
        (folder / "credits.txt").write_text(credits(audio), encoding="utf-8")
        made.append(channel)
    if made:
        _in_step(out, slug)
    return made


def loudnorm(raw: Path, dest: Path, target: float | None = None) -> None:
    """The finished sound at the house loudness (-14 LUFS, true peak under -1.5 dBTP): two passes of ffmpeg loudnorm, the
    first measures, the second applies it linearly (one pass lands a LU or so off: -13.2 and -15.0 on the first renders).
    The picture is copied, not encoded again."""
    from studio.config import SPEC

    level = float(SPEC["loudnessLufs"] if target is None else target)
    base = f"loudnorm=I={level:g}:TP=-1.5:LRA=11"
    r = subprocess.run([str(ffmpeg_bin()), "-hide_banner", "-nostats", "-i", str(raw), "-af", base + ":print_format=json", "-f", "null", "-"],
                       capture_output=True, text=True, encoding="utf-8", errors="replace", timeout=600)
    m = re.search(r"\{[^{}]*\"input_i\"[^{}]*\}", r.stderr or "")
    got = json.loads(m.group(0)) if m else {}
    if got and "inf" not in f"{got['input_i']}{got['input_tp']}":  # a film without a sound has nothing to measure
        base += (f":measured_I={got['input_i']}:measured_TP={got['input_tp']}:measured_LRA={got['input_lra']}"
                 f":measured_thresh={got['input_thresh']}:offset={got['target_offset']}:linear=true")
    tmp, flat = dest.with_suffix(".part.mp4"), dest.with_suffix(".part.wav")  # flat: the levelled sound before any encode
    from studio.held import replace
    from studio.sound import trim_loudness

    try:
        subprocess.run([str(ffmpeg_bin()), "-v", "error", "-y", "-i", str(raw), "-map", "0:a:0", "-af", base + ",aresample=48000", "-c:a", "pcm_s24le", str(flat)],
                       check=True, capture_output=True, timeout=900)
        subprocess.run([str(ffmpeg_bin()), "-v", "error", "-y", "-i", str(raw), "-i", str(flat), "-map", "0:v", "-map", "1:a",
                        "-c:v", "copy", "-c:a", "aac", "-aac_coder", "fast", "-ar", "48000", "-b:a", "192k", "-map_metadata", "-1", "-movflags", "+faststart", str(tmp)],
                       check=True, capture_output=True, timeout=900)
        trim_loudness(tmp, level, lossless=flat)  # the encode adds to a peak: measured again, and brought under when it has to be
    finally:
        flat.unlink(missing_ok=True)
    replace(tmp, dest)  # a page playing the earlier film holds it open: that copy is moved aside, never a failed render


def _register(slug: str, master: Path, cover: Path, faces: int, caption: Path) -> None:
    """A fresh render goes back to "rendered": a person approves it again (same row a reel's render writes)."""
    from studio.db import connect

    with connect() as con:
        con.execute(
            """INSERT INTO drafts (slug, recipe, edl_json, status, notes, cost, faces, consent, render_natural, render_scored, cover, caption_txt, created_at)
               VALUES (?, 'explainer', '{}', 'rendered', '', 0, ?, 0, ?, ?, ?, ?, ?)
               ON CONFLICT(slug) DO UPDATE SET status='rendered', recipe='explainer', faces=excluded.faces, consent=0,
                 render_natural=excluded.render_natural, render_scored=excluded.render_scored,
                 cover=excluded.cover, caption_txt=excluded.caption_txt""",
            (f"story-{slug}", int(faces > 0), str(master), str(master), str(cover), str(caption), datetime.now().isoformat(timespec="seconds")),
        )


def script_changed_at(manifest_path: Path, now_fp: str) -> str | None:
    """When this explainer's script last changed between two renders: now, when the render before was of another
    script (a new picture, line or number), else the time that render kept. A booking made before then holds the
    earlier video on its network, so the automatic swap and the Posting page's Replace treat it like new words
    (server/swap.mjs changedAt; 2 Dec 2026: ex-onsen-heights got a new opening picture after its YouTube booking).
    The first render has nothing to differ from: None."""
    try:
        before = json.loads(manifest_path.read_text(encoding="utf-8")).get("explainer") or {}
    except (OSError, ValueError):
        return None
    if before.get("fingerprint") and before["fingerprint"] != now_fp:
        return datetime.now().astimezone().isoformat(timespec="seconds")
    return before.get("changedAt")


def build(slug: str) -> dict:
    """Render one explainer through the reel pipeline. Prints STAGE n/7 for the render queue."""
    from studio.reels import DRAFTS, _channel_info, _cover, _lufs, _qa, _wave, get_reel
    from studio.remotion import _remotion
    from studio.reels import stage as say
    from studio.verify import verify_master

    reel = get_reel(slug)
    if not is_explainer(reel):
        raise ValueError(f"{slug} is not an explainer")
    script = reel["explainer"]
    say(1, "checking the script")
    res = check(script, others=[])
    if not res["ok"]:
        raise ValueError("the script does not pass its checks: " + "; ".join(res["errors"][:5]))
    for w in res["warnings"]:
        print(f"NOTE {w}", flush=True)
    own, tricky = finished.is_finished(script), trick.is_trick(script)
    say(2, "reading the film" if own else "cutting the pictures from the library")
    lib = lib_rows(m["id"] for m in res["media"])
    props, audio = ({}, {}) if own else trick.stage(script, slug, lib) if tricky else stage(script, slug, lib=lib)
    if tricky:
        res["seconds"] = props["seconds"]  # its parts were put on the beats of its music
    out = DATA / "renders" / f"story-{slug}"
    out.mkdir(parents=True, exist_ok=True)
    changed_at = script_changed_at(out / "manifest.json", fingerprint(script))
    pj = out / "props.json"
    pj.write_text(json.dumps(props, ensure_ascii=False, indent=1), encoding="utf-8")
    say(3, "bringing the film to size" if own else "drawing the explainer")
    raw = out / "raw_9x16.mp4"
    if own:
        audio = finished.make(script, raw)
    elif not _remotion("Trick-9x16" if tricky else "Explainer-9x16", pj, raw):
        raise RuntimeError(f"remotion failed for {slug}; see {raw.with_suffix('.log')}")
    say(4, "setting the loudness (-14 LUFS)")
    master = out / f"{slug}_9x16.mp4"
    loudnorm(raw, master)
    report = verify_master(master)
    (out / "audio.json").write_text(json.dumps(audio, ensure_ascii=False, indent=1), encoding="utf-8")
    say(5, "checking the finished film")
    gate = _qa({"9x16": master}, audio)
    say(6, "cutting a copy for every network")
    faces = max([int((lib.get(m["id"]) or {}).get("faces") or 0) for m in res["media"]] + [0])
    _cover(master, 1.0, out / "hook.jpg")
    _cover(master, max(0.5, res["seconds"] - 2.0), out / "end.jpg")
    manifest = {
        "slug": slug, "kind": KIND, "title": script["title"], "style": KIND, "durationSec": res["seconds"],
        "outputs": {"9x16": str(master)}, "verify": report, "qa": gate, "beats": beats_of(script),
        "stats": {"shots": len(script["scenes"]), "faces": faces, "lufs": _lufs(master), "layers": 0, "blurFaces": False},
        "audio": {"wave": str(_wave(master, out)), **audio},
        "shots": [{"i": k, "file": Path(lib[m["id"]]["path"]).name, "path": lib[m["id"]]["path"], "role": script["scenes"][m["scene"]]["kind"],
                   "sec": m["sec"], "in": m.get("start", 0), "faces": int(lib[m["id"]].get("faces") or 0), "libId": m["id"]} for k, m in enumerate(res["media"])],
        "explainer": {"scenes": [s["kind"] for s in script["scenes"]], "warnings": res["warnings"], "fingerprint": fingerprint(script),
                      "changedAt": changed_at},
        "channels": [], "rules": [],
    }
    (out / "manifest.json").write_text(json.dumps(manifest, ensure_ascii=False, indent=2), encoding="utf-8")
    made = package(slug)
    say(7, "writing the review sheet")
    manifest["channels"] = _channel_info(slug)
    (out / "manifest.json").write_text(json.dumps(manifest, ensure_ascii=False, indent=2), encoding="utf-8")
    _register(slug, master, out / "hook.jpg", faces, DRAFTS / slug / "instagram" / "post.txt")
    from studio import mushi_link

    for note in mushi_link.after_explainer(script, slug):  # an explainer of an app someone connected to Mushi
        print(f"NOTE {note}", flush=True)
    return {"slug": slug, **report, "faces": faces, "lufs": manifest["stats"]["lufs"], "drafts": str(DRAFTS / slug), "networks": made,
            "qa": {k: v["ok"] for k, v in gate.items()}, "warnings": res["warnings"]}


# ---------- approving by itself (Runs by itself › Approve explainers that pass the fact check) ----------
# The lines a new explainer opens with (EX_TEMPLATES in server/ui/js/22-console.js; test/explainer-editor.test.mjs compares
# the two): each stands where the person's own words go, so a script that still has one never goes out by itself.
SAMPLE_LINES = frozenset((
    "Say the *one thing*\nthey will learn", "First, this", "Then this", "And it is done", "What people think", "What is *true*",
    "Your name or link", "What this video explains, in two or three sentences.", "What this video explains, in one or two lines.",
    "Say what *happens here*",
    "伝えたいことを\n*ひとつだけ*", "はじめにすること", "次にすること", "これで完了", "よくある思い込み", "*ほんとう*のこと",
    "お店やサービスの名前", "この動画で説明することを、2〜3文で書きます。", "この動画で説明することを、1〜2行で書きます。", "ここで*できること*",
))


SAMPLE_CAPTIONS = {"en": ("What this video explains, in two or three sentences.", "What this video explains, in one or two lines."),
                   "ja": ("この動画で説明することを、2〜3文で書きます。", "この動画で説明することを、1〜2行で書きます。")}  # YouTube's, Instagram's


def sample_lines(node) -> list[str]:
    """The sample lines still in a script, in order (a script started from a question has its own: studio.pull)."""
    from studio.pull import samples

    if isinstance(node, str):
        return [node] if node.strip() in SAMPLE_LINES or node.strip() in samples() else []
    kids = node.values() if isinstance(node, dict) else node if isinstance(node, list) else ()
    return [x for k in kids for x in sample_lines(k)]


def why_not_approve(*, script: dict | None, library: dict | None, manifest: dict | None, res: dict | None,
                    faces: bool = False, consent: bool = False) -> str | None:
    """None when a rendered explainer may be approved without a person; else the reason it waits for one, in plain words.
    A script with "ask": true always waits: somebody wants to see it first, and what an AI agent wrote says so by itself.
    The rule (owner, 27 Nov 2026: "approve all for me ... and automate it"): the render is of the script as it is now,
    the render passed its quality check, the script passes every check, each number on screen comes from a sourced fact
    (a script with numbers and no cited facts waits), and no face is on screen without consent. A render from before
    renders kept their script's fingerprint waits too: a file time cannot tell a render that started before an edit."""
    if not script:
        return "its script is missing"
    if finished.is_finished(script):
        return "it was made outside the studio, so nothing here has seen its pictures: watch it in Review"
    if trick.is_trick(script):
        return "it waits for your own yes: whether a picture idea works, only a person can say; watch it in Review"
    if script.get("ask") or (library or {}).get("ask"):
        return "it waits for your own yes: watch it in Review"
    if not manifest:
        return "it is not rendered yet"
    now = fingerprint(script)
    made = (manifest.get("explainer") or {}).get("fingerprint")
    if made is None:
        return "rendered before the studio kept each render's script: render it again"
    if made != now:
        return "the script changed after its render: render it again"
    if library is not None and fingerprint(library) != now:
        return "the script library has a newer version than the draft: save it in the editor and render again"
    left = sample_lines(script)
    if left:
        return f"sample words are still in it: \"{' '.join(left[0].replace('*', '').split())}\""
    qa = manifest.get("qa") or {}
    if not qa or not all(isinstance(v, dict) and v.get("ok") for v in qa.values()):
        return "the render did not pass its quality check"
    if not res or not res.get("ok"):
        return "the script does not pass its checks" + (f": {res['errors'][0]}" if res and res.get("errors") else "")
    if any(w.startswith("facts: none cited, so") for w in res.get("warnings") or []):
        return "numbers on screen are not tied to sourced facts: cite them (Facts & sources)"
    if faces and not consent:
        return "a face is on screen: tick consent in Review, or approve it yourself"
    return None


def approve_checked(dry: bool = False, rendering: list[str] | tuple[str, ...] = ()) -> dict:
    """Approve every rendered explainer that why_not_approve() clears; the rest wait in Review with the reason.
    {approved: [slug], held: [{slug, why}], dry}. dry: say what it would do, change nothing. rendering: slugs with a
    render queued or running (the server's queue): their render now is about to be replaced, so they wait for it."""
    from studio.db import connect
    from studio.review_actions import approve

    with connect() as con:
        rows = [dict(r) for r in con.execute("SELECT slug, faces, consent FROM drafts WHERE recipe = ? AND status = 'rendered' ORDER BY slug", (KIND,))]
    approved, held = [], []
    busy = set(rendering or ())
    for row in rows:
        slug = row["slug"][len("story-"):]
        if slug in busy:
            held.append({"slug": slug, "why": "a new render is queued: it waits for that one"})
            continue
        script = script_of(slug)
        lib_file = SCRIPTS / f"{slug}.json"
        library = read_script(lib_file)[0] if lib_file.exists() else None
        mfile = DATA / "renders" / row["slug"] / "manifest.json"
        try:
            manifest = json.loads(mfile.read_text(encoding="utf-8")) if mfile.exists() else None
        except (OSError, ValueError):
            manifest = None
        try:
            res = check(script) if script else None
        except Exception as err:  # noqa: BLE001 - one bad script never stops the others
            res = {"ok": False, "errors": [f"{type(err).__name__}: {err}"], "warnings": []}
        why = why_not_approve(script=script, library=library, manifest=manifest, res=res, faces=bool(row["faces"]),
                              consent=bool(row["consent"]))
        if why:
            held.append({"slug": slug, "why": why})
            continue
        if not dry:
            try:
                approve(row["slug"])
            except SystemExit as err:  # approve() says no in words (faces, no master)
                held.append({"slug": slug, "why": str(err)})
                continue
        approved.append(slug)
    return {"approved": approved, "held": held, "dry": dry}


# ---------- command line ----------
def queue_renders(slugs: list[str], url: str) -> dict:
    """Ask a running studio to queue these renders (its render queue: one at a time, shown in the console)."""
    import urllib.request

    body = json.dumps({"slugs": slugs}).encode()
    origin = url.rstrip("/")
    req = urllib.request.Request(origin + "/api/explainers/queue", data=body, method="POST",
                                 headers={"content-type": "application/json", "origin": origin})
    with urllib.request.urlopen(req, timeout=30) as r:  # noqa: S310  (a loopback studio the person names)
        return json.loads(r.read().decode("utf-8"))


def main(argv: list[str]) -> int:
    import argparse

    ap = argparse.ArgumentParser(prog="studio explainer", description="Explainers: check scripts, add them as drafts, render, preview.")
    sub = ap.add_subparsers(dest="action", required=True)
    c = sub.add_parser("check", help="check script files, say what is wrong")
    c.add_argument("files", nargs="+")
    a = sub.add_parser("add", help="every *.json in a folder (or one file) becomes a draft explainer")
    a.add_argument("path")
    a.add_argument("--render", action="store_true", help="render the drafts here, one at a time (the studio need not run)")
    a.add_argument("--queue", default=None, metavar="URL", help="queue the renders in a running studio, e.g. http://127.0.0.1:4317")
    b = sub.add_parser("build", help="render one explainer (same as reels --build)")
    b.add_argument("slug")
    s = sub.add_parser("sheet", help="the preview still: every scene once")
    s.add_argument("what", help="a script file or a draft's slug")
    s.add_argument("--out", default=None)
    sub.add_parser("list", help="the script library and what is made")
    ap_ = sub.add_parser("approve-checked", help="approve the rendered explainers that pass every check (Runs by itself)")
    ap_.add_argument("--dry", action="store_true", help="only say what would be approved and what waits, and why")
    ap_.add_argument("--rendering", default="", help="comma-separated slugs with a render queued or running: they wait for it")
    fa = sub.add_parser("facts", help="the fact registry scripts cite, and what is wrong with it")
    fa.add_argument("--check", action="store_true", help="only say what is wrong")
    args = ap.parse_args(argv)
    if args.action == "facts":
        from studio.facts import main as facts_main

        return facts_main(["--check"] if args.check else [])
    if args.action == "check":
        bad = 0
        for f in args.files:
            data, err = read_script(Path(f))
            res = {"ok": False, "errors": [err], "warnings": []} if err else check(data)
            bad += not res["ok"]
            print(f"{'OK  ' if res['ok'] else 'FAIL'} {f}" + (f"  ({res.get('seconds')} s, {res.get('scenes')} scenes)" if res["ok"] else ""))
            for e in res["errors"]:
                print(f"  error: {e}")
            for w in res["warnings"]:
                print(f"  note:  {w}")
        return 1 if bad else 0
    if args.action == "add":
        out = add(args.path)
        print(json.dumps(out, ensure_ascii=False, indent=1))
        if args.queue and out["made"]:
            print("RESULT " + json.dumps(queue_renders(out["made"], args.queue), ensure_ascii=False))
        elif args.render:
            for slug in out["made"]:
                print(json.dumps(build(slug), ensure_ascii=False), flush=True)
        return 1 if out["failed"] and not out["made"] else 0
    if args.action == "build":
        print(json.dumps(build(args.slug), ensure_ascii=False))
        return 0
    if args.action == "sheet":
        p = Path(args.what)
        data = read_script(p)[0] if p.suffix == ".json" and p.exists() else script_of(args.what)
        if not data:
            raise SystemExit(f"no script {args.what}")
        print("STAGE 1/2 cutting the pictures", flush=True)
        path = sheet(data, Path(args.out) if args.out else None)
        print("RESULT " + json.dumps({"slug": data.get("slug"), "sheet": str(path)}, ensure_ascii=False))
        return 0
    if args.action == "list":
        print(json.dumps(scripts(), ensure_ascii=False, indent=1))
        return 0
    if args.action == "approve-checked":
        print("RESULT " + json.dumps(approve_checked(dry=args.dry, rendering=[x for x in args.rendering.split(",") if x]), ensure_ascii=False))
        return 0
    return 2


def fingerprint(script: dict) -> str:
    """A short id for a script's content (the console says when a draft's script changed since its render). `ask` is about who
    approves, not about the picture: it never asks for a new render."""
    return hashlib.sha1(json.dumps({k: v for k, v in script.items() if k != "ask"}, ensure_ascii=False, sort_keys=True).encode()).hexdigest()[:10]
