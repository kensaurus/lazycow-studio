"""An app film's settings, its earlier videos and the person's own files and voice (studio.product, studio.film)."""
from __future__ import annotations

import json
import shutil
import subprocess

import pytest
from PIL import Image

from studio import film, pictures, product, voice
from studio.config import ffmpeg_bin

quiet = {"say": lambda *a, **k: None}


@pytest.fixture
def kit(tmp_path, monkeypatch):
    """An app with one screenshot of its own, in an empty library, on a computer with no voices and no word reader."""
    monkeypatch.setattr(product, "HOME", tmp_path / "product")
    monkeypatch.setattr(pictures, "words_in", lambda paths, lang="en": {})
    monkeypatch.setattr(voice, "_installed", lambda: ())
    f = _picture(tmp_path / "Home.png", 390, 844)
    return product.HOME / product.add_files({"files": [str(f)], "app": "Demo", "tagline": "A party in one roll"}, **quiet)["name"]


def _picture(dest, w: int, h: int, color="#3366aa"):
    Image.new("RGB", (w, h), color).save(dest)
    return dest


def _made(home, pid: str, when: str, body: bytes = b"video") -> None:
    """A finished video of one format, as product.build leaves it."""
    (home / "renders").mkdir(exist_ok=True)
    (home / "renders" / f"{pid}.mp4").write_bytes(body)
    (home / "renders" / f"{pid}.json").write_text(json.dumps({"preset": pid, "seconds": 14.0, "made": when, "ok": True, "file": "C:/x.mp4"}), encoding="utf-8")


def _edit(**want) -> dict:
    return product.edit_kit({"name": "demo", "film": want})


# ---------- settings ----------

@pytest.mark.parametrize("want, words", [
    ("loud", "film must be an object"),
    ({"tempo": 3}, "film.tempo is not a setting"),
    ({"take": -1}, "film.take must be a number from 0 to 9999"),
    ({"take": True}, "film.take must be a number"),
    ({"length": "long"}, "film.length must be one of short, full"),
    ({"music": "no-such-track.mp3"}, "film.music must be auto (made for this film), off, or the id of a track"),
    ({"musicVolume": 0}, "film.musicVolume must be a number from 0.1 to 1"),
    ({"effects": "loud"}, "film.effects must be one of full, soft, off"),
    ({"voice": "robot"}, "film.voice.kind must be one of off, computer, own"),
    ({"voice": {"kind": "own", "speed": 9}}, "film.voice.speed must be a number from 0.6 to 1.6"),
    ({"look": "nice"}, "film.look must be an object of parts"),
    ({"look": {"opening": "explosion"}}, "film.look.opening must be one of burst, pile"),
])
def test_a_wrong_setting_is_refused_in_a_plain_sentence_and_nothing_is_saved(kit, want, words):
    before = (kit / "kit.json").read_text(encoding="utf-8")
    with pytest.raises(product.KitError) as e:
        product.edit_kit({"name": "demo", "film": want})
    assert words in str(e.value) and e.value.status == 400
    assert (kit / "kit.json").read_text(encoding="utf-8") == before


def test_good_settings_are_saved_and_what_is_not_named_stays(kit):
    _edit(length="full", music="off", effects="soft", voice={"kind": "own", "speed": 1.2}, look={"opening": "type", "song": "glass"})
    got = _edit(musicVolume=0.4, voice={"volume": 0.5}, look={"song": "auto"})["filmSettings"]
    assert got == {"take": 0, "length": "full", "look": {"opening": "type"},
                   "sound": {"music": "off", "musicVolume": 0.4, "effects": "soft", "voice": {"kind": "own", "id": "", "speed": 1.2, "volume": 0.5, "say": {}}}}
    assert product.plan(product.load_kit("demo"), "social-9x16")["film"]["shots"][0]["stage"] == "type"


def test_a_new_look_or_sound_keeps_the_finished_videos_and_new_words_put_them_away(kit):
    _made(kit, "social-9x16", "2026-12-22T10:00:00")
    view = _edit(effects="off")
    assert set(view["renders"]) == {"social-9x16"} and view["versions"] == []
    view = product.edit_kit({"name": "demo", "tagline": "Another line"})
    assert view["renders"] == {} and [v["id"] for v in view["versions"]] == ["social-9x16~20261222100000"], "it says what is no longer true"


