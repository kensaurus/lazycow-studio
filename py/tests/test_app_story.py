"""App films told scene by scene (studio.film_story), how lines are read (studio.reading), and the voices that are
downloaded on request (studio.voice_models)."""
from __future__ import annotations

import hashlib
import io
import stat
import zipfile

import pytest
from studio import film, film_story, natural_voice, pictures, product, reading, voice, voice_models

BOX = {"x": 0.1, "y": 0.8, "w": 0.5, "h": 0.08}
KIT = {"name": "demo", "app": {"name": "Demo", "tagline": "Snap it."}, "screens": [{"id": x, "caption": x.title(), "after": {"file": f"s-{x}-after.png", "width": 900, "height": 1950}} for x in ("home", "form", "done")], "recordings": []}
SCAN = {"id": "scan", "kind": "feature", "title": "Snap a receipt", "scenes": [
    {"pic": "home", "words": "Shoebox of receipts?", "say": "Receipts pile up."},
    {"pic": "form", "do": "tap", "at": BOX, "to": "done", "look": {"x": 0, "y": 0, "w": 1, "h": 0.3}, "words": "Saved", "say": "Tap save, and it is in your book."}], "end": {"say": "Demo."}}


# ---------- stories ----------
def test_a_good_story_is_kept_as_it_was_written():
    got, wrong = film_story.check(KIT, [SCAN])
    assert wrong == [] and got == [SCAN]


@pytest.mark.parametrize(("scene", "words"), [
    ({"pic": "nowhere"}, "there is no picture or recording called nowhere"),
    ({"pic": "form", "do": "tap", "to": "done"}, "say where it is pressed or typed (at)"),
    ({"pic": "form", "do": "tap", "at": BOX}, "an action needs the screen that comes after it (to)"),
    ({"pic": "form", "at": {"x": 0.9, "y": 0, "w": 0.5, "h": 0.1}}, "outside the picture"),
    ({"say": "Only a voice."}, "has no picture, so it needs words"),
    ({"pic": "home", "words": "x" * 61}, "is 61 letters; at most 60"),
    ({"pic": "home", "zoom": 2}, "zoom is not a field of a scene"),
    ("home", "must be an object"),
])
def test_what_is_wrong_with_a_scene_is_said_in_words(scene, words):
    assert any(words in w for w in film_story.check(KIT, [{"id": "a", "scenes": [scene]}])[1])


def test_two_stories_never_share_a_name_and_a_bad_list_is_no_crash():
    assert any("of its own" in w for w in film_story.check(KIT, [SCAN, SCAN])[1])
    for junk in (None, {}, "scan", [None], [{"id": "../x", "scenes": "no"}]):
        assert film_story.check(KIT, junk)[1]


@pytest.mark.parametrize("kit_id", ["social-9x16", "social-9x16--scan"])
def test_a_video_id_is_a_format_and_maybe_a_story(kit_id):
    assert product.parse_video_id(f"pv-demo--{kit_id}") == ("demo", kit_id)


def test_a_tap_changes_the_picture_and_the_voice_has_room():
    p, d = product.PRESETS["social-9x16"], film.direct(KIT, [pictures.PLAIN], 0, [], None)
    said = {SCAN["scenes"][1]["say"]: 4.0}
    f = film_story.board(SCAN, {s["id"]: {**s, "src": s["after"]["file"], "device": "phone", "w": 900, "h": 1950} for s in KIT["screens"]}, d, film.paints({}, [pictures.PLAIN]), p, 30, KIT["app"], {"cta": "Get Demo", "say": "Demo.", "news": []}, said, 80)
    shots = f["shots"]
    assert all(a["from"] + a["dur"] == b["from"] for a, b in zip(shots, shots[1:])) and shots[-1]["stage"] == "end"
    tap = next(s for s in shots if s.get("act"))
    assert tap["act"]["kind"] == "tap" and tap["dur"] >= 4.0 * 30 and tap["act"]["at"] < tap["dur"]
    assert any(x["name"] == "tap" for x in film.sounds({**f, "fps": 30}, d))
    with pytest.raises(ValueError):
        film_story.board({**SCAN, "scenes": SCAN["scenes"] * 8}, {s["id"]: {**s, "src": "x", "device": "phone", "w": 900, "h": 1950} for s in KIT["screens"]}, d, film.paints({}, [pictures.PLAIN]), p, 30, KIT["app"], {"cta": "Get Demo", "say": "Demo.", "news": []}, {SCAN["scenes"][1]["say"]: 12.0}, 60)


