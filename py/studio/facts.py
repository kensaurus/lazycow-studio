"""
FILE: py/studio/facts.py
PURPOSE: What an explainer may say, and how often it has said it: the fact registry scripts cite, number grounding (every
         number on screen comes from a cited fact), repeats across explainers, and stock filler (anti-slop).
OVERVIEW: registry() reads the project's facts: the ranch's shared/ranch/facts.json (ranch overlay, never exported), any
          other project's <data>/facts.json; a public clone has none, so the feature stays brand-neutral. Each fact is
          {id, topic, ja, en, numbers, source {title, publisher, url, read}, expires?, note?}; registry_problems() says
          what is wrong with the file itself. numbers_in(text) turns on-screen words into canonical number tokens
          (full-width digits, commas, minus signs and time formats folded: 21:00 = 21時, 12/8 = 12月8日 = 8 Dec).
          lint(script, facts, others) is what explainer.check() adds: unknown or expired fact ids, numbers no cited fact
          holds, repeats of facts and on-screen lines in other recent explainers, stock filler, ! and emoji on screen,
          the same opener as another explainer. recent(exclude) lists the other explainers made, approved, scheduled or
          posted in the last 30 days. source_line(fact) and sources_block(script) show viewers where a number came from.
DEPENDENCIES: studio.config (RANCH, RANCH_DATA, DATA, SPEC), studio.brand, studio.guard, studio.db (recent only)
USAGE: python -m studio explainer facts [--check]
NOTES: A script that cites no facts at all is a legacy script: its ungrounded numbers and repeated lines are warnings,
       never errors, so drafts made before the registry still load. The filler list is shared/spec.json "slop" (brand-
       neutral) plus the project's own (shared/ranch/brand.json "slop" in the ranch workspace); docs/handbook.md
       "Facts, repeats and filler" says how to edit both.
"""
from __future__ import annotations

import json
import re
import unicodedata
from datetime import date, datetime, timedelta
from pathlib import Path

from studio.config import DATA, RANCH, RANCH_BRAND, RANCH_DATA, SPEC

TOPICS = ("property", "area", "winter", "camping")
FACT_ID = re.compile(r"^[a-z0-9]+(?:-[a-z0-9]+)*$")
DAY = re.compile(r"^\d{4}-\d{2}-\d{2}$")
WINDOW_DAYS = 30
FACT_IN_OTHERS = 3  # a fact cited by this many other recent explainers: a warning
LINE_IN_OTHERS = 3  # an identical on-screen line in this many others: an error (a warning for a legacy script)
LINE_MIN = 8  # characters (spaces aside) for a line to count as a repeat
SOURCE_KINDS = ("cover", "number", "tally", "thermo", "compare", "bars", "capacity", "elevation")  # scenes that show a source line (src/Explainer.tsx)
OUT = ("approved", "scheduled", "queued", "posted")  # review / posting states that count as out (or about to be)

_cache: dict = {}


def today() -> date:
    return date.today()


# ---------- the registry ----------
def registry_path() -> Path:
    """The ranch's facts in the ranch workspace; any other project keeps its own in its data folder."""
    return RANCH_DATA / "facts.json" if RANCH else DATA / "facts.json"


def read_registry(path: Path | None = None) -> dict:
    """The registry file as written ({"facts": [...]}); an empty one when there is none or it does not read."""
    p = Path(path or registry_path())
    try:
        data = json.loads(p.read_text(encoding="utf-8-sig"))
    except (OSError, ValueError):
        return {"facts": []}
    return data if isinstance(data, dict) and isinstance(data.get("facts"), list) else {"facts": []}


def registry(path: Path | None = None) -> dict[str, dict]:
    """{id: fact}, read again when the file changes."""
    p = Path(path or registry_path())
    try:
        stamp = p.stat().st_mtime_ns
    except OSError:
        return {}
    key = str(p)
    if _cache.get(key, (None,))[0] != stamp:
        facts = {}
        for f in read_registry(p)["facts"]:
            if isinstance(f, dict) and isinstance(f.get("id"), str):
                facts.setdefault(f["id"], f)
        _cache[key] = (stamp, facts)
    return _cache[key][1]


