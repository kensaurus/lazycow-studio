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
    assert xs.settings({}) == {"music": "auto", "effects": "full", "voice": {"kind": "off", "id": "", "speed": 1.0}}


@pytest.mark.parametrize("bad", [{"effects": "loud"}, {"voice": "robot"}, {"voice": {"kind": "own"}}, {"voice": {"kind": "computer", "speed": 3}}, {"voice": {"kind": "computer", "speed": "fast"}}])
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


def test_no_voice_for_the_language_is_said_and_the_film_still_made(monkeypatch, tmp_path):
    monkeypatch.setattr(voice, "pick", lambda lang, wanted="": None)
    said, notes = xs.voice({"scenes": SCENES, "voice": "computer"}, SCENES, tmp_path)
    assert said == [] and "no English voice" in notes[0]
