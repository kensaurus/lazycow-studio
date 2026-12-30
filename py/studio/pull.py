"""
FILE: py/studio/pull.py
PURPOSE: What makes a viewer stay and press: a script read for it, a whole script made from a question, and the questions
         people really ask. (29 Dec 2026: 2 of 45 openings asked anything, 17 had one and the same shape, and no script
         said what to do next.)
OVERVIEW: read(script) -> marks, each "ok" or "look": hook (a reason to stay), short, moves (a clip first),
          flat (no more than 7 s in a row without a picture), shown (the idea is seen, not only written), whole (no app
          screen cut off behind words), own (not the same scenes, or the same clips, as the videos around it),
          answer (within 5 s, a yes, a no or a number), why (a reason), brand (the name is not first), press (one thing to
          do), fresh (not the shape of the last ones). explainer.check() carries them as "pull"; they are advice and stop
          nothing. headline(text) reads a reel's headline for the two that fit it.
          start({recipe, lang, fields, look?}) -> a script in the explainer's format from shared/pulls.json: the person's
          words in the recipe's scenes, a moving clip for the first picture where the library has one, the title and the
          captions. A field left empty stands as sample words, which never go out by themselves (explainer.sample_lines).
          questions() -> what people asked: comments the studio has read, the person's own list (<data>/questions.json) and
          the topics they answered under Your answers, each with the video that already answers it.
DEPENDENCIES: shared/pulls.json (every word and its source), studio.novelty (family: the shape of a headline), studio.film (wrap),
              studio.library and studio.opening (the first clip), studio.comments, studio.brand
USAGE: GET /api/pulls, POST /api/pulls/script, POST /api/pulls/question; MCP video_ideas, check_script, save_script
NOTES: The words are the person's. Nothing here writes a claim, and nothing promises views.
"""
from __future__ import annotations

import json
import re
import unicodedata
from datetime import datetime, timezone
from functools import lru_cache

from studio.config import DATA, ROOT
from studio.lesson import is_lesson

QUESTIONS = DATA / "questions.json"
FLAT = 7.0           # seconds in a row with no picture: longer feels like slides
ANSWER_BY = 5.0      # seconds: an answer that starts later feels held back
FIRST_LETTERS, FIRST_WORDS, FIRST_SEC = 20, 12, 4.0
SCENE_MOST = 10.0    # a quiz, a word or a talk that opens the film
SAID_SEC = 6.0       # a first scene whose line is spoken while the drawing already moves may last this long
LAST, ALIKE = 10, 4  # this many of the last ones with the same shape is said
MYTH_ROOM = (17, 2)  # the two lines of a myth scene (explainer._check_kind)
MOST = 200           # questions kept
HOLDS = ("question", "myth", "number", "warning", "confession", "contrast", "pov", "absence")  # shapes that give a reason to stay
PLAIN = ("statement", "none")
CONCRETE = ("number", "tally", "thermo", "compare", "bars", "capacity", "elevation", "clock", "myth", "nogo", "checklist", "steps", "route")
TOLD = ("type", "quote", "steps", "checklist", "nogo", "number", "tally", "myth", "compare")  # pages of words, footage behind them or not
MOST_TOLD = 0.6       # of the time between the opening and the end
AROUND, SAME_CLIPS = 12, 2  # the last ones a viewer may have seen; this many clips in common reads as the same film
_CJK = re.compile(r"[぀-ヿ㐀-鿿]")
_ASKS = re.compile(r"[？?]")
_YESNO = re.compile(r"ません|ちがい|違い|じゃない|逆|はい|いいえ|いえ[。、]|できます|できません|大丈夫|ほんとう|本当|[0-9０-９]|\b(yes|no|never|always|not)\b", re.I)
_WHY = re.compile(r"から|ので|ため|せい|理由|わけ|しくみ|つまり|\b(because|so that|that is why|that's why|reason|since|which means|turns out)\b", re.I)
# A line that goes against what people believe, warns them, or says there is something they do not know: it is a hook with no question mark.
_TURN = re.compile(r"ません|ちがい|違い|まちがい|まちがって|間違|じゃない|ではない|とは限らない|だけ(です|の)|かもしれ|かも$|損|ない(です)?$|思っていた|知らない|なのか|犯人|実は|ほんとうは|しか(な|あ|い)|なくても|(^|[\s。])でも|のに"
                   r"|\b(not|never|nobody|wrong|myth|isn't|aren't|don't|doesn't|stop|only|actually|secret|mistake|without)\b", re.I)
