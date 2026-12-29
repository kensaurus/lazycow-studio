"""
FILE: py/studio/aivis.py
PURPOSE: AivisSpeech's Japanese voices for App videos: its engine is downloaded once, started when a line is needed and
         stopped again. Which voices there are is asked from the engine, never written here: one a person adds in
         AivisSpeech is in the list too.
OVERVIEW: installed(), install(moved, on_line), remove(), voices(), say(lines, style). studio.voice_models hands over.
          One engine serves every program of the studio at once: awake.json names it, a lock lets only one of them start it,
          and a small watcher (python -m studio.aivis) stops it when nobody has used it for three minutes, also when the
          studio was closed or the job that started it was stopped. end() stops it now.
DEPENDENCIES: AivisSpeech Engine (LGPL-3.0; a VOICEVOX-style HTTP service on this computer) and its voices (Aivis Common
              Model License: free for business too, no credit needed); tar (Windows and macOS have one that reads .7z).
NOTES: The engine fetches its voices and its reading model from its maker the first time it starts, and keeps them where the
       AivisSpeech app keeps them, so both share one copy. Its error reports to the maker are switched off. Lines are not sent.
"""
from __future__ import annotations

import atexit
import contextlib
import http.client
import json
import os
import re
import shutil
import signal
import socket
import subprocess
import sys
import time
import urllib.parse
import urllib.request
from pathlib import Path

from studio.lock import only

NO_WINDOW = getattr(subprocess, "CREATE_NO_WINDOW", 0)
FREE = "Aivis Common Model License (ACML) 1.0"  # allows every use here; another licence is shown as such
START, LINE = 240, 120  # seconds the engine may take to start (it loads its voices), and for one line
IDLE = 180  # seconds without a line before the watcher stops the engine
BROKEN = (OSError, ValueError, http.client.HTTPException)  # no answer, or half of one
_live: dict = {}  # the engine this process started: {"p", "url", "home"}


def data() -> Path:
    """Where AivisSpeech keeps voices on this computer (its own path_utility.get_save_dir)."""
    if sys.platform == "win32":
        return Path(os.environ.get("APPDATA") or Path.home() / "AppData/Roaming") / "AivisSpeech-Engine"
    if sys.platform == "darwin":
        return Path.home() / "Library/Application Support/AivisSpeech-Engine"
    return Path(os.environ.get("XDG_DATA_HOME") or Path.home() / ".local/share") / "AivisSpeech-Engine"


def program(home: Path) -> Path:
    name = "run.exe" if os.name == "nt" else "run"
    return next(iter(sorted((home / "program").glob(f"*/{name}"))), home / "program" / name)


def _size(folder: Path) -> int:
    n = 0
    for root, _, files in os.walk(folder):
        for f in files:
            with contextlib.suppress(OSError):
                n += os.lstat(os.path.join(root, f)).st_size
    return n


def unpack(archive: Path, folder: Path) -> None:
    """A checked .7z, with the tar that Windows and macOS have (bsdtar), or 7-Zip."""
    windows = Path(os.environ.get("SystemRoot", "C:/Windows")) / "System32" / "tar.exe"
    tar = str(windows) if os.name == "nt" and windows.is_file() else shutil.which("bsdtar") or ("/usr/bin/tar" if sys.platform == "darwin" else None)
    seven = next((x for x in map(shutil.which, ("7zz", "7z", "7za")) if x), None)
    folder.mkdir(parents=True, exist_ok=True)
    if not tar and not seven:
        raise RuntimeError("The voice comes as a .7z file, and this computer has no program to open it. Install 7-Zip (7zz) or bsdtar, then try again.")
    cmd = [tar, "-xf", str(archive), "-C", str(folder)] if tar else [seven, "x", "-y", f"-o{folder}", str(archive)]
    r = subprocess.run(cmd, capture_output=True, timeout=900, creationflags=NO_WINDOW)
    if r.returncode:
        raise RuntimeError("The voice's file could not be opened. Try again.")


