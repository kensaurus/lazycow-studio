"""
FILE: py/tests/test_scissors.py
PURPOSE: Cutting the main thing out of a picture (studio.scissors): one clear thing is cut along its edge, the same way
         every time, and a picture with nothing to cut becomes a round print and never a broken shape.
"""

import cv2
import numpy as np
import pytest

from studio import scissors, trick


def table(thing=True, size=(360, 360)):
    """A yellow plate on a dark table with some grain."""
    r = np.random.default_rng(3)
    img = np.clip(np.full((*size, 3), (52, 60, 70), np.int16) + r.integers(-9, 9, (*size, 3)), 0, 255).astype(np.uint8)
    if thing:
        cv2.ellipse(img, (190, 180), (95, 70), 20, 0, 360, (60, 200, 235), -1)
    return img


def test_one_thing_is_cut_along_its_edge_and_always_the_same():
    points, sure = scissors.outline(table())
    assert sure >= scissors.SURE and 5 <= len(points) <= 60, "few enough corners to look cut by hand"
    mask, want = np.zeros((360, 360), np.uint8), np.zeros((360, 360), np.uint8)
    cv2.fillPoly(mask, [(np.array(points) * 360).astype(np.int32)], 1)
    cv2.ellipse(want, (190, 180), (95, 70), 20, 0, 360, 1, -1)
    assert (mask & want).sum() / (mask | want).sum() > 0.9
    assert scissors.outline(table()) == (points, sure)


@pytest.mark.parametrize("img", [None, np.zeros((10, 10, 3), np.uint8), np.full((200, 200, 3), 128, np.uint8), table(thing=False)])
def test_nothing_to_cut_is_a_round_print(img, tmp_path):
    file = tmp_path / "a.png"
    if img is not None:
        cv2.imencode(".png", img)[1].tofile(str(file))
    got = scissors.shape_of(file)
    assert got == scissors.round_print()
    assert all(0 <= v <= 1 for p in got for v in p)


def test_a_thing_that_runs_out_of_the_picture_is_not_cut():
    img = table(thing=False)
    cv2.rectangle(img, (0, 150), (360, 360), (60, 200, 235), -1)
    got = scissors.outline(img)
    assert got is None or got[1] < scissors.SURE


def test_a_file_and_a_piece_of_it(tmp_path):
    file = tmp_path / "写真.jpg"  # not every folder is written in Latin letters
    wide = np.concatenate([table(thing=False), table()], 1)
    cv2.imencode(".jpg", wide)[1].tofile(str(file))
    points, sure = scissors.of_file(file, (360, 0, 360, 360))
    assert sure >= scissors.SURE and scissors.shape_of(file, (360, 0, 360, 360)) == points
    assert scissors.of_file(tmp_path / "gone.jpg") is None and scissors.of_file(None) is None
    assert scissors.shape_of(tmp_path / "gone.jpg") == scissors.round_print()


@pytest.fixture
def kept(tmp_path, monkeypatch):
    """Cut-outs go to a folder of this test."""
    monkeypatch.setattr(trick, "DATA", tmp_path / "data")
    return tmp_path


def film(*srcs):
    return {"trick": "collage", "mix": {"craft": "paper"}, "scenes": [{"kind": "part", "ja": "皿", "src": s, "sec": 2} for s in srcs]}


def test_the_rough_shows_the_films_own_cut_out_and_not_the_small_copys(kept):
    whole, small = kept / "whole.jpg", kept / "small.jpg"
    cv2.imencode(".jpg", cv2.resize(table(), (1440, 1440)))[1].tofile(str(whole))
    cv2.imencode(".jpg", table(thing=False))[1].tofile(str(small))  # the small copy would give a round print
    row = {"id": 1, "path": str(whole), "kind": "photo"}
    file, points, sure = trick.cutout(row)
    part = trick.rough(film("lib:1"), {1: {"file": str(small), "w": 360, "h": 360}}, {1: row})["parts"][0]
    assert sure and part["src"] == str(file) and part["cut"] == points != scissors.round_print()
    assert part["whole"]["src"] == str(small), "the picture picker still shows the whole picture"


def test_a_clip_gives_the_picture_its_part_starts_with(kept):
    clip = kept / "a.avi"
    out = cv2.VideoWriter(str(clip), cv2.VideoWriter_fourcc(*"MJPG"), 10, (360, 360))
    for k in range(40):
        out.write(table(thing=k >= 20))
    out.release()
    row = {"id": 2, "path": str(clip), "kind": "video", "duration": 4.0}
    assert not trick.cutout(row, 0.0)[2] and trick.cutout(row, 3.0)[2]
    parts = trick.rough(film("lib:2@0+1", "lib:2@3+1"), {2: {"file": str(clip), "w": 360, "h": 360}}, {2: row})["parts"]
    assert parts[0]["cut"] == scissors.round_print() != parts[1]["cut"]


def test_a_rough_without_its_original_plays_with_the_small_copy(kept):
    small = kept / "small.jpg"
    cv2.imencode(".jpg", table())[1].tofile(str(small))
    have = {1: {"file": str(small), "w": 360, "h": 360}}
    part = trick.rough(film("lib:1"), have, {1: {"id": 1, "path": str(kept / "unplugged.jpg"), "kind": "photo"}})["parts"][0]
    assert part["src"] == str(small) and part["cut"] == scissors.shape_of(small)
    assert "cut" not in trick.rough({**film("lib:1"), "trick": "capsule"}, have)["parts"][0]
