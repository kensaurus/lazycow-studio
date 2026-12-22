"""studio.storyboard: each line sits with the shots it is read over, the pictures offered are ones the reel may use, and a
swap changes one picture only, never in a reel a person already approved."""
import json
from pathlib import Path

import pytest
from test_versions import REEL, _cand, _setup


@pytest.fixture
def world(monkeypatch, tmp_path):
    def make(pool, reel=REEL, locked=False, review=None):
        from studio import ai, projects, reels, storyboard

        home = tmp_path / str(len(list(tmp_path.iterdir())))  # a test may ask for two worlds
        _setup(monkeypatch, home, reel, {}, [{**p, "id": i + 10} for i, p in enumerate(pool)], {"b.mp4": [0.15, 0.98]})
        saved = []
        monkeypatch.setattr(projects, "save", saved.append)
        monkeypatch.setattr(ai, "locked", lambda slug: locked)
        monkeypatch.setattr(ai, "last_review", lambda req: {"review": review})
        monkeypatch.setattr(reels, "check_reel", lambda r: ["a source file is used twice"] if len({s["src"] for s in r["shots"]}) < len(r["shots"]) else [])
        monkeypatch.setattr(storyboard, "_seen", lambda paths: {str(Path("C:/footage/a.mp4")).lower(): {"id": 1, "top": ["lake", "sky"], "thumb": "t/1_0.jpg"}})
        return storyboard, saved
    return make


def test_each_shot_carries_the_line_read_over_it(world):
    sb, _ = world([])
    b = sb.handle({"action": "board", "slug": "deck-1"})
    assert [[x["en"] for x in s["lines"]] for s in b["shots"]] == [["Morning"], ["In front of the deck: grassland"], []], "the sign-off card is no line"
    assert [s["thumb"] for s in b["shots"]] == ["t/1_0.jpg", None, None], "a small picture, or none: the page must never fetch the whole clip for one"
    assert b["shots"][0]["shows"] == "lake, sky" and b["shots"][1]["at"] == 2.0 and not b["locked"]


def test_what_the_review_saw_is_shown_only_for_this_render(world):
    wrong = {"mismatches": [{"at": 3.0, "shows": "a kitchen"}]}
    sb, _ = world([], review={**wrong, "current": True})
    assert [s["wrong"] for s in sb.board("deck-1")["shots"]] == [None, "a kitchen", None]
    sb, _ = world([], review={**wrong, "current": False})
    assert not any(s["wrong"] for s in sb.board("deck-1")["shots"])


def test_others_are_the_best_the_reel_may_use(world):
    sb, _ = world([_cand("a.mp4", 0.5), {**_cand("crowd.mp4", 0.4), "top": ["people"]}, {**_cand("short.mp4", 0.4), "duration": 1.0}, {**_cand("veto.mp4", 0.4), "vetoed": True},
                   _cand("ok.mp4", 0.3), _cand("better.mp4", 0.35), _cand("third.mp4", 0.2), _cand("fourth.mp4", 0.1)])
    r = sb.handle({"action": "others", "slug": "deck-1", "shot": 2})
    assert [o["file"] for o in r["others"]] == ["better.mp4", "ok.mp4", "third.mp4"] and r["for"] == "In front of the deck: grassland" and r["now"] == 0.15
    assert sb.others("deck-1", 2, "a lake at dawn")["for"] == "a lake at dawn"
    for bad in (0, 4, "2", None, True):
        with pytest.raises(ValueError, match="1 to 3"):
            sb.others("deck-1", bad)


def test_a_swap_changes_one_picture_and_nothing_else(world):
    reel = json.loads(json.dumps(REEL))
    reel["shots"][1].update(ai_clip="x.mp4", pan="left", start=12.0, moment=[11.0, 14.0], speed=1.5)
    sb, saved = world([_cand("deck.mp4", 0.31)], reel=reel)
    out = sb.handle({"action": "swap", "slug": "deck-1", "shot": 2, "id": 10})
    assert (out["from"], out["to"]) == ("b.mp4", "deck.mp4")
    new = saved[0]
    assert new["shots"][1]["src"] == "deck.mp4" and new["shots"][1]["sec"] == 2.0 and "ai_clip" not in new["shots"][1] and "pan" not in new["shots"][1]
    assert "start" not in new["shots"][1] and "moment" not in new["shots"][1], "seconds of the old clip mean nothing in the new one"
    assert new["shots"][1]["speed"] == 1.5 and new["beats"] == reel["beats"] and [new["shots"][0], new["shots"][2]] == [reel["shots"][0], reel["shots"][2]]


