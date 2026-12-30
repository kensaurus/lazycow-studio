"""Where a written line of Japanese ends (studio.breaks). Neutral words only: this file is exported."""
import pytest

from studio import breaks


@pytest.mark.parametrize("wrote, drawn", [
    ("日の出のあと\nも、冷える", "日の出のあとも、\n冷える"),
    ("*日の出のあと*\nも、冷える", "*日の出のあと*も、\n冷える"),
    ("日の出のあと\n*も、冷える*", "日の出のあとも、\n*冷える*"),
    ("朝の空気\nが冷たい", "朝の空気が\n冷たい"),
    ("本当に寒い\n。だから厚着", "本当に寒い。\nだから厚着"),
    ("湿度\n70%で、窓が曇る", "湿度70%で、\n窓が曇る"),
    ("湿度\n70%で曇る", "湿度70%で曇る"),
    ("外の湿度は70\n%です", "外の湿度は\n70%です"),
])
def test_a_line_end_inside_a_phrase_is_moved(wrote, drawn):
    assert breaks.mend(wrote) == drawn and breaks.mend(drawn) == drawn


@pytest.mark.parametrize("text", [
    "雪が積もった。\nでも、平気", "雪が積もった\nでも、平気", "夜は長い\nが、星が出る", "つづいて、2回目\n…もう終わり", "志望動機は？\n*…………*", "12:10\nまだ、粉です", "ヒント1\n実は、麺",
    "個室\n1日5組まで", "跡を残さない\n*7つの原則*", "寒さは\n*0.5〜1度*下がる", "薪は\nより乾いたものを", "残り30\n分厚い本", "朝は\nもう少し寝る", "A day\nin 3 steps", "一行だけ", "はい\nはい、どうぞ", ""])
def test_a_line_end_a_person_chose_stays(text):
    assert breaks.mend(text) == text and breaks.bad(text) == []


def test_a_move_the_page_has_no_room_for_is_said_and_not_made():
    text = "あいうえおかきくけこ山\nも、冷える"
    assert breaks.mend(text, 11) == text and breaks.bad(text, 11) == ["あいうえおかきくけこ山／も、冷える"]
    assert breaks.mend(text, 14) != text and breaks.bad(text, 14) == []


def test_every_written_line_of_a_scene_is_settled_before_it_is_drawn():
    scenes = [{"kind": "cover", "ja": "日の出のあと\nも、冷える"}, {"kind": "steps", "ja": "二つ", "steps": [{"ja": "朝の空気\nが冷たい"}]}, {"kind": "myth", "ja": "x", "myth": {"ja": "朝の空気\nが冷たい"}}]
    breaks.settle(scenes)
    assert [scenes[0]["ja"], scenes[1]["steps"][0]["ja"], scenes[2]["myth"]["ja"]] == ["日の出のあとも、\n冷える", "朝の空気が\n冷たい", "朝の空気が\n冷たい"]
