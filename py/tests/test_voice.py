"""The read-aloud voice (studio.voice): the computer's own voices listed, the person's own recordings kept, and a plain
sentence when there is neither."""
from __future__ import annotations

import json
import subprocess
from pathlib import Path
from types import SimpleNamespace

import pytest

from studio import product, voice
from studio.config import ffmpeg_bin

PLAN = {"film": {"lang": "en", "shots": [{"say": "Every guest gets a camera"}, {"say": ""}, {"say": "No app to install"}, {"say": "Every guest gets a camera"}]}}


@pytest.fixture
def listed(monkeypatch, tmp_path):
    """voice._installed asked afresh, on the computer a test says it is."""
    voice._installed.cache_clear()
    monkeypatch.setattr(voice, "KEPT", tmp_path / "voices.json")
    yield lambda platform, run: (monkeypatch.setattr(voice.sys, "platform", platform), monkeypatch.setattr(voice.subprocess, "run", run))
    voice._installed.cache_clear()


def _kit(**v) -> dict:
    return {"name": "demo", "app": {"name": "Demo"}, "film": {"sound": {"voice": v}}}


def test_windows_voices_are_listed_the_clearest_first(listed):
    have = [{"id": "a", "name": "David", "lang": "en-US", "gender": "Male"}, {"id": "b", "name": "Zira", "lang": "en-US", "gender": "Female"}, {"id": "c", "name": "Haruka", "lang": "ja-JP", "gender": "Female"}]
    listed("win32", lambda cmd, **k: Path(cmd[-1]).write_text(json.dumps(have), encoding="utf-8"))
    assert [v["name"] for v in voice.voices("en")] == ["Zira", "David"] and [v["name"] for v in voice.voices("ja")] == ["Haruka"]
    assert voice.pick("en", "a")["name"] == "David" and voice.pick("en", "c")["name"] == "Zira", "a voice of another language is not used"


def test_the_computer_is_not_asked_for_its_voices_every_time(listed):
    asked = []
    have = [{"id": "b", "name": "Zira", "lang": "en-US", "gender": "Female"}]
    listed("win32", lambda cmd, **k: (asked.append(1), Path(cmd[-1]).write_text(json.dumps(have), encoding="utf-8")))
    for _ in range(3):
        voice._installed.cache_clear()  # another process
        assert [v["name"] for v in voice.voices("en")] == ["Zira"]
    assert len(asked) == 1
    voice.os.utime(voice.KEPT, (1, 1))
    voice._installed.cache_clear()
    assert voice.voices("en") and len(asked) == 2
    have.append({"id": "c", "name": "Haruka", "lang": "ja-JP", "gender": "Female"})  # added in the computer's settings just now
    voice._installed.cache_clear()
    assert voice.pick("ja")["name"] == "Haruka" and len(asked) == 3


def test_a_macs_voices_are_read_from_its_list(listed):
    said = "Albert              en_US    # Hello! My name is Albert.\nSamantha            en_US    # Hello!\nKyoko               ja_JP    # こんにちは！\nEddy (German (Germany)) de_DE    # Hallo!\n"
    listed("darwin", lambda cmd, **k: SimpleNamespace(stdout=said))
    assert [(v["name"], v["lang"]) for v in voice.voices("en")] == [("Samantha", "en-US"), ("Albert", "en-US")]
    assert [v["name"] for v in voice.voices("ja")] == ["Kyoko"]


def test_a_computer_whose_voices_cannot_be_read_has_none(listed):
    def broken(cmd, **k):
        raise OSError("no such program")
    listed("win32", broken)
    assert voice.voices() == [] and voice.pick("en") is None


def test_without_a_voice_the_film_says_so_plainly(monkeypatch, tmp_path):
    monkeypatch.setattr(voice, "_installed", lambda: ())
    monkeypatch.setattr(product, "HOME", tmp_path)
    got, notes = product._say(_kit(kind="computer"), PLAN)
    assert got == {} and len(notes) == 1 and "This computer has no English voice" in notes[0] and "Record your own lines" in notes[0]
    assert "no Japanese voice" in product._say(_kit(kind="computer"), {"film": {**PLAN["film"], "lang": "ja"}})[1][0]
    assert product._say(_kit(kind="off"), PLAN) == ({}, [])
    got, notes = product._say(_kit(kind="own"), PLAN)
    assert got == {} and "No recording yet for: Every guest gets a camera; No app to install" in notes[0]


def _wav(dest: Path, source: str) -> Path:
    subprocess.run([str(ffmpeg_bin()), "-y", "-v", "error", "-f", "lavfi", "-i", source, "-t", "2", str(dest)], check=True, timeout=60)
    return dest


def test_a_recording_is_kept_without_the_silence_round_it(tmp_path):
    src = _wav(tmp_path / "in.wav", "aevalsrc=if(between(t\\,0.6\\,1.4)\\,0.3*sin(2*PI*220*t)\\,0):s=48000")
    got = voice.keep(tmp_path / "voice", "No  app to\ninstall", src)
    assert 0.6 < got["seconds"] < 1.1
    assert voice.own(tmp_path / "voice", ["No app to install", "Another line"]) == {"No app to install": got}, "the line's spaces do not matter"


def test_a_silent_recording_is_refused(tmp_path):
    with pytest.raises(ValueError, match="no sound in it"):
        voice.keep(tmp_path / "voice", "Hello", _wav(tmp_path / "in.wav", "anullsrc=r=48000:cl=mono"))
    assert not list((tmp_path / "voice").glob("own-*"))


def test_a_voice_file_that_is_really_a_playlist_is_refused(tmp_path):
    """A playlist names other files. One called voice.wav must not make the studio read them (as media.FOOTAGE_FORMATS for videos)."""
    import wave

    from studio import voice

    good = tmp_path / "good.wav"
    with wave.open(str(good), "wb") as w:
        w.setparams((1, 2, 48000, 0, "NONE", ""))
        w.writeframes(b"".join(int(9000 * ((i // 60) % 2 * 2 - 1)).to_bytes(2, "little", signed=True) for i in range(48000)))
    assert voice._clean(good, tmp_path / "out.wav")
    trick = tmp_path / "voice.wav"
    trick.write_text(f"ffconcat version 1.0\nfile '{good.name}'\n", encoding="utf-8")
    assert not voice._clean(trick, tmp_path / "stolen.wav") and not (tmp_path / "stolen.wav").exists()
