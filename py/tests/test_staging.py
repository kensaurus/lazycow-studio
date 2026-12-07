"""Looks and recipes (studio/staging.py, src/looks.tsx): theme defaults, marks from capture data,
countdown numbers, split pairs, morning-to-night order, and only approved words on screen."""
import random
import re

import pytest

from studio.assemble import THEMES, _beats, keep_pairs, morning_to_night
from studio.guard import problems
from studio.reels import check_reel
from studio.staging import LOOKS, RECIPES, day_mark, mark_for, number_lines, season_mark, staging

# Themes of the example business (examples/cafe-kumo): a plain house reel and a countdown recipe, so the staging rules
# are tested without any one project's own themes.
KUMO_SLOTS = ["a cafe table by a window", "bread on a wooden board", "a chef cooking", "a cup of coffee", "a view of clouds",
              "pouring coffee", "a pastry on a plate", "steam from a cup", "a window in morning light"]
KUMO_BEATS = [["hook", "雲の上で、\nランチを。", "Lunch above the clouds."], ["line", "席は12だけ。", "Only twelve seats."],
              ["line", "パンは毎朝焼きます。", "Bread baked every morning."], ["line", "豆は近所で焙煎。", "Beans roasted down the street."]]
KUMO_HOUSE = {"slots": KUMO_SLOTS, "cues": [2, 4, 6], "beats": KUMO_BEATS}
KUMO_REASONS = {**KUMO_HOUSE, "recipe": "countdown", "look": "punch", "style": "centre", "loop": True,
                "kicker": {"ja": "雲の上の、3つの理由。", "en": "Three reasons to lunch above the clouds."}}


@pytest.fixture
def kumo_themes(monkeypatch):
    monkeypatch.setitem(THEMES, "reasons", KUMO_REASONS)
    monkeypatch.setitem(THEMES, "office", KUMO_HOUSE)
    from studio import brand

    monkeypatch.setattr(brand, "copy_rules", lambda: {"banned": ["食べ放題"], "noPrices": True, "registered": None, "bare": None})


def test_marks_come_from_darkness_and_the_clock_in_japan_time():
    assert day_mark("night", "2026-10-31T03:00:00Z") == "夜"  # dark wins over the clock
    assert day_mark("dusk", None) == "夕"
    assert day_mark("day", "2026-10-31T23:30:00Z") == "朝"  # 08:30 JST
    assert day_mark("day", "2026-10-31T03:00:00Z") == "昼"  # 12:00 JST
    assert day_mark("day", "2026-10-31T08:00:00Z") == "夕"  # 17:00 JST
    assert day_mark("day", "2026-10-31T07:30:00") == "朝"   # no zone: camera time, Japan
    assert day_mark("day", None) == "昼"
    assert day_mark(None, None) is None
    assert season_mark("autumn") == ("秋", "autumn") and season_mark(None) is None
    assert mark_for("day", "night", "summer", None) == ("夜", "night")
    assert mark_for("season", "night", "summer", None) == ("夏", "summer")


def test_staging_takes_the_project_value_else_the_theme_default(kumo_themes):
    assert staging({"theme": "reasons"}) == {"look": "punch", "recipe": "countdown", "kicker": THEMES["reasons"]["kicker"], "loop": True}
    assert staging({"theme": "reasons", "look": "film", "loop": False})["look"] == "film"
    assert staging({"theme": "reasons", "look": None})["look"] is None  # a person chose the plain picture
    assert staging({"theme": "office"}) == {"look": None, "recipe": None, "kicker": None, "loop": False}  # house reel unchanged
    assert staging({"look": "glitter", "recipe": "nope"})["look"] is None
    with pytest.raises(ValueError):
        staging({"kicker": {"ja": "食べ放題の夜", "en": "x"}})  # the kicker passes the same fact guard


def test_countdown_numbers_the_lines_down_to_one():
    beats = [{"kind": "hook"}, {"kind": "line"}, {"kind": "line"}, {"kind": "line"}, {"kind": "end"}]
    assert [b.get("n") for b in number_lines(beats)] == [None, 3, 2, 1, None]


def test_split_keeps_only_whole_pairs_and_the_last_shot():
    chosen = [{"n": n, "sec": 2.0} for n in (0, 1, 2, 4, 5, 6, 7, 8)]  # slot 3 missing: pair (2,3) breaks
    assert [c["n"] for c in keep_pairs(chosen, 9)] == [0, 1, 4, 5, 6, 7, 8]


