"""A drawn scene (studio.drawn): what a script may ask for, the spoken line and its captions, and the marks that see
sameness. Neutral words only: this file is exported."""
import json

import pytest

from studio import drawn, pull
from studio import explainer as ex
from studio import explainer_sound as sound


def scene(**over):
    return {"kind": "draw", "sec": 4, "ja": "冷めると*甘い*", "say": "コーヒーは、冷めると甘くなります。", "sky": "room", "ground": "floor",
            "things": [{"is": "mug", "x": 50, "y": 70, "do": "bob"}, {"is": "bubble", "x": 60, "y": 40, "text": "へえ", "at": 1.5}], **over}


def film(*scenes, slug="kumo-1"):
    return {"slug": slug, "title": "T", "yt": "y", "ig": "i", "tags": [], "scenes": list(scenes)}


def test_an_odd_scene_is_answered_in_words_and_never_stops_the_check():
    heat = {"is": "hare", "x": 50, "y": 70, "do": "hop", "of": "heat"}
    assert any("of: only a stream" in e for e in drawn.check(scene(things=[heat])))
    for odd in (["hare"], {"a": 1}, 5, None):
        assert any(".is: one of" in e for e in drawn.check(scene(things=[{"is": odd, "x": 50, "y": 70}])))
        assert odd is None or any(".mood: one of" in e for e in drawn.check(scene(things=[{"is": "mug", "x": 50, "y": 70, "mood": odd}])))
    assert any("look.by" in e for e in drawn.check(scene(look={"x": 50, "y": 50, "zoom": 2, "by": "slow"})))


def test_a_line_of_marks_only_reads_the_words_on_the_screen():
    s = scene(say="**")
    assert sound.words(s) == "冷めると甘い" and sound.subs(film(s, scene()), [s, scene()], [])[0]["at"] >= 4


def test_a_whole_scene_passes_and_its_words_are_read_by_the_fact_guard():
    assert drawn.check(scene()) == []
    assert drawn.words(scene()) == ["へえ"] and drawn.starts(scene()) == [1.5]
    texts = [t for _, t in ex._texts(film(scene(), scene(), scene()))]
    assert "コーヒーは、冷めると甘くなります。" in texts and "へえ" in texts


@pytest.mark.parametrize("over, says", [
    ({"sky": "purple"}, "sky: one of"),
    ({"things": []}, "a list of 1 to"),
    ({"things": [{"is": "dragon", "x": 1, "y": 1}]}, "things[1].is"),
    ({"things": [{"is": "mug", "x": "left", "y": 50, "do": "bob"}]}, "(mug).x"),
    ({"things": [{"is": "mug", "x": 50, "y": 50, "do": "fly"}]}, ".do: one of"),
    ({"things": [{"is": "mug", "x": 50, "y": 50, "at": 9}]}, "after the scene is over"),
    ({"things": [{"is": "stream", "x": 50, "y": 50}]}, ".to: where it goes"),
    ({"things": [{"is": "label", "x": 50, "y": 8, "text": "上"}]}, "under the title"),
    ({"things": [{"is": "mug", "x": 50, "y": 50}]}, "nothing moves"),
    ({"look": {"zoom": 9}}, "look:"),
])
def test_what_cannot_be_drawn_is_said_in_words(over, says):
    assert any(says in e for e in drawn.check(scene(**over))), drawn.check(scene(**over))


def test_captions_follow_the_voice_and_only_scenes_with_a_spoken_line_have_them():
    script = film(scene(), {"kind": "quote", "sec": 3, "ja": "それだけ"}, scene(say="もう一度、飲んでみてください。"))
    got = sound.subs(script, script["scenes"], [{"file": "x/say-1.wav", "at": 0.3, "sec": 2.0}])
    assert "".join(x["text"] for x in got if x["to"] <= 4) == "コーヒーは、冷めると甘くなります。".replace(" ", "")
    assert got[0]["at"] == 0.3 and all(x["at"] >= 7 for x in got if x["to"] > 4)
    assert all(a["at"] < a["to"] for a in got)


def marks(script, others=()):
    return {p["id"]: p["verdict"] for p in pull.read(script, others=list(others), names=[], moving=True)["parts"]}


def words_only(n, clip="lib:7"):
    return film({"kind": "cover", "sec": 3, "ja": "なぜ？", "src": f"{clip}@0+3"}, {"kind": "type", "sec": 4, "ja": "いいえ", "src": f"{clip}@3+4"},
                {"kind": "quote", "sec": 4, "ja": "熱いから"}, {"kind": "end", "sec": 3, "ja": "見てみて"}, slug=f"kumo-{n}")


def test_words_on_footage_are_not_showing_and_a_drawing_is():
    assert marks(words_only(1))["shown"] == "look"
    assert marks(film(words_only(1)["scenes"][0], scene(), scene(), words_only(1)["scenes"][3]))["shown"] == "ok"


def test_the_third_film_built_the_same_way_is_named_and_so_are_the_same_clips():
    assert marks(words_only(1, "lib:1"), [words_only(2, "lib:2")])["own"] == "ok"
    assert marks(words_only(1, "lib:1"), [words_only(2, "lib:2"), words_only(3, "lib:3")])["own"] == "look"
    pair = lambda a, b: film({"kind": "cover", "sec": 3, "ja": "なぜ？", "src": a}, scene(), {"kind": "end", "sec": 3, "ja": "見て", "src": b})
    assert marks(pair("lib:1@0+3", "lib:2"), [film(scene(), {"kind": "report", "sec": 3, "ja": "a", "src": "lib:1@9+3"}, {"kind": "end", "sec": 3, "ja": "b", "src": "lib:2"})])["own"] == "look"


def test_an_app_screen_behind_words_is_cut_off_and_a_screen_scene_is_whole():
    screens = lambda kind: film({"kind": kind, "sec": 3, "ja": "開く？", "src": "app:kumo/home"}, scene(), {"kind": "end", "sec": 3, "ja": "見て"})
    assert marks(screens("cover"))["whole"] == "look" and marks(screens("screen"))["whole"] == "ok"
    assert "whole" not in marks(words_only(1))


def test_the_list_is_whole():
    t = json.loads((drawn.ROOT / "shared" / "drawings.json").read_text(encoding="utf-8"))
    assert set(t["whole"]) | set(t["text"]) <= set(t["things"])


def test_a_thing_can_keep_its_back_to_a_light_and_says_what_is_missing():
    moth = {"is": "moth", "x": 8, "y": 48, "back": True, "to": {"x": 38, "y": 42}}
    assert any("turns its back to" in e for e in drawn.check(scene(things=[moth])))
    assert not drawn.check(scene(things=[{**moth, "around": {"x": 55, "y": 62}}]))