def registry_problems(data: dict) -> list[str]:
    """What is wrong with a registry file: ids, topics, words, numbers, sources and dates."""
    out: list[str] = []
    facts = data.get("facts") if isinstance(data, dict) else None
    if not isinstance(facts, list):
        return ['the registry is {"facts": [ ... ]}']
    seen = set()
    for i, f in enumerate(facts):
        at = f"facts[{i + 1}]"
        if not isinstance(f, dict):
            out.append(f"{at}: not an object")
            continue
        fid = f.get("id")
        at = f"fact {fid}" if isinstance(fid, str) else at
        if not (isinstance(fid, str) and FACT_ID.match(fid)):
            out.append(f'{at}: id is lowercase words joined by dashes, e.g. "winter-coldest-night"')
        elif fid in seen:
            out.append(f"{at}: the id is used twice")
        seen.add(fid)
        if f.get("topic") not in TOPICS:
            out.append(f"{at}: topic is one of {', '.join(TOPICS)}")
        for k in ("ja", "en"):
            if not (isinstance(f.get(k), str) and f[k].strip()):
                out.append(f"{at}: {k} (the fact in one sentence) is missing")
        nums = f.get("numbers")
        if not isinstance(nums, list) or not all(isinstance(n, (str, int, float)) and not isinstance(n, bool) for n in nums):
            out.append(f'{at}: numbers is a list like ["−14.9", "15"] (every number the fact lets a script show)')
        else:
            for n in nums:
                if not numbers_in(str(n)):
                    out.append(f"{at}: numbers has 「{n}」, which holds no number")
        src = f.get("source")
        if not isinstance(src, dict):
            out.append(f"{at}: source {{title, publisher, url, read}} is missing")
        else:
            for k in ("title", "publisher"):
                if not (isinstance(src.get(k), str) and src[k].strip()):
                    out.append(f"{at}: source.{k} is missing")
            if not (isinstance(src.get("url"), str) and re.match(r"^https://\S+$", src["url"])):
                out.append(f"{at}: source.url is the https:// page a viewer can check")
            if not _day(src.get("read")):
                out.append(f"{at}: source.read is the day the source was read, YYYY-MM-DD")
        if f.get("expires") is not None and not _day(f.get("expires")):
            out.append(f"{at}: expires is a day, YYYY-MM-DD")
        if f.get("note") is not None and not isinstance(f.get("note"), str):
            out.append(f"{at}: note is text")
    return out


def _day(v) -> date | None:
    if not (isinstance(v, str) and DAY.match(v)):
        return None
    try:
        return date.fromisoformat(v)
    except ValueError:
        return None


def expired(fact: dict, on: date | None = None) -> bool:
    d = _day(fact.get("expires"))
    return bool(d and d < (on or today()))


# ---------- numbers ----------
MONTHS = {m: i + 1 for i, m in enumerate(("jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"))}
_MON = (r"(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?"
        r"|dec(?:ember)?)(?![a-z])\.?")
