"""
FILE: py/tests/test_trick.py
PURPOSE: A film carried by one picture idea (studio.trick): read in plain words, timed to its music, never approved without
         a person, and ideas that use what the library has and people have not just seen.
"""

import numpy as np
import pytest

from studio import explainer as ex
from studio import trick, trick_sound

LIB = {i: {"id": i, "path": f"C:/x/{i}.jpg", "kind": "photo", "duration": None, "person": 0.0, "faces": 0} for i in range(1, 9)}
LIB[8] = {**LIB[8], "kind": "video", "duration": 6.0, "path": "C:/x/8.mp4"}


def script(**more):
    return {"slug": "snow-again", "title": "Snow, again", "yt": "Four turns.", "ig": "Four turns.", "tags": ["winter"], "trick": "capsule",
            "scenes": [{"kind": "open", "sec": 1.8, "ja": "One turn"}, *({"kind": "part", "sec": 2.4, "ja": "Snow", "note": "common", "src": f"lib:{i}"} for i in (1, 2, 3)),
                       {"kind": "part", "sec": 2.4, "ja": "Sun", "src": "lib:4"}, {"kind": "close", "sec": 2.4, "ja": "Again?"}], **more}


def look(s, lib=LIB):
    return ex.check(s, lib=lib, facts={}, others=[])


def test_a_good_script_passes_and_counts_its_pictures():
    res = look(script())
    assert res["ok"], res["errors"]
    assert res["seconds"] == pytest.approx(13.8) and [m["id"] for m in res["media"]] == [1, 2, 3, 4]


def test_what_is_wrong_is_said_in_words():
    says = lambda s: " | ".join(look(s)["errors"])
    s = script()
    assert "trick: one of capsule" in says({**s, "trick": "fireworks"})
    assert "3 to 7 pictures" in says({**s, "scenes": [s["scenes"][0], s["scenes"][1], s["scenes"][-1]]})
    assert "not in the library" in says({**s, "scenes": [*s["scenes"][:-1], {"kind": "part", "sec": 2, "ja": "x", "src": "lib:99"}, s["scenes"][-1]]})
    assert 'src: the library picture' in says({**s, "scenes": [*s["scenes"][:-1], {"kind": "part", "sec": 2, "ja": "x"}, s["scenes"][-1]]})
    assert "the first one only" in says({**s, "scenes": [*s["scenes"], {"kind": "open", "sec": 2, "ja": "x"}]})
    assert "way: in or out" in says({**s, "trick": "through", "way": "up", "scenes": [{"kind": "part", "sec": 2, "ja": "x", "src": f"lib:{i}"} for i in (1, 2, 3, 4)]})
    assert "sec:" in says({**s, "scenes": [{**x, "sec": 0} for x in s["scenes"]]})
    assert "from 5 to 60 s" in says({**s, "scenes": [{**x, "sec": 0.6} for x in s["scenes"]]})
    assert "parts of kind" in says({**s, "scenes": [{"kind": "cover", "sec": 3, "ja": "x"}, *s["scenes"][1:]]})
    assert "runs 6 s" in says({**s, "scenes": [*s["scenes"][:-1], {"kind": "part", "sec": 2, "ja": "x", "src": "lib:8@5+4"}, s["scenes"][-1]]})
    assert "crop:" in says({**s, "scenes": [*s["scenes"][:-1], {"kind": "part", "sec": 2, "ja": "x", "src": "lib:1", "crop": [0.5, 2, 0.3]}, s["scenes"][-1]]})


def test_first_and_last_words_only_where_the_set_shows_them():
    parts = [{"kind": "part", "sec": 2.4, "ja": "x", "src": f"lib:{i}"} for i in (1, 2, 3, 4)]
    first, last = {"kind": "open", "sec": 2, "ja": "Hello"}, {"kind": "close", "sec": 2.4, "ja": "Bye"}
    for name, spec in trick.SETS.items():
        for kind, scenes in (("open", [first, *parts]), ("close", [*parts, last])):
            errors = " | ".join(look(script(trick=name, scenes=scenes))["errors"])
            assert ("does not show" in errors) == (not spec[kind]), (name, kind, errors)


def test_music_that_is_not_there_is_an_error_and_a_chosen_start_is_kept(tmp_path, monkeypatch):
    assert "not a CC0 or public-domain track" in " | ".join(look(script(music={"id": "no-such-track"}))["errors"])
    assert look(script(music="off"))["ok"]
    from studio import sound

    song = tmp_path / "song.mp3"
    song.write_bytes(b"x")
    monkeypatch.setattr(trick, "check", lambda *a, **k: {"ok": True, "errors": [], "media": [], "seconds": 13.8})
    monkeypatch.setattr(trick, "track_for", lambda *a: {"id": "song", "file": str(song), "start": 40.0})
    monkeypatch.setattr(sound, "track_beats", lambda f: [0.5 * i for i in range(200)])
    monkeypatch.setattr(ex, "PUBLIC", tmp_path)
    at = lambda music: trick.stage(script(music=music, effects="off"), "snow-again", LIB)[0]["music"]["start"]
    assert at({"id": "song", "start": 40}) == pytest.approx(40.0)
    assert at("auto") == 0.0


