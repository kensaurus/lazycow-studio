"""A reel's premise (studio.premise, 7 Dec 2026): what kind of reel it is (format, cut, sound, text) is drawn per reel
against what was seen around now, checked on the reel that was made, and set back to the plain part when the footage
cannot carry it. Tests use the example business (Cafe Kumo) and made-up shots."""
import random
import re

import pytest

from studio import assemble, premise, wording


class Led:
    """A ledger stand-in: one value of one part seen a lot around now."""

    def __init__(self, worn: dict[str, set[str]] | None = None):
        self.worn = worn or {}

    def penalty(self, part, value):
        return 5.0 if value in self.worn.get(part, set()) else 0.0


def test_auto_draws_every_kind_and_a_value_or_nothing_keeps_its_part():
    seen = {part: set() for part in premise.PARTS}
    for seed in range(400):
        p = premise.draw(random.Random(seed), Led(), {k: "auto" for k in premise.PARTS})
        for part in premise.PARTS:
            seen[part].add(p[part])
        assert p == premise.fits(p)  # the parts always agree
    assert seen["format"] == set(premise.FORMATS) and seen["cut"] == set(premise.CUTS) and seen["sound"] == set(premise.SOUNDS)
    assert seen["text"] == set(premise.TEXTS)
    asked = premise.draw(random.Random(1), Led(), {"sound": "ambient", "text": "single"})
    assert {k: asked[k] for k in premise.PARTS} == {"format": "none", "cut": "short", "sound": "ambient", "text": "single"}
    assert asked["drawn"] == []


def test_a_part_seen_a_lot_around_now_is_drawn_much_less():
    worn = Led({"format": {"none"}, "sound": {"music"}})
    draws = [premise.draw(random.Random(s), worn, {"format": "auto", "sound": "auto"}) for s in range(300)]
    assert sum(d["format"] == "none" for d in draws) < 15 and sum(d["sound"] == "music" for d in draws) < 15


def test_parts_are_drawn_among_what_the_cut_allows_so_a_fresh_stack_is_not_turned_into_a_held_line():
    # stack and topline fresh, captions and single worn: under a site walk the draw picks topline, never a stack
    worn = Led({"text": {"captions", "single"}})
    texts = {premise.draw(random.Random(s), worn, {"cut": "walk", "text": "auto"})["text"] for s in range(200)}
    assert texts == {"topline"}
    assert premise.allowed("format", {"cut": "take"}) == ("none",) and premise.allowed("text", {"format": "pov"}) == ("captions",)


def test_a_batch_is_drawn_against_the_last_reels_made_and_a_part_the_footage_failed_counts_as_tried():
    old = [{"slug": f"o{i}", "made_at": f"2026-11-{i + 1:02d}T09:00", "shots": [{"sec": 1}]} for i in range(25)]
    led = premise.recent(old)
    assert led.counts[("cut", "short")] == premise.RECENT  # only the last 20 count
    walked = old + [{"slug": "w", "made_at": "2026-12-01T09:00", "shots": [{"sec": 1}], "variant": "site-walk",
                     "made": {"premise": {"tried": {"format": "report"}}}}]
    led = premise.recent(walked)
    assert led.counts[("cut", "walk")] == 1 and led.counts[("format", "report")] == 1 and led.penalty("format", "report") > 0
    assert ("cut", "walk") not in premise.recent(walked, skip="w").counts
    # twelve reels drawn one after another, each joining the window: no kind takes most of the batch
    win, keys = list(old), []
    rng = random.Random(3)
    for i in range(12):
        d = premise.draw(rng, premise.recent(win), {k: "auto" for k in premise.PARTS})
        keys.append(premise.key(d))
        win.append({"slug": f"n{i}", "made_at": f"2026-12-02T{i:02d}:00", "shots": [{"sec": 1}], "recipe": None if d["format"] == "none" else d["format"],
                    "variant": {"walk": "site-walk", "take": "one-take"}.get(d["cut"]), "textMode": d["text"],
                    "music": {"ambient": "off", "under": {"id": "t", "volume": 0.35}, "music": {"id": "t", "volume": 1.0}}[d["sound"]]})
    assert len(set(keys)) >= 6 and max(keys.count(k) for k in keys) <= 4


