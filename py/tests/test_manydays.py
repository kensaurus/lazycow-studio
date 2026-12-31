"""studio.manydays: the same view over many days as one film. The pictures are drawn here."""
import random
from datetime import datetime, timedelta, timezone

import numpy as np
import pytest

from studio import daily, keep, manydays


@pytest.fixture
def camera(tmp_path, monkeypatch):
    d = tmp_path / "data"
    d.mkdir()
    for m in (daily, keep):
        monkeypatch.setattr(m, "DATA", d)
    monkeypatch.setattr(keep, "FILE", d / "keep.json")
    monkeypatch.setattr(daily, "unseen", lambda ident: [])
    monkeypatch.setattr(daily, "RECORDING", 0)
    monkeypatch.setattr(daily, "_now", lambda: datetime(2026, 12, 31, 9))
    folder = tmp_path / "Garden"
    folder.mkdir()
    return {**daily.save({"from": str(folder), "label": "Garden"})["camera"], "folder": folder}


def photo(folder, name, light):
    import cv2

    rng = np.random.default_rng(2)
    cv2.imwrite(str(folder / name), np.clip(rng.normal(light, 20, (192, 108, 3)), 0, 255).astype(np.uint8))


def test_the_days_are_read_from_the_names_in_one_walk_and_today_is_left_out(camera):
    for name in ("2026-12-03.jpg", "2026-12-01.jpg", "IMG_20261202_120000.jpg", "IMG_20261202_080000.jpg", "2026-12-31.jpg", "notes.txt"):
        photo(camera["folder"], name, 120) if name.endswith("jpg") else (camera["folder"] / name).write_text("x")
    assert manydays.there(camera["id"]) == {"id": camera["id"], "days": ["2026-12-01", "2026-12-02", "2026-12-03"], "least": 4, "later": 0}
    assert [f["at"].hour for f in manydays.days_there(camera)[0]["2026-12-02"]] == [8, 12]


def test_files_without_a_date_in_their_name_are_opened_a_few_at_a_time_and_only_once(camera, monkeypatch):
    opened = []
    monkeypatch.setattr(daily, "_tagged", lambda path, kind: opened.append(path.name) or datetime(2026, 12, 1 + int(path.stem[-1]), 12))
    for i in range(5):
        photo(camera["folder"], f"DSC{i}.jpg", 120)
    monkeypatch.setattr(manydays, "WAIT", -1.0)  # no time at all: the page is told how many are left
    assert [manydays.there(camera["id"])["later"] for _ in range(3)] == [4, 3, 2], "every call gets further, or the page asks for ever"
    monkeypatch.setattr(manydays, "WAIT", 60.0)
    assert manydays.there(camera["id"])["days"] == [f"2026-12-0{i}" for i in range(1, 6)] and len(opened) == 5
    assert len(manydays.there(camera["id"])["days"]) == 5 and len(opened) == 5, "what was read is kept"
    photo(camera["folder"], "DSC2.jpg", 40)
    manydays.there(camera["id"])
    assert opened[5:] in (["DSC2.jpg"], []), "only a file that changed is opened again"


def test_what_was_asked_is_checked_in_words():
    assert manydays.checked({})["seconds"] == 24 and manydays.checked({"seconds": 24.3})["seconds"] == 24.5 and manydays.checked({"from": "2026-12-01", "dates": False})["dates"] is False
    for bad, says in (({"from": "1 Dec"}, "from:"), ({"from": "2026-12-05", "to": "2026-12-01"}, "before"), ({"seconds": 90}, "seconds:"), ({"dates": "no"}, "dates:"), ({"open": "middle"}, "open:"), ({"speed": 3}, "speed")):
        with pytest.raises(ValueError, match=says):
            manydays.checked(bad)


def test_too_many_days_are_thinned_evenly_and_the_ends_stay():
    days = [f"d{i:03d}" for i in range(365)]
    got = manydays.pick(days, 24)
    assert len(got) == 48 and (got[0], got[-1]) == (days[0], days[-1])
    assert manydays.pick(days[:20], 24) == days[:20]


