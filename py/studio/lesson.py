"""
FILE: py/studio/lesson.py
PURPOSE: The scenes that teach and play: a word, one sound in several tones, say it after me, a quiz, a talk, building a
         word, a countdown. What each needs, what is said in it and when each part appears.
OVERVIEW: SCENES joins studio.explainer.SCENES. check() names what is wrong. pieces(scene) is what is said, in order, each
          in the language of the film or the one it teaches; an empty piece is a pause for the viewer. beats() gives every
          piece its second, so the drawing (src/lesson.tsx), the voice and the effects agree.
DEPENDENCIES: shared/tongues.json (the languages, their letters and tones).
USAGE: from studio import lesson; lesson.pieces(scene); lesson.beats(scene, seconds)
NOTES: A taught word is {"t": the word in its own letters, "read": how it sounds, "ja": what it means, "en": the same in
       English, "tones": ["rising"]}. As everywhere, "ja" holds the main words of the film, in whatever language it is.
"""
from __future__ import annotations

import json
import re

from studio.config import ROOT

TONGUES: dict[str, dict] = json.loads((ROOT / "shared" / "tongues.json").read_text(encoding="utf-8"))["tongues"]
_LETTERS = {k: re.compile(f"[{v['letters']}]") for k, v in TONGUES.items() if v.get("letters")}
SCENES: dict[str, dict] = {
    "word": {"need": ("word",), "media": {"src": "full"}, "room": (17.3, 2)},
    "tones": {"need": ("words",), "list": ("words", 2, 5), "room": (17.3, 2)},
    "turn": {"need": ("word",), "media": {"src": "full"}, "room": (17.3, 2)},
    "quiz": {"need": ("options", "answer"), "media": {"src": "full"}, "list": ("options", 2, 4), "room": (17.3, 2)},
    "talk": {"need": ("lines",), "media": {"src": "full"}, "list": ("lines", 2, 5), "room": (17.3, 2)},
    "build": {"need": ("parts", "whole"), "list": ("parts", 2, 4), "room": (17.3, 2)},
    "rank": {"need": ("items",), "media": {"src": "full"}, "list": ("items", 2, 5), "room": (17.3, 2)},
}
THINK = {"turn": (1.6, 3.0), "quiz": (2.4, 3.5)}  # the shortest and longest pause for the viewer, in seconds
LEAD, TAIL, BREATH = 0.3, 0.35, 0.22  # before the first piece, after the last, between two
ROOM = {"word": 11.0, "tones": 6.0, "turn": 11.0, "quiz": 9.0, "talk": 15.0, "build": 7.0}  # em of a taught word on one line


def is_lesson(scene) -> bool:
    return isinstance(scene, dict) and scene.get("kind") in SCENES


def of(text: str) -> str:
    """The language whose own letters the text uses, "" for one that shares them (Latin letters, Chinese characters)."""
    return next((k for k, r in _LETTERS.items() if r.search(str(text or ""))), "")


def taught(scene: dict) -> list[dict]:
    """Every object of a scene that may hold a word of the taught language."""
    got = [scene.get("word"), scene.get("whole"), *(scene.get("words") or []), *(scene.get("options") or []), *(scene.get("parts") or []),
           *(scene.get("lines") or [])] if is_lesson(scene) else []
    return [x for x in got if isinstance(x, dict)]


def tongue(script: dict) -> str:
    """The language this film teaches: the one it names, else the one its taught words are written in; "" when it teaches none."""
    named = script.get("learn")
    named = str(named.get("lang") or "") if isinstance(named, dict) else str(named or "")
    if named in TONGUES:
        return named
    words = [str(w.get("t") or "") for s in script.get("scenes") or [] for w in taught(s)]
    return next((x for x in map(of, words) if x), "")


def _word(w) -> str:
    return str((w or {}).get("t") or "").strip()


def _home(w) -> str:
    return str((w or {}).get("ja") or (w or {}).get("en") or "").replace("*", "").strip() if isinstance(w, dict) else ""


