"""
FILE: py/studio/explainer_sound.py
PURPOSE: An explainer's sound: music written for it when the audio library has none (or when asked), effects that suit
         what each scene does, and its words read aloud by this computer's voice.
OVERVIEW: settings(script) reads the script's three sound fields with their defaults. music(), effects() and voice() each
          write WAV files into the explainer's public folder and return what the composition needs (src/Explainer.tsx).
          A voice line is spoken faster when its scene is short, never cut off: one that still does not fit stays silent
          and is named. The same script always gets the same sound.
DEPENDENCIES: studio.score (music and effects), studio.voice (the natural voice, or one Windows or macOS has), shared/film-language.json.
USAGE: called by studio.explainer.stage; checks(script) by studio.explainer.check.
"""
from __future__ import annotations

import hashlib
import random
import re
import shutil
from pathlib import Path

from studio import drawn
from studio.film import LANG

FPS = 30
LEVELS = {"full": 1.0, "soft": 0.5, "off": 0.0}
LEAD, TAIL, FASTEST = 0.25, 0.15, 1.5  # seconds before and after the words in a scene; the most a line is hurried
NATURAL = 1.15  # hurried more than this, a listener starts to miss words: the check says how long the scene should be
KANA = re.compile(r"[\u3040-\u30ff\u4e00-\u9fff]")
# What a scene does decides what it sounds like; the second and third are for when the first was just heard.
HEARD = {"cover": ("thud",), "number": ("thud", "pop", "tick"), "tally": ("tick", "pop"), "thermo": ("swish", "tick"), "bars": ("swish", "tick", "pop"),
         "clock": ("tick", "tap"), "myth": ("paper", "pop", "swish"), "nogo": ("thud", "pop"), "steps": ("tap", "paper", "pop"), "checklist": ("tap", "tick", "pop"),
         "icons": ("pop", "tap"), "quote": ("paper",), "report": ("shutter", "paper"), "screen": ("swish", "tap", "pop"), "end": ("chime",), "draw": ("whoosh", "swish", "paper")}
PLAIN = ("swish", "paper", "pop", "whoosh")


def settings(script: dict) -> dict:
    v = script.get("voice") if isinstance(script.get("voice"), dict) else {"kind": script.get("voice") or "off"}
    return {"music": script.get("music", "auto"), "effects": script.get("effects") or "full",
            "voice": {"kind": v.get("kind") or "off", "id": str(v.get("id") or ""), "speed": float(v.get("speed") or 1.0), **({"readings": v["readings"]} if v.get("readings") else {})}}


def spoken(scene: dict) -> str:
    """The line written to be spoken, without its marks; "" when there is none, or nothing but marks."""
    return str(scene.get("say") or "").replace("*", "").strip()


def words(scene: dict) -> str:
    """What the voice reads: the line written for it (say), else the words on the screen."""
    text = spoken(scene) or str(scene.get("ja") or scene.get("en") or "").replace("*", "")
    return re.sub(r"\s*\n\s*", "" if KANA.search(text) else " ", text).strip()


def lang_of(script: dict) -> str:
    return "ja" if KANA.search("".join(words(s) for s in script.get("scenes") or [] if isinstance(s, dict))) else "en"


def takes(text: str, speed: float = 1.0) -> float:
    """About how long the words take to say, in seconds. Japanese by its syllables: 1.8 to a kanji, 2.6 to a digit, 2 to a
    sign such as ℃ (fitted on 427 lines read by a speech engine, 29 Dec 2026: 0.9 off a line; one to a letter was 3.3 short)."""
    if len(KANA.findall(text)) <= 4:
        return (len(text.split()) / 2.6 + 0.2) / speed
    beats = sum(1.8 if "\u4e00" <= c <= "\u9fff" else 1 if "\u3040" <= c <= "\u30ff" else 2.6 if c.isdigit() else 2 if c in "℃%％" else 0 for c in text)
    return beats / 6.8 / speed


