"""
FILE: py/studio/tells.py
PURPOSE: Find the signs that a line reads as machine-written (BL-244), so the studio never puts generated-sounding copy
         on screen or in a post without a person seeing it first.
OVERVIEW: The patterns are data (shared/tells.json: id, language, group, words or a regex, why, fix). Each project
          chooses how strict to be in Settings (DATA/tells.json):
            level  "warn"   (default) AI-suggested lines with a sign are dropped; lines a person writes are flagged.
                   "strict" a line a person adds with a sign is refused too.
                   "off"    no checks.
            off    pattern ids this project does not want (a word that is right for its trade).
            extra  the project's own phrases, flagged like the built-in ones.
          find(text) lists the signs in one text; English patterns read text with Latin letters, Japanese ones text with
          kana or kanji. A project's banned phrases (studio.guard) are a separate, harder rule: they are refused always.
DEPENDENCIES: studio.config, studio.guard (the whole-word rule for Latin phrases)
USAGE: find("Not just a farm, it's a journey") -> [{"id": "en-not-just", ...}]; view(); save_settings({...})
NOTES: A sign is a reason to look again, not proof: the fix says what a person would write instead.
"""
from __future__ import annotations

import json
import re
from functools import lru_cache

from studio import kana
from studio.config import DATA, ROOT
from studio.guard import hit

CATALOGUE = ROOT / "shared" / "tells.json"
SETTINGS = DATA / "tells.json"
LEVELS = ("warn", "strict", "off")
JA = re.compile(r"[぀-ヿ㐀-鿿]")
LATIN = re.compile(r"[A-Za-z]")
MAX_EXTRA = 100


@lru_cache(maxsize=1)
def catalogue() -> dict:
    data = json.loads(CATALOGUE.read_text(encoding="utf-8"))
    for t in data["tells"]:
        if t.get("regex"):
            t["_rx"] = re.compile(t["regex"], re.IGNORECASE | re.MULTILINE)
    return data


def _ids() -> set[str]:
    return {t["id"] for t in [*catalogue()["tells"], *catalogue()["film"]]}


