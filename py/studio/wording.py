"""
FILE: py/studio/wording.py
PURPOSE: The approved words, and a fresh draw of them for every reel, so reels and posts do not repeat.
OVERVIEW: The bank holds every approved headline (hook) and proof line:
          - the themes' own lines;
          - lines from the website SSOT (place-line.ts, autumn-leaves-copy.ts);
          - lines the owner adds in the studio (Make › Words);
          - AI suggestions the owner approved.
          A line is used on screen only when its status is "approved". The fact guard checks every line on the
          way in and again on the way out.
          `draw(theme_key, slots, rng)` picks a headline and proof lines for one reel:
          - the least-used first, weighted;
          - lines whose topic fits the shot they sit on;
          - never a headline-and-lines set another reel already has (it retries; `fresh` says if it managed);
          - never a line whose `months` excludes this month.
          `usage()` counts how many reels use each line, and `report()` gives the Words page its numbers.
DEPENDENCIES: studio.guard, studio.projects, studio.config
USAGE: python -m studio.wording report | draw <theme>   (JSON on stdout)
NOTES: The studio never writes a claim by itself. New lines come from a person, or from an AI suggestion that a person
       approves before any reel can use it.
"""
from __future__ import annotations

import hashlib
import json

import numpy as np
import os
import random
import re
import sys
import time
from collections import Counter
from pathlib import Path

from studio.config import PROJECTS, RANCH, ROOT, ranch_data
from studio.guard import assert_copy, problems

# The ranch workspace keeps its bank in shared/ (reviewed in git); a project made in the studio, beside its reels.
WORDS = Path(os.environ.get("STUDIO_WORDS") or (ROOT / "shared" / "words.json" if RANCH else PROJECTS.parent / "words.json"))

# Japanese words that say what a line is about, and English words that say what a shot shows.
TOPICS: dict[str, tuple[tuple[str, ...], tuple[str, ...]]] = {
    "work": (("光回線", "働く", "仕事", "デスク", "進むか", "回線", "コワーキング", "Mbps", "ノートPC", "Wi-Fi", "机"), ("laptop", "desk", "work", "office", "window")),
    "view": (("景色", "尾根", "標高", "民家", "建物", "眺め", "1,444m", "山奥"), ("mountain", "ridge", "aerial", "drone", "view", "forest", "road")),
    "fire": (("火", "キッチン", "レストラン", "店員", "お店", "買い物", "コンビニ", "食料"), ("fire", "pizza", "oven", "ember", "flame", "cook", "food")),
    "car": (("車で", "駐車場", "走り", "台まで", "車は", "車中泊"), ("car", "van", "parking", "vehicle")),
    "field": (("区画", "草原", "張れる", "張る", "テント", "5組", "組まで"), ("field", "tent", "grass", "meadow", "pitch")),
    "warm": (("氷点下", "こたつ", "ぬくもり", "ラウンジ", "寒い", "冷え", "冬"), ("lounge", "inside", "snow", "winter", "room", "kotatsu")),
    "night": (("夜", "星", "照明", "灯り", "暗い", "暗く", "日が落ち", "ライト"), ("night", "dusk", "dark", "star", "evening")),
    "loud": (("騒げる", "笑い声", "お隣", "話し声", "にぎやか"), ("group", "party", "people", "music")),
    "people": (("つながり", "東京"), ("people", "group", "friends", "table")),
    "autumn": (("紅葉",), ("autumn", "leaves", "orange")),
    "sleep": (("寝る", "寝床"), ("tent", "car", "van", "bed")),
}

# The ranch website's approved lines the themes do not use yet, verbatim with their source (shared/ranch/copy.json
# "wording", part of the ranch overlay). A clone and any other project have none.
_RANCH: dict = ((ranch_data("copy", {}) or {}).get("wording") or {}) if RANCH else {}
SITE_LINES: list[dict] = list(_RANCH.get("siteLines") or [])


def _key(ja: str) -> str:
    return ja.replace("\n", "").strip()


def topics_of(text: str, english: bool = False) -> set[str]:
    text = text.replace("夜通し", "")  # "all night" is about working late, not the night sky
    low = text.lower()
    return {t for t, (ja, en) in TOPICS.items() if any((w in low) if english else (w in text) for w in (en if english else ja))}


