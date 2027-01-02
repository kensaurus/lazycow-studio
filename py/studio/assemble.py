"""
FILE: py/studio/assemble.py
PURPOSE: Propose a reel from the tagged library, so a person only vets and tweaks.
OVERVIEW: A theme is a set of plain-word searches (one per beat of the story) plus
          approved copy. For each slot the best unused, at-the-ranch match is
          taken (no repeated source, no faces or CLIP "people" unless allowed,
          photos at most 30%), laid on the research rhythm (1-2 s, one hold,
          0.5 s grid), and saved as a project the editor opens and `reels --build`
          renders. Each caption starts on the cut of its cue slot (theme["cues"]).
DEPENDENCIES: studio.library, studio.projects, studio.guard
USAGE: assemble(THEMES["office"], slug="office-1102") or python -m studio assemble office
NOTES: Copy comes only from the website SSOT or the approved channel copy in
       docs/marketing/SOCIAL_CHANNELS.md. The assembler never writes new claims.
       The ranch workspace's built-in themes are part of its overlay (shared/ranch/themes.json, RANCH_THEMES). A
       project made in the studio, and every project of a public clone, has only its
       own themes, written by a person in the theme editor (<data>/themes.json, load_themes()); their words are
       approved by being typed there and pass the project's own guard.
"""
from __future__ import annotations

import json
import math
import random
import re
import time
from functools import cache
from pathlib import Path

import numpy as np

from studio.aesthetic import nudge
from studio.config import DATA, RANCH, RANCH_BRAND, SOURCE, ranch_data, write_whole
from studio.guard import assert_copy
from studio.library import batch, items
from studio.onerow import one_row
from studio.picks import drew, leaning
from studio.projects import save
from studio.staging import CLOCK_RECIPES, DAY_ORDER, capture_day, clock_order, mark_for, mark_kind, number_lines, staging

# 18.5 s (15 s before 29 Nov 2026): on YouTube, reels of 16-35 s got a median 67.5 engaged views against 14 for 12-16 s
# (p = 0.034, the 29 Nov lessons review), and the learned model gives 16-22 s 1.4x. Cuts on the beat then land at 16-19 s.
RHYTHM = [2.5, 2.0, 1.5, 2.0, 2.0, 1.5, 2.0, 2.0, 3.0]
LOOP_NEW = True  # a new reel ends on the loop (its theme's loop: false wins); 58 of 242 reels had it on, 27 Nov

# The long explainer (variant "b-explainer", shared/spec.json): LinkedIn and Facebook reward 40-60 s with a
# caption on every claim, watched with the sound off. Same theme, more proof: the theme's own slots plus
# venue shots, held longer, and the theme's lines plus venue facts already approved in the posts (no prices
# on screen: the copy guard still runs on every line).
LONG_RHYTHM = [3.5, 3.0, 3.5, 3.0, 3.5, 3.0, 3.5, 3.0, 3.5, 3.0, 3.5, 3.0, 3.5, 4.0]  # 46.5 s; photos (held 2 s at most) bring it to ~40
# The ranch's venue shots and facts for it (shared/ranch/copy.json "assemble"); a clone, and any other project, has none.
_RANCH_COPY: dict = ((ranch_data("copy", {}) or {}).get("assemble") or {}) if RANCH else {}
VENUE_SLOTS: list[str] = list(_RANCH_COPY.get("venueSlots") or [])
VENUE_LINES: list[tuple] = [tuple(b) for b in _RANCH_COPY.get("venueLines") or []]


# Site walk (variant "site-walk", shared/spec.json): the cut that behaves like a camera time-lapse. Measured 27 Nov in
# YouTube Studio, the reels made of 1-3 s cuts kept 5-8 % of feed viewers; one continuous shot of 24-31 s with real motion
# and words on screen kept 24-35 %. So: 25-40 s, five long shots (5-9 s each, a slow push, a plain dissolve between),
# a calm look, no B-roll cutaways and no whooshes, the loop ending, and the headline on screen from the first frame.
WALK_RHYTHM = [7.0, 6.5, 6.0, 6.5, 7.0]  # 33 s
WALK_SHOT = (5.0, 9.0)  # the shortest and longest shot it cuts; a clip must hold the shortest plus the 0.8 s kept spare
WALK_LINES = 3  # one calm line about every 7 s
WALK_END = 3.5  # the end card's last seconds on the closing shot
WALK_LOOKS = (None, "film", "ember")  # the plain house picture, film grain, firelight: no punch, flash or freeze
# One take (variant "one-take", 29 Nov 2026): closer still to the camera's time-lapse Shorts, which kept 25.7 % of viewers
# against 9.4 % for the studio's reels (29 Nov lessons review): two held shots of about 12-13 s, one line, no cutaways.
TAKE_RHYTHM = [13.0, 12.0]  # 25 s
TAKE_SHOT = (10.0, 14.0)
TAKE_LINES = 1
# Field report (recipe "report", 29 Nov 2026 genres): a few calm shots of one capture day, in the order they were
# filmed, each stamped with its own date and time of day. Moving picture only; a day needs SAME_DAY_MIN clips.
REPORT_RHYTHM = [4.0, 4.0, 4.0, 4.0, 3.0]  # 19 s: a short reel's shots run 4 s at most (reels.SHOT_MAX)


def walk_theme(theme: dict) -> dict:
    """The theme as a site walk: its first and last shot and those spread between (five at most), the headline and its
    first three lines, spread evenly over the long shots (no cue slots: there are few cuts to land on)."""
    slots = list(theme["slots"])
    n = min(len(WALK_RHYTHM), len(slots))
    pick = sorted({round(k * (len(slots) - 1) / max(1, n - 1)) for k in range(n)})
    beats = list(theme["beats"])
    return {**theme, "slots": [slots[i] for i in pick], "beats": beats[:1 + WALK_LINES], "cues": [], "slot_season": []}


def take_theme(theme: dict) -> dict:
    """The theme as one take: its first and last shot, the headline and one line."""
    slots = list(theme["slots"])
    pick = [0, len(slots) - 1] if len(slots) > 1 else [0]
    return {**theme, "slots": [slots[i] for i in pick], "beats": list(theme["beats"])[:1 + TAKE_LINES], "cues": [], "slot_season": []}


def long_theme(theme: dict) -> dict:
    """The theme stretched into a 40-60 s explainer: up to 14 slots and 7 caption lines, spread evenly."""
    venue_slots, venue_lines = (VENUE_SLOTS, VENUE_LINES) if RANCH else ([], [])  # venue facts are the ranch's
    slots = list(theme["slots"]) + [s for s in venue_slots if s not in theme["slots"]]
    for k in range(len(LONG_RHYTHM) - len(slots)):  # still short: search the theme's lines again (a file is never used twice)
        slots.append(theme["slots"][1 + k % (len(theme["slots"]) - 1)])
    seen = {ja.replace("\n", "") for _, ja, _ in theme["beats"]}
    extra = [b for b in venue_lines if b[1].replace("\n", "") not in seen and not any(b[1].split("\n")[0].rstrip("、") in s for s in seen)]
    return {**theme, "slots": slots[: len(LONG_RHYTHM)], "beats": (list(theme["beats"]) + extra)[:8], "cues": []}


def _ranch_themes() -> dict:
    """The ranch workspace's built-in themes (shared/ranch/themes.json, part of the ranch overlay), each beat a
    (kind, ja, en) tuple. Any other project, and a clone without the overlay, has none: its themes are the ones a
    person writes."""
    themes = ((ranch_data("themes", {}) or {}).get("themes") or {}) if RANCH else {}
    return {k: {**t, "beats": [tuple(b) for b in t.get("beats", [])]} for k, t in themes.items()}


THEMES = _ranch_themes()

# ---------- the open project's themes ----------
# THEMES is what the open project makes reels from: the ranch's built-in themes (its main project only) plus the
# project's own from <data>/themes.json, written by the theme editor (POST /api/themes).
# It stays one dict object, so every `from studio.assemble import THEMES` sees an edit after load_themes().
RANCH_THEMES = dict(THEMES)
THEME_FILE = DATA / "themes.json"
BOX_FILE = DATA / "theme-boxes.json"  # which themes came out of a story box, with their two names and Japanese shot words (studio.storybox)
THEME_KEY = re.compile(r"^[a-z][a-z0-9-]{0,23}$")
HOUSE_KEYS = {"view", "fire", "field", "winter"}  # the house reels (studio.reels) own these names
THEME_STYLES = ("column", "centre", "lower", "split")
SHOTS_MIN, SHOTS_MAX, LINES_MAX = 4, 12, 6
# What a new theme films when the person names no shots: plain searches that fit most places (CLIP reads them).
STARTER_SHOTS = [
    "a wide view of the place from outside", "the entrance or front of the building", "people arriving or walking in",
    "a close-up of hands at work", "the main room or space inside", "a detail that shows what is special here",
    "food, drink or a product on a table", "a view at golden hour or dusk", "a calm wide shot to end on",
]
# The same shots in Japanese, for the Japanese page (BL-137): the search still reads the English ones.
STARTER_SHOTS_JA = [
    "外から見た建物の全景", "入口や建物の正面", "人が来るところ・入ってくるところ", "作業している手元のアップ", "中のメインの部屋や空間",
    "ここならではのこだわりの細部", "テーブルの上の料理・飲み物・商品", "夕方や日暮れの景色", "締めくくりの落ち着いた引きの画",
]
HOOK_MAX, HOOK_EN_MAX = 80, 120  # the theme editor's boxes stop here (server/editor.html maxlength); the server says so too
_THEMES_SEEN: list = [object()]  # the themes.json stamp THEMES was last built from


def _one(s: str) -> str:
    return str(s or "").replace("\r", "").strip()