_DO = re.compile(r"ください|みて|どうぞ|しよう|ましょう|検索|予約|見て|来て|きて|行こう|お待ち|リンク|保存|コメント|フォロー|ためして|試して|教えて|送[るっろ]|シェア|あげて|[？?]\s*$"  # a question back asks for a comment
                 r"|\b(come|try|see|visit|book|save|send|tell|ask|follow|search|watch|get|call|read|find|download|open|join|comment|share|look|taste|hear|start|check)\b", re.I)


@lru_cache(maxsize=1)
def words() -> dict:
    return json.loads((ROOT / "shared" / "pulls.json").read_text(encoding="utf-8"))


def recipes() -> list[dict]:
    """The ones that start from a question; the playful ones and the lessons are studio.templates."""
    return words()["recipes"]


def samples() -> frozenset[str]:
    """The words that stand where a field was left empty."""
    return frozenset(v for w in words()["samples"].values() for v in w.values())


# ---------- reading ----------
def _plain(text) -> str:
    return re.sub(r"\s+", " ", str(text or "").replace("*", "").replace("\n", " ")).strip()


def shape(text) -> str:
    from studio.novelty import family

    return family(_plain(text)) if _plain(text) else "none"


def _part(pid: str, good: bool, scene: int | None = None, **fill) -> dict:
    says = words()["marks"][pid]["ok" if good else "look"]["en"].format(**fill)
    return {"id": pid, "verdict": "ok" if good else "look", "says": says, **({} if good or scene is None else {"scene": scene}), **({} if good else fill)}


def _hook(text) -> bool:
    return shape(text) in HOLDS or bool(re.search(r"[0-9０-９]", _plain(text)) or _TURN.search(_plain(text)))


def _fresh(text, others: list[str]) -> dict:
    mine = shape(text)
    n = 0 if mine in PLAIN else sum(shape(o) == mine for o in others[-LAST:])
    return _part("fresh", n < ALIKE, 0, n=n)


def _clips(scenes: list[dict]) -> set[str]:
    """The pictures between the opening and the end, by library id: another part of the same clip is the same clip to a viewer."""
    refs = [x.get("src") for s in scenes for x in (s, s.get("left"), s.get("right")) if isinstance(x, dict)]
    return {str(r).split("@")[0] for r in refs if r}


def _own(scenes: list[dict], around: list[dict]) -> dict:
    """Is this the same film as the ones around it with other words? 67 scripts made from one page order in one evening each
    passed every other mark (29 Dec 2026): sameness only shows across videos."""
    kinds, clips = [s.get("kind") for s in scenes], _clips(scenes)
    same = lambda o: [s.get("kind") for s in o.get("scenes") or [] if isinstance(s, dict)] == kinds
    if "draw" not in kinds and (n := sum(map(same, around))) >= 2:
        return _part("own", False, n=n)
    twin = max((len(clips & _clips([s for s in o.get("scenes") or [] if isinstance(s, dict)])) for o in around), default=0)
    return _part("own", twin < SAME_CLIPS, n=1)


def _short(text, sec: float, most: float = FIRST_SEC) -> bool:
    s = _plain(text)
    fits = len(s.replace(" ", "")) <= FIRST_LETTERS if _CJK.search(s) else len(s.split()) <= FIRST_WORDS
    return fits and sec <= most


