"""BL-235: the chance of each draw is written down, and what a person changed can be told from what the studio drew.
BL-278: a clip swapped out or in moves later draws a little, once reels agree."""
import json
import random
from collections import Counter
from datetime import datetime, timedelta

import pytest

from studio import novelty, picks


@pytest.fixture
def log(tmp_path, monkeypatch):
    monkeypatch.setattr(picks, "LOG", tmp_path / "swaps.jsonl")
    monkeypatch.setenv("STUDIO_PERF_STEER", "1")
    return picks.LOG


def test_the_logged_chance_is_how_often_the_draw_really_picks_it():
    scored, tau = [(0.30, "a"), (0.27, "b"), (0.20, "c"), (0.05, "d")], 0.03
    rng, n = random.Random(4), 20000
    seen = Counter(novelty.gumbel_pick(scored, rng, tau, k=3) for _ in range(n))
    for i in range(4):
        assert seen[i] / n == pytest.approx(novelty.draw_share(scored, i, tau, k=3), abs=0.015)
    assert novelty.draw_share(scored, 3, tau, k=3) == 0, "outside the top k it cannot be drawn"
    assert [novelty.draw_share(scored, i, 0) for i in (0, 1)] == [1.0, 0.0]


def test_mood_format_and_track_draws_say_their_chance():
    from studio import arcs, premise, sound

    d = arcs.draw(random.Random(1), None, {"mood": "calm"}, arc="build")
    assert set(d["p"]) == {"mood"} and 0 < d["p"]["mood"] < 1, "an arc somebody named was not drawn"
    p = premise.draw(random.Random(1), None, {"format": "auto", "cut": "short"})
    assert p["odds"]["format"]["v"] == p["format"] and 0 < p["odds"]["format"]["p"] < 1 and set(p["odds"]) == {"format"}
    q = premise.next_format(p, {p["format"]}, random.Random(2))
    assert q["odds"]["format"]["v"] == q["format"] != p["format"], "drawn again: the new one and its own chance"
    got = []
    tracks = [{"id": i, "kind": "music", "duration": 60} for i in ("a", "b")]
    assert sound.draw_track({"slug": "x-1"}, 12, tracks, chance=got)["id"] in ("a", "b") and got == [pytest.approx(0.5)]


def test_a_new_look_says_its_chance_and_a_persons_change_shows():
    from studio.service import vary_look

    reel = vary_look({"slug": "x-1", "shots": [{"src": "clips/A.mp4"}, {"src": "clips/new.mp4"}],
                      "trace": [{"slot": 0, "picked": "a.mp4", "p": 0.6}, {"slot": 1, "picked": "b.mp4", "p": 0.2},
                                {"slot": 2, "picked": "c.mp4", "p": 0.2, "dropped": True}, {"slot": 3, "picked": None}]}, "column", random.Random(3))
    assert {"style", "look", "typeKit", "palette"} <= set(reel["odds"]) and reel["odds"]["style"]["p"] == pytest.approx(1 / 3, abs=1e-3)
    assert all(0 < d["p"] <= 1 for d in reel["odds"].values())
    reel["palette"] = "set by a genre"
    assert "palette" not in picks.settle(reel)["odds"], "the studio's own rule decided it, not the draw"
    assert all(c["kept"] for c in picks.view(reel) if c["what"] != "clip")
    reel["style"] = "a person's"
    v = {(c["what"], c.get("slot")): c["kept"] for c in picks.view(reel)}
    assert v[("style", None)] is False and v[("look", None)] is True
    assert v[("clip", 0)] is True and v[("clip", 1)] is False and ("clip", 2) not in v


def test_the_draws_stay_when_the_editor_saves_a_reel_without_them(tmp_path, monkeypatch):
    from studio import projects

    monkeypatch.setattr(projects, "DIR", tmp_path)
    projects.save({"slug": "x-1", "odds": {"look": {"v": None, "p": 0.1}}})
    assert projects.keep_ai({"slug": "x-1", "look": "ember"})["odds"] == {"look": {"v": None, "p": 0.1}}


def swapped(slug, was, now, slot="a fire at night", shot=1):
    picks.note_swap(slug, shot, slot, "Fire", was, now, 0.4)


