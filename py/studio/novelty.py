"""
FILE: py/studio/novelty.py
PURPOSE: How worn out a clip, a music track, a headline pattern, a line or a caption is right now, and a draw that
         prefers the fresh ones. One ledger for every picker (assemble, sound, wording, the looks), so a reel is
         judged against the reels people will see around it, not against all time.
OVERVIEW: Exposure. Every reel counts towards the things it uses, weighted by how close in time people see it:
              w(reel) = status weight x 2 ** (-|now - t| / HALF_LIFE_DAYS)
          t is the reel's nearest booking (posted, scheduled or queued: weight 1.0), else when it was made (a draft or
          an approved reel nobody booked yet: DRAFT_WEIGHT). Future bookings count as much as past posts: a clip
          booked for next Tuesday is as "seen" as one posted last Tuesday.
          E(item) = sum of w over the reels that use it.
          Penalty. A candidate's score loses LAMBDA[kind] * ln(1 + E): the first repeat costs most, later ones less,
          so a clip that is clearly the only good match can still win, but never every time.
          Draw. gumbel_pick() takes the argmax of score / tau + Gumbel noise over the top k: the same as sampling
          from softmax(score / tau) (the Gumbel-max trick), reproducible with the caller's seeded random.Random.
          Families. Headlines fall into patterns (〜からこそ, 〜がないから, questions, numbers, ...); family_weight()
          pushes each pattern's share of recent headlines towards an even split (inverse propensity, clipped).
          Freshness. freshness() scores one reel 0-100 from its clips, music, headline pattern, lines and caption
          against everything else in the ledger (100 = nothing in it seen lately).
DEPENDENCIES: studio.projects, studio.posting, studio.config (renders folder for the music a reel was rendered with)
USAGE: led = ledger(skip=slug); led.exposure("clip", "dji_0821.mp4"); gumbel_pick(scored, rng, tau=0.03, k=8)
NOTES: 29 Nov 2026, owner: "most of the footage, soundtrack and captions used are really repetitive". Measured before
       this module on the 61 reels booked from 30 Nov: one clip in 14 reels, 15 tracks for 61 reels (one in 15),
       27 of 36 approved headlines in two patterns, three openers starting 60 % of reels.
"""
from __future__ import annotations

import json
import math
import re
import time
from datetime import datetime, timezone
from pathlib import Path

HALF_LIFE_DAYS = 14.0      # a use two weeks away counts half
DRAFT_WEIGHT = 0.6         # a reel nobody booked yet: most get booked within the fortnight
CAP_WINDOW_DAYS = 30       # BL-008: a clip at most CLIP_CAP times in reels seen within this window of each other
CLIP_CAP = 3
LAMBDA = {"clip": 0.05, "music": 0.45, "family": 0.0, "line": 0.0, "look": 0.6}  # score units of each picker
SHOWN = ("posted", "scheduled", "queued", "planned", "missing")

# Headline patterns. Order matters: the first that matches names the family.
FAMILIES: list[tuple[str, re.Pattern]] = [
    ("koso", re.compile(r"からこそ")),
    ("nai-kara", re.compile(r"(が|は|も)ない(から|ので)")),
    ("myth", re.compile(r"^実は|って本当")),
    ("question", re.compile(r"[？?]|って(何|どう|なに)|でしょう|かな[。．]?$")),
    ("pov", re.compile(r"^(POV|ＰＯＶ)|^(もし|あなた|きみ|君)|^今日の|^今夜の")),
    ("number", re.compile(r"^[0-9０-９一二三四五六七八九十]+(つ|個|選|か所|の|分|時|秒|人|台|組|晩)|^1晩|^[0-9,]+m、")),
    ("checklist", re.compile(r"^(持ちもの|持ち物|忘れがちなもの|いらないもの)")),
    ("list", re.compile(r"(つの|選|ベスト|ランキング|リスト)")),
    ("warning", re.compile(r"(来る|行く|出る)前に|忘れずに|持って[。きけ]")),
    ("confession", re.compile(r"(正直|本当は|先に言って|知らなかった|思わなかった|驚いた|満員です)")),
    ("absence", re.compile(r"(なし|ありません)[、。]")),
    ("contrast", re.compile(r"の逆|じゃなく|ではなく|より|けど|のに|はない。.*はある")),
    ("time", re.compile(r"^(朝|夜|昼|夕方|午前|午後|[0-9０-９]+時)|の(朝|夜)[、。]")),
    ("imperative", re.compile(r"(しよう|して|ください|ませんか|みて|ごらん|おいで)[。！!]?$")),
    ("definition", re.compile(r"(とは|の正体|のこと)[。]?$")),
]