_NUM = r"(\d{1,3}(?:,\d{3})+|\d+)(?:\.(\d+))?"
# Order matters: the longest shapes first, each match is taken out of the text before the next.
_SHAPES = [
    ("ymd", re.compile(r"(\d{4})\s*[年/\-.]\s*(\d{1,2})\s*[月/\-.]\s*(\d{1,2})日?")),
    ("md_ja", re.compile(r"(\d{1,2})\s*月\s*(\d{1,2})\s*日")),
    ("d_range_mon", re.compile(rf"(?<![\d.])(\d{{1,2}})\s*-\s*(\d{{1,2}})\s+{_MON}(?:\s+(\d{{4}}))?", re.I)),
    ("d_mon", re.compile(rf"(?<![\d.])(\d{{1,2}})\s+{_MON}(?:,?\s+(\d{{4}}))?", re.I)),
    ("mon_d", re.compile(rf"\b{_MON}\s+(\d{{1,2}})(?:st|nd|rd|th)?(?:,?\s+(\d{{4}}))?(?![\d:])", re.I)),
    ("md", re.compile(r"(?<![\d.:/])(\d{1,2})/(\d{1,2})(?![\d/])")),
    ("m_range_ja", re.compile(r"(?<![\d.])(\d{1,2})\s*[-~]\s*(\d{1,2})\s*月")),
    ("year_ja", re.compile(r"(\d{4})\s*年")),
    ("month_ja", re.compile(r"(?<![\d.])(\d{1,2})\s*月")),
    ("hm", re.compile(r"(?<![\d.])(\d{1,2}):(\d{2})(?!\d)")),
    ("h_ja", re.compile(r"(?<![\d.])(\d{1,2})\s*時(?!間)(?:\s*(\d{1,2})\s*分|(半))?")),
    ("h_ampm", re.compile(r"(?<![\d.:])(\d{1,2})(?::(\d{2}))?\s*([ap])\.?m\b\.?", re.I)),
    ("num", re.compile(rf"(?<![0-9A-Za-z.])(-)?\s?{_NUM}|(?<![\d.]){_NUM}")),
]
# Not claims: a URL, a domain, a handle or a hashtag; a kicker counter "2 / 4"; "Winter camping 101" (an intro course).
_STRIP = re.compile(r"https?://\S+|\b(?:[\w-]+\.)+[a-z]{2,}\b(?:/\S*)?|@\w+|#\S+|(?<!\d)\d+\s+/\s+\d+(?!\d)|(?<=[a-z] )101(?![\d.,])", re.I)
# "1" in front of a counter word reads "per": 1日5台 (five a day), 1台4名 (four per car).
_PER_ONE = re.compile(r"(?<![\d.,/:月年])1\s*(?=日|晩|週|台|人|名|泊|回|組|区画|つ|本|杯|枚|点|か所|箇所|張)")


def _fold(text: str) -> str:
    s = unicodedata.normalize("NFKC", str(text or "")).replace("*", "")
    for a in "−‐‑‒–—―﹣":  # minus signs and dashes: one "-"
        s = s.replace(a, "-")
    return s.replace("〜", "~").replace("～", "~").replace("〜", "~").replace("℃", " ℃")


def _n(whole: str, frac: str | None, minus: bool = False) -> str:
    out = str(int(whole.replace(",", "")))
    frac = (frac or "").rstrip("0")
    return ("-" if minus and (out != "0" or frac) else "") + out + (f".{frac}" if frac else "")


def numbers_with_spans(text: str, brand_words: tuple[str, ...] = ()) -> list[tuple[str, str]]:
    """(canonical, as written) for every number in the text, in order. Canonical forms: 1444, -14.9, 21:00 (from 21:00,
    21時, 9pm), 12/8 (from 12/8, 12月8日, 8 Dec), 2026 (a year), 2月 (a month)."""
    s = _fold(text)
    for w in brand_words:
        if w:
            s = s.replace(_fold(w), " ")
    s = _STRIP.sub(" ", s)
    s = _PER_ONE.sub(" ", s)
    found: list[tuple[int, str, str]] = []
    for name, rx in _SHAPES:
        def take(m, name=name):
            g = m.groups()
            raw = m.group(0).strip()
            toks: list[str] = []
            if name == "ymd":
                toks = [g[0], f"{int(g[1])}/{int(g[2])}"]
            elif name == "md_ja" or name == "md":
                toks = [f"{int(g[0])}/{int(g[1])}"]
            elif name == "d_range_mon":
                mon = MONTHS[g[2][:3].lower()]
                toks = [f"{mon}/{int(g[0])}", f"{mon}/{int(g[1])}"] + ([g[3]] if g[3] else [])
            elif name == "d_mon":
                toks = [f"{MONTHS[g[1][:3].lower()]}/{int(g[0])}"] + ([g[2]] if g[2] else [])
            elif name == "mon_d":
                toks = [f"{MONTHS[g[0][:3].lower()]}/{int(g[1])}"] + ([g[2]] if g[2] else [])
            elif name == "m_range_ja":
                toks = [f"{int(g[0])}月", f"{int(g[1])}月"]
            elif name == "year_ja":
                toks = [g[0]]
            elif name == "month_ja":
                toks = [f"{int(g[0])}月"]
            elif name == "hm":
                toks = [f"{int(g[0])}:{g[1]}"]
            elif name == "h_ja":
                toks = [f"{int(g[0])}:{'30' if g[2] else (g[1] or '0').zfill(2)}"]
            elif name == "h_ampm":
                h = int(g[0]) % 12 + (12 if g[2].lower() == "p" else 0)
                toks = [f"{h}:{g[1] or '00'}"]
            else:
                if g[1] is not None:
                    toks = [_n(g[1], g[2], bool(g[0]))]
                else:
                    toks = [_n(g[3], g[4])]
            for t in toks:
                found.append((m.start(), t, raw))
            return " " * len(m.group(0))
        s = rx.sub(take, s)
    return [(t, raw) for _, t, raw in sorted(found, key=lambda x: x[0])]