def test_words_nobody_can_read_in_time_are_a_warning():
    s = script()
    s["scenes"][1]["ja"] = "Snow that fell in\nthe night and is\nstill falling now"
    assert look(s)["ok"] and any("too long to read" in w for w in look(s)["warnings"])
    s["scenes"][1]["ja"] = "Snow that fell in the night and is still falling now in the morning"
    assert any("too small to read" in e for e in look(s)["errors"])


def test_every_part_starts_on_a_beat_and_the_film_is_whole():
    got = trick.timing(script(), [0.12 + 0.52 * i for i in range(60)])
    at = [p["from"] for p in got["parts"]]
    assert got["beat"] == pytest.approx(0.52, abs=0.01)
    assert all(abs((a / got["beat"]) - round(a / got["beat"])) < 0.05 for a in at), at
    assert got["seconds"] == pytest.approx(got["close"]["from"] + got["close"]["sec"], abs=0.04)
    assert got["seconds"] == pytest.approx(13.8, abs=1.6)
    slow = trick.timing(script(), [])  # music without a beat, or none
    assert slow["seconds"] == pytest.approx(13.8, abs=1.6) and slow["beat"] > 0
    fast = trick.timing(script(), [0.3 * i for i in range(90)])
    assert min(p["sec"] for p in fast["parts"]) >= 1.7, "a quick track never makes the pictures flash by"


def test_a_part_keeps_its_place_in_the_film_with_the_sounds_on_it():
    t = trick.timing(script(), [0.5 * i for i in range(60)])
    cues = trick.cues("capsule", t)
    assert [c["sound"] for c in cues[:4]] == ["coin", "crank", "drop", "pop"]
    assert cues[1]["at"] == pytest.approx(t["parts"][0]["from"], abs=0.02)
    assert cues[-1]["sound"] == "shine", "the last picture is the surprise"
    assert all(0 <= c["at"] < t["seconds"] for c in trick.cues("through", trick.timing(script(trick="through"), [])))


def test_it_waits_for_a_person():
    s = script()
    why = ex.why_not_approve(script=s, library=s, manifest={"explainer": {"fingerprint": ex.fingerprint(s)}, "qa": {"9x16": {"ok": True}}}, res=look(s))
    assert why and "yes" in why


def vec(*x):
    v = np.array(x, "float32")
    return v / np.linalg.norm(v)


def pic(i, tag, emb, **more):
    return ({"id": i, "file": f"{i}.jpg", "kind": "photo", "tags": [tag], "tagsJa": [tag], "season": "winter", "captured": f"2026-12-{i % 28 + 1:02d}T10:00:00",
             "faces": 0, "person": 0.0, "junk": 0.0, "sharp": 300, "aesthetic": 5.0, "vetoed": False, "usedIn": [], "inVlogs": [], "thumbs": [], "place": "ranch", "orientation": "portrait", **more}, emb)


@pytest.fixture
def shelf():
    r = np.random.default_rng(1)
    snow = [pic(i, "snow", vec(1, 0.1 * r.normal(), 0.5 * r.normal(), 0.5 * r.normal())) for i in range(1, 8)]
    other = [pic(20 + i, t, vec(-0.2, 1 if i % 2 else -1, r.normal(), r.normal())) for i, t in enumerate(["fire", "dog", "tent", "food", "sunset", "road"])]
    return snow + other


def test_ideas_come_from_the_library_and_each_is_a_script_that_passes(shelf):
    got = trick.ideas(rows=shelf, exposure=lambda kind, key: 0.0, marks=lambda row: None, day="2026-12-31")
    assert len(got) >= 2 and len({i["trick"] for i in got}) == len(got), "one idea for each set that fits"
    lib = {row["id"]: {**row, "path": f"C:/x/{row['id']}.jpg", "duration": None} for row, _ in shelf}
    for i in got:
        res = look({**i["script"], "yt": "x", "ig": "x"}, lib)
        assert res["ok"], (i["trick"], res["errors"])
        ids = [m["id"] for m in res["media"]]
        assert len(set(ids)) == len(ids), "no picture twice in one film"
    cap = next(i for i in got if i["trick"] == "capsule")
    ids = [m["id"] for m in look({**cap["script"], "yt": "x", "ig": "x"}, lib)["media"]]
    assert all(i < 10 for i in ids[:-1]) and ids[-1] >= 20, "the same thing again and again, then something else"


