"""Explainers without a photo library: a cover and an end with no picture, and an app's own screens (app:<kit>/<screen>)."""
import json

import pytest
from PIL import Image

from studio import explainer as ex
from studio import product


@pytest.fixture
def app(tmp_path, monkeypatch):
    monkeypatch.setattr(product, "HOME", tmp_path / "product")
    shot = tmp_path / "home.png"
    im = Image.new("RGB", (390, 844), (10, 20, 30))
    im.paste((250, 250, 250), (0, 0, 390, 100))
    im.save(shot)
    product.add_files({"files": [str(shot)], "app": "Quiet Notes"}, say=lambda *a, **k: None)
    return tmp_path


def script(*scenes):
    return {"slug": "quiet-notes-explained", "title": "Quiet Notes", "yt": "How it works.", "ig": "How it works.", "music": "off",
            "scenes": [{"kind": "cover", "sec": 4, "ja": "Notes that *wait*"}, *scenes, {"kind": "end", "sec": 4, "ja": "Try it"}]}


STEPS = {"kind": "steps", "sec": 8, "ja": "How it works", "steps": [{"ja": "Write"}, {"ja": "Forget"}]}


def check(s):
    return ex.check(s, facts={}, others=[])


def test_a_cover_and_an_end_need_no_picture():
    got = check(script(STEPS))
    assert got["ok"], got["errors"]
    assert got["media"] == []


def test_a_wrong_picture_is_still_refused():
    s = script(STEPS)
    s["scenes"][0]["src"] = "https://example.org/a.jpg"
    assert any("pictures come from the library" in e for e in check(s)["errors"])


def test_an_apps_own_screen_is_shown_whole(app):
    s = script({"kind": "screen", "sec": 8, "src": "app:quiet-notes/home", "ja": "Your *notes*"})
    got = check(s)
    assert got["ok"], got["errors"]
    name = ex._cut(ex.lib_rows(["app:quiet-notes/home"])["app:quiet-notes/home"], got["media"][0], app)
    with Image.open(app / name) as im:
        assert abs(im.width / im.height - 390 / 844) < 0.01, "nothing of the screen is cut off"


def test_a_cover_keeps_the_foot_of_an_app_picture(app):
    s = script(STEPS)
    s["scenes"][0]["src"] = "app:quiet-notes/home"
    m = check(s)["media"][0]
    with Image.open(app / ex._cut(ex.lib_rows([m["id"]])[m["id"]], m, app)) as im:
        assert im.size == (1080, 1920) and im.getpixel((540, 1900))[0] < 40


@pytest.mark.parametrize("ref", ["app:quiet-notes/nope", "app:other/home"])
def test_a_picture_that_is_not_there_is_said(app, ref):
    s = script({"kind": "screen", "sec": 8, "src": ref, "ja": "x"})
    assert any("is not a picture of an app here" in e for e in check(s)["errors"])


@pytest.mark.parametrize("ref", ["app:../../etc/passwd", "app:quiet-notes/../kit", "app:quiet-notes"])
def test_a_reference_cannot_leave_the_app(ref):
    assert ex.parse_lib(ref) is None


def test_a_store_picture_shows_the_app_and_not_the_posters_own_headline(app, monkeypatch):
    from studio import pictures

    kit = product.load_kit("quiet-notes")
    kit["screens"][0]["art"] = True
    product._write_kit(kit)
    row = ex.lib_rows(["app:quiet-notes/home"])["app:quiet-notes/home"]
    m = check(script({"kind": "screen", "sec": 8, "src": "app:quiet-notes/home", "ja": "Your *notes*"}))["media"][0]
    monkeypatch.setattr(pictures, "read", lambda files, lang="en": [{"screen": {"x": 0.1, "y": 0.25, "w": 0.8, "h": 0.75}}])
    with Image.open(app / ex._cut(row, m, app)) as im:
        assert abs(im.width / im.height - (0.8 * 390) / (0.75 * 844)) < 0.01 and max(im.getpixel((im.width // 2, 20))) < 60  # below the white band
    monkeypatch.setattr(pictures, "read", lambda files, lang="en": [{"screen": None}])
    assert ex._app_only(app / "home.png", (390, 844)) == (0, 0, 390, 844)
