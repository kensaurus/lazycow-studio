"""App videos from a store link, a website or the person's own files (studio/applink.py, studio/product.py add/edit)."""
import io
import json
from pathlib import Path

import pytest
from PIL import Image

from studio import applink, film, pictures, product

APPLE = {"results": [{"trackName": "Quiet Notes – Notes that wait", "artworkUrl512": "https://is1.example/a/512x512bb.jpg",
                      "screenshotUrls": [f"https://is1.example/{i}/320x480bb.jpg" for i in range(3)]}]}
PLAY = ('<html><script type="application/ld+json" nonce="x">{"@type":"SoftwareApplication","name":"Quiet Notes: Notes that wait","description":"d","image":"https://play-lh.googleusercontent.com/icon=w9"}</script>'
        '<img src="https://play-lh.googleusercontent.com/one=w526-h296" data-screenshot-index="0"><img src="https://play-lh.googleusercontent.com/one=w526-h296" data-screenshot-index="0">'
        '<img src="https://play-lh.googleusercontent.com/two=w526-h296" data-screenshot-index="1">').encode()
CORAL = (252, 92, 78)


def png(w=300, h=650, edge=CORAL, mid=(20, 20, 20)) -> bytes:
    im = Image.new("RGB", (w, h), edge)
    im.paste(mid, (40, 90, w - 40, h))
    out = io.BytesIO()
    im.save(out, "PNG")
    return out.getvalue()


@pytest.fixture
def home(tmp_path, monkeypatch):
    monkeypatch.setattr(product, "HOME", tmp_path / "product")
    monkeypatch.setattr(pictures, "words_in", lambda paths, lang="en": {})  # Windows' own reader: slow, and other words on another computer
    return tmp_path


def web(monkeypatch, pages: dict, calls=None):
    def get(url, limit, what, *a, **k):
        if calls is not None:
            calls.append(url)
        for start, raw in pages.items():
            if url.startswith(start):
                return raw
        return png()
    monkeypatch.setattr(product, "_download", get)


@pytest.mark.parametrize("link,want", [
    ("https://apps.apple.com/jp/app/x/id6762513666?ct=a", ("app-store", "6762513666", "jp", "ja")),
    ("https://apps.apple.com/app/id6762513666", ("app-store", "6762513666", "us", "")),
    ("https://play.google.com/store/apps/details?id=com.a.b&hl=ja_JP&gl=JP", ("google-play", "com.a.b", "jp", "ja")),
])
def test_a_store_link_is_read(link, want):
    at = applink.parse(link)
    assert (at["store"], at["id"], at["country"], at["lang"]) == want


@pytest.mark.parametrize("link", ["http://apps.apple.com/app/id6762513666", "https://apps.apple.com/us/developer/x", "https://play.google.com/store/apps/details?id=nodots",
                                  "https://apps.apple.com.evil.example/app/id6762513666", "https://example.com/app/id6762513666", "", "file:///c:/x"])
def test_anything_else_is_not_a_store_link(link):
    assert applink.parse(link) is None


def test_the_stores_name_is_split_from_its_line():
    assert applink.split_name("Cheezu – Disposable Camera") == ("Cheezu", "Disposable Camera")
    assert applink.split_name("Wi-Fi Finder") == ("Wi-Fi Finder", "")


def test_an_app_store_link_becomes_a_kit(home, monkeypatch):
    calls = []
    web(monkeypatch, {"https://itunes.apple.com/lookup": json.dumps(APPLE).encode()}, calls)
    kit = product.fetch({"kitUrl": "https://apps.apple.com/us/app/id123456789"}, say=lambda *a, **k: None)
    assert (kit["name"], kit["app"]["name"], kit["app"]["tagline"]) == ("quiet-notes", "Quiet Notes", "Notes that wait")
    assert all(s["art"] for s in kit["screens"]) and len(kit["screens"]) == 3
    assert "https://is1.example/0/1290x2796bb.jpg" in calls, "the developer's full-size picture, not the list's small one"
    assert kit["brand"]["colors"]["background"] == "#fc5c4e", "the pictures' own background"
    assert kit["fits"]["social-9x16"]["ok"] and kit["fits"]["play-promo"]["ok"]
    assert not kit["fits"]["appstore-iphone"]["ok"] and "2.3.4" in kit["fits"]["appstore-iphone"]["why"], "store artwork is never an App Store preview"


