"""A reel about one thing that happened (studio.happening, 24 Dec 2026)."""
import random
from pathlib import Path
from types import SimpleNamespace

import numpy as np
import pytest

from studio import happening, seen
from studio.novelty import Ledger


def row(i, name, kind="photo", day="2026-10-31", **more):
    return {"id": i, "path": f"/footage/{name}", "file": name, "kind": kind, "place": "ranch", "faces": 0, "person": 0, "junk": 0, "top": ["pizza"],
            "thumbs": [f"/t/{i}.jpg"], "captured": f"{day}T10:0{i % 10}:00+00:00" if day else None, "aesthetic": 5, "event_date": None,
            "width": 3000, "height": 4000, "duration": 20.0 if kind == "video" else None, "tod": "day", **more}


ROWS = [row(1, "a.jpg"), row(2, "b.jpg"), row(3, "c.mp4", "video"), row(4, "d.jpg"), row(5, "e.jpg"), row(6, "guest.jpg", person=1), row(7, "old/f.jpg", day=None), row(9, "gone.jpg")]
HAND = {"title": {"ja": "1枚だけ、\nこげました。", "en": "One burned."}, "slug": "day-pizza",
        "clips": [{"id": 1}, {"id": 2, "line": {"ja": "はじまりは、きれいだった。"}}, {"id": 3, "sec": 3, "start": 4}, {"id": 4}, {"id": 5, "sec": 1.5}]}


@pytest.fixture
def world(monkeypatch, tmp_path):
    """A library of seven files; what is saved comes back."""
    from studio import novelty, projects, reels, service, sound, stills
    from studio import shot as shots

    saved = {}
    monkeypatch.setattr(seen, "_items", lambda: ROWS)
    monkeypatch.setattr(seen, "there", lambda paths: {p for p in paths if "gone" not in p})
    monkeypatch.setattr(projects, "DIR", tmp_path)
    monkeypatch.setattr(projects, "all_projects", lambda: list(saved.values()))
    monkeypatch.setattr(projects, "save", lambda p: saved.update({p["slug"]: p}))
    monkeypatch.setattr(projects, "load", saved.get)
    monkeypatch.setattr(reels, "check_reel", lambda r: [])
    monkeypatch.setattr(reels, "off_site", lambda p: False)
    monkeypatch.setattr(service, "vary_look", lambda p, *a, **k: p.update(look="whip", style="lower"))
    monkeypatch.setattr(sound, "library", lambda: [])
    monkeypatch.setattr(novelty, "ledger", lambda **k: Ledger([], []))
    monkeypatch.setattr(stills, "focal_point", lambda im: (0.5, 0.4))
    monkeypatch.setattr(shots, "flat_photo", lambda p: None)
    monkeypatch.setattr(happening, "_twins", lambda rows: None)
    monkeypatch.setattr(happening, "_is360", lambda r: False)
    return saved


def test_the_files_play_in_their_order_with_the_makers_words(world):
    p = happening.make(HAND, rng_seed=3)
    assert [Path(s["src"]).name for s in p["shots"]] == ["a.jpg", "b.jpg", "c.mp4", "d.jpg", "e.jpg"]
    assert p["slug"] == "ev-day-pizza", "a topic of its own to the planner"
    assert p["happening"] is True and p["theme"] is None and p["shots"][2]["start"] == 4
    total = sum(s["sec"] for s in p["shots"])
    assert total >= 8 and [b["kind"] for b in p["beats"]] == ["hook", "line", "end"]
    assert p["beats"][1]["startSec"] == pytest.approx(p["shots"][0]["sec"] + 0.1)  # the line comes with its own picture
    assert p["beats"][0]["startSec"] == 0 and p["beats"][-1]["endSec"] == total


def test_a_file_that_does_not_say_where_it_was_taken_is_marked(world, monkeypatch):
    rows = [{**ROWS[0], "place": "ranch (folder)"}, {**ROWS[1], "place": "ranch"}, {**ROWS[3], "place": "ranch (no home place)"}]
    monkeypatch.setattr(seen, "_items", lambda: rows)
    items = happening.found()["happenings"][0]["items"]
    assert {x["id"]: x.get("placeFrom") for x in items} == {1: "folder", 2: None, 4: None}