# The same patterns for headlines written in English (or another language in Latin letters): a project anywhere gets
# its headline mix balanced too, not only a Japanese one.
EN_FAMILIES: list[tuple[str, re.Pattern]] = [
    ("myth", re.compile(r"^(actually|turns out)\b|\bmyth\b|\bisn'?t what you think", re.I)),
    ("question", re.compile(r"\?|^(what|why|how|where|when|who|which|can|could|is|are|do|does|would|should)\b", re.I)),
    ("pov", re.compile(r"^(pov|you|your|imagine|if you)\b", re.I)),
    ("number", re.compile(r"^\d+\s*(things|ways|reasons|tips|places|days|nights|steps|minutes|hours|of)\b|^\d[\d,.]*\s?(m|km|%|mbps)\b", re.I)),
    ("checklist", re.compile(r"^(what to (bring|pack)|packing list|checklist|bring:|pack:)", re.I)),
    ("list", re.compile(r"\b(top \d+|best|ranking|list of)\b", re.I)),
    ("warning", re.compile(r"^(before you|don'?t|do not|never|stop|watch out|warning)\b", re.I)),
    ("confession", re.compile(r"^(honestly|truth is|to be honest|i didn'?t|we didn'?t|confession)\b", re.I)),
    ("absence", re.compile(r"^no [a-z]+[.,]|\bno (shops|lights|wifi|signal|crowds)\b", re.I)),
    ("contrast", re.compile(r"\b(instead of|not .+, but|but|yet|versus|vs\.?|the opposite of)\b", re.I)),
    ("time", re.compile(r"^(morning|night|tonight|today|at (dawn|dusk|\d))\b|^\d{1,2}(:\d\d)?\s?(am|pm)\b", re.I)),
    ("imperative", re.compile(r"^(come|try|see|meet|bring|book|save|watch|look)\b", re.I)),
    ("definition", re.compile(r"\b(what is|what's) (a|an|the)\b|\bmeans\b|\bdefined\b", re.I)),
]
_CJK = re.compile(r"[぀-ヿ㐀-鿿가-힯]")


def family(ja: str) -> str:
    text = (ja or "").replace("\n", " ").strip()
    if _CJK.search(text):
        text = text.replace(" ", "")
        rules = FAMILIES
    else:
        rules = EN_FAMILIES
    for name, rx in rules:
        if rx.search(text):
            return name
    return "statement"


# Facts a line states, as numbers with their unit (1,444m, 5組, 5台, 10km, 100Mbps, 22:00) or any number: two reels
# that both say "five groups a night" repeat themselves even in different words (29 Nov: 13 of 53 headlines said 5組/5台).
_FACT = re.compile(r"([0-9０-９][0-9０-９,，.:]*)\s*(Mbps|km|m|組|台|名|人|時|分|℃|%|円)?", re.I)


def facts_of(text: str) -> set[str]:
    """The numbers a line states, with their unit; a bare number shorter than 3 characters ("1晩") is not a fact."""
    t = re.sub(r"\s+", "", text or "").replace("，", ",")
    out = set()
    for n, u in _FACT.findall(t):
        n = n.strip(",.:")
        if n and (u or len(n) >= 3):
            out.add((n + (u or "")).lower())
    return out


def opener(ja: str, n: int = 6) -> str:
    """The opening a viewer reads first: n characters in Japanese (no spaces), the first three words elsewhere."""
    text = (ja or "").strip()
    if _CJK.search(text):
        return re.sub(r"\s+", "", text)[:n]
    return " ".join(re.findall(r"[\w']+", text.lower())[:3])


def _key(ja: str) -> str:
    return re.sub(r"\s+", "", (ja or "")).strip()


def grams(text: str, n: int = 3) -> frozenset:
    """Character n-grams: Japanese has no spaces, so word overlap would see nothing."""
    t = re.sub(r"[\s#＃]+", "", text or "")
    return frozenset(t[i:i + n] for i in range(max(0, len(t) - n + 1)))


def jaccard(a: frozenset, b: frozenset) -> float:
    return len(a & b) / len(a | b) if a and b else 0.0


def clip_key(src: str) -> str:
    return Path(str(src).replace("\\", "/")).name.lower()


def _parse(t: str | None) -> datetime | None:
    if not t:
        return None
    try:
        d = datetime.fromisoformat(t)
    except ValueError:
        return None
    return d if d.tzinfo else d.astimezone()


def rendered_music(slug: str) -> str | None:
    """The track a reel was rendered with (its audio record), or the one it names."""
    from studio.config import DATA

    for folder in (DATA / "renders" / f"story-{slug}", DATA / "renders" / slug):
        rec = folder / "audio.json"
        if rec.exists():
            try:
                m = json.loads(rec.read_text(encoding="utf-8")).get("music") or {}
            except (OSError, ValueError):
                m = {}
            if m.get("id"):
                return m["id"]
    return None


