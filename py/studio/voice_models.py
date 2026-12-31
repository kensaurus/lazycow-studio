"""
FILE: py/studio/voice_models.py
PURPOSE: The best free read-aloud voices per language, each downloaded once and run on this computer: AivisSpeech and
         Irodori v5 for Japanese (they read kanji right and sound like a person), Phonon for English.
OVERVIEW: ENGINES says what each is made of: a program for this computer and its model, every file with its size and
          SHA-256. status(), install(engine, on_line), remove(engine), voices(lang), say(lines, id, speed).
DEPENDENCIES: studio.aivis; numpy (Phonon). The programs come with the download: speech.cpp (MIT) and ptts (MIT or Apache-2.0).
USAGE: from studio import voice_models; voice_models.say({"こんにちは。": Path("a.wav")}, "irodori:w1")
NOTES: Irodori has no fixed speakers: a voice is described in words, and the first line said in it is kept and used as
       the example for every later line, so one film has one speaker. Nothing is sent anywhere.
       What must be read in a certain way is put right before it gets here (studio.reading).
"""
from __future__ import annotations

import base64
import functools
import hashlib
import json
import os
import platform
import shutil
import stat
import subprocess
import sys
import wave
import zipfile
from pathlib import Path

from studio import aivis, natural_voice
from studio.config import NO_PROGRAMS, STORE, TOOLS

HOME = TOOLS / "voice"
NO_WINDOW = getattr(subprocess, "CREATE_NO_WINDOW", 0)
HERE = {"win32": "windows", "darwin": "macos"}.get(sys.platform, "linux") + "-" + {"amd64": "x64", "x86_64": "x64", "aarch64": "arm64"}.get(platform.machine().lower(), platform.machine().lower())

_CPP = "https://github.com/nyosegawa/speech.cpp/releases/download/v0.20.0/speech-0.20.0-"
_IRO = "https://huggingface.co/sakasegawa/Irodori-TTS-v5-Small-PDD-4step-GGUF/resolve/555e378bc9b97d75ea17888bfc2c03dcd256d479/"
_PHO = "https://huggingface.co/gradium/phonon-31m-en/resolve/0a1604157a6c659480e779361a61f809451d0d49/"
_PHV = "https://huggingface.co/gradium/phonon-voices/resolve/48cc4f312168a83651a71485b58640f09ad4bc36/voices/"
_AIV = "https://github.com/Aivis-Project/AivisSpeech-Engine/releases/download/1.3.1/AivisSpeech-Engine-"
_PY = "https://files.pythonhosted.org/packages/"
ASK = "こんにちは。今日は、このアプリの使い方をご紹介します。やり方はとても簡単なので、最後までゆっくり見ていってくださいね。"  # the example every voice says first

