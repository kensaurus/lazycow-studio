"""
FILE: py/studio/plancheck.py
PURPOSE: Read one reel's plan (its shots and its words) before it renders and say, in plain sentences, what would make
         it feel generated or hard to watch (BL-243). A render takes minutes; this takes milliseconds.
OVERVIEW: check_reel (studio.reels) holds the hard editorial rules a reel must meet to render at all. This module scores
          what those rules do not see, four parts of a plan, each "ok", "look" or "fix":
            reading  each line's characters per second on screen (not the sign-off card), against the project's limits (defaults: 4 a second for
                     Japanese and 20 for Latin-script text, Netflix's Japanese and English (USA) timed-text guides).
            same     shots whose picture description (the role the footage picker wrote) repeats an earlier shot's: a
                     reel of near-identical pictures reads as a slideshow.
            rhythm   every shot the same length: a metronome. Only ever "look", since some recipes cut on a fixed beat.
            words    on-screen lines with signs of machine-written copy (studio.tells), under that module's level.
          Each project chooses in Settings (DATA/plancheck.json): level "warn" (default: the render's log carries the
          findings), "refuse" (a plan with a "fix" does not render), "off"; and every threshold.
DEPENDENCIES: studio.config, studio.tells; studio.reels for a reel by slug and for the still-photo extensions
USAGE: check(reel) -> {verdict, parts: [...]}; gate(reel) before a render; python -m studio.plancheck check <slug>
NOTES: Borrowed idea, own code: OpenMontage (AGPL) scores a slideshow's risk the same way; nothing is copied from it.
"""
from __future__ import annotations

import json
import re
import statistics
import sys

from studio.config import DATA

SETTINGS = DATA / "plancheck.json"
LEVELS = ("warn", "refuse", "off")
DEFAULTS = {"level": "warn", "ja_cps": 4.0, "latin_cps": 20.0, "same_look": 0.25, "same_fix": 0.4, "even_cv": 0.08}
LIMITS = {"ja_cps": (1.0, 30.0), "latin_cps": (5.0, 60.0), "same_look": (0.05, 1.0), "same_fix": (0.05, 1.0), "even_cv": (0.0, 1.0)}
RANK = {"ok": 0, "look": 1, "fix": 2}
JA = re.compile(r"[぀-ヿ㐀-鿿]")
WORD = re.compile(r"[a-z]+")
KANA = "ja-childish"  # studio.tells' name for the hiragana rule
# Words that say nothing about what a picture shows; dropped before two descriptions are compared.
FILLER = {"a", "an", "the", "of", "on", "in", "at", "with", "and", "from", "to", "by", "its", "is", "auto", "match", "view", "shot"}


