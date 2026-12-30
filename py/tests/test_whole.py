"""What only shows when a script is seen as a whole (studio.whole). Neutral words only: this file is exported."""
import pytest

from studio import whole


def film(*kinds, **end):
    return {"title": "氷の話", "scenes": [{"kind": k, "ja": "氷", "src": "lib:1"} for k in kinds] + [{"kind": "end", "ja": "また明日", **end}]}


def test_a_plain_colour_ends_a_film_of_pictures():
    assert "plain colour" in whole.look(film("cover", "card", "type"), [], {})[0]
    assert whole.look(film("cover", "card", "type", src="lib:2"), [], {}) == []
    words = {"title": "氷の話", "scenes": [{"kind": k, "ja": "氷"} for k in ("cover", "steps", "number", "end")]}
    assert whole.look(words, [], {}) == []  # a film of words alone ends the way it began


@pytest.mark.parametrize("title, month, said", [("雪の朝", "07", True), ("雪の朝", "01", False), ("雪の朝", "04", False), ("夏の夜", "12", True), ("春夏秋冬", "07", False), ("猫の話", "07", False)])
def test_the_end_picture_is_of_the_season_the_words_name(title, month, said, monkeypatch):
    monkeypatch.setattr(whole, "_south", lambda: False)
    script = {**film("cover", "card", "type", src="lib:2"), "title": title}
    got = whole.look(script, [{"id": 2, "scene": 3, "kind": "photo"}], {2: {"captured_at": f"2026-{month}-03T10:00:00"}})
    assert bool(got) == said and all("choose a picture of the season" in w for w in got)


def test_south_of_the_equator_july_is_winter(monkeypatch):
    from studio import brand

    monkeypatch.setattr(brand, "home_place", lambda: {"lat": -33.0, "lon": 151.0})
    script = {**film("cover", "card", "type", src="lib:2"), "title": "雪の朝"}
    at = lambda m: whole.look(script, [{"id": 2, "scene": 3, "kind": "photo"}], {2: {"captured_at": f"2026-{m}-03"}})  # noqa: E731
    assert at("07") == [] and at("01")


def test_scenes_that_all_stand_the_same_way_are_named():
    same = film("cover", "cover", "cover", "cover", "cover", src="lib:2")
    assert "look alike" in whole.look(same, [], {})[0]
    assert whole.look(same, [{"id": 1, "scene": i, "kind": "video"} for i in range(6)], {}) == []  # each clip moves its own way
    assert whole.look(film("cover", "card", "number", "card", "card", src="lib:2"), [], {}) == []
    draw = lambda x, size: {"kind": "draw", "ja": "氷", "things": [{"is": "mug", "x": x, "y": 70, "size": size}]}  # noqa: E731
    end = {"kind": "end", "ja": "また明日", "src": "lib:2"}
    assert "same place and size" in whole.look({"scenes": [draw(50, 1.5)] * 4 + [end]}, [], {})[0]
    assert whole.look({"scenes": [draw(50, 1.5), draw(50, 3), draw(30, 1.5), draw(50, 1.5), end]}, [], {}) == []
