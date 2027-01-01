"""studio.daily: a camera's day becomes one draft, or says why it does not. Pictures are drawn here; nothing is rendered."""
import random
from datetime import datetime

import numpy as np
import pytest

from studio import daily, keep


@pytest.fixture
def data(tmp_path, monkeypatch):
    d = tmp_path / "data"
    d.mkdir()
    for m in (daily, keep):
        monkeypatch.setattr(m, "DATA", d)
    monkeypatch.setattr(keep, "FILE", d / "keep.json")
    monkeypatch.setattr(daily, "unseen", lambda ident: [])
    return d


@pytest.fixture
def folder(tmp_path):
    c = tmp_path / "Garden"
    c.mkdir()
    return c


def scene(k, light=110, moves=True):
    """A small camera picture: a textured hill under a sky that drifts to the right."""
    rng = np.random.default_rng(1)
    im = np.clip(rng.normal(light, 26, (daily.H, daily.W, 3)), 0, 255)
    if moves:
        sky = light + 60 * np.sin((np.arange(daily.W) - 5 * k) / 14)
        im[:100] = np.clip(sky, 0, 255)[None, :, None]
    return im.astype(np.uint8)


def day_of(pictures):
    return {"at": np.arange(len(pictures), dtype=float), "pictures": np.stack(pictures)}


BLACK = np.zeros((daily.H, daily.W, 3), np.uint8)


def chosen(pictures, **camera):
    lim = daily.limits({})
    s = day_of(pictures)
    mat = {"kind": "stills", "own": False, "long": len(pictures), "files": [{"long": 1.0}] * len(pictures)}
    return daily.choose(s, daily.judge(s, lim), mat, {**daily.CAMERA, **camera}, lim, lambda a, b: None)


def test_the_night_is_left_out_and_the_day_is_used():
    plan = chosen([BLACK] * 60 + [scene(k) for k in range(170)] + [BLACK] * 60)
    assert plan["bad"]["black"] == 120 and plan["seconds"] == 24
    assert all(59 < a and b < 230 for a, b in plan["spans"])  # no black still inside


def test_a_day_with_nothing_to_show_says_what_was_wrong():
    for pictures, code in (([BLACK] * 200, "black"), ([scene(0, moves=False)] * 200, "frozen"), ([scene(k) for k in range(20)], "little")):
        with pytest.raises(daily.Nothing) as e:
            chosen(pictures)
        assert e.value.code == code


def test_the_crop_goes_where_things_move_unless_the_person_set_it():
    right = []
    for k in range(200):
        im = scene(0, moves=False)
        y = 40 + (k * 9) % 80
        im[y:y + 30, 235:300] = 230
        right.append(im)
    assert chosen(right)["cx"] > 0.6
    with pytest.raises(daily.Nothing) as e:  # on the left of this picture nothing happens, and it says so
        chosen(right, crop="left")
    assert e.value.code == "still"
    assert chosen([scene(k) for k in range(200)], crop="left")["cx"] == 0.0


def test_a_camera_is_off_until_it_is_turned_on_and_checked(data, folder):
    row = daily.save({"from": str(folder)})["camera"]
    assert (row["id"], row["on"], row["since"], row["crop"]) == ("garden", False, None, "auto")
    assert daily.due(datetime(2026, 12, 27, 21)) == []
    assert daily.save({"id": "garden", "on": True, "crop": "left", "hour": 7})["camera"]["since"]
    for bad in ({"id": "garden", "hour": 24}, {"id": "garden", "crop": "up"}, {"id": "garden", "seconds": 90}, {"from": str(folder / "none")}, {"from": str(data)},
                {"from": "-x"}, {"from": "\\\\server\\share"}, {"limits": {"nothing": 1}}, {"limits": {"dark": True}}, {}):
        with pytest.raises(ValueError):
            daily.save(bad)
    assert daily.cameras()[0]["hour"] == 7  # a refused change changes nothing
    assert daily.save({"limits": {"waiting": 5}})["limits"]["waiting"] == 5
    assert daily.save({"limits": {"waiting": None}})["limits"]["waiting"] == daily.LIMITS["waiting"][0]
    assert daily.remove("garden") == {"removed": 1} and daily.cameras() == []


