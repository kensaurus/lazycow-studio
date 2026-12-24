"""The replay of judged lines (studio.replay): a change to the words-and-picture rule that breaks a line which was right, or
lets a wrong one through again, is caught; what was judged stays as it was; nothing is paid for."""
import json
import os
import socket
from argparse import Namespace

import numpy as np
import pytest

from studio import db, projects, replay, wording

STARS, KITCHEN, COFFEE = "夜空に、\n星が光る。", "共用キッチンで、\n朝ごはん。", "コーヒーの、\n香り。"
NIGHT = {"season": "summer", "tod": "night", "tags": {"tent"}, "built": False, "builtScore": -0.2}
DAY = {"season": "summer", "tod": "day", "tags": {"field"}, "built": False, "builtScore": -0.2}
COOKING = {"season": "summer", "tod": "day", "tags": {"kitchen"}, "built": False, "builtScore": -0.2}


@pytest.fixture
def studio(tmp_path, monkeypatch):
    """A project of its own: reels, reviews, a catalog, and a library that knows three clips."""
    monkeypatch.setattr(projects, "DIR", tmp_path / "projects")
    monkeypatch.setattr(db, "DATA", tmp_path)
    monkeypatch.setattr("studio.ai.DATA", tmp_path)
    monkeypatch.setattr(replay, "DATA", tmp_path)
    monkeypatch.setattr(replay, "FILE", tmp_path / "replay.json")
    library = {"night.mp4": NIGHT, "day.mp4": DAY, "cook.mp4": COOKING}
    monkeypatch.setattr(wording, "shot_facts", lambda shots: [library.get(s["src"].split("/")[-1]) for s in shots])
    (tmp_path / "catalog").mkdir()
    (tmp_path / "projects").mkdir()
    (tmp_path / "ai" / "reviews").mkdir(parents=True)
    return tmp_path


def _reel(home, slug, lines, status="approved", mismatches=(), **review):
    """lines: [(words, clip)], each word over its own 2 s shot. The review is of this very render unless told otherwise."""
    from studio.ai import words_key

    project = {"slug": slug, "shots": [{"src": f"clips/{clip}", "sec": 2.0} for _, clip in lines],
               "beats": [{"kind": "line" if i else "hook", "ja": ja, "en": f"English {slug} {i}", "startSec": 2.0 * i, "endSec": 2.0 * i + 1.9}
                         for i, (ja, _) in enumerate(lines)] + [{"kind": "end", "ja": "カフェ雲", "en": "Cafe Kumo", "startSec": 9, "endSec": 12}]}
    (home / "projects" / f"{slug}.json").write_text(json.dumps(project), encoding="utf-8")
    mp4 = home / "renders" / f"story-{slug}" / f"{slug}_9x16.mp4"
    mp4.parent.mkdir(parents=True, exist_ok=True)
    mp4.write_bytes(b"video")
    st = os.stat(mp4)
    (home / "ai" / "reviews" / f"{slug}.json").write_text(json.dumps({
        "slug": slug, "stamp": f"{st.st_size}-{int(st.st_mtime)}", "words": words_key(project), "mismatches": list(mismatches), **review}), encoding="utf-8")
    with db.connect() as con:
        con.execute("INSERT OR REPLACE INTO drafts (slug, status) VALUES (?, ?)", (f"story-{slug}", status))
    return project


def _flag(line, why="the words do not fit"):
    return {"line": line, "at": 1.0, "shows": "a sunny field", "why": why}


def _verdicts():
    return {(c["slug"], c["line"]): c["verdict"] for c in json.loads(replay.FILE.read_text(encoding="utf-8"))["cases"].values()}


def _ids(rows):
    return [r["id"].rsplit(":", 1)[0] for r in rows]


def _args(action="run", **kw):
    return Namespace(**{"action": action, "case": None, "verdict": None, "why": "", "by": "person", "all": False, "json": False, **kw})


