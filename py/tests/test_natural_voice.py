"""The natural voice (studio.natural_voice): numbers in words, a download that is checked and can be taken up again, its
voices first in the list, and a post that says a computer reads it. The model itself is never fetched here."""
from __future__ import annotations

import hashlib
import http.client
import io
import json
import unicodedata

import pytest

from studio import explainer, natural_voice, sound, voice, youtube


@pytest.mark.parametrize("line,said", [
    ("Track 12,480 yen.", "Track twelve thousand four hundred eighty yen."),
    ("Save $4.99 a month, 50% off", "Save four dollars ninety-nine a month, fifty percent off"),
    ("$1 and £3,000", "one dollar and three thousand pounds"),
    ("At 7:30 on 2026-12-22, v0.46.0 in 2026", "At 7:30 on 2026-12-22, v0.46.0 in 2026"),
    ("Call 090-1234-5678, room 007", "Call 090-1234-5678, room 007"),
    ("1,000,000 photos", "one million photos"),
])
def test_english_numbers_are_words(line, said):
    assert natural_voice.spoken(line, "en") == said


@pytest.mark.parametrize("line,said", [
    ("今月の支出は12,480円でした", "今月の支出は一万二千四百八十円でした"),
    ("¥1,000から", "千円から"),
    ("3人で50%オフ、1.5倍", "3人で五十パーセントオフ、一点五倍"),
    ("1100万円と10000円", "千百万円と一万円"),
    ("営業は9:00から17:30", "営業は9:00から17:30"),
])
def test_japanese_numbers_are_words(line, said):
    assert natural_voice.spoken(line, "ja") == said


def test_a_long_text_is_cut_at_its_sentences():
    parts = natural_voice._parts("One is here. Two is here! Three is a much longer sentence, with a comma in it.", 30)
    assert "".join(parts).replace(" ", "") == "Oneishere.Twoishere!Threeisamuchlongersentence,withacommainit."
    assert all(len(p) <= 30 for p in parts) and parts[0] == "One is here. Two is here!"


FILES = {"onnx/a.onnx": b"first" * 100, "voice_styles/F1.json": b"{}"}


@pytest.fixture
def shop(monkeypatch, tmp_path):
    """A download of two small files, served from memory. shop["sent"] can be changed to break one."""
    sent = dict(FILES)
    monkeypatch.setattr(natural_voice, "HOME", tmp_path / "voice" / "m")
    monkeypatch.setattr(natural_voice, "FILES", {k: (len(v), hashlib.sha256(v).hexdigest()) for k, v in FILES.items()})
    monkeypatch.setattr(natural_voice, "BYTES", sum(map(len, FILES.values())))
    asked = []

    def opened(url, **k):
        name = url.split(natural_voice.VERSION + "/")[1]
        asked.append(name)
        if sent[name] is None:
            raise OSError("no connection")
        return io.BytesIO(sent[name])

    monkeypatch.setattr(natural_voice.urllib.request, "urlopen", opened)
    return {"sent": sent, "asked": asked}


def test_the_download_is_checked_and_taken_up_again(shop):
    assert natural_voice.voices("en") == [] and not natural_voice.status()["installed"]
    shop["sent"]["onnx/a.onnx"] = None
    with pytest.raises(RuntimeError, match="press the button again"):
        natural_voice.install()
    assert not natural_voice.installed() and shop["asked"].count("onnx/a.onnx") == 3
    shop["sent"]["onnx/a.onnx"] = FILES["onnx/a.onnx"]
    assert natural_voice.install()["installed"]
    assert shop["asked"].count("voice_styles/F1.json") == 1, "a file that is here is not fetched twice"
    assert not list(natural_voice.HOME.rglob("*.part"))
    (natural_voice.HOME / "mine.txt").write_text("kept", encoding="utf-8")
    assert not natural_voice.remove()["installed"] and [p.name for p in natural_voice.HOME.rglob("*")] == ["mine.txt"]


def test_a_file_that_was_changed_is_never_kept(shop):
    shop["sent"]["onnx/a.onnx"] = b"other" * 100
    with pytest.raises(RuntimeError, match="not the file that was asked for"):
        natural_voice.install()
    assert not (natural_voice.HOME / "onnx" / "a.onnx").exists()


def test_the_natural_voices_come_first_and_only_the_clear_ones(monkeypatch):
    monkeypatch.setattr(natural_voice, "installed", lambda: True)
    monkeypatch.setattr(voice, "_installed", lambda: ({"id": "z", "name": "Zira", "lang": "en-US", "gender": "Female"},))
    assert len(voice.voices("en")) == 11 and voice.pick("en")["id"] == "natural:F1" and voice.pick("en", "z")["name"] == "Zira"
    assert [v["natural"] for v in voice.voices("ja")] == ["F1", "F2", "F3", "F4", "F5", "M4"]
    assert voice.pick("ja", "natural:M2")["id"] == "natural:F1", "a voice that is not clear in Japanese is not used there"


