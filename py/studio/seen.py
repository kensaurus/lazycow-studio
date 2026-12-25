"""
FILE: py/studio/seen.py
PURPOSE: What the people of one channel saw again: how much of each reel's footage, and how many of its lines, that
         channel had already shown in the days before. Viewers follow a channel, not a library, so it counts per
         channel, by what a shot shows and not by its file name.
OVERVIEW: footage(): the seconds each reel or explainer shows, from its render's own record, else from its plan.
          alike(): which clips look like each other (cosine of the library's picture embeddings, ALIKE and up).
          said(): what a line says: its words, and the numbers it states.
          season(): the season a reel can be seen to belong to (snow, autumn leaves, or what the reel itself says).
          book(): all of that for every reel, small enough for the week planner (server/helper.mjs planWeek), which
          refuses a reel that repeats too much on that channel on that day, or is out of season, and says why.
          report(): per channel, the share seen again in the last 30 days and in the bookings ahead, the scenes shown
          most, the numbers said most, and the scenes nobody has been shown yet.
DEPENDENCIES: numpy; studio.projects, studio.posting, studio.assemble (which footage may be used), studio.novelty
USAGE: python -m studio.seen report|book, with {"days": n} on stdin; GET /api/seen; MCP seen_again
NOTES: 24 Dec 2026: viewers of one channel said the videos show the same things in the same words. Measured on 121
       videos: 80 % of YouTube's seconds looked like something shown in the 60 days before, while the freshness score
       (studio.novelty) read them as fresh: it counts file names, and it read no footage at all from explainers.
       A small library cannot stay new for 60 days: window() is shorter for it, so its channel does not fall silent.
"""
from __future__ import annotations

import json
import os
import re
import sys
from collections import Counter, defaultdict
from datetime import datetime, timedelta, timezone
from functools import cached_property

import numpy as np

from studio.novelty import SHOWN, _key, _parse, clip_key, facts_of, grams, jaccard

WINDOW = 60            # days a viewer is taken to remember a scene, when the library is large enough
WINDOW_MIN = 7
SCENES_A_DAY = 5       # a channel with five reels a week shows about five scenes a day: scenes / this = days without a repeat
ALIKE = 0.85           # cosine from which two shots look the same (24 Dec: 99 of 100 random pairs are under 0.81)
SAME_LINE = 0.5        # two lines this alike in their characters say the same
SEEN_MAX = 0.55        # a reel is refused when more than this of it was seen in the window ...
FOOTAGE_W = 0.7        # ... its footage weighs this much, its lines the rest
SEASON_SHARE = 0.4     # a reel belongs to a season when at least this share of its seconds shows it
SEASON_TAGS = {"snow": "winter", "autumn": "autumn"}  # what a picture shows that dates it (studio.library's word lists)
SEASONS = ("spring", "summer", "autumn", "winter")
SEASON_EDGE = 21       # days before and after a season its reels may still go out


def _items() -> list[dict]:
    from studio.library import items

    return items(limit=1_000_000)


def there(paths) -> set[str]:
    """The paths whose file is there now (a file deleted, or on a drive that is off, stays in the library). One look into
    each folder: asking for thousands of files one by one takes seconds."""
    names: dict[str, set[str]] = {}
    out = set()
    for p in paths:
        folder, name = os.path.split(str(p))
        if folder not in names:
            try:
                names[folder] = {n.lower() for n in os.listdir(folder or ".")}
            except OSError:
                names[folder] = set()
        if name.lower() in names[folder]:
            out.add(p)
    return out


def _manifest(slug: str) -> dict:
    from studio.config import DATA

    for folder in (DATA / "renders" / f"story-{slug}", DATA / "renders" / slug):
        try:
            got = json.loads((folder / "manifest.json").read_text(encoding="utf-8"))
        except (OSError, ValueError):
            continue
        if isinstance(got, dict):
            return got
    return {}


def _lib_id(src: str) -> int | None:
    m = re.match(r"lib:(\d+)", str(src or ""))
    return int(m.group(1)) if m else None


