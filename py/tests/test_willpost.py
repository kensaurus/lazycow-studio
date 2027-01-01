"""Will it post? (studio.willpost, BL-074): each number beside what the network takes, and a sentence only for what does not fit."""
import re

import pytest

from studio import networks, willpost


def spec(cid: str) -> dict:
    return networks.of_channel(cid)


def by_id(checks: list[dict]) -> dict:
    return {c["id"]: c for c in checks}


TALL = {"w": 1080, "h": 1920, "sec": 20, "mb": 12}


def test_a_video_that_fits_says_nothing():
    got = willpost.judge(spec("youtube-shorts"), TALL, "TITLE: Morning coffee\n\nDESCRIPTION:\nFresh bread at eight.\n\n#cafe #bread\n")
    assert [c["id"] for c in got] == ["asshort", "shape", "title", "words", "tags"]
    assert all(c["ok"] is True and c["say"] == "" for c in got)


@pytest.mark.parametrize("cid, video, text, bad", [
    ("facebook", {**TALL, "sec": 91}, "Hello", "long"),
    ("pinterest", {**TALL, "sec": 3}, "TITLE: a\n\nDESCRIPTION:\nb\n", "short"),
    ("gbp", {**TALL, "mb": 90}, "Hello", "size"),
    ("bluesky", TALL, "a" * 301, "words"),
    ("x", TALL, "あ" * 141, "words"),  # X counts a Japanese letter as two
    ("youtube-shorts", TALL, f"TITLE: {'a' * 101}\n\nDESCRIPTION:\nb\n", "title"),
    ("instagram", TALL, "Bread " + " ".join(f"#bread{n}" for n in range(31)), "tags"),
])
def test_what_does_not_fit_is_named_with_its_numbers(cid, video, text, bad):
    got = willpost.judge(spec(cid), video, text)
    assert [c["id"] for c in got if c["ok"] is False] == [bad]
    c = by_id(got)[bad]
    assert str(c["max"]) in c["say"] and f"{c['n']:g}" in c["say"] and (spec(cid)["short"] in c["say"])


def test_a_wide_video_goes_out_where_upright_ones_are_shown_but_is_said():
    wide = {**TALL, "w": 1920, "h": 1080}
    assert by_id(willpost.judge(spec("tiktok"), wide, "Hello"))["shape"]["ok"] is None
    assert by_id(willpost.judge(spec("x"), wide, "Hello"))["shape"]["ok"] is True
    assert by_id(willpost.judge(spec("bluesky"), TALL, "Hello"))["shape"]["ok"] is True, "an explainer is posted upright there on purpose"


def test_only_the_words_that_are_posted_are_counted():
    assert willpost.parts("TITLE: Bread\n\nDESCRIPTION:\nAt eight.\n\nLINK: https://example.com/a\n") == ("Bread", "At eight.")
    assert willpost.parts("Bread?\n\n――― 最初の返信に貼るリンク / first reply ―――\nhttps://example.com/a\n") == ("", "Bread?")
    assert by_id(willpost.judge(spec("instagram"), TALL, "No. #1 of https://example.com/#top #bread ＃パン"))["tags"]["n"] == 2
    assert by_id(willpost.judge(spec("mastodon"), TALL, "a" * 480, 5000))["words"]["max"] == 5000, "what the account's own server takes"


def test_check_reads_the_file_a_post_would_send(monkeypatch, tmp_path):
    from studio import publish, reels

    d = tmp_path / "bread" / "bluesky"
    info = [{"name": "bluesky", "dir": str(d), "post": "x", "videos": [{"file": "a_web.mp4", **TALL, "mb": 400}, {"file": "b.mp4", **TALL}]}]
    monkeypatch.setattr(reels, "_channel_info", lambda slug: info)
    monkeypatch.setattr(publish, "file_for", lambda slug, net: (d / "b.mp4", "Fresh bread"))
    got = willpost.check("bread", "bluesky")
    assert got["ok"] is True and by_id(got["checks"])["size"]["n"] == 12 and got["read"] and got["from"]
    assert [n["network"] for n in willpost.check_all("bread")["networks"]] == ["bluesky"]
    monkeypatch.setattr(publish, "file_for", lambda slug, net: (_ for _ in ()).throw(ValueError("none")))
    assert [c["id"] for c in willpost.check("bread", "bluesky")["checks"]] == ["file"]
    with pytest.raises(ValueError):
        willpost.check("bread", "nowhere")


def test_every_limit_names_the_networks_own_page_and_the_day_it_was_read():
    own = {"facebook.com", "google.com", "tiktok.com", "x.com", "linkedin.com", "lycbiz.com", "pinterest.com", "joinmastodon.org", "jsdelivr.net"}  # the last: Bluesky's own package
    told = {c["id"]: c["takes"] for c in [*networks.SHARED["channels"], *networks.SHARED["also"]] if c.get("takes")}
    assert len(told) >= 10
    for cid, t in told.items():
        assert re.fullmatch(r"20\d\d-\d\d-\d\d", t["read"]) and t["from"], cid
        assert all(u.startswith("https://") and ".".join(u.split("/")[2].split(".")[-2:]) in own for u in t["from"]), cid


def test_a_limit_nobody_read_is_not_compared_and_a_network_without_any_says_so():
    got = willpost.judge({**spec("x"), "maxSec": 1}, {**TALL, "sec": 500}, "Hello")
    assert [c["id"] for c in got] == ["shape", "words"], "what the studio aims for (maxSec) is not what the network takes"
    got = willpost.judge(spec("xiaohongshu"), TALL, "a" * 5000)
    assert got[0]["id"] == "unread" and got[0]["ok"] is None and "no checked limits" in got[0]["say"]


def test_a_long_video_on_youtube_is_no_short_but_is_not_refused():
    assert by_id(willpost.judge(spec("youtube-shorts"), {**TALL, "sec": 200}, "Hello"))["asshort"]["ok"] is None