def numbers_in(text: str) -> list[str]:
    return [t for t, _ in numbers_with_spans(text)]


def fact_numbers(fact: dict) -> set[str]:
    out: set[str] = set()
    for n in fact.get("numbers") or []:
        out.update(numbers_in(str(n)))
    return out


# ---------- what an explainer shows ----------
def _say(v) -> str | None:
    if isinstance(v, bool):
        return None
    if isinstance(v, (int, float)):
        return f"{v:g}" if isinstance(v, float) else str(v)
    return v if isinstance(v, str) else None


def screen_texts(scene: dict) -> list[tuple[str, str]]:
    """(where, text) for every word and number a scene puts on screen (sec, min/max, icons and pictures aside)."""
    out: list[tuple[str, str]] = []

    def add(where, v, keys=("ja", "en", "value", "at", "shown")):
        if isinstance(v, dict):
            for k in keys:
                t = _say(v.get(k))
                if t:
                    out.append((f"{where}.{k}", t))
            if isinstance(v.get("label"), dict):
                add(f"{where}.label", v["label"])
            return
        t = _say(v)
        if t:
            out.append((where, t))

    for k in ("ja", "en", "say", "kicker", "big", "source", "note", "via", "by", "unit", "vs"):
        add(k, scene.get(k))
    if scene.get("kind") == "draw":
        from studio import drawn

        for j, text in enumerate(drawn.words(scene)):
            add(f"things[{j + 1}].text", text)
    for k in ("value", "count", "of", "base"):
        if scene.get("kind") in ("number", "thermo", "tally", "capacity", "elevation"):
            add(k, scene.get(k))
    for k in ("label", "from", "to", "left", "right", "compare", "myth", "fact"):
        if isinstance(scene.get(k), dict):
            add(k, scene[k])
            for j, line in enumerate(scene[k].get("items") or []):
                add(f"{k}.items[{j + 1}]", line)
    for k in ("items", "hours", "bars", "steps", "pins"):
        for j, it in enumerate(scene.get(k) or []):
            add(f"{k}[{j + 1}]", it)
    for j, line in enumerate(scene.get("lines") or []):
        add(f"lines[{j + 1}]", line)
    return out


def _brand_words() -> tuple[str, ...]:
    try:
        from studio.brand import brand

        b = brand()
    except Exception:  # noqa: BLE001  (no brand is no brand words)
        return ()
    words = [b.get("name"), b.get("nameEn"), b.get("handle")]
    if RANCH:
        words += [RANCH_BRAND.get("registered")]
    return tuple(sorted({str(w) for w in words if w}, key=len, reverse=True))


def _link_host() -> str:
    try:
        from studio.brand import brand

        link = str(brand().get("link") or "")
    except Exception:  # noqa: BLE001
        return ""
    m = re.match(r"^https?://([^/?#]+)", link)
    return m.group(1).lower() if m else ""