@pytest.mark.parametrize(("n", "seconds"), [(4, 20.0), (19, 24.0), (48, 28.0)])
def test_every_day_gets_its_share_and_the_last_one_stays_longer(n, seconds):
    f = manydays.shares(n, seconds)
    assert sum(f) == round((seconds + daily.SPARE) * daily.FPS) and max(f[:-1]) - min(f[:-1]) <= 1
    assert f[-1] - daily.SPARE * daily.FPS >= 1.9 * f[0]


def test_moments_with_as_much_movement_count_the_same_on_every_computer():
    """Which of two equal numbers comes first differs from processor to processor (GitHub's Mac, 1 Jan 2027)."""
    assert daily.ranked(np.ones(5)).tolist() == [0.5] * 5
    assert daily.ranked(np.array([3.0, 1, 1, 9])).tolist() == pytest.approx([2 / 3, 1 / 6, 1 / 6, 1])
    assert daily.ranked(np.array([4.0])).tolist() == [0]


def test_the_moment_is_near_the_middle_of_the_day_and_never_in_the_dark():
    at = np.arange(100, dtype=float)
    good = (at >= 30) & (at < 90)
    seen = {"at": at}
    flat = np.ones(100)
    (a, b), room = manydays.moment(seen, good, flat, 0.45 * flat, 100.0, 4.0)
    assert b - a == 4 and abs((a + b) / 2 - 60) < 4 and room == (29.5, 89.5)
    (a, b), _ = manydays.moment(seen, good, flat, 0.45 * flat, 100.0, 4.0, lambda x: abs(x - 35) / 10)
    assert abs((a + b) / 2 - 35) < 3, "the hour the other days are shown at"
    moving = flat.copy()
    moving[64:70] = 9
    (a, b), _ = manydays.moment(seen, good, moving, 0.45 * flat, 100.0, 4.0)
    assert 62 <= a and b <= 71, "a cloud that comes a little later is worth the wait"
    assert manydays.moment(seen, good, flat, flat, 100.0, 70.0)[0] == (29.5, 89.5), "a day with less gives what it has"
    assert manydays.moment(seen, good & False, flat, flat, 100.0, 4.0) is None


def test_what_goes_by_stays_inside_the_good_part_and_a_short_clip_runs_slower():
    row = {"span": (5.0, 6.0), "room": (2.5, 9.5)}
    assert manydays.stretch(row, 1.0, 1.0) == ((5.0, 6.0), 1.0)
    assert manydays.stretch(row, 8.0, 1.0) == ((2.5, 9.5), 7 / 8), "never into the dark before and after it"
    span, speed = manydays.stretch({"span": (0.0, 3.0), "room": (0.0, 3.0)}, 3.0, 60.0)
    assert (span, speed) == ((0.0, 3.0), 1.0), "a clip of three seconds, shown for three"
    assert manydays.stretch({"span": (0.0, 1.0), "room": (0.0, 1.0)}, 4.0, 1.0) == ((0.0, 1.0), manydays.SLOW)


def test_the_day_a_tag_means_is_asked_again_in_another_time_zone(camera, monkeypatch):
    from studio import posting

    photo(camera["folder"], "DSC1.jpg", 120)
    monkeypatch.setattr(posting, "audience_tz", lambda: timezone.utc)
    monkeypatch.setattr(daily, "_tagged", lambda *a: datetime(2026, 12, 2, 3))
    assert manydays.there(camera["id"])["days"] == ["2026-12-02"]
    monkeypatch.setattr(posting, "audience_tz", lambda: timezone(timedelta(hours=-8)))
    monkeypatch.setattr(daily, "_tagged", lambda *a: datetime(2026, 12, 1, 19))
    assert manydays.there(camera["id"])["days"] == ["2026-12-01"]


def test_one_long_film_a_day_is_shown_near_noon():
    """31 Dec 2026, outside review: the hour in its name is when it began, and midnight is as far from morning as from evening."""
    day = lambda h, hours, **more: {"kind": "films", "own": False, "files": [{"at": datetime(2026, 12, 1, h), "sure": True, "long": hours * 3600.0, **more}]}  # noqa: E731
    assert manydays.usual([day(0, 24)] * 4) == manydays.usual([day(6, 12)] * 4) == manydays.usual([day(18, 12, ends=True)] * 4) == 12
    assert manydays.usual([day(12, 24)] * 4) == 12, "from noon to noon"
    assert manydays.usual([day(15, 2)] * 4) == 16, "a camera that never sees noon: the middle of what it has"
    assert manydays.hour(day(18, 12, ends=True)["files"][0], 3600) == 7
    assert manydays.apart_by(23, 1) == 2 and manydays.apart_by(36, 12) == 0


