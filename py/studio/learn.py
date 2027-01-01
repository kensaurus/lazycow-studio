"""
FILE: py/studio/learn.py
PURPOSE: Learn which reel choices work from the readings in studio.perf, say so in plain words with their
         uncertainty, and suggest what to try next (Thompson sampling with a fixed share of exploration).
OVERVIEW: 1. Features: each reel's theme, text layout, look, recipe, loop, length, clip count, music, effects,
             hook line, cut, plus the post's weekday and hour in the audience's time zone (zone()).
          2. One comparable number per post: the reading nearest 72 h old (at least 20 h), on the network's
             own scale (views; reach or impressions where a network has no views; else likes + comments +
             shares + saves), divided by that network's median. y = ln((value + 1) / (median + 1)).
          3. A Bayesian additive model on y: per-network intercepts, a shared effect for every feature level
             (prior sd 0.5 on the log scale, about x0.6 to x1.6) and a smaller per-network deviation (prior
             sd 0.3). Conjugate Normal, closed form in numpy: few posts pull the estimates only a little,
             networks share what they learn (partial pooling), and every effect has an uncertainty.
          4. Reports: "punch look: about 1.6x the median views on TikTok (5 posts; still uncertain)".
          5. suggest(): each suggestion either explores (30 % by default: the least-tried choice) or draws one
             sample of the effects from the posterior and takes the best choice under it (Thompson sampling).
             Until MIN_POSTS measured posts exist every suggestion explores.
          6. steer_draw(): what service.vary_look uses when steering is on (the `learned` flag on
             autopilot; when a run does not say, steer_on(): the Settings › AI switch or STUDIO_PERF_STEER).
             Below MIN_POSTS the old uniform random choice stands; an explore turn takes the least-measured look.
             Before the clips and words are picked, explore_turn() decides whether this reel tries something, and what:
             a look, a headline pattern or a length (1 Jan 2027; it was always a look). MIN_POSTS is counted on the
             network that steers (steered_net), not over all of them together.
             steer_draw also says why, in plain words, for the reel's made.steer. A look sent back in review
             PAUSE_AFTER times within PAUSE_DAYS days (paused_looks) is left out of learned picks.
DEPENDENCIES: numpy, studio.perf, studio.posting, studio.projects, studio.staging, studio.assemble (theme defaults)
USAGE: summary(network=None); suggest(network=None, n=3, explore=0.3, seed=None); steer_draw(...)
NOTES: Research and reasoning: docs/research/2026-11-09-reel-learning.md. The model is additive (no
       interactions) on purpose: with about one post a day per network there is not enough data for more.
       Suggestions only steer how drafts are made; a person still approves every reel and nothing posts.
       No reward mix per network (BL-075, 1 Jan 2027): with log sd 1.12 (see STEER_SURE), 130 posts split 65/65 can only
       tell 1.7x apart, and a third of them (43 on one network, 21 a side) only 2.6x; 1.3x takes posts_needed() = 287 a
       side. Look again when one network has about 120 posts a side: posts_needed() for 1.5x.
"""
from __future__ import annotations

import math
import os
import statistics
import time
from datetime import datetime

import numpy as np

MIN_POSTS = 15          # measured posts, on the network that steers, before the learned choice steers anything
# 30 Nov 2026: an outside review found lessons resting on 1-4 posts (a look chosen from 1 post, a best hour from 4).
# A finding is shown as a multiple, listed under what worked or did not, or used to steer only with at least this many
# posts on each side: posts with the choice, and posts without it. Below it, the count is said instead ("4 of 10").
FINDING_MIN_POSTS = 10
# 14 Dec 2026 review: 122 reels were made "learned" from looks and layouts at about 1.1-1.3x, while posts spread about
# x3 around their median (log sd 1.12): telling 1.3x from 1x takes about 280 posts a side. Steering on such a difference
# is a coin toss that reads as a lesson. A learned change is now made only when its choice is at least STEER_SURE likely
# to beat the feature's other choices (centre layout read 0.85 on YouTube, 0.67 pooled); below it the reel is drawn as usual and the sentence says what would settle it.
STEER_SURE = 0.9  # the same bar describe() calls "fairly sure it helps"; with about 30 choices compared at once, 0.8 is often luck
TELL_APART = 1.3        # the difference posts_needed() is worked out for ("tell 1.3x from 1x")


def posts_needed(sigma: float, mult: float = TELL_APART, alpha_z: float = 1.96, power_z: float = 0.8416) -> int:
    """Posts a side to tell `mult`x from 1x at 80 % power and 5 % two-sided, when posts spread with log sd `sigma`:
    n = 2 (z_a + z_b)^2 (sigma / ln mult)^2. With the ranch's sigma 1.12 and 1.3x: about 290."""
    d = math.log(max(mult, 1.0001))
    return max(1, math.ceil(2 * (alpha_z + power_z) ** 2 * (sigma / d) ** 2))


def p_better(model: "Model", feature: str, level: str, net: str | None) -> float:
    """The chance this choice beats its feature's other choices (the contrast is above 0)."""
    cm, cs = model.contrast(feature, level, net)
    return _phi(cm / cs) if cs > 0 else 0.5


MIN_AGE_H = 20.0        # a reading younger than this is not comparable yet
REF_AGE_H = 72.0        # the reading nearest this age is the one compared
# YouTube Shorts keep being tested in the feed for days: the 7-day reading ranks reels far better (29 Nov 2026 review:
# leave-one-out rank correlation 0.72 at 168 h against 0.16 for the pooled 72 h model).
REF_AGE_NET = {"youtube": 168.0}
THIN_MEDIAN = 5         # a network whose typical post gets fewer than this is left out of the fit: one 100-play outlier
                        # on a median of 0 made "under 12 s", "column" and "no music" look 1.4-1.7x (29 Nov review)
Y_CLIP = math.log(4)    # a post counts at most 4x (or 1/4) its network's median
HALF_LIFE_DAYS = 30.0   # older posts count less: the channel, the audience and the reels change
EXPLORE = 0.3           # share of suggestions that try a less-tested choice
TAU_GLOBAL = 0.5        # prior sd of a feature effect shared by every network (log scale)
TAU_NET = 0.3           # prior sd of one network's deviation from the shared effect
TAU_INTERCEPT = 1.0
NOISE_SD = 0.8          # prior guess of how much a post varies for no reason we can see (log scale)
NOISE_WEIGHT = 4        # how many posts' worth that guess counts for
MEDIAN_OF_LAST = 30     # a network's median is taken over its newest measured posts
SILENT_MIN = 3          # this many measured posts, all at nothing: the network is left out of the model

LENGTHS = ("under 12 s", "12-16 s", "16-22 s", "22-35 s", "35-60 s", "over 60 s")
CLIPS = ("1-6", "7-9", "10-12", "13+")
HOURS = ("00-05", "06-09", "10-13", "14-17", "18-20", "21-23")
WEEKDAYS = ("Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday")
FEATURES = ("theme", "style", "look", "recipe", "loop", "length", "clips", "music", "sfx", "hook", "cut", "weekday", "hour",
            # 7 Dec 2026 (studio.arcs): the reel's mood, story shape and shot treatments
            "mood", "arc", "treat")
STEER = ("look", "recipe", "style", "length", "hour")
# What suggestions may steer to: the short loop's lengths (the 40-60 s explainer is its own cut) and waking hours.
STEER_LENGTHS = LENGTHS[:4]
STEER_HOURS = HOURS[1:]
NET_NAMES = {"youtube": "YouTube", "tiktok": "TikTok", "x": "X", "facebook": "Facebook", "bluesky": "Bluesky", "instagram": "Instagram",
             "threads": "Threads", "linkedin": "LinkedIn", "pinterest": "Pinterest", "gbp": "Google Maps", "line-voom": "LINE short video",
             "line-oa": "LINE", "xiaohongshu": "Xiaohongshu", "kensaurus": "kensaur.us", "zenn": "Zenn", "note": "note"}