def settings() -> dict:
    try:
        raw = json.loads(SETTINGS.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        raw = {}
    out = dict(DEFAULTS)
    if raw.get("level") in LEVELS:
        out["level"] = raw["level"]
    for k, (lo, hi) in LIMITS.items():
        if isinstance(raw.get(k), (int, float)) and lo <= raw[k] <= hi:
            out[k] = float(raw[k])
    return out


def save_settings(req: dict) -> dict:
    """Write this project's choice (only the keys sent change); answer the settings."""
    cur = settings()
    if "level" in req:
        if req["level"] not in LEVELS:
            raise ValueError(f"level: one of {', '.join(LEVELS)}")
        cur["level"] = req["level"]
    for k, (lo, hi) in LIMITS.items():
        if k in req:
            v = req[k]
            if not isinstance(v, (int, float)) or isinstance(v, bool) or not lo <= v <= hi:
                raise ValueError(f"{k}: a number from {lo:g} to {hi:g}")
            cur[k] = float(v)
    if cur["same_fix"] < cur["same_look"]:
        raise ValueError("same_fix must be at least same_look")
    SETTINGS.parent.mkdir(parents=True, exist_ok=True)
    SETTINGS.write_text(json.dumps(cur, indent=2) + "\n", encoding="utf-8")
    return view()


def view() -> dict:
    return {**settings(), "levels": list(LEVELS), "defaults": DEFAULTS, "limits": {k: list(v) for k, v in LIMITS.items()}}


def _chars(text: str) -> int:
    return len(re.sub(r"\s", "", text or ""))


def needs(beat: dict, cfg: dict) -> float:
    """The seconds a line has to be on screen to be read, by its slower language."""
    return max((_chars(t) / (cfg["ja_cps"] if JA.search(t) else cfg["latin_cps"]) for t in (str(beat.get(k) or "") for k in ("ja", "en")) if t.strip()), default=0.0)


def _reading(beats: list[dict], cfg: dict) -> dict:
    items = []
    for b in beats:
        if b.get("kind") == "end":  # the sign-off card (a name, a handle) is recognised, not read
            continue
        sec = float(b.get("endSec") or 0) - float(b.get("startSec") or 0)
        for field in ("ja", "en"):
            text = str(b.get(field) or "")
            if not text.strip() or sec <= 0:
                continue
            limit = cfg["ja_cps"] if JA.search(text) else cfg["latin_cps"]
            cps = _chars(text) / sec
            if cps > limit:
                need = _chars(text) / limit
                items.append({"text": text.replace("\n", " "), "cps": round(cps, 1), "limit": limit, "sec": round(sec, 2),
                              "verdict": "fix" if cps > 1.5 * limit else "look",
                              "says": f"{_chars(text)} characters in {sec:.1f} s ({cps:.1f} a second, limit {limit:g}): give it {need:.1f} s or cut words."})
    worst = max((i["verdict"] for i in items), key=RANK.get, default="ok")
    return {"id": "reading", "verdict": worst, "items": items,
            "says": f"{len(items)} line{'s' if len(items) != 1 else ''} too fast to read." if items else "Every line can be read in its time."}


def _picture(role: str) -> set[str]:
    if (role or "").lower().startswith("chosen:"):  # a file somebody chose (studio.happening): its name says nothing about its picture
        return set()
    role = re.sub(r"\(match [0-9.]+\)", "", (role or "").lower())
    return {w.rstrip("s") if len(w) > 3 else w for w in WORD.findall(role)} - FILLER


def _same(shots: list[dict], cfg: dict) -> dict:
    pics = [_picture(s.get("role", "")) for s in shots]
    if sum(1 for p in pics if p) < max(2, len(shots) // 2):
        return {"id": "same", "verdict": "ok", "items": [], "says": "Too few shots carry a picture description to compare."}
    items = []
    for k, p in enumerate(pics):
        if not p:
            continue
        for j in range(k):
            q = pics[j]
            if q and len(p & q) / len(p | q) >= 0.6:
                items.append({"shot": k + 1, "like": j + 1, "role": shots[k].get("role", ""), "says": f"Shot {k + 1} shows what shot {j + 1} shows."})
                break
    share = len(items) / len(shots)
    verdict = "fix" if share >= cfg["same_fix"] else "look" if share >= cfg["same_look"] else "ok"
    return {"id": "same", "verdict": verdict, "items": items, "share": round(share, 2),
            "says": f"{len(items)} of {len(shots)} shots repeat an earlier picture." if items else "Every shot shows something new."}


def _rhythm(shots: list[dict], cfg: dict) -> dict:
    secs = [float(s.get("sec") or 0) for s in shots]
    if len(secs) < 4 or not statistics.mean(secs):
        return {"id": "rhythm", "verdict": "ok", "items": [], "says": "Too few shots to judge the rhythm."}
    cv = statistics.pstdev(secs) / statistics.mean(secs)
    even = cv < cfg["even_cv"]
    return {"id": "rhythm", "verdict": "look" if even else "ok", "items": [], "cv": round(cv, 3),
            "says": f"All {len(secs)} shots run about {statistics.mean(secs):.1f} s: vary a few, unless the recipe cuts on a fixed beat."
            if even else "Shot lengths vary."}


def _words(beats: list[dict]) -> dict:
    from studio import tells

    cfg = tells.settings()
    items = []
    for b in beats:
        for field in ("ja", "en"):
            found = tells.find(str(b.get(field) or ""), cfg)
            if found:
                items.append({"text": str(b.get(field)).replace("\n", " "), "tells": found,
                              "says": f"“{found[0]['found']}”: {found[0]['fix']}"})
    # Hiragana where a grown-up reader expects kanji (studio.kana) is advice: it never stops a render, and is not "machine-written".
    plain = [i for i in items if any(t["id"] != KANA for t in i["tells"])]
    young = len(items) - len(plain)
    verdict = "ok" if not items else "fix" if plain and cfg["level"] == "strict" else "look"
    says = [f"{n} line{'s' if n != 1 else ''} read{'s' if n == 1 else ''} {how}." for n, how in ((len(plain), "as machine-written"), (young, "like a children's book: use the usual kanji")) if n]
    return {"id": "words", "verdict": verdict, "items": items, "says": " ".join(says) or "No line reads as machine-written."}


def check(reel: dict, cfg: dict | None = None) -> dict:
    """The four parts of one plan and the worst of them. Changes nothing."""
    cfg = cfg or settings()
    shots, beats = reel.get("shots") or [], reel.get("beats") or []
    if cfg["level"] == "off":
        return {"slug": reel.get("slug"), "level": "off", "verdict": "ok", "parts": []}
    parts = [_reading(beats, cfg), _same(shots, cfg), _rhythm(shots, cfg), _words(beats)]
    verdict = max((p["verdict"] for p in parts), key=RANK.get)
    return {"slug": reel.get("slug"), "level": cfg["level"], "verdict": verdict, "parts": parts}


def gate(reel: dict) -> dict:
    """Before a render (studio.reels.build): print each finding to the job's log; under "refuse", stop a plan with a fix."""
    out = check(reel)
    for p in out["parts"]:
        if p["verdict"] != "ok":
            print(f"PLAN {p['verdict']}: {p['id']}: {p['says']}", flush=True)
    if out["level"] == "refuse" and out["verdict"] == "fix":
        fixes = "; ".join(p["says"] for p in out["parts"] if p["verdict"] == "fix")
        raise RuntimeError(f"{reel.get('slug')}: the plan check refuses this render ({fixes}). Change the plan, or set the plan check to warn in Settings.")
    return out


def main(argv: list[str]) -> int:
    action = argv[0] if argv else "settings"
    req = json.loads(sys.stdin.read() or "{}") if action in ("check", "save") else {}
    try:
        if action == "check":
            from studio.reels import get_reel

            slug = str(req.get("slug") or "")
            try:
                reel = get_reel(slug)
            except KeyError:
                raise ValueError(f"no reel {slug}") from None
            out = check(reel)
        elif action == "settings":
            out = view()
        elif action == "save":
            out = save_settings(req)
        else:
            raise ValueError(f"unknown action {action}")
        print(json.dumps(out, ensure_ascii=False))
        return 0
    except ValueError as e:
        print(json.dumps({"error": str(e)}, ensure_ascii=False))
        return 1


if __name__ == "__main__":
    raise SystemExit(main(sys.argv[1:]))