def checks(script: dict) -> tuple[list[str], list[str]]:
    """(errors, warnings) for the sound fields."""
    errors, warnings = [], []
    if script.get("effects") not in (None, "", *LEVELS):
        errors.append('effects: "full", "soft" or "off"')
    v = script.get("voice")
    if v is not None and not (v in ("off", "computer") or (isinstance(v, dict) and v.get("kind") in ("off", "computer"))):
        errors.append('voice: "off", "computer", or {"kind": "computer", "id": "<a voice on this computer>", "speed": 1.0}')
        return errors, warnings
    if isinstance(v, dict) and not (isinstance(v.get("speed", 1.0), (int, float)) and 0.6 <= v.get("speed", 1.0) <= 1.6):
        errors.append("voice: speed from 0.6 to 1.6 (1 is normal)")
        return errors, warnings
    if isinstance(v, dict) and not (isinstance(v.get("readings", {}), dict) and all(isinstance(x, str) for x in v.get("readings", {}).values())):
        errors.append('voice: readings says how the voice reads a word, {"0℃": "れい度"}')
        return errors, warnings
    want = settings(script)["voice"]
    if want["kind"] == "computer":
        for i, s in enumerate(script.get("scenes") or [], 1):
            if isinstance(s, dict) and words(s):
                need = takes(words(s), want["speed"] * FASTEST) + LEAD + TAIL
                if need > float(s.get("sec") or 0):
                    warnings.append(f"scene {i}: its words take about {need:.1f} s to say even when read fast, and it lasts {s.get('sec')} s; make it longer or say less, or it stays silent")
                elif (calm := takes(words(s), want["speed"] * NATURAL) + LEAD + TAIL) > float(s.get("sec") or 0) + 0.05:
                    warnings.append(f"scene {i}: the voice must hurry to say its words in {s.get('sec')} s; {calm:.1f} s would sound natural")
    return errors, warnings


def _rng(slug: str) -> random.Random:
    return random.Random(int(hashlib.sha256(f"sound|{slug}".encode()).hexdigest()[:12], 16))


def _starts(scenes: list[dict]) -> list[float]:
    out, t = [], 0.0
    for s in scenes:
        out.append(t)
        t += float(s["sec"])
    return [*out, t]


def music(slug: str, scenes: list[dict], folder: Path) -> dict:
    """A piece written for this explainer: its own key, tempo and tune, that ends when the end card comes."""
    from studio import score

    rng, at = _rng(slug), _starts(scenes)
    song = rng.choice(list(LANG["songs"]))
    kind = LANG["songs"][song]
    d = {"song": song, "bpm": rng.randint(*kind["bpm"]), "key": rng.randint(0, 11), "chords": rng.choice(kind["chords"]), "seed": rng.randrange(1 << 30), "traits": {"energy": 0.1}}
    dest = folder / "made.wav"
    return score.compose(d, {"durationInFrames": round(at[-1] * FPS), "fps": FPS, "shots": [{"from": round(t * FPS)} for t in at[:-1]]}, dest) | {"file": str(dest)}


def heard(slug: str, scenes: list[dict]) -> list[dict]:
    """The effect at each change of scene: by what the scene is, never the same one twice running."""
    rng, last, out = _rng(slug), "", []
    for i, (s, t) in enumerate(zip(scenes, _starts(scenes))):
        kinds = [x for x in HEARD.get(s.get("kind"), PLAIN) if x != last] or [x for x in PLAIN if x != last]
        last = kinds[0] if rng.random() < 0.6 else rng.choice(kinds)
        out.append({"name": last, "at": round(t if i else 0.05, 3), "gain": 0.5 if i else 0.35})
        if s.get("kind") == "draw":  # what appears in a drawing is heard as it appears
            before = 0.0
            for at in drawn.starts(s):
                if at - before >= 0.35 and at < float(s["sec"]):
                    out.append({"name": rng.choice(("pop", "tap")), "at": round(t + at, 3), "gain": 0.4})
                    before = at
    return out


