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
USAGE: led = ledger(skip=slug); led.exposure("clip", "dji_0821.mp4"); gumbel_pick(scored, rng, tau=0.03, k=8);
       led.exposure("skin", "chalk") for an explainer's visual style (studio.explainer.pick_skin)
NOTES: 29 Nov 2026, owner: "most of the footage, soundtrack and captions used are really repetitive". Measured before
       this module on the 61 reels booked from 30 Nov: one clip in 14 reels, 15 tracks for 61 reels (one in 15),
       27 of 36 approved headlines in two patterns, three openers starting 60 % of reels.
"""
from __future__ import annotations

import json
import math
import os
import re
import time
from datetime import datetime, timezone
from functools import lru_cache
from pathlib import Path

HALF_LIFE_DAYS = 14.0      # a use two weeks away counts half
DRAFT_WEIGHT = 0.6         # a reel nobody booked yet: most get booked within the fortnight
CAP_WINDOW_DAYS = 30       # BL-008 (before 30 Nov): the window booked_near() counts in
# 30 Nov 2026: an outside review counted 410 reels from 125 usable videos, the top clips in 30, 29 and 29 reels. The cap
# now counts only reels people saw or will see (approved, booked or posted) whose time is at most CAP_LOOKBACK_DAYS
# before now (future bookings count too); drafts and reels set aside or rejected do not use a clip up.
CLIP_CAP = 3
CAP_LOOKBACK_DAYS = 90
# 30 Nov 2026: what review rejections teach the picker. A reel rejected for "wrong-clip" keeps its clips out of that
# theme for WRONG_CLIP_DAYS; a reel rejected for "repeats" makes its clips count as capped for REPEATS_DAYS.
WRONG_CLIP_DAYS = 60
REPEATS_DAYS = 30
LAMBDA = {"clip": 0.05, "music": 0.45, "family": 0.0, "line": 0.0, "look": 0.6,  # score units of each picker
          # 7 Dec 2026 (studio.arcs): a mood, story shape or treatment seen often lately is drawn less
          "mood": 0.35, "arc": 0.35, "treat": 0.3,
          # 7 Dec 2026 (studio.premise): a format, cut, sound or text mode seen often lately is drawn less
          "format": 0.6, "cut": 0.5, "sound": 0.5, "text": 0.5}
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


@lru_cache(maxsize=4096)
def grams(text: str, n: int = 3) -> frozenset:
    """Character n-grams: Japanese has no spaces, so word overlap would see nothing."""
    t = re.sub(r"[\s#＃]+", "", text or "")
    return frozenset(t[i:i + n] for i in range(max(0, len(t) - n + 1)))


def jaccard(a: frozenset, b: frozenset) -> float:
    return len(a & b) / len(a | b) if a and b else 0.0


# The overview compares every caption with every other one each time a page opens; the captions rarely change between two.
_jaccard_kept = lru_cache(maxsize=1 << 18)(jaccard)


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


# 7 Dec 2026: the clip cap counted whole files, so a two-minute walk was "used up" after three reels that each showed
# its first seconds: 993 of 6,341 usable seconds had ever been shown, 123 of 153 videos were capped and the studio said
# the footage was exhausted. A clip now stays open while it has SEG_FREE_MIN unseen seconds, up to CLIP_CEILING reels.
SEG_S = 2.0           # the window a reel's seconds are counted in (uses()["seg"]: clip@n covers n*SEG_S..)
SEG_FREE_MIN = 3.0    # unseen seconds that keep a clip open past CLIP_CAP
CLIP_CEILING = 8      # counted reels after which a clip rests anyway: the place itself gets familiar
UNKNOWN_SHOT = 3.0    # source seconds a reel is taken to show of a clip when its render left no record of which
SEC_PER_USE = 2.5     # source seconds a new reel typically takes of one clip (studio.footage's room estimate)
_WINDOWS: dict[str, tuple[float, list]] = {}


def rendered_windows(slug: str) -> list[tuple[str, float, float]]:
    """(clip key, first and last source second) of each video shot of a rendered reel, from its manifest (a shot's
    source runs sec x speed); [] when the reel was not rendered. Cached by the manifest's time."""
    from studio.config import DATA

    for folder in (DATA / "renders" / f"story-{slug}", DATA / "renders" / slug):
        man = folder / "manifest.json"
        try:
            mtime = man.stat().st_mtime
        except OSError:
            continue
        hit = _WINDOWS.get(str(man))
        if hit and hit[0] == mtime:
            return hit[1]
        try:
            shots = json.loads(man.read_text(encoding="utf-8")).get("shots") or []
        except (OSError, ValueError):
            shots = []
        out = []
        for s in shots:
            src = (s.get("path") or s.get("src")) if isinstance(s, dict) else None
            if not src or s.get("in") is None:
                continue
            a = float(s["in"])
            out.append((clip_key(src), round(a, 2), round(a + float(s.get("sec") or 0) * float(s.get("speed") or 1.0), 2)))
        _WINDOWS[str(man)] = (mtime, out)
        return out
    return []


