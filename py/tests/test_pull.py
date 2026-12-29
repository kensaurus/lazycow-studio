"""What makes a viewer stay and press (studio.pull): the marks on a script, a whole script from a question, the questions
people ask. Neutral words only (Cafe Kumo): this file is exported."""
import json

import pytest

from studio import explainer as ex
from studio import pull


def film(*scenes, **over):
    return {"slug": "kumo-q", "title": "Q", "yt": "y", "ig": "i", "tags": [], "scenes": list(scenes), **over}


GOOD = film(
    {"kind": "cover", "sec": 3, "ja": "コーヒーは\n*冷めると*まずい？", "src": "lib:102@1+4"},
    {"kind": "quote", "sec": 4, "ja": "いいえ。*60℃*で甘くなります", "src": "lib:102@5+4.5"},
    {"kind": "quote", "sec": 5, "ja": "熱いと舌が甘さを感じにくいから"},
    {"kind": "end", "sec": 3.5, "ja": "*飲みくらべ*に来てください", "lines": ["Cafe Kumo"], "src": "lib:101"},
)
KUMO = ["Cafe Kumo"]


def marks(script, **kw):
    got = pull.read(script, others=kw.pop("others", []), names=KUMO, moving=kw.pop("moving", True))
    return {p["id"]: p["verdict"] for p in got["parts"]}, got


def test_a_question_answered_early_with_a_reason_and_one_next_step_has_every_mark():
    seen, got = marks(GOOD)
    assert seen == {"hook": "ok", "short": "ok", "moves": "ok", "flat": "ok", "answer": "ok", "why": "ok", "brand": "ok", "press": "ok", "fresh": "ok", "own": "ok",
                    "shown": "look"}  # words on footage from the opening to the end: the idea is told, not shown
    assert got["good"] == got["of"] - 1 == 10 and got["opens"] == "question"


@pytest.mark.parametrize("change, part, scene", [
    (lambda s: s[0].update(ja="朝のカフェの\n静かな時間"), "hook", 0),
    (lambda s: s[0].update(ja="コーヒーは時間がたって冷めてしまうと\nほんとうにおいしくなくなるの？"), "short", 0),
    (lambda s: s[1].update(ja="コーヒーのお話です"), "answer", 1),
    (lambda s: s[1].pop("src"), "flat", 1),
    (lambda s: s[0].update(sec=7), "answer", 1),
    (lambda s: s[2].update(ja="お店は駅の前にあります"), "why", None),
    (lambda s: s[0].update(ja="Cafe Kumoの\nコーヒーはなぜ甘い？"), "brand", 0),
    (lambda s: s[3].update(lines=["Cafe Kumo", "予約はこちら", "地図を見る"]), "press", 3),
])
def test_each_weak_part_is_named_with_its_scene(change, part, scene):
    s = json.loads(json.dumps(GOOD))
    change(s["scenes"])
    _, got = marks(s)
    bad = {p["id"]: p for p in got["parts"] if p["verdict"] == "look"}
    assert part in bad and bad[part].get("scene") == scene and bad[part]["says"].endswith((".", "?"))


@pytest.mark.parametrize("scene, line, part", [
    (1, "味は、*変わりません*", "answer"), (1, "逆です", "answer"), (1, "ちがいます", "answer"),
    (3, "コーヒー好きの人に、\n*送る*", "press"), (3, "熱いのと冷たいの、\n*どっち派？*", "press"), (3, "冷ましたことがある人、\n*手をあげて*", "press"),
])
def test_a_plain_no_answers_and_a_question_back_or_send_it_is_a_next_step(scene, line, part):
    s = json.loads(json.dumps(GOOD))
    s["scenes"][scene]["ja"] = line
    assert marks(s)[0][part] == "ok"


def test_a_still_first_picture_is_said_and_a_film_that_cannot_have_a_clip_is_not_asked_for_one():
    assert marks(GOOD, moving=False)[0]["moves"] == "look"
    assert "moves" not in marks(GOOD, moving=None)[0]


def test_an_opening_that_asks_nothing_owes_no_answer():
    s = json.loads(json.dumps(GOOD))
    s["scenes"][0]["ja"] = "3つの数字で\nわかるコーヒー"
    assert "answer" not in marks(s)[0]


def test_openings_that_are_all_alike_are_said_and_plain_statements_are_not_a_family():
    asks = [film({"kind": "cover", "sec": 3, "ja": f"{x}は本当？"}) for x in "あいうえ"]
    assert marks(GOOD, others=asks)[0]["fresh"] == "look"
    plain = [film({"kind": "cover", "sec": 3, "ja": f"{x}の朝"}) for x in "あいうえ"]
    assert marks(GOOD, others=plain)[0]["fresh"] == "ok"