METRIC_WORDS = {"views": "views", "engaged_views": "engaged views", "reach": "reach", "engagements": "likes, comments, shares and saves"}


def note_lesson(kind: str, slug: str | None = None, **detail) -> None:
    """One line in <data>/lessons.jsonl each time the loop acts on a lesson (BL-112): a reel made with a learned, explore or
    Results choice ("reel"), a booking at a test hour ("test-hour", written by server/review.mjs), a headline retired
    ("retired"). Joined to the measured result later, it shows whether the Act stage works. Never raises."""
    import json

    try:
        from studio.config import DATA

        row = {"at": datetime.now().astimezone().isoformat(timespec="seconds"), "kind": kind, **({"slug": slug} if slug else {}), **detail}
        with (DATA / "lessons.jsonl").open("a", encoding="utf-8") as fh:
            fh.write(json.dumps(row, ensure_ascii=False) + "\n")
    except Exception:  # noqa: BLE001 - a log line never stops a reel
        pass


def steer_on() -> bool:
    """Whether new reels use what worked when a run does not say: .env STUDIO_PERF_STEER when it is set (1/0), else the
    setting a person switches in Settings › AI (studio.live learn.steer, on by default since 24 Nov). Below
    MIN_POSTS measured posts the choice stays random either way (steer_draw)."""
    env = os.environ.get("STUDIO_PERF_STEER", "").strip().lower()
    if env:
        return env in ("1", "true", "on", "yes")
    try:
        from studio.live import settings

        return bool(settings()["learn"]["steer"])
    except Exception:  # an unreadable settings file never stops a reel
        return False


PAUSE_AFTER = 2   # a look sent back in review this many times ...
PAUSE_DAYS = 30   # ... within this many days is left out of learned picks (explore turns may still try it)


def paused_looks(now=None) -> set[str]:
    """Looks that people keep sending back (review_actions.reasons: the look of each rejected reel, Track D's
    rejections table): PAUSE_AFTER or more rejections in the last PAUSE_DAYS days. A learned pick skips them, so the
    studio stops repeating a look you refuse even if its numbers were good; an explore turn may still try one, and a
    look comes back by itself once its rejections are older than PAUSE_DAYS."""
    try:
        from studio.review_actions import reasons

        looks = reasons(PAUSE_DAYS, now).get("looks") or {}
    except Exception:  # no table yet, an unreadable catalog: nothing is paused
        return set()
    return {lk for lk, n in looks.items() if lk and n >= PAUSE_AFTER}


def explore_share() -> float:
    """The share of steered reels that try something new on purpose (studio.live learn.explore, a percent; 0.3 default)."""
    try:
        from studio.live import settings

        return max(0.0, min(0.6, float(settings()["learn"]["explore"]) / 100.0))
    except Exception:
        return EXPLORE


def _usable_net(data: dict, network: str | None) -> bool:
    """A network the model learns from: it shows its posts to somebody (not silent) and to enough people (not thin)."""
    info = data["networks"].get(network) if network else None
    return bool(info) and not info.get("silent") and not info.get("thin")


def measured_on(data: dict, network: str | None) -> int:
    return sum(network is None or u["network"] == network for u in data["units"])


def steered_net(data: dict, network: str | None = None) -> str | None:
    """The network whose own posts steer: `network` where there is something to learn from, else the one with the most
    measured posts (a project without YouTube still learns). None: no network was named, or nothing is measured.
    1 Jan 2027 (BL-190): MIN_POSTS was counted over all networks (29 Nov 2026 review: 77 posts in all, 16-18 on YouTube)."""
    if network is None or _usable_net(data, network):
        return network
    nets = sorted({u["network"] for u in data["units"]}, key=lambda n: (-measured_on(data, n), n))
    return nets[0] if nets else None


def steering(data: dict | None = None, network: str = "youtube") -> dict:
    """{network, name, measured, needed}: whose numbers steer new reels, and how many posts it has of how many."""
    data = data or comparable()
    net = steered_net(data, network)
    return {"network": net, "name": NET_NAMES.get(net, net) if net else None, "measured": measured_on(data, net) if net else 0, "needed": MIN_POSTS}


def levels(feature: str) -> tuple[str, ...]:
    """Every choice the maker can steer to, including ones never posted yet."""
    from studio.service import TEXT_STYLES
    from studio.staging import LOOKS, RECIPES

    return {"look": (*LOOKS, "plain"), "recipe": (*RECIPES, "none"), "style": TEXT_STYLES, "length": STEER_LENGTHS, "hour": STEER_HOURS}[feature]


# ---------- features ----------

def _recency(at, now: datetime | None = None) -> float:
    from studio.perf import JST, _when

    t = _when(at) if at else None
    if t is None:
        return 1.0
    now = now or datetime.now(t.tzinfo or JST)
    days = max(0.0, (now - t).total_seconds() / 86400)
    return 2 ** (-days / HALF_LIFE_DAYS)


def _hook_family(hook: str) -> str:
    if not hook.strip():
        return "none"
    from studio.novelty import family

    return family(hook)


def _treat_level(shots: list) -> str:
    """none, the one treatment the reel used (reverse, slow, fast, punch), or "two" for two kinds."""
    kinds = sorted({str(s["treat"]) for s in shots if isinstance(s, dict) and s.get("treat")})
    return "none" if not kinds else kinds[0] if len(kinds) == 1 else "two"


def pick_level(feature: str, choices, rng, network: str | None = None, data: dict | None = None) -> str | None:
    """The choice of `feature` one posterior draw favours (Thompson sampling), among choices with a finding
    (FINDING_MIN_POSTS posts with it and without it); None below MIN_POSTS measured posts, on an explore turn, or with
    no finding yet. studio.arcs adds a bonus to it, so novelty still decides between near choices."""
    try:
        data = data or comparable()
        net = steered_net(data, network)
        if measured_on(data, net) < MIN_POSTS:
            return None
        nrng = np.random.default_rng(rng.getrandbits(32))
        if nrng.random() < explore_share():
            return None
        model = fit(data["units"])
        found = [c for c in choices if model.count(feature, c, net) > 0 and model.enough(feature, c, net)
                 and p_better(model, feature, c, net) >= STEER_SURE]
        if not found:
            return None
        beta = model.sample(nrng)
        return max(found, key=lambda c: model.sampled_effect(beta, feature, c, net, nrng))
    except Exception:  # noqa: BLE001 - learning never stops a reel being made
        return None


def length_bucket(sec: float) -> str:
    if not sec or sec <= 0:
        return "unknown"  # no shots on record (an explainer, a house reel): not "under 12 s"
    for edge, name in ((12, LENGTHS[0]), (16, LENGTHS[1]), (22, LENGTHS[2]), (35, LENGTHS[3]), (60, LENGTHS[4])):
        if sec < edge:
            return name
    return LENGTHS[5]


def clips_bucket(n: int) -> str:
    return CLIPS[0] if n <= 6 else CLIPS[1] if n <= 9 else CLIPS[2] if n <= 12 else CLIPS[3]


def zone():
    """The clock posts are read in: the audience's zone (STUDIO_TZ, Settings), else this computer's own."""
    from studio.posting import audience_tz

    return audience_tz() or datetime.now().astimezone().tzinfo


def zone_name() -> str:
    return os.environ.get("STUDIO_TZ", "").strip() or "this computer's time"