# ---------- the richer scenes, and Google Play ----------
LIFT = {"x": 0.1, "y": 0.4, "w": 0.8, "h": 0.2}
STORE = {"id": "store", "kind": "tour", "title": "Google Play", "scenes": [
    {"as": "pile", "pics": ["home", "form", "done"], "words": "Did you get this one?"},
    {"pic": "home", "lift": LIFT, "words": "Everything at once"},
    {"pic": "form", "do": "tap", "at": BOX, "to": "done", "words": "Saved"},
    {"as": "roll", "others": ["One", "Two", "Three"], "words": "All of it"}], "end": {"say": "Demo.", "words": "Papers, in one place"}}


def _board(story, preset):
    p, d = product.PRESETS[preset], film.direct(KIT, [pictures.PLAIN], 0, [], None)
    pics = {s["id"]: {**s, "src": s["after"]["file"], "device": "phone", "w": 900, "h": 1950} for s in KIT["screens"]}
    return film_story.board(story, pics, d, film.paints({}, [pictures.PLAIN]), p, 30, KIT["app"], {"cta": "", "say": "Demo.", "news": []}, {}, 80), d


def test_the_richer_scenes_are_kept_and_drawn():
    assert film_story.check(KIT, [STORE]) == ([STORE], [])
    f, d = _board(STORE, "play-promo")
    pile, first, second, roll, end = f["shots"]
    assert [pile["stage"], len(pile["pics"]), roll["stage"], roll["roll"], end["stage"]] == ["pile", 3, "roll", ["One", "Two", "Three"], "end"]
    assert first["lift"]["rect"] == LIFT and 0 < first["lift"]["at"] < first["dur"] - 30
    assert any(x["name"] == "pop" for x in film.sounds({**f, "fps": 30}, d))
    lifted = [x["at"] for x in film.sounds({**f, "fps": 30}, d) if x["name"] == "pop"]
    first["pics"][0]["clip"] = 90  # the same screen as a recording: nothing comes off it, so nothing pops
    assert len([x for x in film.sounds({**f, "fps": 30}, d) if x["name"] == "pop"]) == len(lifted) - 1
    del first["pics"][0]["clip"]
    # In a wide film the phone crosses over, and knows where it came from and on what colour.
    assert (first["side"], second["side"], second["was"]["side"]) == (1, -1, 1) and second["was"]["paint"] == first["paint"]
    assert second["prev"]["end"] == first["dur"] - 1  # a recording that leaves stands still where it stopped
    assert not any(k in s for s in _board(STORE, "social-9x16")[0]["shots"] for k in ("side", "was"))


@pytest.mark.parametrize(("scene", "words"), [
    ({"as": "storm", "words": "x"}, "storm needs pics"),
    ({"as": "pile", "pics": ["home"], "words": "x"}, "2 to 8 pictures"),
    ({"as": "wall", "pics": ["home", "gone"], "words": "x"}, "not gone"),
    ({"as": "roll", "words": "x"}, "roll needs others"),
    ({"as": "roll", "others": ["a", "b"], "words": "x"}, "3 to 8 short lines"),
    ({"as": "pile", "pics": ["home", "form"]}, "needs words"),
])
def test_a_richer_scene_says_what_it_needs(scene, words):
    assert any(words in w for w in film_story.check(KIT, [{"id": "a", "scenes": [scene]}])[1])


@pytest.mark.parametrize(("words", "bad"), [("Download it", True), ("It is free", True), ("The best notes", True), ("Your money and your papers", False), ("Tap any idea", False)])
def test_what_google_play_does_not_allow_is_found(words, bad):
    assert bool(product.PLAY_WORDS.search(words)) is bad


