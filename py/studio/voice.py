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
import subprocess
import sys
import tempfile
import time
from pathlib import Path

from studio import natural_voice
from studio.config import DATA, ffmpeg_bin, ffprobe_bin

NO_WINDOW = getattr(subprocess, "CREATE_NO_WINDOW", 0)
PS = ["powershell.exe", "-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-File", str(Path(__file__).parent / "win" / "say.ps1")]
KEPT = DATA / "tmp" / "voices-here.json"  # what this computer answered last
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


def voices(lang: str = "") -> list[dict]:
    """The natural ones first: a voice nobody chose by name is the first of the language."""
    return natural_voice.voices(lang) + [v for v in _installed() if not lang or v["lang"].lower().startswith(lang.lower())]


def pick(lang: str, wanted: str = "") -> dict | None:
    """The wanted voice when it is here and speaks the language, else the first that does."""
    here = voices(lang)
    known = any(v["id"] == wanted for v in here) if wanted and not wanted.startswith("natural:") else bool(here)
    if not known and KEPT.is_file():  # added since the last answer: ask this computer now
        KEPT.unlink(missing_ok=True)
        getattr(_installed, "cache_clear", lambda: None)()
        here = voices(lang)
    return next((v for v in here if v["id"] == wanted), here[0] if here else None)


def seconds(path: Path) -> float:
    try:
        return float(subprocess.run([str(ffprobe_bin()), "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", str(path)], capture_output=True, text=True, timeout=30).stdout.strip())
    except (ValueError, OSError, subprocess.SubprocessError):
        return 0.0


def key(line: str) -> str:
    return hashlib.sha1(re.sub(r"\s+", " ", line).strip().encode()).hexdigest()[:12]


def _clean(src: Path, dest: Path, full: bool = False) -> bool:
    """Silence off both ends, a little body, an even level: a built-in voice sounds thin and far away as it comes.
    full: a voice that needs no help, only trimmed and levelled."""
    trim = "silenceremove=start_periods=1:start_threshold=-46dB:start_silence=0.02"
    body = "" if full else "equalizer=f=180:t=q:w=1:g=2.5,equalizer=f=3400:t=q:w=1.1:g=2,acompressor=threshold=-20dB:ratio=3:attack=8:release=140:makeup=2,"
    chain = f"aresample=48000,{trim},areverse,{trim},areverse,highpass=f=80,{body}loudnorm=I=-18:TP=-2:LRA=7,aresample=48000"
    r = subprocess.run([str(ffmpeg_bin()), "-y", "-v", "error", "-protocol_whitelist", "file", "-i", str(src), "-map", "0:a:0", "-af", chain, "-ac", "1", str(dest)], capture_output=True, timeout=60)
    return r.returncode == 0 and seconds(dest) > 0.15


def speak(lines: list[str], who: dict | None, speed: float, folder: Path) -> tuple[dict[str, dict], list[str]]:
    """Each line as a WAV: ({line: {"file", "seconds"}}, [lines that could not be made])."""
    lines = list(dict.fromkeys(x for x in lines if x.strip()))
    if not who or not lines:
        return {}, lines
    folder.mkdir(parents=True, exist_ok=True)
    natural = who.get("natural")
    tag = hashlib.sha1((f"{who['id']}|{speed:.2f}" + (f"|{who['lang']}|{natural_voice.VERSION}|{natural_voice.READING}" if natural else "")).encode()).hexdigest()[:6]
    dest = {x: folder / f"say-{key(x)}-{tag}.wav" for x in lines}
    todo = [x for x in lines if not dest[x].is_file()]
    if todo:
        with tempfile.TemporaryDirectory() as tmp:
            raw = {x: Path(tmp) / f"{i}.{'aiff' if sys.platform == 'darwin' and not natural else 'wav'}" for i, x in enumerate(todo)}
            try:
                if natural:
                    natural_voice.say(raw, who["id"], who["lang"], speed)
                elif sys.platform == "win32":
                    todo_file = Path(tmp) / "lines.txt"
                    todo_file.write_text("".join(f"{p}\t{re.sub(chr(92) + 's+', ' ', x)}\n" for x, p in raw.items()), encoding="utf-8")
                    subprocess.run([*PS, str(Path(tmp) / "done.json"), str(todo_file), who["id"], f"{speed:.2f}"], capture_output=True, timeout=120, creationflags=NO_WINDOW)
                elif sys.platform == "darwin":
                    for x, p in raw.items():
                        subprocess.run(["say", "-v", who["id"], "-r", str(round(178 * speed)), "-o", str(p), "--", x], capture_output=True, timeout=60)
            except (OSError, subprocess.SubprocessError):
                pass  # what was made is used; the rest is named below
            for x, p in raw.items():
                if p.is_file():
                    _clean(p, dest[x], bool(natural))
    made = {x: {"file": str(dest[x]), "seconds": round(seconds(dest[x]), 3)} for x in lines if dest[x].is_file()}
    return {x: v for x, v in made.items() if v["seconds"] > 0.1}, [x for x in lines if x not in made]


def keep(folder: Path, line: str, source: Path) -> dict:
    """The person's own recording of one line."""
    folder.mkdir(parents=True, exist_ok=True)
    dest = folder / f"own-{key(line)}.wav"
    if not _clean(source, dest):
        dest.unlink(missing_ok=True)
        raise ValueError("That recording has no sound in it. Check the microphone and try again.")
    return {"file": str(dest), "seconds": round(seconds(dest), 3)}


def own(folder: Path, lines: list[str]) -> dict[str, dict]:
    return {x: {"file": str(f), "seconds": round(seconds(f), 3)} for x in lines if (f := folder / f"own-{key(x)}.wav").is_file()}