def hour_bucket(h: int) -> str:
    return HOURS[0] if h < 6 else HOURS[1] if h < 10 else HOURS[2] if h < 14 else HOURS[3] if h < 18 else HOURS[4] if h < 21 else HOURS[5]


def reel_features(project: dict, post: dict | None) -> dict:
    """The choices one reel was made with (and, with a post, when it went out on the audience's clock)."""
    from studio.assemble import THEMES
    from studio.perf import _when
    from studio.staging import staging

    project = project or {}
    slug = str(project.get("slug") or (post or {}).get("slug") or "")
    theme = project.get("theme") or slug.split("-")[0] or "unknown"
    try:
        st = staging({**project, "theme": theme})
    except Exception:  # a kicker that fails the copy guard must not stop learning
        st = {"look": project.get("look"), "recipe": project.get("recipe"), "loop": bool(project.get("loop"))}
    shots = project.get("shots") or []
    sec = sum(float(s.get("sec") or 0) for s in shots if isinstance(s, dict))
    music = project.get("music")
    ai_music = any(isinstance(n, dict) and n.get("tool") == "music" for n in project.get("ai") or [])
    hook = next((b.get("ja") for b in project.get("beats") or [] if isinstance(b, dict) and b.get("kind") == "hook"), "") or ""
    out = {
        "theme": theme,
        "style": project.get("style") or (THEMES.get(theme) or {}).get("style") or "column",
        "look": st.get("look") or "plain",
        "recipe": st.get("recipe") or "none",
        "loop": "loop" if st.get("loop") else "no loop",
        "length": length_bucket(sec),
        "clips": clips_bucket(len(shots)) if shots else "unknown",
        "music": "AI bed" if ai_music else "none" if music in (None, False, "off", "none") else "auto" if music == "auto" else "picked",
        "sfx": "effects" if project.get("sfx") else "no effects",
        # The headline's pattern (〜からこそ, question, number, ...: studio.novelty.family), not its exact words: an
        # exact headline is posted once or twice, so its "effect" was noise, and from it からこそ looked like a winner.
        "hook": _hook_family(hook),
        # a reel made before 7 Dec 2026 has no mood or arc on record: "unknown" (summary() leaves it out of the findings)
        "mood": str(project.get("mood") or "unknown"),
        "arc": str(project.get("arc") or "unknown"),
        "treat": _treat_level(shots),
        "cut": "long" if project.get("variant") == "b-explainer" or slug.endswith("-long")
        else "walk" if project.get("variant") == "site-walk" else "take" if project.get("variant") == "one-take" else "short",
        "seconds": round(sec, 1),
    }
    t = _when((post or {}).get("at"))
    if t:
        j = t.astimezone(zone())
        out.update(weekday=WEEKDAYS[j.weekday()], hour=hour_bucket(j.hour))
    else:
        out.update(weekday="unknown", hour="unknown")
    return out


# ---------- one comparable number per post ----------

COVERED = 0.6  # Analytics has to know this share of a video's public views before its engaged views are compared


def half_read(r: dict) -> bool:
    """YouTube Analytics had not counted most of the views yet: it comes 1 to 3 days late, and until 30 Dec 2026 it was asked
    from a day too late for a Short that went out before 17:00 in Japan (perf._analytics). Engaged views in such a reading
    say how late the numbers are, not how the video did."""
    known, views = (r.get("extra") or {}).get("analytics_views"), r.get("views")
    return known is not None and (views or 0) >= 20 and known < COVERED * views


def _value(r: dict, metric: str) -> float | None:
    if metric == "engaged_views" and half_read(r):
        return None
    if metric == "engagements":
        parts = [r.get(k) for k in ("likes", "comments", "shares", "saves")]
        return float(sum(p for p in parts if p is not None)) if any(p is not None for p in parts) else None
    v = (r.get("extra") or {}).get(metric) if metric == "engaged_views" else r.get(metric)
    return float(v) if v is not None else None


def comparable(now: datetime | None = None, posts: list[dict] | None = None, rows: list[dict] | None = None) -> dict:
    """{units, byPost, networks, tooNew}: one unit per live post with a reading at least MIN_AGE_H old."""
    from studio import perf
    from studio.networks import photo_of
    from studio.projects import look

    posts = perf.live_posts(now) if posts is None else posts
    posts = [p for p in posts if not photo_of(p["network"])]  # photo posts are not reels (studio.stills.look_results)
    rows = perf.readings() if rows is None else rows
    by_post: dict[int, list[dict]] = {}
    for r in rows:
        by_post.setdefault(r["post_id"], []).append(r)
    picked, too_new = [], 0
    for p in posts:
        ok = [r for r in by_post.get(p["id"], []) if (r.get("age_h") or 0) >= MIN_AGE_H]
        if not ok:
            too_new += bool(by_post.get(p["id"]))
            continue
        ok = [r for r in ok if not half_read(r)] or ok
        ref = REF_AGE_NET.get(p["network"], REF_AGE_H)
        best = min(ok, key=lambda r: (abs(math.log(max(r["age_h"], 0.1) / ref)), r["fetched_at"]))
        picked.append((p, best))
    networks: dict[str, dict] = {}
    for net in sorted({p["network"] for p, _ in picked}):
        mine = [r for p, r in picked if p["network"] == net]
        # YouTube's engaged views (Analytics) when most posts have them: plain views changed meaning twice since 2025.
        metric = next((m for m in ("engaged_views", "views", "reach") if sum(_value(r, m) is not None for r in mine) * 2 >= len(mine)), "engagements")
        networks[net] = {"metric": metric}
    projects: dict[str, dict] = {}
    units = []
    for p, r in picked:
        net = p["network"]
        v = _value(r, networks[net]["metric"])
        if v is None:
            continue
        if p["slug"] not in projects:
            projects[p["slug"]] = look(p["slug"]) or {"slug": p["slug"]}
        units.append({"post_id": p["id"], "slug": p["slug"], "network": net, "metric": networks[net]["metric"], "value": v,
                      "age_h": r["age_h"], "source": r["source"], "at": p.get("out_at") or p.get("at"),
                      "features": reel_features(projects[p["slug"]], p)})
    for net, info in networks.items():
        mine = sorted((u for u in units if u["network"] == net), key=lambda u: str(u["at"]))[-MEDIAN_OF_LAST:]
        info["median"] = statistics.median([u["value"] for u in mine]) if mine else None
        info["posts"] = sum(u["network"] == net for u in units)
        # Silent: every measured post there got nothing. The network showed them to nobody, so their numbers say
        # nothing about which choices work; kept in, each scores exactly the median and pulls every effect towards 1x
        # (16 Nov: 17 of 26 "measured" posts were TikTok, Facebook and Bluesky zeros). Left out of the model.
        info["silent"] = info["posts"] >= SILENT_MIN and not any(u["value"] for u in units if u["network"] == net)
        # Thin: so few views per post that one stray post decides every effect. Kept on Results, left out of the fit.
        info["thin"] = not info["silent"] and info["posts"] >= SILENT_MIN and (info["median"] or 0) < THIN_MEDIAN
    # Out of the fit: silent and thin networks. "silent" alone still means "showed nobody" (Results and Needs you say so).
    units = [u for u in units if not networks[u["network"]]["silent"] and not networks[u["network"]].get("thin")]
    for u in units:
        med = networks[u["network"]]["median"] or 0.0
        u["median"] = med
        u["ratio"] = round((u["value"] + 1) / (med + 1), 3)
        u["y"] = max(-Y_CLIP, min(Y_CLIP, math.log(u["ratio"])))
        u["sentence"] = (f"{u['ratio']:.1f}x the median {METRIC_WORDS[u['metric']]} on {NET_NAMES.get(u['network'], u['network'])} "
                         f"({networks[u['network']]['posts']} measured posts there)")
    return {"units": units, "byPost": {u["post_id"]: u for u in units}, "networks": networks, "tooNew": too_new}