def test_two_short_clips_a_day_are_shown_at_the_hour_the_others_have(monkeypatch):
    """31 Dec 2026, outside review: a noon clip and a longer one at 16:30 flipped the film between noon and dusk."""
    clip = lambda h, m, long: {"at": datetime(2026, 12, 2, h, m), "sure": True, "ends": False, "long": long, "path": "x"}  # noqa: E731
    at = np.arange(0.25, 60, 0.5)
    seen = {"at": at, "pictures": np.zeros((len(at), 18, 32, 3), np.uint8)}
    busy = np.where(at > 20, 0.1, 0.05)  # more goes on in the later one
    monkeypatch.setattr(daily, "look", lambda *a: seen)
    monkeypatch.setattr(daily, "judge", lambda *a: {"good": np.ones(len(at), bool), "change": busy, "light": np.full(len(at), 0.4)})
    monkeypatch.setattr(daily, "column", lambda *a: None)
    show = lambda files: sum(manydays.one_day({"kind": "films", "own": True, "files": files, "long": 60.0}, {"crop": "auto"}, daily.limits(), 2.0, 12.0)["span"]) / 2  # noqa: E731
    assert show([clip(12, 0, 20.0), clip(16, 30, 40.0)]) < 20
    assert show([clip(16, 30, 60.0)]) > 20, "one film that is the whole day already: its hour says nothing about a place in it"


def test_the_hour_is_the_usual_one_and_a_day_of_few_photos_takes_the_nearest(camera):
    for name in ("20261201_120000", "20261202_120500", "20261203_070000", "20261203_130000", "20261203_190000", "20261203_200000", "20261204_115000"):
        photo(camera["folder"], f"IMG_{name}.jpg", 120)
    found, _ = manydays.days_there(camera)
    at = manydays.usual([{"kind": "stills", "files": f} for f in found.values()])
    assert 12 <= at <= 12.2
    mat = {"kind": "stills", "files": found["2026-12-03"]}
    assert mat["files"][int(manydays._few(mat, daily.limits(), at)["span"][0])]["at"].hour == 13


def test_a_brighter_day_is_no_change_and_snow_is():
    grass = np.full((180, 320, 3), 95, np.uint8)
    grass[90:] = (40, 80, 110)
    snow = grass.copy()
    snow[90:] = 215
    assert manydays.differs(grass, np.clip(grass.astype(int) + 30, 0, 255).astype(np.uint8)) < 0.02 < manydays.CHANGED < manydays.differs(grass, snow)


def test_the_words_count_the_days_and_only_say_it_changed_when_it_did():
    what = manydays.checked({})
    said = lambda much: {manydays.line_for(what, "2026-12-10", "2026-12-30", much, True, random.Random(i))["ja"].replace("\n", "") for i in range(40)}  # noqa: E731
    assert all("21日" in x for x in said(True)) and "21日で、ここまで変わる。" in said(True) and "21日で、ここまで変わる。" not in said(False)
    english = manydays.line_for(what, "2026-12-10", "2026-12-30", False, False, random.Random(1))
    assert english["en"] == "" and "21 days" in english["ja"]
    own = manydays.checked({"line": {"ja": "庭が白くなるまで", "en": ""}})
    assert manydays.line_for(own, "2026-12-10", "2026-12-30", True, True, random.Random(1))["ja"] == "庭が白くなるまで"
    assert manydays.span_words("2026-12-10", "2026-12-30") == ("12月10日〜30日", "10–30 Dec 2026")
    assert manydays.span_words("2026-11-28", "2026-12-03") == ("11月28日〜12月3日", "28 Nov – 3 Dec 2026")
    assert manydays.span_words("2026-12-10", "2027-03-01") == ("2026年12月〜2027年3月", "Dec 2026 – Mar 2027")