def test_parts_agree_a_long_cut_keeps_calm_words_and_a_countdown_keeps_its_captions():
    assert premise.fits({"format": "countdown", "cut": "walk", "sound": "music", "text": "stack"}) == \
        {"format": "countdown", "cut": "walk", "sound": "music", "text": "captions"}  # its numbers are the text
    assert premise.fits({"format": "none", "cut": "walk", "sound": "music", "text": "stack"})["text"] == "single"
    assert premise.fits({"format": "timeline", "cut": "take", "sound": "under", "text": "captions"})["format"] == "none"
    assert premise.fits({"format": "pov", "cut": "short", "sound": "music", "text": "topline"})["text"] == "captions"
    # a theme that carries its own recipe keeps it
    assert premise.fits({"format": "countdown", "cut": "short", "sound": "music", "text": "stack"}, "quiz")["format"] == "quiz"


def test_what_the_footage_cannot_carry_falls_back_to_the_plain_part():
    project = {"shots": [{"src": "a.mp4", "sec": 4, "label": "朝"}, {"src": "b.jpg", "sec": 4, "label": "朝"}],
               "beats": [{"kind": "hook"}, {"kind": "line"}]}
    p = {"format": "timeline", "cut": "short", "sound": "ambient", "text": "captions"}
    bad = premise.check(project, p, has_sound=lambda src: src.endswith(".mp4"))
    assert [b.split(":")[0] for b in bad] == ["format", "sound"] and "50%" in bad[1]
    assert premise.fallback(p, bad) == premise.plain()
    assert premise.check(project, {**p, "format": "countdown", "sound": "music"}) == ["format: a countdown needs three lines or more"]
    assert premise.check({**project, "captureDay": "2026-12-01"}, {**premise.plain(), "format": "report"}) == []
    # a sped-up shot has no sound to keep
    fast = {"shots": [{"src": "a.mp4", "sec": 10, "treat": "fast"}]}
    assert premise.sound_share(fast, has_sound=lambda src: True) == 0.0


def test_a_made_reel_reads_back_its_premise_and_says_it_in_words():
    assert premise.of({}) == premise.plain()
    reel = {"recipe": "pov", "variant": "site-walk", "music": {"id": "t1", "volume": 0.35}, "textMode": "single"}
    assert premise.of(reel) == {"format": "pov", "cut": "walk", "sound": "under", "text": "single"}
    assert premise.of({"music": "off"})["sound"] == "ambient"
    assert premise.of({"music": {"id": "t1", "volume": 1.0}, "sound": "under"})["sound"] == "music"  # a person turned it up
    assert premise.key(premise.plain()) == "none/short/music/captions"
    assert premise.words(premise.plain()) == "The plain short loop"
    assert premise.words({"format": "none", "cut": "take", "sound": "ambient", "text": "single"}) == \
        "One take, the clips' own sound, one held line"


def test_one_held_line_keeps_the_headline_up_until_the_end_card():
    beats = [{"kind": "hook", "ja": "h", "startSec": 0.0, "endSec": 3.0}, {"kind": "line", "ja": "l", "startSec": 3.1, "endSec": 6.0},
             {"kind": "end", "ja": "e", "startSec": 9.0, "endSec": 12.0}]
    out = assemble.held_headline(beats, 12.0)
    assert [b["kind"] for b in out] == ["hook", "end"] and out[0]["endSec"] == pytest.approx(8.8)


