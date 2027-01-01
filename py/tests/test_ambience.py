"""1 Jan 2027 (BL-010): one quiet bed of the clips' own sound under a new reel, so a cut falls less far from a place's sound
into silence. The loudness target and the peak limit of a mix stay as they are."""
import subprocess
from pathlib import Path

import numpy as np
import pytest

from studio import reels, sound
from studio.config import SPEC, ffmpeg_bin

RATE = 16000


def _hiss(sec, level=0.02, seed=1):
    return np.random.default_rng(seed).normal(0, level, round(sec * RATE)).astype(np.float32)


def _talk(sec, level=0.2):
    """Syllables: four bursts a second with quiet between them."""
    x = _hiss(sec, level, 2)
    t = np.arange(len(x)) / RATE
    return x * (np.sin(2 * np.pi * 2 * t) ** 8).astype(np.float32) + _hiss(sec, 0.002, 3)


def test_the_even_part_of_a_sound_is_found_and_talk_is_not():
    got = sound.steady_stretch(np.concatenate([_talk(4), _hiss(5), _talk(4)]), RATE)
    assert got and 3.8 <= got["at"] and got["at"] + got["sec"] <= 9.2 and got["sec"] >= 4, got
    assert sound.steady_stretch(_talk(9), RATE) is None, "somebody talks all through"


def test_silence_wind_and_a_short_moment_are_not_worth_hearing():
    assert sound.steady_stretch(_hiss(8, 0.0002), RATE) is None
    assert sound.steady_stretch(_hiss(3.5), RATE) is None
    rumble = np.cumsum(_hiss(8, 0.01))  # nearly all of it under 150 Hz
    rumble -= np.convolve(rumble, np.ones(1600) / 1600, "same")
    assert sound.steady_stretch((rumble / np.abs(rumble).max() * 0.5).astype(np.float32), RATE) is None


def _ff(*args):
    subprocess.run([str(ffmpeg_bin()), "-y", "-v", "error", *args], check=True, stdin=subprocess.DEVNULL, capture_output=True, timeout=90)


@pytest.fixture
def cut(tmp_path):
    """A 6 s picture whose sound is 2 s of a stream, 2 s of nothing, 2 s of the stream; and the long clip it came from."""
    src, clean = tmp_path / "stream.mp4", tmp_path / "clean.mp4"
    _ff("-f", "lavfi", "-i", "color=c=gray:size=180x320:rate=30:duration=12", "-f", "lavfi", "-i", "anoisesrc=d=12:c=pink:a=0.25:r=48000:seed=5,highpass=f=300",
        "-c:v", "libx264", "-pix_fmt", "yuv420p", "-c:a", "aac", "-aac_coder", "fast", "-shortest", str(src))
    _ff("-i", str(src), "-t", "6", "-c:v", "copy", "-af", "volume='if(between(t,2,4),0,1)':eval=frame", "-c:a", "aac", "-aac_coder", "fast", str(clean))
    return src, clean


def _levels(path: Path) -> np.ndarray:
    from studio.quality import audio_of

    x = audio_of(path)
    n = len(x) // 1600
    return 20 * np.log10(np.sqrt((x[: n * 1600].reshape(n, 1600) ** 2).mean(1)) + 1e-6)


def test_the_bed_fills_the_hole_between_the_clips_and_keeps_the_loudness_rules(cut, tmp_path):
    src, clean = cut
    bed = sound.ambience([{"src": src, "start": 4.0, "sec": 2.0}], 6.0, clean, tmp_path)
    assert bed["from"] == "stream.mp4" and 0 < bed["gain"] <= 1
    assert abs(bed["lufs"] - (sound._measure(clean)["lufs"] - sound.BED_UNDER[0])) <= 0.6, bed
    softer = sound.ambience([{"src": src, "start": 4.0, "sec": 2.0}], 6.0, clean, tmp_path, music=True)
    assert abs(bed["lufs"] - softer["lufs"] - 6) <= 0.2, "further down when music plays"
    assert abs(sound._duration(Path(bed["file"])) - 6.0) < 0.05
    was, now = tmp_path / "was.mp4", tmp_path / "now.mp4"
    assert "ambience" not in sound.mix(clean, was, 6.0, None, [])
    rec = sound.mix(clean, now, 6.0, None, [], ambience=bed)
    assert rec["ambience"] == {"from": "stream.mp4", "at": bed["at"], "sec": bed["sec"], "lufs": bed["lufs"]}
    hole = lambda p: float(_levels(p)[24:36].mean())  # noqa: E731
    place = lambda p: float(_levels(p)[5:15].mean())  # noqa: E731
    assert place(was) - hole(was) > 40, "the sound fell away at the cut"
    assert 6 <= place(now) - hole(now) <= 16, "the place goes on, quietly, under the silent clip"
    got = sound._measure(now)
    assert abs(got["lufs"] - SPEC["loudnessLufs"]) <= 1.0 and got["truePeak"] <= -1.0, got