def settings() -> dict:
    """This project's choice: {level, off: [ids], extra: [{phrase, why}]}; the defaults when it has made none."""
    try:
        raw = json.loads(SETTINGS.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        raw = {}
    ids = _ids()
    level = raw.get("level") if raw.get("level") in LEVELS else "warn"
    off = sorted({str(x) for x in raw.get("off") or [] if str(x) in ids})
    extra = [{"phrase": str(e.get("phrase") or "").strip()[:60], "why": str(e.get("why") or "").strip()[:200]}
             for e in raw.get("extra") or [] if isinstance(e, dict) and str(e.get("phrase") or "").strip()][:MAX_EXTRA]
    return {"level": level, "off": off, "extra": extra}


def save_settings(req: dict) -> dict:
    """Write this project's choice (only the keys sent change) and answer view()."""
    cur = settings()
    if "level" in req:
        if req["level"] not in LEVELS:
            raise ValueError(f"level: one of {', '.join(LEVELS)}")
        cur["level"] = req["level"]
    if "off" in req:
        ids = _ids()
        unknown = [str(x) for x in req["off"] or [] if str(x) not in ids]
        if unknown:
            raise ValueError(f"off: no such pattern: {', '.join(unknown[:5])}")
        cur["off"] = sorted({str(x) for x in req["off"] or []})
    if "extra" in req:
        seen, extra = set(), []
        for e in req["extra"] or []:
            e = e if isinstance(e, dict) else {"phrase": e}
            p = str(e.get("phrase") or "").strip()[:60]
            if p and p.lower() not in seen:
                seen.add(p.lower())
                extra.append({"phrase": p, "why": str(e.get("why") or "").strip()[:200]})
        cur["extra"] = extra[:MAX_EXTRA]
    SETTINGS.parent.mkdir(parents=True, exist_ok=True)
    SETTINGS.write_text(json.dumps(cur, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    return view()


def _applies(lang: str, text: str) -> bool:
    return lang == "any" or (lang == "ja" and bool(JA.search(text))) or (lang == "en" and bool(LATIN.search(text)))


def find(text: str, cfg: dict | None = None) -> list[dict]:
    """Every sign in `text` under this project's settings: [{id, group, found, why, fix}], in catalogue order."""
    cfg = cfg or settings()
    if cfg["level"] == "off" or not text:
        return []
    text = str(text).replace("’", "'")
    lower = text.lower()
    out = []
    for t in catalogue()["tells"]:
        if t["id"] in cfg["off"] or not _applies(t["lang"], text):
            continue
        if t.get("check") == "kana":  # hiragana where a grown-up reader expects kanji (studio.kana)
            found = next(iter(kana.sure(text)), None)
        elif t.get("_rx"):
            got = [m.group(0) for m in t["_rx"].finditer(text)]
            found = got[0] if len(got) >= int(t.get("min", 1)) else None
        else:
            found = next((p for p in t["match"] if hit(p, lower)), None)
        if found:
            out.append({"id": t["id"], "group": t["group"], "found": found.strip(), "why": t["why"], "fix": t["fix"]})
    for e in cfg["extra"]:
        if hit(e["phrase"], lower):
            out.append({"id": "own", "group": "own", "found": e["phrase"], "why": e["why"] or "On this project's own list.",
                        "fix": "Say it another way."})
    return out


# ---------- a whole film ----------
LISTED = ("lines", "items")  # plain words in a list: an end card's lines, a comparison's rows
SHOWN = ("ja", "en", "say", "note", "kicker", "big")
POSTED = ("title", "yt", "ig", "bsky", "x")
# Measured on the 143 scripts people here had passed by 31 Dec 2026: the highest was 0.066 commas a letter, 4 like endings
# in a row (one film), 3 turned-round sentences (one film), and no film's sentences closer in length than 0.25.
COMMAS, SAME_END, TURNED, EVEN = 0.075, 4, 3, 0.18
_TURN = re.compile(r"ではなく|じゃなく|ではありません。|ではない。|じゃない。|\bnot\b[^.!?\n]{2,50}\b(?:but|it's|they're)\b|\bisn't\b[^.!?\n]{2,40}[.,;—-]+ ?it's\b", re.IGNORECASE)
_TRIPLE = re.compile(r"\b[\w' -]{3,24}, [\w' -]{3,24},? and [\w' -]{3,24}[.!]", re.IGNORECASE)


def words_of(script: dict) -> list[tuple[list, str]]:
    """[(path, text)] of every line a film shows, says or posts. path leads to it: ["scenes", 2, "items", 0, "ja"]."""
    out: list[tuple[list, str]] = [([k], script[k]) for k in POSTED if isinstance(script.get(k), str)]

    def walk(v, path):
        if isinstance(v, dict):
            for k, x in v.items():
                if isinstance(x, str) and (k in SHOWN or k == "text" and "things" in path) and x.strip():
                    out.append(([*path, k], x))
                elif isinstance(x, (dict, list)):
                    walk(x, [*path, k])
        elif isinstance(v, list):
            for i, x in enumerate(v):
                if isinstance(x, str) and path[-1] in LISTED and x.strip():
                    out.append(([*path, i], x))
                walk(x, [*path, i])

    walk(script.get("scenes") or [], ["scenes"])
    return out


def film(script: dict, cfg: dict | None = None) -> list[dict]:
    """What reads as machine-written in a film: [{path, text, id, group, found, why, fix}]. First line by line, then what only
    shows across the film: every sentence ending or measured alike, one turn of phrase again and again. path is None when
    the sign is the film's and no single line's."""
    cfg = cfg or settings()
    if cfg["level"] == "off" or script.get("learn"):
        return []
    lines, out = words_of(script), []
    for path, text in lines:
        # childish spelling has its own check, which knows which films may use it (studio.kana)
        out += [{"path": path, "text": text, **t} for t in find(text, cfg) if t["id"] != "ja-childish"]
    signs = {t["id"]: t for t in catalogue()["film"] if t["id"] not in cfg["off"]}

    def add(sign: str, found: str, path=None, text: str = ""):
        if t := signs.get(sign):
            out.append({"path": path, "text": text, "id": sign, "group": t["group"], "found": found, "why": t["why"], "fix": t["fix"]})

    for path, text in lines:
        if path[-1] not in ("yt", "ig"):
            continue
        plain = re.sub(r"[#＃]\S+|https?://\S+", "", text)
        letters = len(JA.findall(plain))
        if letters >= 60 and plain.count("、") / letters > COMMAS:
            add("film-commas", f"{plain.count('、')}、/ {letters}", path, text)
    told = [(p, s) for p, t in lines if p[-1] == "say" or (p[-1] == "yt" and JA.search(t)) for s in re.split(r"(?<=[。！？!?.])\s*|\n+", re.sub(r"\*", "", t)) if len(s) >= 5]
    run: list = []
    for p, s in told:
        end = re.sub(r"[。！？!?.\s]+$", "", s)[-3:]
        run = [*run, (p, s)] if run and end == re.sub(r"[。！？!?.\s]+$", "", run[-1][1])[-3:] else [(p, s)]
        if len(run) == SAME_END:
            add("film-endings", f"…{end} ×{SAME_END}", p, next(t for q, t in lines if q == p))
    turned = [(p, t) for p, t in lines if _TURN.search(t) and p[-1] != "ig"]
    if len(turned) >= TURNED:
        add("film-turned", _TURN.search(turned[-1][1]).group(0), *turned[-1])
    threes = [(p, t) for p, t in lines if _TRIPLE.search(t) and p[-1] != "ig"]
    if len(threes) >= 3:
        add("film-threes", _TRIPLE.search(threes[-1][1]).group(0).strip(), *threes[-1])
    lengths = [len(s) for p, s in told if p[-1] == "say"]
    if len(lengths) >= 6:
        mean = sum(lengths) / len(lengths)
        if (sum((n - mean) ** 2 for n in lengths) / len(lengths)) ** 0.5 / mean < EVEN:
            add("film-even", f"{min(lengths)}–{max(lengths)}")
    return out


def at_words(path: list | None) -> str:
    return "the whole film" if not path else path[0] if path[0] != "scenes" else f"scene {path[1] + 1} {'.'.join(str(x + 1) if isinstance(x, int) else x for x in path[2:])}"


def told(signs: list[dict]) -> list[str]:
    """The signs as a check's warnings, one sentence each."""
    return [f"{at_words(s['path'])}: reads as machine-written ({s['found']}). {s['fix']}" for s in signs]


# ---------- the same line, as a person would write it ----------
NUMBER = re.compile(r"(?:(?<![\w.])-)?\d[\d,.:]*|[一二三四五六七八九十百千]+(?=[つ日人回組台時分枚本匹年月円度])")
# Names: a Latin word with a capital, a long katakana word, and kanji that end as a place's name does.
NAME = re.compile(r"[A-Z][\w&.'-]+|[ァ-ヴー]{3,}|[一-龠々ヶ]+(?:[山岳村町市郡県川湖池滝沢島駅橋寺]|高原|温泉|神社)")


MINUS = re.compile(r"[−–‐](?=\d)|(?:マイナス|氷点下|\bminus )(?=\d)", re.IGNORECASE)  # one sign for all of them
# Words that open a sentence with a capital and name nothing. Any other word there is taken for a name: a good line refused
# costs less than a place that is gone.
OPENS = set("""a about after again all almost also although always an and another any anyone are around as ask at away back be because become been before
behind below between both bring but by call came can cannot carry check choose close come could cut dawn day did dig discover dive do does don't down dream drive each early easy
eat either else embrace end enjoy enough escape even ever every everyone everything experience explore far feel few find first five fold follow for forget
four free fresh friday from full get give go good great had half has have he hear her here hidden his hold how i if imagine in indulge inside into is it
it's its join journey jump just keep last late later learn leave less let let's life light like listen little live look lost made make many may maybe
meet monday more morning most move much must my near need nestled never new next night no nobody none not nothing now of off old on once one only open or
other our out outside over pack pay people perfect picture place plan play pull push put quiet rain read ready really relax rent rest right run same
saturday save say see set seven she should show simply sit six sleep slow small snow so some someone something soon start stay step still stop summer
sunday take talk ten than that that's the their them then there there's these they they're thing things think this those three through thursday time to
today together tomorrow tonight too transform tree trees try tuesday turn two under unlock until unwind up us use very visit wait wake walk want warm was
watch water we we're weather wednesday welcome well were what what's when where whether which while who whose why will winter wish with within without
wood work would yes yesterday yet you you'll you're your""".split())
# Katakana that brochures lean on: the very words a person would drop, and no name of anything.
FILLER = {"ロケーション", "シチュエーション", "スポット", "シーン", "クオリティ", "リラックス", "リフレッシュ", "ポイント", "イメージ", "ストーリー", "コンテンツ", "プレミアム", "ラグジュアリー"}


def names_of(script: dict) -> set[str]:
    """The Latin names a film uses inside its sentences, and the project's own: known as names at the start of a line too."""
    from studio import brand

    own, home = brand.brand(), brand.home_place() or {}
    said = [str(own.get(k) or "") for k in ("name", "nameEn")] + [str(n) for n in home.get("names") or []]
    inside = [w for _, t in words_of(script) for w in re.findall(r"(?<=[a-z,] )[A-Z][\w&'-]+", t.replace("*", ""))]
    return {w.rstrip(".") for s in said for w in re.findall(r"[A-Z][\w&.'-]+|[一-龠々]{2,}", s)} | set(inside)


def kept(before: str, after: str, names: set[str] | frozenset = frozenset()) -> list[str]:
    """The numbers and names of `before` that `after` lost, and the numbers it made up. Names: words with a capital, long
    katakana, kanji that end as a place does, and `names`. Another name in kanji alone cannot be told from a word here."""
    a, b = (MINUS.sub("-", s.replace("*", "")) for s in (before, after))
    numbers = lambda s: list(dict.fromkeys(w.rstrip(".,:") for w in NUMBER.findall(s)))
    opens = {m.group(1) for m in re.finditer(r"(?:^|[.!?。！？\n]\s*)([A-Z][\w&.'-]+)", a)}
    lost = [w for w in dict.fromkeys(x.rstrip(".,") for x in NAME.findall(a)) if w not in b and w not in FILLER and (w not in opens or w in names or w.lower() not in OPENS and w.lower() not in b.lower())]
    lost += [n for n in sorted(names) if n in a and n not in b and n not in lost]
    return [w for w in numbers(a) if w not in numbers(b)] + lost + [w for w in numbers(b) if w not in numbers(a)]


def humanize(script: dict) -> dict:
    """The lines with a sign, written again by the connected AI and checked before anyone sees them: {signs, lines: [{path,
    before, after, why}], left: [{path, before, why}], asked}. Nothing is saved: a person takes a line or leaves it."""
    from studio.guard import problems
    from studio.research import _llm
    from studio.schemas import REWRITES

    cfg = settings()
    signs, names = film(script, cfg), names_of(script)
    by: dict[str, dict] = {}
    for s in signs:
        if s["path"]:
            by.setdefault(json.dumps(s["path"]), {"path": s["path"], "before": s["text"], "signs": []})["signs"].append(s)
    todo = list(by.values())[:20]
    if not todo:
        return {"signs": signs, "lines": [], "left": [], "asked": False}
    system = ("You edit the words of a short video so that they sound like a person who was there. Rewrite each line and change as little as you can. "
              "Keep the language, the meaning, every number, every name, the line breaks and the *marked* words, and do not make a line longer. "
              "Never add a fact, a feeling or a promise. Vary how sentences end and how long they are. " + brief() +
              ' Reply JSON only: {"lines":[{"n":1,"text":"..."}]}')
    ask = {"film": [t for _, t in words_of(script)][:40], "rewrite": [{"n": i + 1, "text": x["before"], "problem": [f"{s['found']}: {s['why']} {s['fix']}" for s in x["signs"]]} for i, x in enumerate(todo)]}
    got = _llm(system, json.dumps(ask, ensure_ascii=False), purpose="humanize", max_tokens=2400, schema=REWRITES)
    if got is None:
        raise ValueError("No AI answer: connect one in Settings › AI, or today's AI budget is used up. The signs above say what to change by hand.")
    new = {x.get("n"): str(x.get("text") or "").strip() for x in got.get("lines") or [] if isinstance(x, dict)}
    lines, left = [], []
    for i, x in enumerate(todo):
        after, before, had = new.get(i + 1, ""), x["before"], {s["id"] for s in x["signs"]}
        why = ("no answer for this line" if not after or after == before
               else "it lost or changed " + ", ".join(lost[:4]) if (lost := kept(before, after, names))
               else "it still reads as machine-written" if any(t["id"] in had or t["id"] != "ja-childish" for t in find(after, cfg))
               else "it says something this project does not say" if problems(after) and not problems(before)
               else "its lines or marks no longer match" if after.count("\n") != before.count("\n") or after.count("*") != before.count("*")
               else "it is too long for its place" if len(after) > len(before) * 1.15 + 4 else None)
        left.append({"path": x["path"], "before": before, "why": why}) if why else lines.append({"path": x["path"], "before": before, "after": after, "why": x["signs"][0]["why"]})
    return {"signs": signs, "lines": lines, "left": left, "asked": True}


def check(texts: list[str]) -> dict:
    """POST /api/words/check: the signs in each text, under this project's settings."""
    cfg = settings()
    items = [{"text": str(t)[:2000], "tells": find(str(t)[:2000], cfg)} for t in texts[:50]]
    return {"level": cfg["level"], "items": items, "count": sum(len(i["tells"]) for i in items)}


def view() -> dict:
    """GET /api/words/tells: every pattern (with a few of its words), whether it is on here, and this project's choice."""
    cfg, cat = settings(), catalogue()
    pats = [{"id": t["id"], "lang": t["lang"], "group": t["group"], "why": t["why"], "fix": t["fix"],
             "examples": (t.get("examples") or t.get("match") or [t.get("regex", "")])[:4], "on": t["id"] not in cfg["off"]} for t in [*cat["tells"], *cat["film"]]]
    return {**cfg, "levels": list(LEVELS), "groups": cat["groups"], "tells": pats, "source": "shared/tells.json"}


def brief(lang: str | None = None, per: int = 3) -> str:
    """One sentence for an AI writer's brief: the words to avoid, under this project's settings ('' when off). The first
    `per` words of every pattern that is on (so every group and both languages are named), then the project's own."""
    cfg = settings()
    if cfg["level"] == "off":
        return ""
    words = [p for t in catalogue()["tells"] if t["id"] not in cfg["off"] and t.get("match") and (lang is None or t["lang"] in (lang, "any"))
             for p in t["match"][:per]] + [e["phrase"] for e in cfg["extra"]]
    return ("Write like a person who knows the place: plain words, one concrete fact per line, no brochure phrases. Never use: "
            + ", ".join(words) + ".") if words else ""
