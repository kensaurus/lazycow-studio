"""Wording that reads as machine-written, across a whole film, and the same line written as a person would (studio.tells)."""
import pytest

from studio import tells

CFG = {"level": "warn", "off": [], "extra": []}


def film(**more):
    return {"slug": "f", "title": "雪の朝", "scenes": [{"kind": "cover", "ja": "雪の朝"}], **more}


def ids(script, cfg=CFG):
    return [s["id"] for s in tells.film(script, cfg)]


def test_every_line_is_read_and_its_path_leads_to_it():
    s = film(scenes=[{"ja": "x"}, {"items": [{"ja": "唯一無二の宿"}]}], yt="ぜひ一度どうぞ")
    got = {tuple(x["path"]) for x in tells.film(s, CFG)}
    assert got == {("scenes", 1, "items", 0, "ja"), ("yt",)}


def test_plain_words_in_a_list_are_read_too():
    s = film(scenes=[{"kind": "end", "ja": "宿", "lines": ["唯一無二の宿"]}, {"kind": "compare", "left": {"items": ["唯一無二の湯"]}},
                     {"kind": "draw", "things": [{"id": "唯一無二", "text": "唯一無二の雪", "src": "唯一無二.jpg"}]}])
    assert {tuple(x["path"]) for x in tells.film(s, CFG)} == {("scenes", 0, "lines", 0), ("scenes", 1, "left", "items", 0), ("scenes", 2, "things", 0, "text")}


def test_the_same_ending_four_times_in_a_row_is_a_sign_and_three_is_not():
    says = lambda n: [{"say": t} for t in ["朝になりました。", "雪がやみました。", "犬が走りました。", "湯がわきました。"][:n]]
    assert "film-endings" in ids(film(scenes=says(4))) and "film-endings" not in ids(film(scenes=says(3)))


def test_commas_everywhere_in_a_caption_are_a_sign():
    much = "今日は、朝から、雪が、とても、静かに、降っていて、森の、木も、道も、屋根も、全部が、白く、なって、しまいました。" * 2
    assert "film-commas" in ids(film(yt=much)) and "film-commas" not in ids(film(yt=much.replace("、", "")))


def test_turning_every_sentence_round_is_a_sign():
    turn = [{"say": f"{a}ではなく{b}。"} for a, b in (("雪", "霜です"), ("朝の光", "火の色"), ("道", "川だった"))]
    assert "film-turned" in ids(film(scenes=turn)) and "film-turned" not in ids(film(scenes=turn[:2]))


def test_sentences_of_one_length_are_a_sign():
    even = [{"say": c * 9 + "。"} for c in "雪木山川空星"]
    assert "film-even" in ids(film(scenes=even))
    assert "film-even" not in ids(film(scenes=[*even[:5], {"say": "静かな静かな静かな静かな静かな朝が来た。"}, {"say": "ほら雪だ。"}]))


def test_a_project_switches_a_sign_off_and_a_lesson_is_left_alone():
    s = film(yt="唯一無二の宿")
    assert ids(s) == ["ja-inflated"] and not ids(s, {**CFG, "off": ["ja-inflated"]}) and not ids(s, {**CFG, "level": "off"})
    assert not ids({**s, "learn": {"lang": "th"}})


def test_numbers_and_names_are_kept():
    assert tells.kept("標高1,200mのカフェ", "1,200mにあるカフェ") == []
    assert tells.kept("標高1,200mのカフェ", "高い所のカフェ") == ["1,200"]
    assert tells.kept("雪が降る", "雪が3回降る") == ["3"]
    assert "Asama" in tells.kept("We saw Mount Asama", "We saw a mountain")
    assert tells.kept("10組で100台まで", "100台まで") == ["10"], "10 is not in 100"
    assert tells.kept("浅間山の朝は静か", "山の朝は静か") == ["浅間山"] and tells.kept("三人で来た", "みんなで来た") == ["三"]
    assert tells.kept("静かなロケーション", "静かな所") == [] and tells.kept("レンガの炉", "石の炉") == ["レンガ"]
    for before, after in (("−5℃の朝", "5℃の朝"), ("-5 degrees", "5 degrees"), ("マイナス5度の朝", "5度の朝")):
        assert tells.kept(before, after), before
    assert tells.kept("−5℃の朝", "マイナス5℃の朝") == [] and tells.kept("10–20人", "10-20人") == []
    assert tells.kept("Kusatsu is quiet at dawn", "The town is quiet at dawn") == ["Kusatsu"], "a name that stands only there"
    assert tells.kept("Nestled in the hills. Discover the view", "It is up in the hills. See the view") == []
    assert tells.kept("Asama at 2,568 m", "The peak at 2,568 m", {"Asama"}) == ["Asama"]
    assert tells.kept("Sit by the fire", "Come and sit by the fire", {"Asama"}) == [], "a capital that opens a sentence is no name"