def test_a_rule_made_too_strict_is_caught_by_the_approved_line_it_breaks(studio, monkeypatch, capsys):
    _reel(studio, "breakfast", [(KITCHEN, "cook.mp4"), (COFFEE, "day.mp4")])
    assert replay.command(_args()) == 0, "the first run has nothing to compare with"
    monkeypatch.setattr(wording, "WINTER_WORDS", (*wording.WINTER_WORDS, "コーヒー"))  # the new rule: coffee is for winter pictures
    capsys.readouterr()
    assert replay.command(_args()) == 1, "a script can stop on it"
    said = capsys.readouterr().out
    assert "Good words that are now refused: 1" in said and "breakfast:1" in said and "コーヒーの、香り。" in said and "day.mp4" in said
    v = replay.run()
    assert _ids(v["refused"]) == ["breakfast:1"] and v["back"] == [], "still listed: only accept() takes it as meant"
    assert replay.command(_args("accept")) == 0
    v = replay.run()
    assert v["refused"] == [] and _ids(v["open"]["good"]) == ["breakfast:1"], "accepted: open from now on, not new"


def test_a_rule_that_lets_rejected_words_through_again_is_caught(studio, monkeypatch):
    _reel(studio, "stars", [(STARS, "day.mp4"), (KITCHEN, "cook.mp4")], "rejected", [_flag(STARS)])
    assert replay.run()["back"] == []
    for name in ("SKY_NIGHT_WORDS", "NIGHT_WORDS", "OUTDOOR_NIGHT_WORDS"):  # someone takes the night rules out
        monkeypatch.setattr(wording, name, ())
    v = replay.run()
    assert _ids(v["back"]) == ["stars:0"] and v["refused"] == []
    row = v["back"][0]
    assert row["why"] == "a sunny field. the words do not fit" and row["shots"][0]["clip"] == "day.mp4" and row["reel"] == "rejected"


def test_a_rule_that_catches_more_is_counted_as_better(studio, monkeypatch):
    _reel(studio, "coffee", [(COFFEE, "day.mp4")], "rejected", [_flag(COFFEE)])
    v = replay.run()
    assert _ids(v["open"]["bad"]) == ["coffee:0"] and v["back"] == [], "the rule never knew it: open, not new"
    monkeypatch.setattr(wording, "WINTER_WORDS", (*wording.WINTER_WORDS, "コーヒー"))
    v = replay.run()
    assert _ids(v["better"]) == ["coffee:0"] and not v["back"] and not v["refused"] and not v["open"]["bad"]


def test_a_fix_that_is_undone_later_is_caught_without_anyone_accepting_it_first(studio, monkeypatch):
    _reel(studio, "coffee", [(COFFEE, "day.mp4")], "rejected", [_flag(COFFEE)])
    replay.run()
    before = wording.WINTER_WORDS
    monkeypatch.setattr(wording, "WINTER_WORDS", (*before, "コーヒー"))
    assert _ids(replay.run()["better"]) == ["coffee:0"]
    monkeypatch.setattr(wording, "WINTER_WORDS", before)
    assert _ids(replay.run()["back"]) == ["coffee:0"]


def test_a_verdict_given_while_a_run_is_going_is_kept(studio, monkeypatch):
    import threading

    _reel(studio, "mine", [(STARS, "day.mp4")], "rejected", [_flag(STARS)])
    replay.run()
    real, judged = replay.collect, []

    def slow(cases):
        judged.append(threading.Thread(target=replay.judge, args=("mine:0", "good", "it is dusk")))
        judged[0].start()
        judged[0].join(0.6)  # it has to wait for this run
        return real(cases)

    monkeypatch.setattr(replay, "collect", slow)
    replay.run()
    judged[0].join(10)
    assert _verdicts() == {("mine", 0): "good"}


def test_a_picture_swapped_but_not_rendered_yet_is_not_what_the_review_saw(studio):
    project = _reel(studio, "swap", [(STARS, "day.mp4")], "rejected", [_flag(STARS)])
    (studio / "renders" / "story-swap" / "manifest.json").write_text(json.dumps({"shots": [{"path": "clips/day.mp4"}]}), encoding="utf-8")
    project["shots"][0]["src"] = "clips/night.mp4"
    (studio / "projects" / "swap.json").write_text(json.dumps(project), encoding="utf-8")
    assert replay.run()["cases"] == 0