def _stored() -> dict:
    try:
        return json.loads(WORDS.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return {"lines": []}


def _write(data: dict) -> None:
    WORDS.parent.mkdir(parents=True, exist_ok=True)
    WORDS.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


def bank() -> list[dict]:
    """Every line: the themes', the site's and the stored ones, with status, topics and themes that use it."""
    from studio.assemble import THEMES, VENUE_LINES

    rows: dict[str, dict] = {}

    def add(kind: str, ja: str, en: str, source: str, theme: str | None = None, **extra) -> None:
        k = _key(ja)
        row = rows.setdefault(k, {"id": hashlib.sha1(k.encode()).hexdigest()[:10], "kind": kind, "ja": ja, "en": en, "source": source,
                                  "status": "approved", "themes": [], "topics": sorted(topics_of(ja))})
        row.update({k2: v for k2, v in extra.items() if v is not None})
        if theme and theme not in row["themes"]:
            row["themes"].append(theme)

    for name, theme in THEMES.items():
        for kind, ja, en in theme["beats"]:
            add(kind, ja, en, f"theme {name}", name)
    if RANCH:  # the ranch website's approved lines belong to the ranch workspace only
        for kind, ja, en in VENUE_LINES:
            add(kind, ja, en, "venue lines")
        for s in SITE_LINES:
            add(s["kind"], s["ja"], s["en"], s["source"], months=s.get("months"))
    for s in _stored().get("lines", []):
        k = _key(s["ja"])
        if k in rows:  # a stored row only changes the status of a built-in line (retire it, bring it back)
            rows[k]["status"] = s.get("status", rows[k]["status"])
            continue
        add(s["kind"], s["ja"], s.get("en", ""), s.get("source", "owner"), months=s.get("months"))
        rows[k].update({"status": s.get("status", "approved"), "added": s.get("added"), "why": s.get("why")})
    return list(rows.values())


def usage() -> dict[str, dict]:
    """Per line: how many reels use it, and the reels (newest last)."""
    from studio.projects import all_projects

    out: dict[str, dict] = {}
    for p in sorted(all_projects(), key=lambda p: p.get("made_at") or ""):
        for b in p.get("beats") or []:
            if b.get("kind") in ("hook", "line"):
                row = out.setdefault(_key(b["ja"]), {"reels": 0, "slugs": []})
                row["reels"] += 1
                row["slugs"].append(p["slug"])
    return out


def signature(beats: list[dict]) -> str:
    """One reel's words as a comparable key: headline plus the set of lines."""
    hook = next((_key(b["ja"]) for b in beats if b.get("kind") == "hook"), "")
    lines = sorted(_key(b["ja"]) for b in beats if b.get("kind") == "line")
    return hook + "|" + "|".join(lines)


def signatures(skip: str | None = None) -> Counter:
    from studio.projects import all_projects

    return Counter(signature(p.get("beats") or []) for p in all_projects() if p.get("slug") != skip)


def _recent_lines(skip: str | None = None, n: int = 8) -> list[str]:
    """Lines of the last n reels made, newest first (four per reel: headline and lines)."""
    from studio.projects import all_projects

    out: list[str] = []
    for p in sorted((p for p in all_projects() if p.get("slug") != skip), key=lambda p: p.get("made_at") or "", reverse=True)[:n]:
        beats = [b for b in p.get("beats") or [] if b.get("kind") in ("hook", "line")]
        keys = [_key(b["ja"]) for b in beats][:4]
        out += keys + [""] * (4 - len(keys))
    return out


WINDOW_DAYS = 14
LINE_CAP = 2.0   # exposure (studio.novelty) at which a line waits for the others
HOOK_SEEN = 0.5  # a headline this exposed around now is not used again


def booked_near(slug: str, days: int = WINDOW_DAYS) -> set[str]:
    """Headlines of the other reels booked on the same networks within `days` of this reel's own upcoming bookings:
    the ones this reel must not use, so no network shows one headline twice in two weeks."""
    from datetime import datetime, timedelta

    from studio import posting
    from studio.projects import all_projects

    def when(p: dict):
        try:
            t = datetime.fromisoformat(p["at"])
            return t.replace(tzinfo=None) if t.tzinfo else t
        except (TypeError, ValueError):
            return None

    rows = [p for p in posting.posts() if p.get("status") in ("scheduled", "queued", "planned") and p.get("network") != "all" and when(p)]
    mine = [(p["network"], when(p)) for p in rows if p["slug"] == slug]
    if not mine:
        return set()
    hook = {pr["slug"]: next((_key(b["ja"]) for b in pr.get("beats") or [] if b.get("kind") == "hook"), "") for pr in all_projects()}
    near = timedelta(days=days)
    return {hook.get(p["slug"], "") for p in rows for net, t in mine
            if p["slug"] != slug and p["network"] == net and abs(when(p) - t) <= near} - {""}


# Words that carry a line's fact: two lines that share one say the same thing twice (草原…尾根 and 草原…尾根).
FACT_WORDS = ("草原", "尾根", "景色", "見渡", "建物", "窓", "標高", "光回線", "焚き火", "火", "紅葉", "こたつ", "区画", "テント", "駐車場",
              "民家", "10km", "星", "照明", "灯り", "外灯", "ラウンジ", "キッチン", "5組", "5台", "東京", "22", "氷点下", "車")


def fact_words(ja: str) -> set[str]:
    return {w for w in FACT_WORDS if w in ja}


# Words that only make sense over certain pictures (each clip has its season and time of day in the library).
VIEW_WORDS = ("尾根", "景色", "見渡", "遠くまで", "草原", "眺め")
WINTER_WORDS = ("冬", "氷点下", "寒い", "こたつ", "ぬくもり", "あたたか")
NIGHT_WORDS = ("星", "照明", "灯り", "暗い", "外灯", "夜空", "夜のフィールド", "夜の", "真っ暗", "日が落ち")
AUTUMN_WORDS = ("紅葉",)
# What a line says the picture shows, by the library's tags (studio.library RANCH_VOCAB). 13 Nov review: a tent in front
# of the lodge under "no buildings outside the window", a lit lounge under "not a single light on the field at night",
# zucchini under "the stars are sharp", a kite on a car park under "the next tent is not too close".
NO_BUILDING_WORDS = ("建物は", "建物が見え", "建物はな", "建物もな")
OUTDOOR_NIGHT_WORDS = ("夜のフィールド", "外灯", "照明は", "照明が", "夜空", "星")
SKY_NIGHT_WORDS = ("星", "夜空", "外灯", "照明は", "照明が", "真っ暗", "日が落ち")  # every shot under them dusk or night (lookup-1114: a day road under the stars)
# 7 Dec review round: "no lamps outside" over a lit bulb on a wall; "mountains and grass as far as you can see" over a
# car park from the air; "the fire pit is on the deck" running on into the kitchen.
NO_LAMP_WORDS = ("外灯", "照明は", "照明が")
PANORAMA_WORDS = ("見渡すかぎり", "見渡す限り")
INDOOR_WORDS = ("ラウンジ", "こたつ", "室内")
KITCHEN_WORDS = ("キッチン",)
TENT_WORDS = ("テント",)
VIEW_TAGS = {"mountains", "field", "sky", "sunset", "aerial", "forest", "snow"}
INSIDE_TAGS = {"interior", "kitchen", "shop", "desk"}
# Words that name a thing, and the tags of a picture that shows it (office-1114: "the car park, 5 cars a night" over a kitchen).
OUTSIDE_TAGS = VIEW_TAGS | {"tent", "car", "parking", "road", "deck"}
BUILT_MARGIN = 0.03  # CLIP: "a house or a building" over "open nature with no buildings" by this much (14 Nov, 12 real clips)


def built_score(emb) -> float | None:
    """How much more a clip (its CLIP embedding) looks like a building than like open nature."""
    if emb is None:
        return None
    from studio.library import text_embedding

    return float(emb @ text_embedding("a photo of a house or a building") - emb @ text_embedding("a photo of open nature, fields and mountains with no buildings"))


def built(emb) -> bool | None:
    """Does a clip show a building? Tags miss a house at the end of a road (nightfire-1114)."""
    score = built_score(emb)
    return None if score is None else score > BUILT_MARGIN


NEAR_BUILDING_TAGS = {"building", "deck", "parking", "shop", "interior", "kitchen", "desk", "car"}  # cars stand in the car park by the lodge
# An aerial with no landscape tag is the site itself: the lodge, the deck, the car park (pov-1114-5: "no buildings
# outside the window" over a drone shot of the lodge the library tagged only "aerial").
OPEN_COUNTRY_TAGS = {"mountains", "forest", "sky", "snow", "sunset"}
NEIGHBOUR_TENT_WORDS = ("となりのテント", "テントが近", "テントと")
WINTER_NIGHT_WORDS = ("冬の夜", "夜は氷点下", "夜は、氷点下")

SHOWS = [(("駐車場",), {"parking", "car"}), (("デッキ",), {"deck", "fire", "grill"}),
         (("車中泊", "車で来", "車で寝", "車とテント", "車をとめ"), {"car", "parking"}),  # office-1114-3: "come by car" over a lawnmower
         (("張る", "張れる", "広げられる", "広げる", "好きな場所", "区画がない", "区画のない"), {"tent", "field", "aerial", "mountains"})]  # pitching (autumn-1114-2: over a kitchen)


# A fire line starts on a fire, or a grill outdoors: the library calls a pan on the kitchen hob a grill too
# (loud-1114-3: "eat around the fire" over pasta boiling on the hob).
FIRE_WORDS = ("焚き火", "火を")
# A line about working here starts at a desk or in a room (connect-1114-3: "work in the mountains" over a platter of
# snacks; focus-1114-5: "work shallow" over potatoes being sliced). "Working among the autumn leaves" is outdoors.
WORK_WORDS = ("山で働く", "ここで働く", "仕事は浅く", "デスク", "進むか")  # office-1115: "how far you get" over a meal  # pov-1114-5: "POV: your desk today" over a van's dashboard
# Making it yourselves starts on the food or the fire (loud-1114-4: "so you make it by hand" over an empty road).
MAKE_WORDS = ("手で作る", "自分たちで作る", "自分で作")
MAKE_TAGS = {"food", "kitchen", "grill", "pizza", "fire"}
WORK_TAGS = {"desk", "interior"}
# 15 Nov review round:
# "one open grassland" is not the lodge or its car park (carstay-1114-4: over a drone shot of the building);
OPEN_FIELD_WORDS = ("ひとつの草原", "区画のない")
# the fibre line is the room you work in, never the stove beside it (office-1114-4: a wood stove the library tagged desk);
FIBRE_WORDS = ("光回線", "Mbps")
# an altitude line is the mountain, not lunch (altitude-1114-2 climbed its 1,444 m counter over a plate; seasons-1114-4
# opened on the kitchen);
ALTITUDE_WORDS = ("標高",)
FOOD_TAGS = {"food", "kitchen", "pizza"}
# being loud is the fire and the evening, not the car park (loud-1114 opened "far away, so you can be loud" on a parked car).
LOUD_WORDS = ("騒げ", "騒い")


def picture_fits(ja: str, shots: list[dict]) -> bool:
    """Whether a line suits the shots it plays over: no view of the ridge over a night shot, no winter over summer,
    a night line needs a dusk or night shot, autumn leaves need an autumn shot. Unknown clips never block a line."""
    known = [x for x in shots if x]
    if not known:
        return True
    text = ja.replace("夜通し", "").replace("冬でも", "")  # "even in winter" is a claim, not a picture of winter
    tods = {x.get("tod") for x in known}
    seasons = {x.get("season") for x in known}
    if any(w in text for w in VIEW_WORDS) and "night" in tods:
        return False
    if any(w in text for w in WINTER_WORDS) and "summer" in seasons:
        return False
    dark = sum(1 for x in known if x.get("tod") in ("night", "dusk"))
    if any(w in text for w in NIGHT_WORDS) and dark * 2 < len(known):  # most of what it plays over is dusk or night
        return False
    if any(w in text for w in SKY_NIGHT_WORDS) and dark < len(known):  # stars or "no lights": no daytime shot at all
        return False
    if any(w in text for w in AUTUMN_WORDS) and "autumn" not in seasons:
        return False
    # By what is in the picture (only shots the library has tagged; an untagged clip never blocks a line)
    tagged = [set(x.get("tags") or ()) for x in known if x.get("tags") is not None]
    if not tagged:
        return True
    every = set().union(*tagged)
    # "no buildings": every shot under it is open country (an aerial of the lodge measured as mountains, office-1114-2)
    if any(w in text for w in NO_BUILDING_WORDS) and (every & NEAR_BUILDING_TAGS or any(x.get("built") for x in known)
                                                       or any("aerial" in t and not t & OPEN_COUNTRY_TAGS for t in tagged)):
        return False
    if any(w in text for w in NO_LAMP_WORDS) and any(x.get("built") for x in known):
        return False
    if any(w in text for w in PANORAMA_WORDS) and not all(t & (OPEN_COUNTRY_TAGS | {"field"}) and not t & {"building", "parking"} for t in tagged):
        return False
    if any(w in text for w in WINTER_NIGHT_WORDS) and not all(x.get("tod") in ("night", "dusk") or "snow" in (x.get("tags") or ()) or x.get("season") == "winter" for x in known):
        return False
    # a landscape, tent or car park line: no shot that is only indoors (nightfire-1114: the lounge under "one open field")
    if any(w in text for w in (*VIEW_WORDS, *TENT_WORDS, "駐車場", "デッキ")) and any(t & INSIDE_TAGS and not t & OUTSIDE_TAGS for t in tagged):
        return False
    if any(w in text for w in OUTDOOR_NIGHT_WORDS) and every & INSIDE_TAGS:
        return False
    # the shared kitchen is a room: a grill outside is the deck (lookup-1114-4)
    need = [(INDOOR_WORDS, {"interior", "desk"}), (KITCHEN_WORDS, {"kitchen", "food"}),
            (NEIGHBOUR_TENT_WORDS, {"tent", "field"}), (TENT_WORDS, {"tent", "car", "field"}), (VIEW_WORDS, VIEW_TAGS), *SHOWS]
    # the line starts on the cut of the shot it describes: that shot must show it (any shot under it was too loose:
    # carstay-1114 put "the next tent is never too close" over a car park because a car was "a tent or a car")
    cue = tagged[0]
    if any(w in text for w in FIRE_WORDS) and not ("fire" in cue or "grill" in cue and "kitchen" not in cue):
        return False
    # a desk, or a room that is not the kitchen (reasons-1115-4: "work in the mountains" over a man cooking indoors)
    if any(w in text for w in WORK_WORDS) and not ("desk" in cue or ("interior" in cue and not cue & {"kitchen", "food", "grill"})):
        return False
    if any(w in text for w in MAKE_WORDS) and not cue & MAKE_TAGS:
        return False
    # nor the deck or a room (reasons-1115: over the concrete terrace)
    if any(w in text for w in OPEN_FIELD_WORDS) and "デッキ" not in text and cue & {"building", "parking", "deck", "interior", "kitchen"}:
        return False
    if any(w in text for w in FIBRE_WORDS) and (not cue & WORK_TAGS or cue & {"fire", "grill"}):
        return False
    if (any(w in text for w in ALTITUDE_WORDS) and not any(w in text for w in FIBRE_WORDS)
            and cue & (FOOD_TAGS | {"grill"}) and not cue & (OPEN_COUNTRY_TAGS | {"aerial", "field"})):  # office-1115-2: a table of bowls tagged grill
        return False
    first = next(x for x in known if x.get("tags") is not None)
    if any(w in text for w in LOUD_WORDS) and not ("fire" in cue or "pizza" in cue or ("grill" in cue and "kitchen" not in cue)
                                                   or first.get("tod") in ("night", "dusk")):
        return False
    for words, tags in need:
        if any(w in text for w in words) and not cue & tags:
            return False
    return True


def shot_facts(shots: list[dict]) -> list[dict | None]:
    """What the library knows of each shot (None for a clip it does not know): season, time of day, tags, and whether it
    shows a building, with the score behind that (studio.replay keeps the score: the margin is part of the rule)."""
    from studio.db import connect
    from studio.reels import resolve

    out = []
    with connect() as con:
        for sh in shots:
            try:
                path = str(resolve(sh["src"]))
            except Exception:  # noqa: BLE001 - a missing file just has no facts
                out.append(None)
                continue
            row = con.execute("SELECT l.season, l.tod, l.top, l.emb FROM library l JOIN assets a ON a.id = l.asset_id WHERE a.path = ?", (path,)).fetchone()
            emb = np.frombuffer(row[3], dtype="float32") if row and row[3] is not None else None
            score = built_score(emb)
            out.append({"season": row[0], "tod": row[1], "tags": _tags(row[2]), "built": None if score is None else score > BUILT_MARGIN,
                        "builtScore": score} if row else None)
    return out


def _tags(top) -> set | None:
    """The library's top tags (a JSON list) as a set; None when the clip was never tagged."""
    try:
        got = json.loads(top) if isinstance(top, str) else top
    except ValueError:
        return None
    return set(got) if isinstance(got, list) else None


def beat_shots(beats: list[dict], shots: list[dict], facts: list[dict | None]) -> list[list[dict | None]]:
    """For each hook and line (in order), the facts of the shots it plays over."""
    starts, t = [], 0.0
    for sh in shots:
        starts.append((t, t + sh["sec"]))
        t += sh["sec"]
    out = []
    for b in beats:
        if b.get("kind") not in ("hook", "line"):
            continue
        out.append([facts[i] for i, (a, z) in enumerate(starts) if a < b["endSec"] and z > b["startSec"] and i < len(facts)])
    return out


ROW_MAX = 14  # full-width characters per screen row: a longer row wraps inside a word (あったかいラウ / ンジへ)
ROWS_MAX = 3
LINE_MAX = 40  # full-width characters in one stored line


def width(text: str) -> float:
    """How wide a line sits on screen, in full-width characters, whatever the language (BL-255): a CJK character or a
    full-width sign counts 1, a Latin, Thai or other narrow letter ½. A Japanese row of 14 and an English row of 28
    letters take about the same room. Unicode's own width table, not explainer.text_em: that one follows the explainer
    renderer's Japanese ranges and would count Korean as narrow."""
    import unicodedata

    return sum(1.0 if unicodedata.east_asian_width(c) in ("F", "W") else 0.5 for c in text)


def fits_screen(ja: str) -> bool:
    """`ja` is the on-screen line in the project's own language (the field keeps its first name for old banks)."""
    rows = ja.split("\n")
    return len(rows) <= ROWS_MAX and all(width(r) <= ROW_MAX for r in rows)


def _usable(row: dict, months: set[int]) -> bool:
    """Approved, clean, short enough to sit on screen without breaking a word, and in season for every month the
    reel goes out (a line for autumn never posts in December)."""
    return (row["status"] == "approved" and fits_screen(row["ja"]) and (not row.get("months") or months <= set(row["months"]))
            and not problems(row["ja"]) and not problems(row.get("en", "")))


def post_months(slug: str | None) -> set[int]:
    """The months a reel's upcoming bookings fall in; a reel with none yet may go out this month or next."""
    from datetime import date

    today = date.today()
    nxt = 1 if today.month == 12 else today.month + 1
    if not slug:
        return {today.month, nxt}
    from studio import posting

    got = set()
    for p in posting.posts():
        if p.get("slug") == slug and p.get("status") in ("scheduled", "queued", "planned") and p.get("at"):
            try:
                got.add(int(str(p["at"])[5:7]))
            except ValueError:
                pass
    return got or {today.month, nxt}


def about(theme: dict) -> set[str]:
    """What the theme is about: its own headline and its shots (not every word of every line it happens to use)."""
    return topics_of(theme["beats"][0][1]) | set().union(*(topics_of(s, english=True) for s in theme["slots"])) or {"view"}


def theme_hooks(theme: dict, hooks: list[dict]) -> list[dict]:
    """A genre theme (myth, before you come, which one?) opens with its own patterns."""
    if not theme.get("families"):
        return hooks
    from studio.novelty import family

    own = {_key(ja) for _, ja, _ in theme["beats"]}
    return [r for r in hooks if family(r["ja"]) in set(theme["families"]) or _key(r["ja"]) in own] or hooks


def hook_patterns(theme_key: str) -> list[str]:
    """The headline patterns (studio.novelty.family) a new reel of this theme could open with now: each has an approved
    headline about what the theme is about that was not seen lately. What an explore turn may try (learn.explore_turn)."""
    from studio import novelty
    from studio.assemble import THEMES

    theme, led, months = THEMES[theme_key], novelty.ledger(), post_months(None)
    if not theme.get("beats") or not theme.get("slots"):
        return []
    own, want = {_key(ja) for _, ja, _ in theme["beats"]}, about(theme)
    hooks = theme_hooks(theme, [r for r in bank() if r["kind"] == "hook" and _usable(r, months)])
    return sorted({novelty.family(r["ja"]) for r in hooks if (set(r["topics"]) & want or _key(r["ja"]) in own)
                   and led.exposure("line", _key(r["ja"])) < HOOK_SEEN})


def _in_story_order(chosen: list[dict], theme: dict, at: list[int | None], under: list[list[dict | None]] | None) -> list[dict]:
    """The theme's own lines told in the order they were written ("the morning starts early" before "a calm evening"), in the
    places they were drawn for; other lines stay where they are. Left as drawn when a line would not suit its new shots."""
    order = {_key(ja): i for i, (_, ja, _) in enumerate(theme["beats"])}
    spots = [i for i, r in enumerate(chosen) if _key(r["ja"]) in order]
    out = list(chosen)
    for i, r in zip(spots, sorted((chosen[i] for i in spots), key=lambda r: order[_key(r["ja"])])):
        out[i] = r
    if under and not all(picture_fits(out[i]["ja"], under[k + 1]) for k, i in enumerate(at) if i is not None and k + 1 < len(under)):
        return chosen
    return out


def draw(theme_key: str, slots: list[str], rng: random.Random, n_lines: int | None = None, skip_slug: str | None = None, tries: int = 40,
         avoid: set[str] | None = None, under: list[list[dict | None]] | None = None, pattern: str | None = None) -> dict:
    """A headline and proof lines for one reel of this theme. `slots` are the shot searches the lines sit on
    (one per line, in order). Returns {hook: (ja, en), lines: [(ja, en)…], fresh: bool, signature, at, leftOut}.
    under: what the library knows of the shots under the headline and each line. A line goes only over shots it suits
    (picture_fits); where no approved line suits them, that place is left empty (7 Dec 2026: every seed put "park the
    car, that is your bed" over kitchen shots, because the reel had no car in it). `at` gives, per line position, the
    index into `lines` or None; leftOut the positions left empty.
    pattern: open with a headline of this pattern (studio.novelty.family) when one that was not seen lately suits the
    shots; else the headline is drawn as usual."""
    from studio.assemble import THEMES

    theme = THEMES[theme_key]
    months = post_months(skip_slug)
    rows = [r for r in bank() if _usable(r, months)]
    used = usage()
    seen = signatures(skip_slug)
    own = {_key(ja) for _, ja, _ in theme["beats"]}
    want = about(theme)
    recent = _recent_lines(skip_slug)
    n_lines = n_lines if n_lines is not None else max(1, len(theme["beats"]) - 1)
    # Headline patterns (〜からこそ, 〜がないから, questions, numbers, ...: studio.novelty.family) pulled towards an even
    # share of what is seen around now, and an opening seen lately damped: on 29 Nov, 27 of 36 approved headlines were
    # two patterns and three openings started 60 % of the booked reels.
    from studio import novelty

    led = novelty.ledger(skip=skip_slug)
    present = {novelty.family(r["ja"]) for r in rows if r["kind"] == "hook"}
    # Each pattern, not each headline, gets an even chance: the weight is divided by how many headlines of that pattern
    # the bank holds (27 of 36 were 〜からこそ / 〜がないから on 29 Nov), times the exposure pull above.
    fam_n: dict[str, int] = {}
    for r in rows:
        if r["kind"] == "hook":
            fam_n[novelty.family(r["ja"])] = fam_n.get(novelty.family(r["ja"]), 0) + 1
    fam_mean = sum(fam_n.values()) / max(1, len(fam_n))

    def weight(row: dict, slot: str | None = None) -> float:
        fit = len(set(row["topics"]) & want)
        if not fit and _key(row["ja"]) not in own:
            return 0.0
        k = _key(row["ja"])
        w = 1.0 / (1 + used.get(k, {}).get("reels", 0)) ** 0.5  # a gentle push towards lines used less overall
        seen = led.exposure("line", k)
        w /= 1 + seen  # and much harder towards lines not seen around now
        # Caps (29 Nov 2026 judge: one line in 21 of 53 regenerated reels, the same headline in 4): a line already seen
        # LINE_CAP times around now, or a headline seen at all, is drawn only when nothing else fits; a fact already
        # stated around now (5組, 1,444m, 10km) weighs less however it is worded.
        # The penalty grows with use (0.02 at the cap, 0.0004 at twice it): among lines that are all past the cap, the
        # most used still loses (a line that fits every theme otherwise kept winning: 16 of 53 on 29 Nov).
        if seen >= LINE_CAP or (row["kind"] == "hook" and seen >= HOOK_SEEN):
            w *= 0.02 ** max(1.0, seen / LINE_CAP)
        stated = [led.exposure("fact", f) for f in novelty.facts_of(row["ja"])]
        if stated:
            w *= (1 + max(stated)) ** -0.8
        if row["kind"] == "hook":
            w *= led.family_weight(row["ja"], present) * fam_mean / fam_n.get(novelty.family(row["ja"]), 1)
            if led.exposure("opener", novelty.opener(row["ja"])) >= 1.0:
                w *= 0.35
        if k in recent[:3 * 4]:
            w *= 0.03  # in the last three reels made: almost never again straight away
        elif k in recent:
            w *= 0.2  # in the last eight
        w *= 1.6 if _key(row["ja"]) in own else 1.0 + 0.3 * fit
        if slot and set(row["topics"]) & topics_of(slot, english=True):
            w *= 3.0  # the line describes the shot it sits on
        return w

    def pick(pool: list[dict], slot: str | None, taken: set[str]) -> dict | None:
        said = set().union(*(set(by_key[t]["topics"]) for t in taken if t in by_key))
        facts = set().union(*(fact_words(by_key[t]["ja"]) for t in taken if t in by_key))
        pool = [r for r in pool if not (fact_words(r["ja"]) & facts)] or pool  # never the same fact twice in one reel
        cands = [(r, weight(r, slot) * (0.15 if set(r["topics"]) & said else 1.0)) for r in pool if _key(r["ja"]) not in taken
                 and not any(_key(r["ja"]) in t or t in _key(r["ja"]) for t in taken)]  # no line inside the headline; one line per topic
        cands = [(r, w) for r, w in cands if w > 0]
        # A line on a topic not said yet is preferred by its weight (x0.15 above for one that repeats a topic), not by
        # dropping every other line: the hard filter left a few broad lines in every pool, and one of them took 16 of 53
        # reels (29 Nov 2026).
        if not cands:
            return None
        return rng.choices([r for r, _ in cands], weights=[w for _, w in cands], k=1)[0]

    by_key = {_key(r["ja"]): r for r in rows}
    core = topics_of(theme["beats"][0][1]) - {"sleep"}  # what this theme is about, from its own headline
    hooks = theme_hooks(theme, [r for r in rows if r["kind"] == "hook"])
    if avoid:  # headlines already going out on this reel's networks around its dates: never again, if anything else fits
        free = [r for r in hooks if _key(r["ja"]) not in avoid and weight(r) > 0]
        hooks = free or hooks
    hook_fits = True
    if under:  # the headline plays over the first shots: it must suit them
        fit = [r for r in hooks if picture_fits(r["ja"], under[0]) and weight(r) > 0]
        hook_fits = bool(fit)  # none does: the caller can open on another shot (studio.assemble._open_on_hook)
        hooks = fit or hooks
    if pattern and hook_fits:
        hooks = [r for r in hooks if novelty.family(r["ja"]) == pattern and weight(r) > 0 and led.exposure("line", _key(r["ja"])) < HOOK_SEEN] or hooks
    lines = [r for r in rows if r["kind"] == "line"]
    best = None
    for _ in range(tries):
        h = pick(hooks, None, set())
        if not h:
            break
        taken = {_key(h["ja"])}
        chosen, at = [], []
        for k in range(n_lines):
            slot = slots[k] if k < len(slots) else None
            pool = lines
            if under and k + 1 < len(under):
                pool = [r for r in lines if picture_fits(r["ja"], under[k + 1])]
            ln = pick(pool, slot, taken) if pool else None
            if not ln:
                at.append(None)  # nothing approved suits these shots: the place stays empty
                continue
            at.append(len(chosen))
            chosen.append(ln)
            taken.add(_key(ln["ja"]))
        sig = _key(h["ja"]) + "|" + "|".join(sorted(_key(c["ja"]) for c in chosen))
        # The reel keeps its own story: at least one of its words is about what the theme is about (work for office,
        # the car for carstay, the fire for fire), or every filter above could leave a work reel about car parks.
        on_theme = not core or any(set(r["topics"]) & core for r in [h, *chosen])
        score = (len(chosen) == n_lines, sig not in seen, on_theme, len(chosen))
        if best is None or score > best[3]:
            best = (h, chosen, sig, score, at)
        if score[:3] == (True, True, True):
            break
    if not best:  # nothing fits: the theme's own words, as before
        hook = theme["beats"][0]
        own_lines = [(ja, en) for _, ja, en in theme["beats"][1:]]
        return {"hook": (hook[1], hook[2]), "lines": own_lines, "fresh": False, "signature": "",
                "hookFits": not under or picture_fits(hook[1], under[0]), "at": list(range(len(own_lines))), "leftOut": []}
    h, chosen, sig, _, at = best
    chosen = _in_story_order(chosen, theme, at, under)
    for text in [h["ja"], h["en"], *[c["ja"] for c in chosen], *[c["en"] for c in chosen]]:
        assert_copy(text)
    return {"hook": (h["ja"], h["en"]), "lines": [(c["ja"], c["en"]) for c in chosen], "fresh": sig not in seen, "signature": sig,
            "hookFits": hook_fits, "at": at, "leftOut": [k for k, i in enumerate(at) if i is None]}


def drop_left_out(beats: list[dict], at: list[int | None], lines: list[tuple[str, str]]) -> list[dict]:
    """A reel's beats with new words: each line place gets its drawn line, and a place left empty (draw()["at"] None)
    is taken out, the caption before it staying up through its time so the screen is never blank mid-reel."""
    out, k = [], 0
    for b in beats:
        b = dict(b)
        if b.get("kind") == "line":
            i = at[k] if k < len(at) else None
            k += 1
            if i is None or i >= len(lines):
                if out and out[-1].get("kind") in ("hook", "line"):
                    out[-1]["endSec"] = b.get("endSec", out[-1].get("endSec"))
                continue
            b["ja"], b["en"] = lines[i]
        out.append(b)
    return out


THIN_LINES = 3      # a topic with fewer approved lines than this is thin
WORN_PER_LINE = 4   # or one whose approved lines were each used this many times on average


def depth(rows: list[dict] | None = None, used: dict | None = None) -> list[dict]:
    """How deep the bank is per topic (7 Dec 2026: 97% of line uses repeated another reel's text): approved headlines
    and lines, how often they were used, and whether the topic is thin. The most worn come first, so a person (or the
    line-writer, suggest_lines) adds lines where the reels repeat themselves most."""
    rows = bank() if rows is None else rows
    used = usage() if used is None else used
    out = []
    for topic in TOPICS:
        mine = [r for r in rows if r["status"] == "approved" and topic in r["topics"]]
        hooks = sum(1 for r in mine if r["kind"] == "hook")
        lines = len(mine) - hooks
        uses = sum(used.get(_key(r["ja"]), {}).get("reels", 0) for r in mine)
        per = round(uses / max(1, len(mine)), 1)
        out.append({"topic": topic, "hooks": hooks, "lines": lines, "uses": uses, "perLine": per,
                    "thin": lines < THIN_LINES or per >= WORN_PER_LINE})
    return sorted(out, key=lambda d: (not d["thin"], -d["perLine"], d["lines"]))


def report() -> dict:
    """The Words page: every line with its use count, and how repetitive the reels are."""
    from studio.projects import all_projects

    from studio import tells

    used = usage()
    rows = bank()
    cfg = tells.settings()
    for r in rows:
        u = used.get(_key(r["ja"]), {"reels": 0, "slugs": []})
        r["reels"] = u["reels"]
        r["recent"] = u["slugs"][-3:]
        r["tells"] = tells.find(r["ja"], cfg) + tells.find(r.get("en") or "", cfg)
    projects = all_projects()
    sigs = Counter(signature(p.get("beats") or []) for p in projects if p.get("beats"))
    hooks = Counter(next((_key(b["ja"]) for b in p.get("beats") or [] if b.get("kind") == "hook"), "") for p in projects)
    hooks.pop("", None)
    repeated = sum(n for n in sigs.values() if n > 1)
    return {
        "lines": sorted(rows, key=lambda r: (r["kind"] != "hook", r["status"] != "approved", -r["reels"])),
        "reels": len(projects),
        "wordSets": len(sigs),
        "hooksUsed": len(hooks),
        "repeatedReels": repeated,
        "topHook": hooks.most_common(1)[0] if hooks else None,
        "approved": {k: sum(1 for r in rows if r["kind"] == k and r["status"] == "approved") for k in ("hook", "line")},
        "suggested": sum(1 for r in rows if r["status"] == "suggested"),
        "depth": depth(rows, used),
        "tells": {"level": cfg["level"], "lines": sum(1 for r in rows if r["tells"] and r["status"] != "retired")},
        "file": str(WORDS),
    }


def save_line(kind: str, ja: str, en: str, status: str = "approved", source: str = "owner", why: str | None = None, months: list[int] | None = None) -> dict:
    """Add or update one stored line. Approved and suggested lines must pass the fact guard."""
    if kind not in ("hook", "line"):
        raise ValueError("kind: hook or line")
    if status not in ("approved", "suggested", "retired"):
        raise ValueError("status: approved, suggested or retired")
    ja, en = ja.strip(), en.strip()
    if not ja or width(_key(ja)) > LINE_MAX:
        raise ValueError(f"a line is 1 to {LINE_MAX} full-width characters ({LINE_MAX * 2} letters in a Latin script)")
    if status != "retired" and not fits_screen(ja):
        raise ValueError(f"each screen row is at most {ROW_MAX} characters, at most {ROWS_MAX} rows: break the line where a reader pauses")
    if status != "retired":
        assert_copy(ja)
        assert_copy(en)
        _assert_no_tells(ja, en)
    data = _stored()
    k = _key(ja)
    for s in data["lines"]:
        if _key(s["ja"]) == k:
            s.update({"kind": kind, "ja": ja, "en": en or s.get("en", ""), "status": status})
            break
    else:
        data["lines"].append({"kind": kind, "ja": ja, "en": en, "status": status, "source": source, "why": why, "months": months,
                              "added": time.strftime("%Y-%m-%d")})
    _write(data)
    return next(r for r in bank() if _key(r["ja"]) == k)


def _assert_no_tells(ja: str, en: str) -> None:
    """Make › Words "strict" (studio.tells): a line that reads as machine-written is not saved."""
    from studio import tells

    cfg = tells.settings()
    if cfg["level"] == "strict":
        found = tells.find(ja, cfg) + tells.find(en, cfg)
        if found:
            raise ValueError("reads as machine-written (" + "; ".join(f'"{x["found"]}": {x["fix"]}' for x in found[:3])
                             + "). Rewrite it, or set Words checks to warn in Settings.")


def set_status(ja: str, status: str) -> dict:
    row = next((r for r in bank() if _key(r["ja"]) == _key(ja)), None)
    if not row:
        raise KeyError("no such line")
    out = save_line(row["kind"], row["ja"], row.get("en", ""), status, row.get("source", "owner"))
    if status == "retired" and row.get("status") != "retired":
        from studio import learn

        learn.note_lesson("retired", None, ja=row["ja"], kind_of=row["kind"])
    return out


def reword(slug: str, seed: int | None = None, save_it: bool = True) -> dict:
    """New approved words for an existing reel: same shots and timings, a fresh headline and lines, and a caption, title,
    hashtags and text layout made from them. Saved without rendering; the next render sends it back to review.
    {"same": True} and nothing saved when the word bank has no other words for this theme."""
    from studio.assemble import THEMES, vary_copy
    from studio.projects import load, save

    project = load(slug)
    if not project:
        raise KeyError(f"{slug} has no project file (house reels keep their fixed words)")
    key = project.get("theme") or slug.split("-")[0]
    if key not in THEMES:
        raise ValueError(f"{slug}: no theme to draw words for")
    theme = THEMES[key]
    rng = random.Random(seed)
    lines_at = [b for b in project["beats"] if b["kind"] == "line"]
    cue_slots = [theme["slots"][c] if c < len(theme["slots"]) else theme["slots"][-1] for c in theme.get("cues", [])]
    under = beat_shots(project["beats"], project.get("shots") or [], shot_facts(project.get("shots") or []))
    drawn = draw(key, cue_slots, rng, n_lines=len(lines_at), skip_slug=slug, avoid=booked_near(slug), under=under)
    beats = []
    for b in project["beats"]:
        b = dict(b)
        b.pop("side", None)
        if b["kind"] == "hook":
            b["ja"], b["en"] = drawn["hook"]
        beats.append(b)
    # Every line place gets a new line or is taken out (7 Dec 2026: a place the draw could not fill kept its old line,
    # the one that was over the wrong picture).
    beats = drop_left_out(beats, drawn.get("at") or list(range(len(drawn["lines"]))), drawn["lines"])
    # A new theme has one headline and a few lines: nothing to draw, and nothing to make again. The same lines in another
    # order are the same words too (27 Dec 2026: they were saved as new, and the video no longer matched its plan unseen).
    if signature(beats) == signature(project["beats"]):
        return {"slug": slug, "beats": project["beats"], "same": True}
    project["beats"] = beats
    project.update(vary_copy(project, theme, rng))
    project["words"] = {"fresh": drawn["fresh"], "from": "bank", "redrawn": time.strftime("%Y-%m-%dT%H:%M:%S"),
                        **({"leftOut": len(drawn["leftOut"])} if drawn.get("leftOut") else {})}
    if save_it:
        save(project)
    return {"slug": slug, "beats": beats, "fresh": drawn["fresh"], "style": project["style"], "yt_title": project["yt_title"],
            "post": project["posts"].get("ja", ""), "posts": project["posts"], "tags": project["tags"], "words": project["words"]}


# The ranch's house brief for the line-writer (shared/ranch/copy.json "wording", part of the ranch overlay); "" in a
# clone, where every project gets the brief suggest_system() builds from its own name and rules.
SUGGEST_SYSTEM: str = _RANCH.get("suggestSystem", "")


# 29 Dec 2026: the brief asked for headlines that are "short and calm", and 2 of 45 openings asked anything (studio.pull).
HEADLINES = ("A headline (hook) is short, at most about 20 Japanese letters or 12 words, and gives a reason to keep watching: about "
             "half of them ask a question people really ask, the others open on a number, a common mistake or something that "
             "surprises. Say what it is about, promise nothing the copy does not hold, and never give two headlines the same shape.")


def suggest_system() -> str:
    """The line-writer's brief: the ranch's house rules, or this project's name and its own banned words."""
    from studio.brand import RANCH, brand, copy_rules

    if RANCH and SUGGEST_SYSTEM:
        return SUGGEST_SYSTEM
    name, rules = brand()["name"] or "a small business", copy_rules()
    never = ", ".join(rules["banned"][:40])
    return (f"You write on-screen lines for short vertical videos for {name}. Use ONLY facts stated in the approved copy "
            "you are given: never add a number, a place, a feature or a promise the copy does not support"
            + (", or a price" if rules["noPrices"] else "") + "." + (f" Never write: {never}." if never else "")
            + " " + HEADLINES + " A proof line is one checkable fact. Write the main line in the language "
            "of the approved copy and a plain English version. Put a screen line break as \\n where a reader would pause "
            "(at most 2 rows). Do not repeat or lightly reword the lines in `already`. Reply JSON only: "
            "{\"lines\":[{\"kind\":\"hook|line\",\"ja\":\"...\",\"en\":\"...\",\"from\":\"the approved sentence it rests on\"}]}")


def suggest_lines(req: dict) -> dict:
    """AI drafts of new lines from the approved copy only. They are saved as "suggested": no reel uses one until a
    person approves it on the Words page. Numbers not in the approved copy, and anything the fact guard refuses,
    are dropped before saving."""
    from studio import schemas, tells
    from studio.research import _llm, approved_copy

    cfg = tells.settings()

    copy = [t for _, t in approved_copy() if t and len(t) < 400]
    already = [r["ja"].replace("\n", "") for r in bank()]
    n = max(2, min(12, int(req.get("n", 8))))
    topic = str(req.get("topic") or "")[:60]
    if topic in ("", "thin"):  # aim at the topics the reels repeat themselves on most (depth())
        thin = [d["topic"] for d in depth() if d["thin"]][:3]
        topic = ", ".join(thin) if thin else ("" if topic == "" else "any")
    # The words that read as machine-written (studio.tells, this project's settings) go with every brief, the ranch's too.
    got = _llm((suggest_system() + " " + tells.brief()).strip(), json.dumps({"approved_copy": sorted(set(copy))[:120], "already": already, "how_many": n,
                                           "topic": topic or "any"}, ensure_ascii=False), purpose="words-suggest", max_tokens=2400,
               schema=schemas.LINES)
    if got is None:
        raise ValueError("No AI answer: add an OpenRouter key in Settings › AI, or today's AI budget is used up.")
    return {**_keep_good((got.get("lines") or [])[:n], "AI suggestion", copy, cfg), "topic": topic or "any"}


def material() -> dict:
    """What an assistant needs to write lines itself: the same brief, sentences and lines suggest_lines hands to its model."""
    from studio import tells
    from studio.research import approved_copy

    return {"rules": f"{suggest_system()} {tells.brief()}".strip(), "approved_copy": sorted({t for _, t in approved_copy() if t and len(t) < 400})[:120],
            "already": [r["ja"].replace("\n", "") for r in bank()]}


def propose_lines(req: dict) -> dict:
    """Lines an assistant wrote itself (MCP add_lines), through the same checks as the studio's own suggestions and saved
    the same way: "suggested", so no reel uses one before a person approves it on the Words page."""
    from studio import tells
    from studio.research import approved_copy

    lines = [s for s in req.get("lines") or [] if isinstance(s, dict)][:20]
    if not lines:
        raise ValueError("lines: a list of {kind, ja, en, from}")
    copy = [t for _, t in approved_copy() if t and len(t) < 400]
    flat = _flat("\n".join(copy))
    # "from" is what the person is shown as the reason, so it has to be there: whole, or one sentence of it.
    rests = lambda s: any(len(p) >= 4 and p in flat for p in (_flat(x) for x in [str(s.get("from", "")), *re.split(r"[.。!?！？\n]", str(s.get("from", "")))]))
    good, loose = [s for s in lines if rests(s)], [s for s in lines if not rests(s)]
    out = _keep_good(good, f"{str(req.get('by') or 'assistant')[:40]} suggestion", copy, tells.settings())
    return {**out, "dropped": out["dropped"] + [{"ja": str(s.get("ja", ""))[:80], "why": "its sentence (from) is not in the approved copy"} for s in loose]}


def _flat(s: str) -> str:
    return re.sub(r"\s+", "", s).lower()


def _keep_good(lines: list[dict], source: str, copy: list[str], cfg: dict) -> dict:
    """Save the lines that pass as suggested; say for each other one why it was dropped."""
    from studio import tells

    corpus = "\n".join(copy)
    already = [r["ja"].replace("\n", "") for r in bank()]
    kept, dropped = [], []
    for s in lines:
        ja, en, kind = str(s.get("ja", "")).strip(), str(s.get("en", "")).strip(), s.get("kind", "line")
        nums = re.findall(r"\d[\d,.]*", ja + " " + en)
        why = None
        if not ja or not en or kind not in ("hook", "line"):
            why = "incomplete"
        elif any(x.rstrip(".,") not in corpus for x in nums):
            why = "a number not in the approved copy"
        elif problems(ja) or problems(en):
            why = "fact guard: " + ", ".join(problems(ja) + problems(en))
        elif _key(ja) in {_key(a) for a in already}:
            why = "already in the bank"
        elif tells.find(ja, cfg) or tells.find(en, cfg):
            why = "reads as machine-written: " + ", ".join(x["found"] for x in tells.find(ja, cfg) + tells.find(en, cfg))
        if why:
            dropped.append({"ja": ja, "why": why})
            continue
        kept.append(save_line(kind, ja, en, status="suggested", source=source, why=str(s.get("from", ""))[:200]))
        already.append(ja)
    return {"suggested": kept, "dropped": dropped}


def main(argv: list[str]) -> int:
    action = argv[0] if argv else "report"
    req = json.loads(sys.stdin.read() or "{}") if action in ("add", "status", "suggest", "propose", "reword", "check", "tells-save") else {}
    try:
        if action == "report":
            out = report()
        elif action == "material":
            out = material()
        elif action == "draw":
            rng = random.Random(int(argv[2]) if len(argv) > 2 else None)
            from studio.assemble import THEMES
            out = draw(argv[1], THEMES[argv[1]]["slots"], rng)
        elif action == "add":
            out = save_line(req.get("kind", "line"), req.get("ja", ""), req.get("en", ""), req.get("status", "approved"), req.get("source", "owner"), req.get("why"))
        elif action == "status":
            out = set_status(req.get("ja", ""), req.get("status", "approved"))
        elif action == "suggest":
            out = suggest_lines(req)
        elif action == "propose":
            out = propose_lines(req)
        elif action == "reword":
            out = reword(str(req.get("slug", "")), req.get("seed"), save_it=not req.get("preview"))
        elif action == "check":  # POST /api/words/check (studio.tells)
            from studio import tells
            out = tells.check([str(x) for x in req.get("texts") or []])
        elif action == "tells":
            from studio import tells
            out = tells.view()
        elif action == "tells-save":
            from studio import tells
            out = tells.save_settings(req)
        else:
            raise ValueError(f"unknown action {action}")
        print(json.dumps(out, ensure_ascii=False))
        return 0
    except (ValueError, KeyError) as e:
        print(json.dumps({"error": str(e)}, ensure_ascii=False))
        return 1


if __name__ == "__main__":
    raise SystemExit(main(sys.argv[1:]))