def same_choice(comp: dict, slug: str, features: dict) -> list[dict]:
    """A reel's result beside its recipe: for each choice it was made with, how the other reels with that same choice did
    (their median ratio to a typical post on their network; None with none measured). Reels are counted once, at their
    median, so one reel on five networks is not five votes. It says what happened, not why: one reel mixes every choice."""
    out = []
    for f in ("look", "style", "recipe", "length", "cut", "mood"):
        level = str(features.get(f) or "unknown")
        if level == "unknown":
            continue
        by: dict[str, list[float]] = {}
        for u in comp["units"]:
            if u["slug"] != slug and u["features"].get(f) == level:
                by.setdefault(u["slug"], []).append(u["ratio"])
        each = [statistics.median(v) for v in by.values()]
        out.append({"feature": f, "level": level, "label": label(f, level), "reels": len(each), "ratio": round(statistics.median(each), 2) if each else None})
    return out


# ---------- the model ----------

class Model:
    """Posterior of the additive model: mean and covariance over columns
    ("i", None, None, net) intercepts, ("g", feature, level, None) shared effects, ("n", feature, level, net) deviations."""

    def __init__(self, units: list[dict]):
        self.units = units
        self.nets = sorted({u["network"] for u in units})
        cols: list[tuple] = [("i", None, None, n) for n in self.nets]
        prior = [TAU_INTERCEPT] * len(self.nets)
        for f in FEATURES:
            for lv in sorted({u["features"].get(f, "unknown") for u in units}):
                cols.append(("g", f, lv, None))
                prior.append(TAU_GLOBAL)
                for n in self.nets:
                    if any(u["network"] == n and u["features"].get(f, "unknown") == lv for u in units):
                        cols.append(("n", f, lv, n))
                        prior.append(TAU_NET)
        self.cols = cols
        self.index = {c: i for i, c in enumerate(cols)}
        X = np.zeros((len(units), len(cols)))
        y = np.array([u["y"] for u in units], dtype=float)
        for r, u in enumerate(units):
            X[r, self.index[("i", None, None, u["network"])]] = 1.0
            for f in FEATURES:
                lv = u["features"].get(f, "unknown")
                X[r, self.index[("g", f, lv, None)]] = 1.0
                X[r, self.index[("n", f, lv, u["network"])]] = 1.0
        # Noise: the prior guess, updated by how much posts spread around their network's mean.
        resid = sum((u["y"] - np.mean([v["y"] for v in units if v["network"] == u["network"]])) ** 2 for u in units)
        self.sigma2 = (NOISE_WEIGHT * NOISE_SD ** 2 + resid) / (NOISE_WEIGHT + len(units))
        # Forgetting: each post weighs 2^(-age / HALF_LIFE_DAYS) (weighted least squares), so what worked in early
        # November fades as newer posts come in. A post without a time weighs 1.
        w = np.array([_recency(u.get("at")) for u in units], dtype=float)
        precision = (X.T * w) @ X / self.sigma2 + np.diag(1.0 / np.square(prior))
        self.cov = np.linalg.inv(precision)
        self.cov = (self.cov + self.cov.T) / 2
        self.mean = self.cov @ ((X.T * w) @ y) / self.sigma2
        self._chol = None
        self._w: dict = {}
        # The typical post's log ratio to its median, over all posts and per network.
        self.ybar = {None: float(np.mean(y)), **{n: float(np.mean([u["y"] for u in units if u["network"] == n])) for n in self.nets}}

    def _raw(self, feature: str, level: str, net: str | None) -> np.ndarray | None:
        g = self.index.get(("g", feature, level, None))
        if g is None:
            return None
        w = np.zeros(len(self.cols))
        w[g] = 1.0
        n = self.index.get(("n", feature, level, net)) if net else None
        if n is not None:
            w[n] = 1.0
        return w

    def _weights(self, feature: str, level: str, net: str | None) -> np.ndarray | None:
        """A level compared with the post-weighted average of its feature's levels (a contrast). Every post has one
        level of every feature, so a level's own coefficient is not identified; the contrast is, and it is what
        the data can tell: posts with this choice against the typical post."""
        key = (feature, level, net)
        if key not in self._w:
            w = self._raw(feature, level, net)
            if w is not None:
                seen = [(lv, self.count(feature, lv, net)) for lv in sorted({u["features"].get(feature) for u in self.units})]
                seen = [(lv, c) for lv, c in seen if c] or [(lv, self.count(feature, lv)) for lv, _ in seen]
                total = sum(c for _, c in seen) or 1
                for lv, c in seen:
                    w = w - (c / total) * self._raw(feature, lv, net)
            self._w[key] = w
        return self._w[key]

    def prior_sd(self, net: str | None) -> float:
        return math.sqrt(TAU_GLOBAL ** 2 + (TAU_NET ** 2 if net else 0.0))

    def contrast(self, feature: str, level: str, net: str | None = None) -> tuple[float, float]:
        """(mean, sd) on the log scale of this level against the typical post (the feature's other choices)."""
        w = self._weights(feature, level, net)
        if w is None:
            return 0.0, self.prior_sd(net)
        return float(w @ self.mean), float(math.sqrt(max(w @ self.cov @ w, 1e-12)))

    def effect(self, feature: str, level: str, net: str | None = None) -> tuple[float, float]:
        """(mean, sd) on the log scale of posts with this level against their network's median; a level never
        posted is the prior. The typical post's own spread around the median adds sigma^2 / posts."""
        base = self.ybar.get(net, self.ybar[None])
        m, s = self.contrast(feature, level, net)
        n = len(self.units) if net is None else sum(u["network"] == net for u in self.units)
        return base + m, math.sqrt(s * s + self.sigma2 / max(n, 1))

    def choices(self, feature: str, net: str | None = None) -> int:
        return len({u["features"].get(feature) for u in self.units if net is None or u["network"] == net})

    def count(self, feature: str, level: str, net: str | None = None) -> int:
        return sum(1 for u in self.units if u["features"].get(feature) == level and (net is None or u["network"] == net))

    def total(self, net: str | None = None) -> int:
        return sum(1 for u in self.units if net is None or u["network"] == net)

    def enough(self, feature: str, level: str, net: str | None = None) -> bool:
        """FINDING_MIN_POSTS measured posts with this choice and as many without it: a finding steering may act on."""
        n = self.count(feature, level, net)
        return enough(n, self.total(net) - n)

    def sample(self, rng: np.random.Generator) -> np.ndarray:
        if self._chol is None:
            self._chol = np.linalg.cholesky(self.cov + np.eye(len(self.cols)) * 1e-9)
        return self.mean + self._chol @ rng.standard_normal(len(self.cols))

    def sampled_effect(self, beta: np.ndarray, feature: str, level: str, net: str | None, rng: np.random.Generator) -> float:
        base = self.ybar.get(net, self.ybar[None])
        w = self._weights(feature, level, net)
        if w is None:  # never posted: a draw from the prior, so an untried choice can win a turn
            return float(rng.normal(base, self.prior_sd(net)))
        return base + float(w @ beta)


_FIT: tuple[float, tuple, Model] | None = None
FIT_KEEP_S = 600  # a post's weight halves in weeks (_recency), so ten minutes change nothing