ENGINES: dict[str, dict] = {
    "aivis": {
        "name": "AivisSpeech", "lang": "ja", "license": "LGPL-3.0, voices ACML 1.0", "page": "https://github.com/Aivis-Project/AivisSpeech-Engine", "folder": "aivisspeech-1.3.1",
        # one-part .7z files; the program then brings its voices and its reading model from its maker (`more` bytes)
        "program": {
            "windows-x64": ("program.7z", _AIV + "Windows-x64-1.3.1.7z.001", 232904630, "76fe463bb68910090b9310a24248fa8e927fadc298f84e3d83b011cfdcf7cd80"),
            "macos-arm64": ("program.7z", _AIV + "macOS-arm64-1.3.1.7z.001", 222268450, "467d0414defed2ddc3896f6ddb07f07420299a7e93edb2653ad20573cb36fb96"),
            "macos-x64": ("program.7z", _AIV + "macOS-x64-1.3.1.7z.001", 223309292, "f1de541bcd49759bcc8e56e37829af5465b33e835441e39f8043fe370b3c3c41"),
            "linux-x64": ("program.7z", _AIV + "Linux-x64-1.3.1.7z.001", 356874257, "e985b43ee220e53c89f544e61eda0c88e92cf807657544548a92a89fd87d6b91"),
            "linux-arm64": ("program.7z", _AIV + "Linux-arm64-1.3.1.7z.001", 230857352, "e372b4038b7a7fc97cd07efbe7ae750c6d6dc2c34773cd844fbe3b97cdaf1ac7"),
        },
        "files": {}, "voices": {}, "more": 1_836_000_000,
    },
    "irodori": {
        "name": "Irodori v5", "lang": "ja", "license": "MIT", "page": "https://huggingface.co/sakasegawa/Irodori-TTS-v5-Small-PDD-4step-GGUF", "folder": "irodori-v5",
        # where: (address, bytes, SHA-256). A .zip or .whl is unpacked beside it.
        "program": {
            "windows-x64": ("program.zip", _CPP + "windows-x64-vulkan.zip", 21198547, "cf375bfb105aa46ec982c041cd03826d7ff8aff98e31d2cc5cb103bafa3f30c2"),
            "macos-arm64": ("program.zip", _CPP + "macos-arm64-metal.zip", 6974720, "51a42cc2b0ad5e084de9f82d9d382af9b777bfeb4f7f058c7fcbc1607940be3a"),
            "linux-x64": ("program.zip", _CPP + "linux-x64-vulkan.zip", 33623729, "5f674b2d7ea2303a75f85f28255b30738c66922c9538e5f45c7eb2ad93265389"),
        },
        "files": {"model.gguf": (_IRO + "Irodori-TTS-1.3B-PDD-4step-v5-Q8_0.gguf", 1759757216, "33b87bec3b9bcc7d777b7ecdaebd2b987584883098e119949f9aaf40cb3ad25d")},
        "voices": {
            "w1": ("Female", "落ち着いた自然な大人の女性の声。親しみやすいナレーション", 11),
            "w2": ("Female", "明るく元気な若い女性の声。友達に話すような自然な話し方", 5),
            "m1": ("Male", "落ち着いた自然な大人の男性の声。親しみやすいナレーション", 11),
            "m2": ("Male", "明るくさわやかな若い男性の声。友達に話すような自然な話し方", 7),
        },
    },
    "phonon": {
        "name": "Phonon", "lang": "en", "license": "Apache-2.0", "page": "https://huggingface.co/gradium/phonon-31m-en", "folder": "phonon-31m-en",
        "program": {
            "windows-x64": ("program.whl", _PY + "4b/0e/6f175b99352d4ccd814954e88b59912170cf7a4d0a0c5b4ca3b0a445870e/ptts-0.10.0-cp39-abi3-win_amd64.whl", 8573861, "02be556e2519c9bfe375a2ff2c055be29c453bbe784ab6c2c8bb555a8ac847d7"),
            "windows-arm64": ("program.whl", _PY + "02/20/2d1e7ff11f0bd73e4d0b600b66fbf2ccac8d209f595a8580963e431c011b/ptts-0.10.0-cp39-abi3-win_arm64.whl", 8026932, "10a2b9acae593d50d3baa4105f2d5258e4e1dd6d711e6f6c71d4cd06f5be663d"),
            "macos-arm64": ("program.whl", _PY + "76/c5/55a5620bf9b2b8cf96d2667de1e7f105f6861f6999ace5812e71132efc62/ptts-0.10.0-cp39-abi3-macosx_11_0_arm64.whl", 8253918, "b37509cf0510348cbfbb7d7f9e3f29dd36098b1fa75778fb68589566ffec0bff"),
            "macos-x64": ("program.whl", _PY + "c7/4d/7ebde7bb894efd597433be05b6e226491aeb018687247b609041c5eff794/ptts-0.10.0-cp39-abi3-macosx_10_12_x86_64.whl", 8503578, "3fe4c51ebeefcdd1a6ab547b634f1e9e56164772e1d5aecbc239ffea5eec4f46"),
            "linux-x64": ("program.whl", _PY + "5b/f1/aa0b74d2e2f284616e44c2649db8ee25ab6403171422ee464b470d83acf3/ptts-0.10.0-cp39-abi3-manylinux2014_x86_64.manylinux_2_17_x86_64.whl", 9195336, "1466c6084034ab72069672575380a07423bbf97cac9766b1a00b3a8213d6fe2e"),
            "linux-arm64": ("program.whl", _PY + "d1/24/bd27a0bd0ab0edf21b67d4ed7db0fe3ab24115c11ff43c4f4f6f3f234138/ptts-0.10.0-cp39-abi3-manylinux2014_aarch64.manylinux_2_17_aarch64.whl", 8243008, "c906f8f00dafe2e2dfa0d623aa62f6e8dc9cc4e54572de1f7ef6e3082929c809"),
        },
        "files": {
            "model/LICENSE": (_PHO + "LICENSE", 11357, "c71d239df91726fc519c6eb72d318ec65820627232b2f796219e87dcf35d0ab4"),
            "model/config.json": (_PHO + "config.json", 4634, "b5d0f88353638370d94035b7d73d7d6577c0554d78f8d7ecfd40490aae39ae85"),
            "model/tokenizer.json": (_PHO + "tokenizer.json", 277967, "691a00068fa7b989f2f3e5ae5daa2d1a5bb319f2d5360deafcfb19a8bb6e7936"),
            "model/default-voice.safetensors": (_PHO + "default-voice.safetensors", 256136, "dc537478eaadc1a5257fcda2e3501ab81e14c111a5d95a5838f350db2afd0f1a"),
            "model/model.q8.gguf": (_PHO + "model.q8.gguf", 64512352, "a7d9aad2cd6dc66473f24a08bc6d2939030ef4d751ef82349361fbef3272dbae"),
            "voices/everly.safetensors": (_PHV + "vjFyp2BcCyTlUmYb.safetensors", 256136, "958ea94da14f46dd48c7f64adac11ed2ad2aa45f7ccd165dfebab5272664402e"),
            "voices/hadley.safetensors": (_PHV + "bXwrkHhURL1VFJdG.safetensors", 256136, "a879938aa9a2df0a8220bdadef88137929f71e887bd91e7db205bd5fa11661d2"),
            "voices/delia.safetensors": (_PHV + "nGzMHMPAWGaJFHOo.safetensors", 256136, "a0c3dcb91b2247eca56536be9ae8e8becc1c807b1136c5fe101552d6a155b24a"),
            "voices/imogen.safetensors": (_PHV + "gDT1nz7Ie36ZhL-C.safetensors", 256136, "1980ab3c35fa98a25b5f3b5e643fd852e14ca8a12a4a26b06aaf1abf2a8c68b1"),
            "voices/trevor.safetensors": (_PHV + "0zLApsZfVLLNaEGl.safetensors", 256136, "dc1341c8937af5534e6bbcc5c0fc5e7c10312229b59061228074f93683fe2261"),
            "voices/preston.safetensors": (_PHV + "qIxlZ7Ei8KvWlyQH.safetensors", 256136, "6e04b84d3ae8751b22bca0a4f63936f9cb648f4f2182b2d0788071ea1c0b68a1"),
            "voices/hugh.safetensors": (_PHV + "YyKcxPG7iIgS3jsK.safetensors", 256136, "3169d74b47a54d1eb15e4c243f56393abe9fe90c7e1c308ecf96ee67618b152a"),
        },
        "voices": {"everly": ("Female", "", 3), "hadley": ("Female", "", 3), "delia": ("Female", "", 3), "imogen": ("Female", "", 3), "trevor": ("Male", "", 3), "preston": ("Male", "", 3), "hugh": ("Male", "", 3)},
    },
}
READY = "ready.txt"  # written last: the program is unpacked and every file was checked


