"""What the studio sees in an app's picture (studio.pictures): the cards and buttons worth a close-up, and a record kept
beside the picture so it is studied once."""
from __future__ import annotations

import json

import pytest
from PIL import Image, ImageDraw

from studio import pictures

W, H = 640, 1386
CARD, BUTTON, BLANK = (60, 120, 580, 420), (120, 560, 520, 660), (60, 800, 580, 1080)


@pytest.fixture
def shot(tmp_path, monkeypatch):
    """A made-up screen: a card with a drawing on it, a button with a word, and an empty box."""
    monkeypatch.setattr(pictures, "words_in", lambda paths, lang="en": {})  # Windows' reader is not what is tested here
    im = Image.new("RGB", (W, H), "#f4f4f6")
    d = ImageDraw.Draw(im)
    d.rectangle(CARD, fill="#fc5c4e")
    for i in range(5):
        d.ellipse((100 + 85 * i, 170, 165 + 85 * i, 235), fill="#ffe600")
        d.rectangle((100 + 85 * i, 290, 160 + 85 * i, 370), fill="#1234aa")
    d.rectangle(BUTTON, fill="#1234aa")
    for i in range(6):
        d.rectangle((200 + 40 * i, 590, 224 + 40 * i, 630), fill="#ffffff")
    d.rectangle(BLANK, fill="#e2e2ea", outline="#9a9aa8", width=3)
    f = tmp_path / "s-home-after.png"
    im.save(f)
    return f


def _on(piece: dict, box: tuple) -> float:
    """How much two boxes share, 0..1."""
    a = (piece["x"] * W, piece["y"] * H, (piece["x"] + piece["w"]) * W, (piece["y"] + piece["h"]) * H)
    ix, iy = max(0, min(a[2], box[2]) - max(a[0], box[0])), max(0, min(a[3], box[3]) - max(a[1], box[1]))
    size = lambda b: (b[2] - b[0]) * (b[3] - b[1])  # noqa: E731
    return ix * iy / (size(a) + size(box) - ix * iy)


def test_a_card_and_a_button_are_pieces_and_an_empty_box_is_not(shot):
    got = pictures.read([(shot, False)])[0]
    assert any(_on(p, CARD) > 0.85 for p in got["pieces"]) and any(_on(p, BUTTON) > 0.85 for p in got["pieces"])
    assert not any(_on(p, BLANK) > 0.3 for p in got["pieces"])
    assert got["screen"] == {"x": 0.0, "y": 0.0, "w": 1.0, "h": 1.0, "cut": False} and got["headline"] == []
    assert set(pictures.PLAIN) <= set(got), "a picture that could not be studied has every field one that was has"
    assert any(pictures.np.abs(pictures.np.array([int(c[i:i + 2], 16) for i in (1, 3, 5)]) - (252, 92, 78)).max() < 25 for c in got["colors"])


def test_the_screen_inside_a_store_picture_is_found(tmp_path, monkeypatch):
    monkeypatch.setattr(pictures, "words_in", lambda paths, lang="en": {})
    im = Image.new("RGB", (640, 1386), "#fc5c4e")
    d = ImageDraw.Draw(im)
    d.rectangle((90, 380, 550, 1386), fill="#0b0b0e")  # a phone that runs off the foot
    d.rectangle((106, 396, 534, 1386), fill="#ffffff")
    d.rectangle((140, 500, 500, 700), fill="#22aa66")
    f = tmp_path / "s-store-1-after.png"
    im.save(f)
    s = pictures.read([(f, True)])[0]["screen"]
    assert abs(s["x"] * 640 - 106) < 8 and abs(s["w"] * 640 - 428) < 12 and abs(s["y"] * 1386 - 396) < 8 and s["cut"]


def test_a_picture_is_studied_once_until_it_or_the_studio_changes(shot, monkeypatch):
    looked = []
    real = pictures.look
    monkeypatch.setattr(pictures, "look", lambda path, lines, art: looked.append(path.name) or real(path, lines, art))
    first = pictures.read([(shot, False)])[0]
    side = shot.with_name("s-home-after.look.json")
    assert json.loads(side.read_text(encoding="utf-8")) == first
    assert pictures.read([(shot, False)])[0] == first and len(looked) == 1
    monkeypatch.setattr(pictures, "VERSION", pictures.VERSION + 1)  # the studio learned to look better
    assert pictures.read([(shot, False)])[0]["v"] == first["v"] + 1 and len(looked) == 2
    Image.new("RGB", (640, 1386), "#101010").save(shot)  # another picture under the same name
    assert pictures.read([(shot, False)])[0]["pieces"] == [] and len(looked) == 3
