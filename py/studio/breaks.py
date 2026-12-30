"""
FILE: py/studio/breaks.py
PURPOSE: Where a written line of Japanese ends. 「日の出のあと／も、冷える」 and 「湿度／70%で」 are read twice: a line never starts with
         a particle or a mark that belongs to the word before it, and a number stays with its unit and its noun.
OVERVIEW: mend(text, per) -> the same words with such an end moved to where a reader breathes; every other line end stays as
          the person wrote it. A move that would make a line longer than the page takes (per, in letters) is not made.
          settle(scenes) does that for the words of every scene, just before it is drawn (studio.explainer.stage).
          bad(text) -> the line ends still wrong, for the check.
DEPENDENCIES: none
USAGE: from studio import breaks; breaks.mend("日の出のあと\\nも、冷える") == "日の出のあとも、\\n冷える"
NOTES: Small and certain only. 「でも、」「では、」「が、」 can start a sentence, so they stay unless a noun and a word stand around them.
"""
from __future__ import annotations

import re

MARKS = "、。！？!?」』）)・ー々％%℃ぁぃぅぇぉっゃゅょァィゥェォッャュョ"
SURE = "から|まで|だけ|には|にも|とは|も|を|に|の|は|へ"           # never the first word of a sentence when a mark or a word follows
OPEN = "でも|では|で|が|と"                                       # may begin one when 「、」 follows
HANGS = re.compile(rf"^(?:[{MARKS}]+|(?:{SURE})(?=[、。]|[^\u3041-\u309f…])[、。]?|(?:{OPEN})(?=[^\u3041-\u309f、。…]))")
DONE = re.compile(r"[をにはがでともへのやて、。！？!?…」』〜～:：]$")  # the line before is whole already
UNIT = r"(?:[%％℃°]|度|分(?![\u4e00-\u9fff])|秒|円|時間|cm|mm|km|kg|m(?![a-z])|g(?![a-z]))"
NUMBER = re.compile(r"[約およそ]*[0-9０-９][0-9０-９.,．，]*$")
NOUN = re.compile(r"^[\u4e00-\u9fff々\u30a0-\u30ff]{1,5}$")
COUNTED = re.compile(rf"^約?[0-9０-９][0-9０-９.,．，]*{UNIT}(?:で|を|に|が|は|も|の|と|から|まで)")


def _pair(a: str, b: str, fits) -> tuple[str, str] | None:
    """Two lines as they should stand; None when they are right. The second is "" when they became one."""
    star, rest = ("*", b[1:]) if b.startswith("*") else ("", b)
    bare_a, bare = a.replace("*", ""), rest.replace("*", "")
    if not bare_a.strip() or not bare.strip():
        return None
    if re.match(UNIT, bare) and (n := NUMBER.search(bare_a)) and not re.search(r"[:：/]$", bare_a[:n.start()]):
        if n.start() and not a.endswith("*") and fits(n[0] + bare):
            return a[:-len(n[0])], star + n[0] + rest
        return (a + b, "") if fits(bare_a + bare) else None
    if NOUN.match(bare_a) and COUNTED.match(bare):
        cut = rest.find("、") + 1
        if cut and fits(bare_a + rest[:cut].replace("*", "")) and rest[:cut].count("*") % 2 == 0 and rest[cut:].strip():
            return a + rest[:cut] if not star else a + star + rest[:cut], rest[cut:]
        return (a + b, "") if fits(bare_a + bare) else None
    m = HANGS.match(rest)
    # 「も、」 always hangs on the words before it, unless they ended with a mark; 「も冷える」 only on a word that is not whole yet.
    whole = m and not re.match(rf"[{MARKS}]", m[0]) and (re.search(r"[、。！？!?…」]$", bare_a) if m[0][-1] in "、。" else DONE.search(bare_a))
    if not m or whole or m.end() == len(rest) or not fits(bare_a + m[0]):
        return None
    left = rest[m.end():]
    if star and left.startswith("*"):  # the whole mark moved up: it needs no stars of its own
        return a + m[0], left[1:]
    return a + m[0], star + left


def mend(text: str, per: float = 0) -> str:
    """per: the longest line that fits, in letters (studio.explainer.text_em); 0 when any length does."""
    from studio.explainer import text_em

    if not isinstance(text, str) or "\n" not in text or not re.search(r"[\u3040-\u30ff\u4e00-\u9fff]", text):
        return text
    rows, i = text.split("\n"), 0
    fits = lambda s: not per or text_em(s) <= per  # noqa: E731
    while i < len(rows) - 1:
        got = _pair(rows[i], rows[i + 1], fits)
        if got:
            rows[i:i + 2] = [x for x in got if x]
        i += 1
    return "\n".join(rows)


def bad(text: str, per: float = 0) -> list[str]:
    """The line ends that mend() would move if there were room: ["日の出のあと／も、冷える"]."""
    kept = mend(text, per)
    if kept == mend(kept):
        return []
    rows = kept.replace("*", "").split("\n")
    return [f"{a}／{b}" for a, b in zip(rows, rows[1:]) if _pair(a, b, lambda _: True)]


def settle(scenes: list[dict]) -> None:
    """The words of every scene, mended in place. Only a headline knows how long its line may be; the small lines beside it
    only ever take a letter or two."""
    from studio.explainer import SCENES

    def walk(x, per: float = 0) -> None:
        for k, v in x.items() if isinstance(x, dict) else ():
            if k == "ja" and isinstance(v, str):
                x[k] = mend(v, per)
            elif isinstance(v, dict):
                walk(v)
            elif isinstance(v, list):
                for one in v:
                    walk(one)
    for s in scenes:
        if isinstance(s, dict):
            walk(s, (SCENES.get(s.get("kind")) or {"room": (0, 0)})["room"][0])
