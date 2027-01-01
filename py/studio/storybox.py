"""
FILE: py/studio/storybox.py
PURPOSE: Story boxes: one small text file with stories to film, for one season and one kind of place. Anybody can make
         one from their own stories and hand it on.
OVERVIEW: look() says what is in a box and which stories this project takes; add() saves the ticked ones as the project's
          own themes; pack() writes a box from this project's themes. What came out of a box is kept beside the themes in
          <data>/theme-boxes.json (a print of the story, its name in both languages and its Japanese shot words), so that the same story is not
          added twice and Footage can name its shots on the Japanese page. forget() goes with a deleted theme.
DEPENDENCIES: studio.assemble (the theme editor's own check and limits), studio.genres (free_key),
              studio.guard (this project's word rules), studio.shotwords
USAGE: from studio import storybox; storybox.look(text, "en"); storybox.add(text, [0, 2], "en"); storybox.pack(req)
NOTES: A box is a stranger's file. Only the fields named here are read, each is plain text with a limit, and a story with a
       link, a path or an invisible mark in it stays out. No AI is asked, neither to look nor to add. The format, for
       people: docs/story-boxes.md.
"""
from __future__ import annotations

import hashlib
import json
import re
import unicodedata

from studio.config import write_whole
from studio import assemble
from studio.assemble import HOOK_EN_MAX, HOOK_MAX, LINES_MAX, SHOTS_MAX, SHOTS_MIN, THEME_STYLES
from studio.onerow import one_row
from studio.shotwords import has_ja, search_form

FORMAT, VERSION = "lazycow-story-box", 1
MAX_BYTES, MAX_STORIES = 256 * 1024, 40
NAME_MAX, NOTE_MAX, TITLE_MAX, SHOT_MAX, TAG_MAX, TAGS_MAX = 60, 200, 60, 120, 40, 6

FIELDS = {"hook": "The headline", "line": "A line", "title": "The name", "shot": "A thing to film", "tag": "A hashtag", "about": "A note"}

# Each refusal has a code the page says in its own language (server/ui/js/75-story-box.js), and English for a program.
SAYS = {
    "not_box": "That is not a story box, or the file is damaged.",
    "project": "That is a whole project, not a story box. Bring it in with Import a project file, in the list of projects.",
    "newer": "This box was made for a newer Lazycow. Update Lazycow, then open the box again. Nothing was added.",
    "too_big": f"That file is too large for a story box (at most {MAX_BYTES // 1024} KB).",
    "empty": "There is no story in this box.",
    "too_many": f"A box holds at most {MAX_STORIES} stories.",
    "none": "Tick at least one story.",
    "no_name": "Give the box a name.",
    "shape": "It has no headline, or a part of it is not text.",
    "long": "{field} is longer than {most} characters.",
    "lines": f"It has more than {LINES_MAX} lines.",
    "shots": f"It needs {SHOTS_MIN} to {SHOTS_MAX} things to film.",
    "tags": f"It has more than {TAGS_MAX} hashtags, or one with a space in it.",
    "link": "It has a link in it.",
    "path": "It has a folder or file path in it.",
    "marks": "It has invisible or broken characters in it.",
    "word": "This project does not use the words “{word}”.",
    "price": "This project shows no prices.",
    "rule": "It breaks this project's word rules.",
    "same": "This story is in the box twice.",
}

_WEB = r"com|net|org|info|biz|jp|io|co|app|dev|shop|store|site|online|link|page|xyz|ly|gl|gg|tv|eu|uk|de|fr|ru|cn"
LINK = re.compile(rf"[a-z][a-z0-9+.-]*://|(?<![a-z0-9])www\.|(?<![a-z0-9])(?:(?:javascript|vbscript|mailto):\s*\S|data:[a-z]+/|file:/)"
                  rf"|(?<![a-z0-9])[a-z0-9][a-z0-9-]*\.(?:(?:{_WEB})(?![a-z0-9])|[a-z]{{2,}}/\S)", re.I)
PATH = re.compile(r"\\|(?<![a-z0-9])[a-z]:/|\.\./|(?:^|\s)~?/[\w.~-]+/", re.I)  # "24/7" and "tea/coffee" are no paths
# Broken text, control characters and marks that turn the reading direction round. A joiner inside an emoji or a Thai word stays.
MARKS = re.compile("[\\x00-\\x09\\x0b-\\x1f\\x7f-\\x9f\\u2028\\u2029\\u202a-\\u202e\\u2060-\\u2069\\ufeff\\ufffd\\ud800-\\udfff]")
KANA = re.compile("[\\u3041-\\u30ff\\uff66-\\uff9f]")
DAY = re.compile(r"(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])")