def test_a_photo_always_travels_and_never_stands_longer_than_a_second_and_a_half(world):
    p = happening.make(HAND, rng_seed=5)
    photos = [s for s in p["shots"] if not s["src"].endswith(".mp4")]
    assert all(s["sec"] <= happening.PHOTO_SEC for s in photos)
    assert all(s["glide"]["from"] != s["glide"]["to"] for s in photos)
    names = [s["glide"]["name"] for s in photos]
    assert names[0] != names[1], "two neighbours never move alike"


@pytest.mark.parametrize("change, says", [
    ({"clips": HAND["clips"][:3]}, "4 to 24 files"),
    ({"title": {}}, "title: the words"),
    ({"clips": [*HAND["clips"], {"id": 6}]}, "clip 6: 6 has people in it"),
    ({"clips": [*HAND["clips"], {"id": 99}]}, "clip 6: 99 is not a file"),
    ({"clips": [*HAND["clips"], {"id": 9}]}, "gone.jpg is not where it was"),
    ({"clips": [*HAND["clips"], {"id": 1}]}, "in this reel already"),
    ({"clips": [{"id": 1, "line": {"ja": "だめ"}}, *HAND["clips"][1:]]}, "the first picture carries the title"),
    ({"clips": [{"id": 1, "move": "spin"}, *HAND["clips"][1:]]}, "move is one of"),
    ({"slug": "../x"}, "slug:"),
    ({"title": {"ja": "あ" * 91}}, "90 characters"),
])
def test_what_cannot_be_shown_or_read_is_refused_in_plain_words(world, change, says):
    with pytest.raises(ValueError, match=says):
        happening.make({**HAND, **change}, rng_seed=1)
    assert not world


def test_a_file_somebody_picked_is_not_refused_on_a_guess(world, monkeypatch):
    """30 Dec 2026: a snow blower at work was "filler" (0.85), and the message blamed the people in it."""
    from studio.assemble import can_use

    blower = row(10, "blower.mp4", "video", junk=0.85, person=0.9)
    monkeypatch.setattr(seen, "_items", lambda: [*ROWS, blower, row(11, "aside.jpg", vetoed=True)])
    assert not can_use(blower, True), "the studio itself does not choose it"
    p = happening.make({**HAND, "people": True, "clips": [*HAND["clips"], {"id": 10, "sec": 3, "start": 1}]}, rng_seed=3)
    assert [Path(s["src"]).name for s in p["shots"]][-1] == "blower.mp4"
    with pytest.raises(ValueError, match="clip 6: 11 was set aside"):
        happening.make({**HAND, "slug": "other", "title": {"ja": "雪の朝に。"}, "clips": [*HAND["clips"], {"id": 11}]}, rng_seed=3)


def test_the_same_title_is_not_used_twice(world):
    happening.make(HAND, rng_seed=1)
    with pytest.raises(ValueError, match="ev-day-pizza already opens on these words"):
        happening.make({**HAND, "slug": "day-other"}, rng_seed=1)


def test_a_picture_saved_twice_is_found():
    e = np.array([1.0, 0.0], dtype="float32")
    rows = [{"id": 1, "kind": "photo"}, {"id": 2, "kind": "photo"}, {"id": 3, "kind": "video"}]

    class Con:
        def __enter__(self): return self
        def __exit__(self, *a): return False
        def execute(self, sql, ids): return [(1, e.tobytes()), (2, (e * 3).tobytes())]

    import studio.db as db
    keep, db.connect = db.connect, Con
    try:
        assert happening._twins(rows) == (0, 1)
    finally:
        db.connect = keep