def headline(text, others: list[str] | None = None) -> list[dict]:
    """A reel's headline: does it give a reason to stay, and is it the shape of the last ones?"""
    return [_part("hook", _hook(text), 0), _fresh(text, others or [])] if _plain(text) else []


def of_reel(slug: str) -> list[dict]:
    """The same for a reel by name, beside the headlines of the ones made before it. An explainer is read whole (read)."""
    from studio.projects import all_projects, load

    reel = load(slug) or {}
    if reel.get("kind") == "explainer":
        return []
    line = lambda r: next((b.get("ja") for b in r.get("beats") or [] if isinstance(b, dict) and b.get("kind") == "hook"), "")
    at = lambda r: str((r.get("made") or {}).get("at") or "")
    before = sorted((r for r in all_projects() if r.get("slug") != slug and line(r) and at(r) and at(r) <= (at(reel) or "9")), key=at)
    return headline(line(reel), [line(r) for r in before])


def read(script: dict, others: list[dict] | None = None, names: list[str] | None = None, moving: bool | None = None) -> dict:
    """{parts: [{id, verdict, says, scene?}], good, of, opens}. others: the scripts around it, oldest first; names: what
    the business is called; moving: whether the first picture is a clip (None: not judged)."""
    scenes = [s for s in (script.get("scenes") or []) if isinstance(s, dict)] if isinstance(script, dict) else []
    if len(scenes) < 2 or not _plain(scenes[0].get("ja")):
        return {"parts": [], "good": 0, "of": 0, "opens": "none"}
    first, last, end = scenes[0], scenes[-1], len(scenes) - 1
    sec = lambda s: float(s["sec"]) if isinstance(s.get("sec"), (int, float)) else 0.0
    text = lambda s: _plain(f"{s.get('ja') or ''} {s.get('say') or ''}")
    said = bool(first.get("say")) or is_lesson(first)  # a quiz or a word may open a film and take its time
    left = samples()
    role = lambda s, name: s.get("role") == name and str(s.get("ja") or "").strip() not in left
    recipe = next((r for r in recipes() if r["id"] == script.get("recipe")), {})
    names = [n.lower() for n in names or [] if n and len(n) > 1]

    parts = [_part("hook", is_lesson(first) or _hook(first.get("ja")) or _hook(first.get("say")), 0), _part("short", _short(first.get("ja"), sec(first), SCENE_MOST if is_lesson(first) else SAID_SEC if said else FIRST_SEC), 0)]
    if moving is not None:
        parts.append(_part("moves", moving, 0))
    run = longest = 0.0
    since = worst = None
    for i, s in enumerate(scenes):
        pictured = s.get("src") or s.get("kind") == "draw" or is_lesson(s) or any(isinstance(s.get(k), dict) and s[k].get("src") for k in ("left", "right"))
        since, run = (None, 0.0) if pictured else (i if since is None else since, run + sec(s))
        if run > longest:
            longest, worst = run, since
    footage = any(s.get("src") or s.get("kind") == "draw" or any(isinstance(s.get(k), dict) and s[k].get("src") for k in ("left", "right")) for s in scenes)
    if footage and longest < sum(map(sec, scenes)):  # a film with no picture at all is a drawn one by choice
        parts.append(_part("flat", longest <= FLAT, worst))
    between = scenes[0 if is_lesson(first) else 1:end]  # a quiz or a word that opens the film is shown, not told
    if long := sum(map(sec, between)):
        told = [i for i, s in enumerate(scenes) if 0 < i < end and s.get("kind") in TOLD]
        parts.append(_part("shown", sum(sec(scenes[i]) for i in told) <= MOST_TOLD * long, told[-1] if told else None))
    if apps := [i for i, s in enumerate(scenes) if str(s.get("src") or "").startswith("app:")]:
        cut = [i for i in apps if scenes[i].get("kind") not in ("screen", "card")]
        parts.append(_part("whole", not cut, cut[0] if cut else None))
    parts.append(_own(scenes, [o for o in others or [] if isinstance(o, dict)][-AROUND:]))
    if shape(first.get("ja")) == "question" or _ASKS.search(text(first)):
        if first.get("kind") == "quiz":  # it answers itself, after the time to think
            parts.append(_part("answer", True))
        elif recipe.get("late"):
            parts.append(_part("answer", any(role(s, "answer") for s in scenes[1:]), 1))
        else:
            s = scenes[1]
            told = role(s, "answer") or s.get("kind") in CONCRETE or bool(_YESNO.search(text(s)))
            parts.append(_part("answer", sec(first) <= (SAID_SEC if said else ANSWER_BY) and told and not _ASKS.search(text(s)), 1))
    middle = scenes[1:end]
    if not script.get("learn"):  # a lesson shows the word; it has nothing to prove
        parts.append(_part("why", any(role(s, "why") or s.get("kind") in ("myth", "compare") or _WHY.search(text(s)) for s in middle)))
    if names:
        opening = " ".join(_plain(first.get(k)) for k in ("kicker", "ja", "en", "big")).lower()
        parts.append(_part("brand", not any(n in opening for n in names), 0))
    lines = [_plain(x) for x in last.get("lines") or [] if _plain(x)] if isinstance(last.get("lines"), list) else []
    asks = [x for x in lines if x.lower() not in names]
    parts.append(_part("press", len(asks) <= 1 and (role(last, "press") or bool(_DO.search(" ".join([text(last), *asks])))), end))
    opens = [str((o.get("scenes") or [{}])[0].get("ja") or "") for o in others or [] if isinstance(o, dict) and isinstance((o.get("scenes") or [{}])[0], dict)]
    parts.append(_fresh(first.get("ja"), opens))
    return {"parts": parts, "good": sum(p["verdict"] == "ok" for p in parts), "of": len(parts), "opens": shape(first.get("ja"))}