def label(engine: str) -> str:
    return f"Voice made by a computer ({ENGINES[engine]['name']})"


def _home(engine: str) -> Path:
    return HOME / ENGINES[engine]["folder"]


def quiet() -> None:
    """No voice engine is left running: a renderer needs the memory."""
    aivis.end(_home("aivis"))


def _parts(engine: str) -> list[tuple[str, str, int, str]]:
    e = ENGINES[engine]
    program = e["program"].get(HERE)
    return ([program] if program else []) + [(name, *what) for name, what in e["files"].items()]


def installed(engine: str) -> bool:
    home = _home(engine)
    if engine == "aivis":
        return (home / READY).is_file() and aivis.program(home).is_file()
    try:
        return (home / READY).is_file() and all((home / name).stat().st_size == size for name, _, size, _ in _parts(engine) if not name.startswith("program."))
    except OSError:
        return False


def _megabytes(engine: str) -> int:
    return round((sum(p[2] for p in _parts(engine)) + ENGINES[engine].get("more", 0)) / 1e6)


def status() -> list[dict]:
    """Every engine that runs on this computer: whether it is here, how large it is and what it may be used for."""
    return [{"id": k, "name": e["name"], "lang": e["lang"], "installed": installed(k), "megabytes": _megabytes(k), "license": e["license"], "page": e["page"],
             "label": label(k), "folder": str(_home(k))} for k, e in ENGINES.items() if HERE in e["program"] and not STORE]


def voices(lang: str = "") -> list[dict]:
    """In the shape of studio.voice, the best first; [] for what is not installed."""
    out = []
    for k, e in ENGINES.items():
        if (lang and e["lang"] != lang[:2].lower()) or not installed(k):
            continue
        if k == "aivis":
            out += [{"id": f"aivis:{v['id']}", "name": " · ".join(x for x in (v["name"], v["style"]) if x), "lang": "ja", "gender": "", "natural": v["id"], "engine": k, "n": i + 1,
                     "label": label(k), **({} if v["free"] else {"terms": True})} for i, v in enumerate(aivis.voices(_home(k)))]
            continue
        n = {"Female": 0, "Male": 0}
        for v, (sex, _, _) in e["voices"].items():
            n[sex] += 1
            out.append({"id": f"{k}:{v}", "name": f"{e['name']}, {'woman' if sex == 'Female' else 'man'} {n[sex]}", "lang": e["lang"], "gender": sex, "natural": v, "engine": k, "n": n[sex], "label": label(k)})
    return out