def _cues(n_lines: int, n_slots: int) -> list[int]:
    """The shot each line starts on: spread over the middle of the reel (office, 9 shots, 3 lines: 2, 4, 5)."""
    if n_lines <= 0:
        return []
    step = (n_slots - 2) / (n_lines + 1)
    return [max(1, min(n_slots - 2, round(step * (k + 1)))) for k in range(n_lines)]


def _fits(field: str, text: str, most: int, strict: bool) -> str:
    """The text, at most `most` characters. Saving (strict) refuses a longer one by name, as the editor's box would;
    reading a saved file cuts it (a hand-edited theme still loads)."""
    if strict and len(text) > most:
        raise ValueError(f"{field}: at most {most} characters (this one has {len(text)})")
    return text[:most]


def _shots_en(shots: list[str], given, strict: bool, ai: bool = True) -> list[str]:
    """Each shot's English search form (BL-137): the one sent with it (a starter story has its own), else made from the
    words: English as typed, Japanese through the AI when saving with a key, else the glossary (studio.shotwords). ai: False
    never asks the AI (a story out of somebody else's box)."""
    from studio.shotwords import has_ja, search_form, to_english

    if isinstance(given, list) and len(given) == len(shots):
        sent = [str(x or "").strip()[:120] for x in given]
        if all(x and not has_ja(x) for x in sent):
            return sent
    return to_english(shots, ai) if strict else [search_form(s) for s in shots]


def clean_theme(key: str, t: dict, check_copy: bool = True, ai: bool = True) -> dict:
    """A theme from the editor, checked: {hook: {ja, en}, lines: [{ja, en}], shots: [..], shotsEn: [..], tags: [..], style}.
    Raises ValueError naming the field. Every line passes this project's guard (studio.guard). Saving (check_copy)
    refuses words longer than the editor's boxes and makes the English search form of each shot (shotsEn)."""
    if not THEME_KEY.match(key or ""):
        raise ValueError("key: lowercase letters, numbers and dashes, starting with a letter (e.g. lunch-menu)")
    if key in RANCH_THEMES or key in HOUSE_KEYS:
        raise ValueError(f"key: {key} is a built-in theme; pick another name")
    hook = t.get("hook") or {}
    if isinstance(hook, str):
        hook = {"ja": hook}
    hook_ja = _fits("hook", _one(hook.get("ja")), HOOK_MAX, check_copy)
    hook_en = _fits("hook (second language)", _one(hook.get("en")), HOOK_EN_MAX, check_copy)
    if not hook_ja:
        raise ValueError("hook: the headline the reel opens with")
    lines = []
    for n, ln in enumerate((t.get("lines") or [])[:LINES_MAX], 1):
        ln = {"ja": ln} if isinstance(ln, str) else (ln or {})
        ja = _fits(f"line {n}", _one(ln.get("ja")), HOOK_MAX, check_copy)
        en = _fits(f"line {n} (second language)", _one(ln.get("en")), HOOK_EN_MAX, check_copy)
        if ja:
            lines.append({"ja": ja, "en": en})
    typed = [str(s).strip()[:120] for s in (t.get("shots") or []) if str(s).strip()][:SHOTS_MAX]
    shots = typed or list(STARTER_SHOTS)
    if len(shots) < SHOTS_MIN:
        raise ValueError(f"shots: at least {SHOTS_MIN} things to film, one per line (a reel needs four clips or more)")
    shots_en = _shots_en(shots, t.get("shotsEn") if typed else None, check_copy, ai)
    tags = [x if str(x).startswith("#") else "#" + str(x) for x in (t.get("tags") or []) if str(x).strip()][:6]
    if any(re.search(r"\s", x) for x in tags):
        raise ValueError("tags: hashtags without spaces, e.g. #lunch")
    style = t.get("style") if t.get("style") in THEME_STYLES else "column"
    if check_copy:
        for text in [hook_ja, hook_en] + [x for ln in lines for x in (ln["ja"], ln["en"])]:
            if text:
                assert_copy(text)
    return {"title": _one(t.get("title"))[:60] or one_row(hook_ja), "hook": {"ja": hook_ja, "en": hook_en}, "lines": lines,
            "shots": shots, "shotsEn": shots_en, "tags": tags, "style": style}


_STORY_JA: dict[str, str] | None = None


def story_shots_ja() -> dict[str, str]:
    """Every starter story's shot (shared/starter-stories.json shots) with its Japanese words (shotsJa), read once.
    A story picked on the English page is saved with English shots only; these give its What to film next Japanese
    words on the Japanese page (BL-149)."""
    global _STORY_JA
    if _STORY_JA is None:
        from studio.config import ROOT

        out: dict[str, str] = {}
        try:
            stories = json.loads((ROOT / "shared" / "starter-stories.json").read_text(encoding="utf-8")).get("stories") or []
        except (OSError, ValueError):
            stories = []
        for s in stories:
            t = s.get("theme") or {}
            en, ja = t.get("shots") or [], t.get("shotsJa") or []
            if len(en) == len(ja):
                out.update({e: j for e, j in zip(en, ja) if e and j})
        _STORY_JA = out
    return _STORY_JA


_BOX_KEPT: dict = {"seen": None, "words": {}, "names": {}}


def _box_kept(what: str) -> dict:
    """What BOX_FILE keeps of the stories that came out of a box: "words" or "names". Read again when the file changed."""
    try:
        st = BOX_FILE.stat()
        seen = (str(BOX_FILE), st.st_mtime_ns, st.st_size)
        if _BOX_KEPT["seen"] != seen:
            kept = json.loads(BOX_FILE.read_text(encoding="utf-8"))
            _BOX_KEPT.update(seen=seen, words={e: j for v in kept.values() for e, j in (v.get("shotsJa") or {}).items() if isinstance(j, str)},
                             names={k: v["names"] for k, v in kept.items() if isinstance(v.get("names"), dict)})
    except (OSError, ValueError, AttributeError):
        return {}
    return _BOX_KEPT[what]


def box_shots_ja() -> dict[str, str]:
    """The Japanese words of the shots that came out of a story box, by their English ones."""
    return _box_kept("words")


def names_of(key: str, title: str) -> dict:
    """{"names": {en, ja}} for a story from a box that knows its name in both languages, else {}. A story somebody gave
    another name has that one only."""
    names = _box_kept("names").get(key) or {}
    return {"names": {"en": names["en"], "ja": names["ja"]}} if names.get("en") and names.get("ja") and title in names.values() else {}


@cache
def drawn_shots() -> dict[str, list[int]]:
    """The shots of the winter box that comes with the studio have a drawing each (server/brand/story-shots.png): {the shot in
    English: [story, shot]}, its column and its row there. Known by its words, so a shot somebody rewrote has none."""
    from studio.config import ROOT

    try:
        stories = json.loads((ROOT / "shared" / "story-boxes" / "winter-cafe.json").read_text(encoding="utf-8"))["stories"]
        return {shot: [n, k] for n, s in enumerate(stories) for k, shot in enumerate(s["theme"]["shots"])}
    except (OSError, ValueError, KeyError, TypeError):
        return {}


def shot_ja(shot: str, typed: str | None = None) -> str | None:
    """The Japanese words for a shot, when there are some: the words as typed, a starter shot's own (BL-137), a
    starter story's (BL-149), or those of a story out of a box (studio.storybox)."""
    from studio.shotwords import has_ja

    if typed and has_ja(typed):
        return typed
    if shot in STARTER_SHOTS:
        return STARTER_SHOTS_JA[STARTER_SHOTS.index(shot)]
    return story_shots_ja().get(shot) or box_shots_ja().get(shot)


def theme_from_json(key: str, t: dict) -> dict:
    """The assembler's theme from a saved editor theme (clean_theme's shape)."""
    from studio.brand import brand

    t = clean_theme(key, t, check_copy=False)
    one = one_row
    name = brand()["name"]
    hook = t["hook"]
    beats = [("hook", hook["ja"], hook["en"])] + [("line", ln["ja"], ln["en"]) for ln in t["lines"]]
    ja = "\n".join([one(hook["ja"])] + [one(ln["ja"]) for ln in t["lines"]])
    en = "\n".join([hook["en"]] + [ln["en"] for ln in t["lines"] if ln["en"]]).strip()
    # The search reads English (OpenCLIP): each slot is the shot's English form; slots_ja keeps the Japanese words to show.
    theme = {
        "title_ja": t["title"], "slots": t["shotsEn"], "slots_ja": [shot_ja(en, typed) for en, typed in zip(t["shotsEn"], t["shots"])],
        "cues": _cues(len(t["lines"]), len(t["shots"])), "beats": beats,
        "tags": t["tags"], "yt_title": f"{one(hook['ja'])}｜{name}" if name else one(hook["ja"]), "style": t["style"],
        "own": True, "post": {"ja": ja, "en": en, "x": ja},
    }
    if RANCH:
        theme["posts_from"] = "view"  # the ranch's own prices, link and LinkedIn text, under this theme's words
    return theme