def test_a_swap_is_refused_for_an_approved_reel_and_for_a_clip_nobody_offered(world):
    sb, saved = world([_cand("deck.mp4", 0.31)], locked=True)
    with pytest.raises(ValueError, match="approved"):
        sb.swap("deck-1", 2, 10)
    sb, saved = world([_cand("deck.mp4", 0.31)])
    with pytest.raises(ValueError, match="not one of the pictures offered"):
        sb.swap("deck-1", 2, 99)
    with pytest.raises(ValueError, match="no reel called"):
        sb.swap("../x", 2, 10)
    assert saved == []


def test_a_plan_that_would_break_a_rule_is_not_saved(world, monkeypatch):
    sb, saved = world([_cand("deck.mp4", 0.31)])
    from studio import reels

    monkeypatch.setattr(reels, "check_reel", lambda r: ["too many photos"] if r["shots"][1]["src"] == "deck.mp4" else [])
    with pytest.raises(ValueError, match="too many photos"):
        sb.swap("deck-1", 2, 10)
    assert saved == []


def test_a_sped_up_shot_needs_more_of_the_clip(world):
    reel = json.loads(json.dumps(REEL))
    reel["shots"][1]["speed"] = 2.0  # two seconds on screen are four of the clip
    sb, _ = world([{**_cand("four.mp4", 0.4), "duration": 4.0}, {**_cand("six.mp4", 0.3), "duration": 6.0}], reel=reel)
    assert [o["file"] for o in sb.others("deck-1", 2)["others"]] == ["six.mp4"]


def test_a_reel_approved_while_the_search_ran_keeps_its_pictures(world, monkeypatch):
    sb, saved = world([_cand("deck.mp4", 0.31)])
    from studio import ai

    answers = iter([False, True])
    monkeypatch.setattr(ai, "locked", lambda slug: next(answers))
    with pytest.raises(ValueError, match="approved a moment ago"):
        sb.swap("deck-1", 2, 10)
    assert saved == []


def test_the_picture_names_of_a_plan_and_a_render_compare():
    from studio.service import pictures_pending

    made = {"shots": [{"path": "E:\\x\\b.mp4"}, {"path": "/f/C.jpg"}]}
    assert not pictures_pending({"shots": [{"src": "a/B.MP4"}, {"src": "c.jpg"}]}, made), "the same files, written another way"
    assert pictures_pending({"shots": [{"src": "a/B.MP4"}, {"src": "new.jpg"}]}, made)
    assert pictures_pending({"shots": [{"src": "c.jpg"}, {"src": "a/B.MP4"}]}, made), "another order is another picture under a line"
    assert not pictures_pending({"shots": []}, made) and not pictures_pending({"shots": [{"src": "a.mp4"}]}, {})


def test_one_clip_that_is_gone_hides_nothing_and_can_be_replaced(world, monkeypatch):
    sb, saved = world([_cand("deck.mp4", 0.31)])
    from studio import reels

    there = reels.resolve

    def gone(src):
        if src == "b.mp4":
            raise FileNotFoundError(src)
        return there(src)
    monkeypatch.setattr(reels, "resolve", gone)
    assert [s["missing"] for s in sb.board("deck-1")["shots"]] == [False, True, False]
    assert [o["file"] for o in sb.others("deck-1", 2)["others"]] == ["deck.mp4"] and sb.others("deck-1", 2)["now"] is None
    sb.swap("deck-1", 2, 10)
    assert saved[0]["shots"][1]["src"] == "deck.mp4"


def test_a_render_asked_for_by_a_page_leaves_a_reel_approved_meanwhile(monkeypatch, capsys):
    import studio.__main__ as cli
    from studio import ai, priority, reels

    made = []
    monkeypatch.setattr(priority, "background_priority", lambda: None)
    monkeypatch.setattr(reels, "build", lambda slug: made.append(slug) or {"slug": slug})
    monkeypatch.setattr(ai, "locked", lambda slug: True)
    monkeypatch.setattr("sys.argv", ["studio", "reels", "--build", "deck-1", "--unless-approved"])
    cli.main()
    assert made == [] and capsys.readouterr().out.startswith("SKIPPED ")
    monkeypatch.setattr("sys.argv", ["studio", "reels", "--build", "deck-1"])  # a person's own press in the studio
    cli.main()
    assert made == ["deck-1"]


def test_an_explainer_can_be_asked_whether_it_may_be_made_again(monkeypatch):
    from studio import ai, storyboard

    monkeypatch.setattr(ai, "review_status", lambda slug: {"how-1": "review", "how-2": "approved"}[slug])
    assert [storyboard.handle({"action": "locked", "slug": s})["locked"] for s in ("how-1", "how-2")] == [False, True]
