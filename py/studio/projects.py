"""
FILE: py/studio/projects.py
PURPOSE: Reels made in the editor (or proposed by the assembler) as JSON projects.
OVERVIEW: A project has the same shape as a reel in reel_specs.py plus its own post
          text. The editor saves edits here (order, trims, added clips, captions);
          `python -m studio reels --build <slug>` renders it like any house reel.
DEPENDENCIES: studio.config
USAGE: all_projects(), load(slug), save(project)
NOTES: Files live in config.PROJECTS/<slug>.json (<data>/projects; the ranch workspace's in ./projects, reviewable in git).
"""
from __future__ import annotations

import json
import os
import re
import sys
from pathlib import Path

from studio.config import PROJECTS

DIR = PROJECTS


def all_projects() -> list[dict]:
    """Every project. One file that cannot be read is left out (and named on stderr) rather than hiding all of them:
    30 Nov 2026 a save that failed half way left one file empty and every reel read failed with it."""
    if not DIR.exists():
        return []
    out = []
    for p in sorted(DIR.glob("*.json")):
        try:
            out.append(json.loads(p.read_text(encoding="utf-8")))
        except (OSError, ValueError) as e:
            print(f"projects: {p.name} left out, it cannot be read ({e})", file=sys.stderr)
    return out


_KEPT: dict[str, tuple[int, int, dict | None]] = {}


def kept_projects(newest: int | None = None) -> list[dict]:
    """all_projects() for a caller that only looks: a file is read again only when its time or size changed (460 files
    were read and parsed twice for every page, 28 Dec 2026). The records are shared: never change one.
    newest: only that many, the file changed last first."""
    try:
        with os.scandir(DIR) as it:
            files = sorted((e.name, e.stat()) for e in it if e.name.endswith(".json"))
    except OSError:
        return []
    if newest is not None:
        files = sorted(files, key=lambda f: f[1].st_mtime, reverse=True)[:newest]
    out, now = [], {}
    for name, st in files:
        path = str(DIR / name)
        hit = _KEPT.get(path)
        if not hit or hit[:2] != (st.st_mtime_ns, st.st_size):
            try:
                hit = (st.st_mtime_ns, st.st_size, json.loads(Path(path).read_text(encoding="utf-8")))
            except (OSError, ValueError) as e:
                print(f"projects: {name} left out, it cannot be read ({e})", file=sys.stderr)
                continue  # perhaps half written: read again the next time
        now[path] = hit
        out.append(hit[2])
    if newest is None:
        _KEPT.clear()  # a file that is gone, or a folder that is not the project's any more
    _KEPT.update(now)
    return out


def load(slug: str) -> dict | None:
    path = DIR / f"{slug}.json"
    return json.loads(path.read_text(encoding="utf-8")) if path.exists() else None


def look(slug: str) -> dict | None:
    """load() for a caller that only looks: the file is read again only when it changed (one answer about the scores
    read 471 files three times, 28 Dec 2026). The record is shared with kept_projects(): never change it."""
    path = DIR / f"{slug}.json"
    try:
        st = path.stat()
    except OSError:
        return None
    hit = _KEPT.get(str(path))
    if not hit or hit[:2] != (st.st_mtime_ns, st.st_size):
        hit = _KEPT[str(path)] = (st.st_mtime_ns, st.st_size, json.loads(path.read_text(encoding="utf-8")))
    return hit[2]


# What the editor shows and sends (toProject, server/ui/js/18-editor.js): one of these left out was taken out by a person.
EDITS = {"slug", "title_ja", "season", "bed", "tags", "yt_title", "posts", "theme", "made_by", "music", "sfx", "style", "blurFaces", "bpm", "coverAt",
         "look", "recipe", "kicker", "loop", "made_at", "seed", "variety", "trace", "words", "spokenWords", "colorMatch", "stabilize", "layers", "beats", "shots"}
SHOT_EDITS = {"src", "sec", "start", "pan", "role"}


def _same_shots(old: list[dict], new: list[dict]) -> list[tuple[dict, dict]]:
    """Each new shot with the old one it was. A file can be in two shots (other seconds of one long video): first those that
    start where they did, then a moved start goes to the shot whose seconds hold it (both halves of a split shot), else to the nearest."""
    out, left, used = [], [], set()
    for s in new:
        same = [o for o in old if o.get("src") == s.get("src")]
        had = next((o for o in same if id(o) not in used and o.get("start") == s.get("start")), None)
        if had is not None:
            used.add(id(had))
            out.append((s, had))
        elif same:
            left.append((s, same))
    for s, same in left:
        at = float(s.get("start") or 0)

        def far(o):
            a = float(o.get("start") or 0)
            b = a + float(o.get("sec") or 0) * float(o.get("speed") or 1)
            return (0 if a <= at < b else min(abs(at - a), abs(at - b)), id(o) in used)
        out.append((s, min(same, key=far)))
    return out


def keep_ai(project: dict) -> dict:
    """All that the editor does not carry stays when a reel is saved from it: the read-aloud voice, the AI notes (they
    decide the platform's AI label), who made it and why, its cut, colours and letters, and what each shot has (its AI
    clip, label, speed, the camera over a photo), while the shot still shows the same source. A shot that was swapped
    loses its own, as it should. Until 25 Dec 2026 only the voice and the AI's part were kept, so one save in the editor
    took the cut, the colours and every photo's movement out of a reel, and it could not be rendered again."""
    old = load(str(project.get("slug", ""))) if re.fullmatch(r"[a-z0-9][a-z0-9-]*", str(project.get("slug", ""))) else None
    if not old:
        return project
    for key in old.keys() - EDITS:
        project.setdefault(key, old[key])
    for s, had in _same_shots(old.get("shots") or [], project.get("shots") or []):
        for key in had.keys() - SHOT_EDITS:
            s.setdefault(key, had[key])
    if project.get("happening"):  # there every photo travels (check_reel): one put in by hand too
        from studio.happening import glide_path
        from studio.reels import PHOTO_EXT

        for s in project.get("shots", []):
            if Path(str(s.get("src"))).suffix.lower() in PHOTO_EXT and not s.get("glide") and not s.get("move"):
                s["glide"] = {"name": "in", **glide_path("in", (0.5, 0.5))}
    return project


def save(project: dict) -> Path:
    # Never a leading "-": the slug goes on the command line (`studio reels --build <slug>`), where it would read as an option.
    if not re.fullmatch(r"[a-z0-9][a-z0-9-]*", project.get("slug", "")):
        raise ValueError("slug must be lowercase letters, digits and dashes, starting with a letter or digit")
    DIR.mkdir(parents=True, exist_ok=True)
    path = DIR / f"{project['slug']}.json"
    # Encoded before anything is written, then swapped in whole: a project that cannot be written (text that is not
    # valid UTF-8) leaves the saved one as it was instead of an empty file.
    data = json.dumps(project, ensure_ascii=False, indent=2).encode("utf-8")
    tmp = path.with_name(f".{path.name}.{os.getpid()}.tmp")
    try:
        tmp.write_bytes(data)
        os.replace(tmp, path)
    finally:
        tmp.unlink(missing_ok=True)
    return path