def fit(units: list[dict]) -> Model | None:
    """The model over these posts. The last one is kept while the posts, their numbers and their choices are the same:
    working it out takes half a second, and one answer asks for it twice (28 Dec 2026). Read it, never change it."""
    global _FIT
    if not units:
        return None
    of = tuple((u["network"], u["y"], str(u.get("at")), *(u["features"].get(f, "unknown") for f in FEATURES)) for u in units)
    now, had = time.monotonic(), _FIT
    if had and now - had[0] < FIT_KEEP_S and had[1] == of:
        return had[2]
    model = Model(units)
    _FIT = (now, of, model)
    return model


# ---------- plain words ----------

def _phi(x: float) -> float:
    return 0.5 * (1.0 + math.erf(x / math.sqrt(2.0)))


def label(feature: str, level: str) -> str:
    return {
        "look": "plain picture (no look)" if level == "plain" else f"{level} look",
        "recipe": "no recipe" if level == "none" else f"{level} recipe",
        "style": f"{level} text layout",
        "length": f"{level} long",
        "clips": f"{level} clips",
        "hour": f"posting at {level} ({zone_name()})",
        "weekday": f"posting on {level}",
        "theme": f"{level} theme",
        "loop": "a looping ending" if level == "loop" else "no loop",
        "music": f"music: {level}",
        "sfx": "sound effects" if level == "effects" else "no sound effects",
        "hook": f"hook \"{level}\"",
        "cut": f"{level} cut",
        "mood": f"{level} mood",
        "arc": {"build": "shots getting shorter", "settle": "quick cuts, then longer shots", "pulse": "short and long shots in turn",
                "even": "an even pace"}.get(level, f"{level} story shape"),
        "treat": "no shot treatments" if level == "none" else "two kinds of shot treatment" if level == "two" else f"a {level} shot",
    }.get(feature, f"{feature} {level}")


def enough(posts: int, others: int | None = None) -> bool:
    """FINDING_MIN_POSTS posts with the choice, and (when given) as many without it."""
    return posts >= FINDING_MIN_POSTS and (others is None or others >= FINDING_MIN_POSTS)


def verdict(p_better: float, posts: int, others: int | None = None) -> str:
    if posts < FINDING_MIN_POSTS:
        return f"not enough posts yet ({posts} of {FINDING_MIN_POSTS})"
    if others is not None and others < FINDING_MIN_POSTS:
        return f"not enough posts without it yet ({others} of {FINDING_MIN_POSTS})"
    if p_better >= 0.9:
        return "fairly sure it helps"
    if p_better >= 0.75:
        return "probably helps; still uncertain"
    if p_better <= 0.1:
        return "fairly sure it holds back"
    if p_better <= 0.25:
        return "probably holds back; still uncertain"
    return "still uncertain"


def describe(model: Model, feature: str, level: str, net: str | None, metric: str) -> dict:
    """mult and its 80 % range: posts with this choice against the network median. pBetter and the verdict:
    the chance this choice beats the feature's other choices (not the median), so a choice every post shared
    never reads as a finding.
    enough: FINDING_MIN_POSTS posts with this choice and as many without it (30 Nov 2026); below it the sentence gives
    the count, not a multiple, and the page shows "Not enough posts yet (n of need)"."""
    m, s = model.effect(feature, level, net)
    cm, cs = model.contrast(feature, level, net)
    n = model.count(feature, level, net)
    others = model.total(net) - n
    shared = n > 0 and model.choices(feature, net) < 2
    p = 0.5 if shared else (_phi(cm / cs) if cs > 0 else 0.5)
    mult, low, high = math.exp(m), math.exp(m - 1.2816 * s), math.exp(m + 1.2816 * s)
    where = f" on {NET_NAMES.get(net, net)}" if net else " (all networks)"
    words = "every measured post had it: nothing to compare yet" if shared else verdict(p, n, others)
    ok = not shared and enough(n, others)
    sentence = (f"{label(feature, level)}: about {mult:.1f}x the median {METRIC_WORDS.get(metric, metric)}{where} "
                f"({n} post{'s' if n != 1 else ''}; {words})") if ok else f"{label(feature, level)}{where}: {words}"
    return {"feature": feature, "level": level, "label": label(feature, level), "mult": round(mult, 2), "low": round(low, 2),
            "high": round(high, 2), "posts": n, "others": others, "enough": ok, "need": FINDING_MIN_POSTS,
            "pBetter": round(p, 3), "verdict": words, "sentence": sentence}


def _metric_for(data: dict, net: str | None) -> str:
    if net:
        return (data["networks"].get(net) or {}).get("metric", "views")
    metrics = {i["metric"] for i in data["networks"].values()}
    return metrics.pop() if len(metrics) == 1 else "result"


METRIC_WORDS["result"] = "result for its network"