def install(engine: str, on_line=None) -> dict:
    """Download what is missing, check it, unpack the program. Safe to run again after a stop."""
    if engine not in ENGINES:
        raise ValueError(f"engine: one of {', '.join(ENGINES)}")
    if installed(engine):  # a film may be speaking with it right now: nothing is touched
        return next(s for s in status() if s["id"] == engine)
    if STORE:
        raise RuntimeError(NO_PROGRAMS)
    parts, home = _parts(engine), _home(engine)
    if HERE not in ENGINES[engine]["program"]:
        raise RuntimeError(f"{ENGINES[engine]['name']} has no program for this computer ({HERE}).")
    total = sum(p[2] for p in parts) + ENGINES[engine].get("more", 0)
    free = shutil.disk_usage(next(p for p in (home, *home.parents) if p.exists())).free
    if free < total * 1.3:
        raise RuntimeError(f"The voice needs {round(total / 1e6)} MB and this disk has {round(free / 1e6)} MB free.")
    (home / READY).unlink(missing_ok=True)
    done, told = 0, -1

    def moved(n: int) -> None:
        nonlocal done, told
        done += n
        if on_line and done // 8_000_000 != told:
            told = done // 8_000_000
            on_line(round(done / 1e6), round(total / 1e6))

    for name, url, size, sha in sorted(parts, key=lambda p: p[2]):
        natural_voice.fetch(url, home / name, size, sha, moved)
    program = home / parts[0][0]
    if engine == "aivis":
        came = 0

        def told(n: int) -> None:
            nonlocal came
            moved(max(0, n - came))
            came = max(came, n)

        aivis.install(home, program, ENGINES[engine]["more"], told)
        (home / READY).write_text("checked\n", encoding="utf-8")
        return next(s for s in status() if s["id"] == engine)
    folder, new = home / "program", home / "program.new"
    shutil.rmtree(new, ignore_errors=True)
    with zipfile.ZipFile(program) as z:  # a checked file; extractall keeps every name inside the folder
        z.extractall(new)
        for x in z.infolist():  # a link to a library beside it comes out as a text file with its name: the library itself goes there
            if stat.S_ISLNK(x.external_attr >> 16) and (real := z.read(x).decode()) in z.namelist() and "/" not in real:
                shutil.copyfile(new / real, new / x.filename)
    shutil.rmtree(folder, ignore_errors=True)
    if folder.exists():
        raise RuntimeError("An older copy of the voice is in use. Wait for the video that is being made, then try again.")
    new.replace(folder)
    if engine == "irodori" and os.name != "nt":
        _program().chmod(0o755)
    (home / READY).write_text("checked\n", encoding="utf-8")
    _phonon.cache_clear()
    return next(s for s in status() if s["id"] == engine)


def remove(engine: str) -> None:
    """Free the space. The folder holds nothing of the person's own: the download and the voices' first lines."""
    _phonon.cache_clear()
    if engine in ENGINES and _home(engine).is_dir():
        (_home(engine) / READY).unlink(missing_ok=True)  # first: half a voice is never taken for a whole one
        if engine == "aivis":
            aivis.remove(_home(engine))
        shutil.rmtree(_home(engine), ignore_errors=True)


# ---------- Irodori (speech.cpp) ----------
WAIT = 240  # seconds without a word from the program before it is stopped


def _program() -> Path:
    name = "speech.exe" if os.name == "nt" else "speech"
    return next(iter(sorted((_home("irodori") / "program").rglob(name))), _home("irodori") / "program" / name)


