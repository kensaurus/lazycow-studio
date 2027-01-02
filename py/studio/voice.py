"""
FILE: py/studio/voice.py
PURPOSE: A read-aloud voice for app films and explainers that costs nothing and sends nothing: the natural voice when it
         was downloaded (studio.natural_voice), the voices this computer already has, or the person's own recording.
OVERVIEW: voices(lang) lists them. speak(lines, voice, speed, folder) -> {line: {"file", "seconds"}}; a line said before in
          the same voice is not made again. A line that cannot be made is left out and named, never a failed video.
          keep(folder, line, source): the person's own recording of one line, trimmed of silence at both ends.
DEPENDENCIES: Windows: powershell.exe 5.1 (py/studio/win/say.ps1). macOS: `say`. Elsewhere: the natural voice and own recordings. ffmpeg.
USAGE: from studio import voice; voice.speak(["Every guest gets a camera."], voice.pick("en"), 1.0, folder)
"""
from __future__ import annotations

import functools
import hashlib
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
import time
from pathlib import Path

from studio import lesson, natural_voice, reading, voice_models
from studio.config import DATA, TOOLS, ffmpeg_bin, ffprobe_bin
from studio.lock import only
from studio.media import SOUND_FORMATS

NO_WINDOW = getattr(subprocess, "CREATE_NO_WINDOW", 0)
PS = ["powershell.exe", "-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-File", str(Path(__file__).parent / "win" / "say.ps1")]
KEPT = DATA / "tmp" / "voices-here.json"  # what this computer answered last
LIKES = DATA / "voices.json"  # the project's own choice (liked)
LANGS = tuple(dict.fromkeys(("ja", "en", *lesson.TONGUES)))  # what a video speaks, and what a lesson teaches
SAMPLES = TOOLS / "voice" / "samples"  # lines a person played to hear a voice
LIKED = ("Zira", "Haruka", "Samantha", "Kyoko")  # the clearest of the built-in ones, first in the list


@functools.lru_cache(maxsize=1)
def _installed() -> tuple[dict, ...]:
    """Asked at most every ten minutes: Windows takes most of a second to answer, and every opened app waited for it."""
    try:
        if time.time() - KEPT.stat().st_mtime < 600:
            return tuple(json.loads(KEPT.read_text(encoding="utf-8")))
    except (OSError, ValueError):
        pass
    found = _ask()
    if found:
        try:
            KEPT.parent.mkdir(parents=True, exist_ok=True)
            part = KEPT.with_name(f"{KEPT.name}.{os.getpid()}.part")
            part.write_text(json.dumps(found, ensure_ascii=False), encoding="utf-8")
            os.replace(part, KEPT)
        except OSError:
            pass
    return found


def _ask() -> tuple[dict, ...]:
    try:
        if sys.platform == "win32":
            with tempfile.TemporaryDirectory() as tmp:
                out = Path(tmp) / "voices.json"
                subprocess.run([*PS, str(out)], capture_output=True, timeout=40, creationflags=NO_WINDOW)
                got = json.loads(out.read_text(encoding="utf-8"))
        elif sys.platform == "darwin":
            said = subprocess.run(["say", "-v", "?"], capture_output=True, text=True, timeout=20).stdout
            got = [{"id": m[1].strip(), "name": m[1].strip(), "lang": m[2].replace("_", "-"), "gender": ""} for m in re.finditer(r"^(.+?)\s{2,}([a-z]{2}_[A-Z]{2})\s", said, re.M)]
        else:
            got = []
    except (OSError, ValueError, subprocess.SubprocessError):
        got = []
    return tuple(sorted(got, key=lambda v: next((i for i, n in enumerate(LIKED) if n in v["name"]), 9)))


def voices(lang: str = "", paid: bool = False) -> list[dict]:
    """The natural ones first: a voice nobody chose by name is the first of the language. paid: also those of an AI service."""
    return (voice_models.voices(lang) + natural_voice.voices(lang) + [v for v in _installed() if not lang or v["lang"].lower().startswith(lang.lower())]
            + (_paid().voices(lang) if paid else []))


def _paid():
    from studio import paid_voice  # it loads the AI services, which a free voice never needs

    return paid_voice


def liked() -> dict[str, str]:
    """The voice this project's new videos start with, per language: {"ja": id, "en": id}."""
    try:
        got = json.loads(LIKES.read_text(encoding="utf-8"))
        return {k: v for k, v in got.items() if k in LANGS and isinstance(v, str)}
    except (OSError, ValueError, AttributeError):
        return {}