def summary(network: str | None = None, data: dict | None = None) -> dict:
    """What worked and what did not, by feature, in plain sentences with their uncertainty. One network's summary is
    fitted on that network's posts alone; the summary over all networks also carries each network that shows its posts
    (median above 0) fitted on its own, under byNetwork."""
    data = data or comparable()
    units = data["units"]
    if network:
        # BL-059 (PDCA 21 Nov): YouTube is 92 % of views, yet its effects were fitted together with networks whose typical
        # post got nothing (median 0), where 5 views is "6x the median"; a network is now read from its own posts.
        units = [u for u in units if u["network"] == network]
    measured = len(units)
    ready = measured >= MIN_POSTS
    base = {"ready": ready, "measured": measured, "needed": MIN_POSTS, "tooNew": data["tooNew"], "network": network,
            "networks": {n: {"name": NET_NAMES.get(n, n), **i} for n, i in data["networks"].items()},
            "method": (f"Each post's reading nearest {int(REF_AGE_H)} h old is compared with its network's median "
                       "(YouTube's engaged views when Analytics is allowed, else views, else reach, else likes + comments + "
                       "shares + saves). A Bayesian model shares what one network "
                       "learns with the others and keeps every estimate's uncertainty; ranges are 80 % intervals.")}
    silent = [n for n, i in data["networks"].items() if i.get("silent")]
    if silent:
        names = ", ".join(NET_NAMES.get(n, n) for n in silent)
        base["silent"] = silent
        base["method"] += (f" Left out: {names}, where every measured post got nothing. Those networks showed the posts to "
                           "nobody, so they cannot say which choices work.")
    thin = [n for n, i in data["networks"].items() if i.get("thin")]
    if thin:
        base["thin"] = thin
        base["method"] += (f" Also left out: {', '.join(NET_NAMES.get(n, n) for n in thin)}, where a typical post gets fewer "
                           f"than {THIN_MEDIAN} views, so one stray post would decide every effect.")
    if network and network in silent:
        return {**base, "headline": f"Every measured post on {NET_NAMES.get(network, network)} got nothing: it is not showing "
                                    "them to anyone yet, so there is nothing to learn from there.",
                "worked": [], "didnt": [], "hints": [], "features": {}, "sentences": []}
    if network and network not in data["networks"]:
        return {**base, "headline": f"No measured posts on {NET_NAMES.get(network, network)} yet.", "worked": [], "didnt": [], "hints": [], "features": {}, "sentences": []}
    if not units:
        return {**base, "headline": "No measured posts yet. Numbers arrive from the hourly check (YouTube, Facebook, Bluesky) "
                                    "or by hand / CSV for the other networks, from a day after posting.",
                "worked": [], "didnt": [], "hints": [], "features": {}, "sentences": []}
    model = fit(units)
    metric = _metric_for(data, network)
    feats = {}
    for f in FEATURES:
        lvls = sorted({u["features"].get(f, "unknown") for u in units if network is None or u["network"] == network})
        rows = [describe(model, f, lv, network, metric) for lv in lvls if lv != "unknown"]
        feats[f] = sorted(rows, key=lambda r: -r["mult"])
    flat = [r for rows in feats.values() for r in rows if r["enough"]]  # 30 Nov 2026: 10 posts a side, was 2 posts
    # 15 Dec 2026: "Helped: Saturday 1.4x" at 12 posts and 80 % read as a lesson. A choice is listed as working (or not)
    # only at the bar steering acts on (STEER_SURE); what merely leans is a hint, shown apart and never called a finding.
    worked = sorted((r for r in flat if r["pBetter"] >= STEER_SURE), key=lambda r: -r["pBetter"])[:6]
    didnt = sorted((r for r in flat if r["pBetter"] <= 1 - STEER_SURE), key=lambda r: r["pBetter"])[:6]
    hints = sorted((r for r in flat if 1 - STEER_SURE < r["pBetter"] < STEER_SURE and abs(r["pBetter"] - 0.5) >= 0.25),
                   key=lambda r: -abs(r["pBetter"] - 0.5))[:6]
    head = (f"{measured} measured post{'s' if measured != 1 else ''}." if ready else
            f"Not enough data yet: {measured} of {MIN_POSTS} measured posts. Read these as early hints, not findings.")
    if silent:
        head += f" Not counted: {', '.join(NET_NAMES.get(n, n) for n in silent)} (nobody was shown those posts)."
    if not worked and not didnt:
        head += " Nothing is clearly better yet: every choice is still within the noise."
    sigma = math.sqrt(model.sigma2)
    need = posts_needed(sigma)
    sentences = [head] + [r["sentence"] for r in worked] + [r["sentence"] for r in didnt]
    out = {**base, "headline": head, "worked": worked, "didnt": didnt, "hints": hints, "features": feats, "sentences": sentences,
           # How much posts vary for no visible reason, and what that costs: what a finding of TELL_APART needs.
           "noise": {"sigma": round(sigma, 2), "spread": round(math.exp(sigma), 1), "mult": TELL_APART, "postsNeeded": need,
                     "steerSure": STEER_SURE,
                     "sentence": (f"Posts vary about {math.exp(sigma):.1f}x around their typical result for reasons the studio cannot see, "
                                  f"so telling a {TELL_APART}x difference apart takes about {need} posts a side. Small choices "
                                  "(a look, a layout) rarely get there; bigger changes (the kind of video, the footage) do.")}}
    if network is None:
        out["steer"] = steering(data)
        zero = [n for n, i in data["networks"].items() if not i.get("silent") and i.get("median") == 0]
        if zero:
            out["zeroMedian"] = zero
            out["method"] += (f" The typical post on {', '.join(NET_NAMES.get(n, n) for n in zero)} got nothing (median 0), so a "
                              "few views there read as a big multiple: each network that shows its posts is also fitted on its "
                              "own (byNetwork).")
        out["byNetwork"] = {n: {k: v for k, v in summary(n, data).items() if k in ("ready", "measured", "headline", "worked", "didnt", "hints", "sentences")}
                            for n, i in data["networks"].items() if not i.get("silent") and (i.get("median") or 0) > 0}
    return out


# ---------- what to try next ----------

def _tried(model: Model, feature: str, net: str | None, allowed=None) -> list[str]:
    """The choices with at least one measured post. Following the results means choosing among these: an untried
    choice has a wide prior, so with many of them one would win most draws. Explore turns are what try them."""
    opts = list(allowed) if allowed is not None else list(levels(feature))
    return [lv for lv in opts if model.count(feature, lv, net) > 0] or opts


def _least_tried(model: Model | None, feature: str, net: str | None, rng: np.random.Generator) -> tuple[str, int]:
    opts = levels(feature)
    counts = [model.count(feature, lv, net) if model else 0 for lv in opts]
    low = min(counts)
    choices = [lv for lv, c in zip(opts, counts) if c == low]
    return choices[int(rng.integers(len(choices)))], low


def best_shares(model: Model | None, net: str | None, rng: np.random.Generator, draws: int = 400) -> dict:
    """For each steerable feature: how often each choice is the best under the posterior (the Thompson odds)."""
    out = {}
    if model is None:
        return {f: {lv: round(1 / len(levels(f)), 3) for lv in levels(f)} for f in STEER}
    wins = {f: dict.fromkeys(levels(f), 0) for f in STEER}
    for _ in range(draws):
        beta = model.sample(rng)
        for f in STEER:
            vals = {lv: model.sampled_effect(beta, f, lv, net, rng) for lv in _tried(model, f, net)}
            wins[f][max(vals, key=vals.get)] += 1
    for f, w in wins.items():
        out[f] = {lv: round(c / draws, 3) for lv, c in sorted(w.items(), key=lambda kv: -kv[1])}
    return out


def suggest(network: str | None = None, n=3, explore=None, seed=None, data: dict | None = None) -> dict:
    """Next-reel suggestions: look, recipe, text layout, length and posting hour, each with why."""
    try:
        n = max(1, min(10, int(n)))
    except (TypeError, ValueError):
        n = 3
    try:
        explore = explore_share() if explore is None else max(0.0, min(1.0, float(explore)))
    except (TypeError, ValueError):
        explore = EXPLORE
    seed = int(seed) if isinstance(seed, (int, float)) or (isinstance(seed, str) and seed.isdigit()) else None
    data = data or comparable()
    units = data["units"]
    n_posts = measured_on(data, network)  # of the network asked about, when one is
    ready = n_posts >= MIN_POSTS
    model = fit(units)
    net = network if _usable_net(data, network) else None
    metric = _metric_for(data, net)
    rng = np.random.default_rng(seed)
    out = []
    for _ in range(n):
        learned = ready and model is not None and rng.random() >= explore
        pick, why, followed = {}, {}, 0  # followed: features picked on the evidence (14 Dec 2026: a suggestion whose
        # every feature was explored was still labelled "learned", shown as "Worked before")
        if learned:
            beta = model.sample(rng)
            for f in STEER:
                # Only choices that pass the minimum (FINDING_MIN_POSTS a side) are followed; none yet: explore it.
                ok = [lv for lv in _tried(model, f, net) if model.enough(f, lv, net)]
                if not ok:
                    lv, c = _least_tried(model, f, net, rng)
                    pick[f] = lv
                    why[f] = f"exploring: no {f} has {FINDING_MIN_POSTS} measured posts a side yet; {label(f, lv)} has {c}"
                    continue
                sure = [lv for lv in ok if p_better(model, f, lv, net) >= STEER_SURE]
                if not sure:
                    lv, c = _least_tried(model, f, net, rng)
                    pick[f] = lv
                    why[f] = (f"exploring: no {f} is clearly better yet (none is {round(STEER_SURE * 100)} % likely to beat the others; "
                              f"telling {TELL_APART}x apart takes about {posts_needed(math.sqrt(model.sigma2))} posts a side); "
                              f"{label(f, lv)} has {c}")
                    continue
                ok = sure
                vals = {lv: model.sampled_effect(beta, f, lv, net, rng) for lv in ok}
                lv = max(vals, key=vals.get)
                pick[f] = lv
                followed += 1
                why[f] = describe(model, f, lv, net, metric)["sentence"]
        else:
            for f in STEER:
                lv, c = _least_tried(model, f, net, rng)
                pick[f] = lv
                why[f] = f"exploring: {label(f, lv)} has {c} measured post{'s' if c != 1 else ''} so far"
        out.append({"mode": "learned" if learned and followed else "explore", **pick, "why": why})
    on = f" on {NET_NAMES.get(network, network)}" if network else ""
    note = (f"Learned from {n_posts} measured posts{on}; about {round(explore * 100)} % of suggestions explore on purpose."
            if ready else f"Exploring only: {n_posts} of {MIN_POSTS} measured posts{on} so far. Suggestions try the least-tested "
                          "choices until there is enough to learn from.")
    if said := plan_hours(network):
        note += f" {said} Move it only if another hour keeps winning."
    return {"ready": ready, "measured": n_posts, "needed": MIN_POSTS, "explore": explore, "network": network, "metric": metric,
            "zone": zone_name(), "suggestions": out, "distribution": best_shares(model, net, np.random.default_rng(seed)), "note": note}


