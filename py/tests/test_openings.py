"""Three openings of one reel (studio.openings): they differ only in the opening, pass the opening check, belong to the
reel while the rest of it stays, and only a person's choice changes it. Real ffmpeg on small made clips for the join."""
import json
import subprocess
import zipfile

import pytest

from studio import openings, projects, versions
from studio.config import ffmpeg_bin

REEL = {"slug": "deck-1", "title_ja": "朝の光", "theme": "deck", "posts": {"ja": "朝の光。静か。", "x": "朝の光"},
        "shots": [{"src": "a.mp4", "sec": 2.0}, {"src": "b.mp4", "sec": 3.0}, {"src": "c.mp4", "sec": 5.0}],
        "beats": [{"kind": "hook", "ja": "朝の光", "en": "Morning light", "startSec": 0, "endSec": 2.2}, {"kind": "line", "ja": "静か。", "en": "Quiet.", "startSec": 2.5, "endSec": 8},
                  {"kind": "end", "ja": "Farm", "en": "", "startSec": 8.5, "endSec": 10}]}


def other(**hook):
    r = json.loads(json.dumps(REEL))
    r["beats"][0].update(hook)
    return r


@pytest.fixture
def kept(tmp_path, monkeypatch):
    """The reel with a set of three beside it, as make() leaves it."""
    monkeypatch.setattr(versions, "VERS", tmp_path / "versions")
    monkeypatch.setattr(projects, "DIR", tmp_path / "projects")
    monkeypatch.setattr(openings, "cannot", lambda slug: None)
    monkeypatch.setattr("studio.ai.locked", lambda slug: False)
    projects.save(REEL)
    shot = {**json.loads(json.dumps(REEL)), "shots": [{"src": "z.mp4", "sec": 2.0, "start": 1.5}, *REEL["shots"][1:]]}
    items = []
    for n, (plan, changes) in enumerate(((REEL, []), (shot, ["shot"]), ({**other(ja="夜の光", en="Night light"), "title_ja": "夜の光", "posts": {"ja": "夜の光。静か。"}}, ["words"])), 1):
        d = tmp_path / "versions" / "deck-1" / f"v{n}"
        d.mkdir(parents=True)
        (d / "deck-1_9x16.mp4").write_bytes(b"video %d" % n)
        (d / "reel.json").write_text(json.dumps(plan), encoding="utf-8")
        versions._write_meta("deck-1", n, {"n": n, "status": "opening", "changes": []})
        items.append({"n": n, "letter": "ABC"[n - 1], "ja": plan["beats"][0]["ja"], "en": "", "clip": plan["shots"][0]["src"], "changes": changes, "parts": [], "moves": 5.0, "seconds": 1.0, "opens": openings._opens(plan)})
    (tmp_path / "versions" / "deck-1" / "openings.json").write_text(json.dumps({"at": "x", "base": openings.base(REEL), "items": items, "seconds": 3.0}), encoding="utf-8")
    return tmp_path


def test_the_mark_of_the_rest_ignores_the_opening_and_sees_everything_else():
    assert openings.base(other(ja="夜", en="Night")) == openings.base(REEL)
    assert openings.base({**REEL, "shots": [{"src": "z.mp4", "sec": 2.0, "start": 4}, *REEL["shots"][1:]]}) == openings.base(REEL)
    assert openings.base({**REEL, "shots": [*REEL["shots"][:2], {"src": "z.mp4", "sec": 5.0}]}) != openings.base(REEL)
    assert openings.base({**REEL, "grade": "warm"}) != openings.base(REEL)


def test_a_pick_puts_only_the_opening_into_the_reel_and_can_go_back(kept):
    assert [i["current"] for i in openings.listing("deck-1")["items"]] == [True, False, False]
    assert openings.pick("deck-1", 1).get("same")
    assert openings.pick("deck-1", 2).get("render")
    now = projects.load("deck-1")
    assert now["shots"][0]["src"] == "z.mp4" and now["shots"][1:] == REEL["shots"][1:] and now["beats"] == REEL["beats"]
    openings.pick("deck-1", 3)
    now = projects.load("deck-1")
    assert now["shots"] == REEL["shots"] and now["beats"][0]["ja"] == "夜の光" and now["title_ja"] == "夜の光"
    openings.pick("deck-1", 1)
    assert projects.load("deck-1") == REEL and not openings.listing("deck-1")["stale"]