def test_a_line_place_left_empty_is_taken_out_and_the_caption_before_it_stays_up():
    beats = [{"kind": "hook", "ja": "h", "en": "", "startSec": 0, "endSec": 3}, {"kind": "line", "ja": "old1", "en": "", "startSec": 3, "endSec": 6},
             {"kind": "line", "ja": "old2", "en": "", "startSec": 6, "endSec": 9}, {"kind": "end", "ja": "e", "en": "", "startSec": 9, "endSec": 12}]
    out = wording.drop_left_out(beats, [0, None], [("new1", "n1")])
    assert [b["ja"] for b in out] == ["h", "new1", "e"] and out[1]["endSec"] == 9
    out = wording.drop_left_out(beats, [None, 0], [("new2", "n2")])
    assert [b["ja"] for b in out] == ["h", "new2", "e"] and out[0]["endSec"] == 6  # the headline holds the empty place


def test_draw_leaves_a_place_empty_rather_than_put_a_line_over_a_picture_it_does_not_suit(monkeypatch):
    monkeypatch.setitem(assemble.THEMES, "lunch", {"slots": ["a cafe table", "bread on a board", "the terrace"], "cues": [],
                                                   "beats": [["hook", "雲の上で、\nランチを。", "Lunch above the clouds."],
                                                             ["line", "焼きたてのパンを、窓ぎわで。", "Fresh bread by the window."],
                                                             ["line", "テラスで、ゆっくり。", "Slow time on the terrace."]]})
    monkeypatch.setattr(wording, "_stored", lambda: {"lines": []})
    under = [[{"tags": {"food"}}], [{"tags": {"bread"}}], [{"tags": {"kitchen"}}]]
    # only the terrace line suits a picture (the second shot); nothing approved suits the kitchen under the second place
    monkeypatch.setattr(wording, "picture_fits", lambda ja, shots: "テラス" in ja and "bread" in shots[0]["tags"])
    d = wording.draw("lunch", [], random.Random(0), n_lines=2, under=under)
    assert d["lines"] == [("テラスで、ゆっくり。", "Slow time on the terrace.")] and d["at"] == [0, None] and d["leftOut"] == [1]


def test_the_autopilot_draws_a_premise_falls_back_where_the_footage_cannot_carry_it_and_says_why(monkeypatch, tmp_path):
    import studio.projects as projects
    from studio import novelty, service

    monkeypatch.setattr(projects, "DIR", tmp_path)
    monkeypatch.setattr(assemble, "THEMES", {"lunch": {"title": "t", "style": "column"}})
    made = []

    def fake(theme, slug, **kw):
        made.append(kw)
        reel = {"slug": slug, "seed": 7, "shots": [{"src": "a.jpg", "sec": 2}], "made_by": "assembler", "beats": []}
        if kw.get("sound") == "ambient":
            reel.update({"music": "off", "sound": "ambient"})
        return reel

    monkeypatch.setattr(assemble, "assemble", fake)
    monkeypatch.setattr(premise, "draw",
                        lambda rng, led, asked, own, kind: {"format": "none", "cut": "short", "sound": "ambient", "text": "captions", "drawn": ["sound"]})
    monkeypatch.setattr(novelty, "same_as_recent", lambda *a, **k: {"max": 0, "mean": 0, "with": None, "too": False, "against": 0})
    out = service._autopilot(["lunch"], None, False, by="auto", kind={"sound": "auto"})[0]
    assert [m.get("sound") for m in made] == ["ambient", None]  # a photo has no sound of its own: made again with music
    why = projects.load(out["slug"])["made"]["premise"]
    assert why["sound"] == "music" and why["fellBack"][0].startswith("sound: only 0%") and out["premise"] == "none/short/music/captions"
    assert why["tried"] == {"sound": "ambient"}  # counted against ambient for the next reels (premise.recent)


def test_a_make_request_names_each_part_auto_or_a_known_value():
    from studio import service

    assert service._kind_of({"format": "auto", "sound": "under", "text": ""}) == {"format": "auto", "sound": "under"}
    with pytest.raises(ValueError, match="unknown text"):
        service._kind_of({"text": "karaoke"})