def plan_hours(network: str | None = None) -> str:
    """The hour the plan posts at now, in a sentence, from the channels' own settings (studio.unused usual_hour, the
    planner's rule): of one network, or of every network the plan books. '' where nothing is booked at a set hour."""
    from studio import live, unused

    spec = unused._spec()
    nets = [network] if network else live.settings()["plan"]["networks"] or [n for n, c in spec.items() if c.get("ahead") and not c.get("optional")]
    at: dict[str, list[str]] = {}
    for n in nets:
        c = spec.get(n) or {}
        if not c.get("ahead") or c.get("off") or any(" " in h for h in c.get("postTimesJst") or []):  # weekday slots have hours of their own
            continue
        at.setdefault(unused.usual_hour(c), []).append(c.get("short") or n)
    if not at:
        return ""
    if len(at) == 1:
        return f"The plan posts at {next(iter(at))} ({zone_name()})."
    return "The plan posts at " + ", ".join(f"{h} on {' and '.join(names)}" for h, names in sorted(at.items(), key=lambda x: -len(x[1]))) + f" ({zone_name()})."


def best_times(network: str | None = None, data: dict | None = None) -> dict:
    """When to post (BL-250), from this project's own readings: every weekday and hour band with its effect against the
    network's median, its posts and its uncertainty, on the audience's clock. "best" names a day or band only when it
    has FINDING_MIN_POSTS posts a side and is probably better than the others (pBetter >= 0.75); else it says what is
    missing. Read-only."""
    data = data or comparable()
    units = [u for u in data["units"] if not network or u["network"] == network]
    model = fit(units) if units else None
    net = network if network in data["networks"] else None
    metric = _metric_for(data, net)
    out = {"network": network, "zone": zone_name(), "measured": len(units), "need": FINDING_MIN_POSTS, "metric": metric}
    if model is None:
        return {**out, "days": [], "hours": [], "best": {}, "sentence": "No measured posts yet: post at different times and the readings will say."}
    rows = {}
    for feature, order in (("weekday", WEEKDAYS), ("hour", HOURS)):
        rows[feature] = [describe(model, feature, lv, net, metric) for lv in order if model.count(feature, lv, net)]
    best, says = {}, []
    for feature, word in (("weekday", "day"), ("hour", "time")):
        sure = [r for r in rows[feature] if r["enough"] and r["pBetter"] >= 0.75]
        if sure:
            top = max(sure, key=lambda r: r["mult"])
            best[feature] = top["level"]
            says.append(top["sentence"])
        else:
            most = max(rows[feature], key=lambda r: r["posts"], default=None)
            says.append(f"No {word} stands out yet" + (f" (the most-used, {most['level']}, has {most['posts']} posts; a finding needs {FINDING_MIN_POSTS} a side)." if most else "."))
    return {**out, "days": rows["weekday"], "hours": rows["hour"], "best": best, "sentence": " ".join(says)}


def _look_words(look: str | None) -> tuple[str, str]:
    if not look or look == "plain":
        return "the plain picture (no look)", "加工なしの画"
    return f"the {look.capitalize()} look", f"{look.capitalize()} の見た目"


# What an explore turn may try besides a look, and the seconds such a length aims for. Under 12 s is left out (the headline
# and its lines need reading time), and so is the posting hour: the plan picks that (test hours, server/autoplan.mjs).
TRY_SECONDS = {"12-16 s": 14.0, "16-22 s": 18.5, "22-35 s": 23.5}
HOOK_WORDS = {"koso": ("that says “that is exactly why”", "「〜からこそ」"), "nai-kara": ("that says what is missing, and so", "「〜がないから」"),
              "myth": ("that corrects a belief", "思い込みを正す"), "question": ("that asks a question", "問いかける"), "pov": ("that speaks to you", "見る人に語りかける"),
              "number": ("that opens on a number", "数字で始まる"), "checklist": ("that is a checklist", "持ちもの・チェックリストの"), "list": ("that promises a list", "「〜選」の"),
              "warning": ("that says what to know first", "「〜する前に」の"), "confession": ("that admits something", "打ち明ける"), "absence": ("that says what there is not", "「〜なし」の"),
              "contrast": ("that sets two things against each other", "対比の"), "time": ("that opens on a time of day", "時間帯で始まる"), "imperative": ("that invites", "誘いかける"),
              "definition": ("that says what something is", "「〜とは」の"), "statement": ("that states a fact", "言い切りの")}


def explore_turn(rng, hooks=(), lengths=(), network: str | None = None, data: dict | None = None) -> dict:
    """Decided before a steered reel's clips and words are picked: {} when it follows what worked (or there are too few
    posts to), else what it tries: {feature: "look"} (steer_draw names which), or {feature: "hook" | "length", level,
    posts}, the least measured of the patterns (`hooks`: those the word bank can fill) or lengths offered. One thing per
    turn, each kind as likely: in the 29 Nov 2026 review the look showed no effect (p = 0.72), while 14 of 18 YouTube
    Shorts opened with the same headline pattern, so nothing could be said about the others. No quota: the word bank and the footage decide what is
    offered, and nothing here says the new one is better."""
    data = data or comparable()
    net = steered_net(data, network)
    if measured_on(data, net) < MIN_POSTS or rng.random() >= explore_share():
        return {}
    offers = {"look": None, "hook": [h for h in hooks if h != "none"], "length": [lv for lv in lengths if lv in TRY_SECONDS]}
    feature = rng.choice([f for f, lv in offers.items() if lv is None or len(lv) > 1])
    if feature == "look":
        return {"feature": "look"}
    counts = {lv: sum(u["features"].get(feature) == lv and (net is None or u["network"] == net) for u in data["units"]) for lv in offers[feature]}
    low = min(counts.values())
    return {"feature": feature, "level": rng.choice(sorted(lv for lv, c in counts.items() if c == low)), "posts": low}


def tried(project: dict, turn: dict | None) -> dict | None:
    """What an explore turn says on the reel (steer_draw's shape), once the reel is made: None when it was about the look,
    or when the reel did not get it (no approved headline of that pattern suits the shots, clips too short)."""
    if not turn or turn.get("feature") not in ("hook", "length"):
        return None
    f, level, posts = turn["feature"], turn["level"], turn["posts"]
    got = reel_features(project, None)
    if got[f] != level or (f == "length" and got["cut"] != "short"):
        return None
    if f == "hook":
        en, ja = HOOK_WORDS.get(level, (f"of the kind {level}", level))
        en, ja = f"a headline {en}", f"{ja}見出し"
    else:
        en, ja = f"a length of {level.replace(' s', '')} seconds", f"{level.replace(' s', '').replace('-', '〜')}秒の長さ"
    seen = f"has {posts} measured post{'s' if posts != 1 else ''} so far" if posts else "is not tried yet"
    return {"mode": "explore", "style": None, "look": None, "picks": {f: level},
            "why": f"Trying something new: {en} {seen}.", "whyJa": f"新しく試す：{ja}は{'まだ未計測' if not posts else f'計測{posts}件だけ'}。"}


