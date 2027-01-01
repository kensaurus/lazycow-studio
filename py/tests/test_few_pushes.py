"""1 Jan 2027 (BL-073): a new reel pushes in on one still picture in three at most, and its lines come in on a sound of
the track near their cut. A reel made before keeps a push on every shot."""
import json
import subprocess
from pathlib import Path

import pytest

from studio import reels, sound
from studio.assemble import words_on_sounds
from studio.config import ffmpeg_bin
from tests.test_arcs import _row, own_themes  # noqa: F401 - the shared fixture


def _shot(stir=20.0, photo=False, moving=False, own=None):
    return {"stir": stir, "photo": photo, "moving": moving, "own": own}


def test_one_shot_in_three_at_most_is_pushed_and_it_is_the_stillest():
    got = reels.few_pushes([_shot(0.5), _shot(0.2), _shot(0.4), _shot(0.3), _shot(20), _shot(0.9), _shot(1.0), _shot(20), _shot(20)])
    assert [i for i, p in enumerate(got) if p] == [1, 5], "the stillest first, never two in three shots in a row"
    assert got[1] == 0.04 and got[0] is None
    every = reels.few_pushes([_shot(0.1)] * 10)
    assert sum(1 for p in every if p) == 3 and all(sum(1 for p in every[k:k + 3] if p) <= 1 for k in range(8))


def test_a_picture_that_moves_by_itself_is_never_pushed():
    assert reels.few_pushes([_shot(9.0)] * 6) == [None] * 6


def test_a_photo_is_the_stillest_picture_and_gets_the_photo_push():
    assert reels.few_pushes([_shot(9), _shot(1.0), _shot(0.0, photo=True), _shot(9)]) == [None, None, 0.09, None]


def test_a_punch_a_360_move_and_a_travelling_photo_are_the_moving_camera():
    got = reels.few_pushes([_shot(0.1), _shot(own=0.14), _shot(0.1), _shot(0.1), _shot(0.1), _shot(moving=True)])
    assert got == [None, 0.14, None, None, None, 0.0], "its own push stands, and no still picture beside it is pushed as well"
    assert reels.few_pushes([_shot(own=0.0), _shot(own=0.0)]) == [0.0, 0.0], "a camera that must stand still does"


def _clip(path: Path, graph: str):
    subprocess.run([str(ffmpeg_bin()), "-y", "-f", "lavfi", "-i", graph, "-c:v", "libx264", "-pix_fmt", "yuv420p", str(path)],
                   check=True, capture_output=True, stdin=subprocess.DEVNULL, timeout=60)


def test_stillness_is_read_from_the_picture(tmp_path):
    from studio.pick import stir_of

    _clip(tmp_path / "still.mp4", "color=c=gray:size=180x320:rate=30:duration=1.5")
    _clip(tmp_path / "moves.mp4", "testsrc2=size=180x320:rate=30:duration=1.5,scroll=h=0.02")
    assert stir_of(tmp_path / "still.mp4") <= 0.3 < reels.STILL_MAX
    assert stir_of(tmp_path / "moves.mp4") > reels.STILL_MAX


@pytest.fixture
def cut(tmp_path, monkeypatch):
    """studio.reels._shots on four made-up clips: a still one, three that move; nothing is graded."""
    from studio import pick

    monkeypatch.setattr(reels, "own_dir", lambda root: tmp_path)
    monkeypatch.setattr(reels, "check_reel", lambda reel: [])
    monkeypatch.setattr(reels, "off_site", lambda src: False)
    monkeypatch.setattr(reels, "is_output", lambda src: False)
    monkeypatch.setattr(reels, "is_360", lambda src: False)
    monkeypatch.setattr(reels, "resolve", lambda src: tmp_path / Path(src).name)
    monkeypatch.setattr("studio.formats.verdict", lambda src: None)
    monkeypatch.setattr(reels, "shot_looks", lambda reel, plans: [("", None, {}, {}) for _ in plans])
    monkeypatch.setattr(reels, "render_shot", lambda src, start, sec, out, size, **k: (out.parent.mkdir(parents=True, exist_ok=True), out.write_bytes(b"x")))
    asked = []
    monkeypatch.setattr(pick, "stir_of", lambda clip: (asked.append(clip.name), 0.2 if clip.name.startswith("01") else 30.0)[1])
    reel = {"slug": "push-test", "beats": [], "shots": [{"src": f"{n}.mp4", "sec": 2.0, "start": 0.0} for n in "abcd"]}
    return reel, asked


def test_a_new_reel_is_drawn_with_few_pushes(cut):
    reel, asked = cut
    tall, wide, _ = reels._shots({**reel, "pushes": "few"})
    assert [s["push"] for s in tall] == [0.0, 0.04, 0.0, 0.0] == [s["push"] for s in wide]
    assert [s.get("plain") for s in tall] == ["video", None, "video", "video"]
    reels._shots({**reel, "pushes": "few"})
    assert len(asked) == 4, "measured once for each cut of a shot"


def test_a_reel_made_before_keeps_its_push_on_every_shot(cut):
    reel, asked = cut
    tall, _, _ = reels._shots(reel)
    assert [s["push"] for s in tall] == [0.04] * 4 and not any("plain" in s for s in tall) and not asked