def test_a_reel_sent_back_after_all_no_longer_vouches_for_its_lines(studio):
    _reel(studio, "ok", [(STARS, "night.mp4"), (KITCHEN, "cook.mp4")])
    replay.run()
    replay.judge("ok:1", "good", "seen it")
    _reel(studio, "ok", [(STARS, "night.mp4"), (KITCHEN, "cook.mp4")], "rejected")
    v = replay.run()
    assert (v["cases"], v["judged"]) == (1, 1), "the line a person judged stays"


@pytest.mark.parametrize("broken", ["", "[]", '{"slug": "bad", "beats": [{"kind": "hook", "ja": "x", "startSec": 0, "endSec": 1}], "shots": [{"src": "a.mp4"}]}'])
def test_one_damaged_reel_is_named_and_the_rest_still_replayed(studio, broken):
    _reel(studio, "ok", [(STARS, "night.mp4")])
    _reel(studio, "bad", [("x", "day.mp4")])
    (studio / "projects" / "bad.json").write_text(broken, encoding="utf-8")
    from studio.ai import words_key

    if broken.startswith("{"):  # the review is of these words, so the reel gets as far as its shots
        f = studio / "ai" / "reviews" / "bad.json"
        f.write_text(json.dumps({**json.loads(f.read_text(encoding="utf-8")), "words": words_key(json.loads(broken))}), encoding="utf-8")
    v = replay.run()
    assert v["cases"] == 1 and v["damaged"] == ["bad"] and "bad" in replay.text(v)
    assert replay.command(_args("judge", case="bad:0", verdict="bad")) == 2


def test_a_quoted_line_is_the_one_that_says_exactly_that_else_the_one_on_screen_then():
    def b(ja, start):
        return {"kind": "line", "ja": ja, "en": "", "startSec": start, "endSec": start + 2}

    lines = [b("車かテントで眠る。", 0), b("テントで眠る。", 2), b("朝までテントで眠る。", 4)]
    assert set(replay._flagged(lines, [_flag("車かテントで\n眠る")])[0]) == {0}
    assert set(replay._flagged(lines, [_flag("テントで眠る")])[0]) == {1}
    assert set(replay._flagged(lines, [{"line": "テントで眠", "at": 4.5}])[0]) == {2}
    found, placed = replay._flagged(lines, [{"line": "テントで眠", "at": None}])
    assert not found and not placed, "it could be any of three: none is blamed, and none is vouched for"


def test_what_makes_a_case(studio):
    _reel(studio, "ok", [(STARS, "night.mp4"), (KITCHEN, "cook.mp4")], "approved", [_flag("ENGLISH ok 1!")])
    _reel(studio, "back", [(STARS, "night.mp4"), (KITCHEN, "day.mp4")], "rejected", [_flag("キッチンで、朝ごはん")])
    _reel(studio, "waiting", [(STARS, "night.mp4")], "rendered")
    _reel(studio, "unknown-clip", [(STARS, "nobody-knows.mp4")])
    replay.run()
    assert _verdicts() == {("ok", 0): "good", ("ok", 1): "bad", ("back", 1): "bad"}, \
        "a line the review passed in a rejected reel, a reel not decided yet and a clip the library does not know prove nothing"


@pytest.mark.parametrize("review", [
    {"stamp": "1-1"},                                      # of an earlier render
    {"words": "0123456789ab"},                             # of other words
])
def test_a_review_of_another_render_or_other_words_makes_no_case(studio, review):
    _reel(studio, "old", [(STARS, "day.mp4")], "rejected", [_flag(STARS)], **review)
    assert replay.run()["cases"] == 0


