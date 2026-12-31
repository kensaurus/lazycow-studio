"""
FILE: py/studio/unused.py
PURPOSE: Why is this approved video not booked? For every approved video with no booking ahead: the reason on each network,
         in a sentence, with the first day it could go and what a person can do about it.
OVERVIEW: The week planner (server/helper.mjs planWeek, server/autoplan.mjs) says why a DAY stayed empty; a person with
          190 approved videos asks why a VIDEO waits (30 Dec 2026). why() reads the same bookings by the same rules and
          answers per video. Codes, from the one nearest to going out to the one furthest from it:
            ready          it fits an open day: the next plan may take it
            week_full      it fits, but every day ahead is taken or the posts a week are used
            same_topic     the network has its topic within a few days
            same_title     the network has a video with the same first line within HEADLINE_DAYS
            waits_question it answers a question that has to go out first
            repeats        the network's viewers saw too much of it lately (studio.seen)
            out_of_season  it shows another season
            had            that network has had it already
            paused         the plan leaves the network alone: its posts reached nobody lately (studio.perf reach)
            not_connected  the network is not connected
            not_for        the network does not take this kind of video (too long, people on Maps, ...)
          and dont_post, for the whole video, when a person marked it so.
DEPENDENCIES: studio.posting, studio.seen, studio.live (settings), studio.networks, studio.reels (this project's channels), studio.asking
USAGE: python -m studio.unused [why] < {"days": 14, "ready": {"youtube": true, ...}, "slug": "only-this-one"}   one JSON line
       studio.service {"cmd": "unused", "days", "ready", "paused", "slug"} (it takes a second or two: ask the worker, as for "seen")
NOTES: It books nothing and changes nothing. The numbers of the rules are written in server/helper.mjs; a test keeps these equal.
"""
from __future__ import annotations

import json
import os
import re
import sys
from collections import Counter, defaultdict
from datetime import date, datetime, timedelta, timezone

# server/helper.mjs: GAP, THEME_DAYS, HEADLINE_DAYS, PER_WEEK, EXPLAINER_GAP (py/tests/test_unused.py keeps them equal)
GAP = {"facebook": 2}
THEME_DAYS = {"facebook": 3}
HEADLINE_DAYS = 30
PER_WEEK = 5
EXPLAINER_GAP = 1
LOOK_AHEAD = 150  # days searched for the first day a waiting video could go
HOLDS = ("planned", "queued", "scheduled", "posted")
RANK = ("ready", "week_full", "same_topic", "same_title", "waits_question", "repeats", "out_of_season", "had", "paused", "not_connected", "not_for")
SEASON_MONTH = {"spring": 3, "summer": 6, "autumn": 9, "winter": 12}
SEASON_JA = {"spring": "春", "summer": "夏", "autumn": "秋", "winter": "冬"}
WEEKDAY = ("Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun")


# ---------- what there is ----------

def _manifests() -> dict[str, dict]:
    from studio.config import DATA

    out = {}
    for f in (DATA / "renders").glob("story-*/manifest.json"):
        try:
            m = json.loads(f.read_text(encoding="utf-8"))
        except (OSError, ValueError):
            continue  # a damaged record never stops the others
        if isinstance(m, dict) and isinstance(m.get("slug"), str):
            out[m["slug"]] = m
    return out


def _approved() -> set[str]:
    from studio.db import connect

    with connect() as con:
        return {r[0].removeprefix("story-") for r in con.execute("SELECT slug FROM drafts WHERE status = 'approved'")}


def _headline(m: dict) -> str:
    """As server/helper.mjs headlineOf: the title, else the first line of the first channel's post."""
    if title := str(m.get("title") or "").strip():
        return title
    first = (m.get("channels") or [{}])[0]
    return next((x.strip() for x in str(first.get("post") or "").split("\n") if x.strip()), "")


def _explainer(slug: str) -> bool:
    return slug.startswith("ex-")


def _topic(slug: str) -> str:
    return slug if slug.startswith("ev-") else slug.split("-")[0]