def cited(script: dict) -> tuple[list[str], dict[int, list[str]]]:
    """(the script's own fact ids, {scene index: that scene's ids})."""
    top = [str(x) for x in script.get("facts") or [] if isinstance(x, str)] if isinstance(script.get("facts"), list) else []
    per = {}
    for i, s in enumerate(script.get("scenes") or []):
        if isinstance(s, dict) and isinstance(s.get("facts"), list):
            per[i] = [str(x) for x in s["facts"] if isinstance(x, str)]
    return top, per


def all_cited(script: dict) -> list[str]:
    top, per = cited(script)
    return list(dict.fromkeys([*top, *(x for ids in per.values() for x in ids)]))


def _short(fact: dict) -> str:
    src = fact.get("source") or {}
    return str(src.get("short") or src.get("publisher") or "").strip()


def source_line(fact: dict, room: float = 54.0) -> str:
    """The line under a number: the publisher (shortened to fit) and the day it was read."""
    from studio.explainer import text_em

    read = str((fact.get("source") or {}).get("read") or "")
    tail = f" · {read.replace('-', '/')}" if read else ""
    pub = _short(fact)
    while pub and text_em(pub + tail) > room:
        pub = pub[:-2] + "…" if len(pub) > 2 else ""
    return (pub + tail).strip(" ·")


def with_sources(script: dict, facts: dict[str, dict] | None = None) -> dict:
    """A copy of the script where a scene that shows a source and cites a fact, but has no source line, gets one from
    its first cited fact (so a render says where the number came from)."""
    facts = registry() if facts is None else facts
    out = json.loads(json.dumps(script, ensure_ascii=False))
    for s in out.get("scenes") or []:
        if not isinstance(s, dict) or s.get("kind") not in SOURCE_KINDS or (isinstance(s.get("source"), str) and s["source"].strip()):
            continue
        for fid in s.get("facts") or []:
            if isinstance(fid, str) and fid in facts:
                s["source"] = source_line(facts[fid], 54.0 if s.get("kind") == "cover" else 60.0)
                break
    return out


def sources_block(script: dict, facts: dict[str, dict] | None = None) -> str:
    """出典 / Sources for the YouTube description: each cited fact's publisher and page, once each."""
    facts = registry() if facts is None else facts
    rows, seen = [], set()
    for fid in all_cited(script):
        f = facts.get(fid)
        src = (f or {}).get("source") or {}
        url = str(src.get("url") or "").strip()
        key = url or str(src.get("publisher") or "")
        if not f or not key or key in seen:
            continue
        seen.add(key)
        rows.append(f"・{src.get('publisher') or src.get('title')} {url}".rstrip())
    return "出典 / Sources\n" + "\n".join(rows) if rows else ""


# ---------- other explainers ----------
def _when(v) -> datetime | None:
    try:
        d = datetime.fromisoformat(str(v).replace("Z", "+00:00"))
    except (TypeError, ValueError):
        return None
    return d.replace(tzinfo=None) if d.tzinfo is None else d.astimezone().replace(tzinfo=None)