def test_every_reel_make_reels_plans_says_few_and_its_lines_land_on_the_track(own_themes, monkeypatch, tmp_path):  # noqa: F811 - the fixture
    assemble = own_themes
    assemble.save_theme("hills", {"hook": {"ja": "Above the hills.", "en": ""}, "lines": [{"ja": "Morning light.", "en": ""}],
                                  "shots": ["hills from above", "clouds over a ridge", "a forest from the air", "a field at dawn",
                                            "a valley from a drone", "the sky at sunset"], "style": "lower"})
    rows = [_row(i) for i in range(12)]
    monkeypatch.setattr(assemble, "items", lambda query, filters=None, limit=400: [r for r in rows if not (filters or {}).get("kind") or r["kind"] == filters["kind"]][:limit])
    monkeypatch.setattr(assemble, "save", lambda p: None)
    track = {"id": "t", "kind": "music", "license": "CC0", "duration": 60.0, "file": str(tmp_path / "t.mp3")}
    monkeypatch.setattr(sound, "library", lambda: [track])
    monkeypatch.setattr(sound, "track_beats", lambda path: [])
    seen = []
    monkeypatch.setattr(assemble, "words_on_sounds", lambda beats, shots, track: (seen.append((len(shots), track["id"])), beats)[1])
    make = lambda slug, **k: assemble.assemble(assemble.THEMES["hills"], slug, seed=4, words="theme", with_layers=False, **k)  # noqa: E731
    p = make("hills-0101")
    assert p["pushes"] == "few" and p["ambience"] is True and seen == [(len(p["shots"]), "t")]
    make("hills-0101b", sound="ambient"), make("hills-0101c", sound="under")
    assert len(seen) == 1, "no track, or one far under the clips: no note to land on"


# --- words on sounds ---------------------------------------------------------------------------------------------------

SHOTS = [{"sec": 2.0}, {"sec": 2.0}, {"sec": 2.5}, {"sec": 3.0}]
BEATS = [{"kind": "hook", "ja": "One", "en": "", "startSec": 0.0, "endSec": 1.8},
         {"kind": "line", "ja": "Two", "en": "", "startSec": 2.1, "endSec": 3.8},
         {"kind": "line", "ja": "Three", "en": "", "startSec": 4.1, "endSec": 6.4},
         {"kind": "end", "ja": "Name", "en": "", "startSec": 6.6, "endSec": 9.5}]


def _starts(monkeypatch, onsets, beats=BEATS, lead=0.0):
    monkeypatch.setattr(sound, "track_onsets", lambda path: onsets)
    monkeypatch.setattr(sound, "lead_in", lambda track: lead)
    return [b["startSec"] for b in words_on_sounds(beats, SHOTS, {"file": "t.mp3"})]


def test_a_line_comes_in_on_the_sound_nearest_its_cut(monkeypatch):
    assert _starts(monkeypatch, [0.12, 2.26, 2.9, 4.04, 6.7]) == [0.0, 2.26, 4.04, 6.6], "the headline and the end card stay"
    assert _starts(monkeypatch, [2.66, 4.44], lead=0.4) == [0.0, 2.26, 4.04, 6.6], "the silence before the track starts is not played"


def test_a_line_stays_on_its_cut_when_no_sound_is_near_or_it_would_come_too_early(monkeypatch):
    assert _starts(monkeypatch, [1.95, 2.4, 3.9, 4.35]) == [0.0, 2.1, 4.1, 6.6]


def test_a_line_is_never_moved_so_late_that_it_cannot_be_read(monkeypatch):
    long = [dict(b) for b in BEATS]
    long[1]["ja"] = "Thirty-four letters take a second and a half."  # 37 letters at 20 a second: 1.85 s, and it has 1.7
    assert _starts(monkeypatch, [2.05, 2.25], long)[1] == 2.05, "earlier is fine"
    assert _starts(monkeypatch, [2.25], long)[1] == 2.1


def test_a_line_that_is_not_on_a_cut_is_left_alone(monkeypatch):
    spread = [BEATS[0], {**BEATS[1], "startSec": 3.0}, *BEATS[2:]]
    assert _starts(monkeypatch, [3.05], spread)[1] == 3.0


def test_the_onsets_of_a_track_are_found_and_kept(tmp_path):
    track = tmp_path / "t.wav"
    subprocess.run([str(ffmpeg_bin()), "-y", "-f", "lavfi", "-i", "aevalsrc='0.7*sin(2*PI*440*t)*exp(-9*mod(t,1))*gte(t,1)':d=5:s=44100", str(track)],
                   check=True, capture_output=True, stdin=subprocess.DEVNULL, timeout=60)
    side = tmp_path / "t.wav.json"
    side.write_text(json.dumps({"title": "t", "license": "CC0"}), encoding="utf-8")
    got = sound.track_onsets(str(track))
    assert all(any(abs(o - t) < 0.08 for o in got) for t in (1.0, 2.0, 3.0, 4.0)), got
    assert json.loads(side.read_text(encoding="utf-8"))["onsets"] == got
    side.write_text(json.dumps({"onsets": [1.5]}), encoding="utf-8")
    assert sound.track_onsets(str(track)) == [1.5]


def test_the_cuts_own_sound_stays_on_the_cut_when_the_words_wait_for_a_note():
    from studio.sound import sfx_plan

    reel = lambda **b: {"slug": "x", "beats": [{"kind": "hook", "ja": "a", "startSec": 0, "endSec": 2}, {"kind": "line", "ja": "b", "startSec": 3.3, "endSec": 5, **b}]}  # noqa: E731
    at = lambda r: next(x["at"] for x in sfx_plan(r) if x["name"].startswith("whoosh"))  # noqa: E731
    assert at(reel(cutSec=3.0)) == 2.58, "0.42 s before the cut at 3.0, where its loudest moment falls"
    assert at(reel()) == 2.78 and at(reel(cutSec=1.0)) == 2.78, "no cut kept, or the line was moved by hand since"