def test_one_swap_changes_nothing_and_two_reels_that_agree_a_little(log):
    assert picks.leaning() == {}
    swapped("r-1", "C:/f/Old.mp4", "new.mp4")
    assert json.loads(log.read_text(encoding="utf-8"))["from"] == "old.mp4"
    swapped("r-1", "x.mp4", "y.mp4", shot=2)
    assert picks.leaning() == {}, "one reel is one opinion"
    swapped("r-2", "old.mp4", "new.mp4")
    line = "a fire at night"
    assert picks.leaning() == {(line, "old.mp4"): -0.03, (line, "new.mp4"): 0.03}
    for k in range(3, 9):
        swapped(f"r-{k}", "old.mp4", "new.mp4")
    assert picks.leaning()[(line, "old.mp4")] == -picks.LEAN_MAX, "never more than that"


def test_a_picture_put_back_an_old_swap_and_a_shot_nobody_drew_count_nothing(log, monkeypatch):
    for r in ("r-1", "r-2"):
        swapped(r, "a.mp4", "b.mp4")
        swapped(r, "b.mp4", "a.mp4", slot="")
        swapped(r, "c.mp4", "d.mp4", slot="", shot=3)
    assert picks.leaning() == {}
    log.unlink()
    for r in ("r-1", "r-2"):
        swapped(r, "a.mp4", "b.mp4")
    log.write_text("not json\n" + log.read_text(encoding="utf-8"), encoding="utf-8")
    assert picks.leaning()
    assert picks.leaning(datetime.now().astimezone() + timedelta(days=picks.LEAN_DAYS + 1)) == {}
    monkeypatch.setenv("STUDIO_PERF_STEER", "0")
    assert picks.leaning() == {}, "off with Use what worked"


def test_the_storyboards_swap_is_written_down_with_the_line_it_was_drawn_for(log, monkeypatch, tmp_path):
    from test_storyboard import world
    from test_versions import REEL, _cand

    reel = json.loads(json.dumps(REEL))
    reel["shots"][1]["role"] = "auto: a deck in the sun (match 0.21)"
    reel["trace"] = [{"slot": 1, "prompt": "a deck in the sun", "picked": "b.mp4", "p": 0.31}]
    sb, saved = world.__wrapped__(monkeypatch, tmp_path)([_cand("deck.mp4", 0.31)], reel=reel)
    sb.swap("deck-1", 2, 10)
    row = json.loads(log.read_text(encoding="utf-8"))
    assert (row["slug"], row["shot"], row["slot"], row["from"], row["to"], row["p"]) == ("deck-1", 2, "a deck in the sun", "b.mp4", "deck.mp4", 0.31)
    assert [c["kept"] for c in picks.view(saved[0])] == [False], "the reel's own record says a person changed it"


def test_a_clip_two_reels_swapped_out_loses_a_near_tie_but_not_a_clear_win(log, monkeypatch):
    import studio.assemble as A

    def row(name, match):
        return {"id": name, "file": name, "path": f"C:/m/{name}", "kind": "video", "duration": 12.0, "captured": None, "match": match,
                "usedIn": [], "top": [], "season": None, "tod": "day", "aesthetic": None}
    near = {"a fire": [row("old.mp4", 0.30), row("new.mp4", 0.28)]}
    monkeypatch.setattr(A, "items", lambda slot, filters, limit=80: [dict(r) for r in near[slot]])
    monkeypatch.setattr(A, "can_use", lambda p, allow_faces=False: True)
    monkeypatch.setattr(novelty, "ledger", lambda *a, **k: novelty.Ledger([], [], datetime.now().astimezone()))

    def picked():
        _, trace, _ = A._pick_shots({"slots": ["a fire"], "beats": [], "cues": []}, [2.0], False, None, random.Random(1), 0, {}, None)
        return trace[0]
    assert picked()["picked"] == "old.mp4" and picked()["p"] == 1.0
    for r in ("r-1", "r-2"):
        swapped(r, "old.mp4", "new.mp4", slot="a fire")
    assert picked()["picked"] == "new.mp4"
    near["a fire"][0]["match"] = 0.45
    assert picked()["picked"] == "old.mp4"