def test_a_line_that_fails_is_named_and_the_others_are_made(monkeypatch, tmp_path):
    np = pytest.importorskip("numpy")
    monkeypatch.setattr(natural_voice, "installed", lambda: True)
    monkeypatch.setattr(natural_voice, "HOME", tmp_path)
    (tmp_path / "voice_styles").mkdir()
    (tmp_path / "voice_styles" / "F1.json").write_text("{}", encoding="utf-8")

    def one(text, *a):
        if "bad" in text:
            raise ValueError("no")
        return np.sin(np.arange(44100, dtype=np.float32) / 30) * 0.3, 44100

    monkeypatch.setattr(natural_voice, "_one", one)
    got, gone = voice.speak(["A good line", "A bad line"], {"id": "natural:F1", "lang": "en", "natural": "F1"}, 1.0, tmp_path / "out")
    assert list(got) == ["A good line"] and gone == ["A bad line"] and 0.8 < got["A good line"]["seconds"] < 1.1


def test_a_post_says_a_computer_reads_it():
    assert explainer.with_voice_line("Hello\n", "instagram", "en") == "Hello\n\nNarration: AI voice\n"
    assert explainer.with_voice_line("こんにちは\n", "x", "ja") == "こんにちは\nナレーション：AI音声\n"
    full = "a" * 279 + "\n"
    assert explainer.with_voice_line(full, "x", "en") == full, "the letters of X are never overrun"
    said = sound.credits({"voice": {"made": natural_voice.LABEL}})
    assert natural_voice.LABEL in said and "None" not in said


def test_youtube_is_told(monkeypatch, tmp_path):
    monkeypatch.setattr(youtube, "DATA", tmp_path)
    folder = tmp_path / "renders" / "story-ex-demo"
    folder.mkdir(parents=True)
    (folder / "audio.json").write_text(json.dumps({"voice": {"made": natural_voice.LABEL}}), encoding="utf-8")
    assert youtube.synthetic("ex-demo") is True
    (folder / "audio.json").write_text(json.dumps({"voice": {"made": ""}}), encoding="utf-8")
    assert youtube.synthetic("ex-demo") is False


def test_a_sample_of_a_voice_that_is_not_here(monkeypatch):
    monkeypatch.setattr(natural_voice, "installed", lambda: False)  # also on a computer that has it
    monkeypatch.setattr(voice, "voices", lambda lang="": [])
    assert "not on this computer" in natural_voice.sample({"id": "natural:F1", "lang": "en"})["error"]


@pytest.mark.parametrize("made, said", [("Voice made by a computer (Supertonic 3)", True), ("", False)])
def test_the_posts_of_an_explainer_say_a_computer_reads_it(tmp_path, monkeypatch, made, said):
    """The whole way to a network's folder, not only the line itself."""
    from studio import guard, reels, shortlinks

    out = tmp_path / "renders" / "story-tea"
    out.mkdir(parents=True)
    (out / "tea_9x16.mp4").write_bytes(b"video")
    (out / "audio.json").write_text(json.dumps({"voice": {"made": made}}), encoding="utf-8")
    monkeypatch.setattr(explainer, "DATA", tmp_path)
    monkeypatch.setattr(reels, "DRAFTS", tmp_path / "drafts")
    monkeypatch.setattr(reels, "CHANNELS", {"instagram": {"files": [{"aspect": "9x16", "w": 1080, "h": 1920}], "cover": [1080, 1920]}})
    monkeypatch.setattr(reels, "get_reel", lambda slug: {"explainer": {"language": "en"}})
    monkeypatch.setattr(reels, "_place", lambda src, dest: dest.write_bytes(src.read_bytes()))
    monkeypatch.setattr(reels, "_cover", lambda *a: None)
    monkeypatch.setattr(explainer, "seconds_of", lambda sc: 30.0)
    monkeypatch.setattr(explainer, "wants", lambda spec, seconds: True)
    monkeypatch.setattr(explainer, "post_text", lambda reel, channel: "How tea is made\n")
    monkeypatch.setattr(shortlinks, "shorten_text", lambda text, channel, slug: text)
    monkeypatch.setattr(guard, "assert_copy", lambda text: None)
    assert explainer.package("tea") == ["instagram"]
    folder = tmp_path / "drafts" / "tea" / "instagram"
    assert ("Narration: AI voice" in (folder / "post.txt").read_text(encoding="utf-8")) is said
    assert ("Supertonic" in (folder / "credits.txt").read_text(encoding="utf-8")) is said