def _get(url: str, body: bytes | None = None, timeout: float = 10) -> bytes:
    """Only to this computer, and never through a proxy."""
    ask = urllib.request.Request(url, data=body, headers={"Content-Type": "application/json"})
    with urllib.request.build_opener(urllib.request.ProxyHandler({})).open(ask, timeout=timeout) as r:
        return r.read()


def _answers(url: str) -> bool:
    """Is it there? One that took the call and is too busy to answer is there too."""
    try:
        return bool(_get(f"{url}/version", timeout=4))
    except TimeoutError:
        return True
    except BROKEN:
        return False


def _patient(do):
    """Windows refuses a file for the moment another program has it open."""
    for last in (False,) * 9 + (True,):
        try:
            return do()
        except PermissionError:
            if last:
                raise
            time.sleep(0.02)


def _record(home: Path) -> dict | None:
    """What awake.json says: {"pid", "url", "used", "starting"?}. Only an address on this computer is believed."""
    try:
        got = json.loads(_patient(lambda: (home / "awake.json").read_text(encoding="utf-8")))
        return {**got, "pid": int(got["pid"]), "used": float(got.get("used") or 0)} if re.fullmatch(r"http://127\.0\.0\.1:\d+", got["url"]) and int(got["pid"]) > 0 else None
    except (OSError, ValueError, KeyError, TypeError):
        return None


def _awake(home: Path) -> dict | None:
    """The engine that is running for everybody, when it is there."""
    got = _record(home)
    return got if got and not got.get("starting") and _answers(got["url"]) else None


def _used(home: Path, got: dict) -> None:
    part = home / f"awake.{os.getpid()}.part"
    part.write_text(json.dumps({**got, "used": time.time()}), encoding="utf-8")
    _patient(lambda: os.replace(part, home / "awake.json"))


def _end(home: Path, got: dict) -> None:
    """Stop the engine of this record. The line it is reading is finished first."""
    if _answers(got["url"]) or (got.get("starting") and time.time() - got["used"] < START):  # never another program with an old number
        with only(home, "line.lock", 60), contextlib.suppress(OSError):
            os.kill(got["pid"], signal.SIGTERM)
            for _ in range(40):  # "stopped" is said when it is: on a busy computer it answered for a moment longer
                if not _answers(got["url"]):
                    break
                time.sleep(0.25)
    (home / "awake.json").unlink(missing_ok=True)


def stay() -> None:
    """Starting takes half a minute, so while voices are being compared the engine outlives this process."""
    p, home = _live.get("p"), _live.get("home")
    if p and p.poll() is None:
        _used(home, {"pid": p.pid, "url": _live["url"]})
        _live.clear()


def rest(home: Path, idle: float = IDLE, wait: float = 0) -> bool:
    """Stop the running engine when nobody used it for `idle` seconds. True: it is still in use."""
    if not (home / "awake.json").is_file():
        return False
    with only(home, "start.lock", wait) as mine:
        if not mine:
            return True  # it is being started right now
        got = _record(home)
        if got and time.time() - got["used"] < idle:
            return True
        if got:
            _end(home, got)
        (home / "awake.json").unlink(missing_ok=True)
    return False


def end(home: Path) -> None:
    """No engine after this, whoever started it: a renderer needs the gigabytes it holds."""
    stop()
    if home.is_dir():
        rest(home, 0, wait=60)  # one that is being started right now is waited for


def stop() -> None:
    """The engine this process started."""
    p, home = _live.pop("p", None), _live.pop("home", None)
    _live.clear()
    if p and p.poll() is None:
        with only(home, "line.lock", 60):
            p.kill()
        with contextlib.suppress(subprocess.TimeoutExpired):
            p.wait(10)
    if p and (_record(home) or {}).get("pid") == p.pid:
        (home / "awake.json").unlink(missing_ok=True)


atexit.register(stop)