# ---------- a script from a question ----------
def _broken(text: str, room: tuple[float, int]) -> tuple[str, bool]:
    """The words broken into lines for a place on the page (em per line, most lines), and whether they fit."""
    from studio.explainer import text_em
    from studio.film import wrap

    per, most = room
    wide = "ja" if _CJK.search(text) else "en"
    size = lambda s: text_em(s.replace("*", ""))
    if "\n" in text or size(text) <= per:
        rows = text.split("\n")
    else:
        # The fewest lines that hold it: two full lines read better than three short ones.
        rows = next((r for n in range(2, most + 1) for r in [wrap(text, n, wide, int(per if wide == "ja" else per / 0.56))] if len(r) > 1 and all(size(x) <= per for x in r)), [text])
    return "\n".join(rows), len(rows) <= most and all(size(r) <= per for r in rows)


def _name(text: str, recipe: str, taken) -> str:
    plain = unicodedata.normalize("NFKD", _plain(text)).encode("ascii", "ignore").decode().lower()
    base = "" if _CJK.search(text) else re.sub(r"[^a-z0-9]+", "-", plain).strip("-")[:50].strip("-")
    base = base or f"{recipe}-{datetime.now():%m%d}"
    name, n = base, 2
    while name in taken:
        name, n = f"{base}-{n}", n + 1
    return name