def effects(slug: str, scenes: list[dict], folder: Path, level: str) -> Path:
    from studio import score

    return score.effects(heard(slug, scenes), _starts(scenes)[-1], folder / "effects.wav", _rng(slug).randrange(1 << 30), LEVELS[level])


def made_voice(script: dict) -> str:
    """What a post must say about the voice: "" unless the natural voice reads this explainer."""
    from studio import natural_voice
    from studio import voice as V

    who = V.pick(lang_of(script), settings(script)["voice"]["id"])
    return who.get("label") or natural_voice.LABEL if who and who.get("natural") else ""


def voice(script: dict, scenes: list[dict], folder: Path) -> tuple[list[dict], list[str]]:
    """[{"file", "at", "sec"}] for every scene whose words fit, and what went wrong in plain words."""
    from studio import voice_models

    try:
        return _voice(script, scenes, folder)
    finally:
        voice_models.quiet()  # its engine holds gigabytes the renderer needs


def _sentences(text: str) -> list[str]:
    """A caption never holds the end of one sentence and the start of the next."""
    return [x for x in (y.strip() for y in re.split(r"(?<=[。！？])|(?<=[.!?])\s+", text)) if x]


def subs(script: dict, scenes: list[dict], said: list[dict]) -> list[dict]:
    """The lines written to be spoken, a few words at a time: [{text, at, to}] in seconds. Timed to the voice where one was
    made, to how long they take to say where none was. Only scenes with a `say`: the others show their words already."""
    from studio.film_story import phrases

    out, lang, speed = [], lang_of(script), settings(script)["voice"]["speed"]
    heard_at = {Path(x["file"]).stem: x for x in said}
    for i, (s, t) in enumerate(zip(scenes, _starts(scenes)), 1):
        if not spoken(s):
            continue
        got, bits = heard_at.get(f"say-{i}"), [p for x in _sentences(words(s)) for p in phrases(x, lang, False)]
        at, sec = (got["at"], got["sec"]) if got else (t + LEAD, min(takes(words(s), speed), float(s["sec"]) - LEAD - TAIL))
        if not bits:
            continue
        total = sum(map(len, bits)) or 1
        for x in bits:
            n = sec * len(x) / total
            out.append({"text": x, "at": round(at, 3), "to": round(at + n, 3)})
            at += n
        out[-1]["to"] = round(min(out[-1]["to"] + 0.3, t + float(s["sec"])), 3)
    return out


def _voice(script: dict, scenes: list[dict], folder: Path) -> tuple[list[dict], list[str]]:
    from studio import voice as V

    want, lang = settings(script)["voice"], lang_of(script)
    if want["kind"] != "computer":
        return [], []
    who = V.pick(lang, want["id"])
    if not who:
        return [], [f"This computer has no {'Japanese' if lang == 'ja' else 'English'} voice, so the explainer has none. Add one in the computer's speech settings."]
    keep, notes, out = folder / "voice", [], []
    why: list[str] = []
    said, gone = V.speak([words(s) for s in scenes], who, want["speed"], keep, want.get("readings"), why)
    for i, (s, t) in enumerate(zip(scenes, _starts(scenes)), 1):
        text = words(s)
        if text not in said:
            continue
        got, room = said[text], float(s["sec"]) - LEAD - TAIL
        if got["seconds"] > room:
            faster, _ = V.speak([text], who, round(min(want["speed"] * FASTEST, want["speed"] * got["seconds"] / max(room, 0.1) * 1.04), 2), keep, want.get("readings"))
            got = faster.get(text, got)
        if got["seconds"] > room + 0.1:
            notes.append(f"Scene {i} is too short for its words ({got['seconds']:.1f} s of speech), so it is silent.")
            continue
        dest = folder / f"say-{i}.wav"
        shutil.copy2(got["file"], dest)
        out.append({"file": str(dest), "at": round(t + LEAD, 3), "sec": got["seconds"]})
    if gone:
        notes.append(" ".join([f"{len(gone)} scene(s) could not be read aloud and stay silent.", *why]))
    return out, notes