def test_health_says_how_many_kinds_the_last_twenty_reels_were():
    plain = {"made_at": "2026-12-0{}T09:00", "shots": [{"sec": 1}]}
    same = [{**plain, "made_at": f"2026-12-01T{h:02d}:00"} for h in range(10)]
    s = premise.spread(same)
    assert s == {"reels": 10, "kinds": 1, "effective": 1.0, "plainShare": 1.0, "top": {"key": "none/short/music/captions", "words": "The plain short loop", "n": 10}}
    mixed = same[:5] + [{**plain, "made_at": f"2026-12-02T{h:02d}:00", "recipe": "pov"} for h in range(5)]
    s = premise.spread(mixed)
    assert s["kinds"] == 2 and s["effective"] == 2.0 and s["plainShare"] == 0.5
    assert premise.spread([])["reels"] == 0


def test_the_word_bank_says_which_topics_are_thin_or_worn_and_suggestions_aim_at_them(monkeypatch):
    rows = [{"kind": "line", "ja": f"ライン{i}", "status": "approved", "topics": ["view"]} for i in range(5)]
    rows += [{"kind": "hook", "ja": "見出し", "status": "approved", "topics": ["work"]},
             {"kind": "line", "ja": "退役", "status": "retired", "topics": ["work"]}]
    used = {wording._key("ライン0"): {"reels": 30}}
    d = {x["topic"]: x for x in wording.depth(rows, used)}
    assert d["view"] == {"topic": "view", "hooks": 0, "lines": 5, "uses": 30, "perLine": 6.0, "thin": True}  # worn
    assert d["work"]["hooks"] == 1 and d["work"]["lines"] == 0 and d["work"]["thin"]  # the retired line does not count
    order = [x["topic"] for x in wording.depth(rows, used)]
    assert order[0] == "view"  # the most worn first
    asked = {}
    monkeypatch.setattr(wording, "depth", lambda *a, **k: [{"topic": "view", "thin": True}, {"topic": "fire", "thin": False}])
    import studio.research as research

    monkeypatch.setattr(research, "approved_copy", lambda: [("x", "Cafe Kumo bakes bread every morning.")])
    monkeypatch.setattr(research, "_llm", lambda system, user, **k: asked.update(user=user) or {"lines": []})
    assert wording.suggest_lines({"n": 2})["topic"] == "view" and '"topic": "view"' in asked["user"]


def test_a_dark_line_a_wide_view_line_and_a_no_lamps_line_need_their_picture():
    def shot(tod, *tags, built=False):
        return {"season": "autumn", "tod": tod, "tags": set(tags), "built": built}

    dark = "日が落ちると、\n外は真っ暗。"
    assert not wording.picture_fits(dark, [shot("day", "aerial"), shot("night", "sky")])
    assert wording.picture_fits(dark, [shot("night", "sky")])
    wide = "見渡すかぎり、\n山と草原。"
    assert not wording.picture_fits(wide, [shot("day", "mountains"), shot("day", "aerial", "building")])
    assert not wording.picture_fits(wide, [shot("day", "mountains"), shot("day", "aerial")])
    assert wording.picture_fits(wide, [shot("day", "mountains"), shot("day", "field")])
    lamps = "夜の庭に、\n外灯はありません。"
    assert not wording.picture_fits(lamps, [shot("night", "fire", built=True)])
    assert wording.picture_fits(lamps, [shot("night", "fire")])
    deck = "焚き火台は、\nデッキにあります。"
    assert not wording.picture_fits(deck, [shot("day", "fire"), shot("day", "kitchen", "food")])
    assert wording.picture_fits(deck, [shot("day", "fire"), shot("day", "deck")])
    car = "車をとめたら、\nそこが今夜の寝床。"
    assert not wording.picture_fits(car, [shot("day", "kitchen"), shot("night", "fire")])
    assert wording.picture_fits(car, [shot("night", "car")])


