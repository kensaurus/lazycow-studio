"""The music and effects of an app film (studio.score), made on this computer: stereo, as long as the film, never clipped,
and the same for the same direction."""
from __future__ import annotations

import numpy as np
import pytest
import soundfile as sf

from studio import film, score

FILM = {"fps": 30, "durationInFrames": 120, "shots": [{"from": 0}, {"from": 45}, {"from": 80}]}


def _direction(song: str, seed: int = 7) -> dict:
    s = film.LANG["songs"][song]
    return {"song": song, "seed": seed, "bpm": s["bpm"][0], "key": 3, "chords": s["chords"][0], "traits": dict.fromkeys(film.SCALES, 0.3)}


@pytest.mark.parametrize("song", list(film.LANG["songs"]))
def test_each_song_is_stereo_the_films_length_and_never_clipped(tmp_path, song):
    made = score.compose(_direction(song), FILM, tmp_path / "music.wav")
    x, rate = sf.read(made["file"])
    assert rate == score.SR and x.shape == (4 * score.SR, 2)
    assert 0.02 < np.sqrt((x ** 2).mean()) and np.abs(x).max() < 0.99
    assert np.abs(x[-200:]).max() < 0.01, "it has faded out by the last frame"
    assert made["license"] == "OWN" and made["title"].startswith(song.title())


def test_the_same_direction_gives_the_same_music_and_another_seed_does_not(tmp_path):
    a, b, c = (tmp_path / f"{n}.wav" for n in "abc")
    for f, seed in ((a, 7), (b, 7), (c, 8)):
        score.compose(_direction("sunday", seed), FILM, f)
    assert a.read_bytes() == b.read_bytes() != c.read_bytes()


def test_every_effect_can_be_heard_where_it_happens(tmp_path):
    for name in score.NAMES:
        f = score.effects([{"name": name, "at": 1.0, "gain": 0.5}], 3.0, tmp_path / f"{name}.wav")
        x, _ = sf.read(f)
        assert x.shape == (3 * score.SR, 2) and np.abs(x).max() < 0.99, name
        assert np.abs(x[: int(0.7 * score.SR)]).max() < 1e-4 < 0.02 < np.abs(x[int(0.7 * score.SR):]).max(), name
    with pytest.raises(ValueError, match="no effect called boing"):
        score.effects([{"name": "boing", "at": 0, "gain": 1}], 1.0, tmp_path / "x.wav")


def test_many_loud_effects_at_once_do_not_clip(tmp_path):
    x, _ = sf.read(score.effects([{"name": "hit", "at": 0.2, "gain": 1.0}] * 12, 1.0, tmp_path / "x.wav"))
    assert 0.5 < np.abs(x).max() <= 0.96


def test_an_effect_is_made_whatever_length_the_seed_gives_it():
    """22 Dec 2026: a whoosh came out one sample short of its own tone for some seeds, and the film was silent."""
    for seed in range(60):
        for name in ("whoosh", "swish"):
            assert len(score._fx(name, np.random.default_rng(seed))) > 1000
