"""
FILE: py/studio/staging.py
PURPOSE: How a reel is staged beyond its text layout: the picture look, the word recipe, the kicker
         and the loop ending (src/looks.tsx), plus the time-of-day and season marks some recipes show.
OVERVIEW: shared/looks.json lists the looks (film, punch, split, ember) and recipes (countdown,
          timeline, pov, altitude, report, myth, packing, route, quiz). A theme in assemble.py sets defaults; a
          project may override them.
          `staging(reel)` resolves what the build passes to Remotion, falling back to the theme when an
          editor save dropped a field. Marks come from each clip's own data, never from new copy:
          朝 昼 夕 夜 from its darkness (library tod) and capture hour in Japan time, 春 夏 秋 冬 from its
          capture month (library season). The field report stamps each shot with its capture date in Japan time
          and its 朝 昼 夕 夜 mark ("11/29 朝"): a date the clip was filmed, never "today".
DEPENDENCIES: studio.config, studio.guard (kicker copy), studio.assemble (theme defaults, lazily)
USAGE: staging(reel) -> {"look", "recipe", "kicker", "loop"}; day_mark(tod, captured); season_mark(season);
       capture_day(captured) -> "2026-11-29"; clock_order(chosen); strike_at(hook beat) (myth)
NOTES: Research: docs/research/2026-11-08-reel-effects.md. The kicker is a framing label, guard-checked.
"""
from __future__ import annotations

import json
from datetime import datetime, timedelta, timezone

from studio.config import ROOT
from studio.guard import assert_copy

SPEC = json.loads((ROOT / "shared" / "looks.json").read_text(encoding="utf-8"))
LOOKS = tuple(SPEC["looks"])
RECIPES = tuple(SPEC["recipes"])


def overlap_sec(look: str | None) -> float:
    """Seconds the next clip (picture and sound) starts before each cut in this look; src/Story.tsx reads the same table."""
    return float(SPEC["overlap"].get(look or "", SPEC["overlap"]["other"])) / 30


DAY = {"朝": "morning", "昼": "midday", "夕": "dusk", "夜": "night"}
DAY_ORDER = {k: i for i, k in enumerate(DAY)}
SEASON = {"spring": ("春", "spring"), "summer": ("夏", "summer"), "autumn": ("秋", "autumn"), "winter": ("冬", "winter")}
JST = timezone(timedelta(hours=9))


def _local(captured: str | None) -> datetime | None:
    """Capture time where it was filmed. A stamp with a zone (most are UTC "Z", e.g. Google Photos imports) is moved to
    the audience's zone (STUDIO_TZ; Japan when unset); one without a zone is taken as the camera's own wall clock."""
    if not captured:
        return None
    try:
        t = datetime.fromisoformat(str(captured).replace("Z", "+00:00"))
    except ValueError:
        return None
    if not t.tzinfo:
        return t
    from studio.posting import audience_tz

    return t.astimezone(audience_tz() or JST)


def _hour_jst(captured: str | None) -> int | None:
    t = _local(captured)
    return t.hour if t else None


def capture_day(captured: str | None) -> str | None:
    """The day a clip was filmed ("2026-11-29", Japan time), or None when it has no capture time."""
    t = _local(captured)
    return t.date().isoformat() if t else None


MONTHS = ("Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec")


def date_mark(tod: str | None, captured: str | None) -> tuple[str, str] | None:
    """Field report: the capture date and time of day, ("11/29 朝", "29 Nov, morning"). None without a capture time:
    the stamp is the clip's own data or nothing."""
    t = _local(captured)
    if not t:
        return None
    d = day_mark(tod, captured)
    ja = f"{t.month}/{t.day}" + (f" {d}" if d else "")
    en = f"{t.day} {MONTHS[t.month - 1]}" + (f", {DAY[d]}" if d else "")
    return ja, en


def day_mark(tod: str | None, captured: str | None) -> str | None:
    """朝 / 昼 / 夕 / 夜 for one clip. Darkness decides night and dusk; the clock splits the day."""
    if tod == "night":
        return "夜"
    if tod == "dusk":
        return "夕"
    hour = _hour_jst(captured)
    if hour is None:
        return "昼" if tod == "day" else None
    if 4 <= hour < 10:
        return "朝"
    if 10 <= hour < 16:
        return "昼"
    if 16 <= hour < 19:
        return "夕"
    return "夜"


def season_mark(season: str | None) -> tuple[str, str] | None:
    return SEASON.get(season or "")