class BoxError(ValueError):
    """A box, or one story of it, that is not taken: a code for the page, and what is needed to say it."""

    def __init__(self, code: str, **more):
        super().__init__(SAYS[code].format(**{**more, "field": FIELDS.get(more.get("field"))}))
        self.code, self.more = code, more

    def said(self) -> dict:
        return {**self.more, "code": self.code, "says": str(self)}


# ---------- reading ----------

def _plain(field: str, value: object, most: int, rows: bool = False) -> str:
    """One text of a box, checked. rows: a line break may stand in it (a headline)."""
    if not isinstance(value, str):
        raise BoxError("shape")
    text = value.replace("\r\n", "\n").strip()
    if MARKS.search(text):
        raise BoxError("marks")
    if not rows:
        text = " ".join(text.split("\n"))
    flat = unicodedata.normalize("NFKC", text)  # a link in wide letters is a link
    if LINK.search(flat):
        raise BoxError("link")
    if PATH.search(flat):
        raise BoxError("path")
    if len(text) > most:
        raise BoxError("long", field=field, most=min(most, HOOK_MAX) if field in ("hook", "line") else most)  # the length that fits in any language
    return text


def _text(field: str, value: object, most: int, rows: bool = False) -> dict:
    """{en, ja}, one of the two, {first, second} in any two languages, or plain words ({first})."""
    if isinstance(value, str):
        value = {"first": value}
    if not isinstance(value, dict):
        raise BoxError("shape")
    names = ("en", "ja") if value.get("en") or value.get("ja") else ("first", "second")
    out = {n: _plain(field, value[n], most, rows) for n in names if value.get(n) is not None}
    return {n: t for n, t in out.items() if t}


def _some(field: str, value: object, most: int) -> dict:
    """A text about the box itself. One that cannot be shown is left out; the stories count."""
    try:
        return _text(field, value, most) if value else {}
    except BoxError:
        return {}


def _list(value: object, most: int, code: str) -> list:
    if value is None:
        return []
    if not isinstance(value, list):
        raise BoxError("shape")
    if len(value) > most:
        raise BoxError(code)
    return value


def _day(value: object) -> str:
    return value if isinstance(value, str) and DAY.fullmatch(value) and value not in ("02-30", "02-31", "04-31", "06-31", "09-31", "11-31") else ""


def _story(got: object) -> dict:
    """One story in the known fields only, or BoxError with what is wrong."""
    t = got.get("theme") if isinstance(got, dict) else None
    if not isinstance(t, dict):
        raise BoxError("shape")
    hook = _text("hook", t.get("hook"), HOOK_EN_MAX, rows=True)
    if not hook:
        raise BoxError("shape")
    lines = [x for x in (_text("line", ln, HOOK_EN_MAX) for ln in _list(t.get("lines"), LINES_MAX, "lines")) if x]
    shots = [x for x in (_plain("shot", s, SHOT_MAX) for s in _list(t.get("shots"), SHOTS_MAX, "shots")) if x]
    if len(shots) < SHOTS_MIN:
        raise BoxError("shots")
    shots_ja = [_plain("shot", s, SHOT_MAX) for s in _list(t.get("shotsJa"), SHOTS_MAX, "shots")]
    tags = [_plain("tag", x, TAG_MAX) for x in _list(t.get("tags"), TAGS_MAX, "tags")]
    if any(re.search(r"\s", x) for x in tags):
        raise BoxError("tags")
    style = t.get("style")
    return {
        "about": _some("about", got.get("about"), NOTE_MAX), "date": _day(got.get("date")),
        "theme": {"title": _text("title", t.get("title") or "", TITLE_MAX), "hook": hook, "lines": lines, "shots": shots,
                  "shotsJa": shots_ja if len(shots_ja) == len(shots) and all(shots_ja) else [],
                  "tags": ["#" + x.lstrip("#") for x in tags if x.strip("#")], "style": style if isinstance(style, str) and style in THEME_STYLES else "column"},
    }


