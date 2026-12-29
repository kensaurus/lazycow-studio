"""The first second of a video: words on frame one, and movement (studio.opening). Real ffmpeg on small made clips."""
import json
import os
import subprocess

import pytest

import studio.opening as opening
from studio.config import ffmpeg_bin

STILL_SRC = "color=c=gray:s=540x960:r=30:d=2"
MOVING_SRC = "testsrc2=s=540x960:r=30:d=2"


def _clip(path, source):
    subprocess.run([str(ffmpeg_bin()), "-y", "-v", "error", "-f", "lavfi", "-i", source, "-pix_fmt", "yuv420p", str(path)], check=True, timeout=60)
    return path


@pytest.fixture
def render(tmp_path, monkeypatch):
    monkeypatch.setattr(opening, "DATA", tmp_path)

    def make(slug, source, beats):
        folder = tmp_path / "renders" / f"story-{slug}"
        folder.mkdir(parents=True, exist_ok=True)
        _clip(folder / f"{slug}_9x16.mp4", source)
        (folder / "manifest.json").write_text(json.dumps({"beats": beats}), encoding="utf-8")
        return folder
    return make


HOOK = [{"kind": "hook", "ja": "雲の上で", "startSec": 0, "endSec": 2}]


def test_a_video_that_moves_with_its_words_there_is_ok(render):
    render("a", MOVING_SRC, HOOK)
    out = opening.check("a")
    assert out["verdict"] == "ok" and [p["id"] for p in out["parts"]] == ["words", "moves"]
    assert out["parts"][1]["value"] >= opening.STILL


def test_a_still_first_second_and_late_words_are_advice_never_a_fault(render):
    render("b", STILL_SRC, [{"kind": "hook", "ja": "雲の上で", "startSec": 0.4, "endSec": 2}])
    out = opening.check("b")
    assert out["verdict"] == "look" and [p["verdict"] for p in out["parts"]] == ["look", "look"]
    assert "0.4 s" in out["parts"][0]["says"] and out["parts"][1]["value"] < 0.1


def test_the_sign_off_card_is_not_the_opening_and_a_film_without_words_is_not_judged_on_them(render):
    render("c", MOVING_SRC, [{"kind": "end", "ja": "Cafe Kumo", "startSec": 0, "endSec": 2}])
    assert [p["id"] for p in opening.check("c")["parts"]] == ["moves"]


def test_the_measure_is_kept_until_the_video_changes(render, monkeypatch):
    folder = render("d", STILL_SRC, HOOK)
    first = opening.check("d")
    monkeypatch.setattr(opening, "movement", lambda *a, **k: pytest.fail("measured again"))
    assert opening.check("d") == first
    monkeypatch.setattr(opening, "movement", lambda *a, **k: 9.0)
    os.utime(folder / "d_9x16.mp4", (1, 1))
    assert opening.check("d")["parts"][1]["value"] == 9.0


def test_nothing_rendered_says_nothing(render):
    assert opening.check("nope") == {"slug": "nope", "verdict": "ok", "parts": []}


def test_the_first_clip_that_moves_is_taken_and_a_broken_one_is_passed_over(tmp_path):
    clips = [{"path": str(tmp_path / "gone.mp4")}, {"path": str(_clip(tmp_path / "still.mp4", STILL_SRC))}, {"path": str(_clip(tmp_path / "wide.mp4", "testsrc2=s=960x540:r=30:d=4"))}]
    found = opening.liveliest(clips, 1.5)
    assert found["clip"] is clips[2] and found["moves"] >= opening.LIVELY
    assert opening.liveliest(clips[:2], 1.5) is None


def test_another_opening_that_moves_starts_where_it_moves(monkeypatch):
    import studio.assemble as assemble
    import studio.projects as projects

    first = {"slug": "cafe-1", "theme": "made-up", "shots": [{"src": "/a.mp4", "sec": 2.0}, {"src": "/b.mp4", "sec": 2.0}]}
    pool = [{"file": "still.mp4", "path": "/still.mp4", "top": [], "duration": 9}, {"file": "run.mp4", "path": "/run.mp4", "top": [], "duration": 9}]
    saved = []
    monkeypatch.setattr(projects, "load", lambda slug: first if slug == "cafe-1" else None)
    monkeypatch.setattr(assemble, "load_themes", lambda: {"made-up": {"slots": ["a cafe"]}})
    monkeypatch.setattr(assemble, "items", lambda *a, **k: pool)
    monkeypatch.setattr(assemble, "_src", lambda p: p)
    monkeypatch.setattr(assemble, "save", saved.append)
    monkeypatch.setattr(opening, "liveliest", lambda clips, sec, most=8: {"clip": clips[1], "start": 3.5, "moves": 8.0})
    assert assemble.alternate_opening("cafe-1", moving=True) == {"slug": "cafe-1-b", "opening": "run.mp4"}
    assert saved[0]["shots"][0] == {"src": "/run.mp4", "sec": 2.0, "role": "alternate opening", "start": 3.5}
    assert assemble.alternate_opening("cafe-1")["opening"] == "still.mp4" and "start" not in saved[1]["shots"][0]
    monkeypatch.setattr(opening, "liveliest", lambda *a, **k: None)
    with pytest.raises(RuntimeError, match="none of the clips"):
        assemble.alternate_opening("cafe-1", moving=True)
    assert len(saved) == 2