def test_days_with_the_most_never_shown_pictures_come_first(monkeypatch):
    lib = SimpleNamespace(row={r["file"]: r for r in [*ROWS, row(8, "g.jpg", day="2026-11-08")]})
    monkeypatch.setattr(happening, "_news", lambda lib_=None: (lib, {"a.jpg", "g.jpg"}, {"c.mp4": 12.0}))
    monkeypatch.setattr(happening, "_is360", lambda r: False)
    monkeypatch.setattr(seen, "there", lambda paths: {p for p in paths if "gone" not in p})
    r = happening.found()
    assert [(g["where"], g["new"], g["files"]) for g in r["happenings"]] == [("2026-10-31", 2, 5), ("2026-11-08", 1, 1), ("old", 0, 1)]
    one = happening.found(where="2026-10-31")["happenings"][0]["items"]
    assert [x["id"] for x in one] == [1, 2, 3, 4, 5] and one[2]["unseen"] == 12.0  # nobody in them, in the order filmed


def test_the_seconds_nobody_was_shown_count_overlaps_once():
    assert happening._unseen(10, [(1, 4), (3, 5), (9, 12)]) == 5


@pytest.mark.parametrize("name", happening.GLIDES)
def test_a_sideways_glide_ends_on_what_the_photo_shows(name):
    g = happening.glide_path(name, (0.3, 0.6))
    assert g["focus"] == [0.3, 0.6] and g["from"] != g["to"]
    assert name in ("in", "out") or abs(g["to"][0]) + abs(g["to"][1]) < 0.1


def test_the_length_of_a_clip_stays_inside_the_video(world):
    s = happening._clip(0, {"id": 9, "sec": 4}, {**row(9, "s.mp4", "video"), "duration": 2.4}, random.Random(1), None, None)
    assert s["sec"] == 2.0


def test_the_last_picture_is_never_stretched_past_the_end_of_its_video(world):
    p = happening.make({**HAND, "clips": [*HAND["clips"], {"id": 3, "sec": 1.5, "start": 17.6}]}, rng_seed=1)
    assert p["shots"][-1]["sec"] == 2.0  # 20 s long, from 17.6 s: not the 3 s an end card would like


def test_a_title_with_the_same_number_is_another_title(world, monkeypatch):
    monkeypatch.setattr("studio.projects.all_projects", lambda: [
        {"slug": "a-day", "beats": [{"kind": "hook", "ja": "24時間、空を見ていた。"}]}])
    assert happening._same_words("ev-x", {"ja": "24時間、雪が降った。", "en": ""}) is None
    assert happening._same_words("ev-x", {"ja": "24時間、空を見ていた", "en": ""}) == "a-day"


def test_an_id_that_is_no_number_is_said_not_crashed(world):
    for bad in ([1], {"a": 1}, True, None):
        with pytest.raises(ValueError, match="clip 1"):
            happening.make({**HAND, "clips": [{"id": bad}, *HAND["clips"][1:]]}, rng_seed=1)


def test_a_360_clip_ends_where_it_is_told(monkeypatch):
    from studio import sphere

    monkeypatch.setattr(happening, "_is360", lambda r: True)
    row = {"id": 1, "path": "x.jpg", "file": "x.jpg", "kind": "photo"}
    shot = happening._clip(0, {"id": 1, "sec": 2.5, "move": "pan", "focus": [0.8, 0.5]}, row, random.Random(1), None, None)
    assert shot["move"] == ["pan", 1, None, None, 0.8]
    assert happening._clip(1, {"id": 1, "move": "pan", "focus": [9, 0]}, row, random.Random(1), None, None)["move"] == ["pan", -1]
    for move in happening.TURNS:
        for d in (1, -1):
            end = sphere.keyframes(move, 2.5, d, sphere.ending_on(0.8, move, 2.5, d))[-1]["yaw"]
            assert sphere.wrap(end) == pytest.approx(108)