def test_a_bed_longer_than_its_stretch_melts_into_itself(cut, tmp_path):
    src, clean = cut
    bed = sound.ambience([{"src": src, "start": 1.0, "sec": 2.0}], 20.0, clean, tmp_path)
    level = _levels(Path(bed["file"]))
    assert len(level) >= 199 and level.max() - level.min() < 6, "no hole and no bump where it comes round"


def test_a_reel_that_plays_no_sound_of_its_clips_gets_no_bed(cut, tmp_path):
    src, clean = cut
    silent = tmp_path / "silent.mp4"
    _ff("-i", str(clean), "-c:v", "copy", "-af", "volume=0", "-c:a", "aac", "-aac_coder", "fast", str(silent))
    assert sound.ambience([{"src": src, "start": 4.0, "sec": 2.0}], 6.0, silent, tmp_path) is None


def test_without_a_bed_the_mix_is_the_one_before(cut, tmp_path, monkeypatch):
    _, clean = cut
    seen, real = [], subprocess.run
    monkeypatch.setattr(sound.subprocess, "run", lambda cmd, *a, **k: (seen.append(cmd) if "-filter_complex" in cmd else None, real(cmd, *a, **k))[1])
    sound.mix(clean, tmp_path / "a.mp4", 6.0, None, [])
    assert "[amb]" not in seen[0][seen[0].index("-filter_complex") + 1] and seen[0].count("-i") == 1


def test_only_clips_that_play_as_filmed_are_listened_to(monkeypatch, tmp_path):
    asked = []
    monkeypatch.setattr(sound, "ambience", lambda clips, total, clean, out, music: asked.append([Path(c["src"]).name for c in clips]))
    monkeypatch.setattr(reels, "resolve", lambda src: tmp_path / src)
    monkeypatch.setattr(reels, "picked", lambda slug, s: 1.0 if s["src"] == "picked.mp4" else None)
    shots = [{"src": "a.mp4", "sec": 2, "start": 3.0}, {"src": "picked.mp4", "sec": 2}, {"src": "talk.mp4", "sec": 2, "start": 0, "quiet": True},
             {"src": "back.mp4", "sec": 2, "start": 0, "reverse": True}, {"src": "slow.mp4", "sec": 2, "start": 0, "speed": 0.5},
             {"src": "photo.jpg", "sec": 2}, {"src": "ai.mp4", "sec": 2, "start": 0, "ai_clip": {"file": "x"}}, {"src": "new.mp4", "sec": 2}]
    reels._place_sound({"slug": "r", "ambience": True, "shots": shots}, tmp_path, 16.0, tmp_path / "c.mp4", True)
    assert asked == [["a.mp4", "picked.mp4"]]
    reels._place_sound({"slug": "r", "shots": shots}, tmp_path, 16.0, tmp_path / "c.mp4", True)
    reels._place_sound({"slug": "r", "ambience": False, "shots": shots}, tmp_path, 16.0, tmp_path / "c.mp4", True)
    reels._place_sound({"slug": "r", "ambience": True, "shots": shots[:1]}, tmp_path, 2.0, tmp_path / "c.mp4", True)
    assert len(asked) == 1, "an older reel, one it was switched off in, and one picture with no cut have none"


def test_a_bed_that_cannot_be_made_never_stops_a_render(monkeypatch, tmp_path):
    def broken(*a):
        raise OSError("the drive is off")
    monkeypatch.setattr(sound, "ambience", broken)
    monkeypatch.setattr(reels, "resolve", lambda src: tmp_path / src)
    shots = [{"src": "a.mp4", "sec": 2, "start": 0.0}] * 2
    assert reels._place_sound({"slug": "r", "ambience": True, "shots": shots}, tmp_path, 4.0, tmp_path / "c.mp4", False) is None


