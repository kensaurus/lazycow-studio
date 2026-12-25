"""Word-by-word captions get the voice's own timing (reels.spoken_spans), and saving a reel from the editor keeps what
the AI tools added: the voice, the AI notes and each shot's AI clip (projects.keep_ai)."""
import pytest

import studio.projects as projects
from studio.reels import spoken_spans

BEATS = [
    {"kind": "hook", "ja": "朝は\n霧の中", "startSec": 0.0, "endSec": 2.5},
    {"kind": "line", "ja": "標高1444m", "startSec": 3.0, "endSec": 5.0},
    {"kind": "end", "ja": "カフェ雲", "startSec": 6.0, "endSec": 8.0},
]
VOICE = {"lines": [{"text": "朝は霧の中", "at": 0.15, "seconds": 1.8, "tempo": 1.2, "file": "a.mp3"},
                   {"text": "標高1444m", "at": 3.15, "seconds": 1.5, "tempo": 1.0, "file": "b.mp3"}]}


def test_spans_follow_the_voice_clips():
    out = spoken_spans(BEATS, VOICE)
    assert out[0]["spoken"] == {"from": 0.15, "to": 1.65}  # 1.8 s at 1.2x
    assert out[1]["spoken"] == {"from": 3.15, "to": 4.65}
    assert "spoken" not in out[2]
    assert "spoken" not in BEATS[0], "the beats passed in are not changed"


def test_no_voice_or_switched_off_leaves_the_words_still():
    assert spoken_spans(BEATS, None) == BEATS
    assert all("spoken" not in b for b in spoken_spans(BEATS, VOICE, on=False))
    assert all("spoken" not in b for b in spoken_spans(BEATS, {"lines": [{"text": "別の言葉", "at": 0, "seconds": 1}]}))


def test_saving_from_the_editor_keeps_the_ai_work(tmp_path, monkeypatch):
    monkeypatch.setattr(projects, "DIR", tmp_path)
    old = {"slug": "fire-1111", "voice": VOICE, "ai": [{"tool": "voice", "label_required": True}],
           "shots": [{"src": "a.mp4", "sec": 2, "ai_clip": {"tool": "slowmo", "file": "a_slow.mp4"}}, {"src": "b.mp4", "sec": 2}]}
    projects.save(old)
    edited = {"slug": "fire-1111", "shots": [{"src": "b.mp4", "sec": 3}, {"src": "a.mp4", "sec": 2}, {"src": "c.mp4", "sec": 1}]}
    got = projects.keep_ai(edited)
    assert got["voice"] == VOICE and got["ai"][0]["label_required"] is True
    assert got["shots"][1]["ai_clip"]["file"] == "a_slow.mp4", "the clip follows its source when shots move"
    assert "ai_clip" not in got["shots"][0] and "ai_clip" not in got["shots"][2]
    assert projects.keep_ai({"slug": "new-reel", "shots": []}) == {"slug": "new-reel", "shots": []}


def test_saving_from_the_editor_takes_nothing_out_of_a_reel(tmp_path, monkeypatch):
    """25 Dec 2026: the cut, the colours and every photo's movement were lost by one save."""
    monkeypatch.setattr(projects, "DIR", tmp_path)
    glide = {"name": "left", "focus": [0.4, 0.5], "from": 1.0, "to": 1.2}
    old = {"slug": "ev-1", "happening": True, "palette": {"ink": "#fff"}, "variant": "one-take", "bpm": 90, "look": "ember",
           "shots": [{"src": "a.jpg", "sec": 1.5, "glide": glide, "label": "朝"}, {"src": "v.mp4", "sec": 2, "start": 1.0, "speed": 2},
                     {"src": "v.mp4", "sec": 2, "start": 9.0, "label": "夜"}]}
    projects.save(old)
    got = projects.keep_ai({"slug": "ev-1", "shots": [{"src": "v.mp4", "sec": 2, "start": 9.0}, {"src": "a.jpg", "sec": 2.5}, {"src": "v.mp4", "sec": 1, "start": 1.0}, {"src": "new.jpg", "sec": 1.5}]})
    assert (got["happening"], got["palette"], got["variant"]) == (True, {"ink": "#fff"}, "one-take")
    assert "bpm" not in got and "look" not in got, "what the editor shows and leaves out was taken out by a person"
    night, photo, day, new = got["shots"]
    assert night["label"] == "夜" and "speed" not in night and day["speed"] == 2 and "label" not in day, "each part of one long video keeps its own"
    assert photo["glide"] == glide and photo["sec"] == 2.5
    assert new["glide"]["name"] == "in", "a photo put into a reel about an event travels too"


@pytest.mark.parametrize("now, quiet", [
    ([(0.5, 1.5), (2.0, 1.5), (8.0, 2)], [True, True, False]),   # the first shot split in two: somebody talks in both halves
    ([(8.4, 1.6)], [False]),                                     # one of the two deleted, the other trimmed at its start
    ([(8.4, 1.6), (0.5, 3)], [False, True]),                     # moved ahead and trimmed
    ([(20.0, 1.0), (0.5, 3)], [False, True]),                    # other seconds: like the nearest shot
])
def test_two_shots_of_one_video_never_swap_what_they_have(tmp_path, monkeypatch, now, quiet):
    """"quiet" says that somebody talks there: lost, their words would be heard in the reel."""
    monkeypatch.setattr(projects, "DIR", tmp_path)
    projects.save({"slug": "ev-2", "shots": [{"src": "v.mp4", "sec": 3, "start": 0.5, "quiet": True}, {"src": "v.mp4", "sec": 2, "start": 8.0, "label": "夜"}]})
    got = projects.keep_ai({"slug": "ev-2", "shots": [{"src": "v.mp4", "sec": sec, "start": at} for at, sec in now]})
    assert [bool(s.get("quiet")) for s in got["shots"]] == quiet
    assert ["label" in s for s in got["shots"]] == [not q for q in quiet]


def test_saving_from_the_editor_keeps_why_the_reel_was_made(tmp_path, monkeypatch):
    monkeypatch.setattr(projects, "DIR", tmp_path)
    made = {"by": "auto", "at": "2026-11-24T09:00:00+09:00", "steer": {"mode": "learned", "why": "Learned: the Punch look did about 1.7× a typical post (8 posts)."}}
    projects.save({"slug": "fire-1124", "made": made, "shots": []})
    assert projects.keep_ai({"slug": "fire-1124", "shots": []})["made"] == made