def read_own_themes() -> dict:
    """This project's saved themes as the editor wrote them: {key: {hook, lines, shots, tags, style, title}}."""
    try:
        data = json.loads(THEME_FILE.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return {}
    themes = data.get("themes") if isinstance(data, dict) else None
    return {k: v for k, v in (themes or {}).items() if isinstance(v, dict) and THEME_KEY.match(k)}


def load_themes() -> dict:
    """THEMES for the open project, re-read when themes.json changed. Returns THEMES (always the same object)."""
    try:
        st = THEME_FILE.stat()
        stamp = (st.st_mtime_ns, st.st_size)  # two saves in one clock tick still differ in size
    except OSError:
        stamp = None
    if _THEMES_SEEN[0] == stamp:
        return THEMES
    own = {}
    for key, t in read_own_themes().items():
        if key in RANCH_THEMES or key in HOUSE_KEYS:
            continue
        try:
            own[key] = theme_from_json(key, t)
        except (KeyError, TypeError, ValueError):
            continue  # a hand-edited entry that no longer reads is skipped, never fatal
    THEMES.clear()
    if RANCH:
        THEMES.update(RANCH_THEMES)
    THEMES.update(own)
    _THEMES_SEEN[0] = stamp
    return THEMES


def save_theme(key: str, t: dict, ai: bool = True) -> dict:
    """Add or replace one of this project's themes. Returns the saved (cleaned) theme."""
    clean = clean_theme(key, t, ai=ai)
    data = {"themes": read_own_themes()}
    data["themes"][key] = clean
    THEME_FILE.parent.mkdir(parents=True, exist_ok=True)
    write_whole(THEME_FILE, json.dumps(data, ensure_ascii=False, indent=2) + "\n")
    _THEMES_SEEN[0] = object()
    load_themes()
    return clean


def delete_theme(key: str) -> bool:
    """Remove one of this project's themes. Reels made from it keep their words and shots."""
    own = read_own_themes()
    if key not in own:
        return False
    del own[key]
    write_whole(THEME_FILE, json.dumps({"themes": own}, ensure_ascii=False, indent=2) + "\n")
    _THEMES_SEEN[0] = object()
    load_themes()
    return True


def theme_list() -> dict:
    """GET /api/themes: every theme the open project can make, with what the editor needs to show and edit it."""
    load_themes()
    own = read_own_themes()
    out = {}
    for k, v in THEMES.items():
        row = {"title": v["title_ja"], **names_of(k, v["title_ja"]), "slots": len(v["slots"]), "look": v.get("look"), "recipe": v.get("recipe"), "own": bool(v.get("own"))}
        if v.get("own") and k in own:
            row["edit"] = own[k]
        out[k] = row
    return out


load_themes()

JUNK_MAX = 0.4  # skip clips whose worst keyframe is filler (weeds close-up 0.985; good scenes < 0.1)
MIN_CLIP = min(RHYTHM) + 0.8  # 2.3 s: the shortest shot Make reels cuts, with the 0.8 s it keeps spare on a video


def can_use(p: dict, allow_faces: bool = False) -> bool:
    """A library row Make reels may put in a reel: at the home place, not set aside, not filler, nobody in frame
    (unless faces are allowed; a person seen from behind has no face to detect, CLIP still calls it people), and a
    video long enough for the shortest shot. Footage's estimate counts the same rows (studio.footage, BL-134)."""
    return not why_not(p, allow_faces)


OUT_WORDS = {"aside": "was set aside. Take it back in Footage first",
             "place": "was filmed somewhere else, or nobody has said where yet. Answer that in Footage",
             "people": "has people in it (people: true allows them)", "filler": "looks like filler", "short": "is too short",
             "kind": "is not a photo or a video"}


def out_code(p: dict, allow_faces: bool = False, picked: bool = False) -> str:
    """Why a reel may not show this row, as one word (OUT_WORDS); "" when it may. Footage counts them, so the page can say
    what is left out and why (1 Jan 2027: 28 of 36 clips were, and it only said "0 reels left")."""
    from studio.library import PERSON_MAX

    if p.get("vetoed"):
        return "aside"
    if not str(p.get("place") or "").startswith("ranch"):
        return "place"
    if not allow_faces and (p.get("faces") or (p.get("person") or 0) >= PERSON_MAX or "people" in (p.get("top") or [])):
        return "people"
    if not picked and not p.get("kept") and (p.get("junk") or 0) >= JUNK_MAX:
        return "filler"
    if p.get("kind") == "video":
        return "" if (p.get("duration") or 0) >= (0.5 if picked else MIN_CLIP) else "short"
    return "" if p.get("kind") == "photo" else "kind"


def why_not(p: dict, allow_faces: bool = False, picked: bool = False) -> str:
    """Why a reel may not show this row, in words for the person who asked; "" when it may. picked: somebody chose this
    very file, so the filler guess does not count (30 Dec 2026: it gave a snow blower at work 0.85) and a video may be short."""
    return OUT_WORDS.get(out_code(p, allow_faces, picked), "")


def _cos(a: np.ndarray, b: np.ndarray) -> float:
    return float(a @ b)


HOOK_AT = 0.0  # the headline is on screen from the first frame: it is the frame the feed shows (src/Story.tsx Hook)


def _beats(theme: dict, chosen: list[dict], walk: bool = False) -> list[dict]:
    """Each line starts on the cut of the shot it describes (theme["cues"] are slot numbers)
    and ends 0.2 s before the next caption's cut; the end card sits on the held last shot.
    The headline starts at 0.0 s, whole on the first frame (27 Nov: 83 % of Shorts viewers swipe away, and the first
    frame of a typed-in headline had no words). walk (Site walk): the headline holds the first long shot, the lines
    spread over the rest, and the end card takes the last WALK_END seconds of the closing shot."""
    starts, t = [], 0.0
    for c in chosen:
        starts.append(t)
        t += c["sec"]
    total = t
    end_start = starts[-1] + 0.1
    if walk:
        end_start = max(end_start, round(total - WALK_END, 1))
    lines = theme["beats"][1:]
    cue_at = []
    for slot_n in theme.get("cues", []):
        i = next((k for k, c in enumerate(chosen) if c["n"] >= slot_n), None)
        cue_at.append(starts[i] if i is not None and 0 < i < len(chosen) - 1 else None)
    aligned = len(cue_at) == len(lines) and all(c is not None for c in cue_at)
    if aligned:
        bounds = cue_at + [end_start]
        aligned = all(bounds[k + 1] - bounds[k] >= 1.4 for k in range(len(lines))) and 1.5 <= bounds[0] <= 4.0
    if walk:  # the headline over the whole first shot, then the lines evenly over the long shots that follow
        aligned = False
    if not aligned:  # too few shots landed: spread the lines evenly instead
        hook_end = min(max(starts[1] if len(starts) > 1 else 3.6, 3.6), 8.0) if walk else min(3.4, total * 0.25) + 0.2
        step = ((end_start - 0.1) - hook_end) / max(1, len(lines))
        bounds = [hook_end + k * step for k in range(len(lines))] + [end_start]
    beats = [{"kind": "hook", "ja": theme["beats"][0][1], "en": theme["beats"][0][2], "startSec": HOOK_AT, "endSec": round(bounds[0] - 0.2, 2)}]
    for k, (_, ja, en) in enumerate(lines):
        beats.append({"kind": "line", "ja": ja, "en": en, "startSec": round(bounds[k] + 0.1, 2), "endSec": round(bounds[k + 1] - 0.2, 2)})
    from studio.brand import end_card

    end_ja, end_en = end_card()  # the project's own name (studio.brand): the ranch's from its overlay
    beats.append({"kind": "end", "ja": end_ja, "en": end_en, "startSec": round(end_start, 2), "endSec": round(total, 2)})
    return beats


ONSET_REACH = 0.2  # s (six frames): a line moves this far at most to come in on a sound


def words_on_sounds(beats: list[dict], shots: list[dict], track: dict) -> list[dict]:
    """Each line that comes in on a cut comes in on the sound nearest to it instead, when the track has one within
    ONSET_REACH (BL-073: text that lands on a sound, not on a grid). Never before its cut (it belongs to that shot), and
    never so late that it is too short to read. The headline stays whole on the first frame and the end card on its
    shot. track: the music the reel plays (studio.sound.draw_track)."""
    from studio.plancheck import needs, settings
    from studio.sound import lead_in, track_onsets

    cuts = [sum(s["sec"] for s in shots[:k]) for k in range(len(shots))]
    lead = lead_in(track)  # the mix starts the track where its sound starts
    onsets = [o - lead for o in track_onsets(track["file"])]
    cfg, out = settings(), []
    for b in beats:
        cut = next((c for c in cuts if c > 0 and abs(b["startSec"] - 0.1 - c) < 0.02), None) if b["kind"] == "line" else None
        if cut is not None:
            near = [o for o in onsets if cut <= o and abs(o - b["startSec"]) <= ONSET_REACH
                    and (o <= b["startSec"] or b["endSec"] - o >= max(needs(b, cfg), 1.1))]
            if near:
                b = {**b, "startSec": round(min(near, key=lambda o: abs(o - b["startSec"])), 2), "cutSec": round(cut, 2)}  # the cut's own sound stays on the cut (studio.sound.sfx_plan)
        out.append(b)
    return out


VARIETY = 0.03  # how far below the best score a clip may be and still be drawn; 0 = always the best
PHOTO_SHARE = 0.3  # photos in a reel at most (reels.check_reel refuses more: video is the main track)
DRAW_K = 8       # candidates per slot the draw chooses from (4 before 29 Nov)


def _label_fits(label: str, c: dict, emb_rows: dict) -> bool:
    from studio.wording import built, picture_fits

    return picture_fits(label, [{"season": c["cand"].get("season"), "tod": c["cand"].get("tod"), "tags": set(c["cand"].get("top") or []),
                                 "built": built(emb_rows.get(c["cand"]["id"]))}])


def _open_on_hook(key: str, chosen: list[dict], emb_rows: dict, kicker: str | None = None, step: int = 1) -> list[dict]:
    """The headline, and the kicker label above it, play over the opening shot. When none of this theme's headlines
    suits that shot (connect-1114-3 opened "work in the mountains" on a snack platter; pov-1114-5 put "POV: your desk
    today" on a van's dashboard, 14 Nov review), open on the first other picked shot that suits both, else one that
    suits the headline; the closing shot stays last. Nothing suits: the order stays, and Review flags the misfit."""
    from studio.wording import built, draw as draw_words, picture_fits

    def facts(c: dict) -> dict:
        return {"season": c["cand"].get("season"), "tod": c["cand"].get("tod"), "tags": set(c["cand"].get("top") or []),
                "built": built(emb_rows.get(c["cand"]["id"]))}

    # step 2: the seasons theme shows its shots as summer/autumn pairs (side by side, or one after the other); a pair
    # moves together, so the pairs stay pairs (15 Nov: it skipped this and opened on pasta three times running).
    def under(j: int) -> list[dict]:
        return [facts(c) for c in chosen[j:j + step]]

    def hook_ok(j: int) -> bool:
        return draw_words(key, [], random.Random(0), n_lines=0, tries=1, under=[under(j)]).get("hookFits", True)

    def label_ok(j: int) -> bool:
        return not kicker or picture_fits(kicker, under(j))

    last = len(chosen) - 1  # the closing shot stays last
    if not (hook_ok(0) and label_ok(0)):
        for want in ((lambda j: hook_ok(j) and label_ok(j)), hook_ok):
            j = next((j for j in range(step, last - step + 1, step) if want(j)), None)
            if j is not None:
                chosen = [*chosen[j:j + step], *chosen[:j], *chosen[j + step:]]
                break
    # The headline is still on screen over the second shot: that one suits it too, or a later one that does takes its
    # place (15 Nov: "pitch wherever you like" ran on over an indoor dining table at two seconds, in reel after reel).
    if step == 1 and len(chosen) > 3 and hook_ok(0) and not hook_ok(1):
        j = next((j for j in range(2, last) if hook_ok(j)), None)
        if j is not None:
            chosen = [chosen[0], chosen[j], *chosen[1:j], *chosen[j + 1:]]
    return chosen


def _src(path: str) -> str:
    """Footage under the media root is stored relative to it; footage from another folder stays absolute."""
    try:
        return str(Path(path).relative_to(SOURCE)).replace("\\", "/")
    except ValueError:
        return str(Path(path))


STYLES = ("column", "centre", "lower", "split")
TAG_POOL: list[str] = list(_RANCH_COPY.get("tagPool") or [])  # the ranch's extra hashtags (overlay); none elsewhere


# Caption shapes (29 Nov 2026: every caption was the headline, a newline, then the lines run together). Each is made
# only of the reel's own approved words, plus for "ask" one closing question that names no fact.
CAPTION_SHAPES = ("stack", "list", "lead-line", "ask", "short")
# Questions that fit any project; a workspace overlay may bring its own ("asks"). Until 26 Dec 2026 every project drew from
# one place's list, and in Japanese: an English guesthouse was asked about working in the mountains, in Japanese.
ASKS: list[tuple[str, str]] = [tuple(a) for a in _RANCH_COPY.get("asks") or []] or [
    ("いちばん気になったのは、どれですか？", "Which one caught your eye?"),
    ("あとで見返せるように、保存してください。", "Save it, so you can find it again."),
    ("誰に見せたいですか？", "Who would you show this to?"),
]


def in_english(text: str) -> bool:
    """Common English words in it: the question under a post is only asked in a language it is written in."""
    return bool(re.search(r"\b(?:the|a|an|is|are|of|to|in|on|and|for|your|you|we|our|with|at|it|this|that|every|no|one|from)\b", text.lower()))


def caption_shape(rng: random.Random) -> str:
    """The caption's shape, the ones seen least around now more often (studio.novelty)."""
    from studio import novelty

    led = novelty.ledger()
    options = [(-0.8 * math.log1p(led.exposure("shape", s)), s) for s in CAPTION_SHAPES]
    return options[novelty.gumbel_pick(options, rng, 0.3, k=len(options))][1]


def shape_caption(shape: str, hook_ja: str, hook_en: str, lines_ja: list[str], lines_en: list[str],
                  rng: random.Random) -> tuple[str, str]:
    """(the caption in the project's first language, the English one or ""): the _ja words are the first language, whatever it is."""
    from studio.shotwords import has_ja

    if not hook_en.strip():  # a project in one language: no empty rows, and no English question on its own
        return shape_caption(shape, hook_ja, "-", lines_ja, lines_en, rng)[0], ""
    run = lambda rows: one_row("\n".join(rows))  # noqa: E731 - Japanese sentences touch, others need their space
    if shape == "list" and lines_ja:
        return (hook_ja + "\n\n" + "\n".join(f"{'・' if has_ja(x) else '- '}{x}" for x in lines_ja),
                hook_en + "\n\n" + "\n".join(f"- {x}" for x in lines_en))
    if shape == "lead-line" and lines_ja:
        return (lines_ja[0] + "\n" + hook_ja + ("\n" + run(lines_ja[1:]) if lines_ja[1:] else ""),
                lines_en[0] + "\n" + hook_en + ("\n" + " ".join(lines_en[1:]) if lines_en[1:] else ""))
    if shape == "ask":
        q_ja, q_en = rng.choice(ASKS)
        said = " ".join([hook_ja, *lines_ja[:2]])
        ask = q_ja if has_ja(said) else q_en if in_english(said) else ""
        return ((hook_ja + "\n" + run(lines_ja[:2]) + "\n\n" + ask).strip(), hook_en + "\n" + " ".join(lines_en[:2]) + "\n\n" + q_en)
    if shape == "short":
        return hook_ja, hook_en
    return hook_ja + "\n" + run(lines_ja), hook_en + "\n" + " ".join(lines_en)


def vary_copy(project: dict, theme: dict, rng: random.Random) -> dict:
    """Post text, YouTube title, hashtags and text layout made from this reel's own words, so two reels of one theme
    do not post the same caption. Every sentence is an approved line already on screen; the guard checks again."""
    from studio.projects import all_projects

    hook = next(b for b in project["beats"] if b["kind"] == "hook")
    lines = [b for b in project["beats"] if b["kind"] == "line"]
    one = one_row
    shape = caption_shape(rng)
    ja, en = shape_caption(shape, one(hook["ja"]), hook["en"], [one(b["ja"]) for b in lines], [b["en"] for b in lines], rng)
    post = dict(project.get("posts") or {})
    post.update({"ja": ja, "en": en, "x": ja, "zh": "", "shape": shape})
    if "linkedin" in post:
        post["linkedin"] = f"{ja}\n{CHARTER_LINE}\n\n{EVENT_CAP_LINE}"
    for k in ("ja", "en", "x"):  # the LinkedIn text carries the approved charter prices on purpose (as posts_for)
        if post.get(k):
            assert_copy(post[k])
    first = one(lines[0]["ja"]) if lines else ""
    if RANCH and RANCH_BRAND:
        # The ranch: its registered name after the words, its brand tag first, two of the theme's and two of its pool.
        name, tag = RANCH_BRAND["name"], RANCH_BRAND["tags"][0]
        title = f"{one(hook['ja'])}{first}｜{name}"
        if len(title) > 90:
            title = f"{one(hook['ja'])}｜{name}"
        own = [t for t in theme["tags"] if t != tag]
        extra = [t for t in TAG_POOL if t not in own]
        tags = [tag] + rng.sample(own, k=min(2, len(own))) + rng.sample(extra, k=min(2, len(extra)))
    else:
        # Any other project: its own name after the words, its own hashtags first, then the theme's. No ranch pool.
        from studio.brand import brand

        b = brand()
        tail = f"｜{b['name']}" if b["name"] else ""
        title = f"{one(hook['ja'] + chr(10) + first)}{tail}"
        if len(title) > 90:
            title = f"{one(hook['ja'])}{tail}"
        post["en"] = post["en"].strip()
        own = [t for t in theme["tags"] if t not in b["tags"]]
        tags = b["tags"] + rng.sample(own, k=min(3, len(own)))
    # Text layout: the theme's own for its first reel (the one its page showed: "This is how it opens") and about a third
    # of the time after it, else the layout used least lately.
    made = all_projects()
    first_of_theme = bool(project.get("theme")) and not any(p.get("theme") == project["theme"] and p.get("slug") != project.get("slug") for p in made)
    recent = [p.get("style") for p in sorted(made, key=lambda p: p.get("made_at") or "")[-12:]]
    if first_of_theme or rng.random() < 0.35:
        style = theme.get("style", "column")
    else:
        style = min(STYLES, key=lambda s: (recent.count(s), rng.random()))
    # The reel is called by what it says now: cards, lists and the editor show its own headline, not the theme's.
    return {"posts": post, "yt_title": assert_copy(title), "tags": tags, "style": style, "title_ja": one(hook["ja"])}


def _emb_rows() -> dict:
    """Every tagged clip's picture embedding by asset id (near-duplicate shots are left out of one reel). None yet in a
    project whose footage was never tagged (no library table): an empty dict, not an error."""
    import sqlite3

    from studio.db import connect

    try:
        with connect() as con:
            return {r[0]: np.frombuffer(r[1], dtype="float32") for r in con.execute("SELECT asset_id, emb FROM library WHERE emb IS NOT NULL")}
    except sqlite3.OperationalError:
        return {}


MIN_SHOTS = 4  # a reel needs at least this many different clips: assemble() refuses fewer, theme_fit() counts them first


class WornFootage(RuntimeError):
    """The automatic draft loop (strict cap) found a slot only clips over the cap could fill: no reel is made."""


def _pick_shots(theme: dict, rhythm: list[float], allow_faces: bool, since: str | None, rng: random.Random, variety: float,
                emb_rows: dict, marks, walk: bool = False, shot_range: tuple = WALK_SHOT,
                same_day: bool = False, theme_key: str | None = None, strict_cap: bool = False,
                slot_plan: list[int] | None = None) -> tuple[list[dict], list[dict], set[str]]:
    """One asset per slot by the theme's search lines: the rule assemble() makes a reel by and theme_fit() counts by.
    walk (Site walk): moving pictures only, each clip long enough for a long shot, and the shot cut to what it holds.
    same_day (the field report, or a theme's "sameDay"): moving pictures only, all filmed on one day (Japan time): the
    day whose clips answer the most of the theme's search lines, and the first len(rhythm) slots that day answers.
    A day that cannot fill SAME_DAY_MIN shots is not forced: the picks then come from any day, as for other themes.
    theme_key: the theme's name, so clips of its reels rejected for "wrong-clip" are left out (novelty.wrong_clip).
    strict_cap (the automatic draft loop): a slot that only clips over the cap could fill stays empty and its trace step
    says "worn": True, instead of taking a capped clip (a reel a person asks for still falls back to one).
    slot_plan (studio.arcs.shot_plan): the theme's slots in the order and number this reel films them (one dropped, or
    one filmed twice by two clips); rhythm then has one length per entry.
    Returns (chosen, trace, the file names used)."""
    from studio import novelty

    lean = leaning()  # BL-278: clips people swapped out of, or into, a shot of this search line
    chosen: list[dict] = []
    trace: list[dict] = []
    used_names: set[str] = set()
    photos = 0
    # At most PHOTO_SHARE of the slots are photos (the rule reels.check_reel renders by); a theme may ask for fewer.
    cap = min(theme.get("photoShare", PHOTO_SHARE), PHOTO_SHARE) * (len(slot_plan) if slot_plan else len(theme["slots"]))
    photo_full = lambda k: k + 1 > cap + 1e-9  # noqa: E731
    embs: list[np.ndarray] = []
    led = novelty.ledger()
    # Pictures of the clips in reels booked within a week either side: a different file of the same view still reads
    # as a repeat to someone who saw it on Tuesday.
    near = {c for slug, u in led.uses.items() if led.weight.get(slug, 0) >= 0.7 for c in u["clip"]}
    by_name = {}
    if near and emb_rows:
        from studio.db import connect

        try:
            with connect() as con:
                by_name = {Path(r[1]).name.lower(): r[0] for r in con.execute("SELECT id, path FROM assets")}
        except Exception:
            by_name = {}
    seen_embs = [emb_rows[by_name[c]] for c in near if c in by_name and by_name[c] in emb_rows]
    pools: dict[int, list[dict]] = {}

    def pool_of(n: int, slot: str) -> list[dict]:
        if n not in pools:
            filters = {"ranch": True, "noFaces": not allow_faces}
            if n == 0 or walk or same_day:
                filters["kind"] = "video"  # open on motion; a site walk and a field report are all moving picture
            pool = [p for p in items(slot, filters, limit=80) if can_use(p, allow_faces)]
            if theme.get("device"):
                pool = [p for p in pool if p.get("device") in theme["device"]]
            pools[n] = pool
        return pools[n]

    plan = [(n, (theme["slots"][n], sec)) for n, sec in zip(slot_plan, rhythm)] if slot_plan else list(enumerate(zip(theme["slots"], rhythm)))
    day = None
    if same_day:
        day, slots_n = one_day(theme, rhythm, pool_of, walk, shot_range)
        if day:
            plan = [(n, (theme["slots"][n], rhythm[k])) for k, n in enumerate(slots_n[: len(rhythm)])]
    for n, (slot, sec) in plan:
        pool = pool_of(n, slot)
        if day:
            pool = [p for p in pool if capture_day(p.get("captured")) == day]
        seasons = theme.get("slot_season") or []
        want = seasons[n] if n < len(seasons) else None
        # BL-186: a DPP over what is already in front of people (this reel's picks and the clips of reels booked this
        # week): a clip that looks like one of them gains less (novelty.DppWindow), instead of a flat -0.02 above 0.90 similarity (before 30 Nov).
        dpp = novelty.DppWindow(seen_embs + embs)

        def rank(p: dict) -> float:
            # Match first; small nudges, never a hard tier, so one recent clip cannot win every theme:
            # newer footage +0.02, the theme's season / tag +0.04, how good it looks (LAION aesthetic, 1-10) up to
            # +-0.02, minus how worn it is: novelty.LAMBDA["clip"] (0.05) x ln(1 + exposure) for the reels seen around now (studio.novelty,
            # half-life 14 days) and 0.01 per reel that ever used it. Before 29 Nov: -0.06 per reel ever, top 4
            # drawn at 0.03, and one clip ended up in 14 of the 61 reels booked from 30 Nov.
            key = Path(p["file"]).name.lower()
            score = p.get("match", 0) - 0.01 * len(p["usedIn"]) - led.penalty("clip", key) + nudge(p.get("aesthetic"))
            score += novelty.DPP_W * dpp.gain(emb_rows.get(p.get("id"))) + lean.get((slot, key), 0.0)
            if since and (p["captured"] or "") >= since:
                score += 0.02
            boost = theme.get("boost", {})
            if p.get("season") == boost.get("season") or (boost.get("tags") and set(boost["tags"]) & set(p["top"])):
                score += 0.04
            if want and p.get("season") == want:  # a split pair: this half's season
                score += 0.06
            return score

        pool.sort(key=lambda p: -rank(p))
        eligible: list[tuple[float, dict]] = []
        capped = []
        brief = []
        for cand in pool:
            if cand["file"].lower() in used_names:
                continue
            name = Path(cand["file"]).name.lower()
            if led.wrong_clip(theme_key, name):
                continue  # 30 Nov 2026: a reviewer said this clip was wrong for this theme (rejected "wrong-clip")
            if led.capped("clip", name, cand.get("duration") if cand["kind"] == "video" else None):
                # 30 Nov 2026: in CLIP_CAP approved, booked or posted reels of the last 90 days (novelty.capped); before,
                # every reel within two weeks either side counted, drafts too. Taken only if nothing else fits.
                # 7 Dec 2026: a video over the cap stays open while it has unseen seconds (novelty.SEG_FREE_MIN); the
                # render then shows those (reels: best_window avoids what other reels showed).
                capped.append(cand)
                continue
            is_photo = cand["kind"] == "photo"
            if is_photo and photo_full(photos):
                continue
            if cand["kind"] == "video" and (cand["duration"] or 0) < (shot_range[0] if walk else sec) + 0.8:
                brief.append(cand)
                continue  # a site walk takes a clip that holds its shortest long shot, and cuts it to what the clip holds
            emb = emb_rows.get(cand["id"])
            if emb is not None and any(_cos(emb, e) > 0.93 for e in embs):
                continue
            eligible.append((rank(cand), cand))
            if len(eligible) >= DRAW_K:
                break
        worn = False
        if not eligible and capped:
            # The capped clips keep the photo rule too: on 29 Nov three reels drew 3 photos of 9 this way and
            # reels.check_reel (video the main track, at most 30 % photos) refused to render them.
            eligible = [(rank(c), c) for c in capped if not (c["kind"] == "photo" and photo_full(photos))
                        and (c["kind"] != "video" or (c["duration"] or 0) >= sec + 0.8)][:DRAW_K]
            if strict_cap and eligible:
                eligible, worn = [], True  # the automatic loop never makes a reel that needs a capped clip
        if not eligible and not worn and not walk:
            # Nothing long enough for this shot: a shorter clip, shown for as long as it lasts, beats no video at all. A
            # phone's clips of two and a half seconds left the long shots empty, and the reel was refused (1 Jan 2027).
            hold = {id(c): math.floor(((c["duration"] or 0) - 0.8) * 2) / 2 for c in brief}
            eligible = [(rank(c), c) for c in brief if hold[id(c)] >= 1.0
                        and not ((e := emb_rows.get(c["id"])) is not None and any(_cos(e, o) > 0.93 for o in embs))][:DRAW_K]
            if eligible:
                sec = min(sec, *(hold[id(c)] for _s, c in eligible))
        eligible.sort(key=lambda x: -x[0])
        step = {"slot": n, "prompt": slot, "pool": len(pool), **({"day": day} if day else {}), **({"worn": True} if worn else {}), "candidates": [
            {"file": c["file"], "match": c.get("match"), "score": round(s, 4), "usedIn": len(c["usedIn"]), "kind": c["kind"],
             "aesthetic": c.get("aesthetic")} for s, c in eligible]}
        if not eligible:
            step["picked"] = None
            trace.append(step)
            continue
        i = novelty.gumbel_pick(eligible, rng, variety, k=DRAW_K)
        cand = eligible[i][1]
        is_photo = cand["kind"] == "photo"
        step["picked"], step["p"] = cand["file"], round(novelty.draw_share(eligible, i, variety, k=DRAW_K), 4)
        trace.append(step)
        mark = mark_for(marks, cand.get("tod"), cand.get("season"), cand.get("captured")) if marks else None
        if walk:
            sec = max(shot_range[0], min(sec, shot_range[1], math.floor(((cand["duration"] or 0) - 0.8) * 2) / 2))
        chosen.append({"cand": cand, "sec": min(sec, 2.0) if is_photo else sec, "slot": slot, "n": n, "mark": mark,
                       **({"moment": m} if not is_photo and (m := _moment_for(cand, led, need=sec)) else {})})
        if chosen[-1].get("moment"):
            step["moment"] = chosen[-1]["moment"]
        used_names.add(cand["file"].lower())
        photos += int(is_photo)
        emb = emb_rows.get(cand["id"])
        if emb is not None:
            embs.append(emb)
    if day and len(chosen) < min(SAME_DAY_MIN, len(rhythm)):  # the day's clips were near-duplicates or capped: any day
        return _pick_shots(theme, rhythm, allow_faces, since, rng, variety, emb_rows, marks, walk, shot_range, same_day=False,
                           theme_key=theme_key, strict_cap=strict_cap, slot_plan=slot_plan)
    return chosen, trace, used_names


MOMENT_SEEN_W = 1.0  # a moment other reels showed all of counts this many standard deviations of fit less


def _moment_for(cand: dict, led, need: float = 1.0) -> list[float] | None:
    """The moment of a video (studio.moments, via library.items' "moments") the shot shows: the best fit to the slot's
    picture idea, less MOMENT_SEEN_W for the share of it other reels showed, inside the clip's usable span (a drone
    flight's take-off and landing left out). The render keeps its window in it (studio.reels: best_window within).
    Only a moment at least `need` seconds long (the shot's length) holds the shot. None for a photo or a video
    without moments."""
    from studio import novelty

    if cand.get("kind") != "video" or not cand.get("moments"):
        return None
    dur = float(cand.get("duration") or 0)
    lo, hi = novelty.usable_span(dur) if dur else (0.0, 0.0)
    shown = led.shown(Path(cand["file"]).name.lower(), counted=False) if led else []
    best, best_s = None, -1e9
    for m in cand["moments"]:
        a, b = max(float(m["start"]), lo), min(float(m["end"]), hi)
        if b - a < max(1.0, need):
            continue
        seen = novelty._union(shown, a, b) / (b - a)
        s = float(m.get("z", 0.0)) - MOMENT_SEEN_W * seen
        if s > best_s:
            best, best_s = [round(a, 2), round(b, 2)], s
    return best


SAME_DAY_MIN = MIN_SHOTS  # a field report from one day needs this many different clips of that day


def one_day(theme: dict, rhythm: list[float], pool_of, walk: bool = False, shot_range: tuple = WALK_SHOT) -> tuple[str | None, list[int]]:
    """The capture day (Japan time) a one-day reel is cut from, and the theme's slots that day has clips for.
    The day answers the most search lines with different clips long enough for the shortest shot; ties go to the day
    with more clips, then the later day. (None, []) when no day reaches SAME_DAY_MIN, so the caller picks from any day.
    pool_of(n, slot) -> the usable library rows for slot n (each with "file", "kind", "duration", "captured")."""
    shortest = (shot_range[0] if walk else min(rhythm)) + 0.8
    slots: dict[str, set[int]] = {}
    files: dict[str, set[str]] = {}
    for n, slot in enumerate(theme["slots"]):
        for p in pool_of(n, slot):
            if p.get("kind") == "video" and (p.get("duration") or 0) < shortest:
                continue
            d = capture_day(p.get("captured"))
            if d:
                slots.setdefault(d, set()).add(n)
                files.setdefault(d, set()).add(str(p.get("file")).lower())
    if not slots:
        return None, []

    def reach(d: str) -> int:
        return min(len(slots[d]), len(files[d]))

    best = max(slots, key=lambda d: (reach(d), len(files[d]), d))
    if reach(best) < min(SAME_DAY_MIN, len(rhythm)):
        return None, []
    return best, sorted(slots[best])


def theme_fit(keys: list[str] | None = None, allow_faces: bool = False) -> dict[str, int]:
    """How many different clips a short reel of each theme would find now (BL-145): the same picks assemble() makes,
    with no random draw (the best candidate per slot) and before a split look or a timeline recipe reorders them.
    Make reels greys its button below MIN_SHOTS instead of failing after the press."""
    emb_rows = _emb_rows()
    out: dict[str, int] = {}
    with batch():  # read only: one build of the catalog rows for every theme's searches (a build is a second on 3,000 clips)
        for key in keys if keys is not None else list(THEMES):
            theme = THEMES.get(key)
            if not theme:
                continue
            chosen, _trace, _names = _pick_shots(theme, RHYTHM[: len(theme["slots"])], allow_faces, None, random.Random(0), 0, emb_rows, None,
                                                 theme_key=key)
            out[key] = len(chosen)
    return out


def assemble(theme: dict, slug: str, allow_faces: bool = False, since: str | None = None, rhythm: list[float] | None = None,
             seed: int | None = None, variety: float = VARIETY, variant: str | None = None, words: str = "fresh",
             with_layers: bool = True, recipe: str | None = None, strict_cap: bool = False, mood: str | None = None,
             arc: str | None = None, treatments: bool = True, sound: str | None = None, text: str | None = None,
             turn: dict | None = None) -> dict:
    """Pick one asset per slot and save a project. Returns the project.
    The seed makes a version reproducible; "New version" draws a new one. Every slot's search line,
    candidates and scores are kept in project["trace"] for the Log page.
    recipe: stage the reel with this word recipe instead of the theme's (a known one; Results' "Make a reel like this"),
    so the picks and timing follow it too (a field report's one day, a myth's long headline).
    strict_cap (the automatic draft loop, 30 Nov 2026): raise WornFootage instead of using a clip over the cap.
    mood / arc (7 Dec 2026, studio.arcs): cut a short reel in this mood (calm, steady, lively) and story shape (build,
    settle, pulse, even); left out, each is drawn against what was seen lately and what worked. treatments=False
    keeps every shot plain (no reverse, slow, fast or punch-in).
    sound / text (7 Dec 2026, studio.premise): "ambient" plays the clips' own sound with no track, "under" keeps the track
    far under it; text "single" or "topline" holds the headline over the whole reel with no lines (the end card stays),
    "stack" keeps each line on screen as the next arrives (src/Story.tsx).
    turn (1 Jan 2027, studio.learn explore_turn): a headline pattern or, for a short reel, a length this reel tries, where
    the approved lines and the clips allow it."""
    seed = int(time.time() * 1000) % 2_147_483_647 if seed is None else seed
    rng = random.Random(seed)
    key = next((k for k, v in THEMES.items() if v is theme), None)
    # A new reel ends on the loop (src/looks.tsx LoopTail) unless its theme says loop: false; the project then keeps
    # loop: true, so a person can still switch it off (staging: the project's own value wins).
    stage = staging({"theme": key, **{k: theme[k] for k in ("look", "recipe", "kicker") if k in theme}, "loop": theme.get("loop", LOOP_NEW),
                     **({"recipe": recipe} if recipe else {})})
    long_cut = variant == "b-explainer"
    take = variant == "one-take"
    walk = variant in ("site-walk", "one-take")  # one take is a site walk of two held shots
    if long_cut:
        theme = long_theme(theme)
    if walk:
        theme = take_theme(theme) if take else walk_theme(theme)
        if stage["look"] not in WALK_LOOKS:  # a calm picture: the theme's punchy look waits for its short loop
            stage = {**stage, "look": None}
    marks = mark_kind(stage)
    # The reel's mood and story shape (studio.arcs), drawn from their own random stream so a seed still gives the same
    # clips. A long explainer, a site walk and a field report keep their own calm pace: a field report has its five
    # shots of one day, so a lively mood (or a fast track's beat) only made them shorter (9 Dec 2026: 9 s, four lines).
    report = stage["recipe"] == "report" and not long_cut and not walk
    shape = None
    if not long_cut and not walk and not report:
        from studio import arcs, novelty
        from studio.learn import pick_level

        srng = random.Random(seed ^ 0x5EED)
        learned = {} if (mood and arc) else {k: pick_level(k, v, srng, network="youtube") for k, v in (("mood", tuple(arcs.MOODS)), ("arc", arcs.ARCS))}
        shape = arcs.draw(srng, novelty.ledger(skip=slug), learned, mood, arc)
    trying = {(turn or {}).get("feature"): (turn or {}).get("level")}
    if shape and trying.get("length"):
        from studio.learn import TRY_SECONDS

        shape = {**shape, "total": TRY_SECONDS[trying["length"]]}
    same_day = report or bool(theme.get("sameDay"))
    short = REPORT_RHYTHM if report else RHYTHM
    # 7 Dec 2026: how many shots follows the mood (studio.arcs.shot_plan): 87 of 135 reels since 29 Nov had exactly
    # nine, one per slot of the theme. Kept as the theme has it where the slots are pairs, a clock or a count.
    slot_plan = None
    if (shape and rhythm is None and not report and not same_day and stage["look"] != "split" and not theme.get("slot_season")
            and stage["recipe"] not in (*CLOCK_RECIPES, "myth", "countdown")):
        from studio.arcs import shot_plan, targets

        slot_plan = shot_plan(len(theme["slots"]), shape["mood"], random.Random(seed ^ 0xC0DE))
        rhythm = [max(1.0, round(t * 2) / 2) for t in targets(len(slot_plan), shape["mood"], shape["arc"], shape.get("total"))]
    rhythm = rhythm or (LONG_RHYTHM if long_cut else TAKE_RHYTHM if take else WALK_RHYTHM if walk else short)[: len(theme["slots"])]
    emb_rows = _emb_rows()
    with batch():  # picking writes nothing: one build of the catalog rows for the reel's nine searches or so
        chosen, trace, used_names = _pick_shots(theme, rhythm, allow_faces, since, rng, variety, emb_rows, marks, walk,
                                                TAKE_SHOT if take else WALK_SHOT, same_day=same_day, theme_key=key, strict_cap=strict_cap,
                                                slot_plan=slot_plan)
    if strict_cap and any(step.get("worn") for step in trace):
        from studio.novelty import CLIP_CAP

        raise WornFootage(f"not enough fresh footage: every clip for this theme is already in {CLIP_CAP} reels")
    if stage["look"] == "split":
        chosen = keep_pairs(chosen, len(theme["slots"]))
    if stage["recipe"] == "timeline":
        chosen = morning_to_night(chosen)
    if stage["recipe"] == "report":
        chosen = clock_order(chosen)  # the order they were filmed: the stamps run forward through the day
    if len(chosen) < (len(TAKE_RHYTHM) if take else 3 if walk else MIN_SHOTS):
        if take:
            raise RuntimeError(f"only {len(chosen)} clips of {TAKE_SHOT[0] + 0.8:g} s or longer suit this theme: one take needs "
                               f"{len(TAKE_RHYTHM)}. Film a slow, steady shot of 15 s or more, or make the site walk.")
        if walk:
            raise RuntimeError(f"only {len(chosen)} clips of {WALK_SHOT[0] + 0.8:g} s or longer suit this theme: a site walk needs 3. "
                               "Film a few slow, steady shots of 10 s or more, or make the short loop.")
        raise RuntimeError(f"only {len(chosen)} usable assets for this theme")
    if key and words != "theme" and stage["recipe"] not in CLOCK_RECIPES:  # clock order stays; pairs move as pairs
        kick = stage["kicker"].get("ja") if isinstance(stage.get("kicker"), dict) else None
        paired = stage["look"] == "split" or bool(theme.get("slot_season"))
        chosen = _open_on_hook(key, chosen, emb_rows, kick, step=2 if paired else 1)
        if kick and not _label_fits(kick, chosen[0], emb_rows):
            stage = {**stage, "kicker": None}  # a label is true of its shot or left off (no desk to open on: no "POV: your desk today")
    # Timeline and field-report shots are re-ordered by their capture data, so a slot's cue no longer marks its shot,
    # and a myth's headline must stay up past its strike-through (staging.strike_at): spread the lines evenly after a
    # full-length headline instead.
    even = stage["recipe"] in (*CLOCK_RECIPES, "myth")
    last = chosen[-1]
    if not walk and last["cand"]["kind"] == "video" and (last["cand"]["duration"] or 0) >= 3.8:
        last["sec"] = 3.0  # a held shot under the end card (a site walk keeps its long closing shot; the card takes its end)
    # Fitting cuts to the music's beat would squeeze the explainer back to ~20 s, and a site walk or field report to 1-4 s cuts; each keeps its own pace.
    # The reel's own track, drawn once against what plays around it (studio.novelty) and kept on the reel: the cuts are
    # fitted to the track the reel will play (before 29 Nov they were fitted to the theme's track, another one).
    from studio.sound import draw_track, library as sound_library

    music_pick, music_p = None, []
    if theme.get("music") == "off" or sound == "ambient":
        pass  # the theme plays its clips' own sound (night sound), or this reel does (studio.premise "ambient")
    elif any(t["kind"] == "music" and t.get("license") in ("CC0", "PDM") for t in sound_library()):
        music_pick = draw_track({"slug": slug, "theme": key, **({"mood": shape["mood"]} if shape else {})}, 12, chance=music_p)
    bpm = None if long_cut or walk or report else _on_the_beat(theme, chosen, rng, music_pick, shape)
    if shape and bpm is None:  # no beat to follow (no track, or one without a pulse): the arc's lengths on the 0.5 s grid
        from studio.arcs import targets

        for c, t in zip(chosen, targets(len(chosen), shape["mood"], shape["arc"], shape.get("total"))):
            c["sec"] = round(max(1.0, min(t, _room(c))) * 2) / 2
    _reach_min_length(chosen, long_cut, variant)
    if shape and shape.get("total"):
        _into_length(chosen, trying["length"])
    shots = []
    for c in chosen:
        shot = {"src": _src(c["cand"]["path"]), "sec": c["sec"], "role": f"auto: {c['slot']} (match {c['cand'].get('match')})"}
        if c.get("moment"):
            shot["moment"] = c["moment"]  # the stretch of the clip the window stays in (studio.moments)
        if c.get("mark"):
            shot["label"], shot["labelEn"] = c["mark"]
        shots.append(shot)
    used = {c["cand"]["file"] for c in chosen}
    for step in trace:
        if step["picked"] and step["picked"] not in used:
            step["dropped"] = True  # picked, then left out (a pair without its other half): not a person's change
    # Shot treatments (studio.arcs): a reversed sky, a slowed 60 fps clip, a sped-up drone pass, a punch-in; never on
    # a split pair or a clock-ordered day, where the picture has to read as it was filmed.
    if shape and treatments and stage["look"] != "split" and stage["recipe"] not in CLOCK_RECIPES:
        from studio import arcs, novelty

        for i, kind in arcs.plan_treatments(chosen, shape["mood"], random.Random(seed ^ 0x7EA7), novelty.ledger(skip=slug)):
            arcs.apply(shots[i], kind)
    # The second picture track: B-roll cutaways and paper-print insets over running shots (studio.layers).
    reel_layers = []
    # A site walk stays one continuous shot at a time; a field report shows only its one day (no cutaway from another).
    if with_layers and not long_cut and not walk and not report and stage["look"] != "split":
        from studio.layers import KINDS, plan as plan_layers

        reel_layers = plan_layers(theme, shots, set(used_names), rng, allow_faces, end_at=sum(s["sec"] for s in shots[:-1]),
                                   kinds=("cutaway",) if text in ("single", "stack", "topline") else KINDS)
    # Fresh words: a headline and lines from the approved bank (studio.wording), least used first, fitting the shots
    # they sit on, and never a set another reel already has. words="theme" keeps the theme's own script.
    drawn = None
    if key and words != "theme":
        from studio.wording import draw as draw_words

        from studio.wording import beat_shots

        cue_slots = [theme["slots"][c] if c < len(theme["slots"]) else theme["slots"][-1] for c in theme.get("cues", [])]
        # Each line must suit the shots it will play over (studio.wording.picture_fits): the same timing the reel gets
        # below, with what the library knows of each picked clip. A fresh reel never checked this (13 Nov review).
        when = _beats({**theme, "cues": []} if even else theme, chosen, walk)
        from studio.wording import built

        facts = [{"season": c["cand"].get("season"), "tod": c["cand"].get("tod"), "tags": set(c["cand"].get("top") or []),
                  "built": built(emb_rows.get(c["cand"]["id"]))} for c in chosen]
        drawn = draw_words(key, cue_slots, rng, n_lines=len(theme["beats"]) - 1, under=beat_shots(when, [{"sec": c["sec"]} for c in chosen], facts),
                           pattern=trying.get("hook"))
        theme = {**theme, "beats": [("hook", *drawn["hook"])] + [("line", ja, en) for ja, en in drawn["lines"]]}
    if drawn:
        # The timing the lines were checked against. A place no approved line suits is left empty (studio.wording.draw
        # leftOut) and the lines that stay keep their own time: timing them anew moved the next line onto those shots.
        from studio.wording import drop_left_out

        when[0].update(ja=drawn["hook"][0], en=drawn["hook"][1])
        beats = drop_left_out(when, drawn.get("at") or list(range(len(drawn["lines"]))), drawn["lines"])
    else:
        beats = _beats({**theme, "cues": []} if even else theme, chosen, walk)
    if music_pick and sound != "under":  # far under the clips' own sound, nobody hears the note a line would land on
        beats = words_on_sounds(beats, shots, music_pick)
    if stage["recipe"] == "countdown":
        beats = number_lines(beats)
    if text in ("single", "topline"):
        beats = held_headline(beats, sum(s["sec"] for s in shots))
    for b in beats:
        assert_copy(b["ja"])
        assert_copy(b["en"])
    project = {
        "slug": slug,
        "title_ja": theme["title_ja"],
        "season": "mixed",
        "shots": shots,
        "beats": beats,
        "bed": None,
        "tags": theme["tags"],
        "yt_title": theme["yt_title"],
        "style": theme.get("style", "column"),
        "bpm": bpm,
        "pushes": "few",  # BL-073: a push-in on one still picture in three, not on every shot (reels.few_pushes)
        "ambience": True,  # BL-010: one quiet bed of the clips' own sound under the cuts (studio.sound.ambience)
        "made_by": "assembler (vet in the editor)",
        "seed": seed,
        "variety": variety,
        "trace": trace,
        "made_at": time.strftime("%Y-%m-%dT%H:%M:%S"),
    }
    if reel_layers:
        project["layers"] = reel_layers
    days = {capture_day(c["cand"].get("captured")) for c in chosen}
    if same_day and len(days) == 1 and None not in days:
        project["captureDay"] = days.pop()  # every shot was filmed this day (Japan time)
    if music_pick:
        project["music"] = {"id": music_pick["id"], "start": None}
        if music_p:
            drew(project, "music", music_pick["id"], music_p[0])
        if sound == "under":
            from studio.premise import UNDER_VOLUME

            project["music"]["volume"] = UNDER_VOLUME
    elif theme.get("music") == "off" or sound == "ambient":
        project["music"] = "off"
        project["sfx"] = False
    if sound in ("music", "ambient", "under"):
        project["sound"] = sound
    if text in ("single", "stack", "topline"):
        project["textMode"] = text
    if key:
        project["theme"] = key
    if shape:
        project.update(mood=shape["mood"], arc=shape["arc"], arcWhy=shape["why"])
        for k, p in shape["p"].items():
            drew(project, k, shape[k], p)
    if any(stage.values()):
        project.update(stage)
    project["posts"] = posts_for(theme)
    if drawn:
        project.update(vary_copy(project, theme, rng))
        project["words"] = {"fresh": drawn["fresh"], "from": "bank", **({"leftOut": len(drawn["leftOut"])} if drawn.get("leftOut") else {})}
    if long_cut:
        project["variant"] = "b-explainer"
        project["made_by"] = "assembler, long explainer (vet in the editor)"
    if walk:
        project["variant"] = "one-take" if take else "site-walk"
        project["sfx"] = False  # no whooshes on five calm cuts
        project["made_by"] = "assembler, " + ("one take" if take else "site walk") + " (vet in the editor)"
    save(project)
    return project


def held_headline(beats: list[dict], total: float) -> list[dict]:
    """One line over the whole reel (studio.premise text "single" / "topline"): the headline stays up until the end card
    and the proof lines are left out, so nothing on screen has to match a shot it was not written for."""
    hook = next((b for b in beats if b.get("kind") == "hook"), None)
    end = next((b for b in beats if b.get("kind") == "end"), None)
    if not hook:
        return beats
    until = (end["startSec"] - 0.2) if end else total
    held = {**hook, "endSec": round(max(hook.get("endSec", 0), until), 2)}
    return [held] + ([end] if end else [])


def keep_pairs(chosen: list[dict], slots: int) -> list[dict]:
    """Split look: shots play in slot pairs (0,1), (2,3)…; a pair that lost a half is dropped whole,
    so a summer half never sits beside the wrong partner. The last slot stays alone under the end card."""
    last = slots - 1
    by_pair: dict[int, list[dict]] = {}
    for c in chosen:
        if c["n"] < last - (last % 2):
            by_pair.setdefault(c["n"] // 2, []).append(c)
    kept = [c for p in sorted(by_pair) if len(by_pair[p]) == 2 for c in by_pair[p]]
    return kept + [c for c in chosen if c["n"] >= last - (last % 2)]


def morning_to_night(chosen: list[dict]) -> list[dict]:
    """Timeline: after the opening shot, shots run 朝 → 昼 → 夕 → 夜 by their own marks (stable within a mark)."""
    if len(chosen) < 3:
        return chosen
    head, rest = chosen[:1], chosen[1:]
    rest = sorted(rest, key=lambda c: DAY_ORDER.get((c.get("mark") or ("昼",))[0], 1))
    return head + rest


def _reach_min_length(chosen: list[dict], long_cut: bool = False, variant: str | None = None) -> None:
    """A theme with few shots (4 or 5, the theme editor's minimum) cut on the short rhythm runs 6-7.5 s, under the 8 s
    the renderer requires (reels.LENGTH_RULE), so its reel could never render. Lengthen the shortest shots on the
    0.5 s grid, never past 4 s (a site walk's 9 s), 2 s for a photo or what the clip holds, until the reel is long enough."""
    from studio.reels import LENGTH_RULE, SHOT_MAX

    cut = variant or ("b-explainer" if long_cut else None)
    lo = LENGTH_RULE.get(cut, LENGTH_RULE[None])[0]
    most = SHOT_MAX.get(cut, SHOT_MAX[None])

    def room(c: dict) -> float:
        if c["cand"]["kind"] == "photo":
            return 2.0
        return min(most, max(1.0, (c["cand"]["duration"] or 4) - 0.6))

    while sum(c["sec"] for c in chosen) < lo:
        grow = [c for c in chosen if c["sec"] + 0.5 <= room(c)]
        if not grow:
            break
        min(grow, key=lambda c: c["sec"])["sec"] += 0.5


def _into_length(chosen: list[dict], bucket: str) -> None:
    """A beat that lands a little outside the length this reel tries (learn.TRY_SECONDS): take half seconds off the longest
    shots, or give them to the shortest, until it is inside. Left as it is when the clips cannot."""
    from studio.learn import TRY_SECONDS, length_bucket
    from studio.reels import LENGTH_RULE

    aim = TRY_SECONDS[bucket]
    for _ in range(40):
        total = sum(c["sec"] for c in chosen)
        if length_bucket(total) == bucket and total <= LENGTH_RULE[None][1]:
            return
        step = 0.5 if total < aim else -0.5
        fit = [c for c in chosen if 1.0 <= c["sec"] + step and (step < 0 or c["sec"] + step <= _room(c))]
        if not fit:
            return
        (min if step > 0 else max)(fit, key=lambda c: c["sec"])["sec"] += step


def _room(c: dict) -> float:
    """The longest a picked clip can play: 2 s for a photo, else what the clip holds (0.6 s spare), at most 4 s."""
    return 2.0 if c["cand"]["kind"] == "photo" else min(4.0, max(1.0, (c["cand"]["duration"] or 4) - 0.6))


def _on_the_beat(theme: dict, chosen: list[dict], rng: random.Random | None = None, music: dict | None = None,
                 shape: dict | None = None) -> float | None:
    """Move the shot lengths onto the reel's music (`music`, else the theme's). Keeps the 0.5 s grid. None when the
    track has no beat. shape (studio.arcs.draw): the cuts aim for the mood and arc's lengths, shorter where the track
    is loud, the held shots ending on a bar's first beat."""
    from studio.sound import choose_music, fit_cuts, lead_in, track_beats, track_energy

    key = next((name for name, item in THEMES.items() if item is theme), "view")
    music = music or choose_music({"slug": key, "music": "auto"}, 12)
    if not music:
        return None
    heard = track_beats(music["file"])
    lead = lead_in(music) if heard else 0.0  # the mix starts the track where its sound starts: the reel's second 0
    beats = [round(b - lead, 3) for b in heard if b >= lead]
    if shape:
        from studio.arcs import targets

        feel = track_energy(music["file"])
        loud = [e for b, e in zip(heard, feel.get("energy") or []) if b >= lead]
        lengths = fit_cuts(beats, len(chosen), rng=rng, targets=targets(len(chosen), shape["mood"], shape["arc"], shape.get("total")),
                           energy=loud or None, downbeats=[round(b - lead, 3) for b in feel.get("downbeats") or [] if b >= lead] or None)
    else:
        lengths = fit_cuts(beats, len(chosen), rng=rng)
    if not lengths:
        return None
    for cand, length in zip(chosen, lengths):
        cand["sec"] = round(max(1.0, min(length, _room(cand))) * 2) / 2
    gaps = [b2 - b1 for b1, b2 in zip(beats, beats[1:]) if 0.3 < b2 - b1 < 1.5]
    return round(60 / sorted(gaps)[len(gaps) // 2]) if gaps else None


def film_next() -> list[dict]:
    """Themes whose opening shot has fewer than three fresh clips left. What to film next."""
    filters = {"ranch": True, "noFaces": True, "kind": "video"}
    with batch():  # read only: one build of the catalog rows for every theme's search
        # Not one clip yet: every story is still to film, and nothing is searched (the search needs its model, which a new studio may not have).
        some = bool(items("", filters, limit=1))
        pools = {key: items(theme["slots"][0], filters, limit=40) if some else [] for key, theme in THEMES.items()}
    thin = []
    for key, theme in THEMES.items():
        pool = pools[key]
        pool = [p for p in pool if "people" not in p["top"] and p.get("junk", 0) < JUNK_MAX and not p.get("vetoed")]
        if theme.get("device"):
            pool = [p for p in pool if p.get("device") in theme["device"]]
        shows = [p for p in pool if p.get("match", 0) >= 0.22]
        fresh = [p for p in shows if not p["usedIn"]]
        if len(fresh) < 3:
            # need: the shot in English (what the search reads); needJa: its Japanese words when it has some (BL-137).
            ja = (theme.get("slots_ja") or [None])[0] or shot_ja(theme["slots"][0])
            # clip: a picture of a clip that is there already, a fresh one first, else one that is in a reel.
            thin.append({"theme": key, "title": theme["title_ja"], **names_of(key, theme["title_ja"]), "need": theme["slots"][0], "needJa": ja,
                         "left": len(fresh), "clip": next((p["thumbs"][0] for p in [*fresh, *shows] if p.get("thumbs")), None)})
    return thin


def alternate_opening(slug: str, moving: bool = False) -> dict:
    """A second reel with a different first shot, so both openings can be posted. moving: the new first shot is one that
    moves in its first second (studio.opening), and it starts there."""
    from studio.projects import load

    project = load(slug)
    if not project:
        raise KeyError(slug)
    key = project.get("theme") or slug.split("-")[0]
    theme = load_themes().get(key)
    if theme is None:
        raise ValueError(f"{slug}: its theme ({key}) is not in this project any more, so there is no opening search to try")
    pool = items(theme["slots"][0], {"ranch": True, "noFaces": True, "kind": "video"}, limit=40)
    used = {Path(s["src"]).name.lower() for s in project["shots"]}
    pool = [p for p in pool if p["file"].lower() not in used and "people" not in p["top"] and not p.get("vetoed") and (p["duration"] or 0) >= 2.5]
    if not pool:
        raise RuntimeError("no other opening clip is free")
    pick, start = pool[0], None
    if moving:
        from studio.opening import liveliest

        found = liveliest(pool, float(project["shots"][0]["sec"]))
        if not found:
            raise RuntimeError("none of the clips that fit this opening moves in its first second: film one with movement in it, or choose another first shot in the editor")
        pick, start = found["clip"], found["start"]
    base, n = f"{slug}-b", 2
    while load(base):
        base, n = f"{slug}-b{n}", n + 1
    nxt = json.loads(json.dumps(project))
    nxt["slug"] = base
    nxt["shots"][0] = {"src": _src(pick["path"]), "sec": project["shots"][0]["sec"], "role": "alternate opening", **({"start": start} if start is not None else {})}
    nxt["made_by"] = f"alternate opening of {slug}"
    nxt["theme"] = key
    for part in ("ask", "answer"):  # a question is asked once and answered once: the first reel keeps it (studio.asking)
        nxt.pop(part, None)
    save(nxt)
    return {"slug": base, "opening": pick["file"]}


# The ranch's approved charter-price and event-size lines for LinkedIn (shared/ranch/copy.json); none elsewhere.
CHARTER_LINE: str = _RANCH_COPY.get("charterLine", "")
EVENT_CAP_LINE: str = _RANCH_COPY.get("eventCapLine", "")


def posts_for(theme: dict) -> dict:
    """Approved channel copy: the theme's own, else a house reel's (prices, LinkedIn, path)
    with this theme's headline and proof on top. A borrowed Chinese draft is dropped, it
    would describe another reel; the Xiaohongshu folder then asks for a native writer."""
    if theme.get("posts"):
        return theme["posts"]
    from studio.reels import POSTS, SHORT

    if not RANCH or theme.get("posts_from", "view") not in POSTS:
        # A project made in the studio (or a clone without the ranch's house posts): only its own words. No borrowed ranch prices, LinkedIn charter or link path.
        one = one_row
        hook = theme["beats"][0]
        post = dict(theme.get("post") or {"ja": "\n".join(one(b[1]) for b in theme["beats"]),
                                          "en": "\n".join(b[2] for b in theme["beats"] if b[2]), "x": one(hook[1])})
        post["zh"] = ""
        for k in ("ja", "en", "x"):
            if post.get(k):
                assert_copy(post[k])
        return post
    key = theme.get("posts_from", "view")
    base = {**POSTS[key], **SHORT.get(key, {})}
    if theme.get("post"):
        base.update(theme["post"])
        base["zh"] = ""
        if "linkedin" not in theme["post"]:
            # The borrowed LinkedIn text describes the other reel. Build this theme's own from its headline
            # and the charter lines approved in the house posts: the numbers in the first two lines.
            base["linkedin"] = f"{theme['post']['ja']}\n{CHARTER_LINE}\n\n{EVENT_CAP_LINE}"
    for k in ("ja", "en", "x"):
        if base.get(k):
            assert_copy(base[k])
    return base