@pytest.mark.parametrize(("ask", "words"), [({"words": ""}, "words"), ({"words": "Hi", "pieces": [{"pic": "home"}]}, "2 to 4"), ({"words": "Free now", "pieces": [{"pic": "home"}, {"pic": "form"}]}, "Google Play"),
                                           ({"words": "Hi", "pieces": [{"pic": "home", "at": {"x": 0.9, "y": 0, "w": 0.5, "h": 1}}, {"pic": "form"}]}, "outside")])
def test_a_banner_says_what_is_wrong_before_it_draws(monkeypatch, ask, words):
    monkeypatch.setattr(product, "load_kit", lambda name: KIT)
    with pytest.raises(product.KitError, match=words):
        product.banner({"name": "demo", **ask})


# ---------- how a line is read ----------
@pytest.mark.parametrize(("line", "said"), [
    ("See who's here, live.", "See who's here, lyve."),
    ("Live scores on every phone", "Lyve scores on every phone"),
    ("Go live and see live music.", "Go lyve and see lyve music."),
    ("We live here.", "We live here."),
    ("People who live in Tokyo", "People who live in Tokyo"),
    ("You can live with it, and it lives on.", "You can live with it, and it lives on."),
    ("A live-streamed show, deliver it alive", "A lyve-streamed show, deliver it alive"),
])
def test_live_is_said_with_a_long_i_when_it_is_not_the_verb(line, said):
    assert reading.read(line, "en") == said


@pytest.mark.parametrize(("line", "said"), [
    ("Solo Bossなら、e-Taxも", "ソロボスなら、イータックスも"),
    ("PDFとCSV、QRコード", "ピーディーエフとシーエスブイ、キューアールコード"),
    ("IRSのABC", "アイアールエスのエービーシー"),
    ("Apple Payやappleで", "アップルペイやアップルで"),
    ("領収書を撮る", "領収書を撮る"),
])
def test_japanese_lines_say_latin_words_in_kana(line, said):
    assert reading.read(line, "ja", {"Solo Boss": "ソロボス"}) == said


def test_an_apps_own_reading_wins_and_bad_ones_are_left_out():
    assert reading.read("軽井沢でWork", "ja", {"軽井沢": "かるいざわ", "work": "ワーク！"}) == "かるいざわでワーク！"
    assert reading.own({"a": "", "": "b", " x  y ": "z"}) == {"x y": "z"} and reading.own(["a"]) == {}
    got = {x["word"]: x for x in reading.names(["yen-yenでAI"], "ja", {})}
    assert got["yen-yen"]["sure"] is False and got["AI"] == {"word": "AI", "say": "エーアイ", "sure": True, "own": False}


def test_words_the_voices_misread_are_given_in_kana():
    assert reading.read("灯りがついたら、24枚撮りのカメラ", "ja", {}).count("あかり") == 1
    assert "まいどり" in reading.read("24枚撮りのカメラ", "ja", {})
    assert "まきを割" in reading.read("薪を割ります", "ja", {}) and "たきぎのう" in reading.read("薪能の夜", "ja", {})
    assert "けむりって、" in reading.read("焚き火の煙って、なぜか", "ja", {}) and "煙って見えない" in reading.read("煙って見えない", "ja", {}), "a smoky view keeps its verb"


def test_a_sign_that_only_looks_like_the_letter_does_not_stop_the_voice():
    assert reading.read("10 \u00b5m", "ja", {"\u03bcm": "マイクロメートル"}) == "10 マイクロメートル"


def test_the_reading_table_is_kana_only():
    assert all(k == k.lower() and reading.KANA.search(v) and not reading.LATIN.search(v) for k, v in reading.KNOWN.items())


def test_a_changed_reading_makes_the_line_again(monkeypatch, tmp_path):
    who, made = {"id": "phonon:everly", "lang": "ja", "natural": "everly", "engine": "phonon"}, []
    monkeypatch.setattr(voice_models, "say", lambda lines, w: [made.append(t) or p.write_bytes(b"x" * 2000) for t, p in lines.items()] and [])
    monkeypatch.setattr(voice, "_clean", lambda src, dest, *a: dest.write_bytes(src.read_bytes()) and True)
    monkeypatch.setattr(voice, "seconds", lambda p: 1.0)
    for say in ({}, {}, {"zed": "ゼッド"}):
        assert voice.speak(["zedです"], who, 1.0, tmp_path, say)[1] == []
    assert made == ["zedです", "ゼッドです"]