def test_a_named_cut_decides_what_the_other_parts_may_be():
    auto = {"format": "auto", "sound": "auto", "text": "auto"}
    for n in range(60):
        walk = premise.draw(random.Random(n), None, {**auto, "cut": "walk"})
        assert walk["cut"] == "walk" and walk["format"] in premise.FORMATS and walk["text"] in premise.LONG_TEXTS
        long = premise.draw(random.Random(n), None, {**auto, "cut": "long"})  # its proof lines are the point
        assert (long["cut"], long["format"], long["text"]) == ("long", "none", "captions")


def _autopilot_with(monkeypatch, tmp_path, fake, draws, same=None, cut="auto"):
    import studio.projects as projects
    from studio import novelty, service

    monkeypatch.setattr(projects, "DIR", tmp_path)
    monkeypatch.setattr(assemble, "THEMES", {"lunch": {"title": "t", "style": "column"}})

    def saved(theme, slug, **kw):  # the real assemble saves the project file itself
        reel = {"slug": slug, "seed": 7, "made_by": "assembler", "beats": [], **fake(kw)}
        projects.save(reel)
        return reel

    monkeypatch.setattr(assemble, "assemble", saved)
    draws, same = iter(draws), iter(same or [{"max": 0, "mean": 0, "with": None, "too": False, "against": 0}])
    monkeypatch.setattr(premise, "draw", lambda *a: {**premise.plain(), "drawn": [], **next(draws)})
    monkeypatch.setattr(novelty, "same_as_recent", lambda *a, **k: next(same))
    return service._autopilot(["lunch"], None, False, cut=cut, by="auto", kind={})[0], projects


def test_a_reel_made_again_is_checked_again_so_it_is_never_silent(monkeypatch, tmp_path):
    monkeypatch.setitem(premise._SOUND, "a.mp4", True)

    def fake(kw):  # the day plays a clip with sound; made again without the day, only a photo
        return {"shots": [{"src": "a.mp4" if kw["recipe"] else "a.jpg", "sec": 2}], **({"music": "off"} if kw["sound"] else {})}

    out, projects = _autopilot_with(monkeypatch, tmp_path, fake, [{"format": "timeline", "sound": "ambient"}])
    reel = projects.load(out["slug"])
    assert out["premise"] == "none/short/music/captions" and reel["music"] != "off"
    assert [w.split(":")[0] for w in reel["made"]["premise"]["fellBack"]] == ["format", "sound"]


def test_a_drawn_format_the_footage_cannot_carry_is_replaced_by_another_before_the_reel_goes_without():
    walk = {**premise.plain(), "format": "report", "cut": "walk"}
    got = {premise.next_format(walk, {"report", "timeline"}, random.Random(n))["format"] for n in range(40)}
    assert got == {"countdown", "pov"}
    assert premise.next_format(walk, set(premise.FORMATS) - {"none"}, random.Random(1))["format"] == "none"
    # drawn one after another where a day fails more often than not and a field report nearly always: the share of
    # reels with no format stays at 40% or under (it was 80% on 7 Dec)
    rng, win, none = random.Random(8), [], 0
    for i in range(300):
        led, failed = premise.recent(win), set()
        d = premise.draw(rng, led, {k: "auto" for k in premise.PARTS})
        while rng.random() < {"report": 0.95, "timeline": 0.7}.get(d["format"], 0.0):
            failed.add(d["format"])
            d = premise.next_format(d, failed, rng, led)
        none += d["format"] == "none"
        win.append({"slug": f"n{i}", "made_at": f"{i:04d}", "shots": [{"sec": 1}], "recipe": None if d["format"] == "none" else d["format"],
                    "variant": {"walk": "site-walk", "take": "one-take"}.get(d["cut"]), "textMode": d["text"],
                    "made": {"premise": {"tried": {"format": sorted(failed)} if failed else {}}}})
    assert none / 300 <= 0.4, none / 300