def test_timeline_runs_morning_to_night_after_the_opening():
    marks = [("朝", ""), ("夜", ""), ("昼", ""), ("夕", ""), ("朝", ""), None]
    chosen = [{"n": n, "mark": m} for n, m in enumerate(marks)]
    order = [c["n"] for c in morning_to_night(chosen)]
    assert order == [0, 4, 2, 5, 3, 1]  # the opening stays; unmarked counts as midday


@pytest.mark.ranch  # the ranch's own recipe themes (its overlay)
def test_every_recipe_theme_names_a_real_look_and_recipe_and_only_approved_words():
    staged = {k: t for k, t in THEMES.items() if t.get("look") or t.get("recipe")}
    assert {t.get("recipe") for t in staged.values()} >= set(RECIPES)
    assert {t.get("look") for t in staged.values()} >= {"film", "punch", "split", "ember"}  # the cut looks come by variation (below)
    from studio.wording import bank

    one = lambda s: s.replace("\n", "").strip()  # noqa: E731
    house_lines = {one(ja) for k, t in THEMES.items() if k not in staged for _, ja, _ in t["beats"]}
    # or a line approved in the word bank (the genre themes of 29 Nov open on approved headlines of their pattern)
    house_lines |= {one(r["ja"]) for r in bank() if r.get("status") == "approved"}
    for key, theme in staged.items():
        assert theme.get("look") in (None, *LOOKS) and theme.get("recipe") in (None, *RECIPES), key
        for _, ja, en in theme["beats"]:
            assert problems(ja) == [] and problems(en) == [], (key, ja)
            assert one(ja) in house_lines, f"{key}: {ja!r} is not a line an approved theme or the word bank already has"
        if theme.get("kicker"):
            assert problems(theme["kicker"]["ja"]) == [] and problems(theme["kicker"]["en"]) == [], key
        if theme.get("recipe") == "altitude":
            assert re.search(r"\d{1,3}(?:,\d{3})+\s*m", theme["beats"][0][1]), key  # the counter's number
        if theme.get("slot_season"):
            assert len(theme["slot_season"]) == len(theme["slots"]), key


def test_a_timeline_headline_is_never_cut_short_by_reordered_cues():
    import studio.assemble as A

    marks = [("夕", "")] + [("朝", "")] * 2 + [("昼", "")] * 2 + [("夜", "")] * 4
    chosen = [{"sec": s, "n": n, "mark": m} for n, (s, m) in enumerate(zip([1.5, 2.0, 2.0, 3.0, 3.0, 3.0, 2.0, 3.0, 3.0], marks))]
    chosen = A.morning_to_night(chosen)
    beats = A._beats({**KUMO_HOUSE, "recipe": "timeline", "cues": []}, chosen)
    assert beats[0]["endSec"] - beats[0]["startSec"] >= 3.0
    reel = {"shots": [{"src": f"a{i}.mp4", "sec": c["sec"]} for i, c in enumerate(chosen)], "beats": beats}
    assert check_reel(reel) == []


def test_a_countdown_reel_still_passes_the_editorial_rules():
    theme = KUMO_REASONS
    chosen = [{"sec": s, "n": n} for n, s in enumerate([2.0, 1.5, 1.0, 1.5, 1.5, 1.0, 1.5, 2.0, 3.0])]
    beats = number_lines(_beats(theme, chosen))
    reel = {"shots": [{"src": f"a{i}.mp4", "sec": c["sec"]} for i, c in enumerate(chosen)], "beats": beats}
    assert check_reel(reel) == []
    assert [b["n"] for b in beats if b["kind"] == "line"] == [3, 2, 1]


def test_vary_look_picks_a_known_look_and_repeats_for_a_seed():
    from studio.service import vary_look

    seen = set()
    for seed in range(900):
        a = vary_look({}, "column", random.Random(seed), "punch", night=True)
        b = vary_look({}, "column", random.Random(seed), "punch", night=True)
        assert a == b
        assert a["look"] in (None, *LOOKS) and a["style"] != "column"
        seen.add(a["look"])
    # mirror folds people in two, print sets shots on a background (a border, shown less on Instagram): never at random
    assert seen == {None, *LOOKS} - {"mirror", "print"}
    day = {vary_look({}, "column", random.Random(seed), None, night=False)["look"] for seed in range(900)}
    assert "ember" not in day and day == {None, *LOOKS} - {"ember", "mirror", "print"}  # firelight only on night themes
    # a theme whose own look is the photo dump keeps it (half the time), as before
    assert any(vary_look({}, "column", random.Random(seed), "print")["look"] == "print" for seed in range(20))


# ---- the genre recipes of 29 Nov 2026 (report, myth, packing, route, quiz) ----