def music_of(project: dict) -> str | None:
    m = project.get("music")
    if isinstance(m, dict) and m.get("id"):
        return m["id"]
    return rendered_music(project.get("slug", ""))


def uses(project: dict) -> dict[str, list[str]]:
    """What one reel puts in front of people, by kind."""
    beats = project.get("beats") or []
    hook = next((b.get("ja", "") for b in beats if b.get("kind") == "hook"), "")
    out = {
        "clip": sorted({clip_key(s["src"]) for s in project.get("shots") or [] if s.get("src")}),
        "music": [m] if (m := music_of(project)) else [],
        "family": [family(hook)] if hook else [],
        "opener": [opener(hook)] if hook else [],
        "line": [_key(b.get("ja", "")) for b in beats if b.get("kind") in ("hook", "line") and b.get("ja")],
        "look": [str(project.get("look") or "plain")],
        "style": [str(project.get("style") or "")] if project.get("style") else [],
        "recipe": [str(project.get("recipe"))] if project.get("recipe") else [],
        "shape": [str((project.get("posts") or {}).get("shape") or "stack")],
        "fact": sorted({f for b in beats if b.get("kind") in ("hook", "line") for f in facts_of(b.get("ja", ""))}),
    }
    return out


class Ledger:
    """Exposure of everything the reels use, around `now`."""

    def __init__(self, projects: list[dict], bookings: list[dict], now: datetime | None = None, skip: str | None = None):
        self.now = now or datetime.now(timezone.utc).astimezone()
        self.skip = skip
        self.exp: dict[tuple[str, str], float] = {}
        self.when: dict[str, datetime] = {}
        self.weight: dict[str, float] = {}
        self.captions: list[tuple[str, float, frozenset]] = []
        self.uses: dict[str, dict] = {}
        rows: dict[str, list[datetime]] = {}
        # A reel set aside from posting (Skip: network "all", status "skipped") is never seen: it does not count. On
        # 29 Nov, 144 of 366 reels were skipped or dropped and still weighed as drafts, so new reels looked worn.
        unseen = {b["slug"] for b in bookings if b.get("network") == "all" and b.get("status") == "skipped"}
        for b in bookings:
            if b.get("status") in SHOWN and b.get("network") != "all":
                t = _parse(b.get("at"))
                if t:
                    rows.setdefault(b["slug"], []).append(t)
        for p in projects:
            slug = p.get("slug")
            if not slug or slug == skip or (slug in unseen and slug not in rows):
                continue
            times = rows.get(slug)
            if times:
                t = min(times, key=lambda x: abs((x - self.now).total_seconds()))
                base = 1.0
            else:
                t = _parse(p.get("made_at")) or self.now
                base = DRAFT_WEIGHT
            days = abs((t - self.now).total_seconds()) / 86400
            w = base * 2 ** (-days / HALF_LIFE_DAYS)
            self.when[slug], self.weight[slug] = t, w
            u = uses(p)
            self.uses[slug] = u
            for kind, keys in u.items():
                for k in set(keys):
                    self.exp[(kind, k)] = self.exp.get((kind, k), 0.0) + w
            cap = ((p.get("posts") or {}).get("ja") or "")
            if cap:
                self.captions.append((slug, w, grams(cap)))

    def exposure(self, kind: str, key: str | None, without: str | None = None) -> float:
        """E(item); `without`: leave that reel's own use out (judging a reel against the others)."""
        e = self.exp.get((kind, key or ""), 0.0)
        if without and key in (self.uses.get(without) or {}).get(kind, ()):
            e -= self.weight.get(without, 0.0)
        return max(0.0, e)

    def penalty(self, kind: str, key: str | None) -> float:
        return LAMBDA.get(kind, 0.0) * math.log1p(self.exposure(kind, key))

    def booked_near(self, kind: str, key: str, at: datetime | None = None, days: float = CAP_WINDOW_DAYS) -> int:
        """How many booked reels within `days` of `at` use this item (BL-008's cap counts these)."""
        at = at or self.now
        n = 0
        for slug, u in self.uses.items():
            if key in u.get(kind, ()) and self.weight.get(slug, 0) > 0 and abs((self.when[slug] - at).total_seconds()) <= days * 86400:
                n += 1
        return n

    def family_share(self) -> dict[str, float]:
        tot: dict[str, float] = {}
        for (kind, k), e in self.exp.items():
            if kind == "family":
                tot[k] = tot.get(k, 0.0) + e
        s = sum(tot.values()) or 1.0
        return {k: v / s for k, v in tot.items()}

    def family_weight(self, ja: str, present: set[str] | None = None) -> float:
        """Inverse propensity towards an even split of headline patterns, clipped to [0.15, 3]. present: the families
        the caller could choose from (the even share is 1/len(present))."""
        share = self.family_share()
        fam = family(ja)
        fams = present or (set(share) | {fam})
        even = 1.0 / max(1, len(fams))
        return max(0.15, min(3.0, even / max(share.get(fam, 0.0), even / 3)))

    def caption_overlap(self, text: str, without: str | None = None) -> float:
        """Weighted largest 3-gram overlap with the captions of reels seen around now (0 = new words, 1 = the same)."""
        g = grams(text)
        best = 0.0
        for slug, w, other in self.captions:
            if slug == without:
                continue
            best = max(best, jaccard(g, other) * min(1.0, w * 2))
        return best


