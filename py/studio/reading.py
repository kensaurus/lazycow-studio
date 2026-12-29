"""
FILE: py/studio/reading.py
PURPOSE: What a voice is given to read, so that it says a line the way a person would: names and Latin words in kana for
         a Japanese voice, "live" with a long i in English, numbers in words. The words on the screen never change.
OVERVIEW: read(text, lang, say) -> the text to speak. say: this app's own names, {"yen-yen": "エンエン"}.
          names(lines, lang, say) -> the words a voice may get wrong, each with how it is said now.
DEPENDENCIES: shared/readings.json; studio.natural_voice.spoken (numbers)
USAGE: from studio import reading; reading.read("Solo Bossでe-Tax", "ja", {})
"""
from __future__ import annotations

import json
import re
import unicodedata

from studio import natural_voice
from studio.config import ROOT

KNOWN: dict[str, str] = json.loads((ROOT / "shared" / "readings.json").read_text(encoding="utf-8"))["ja"]
VERSION = 1  # raise it when a line is read in another way: lines made before are then made again
LETTERS = dict(zip("ABCDEFGHIJKLMNOPQRSTUVWXYZ", "エー ビー シー ディー イー エフ ジー エイチ アイ ジェー ケー エル エム エヌ オー ピー キュー アール エス ティー ユー ブイ ダブリュー エックス ワイ ゼット".split()))
LATIN = re.compile(r"[A-Za-z][A-Za-z0-9]*(?:[-'’.][A-Za-z0-9]+)*")
KANA = re.compile(r"[\u3040-\u30ff]")
# "live" as in "live music", and not as in "we live here": told from the words beside it.
VERB = r"(?:(?:i|you|we|they|people|who|to|and|still|really|actually|guests|users|customers|families|friends|kids|children|don't|doesn't|didn't|can|could|will|would|must|may|might|should)\s+)"
LIVE = re.compile(rf"(?<![A-Za-z'’-]){VERB}?live(?![A-Za-z'’])", re.I)
MOST = 60


def _swap(text: str, table: dict[str, str]) -> str:
    """Each word of the table for its reading, the longest first; a Latin one only when it stands as a word of its own."""
    keys = sorted((k for k in table if k), key=len, reverse=True)
    if not keys:
        return text
    one = lambda k: rf"(?<![A-Za-z0-9]){re.escape(k)}(?![A-Za-z0-9])" if re.match(r"[A-Za-z0-9]", k) else re.escape(k)  # noqa: E731
    low = {k.lower(): v for k, v in table.items()}
    # Two letters can match without regard to case and still have different small forms (µ the sign, μ the letter).
    say = lambda w: low.get(w.lower()) or next((table[k] for k in keys if re.fullmatch(re.escape(k), w, re.I)), w)  # noqa: E731
    return re.sub("|".join(one(k) for k in keys), lambda m: say(m[0]), text, flags=re.I)


def _live(m: re.Match) -> str:
    before, after = m.string[:m.start()].rstrip(), m.string[m.end():]
    word = m[0]
    if re.match(VERB, word, re.I) and not re.search(r"\b(?:go|goes|going|went|is|are|was|were)\s*$", before + " " + word[:-4], re.I):
        # "we live here", "to live in": the verb, unless a thing comes right after it ("and live music").
        if not re.match(r"\s+(?:music|photo|photos|feed|chat|map|wall|view|video|videos|stream|updates?|preview|event|events|show|shows|demo|site|data|numbers|results|scores?|camera|audio|captions)\b", after, re.I):
            return word
    head, tail = word[:-4], word[-4:]
    return head + ("Lyve" if tail[0] == "L" else "lyve")


def own(say) -> dict[str, str]:
    """This app's readings, cleaned: {word: how it is said}."""
    if not isinstance(say, dict):
        return {}
    out = {re.sub(r"\s+", " ", str(k)).strip()[:MOST]: re.sub(r"\s+", " ", str(v)).strip()[:MOST] for k, v in list(say.items())[:60]}
    return {k: v for k, v in out.items() if k and v}


def read(text: str, lang: str, say: dict | None = None) -> str:
    mine = own(say)
    if lang == "en":  # a reading in kana is for a Japanese voice; an English one would leave the name out
        mine = {k: v for k, v in mine.items() if not KANA.search(v)}
    text = _swap(unicodedata.normalize("NFC", text), mine)
    if lang == "ja":
        text = _swap(text, KNOWN)
        text = LATIN.sub(lambda m: "".join(LETTERS[c] for c in m[0]) if m[0].isupper() and m[0].isalpha() and len(m[0]) <= 5 else m[0], text)
        text = re.sub(r"(?<=[\u30a0-\u30ff])\s+(?=[\u30a0-\u30ff])", "", text)  # カード ゲーム said as one word
    elif lang == "en":
        text = LIVE.sub(_live, text)
    return natural_voice.spoken(text, lang)


def names(lines: list[str], lang: str, say: dict | None = None) -> list[dict]:
    """[{"word", "say", "sure"}]: the names and Latin words of the lines, for a person to check. sure: False when nobody
    said how it is read, so the voice guesses."""
    mine, out = own(say), {}
    low = {k.lower(): v for k, v in mine.items()}
    for k, v in mine.items():
        if any(k.lower() in x.lower() for x in lines):
            out[k.lower()] = {"word": k, "say": v, "sure": True, "own": True}
    if lang == "ja":
        for line in lines:
            for m in LATIN.finditer(_swap(line, {k: "、" for k in mine})):
                w = m[0]
                if w.lower() in out or w.lower() in low:
                    continue
                said = read(w, "ja")
                out[w.lower()] = {"word": w, "say": said if KANA.search(said) else "", "sure": bool(KANA.search(said)), "own": False}
    return list(out.values())