def test_the_next_take_keeps_the_direction_before_it_to_stay_away_from(kit):
    first = product.plan(product.load_kit("demo"), "social-9x16")["direction"]
    product.remember(product.load_kit("demo"), first)
    _edit(take="next")
    saved = product.load_kit("demo")["film"]
    assert saved["take"] == 1 and saved["past"] == [first]
    second = product.plan(product.load_kit("demo"), "social-9x16")["direction"]
    assert second["take"] == 1 and second["seed"] != first["seed"]
    assert product.plan(product.load_kit("demo"), "social-1x1")["direction"] == second, "every shape of one take is one film"


def test_one_part_set_by_hand_leaves_the_rest_of_the_take_as_it_is(kit):
    first = product.plan(product.load_kit("demo"), "social-9x16")["direction"]
    product.remember(product.load_kit("demo"), first)
    other = next(x for x in film.LANG["patterns"] if x != first["pattern"])
    _edit(look={"pattern": other})
    now = product.plan(product.load_kit("demo"), "social-9x16")["direction"]
    assert now["pattern"] == other and {k: now[k] for k in ("type", "words", "song", "cuts", "seed")} == {k: first[k] for k in ("type", "words", "song", "cuts", "seed")}


def test_settings_can_be_looked_at_without_saving_them(kit):
    pl = product.plan_view({"name": "demo", "preset": "social-9x16", "film": {"look": {"opening": "type"}}})
    assert pl["film"]["shots"][0]["stage"] == "type" and "film" not in product.load_kit("demo")
    assert pl["voiceLines"][0]["line"] == "A party in one roll" and not pl["voiceLines"][0]["recorded"]


# ---------- the person's own voice ----------

def test_a_line_can_be_recorded_and_taken_away_again(kit, tmp_path):
    src = tmp_path / "said.wav"
    subprocess.run([str(ffmpeg_bin()), "-y", "-v", "error", "-f", "lavfi", "-i", "sine=frequency=220:duration=1", str(src)], check=True, timeout=60)
    lines = lambda: {x["line"]: x["recorded"] for x in product.plan_view({"name": "demo", "preset": "social-9x16"})["voiceLines"]}  # noqa: E731
    got = product.keep_voice({"name": "demo", "line": " A party  in one roll ", "file": str(src)})
    assert got == {"line": "A party in one roll", "recorded": True, "id": voice.key("A party in one roll")} and lines()["A party in one roll"]
    assert product.keep_voice({"name": "demo", "line": "A party in one roll"})["recorded"] is False and not lines()["A party in one roll"]
    with pytest.raises(product.KitError, match="the words this recording says"):
        product.keep_voice({"name": "demo", "line": "  "})
    src.write_bytes(b"not a sound")
    with pytest.raises(product.KitError, match="no sound in it"):
        product.keep_voice({"name": "demo", "line": "A party in one roll", "file": str(src)})


@pytest.mark.parametrize("can_say, want", [({"one", "two", "three"}, {"one", "two", "three"}), ({"one", "three"}, {"one", "three"}), ({"one"}, {"one"})])
def test_a_line_that_only_gets_room_later_is_read_too(monkeypatch, can_say, want):
    """The shots are planned again round the voice, and the second plan can hold a line the first one had no room for."""
    plans = [["one", "two"], ["one", "two", "three"]]
    monkeypatch.setattr(product, "plan", lambda kit, pid, fps, said=None: {"film": {"shots": [{"say": x} for x in plans[1 if said else 0]]}})
    monkeypatch.setattr(product, "_say", lambda kit, pl: ({x: {"file": f"{x}.wav", "seconds": 1.0} for x in product.said_lines(pl) if x in can_say}, []))
    pl, voices, _ = product.voiced({}, "social-9x16", 30, product.plan({}, "social-9x16", 30))
    assert set(voices) == want and product.said_lines(pl) == plans[1]


# ---------- the videos before this one ----------