def test_the_day_is_the_one_that_is_over():
    assert daily.last_day(20, datetime(2026, 12, 27, 20, 1)) == "2026-12-27"
    assert daily.last_day(20, datetime(2026, 12, 27, 19, 59)) == "2026-12-26"
    assert daily.last_day(7, datetime(2026, 12, 27, 8)) == "2026-12-26"


@pytest.mark.parametrize(("name", "day", "clock"), [
    ("2026-12-27.mp4", "2026-12-27", None),
    ("IMG_20261227_063015.jpg", "2026-12-27", "06:30:15"),
    ("Door-2026-12-27T06-20-00.mp4", "2026-12-27", "06:20:00"),
    ("20261227/cam1_061500.jpg", "2026-12-27", "06:15:00"),
    ("2026/12/27/06-30.mp4", "2026-12-27", "06:30:00"),
    ("clip-0042.mp4", None, None),
    ("20269999.jpg", None, None),
])
def test_the_day_and_the_hour_are_read_from_the_name(name, day, clock):
    assert daily.when_named(name) == (day, clock)


def test_only_days_since_it_was_turned_on_are_due_and_too_many_drafts_stop_it(data, folder, monkeypatch):
    monkeypatch.setattr(daily, "_now", lambda: datetime(2026, 12, 26, 12))
    daily.save({"from": str(folder), "on": True})
    late = datetime(2026, 12, 28, 21)
    assert [d["day"] for d in daily.due(late)] == ["2026-12-28", "2026-12-27", "2026-12-26"]
    daily.note("garden", "2026-12-27", state="made", slug="day-garden-261227")
    daily.note("garden", "2026-12-28", state="nothing", code="still", why="nothing moved")
    assert [d["day"] for d in daily.due(late)] == ["2026-12-28", "2026-12-26"]  # films can come late: a day with nothing is asked again
    monkeypatch.setattr(daily, "unseen", lambda ident: ["a", "b", "c"])
    assert daily.due(late) == []


def test_a_day_without_films_makes_nothing_says_so_and_is_not_read_twice(data, folder, monkeypatch):
    daily.save({"from": str(folder)})
    out = daily.make("garden", "2026-12-27", say=lambda _: None)
    assert (out["state"], out["code"]) == ("nothing", "empty")
    monkeypatch.setattr(daily, "_made", lambda *a: pytest.fail("the same empty day was read again"))
    assert daily.make("garden", "2026-12-27", say=lambda _: None)["same"] is True


def test_a_day_that_breaks_is_noted_and_the_error_goes_on(data, folder, monkeypatch):
    daily.save({"from": str(folder)})

    def broken(*a):
        raise OSError("the disk went away")

    monkeypatch.setattr(daily, "_made", broken)
    with pytest.raises(OSError):
        daily.make("garden", "2026-12-27", say=lambda _: None)
    assert daily.view()["cameras"][0]["runs"][0]["state"] == "failed"


def test_a_kept_camera_is_offered_and_turned_on_by_its_place(data, tmp_path):
    camera = tmp_path / "far"
    camera.mkdir()
    keep.add(str(camera), label="Sky camera")
    (data / "imports" / "sky-camera").mkdir(parents=True)
    row = daily.view()["cameras"][0]
    assert (row["id"], row["from"], row["new"], row["on"]) == ("sky-camera", "keep:sky-camera", True, False)
    daily.save({"from": "keep:sky-camera", "on": True})
    rows = daily.view()["cameras"]
    assert len(rows) == 1 and rows[0]["on"] and "new" not in rows[0]


def test_the_reel_is_cut_in_two_parts_the_rules_allow():
    from studio import reels

    lo, hi = daily.seconds_range()
    for s in (lo, 24, 25.5, hi):
        parts = daily.halves(s)
        assert sum(parts) == s and all(p * 2 == int(p * 2) and p <= reels.SHOT_MAX[daily.VARIANT] for p in parts)