def steer_draw(theme_style: str, rng, night: bool = False, looks: list | None = None, network: str | None = None,
               data: dict | None = None, explore: bool | None = None) -> dict:
    """For service.vary_look when steering is on: what was decided, with why, for the reel's `made.steer` (Track A, 24 Nov: "why does this reel look like
    this?"). mode "learned": style and look drawn from what worked (Thompson sampling); "explore": an explore turn,
    which takes the least-measured look (style stays random); "random": fewer than MIN_POSTS measured posts on the
    network that steers. explore: whether this is an explore turn, when explore_turn() settled it already.
    `why` is one plain sentence (EN), `whyJa` the same in Japanese; `look` None means the plain picture.
    `rng` is the caller's random.Random, so a seed gives the same reel again."""
    from studio.service import TEXT_STYLES
    from studio.staging import LOOKS

    data = data or comparable()
    net = steered_net(data, network)
    n = measured_on(data, net)
    if n < MIN_POSTS:
        on, on_ja = (f" on {NET_NAMES.get(net, net)}", f"{NET_NAMES.get(net, net)}で") if net else ("", "")
        return {"mode": "random", "style": None, "look": None,
                "why": f"Picked at random: {n} of {MIN_POSTS} posts measured{on} so far, too few to learn from.",
                "whyJa": f"ランダム：{on_ja}計測済みの投稿は{n}件（{MIN_POSTS}件から学びます）。"}
    nrng = np.random.default_rng(rng.getrandbits(32))
    model = fit(data["units"])
    allowed = [lv for lv in (looks if looks is not None else LOOKS) if lv and (night or lv != "ember")] + ["plain"]
    if nrng.random() < explore_share() if explore is None else explore:
        counts = {lv: model.count("look", lv, net) for lv in allowed}
        low = min(counts.values())
        pool = [lv for lv in allowed if counts[lv] == low]
        look = pool[int(nrng.integers(len(pool)))]
        en, ja = _look_words(look)
        seen = f"has {low} measured post{'s' if low != 1 else ''} so far" if low else "is not tried yet"
        return {"mode": "explore", "style": None, "look": None if look == "plain" else look, "picks": {"look": look},
                "why": f"Trying something new: {en} {seen}.",
                "whyJa": f"新しく試す：{ja}は{'まだ未計測' if not low else f'計測{low}件だけ'}。"}
    beta = model.sample(nrng)
    # Every layout, the theme's own too: learned picks follow the numbers, and the centre layout (1.4x on YouTube,
    # 29 Nov 2026) is the own layout of 7 themes. Variety comes from the random path and studio.novelty.
    # 30 Nov 2026: steering follows only findings with FINDING_MIN_POSTS posts a side; a layout below it stays random
    # (style None: service.vary_look keeps its own draw), and with no look past it the reel is drawn at random.
    # 14 Dec 2026: only a choice that is probably better (STEER_SURE) steers; enough posts alone is not a finding.
    styles = [s for s in TEXT_STYLES if model.enough("style", s, net) and p_better(model, "style", s, net) >= STEER_SURE]
    tried = [lv for lv in _tried(model, "look", net, allowed) if model.enough("look", lv, net)]
    if not tried and not styles:
        return {"mode": "random", "style": None, "look": None,
                "why": f"Picked at random: no look has {FINDING_MIN_POSTS} measured posts with it and {FINDING_MIN_POSTS} without it yet.",
                "whyJa": f"ランダム：使った投稿と使わなかった投稿がそれぞれ{FINDING_MIN_POSTS}件ある見た目は、まだありません。"}
    # Looks people keep sending back are left out first (every one paused: the numbers decide after all), then only a
    # look that is probably better than the others (STEER_SURE) may steer.
    paused = sorted(paused_looks() & set(tried))
    keep = [lv for lv in tried if lv not in paused] or tried
    if len(keep) == len(tried):
        paused = []
    tried = [lv for lv in keep if p_better(model, "look", lv, net) >= STEER_SURE]
    style = max(styles, key=lambda s: model.sampled_effect(beta, "style", s, net, nrng)) if styles else None
    if not tried and not style:
        need = posts_needed(math.sqrt(model.sigma2))
        pct = round(STEER_SURE * 100)
        out = {"mode": "random", "style": None, "look": None, "unsure": True,
               "why": (f"Picked at random: no look or layout is clearly better yet (none is {pct} % likely to beat the others). "
                       f"Posts vary so much that telling {TELL_APART}x from 1x takes about {need} posts a side."),
               "whyJa": (f"ランダム：はっきり良いと言える見た目・レイアウトはまだありません（他に勝つ見込み{pct}％以上のものがない）。"
                         f"投稿ごとの差が大きく、{TELL_APART}倍の違いを見分けるには片側約{need}件が必要です。")}
        if paused:
            names = ", ".join(p.capitalize() for p in paused)
            out.update(paused=paused, why=out["why"] + f" Paused after rejections: {names}.", whyJa=out["whyJa"] + f"（却下が続いたため休止中：{names}）")
        return out
    if not tried:
        sp = model.count("style", style, net)
        ms = model.effect("style", style, net)[0]
        return {"mode": "learned", "changes": "style", "style": style, "look": None, "picks": {"style": style},
                "why": f"Learned, one change: the {style} layout did about {math.exp(ms):.1f}× a typical post ({sp} post{'s' if sp != 1 else ''}); the look is drawn as usual.",
                "whyJa": f"学習（変えたのは1つ）：レイアウト {style} は、ふつうの投稿の約{math.exp(ms):.1f}倍（{sp}件）。見た目はいつも通り選びます。"}
    look = max(tried, key=lambda lv: model.sampled_effect(beta, "look", lv, net, nrng))
    m, _ = model.effect("look", look, net)
    posts = model.count("look", look, net)
    en, ja = _look_words(look)
    where = f" on {NET_NAMES.get(net, net)}" if net else ""
    # One thing at a time (30 Nov 2026, an outside review: "'Use what worked' changes one thing at a time and says
    # which"): the layout or the look, whichever finding is stronger; the other is drawn as usual. `changes` says which.
    # While a look is paused after rejections the look is the change, so a random draw cannot bring the paused one back.
    ms = model.effect("style", style, net)[0] if style else None
    if style and not paused and abs(ms) > abs(m):
        sp = model.count("style", style, net)
        return {"mode": "learned", "changes": "style", "style": style, "look": None, "picks": {"style": style},
                "why": f"Learned, one change: the {style} layout did about {math.exp(ms):.1f}× a typical post{where} ({sp} post{'s' if sp != 1 else ''}); the look is drawn as usual.",
                "whyJa": f"学習（変えたのは1つ）：レイアウト {style} は、ふつうの投稿の約{math.exp(ms):.1f}倍（{sp}件）。見た目はいつも通り選びます。"}
    out = {"mode": "learned", "changes": "look", "style": None, "look": None if look == "plain" else look, "picks": {"look": look},
           "why": f"Learned, one change: {en} did about {math.exp(m):.1f}× a typical post{where} ({posts} post{'s' if posts != 1 else ''}); the layout is drawn as usual.",
           "whyJa": f"学習（変えたのは1つ）：{ja}は、ふつうの投稿の約{math.exp(m):.1f}倍（{posts}件）。レイアウトはいつも通り選びます。"}
    if paused and look not in paused:
        names = ", ".join(p.capitalize() for p in paused)
        out.update(paused=paused, why=out["why"] + f" Paused after rejections: {names}.", whyJa=out["whyJa"] + f"（却下が続いたため休止中：{names}）")
    return out
