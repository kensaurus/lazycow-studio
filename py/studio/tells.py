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


def settings() -> dict:
    """This project's choice: {level, off: [ids], extra: [{phrase, why}]}; the defaults when it has made none."""
    try:
        raw = json.loads(SETTINGS.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        raw = {}
    ids = {t["id"] for t in catalogue()["tells"]}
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
        ids = {t["id"] for t in catalogue()["tells"]}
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


def check(texts: list[str]) -> dict:
    """POST /api/words/check: the signs in each text, under this project's settings."""
    cfg = settings()
    items = [{"text": str(t)[:2000], "tells": find(str(t)[:2000], cfg)} for t in texts[:50]]
    return {"level": cfg["level"], "items": items, "count": sum(len(i["tells"]) for i in items)}


def view() -> dict:
    """GET /api/words/tells: every pattern (with a few of its words), whether it is on here, and this project's choice."""
    cfg, cat = settings(), catalogue()
    pats = [{"id": t["id"], "lang": t["lang"], "group": t["group"], "why": t["why"], "fix": t["fix"],
             "examples": (t.get("examples") or t.get("match") or [t.get("regex", "")])[:4], "on": t["id"] not in cfg["off"]} for t in cat["tells"]]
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