def test_the_autopilot_tries_another_format_only_when_the_format_was_left_to_it(monkeypatch, tmp_path):
    import studio.projects as projects
    from studio import novelty, service

    monkeypatch.setattr(projects, "DIR", tmp_path)
    monkeypatch.setattr(assemble, "THEMES", {"lunch": {"title": "t", "style": "column"}})
    lines = [{"kind": "line"}, {"kind": "line"}]
    monkeypatch.setattr(assemble, "assemble", lambda theme, slug, **kw: {"slug": slug, "seed": 7, "shots": [{"src": "a.jpg", "sec": 2}],
                                                                        "made_by": "assembler", "beats": lines, "recipe": kw["recipe"]})
    monkeypatch.setattr(premise, "draw", lambda *a: {**premise.plain(), "format": "report", "drawn": ["format"]})
    monkeypatch.setattr(novelty, "same_as_recent", lambda *a, **k: {"max": 0, "mean": 0, "with": None, "too": False, "against": 0})
    auto = service._autopilot(["lunch"], None, False, by="auto", kind={"format": "auto"})[0]
    assert auto["premise"].split("/")[0] in ("countdown", "pov")  # no capture day, no times of day: one of the other two
    named = service._autopilot(["lunch"], None, False, by="auto", kind={"format": "report"})[0]
    assert named["premise"].split("/")[0] == "none"  # a person asked for a report: say it did not work, never swap it


@pytest.mark.parametrize("error", [RuntimeError, assemble.WornFootage])
def test_a_drawn_format_with_too_few_clips_costs_neither_the_reel_nor_the_batch(monkeypatch, tmp_path, error):
    import studio.projects as projects
    from studio import novelty, service

    def made(theme, slug, **kw):
        if kw["recipe"] in ("report", "countdown", "pov"):
            raise error("only 2 usable assets")
        return {"slug": slug, "seed": 7, "shots": [{"src": "a.jpg", "sec": 2}], "made_by": "assembler", "beats": [], "recipe": kw["recipe"]}

    monkeypatch.setattr(projects, "DIR", tmp_path)
    monkeypatch.setattr(assemble, "THEMES", {"lunch": {"title": "t", "style": "column"}, "tea": {"title": "t", "style": "column"}})
    monkeypatch.setattr(assemble, "assemble", made)
    monkeypatch.setattr(novelty, "same_as_recent", lambda *a, **k: {"max": 0, "mean": 0, "with": None, "too": False, "against": 0})
    for first in ("timeline", "report"):  # one that is made and then fails its check, and one that cannot be made at all
        monkeypatch.setattr(premise, "draw", lambda *a, first=first: {**premise.plain(), "format": first, "drawn": ["format", "text"]})
        rows = service._autopilot(["lunch", "tea"], None, False, by="auto", kind={"format": "auto", "text": "auto"})
        assert [(r["theme"], r["premise"].split("/")[0]) for r in rows] == [("lunch", "none"), ("tea", "none")]
        # every format that failed counts as tried, not only the last one
        assert projects.load(rows[0]["slug"])["made"]["premise"]["tried"] == {"format": ["countdown", "pov", "report", "timeline"]}
    if error is RuntimeError:  # a person named it: the error is the answer
        with pytest.raises(RuntimeError):
            service._autopilot(["lunch"], None, False, kind={"format": "report"})


def test_a_text_style_somebody_named_is_kept_when_the_format_is_drawn_or_replaced():
    for n in range(60):
        p = premise.draw(random.Random(n), None, {"format": "auto", "text": "stack", "cut": "short"})
        assert p["text"] == "stack"
        assert premise.next_format({**p, "format": "report"}, {"report"}, random.Random(n))["text"] == "stack"
    assert premise.draw(random.Random(1), None, {"format": "countdown", "text": "stack"})["format"] == "countdown"