def test_it_is_switched_on_and_off_and_a_save_from_the_editor_keeps_it(monkeypatch, tmp_path):
    from studio import projects, service

    monkeypatch.setattr(projects, "DIR", tmp_path)
    shots = [{"src": "a.mp4", "sec": 2}, {"src": "b.mp4", "sec": 2}]
    projects.save({"slug": "old-reel", "shots": shots, "beats": []})
    assert service.handle({"cmd": "place_sound", "slug": "old-reel", "on": True}) == {"slug": "old-reel", "ambience": True}
    assert projects.load("old-reel")["ambience"] is True
    assert projects.keep_ai({"slug": "old-reel", "shots": shots, "beats": []})["ambience"] is True
    service.handle({"cmd": "place_sound", "slug": "old-reel", "on": False})
    assert projects.load("old-reel")["ambience"] is False
    projects.save({"slug": "one-clip", "shots": shots[:1], "beats": []})
    for slug in ("one-clip", "nobody"):
        with pytest.raises(ValueError, match="two clips or more"):
            service.handle({"cmd": "place_sound", "slug": slug, "on": True})


@pytest.fixture
def uneven(tmp_path):
    """Three shots of 2 s: a roar, a quiet stream 34 dB under it, a stream in between."""
    clean = tmp_path / "uneven.mp4"
    _ff("-f", "lavfi", "-i", "color=c=gray:size=180x320:rate=30:duration=6", "-f", "lavfi", "-i", "anoisesrc=d=6:c=pink:a=0.9:r=48000:seed=5,highpass=f=300",
        "-c:v", "libx264", "-pix_fmt", "yuv420p", "-af", "volume='if(lt(t,2),1,if(lt(t,4),0.02,0.16))':eval=frame", "-c:a", "aac", "-aac_coder", "fast", str(clean))
    return clean


def test_a_roar_beside_a_quiet_field_is_brought_nearer(uneven, tmp_path):
    even = sound.even_levels(uneven, [2.0, 2.0, 2.0])
    assert even[0]["at"] == 0 and even[0]["gain"] < 1 and even[1]["at"] == 2 and 1 < even[1]["gain"] <= 2.52, even
    shot = lambda p, k: float(_levels(p)[k * 20 + 3:k * 20 + 17].mean())  # noqa: E731
    dest = tmp_path / "even.mp4"
    sound.mix(uneven, dest, 6.0, None, [], even=even)
    assert shot(uneven, 0) - shot(uneven, 1) > 30
    assert shot(dest, 0) - shot(dest, 2) < sound.EVEN_OVER + sound.EVEN_UNDER + 0.5 and shot(dest, 0) - shot(dest, 1) < 24, [shot(dest, k) for k in range(3)]
    got = sound._measure(dest)
    assert abs(got["lufs"] - SPEC["loudnessLufs"]) <= 1.0 and got["truePeak"] <= -1.0, got


def test_clips_that_sound_alike_are_left_as_they_are(cut):
    _, clean = cut
    assert sound.even_levels(clean, [2.0, 2.0, 2.0]) == []


def test_a_roar_that_sounds_before_its_cut_is_turned_down_there_too(tmp_path):
    """As src/Story.tsx renders it: each clip starts `overlap` before its cut, at full volume."""
    clean, over = tmp_path / "over.mp4", 0.4
    _ff("-f", "lavfi", "-i", "color=c=gray:size=180x320:rate=30:duration=8", "-f", "lavfi", "-i", "anoisesrc=d=8:c=pink:a=0.9:r=48000:seed=5,highpass=f=300",
        "-c:v", "libx264", "-pix_fmt", "yuv420p", "-af", f"volume='if(lt(t,{4 - over}),0.04,if(lt(t,6),1,0.04))':eval=frame", "-c:a", "aac", "-aac_coder", "fast", str(clean))
    even = sound.even_levels(clean, [2.0] * 4, over)
    dest = tmp_path / "even.mp4"
    sound.mix(clean, dest, 8.0, None, [], even=even)
    db = _levels(dest)
    early, roar, before, first = float(db[37:39].mean()), float(db[43:55].mean()), float(db[23:35].mean()), float(db[3:15].mean())
    assert early <= roar + 1, (early, roar, even)
    assert abs(before - first) < 1.5, (before, first, even)


def test_only_a_reel_that_asks_for_the_sound_of_the_place_is_evened(uneven, tmp_path):
    from studio import reels

    shots = [{"src": "a.mp4", "sec": 2.0} for _ in range(3)]
    assert reels._even_sound({"ambience": True, "shots": shots}, uneven)
    assert reels._even_sound({"shots": shots}, uneven) == []