def read(text: object) -> dict:
    """{name, place, season, note, from, to, stories: [a story, or the BoxError that keeps it out]}. BoxError when the file
    is no box this studio can open."""
    if not isinstance(text, str) or not text.strip():
        raise BoxError("not_box")
    if len(text) > MAX_BYTES or len(text.encode("utf-8", "replace")) > MAX_BYTES:
        raise BoxError("too_big")
    try:
        got = json.loads(text.lstrip("\ufeff"))
    except (ValueError, RecursionError):  # RecursionError: thousands of brackets inside each other
        raise BoxError("not_box") from None
    if isinstance(got, dict) and (got.get("format") == "lazycow-project" or "reels" in got and "words" in got):
        raise BoxError("project")
    if not isinstance(got, dict) or got.get("format") != FORMAT:
        raise BoxError("not_box")
    version = got.get("version")
    if not isinstance(version, int) or isinstance(version, bool) or version < 1:
        raise BoxError("not_box")
    if version > VERSION:  # before anything else in it: its fields may mean something new
        raise BoxError("newer")
    rows = got.get("stories")
    if not isinstance(rows, list) or not rows:
        raise BoxError("empty")
    if len(rows) > MAX_STORIES:
        raise BoxError("too_many")
    stories: list = []
    for row in rows:
        try:
            stories.append(_story(row))
        except BoxError as e:
            e.named = _some("title", (row.get("theme") or {}).get("title"), TITLE_MAX) if isinstance(row, dict) and isinstance(row.get("theme"), dict) else {}
            stories.append(e)
    first, last = _day(got.get("from")), _day(got.get("to"))
    return {**{k: _some("about", got.get(k), NOTE_MAX if k == "note" else NAME_MAX) for k in ("name", "place", "season", "note")},
            "from": first if last else "", "to": last if first else "", "stories": stories}


# ---------- a story as a theme of this project ----------

def pick(text: dict, lang: str) -> str:
    """A text in the page's language, else in the language it has."""
    return text.get(lang) or text.get("first") or text.get("en") or text.get("ja") or ""


def _second(text: dict, lang: str) -> str:
    """The second language on screen: English under Japanese, as a ready-made story has it, else what the maker wrote."""
    if "first" in text:
        return text.get("second", "")
    return text.get("en", "") if lang == "ja" and text.get("ja") else ""


def as_theme(story: dict, lang: str) -> dict:
    """The story as the theme editor saves it, in the page's language (Make reels does the same for a ready-made story)."""
    t, two = story["theme"], lambda x: {"ja": pick(x, lang), "en": _second(x, lang)}
    title = t["title"].get(lang) or t["title"].get("first") or ""
    own = lang == "ja" and t["shotsJa"]
    return {"title": title or one_row(pick(t["hook"], lang))[:TITLE_MAX], "hook": two(t["hook"]), "lines": [two(ln) for ln in t["lines"]],
            "shots": list(t["shotsJa"] if own else t["shots"]), "shotsEn": [search_form(s) for s in t["shots"]], "tags": list(t["tags"]), "style": t["style"]}


def _check(theme: dict) -> None:
    """This project's limits and word rules, said with a code. save_theme checks them again."""
    from studio.guard import problems

    for field, x in [("hook", theme["hook"]), *(("line", ln) for ln in theme["lines"])]:
        if len(x["ja"]) > HOOK_MAX:
            raise BoxError("long", field=field, most=HOOK_MAX)
    words = [theme["title"], *(x[k] for x in (theme["hook"], *theme["lines"]) for k in ("ja", "en")), *theme["tags"]]
    for found in (p for w in words if w for p in problems(w)):
        if found.startswith("banned:"):
            raise BoxError("word", word=found[7:])
        raise BoxError("price" if found == "price" else "rule")


def _print(story: dict) -> str:
    """What a story says and films, to know the same one again: not its name, its date or its layout."""
    t = story["theme"]
    return hashlib.sha256(json.dumps([t["hook"], t["lines"], t["shots"]], ensure_ascii=False, sort_keys=True).encode("utf-8", "replace")).hexdigest()[:20]