def recent(exclude: str | None = None, days: int = WINDOW_DAYS, scripts_dir: Path | None = None) -> list[dict]:
    """The other explainers that are out or on their way: made (a draft project), approved, scheduled or posted in the
    last `days` days, and not sent back. Each is its script."""
    from studio import explainer as ex
    from studio.projects import load

    folder = scripts_dir or ex.SCRIPTS
    if not folder.exists():
        return []
    since = datetime.now() - timedelta(days=days)
    slugs = {}
    for f in sorted(folder.glob("*.json")):
        data, err = ex.read_script(f)
        if err or not isinstance(data, dict):
            continue
        slug = str(data.get("slug") or f.stem)
        if slug != exclude:
            slugs[slug] = data
    if not slugs:
        return []
    review: dict[str, tuple] = {}
    posted: dict[str, list] = {}
    try:
        from studio.db import connect

        with connect() as con:
            for r in con.execute("SELECT slug, status, created_at FROM drafts WHERE recipe = 'explainer'"):
                review[str(r["slug"]).removeprefix("story-")] = (r["status"], r["created_at"])
            have = con.execute("SELECT name FROM sqlite_master WHERE type='table' AND name='posts'").fetchone()
            if have:
                for r in con.execute(f"SELECT slug, status, at, created FROM posts WHERE status IN ({','.join('?' * len(OUT))})", OUT):
                    posted.setdefault(str(r["slug"]).removeprefix("story-"), []).append(r["at"] or r["created"])
    except Exception:  # noqa: BLE001  (no catalog: count the made ones)
        pass
    out = []
    for slug, data in slugs.items():
        proj = load(slug)
        if not ex.is_explainer(proj):
            continue
        status, created = review.get(slug, (None, None))
        if status == "rejected":
            continue
        times = [_when(created), _when((proj.get("made") or {}).get("at")), *(_when(t) for t in posted.get(slug, []))]
        if any(t and t >= since for t in times):
            out.append(data)
    return out


def _line_key(text: str) -> str:
    s = unicodedata.normalize("NFKC", str(text or "")).replace("*", "").lower()
    return re.sub(r"\s+", " ", s).strip()


def _lines(script: dict) -> dict[str, str]:
    """{normalised line: where} for every on-screen line long enough to count. The brand, the link and the signature under
    the end card (an app's name, "App Store", an address) are aside: they are the same in every film on purpose."""
    host = _link_host()
    brand_words = [w.lower() for w in _brand_words()]
    out: dict[str, str] = {}
    for i, s in enumerate(script.get("scenes") or []):
        if not isinstance(s, dict):
            continue
        for where, text in screen_texts(s):
            key = _line_key(text)
            if len(key.replace(" ", "")) < LINE_MIN or where.endswith((".value", ".at")) or where in ("value", "count"):
                continue
            if s.get("kind") == "end" and where.startswith("lines["):
                continue
            if (host and host in key) or _STRIP.fullmatch(key) or any(w and w in key for w in brand_words):
                continue
            out.setdefault(key, f"scene {i + 1} ({s.get('kind')}) {where}")
    return out


def _opener(script: dict) -> str:
    scenes = script.get("scenes") if isinstance(script.get("scenes"), list) else []
    return _line_key(scenes[0].get("ja")) if scenes and isinstance(scenes[0], dict) else ""


def repeats(script: dict, others: list[dict]) -> dict:
    """How often this script's facts, on-screen lines and opener are already in the other explainers.
    {facts: [{id, count, in}], lines: [{text, where, count, in}], opener: [slug]}."""
    mine_facts = all_cited(script)
    mine_lines = _lines(script)
    opener = _opener(script)
    f_in: dict[str, list[str]] = {f: [] for f in mine_facts}
    l_in: dict[str, list[str]] = {k: [] for k in mine_lines}
    same_open = []
    for o in others:
        slug = str(o.get("slug") or "?")
        if slug == script.get("slug"):
            continue
        theirs = set(all_cited(o))
        for f in mine_facts:
            if f in theirs:
                f_in[f].append(slug)
        their_lines = _lines(o)
        for k in mine_lines:
            if k in their_lines:
                l_in[k].append(slug)
        if opener and _opener(o) == opener:
            same_open.append(slug)
    return {
        "facts": [{"id": f, "count": len(v), "in": v} for f, v in f_in.items() if v],
        "lines": [{"text": k, "where": mine_lines[k], "count": len(v), "in": v} for k, v in l_in.items() if v],
        "opener": same_open,
    }


# ---------- stock filler ----------
def slop_rules() -> list[dict]:
    """Filler phrases, brand-neutral (shared/spec.json "slop") plus the project's own (the ranch's brand.json "slop").
    Each is {"phrase": "..."} (Latin phrases as whole words) or {"re": "...", "say": "..."}; "why" says what to do."""
    return _rules_from([SPEC.get("slop") or {}, (RANCH_BRAND.get("slop") or {}) if RANCH else {}])