def pieces(scene: dict) -> list[dict]:
    """[{"text", "learn"}] in the order they come; {"text": "", "think": True} is the viewer's own time. Its place in the
    list is the number of its beat: src/lesson.tsx counts the same way."""
    kind = scene.get("kind")
    says = lambda w: {"text": _word(w), "learn": True} if _word(w) else {"text": _home(w), "learn": False}  # noqa: E731
    head = {"text": str(scene.get("say") or scene.get("ja") or "").replace("*", "").replace("\n", " ").strip(), "learn": False}
    think = {"text": "", "learn": False, "think": True}
    if kind == "word":
        w = scene.get("word") or {}
        return [says(w), {"text": _home(w), "learn": False}, says(w)]
    if kind == "tones":
        return [says(w) for w in scene.get("words") or []]
    if kind == "turn":
        w = scene.get("word") or {}
        return [head, says(w), think, says(w)]
    if kind == "quiz":
        options, n = scene.get("options") or [], scene.get("answer")
        right = options[n - 1] if isinstance(n, int) and not isinstance(n, bool) and 1 <= n <= len(options) else {}
        return [head, says(scene["word"]) if isinstance(scene.get("word"), dict) else {"text": "", "learn": False}, think, says(right)]
    if kind == "talk":
        return [says(w) for w in scene.get("lines") or []]
    if kind == "build":
        return [*(says(w) for w in scene.get("parts") or []), says(scene.get("whole"))]
    if kind == "rank":
        return [head, *({"text": _home(w), "learn": False} for w in reversed(scene.get("items") or []))]
    return []


def takes(text: str, lang: str, speed: float = 1.0) -> float:
    """About how long words of a taught language take to say."""
    letters = len(re.sub(r"\s", "", text))
    return (letters / float((TONGUES.get(lang) or {}).get("perSecond") or 14) + 0.35) / speed


def beats(scene: dict, seconds: list[float]) -> list[float]:
    """The second each piece starts, inside the scene: as said one after the other, the viewer's own time as long as there is
    room for, and everything closer together when the scene is short. seconds: how long each piece takes to say."""
    bits, room = pieces(scene), float(scene.get("sec") or 5) - LEAD - TAIL
    if not bits:
        return []
    low, high = THINK.get(str(scene.get("kind")), (0.0, 0.0))
    long = [low if b.get("think") else max(0.0, s) for b, s in zip(bits, seconds)]
    said = sum(long) + sum(BREATH for s in long[:-1] if s)
    spare = max(0.0, room - said)
    if any(b.get("think") for b in bits):
        more = min(spare, high - low)
        long = [s + more if b.get("think") else s for b, s in zip(bits, long)]
        spare -= more
    between = BREATH + min(0.4, spare / max(1, len(bits)))
    out, t = [], LEAD
    for s in long:
        out.append(t)
        t += s + (between if s else 0)
    end = out[-1] + long[-1]
    squeeze = min(1.0, room / max(0.1, end - LEAD))
    return [round(LEAD + (x - LEAD) * squeeze, 3) for x in out]


def least(scene: dict, seconds: list[float]) -> float:
    """The shortest this scene can be with everything said and the pause kept."""
    low = THINK.get(str(scene.get("kind")), (0.0, 0.0))[0]
    long = [low if b.get("think") else s for b, s in zip(pieces(scene), seconds)]
    return LEAD + TAIL + sum(long) + sum(BREATH for s in long[:-1] if s)


def texts(scene: dict) -> list[tuple[str, str]]:
    """(where, text) for the taught words and what stands beside them. items and lines are read by the callers already."""
    out: list[tuple[str, str]] = []
    if not is_lesson(scene):
        return out
    for key in ("word", "whole", "words", "options", "parts", "lines"):
        got = scene.get(key)
        for i, w in enumerate(got if isinstance(got, list) else [got] if isinstance(got, dict) else [], 1):
            where = f"{key}[{i}]" if isinstance(got, list) else key
            out += [(f"{where}.{k}", str(w[k])) for k in ("t", "read", "ja", "en") if isinstance(w, dict) and isinstance(w.get(k), str) and not (key == "lines" and k in ("ja", "en"))]
    return out