def test_english_scripts_are_read_too():
    s = film({"kind": "cover", "sec": 3, "ja": "Is cold coffee *bad*?"}, {"kind": "quote", "sec": 4, "ja": "No. It turns *sweeter*"},
             {"kind": "quote", "sec": 5, "ja": "Because heat hides the sugar"}, {"kind": "end", "sec": 3, "ja": "Come and taste", "lines": ["Cafe Kumo"]})
    assert {k for k, v in marks(s)[0].items() if v != "ok"} == {"shown"}


def test_a_script_with_nothing_in_it_is_read_without_a_fall():
    for s in ({}, {"scenes": []}, {"scenes": [None, "x"]}, {"scenes": [{"kind": "cover"}]}):
        assert isinstance(pull.read(s, others=[], names=[], moving=None)["parts"], list)


def test_check_carries_the_marks_and_they_stop_nothing():
    dull = film({"kind": "cover", "sec": 4, "ja": "朝の時間"}, {"kind": "quote", "sec": 6, "ja": "静かです"}, {"kind": "end", "sec": 5, "ja": "また"})
    res = ex.check(dull, lib={}, facts={}, others=[])
    assert res["ok"], res["errors"]
    assert any(p["verdict"] == "look" for p in res["pull"]["parts"])


# ---------- a whole script from a question ----------
FIELDS = {"question": "コーヒーは冷めるとまずい？", "answer": "いいえ。60℃で甘くなります", "why": "熱いと舌が甘さを感じにくいから",
          "place": "冷めても甘い豆を選んでいます", "press": "飲みくらべに来てください"}


@pytest.mark.parametrize("recipe", [r["id"] for r in pull.recipes()])
@pytest.mark.parametrize("lang", ["ja", "en"])
def test_every_recipe_makes_a_script_that_passes_the_check(recipe, lang):
    fields = FIELDS if lang == "ja" else {"question": "Is cold coffee bad?", "answer": "No. It turns sweeter", "why": "Because heat hides the sugar",
                                          "place": "We pick beans that stay sweet", "press": "Come and taste both"}
    s = pull.start({"recipe": recipe, "lang": lang, "fields": fields}, find=lambda *a: None, taken=set())
    res = ex.check(s, lib={}, facts={}, others=[])
    assert res["ok"], res["errors"]
    assert 15 <= res["seconds"] <= 30
    assert ex.sample_lines(s) == [], "every line is the person's own"
    assert fields["question"] in s["title"].replace("\n", "") and fields["answer"] in s["yt"]


def test_the_question_recipe_earns_every_mark_it_can():
    s = pull.start({"recipe": "question", "lang": "ja", "fields": FIELDS}, find=lambda *a: None, taken=set())
    assert {p["id"] for p in pull.read(s, others=[], names=KUMO, moving=None)["parts"] if p["verdict"] == "look"} == {"shown"}, "a drawing is the person's to add"


def test_a_film_with_no_picture_at_all_is_drawn_by_choice_and_a_photo_on_one_side_is_a_picture():
    bare = json.loads(json.dumps(GOOD))
    for s in bare["scenes"]:
        s.pop("src", None)
    assert "flat" not in marks(bare)[0]
    bare["scenes"][2] = {"kind": "pair", "sec": 5, "ja": "だから", "left": {"ja": "熱い", "icon": "mug", "src": "lib:101"}, "right": {"ja": "冷たい", "icon": "mug"}}
    assert marks(bare)[0]["flat"] == "ok"


def test_the_shot_goes_on_behind_the_words_until_the_clip_is_over(monkeypatch):
    monkeypatch.setattr(ex, "lib_rows", lambda ids: {102: {"id": 102, "kind": "video", "duration": 10.0}})
    s = pull.start({"recipe": "question", "lang": "ja", "fields": FIELDS}, find=lambda w, sec, moving: "lib:102@1+3.5" if moving else None, taken=set())
    assert [x.get("src") for x in s["scenes"]] == ["lib:102@1+3.5", "lib:102@4.5+4.5", None, None, None], "4.5 s are left after the first shot, then the clip is over"


def test_words_left_out_are_sample_words_that_never_go_out_by_themselves():
    s = pull.start({"recipe": "question", "lang": "ja", "fields": {"question": "予約はいる？"}}, find=lambda *a: None, taken=set())
    assert len(ex.sample_lines(s)) >= 3


