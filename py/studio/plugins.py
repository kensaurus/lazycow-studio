"""
FILE: py/studio/plugins.py
PURPOSE: Networks other people wrote: a folder with a plugin.json and a Python file, switched on by a person.
OVERVIEW: A plugin lives in <STUDIO_HOME>/plugins/<id>/ and is OFF until a person presses On in Settings › Accounts.
          turn(id, on, seen) keeps that yes in <STUDIO_HOME>/plugins.json beside the SHA-256 of every file in the
          folder: one changed file and the plugin is off again until somebody looks. listing() is what the page and the
          MCP tool show; active() gives studio.publish the connectors of those that are on; channels() gives their
          entries for the channel list (server/plugins.mjs reads the same file for the page's side).
          The bytes that were checked are the bytes that run: a plugin's files are read once, and imported from memory.
DEPENDENCIES: studio.connectors.contract
USAGE: from studio import plugins; plugins.listing(); plugins.turn("peertube", True, "<hash>")
NOTES: A plugin is a program and may do what the studio may do: the check says "these are the files you looked at", not
       "these files are safe". The studio downloads none. A broken one is reported and never stops the others.
       server/plugins.mjs hashes the same way (py/tests/test_plugins.py and test/plugins.test.mjs share a sample).
"""
from __future__ import annotations

import contextlib
import functools
import hashlib
import importlib.abc
import importlib.util
import json
import os
import re
import sys
from datetime import datetime, timezone
from pathlib import Path
from types import ModuleType

from studio.connectors import contract

HOME = Path(os.environ.get("STUDIO_HOME") or Path.home() / ".lazycow")
ID = re.compile(r"[a-z][a-z-]{1,39}")
FILE_NAME = re.compile(r"[A-Za-z0-9_][A-Za-z0-9._-]*")
NOT_PART = {"__pycache__", ".DS_Store", "desktop.ini", "Thumbs.db"}  # what a computer adds by itself; none of it ever runs
MOST_FILES, MOST_BYTES = 200, 2_000_000
CHANGED = "Its files changed since you turned it on, so it is off. Look at them, then turn it on again."


class Broken(ValueError):
    """What is wrong with a plugin, in words its owner can act on."""


# ---------- the folder, read once ----------

def _files(folder: Path) -> dict[str, bytes]:
    out: dict[str, bytes] = {}
    size = 0
    todo = [folder]
    while todo:
        for p in todo.pop().iterdir():
            if p.name in NOT_PART:
                continue
            if p.is_symlink() or p.is_junction():
                raise Broken(f"{p.name} is a link to another place: put the file itself in the folder.")
            if not FILE_NAME.fullmatch(p.name):
                raise Broken(f"{p.name}: file names may have letters, digits, dots, dashes and _ only.")
            if p.is_dir():
                todo.append(p)
                continue
            size += p.stat().st_size
            if len(out) >= MOST_FILES or size > MOST_BYTES:
                raise Broken(f"It is too big: {MOST_FILES} files and {MOST_BYTES // 1_000_000} MB at most.")
            out[p.relative_to(folder).as_posix()] = p.read_bytes()
    return out


def fingerprint(files: dict[str, bytes]) -> str:
    h = hashlib.sha256()
    for name in sorted(files):
        h.update(f"{name}\n{len(files[name])}\n".encode("ascii"))
        h.update(files[name])
    return h.hexdigest()


# ---------- plugin.json ----------

def _text(v, most: int, what: str, need: bool = False) -> str:
    if v is None and not need:
        return ""
    if not isinstance(v, str) or (need and not v.strip()) or len(v) > most or re.search(r"[\x00-\x1f<>]", v):
        raise Broken(f"plugin.json: {what} must be a text of at most {most} letters.")
    return v.strip()


def _number(v, low: int, high: int, what: str) -> int:
    if isinstance(v, bool) or not isinstance(v, int) or not low <= v <= high:
        raise Broken(f"plugin.json: {what} must be a whole number from {low} to {high}.")
    return v