def check(at: str, scene: dict, lang: str, width) -> list[str]:
    """What is wrong with one lesson scene. lang: the taught language; width: studio.explainer.text_em."""
    errors: list[str] = []
    kind, tones = scene["kind"], (TONGUES.get(lang) or {}).get("tones") or {}

    def one(where: str, w, need_word: bool, meaning: bool = True) -> None:
        if not isinstance(w, dict) or not (_word(w) or _home(w)):
            errors.append(f'{at} {where}: {{"t": the word in its own letters, "read": how it sounds, "ja": what it means}}')
            return
        if need_word and not _word(w):
            errors.append(f"{at} {where}: t is missing (the word in its own letters)")
        if meaning and _word(w) and not _home(w):
            errors.append(f"{at} {where}: ja is missing (what the word means)")
        if _word(w) and not lang:
            errors.append(f'{at} {where}: say which language this is: "learn": {{"lang": one of {", ".join(TONGUES)}}}')
        if width(_word(w)) > ROOM.get(kind, 11.0) * (2 if kind == "talk" else 1):
            errors.append(f"{at} {where}: 「{_word(w)}」 is too long to read big here; use a shorter one")
        if width(str(w.get("read") or "")) > 26 or width(_home(w)) > (30 if kind == "talk" else 22):
            errors.append(f"{at} {where}: the words beside 「{_word(w) or _home(w)}」 are too long for one line")
        got = w.get("tones")
        if got is not None and not (isinstance(got, list) and len(got) <= 8 and all(x in tones for x in got)):
            errors.append(f"{at} {where}: tones is a list, one for each syllable, of {', '.join(tones)}" if tones else f"{at} {where}: this language has no tones here; leave tones out")

    if kind in ("word", "turn"):
        one("word", scene.get("word"), True)
    if kind == "tones":
        for i, w in enumerate(scene.get("words") or [], 1):
            one(f"words[{i}]", w, True)
        some = [i for i, w in enumerate(scene.get("words") or [], 1) if isinstance(w, dict) and not w.get("tones")]
        if some and len(some) < len(scene.get("words") or []):  # none at all is a plain list of words
            errors.append(f"{at} words[{some[0]}]: tones is missing (the others have it), one of {', '.join(tones)}")
    if kind == "quiz":
        options, n = scene.get("options") or [], scene.get("answer")
        if scene.get("word") is not None:
            one("word", scene["word"], True, meaning=False)
        for i, w in enumerate(options, 1):
            one(f"options[{i}]", w, False, meaning=False)
        if not (isinstance(n, int) and not isinstance(n, bool) and 1 <= n <= max(1, len(options))):
            errors.append(f"{at}: answer is the number of the right option, 1 to {len(options)}")
    if kind == "talk":
        for i, w in enumerate(scene.get("lines") or [], 1):
            one(f"lines[{i}]", w, False)
            if isinstance(w, dict) and w.get("who") not in ("a", "b"):
                errors.append(f'{at} lines[{i}]: who is "a" (left) or "b" (right)')
    if kind == "build":
        for i, w in enumerate(scene.get("parts") or [], 1):
            one(f"parts[{i}]", w, False)
        one("whole", scene.get("whole"), False)
    if kind == "rank":
        for i, w in enumerate(scene.get("items") or [], 1):
            if not _home(w):
                errors.append(f"{at} items[{i}]: needs ja (and en); the first one is number 1")
            elif width(_home(w)) > 15:
                errors.append(f"{at} items[{i}]: 「{_home(w)}」 is too long for one line; about 15 letters fit")
    return errors
