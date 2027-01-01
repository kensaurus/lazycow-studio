"""
FILE: py/studio/genres.py
PURPOSE: Genre presets any project can use (BL-195, shared/genre-presets.json): a common myth, before you come, which
         one?, just the sound (no music), one take, the owner's note. Each is a starter theme in neutral words plus what the genre sets
         on every reel made from it (cut, music off, look, recipe, letters, kicker).
OVERVIEW: apply() saves a preset as the project's own theme through the theme editor's own check (assemble.save_theme:
          words, shots, the copy guard) and keeps its make settings beside it in <data>/theme-genres.json, because the
          editor's theme holds only words and shots. defaults(key) reads them back; service._autopilot and the single
          make apply them (cut before the clips are picked, the rest on the made project). Deleting the theme forgets them.
DEPENDENCIES: studio.config, studio.assemble (save_theme, THEME_KEY), studio.staging (LOOKS, RECIPES)
USAGE: from studio import genres; genres.presets(); genres.apply("sound", key=None, lang="en"); genres.defaults(key)
"""
from __future__ import annotations

import json

from studio.config import DATA, ROOT

PRESETS = ROOT / "shared" / "genre-presets.json"
GENRE_FILE = DATA / "theme-genres.json"
CUTS = ("short", "long", "walk", "take")  # service.CUTS
LETTERS = ("typeKit", "palette", "motion")  # of studio.typekits.FIELDS: what a genre may set (the owner's note is handwritten)


def presets() -> list[dict]:
    return json.loads(PRESETS.read_text(encoding="utf-8"))["presets"]


def preset(pid: str) -> dict | None:
    return next((p for p in presets() if p["id"] == pid), None)


def editor_theme(p: dict, lang: str = "en") -> dict:
    """The preset as the theme editor saves it, in the page's language (Make reels' mkStoryTheme does the same for a
    starter story): the headline and lines in that language as the first box; on the Japanese page English second."""
    t, ja = p["theme"], lang == "ja"
    one = lambda x: (x or {}).get("ja" if ja else "en") or ""  # noqa: E731
    other = lambda x: (x or {}).get("en", "") if ja else ""  # noqa: E731
    shots = t["shotsJa"] if ja and len(t.get("shotsJa") or []) == len(t["shots"]) else t["shots"]
    return {"title": one(t["title"]), "hook": {"ja": one(t["hook"]), "en": other(t["hook"])},
            "lines": [{"ja": one(ln), "en": other(ln)} for ln in t["lines"]], "shots": list(shots), "shotsEn": list(t["shots"]),
            "tags": list(t.get("tags") or []), "style": t.get("style") or "column"}


def make_settings(p: dict) -> dict:
    """What the genre sets on each reel (known values only)."""
    from studio.staging import LOOKS, RECIPES
    from studio.typekits import FIELDS, table

    m = p.get("make") or {}
    out: dict = {"preset": p["id"]}
    if m.get("cut") in CUTS and m["cut"] != "short":
        out["cut"] = m["cut"]
    if m.get("music") == "off":
        out["music"] = "off"
    if m.get("look") in LOOKS:
        out["look"] = m["look"]
    if m.get("recipe") in RECIPES:
        out["recipe"] = m["recipe"]
    for f in LETTERS:
        if m.get(f) in [r["id"] for r in table()[FIELDS[f]]]:
            out[f] = m[f]
    if m.get("words") == "own":
        out["words"] = "theme"
    k = m.get("kicker")
    if isinstance(k, dict) and k.get("ja") and k.get("en"):
        out["kicker"] = {"ja": k["ja"], "en": k["en"]}
    return out


def _read() -> dict:
    try:
        data = json.loads(GENRE_FILE.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return {}
    return data if isinstance(data, dict) else {}


def _write(data: dict) -> None:
    GENRE_FILE.parent.mkdir(parents=True, exist_ok=True)
    GENRE_FILE.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


def defaults(key: str) -> dict:
    """The genre settings kept for one of this project's themes ({} for a theme not made from a preset)."""
    from studio.assemble import read_own_themes

    if key not in read_own_themes():  # the theme was deleted by hand: its genre went with it
        return {}
    g = _read().get(key)
    return g if isinstance(g, dict) else {}


def forget(key: str) -> None:
    data = _read()
    if data.pop(key, None) is not None:
        _write(data)


def free_key(pid: str) -> str:
    """The preset's id as a theme key, or with -2, -3 ... when the project has it already."""
    from studio.assemble import HOUSE_KEYS, RANCH_THEMES, read_own_themes

    taken = set(read_own_themes()) | set(RANCH_THEMES) | HOUSE_KEYS
    key, n = pid, 2
    while key in taken:
        key, n = f"{pid[:20]}-{n}", n + 1
    return key


def apply(pid: str, key: str | None = None, lang: str = "en") -> dict:
    """Save preset pid as this project's own theme (key, else a free one from its id) with its genre settings.
    Raises ValueError for an unknown preset or a key the theme editor refuses."""
    from studio.assemble import save_theme

    p = preset(pid or "")
    if not p:
        raise ValueError(f"preset: one of {', '.join(x['id'] for x in presets())}")
    key = key or free_key(p["id"])
    saved = save_theme(key, editor_theme(p, "ja" if lang == "ja" else "en"))
    data = _read()
    data[key] = make_settings(p)
    _write(data)
    return {"key": key, "theme": saved, "genre": data[key]}


def words_for(key: str) -> str:
    """Whose words a reel of this theme says (assemble's `words`): the theme's own, as written, for a genre that is somebody's
    own words (the owner's note); otherwise fresh ones from the approved bank."""
    g = defaults(key)
    own = g.get("words") or make_settings(preset(g.get("preset") or "") or {"id": ""}).get("words")  # a theme made before 0.71 has no `words`
    return "theme" if own == "theme" else "fresh"


def cut_for(key: str, cut: str) -> str:
    """The cut a reel of this theme is made in: the genre's (one take) when the run asked for the default short cut or
    left it to be drawn ("auto", studio.premise)."""
    g = defaults(key)
    return g["cut"] if cut in ("short", "auto") and g.get("cut") in CUTS else cut


def apply_make(project: dict, key: str) -> list[str]:
    """Set the genre's music, look, recipe, letters and kicker on a reel just made from theme key. Returns what it set."""
    g = defaults(key)
    done = []
    if g.get("music") == "off":
        project["music"] = "off"
        project["sfx"] = False
        done.append("music off")
    for k in ("look", "recipe", *LETTERS, "kicker"):
        if k in g:
            project[k] = g[k]
            done.append(k)
    return done


def view() -> dict:
    """GET /api/themes/presets as Python sees it: the presets and which of this project's themes came from which."""
    return {"presets": presets(), "themes": {k: v.get("preset") for k, v in _read().items() if isinstance(v, dict)}}