def _channel(pid: str, name: str, c) -> dict:
    """The plugin's entry for the channel list, only with what a channel may say. Off, and never waited for."""
    if not isinstance(c, dict):
        raise Broken("plugin.json: channel is missing.")
    files = c.get("files", [{"aspect": "9x16", "w": 1080, "h": 1920}])
    if not isinstance(files, list) or not 1 <= len(files) <= 3 or not all(isinstance(f, dict) and f.get("aspect") in ("9x16", "4x5", "16x9") for f in files):
        raise Broken("plugin.json: channel.files is a list of {aspect: 9x16, 4x5 or 16x9, w, h}.")
    cover = c.get("cover", [1080, 1920])
    if not isinstance(cover, list) or len(cover) != 2:
        raise Broken("plugin.json: channel.cover is [width, height].")
    hours = c.get("postTimesJst", ["19:00"])
    if not isinstance(hours, list) or not hours or not all(isinstance(h, str) and re.fullmatch(r"((Sun|Mon|Tue|Wed|Thu|Fri|Sat) )?([01]\d|2[0-3]):[0-5]\d", h) for h in hours[:8]):
        raise Broken('plugin.json: channel.postTimesJst is a list of hours like "19:00".')
    variant = c.get("variant", "a-loop")
    if variant not in ("a-loop", "b-explainer", "c-silent"):
        raise Broken("plugin.json: channel.variant is a-loop, b-explainer or c-silent.")
    color, mark = _text(c.get("color"), 7, "channel.color"), _text(c.get("mark"), 2, "channel.mark")
    if color and not re.fullmatch(r"#[0-9a-fA-F]{6}", color):
        raise Broken("plugin.json: channel.color is a colour like #f1680d.")
    out = {"id": pid, "tier": "more", "name": name, "who": _text(c.get("who"), 120, "channel.who"), "whoJa": _text(c.get("whoJa"), 120, "channel.whoJa"),
           "variant": variant, "files": [{"aspect": f["aspect"], "w": _number(f.get("w"), 16, 3840, "files.w"), "h": _number(f.get("h"), 16, 3840, "files.h")} for f in files],
           "cover": [_number(n, 16, 3840, "channel.cover") for n in cover], "maxSec": _number(c.get("maxSec", 900), 1, 43200, "channel.maxSec"), "off": True,
           "note": _text(c.get("note"), 300, "channel.note"), "noteJa": _text(c.get("noteJa"), 300, "channel.noteJa"), "postTimesJst": hours[:8],
           "send": "studio", "connector": pid, "plugin": True, "optional": True, "ahead": _number(c.get("ahead", 60), 1, 365, "channel.ahead"),
           "short": name, "color": color or "#555555", "mark": mark or name[0].upper()}
    for key, high in (("maxMb", 100_000), ("textMax", 100_000)):
        if key in c:
            out[key] = _number(c[key], 1, high, f"channel.{key}")
    for key in ("credit", "question"):
        if key in c:
            if not isinstance(c[key], bool):
                raise Broken(f"plugin.json: channel.{key} is true or false.")
            out[key] = c[key]
    return {k: v for k, v in out.items() if v != ""}


def _taken() -> set[str]:
    from studio import networks

    return {"all", *networks.BUILT_IN, *(c["id"] for c in networks.SHARED["channels"])}


def _read(folder: Path) -> tuple[dict, dict[str, bytes]]:
    """({id, name, version, channel, connector}, files) of one plugin folder, or Broken."""
    files = _files(folder)
    if "plugin.json" not in files:
        raise Broken("There is no plugin.json in the folder.")
    try:
        j = json.loads(files["plugin.json"].decode("utf-8-sig"))
    except ValueError as err:
        raise Broken(f"plugin.json does not read as JSON: {err}") from None
    if not isinstance(j, dict) or j.get("api") != contract.API or isinstance(j.get("api"), bool):
        raise Broken(f"It is made for another version of the studio: plugin.json needs \"api\": {contract.API}.")
    pid = j.get("id")
    if not isinstance(pid, str) or not ID.fullmatch(pid) or pid != folder.name:
        raise Broken("plugin.json: id is small letters and dashes, and the same as the folder's name.")
    if pid in _taken():
        raise Broken(f"The studio already has a network called {pid}: the plugin needs another id.")
    name = _text(j.get("name"), 40, "name", need=True)
    main = j.get("connector", "connector.py")
    if not isinstance(main, str) or not re.fullmatch(r"[A-Za-z_][A-Za-z0-9_]*\.py", main) or main not in files:
        raise Broken("plugin.json: connector names a .py file in the folder.")
    return {"id": pid, "name": name, "version": _text(j.get("version"), 20, "version"), "about": _text(j.get("about"), 200, "about"),
            "aboutJa": _text(j.get("aboutJa"), 200, "aboutJa"), "channel": _channel(pid, name, j.get("channel")), "connector": main}, files