def test_every_line_it_may_say_fits_the_screen():
    from studio.wording import fits_screen

    for ja, en in (*manydays._LINES, manydays._CHANGED):
        for text in (ja, en):
            assert fits_screen(daily._own_line({"ja": text.format(n=365)})["ja"])


def _made(camera, monkeypatch, tmp_path, what):
    """make() with the film really made, and the library and the draft left out."""
    from studio import ingest, library

    got = {}
    monkeypatch.setattr(ingest, "ingest", lambda *a, **k: None)
    monkeypatch.setattr(library, "scan", lambda: None)
    monkeypatch.setattr(daily, "reel", lambda cam, day, plan, shots, rng, many=None: got.update(day=day, plan=plan, shots=shots, many=many) or {"slug": "days-garden"})
    return manydays.make(camera["id"], what, lambda _: None, random.Random(4)), got


def _light(path, frame):
    import subprocess

    from studio.config import ffmpeg_bin

    raw = subprocess.run([str(ffmpeg_bin()), "-v", "error", "-ss", f"{(frame + 0.5) / daily.FPS:.4f}", "-i", str(path), "-vf", "crop=iw:ih/3:0:ih*2/3,scale=2:2,format=gray", "-frames:v", "1", "-f", "rawvideo", "-"], capture_output=True, stdin=subprocess.DEVNULL, check=True).stdout
    return raw[0]


def test_one_photo_a_day_becomes_a_film_in_order_and_a_black_day_is_left_out(camera, monkeypatch, tmp_path):
    monkeypatch.setattr(daily, "SIZE", (216, 384))
    monkeypatch.setattr(manydays, "stamp", lambda *a: None)  # drawn for the full size
    for i, light in enumerate((60, 85, 110, 3, 135, 160)):
        photo(camera["folder"], f"2026-12-0{i + 1}.jpg", light)
    r, got = _made(camera, monkeypatch, tmp_path, {"seconds": 20, "open": "start"})
    assert (r["state"], r["days"], r["of"], list(r["left"])) == ("made", 5, 6, ["2026-12-04"])
    a, b = got["shots"]
    lights = [_light(a[0], 5), _light(a[0], 280), _light(b[0], 290)]
    assert lights == sorted(lights) and lights[-1] - lights[0] > 60, "from the first day to the last"
    assert got["many"]["date"][0] == "12月1日〜6日" and got["day"] == "2026-12-06"
    r, got = _made(camera, monkeypatch, tmp_path, {"seconds": 20, "open": "end"})
    assert _light(got["shots"][0][0], 5) > 140 > _light(got["shots"][0][0], 130), "the last day first, then from the start"


def test_too_few_days_say_so(camera, monkeypatch, tmp_path):
    for i in range(3):
        photo(camera["folder"], f"2026-12-0{i + 1}.jpg", 120)
    r, _ = _made(camera, monkeypatch, tmp_path, {})
    assert r["state"] == "nothing" and r["code"] == "few" and "3 days" in r["why"]


