"""
FILE: py/studio/explainer_ja.py
PURPOSE: The explainer checker's warnings in Japanese, for a page that is read in Japanese.
OVERVIEW: ja(warning) -> the same warning in Japanese, its place kept in front ("scene 3 (number) ja: ..."), so the page
          still finds the scene and the field; None for a sentence it does not know (the page then shows the English).
          RULES holds one row per sentence: the English as a pattern, the Japanese with the pattern's groups by number ({thing1}: a drawn thing by its Japanese name).
DEPENDENCIES: studio.drawn (what drawn things are called)
USAGE: explainer.check(script)["warningsJa"]: one entry for each of "warnings", in the same order
NOTES: A new warning needs a row here: py/tests/test_explainer_ja.py reads the sentences out of the checkers and fails without one.
"""
from __future__ import annotations

import re

AT = re.compile(r"^((?:the whole film|scene \d+(?: \([a-z]+\))?[^:「]*|title|yt|ig|bsky|x|facts|fact [^:]+): )(.*)$", re.S)
SEASON = {"spring": "春", "summer": "夏", "autumn": "秋", "winter": "冬"}
FREE = r"(?:; x (?P<x>\S+), y (?P<y>\S+) is free)?"
RULES: tuple[tuple[str, str], ...] = (
    # studio.explainer
    (r"hashtags go in tags; .*", "ハッシュタグは tags に書いてください。説明文の下に自動で付くので、ここに書くと二重になります"),
    (r"([\d.]+) s is long for one idea; viewers swipe on at about 6 s", "{1}秒は、ひとつの話には長めです。6秒ほどで次へ送られます"),
    (r"the first scene is usually the cover .*", "最初の場面はふつう表紙です（一覧に出るのはこの画面です）"),
    (r"the last scene is usually the end card", "最後の場面はふつう締めの画面です"),
    (r"(\d+) characters; the end is cut off past about (\d+)", "{1}文字あります。{2}文字ほどを超えると末尾が切れます"),
    (r"(\d+) characters; the end may be cut off past about (\d+)", "{1}文字あります。{2}文字ほどを超えると末尾が切れることがあります"),
    (r"(\S+) is not after the hour before; the hand goes round to it", "{1}は前の時刻より後ではありません。針が一周して進みます"),
    (r"the line breaks inside a phrase: (.*); break it where a reader pauses", "言葉の途中で改行しています：{1}。読む人が息をつぐ所で改行してください"),
    (r"the clip is ([\d.]+) s for a ([\d.]+) s scene; its last frame is held", "{2}秒の場面に、動画が{1}秒しかありません。最後のコマで止まります"),
    (r"library id (\S+) may show people .*; check the frame before approving", "素材 {1} に人が映っているかもしれません。承認の前に画面を確かめてください"),
    (r"reads like a children's book: (.*?)\. Use the usual kanji(; how .*)?", "絵本のように読めます：{1}。ふつうの漢字で書いてください（読み方は voice.readings で決められます）"),
    # studio.tells
    (r"reads as machine-written \((.*)\)\. (.*)", "機械が書いた文に見えます（{1}）。{2}"),
    # studio.whole
    (r"a plain colour after a film of pictures looks unfinished; .*", "写真や動画が続いた後に無地の画面では、途中で終わったように見えます。写真か動画を付けてください（src）"),
    (r"the words are about (\w+), and library id (\S+) was taken in month (\d+); .*", "言葉は{1}の話ですが、素材 {2} は{3}月の撮影です。季節の合うものを選んでください"),
    (r"scenes 2 to (\d+): all are \"(\w+)\", so they look alike; .*", "場面2〜{1}がすべて「{2}」で、同じに見えます。どれかを別の形（数字、比較、絵）で見せてください"),
    (r"(\d+) drawn scenes have their largest thing at the same place and size; .*", "絵の場面{1}つで、いちばん大きいものが同じ位置と大きさです。ひとつは近づけるか、横へ寄せてください"),
    # studio.drawn
    (r"the words 「(.*?)」 run off the side of the picture" + FREE, "「{1}」が画面の端からはみ出しています{free}"),
    (r"the words 「(.*?)」 stand under the title" + FREE, "「{1}」が見出しに隠れています{free}"),
    (r"the words 「(.*?)」 stand under the captions" + FREE, "「{1}」が字幕に隠れています{free}"),
    (r"the words 「(.*?)」 stand on 「(.*?)」" + FREE, "「{1}」が「{2}」に重なっています{free}"),
    (r"the words 「(.*?)」 stand on the (.*?)" + FREE, "「{1}」が{thing2}に重なっています{free}"),
    (r"the words 「(.*?)」 cover the face of the (.*?)" + FREE, "「{1}」が{thing2}の顔を隠しています{free}"),
    (r"the words 「(.*?)」 hide the (.*?)" + FREE, "「{1}」が{thing2}を隠しています{free}"),
    (r"the (.*) stands in front of the face of the (.*?); move one of them, .*", "{thing1}が{thing2}の顔を隠しています。どちらかを動かすか、{thing2}を後に並べてください"),
    (r"the captions cover the face of the (.*); move it up", "字幕が{thing1}の顔を隠しています。上へ動かしてください"),
    # studio.explainer_sound
    (r"hearing it all and answering takes about ([\d.]+) s, and it lasts ([\d.]+|None) s; .*", "全部聞いて答えるには約{1}秒かかりますが、場面は{2}秒です。長くしないと慌ただしくなります"),
    (r"its words take about ([\d.]+) s to say even when read fast, and it lasts ([\d.]+|None) s; .*", "速く読んでも約{1}秒かかりますが、場面は{2}秒です。長くするか言葉を減らさないと、声が入りません"),
    (r"the voice must hurry to say its words in ([\d.]+|None) s; ([\d.]+) s would sound natural", "{1}秒では早口になります。{2}秒あれば自然に聞こえます"),
    # studio.facts
    (r"none cited, so (\d+) number\(s\) on screen are not checked against the fact registry \((.*)\); .*", "事実の指定がないため、画面の数字{1}件を確かめていません（{2}）。\"facts\": [id] を加えてください"),
    (r"none cited; add \"facts\": .*", "事実の指定がありません。\"facts\": [id] を加えると、言葉の出どころが分かります"),
    (r"used in (\d+) other explainers in the last (\d+) days \((.*)\); .*", "この{2}日間に、ほかの解説動画{1}本で使っています（{3}）。新しい話を選んでください"),
    (r"「(.*)」 is on screen in (\d+) other explainers in the last (\d+) days \((.*)\); .*", "「{1}」は、この{3}日間に、ほかの解説動画{2}本に出ています（{4}）。一度だけにするか、別のことを書いてください"),
    (r"the same first words as (\d+) other explainer\(s\) \((.*)\); .*", "書き出しが、ほかの解説動画{1}本と同じです（{2}）。新しい書き出しなら手が止まります"),
    (r"「(.*)」 (?:\(.*\) )?is stock filler; .*", "「{1}」は決まり文句です。事実をそのまま書いてください"),
    (r"an exclamation mark on screen .*", "画面の「！」は広告のように見えます。事実だけで伝えてください"),
    (r"an emoji \((.*)\) on screen; .*", "画面に絵文字（{1}）があります。手描きのアイコンを使ってください"),
)
COMPILED = tuple((re.compile(p, re.S), says) for p, says in RULES)


def ja(warning: str) -> str | None:
    m = AT.match(str(warning))
    where, text = m.groups() if m else ("", str(warning))
    for rx, says in COMPILED:
        if got := rx.fullmatch(text):
            named = got.groupdict()
            words = {str(i): SEASON.get(v or "", v or "") for i, v in enumerate(got.groups(), 1)}
            words |= {f"thing{i}": _thing(v) for i, v in words.items()} if "{thing" in says else {}
            words["free"] = f"。x {named['x']}、y {named['y']} が空いています" if named.get("x") else ""
            return where + re.sub(r"\{(\w+)\}", lambda k: words[k[1]], says)
    return None


def _thing(en: str) -> str:
    """A drawn thing's Japanese name (shared/drawings.json); the word itself when it is none."""
    from studio import drawn

    return next((t["ja"] for t in drawn.table()["things"].values() if t.get("en") == en and t.get("ja")), en)