_CACHE: dict = {}


def _stamp() -> tuple:
    from studio.config import PROJECTS

    files = list(Path(PROJECTS).glob("*.json")) if Path(PROJECTS).exists() else []
    return len(files), max((f.stat().st_mtime for f in files), default=0.0)


def ledger(skip: str | None = None, now: datetime | None = None, projects: list[dict] | None = None,
           bookings: list[dict] | None = None) -> Ledger:
    """The ledger of every reel and booking (cached until a project file changes, for 60 s at most)."""
    if projects is not None or bookings is not None or now is not None:
        return Ledger(projects or [], bookings or [], now, skip)
    from studio import posting
    from studio.projects import all_projects

    stamp = _stamp()
    hit = _CACHE.get(skip)
    if hit and hit[0] == stamp and time.time() - hit[1] < 60:
        return hit[2]
    try:
        rows = posting.posts()
    except Exception:  # a fresh data folder without a posts table
        rows = []
    led = Ledger(all_projects(), rows, None, skip)
    _CACHE[skip] = (stamp, time.time(), led)
    return led


def forget() -> None:
    """Drop the cached ledger (after a reel is made in the same process)."""
    _CACHE.clear()


def gumbel_pick(scored: list[tuple[float, object]], rng, tau: float, k: int = 8) -> int:
    """Index into `scored` (sorted best first or not): argmax over the top k of score / tau + Gumbel(0, 1).
    Equivalent to one draw from softmax(score / tau); tau <= 0 takes the best."""
    if not scored:
        raise ValueError("nothing to draw")
    order = sorted(range(len(scored)), key=lambda i: -scored[i][0])[:k]
    if tau <= 0:
        return order[0]
    best, best_v = order[0], -math.inf
    for i in order:
        u = min(max(rng.random(), 1e-12), 1 - 1e-12)
        v = scored[i][0] / tau - math.log(-math.log(u))
        if v > best_v:
            best, best_v = i, v
    return best


WEIGHTS = {"clip": 0.35, "music": 0.2, "family": 0.15, "line": 0.15, "caption": 0.15}


def freshness(project: dict, led: Ledger | None = None) -> dict:
    """0-100: how new this reel is to people who see the reels around it, with each part's staleness (0-1) and the
    repeats it found. 100 = nothing it uses was seen lately; below about 60 it shares a lot."""
    led = led or ledger()
    me = project.get("slug")
    u = led.uses.get(me) or uses(project)  # the ledger already read this reel (and its rendered music)
    ex = lambda kind, key: led.exposure(kind, key, without=me)  # noqa: E731
    sat = lambda e, full: min(1.0, e / full)  # noqa: E731  - exposure at which a part counts as fully worn
    clips = [sat(ex("clip", c), 2.0) for c in u["clip"]]
    parts = {
        "clip": sum(clips) / len(clips) if clips else 0.0,
        "music": sat(ex("music", u["music"][0]), 2.0) if u["music"] else 0.0,
        "family": sat(ex("family", u["family"][0]), 6.0) if u["family"] else 0.0,
        "line": (sum(sat(ex("line", k), 2.0) for k in u["line"]) / len(u["line"])) if u["line"] else 0.0,
        "caption": led.caption_overlap(((project.get("posts") or {}).get("ja") or ""), without=me),
    }
    score = round(100 * (1 - sum(WEIGHTS[k] * v for k, v in parts.items())))
    repeats = [c for c in u["clip"] if ex("clip", c) >= 1.0]
    return {"score": max(0, min(100, score)), "parts": {k: round(v, 2) for k, v in parts.items()},
            "family": u["family"][0] if u["family"] else None, "repeatClips": repeats,
            "music": u["music"][0] if u["music"] else None}


def report(slugs: list[str] | None = None) -> dict:
    """Freshness of many reels at once (Review, Posting, the CLI)."""
    from studio.projects import all_projects

    projects = {p["slug"]: p for p in all_projects() if p.get("slug")}
    led = ledger()
    return {slug: freshness(projects[slug], led) for slug in (slugs or list(projects)) if slug in projects}
