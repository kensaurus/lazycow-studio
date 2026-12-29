"""Explainers without a photo library: a cover and an end with no picture, and an app's own screens (app:<kit>/<screen>)."""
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


def test_a_computers_screen_behind_a_cover_is_shown_whole(app):
    shot = app / "desk.png"
    im = Image.new("RGB", (1440, 900), (240, 240, 240))
    im.paste((200, 0, 0), (0, 0, 60, 900))
    im.paste((0, 0, 200), (1380, 0, 1440, 900))
    im.save(shot)
    product.add_files({"files": [str(shot)], "app": "Quiet Notes"}, say=lambda *a, **k: None)
    s = script(STEPS)
    s["scenes"][0]["src"] = "app:quiet-notes/desk"
    m = check(s)["media"][0]
    with Image.open(app / ex._cut(ex.lib_rows([m["id"]])[m["id"]], m, app)) as im:
        assert im.size == (1080, 1920)
        left, right = im.getpixel((60, 960)), im.getpixel((1020, 960))
    assert left[0] > 150 and left[2] < 80 and right[2] > 150 and right[0] < 80, "both edges of the screen are there"


def test_an_app_screen_behind_words_is_marked_so_the_drawing_puts_it_out_of_focus(app, monkeypatch):
    monkeypatch.setattr(ex, "PUBLIC", app / "public")
    behind = {"kind": "type", "sec": 3, "ja": "Nobody *reads* them", "src": "app:quiet-notes/home"}
    shown = {"kind": "screen", "sec": 8, "src": "app:quiet-notes/home", "ja": "Your *notes*"}
    s = script(behind, shown)
    s["scenes"][0]["src"] = "app:quiet-notes/home"
    props, _ = ex.stage(s, sound=False)
    assert [bool(x.get("screenshot")) for x in props["scenes"]] == [True, True, False, False], "a screen shown for itself stays sharp"


def test_the_preview_is_staged_with_its_captions_and_without_sound(app, monkeypatch):
    """Preview frames stages a script without sound: the captions stand there too, and nothing may need the voice."""
    monkeypatch.setattr(ex, "PUBLIC", app / "public")
    drawn = {"kind": "draw", "sec": 5, "ja": "*Look*", "say": "Look at this. It rolls away.", "sky": "day", "ground": "grass", "things": [{"is": "mug", "x": 50, "y": 60, "do": "bob"}]}
    s = script(drawn, STEPS)
    props, audio = ex.stage(s, sound=False)
    assert audio == {} and "voice" not in props
    assert [x["text"] for x in props["subs"]][:1] == ["Look at this."]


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


def test_a_word_scene_may_have_a_picture_behind_it(app):
    s = script(STEPS, *({"kind": k, "sec": 3, "ja": "It *waits*", "src": "app:quiet-notes/home", **more} for k, more in (("type", {}), ("quote", {}), ("number", {"value": 3}))))
    got = check(s)
    assert [m["scene"] for m in got["media"]] == [2, 3, 4] and {m["shape"] for m in got["media"]} == {"full"}
    del s["scenes"][2]["src"]
    assert [m["scene"] for m in check(s)["media"]] == [3, 4]
    drawn = ({**STEPS, "sec": 4}, {"kind": "myth", "sec": 4, "ja": "Notes", "myth": {"ja": "They shout"}, "fact": {"ja": "They wait"}},
             {"kind": "compare", "sec": 4, "ja": "Notes", "left": {"value": "one", "ja": "a day"}, "right": {"value": "two", "ja": "a night"}})
    got = check(script(STEPS, *({**d, "src": "app:quiet-notes/home"} for d in drawn)))
    assert [m["scene"] for m in got["media"]] == [2, 3, 4], got["errors"]


def test_the_apps_own_name_on_the_end_is_no_second_ask_and_does_not_open_the_script(app):
    s = script({"kind": "screen", "sec": 8, "src": "app:quiet-notes/home", "ja": "Your *notes*"})
    s["scenes"][-1]["lines"] = ["Quiet Notes", "App Store"]
    marks = lambda: {p["id"]: p["verdict"] for p in check(s)["pull"]["parts"]}
    assert marks()["press"] == "ok" and marks()["brand"] == "ok"
    s["scenes"][0]["ja"] = "Quiet Notes *waits*"
    assert marks()["brand"] == "look"
    s["scenes"][-1]["lines"] = ["Another app", "App Store"]
    assert marks()["press"] == "look"