def test_the_field_report_stamps_each_shot_with_its_own_capture_date_never_today():
    from studio.staging import capture_day, date_mark, mark_kind

    assert mark_kind({"recipe": "report"}) == "date"
    assert mark_kind({"recipe": "quiz", "look": "split"}) == "season"  # which-one keeps the split's season chips
    assert date_mark("day", "2026-11-28T23:30:00Z") == ("11/29 朝", "29 Nov, morning")  # 08:30 JST the next day
    assert date_mark("night", "2026-11-29T12:00:00Z") == ("11/29 夜", "29 Nov, night")
    assert mark_for("date", "dusk", "autumn", "2026-10-31T16:40:00") == ("10/31 夕", "31 Oct, dusk")
    assert date_mark("day", None) is None and mark_for("date", "day", None, None) is None  # no capture time: no stamp
    assert capture_day("2026-11-28T23:30:00Z") == "2026-11-29" and capture_day(None) is None
    for ja, en in [date_mark("day", "2026-11-28T23:30:00Z"), date_mark(None, "2026-01-02T10:00:00+09:00")]:
        assert problems(ja) == [] and problems(en) == []
        assert "今日" not in ja and "today" not in en.lower()


def test_the_field_report_runs_in_the_order_it_was_filmed():
    from studio.staging import clock_order

    at = ["2026-11-29T09:00:00Z", "2026-11-28T22:10:00Z", None, "2026-11-29T01:00:00+09:00", "2026-11-29T04:00:00Z"]
    chosen = [{"n": n, "cand": {"captured": c}} for n, c in enumerate(at)]
    # by the moment in Japan time (22:10Z on the 28th is 07:10 on the 29th); a shot with no capture time goes last
    assert [c["n"] for c in clock_order(chosen)] == [3, 1, 4, 0, 2]


def test_the_myth_strike_lands_on_the_headline_before_it_leaves():
    from studio.staging import STRIKE_SEC, strike_at

    assert STRIKE_SEC == 2.5
    assert strike_at({"startSec": 0.0, "endSec": 3.4}) == 2.5
    assert strike_at({"startSec": 0.0, "endSec": 2.0}) == 1.2  # a short headline: struck 0.8 s before it goes
    assert strike_at({"startSec": 0.5, "endSec": 0.9}) == 0.5


def _rows(spec):
    """Fake library rows for _pick_shots: {slot: [(file, capture time), ...]}."""
    out = {}
    for slot, clips in spec.items():
        out[slot] = [{"id": f, "file": f, "path": f"C:/media/{f}", "kind": "video", "duration": 12.0, "captured": at, "match": 0.3 - k * 0.01,
                      "usedIn": [], "top": [], "season": "autumn", "tod": "day", "aesthetic": None} for k, (f, at) in enumerate(clips)]
    return out


def _pick(monkeypatch, spec, rhythm, same_day=True):
    import studio.assemble as A

    rows = _rows(spec)
    monkeypatch.setattr(A, "items", lambda slot, filters, limit=80: [dict(r) for r in rows.get(slot, [])])
    monkeypatch.setattr(A, "can_use", lambda p, allow_faces=False: True)
    theme = {"slots": list(spec), "beats": KUMO_BEATS, "cues": []}
    chosen, trace, _ = A._pick_shots(theme, rhythm, False, None, random.Random(1), 0, {}, "date", same_day=same_day)
    return chosen, trace


def test_a_field_report_keeps_its_picks_to_one_capture_day(monkeypatch):
    import studio.assemble as A

    day1, day2 = "2026-11-20T{:02d}:00:00+09:00", "2026-11-22T{:02d}:00:00+09:00"
    spec = {f"slot {k}": [(f"b{k}.mp4", day2.format(8 + k)), (f"a{k}.mp4", day1.format(8 + k))] for k in range(6)}
    spec["slot 5"] = [("b5.mp4", day2.format(13))]  # the 22nd answers all six search lines, the 20th five
    chosen, trace = _pick(monkeypatch, spec, A.REPORT_RHYTHM)
    assert len(chosen) == len(A.REPORT_RHYTHM)
    assert {c["cand"]["file"][0] for c in chosen} == {"b"}  # every shot from the 22nd
    assert all(step.get("day") == "2026-11-22" for step in trace)
    assert [c["mark"][0] for c in chosen][:2] == ["11/22 朝", "11/22 朝"]


