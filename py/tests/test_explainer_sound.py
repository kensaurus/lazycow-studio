"""An explainer's sound settings: what a script may say, effects that vary, a voice that fits its scene (studio.explainer_sound)."""
import wave
from pathlib import Path

import pytest

from studio import explainer_sound as xs
from studio import voice

SCENES = [{"kind": "cover", "sec": 3, "ja": "Give every guest a *camera*"}, {"kind": "steps", "sec": 4, "ja": "Scan the code"},
          {"kind": "steps", "sec": 4, "ja": "Take the photos"}, {"kind": "end", "sec": 3, "ja": "Hand them out"}]


def _wav(path: Path, sec: float) -> None:
    with wave.open(str(path), "wb") as w:
        w.setnchannels(1), w.setsampwidth(2), w.setframerate(8000)
        w.writeframes(b"\0\0" * int(8000 * sec))


def test_a_script_that_says_nothing_about_sound_is_fine_and_has_no_voice():
    assert xs.checks({"scenes": SCENES}) == ([], [])
    assert xs.settings({}) == {"music": "auto", "effects": "full", "voice": {"kind": "off", "id": "", "speed": 1.0}, "learn": {"id": "", "speed": 0.85}}
    assert xs.checks({"scenes": SCENES, "voice": {"kind": "own"}}) == ([], [])  # only what a person recorded, line by line (30 Dec 2026)


@pytest.mark.parametrize("bad", [{"effects": "loud"}, {"voice": "robot"}, {"voice": {"kind": "robot"}}, {"voice": {"kind": "own", "learn": {"speed": 3}}}, {"voice": {"kind": "computer", "speed": 3}}, {"voice": {"kind": "computer", "speed": "fast"}}])
def test_a_wrong_setting_is_named(bad):
    errors, _ = xs.checks({"scenes": SCENES, **bad})
    assert len(errors) == 1 and errors[0].startswith(next(iter(bad)))


def test_words_too_long_for_their_scene_are_warned_about_before_anything_is_made():
    long = {"kind": "steps", "sec": 2, "ja": " ".join(["word"] * 30)}
    _, warnings = xs.checks({"scenes": [*SCENES, long], "voice": "computer"})
    assert len(warnings) == 1 and warnings[0].startswith("scene 5")


def test_no_effect_is_heard_twice_running_and_a_script_always_sounds_the_same():
    many = [{"kind": k, "sec": 2} for k in ("cover", "steps", "steps", "steps", "number", "plan", "plan", "myth", "myth", "end")]
    for slug in ("a", "b", "c", "d"):
        names = [x["name"] for x in xs.heard(slug, many)]
        assert all(a != b for a, b in zip(names, names[1:]))
        assert xs.heard(slug, many) == xs.heard(slug, many)
    assert len({tuple(x["name"] for x in xs.heard(s, many)) for s in "abcdefgh"}) > 1


def test_a_line_is_hurried_to_fit_and_left_out_when_it_cannot(monkeypatch, tmp_path):
    asked = []

    def speak(lines, who, speed, folder, *_):
        asked.append(speed)
        folder.mkdir(parents=True, exist_ok=True)
        out = {}
        for i, x in enumerate(lines):
            f = folder / f"{len(asked)}-{i}.wav"
            sec = {"Scan the code": 4.4, "Take the photos": 9.0}.get(x, 1.0) / speed
            _wav(f, sec)
            out[x] = {"file": str(f), "seconds": sec}
        return out, []

    monkeypatch.setattr(voice, "pick", lambda lang, wanted="": {"id": "v", "name": "V", "lang": lang})
    monkeypatch.setattr(voice, "speak", speak)
    said, notes = xs.voice({"scenes": SCENES, "voice": "computer"}, SCENES, tmp_path)
    assert [round(x["at"], 2) for x in said] == [0.25, 3.25, 11.25]
    assert max(asked) == xs.FASTEST and len(notes) == 1 and "Scene 3" in notes[0]


def test_the_voice_is_told_how_a_word_is_said_and_the_captions_keep_the_spelling(monkeypatch, tmp_path):
    told = []

    def speak(lines, who, speed, folder, say=None, *_):
        told.append(say)
        folder.mkdir(parents=True, exist_ok=True)
        _wav(folder / "a.wav", 1.0)
        return {x: {"file": str(folder / "a.wav"), "seconds": 1.0} for x in lines}, []

    monkeypatch.setattr(voice, "pick", lambda lang, wanted="": {"id": "v", "name": "V", "lang": lang})
    monkeypatch.setattr(voice, "speak", speak)
    scene = {"kind": "draw", "sec": 4, "ja": "同じ", "say": "どちらも、0℃。"}
    script = {"scenes": [scene], "voice": {"kind": "computer", "readings": {"0℃": "れい度"}}}
    said, _ = xs.voice(script, [scene], tmp_path)
    assert told == [{"0℃": "れい度"}] and "0℃" in "".join(x["text"] for x in xs.subs(script, [scene], said))
    assert xs.checks({**script, "voice": {"kind": "computer", "readings": ["0℃"]}})[0], "a list is not a way to say a word"


def test_japanese_is_timed_by_its_syllables_and_a_hurried_line_is_named_with_the_length_it_needs():
    # やきいもをつよびでやくとそんをします: 18 syllables at 6.8 a second; the estimate may be two or so off
    assert abs(xs.takes("焼きいもを強火で焼くと、損をします") - 18 / 6.8) < 2.5 / 6.8
    assert xs.takes("33か国で、日本がいちばん短いもの") > 3, "a digit is said as two or three syllables"
    scene = {"kind": "cover", "sec": 2.6, "ja": "焼きいもを強火で焼くと、\n損をします"}
    _, warnings = xs.checks({"scenes": [scene], "voice": "computer"})
    assert len(warnings) == 1 and "scene 1" in warnings[0] and "hurry" in warnings[0]
    need = float(warnings[0].split("; ")[1].split(" s")[0])
    assert xs.checks({"scenes": [{**scene, "sec": need}], "voice": "computer"})[1] == []


def test_no_voice_for_the_language_is_said_and_the_film_still_made(monkeypatch, tmp_path):
    monkeypatch.setattr(voice, "pick", lambda lang, wanted="": None)
    said, notes = xs.voice({"scenes": SCENES, "voice": "computer"}, SCENES, tmp_path)
    assert said == [] and "no English voice" in notes[0]


def test_a_short_spoken_piece_is_shown_long_enough_to_be_seen():
    scene = {"kind": "cover", "sec": 6, "ja": "湯気", "say": "あれ。湯気が、まっすぐ上がっています。"}
    got = xs.subs({"scenes": [scene]}, [scene], [{"file": "x/say-1.wav", "at": 0.25, "sec": 3.0}])
    assert got[0]["text"] == "あれ。" and got[0]["to"] - got[0]["at"] >= xs.GLIMPSE - 0.001
    assert all(a["to"] <= b["at"] for a, b in zip(got, got[1:])) and got[-1]["to"] <= 6