def test_the_last_five_videos_of_each_format_are_kept(kit):
    for n in range(7):
        _made(kit, "social-9x16", f"2026-12-22T10:00:0{n}", b"video %d" % n)
        if n == 0:
            _made(kit, "social-1x1", "2026-12-01T08:00:00")
        product._shelve(kit)
    got = product.versions("demo")
    assert [v["id"] for v in got if v["preset"] == "social-9x16"] == [f"social-9x16~2026122210000{n}" for n in (6, 5, 4, 3, 2)]
    assert [v["id"] for v in got if v["preset"] == "social-1x1"] == ["social-1x1~20261201080000"], "one format's videos never push out another's"
    assert (kit / "versions" / "social-9x16~20261222100006.mp4").read_bytes() == b"video 6" and len(list((kit / "versions").iterdir())) == 12
    assert not list((kit / "renders").glob("*.mp4")) and "file" not in got[0], "its old path is gone, so it is not told"


def test_only_the_format_being_made_again_is_put_away(kit):
    _made(kit, "social-9x16", "2026-12-22T10:00:00")
    _made(kit, "social-1x1", "2026-12-22T10:00:00")
    product._shelve(kit, "social-1x1")
    assert [v["preset"] for v in product.versions("demo")] == ["social-1x1"] and (kit / "renders" / "social-9x16.mp4").is_file()


def test_an_earlier_video_can_be_deleted_and_nothing_else_can(kit):
    _made(kit, "social-9x16", "2026-12-22T10:00:00")
    product._shelve(kit)
    for bad in ("", "../kit", "social-9x16~20261222100001", "social-9x16~20261222100000/../../kit"):
        with pytest.raises(product.KitError) as e:
            product.drop_version({"name": "demo", "version": bad})
        assert e.value.status == 404
    assert product.drop_version({"name": "demo", "version": "social-9x16~20261222100000"})["versions"] == []
    assert not list((kit / "versions").iterdir()) and (kit / "kit.json").is_file()


# ---------- the person's own files ----------

def test_a_small_square_picture_is_the_icon_and_a_big_one_is_a_screen(kit, tmp_path):
    view = product.add_files({"name": "demo", "files": [str(_picture(tmp_path / "Icon.png", 1024, 1024, "#ff0000")), str(_picture(tmp_path / "Post.png", 1480, 1480))]}, **quiet)
    assert view["brand"]["logo"] == {"file": "logo.png", "width": 1024, "height": 1024} and (kit / "files" / "logo.png").is_file()
    assert [s["id"] for s in view["screens"]] == ["home", "post"]
    assert product.plan(product.load_kit("demo"), "social-1x1")["logo"] == "product-kits/demo/files/logo.png"


def test_a_persons_own_pictures_are_all_used_and_a_store_pages_tablet_ones_are_not(kit, tmp_path):
    product.add_files({"name": "demo", "files": [str(_picture(tmp_path / "Tablet.png", 820, 1180)), str(_picture(tmp_path / "More.png", 390, 844, "#aa3366"))]}, **quiet)
    _edit(length="full")
    k = product.load_kit("demo")
    assert [s["viewport"]["device"] for s in k["screens"]] == ["phone", "tablet", "phone"]
    used = lambda pl: {q["src"].rsplit("/", 1)[1] for s in pl["film"]["shots"] for q in s.get("pics") or []}  # noqa: E731
    pl = product.plan(k, "social-9x16")
    assert used(pl) == {"s-home-after.png", "s-tablet-after.png", "s-more-after.png"} and not any("another device" in w for w in pl["warnings"])
    for s in k["screens"]:
        s["art"] = True  # as a store page's own pictures are marked
    pl = product.plan(k, "social-9x16")
    assert used(pl) == {"s-home-after.png", "s-more-after.png"} and "Not used (another device): tablet." in pl["warnings"]


def test_a_picture_that_cannot_be_studied_is_shown_whole(kit):
    shutil.rmtree(kit / "files")
    f = product.plan(product.load_kit("demo"), "social-9x16")["film"]
    assert all(q["crop"] == {"x": 0.0, "y": 0.0, "w": 1.0, "h": 1.0} for s in f["shots"] for q in s.get("pics") or [])