def test_a_field_report_falls_back_to_any_day_when_no_day_has_enough(monkeypatch):
    import studio.assemble as A

    spec = {f"slot {k}": [(f"c{k}.mp4", f"2026-11-{10 + k:02d}T09:00:00+09:00")] for k in range(5)}  # one clip a day
    chosen, trace = _pick(monkeypatch, spec, A.REPORT_RHYTHM)
    assert len(chosen) == 5 and len({c["cand"]["captured"][:10] for c in chosen}) == 5
    assert not any("day" in step for step in trace)
    assert A.one_day({"slots": list(spec)}, A.REPORT_RHYTHM, lambda n, s: [])[0] is None  # no footage at all


def test_the_sound_plan_hits_the_myth_strike_and_ticks_the_packing_list():
    from studio import sound
    from studio.staging import strike_at

    beats = [{"kind": "hook", "ja": "x", "en": "x", "startSec": 0.0, "endSec": 3.4},
             {"kind": "line", "ja": "y", "en": "y", "startSec": 3.7, "endSec": 7.0},
             {"kind": "line", "ja": "z", "en": "z", "startSec": 7.3, "endSec": 12.0},
             {"kind": "end", "ja": "e", "en": "e", "startSec": 12.1, "endSec": 15.0}]
    myth = sound.sfx_plan({"slug": "t-myth", "recipe": "myth", "beats": beats})
    hits = [p for p in myth if p["name"] == "hit"]
    assert [h["at"] for h in hits] == [strike_at(beats[0]), 12.1] and hits[0]["gain"] < hits[1]["gain"]
    packing = sound.sfx_plan({"slug": "t-pack", "recipe": "packing", "beats": beats})
    assert [p["at"] for p in packing if p["name"] == "tick"] == [3.85, 7.45]
    assert not any(p["name"].startswith("whoosh") for p in packing)
    plain = sound.sfx_plan({"slug": "t-plain", "beats": beats})
    assert [p["name"] for p in plain].count("hit") == 1 and not any(p["name"] == "tick" for p in plain)


def test_the_genre_recipes_are_learned_and_steered_like_the_others():
    from studio.learn import levels

    assert set(levels("recipe")) >= {"report", "myth", "packing", "route", "quiz", "none"}


def test_a_utc_capture_time_is_read_in_the_audience_zone(monkeypatch):
    """29 Nov 2026: a noon photo imported from Google Photos (03:00Z) was labelled night on a Story sequence frame."""
    from studio import staging

    monkeypatch.setenv("STUDIO_TZ", "Asia/Tokyo")
    assert staging._local("2026-11-20T03:00:00Z").hour == 12
    assert staging.capture_day("2026-11-20T16:30:00Z") == "2026-11-21", "the day follows the zone too"
    assert staging._local("2026-11-20T08:15:00").hour == 8, "no zone: the camera's own clock"
    monkeypatch.setenv("STUDIO_TZ", "UTC+3")  # an offset works with or without a time-zone database
    assert staging._local("2026-11-20T03:00:00Z").hour == 6
    monkeypatch.delenv("STUDIO_TZ")
    assert staging._local("2026-11-20T03:00:00Z").hour == 12, "unset: Japan, as before"


def test_clips_over_the_cap_still_keep_the_photo_rule(monkeypatch):
    """29 Nov 2026: with every candidate over the clip cap, the fallback took photos freely and three reels got 3 photos
    of 9, which reels.check_reel refused to render (video is the main track: at most 30 %)."""
    import studio.assemble as A
    from studio import novelty
    monkeypatch.setattr(novelty.Ledger, "capped", lambda self, *a, **k: True)  # every clip is over the cap
    rows = {f"slot {k}": [{"id": f"p{k}.jpg", "file": f"p{k}.jpg", "path": f"C:/media/p{k}.jpg", "kind": "photo", "duration": None,
                           "captured": None, "match": 0.4, "usedIn": [], "top": [], "season": None, "tod": "day", "aesthetic": None},
                          {"id": f"v{k}.mp4", "file": f"v{k}.mp4", "path": f"C:/media/v{k}.mp4", "kind": "video", "duration": 12.0,
                           "captured": None, "match": 0.2, "usedIn": [], "top": [], "season": None, "tod": "day", "aesthetic": None}]
            for k in range(9)}
    monkeypatch.setattr(A, "items", lambda slot, filters, limit=80: [dict(r) for r in rows[slot] if filters.get("kind") in (None, r["kind"])])
    monkeypatch.setattr(A, "can_use", lambda p, allow_faces=False: True)
    theme = {"slots": list(rows), "beats": KUMO_BEATS, "cues": []}
    chosen, _, _ = A._pick_shots(theme, [2.0] * 9, False, None, random.Random(1), 0, {}, None)
    photos = sum(c["cand"]["kind"] == "photo" for c in chosen)
    assert len(chosen) == 9 and photos == 2 <= 0.3 * 9, photos  # the most check_reel renders
