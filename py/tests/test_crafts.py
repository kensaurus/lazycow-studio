"""
FILE: py/tests/test_crafts.py
PURPOSE: The art styles of cut-outs (studio.crafts): always the same result for the same picture, in the thing's own
         colours, unlike the photo and each other, and never a crash on a picture with nothing in it.
"""

from concurrent.futures import ThreadPoolExecutor

import cv2
import numpy as np
import pytest

from studio import crafts, scissors, trick
from test_scissors import table

ALL = sorted(crafts.CRAFTS)


@pytest.fixture(scope="module")
def plate():
    img = cv2.resize(table(), (1000, 1000))
    return img, scissors.outline(img)[0]


@pytest.mark.parametrize("craft", ALL)
def test_a_style_keeps_the_things_colour_and_changes_its_surface(plate, craft):
    img, points = plate
    got, edge = crafts.make(img, points, craft)
    again, _ = crafts.make(img, points, craft)
    assert got.shape == (1000, 1000, 3) and got.dtype == np.uint8 and (got == again).all()
    b, g, r = got[440:560, 460:600].reshape(-1, 3).mean(0)
    assert r > b + 40 and g > b + 20, "a yellow plate stays yellow"
    assert np.abs(got.astype(int) - img).mean() > 4
    assert len(edge) >= 3 and all(0 <= v <= 1 for p in edge for v in p)
    assert (edge == points) == (craft != "pixel")


def test_the_styles_are_not_alike(plate):
    made = [crafts.make(*plate, c)[0].astype(int) for c in ALL]
    assert min(np.abs(a - b).mean() for i, a in enumerate(made) for b in made[i + 1:]) > 4


@pytest.mark.parametrize("craft", ALL)
@pytest.mark.parametrize("grey", [0, 128, 255])
def test_an_empty_picture_and_a_tiny_thing_break_nothing(craft, grey):
    flat = np.full((400, 400, 3), grey, np.uint8)
    for points in (scissors.round_print(), [[0.5, 0.5], [0.501, 0.5], [0.5, 0.501]]):
        got, edge = crafts.make(flat, points, craft)
        assert got.shape == (1000, 1000, 3) and len(edge) >= 3


def test_paper_and_an_unknown_style_leave_the_photo_alone(plate):
    for craft in ("paper", "", "nobody"):
        got, edge = crafts.make(*plate, craft)
        assert got is plate[0] and edge is plate[1]


def test_the_outline_of_pixel_art_follows_its_blocks(plate):
    edge = crafts.blocks(plate[1])
    assert all(abs(v * crafts.BLOCKS - round(v * crafts.BLOCKS)) < 0.02 for p in edge for v in p), "every corner is a corner of a block"


def test_many_can_ask_for_the_same_new_picture_at_once(tmp_path, monkeypatch):
    """The page, the finder and a render at the same moment, and a film with one picture three times."""
    monkeypatch.setattr(trick, "DATA", tmp_path)
    whole = tmp_path / "whole.jpg"
    cv2.imencode(".jpg", table())[1].tofile(str(whole))
    row = {"id": 1, "path": str(whole), "kind": "photo"}
    for n in range(6):
        with ThreadPoolExecutor(6) as pool:
            got = list(pool.map(lambda _: trick.cutout(row, crop=(0.5, 0.5, 0.9 - n / 100), craft="pixel"), range(6)))
        assert len({str(g[0]) for g in got}) == 1 and all(g[1:] == got[0][1:] for g in got)
        assert cv2.imread(str(got[0][0])) is not None
    assert not list((tmp_path / "thumbs" / "cutouts").glob(".*")), "nothing half made is left"


def test_a_file_another_process_has_put_there_is_used(tmp_path):
    dest = tmp_path / "a.jpg"

    def write(part):
        part.write_bytes(b"mine")
        dest.write_bytes(b"theirs")

    trick.make_once(dest, write)
    assert dest.read_bytes() == b"theirs" and [p.name for p in tmp_path.iterdir()] == ["a.jpg"]
    with pytest.raises(PermissionError):
        trick.make_once(tmp_path / "b.jpg", lambda part: (_ for _ in ()).throw(PermissionError("full")))


def test_a_films_style_reaches_its_pictures_and_its_sounds(tmp_path, monkeypatch):
    monkeypatch.setattr(trick, "DATA", tmp_path)
    whole = tmp_path / "whole.jpg"
    cv2.imencode(".jpg", cv2.resize(table(), (1440, 1440)))[1].tofile(str(whole))
    have, lib = {1: {"file": str(whole), "w": 1440, "h": 1440}}, {1: {"id": 1, "path": str(whole), "kind": "photo"}}
    files = set()
    for craft in ("paper", *ALL):
        film = {"trick": "collage", "scenes": [{"kind": "part", "ja": "皿", "src": "lib:1", "sec": 2}], "mix": {"craft": craft}}
        first, second = (trick.rough(film, have, lib) for _ in range(2))
        assert first["mix"]["craft"] == craft and first["parts"] == second["parts"], "made once, then kept"
        files.add(first["parts"][0]["src"])
    assert len(files) == 5
    t = trick.timing({"trick": "collage", "scenes": [{"kind": "part", "ja": "皿", "src": "lib:1", "sec": 2}] * 3}, [])
    assert len({tuple(c["sound"] for c in trick.cues("collage", t, craft)) for craft in ("paper", *ALL)}) == 5