def footage(project: dict, by_id: dict[int, str] | None = None, man: dict | None = None) -> list[tuple[str, float]]:
    """(clip, seconds) of each shot. A rendered reel or explainer says it in its manifest; a draft in its plan (an
    explainer's scenes name library items: "lib:1664@4+6", by_id: item id -> path). man: its manifest, when already read."""
    out = []
    for s in (_manifest(str(project.get("slug") or "")) if man is None else man).get("shots") or []:
        if isinstance(s, dict) and (s.get("path") or s.get("file")):
            out.append((clip_key(s.get("path") or s["file"]), float(s.get("sec") or 0)))
    if out:
        return out
    for s in project.get("shots") or []:
        if isinstance(s, dict) and s.get("src"):
            out.append((clip_key(s["src"]), float(s.get("sec") or 0)))
    for s in (project.get("explainer") or {}).get("scenes") or []:
        for src in [s.get("src"), *(s.get("srcs") or [])] if isinstance(s, dict) else []:
            path = (by_id or {}).get(_lib_id(src) or -1) or (src if src and not str(src).startswith(("lib:", "app:")) else None)
            if path:
                out.append((clip_key(path), float(s.get("sec") or 0)))
    return out


def said(project: dict) -> list[dict]:
    """Every line a viewer reads, except the end card: {ja, key, facts}."""
    beats = [b for b in project.get("beats") or [] if isinstance(b, dict) and b.get("kind") in ("hook", "line") and b.get("ja")]
    return [{"ja": str(b["ja"]).replace("\n", " "), "key": _key(b["ja"]), "facts": sorted(facts_of(b["ja"]))} for b in beats]


def same_words(a: dict, b: dict) -> bool:
    """The same words, or nearly."""
    return a["key"] == b["key"] or jaccard(grams(a["key"]), grams(b["key"])) >= SAME_LINE


def same_line(a: dict, b: dict) -> bool:
    """The same words, nearly the same words, or the same number stated again."""
    return bool(set(a["facts"]) & set(b["facts"])) or same_words(a, b)


def season(project: dict, shots: list[tuple[str, float]], tags: dict[str, set]) -> str | None:
    """The season a viewer can see: what the reel says it is for, else SEASON_SHARE of its seconds under snow or autumn
    leaves. A green field dates nothing, and "mixed" says nothing: an autumn reel marked "mixed" was booked for January."""
    for told in (project.get("season"), project.get("theme")):  # a theme named after a season is about it
        if (told := str(told or "").strip().lower()) in SEASONS:
            return told
    total = sum(sec for _, sec in shots)
    if not total:
        return None
    of = Counter()
    for key, sec in shots:
        for tag, name in SEASON_TAGS.items():
            if tag in tags.get(key, ()):
                of[name] += sec
    top = of.most_common(1)
    return top[0][0] if top and top[0][1] / total >= SEASON_SHARE else None


def window(scenes: int, most: int = WINDOW) -> int:
    """Days to look back: a library of `scenes` different scenes can go this long without showing one twice."""
    return int(min(most, max(WINDOW_MIN, round(scenes / SCENES_A_DAY))))


def _unit(emb) -> np.ndarray | None:
    if emb is None:
        return None
    e = np.asarray(emb, dtype="float32")
    n = float(np.linalg.norm(e))
    return e / n if n else None


def scenes_of(keys: list[str], embs: dict[str, np.ndarray], least: float = ALIKE) -> list[list[str]]:
    """Clips grouped by what they show: each joins the first group whose first clip looks like it, else starts one."""
    have = [k for k in keys if embs.get(k) is not None]
    if not have:
        return []
    heads = np.empty((len(have), len(embs[have[0]])), dtype="float32")  # filled as it goes: stacking a list again for each clip took a minute at 8,000 clips
    groups: list[list[str]] = []
    for k in have:
        n = len(groups)
        if n:
            q = heads[:n] @ embs[k]
            i = int(q.argmax())
            if q[i] >= least:
                groups[i].append(k)
                continue
        heads[n] = embs[k]
        groups.append([k])
    return groups


def alike(keys: list[str], embs: dict[str, np.ndarray], least: float = ALIKE, among: list[str] | None = None) -> dict[str, list[str]]:
    """For each clip, the others among `keys` (or `among`) that look like it."""
    have = [k for k in keys if embs.get(k) is not None]
    others = have if among is None else [k for k in among if embs.get(k) is not None]
    if not have or not others:
        return {}
    m = np.stack([embs[k] for k in others])
    out = {}
    for at in range(0, len(have), 256):  # a block at a time: all pairs of a large library do not fit in memory
        part = have[at:at + 256]
        for k, row in zip(part, np.stack([embs[k] for k in part]) @ m.T):
            out[k] = [others[j] for j in np.nonzero(row >= least)[0] if others[j] != k]
    return out