def _irodori(jobs: list[tuple[str, Path]], extra: dict, speaker: Path | None = None) -> list[str]:
    """Say every line with the model loaded once (the program's worker: a JSON object a line, in and out)."""
    import queue
    import threading

    cmd = [str(_program()), "worker", str(_home("irodori") / "model.gguf"), "--no-warmup", *(["--add-voice", f"me={speaker}"] if speaker else [])]
    gone, pcm = {str(i): text for i, (text, _) in enumerate(jobs)}, {}
    with subprocess.Popen(cmd, stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.DEVNULL, creationflags=NO_WINDOW) as p:
        said: queue.Queue = queue.Queue()

        def ask() -> None:  # from its own thread: a program that stops reading would hold a long list here for ever
            try:
                for i, (text, _) in enumerate(jobs):
                    p.stdin.write((json.dumps({"type": "synthesize", "id": str(i), "text": text, "codec_decoder": "w768-48k", **extra}, ensure_ascii=False) + "\n").encode())
                p.stdin.close()  # it answers what it has, then ends by itself
            except (OSError, ValueError):
                pass  # it ended early: the lines it did not say are named below

        asking = threading.Thread(target=ask, daemon=True)
        threading.Thread(target=lambda: [said.put(x) for x in p.stdout] + [said.put(b"")], daemon=True).start()
        try:
            asking.start()
            rate = 48000
            while line := said.get(timeout=WAIT):
                m = json.loads(line)
                if m["type"] == "ready":
                    rate = int(m["model"].get("sample_rate") or rate)
                elif m["type"] == "chunk":
                    pcm.setdefault(m["id"], []).append(base64.b64decode(m["pcm"]))
                elif m["type"] == "end" and pcm.get(m["id"]):  # an end with no sound is a line that was not said
                    with wave.open(str(jobs[int(m["id"])][1]), "wb") as w:
                        w.setparams((1, 2, rate, 0, "NONE", ""))
                        w.writeframes(b"".join(pcm.pop(m["id"], [])))
                    gone.pop(m["id"])
                elif m["type"] in ("error", "fatal"):
                    print(f"WARN Irodori: {str(m['error'].get('message'))[:200]}", file=sys.stderr, flush=True)
        except (queue.Empty, OSError, ValueError) as err:
            print(f"WARN Irodori stopped: {type(err).__name__} {err}", file=sys.stderr, flush=True)
        finally:
            if p.poll() is None:
                p.kill()
            asking.join(5)
            try:
                p.stdin.close()
            except (OSError, ValueError):
                pass  # what it never read is thrown away
    return list(gone.values())


def _example(voice: str) -> Path:
    """The voice's own first line: every later line is said by the same speaker."""
    _, says, seed = ENGINES["irodori"]["voices"][voice]
    dest = _home("irodori") / "voices" / f"{voice}-{hashlib.sha1(f'{says}|{seed}|{ASK}'.encode()).hexdigest()[:8]}.wav"
    if not dest.is_file():
        dest.parent.mkdir(parents=True, exist_ok=True)
        part = dest.with_name(f"{dest.stem}.{os.getpid()}.part.wav")
        if _irodori([(ASK, part)], {"voice": "none", "voice_caption": says, "instructions": "友人に話すように、自然に、はっきりと", "seed": seed}):
            raise RuntimeError("the voice could not be made")
        os.replace(part, dest)
    return dest


# ---------- Phonon (ptts) ----------
@functools.lru_cache(maxsize=1)
def _phonon():
    home = _home("phonon")
    sys.path.insert(0, str(home / "program"))
    try:
        import ptts
    finally:
        sys.path.remove(str(home / "program"))
    model = ptts.TTS(str(home / "model"), lang="en", quant="q8")
    for v in ENGINES["phonon"]["voices"]:
        model.add_voice(v, str(home / "voices" / f"{v}.safetensors"))
    return model


def say(lines: dict[str, Path], who: str) -> list[str]:
    """Write each line as a WAV: {what is read: where}. Returns the lines that could not be made."""
    engine, _, voice = who.partition(":")
    if engine not in ENGINES or not installed(engine) or not any(v["id"] == who for v in voices()):
        return list(lines)
    if engine == "aivis":
        try:
            return aivis.say(_home(engine), lines, voice)
        except (RuntimeError, OSError) as err:
            print(f"WARN {err}", file=sys.stderr, flush=True)
            return list(lines)
    seed, gone = ENGINES[engine]["voices"][voice][2], []
    try:
        if engine == "irodori":
            return _irodori(list(lines.items()), {"voice": "me", "seed": seed}, _example(voice))
        model = _phonon()
    except Exception as err:  # noqa: BLE001 - the lines are named to the person; the reason goes to the log
        print(f"WARN {ENGINES[engine]['name']} does not start: {type(err).__name__}: {err}", file=sys.stderr, flush=True)
        return list(lines)
    for text, dest in lines.items():
        try:
            model.save(str(dest), text, voice=voice, seed=seed)
        except Exception as err:  # noqa: BLE001
            print(f"WARN Phonon could not read a line: {type(err).__name__}: {err}", file=sys.stderr, flush=True)
            gone.append(text)
    return gone