def test_an_evening_photo_stays_on_its_own_day_and_in_its_own_order(world, monkeypatch, tmp_path):
    """24 Dec 2026: a photo's EXIF time was stored as UTC, so everything after 15:00 in Japan moved to the next day."""
    from PIL import Image

    from studio import posting
    from studio.gps import clock
    from studio.media import exif_photo, taken

    monkeypatch.setattr(posting, "audience_tz", lambda: None)  # unset: Japan
    exif = Image.Exif()
    exif[306] = "2025:11:07 15:58:10"
    Image.new("RGB", (8, 8)).save(tmp_path / "evening.jpg", exif=exif)
    assert exif_photo(tmp_path / "evening.jpg")["captured_at"] == "2025-11-07T15:58:10", "the camera's own clock, no zone"

    old = "2025-11-07T15:58:10+00:00"  # how a catalogue filled before the fix has it
    assert taken(old, "photo") == "2025-11-07T15:58:10" and clock(old, "photo") == clock(taken(old, "photo"), "photo")
    assert taken("2025-11-07T06:58:10Z", "photo") == "2025-11-07T06:58:10Z", "a photo whose time is UTC says so"
    assert taken("2025-11-23T01:46:34+00:00", "video") == "2025-11-23T01:46:34+00:00" and taken(None, "photo") is None

    rows = [row(1, "sunset.jpg", captured=taken(old, "photo")), row(2, "noon.mp4", "video", captured="2025-11-07T03:00:00Z"),
            row(3, "dusk.mp4", "video", captured="2025-11-07T07:30:00.000000Z")]
    monkeypatch.setattr(seen, "_items", lambda: rows)
    got = happening.found(where="2025-11-07")["happenings"]
    assert [i["id"] for i in got[0]["items"]] == [2, 1, 3], "12:00, 15:58, 16:30 where it was filmed"


def test_every_reader_of_the_catalogue_takes_a_photo_time_the_same_way():
    import re

    code = Path(happening.__file__).parent
    raw = [f"{f.name}: {line.strip()}" for f in code.glob("*.py") for line in f.read_text(encoding="utf-8").splitlines()
           if re.search(r"""(?<!taken\()\b\w+(\["captured_at"\]|\.get\("captured_at"\))""", line)]
    known = ("extras.py", "gps.py", "ingest.py", "library.py: when = ")  # they write it, compare clocks themselves, or need only the month
    assert not [r for r in raw if not r.startswith(known)]


def test_a_photo_that_only_had_its_file_time_is_marked_as_utc_once():
    import sqlite3

    from studio import db

    con = sqlite3.connect(":memory:")
    con.executescript(db.SCHEMA)
    con.executemany("INSERT INTO assets (path, kind, mtime, captured_at) VALUES (?, ?, ?, ?)", [
        ("file-time.jpg", "photo", 1792800000.4, "2026-10-24T00:00:00+00:00"), ("exif.jpg", "photo", 1792800000.4, "2026-10-24T01:00:00+00:00"),
        ("file-time.mp4", "video", 1792800000.4, "2026-10-24T00:00:00+00:00")])
    db._photo_file_times(con)
    assert [r[0] for r in con.execute("SELECT captured_at FROM assets ORDER BY id")] == [
        "2026-10-24T00:00:00Z", "2026-10-24T01:00:00+00:00", "2026-10-24T00:00:00+00:00"]


def test_a_photo_and_a_video_of_one_moment_meet_whatever_zone_this_computer_is_in(monkeypatch):
    from studio import devices, posting

    monkeypatch.setattr(posting, "audience_tz", lambda: None)  # unset: Japan
    assert devices._t({"captured": "2025-11-07T15:58:10"}) == devices._t({"captured": "2025-11-07T06:58:10Z"})


def test_a_summer_afternoon_waits_for_summer_and_a_kitchen_does_not():
    out, inside, snow = ({"season": "summer", "top": ["field"]}, {"season": "summer", "top": ["interior", "food"]}, {"season": "winter", "top": ["snow"]})
    assert happening._season([({"sec": 3}, out), ({"sec": 2}, inside)]) == "summer"
    assert happening._season([({"sec": 2}, out), ({"sec": 3}, inside)]) == "mixed"
    assert happening._season([({"sec": 3}, snow)]) == "mixed"  # studio.seen sees snow by itself