@pytest.mark.parametrize("review", [
    {"partial": True},                                     # read from a few still frames
    {"mismatches": [_flag("words nobody wrote")]},         # it named a line we cannot find: which one was wrong?
    {"mismatches": [_flag("")]},
    {"mismatches": [_flag(STARS)] * replay.REVIEW_FULL},   # a full list: it may have found more
])
def test_an_unflagged_line_is_only_good_when_the_review_could_have_flagged_it(studio, review):
    _reel(studio, "half", [(STARS, "night.mp4"), (KITCHEN, "cook.mp4")], **review)
    replay.run()
    assert "good" not in _verdicts().values()


def test_with_the_footage_drive_away_no_half_known_case_is_kept(studio, monkeypatch, capsys):
    """24 Dec 2026: without the footage folder 505 lines became 280, some with a clip missing, and a case never changes."""
    _reel(studio, "two", [(STARS, "night.mp4"), (KITCHEN, "cook.mp4")])
    path = studio / "projects" / "two.json"
    project = json.loads(path.read_text(encoding="utf-8"))
    project["beats"][1]["startSec"] = 1.5  # the second line runs over both shots
    path.write_text(json.dumps(project), encoding="utf-8")
    there = wording.shot_facts
    monkeypatch.setattr(wording, "shot_facts", lambda shots: [None if "cook" in s["src"] else f for s, f in zip(shots, there(shots))])
    v = replay.run()
    assert (v["cases"], v["leftOut"]) == (1, 1) and "1 line left out" in replay.text(v)
    assert replay.command(_args("judge", case="two:1", verdict="bad")) == 2 and "cook.mp4" in capsys.readouterr().err
    monkeypatch.setattr(wording, "shot_facts", there)
    v = replay.run()
    assert (v["cases"], v["leftOut"], v["added"]) == (2, 0, 1), "the drive is back: the line is a case, with both clips known"


def test_a_case_keeps_what_the_library_knew_that_day(studio, monkeypatch):
    _reel(studio, "ok", [(STARS, "night.mp4")])
    replay.run()
    monkeypatch.setattr(wording, "shot_facts", lambda shots: pytest.fail("a known case is not looked up again"))
    v = replay.run()
    assert v["cases"] == 1 and v["added"] == 0 and not v["refused"]


def test_how_much_building_is_too_much_is_part_of_the_rule(studio, monkeypatch):
    house = {**DAY, "tags": {"mountains"}, "built": False, "builtScore": 0.02}
    monkeypatch.setattr(wording, "shot_facts", lambda shots: [house for _ in shots])
    _reel(studio, "view", [("窓の外に、建物はない。", "day.mp4")])
    assert replay.run()["refused"] == []
    monkeypatch.setattr(wording, "BUILT_MARGIN", 0.01)
    assert _ids(replay.run()["refused"]) == ["view:0"]


def test_a_persons_word_wins_and_makes_a_case_no_review_made(studio):
    _reel(studio, "mine", [(STARS, "day.mp4"), (COFFEE, "day.mp4")], "rejected", [_flag(STARS)])
    replay.run()
    said = replay.judge("mine:1", "bad", "nobody drinks coffee here")
    assert said["passes"] is True and _verdicts()[("mine", 1)] == "bad"
    replay.judge("mine:0", "skip")
    v = replay.run()
    assert v["cases"] == 1 and v["judged"] == 1 and v["open"]["bad"][0]["why"] == "nobody drinks coffee here"
    again = replay.judge(said["id"], "good")
    assert again["id"] == said["id"] and _verdicts() == {("mine", 0): "skip", ("mine", 1): "good"}
    kept = [c for c in json.loads(replay.FILE.read_text(encoding="utf-8"))["cases"].values() if c["line"] == 0]
    assert len(kept) == 1 and kept[0]["why"].startswith("a sunny field"), "no new reason: the review's own stays"


@pytest.mark.parametrize("where, verdict", [("mine", "bad"), ("mine:9", "bad"), ("mine:0:ffffff", "bad"), ("nobody:0", "bad"), ("../x:0", "bad"), ("mine:0", "maybe")])
def test_a_verdict_on_nothing_is_refused(studio, where, verdict, capsys):
    _reel(studio, "mine", [(STARS, "day.mp4")])
    assert replay.command(_args("judge", case=where, verdict=verdict)) == 2
    assert capsys.readouterr().err.strip() and not replay.FILE.exists()


