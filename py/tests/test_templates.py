"""Templates (studio.templates) and lesson scenes (studio.lesson): every template makes a script that passes its check in both
languages, says each part when it is shown, and names what is still empty. Neutral words only: this file is exported."""
import pytest

from studio import explainer as ex
from studio import explainer_sound as sound
from studio import lesson, pull, templates, trick

NONE = {"find": lambda *a: None, "taken": set()}
LESSONS = [(r["id"], t) for r in templates.recipes() if r["group"] == "language" for t in r["examples"]]
PLAY = [r["id"] for r in templates.recipes() if r["group"] == "play"]


def made(recipe, lang="en", learn="", **over):
    r = templates.find(recipe)
    return pull.start({"recipe": recipe, "lang": lang, "learn": learn, "fields": {**templates.example(r, learn, lang), **over}}, **NONE)


@pytest.mark.parametrize("lang", ["en", "ja"])
@pytest.mark.parametrize("recipe, learn", [*LESSONS, *((p, "") for p in PLAY)])
def test_every_template_makes_a_script_that_passes_its_check(recipe, learn, lang):
    s = made(recipe, lang, learn)
    res = ex.check(s, lib={}, facts={}, others=[])
    assert res["ok"], res["errors"]
    assert 15 <= res["seconds"] <= 40
    hurried = [w for w in res["warnings"] if "hurr" in w]
    assert not hurried, hurried
    assert (s.get("learn") or {}).get("lang", "") == learn and "{" not in str(s["yt"]) + s["title"]


def test_ids_are_one_of_a_kind_and_every_tab_has_templates():
    ids = [r["id"] for r in [*pull.recipes(), *templates.recipes()]]
    assert len(ids) == len(set(ids))
    # Questions have their recipes in pulls.json, picture ideas their sets in tricks.json.
    assert {g["id"] for g in templates.groups()} == {"ask", "picture"} | {r["group"] for r in templates.recipes()}
    assert pull.recipes() and trick.SETS


def test_what_is_empty_is_named_and_a_word_needs_its_meaning():
    with pytest.raises(ValueError, match="Choose the language"):
        pull.start({"recipe": "word", "fields": {}}, **NONE)
    with pytest.raises(ValueError, match="Still empty: The word"):
        pull.start({"recipe": "word", "learn": "th", "fields": {}}, **NONE)
    with pytest.raises(ValueError, match="what it means: The word"):
        made("word", learn="th", word={"t": "มา"})


def test_the_right_answer_moves_and_stays_right():
    places = set()
    for right in ("Yes", "No", "Tea", "Milk", "Rain", "Bread"):
        q = made("guess", right=right)["scenes"][0]
        assert q["options"][q["answer"] - 1]["ja"] == right
        places.add(q["answer"])
    assert len(places) > 1


def test_a_script_without_the_optional_lines_leaves_them_out():
    s = made("chat", learn="th", l3="", l4="")
    assert len(s["scenes"][0]["lines"]) == 2 and ex.check(s, lib={}, facts={}, others=[])["ok"]


# ---------- the scenes ----------
QUIZ = {"kind": "quiz", "sec": 7, "ja": "Which one?", "word": {"t": "หมา"}, "options": [{"ja": "dog"}, {"ja": "horse"}], "answer": 1}


def test_the_parts_come_one_after_another_with_time_to_think():
    bits, at = lesson.pieces(QUIZ), lesson.beats(QUIZ, [1.0, 0.6, 0, 0.5])
    assert [b["text"] for b in bits] == ["Which one?", "หมา", "", "dog"] and [b["learn"] for b in bits] == [False, True, False, False]
    assert at == sorted(at) and at[1] >= at[0] + 1.0 and at[3] - at[2] >= 2.4 and at[3] + 0.5 <= 7
    tight = lesson.beats({**QUIZ, "sec": 3}, [1.0, 0.6, 0, 0.5])
    assert tight == sorted(tight) and tight[-1] < 3, "a scene that is too short still shows its answer"


def test_the_language_is_the_one_named_or_the_one_the_letters_are_from():
    assert lesson.tongue({"scenes": [QUIZ]}) == "th" and lesson.tongue({"learn": {"lang": "es"}, "scenes": [QUIZ]}) == "es"
    assert lesson.tongue({"scenes": [{"kind": "word", "word": {"t": "hola"}}]}) == ""
    assert sound.lang_of({"scenes": [{"kind": "cover", "ja": "สวัสดี"}]}) == "th" and sound.lang_of({"scenes": [{"kind": "cover", "ja": "hello"}]}) == "en"


@pytest.mark.parametrize("scene, said", [
    ({**QUIZ, "answer": 3}, "answer is the number"), ({**QUIZ, "options": [{"ja": "dog"}]}, "options"),
    ({"kind": "word", "sec": 5, "ja": "x", "word": {"t": "มา"}}, "ja is missing"),
    ({"kind": "tones", "sec": 5, "ja": "x", "words": [{"t": "มา", "ja": "come", "tones": ["mid"]}, {"t": "ม้า", "ja": "horse"}]}, "tones is missing"),
    ({"kind": "tones", "sec": 5, "ja": "x", "words": [{"t": "มา", "ja": "come", "tones": ["loud"]}, {"t": "ม้า", "ja": "horse", "tones": ["high"]}]}, "tones is a list"),
    ({"kind": "talk", "sec": 5, "ja": "x", "lines": [{"who": "c", "ja": "Hi"}, {"who": "b", "ja": "Hi"}]}, 'who is "a"'),
])
def test_a_lesson_scene_that_is_wrong_says_what_to_write(scene, said):
    s = {"slug": "t", "title": "t", "yt": "y", "ig": "i", "scenes": [scene, {"kind": "quote", "sec": 6, "ja": "x"}, {"kind": "end", "sec": 5, "ja": "x"}]}
    assert any(said in e for e in ex.check(s, lib={}, facts={}, others=[])["errors"]), said


def test_marks_over_and_under_a_letter_take_no_room():
    assert ex.text_em("ม้า") == ex.text_em("มา") and ex.text_em("안녕") == 2


def test_each_line_can_be_recorded_and_a_recording_comes_first(monkeypatch, tmp_path):
    from studio import voice as V

    s = made("word", learn="th")
    rows = sound.lines(s)
    assert [r["line"] for r in rows if r["learn"]] == ["ขอบคุณ", "นี่ค่ะ", "ขอบคุณค่ะ"] and {r["lang"] for r in rows} == {"th", "en"}
    monkeypatch.setattr(V, "pick", lambda lang, wanted="": None)
    monkeypatch.setattr(sound, "own_folder", lambda: tmp_path)
    scenes = [dict(x) for x in s["scenes"]]
    assert sound.voice(s, scenes, tmp_path)[0] == []
    clip = tmp_path / "mine.wav"
    clip.write_bytes(b"x")
    monkeypatch.setattr(V, "own", lambda folder, asked: {"ขอบคุณ": {"file": str(clip), "seconds": 0.8}})
    said, notes = sound.voice(s, scenes, tmp_path)
    assert len(said) == 4, "twice in the word scene, twice in the viewer's turn"
    assert all(a["at"] + a["sec"] <= b["at"] for a, b in zip(said, said[1:]))
    assert any("No Thai voice" in n for n in notes)