# ---------- what a person said yes to ----------

def _yes() -> dict:
    try:
        v = json.loads((HOME / "plugins.json").read_text(encoding="utf-8")).get("on")
    except (OSError, ValueError, AttributeError):
        return {}  # no file, or one that does not read: nothing is on
    return {k: x for k, x in v.items() if isinstance(x, dict)} if isinstance(v, dict) else {}


def _keep(on: dict) -> None:
    HOME.mkdir(parents=True, exist_ok=True)
    tmp = HOME / f"plugins.json.{os.getpid()}.tmp"
    tmp.write_text(json.dumps({"_about": "Plugins a person turned on in Settings › Accounts, each with the SHA-256 of its files. Written by the studio.", "on": on},
                              ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    os.replace(tmp, HOME / "plugins.json")


# ---------- running one ----------

class _Memory(importlib.abc.MetaPathFinder, importlib.abc.Loader):
    """Imports a plugin's own modules from the bytes that were hashed, never from the disk again."""

    def __init__(self, root: str, folder: Path, files: dict[str, bytes]):
        self.root, self.folder, self.files = root, folder, files

    def _place(self, name: str) -> str | None:
        rel = name[len(self.root) + 1:].replace(".", "/")
        return next((p for p in (f"{rel}.py", f"{rel}/__init__.py") if p in self.files), None)

    def find_spec(self, name, path=None, target=None):
        if name == self.root:
            return importlib.util.spec_from_loader(name, self, is_package=True)
        at = self._place(name) if name.startswith(self.root + ".") else None
        return importlib.util.spec_from_loader(name, self, origin=str(self.folder / at), is_package=at.endswith("__init__.py")) if at else None

    def create_module(self, spec):
        return None

    def exec_module(self, module: ModuleType) -> None:
        at = self._place(module.__name__) if module.__name__ != self.root else None
        if at:
            module.__file__ = str(self.folder / at)
            exec(compile(self.files[at], module.__file__, "exec"), module.__dict__)  # noqa: S102 - the plugin a person turned on


_loaded: dict[str, object] = {}  # hash -> the running connector, or the Broken it ended in


def _quiet(fn):
    """A plugin's print() must not mix with the studio's own answers, and its exit must not end the studio."""
    @functools.wraps(fn)
    def run(*a, **k):
        try:
            with contextlib.redirect_stdout(sys.stderr):
                return fn(*a, **k)
        except SystemExit as err:
            raise RuntimeError(f"the plugin tried to end the studio ({err.code})") from None
    return run


class Running:
    """One plugin's connector as studio.publish uses it: only what the contract names, and nothing it does ends the studio."""

    def __init__(self, mod: ModuleType, name: str):
        self.NAME, self.HOW, self.HOW_JA = name, mod.HOW, str(getattr(mod, "HOW_JA", "") or "")
        self.FIELDS = json.loads(json.dumps(mod.FIELDS))  # plain data only
        links = getattr(mod, "LINKS", [])
        self.LINKS = [x for x in json.loads(json.dumps(links)) if isinstance(x, dict) and str(x.get("url", "")).startswith("https://") and x.get("label")] if isinstance(links, list) else []
        self.can_schedule, self.WANTS_JOB = mod.can_schedule, getattr(mod, "WANTS_JOB", False) is True
        self._mod = mod
        self.connect, self.disconnect = _quiet(mod.connect), _quiet(mod.disconnect)
        for key in ("text_limit", "check"):
            if callable(getattr(mod, key, None)):
                setattr(self, key, _quiet(getattr(mod, key)))

    def status(self) -> dict:
        st = _quiet(self._mod.status)()
        if not isinstance(st, dict):
            raise RuntimeError("the plugin's status() answered nothing")
        return {"connected": st.get("connected") is True, "account": str(st["account"])[:120] if st.get("account") else None,
                "error": str(st["error"])[:400] if st.get("error") else None, **({"until": str(st["until"])[:40]} if st.get("until") else {})}

    def post(self, *a, **k) -> dict:
        from studio.connectors import kit

        kit.going_out()  # only the plugin knows which of its requests publishes: from its first one on, the post may be out
        try:
            out = self._mod.post(*a, **k)  # its STAGE and PROGRESS lines are read by the server: not quietened
        except SystemExit as err:
            raise RuntimeError(f"the plugin tried to end the studio ({err.code})") from None
        except (kit.Later, kit.Unsure):
            raise
        except Exception as err:  # only kit.Later says "not taken, try again"; any other lost connection may be a post that is out
            from studio.publish import passing

            if kit.lost_line(err) or passing(err):
                raise kit.lost(self.NAME) from err
            raise
        if not isinstance(out, dict):
            raise kit.lost(self.NAME)
        url = str(out.get("url") or "")
        return {**out, "url": url if url.startswith(("https://", "http://")) else ""}


def _start(meta: dict, folder: Path, files: dict[str, bytes], seen: str) -> Running:
    had = _loaded.get(seen)
    if isinstance(had, Broken):
        raise had
    if had is not None:
        return had
    root = f"studio_plugin_{meta['id'].replace('-', '_')}_{seen[:12]}"
    finder = _Memory(root, folder, files)
    sys.meta_path.insert(0, finder)
    try:
        mod = _quiet(importlib.import_module)(f"{root}.{meta['connector'][:-3]}")
        lacks = contract.problems(mod)
        if lacks:
            raise Broken("Its connector is not complete: " + "; ".join(lacks) + ".")
        _loaded[seen] = Running(mod, meta["name"])
    except Broken as err:
        sys.meta_path.remove(finder)
        _loaded[seen] = err
        raise
    except Exception as err:  # noqa: BLE001 - whatever its code does, the others go on
        sys.meta_path.remove(finder)
        line = getattr(err, "lineno", None)
        _loaded[seen] = Broken(f"It could not start: {type(err).__name__}: {str(err)[:200]}" + (f" (line {line})" if line and "line" not in str(err) else ""))
        raise _loaded[seen] from err
    return _loaded[seen]


# ---------- what the rest of the studio asks ----------

def _folders() -> list[Path]:
    try:
        return sorted((p for p in (HOME / "plugins").iterdir() if p.is_dir() and not p.name.startswith((".", "_"))), key=lambda p: p.name)
    except OSError:
        return []


def _look(folder: Path, yes: dict) -> tuple[dict, Running | None]:
    """One plugin as the page shows it, and its connector when it is on and works."""
    row = {"id": folder.name, "name": folder.name, "version": "", "about": "", "on": False, "changed": False, "problem": "", "hash": "", "files": []}
    try:
        meta, files = _read(folder)
        seen = fingerprint(files)
        row.update({k: meta[k] for k in ("name", "version", "about", "aboutJa", "channel")}, hash=seen, files=[{"name": n, "bytes": len(files[n])} for n in sorted(files)])
        said = yes.get(meta["id"])
        if not said:
            return row, None
        if said.get("hash") != seen:
            row.update(changed=True, problem=CHANGED)
            return row, None
        run = _start(meta, folder, files, seen)
        row["on"] = True
        return row, run
    except Broken as err:
        row["problem"] = str(err)
    except OSError as err:
        row["problem"] = f"Its folder could not be read: {err.strerror or err}"
    return row, None


def listing() -> dict:
    yes = _yes()
    return {"folder": str(HOME / "plugins"), "plugins": [_look(f, yes)[0] for f in _folders()]}


def active() -> dict[str, Running]:
    yes = _yes()
    if not yes:
        return {}
    return {f.name: run for f in _folders() if f.name in yes for run in [_look(f, yes)[1]] if run}


def channels() -> list[dict]:
    """The channel entries of the plugins that are on."""
    yes = _yes()
    return [row["channel"] for f in _folders() if f.name in yes for row in [_look(f, yes)[0]] if row["on"]] if yes else []


def turn(pid: str, on: bool, seen: str = "") -> dict:
    """A person's yes or no. A yes names the hash they were shown, and the plugin must start."""
    yes = _yes()
    if not on:
        if yes.pop(pid, None) is not None:
            _keep(yes)
        return listing()
    folder = next((f for f in _folders() if f.name == pid), None)
    if not folder:
        raise ValueError(f"There is no plugin called {pid} in {HOME / 'plugins'}.")
    meta, files = _read(folder)
    now = fingerprint(files)
    if now != seen:
        raise ValueError("Its files changed while you were looking. Look again, then turn it on.")
    _loaded.pop(now, None)  # a second try after a missing library was put in
    _start(meta, folder, files, now)
    yes[pid] = {"hash": now, "at": datetime.now(timezone.utc).isoformat(timespec="seconds"), "channel": meta["channel"]}
    _keep(yes)
    return listing()