def test_the_crop_is_upright_inside_the_picture_and_where_it_was_put():
    for w, h in ((1920, 1080), (1280, 720), (1440, 1080), (1080, 1920), (1000, 1000)):
        for cx in (0.0, 0.5, 1.0):
            cw, ch, x, y = daily.crop_box(w, h, cx)
            assert 0 <= x and x + cw <= w and 0 <= y and y + ch <= h and abs(cw / ch - 9 / 16) < 0.01, (w, h, cx)
    assert daily.crop_box(1920, 1080, 0.0)[2] < daily.crop_box(1920, 1080, 1.0)[2]


def test_an_edge_that_is_cut_off_is_in_no_part_of_the_film():
    """31 Dec 2026: a camera's own cut left a strip of smeared lines at the side, and its clock stood beside it."""
    trim = {"left": 5, "top": 10, "right": 0, "bottom": 0}
    for w, h in ((1920, 1080), (1080, 1920), (1000, 1000)):
        for cx in (0.0, 0.5, 1.0):
            cw, ch, x, y = daily.crop_box(w, h, cx, trim)
            assert x >= w * 0.05 and y >= h * 0.10 and x + cw <= w and y + ch <= h and abs(cw / ch - 9 / 16) < 0.01, (w, h, cx)
            assert daily.crop_box(w, h, cx, None) == daily.crop_box(w, h, cx) == daily.crop_box(w, h, cx, dict.fromkeys(trim, 0))
    im = np.full((200, 100, 3), 90, np.uint8)
    im[:, :5] = im[:20] = 255
    assert daily.inner(im, trim).max() == 90 and daily.inner(im, None) is im
    assert daily.cut_edges(None) == "" and daily.cut_edges(trim).startswith("crop=")


def test_the_edges_are_saved_with_the_camera_and_checked(data, folder):
    row = daily.save({"from": str(folder)})["camera"]
    assert row["trim"] == {"left": 0, "top": 0, "right": 0, "bottom": 0}
    assert daily.save({"id": row["id"], "trim": {"left": 4}})["camera"]["trim"] == {"left": 4, "top": 0, "right": 0, "bottom": 0}
    for bad in ({"left": 41}, {"left": -1}, {"left": "4"}, {"side": 4}, 4, {"top": True}):
        with pytest.raises(ValueError):
            daily.save({"id": row["id"], "trim": bad})
    assert daily.cameras()[0]["trim"]["left"] == 4


def test_one_frame_saved_twice_is_no_frozen_camera():
    assert daily._in_a_row(np.array([0, 1, 1, 0, 1, 1, 1, 0], bool), 3).tolist() == [False] * 4 + [True] * 3 + [False]


def test_the_date_is_the_films_own_in_both_languages():
    assert daily.date_words("2026-12-27") == ("12月27日", "27 Dec 2026")


def test_a_persons_long_line_is_broken_to_fit_the_screen(data, folder):
    from studio.wording import fits_screen

    row = daily.save({"from": str(folder), "line": {"ja": "A quiet winter day above the old garden", "en": ""}})["camera"]
    assert "\n" in row["line"]["ja"] and fits_screen(row["line"]["ja"])