def watch(home: Path, pid: int, every: float = 20) -> None:
    """Beside the engine from its start to its end: it must not stay when whatever started it is gone."""
    while (_record(home) or {}).get("pid") == pid and rest(home):
        time.sleep(every)


def _watcher(home: Path, pid: int) -> None:
    alone = {"creationflags": NO_WINDOW | getattr(subprocess, "CREATE_NEW_PROCESS_GROUP", 0)} if os.name == "nt" else {"start_new_session": True}
    with contextlib.suppress(OSError):
        subprocess.Popen([sys.executable, "-m", "studio.aivis", str(home), str(pid)], cwd=str(Path(__file__).parents[1]), stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, **alone)


def start(home: Path, wait: float = START, growing=None) -> str:
    """The engine's address. One that runs already is used; two programs that ask at once start one. growing: called while
    it starts (the first start downloads the voices); as long as it answers with a larger number, the time starts again."""
    if _live.get("p") and _live["p"].poll() is None:
        return _live["url"]
    with only(home, "start.lock", wait + 10) as mine:
        if kept := _awake(home):
            _used(home, kept)
            return kept["url"]
        if not mine:
            raise RuntimeError("AivisSpeech did not start.")
        if left := _record(home):  # whoever was starting it is gone
            _end(home, left)
        return _launch(home, wait, growing)


def _launch(home: Path, wait: float, growing) -> str:
    with socket.socket() as s:
        s.bind(("127.0.0.1", 0))
        port = s.getsockname()[1]
    p = subprocess.Popen([str(program(home)), "--host", "127.0.0.1", "--port", str(port), "--disable_sentry", "--disable_mutable_api", "--output_log_utf8"],
                         stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, creationflags=NO_WINDOW, cwd=str(program(home).parent))
    _live.update(p=p, url=f"http://127.0.0.1:{port}", home=home)
    _used(home, {"pid": p.pid, "url": _live["url"], "starting": True})
    _watcher(home, p.pid)
    end, had, told = time.monotonic() + wait, 0, time.monotonic()
    while time.monotonic() < end:
        if p.poll() is not None:
            break
        try:
            _get(f"{_live['url']}/version", timeout=2)
            _used(home, {"pid": p.pid, "url": _live["url"]})
            return _live["url"]
        except BROKEN:
            time.sleep(0.4)
        if time.monotonic() - told > 10:  # while this is fresh the engine is ours to stop, also when we are gone (_end)
            told = time.monotonic()
            _used(home, {"pid": p.pid, "url": _live["url"], "starting": True})
        if growing and (now := growing()) > had:
            had, end = now, time.monotonic() + wait
    stop()
    raise RuntimeError("AivisSpeech did not start.")


def install(home: Path, archive: Path, extra: int, told) -> None:
    """The checked archive becomes a working engine with its voices. told(bytes): how much of `extra` has come."""
    folder, new = home / "program", home / "program.new"
    end(home)
    shutil.rmtree(new, ignore_errors=True)
    unpack(archive, new)
    shutil.rmtree(folder, ignore_errors=True)
    if folder.exists():
        raise RuntimeError("An older copy of the voice is in use. Wait for the video that is being made, then try again.")
    new.replace(folder)
    if os.name != "nt":
        program(home).chmod(0o755)
    ours = home / "brought.json"  # what this studio brought there, so that removing it never takes a voice the person added
    had = json.loads(ours.read_text(encoding="utf-8"))["had"] if ours.is_file() else [str(p.relative_to(data())) for p in _kept()]
    ours.write_text(json.dumps({"had": had}), encoding="utf-8")

    def growing() -> int:
        n = _size(data() / "Models") + _size(data() / "BertModelCaches")
        told(min(n, extra))
        return n

    url = start(home, growing=growing)
    try:
        if not json.loads(_get(f"{url}/speakers", timeout=60)):
            raise RuntimeError("AivisSpeech started without a voice. Check the internet connection, then try again.")
        ours.write_text(json.dumps({"had": had, "ours": [x for p in _kept() if (x := str(p.relative_to(data()))) not in had]}), encoding="utf-8")
    finally:
        stop()
    archive.unlink(missing_ok=True)  # unpacked: a quarter of a gigabyte nobody needs twice