def _kept() -> dict:
    try:
        data = json.loads(assemble.BOX_FILE.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return {}
    return {k: v for k, v in data.items() if isinstance(v, dict)} if isinstance(data, dict) else {}


def _keep(data: dict) -> None:
    assemble.BOX_FILE.parent.mkdir(parents=True, exist_ok=True)
    write_whole(assemble.BOX_FILE, json.dumps(data, ensure_ascii=False, indent=2) + "\n")


def forget(key: str) -> None:
    """A deleted theme: the story it came from can be added again."""
    data = _kept()
    if data.pop(key, None) is not None:
        _keep(data)


def _here(story: dict, own: dict, kept: dict) -> str:
    """The theme of this project that is this story already, or "": it came out of a box (also when its words were changed
    since), or it says and films the same."""
    p = _print(story)
    came = next((k for k, v in kept.items() if v.get("print") == p and k in own), "")
    if came:
        return came
    told = [(t["hook"], t["lines"], t["shotsEn"]) for t in (as_theme(story, "en"), as_theme(story, "ja"))]
    return next((k for k, t in own.items() if (t.get("hook"), t.get("lines"), t.get("shotsEn")) in told or _print(_from_theme(t)) == p), "")


def _numbered(title: str, taken: set[str]) -> str:
    out, n = title, 2
    while out in taken:
        out, n = f"{title[:TITLE_MAX - 4]} {n}", n + 1
    return out


def _rows(box: dict, lang: str) -> list[dict]:
    """Every story of a box as this project sees it: the theme it would be, or why not."""
    own, kept = assemble.read_own_themes(), _kept()
    names, seen, out = {str(t.get("title_ja") or "") for t in assemble.load_themes().values()}, set(), []
    for n, story in enumerate(box["stories"]):
        if isinstance(story, BoxError):
            out.append({"n": n, "title": pick(story.named, lang), "why": story.said()})
            continue
        theme = as_theme(story, lang)
        drawn = [assemble.drawn_shots().get(s) for s in story["theme"]["shots"]]
        row = {"n": n, "title": theme["title"], "hook": theme["hook"]["ja"], "lines": [ln["ja"] for ln in theme["lines"]], "shots": theme["shots"],
               **({"drawn": drawn} if any(drawn) else {}),
               "about": pick(story["about"], lang), "date": story["date"], "theme": theme, "story": story}
        out.append(row)
        if here := _here(story, own, kept):
            row["here"] = own[here].get("title") or here
            continue
        try:
            if _print(story) in seen:
                raise BoxError("same")
            seen.add(_print(story))
            _check(theme)
        except BoxError as e:
            row["why"] = e.said()
            continue
        theme["title"] = _numbered(theme["title"], names)
        if theme["title"] != row["title"]:
            row["as"] = theme["title"]
        names.add(theme["title"])
    return out


def look(text: object, lang: str = "en") -> dict:
    """What is in a box, and what this project would take. Saves nothing."""
    box = read(text)
    return {**{k: pick(box[k], lang) for k in ("name", "place", "season", "note")}, "from": box["from"], "to": box["to"],
            "stories": [{k: v for k, v in r.items() if k not in ("theme", "story")} for r in _rows(box, lang)]}


def _names(story: dict, title: str) -> dict:
    """The story's name in both languages, when it has two; `title` is the one it gets here, maybe with a number."""
    names = {lang: as_theme(story, lang)["title"] for lang in ("en", "ja")}
    if names["en"] == names["ja"]:
        return {}
    n = title.rsplit(" ", 1)[-1] if title not in names.values() else ""
    return {"names": {k: f"{x[:TITLE_MAX - 4]} {n}" if n else x for k, x in names.items()}}


def _slug(story: dict, title: str) -> str:
    """A theme key from the English name, else "story"."""
    for x in (story["theme"]["title"].get("en"), title, story["theme"]["hook"].get("en")):
        s = re.sub(r"[^a-z0-9]+", "-", str(x or "").lower()).strip("-")
        s = re.sub(r"^[^a-z]+", "", s)[:24].strip("-")
        if len(s) > 2:
            return s
    return "story"


def add(text: object, picks: object, lang: str = "en") -> dict:
    """Save the ticked stories as this project's own themes: {added: [{n, key, title}], left: [{n, title, why | here}]}. The
    file is read and checked again: what the page showed is no proof of what arrives here."""
    from studio.genres import free_key

    box = read(text)
    want = {p for p in picks if isinstance(p, int) and not isinstance(p, bool)} if isinstance(picks, list) else set()
    if not want & set(range(len(box["stories"]))):
        raise BoxError("none")
    box["stories"] = [s if n in want else None for n, s in enumerate(box["stories"])]
    at = [n for n, s in enumerate(box["stories"]) if s is not None]
    added, left, kept = [], [], _kept()
    for row in _rows({**box, "stories": [box["stories"][n] for n in at]}, lang):
        n = at[row["n"]]
        if "why" in row or "here" in row:
            left.append({"n": n, **{k: row[k] for k in ("title", "why", "here") if k in row}})
            continue
        t, key = row["story"]["theme"], free_key(_slug(row["story"], row["title"]))
        # Kept first: the themes are read again as soon as they are saved, with the Japanese words of their shots.
        kept[key] = {"print": _print(row["story"]), "shotsJa": dict(zip(row["theme"]["shotsEn"], t["shotsJa"])), **_names(row["story"], row["theme"]["title"])}
        _keep(kept)
        try:
            assemble.save_theme(key, row["theme"], ai=False)
        except ValueError as e:
            kept.pop(key)
            _keep(kept)
            left.append({"n": n, "title": row["title"], "why": {"code": "rule", "says": str(e)}})
            continue
        added.append({"n": n, "key": key, "title": row["theme"]["title"]})
    return {"added": added, "left": left}


# ---------- making a box ----------

def _from_theme(t: dict) -> dict:
    """One of this project's themes as a story. The editor calls its first box "ja" whatever is written in it, so kana
    decide: Japanese with another language is {ja, en}, everything else keeps its order."""
    pairs = [t.get("hook") or {}, *(t.get("lines") or [])]
    kana = [any(KANA.search(str(p.get(k) or "")) for p in pairs) for k in ("ja", "en")]
    names = ("ja", "en") if kana[0] else ("en", "ja") if kana[1] else ("first", "second")

    def said(first: object, second: object = "") -> dict:
        return {n: str(x) for n, x in zip(names, (first, second)) if x}

    shots, en = list(t.get("shots") or []), list(t.get("shotsEn") or [])
    own = len(en) == len(shots) and all(has_ja(s) for s in shots)
    title = str(t.get("title") or "")
    return {"about": {}, "date": "", "theme": {
        "title": said(title) if title and title != one_row(str(pairs[0].get("ja") or "")) else {}, "hook": said(pairs[0].get("ja"), pairs[0].get("en")),
        "lines": [said(p.get("ja"), p.get("en")) for p in pairs[1:]], "shots": en if own else shots, "shotsJa": shots if own else [],
        "tags": list(t.get("tags") or []), "style": t.get("style") or "column"}}


def _bare(story: dict) -> dict:
    """A story without its empty fields, plain words as plain words: what a person who opens the file reads."""
    flat = lambda x: x["first"] if isinstance(x, dict) and list(x) == ["first"] else x  # noqa: E731
    t = {k: [flat(x) for x in v] if isinstance(v, list) else flat(v) for k, v in story["theme"].items() if v}
    return {"theme": t}


def pack(req: dict) -> dict:
    """{keys, name, place?, season?}: a box of this project's own themes. {name, text, stories, left}: the file's name and
    words, and the stories that cannot go in. Only words go in: no footage, no picture, not the project's name."""
    own, keys = assemble.read_own_themes(), [k for k in req.get("keys") or [] if isinstance(k, str)]
    keys = [k for k in dict.fromkeys(keys) if k in own]
    if not keys:
        raise BoxError("none")
    if len(keys) > MAX_STORIES:
        raise BoxError("too_many")
    name = _plain("title", str(req.get("name") or ""), NAME_MAX)
    if not name:
        raise BoxError("no_name")
    head = {k: _plain("about", str(req.get(k) or ""), NAME_MAX) for k in ("place", "season")}
    stories, left = [], []
    for k in keys:
        try:
            row = _bare(_from_theme(own[k]))
            _story(row)  # what another studio would say to it
            stories.append(row)
        except BoxError as e:
            left.append({"key": k, "title": own[k].get("title") or k, "why": e.said()})
    if not stories:
        return {"name": "", "text": "", "stories": 0, "left": left}
    text = json.dumps({"format": FORMAT, "version": VERSION, "name": name, **{k: v for k, v in head.items() if v}, "stories": stories}, ensure_ascii=False, indent=2) + "\n"
    read(text)
    file = re.sub(r'[\s\\/:*?"<>|.]+', "-", name).strip("-")[:40] or "stories"
    return {"name": f"{file}.storybox.json", "text": text, "stories": len(stories), "left": left}