def _spec() -> dict[str, dict]:
    """This project's channels by the name bookings use, plugins included (studio.reels CHANNELS: switched off ones say so)."""
    from studio import networks
    from studio.reels import CHANNELS

    return {n: {**c, **CHANNELS.get(c["id"], {})} for n, c in networks.facts().items()}


def _ready(nets: list[str], spec: dict) -> dict[str, bool]:
    """Which networks can be booked, when the server did not say: signed in, and for one that goes through your Chrome,
    switched on for it (networks.json "chrome")."""
    from studio import publish
    from studio.config import DATA

    try:
        chrome = json.loads((DATA / "networks.json").read_text(encoding="utf-8")).get("chrome") or []
    except (OSError, ValueError, AttributeError):
        chrome = []
    reg, out = publish._registry(), {}
    for n in nets:
        try:
            if spec[n].get("send") == "chrome":
                out[n] = n in chrome
            elif n == "youtube":
                from studio.youtube import _load_token

                out[n] = bool(_load_token())
            else:
                out[n] = bool(n in reg and reg[n].status().get("connected"))
        except Exception:  # noqa: BLE001 - a sign-in that cannot be read is not one
            out[n] = False
    return out


def _paused() -> set[str]:
    """The networks the plan leaves alone for now, as server/review.mjs reads them from studio.perf reach()."""
    from studio import perf

    try:
        r = perf.reach()
        return {x["network"] for x in [*(n for n in r["networks"] if n.get("stalled")), *(r.get("unearned") or [])]}
    except Exception:  # noqa: BLE001 - no numbers yet: nothing is paused
        return set()


def usual_hour(spec: dict, zone: str | None = None) -> str:
    """The hour the plan posts at on a network that posts any day, as server/autoplan.mjs postSlots reads it: 19:00 where
    its channel lists it, else its first listed hour. The list is Japan time: an audience anywhere else gets 19:00."""
    zone = os.environ.get("STUDIO_TZ", "").strip() if zone is None else zone
    hours = [h for h in spec.get("postTimesJst") or [] if re.fullmatch(r"\d\d:\d\d", h)] if zone in ("", "Asia/Tokyo") else []
    return "19:00" if not hours or "19:00" in hours else hours[0]


# ---------- one network's calendar ----------