def _kept() -> list[Path]:
    return [p for where in ("Models", "BertModelCaches") for p in ((data() / where).iterdir() if (data() / where).is_dir() else [])]


def remove(home: Path) -> None:
    """What this studio brought into AivisSpeech's folder goes; what was there before, or came later, stays."""
    end(home)
    with contextlib.suppress(OSError, ValueError, KeyError):
        for name in json.loads((home / "brought.json").read_text(encoding="utf-8"))["ours"]:
            p = data() / name
            if p.parent.parent == data() and p.parent.name in ("Models", "BertModelCaches"):
                shutil.rmtree(p, ignore_errors=True) if p.is_dir() else p.unlink(missing_ok=True)


def voices(home: Path) -> list[dict]:
    """[{id, name, style, free}] from the engine's own list. It is large (pictures and samples), so a short copy is kept
    until the engine writes a new one."""
    big, small = data() / "aivm_infos_cache.json", home / "voices.json"
    try:
        st = big.stat()
        mark = f"{st.st_mtime_ns}|{st.st_size}"
    except OSError:
        return []
    with contextlib.suppress(OSError, ValueError, KeyError):
        kept = json.loads(small.read_text(encoding="utf-8"))
        if kept["mark"] == mark:
            return kept["voices"]
    out = []
    try:
        got = json.loads(big.read_text(encoding="utf-8"))
        order = {u: i for i, u in enumerate(got.get("default_model_uuid_order") or [])}
        for uid, v in sorted(got["aivm_infos"].items(), key=lambda kv: order.get(kv[0], 99)):
            free = FREE in str(v["manifest"].get("license"))[:200]
            for s in v["speakers"]:
                styles = [y for y in s["speaker"]["styles"] if y.get("type", "talk") == "talk"]
                out += [{"id": str(int(y["id"])), "name": str(s["speaker"]["name"])[:60], "style": str(y["name"])[:40] if len(styles) > 1 else "", "free": free} for y in styles]
        part = small.with_name(f"voices.{os.getpid()}.part")
        part.write_text(json.dumps({"mark": mark, "voices": out}, ensure_ascii=False), encoding="utf-8")
        os.replace(part, small)
    except (OSError, ValueError, KeyError, TypeError, AttributeError) as err:
        print(f"WARN AivisSpeech's list of voices could not be read: {type(err).__name__}: {err}", file=sys.stderr, flush=True)
    return out


def say(home: Path, lines: dict[str, Path], style: str) -> list[str]:
    """Each line as a WAV; returns the ones that could not be made."""
    url, gone = start(home), []
    for text, dest in lines.items():
        for again in (False, True):
            try:
                with only(home, "line.lock", LINE):
                    if (got := _record(home)) and got["url"] == url:
                        _used(home, got)
                    q = json.loads(_get(f"{url}/audio_query?{urllib.parse.urlencode({'speaker': style, 'text': text})}", b"", LINE))
                    q["outputSamplingRate"], q["outputStereo"] = 44100, False
                    Path(dest).write_bytes(_get(f"{url}/synthesis?speaker={int(style)}", json.dumps(q).encode(), LINE))
                break
            except BROKEN as err:
                if not again and not _answers(url):  # another program stopped it between two lines
                    with contextlib.suppress(RuntimeError, OSError):
                        url = start(home)
                        continue
                print(f"WARN AivisSpeech could not read a line: {type(err).__name__}: {err}", file=sys.stderr, flush=True)
                gone.append(text)
                break
    return gone


if __name__ == "__main__":
    watch(Path(sys.argv[1]), int(sys.argv[2]))