# ---------- the voices ----------
def test_every_file_of_a_voice_is_pinned():
    for name, e in voice_models.ENGINES.items():
        for _, url, size, sha in (*e["program"].values(), *((k, *v) for k, v in e["files"].items())):
            assert url.startswith("https://") and "/main/" not in url and size > 1000 and len(sha) == 64, (name, url)
        # AivisSpeech (LGPL) runs as its own program and is never part of what the studio ships.
        assert (e["license"] in ("MIT", "Apache-2.0") or name == "aivis") and "windows-x64" in e["program"] and "macos-arm64" in e["program"]


@pytest.fixture
def shop(monkeypatch, tmp_path):
    """An engine small enough to download in a test: the real steps, with files of our own."""
    z = io.BytesIO()
    with zipfile.ZipFile(z, "w") as f:
        f.writestr("ptts/__init__.py", "x = 1\n")
        f.writestr("libx.so.1", "the library")
        link = zipfile.ZipInfo("libx.so")
        link.create_system, link.external_attr = 3, (stat.S_IFLNK | 0o777) << 16
        f.writestr(link, "libx.so.1")
    files = {"https://x/p.whl": z.getvalue(), "https://x/m": b"m" * 3000}
    sha = {k: hashlib.sha256(v).hexdigest() for k, v in files.items()}
    e = {**voice_models.ENGINES["phonon"], "program": {voice_models.HERE: ("program.whl", "https://x/p.whl", len(files["https://x/p.whl"]), sha["https://x/p.whl"])}, "files": {"model/m": ("https://x/m", 3000, sha["https://x/m"])}}
    monkeypatch.setitem(voice_models.ENGINES, "phonon", e)
    monkeypatch.setattr(voice_models, "HOME", tmp_path)

    def fetch(url, dest, size, digest, moved):
        assert (len(files[url]), hashlib.sha256(files[url]).hexdigest()) == (size, digest)
        dest.parent.mkdir(parents=True, exist_ok=True)
        dest.write_bytes(files[url])
        moved(size)
    monkeypatch.setattr(natural_voice, "fetch", fetch)
    return tmp_path


def test_a_voice_is_here_only_when_all_of_it_is(shop):
    assert not voice_models.installed("phonon") and voice_models.voices("en") == []
    assert voice_models.install("phonon")["installed"]
    assert (shop / "phonon-31m-en" / "program" / "ptts" / "__init__.py").is_file()
    assert (shop / "phonon-31m-en" / "program" / "libx.so").read_text() == "the library"  # a link in the archive works on every system
    first = voice_models.voices("en")[0]
    assert first["id"] == "phonon:everly" and first["label"].startswith("Voice made by a computer") and voice_models.voices("ja") == []
    assert voice.pick("en")["id"] == "phonon:everly"
    (shop / "phonon-31m-en" / "model" / "m").write_bytes(b"half")
    assert not voice_models.installed("phonon")
    voice_models.remove("phonon")
    assert not (shop / "phonon-31m-en").exists()


def test_a_voice_that_is_not_here_says_which_lines_it_could_not_read(tmp_path):
    assert voice_models.say({"Hello.": tmp_path / "a.wav"}, "phonon:everly") == ["Hello."]
    assert voice_models.say({"Hello.": tmp_path / "a.wav"}, "nobody:x") == ["Hello."]
    with pytest.raises(ValueError, match="engine"):
        voice_models.install("nobody")