def _rules_from(sources: list[dict]) -> list[dict]:
    rules = []
    for src in sources:
        for k in ("ja", "en"):
            for p in src.get(k) or []:
                if isinstance(p, str) and p.strip():
                    rules.append({"phrase": p, "why": src.get("why") or ""})
        for r in src.get("patterns") or []:
            if isinstance(r, dict) and isinstance(r.get("re"), str):
                rules.append({"re": r["re"], "say": r.get("say") or r["re"], "why": r.get("why") or src.get("why") or ""})
    return rules


EMOJI = re.compile("[\U0001F000-\U0001FAFF☀-➿⬀-⯿️‍]")


def slop(where: str, text: str, rules: list[dict], screen: bool) -> list[str]:
    from studio.guard import hit

    out = []
    text = str(text).replace("*", "")
    low = text.lower()
    for r in rules:
        if "phrase" in r and hit(r["phrase"], low):
            out.append(f"{where}: 「{r['phrase']}」 is stock filler; say the plain fact instead")
        elif "re" in r:
            try:
                m = re.search(r["re"], str(text), re.I)
            except re.error:
                continue
            if m:
                out.append(f"{where}: 「{m.group(0)}」 ({r['say']}) is stock filler; say the plain fact instead")
    if screen:
        if re.search(r"[!！]", str(text)):
            out.append(f"{where}: an exclamation mark on screen reads as an advert; let the fact carry it")
        e = EMOJI.search(str(text))
        if e:
            out.append(f"{where}: an emoji ({e.group(0)}) on screen; the drawn icons say it in the explainer's own hand")
    return out