@pytest.mark.parametrize("broken, left, gone", [("effects", "music", "sound effects"), ("compose", "effects", "music")])
def test_a_part_of_the_sound_that_fails_takes_no_other_part_with_it(kit, tmp_path, monkeypatch, broken, left, gone):
    """22 Dec 2026: one effect that could not be made left two films with no sound at all."""
    from studio import score, sound

    def fails(*a, **k):
        raise ValueError("one sample short")

    mixed = {}
    monkeypatch.setattr(score, "compose", lambda d, f, dest: {"file": str(dest)})
    monkeypatch.setattr(score, "effects", lambda hits, sec, dest, *a: dest)
    monkeypatch.setattr(score, broken, fails)
    monkeypatch.setattr(sound, "mix", lambda raw, out, sec, music, fx, voice: (mixed.update(music=music, effects=fx), out.write_bytes(b"heard")))
    raw = tmp_path / "raw.mp4"
    raw.write_bytes(b"silent")
    notes = product._sound(product.load_kit("demo"), {"film": {"fps": 30, "seed": 1, "shots": [], "sounds": []}, "direction": {}, "seconds": 5.0}, raw, tmp_path / "mix.mp4", {}, None)
    assert raw.read_bytes() == b"heard" and mixed[left] and not mixed[{"effects": "effects", "compose": "music"}[broken]]
    assert len(notes) == 1 and notes[0].startswith(f"The {gone} could not be made")


LINK = {"api": "https://mushi.example", "project": "11111111-2222-4333-8444-555555555555", "name": "Demo", "view": "", "auto": True, "sent": {}}


@pytest.mark.parametrize("folder, app, linked", [("demo", "Demo", True), ("demo-1-5", "Demo", True), ("demo", "Totally Other", False), ("other", "Other", False)])
def test_a_connection_to_mushi_follows_the_app_and_not_the_folder(kit, tmp_path, folder, app, linked):
    """22 Dec 2026: another app put under a connected name would have sent its videos to the first app's project."""
    k = product.load_kit("demo")
    k["mushi"] = LINK
    product._write_kit(k)
    src = tmp_path / "release"
    src.mkdir()
    _picture(src / "a.png", 1179, 2556, "#aa3366")
    (src / "manifest.json").write_text(json.dumps({"schema": product.SCHEMA, "version": 1, "app": {"name": app}, "release": {"version": "1.5"},
                                              "screens": [{"id": "a", "viewport": {"width": 393, "height": 852}, "after": {"url": "a.png"}}]}), encoding="utf-8")
    product.fetch({"kitPath": str(src), "name": folder}, **quiet)
    assert product.load_kit(folder)["app"]["name"] == app
    assert bool(product.load_kit(folder).get("mushi")) is linked


def test_pictures_added_as_a_new_kit_of_a_connected_app_are_connected_too(kit, tmp_path):
    product._write_kit({**product.load_kit("demo"), "mushi": LINK})
    f = _picture(tmp_path / "New.png", 390, 844)
    for name, app, linked in (("second", "Demo", True), ("third", "Third", False)):
        product.add_files({"files": [str(f)], "app": app, "name": name}, **quiet)
        assert bool(product.load_kit(name).get("mushi")) is linked


def test_one_name_on_two_store_pages_is_two_apps():
    a, b, c = ({"app": {"name": "Demo"}, "source": {"app": x}} for x in ("play:com.one", "play:com.two", "app-store:123"))
    assert (product.same_app(a, b), product.same_app(a, a), product.same_app(a, c)) == ("", "sure", "maybe")
    sites = [{"app": {"name": "Demo", "host": h}} for h in ("one.example", "two.example", "")]
    assert (product.same_app(sites[0], sites[1]), product.same_app(sites[0], sites[2]), product.same_app(sites[2], sites[2])) == ("", "maybe", "sure")


def test_a_filmed_website_keeps_its_address():
    m = {"schema": product.SCHEMA, "version": 1, "app": {"name": "Home", "url": "https://www.one.example/page", "stores": []},
         "screens": [{"id": "x", "viewport": {"width": 390, "height": 844}, "after": {"url": "x.png"}}]}
    assert product.validate_manifest(m)["app"]["host"] == "one.example"
    assert "url: link" in (product.ROOT / "scripts" / "film-web.mjs").read_text(encoding="utf-8")


def test_one_name_in_another_store_never_sends_by_itself(kit, tmp_path):
    product._write_kit({**product.load_kit("demo"), "source": {"app": "app-store:1"}, "mushi": LINK})
    other = {"name": "other", "app": {"name": "Demo"}, "source": {"app": "google-play:com.other"}}
    product._keep_mushi(other)
    assert other["mushi"]["project"] == LINK["project"] and other["mushi"]["auto"] is False