def test_the_worker_talks_and_one_bad_line_is_named(monkeypatch, tmp_path):
    """Irodori's program answers a JSON object a line; a stand-in answers as its protocol page says."""
    import sys

    fake = tmp_path / "speech.py"
    fake.write_text('''import base64, json, sys
print(json.dumps({"type": "ready", "model": {"sample_rate": 24000}}), flush=True)
for line in sys.stdin.buffer:
    m = json.loads(line)
    if "bad" in m["text"]:
        print(json.dumps({"type": "error", "id": m["id"], "error": {"code": "x", "message": "no"}}), flush=True)
        continue
    print(json.dumps({"type": "chunk", "id": m["id"], "seq": 0, "pcm": base64.b64encode(bytes(4800)).decode()}), flush=True)
    print(json.dumps({"type": "end", "id": m["id"]}), flush=True)
''', encoding="utf-8")
    real = voice_models.subprocess.Popen
    monkeypatch.setattr(voice_models.subprocess, "Popen", lambda cmd, **k: real([sys.executable, str(fake)], **k))
    a, b = tmp_path / "a.wav", tmp_path / "b.wav"
    assert voice_models._irodori([("やあ", a), ("bad", b)], {"voice": "me"}) == ["bad"]
    import wave

    with wave.open(str(a)) as w:
        assert (w.getframerate(), w.getnframes()) == (24000, 2400)
    assert not b.exists()


FAKE = "import sys, json, time\nprint(json.dumps({'type': 'ready', 'model': {}}), flush=True)\n"


@pytest.mark.parametrize("does", [
    "for line in sys.stdin.buffer:\n    print(json.dumps({'type': 'end', 'id': json.loads(line)['id']}), flush=True)\n",  # an end, and no sound
    "time.sleep(60)\n",  # never reads: a long list would fill its pipe
])
def test_a_voice_that_says_nothing_is_named_and_never_waited_for_for_ever(does, monkeypatch, tmp_path):
    import sys
    import time

    fake = tmp_path / "speech.py"
    fake.write_text(FAKE + does, encoding="utf-8")
    real = voice_models.subprocess.Popen
    monkeypatch.setattr(voice_models.subprocess, "Popen", lambda cmd, **k: real([sys.executable, str(fake)], **k))
    monkeypatch.setattr(voice_models, "WAIT", 3)
    lines, t = [("あ" * 200 + str(i), tmp_path / f"{i}.wav") for i in range(200)], time.time()
    assert voice_models._irodori(lines, {"voice": "me"}) == [x for x, _ in lines] and time.time() - t < 20
    assert not list(tmp_path.glob("*.wav"))


def test_an_installed_voice_is_not_taken_apart_by_a_second_install(shop, monkeypatch):
    voice_models.install("phonon")
    monkeypatch.setattr(natural_voice, "fetch", lambda *a: pytest.fail("it was downloaded again"))
    assert voice_models.install("phonon")["installed"]


def test_another_voice_than_the_chosen_one_is_said(monkeypatch, tmp_path):
    here = [{"id": "natural:F1", "name": "Natural, woman 1", "lang": "ja", "natural": "F1"}]
    monkeypatch.setattr(voice, "voices", lambda lang="", paid=False: here)
    monkeypatch.setattr(voice, "speak", lambda lines, *a: ({x: {"file": "x", "seconds": 1.0} for x in lines}, []))
    kit = {**KIT, "film": {"sound": {"voice": {"kind": "computer", "id": "irodori:m1"}}}}
    pl = {"film": {"lang": "ja", "shots": [{"say": "やあ。"}]}}
    monkeypatch.setattr(product, "film_settings", lambda k: {"sound": {"voice": {"kind": "computer", "id": k["film"]["sound"]["voice"]["id"], "speed": 1, "say": {}}}})
    assert "Natural, woman 1 reads it instead" in product._say(kit, pl)[1][0]
    kit["film"]["sound"]["voice"]["id"] = "natural:F1"
    assert product._say(kit, pl)[1] == []


def test_a_reading_in_kana_stays_out_of_an_english_line():
    assert reading.read("Solo App keeps your books.", "en", {"Solo App": "ソロアップ"}) == "Solo App keeps your books."
    assert reading.read("kensaurus builds it.", "en", {"kensaurus": "kensorus"}) == "kensorus builds it."


def test_an_app_store_preview_has_no_stories():
    with pytest.raises(product.KitError, match="App Store"):
        product.plan({**KIT, "stories": [SCAN]}, "appstore-iphone--scan")