def usable_span(duration: float) -> tuple[float, float]:
    """The part of a clip studio.pick.best_window may show: a long file (a drone flight) without its take-off and
    landing, any other without its first and last 0.3 s."""
    d = float(duration or 0)
    return (0.10 * d, 0.85 * d) if d > 40 else (min(0.3, d / 2), max(d - 0.3, d / 2))


def _union(spans: list[tuple[float, float]], lo: float, hi: float) -> float:
    """Seconds of [lo, hi] the spans cover together."""
    total, end = 0.0, lo
    for a, b in sorted((max(lo, a), min(hi, b)) for a, b in spans):
        if b <= a or b <= end:  # outside [lo, hi] (a window past the usable span's end) or already counted
            continue
        total += b - max(a, end)
        end = b
    return total


def music_of(project: dict) -> str | None:
    m = project.get("music")
    if isinstance(m, dict) and m.get("id"):
        return m["id"]
    return rendered_music(project.get("slug", ""))


def shot_count_band(n: int) -> str:
    """A reel's shot count, banded (studio.arcs.shot_plan): reels in one band read as built alike."""
    return "few" if n <= 6 else "seven-eight" if n <= 8 else "nine" if n == 9 else "many"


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
        # BL-186: what the sameness gate and the theme plan compare (its genre, the exact headline, the opening clip)
        "theme": [str(project.get("theme") or str(project.get("slug") or "").split("-")[0])] if (project.get("theme") or project.get("slug")) else [],
        "hook": [_key(hook)] if hook else [],
        "first": [clip_key(s["src"]) for s in (project.get("shots") or [])[:1] if s.get("src")],
        # An explainer's visual style (BL-184): the one it was drawn or written with, so the next explainer's draw
        # (studio.explainer.pick_skin) prefers a skin people have not seen lately.
        "skin": [str(skin)] if project.get("kind") == "explainer" and (skin := project.get("skin") or (project.get("explainer") or {}).get("skin")) else [],
        # The picture idea that carries a film (studio.trick), so the next ideas put another one first.
        "trick": [str(t)] if (t := (project.get("explainer") or {}).get("trick")) else [],
        # Its mix of type, places and motion (studio.mix), so the next film is drawn away from it.
        "mix": [f"{k}={v}" for k, v in (project.get("mix") or {}).items() if isinstance(v, str)] if isinstance(project.get("mix"), dict) else [],
        # How its closing picture is shown (studio.explainer.with_ending), chosen the same way.
        "ending": [str(s["ending"]) for s in ((project.get("explainer") or {}).get("scenes") or [])[-1:] if isinstance(s, dict) and s.get("ending")] if project.get("kind") == "explainer" else [],
        # 7 Dec 2026: the seconds a reel shows (each SEG_S window of each clip, once rendered), its mood and story shape
        # (studio.arcs) and the treatments of its shots (reverse, slow, fast, punch), so a re-cut of the same clips
        # from other seconds, in another mood, counts as different and the same seconds again count as the same.
        "seg": sorted({f"{k}@{n}" for k, a, b in rendered_windows(str(project.get("slug") or ""))
                       for n in range(int(a // SEG_S), int(max(a, b - 1e-6) // SEG_S) + 1)}),
        "mood": [str(project["mood"])] if project.get("mood") else [],
        "arc": [str(project["arc"])] if project.get("arc") else [],
        "count": [shot_count_band(len(project["shots"]))] if project.get("shots") else [],
        "treat": sorted({str(s["treat"]) for s in project.get("shots") or [] if isinstance(s, dict) and s.get("treat")}),
    }
    # 7 Dec 2026 (studio.premise): what kind of reel it is. An older reel reads as the plain premise (no format, the
    # short loop, music, captions), which is what it was.
    from studio import premise

    p = premise.of(project)
    out.update({"format": [p["format"]], "cut": [p["cut"]], "sound": [p["sound"]], "text": [p["text"]], "premise": [premise.key(p)]})
    return out


def made_of(project: dict) -> datetime | None:
    """When it was made: a reel says made_at, an explainer and a picture film made.at."""
    made = project.get("made")
    return _parse(project.get("made_at") or (made.get("at") if isinstance(made, dict) else None))


class Ledger:
    """Exposure of everything the reels use, around `now`."""

    def __init__(self, projects: list[dict], bookings: list[dict], now: datetime | None = None, skip: str | None = None,
                 statuses: dict[str, str] | None = None, rejections: list[dict] | None = None):
        """statuses: each reel's review status by its project slug (the drafts table: "rendered", "approved",
        "rejected", ...), so an approved reel nobody booked yet counts toward the clip cap. rejections: the rejections
        table's rows ({slug, reason, at}), read by wrong_clip() and capped()."""
        self.now = now or datetime.now(timezone.utc).astimezone()
        self.skip = skip
        self.exp: dict[tuple[str, str], float] = {}
        self.when: dict[str, datetime] = {}
        self.weight: dict[str, float] = {}
        self.made: dict[str, datetime] = {}  # when it was made, booked or not
        self.captions: list[tuple[str, float, frozenset]] = []
        self.uses: dict[str, dict] = {}
        self.wins: dict[str, list[tuple[str, float, float]]] = {}  # the source seconds each rendered reel shows
        self.booked: set[str] = set()  # reels with a booking (the rest weigh as drafts)
        self.counted: dict[str, datetime] = {}  # reels that use their clips up (capped()): approved, booked or posted
        statuses = statuses or {}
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
                self.booked.add(slug)
            else:
                t = made_of(p) or self.now
                base = DRAFT_WEIGHT
            # The cap's clock: a booked reel's latest booking (a repost or a future post keeps it in view), an approved
            # reel nobody booked yet its made time. Drafts and rejected reels are not counted.
            if statuses.get(slug) != "rejected":
                if times:
                    self.counted[slug] = max(times)
                elif statuses.get(slug) == "approved" and slug not in unseen:
                    self.counted[slug] = t
            days = abs((t - self.now).total_seconds()) / 86400
            w = base * 2 ** (-days / HALF_LIFE_DAYS)
            self.when[slug], self.weight[slug], self.made[slug] = t, w, made_of(p) or self.now
            u = uses(p)
            self.uses[slug] = u
            self.wins[slug] = rendered_windows(slug)
            for kind, keys in u.items():
                for k in set(keys):
                    self.exp[(kind, k)] = self.exp.get((kind, k), 0.0) + w
            cap = ((p.get("posts") or {}).get("ja") or "")
            if cap:
                self.captions.append((slug, w, grams(cap)))
        self.captions.sort(key=lambda c: -c[1])  # the heaviest first: caption_overlap stops when no other can beat it
        # What rejections say about clips (30 Nov 2026): "wrong-clip" for the reel's theme, "repeats" for every theme.
        self.wrong_for: dict[str, set[str]] = {}
        self.repeats: set[str] = set()
        by_slug = {p.get("slug"): p for p in projects if p.get("slug")}
        for r in rejections or []:
            reason, at = r.get("reason"), _parse(r.get("at"))
            p = by_slug.get(str(r.get("slug") or "").removeprefix("story-"))
            if not p or not at or reason not in ("wrong-clip", "repeats"):
                continue
            age = (self.now - at).total_seconds() / 86400
            clips = set(uses(p)["clip"])
            if reason == "wrong-clip" and age <= WRONG_CLIP_DAYS:
                theme = str(p.get("theme") or str(p.get("slug") or "").split("-")[0])
                self.wrong_for.setdefault(theme, set()).update(clips)
            elif reason == "repeats" and age <= REPEATS_DAYS:
                self.repeats |= clips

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

    def cap_count(self, kind: str, key: str, days: float = CAP_LOOKBACK_DAYS) -> int:
        """How many reels people saw or will see (approved, booked or posted) use this item, counting each reel whose
        time (its latest booking, else when it was made) is at most `days` before now."""
        since = self.now.timestamp() - days * 86400
        return sum(1 for slug, t in self.counted.items() if t.timestamp() >= since and key in (self.uses.get(slug) or {}).get(kind, ()))

    def capped(self, kind: str, key: str, duration: float | None = None) -> bool:
        """Over the cap: in CLIP_CAP counted reels of the last CAP_LOOKBACK_DAYS, or a clip of a reel rejected for
        "repeats" in the last REPEATS_DAYS. With the clip's `duration` (a video), a clip over CLIP_CAP stays open while
        it still has SEG_FREE_MIN seconds those reels did not show, up to CLIP_CEILING reels."""
        if kind == "clip" and key in self.repeats:
            return True
        n = self.cap_count(kind, key)
        if n < CLIP_CAP:
            return False
        if kind != "clip" or not duration or n >= CLIP_CEILING:
            return True
        return self.free_seconds(key, float(duration)) < SEG_FREE_MIN

    def shown(self, key: str, counted: bool = True, days: float = CAP_LOOKBACK_DAYS, without: str | None = None) -> list[tuple[float, float]]:
        """The source seconds of clip `key` reels show: counted reels of the last `days` (what people saw or will see),
        or with counted=False every reel the ledger knows except `without` (what a new render should not repeat)."""
        if counted:
            since = self.now.timestamp() - days * 86400
            slugs = [s for s, t in self.counted.items() if t.timestamp() >= since]
        else:
            slugs = [s for s in self.wins if s != without]
        return [(a, b) for s in slugs for k, a, b in self.wins.get(s, ()) if k == key and b > a]

    def free_seconds(self, key: str, duration: float) -> float:
        """Seconds of the clip's usable span (usable_span) that no counted reel showed. A counted reel that uses the clip
        but has no record of its seconds (not rendered, or rendered before manifests kept them) takes UNKNOWN_SHOT."""
        lo, hi = usable_span(duration)
        since = self.now.timestamp() - CAP_LOOKBACK_DAYS * 86400
        unknown = sum(1 for s, t in self.counted.items() if t.timestamp() >= since and key in (self.uses.get(s) or {}).get("clip", ())
                      and not any(k == key for k, _, _ in self.wins.get(s, ())))
        return round(max(0.0, (hi - lo) - _union(self.shown(key), lo, hi) - UNKNOWN_SHOT * unknown), 2)

    def room(self, key: str, duration: float | None = None) -> int:
        """How many more counted reels this clip can be in before the picker leaves it out (capped()): CLIP_CAP for a
        photo or a clip of unknown length; for a video also one per SEC_PER_USE unseen seconds, up to CLIP_CEILING."""
        if self.capped("clip", key, duration):
            return 0
        n = self.cap_count("clip", key)
        if not duration:
            return max(0, CLIP_CAP - n)
        return max(0, min(CLIP_CEILING - n, max(CLIP_CAP - n, int(self.free_seconds(key, float(duration)) // SEC_PER_USE))))

    def wrong_clip(self, theme: str | None, key: str) -> bool:
        """A clip of a reel of this theme rejected for "wrong-clip" in the last WRONG_CLIP_DAYS: not picked for it again."""
        return bool(theme) and key in self.wrong_for.get(str(theme), ())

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

    def recent(self, n: int = 5, without: str | None = None) -> list[str]:
        """The n booked reels nearest to now (before or after): the ones a new reel will sit beside in the feed."""
        near = sorted((s for s in self.booked if s != without), key=lambda s: abs((self.when[s] - self.now).total_seconds()))
        return near[:n]

    def caption_overlap(self, text: str, without: str | None = None) -> float:
        """Weighted largest 3-gram overlap with the captions of reels seen around now (0 = new words, 1 = the same)."""
        g = grams(text)
        best = 0.0
        for slug, w, other in self.captions:
            top = min(1.0, w * 2)  # the most this caption and every later one can add
            if top <= best:
                break
            # Two sets share at most the smaller over the larger: a caption of another length is skipped uncompared.
            if slug == without or not other or min(len(g), len(other)) / max(len(g), len(other)) * top <= best:
                continue
            best = max(best, _jaccard_kept(g, other) * top)
        return best


_CACHE: dict = {}


def _stamp() -> tuple:
    from studio.config import PROJECTS

    try:
        with os.scandir(PROJECTS) as it:  # the listing holds each file's time already
            times = [e.stat().st_mtime for e in it if e.name.endswith(".json")]
    except OSError:
        times = []
    return len(times), max(times, default=0.0)


def _review_rows() -> tuple[dict[str, str], list[dict]]:
    """Each reel's review status by its project slug, and the rejections ({slug, reason, at}); empty without a catalog."""
    import sqlite3

    from studio.db import connect

    try:
        with connect() as con:
            statuses = {str(r[0]).removeprefix("story-"): r[1] for r in con.execute("SELECT slug, status FROM drafts")}
            rejected = [{"slug": r[0], "reason": r[1], "at": r[2]} for r in con.execute("SELECT slug, reason, at FROM rejections")]
    except sqlite3.OperationalError:  # a fresh data folder without these tables
        return {}, []
    return statuses, rejected


def ledger(skip: str | None = None, now: datetime | None = None, projects: list[dict] | None = None,
           bookings: list[dict] | None = None, statuses: dict[str, str] | None = None,
           rejections: list[dict] | None = None) -> Ledger:
    """The ledger of every reel and booking (cached until a project file changes, for 60 s at most)."""
    if projects is not None or bookings is not None or now is not None:
        return Ledger(projects or [], bookings or [], now, skip, statuses, rejections)
    from studio import posting
    from studio.projects import kept_projects

    stamp = _stamp()
    hit = _CACHE.get(skip)
    if hit and hit[0] == stamp and time.time() - hit[1] < 60:
        return hit[2]
    try:
        rows = posting.posts()
    except Exception:  # a fresh data folder without a posts table
        rows = []
    try:
        statuses, rejected = _review_rows()
    except Exception:  # noqa: BLE001 - no catalog yet: nothing is approved or rejected
        statuses, rejected = {}, []
    led = Ledger(kept_projects(), rows, None, skip, statuses, rejected)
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


def draw_share(scored: list[tuple[float, object]], i: int, tau: float, k: int = 8) -> float:
    """The chance gumbel_pick() had of drawing `i` from these scores (BL-235): its softmax share among the top k."""
    top = sorted(range(len(scored)), key=lambda j: -scored[j][0])[:k]
    if tau <= 0 or i not in top:
        return float(i == top[0])
    best = scored[top[0]][0]
    w = {j: math.exp((scored[j][0] - best) / tau) for j in top}
    return w[i] / sum(w.values())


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


# --- BL-186: diversity extras (docs/research/2026-11-29-reel-genres-and-variety.md §4e) ---------------------------------

# 4e.5 The sameness gate: how alike two reels are to someone who sees both, 0-1. A new reel is drawn again (a new seed)
# when it is above SAME_MAX against one of the SAME_WINDOW booked reels nearest now, or above SAME_MEAN on average.
# 7 Dec 2026: "seg" (the same source seconds, once rendered) joins, so a re-cut of the same clips from other seconds
# reads as less alike than one that shows the same seconds again; the total stays 1.
# 7 Dec 2026: "premise" (studio.premise: format, cut, sound, text) joins as the largest single part: two reels of the
# same kind read as the same reel whatever their colours (docs/research/2026-12-07-reel-variety-formats.md); look and
# layout, the skin, weigh less.
SAME_PARTS = {"theme": 0.12, "family": 0.11, "hook": 0.10, "music": 0.10, "first": 0.10, "clip": 0.12, "seg": 0.08, "look": 0.02, "style": 0.03,
              "mood": 0.04, "arc": 0.04, "count": 0.02, "premise": 0.12}
PREMISE_RUN = 3  # a reel whose premise equals that of each of the PREMISE_RUN - 1 reels nearest now is drawn again
# Reels made before 0.39.0 have no mood or story shape: these parts count only when both reels have one, and the rest is
# scaled up, so old reels read as alike to each other as before.
SAME_IF_BOTH = ("mood", "arc")
SAME_MAX, SAME_MEAN, SAME_WINDOW, SAME_TRIES = 0.45, 0.30, 5, 6


def sameness(a: dict, b: dict) -> float:
    """S(a, b) over two reels' uses(): equal genre, headline pattern, headline, track, opening clip, look and layout,
    plus the Jaccard overlap of their clips and of the seconds they show, and their mood and story shape (SAME_IF_BOTH).
    A part neither reel has counts as different."""
    s, total = 0.0, 1.0
    for kind, w in SAME_PARTS.items():
        x, y = set(a.get(kind) or ()), set(b.get(kind) or ())
        if kind in SAME_IF_BOTH and not (x and y):
            total -= w
            continue
        if kind == "seg" and not (x and y):  # one is not rendered yet (a new draft): the clips they share stand in
            x, y = set(a.get("clip") or ()), set(b.get("clip") or ())
        if kind in ("clip", "seg"):
            s += w * (len(x & y) / len(x | y) if x | y else 0.0)
        elif x and x == y:
            s += w
    return round(s / total, 3) if total > 0 else 0.0


def same_as_recent(project: dict, led: Ledger | None = None, n: int = SAME_WINDOW) -> dict:
    """The sameness of a reel against the n booked reels nearest now: {max, mean, with, too} (too: draw it again)."""
    led = led or ledger()
    me = uses(project)
    near = led.recent(n, without=project.get("slug"))
    vals = [(sameness(me, led.uses[s]), s) for s in near if s in led.uses]
    if not vals:
        return {"max": 0.0, "mean": 0.0, "with": None, "too": False, "against": 0}
    top = max(vals)
    mean = round(sum(v for v, _ in vals) / len(vals), 3)
    # Three of a kind in a row (studio.premise): the same premise as each of the two reels nearest now.
    nearest = [led.uses[s].get("premise") for s in near[: PREMISE_RUN - 1] if s in led.uses]
    run = len(nearest) == PREMISE_RUN - 1 and all(x == me.get("premise") for x in nearest)
    return {"max": top[0], "mean": mean, "with": top[1], "too": top[0] > SAME_MAX or mean > SAME_MEAN or run, "against": len(vals),
            **({"run": True} if run else {})}


# 4e.3 A DPP over a reel's shots: the gain of a clip is log of what is left of it once the clips already in front of
# people (this reel's picks and the clips of the reels booked around now) are taken out, under the kernel
# S_ij = (1 + cos(e_i, e_j)) / 2. A clip like one already there gains about -3; a different one about -0.5.
DPP_W = 0.01        # score units per unit of log gain (assemble's scores are CLIP matches, ~0.2)
DPP_UNKNOWN = math.log(0.5)  # a clip with no picture embedding: as if it were an ordinary different clip
DPP_JITTER = 1e-3


class DppWindow:
    """Greedy MAP of a DPP (Chen et al. 2018), one candidate at a time, against the clips selected so far."""

    def __init__(self, embs: list | None = None):
        import numpy as np

        self.np = np
        rows = [np.asarray(e, dtype=float) for e in embs or [] if e is not None]
        rows = [r / (np.linalg.norm(r) or 1.0) for r in rows]
        self.E = np.vstack(rows) if rows else None
        self.L = None
        if self.E is not None:
            k = (1.0 + self.E @ self.E.T) / 2.0 + DPP_JITTER * np.eye(len(rows))
            self.L = np.linalg.cholesky(k)

    def gain(self, emb) -> float:
        """log of the clip's residual under the kernel (0 with nothing selected; lower = more like what is there)."""
        if emb is None:
            return DPP_UNKNOWN if self.E is not None else 0.0
        np = self.np
        e = np.asarray(emb, dtype=float)
        e = e / (np.linalg.norm(e) or 1.0)
        if self.E is None:
            return 0.0
        k = (1.0 + self.E @ e) / 2.0
        v = np.linalg.solve(self.L, k)
        return float(math.log(max(1.0 + DPP_JITTER - float(v @ v), 1e-6)))


# 4e.4 The theme plan: which themes to make next, without replacement, by Gumbel-top-k over
# (log prior - THEME_BETA * exposure + log perf) / tau. A theme seen lately is less likely; none is ruled out.
THEME_BETA = 0.6


def plan_themes(themes: list[str], n: int, rng, led: Ledger | None = None, perf: dict | None = None,
                prior: dict | None = None, tau: float = 1.0) -> list[dict]:
    """n of `themes` for the next reels (fewer when there are fewer), each with its exposure and key, best first."""
    led = led or ledger()
    perf, prior = perf or {}, prior or {}
    keyed = []
    for t in dict.fromkeys(themes):
        e = led.exposure("theme", t)
        p = min(2.0, max(0.5, float(perf.get(t, 1.0))))
        u = min(max(rng.random(), 1e-12), 1 - 1e-12)
        key = (math.log(float(prior.get(t, 1.0))) - THEME_BETA * e + math.log(p)) / max(tau, 1e-6) - math.log(-math.log(u))
        keyed.append({"theme": t, "exposure": round(e, 3), "key": round(key, 4)})
    keyed.sort(key=lambda r: -r["key"])
    return keyed[:max(0, n)]


# MMR (Carbonell & Goldstein 1998) over finished reels: which k to keep or book from a batch, by freshness (relevance)
# against their sameness to the ones already chosen. lam 0.7 = mostly fresh, then different from each other.
def pick_diverse(projects: list[dict], k: int, lam: float = 0.7, led: Ledger | None = None) -> list[dict]:
    """k of `projects` in MMR order, each with its freshness, its sameness to those before it and the MMR value."""
    led = led or ledger()
    pool = []
    for p in projects:
        if not p.get("slug"):
            continue
        pool.append((p["slug"], freshness(p, led)["score"] / 100.0, led.uses.get(p["slug"]) or uses(p)))
    out: list[dict] = []
    chosen: list[dict] = []
    while pool and len(out) < k:
        best = None
        for i, (slug, rel, u) in enumerate(pool):
            sim = max((sameness(u, c) for c in chosen), default=0.0)
            v = lam * rel - (1 - lam) * sim
            if best is None or v > best[0]:
                best = (v, i, sim)
        v, i, sim = best
        slug, rel, u = pool.pop(i)
        chosen.append(u)
        out.append({"slug": slug, "fresh": round(rel * 100), "sameness": round(sim, 3), "mmr": round(v, 4)})
    return out