def test_a_file_that_is_no_picture_does_not_push_the_days_apart(camera, monkeypatch):
    """31 Dec 2026, outside review: every day after it was shown one photo too early, under the wrong date."""
    monkeypatch.setattr(daily, "SIZE", (216, 384))
    monkeypatch.setattr(manydays, "stamp", lambda *a: None)
    for i, light in enumerate((60, 85, 110, 135, 160)):
        photo(camera["folder"], f"2026-12-0{i + 1}.jpg", light)
    (camera["folder"] / "2026-12-01_110000.jpg").write_text("<html>not found</html>")
    r, got = _made(camera, monkeypatch, None, {"seconds": 20, "open": "start"})
    f = manydays.shares(5, 20)
    lights = [_light(got["shots"][0][0], sum(f[:i]) + f[i] // 2) for i in range(3)]
    assert r["days"] == 5 and all(abs(a - b) < 6 for a, b in zip(lights, (60, 85, 110))), lights


def test_a_photo_stands_still_and_the_date_changes_in_the_middle_of_the_melt():
    w = manydays.holds([60, 60, 90], 1)
    assert len(w) == 210 and (w[0], w[30], w[90], w[-1]) == (0, 0, 1, 2)
    assert w[59] < 0.5 <= w[60] and w[119] < 1.5 <= w[120], "the picture turns on the frame the date does"
    assert (w[126:] == 2).all(), "the last day stays, and as long as its share"
    assert list(manydays.holds([30, 30], 3)[[5, 15, 25, 35]]) == [0, 1, 2, 3]


def test_a_day_that_cannot_be_read_any_more_ends_the_film(monkeypatch):
    """The drive went away: another day's picture must not stand under this day's date."""
    monkeypatch.setattr(daily, "_of_films", lambda mat, plan, n: (np.zeros(4, np.uint8) for _ in range(0 if plan["spans"][0][0] == 2 else n)))
    with pytest.raises(RuntimeError, match="timed out"):
        list(manydays.frames_of({"kind": "films"}, [(1, 2), (2, 3)], [3.0, 3.0], [10, 10], {}))


def test_films_give_every_day_exactly_its_frames(monkeypatch):
    """A film that ends early holds its last picture: the next day still starts on its own frame, with its own date."""
    monkeypatch.setattr(daily, "_of_films", lambda mat, plan, n: (np.full(4, plan["spans"][0][0], np.uint8) for _ in range(n - 3 if plan["spans"][0][0] == 2 else n + 5)))
    out = list(manydays.frames_of({"kind": "films"}, [(1, 2), (2, 3), (3, 4)], [1.0] * 3, [10, 10, 12], {}, lambda k, im: (k, int(im[0]))))
    assert [k for k, _ in out] == list(range(32)) and [d for _, d in out] == [1] * 10 + [2] * 10 + [3] * 12


def test_the_date_is_drawn_on_the_picture_and_changes_with_the_day():
    w, h = daily.SIZE
    mark = manydays.stamp(["2026-12-01", "2026-12-02"], [0, 30], True, False)
    grey = np.full(w * h * 3 // 2, 120, np.uint8)
    first, same, second = mark(0, grey), mark(29, grey), mark(30, grey)
    assert (first == same).all() and (first != second).any() and (grey == 120).all()
    top = first[:w * h].reshape(h, w)
    assert top.max() > 200 and (top[: int(h * 0.09)] == 120).all() and (top[int(h * 0.15):] == 120).all()
    colour = manydays.stamp(["2026-12-01"], [0], False, True)(0, np.full((h, w, 3), 120, np.uint8))
    assert colour.max() > 200


def test_the_draft_is_a_reel_that_keeps_the_rules(camera, tmp_path, monkeypatch):
    from studio import brand, projects, reels, wording

    monkeypatch.setattr(brand, "end_card", lambda: ("また明日", "See you tomorrow"))
    monkeypatch.setattr(projects, "save", lambda p: None)
    monkeypatch.setattr(projects, "load", lambda slug: None)
    monkeypatch.setattr(wording, "shot_facts", lambda rows: [])
    shots = [(tmp_path / f"garden-{k}.mp4", 12.0) for k in "ab"]
    for p, _ in shots:
        p.write_bytes(b"film")
    plan = {"speed": 1.0, "moves": 0.0, "light": 0.3, "cx": 0.5, "kind": "films", "own": True, "source": lambda: iter(())}
    many = {"line": {"ja": "同じ場所を、\n21日間。", "en": "One place, 21 days.", "from": "days"}, "date": ("12月10日〜30日", "10–30 Dec 2026"), "first": "2026-12-10", "days": ["2026-12-10", "2026-12-30"]}
    p = daily.reel({k: v for k, v in camera.items() if k != "folder"}, "2026-12-30", plan, shots, random.Random(3), many=many)
    assert reels.check_reel(p) == [] and p["slug"].startswith("days-garden") and p["kicker"] is None and p["posts"]["ja"].startswith("12月10日〜30日")
    for i in range(12):
        q = daily.reel({k: v for k, v in camera.items() if k != "folder"}, "2026-12-30", plan, shots, random.Random(i), many=many)
        assert q["grade"] == "natural" and q["ending"] != "card" and q["style"] != "lower"
    assert p["daily"]["first"] == "2026-12-10" and "2日分" in p["made"]["steer"]["whyJa"] and "source" not in p["daily"]