def find_picture(look: str, sec: float, moving: bool) -> str | None:
    """A picture from the library that shows `look`, nobody in it: a clip whose opening moves, or (moving False) any clip or
    photo. None when nothing fits, so a project without footage gets a drawn page."""
    from studio.assemble import JUNK_MAX
    from studio.library import items
    from studio.opening import liveliest

    rows = [r for r in items(look, {"unused": True}, 60) or items(look, {}, 60) if float(r.get("person") or 0) < 0.05 and not r.get("faces") and r.get("path")
            and not r.get("vetoed") and (r.get("junk") or 0) < JUNK_MAX]
    clips = [r for r in rows if r.get("kind") == "video" and float(r.get("duration") or 0) >= sec + 1]
    if moving:
        got = liveliest(clips, sec + 0.5)
        return f"lib:{got['clip']['id']}@{got['start']:g}+{sec + 0.5:g}" if got else None
    row = next((r for r in rows if r.get("kind") == "photo" or r in clips), None)
    return None if row is None else f"lib:{row['id']}" if row["kind"] == "photo" else f"lib:{row['id']}@0+{sec + 0.5:g}"


def _goes_on(src, sec: float) -> str | None:
    """The clip of the scene before, from where it stopped: the words change and the shot goes on. None when it is over."""
    from studio.explainer import lib_rows, parse_lib

    got = parse_lib(src) if src else None
    if not got or "start" not in got:
        return None
    at, row = got["start"] + got["len"], lib_rows([got["id"]]).get(got["id"]) or {}
    return f"lib:{got['id']}@{round(at, 2):g}+{sec + 0.5:g}" if at + sec + 0.5 <= float(row.get("duration") or 0) else None


def start(req: dict, find=find_picture, taken=None, goes_on=_goes_on) -> dict:
    """A whole script from one recipe and the person's words. Nothing is saved."""
    from studio.brand import brand
    from studio.explainer import SAMPLE_CAPTIONS, SCENES

    from studio import templates

    if templates.find(req.get("recipe")):
        return templates.make(req, find, taken, goes_on)
    recipe = next((r for r in recipes() if r["id"] == req.get("recipe")), None)
    if not recipe:
        raise ValueError(f"recipe: one of {', '.join(r['id'] for r in [*recipes(), *templates.recipes()])}")
    lang = "ja" if req.get("lang") == "ja" else "en"
    given = req.get("fields") if isinstance(req.get("fields"), dict) else {}
    own = {k: re.sub(r"[ \t]+", " ", str(given.get(k) or "")).strip()[:120] for k in words()["samples"]}
    said = {k: v or words()["samples"][k][lang] for k, v in own.items()}
    if taken is None:
        from studio.explainer import scripts

        taken = {s["slug"] for s in scripts()}
    look = str(req.get("look") or own["question"] or "").strip()[:160]
    fill = lambda t: said[t.strip("{}")] if isinstance(t, str) else t[lang]
    scenes = []
    for spec in recipe["scenes"]:
        words_ = fill(spec["text"])
        src = find(look, spec["sec"], bool(spec.get("look"))) if look and (spec.get("look") or spec.get("pic")) else None
        kinds = [k for k in spec["kinds"] if k != "report" or src]
        kind, (ja, _) = next(((k, b) for k in kinds for b in [_broken(words_, SCENES[k]["room"])] if b[1]), (kinds[-1], _broken(words_, SCENES[kinds[-1]]["room"])))
        scene = {"kind": kind, "sec": spec["sec"], "ja": ja, "en": "", **({"role": spec["role"]} if spec.get("role") else {})}
        if not src and scenes:
            src = goes_on(scenes[-1].get("src"), spec["sec"])
        if src and "src" in SCENES[kind].get("media", {}):
            scene["src"] = src
        for k in ("myth", "fact"):
            if spec.get(k):
                scene[k] = {"ja": _broken(fill(spec[k]), MYTH_ROOM)[0], "en": ""}
        scenes.append(scene)
    names = [n for n in (brand().get("name") if lang == "ja" else brand().get("nameEn") or brand().get("name"),) if n]
    scenes[-1]["lines"] = names
    q, a, w, p = (own[k].replace("*", "") for k in ("question", "answer", "why", "press"))
    whole = bool(q and a)
    return {
        "slug": _name(q or said["question"], recipe["id"], taken), "title": f"{_plain(q or said['question'])[:90]} #Shorts", "recipe": recipe["id"],
        "accent": "#c8321f", "music": "auto", "scenes": scenes,
        "yt": "\n".join([q, a, *([w] if w else []), "", *([p] if p else []), words()["ask"][lang]]) if whole else SAMPLE_CAPTIONS[lang][0],
        "ig": "\n".join([q, a, "", *([p] if p else []), words()["ask"][lang]]) if whole else SAMPLE_CAPTIONS[lang][1],
        "tags": [],
    }