@pytest.fixture
def answers(monkeypatch):
    from studio import research

    monkeypatch.setattr(tells, "settings", lambda: CFG)
    said: dict = {}

    def give(*lines):
        def llm(system, user, **_):
            said["system"], said["user"] = system, user
            return None if lines == (None,) else {"lines": [{"n": i + 1, "text": t} for i, t in enumerate(lines)]}
        monkeypatch.setattr(research, "_llm", llm)
        return said
    return give


def test_a_line_comes_back_before_and_after_and_nothing_is_saved(answers):
    said = answers("朝6時、雪がやんだ宿")
    got = tells.humanize(film(yt="朝6時、唯一無二の雪の宿"))
    assert got["lines"] == [{"path": ["yt"], "before": "朝6時、唯一無二の雪の宿", "after": "朝6時、雪がやんだ宿", "why": got["signs"][0]["why"]}]
    assert "唯一無二" in said["user"] and "every number" in said["system"]


@pytest.mark.parametrize("bad, why", [("雪の宿", "it lost or changed 6"), ("朝6時、珠玉の雪の宿", "still reads"), ("", "no answer"), ("朝6時、\n雪の宿", "marks"), ("朝6時、雪の宿。" * 6, "too long")])
def test_a_rewrite_that_harms_the_line_is_never_offered(answers, bad, why):
    answers(bad)
    got = tells.humanize(film(yt="朝6時、唯一無二の雪の宿"))
    assert not got["lines"] and why in got["left"][0]["why"]


def test_no_signs_asks_nobody_and_no_ai_says_what_to_do(answers):
    answers(None)
    assert tells.humanize(film())["asked"] is False
    with pytest.raises(ValueError, match="Settings"):
        tells.humanize(film(yt="唯一無二の宿"))


def test_an_agent_is_sent_back_once_and_a_person_is_only_told(monkeypatch, tmp_path):
    from studio import explainer

    s = {"slug": "agent-film", "title": "雪の朝", "yt": "唯一無二の宿", "ig": "雪の朝", "tags": [], "scenes": []}
    sign = tells.film(s, CFG)
    monkeypatch.setattr(explainer, "check", lambda script, lib=None: {"slug": s["slug"], "ok": True, "errors": [], "warnings": [], "seconds": 9, "signs": sign})
    writes = []
    monkeypatch.setattr(explainer, "SCRIPTS", tmp_path)
    monkeypatch.setattr(explainer, "_TOLD", {})
    monkeypatch.setattr("studio.projects.load", lambda slug: None)
    monkeypatch.setattr("studio.projects.save", lambda p: writes.append(p["slug"]))
    monkeypatch.setattr(explainer, "project_of", lambda script: {"slug": script["slug"]})
    monkeypatch.setattr("studio.ai.locked", lambda slug: False)
    monkeypatch.setattr(explainer, "with_ending", lambda script, kept: script)
    got = explainer.draft(s, agent=True)
    assert got["refused"] == "wording" and not got["saved"] and "唯一無二" in got["errors"][0]
    assert not writes and not list(tmp_path.iterdir()), "nothing may be written"
    assert explainer.draft(s, agent=True)["saved"], "told once: a line that has to stay goes in the second time"
    explainer._TOLD.clear()
    assert explainer.draft(s, agent=True)["saved"], "and a line that was there before the agent came is not held against it"