# ---------- the checks explainer.check() adds ----------
def lint(script: dict, facts: dict[str, dict] | None = None, others: list[dict] | None = None, on: date | None = None) -> dict:
    """{errors, warnings, repeats, legacy}. facts: the registry (read when None); others: the other recent explainers
    (recent() when None)."""
    facts = registry() if facts is None else facts
    on = on or today()
    errors: list[str] = []
    warnings: list[str] = []
    scenes = [s if isinstance(s, dict) else {} for s in script.get("scenes") or []] if isinstance(script.get("scenes"), list) else []
    for k, v in [("facts", script.get("facts")), *((f"scene {i + 1} facts", s.get("facts")) for i, s in enumerate(scenes))]:
        if v is not None and not (isinstance(v, list) and all(isinstance(x, str) for x in v)):
            errors.append(f'{k}: a list of fact ids from the registry, e.g. ["winter-coldest-night"]')
    top, per = cited(script)
    legacy = not top and not any(per.values())
    for where, ids in [("facts", top), *((f"scene {i + 1} ({scenes[i].get('kind')}) facts", ids) for i, ids in per.items())]:
        for fid in ids:
            f = facts.get(fid)
            if not f:
                head = fid.split("-")[0]
                near = [k for k in facts if k.split("-")[0] == head or fid in k or k in fid][:3]
                errors.append(f"{where}: {fid} is not in the fact registry" + (f" (did you mean {', '.join(near)}?)" if near else
                                                                               f" ({registry_path().name} lists the facts a script may cite)"))
            elif expired(f, on):
                errors.append(f"{where}: {fid} expired on {f['expires']}; check it again and give it a new date, or cite another fact")
    # Number grounding: every number on screen is in a cited fact (the scene's own or the script's).
    brand_words = _brand_words()
    by_number: dict[str, list[str]] = {}
    for fid, f in facts.items():
        if not expired(f, on):
            for n in fact_numbers(f):
                by_number.setdefault(n, []).append(fid)
    loose: list[str] = []
    for i, s in enumerate(scenes):
        ok: set[str] = set()
        for fid in [*top, *per.get(i, [])]:
            f = facts.get(fid)
            if f and not expired(f, on):
                ok |= fact_numbers(f)
                ok.update(numbers_in(str((f.get("source") or {}).get("read") or "")))
        counts = {len(s[k]) for k in ("items", "steps", "hours", "bars", "pins") if isinstance(s.get(k), list)}  # "3ステップ" over 3 steps
        for where, text in screen_texts(s):
            if where == "kicker" and re.fullmatch(r"\s*\d+\s*/\s*\d+\s*", text):
                continue
            for tok, raw in numbers_with_spans(text, brand_words):
                if tok in ok or (tok.isdigit() and int(tok) in counts and int(tok) <= 6):
                    continue
                at = f"scene {i + 1} ({s.get('kind')}) {where}"
                hint = f" (the registry has it in {', '.join(by_number[tok][:3])})" if tok in by_number else " (no fact in the registry has it)"
                if legacy:
                    loose.append(f"{raw} in scene {i + 1}")
                else:
                    errors.append(f"{at}: 「{raw}」 ({tok}) is not in a fact this scene or the script cites{hint}; cite the fact or take the number out")
    if legacy and facts:  # a project with no registry (a public clone) is not told to cite what it has not got
        if loose:
            shown = list(dict.fromkeys(loose))
            warnings.append(f"facts: none cited, so {len(shown)} number(s) on screen are not checked against the fact registry "
                            f"({'; '.join(shown[:6])}{' …' if len(shown) > 6 else ''}); add \"facts\": [ids] to ground them")
        elif facts and any(numbers_in(t) for s in scenes for _, t in screen_texts(s)):
            warnings.append('facts: none cited; add "facts": [ids] so the checker knows where the words come from')
    # Repeats across the other recent explainers.
    others = recent(exclude=str(script.get("slug") or "")) if others is None else others
    rep = repeats(script, others)
    for r in rep["facts"]:
        if r["count"] >= FACT_IN_OTHERS:
            warnings.append(f"fact {r['id']}: used in {r['count']} other explainers in the last {WINDOW_DAYS} days ({', '.join(r['in'][:4])}"
                            f"{' …' if r['count'] > 4 else ''}); tell viewers something new")
    for r in rep["lines"]:
        if r["count"] >= LINE_IN_OTHERS:
            msg = (f"{r['where']}: 「{r['text']}」 is on screen in {r['count']} other explainers in the last {WINDOW_DAYS} days "
                   f"({', '.join(r['in'][:4])}{' …' if r['count'] > 4 else ''}); say it once, or say something new")
            (warnings if legacy else errors).append(msg)
    if rep["opener"]:
        warnings.append(f"scene 1 (opener): the same first words as {len(rep['opener'])} other explainer(s) ({', '.join(rep['opener'][:4])}); "
                        "a new opener stops the swipe")
    # Stock filler: everywhere words are shown or posted; ! and emoji on screen only.
    rules = slop_rules()
    for k in ("title", "yt", "ig", "bsky", "x"):
        if isinstance(script.get(k), str):
            warnings.extend(slop(k, script[k], rules, screen=False))
    for i, s in enumerate(scenes):
        for where, text in screen_texts(s):
            warnings.extend(slop(f"scene {i + 1} ({s.get('kind')}) {where}", text, rules, screen=True))
    return {"errors": errors, "warnings": warnings, "repeats": rep, "legacy": legacy}


def main(argv: list[str]) -> int:
    """python -m studio explainer facts [--check]: the registry, and what is wrong with it."""
    p = registry_path()
    data = read_registry(p)
    probs = registry_problems(data)
    if "--check" not in argv:
        on = today()
        for f in data["facts"]:
            if isinstance(f, dict):
                flag = " (expired)" if expired(f, on) else ""
                print(f"{f.get('id')}  [{f.get('topic')}]{flag}  {f.get('ja')}  numbers: {', '.join(map(str, f.get('numbers') or []))}")
    print(f"{len(data['facts'])} facts in {p}" + ("" if p.exists() else " (no file: the registry is empty)"))
    for x in probs:
        print(f"  error: {x}")
    return 1 if probs else 0