class Library:
    """What the catalog knows of each clip, read once: its embedding, tags, thumbnail, and whether a reel may use it."""

    def __init__(self, rows: list[dict] | None = None, embs: dict[int, np.ndarray] | None = None):
        from studio import assemble

        rows = _items() if rows is None else rows
        by_asset = assemble._emb_rows() if embs is None else embs
        self.by_id = {r["id"]: r.get("path") or "" for r in rows if r.get("id") is not None}
        self.row, self.embs, self.tags, self.usable = {}, {}, {}, []
        for r in rows:
            k = clip_key(r.get("path") or r.get("file") or "")
            if not k:
                continue
            self.row[k] = r
            self.tags[k] = set(r.get("top") or ())
            e = _unit(by_asset.get(r.get("id")))
            if e is not None:
                self.embs[k] = e
            if assemble.can_use(r):
                self.usable.append(k)

    @cached_property
    def scenes(self) -> list[list[str]]:
        """The usable clips by what they show; worked out only when asked for."""
        return scenes_of(self.usable, self.embs)


def _shown_on(rows: list[dict]) -> dict[str, list[tuple[datetime, str]]]:
    """network -> [(when, slug)] of everything posted or booked there, oldest first."""
    out = defaultdict(list)
    for r in rows:
        t = _parse(r.get("at"))
        if t and r.get("status") in SHOWN and r.get("network") != "all":
            out[r["network"]].append((t, str(r["slug"])))
    for v in out.values():
        v.sort()
    return dict(out)


def _read(projects=None, rows=None, lib: Library | None = None):
    from studio import posting
    from studio.projects import all_projects

    lib = lib or Library()
    projects = all_projects() if projects is None else projects
    rows = posting.posts() if rows is None else rows
    return lib, {str(p["slug"]): p for p in projects if p.get("slug")}, rows


def book(projects=None, rows=None, lib: Library | None = None, days: int = WINDOW) -> dict:
    """What the week planner needs to know about every reel: {window, max, footageWeight, edge, shots: {slug: [[clip,
    seconds], ...]}, alike: {clip: [clips]}, lines: {slug: [line number, ...]}, season: {slug: name}}. Lines that say
    the same have the same number."""
    lib, by_slug, _ = _read(projects, rows, lib)
    shots = {s: footage(p, lib.by_id) for s, p in by_slug.items()}
    keys = sorted({k for v in shots.values() for k, _ in v})
    kinds: list[dict] = []
    lines: dict[str, list[int]] = {}
    exact: dict[str, int] = {}
    for s, p in by_slug.items():
        nos = []
        for x in said(p):
            n = exact.get(x["key"])
            if n is None:
                n = next((i for i, y in enumerate(kinds) if same_line(x, y)), None)
                if n is None:
                    n = len(kinds)
                    kinds.append(x)
                exact[x["key"]] = n
            nos.append(n)
        lines[s] = nos
    out = {"window": window(len(lib.scenes), days), "max": SEEN_MAX, "footageWeight": FOOTAGE_W, "edge": SEASON_EDGE,
           "shots": {s: [[k, round(sec, 2)] for k, sec in v] for s, v in shots.items() if v},
           "alike": {k: v for k, v in alike(keys, lib.embs).items() if v}, "lines": {s: v for s, v in lines.items() if v},
           "season": {}}
    for s, p in by_slug.items():
        if (name := season(p, shots[s], lib.tags)):
            out["season"][s] = name
    return out


def again(slug: str, before: list[str], data: dict) -> dict:
    """How much of `slug` the reels `before` it already showed: {footage, lines, share} (0-1 each) and the clips and
    earlier reels that repeat most. The same sum as server/helper.mjs seenAgain."""
    old = {k for b in before if b != slug for k, _ in data["shots"].get(b, ())}
    old |= {x for k in old for x in data["alike"].get(k, ())}
    mine = data["shots"].get(slug, ())
    total = sum(sec for _, sec in mine)
    foot = sum(sec for k, sec in mine if k in old) / total if total else 0.0
    told = {n for b in before if b != slug for n in data["lines"].get(b, ())}
    nos = data["lines"].get(slug, ())
    words = sum(n in told for n in nos) / len(nos) if nos else 0.0
    w = data["footageWeight"]
    return {"footage": round(foot, 2), "lines": round(words, 2), "share": round(w * foot + (1 - w) * words, 2),
            "clips": sorted({k for k, _ in mine if k in old})}