# ---------- the questions people ask ----------
def _key(q) -> str:
    return re.sub(r"[\s?？!！。、.,*]+", "", _plain(q)).lower()


def _kept() -> list[dict]:
    try:
        rows = json.loads(QUESTIONS.read_text(encoding="utf-8"))["questions"]
    except (OSError, ValueError, KeyError, TypeError):
        return []
    return [r for r in rows if isinstance(r, dict) and _plain(r.get("q"))]


def _write(rows: list[dict]) -> None:
    QUESTIONS.parent.mkdir(parents=True, exist_ok=True)
    tmp = QUESTIONS.with_suffix(".tmp")
    tmp.write_text(json.dumps({"questions": rows[-MOST:]}, ensure_ascii=False, indent=1), encoding="utf-8")
    tmp.replace(QUESTIONS)


def keep(q) -> dict:
    """A question somebody asked at the counter, on the phone, anywhere: into the person's own list, once."""
    text = _plain(q)[:120]
    if not _key(text):
        raise ValueError("Write the question first.")
    rows = _kept()
    if not any(_key(r["q"]) == _key(text) for r in rows):
        _write([*rows, {"q": text, "at": datetime.now(timezone.utc).isoformat(timespec="seconds")}])
    return {"q": text}


def drop(q) -> dict:
    rows = _kept()
    left = [r for r in rows if _key(r["q"]) != _key(q)]
    if len(left) != len(rows):
        _write(left)
    return {"q": _plain(q), "removed": len(rows) - len(left)}


def questions(comments: list[dict] | None = None, answers: dict | None = None, scripts: list[dict] | None = None, lang: str = "en") -> list[dict]:
    """[{q, from: comment | you | answers, at?, network?, answer?, used?}]: the ones no video answers yet first."""
    from studio import comments as store

    if comments is None:
        comments = list(store._load()["items"].values())
    if answers is None:
        answers = store.answers()
    if scripts is None:
        from studio.explainer import SCRIPTS, read_script

        scripts = [d for f in (sorted(SCRIPTS.glob("*.json")) if SCRIPTS.exists() else []) for d, err in [read_script(f)] if isinstance(d, dict) and not err]
    used: dict[str, str] = {}
    for s in scripts:
        for t in [s.get("title", "").replace("#Shorts", ""), *(x.get("ja") for x in (s.get("scenes") or [])[:1] if isinstance(x, dict))]:
            if _key(t):
                used.setdefault(_key(t), str(s.get("slug") or ""))
    rows = [{"q": _plain(c["text"])[:120], "from": "comment", "at": c.get("at"), "network": c.get("network")}
            for c in sorted(comments, key=lambda c: str(c.get("at") or ""), reverse=True) if c.get("kind") == "question" and _ASKS.search(str(c.get("text") or "")) and len(_plain(c["text"])) <= 120]
    rows += [{"q": r["q"], "from": "you", "at": r.get("at")} for r in reversed(_kept())]
    for topic, a in (answers.get("topics") or {}).items():
        if topic in words()["topics"] and a.get("saved") and a.get(lang):
            rows.append({"q": words()["topics"][topic][lang], "from": "answers", "answer": a[lang]})
    seen, out = set(), []
    for r in rows:
        k = _key(r["q"])
        if k and k not in seen:
            seen.add(k)
            out.append({**r, **({"used": used[k]} if k in used else {})})
    return sorted(out, key=lambda r: "used" in r)