def like(lang: str, wanted: str) -> dict[str, str]:
    """Keep a voice as the project's own for a language; "" forgets it."""
    if lang not in LANGS:
        raise ValueError(f"lang: one of {', '.join(LANGS)}")
    if wanted and not any(v["id"] == wanted for v in voices(lang, paid=True)):
        raise ValueError("That voice is not here. Choose one from the list.")
    got = {**liked(), lang: wanted}
    LIKES.parent.mkdir(parents=True, exist_ok=True)
    part = LIKES.with_name(f"{LIKES.name}.{os.getpid()}.part")
    part.write_text(json.dumps({k: v for k, v in got.items() if v}), encoding="utf-8")
    os.replace(part, LIKES)
    return liked()


def pick(lang: str, wanted: str = "") -> dict | None:
    """The wanted voice when it is here and speaks the language, else the project's own, else the first that does. One that
    costs only when it is the wanted one: a voice that is gone is never replaced by one that costs."""
    own = liked().get(lang[:2].lower(), "")
    asked = [x for x in (wanted, "" if own.startswith("paid:") else own) if x]
    here = voices(lang, paid=wanted.startswith("paid:"))
    ours = ("natural", "paid", *voice_models.ENGINES)
    if (not here or any(x.partition(":")[0] not in ours and all(v["id"] != x for v in here) for x in asked)) and KEPT.is_file():  # added since the last answer: ask this computer now
        KEPT.unlink(missing_ok=True)
        getattr(_installed, "cache_clear", lambda: None)()
        here = voices(lang, paid=wanted.startswith("paid:"))
    return next((v for x in asked for v in here if v["id"] == x), next((v for v in here if not v.get("paid")), None))


def seconds(path: Path) -> float:
    try:
        return float(subprocess.run([str(ffprobe_bin()), "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", str(path)], capture_output=True, text=True, timeout=30).stdout.strip())
    except (ValueError, OSError, subprocess.SubprocessError):
        return 0.0


def key(line: str) -> str:
    return hashlib.sha1(re.sub(r"\s+", " ", line).strip().encode()).hexdigest()[:12]


def _clean(src: Path, dest: Path, full: bool = False, speed: float = 1.0) -> bool:
    """Silence off both ends, a little body, an even level: a built-in voice sounds thin and far away as it comes.
    full: a voice that needs no help, only trimmed and levelled. speed: for a voice that has no speed of its own."""
    trim = "silenceremove=start_periods=1:start_threshold=-46dB:start_silence=0.02"
    body = "" if full else "equalizer=f=180:t=q:w=1:g=2.5,equalizer=f=3400:t=q:w=1.1:g=2,acompressor=threshold=-20dB:ratio=3:attack=8:release=140:makeup=2,"
    tempo = f"atempo={speed:.2f}," if abs(speed - 1) > 0.01 else ""
    chain = f"aresample=48000,{trim},areverse,{trim},areverse,highpass=f=80,{body}{tempo}loudnorm=I=-18:TP=-2:LRA=7,aresample=48000"
    part = dest.with_name(f"{dest.stem}.{os.getpid()}.part.wav")  # a line with no sound in it never takes the place of a good one
    r = subprocess.run([str(ffmpeg_bin()), "-y", "-v", "error", "-protocol_whitelist", "file", *SOUND_FORMATS, "-i", str(src), "-map", "0:a:0", "-af", chain, "-ac", "1", str(part)], capture_output=True, timeout=60)
    ok = r.returncode == 0 and seconds(part) > 0.15
    if ok:
        part.replace(dest)
    part.unlink(missing_ok=True)
    return ok