def mark_for(kind: str, tod: str | None, season: str | None, captured: str | None) -> tuple[str, str] | None:
    """The (ja, en) mark a recipe shows on a shot: "day" for the timeline, "season" for the split look, "date" for the
    field report."""
    if kind == "date":
        return date_mark(tod, captured)
    if kind == "day":
        d = day_mark(tod, captured)
        return (d, DAY[d]) if d else None
    if kind == "season":
        return season_mark(season)
    return None


def mark_kind(stage: dict) -> str | None:
    """Which mark the staging shows: time of day for the timeline, the capture date for the field report, season for a
    split screen."""
    if stage.get("recipe") == "report":
        return "date"
    if stage.get("recipe") == "timeline":
        return "day"
    if stage.get("look") == "split":
        return "season"
    return None


# Recipes that re-order the picked shots by their own capture data: the cues of the theme's slots no longer mark them.
CLOCK_RECIPES = ("timeline", "report")


def clock_order(chosen: list[dict]) -> list[dict]:
    """Field report: every shot in the order it was filmed (stable; a shot without a capture time keeps its place
    after the timed ones). chosen: [{"cand": {"captured": ...}}, ...]."""
    def at(c: dict) -> str:
        t = _local((c.get("cand") or {}).get("captured"))
        return t.isoformat() if t else "~"
    return sorted(chosen, key=at)


STRIKE_SEC = float(SPEC["recipes"].get("myth", {}).get("strikeSec", 2.5))


def strike_at(hook: dict) -> float:
    """Myth: when the line strikes through the headline, in reel seconds. STRIKE_SEC (shared/looks.json) after the
    headline starts, but always 0.8 s before it leaves, so the struck headline is seen. Same rule as
    shared/looks.mjs strikeAt."""
    start, end = float(hook.get("startSec", 0)), float(hook.get("endSec", 0))
    return round(start + max(0.0, min(STRIKE_SEC, end - start - 0.8)), 2)


def number_lines(beats: list[dict]) -> list[dict]:
    """Countdown: the proof lines get 3, 2, 1 (as many as there are), last line is 1."""
    lines = [b for b in beats if b["kind"] == "line"]
    out = []
    k = 0
    for b in beats:
        b = dict(b)
        if b["kind"] == "line":
            b["n"] = len(lines) - k
            k += 1
        out.append(b)
    return out


def staging(reel: dict) -> dict:
    """Look, recipe, kicker and loop for a reel: the project's own value when it has the key, else its
    theme's. Unknown names fall back to the house reel (None)."""
    from studio.assemble import THEMES

    theme = THEMES.get(reel.get("theme") or "") or {}

    def pick(key, default=None):
        return reel[key] if key in reel else theme.get(key, default)

    look = pick("look")
    recipe = pick("recipe")
    kicker = pick("kicker")
    if kicker:
        kicker = {"ja": assert_copy(str(kicker.get("ja", ""))), "en": assert_copy(str(kicker.get("en", "")))}
    return {
        "look": look if look in LOOKS else None,
        "recipe": recipe if recipe in RECIPES else None,
        "kicker": kicker if kicker and kicker["ja"] else None,
        "loop": bool(pick("loop", False)),
    }


def portrait_shots(reel: dict) -> list[bool]:
    """Per shot: was the source shot upright (library orientation)? A split half then keeps the tall grade,
    because the wide grade of an upright clip is filled out with blur."""
    from studio.db import connect
    from studio.reels import resolve

    with connect() as con:
        rows = [con.execute(
            "SELECT l.orientation FROM assets a JOIN library l ON l.asset_id = a.id WHERE lower(a.path) = lower(?)", (str(resolve(s["src"])),),
        ).fetchone() for s in reel["shots"]]
    return [bool(r and r["orientation"] == "portrait") for r in rows]


def shot_marks(reel: dict, kind: str | None) -> list[tuple[str, str] | None]:
    """Per shot: its stored mark, else one read from the library row of its source file."""
    if not kind:
        return [None] * len(reel["shots"])
    from studio.db import connect
    from studio.reels import resolve

    from studio.media import taken

    out: list[tuple[str, str] | None] = []
    with connect() as con:
        for s in reel["shots"]:
            if s.get("label"):
                out.append((s["label"], s.get("labelEn") or ""))
                continue
            row = con.execute(
                "SELECT l.season, l.tod, a.kind, a.captured_at FROM assets a LEFT JOIN library l ON l.asset_id = a.id WHERE lower(a.path) = lower(?)",
                (str(resolve(s["src"])),),
            ).fetchone()
            out.append(mark_for(kind, row["tod"], row["season"], taken(row["captured_at"], row["kind"])) if row else None)
    return out