def test_a_mixed_cut_is_drawn_among_the_cuts_that_can_show_what_somebody_named():
    for n in range(200):
        assert premise.draw(random.Random(n), None, {"cut": "auto", "format": "countdown"})["format"] == "countdown"  # never one take
        assert premise.draw(random.Random(n), None, {"cut": "auto", "format": "auto", "text": "stack"})["text"] == "stack"
    assert {premise.draw(random.Random(n), None, {"cut": "auto", "format": "none"})["cut"] for n in range(200)} == set(premise.CUTS)


def test_worn_long_clips_still_leave_the_short_loop_and_a_skipped_theme_leaves_no_file(monkeypatch, tmp_path):
    def walk_worn(kw):
        if kw["variant"]:
            raise assemble.WornFootage("long clips are worn")
        return {"shots": [{"src": "a.jpg", "sec": 2}]}

    out, _ = _autopilot_with(monkeypatch, tmp_path, walk_worn, [{"cut": "walk"}])
    assert out["cut"] == "short" and out["slug"]

    def plain_worn(kw):
        if not kw["sound"]:
            raise assemble.WornFootage("all worn")
        return {"shots": [{"src": "a.jpg", "sec": 2}], "music": "off"}

    (tmp_path / "b").mkdir()
    out, _ = _autopilot_with(monkeypatch, tmp_path / "b", plain_worn, [{"sound": "ambient"}])
    assert out["skipped"] == "all worn" and not list((tmp_path / "b").glob("*.json"))


def test_a_long_cut_that_was_drawn_is_named_long_so_it_is_never_booked_as_a_short(monkeypatch, tmp_path):
    def fake(kw):
        return {"variant": kw["variant"], "shots": [{"src": "a.jpg", "sec": 2}]}

    out, projects = _autopilot_with(monkeypatch, tmp_path, fake, [{"cut": "long"}])
    assert re.search(r"-long(-\d+)?$", out["slug"]) and projects.load(out["slug"])["slug"] == out["slug"]
    assert [p.stem for p in tmp_path.glob("*.json")] == [out["slug"]], "the first name leaves no second draft"
    again, _ = _autopilot_with(monkeypatch, tmp_path, fake, [{"cut": "long"}])
    assert again["slug"] == f"{out['slug']}-2"
    short, _ = _autopilot_with(monkeypatch, tmp_path, fake, [{}])
    assert "-long" not in short["slug"]


def test_a_draw_that_passes_the_sameness_gate_beats_one_that_does_not(monkeypatch, tmp_path):
    same = [{"max": 0.20, "mean": 0.15, "with": None, "too": True, "run": True, "against": 5},
            {"max": 0.25, "mean": 0.15, "with": None, "too": False, "against": 5}]
    out, projects = _autopilot_with(monkeypatch, tmp_path, lambda kw: {"shots": [{"src": "a.jpg", "sec": 2}]}, [{}, {}], same)
    assert projects.load(out["slug"])["made"]["sameness"]["too"] is False


def test_lines_keep_the_time_they_were_checked_against_when_the_first_is_left_out():
    theme = {"beats": [("hook", "h", "h")] + [("line", f"L{k}", "") for k in (1, 2, 3)], "cues": [2, 4, 6]}
    when = assemble._beats(theme, [{"n": n, "sec": 1.5} for n in range(9)])
    asked = {b["ja"]: b["startSec"] for b in when}
    out = wording.drop_left_out(when, [None, 0, 1], [("L2", ""), ("L3", "")])
    assert {b["ja"]: b["startSec"] for b in out if b["kind"] == "line"} == {"L2": asked["L2"], "L3": asked["L3"]}
    import inspect

    assert "drop_left_out(when" in inspect.getsource(assemble.assemble)  # the maker uses that timing, as Reword does