def speak(lines: list[str], who: dict | None, speed: float, folder: Path, say: dict | None = None, why: list[str] | None = None, buy: bool = True, again: bool = False) -> tuple[dict[str, dict], list[str]]:
    """Each line as a WAV: ({line: {"file", "seconds"}}, [lines that could not be made]). say: how this app's names are said.
    why: takes the reason when a paid voice said no (a spending limit, no key). buy=False: a paid voice only gives the lines
    it has read before. again: a person pressed play, so a paid sound that could not be used is asked for once more."""
    lines = list(dict.fromkeys(x for x in lines if x.strip()))
    if not who or not lines:
        return {}, lines
    folder.mkdir(parents=True, exist_ok=True)
    natural, engine = who.get("natural"), who.get("engine")
    lang = who["lang"][:2].lower()
    said = {x: reading.read(x, lang, say) for x in lines}
    tag = f"{who['id']}|{speed:.2f}|{who['lang']}|{natural_voice.VERSION if natural and not engine else ''}|{natural_voice.READING}.{reading.VERSION}|"
    dest = {x: folder / f"say-{key(x)}-{hashlib.sha1((tag + said[x]).encode()).hexdigest()[:6]}.wav" for x in lines}
    todo = [x for x in lines if not dest[x].is_file() or dest[x].stat().st_size < 1000]  # an empty one is made again
    if todo:
        with tempfile.TemporaryDirectory() as tmp:
            raw = {x: Path(tmp) / f"{i}.{'aiff' if sys.platform == 'darwin' and not natural else 'wav'}" for i, x in enumerate(todo)}
            try:
                if who.get("paid"):
                    raw = _bought(folder, who["id"], {x: said[x] for x in todo}, Path(tmp), why, buy, again, lang)
                elif engine:
                    voice_models.say({said[x]: p for x, p in raw.items()}, who["id"])
                elif natural:
                    natural_voice.say({said[x]: p for x, p in raw.items()}, who["id"], who["lang"], speed)
                elif sys.platform == "win32":
                    todo_file = Path(tmp) / "lines.txt"
                    todo_file.write_text("".join(f"{p}\t{re.sub(chr(92) + 's+', ' ', said[x])}\n" for x, p in raw.items()), encoding="utf-8")
                    subprocess.run([*PS, str(Path(tmp) / "done.json"), str(todo_file), who["id"], f"{speed:.2f}"], capture_output=True, timeout=120, creationflags=NO_WINDOW)
                elif sys.platform == "darwin":
                    for x, p in raw.items():
                        subprocess.run(["say", "-v", who["id"], "-r", str(round(178 * speed)), "-o", str(p), "--", said[x]], capture_output=True, timeout=60)
            except (OSError, subprocess.SubprocessError):
                pass  # what was made is used; the rest is named below
            for x, p in raw.items():
                if p.is_file():
                    good = _clean(p, dest[x], bool(natural), speed if engine else 1.0)
                    if who.get("paid") and good:
                        _bad(p).unlink(missing_ok=True)
                    elif who.get("paid"):
                        _bad(p).touch()
                        if why is not None and (gave := "The AI service gave a sound that cannot be used. Press play beside the voice to ask for it again (it is paid again).") not in why:
                            why.append(gave)
    made = {x: {"file": str(dest[x]), "seconds": n} for x in lines if dest[x].is_file() and (n := round(seconds(dest[x]), 3)) > 0.1}
    return made, [x for x in lines if x not in made]


def _bought(folder: Path, who: str, said: dict[str, str], tmp: Path, why: list[str] | None, buy: bool, again: bool, lang: str = "") -> dict[str, Path]:
    """{line: its sound as the service gave it}. That file stays: another speed or a repair of the sound costs nothing again.
    One program at a time looks and buys, so a line asked for twice at once is paid once."""
    other = "" if lang in ("", "ja", "en") else f"|{lang}"  # the same letters may be a word of two languages
    kept = {x: folder / f"ai-{hashlib.sha1(f'{who}|{text}{other}'.encode()).hexdigest()[:16]}.wav" for x, text in said.items()}
    for p in kept.values():  # played before in the editor: paid already
        if not p.is_file() and (heard := SAMPLES / p.name).is_file():
            shutil.copyfile(heard, p)
    if not buy:
        return kept

    def keep(text: str, made: Path) -> None:
        part = new[text].with_name(f"{new[text].stem}.{os.getpid()}.part")
        shutil.copyfile(made, part)
        os.replace(part, new[text])

    with only(folder, "ai.lock", 300) as mine:
        new = {said[x]: p for x, p in kept.items() if not p.is_file() or not p.stat().st_size or (again and _bad(p).is_file())}
        reason = ""
        if new and mine:
            _, reason = _paid().say({text: tmp / p.name for text, p in new.items()}, who, keep, lang)
        elif new:
            reason = "Another video is being read right now. Try again in a minute."
    if reason and why is not None:
        why.append(reason)
    return kept


def _bad(sound: Path) -> Path:
    """The mark beside a paid sound that could not be used: it is not paid again unless a person presses play."""
    return sound.with_suffix(".bad")


def keep(folder: Path, line: str, source: Path) -> dict:
    """The person's own recording of one line."""
    folder.mkdir(parents=True, exist_ok=True)
    dest = folder / f"own-{key(line)}.wav"
    if not _clean(source, dest):
        raise ValueError("That recording has no sound in it. Check the microphone and try again.")
    return {"file": str(dest), "seconds": round(seconds(dest), 3)}


def own(folder: Path, lines: list[str]) -> dict[str, dict]:
    return {x: {"file": str(f), "seconds": round(seconds(f), 3)} for x in lines if (f := folder / f"own-{key(x)}.wav").is_file()}