def test_a_reel_made_again_with_another_clip_is_another_case(studio):
    _reel(studio, "twice", [(STARS, "day.mp4")], "rejected", [_flag(STARS)])
    replay.run()
    _reel(studio, "twice", [(STARS, "night.mp4")])
    v = replay.run()
    assert (v["bad"], v["good"], v["added"]) == (1, 1, 1)


def test_a_reel_sent_back_for_its_words_with_no_line_named_is_asked_about(studio):
    _reel(studio, "vague", [(STARS, "night.mp4")], "rejected")
    with db.connect() as con:
        con.execute("INSERT INTO rejections (slug, reason, at) VALUES ('story-vague', 'wrong-words', '2026-12-01T10:00:00+09:00')")
        con.execute("INSERT INTO rejections (slug, reason, at) VALUES ('story-other', 'repeats', '2026-12-01T10:00:00+09:00')")
    v = replay.run()
    assert v["unplaced"] == ["vague"] and "vague" in replay.text(v)
    replay.judge("vague:0", "bad", "that is not our sky")
    assert replay.run()["unplaced"] == []


def test_the_report_for_the_server_writes_nothing(studio, capsys):
    _reel(studio, "ok", [(STARS, "night.mp4")])
    assert replay.main(["report"]) == 0
    v = json.loads(capsys.readouterr().out)
    assert v["cases"] == 1 and v["saved"] is False and not replay.FILE.exists()
    assert replay.main(["accept"]) == 1 and not replay.FILE.exists(), "only a person at the terminal accepts"


def test_a_damaged_file_is_not_written_over(studio, capsys):
    replay.FILE.write_text('{"cases": {"a', encoding="utf-8")
    assert replay.command(_args()) == 2 and "damaged" in capsys.readouterr().err
    assert replay.FILE.read_text(encoding="utf-8") == '{"cases": {"a'


def test_it_asks_no_service_and_spends_nothing(studio, monkeypatch):
    def no(*a, **k):
        raise AssertionError("the replay went to the network")

    monkeypatch.setattr(socket.socket, "connect", no)
    monkeypatch.setattr("studio.ai.charge", no)
    _reel(studio, "ok", [(STARS, "night.mp4")], mismatches=[_flag("English ok 0")])
    replay.run()
    replay.run(accept=True)
    with db.connect() as con:
        assert con.execute("SELECT COUNT(*) FROM spend").fetchone()[0] == 0


def test_the_library_gives_the_buildings_score_with_its_answer(studio, monkeypatch):
    """The real shot_facts (the other tests use a small library of their own): the score is kept, the answer unchanged."""
    monkeypatch.undo()
    monkeypatch.setattr(db, "DATA", studio)
    monkeypatch.setattr("studio.reels.resolve", lambda src: src)
    house = np.array([1.0, 0.0], dtype="float32")
    monkeypatch.setattr("studio.library.text_embedding", lambda q: house if "house" in q else np.array([0.0, 1.0], dtype="float32"))
    from studio.library import _migrate

    with db.connect() as con:
        _migrate(con)
        con.execute("INSERT INTO assets (id, path, kind) VALUES (1, 'a.mp4', 'video'), (2, 'b.mp4', 'video')")
        con.execute("INSERT INTO library (asset_id, emb, top, tod, season) VALUES (1, ?, '[\"building\"]', 'day', 'summer'), (2, NULL, NULL, 'day', NULL)", (house.tobytes(),))
    a, b, c = wording.shot_facts([{"src": "a.mp4"}, {"src": "b.mp4"}, {"src": "c.mp4"}])
    assert (a["built"], a["builtScore"], a["tags"]) == (True, 1.0, {"building"})
    assert (b["built"], b["builtScore"], b["tags"]) == (None, None, None) and c is None
