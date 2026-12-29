"""The "Made with Lazycow" line: off until asked for, only on the networks that carry it, in the post's language."""
import pytest

import studio.credit as credit


@pytest.fixture(autouse=True)
def _own(tmp_path, monkeypatch):
    monkeypatch.setattr(credit, "FILE", tmp_path / "credit.json")


def test_it_is_off_until_a_person_turns_it_on():
    assert credit.view()["on"] is False
    assert credit.with_credit("Hello\n", "youtube-shorts") == "Hello\n"
    assert credit.save({"on": True})["on"] is True
    assert credit.save({"on": False})["on"] is False
    for bad in ({}, {"on": "yes"}, {"on": 1}):
        with pytest.raises(ValueError, match="true or false"):
            credit.save(bad)


def test_the_networks_that_allow_it_carry_it_once_and_the_rest_never():
    credit.save({"on": True})
    for ch in ("youtube-shorts", "youtube", "facebook", "linkedin"):
        out = credit.with_credit("Lunch above the clouds.\n", ch)
        assert out == f"Lunch above the clouds.\n\n{credit.LINE['en']}\n"
        assert credit.with_credit(out, ch) == out
    for ch in ("x", "bluesky", "tiktok", "instagram", "threads", "pinterest", "line-voom", "line-oa", "gbp", "xiaohongshu", "note", "zenn"):
        assert credit.with_credit("Hi\n", ch) == "Hi\n", ch
    assert set(credit.view()["networks"]) == {"youtube", "facebook", "linkedin", "mastodon"}


def test_a_line_that_does_not_fit_in_the_letters_a_network_takes_is_left_out(monkeypatch):
    from studio import networks

    credit.save({"on": True})
    monkeypatch.setattr(networks, "text_max", lambda ch: 100)
    long = "a" * 60 + "\n"
    assert credit.with_credit("Hi\n", "mastodon").endswith(credit.LINE["en"] + "\n")
    assert credit.with_credit(long, "mastodon") == long


def test_a_plugins_network_carries_it_when_its_own_file_says_so(monkeypatch):
    from studio import networks

    credit.save({"on": True})
    town = {"id": "town-tube", "short": "Town Tube", "send": "studio"}
    monkeypatch.setattr(networks, "facts", lambda: {**networks.BUILT_IN, "town-tube": town})
    assert credit.with_credit("Hi\n", "town-tube") == "Hi\n"
    town["credit"] = True
    assert credit.SITE in credit.with_credit("Hi\n", "town-tube") and "town-tube" in credit.view()["networks"]


def test_a_japanese_post_gets_the_japanese_line_and_an_empty_one_nothing():
    credit.save({"on": True})
    assert credit.with_credit("雲の上でランチを。\n", "facebook").endswith(credit.LINE["ja"] + "\n")
    assert credit.with_credit("\n", "facebook") == "\n"


def test_a_damaged_file_is_off(tmp_path):
    credit.FILE.write_text("[1]", encoding="utf-8")
    assert credit.on() is False