def test_a_store_pages_film_opens_on_the_apps_line_and_shows_every_picture(home, monkeypatch):
    web(monkeypatch, {"https://itunes.apple.com/lookup": json.dumps(APPLE).encode()})
    kit = product.fetch({"kitUrl": "https://apps.apple.com/us/app/id123456789"}, say=lambda *a, **k: None)
    pl = product.plan(product.load_kit(kit["name"]), "play-promo")
    shots = pl["film"]["shots"]
    assert shots[0]["from"] == 0, "no card with the name before it"
    assert film.spoken(shots[0]["lines"], "en") == "Notes that wait", "with no words to read on the pictures, the app's own line opens it"
    seen = [q["src"].rsplit("/", 1)[1] for s in shots for q in s.get("pics") or []]
    assert set(seen) == {f"s-store-{n}-after.png" for n in (1, 2, 3)}


def test_a_google_play_link_and_the_japanese_one_beside_it(home, monkeypatch):
    web(monkeypatch, {"https://play.google.com/": PLAY})
    en = product.fetch({"kitUrl": "https://play.google.com/store/apps/details?id=com.a.b"}, say=lambda *a, **k: None)
    ja = product.fetch({"kitUrl": "https://play.google.com/store/apps/details?id=com.a.b&hl=ja"}, say=lambda *a, **k: None)
    assert (en["name"], ja["name"]) == ("quiet-notes", "quiet-notes-ja") and len(en["screens"]) == 2
    assert product.load_kit("quiet-notes-ja")["brand"]["cta"] == "今すぐダウンロード"


def test_a_website_gives_the_one_app_it_links_to(home, monkeypatch):
    one = b'<!doctype html><a href="https://apps.apple.com/app/id123456789?ct=a&amp;x=1">x</a><a href="https://apps.apple.com/jp/app/id123456789">y</a>'
    web(monkeypatch, {"https://itunes.apple.com/lookup": json.dumps(APPLE).encode(), "https://quiet.example": one, "https://two.example": one + b'<a href="https://apps.apple.com/app/id999999999">z</a>'})
    assert product.fetch({"kitUrl": "https://quiet.example/"}, say=lambda *a, **k: None)["app"]["name"] == "Quiet Notes"
    # A page that links to two apps names neither: the page itself is filmed (scripts/film-web.mjs; not opened here).
    opened = []
    monkeypatch.setattr(product, "_from_web", lambda url: opened.append(url) or (_ for _ in ()).throw(product.KitError("That page has nothing to show.", "not_app", 422)))
    with pytest.raises(product.KitError, match="nothing to show"):
        product.fetch({"kitUrl": "https://two.example/"}, say=lambda *a, **k: None)
    assert opened == ["https://two.example/"]


def test_own_files_make_a_kit_and_stay_when_the_store_page_is_read_again(home, monkeypatch):
    shot = home / "Home screen.png"
    shot.write_bytes(png(edge=(255, 255, 255)))
    web(monkeypatch, {"https://itunes.apple.com/lookup": json.dumps(APPLE).encode()})
    kit = product.add_files({"files": [str(shot)], "app": "Quiet Notes"}, say=lambda *a, **k: None)
    assert [s["id"] for s in kit["screens"]] == ["home-screen"] and kit["screens"][0]["viewport"]["device"] == "phone" and shot.exists()
    assert kit["fits"]["appstore-iphone"]["ok"] and any("still screenshots" in w for w in kit["fits"]["appstore-iphone"]["warnings"])
    again = product.fetch({"kitUrl": "https://apps.apple.com/us/app/id123456789"}, say=lambda *a, **k: None)
    assert "home-screen" in [s["id"] for s in again["screens"]] and (home / "product/quiet-notes/files/s-home-screen-after.png").is_file()


def test_only_pictures_and_videos_are_taken(home):
    bad = home / "notes.png"
    bad.write_text("not a picture")
    with pytest.raises(product.KitError, match="not a picture"):
        product.add_files({"files": [str(bad)], "app": "X"}, say=lambda *a, **k: None)
    with pytest.raises(product.KitError, match="called"):
        product.add_files({"files": [str(bad)]}, say=lambda *a, **k: None)


def test_words_and_pictures_can_be_changed(home, monkeypatch):
    web(monkeypatch, {"https://itunes.apple.com/lookup": json.dumps(APPLE).encode()})
    product.fetch({"kitUrl": "https://apps.apple.com/us/app/id123456789"}, say=lambda *a, **k: None)
    k = product.edit_kit({"name": "quiet-notes", "tagline": "New line", "cta": "Try it", "remove": ["store-2"]})
    assert k["app"]["tagline"] == "New line" and [s["id"] for s in k["screens"]] == ["store-1", "store-3"]
    with pytest.raises(product.KitError, match="at least one"):
        product.edit_kit({"name": "quiet-notes", "remove": ["store-1", "store-3"]})
    with pytest.raises(product.KitError, match="Not in this kit"):
        product.edit_kit({"name": "quiet-notes", "captions": {"nope": "x"}})