class Calendar:
    """What one network holds, and which days are still open: one post a day, the days between two posts, the weekdays a
    network posts on, and the posts a week, spread over the week as the planner spreads them."""

    def __init__(self, net: str, spec: dict, posts: list[dict], start: date, per_week: int, per_day: int, theme_days: int, titles: dict[str, str], every: int = 0):
        from studio import posting

        self.net, self.start, self.cap, self.per_day = net, start, per_week, per_day
        self.theme_days = THEME_DAYS.get(net, theme_days)
        self.gap = max(GAP.get(net, 0), every)
        self.on = [(posting.day_of(p["at"]), p["slug"]) for p in posts if p["network"] == net and p["at"] and (p["status"] in HOLDS or posting.maybe_out(p)) and posting.day_of(p["at"])]
        self.had = {s for _, s in self.on}
        self.count = Counter(d for d, _ in self.on)
        self.titles = [(d, titles.get(s, "")) for d, s in self.on if titles.get(s)]
        slots = [m[1] for h in spec.get("postTimesJst") or [] if (m := re.match(r"(Mon|Tue|Wed|Thu|Fri|Sat|Sun) \d", h))]
        self.weekdays = {WEEKDAY.index(d) for d in slots}
        self.hour = usual_hour(spec)
        self.once = len(self.weekdays) == 1

    def open(self, day: date) -> bool:
        if self.weekdays and day.weekday() not in self.weekdays:
            return False
        if self.count[day] >= self.per_day:
            return False
        near = 7 if self.once else self.gap
        if near > 1 and any(abs((d - day).days) < near for d in self.count):
            return False
        monday = day - timedelta(days=day.weekday())
        if sum(self.count[monday + timedelta(days=i)] for i in range(7)) >= self.cap:
            return False
        so_far = sum(self.count[monday + timedelta(days=i)] for i in range(day.weekday() + 1))
        return self.cap >= 7 or so_far < -(-self.cap * (day.weekday() + 1) // 7)


def _season_from(season: str, day: date, edge: int) -> date | None:
    """None when `day` is inside the season (with its edge), else the first day of it that comes."""
    first = SEASON_MONTH[season]
    for y in (day.year - 1, day.year, day.year + 1):
        a = date(y, first, 1) - timedelta(days=edge)
        b = date(y + (first + 3 > 12), (first + 2) % 12 + 1, 1) + timedelta(days=edge)
        if a <= day < b:
            return None
        if a > day:
            return a
    return None


class Shown:
    """How much of a video a network's viewers have seen, on a day: studio.seen.again, with the sets of each day kept."""

    def __init__(self, book: dict, cal: Calendar):
        self.book, self.cal, self._sets = book, cal, {}

    def near(self, day: date) -> tuple:
        return tuple(sorted({s for d, s in self.cal.on if abs((d - day).days) <= self.book["window"]}))

    def share(self, slug: str, near: tuple) -> float:
        b = self.book
        if near not in self._sets:
            old = {k for s in near for k, _ in b["shots"].get(s, ())}
            self._sets[near] = (old | {x for k in old for x in b["alike"].get(k, ())}, {n for s in near for n in b["lines"].get(s, ())})
        old, told = self._sets[near]
        mine, nos = b["shots"].get(slug, ()), b["lines"].get(slug, ())
        total = sum(sec for _, sec in mine)
        foot = sum(sec for k, sec in mine if k in old) / total if total else 0.0
        words = sum(n in told for n in nos) / len(nos) if nos else 0.0
        return b["footageWeight"] * foot + (1 - b["footageWeight"]) * words


# ---------- the words ----------

def _day(d: date | None) -> tuple[str, str]:
    return (f"{d.day} {d:%b}", f"{d.month}月{d.day}日") if d else ("", "")


def _say(code: str, net: dict, x: dict) -> dict:
    """{why, whyJa, do, doJa} for one video on one network."""
    en, ja = net["name"], net["nameJa"]
    d, dj = _day(x.get("from"))
    wait, wait_ja = (f", or wait until {d}", f"。または{dj}まで待つ") if d else ("", "")
    n = x.get("n")
    season = x.get("season") or ""
    return dict(zip(("why", "whyJa", "do", "doJa"), {
        "ready": (f"It fits {en}: {n} open day{'s' if n != 1 else ''} ahead, and the best videos go first.", f"{ja}に出せます。空いている日は{n}日で、評価の高い動画から順に予約します。",
                  "Press Plan posts, or wait for the daily plan.", "「投稿を計画」を押すか、毎日の自動予約を待ってください。"),
        "week_full": (f"{en} is full for the days ahead ({n} posts a week at most).", f"{ja}は先の日まで埋まっています（週{n}本まで）。",
                      f"Allow more posts a week{wait}.", f"週の本数を増やす{wait_ja}。"),
        "same_topic": (f"{en} has the same topic close to every open day.", f"{ja}では、空いている日の近くに同じテーマの動画があります。", f"Wait until {d}." if d else "Post another topic first.", f"{dj}まで待つ。" if d else "先に別のテーマを出す。"),
        "same_title": (f"{en} has a video with the same first line within {HEADLINE_DAYS} days.", f"{ja}には、{HEADLINE_DAYS}日以内に同じ見出しの動画があります。",
                       f"Change the first line{wait}.", f"見出しを変える{wait_ja}。"),
        "waits_question": (f"It answers the question of {x.get('of')}, which goes out first.", f"{x.get('of')}の問いへの答えなので、問いが先に出ます。", "Book the question first.", "先に問いの動画を予約してください。"),
        "repeats": (f"{round(100 * x.get('share', 0))}% of it was on {en} within {n} days (at most {round(100 * x.get('most', 0))}%).", f"内容の{round(100 * x.get('share', 0))}%が、{n}日以内に{ja}に出たものです（上限{round(100 * x.get('most', 0))}%）。",
                    f"Make it from other footage{wait}.", f"別の素材で作り直す{wait_ja}。"),
        "out_of_season": (f"It shows {season}.", f"{SEASON_JA.get(season, season)}の映像です。", f"It can go from {d}." if d else "Keep it for its season.", f"{dj}から出せます。" if d else "その季節まで取っておく。"),
        "had": (f"{en} has had it.", f"{ja}にはもう出ています。", "Make a new version of it.", "新しい版を作る。"),
        "not_connected": (f"{en} is not connected.", f"{ja}はつながっていません。", f"Connect {en} in Settings › Accounts.", f"設定›アカウントで{ja}をつなぐ。"),
        "paused": (f"The plan leaves {en} alone: its last posts reached almost nobody.", f"{ja}は、最近の投稿がほとんど見られていないため、自動予約を休んでいます。",
                   "Look at Learn › Results, or book it by hand.", "「学ぶ › 結果」を見るか、手動で予約してください。"),
        "not_for": (f"{en} does not take it: {x.get('what', '')}.", f"{ja}には向きません（{x.get('whatJa', '')}）。", "Use another network.", "別の場所に出す。"),
    }[code], strict=True))


def _not_for(m: dict, net: str, spec: dict) -> dict | None:
    """As server/autoplan.mjs fitsNetwork, with the reason."""
    from studio.explainer import NOT_FOR

    slug = m["slug"]
    long = bool(re.search(r"-long(-\d+)?$", slug))
    most, sec = spec.get("maxSec"), float(m.get("durationSec") or 0)
    if m.get("kind") == "explainer" and net in NOT_FOR:
        return {"what": "it has no words or shape for an explainer", "whatJa": "解説動画の形に合わない"}
    if long and spec.get("variant") != "b-explainer":
        return {"what": "it is a long cut", "whatJa": "長い版"}
    if net == "linkedin" and not long:
        return {"what": "only long cuts go there", "whatJa": "長い版だけを出す場所"}
    if net == "gbp" and ((m.get("stats") or {}).get("faces") or 0) > 0:
        return {"what": "it shows people", "whatJa": "人が映っている"}
    if most and sec > most:
        return {"what": f"it is {sec:.0f} s, the limit is {most} s", "whatJa": f"{sec:.0f}秒。上限は{most}秒"}
    return None


# ---------- the answer ----------

def why(days: int | None = None, ready: dict[str, bool] | None = None, slug: str | None = None, paused: list[str] | None = None,
        now: datetime | None = None, book: dict | None = None) -> dict:
    """{at, days, perWeek, planOn, approved, booked, free, counts: {code: videos}, networks: [...], videos: [...]}.
    videos: every approved one with no booking ahead, those nearest to going out first:
      {slug, title, code, why, whyJa, do, doJa, from, been: [networks it was on], networks: {network: {code, from}}}
    slug: only this video, and each network's entry has its own why, whyJa, do and doJa too (300 videos with them are 1 MB).
    networks: {network, name, nameJa, ready, paused, ahead (bookings), openDays: [YYYY-MM-DD], counts: {code: videos}}.
    ready: which networks can be booked now ({"youtube": true}); the server knows best (autoReady). paused: networks the plan leaves alone
    (its stalled and unearned ones); left out, it is worked out here."""
    from studio import asking, live, networks, posting, seen

    now = now or datetime.now(timezone.utc)
    plan = live.settings()["plan"]
    days = max(1, min(60, int(days or plan["aheadDays"])))
    start, posts, spec = posting.day_of(now), posting.posts(), _spec()
    nets = [n for n in (plan["networks"] or [n for n, c in spec.items() if c.get("ahead")]) if n in spec and spec[n].get("ahead") and not spec[n].get("off")]
    can = {**_ready([n for n in nets if n not in (ready or {})], spec), **(ready or {})}
    rest = set(paused) if paused is not None else _paused() if plan["skipStalled"] else set()
    men, approved = _manifests(), _approved()
    titles = {s: _headline(m) for s, m in men.items()}
    off = {r["slug"].removeprefix("story-"): posting.day_of(r["created"]) for r in posts if r["network"] == "all" and r["status"] == "skipped"}
    ahead = {b["slug"].removeprefix("story-") for b in posting.booked_ahead(None, now)} | {p["slug"] for p in posts if p["status"] == "planned" and (t := posting.aware(p["at"])) and t > now}
    mine = sorted(s for s in approved if s in men)
    free = [s for s in mine if s not in ahead]
    book = book if book is not None else seen.book() if plan["skipSeen"] else None
    follows = asking.must_follow()
    per_week = int(plan.get("perWeek") or PER_WEEK)
    cals, shown, open_days, first = {}, {}, {}, {}
    for n in nets:
        c = cals[n] = Calendar(n, spec[n], posts, start, per_week, int(plan["tiktokPerDay"]) if n == "tiktok" else 1, int(plan["themeDays"]), titles, int(plan["tiktokEvery"]) if n == "tiktok" else 0)
        reach = min(days, int(spec[n]["ahead"]) + 1, int(plan["tiktokAheadDays"]) + 1 if n == "tiktok" else days)
        shown[n] = Shown(book, c) if book else None
        late = now.astimezone(posting.audience_tz()).strftime("%H:%M") >= c.hour  # today's hour has passed: from tomorrow
        open_days[n] = [d for i in range(late, reach) if c.open(d := start + timedelta(days=i))]
        first[n] = open_days[n][:1] or [next((d for i in range(late, LOOK_AHEAD) if c.open(d := start + timedelta(days=i))), None)]
    names = {n: {"name": networks.name(n), "nameJa": spec[n].get("shortJa") or networks.name(n)} for n in nets}

    if slug is not None:
        slug = slug.removeprefix("story-")
        if slug not in mine:
            raise ValueError(f"{slug}: not an approved video")
        free = [s for s in free if s == slug]

    def may_ask(q: str, n: str) -> bool:
        """Will the question still go out there? Where it cannot, its answer goes alone: it shows the question itself."""
        if q in approved and q in men and q not in off:
            return not _not_for(men[q], n, spec[n])
        return not any(p["slug"] == q and p["at"] and (p["status"] in HOLDS or posting.maybe_out(p)) for p in posts)

    def stops(slug: str, n: str, day: date, near: tuple | None) -> tuple[str, dict] | None:
        """The first rule that keeps this video off this network on this day."""
        c = cals[n]
        if q := follows.get(slug):
            asked = min((d for d, s in c.on if s == q), default=None)
            if asked >= day if asked else may_ask(q, n):
                return "waits_question", {"of": q}
        if book and (its := book["season"].get(slug)) and _season_from(its, day, book["edge"]):
            return "out_of_season", {"season": its}
        if (t := titles.get(slug)) and any(h == t and abs((d - day).days) <= HEADLINE_DAYS for d, h in c.titles):
            return "same_title", {}
        if _explainer(slug):
            if any(_explainer(s) and abs((d - day).days) <= EXPLAINER_GAP for d, s in c.on):
                return "same_topic", {}
        elif c.theme_days and any(_topic(s) == _topic(slug) and abs((d - day).days) <= -(-c.theme_days // c.per_day) for d, s in c.on):
            return "same_topic", {}
        if near and (share := shown[n].share(slug, near)) > book["max"]:
            return "repeats", {"share": round(share, 2), "most": book["max"], "n": book["window"]}
        return None

    nears: dict[tuple[str, date], tuple] = {}

    def near_of(n: str, day: date) -> tuple | None:
        if not book:
            return None
        if (n, day) not in nears:
            nears[n, day] = shown[n].near(day)
        return nears[n, day]

    def on(slug: str, n: str) -> tuple[str, dict]:
        c = cals[n]
        if (no := _not_for(men[slug], n, spec[n])):
            return "not_for", no
        if slug in c.had:
            return "had", {}
        if not can.get(n):
            return "not_connected", {}
        if n in rest:
            return "paused", {}
        try_days = open_days[n] or [d for d in first[n] if d]
        found = [stops(slug, n, d, near_of(n, d)) for d in try_days]
        if any(f is None for f in found):
            return ("ready", {"n": len(open_days[n]), "from": try_days[found.index(None)]}) if open_days[n] else ("week_full", {"n": per_week, "from": first[n][0]})
        if not found:
            return "week_full", {"n": per_week, "from": None}
        code, more = found[-1]
        last = start + timedelta(days=LOOK_AHEAD if code != "out_of_season" else 366)
        d, was = try_days[-1], None
        while d < last:
            d += timedelta(days=1)
            near = near_of(n, d)
            if code == "repeats" and near == was:  # the same videos in view: the same answer
                continue
            if (c.weekdays and d.weekday() not in c.weekdays):
                continue
            stop = stops(slug, n, d, near)
            if stop is None:
                return code, {**more, "from": d}
            was = near if stop[0] == "repeats" else None
        return code, {**more, "from": None}

    videos, by_net = [], defaultdict(Counter)
    been = defaultdict(set)
    for p in posts:
        if p["status"] == "posted" and p["network"] != "all":
            been[p["slug"]].add(p["network"])
    one = slug is not None
    for slug in free:
        each = {}
        for n in nets if slug not in off else ():
            code, more = on(slug, n)
            by_net[n][code] += 1
            each[n] = {"code": code, **_say(code, names[n], more), "from": more["from"].isoformat() if more.get("from") else None}
        out = {"slug": slug, "title": titles.get(slug) or slug, "been": sorted(been[slug])}
        if slug in off:
            d, dj = _day(off[slug])
            out.update(code="dont_post", why=f"It was marked Don't post on {d}." if d else "It was marked Don't post.", whyJa=f"{dj}に「投稿しない」にしました。" if d else "「投稿しない」にしてあります。", do="Take the mark off to use it.", doJa="使うときは印を外す。", **{"from": None})
        elif each:
            best = min(each.values(), key=lambda x: (RANK.index(x["code"]), x["from"] or "9999"))
            out.update({k: best[k] for k in ("code", "why", "whyJa", "do", "doJa", "from")})
        else:
            out.update(code="not_connected", why="No network is chosen for the plan.", whyJa="予定に使う場所が選ばれていません。", do="Connect one in Settings › Accounts.", doJa="設定›アカウントでつなぐ。", **{"from": None})
        videos.append({**out, "networks": each if one else {n: {"code": x["code"], "from": x["from"]} for n, x in each.items()}})
    order = (*RANK, "dont_post")
    videos.sort(key=lambda v: (order.index(v["code"]), v["from"] or "9999", v["slug"]))
    return {"at": now.isoformat(timespec="seconds"), "days": days, "perWeek": per_week, "planOn": plan["on"],
            "approved": len(mine), "booked": len(mine) - len(free), "free": len(free), "counts": dict(Counter(v["code"] for v in videos).most_common()),
            "networks": [{"network": n, **names[n], "ready": bool(can.get(n)), "paused": n in rest, "ahead": sum(1 for d, _ in cals[n].on if d >= start),
                          "openDays": [d.isoformat() for d in open_days[n]] if can.get(n) and n not in rest else [], "counts": dict(by_net[n].most_common())} for n in nets],
            "videos": videos}


def main(argv: list[str]) -> int:
    if argv and argv[0] != "why":
        print(json.dumps({"error": f"unused: unknown action {argv[0]}"}))
        return 1
    try:
        req = json.loads("{}" if sys.stdin is None or sys.stdin.isatty() else sys.stdin.read() or "{}")
        out = why(req.get("days"), req.get("ready"), req.get("slug"), req.get("paused"))
    except (ValueError, TypeError) as err:
        print(json.dumps({"error": str(err)}))
        return 1
    print(json.dumps(out))  # plain letters (\\u....): a Windows console cannot print Japanese
    return 0


if __name__ == "__main__":
    raise SystemExit(main(sys.argv[1:]))