def test_a_moving_clip_is_found_for_the_first_picture_and_a_taken_name_is_not_used_again():
    asked = []

    def find(words, sec, moving):
        asked.append((words, moving))
        return "lib:102@1+4" if moving else "lib:101"
    s = pull.start({"recipe": "question", "lang": "en", "fields": {"question": "Is cold coffee bad?"}, "look": "steam over a cup"}, find=find, taken={"is-cold-coffee-bad"})
    assert s["scenes"][0]["src"] == "lib:102@1+4" and asked[0] == ("steam over a cup", True)
    assert s["slug"] == "is-cold-coffee-bad-2"


@pytest.mark.parametrize("moving", [True, False])
def test_a_picture_a_person_took_out_and_a_filler_shot_are_never_picked(monkeypatch, moving):
    from studio import library, opening

    row = {"kind": "video", "duration": 9, "path": "C:/f/a.mp4", "person": 0, "faces": 0, "vetoed": False, "junk": 0.1}
    rows = [{**row, "id": 1, "vetoed": True}, {**row, "id": 2, "junk": 0.45}, {**row, "id": 3, "junk": None}]
    monkeypatch.setattr(library, "items", lambda *a, **k: rows)
    monkeypatch.setattr(opening, "liveliest", lambda clips, sec: {"clip": clips[0], "start": 1} if clips else None)
    assert pull.find_picture("steam over a cup", 3, moving).startswith("lib:3@")
    rows.pop()
    assert pull.find_picture("steam over a cup", 3, moving) is None


def test_an_unknown_recipe_is_refused_in_words():
    with pytest.raises(ValueError, match="recipe: one of"):
        pull.start({"recipe": "viral"}, find=lambda *a: None, taken=set())


# ---------- the questions people ask ----------
@pytest.fixture
def home(tmp_path, monkeypatch):
    monkeypatch.setattr(pull, "QUESTIONS", tmp_path / "questions.json")
    return tmp_path


COMMENTS = [{"text": "犬は入れますか？", "kind": "question", "lang": "ja", "at": "2026-12-01T00:00:00+00:00", "network": "youtube"},
            {"text": "最高！", "kind": "praise", "lang": "ja", "at": "2026-12-02T00:00:00+00:00", "network": "youtube"}]
ANSWERS = {"topics": {"price": {"ja": "人数で決まります。", "en": "It depends on how many you are.", "saved": True},
                      "booking": {"ja": "", "en": "", "saved": False}}}


def test_questions_come_from_comments_the_person_and_their_own_answers(home):
    pull.keep("予約はいりますか？")
    pull.keep("予約はいりますか？")
    got = pull.questions(comments=COMMENTS, answers=ANSWERS, scripts=[film({"kind": "cover", "sec": 3, "ja": "犬は\n入れますか？"}, slug="dogs")], lang="ja")
    by = {q["from"]: q for q in got}
    assert [q["from"] for q in got].count("you") == 1 and set(by) == {"comment", "you", "answers"}
    assert by["comment"]["q"] == "犬は入れますか？" and by["comment"]["used"] == "dogs"
    assert by["answers"]["answer"] == "人数で決まります。" and "used" not in by["you"]
    assert "最高！" not in json.dumps(got, ensure_ascii=False)


def test_a_question_can_be_taken_off_and_an_empty_one_is_refused(home):
    pull.keep("予約はいりますか？")
    pull.drop("予約はいりますか？")
    assert pull.questions(comments=[], answers={}, scripts=[], lang="ja") == []
    with pytest.raises(ValueError):
        pull.keep("  ")


# ---------- a reel's headline ----------
@pytest.mark.parametrize("line, holds", [
    ("炎の中で、木は\n*燃えていません*", True), ("寒いのに、太陽は\nいちばん近い", True), ("雪かきを明日にすると、\n*損*をします", True), ("丸い炎は、\n宇宙だけです", True),
    ("Wood does not burn", True), ("You pour it wrong", True),
    ("朝のカフェの\n静かな時間", False), ("いつでも、あたたかい\n窓ぎわの席", False), ("A quiet morning at the cafe", False),
])
def test_a_line_that_goes_against_a_belief_holds_without_a_question_mark(line, holds):
    assert pull._hook(line) is holds


def test_a_reels_headline_is_read_the_same_way():
    calm = {p["id"]: p["verdict"] for p in pull.headline("静かな朝の時間", others=[])}
    ask = {p["id"]: p["verdict"] for p in pull.headline("朝は何度まで下がる？", others=["夜は何度？", "雨の日は？", "犬もいい？", "駅から近い？"])}
    assert calm == {"hook": "look", "fresh": "ok"} and ask == {"hook": "ok", "fresh": "look"}
