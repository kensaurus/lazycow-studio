"""Every warning of the explainer checker has its Japanese (studio.explainer_ja), read out of the checkers themselves."""
import ast
import re

import pytest

from studio import explainer, explainer_ja
from studio.config import ROOT

JA = re.compile("[\u3041-\u30ff]")


def sentences(name):
    """The f-strings a checker adds to its warnings, each value filled in: a scene's place in front, a number after."""
    tree = ast.parse((ROOT / "py" / "studio" / f"{name}.py").read_text(encoding="utf-8"))
    for call in ast.walk(tree):
        if not (isinstance(call, ast.Call) and isinstance(call.func, ast.Attribute) and call.func.attr in ("append", "extend") and isinstance(call.func.value, ast.Name)):
            continue
        if call.func.value.id != ("out" if name in ("whole",) else "warnings"):
            continue
        for text in (x for x in ast.walk(call.args[0]) if isinstance(x, ast.JoinedStr) or x is call.args[0] and isinstance(x, ast.Constant)):
            if isinstance(text, ast.Constant):
                yield text.value
                continue
            out = ""
            for i, v in enumerate(text.values):
                out += v.value if isinstance(v, ast.Constant) else "scene 1 (card)" if i == 0 and isinstance(v.value, ast.Name) else "3"
            if len(re.findall("[a-z]", out)) > 20:  # a whole sentence, not a piece of one
                yield out


@pytest.mark.parametrize("name", ["explainer", "whole", "explainer_sound", "facts"])
def test_every_sentence_in_the_source_has_its_japanese(name):
    got = list(sentences(name))
    assert len(got) >= 3
    left = [t for t in got if not explainer_ja.ja(t) and "{w}" not in t]
    assert not left, left


@pytest.mark.parametrize(("en", "says"), [
    ("scene 2 (draw): the words 「朝」 stand on the campfire; x 30, y 40 is free", "scene 2 (draw): 「朝」が焚き火に重なっています。x 30、y 40 が空いています"),
    ("scene 2 (draw): the words 「朝」 cover the face of the person", "scene 2 (draw): 「朝」が人の顔を隠しています"),
    ("scene 2 (draw): the words 「朝」 stand on 「夜」", "scene 2 (draw): 「朝」が「夜」に重なっています"),
    ("scene 2 (draw): the tent stands in front of the face of the person; move one of them, or list the person after it", "scene 2 (draw): テントが人の顔を隠しています。どちらかを動かすか、人を後に並べてください"),
    ("scene 2 (draw): the captions cover the face of the person; move it up", "scene 2 (draw): 字幕が人の顔を隠しています。上へ動かしてください"),
    ("scene 9 (end): the words are about winter, and library id 12 was taken in month 7; choose a picture of the season", "scene 9 (end): 言葉は冬の話ですが、素材 12 は7月の撮影です。季節の合うものを選んでください"),
    ("yt: reads like a children's book: すこし → 少し; ぜんぶ → 全部. Use the usual kanji", "yt: 絵本のように読めます：すこし → 少し; ぜんぶ → 全部。ふつうの漢字で書いてください（読み方は voice.readings で決められます）"),
    ("title: 「amazing」 is stock filler; say the plain fact instead", "title: 「amazing」は決まり文句です。事実をそのまま書いてください"),
])
def test_a_warning_keeps_its_place_and_names_things_in_japanese(en, says):
    assert explainer_ja.ja(en) == says


def test_the_checker_answers_both_languages_in_step():
    script = {"slug": "tea-cat", "title": "猫の話", "accent": "#2f6b3f", "music": "off", "yt": "猫の話。 #猫", "ig": "猫の話。", "tags": ["猫"],
              "scenes": [{"kind": "cover", "sec": 9, "ja": "すこし 太った！"}, {"kind": "card", "sec": 6, "ja": "冬の毛です"}, {"kind": "card", "sec": 5, "ja": "また明日"}]}
    got = explainer.check(script, lib={}, facts={}, others=[])
    assert len(got["warnings"]) == len(got["warningsJa"]) >= 4
    for en, said in zip(got["warnings"], got["warningsJa"], strict=True):
        assert JA.search(said) and said != en and said.split(":")[0] == en.split(":")[0], en
    assert explainer_ja.ja("a sentence nobody wrote") is None