def test_an_android_or_web_screen_never_enters_an_app_store_preview():
    vp = {"width": 390, "height": 844, "device": "phone"}
    assert product._foreign({"viewport": {**vp, "platform": "android"}}, product.preset("appstore-iphone"))
    assert product._foreign({"viewport": {**vp, "platform": "web"}}, product.preset("appstore-iphone"))
    assert not product._foreign({"viewport": {**vp, "platform": "ios"}}, product.preset("appstore-iphone"))
    assert not product._foreign({"viewport": {**vp, "platform": "android"}}, product.preset("social-9x16"))


def test_the_encoder_converts_remotions_full_range(tmp_path):
    src = Path(product.__file__).read_text(encoding="utf-8")
    assert "out_range=tv:out_color_matrix=bt709" in src and '"-color_range", "tv"' in src


APP = "https://apps.apple.com/us/app/id123456789"
quiet = {"say": lambda *a, **k: None}


def test_two_apps_with_japanese_names_never_share_a_kit(home):
    shot = home / "a.png"
    shot.write_bytes(png())
    names = [product.add_files({"files": [str(shot)], "app": app}, **quiet)["name"] for app in ("天気", "音楽", "天気 Go", "音楽 Go", "Café")]
    assert len(set(names)) == 5 and names[2].startswith("go-") and names[4] == "cafe", names
    assert product.add_files({"files": [str(shot)], "app": "天気"}, **quiet)["name"] == names[0], "the same app comes back to its kit"
    for n in names:
        assert product.kit_name(n) == n
    long = {"app": {"name": "天気 " + "very long name " * 4}, "release": {"version": "1.4.0-beta.20261222"}}
    assert len(product.default_name(long, "abcdef")) <= 40 and "abcdef" in product.default_name(long, "abcdef", 36)


def test_another_app_of_the_same_name_gets_its_own_kit(home, monkeypatch):
    web(monkeypatch, {"https://itunes.apple.com/lookup": json.dumps(APPLE).encode()})
    first = product.fetch({"kitUrl": APP}, **quiet)["name"]
    other = product.fetch({"kitUrl": "https://apps.apple.com/us/app/id987654321"}, **quiet)["name"]
    assert first == "quiet-notes" and other.startswith("quiet-notes-") and other != first
    assert product.fetch({"kitUrl": APP}, **quiet)["name"] == first


def test_a_website_that_links_to_the_japanese_page_leaves_the_english_kit_alone(home, monkeypatch):
    page = b'\xef\xbb\xbf<!-- made by hand -->\n<!DOCTYPE html><a href="https://apps.apple.com/jp/app/id123456789">x</a>'
    web(monkeypatch, {"https://itunes.apple.com/lookup": json.dumps(APPLE).encode(), "https://quiet.example": page})
    assert product.fetch({"kitUrl": APP}, **quiet)["name"] == "quiet-notes"
    assert product.fetch({"kitUrl": "https://quiet.example/"}, **quiet)["name"] == "quiet-notes-ja"


def test_reading_the_store_page_again_keeps_what_the_person_changed(home, monkeypatch):
    pages = {"https://itunes.apple.com/lookup": json.dumps(APPLE).encode()}
    pages |= {f"https://is1.example/{i}/": png(mid=(20 * i, 30, 40)) for i in range(3)}
    web(monkeypatch, pages)
    product.fetch({"kitUrl": APP}, **quiet)
    product.edit_kit({"name": "quiet-notes", "app": "Quiet Notes", "tagline": "My line", "cta": "", "remove": ["store-2"]})
    again = product.fetch({"kitUrl": APP}, **quiet)
    assert again["app"]["tagline"] == "My line" and [s["id"] for s in again["screens"]] == ["store-1", "store-3"]
    assert set(product.load_kit("quiet-notes")["edited"]) == {"tagline", "removed"}, "only what was changed is held"


def test_a_vpns_own_addresses_are_refused(monkeypatch):
    for ip in ("100.100.100.100", "10.0.0.1", "169.254.169.254", "224.0.0.1", "127.0.0.1"):
        monkeypatch.setattr(product.socket, "getaddrinfo", lambda *a, _ip=ip, **k: [(2, 1, 6, "", (_ip, 443))])
        with pytest.raises(product.KitError, match="public https"):
            product._public_https("https://kits.example/m.json")
    monkeypatch.setattr(product.socket, "getaddrinfo", lambda *a, **k: [(2, 1, 6, "", ("93.184.216.34", 443))])
    assert product._public_https("https://kits.example/m.json")
