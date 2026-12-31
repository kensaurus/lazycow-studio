"""
FILE: py/tests/test_finished.py
PURPOSE: A film made in another editor goes through the studio like its own (studio.finished): taken in, read in plain
         words, kept, brought to size, and never approved without a person.
"""
import subprocess

import pytest

from studio import explainer as ex
from studio import finished
from studio.config import ffmpeg_bin


def film(path, size="1080x1920", sec=6, sound=True, fps=30, codec=("libx264", "-pix_fmt", "yuv420p")):
    subprocess.run([str(ffmpeg_bin()), "-v", "error", "-y", "-f", "lavfi", "-i", f"testsrc2=s={size}:r={fps}:d={sec}", *(["-f", "lavfi", "-i", f"sine=440:d={sec}"] if sound else []),
                    "-c:v", *codec, *(["-c:a", "aac", "-aac_coder", "fast"] if sound else []), str(path)], check=True, timeout=60)
    return path


@pytest.fixture
def home(tmp_path, monkeypatch):
    monkeypatch.setattr(finished, "FILMS", tmp_path / "films")
    return tmp_path


def script(file, **more):
    return {"slug": "kiln", "title": "The kiln opens", "yt": "One firing, start to end.", "ig": "One firing.", "tags": ["pottery"], "film": {"file": str(file)},
            "scenes": [{"kind": "shown", "sec": 2, "ja": "Watch the door"}, {"kind": "shown", "sec": 2, "ja": ""}], **more}


def look(s, lib=None):
    return ex.check(s, lib=lib or {}, facts={}, others=[])


def test_a_film_is_taken_in_and_passes(home):
    got = finished.start(film(home / "My Kiln_01.mp4"))
    assert got["script"]["slug"] == "my-kiln-01" and got["script"]["title"] == "My Kiln 01" and (home / "films" / got["file"]).is_file()
    assert got["seconds"] == pytest.approx(6, abs=0.1) and got["script"]["ask"] is True
    res = look(script(got["file"]))
    assert res["ok"], res["errors"]
    assert res["seconds"] == pytest.approx(6, abs=0.1) and res["scenes"] == 2


def test_what_is_wrong_is_said_in_words(home):
    says = lambda s: " | ".join(look(s)["errors"])
    wide = film(home / "wide.mp4", "640x360")
    assert "upright 9:16" in says(script(wide))
    assert "5 to 180 s" in says(script(film(home / "short.mp4", "180x320", sec=2)))
    good = film(home / "good.mp4", "720x1280")
    assert "add up to" in says(script(good, scenes=[{"kind": "shown", "sec": 9, "ja": "x"}]))
    assert "write the words" in says(script(good, scenes=[{"kind": "shown", "sec": 3, "ja": " "}]))
    assert "parts of kind" in says(script(good, scenes=[{"kind": "cover", "sec": 3, "ja": "x"}]))
    assert "not there any more" in says(script(home / "gone.mp4"))
    assert "on this computer" in says(script("//other/share/film.mp4"))  # never looked at: only looking signs in there
    assert "title: missing" in says(script(good, title=""))
    (home / "text.mp4").write_text("no film", encoding="utf-8")
    assert "not a video" in says(script(home / "text.mp4"))
    with pytest.raises(ValueError, match="not a video"):
        finished.start(home / "text.mp4")


def test_the_library_picture_seen_in_it_is_counted(home):
    s = script(film(home / "good.mp4", "720x1280"))
    s["scenes"][0]["src"] = "lib:7"
    assert "library id 7 is not in the library" in " ".join(look(s)["errors"])
    res = look(s, lib={7: {"id": 7, "path": "x.jpg", "kind": "photo", "faces": 1, "person": 0}})
    assert res["ok"] and res["media"][0]["id"] == 7 and any("may show people" in w for w in res["warnings"])


def test_it_is_kept_as_long_as_the_film_and_in_the_project(home):
    s = finished.settle(script(film(home / "good.mp4", "720x1280")))
    assert ex.seconds_of(s) == pytest.approx(6, abs=0.1) and finished.KEPT.match(s["film"]["file"])
    assert finished.settle(s) == s  # saved again: the same script, so an approved film stays approved
    project = ex.project_of(s, led=None)
    assert project["skin"] is None and project["beats"][0]["kind"] == "hook"


@pytest.mark.parametrize("made", [{}, {"sound": False}, {"size": "720x1280", "fps": 25}])
def test_it_is_brought_to_size(home, made):
    from studio.verify import verify_master

    raw, master = home / "raw.mp4", home / "master.mp4"
    finished.make(script(film(home / "in.mp4", **made)), raw)
    ex.loudnorm(raw, master)
    assert verify_master(master)["width"] == 1080


def test_its_sound_is_credited_to_nobody():
    """30 Dec 2026: a film with music of its own went to YouTube as "Music: none (clip sound only) (CC0)"."""
    from studio.sound import credits

    said = credits({"own": True})
    assert "film's own" in said and "Music:" not in said and "CC0" not in said


@pytest.mark.parametrize("audio, line", [
    ({"own": True}, None),
    ({}, None),
    ({"music": {"title": "Rain", "creator": "A", "license": "CC0", "licenseUrl": "https://cc0.example"}}, 'Music: "Rain" by A (CC0)'),
    ({"music": {"title": "Rain", "creator": "A", "license": "CC BY 4.0", "licenseUrl": "https://by.example"}}, 'Music: "Rain" by A (CC BY 4.0)'),
    ({"music": {"title": "Rain.mp3", "creator": "A", "license": "AI-GENERATED"}}, 'Music: "Rain" by A (AI-generated music)'),
])
def test_youtube_names_the_licence_the_music_has(audio, line):
    from studio.sound import credits
    from studio.youtube import music_credit

    assert music_credit(credits(audio)) == (line or "")


def test_it_waits_for_a_person():
    said = ex.why_not_approve(script=script("x.mp4", ask=False), library=None, manifest=None, res=None)
    assert "watch it in Review" in said