def report(days: int = WINDOW, now: datetime | None = None, projects=None, rows=None, lib: Library | None = None) -> dict:
    """The page's view: per network the average share seen again (the last 30 days, and what is booked), each video of
    both with its own share, and for the whole library the scenes shown most and those never shown."""
    now = now or datetime.now(timezone.utc)
    lib, by_slug, rows = _read(projects, rows, lib)
    data = book(list(by_slug.values()), rows, lib, days)
    back = timedelta(days=data["window"])
    nets = {}
    for net, seq in _shown_on(rows).items():
        vids = []
        for t, slug in seq:
            if t < now - timedelta(days=30) or slug not in data["shots"]:
                continue
            a = again(slug, [s for u, s in seq if t - back <= u < t], data)
            vids.append({"slug": slug, "at": t.isoformat(), "ahead": t > now, "title": str(by_slug[slug].get("title_ja") or slug).replace("\n", " "),
                         "footage": a["footage"], "lines": a["lines"], "share": a["share"], "over": a["share"] > data["max"]})
        if vids:
            mean = lambda v, k: round(sum(x[k] for x in v) / len(v), 2) if v else None  # noqa: E731
            past, ahead = [v for v in vids if not v["ahead"]], [v for v in vids if v["ahead"]]
            nets[net] = {"past": {"n": len(past), "footage": mean(past, "footage"), "lines": mean(past, "lines")},
                         "ahead": {"n": len(ahead), "footage": mean(ahead, "footage"), "lines": mean(ahead, "lines")}, "videos": vids}
    shown = Counter()
    seen_slugs = {s for seq in _shown_on(rows).values() for _, s in seq}
    for s in seen_slugs:
        for k in {k for k, _ in data["shots"].get(s, ())}:
            shown[k] += 1
    of = lambda g: sum(shown[k] for k in g)  # noqa: E731

    def card(g: list[str]) -> dict:
        best = max(g, key=lambda k: float(lib.row[k].get("aesthetic") or 0))
        r = lib.row[best]
        return {"id": r.get("id"), "file": r.get("file") or best, "thumb": (r.get("thumbs") or [None])[0], "tags": sorted(lib.tags[best])[:3],
                "clips": len(g), "times": of(g), "kind": r.get("kind"), "day": str(r.get("event_date") or "")[:10] or None}

    groups = sorted(lib.scenes, key=of, reverse=True)
    here = there([lib.row[k]["path"] for g in groups if not of(g) for k in g])
    fresh = sorted((g for g in groups if not of(g) and any(lib.row[k]["path"] in here for k in g)), key=lambda g: -max(float(lib.row[k].get("aesthetic") or 0) for k in g))
    facts = Counter(f for s in seen_slugs if s in by_slug for f in {f for x in said(by_slug[s]) for f in x["facts"]})
    return {"window": data["window"], "max": data["max"], "networks": nets, "scenes": len(groups), "shown": sum(1 for g in groups if of(g)),
            "most": [card(g) for g in groups[:12] if of(g)], "fresh": [card(g) for g in fresh[:24]], "freshCount": len(fresh),
            "facts": [{"fact": f, "reels": n} for f, n in facts.most_common(8) if n > 1]}


def main(argv: list[str]) -> int:
    """python -m studio.seen report|book, with {"days": n} on stdin: one JSON line (server/review.mjs pyJson)."""
    action = argv[0] if argv else "report"
    req = json.loads(sys.stdin.read() or "{}")
    if action not in ("report", "book"):
        print(json.dumps({"error": f"what viewers saw: unknown action {action}"}))
        return 1
    days = max(WINDOW_MIN, min(365, int(req.get("days") or WINDOW)))
    print(json.dumps(report(days) if action == "report" else book(days=days), ensure_ascii=False))
    return 0


if __name__ == "__main__":
    raise SystemExit(main(sys.argv[1:]))
