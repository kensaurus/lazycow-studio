"""
FILE: py/studio/kana.py
PURPOSE: Words on screen that read like a children's book. Writing a line in hiragana so that the voice says it right
         puts the same hiragana in front of the viewer; grown-up readers expect kanji. Said as advice, never a block.
OVERVIEW: childish(text) -> [reason]; look(where, scene) -> [warning] for a scene's headline, voice line and labels.
          sure(text) -> the same for lines a voice never reads (a clip reel's headlines, titles and posts): only what is
          childish for certain. 「いちばん」 alone is a choice many adults make; two such words in a line are a habit.
DEPENDENCIES: shared/kana.json (words and how they are usually written), studio.brand (the project's own name)
USAGE: from studio import kana; kana.look("scene 1 (cover)", {"ja": "すこし まって"})
"""
from __future__ import annotations

import json
import re

from studio.config import ROOT

WORDS: dict[str, str] = json.loads((ROOT / "shared" / "kana.json").read_text(encoding="utf-8"))["words"]
SPACED = re.compile(r"[\u3041-\u309f][ \u3000]+[\u3041-\u309f]")  # はじめての おつかい: spaces between words, as in a picture book
LONG = 9  # this many hiragana and not one kanji, katakana, letter or number beside them
# Words adults write in hiragana too: they do not count towards a line of "hiragana only", which needs CONTENT others.
USUAL = re.compile("|".join(sorted((
    "ください くださる ありがとう ございます ございました いただく いただけ いただき いただい どうぞ どうも そのまま ゆっくり ちょっと たっぷり しっかり のんびり ぴったり いろいろ それぞれ "
    "できる できない できます できた こと もの とき ところ ため よう ほう うち など だけ まで から ので のに しか でも とても もっと ずっと きっと すぐ また まだ もう やっと やっぱり "
    "そして しかし だから けれど けど ながら これ それ あれ どれ ここ そこ どこ こちら そちら どちら どっち この その あの どの こんな そんな どんな こう そう どう いつ なに なぜ "
    "します しません しました しましょう ます ません ました です でした ではなく して した する しない しなくて いけない ならない なくても ない なく いい よい よく ある あり あった いる いた いて いない "
    "なる なり なった なって という って は が を に で と の も へ").split(), key=len, reverse=True)))
CONTENT = 5
OTHER = re.compile(r"[\u4e00-\u9fff々\u30a1-\u30faA-Za-z0-9０-９]")


NAMED = re.compile(r"[「『][^「」『』\n]*[」』]")  # a name or somebody's own words, quoted: theirs to spell
CHILDREN = re.compile(r"絵本|えほん|子ども|子供|こども|キッズ|お子さ|おこさ|赤ちゃん|あかちゃん|幼児|園児|保育|幼稚園|おもちゃ|知育")


def _listed(t: str) -> list[str]:
    """The listed words in t, the longest first, so that まちがい is one word and not ちがい as well."""
    out = []
    for k in sorted(WORDS, key=len, reverse=True):
        if k in t:
            out.append(k)
            t = t.replace(k, "|")
    return [k for k in WORDS if k in out]


def childish(text: str) -> list[str]:
    """Why these words read like a children's book: [] when they do not."""
    t = str(text or "").replace("*", "")
    out = [f"{k} → {WORDS[k]}" for k in _listed(t)]
    for row in t.split("\n"):
        if SPACED.search(row):
            out.append(f"「{row}」 has spaces between its words")
        elif len(re.findall(r"[\u3041-\u309f]", row)) >= LONG and not OTHER.search(row) and len(re.findall(r"[\u3041-\u309f]", USUAL.sub("", row))) >= CONTENT:
            out.append(f"「{row}」 is hiragana only")
    return list(dict.fromkeys(out))


def sure(text: str) -> list[str]:
    """The signs in a line nobody wrote for a voice: spaces between its words, hiragana and nothing else in all of it, or
    two of the listed words. [] otherwise, and for a line about something made for children (CHILDREN), a quoted name, or
    this project's own name spelled in hiragana."""
    t = NAMED.sub("", str(text or "").replace("*", ""))
    for name in _names():
        t = t.replace(name, "")
    if CHILDREN.search(t):
        return []
    out = childish(t)
    spaced = [x for x in out if x.endswith("spaces between its words")]
    listed = [x for x in out if " → " in x]
    if spaced or len(listed) > 1:
        return out
    return [x for x in out if x.endswith("is hiragana only")] if not OTHER.search(t) else []


def _names() -> list[str]:
    from studio.brand import brand

    own = brand()
    return [n for n in (str(own.get(k) or "").strip() for k in ("name", "nameJa", "short")) if len(n) > 1]


def look(where: str, scene: dict) -> list[str]:
    things = scene.get("things") if isinstance(scene.get("things"), list) else []
    said = [scene.get("ja"), scene.get("say"), *(t.get("text") for t in things if isinstance(t, dict))]
    found = list(dict.fromkeys(x for text in said if isinstance(text, str) for x in childish(text)))
    return [f"{where}: reads like a children's book: {'; '.join(found[:4])}. Use the usual kanji; how the voice says a word goes in voice.readings"] if found else []