def test_an_approved_reel_goes_the_way_of_its_versions(kept, monkeypatch):
    monkeypatch.setattr("studio.ai.locked", lambda slug: True)
    assert openings.pick("deck-1", 2).get("use") and projects.load("deck-1") == REEL, "nothing changes here"


def test_a_reel_that_changed_since_is_not_overwritten(kept):
    projects.save({**REEL, "shots": [*REEL["shots"][:2], {"src": "new.mp4", "sec": 5.0}]})
    assert openings.listing("deck-1")["stale"]
    with pytest.raises(ValueError, match="changed"):
        openings.pick("deck-1", 2)


def test_the_zip_holds_the_three_and_says_what_youtube_offers_with_its_date(kept):
    with zipfile.ZipFile(openings.bundle("deck-1")) as z:
        assert sorted(z.namelist()) == ["deck-1-A.mp4", "deck-1-B.mp4", "deck-1-C.mp4", "what-differs.txt"]
        note = z.read("what-differs.txt").decode()
    assert "coming soon" in note and openings.YOUTUBE["read"] in note


def test_the_versions_page_does_not_offer_them_as_better_cuts(kept):
    assert versions.todo()["ready"] == []


def test_what_cannot_change_alone_is_left():
    assert openings._may(REEL) == (True, True)
    assert openings._may({**REEL, "recipe": "report"}) == (False, True)
    assert openings._may({**REEL, "voice": {"id": "v"}}) == (True, False)
    assert openings._may({**REEL, "recipe": "quiz"}) == (False, False)


def test_another_headline_goes_into_the_words_of_the_posts_too(monkeypatch):
    import random

    import studio.assemble as assemble
    import studio.wording as wording

    monkeypatch.setattr(assemble, "load_themes", lambda: {"deck": {}})
    monkeypatch.setitem(assemble.THEMES, "deck", {})
    monkeypatch.setattr(wording, "shot_facts", lambda shots: [None] * len(shots))
    match = {"Fire": [0.17, 0.2, 0.27], "Night light": [0.25, 0.2, 0.27]}
    monkeypatch.setattr("studio.asking.shot_match", lambda reel, en: match[en])
    said = iter([("朝の光", "x"), ("火のそば", "Fire"), ("夜の光", "Night light")])  # the reel's own, one its first shot does not show, one it does
    monkeypatch.setattr(wording, "draw", lambda *a, **k: {"hook": next(said), "hookFits": True})
    new = openings._other_words(REEL, {wording._key("朝の光")}, random.Random(1))
    assert new["beats"][0]["ja"] == "夜の光" and new["posts"] == {"ja": "夜の光。静か。", "x": "夜の光"} and new["title_ja"] == "夜の光"
    assert new["shots"] == REEL["shots"] and new["beats"][1:] == REEL["beats"][1:] and REEL["beats"][0]["ja"] == "朝の光"


def test_only_the_opening_is_drawn_again_and_the_join_is_exact(tmp_path):
    ff = str(ffmpeg_bin())

    def clip(name, color, frames):
        subprocess.run([ff, "-y", "-v", "error", "-f", "lavfi", "-i", f"color=c={color}:s=108x192:r=30", "-f", "lavfi", "-i", "sine=frequency=440:sample_rate=48000", "-frames:v", str(frames),
                        "-t", f"{frames / 30:.4f}", "-pix_fmt", "yuv420p", "-c:a", "aac", str(tmp_path / name)], check=True, timeout=60)
        return tmp_path / name
    x, y, total = 72, 282, 300
    out = tmp_path / "out.mp4"
    openings._join(clip("head.mp4", "red", x), clip("whole.mp4", "blue", total), clip("tail.mp4", "green", total - y), x, y, out)
    raw = subprocess.run([ff, "-v", "error", "-i", str(out), "-vf", "scale=1:1,format=rgb24", "-f", "rawvideo", "-"], capture_output=True, timeout=60).stdout
    at = [max(range(3), key=lambda c: raw[i * 3 + c]) for i in range(len(raw) // 3)]
    assert len(at) == total and at == [0] * x + [2] * (y - x) + [1] * (total - y)


def test_the_frames_drawn_again_reach_past_the_first_shot_and_the_headline():
    props = {"shots9x16": [{"durationSec": 2.0}], "beats": [{"kind": "hook", "endSec": 3.0}, {"kind": "line", "endSec": 8}]}
    assert openings.head_frames(props) == 90 + openings.MARGIN