def test_the_draft_keeps_the_rules_and_both_shots_look_alike(data, tmp_path, monkeypatch):
    from studio import brand, projects, reels, wording

    saved = []
    monkeypatch.setattr(brand, "end_card", lambda: ("また明日", "See you tomorrow"))  # not the brand of whoever runs the test
    monkeypatch.setattr(projects, "save", saved.append)
    monkeypatch.setattr(projects, "load", lambda slug: None)
    monkeypatch.setattr(wording, "shot_facts", lambda rows: [])
    shots = [(tmp_path / f"garden_20261227_063000-1{k}.mp4", 12.0) for k in "ab"]
    for p, _ in shots:
        p.write_bytes(b"film")
    camera = {**daily.CAMERA, "id": "garden", "label": "Garden", "line": {"ja": "庭の一日", "en": "A day in the garden"}}
    plan = {"speed": 8.0, "moves": 4.2, "light": 0.4, "cx": 0.5, "kind": "films", "own": False}
    p = daily.reel(camera, "2026-12-27", plan, shots, random.Random(3))
    assert saved == [p] and reels.check_reel(p) == []
    assert (p["slug"], p["kicker"]["ja"], p["beats"][0]["ja"], p["captureDay"]) == ("day-garden-261227", "12月27日", "庭の一日", "2026-12-27")
    assert [x["push"] for x in p["shots"]] == [0.0, 0.0]
    assert p["colorMatch"] is False and p["stabilize"] == "off" and p["made"]["by"] == "auto"
    assert p["beats"][-1]["endSec"] == 24.0  # the words end with the picture
    alone = daily.reel({**camera, "line": {"ja": "", "en": ""}}, "2026-12-27", plan, shots, random.Random(3))
    assert alone["beats"][0]["ja"] == "12月27日" and alone["kicker"] is None  # no approved line fits: the date alone
    monkeypatch.setattr(brand, "end_card", lambda: ("See you tomorrow", ""))  # a studio that writes in English
    assert daily.reel({**camera, "line": {"ja": "", "en": ""}}, "2026-12-27", plan, shots, random.Random(3))["beats"][0]["ja"] == "27 Dec 2026"


def test_an_approved_line_is_used_only_when_the_film_shows_what_it_is_about(data, monkeypatch):
    from studio import wording

    def line(ja, en):
        return {"kind": "hook", "ja": ja, "en": en, "status": "approved", "topics": sorted(wording.topics_of(ja))}

    monkeypatch.setattr(wording, "bank", lambda: [line("来る前に、\n買い物を。", "Do your shopping before you come."), line("暗いからこそ、\n上を向く。", "Dark at night. So you look up."),
                                                  line("知らずに来ると、\n困ること。", "What catches you out."), line("この景色がある。", "This view exists.")])
    monkeypatch.setattr(wording, "usage", dict)
    noon = {"season": "winter", "tod": "day", "tags": {"mountains", "snow"}, "built": False}
    got = {daily.words(daily.CAMERA, [noon, noon], random.Random(i), "x")["ja"] for i in range(20)}
    assert got == {"この景色がある。"}
    for facts in ([], [None, noon], [{**noon, "tags": {"kitchen"}}] * 2):  # not known, or something else: the date alone
        assert daily.words(daily.CAMERA, facts, random.Random(1), "x")["from"] == "date"


def test_the_second_file_comes_in_over_the_same_moments(tmp_path):
    """The two files are cut from one film: at the join both show the same frames (src/Story.tsx lays the next shot over the last frames: shared/looks.json "overlap")."""
    import json
    import subprocess

    from studio.config import ROOT, ffmpeg_bin


    assert json.loads((ROOT / "shared" / "looks.json").read_text(encoding="utf-8"))["overlap"]["other"] == daily.JOIN
    import cv2

    files = []
    for i in range(80):  # stills that get lighter one by one: the light tells the moment
        path = tmp_path / f"{i:03d}.png"
        cv2.imwrite(str(path), np.full((96, 54, 3), 30 + 2 * i, np.uint8))
        files.append({"path": path, "long": 1.0, "size": (54, 96)})
    mat = {"kind": "stills", "files": files, "long": 80.0, "own": False}
    outs = [(tmp_path / "a.mp4", 1.5), (tmp_path / "b.mp4", 1.5)]
    daily.film(mat, {"spans": [(0.0, 80.0)], "speed": 20.0, "cx": 0.5}, outs, 9e9, lambda _: None)

    def light(path, frame):
        raw = subprocess.run([str(ffmpeg_bin()), "-v", "error", "-i", str(path), "-vf", f"select=eq(n\\,{frame}),scale=2:2,format=gray", "-frames:v", "1", "-f", "rawvideo", "-"], capture_output=True, check=True).stdout
        return raw[0]

    at = int(1.5 * daily.FPS)
    assert light(outs[0][0], at) - light(outs[0][0], at - daily.JOIN) > 4, "the light changes over the join"
    for k in (0, daily.JOIN, 20):
        assert abs(light(outs[0][0], at - daily.JOIN + k) - light(outs[1][0], k)) <= 2