def test_cut_outs_take_only_what_scissors_can_get_out(shelf):
    ask = lambda cuts: trick.ideas(rows=shelf, exposure=lambda *_: 0.0, marks=lambda row: None, cuts=cuts, day="2026-12-31", only="collage")
    got = ask(lambda row: 0.9 if row["id"] >= 20 else 0.2)
    assert got and all(p["id"] >= 20 for p in got[0]["parts"]) and 3 <= len(got[0]["parts"]) <= 7
    assert ask(lambda row: 0.2) == [], "nothing cuts well: no such film"


def test_ideas_leave_out_what_people_have_just_seen(shelf):
    fresh = lambda **k: trick.ideas(rows=shelf, marks=lambda row: None, day="2026-12-31", **k)
    first = fresh(exposure=lambda kind, key: 0.0)
    worn = fresh(exposure=lambda kind, key: 9.0 if (kind, key) == ("trick", first[0]["trick"]) else 0.0)
    assert worn[-1]["trick"] == first[0]["trick"], "a set seen lately goes to the end"
    used = [(({**r, "usedIn": ["story-1", "story-2"]}) if r["id"] < 5 else r, e) for r, e in shelf]
    ids = {p["id"] for i in trick.ideas(rows=used, exposure=lambda *_: 0.0, marks=lambda row: None, day="2026-12-31") for p in i["parts"]}
    assert not ids & {1, 2, 3, 4}


def test_nothing_fits_is_said_not_made_up():
    assert trick.ideas(rows=[], exposure=lambda *_: 0.0, marks=lambda row: None) == []


def test_the_list_says_everything_in_both_languages():
    for name, s in trick.SETS.items():
        for k in ("name", "what", "opens", "closes"):
            assert set(s[k]) == {"en", "ja"}, (name, k)
        assert s["parts"][0] <= s["parts"][1] and s["looks"], name
        assert all(c[1] in trick_sound.SOUNDS for c in s["cues"]), name


def picture(path, seed, shift=0):
    """A small scene with its own lines, saved as a file; shift moves its light, not its lines."""
    import cv2

    r = np.random.default_rng(seed)
    img = np.full((288, 162), 90 + shift, np.uint8)
    for x, y, w, h, c in zip(r.integers(0, 120, 14), r.integers(0, 230, 14), r.integers(12, 60, 14), r.integers(12, 60, 14), r.integers(0, 255, 14)):
        cv2.rectangle(img, (int(x), int(y)), (int(x + w), int(y + h)), int(c), -1)
    cv2.imencode(".jpg", img)[1].tofile(str(path))
    return str(path)


def test_one_photo_saved_twice_is_not_another_day(tmp_path):
    e = vec(1, 0, 0, 0)
    same = picture(tmp_path / "a.jpg", 5)
    rows = [pic(i, "tree", e, thumbs=[same], captured=f"2026-12-{10 + i}T10:00:00") for i in range(1, 5)]
    assert trick._views(rows) == [], "four dates, one photo"


def test_a_picture_without_a_record_says_its_day_in_its_name():
    assert trick.day_of({"captured": None, "path": "C:/x/2026-12-21-no-stamp.mp4"}) == "2026-12-21"
    assert trick.day_of({"captured": "2026-11-02T08:00:00", "path": "C:/x/2026-12-21.mp4"}) == "2026-11-02"
    assert trick.day_of({"path": "C:/x/20269999.mp4"}) == ""


def test_another_turn_gives_other_pictures(shelf):
    ids = lambda turn: [[p["id"] for p in i["parts"]] for i in trick.ideas(rows=shelf, turn=turn, exposure=lambda *_: 0.0, marks=lambda row: None, day="2026-12-31", only="capsule")][0]
    assert ids(0)[-1] != ids(1)[-1], "another surprise at the end"


def test_the_rough_plays_a_script_that_is_half_written():
    still = {i: {"file": f"C:/x/{i}.jpg", "w": 1600, "h": 900} for i in range(1, 5)}
    s = script()
    s["scenes"][1] = {"kind": "part"}  # no words, no picture, no time yet
    s["scenes"][2]["crop"] = [0.5, 0.5, "x"]
    got = trick.rough(s, still)
    assert [bool(p["src"]) for p in got["parts"]] == [False, True, True, True]
    left, top, w, h = got["parts"][1]["box"]
    cut = trick.SETS["capsule"]["cut"]
    assert (w * 1600) / (h * 900) == pytest.approx(cut[0] / cut[1], abs=0.01) and 0 <= left <= 1 - w and 0 <= top <= 1 - h
    for bad in ({"scenes": []}, {**script(), "trick": "nothing"}, {**script(), "scenes": "x"}):
        with pytest.raises(ValueError):
            trick.rough(bad, still)