@pytest.mark.parametrize("line, lang, said", [
    ("Only $4.99/month", "en", "Only four dollars ninety-nine per month."),
    ("Plans from $12,480 / yr", "en", "Plans from twelve thousand four hundred eighty dollars per year."),
    ("$9/user/month", "en", "nine dollars per user per month."),
    ("US$4.99 or 4,99 €", "en", "four US dollars ninety-nine or four euros ninety-nine."),
    ("$.50, $4.05 and £0.99", "en", "fifty cents, four dollars and five cents and ninety-nine pence."),
    ("$5-10 or $4.99–$9.99", "en", "five dollars to ten dollars or four dollars ninety-nine to nine dollars ninety-nine."),
    ("$5 million, $1.2B, $5K", "en", "five million dollars, one point two billion dollars, five thousand dollars."),
    ("Only $4.99: today", "en", "Only four dollars ninety-nine: today."),
    ("1st, 2nd, 3rd, 12th, 20th and 21st", "en", "first, second, third, twelfth, twentieth and twenty-first."),
    ("Rated 4.8/5, 24/7, shot in 4K", "en", "Rated four point eight out of five, 24 7, shot in four K."),
    ("Acme合同会社. We make apps", "en", "Acme. We make apps."),
    ("Reply & Rehearse, 1,444 m up", "en", "Reply and Rehearse, one thousand four hundred forty-four meters up."),
    ("Sea&Hill 1,444m", "ja", "SeaアンドHill 千四百四十四メートル."),
    ("10M users", "en", "ten M users."),
    ("Raised $5m last year", "en", "Raised five million dollars last year."),
    ("€2.5m in sales", "en", "two point five million euros in sales."),
    ("$5m/yr", "en", "five million dollars per year."),
    ("$5m調達", "ja", "五百万ドル調達."),
    ("¥5m", "ja", "五百万円."),
    ("Ready in 5m", "en", "Ready in five m."),
    ("1 km away, 12km round", "en", "one kilometer away, twelve kilometers round."),
    ("月額¥480/月", "ja", "月額四百八十円、ひと月."),
    ("１２，４８０円", "ja", "一万二千四百八十円."),
    ("$5Mと¥500〜1,000", "ja", "五百万ドルと五百円から千円."),
])
def test_a_price_is_never_read_as_another_price(line, lang, said):
    assert unicodedata.normalize("NFC", natural_voice._letters(line, lang)) == said


@pytest.mark.parametrize("line", ["$1,2345", "Now 1,234,56", "¥1,23,456"])
def test_a_price_that_cannot_be_read_for_certain_stays_silent(line):
    with pytest.raises(ValueError, match="for certain"):
        natural_voice._letters(line, "en")


def test_a_line_of_pictures_only_says_nothing():
    assert natural_voice._letters("🎉 …", "en") == ""


@pytest.mark.parametrize("channel, before", [("pinterest", "LINK:"), ("threads", "――― ")])
def test_the_line_is_in_the_words_that_are_posted_not_after_them(channel, before):
    link = "LINK: https://example.com/a\n" if channel == "pinterest" else "――― 最初の返信に貼るリンク / first reply ―――\nhttps://example.com/a\n"
    top = "TITLE: Tea\n\nDESCRIPTION:\n" if channel == "pinterest" else ""
    for words in ("Tea, step by step.", "tea " * 200):
        got = explainer.with_voice_line(f"{top}{words}\n\n{link}", channel, "en")
        post = got[len(top):got.index(before)].strip()
        assert post.endswith("Narration: AI voice") and len(post) <= 500 and got.endswith(link)


def test_a_voice_removed_during_its_download_is_not_called_ready(tmp_path, monkeypatch):
    monkeypatch.setattr(natural_voice, "HOME", tmp_path / "voice")
    (tmp_path / "voice" / "onnx").mkdir(parents=True)
    (tmp_path / "voice" / "onnx" / "a.onnx.123.part").write_bytes(b"half")
    monkeypatch.setattr(natural_voice, "_fetch", lambda name, size, sha, moved: moved(size))
    with pytest.raises(RuntimeError, match="removed while"):
        natural_voice.install()
    assert not list((tmp_path / "voice").rglob("*.part")), "what a stopped download left is gone"


@pytest.mark.parametrize("fault, words", [(OSError(28, "No space left on device"), "disk is full"), (http.client.IncompleteRead(b""), "Check the connection")])
def test_a_download_that_fails_says_why_in_plain_words(tmp_path, monkeypatch, fault, words):
    def broken(*a, **k):
        raise fault
    monkeypatch.setattr(natural_voice, "HOME", tmp_path / "voice")
    monkeypatch.setattr(natural_voice.urllib.request, "urlopen", broken)
    with pytest.raises(RuntimeError, match=words):
        natural_voice._fetch("a.json", 5, "0" * 64, lambda n: None)
