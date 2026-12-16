"""
OVERVIEW: The Google Business Profile's own daily numbers (BL-248): how often the listing was shown on Google Search and
          Maps, and how often people pressed Website, Call, Directions or Message, from the Business Profile
          Performance API (locations.fetchMultiDailyMetricsTimeSeries). Set against the days the studio posted an
          update to the listing, so the person sees whether the 7 days after an update did better than the 7 before.
          Read-only, with the main Google sign-in plus the Business Profile permission (studio.gapi). The listing is
          found by itself: the account's listings (Account Management accounts.list, Business Information
          accounts.locations.list readMask=name,title); one listing is used as it is, several are offered to pick from
          (listings(), save_listing(), kept in DATA/gbp.json). STUDIO_GBP_LOCATION names it only when it is one of them:
          business.google.com shows another number for the same listing (the browser helper posts with that one), and
          these APIs answer 404 to it (16 Dec 2026).
          Google gives these APIs to a Cloud project only after it applies (Application for Basic API Access); until
          then the quota is 0 and every call fails: studio.gapi says so in plain words.
DEPENDENCIES: studio.gapi, studio.posting
          Reviews of the listing are read by studio.comments (Today › Comments) through review_parent(): the v4
          reviews API names the listing under its account (accounts/{a}/locations/{l}).
NAMED EXPORTS: METRICS, listings, save_listing, applied, save_applied, location, review_parent, series, around_posts, performance, main
PHASE: Learn › Where views come from › Google Maps listing; GET /api/gbp/performance, POST /api/gbp/applied;
       MCP gbp_performance, gbp_applied
"""
from __future__ import annotations

import json
import os
import re
import sys
from datetime import date, timedelta

from studio import gapi
from studio.config import DATA

API = "https://businessprofileperformance.googleapis.com/v1"
ACCOUNTS = "https://mybusinessaccountmanagement.googleapis.com/v1/accounts"
INFO = "https://mybusinessbusinessinformation.googleapis.com/v1"
SAVED = DATA / "gbp.json"
# DailyMetric values (developers.google.com/my-business/reference/performance/rest/v1/DailyMetric, read 2 Dec 2026),
# grouped the way a person reads them: being seen, and doing something.
SEEN = ("BUSINESS_IMPRESSIONS_DESKTOP_MAPS", "BUSINESS_IMPRESSIONS_DESKTOP_SEARCH",
        "BUSINESS_IMPRESSIONS_MOBILE_MAPS", "BUSINESS_IMPRESSIONS_MOBILE_SEARCH")
ACTS = {"WEBSITE_CLICKS": "website", "CALL_CLICKS": "calls", "BUSINESS_DIRECTION_REQUESTS": "directions",
        "BUSINESS_CONVERSATIONS": "messages", "BUSINESS_BOOKINGS": "bookings"}
METRICS = SEEN + tuple(ACTS)
WINDOW = 7       # days compared before and after an update
LAG = 3          # the API's numbers settle a few days late: the last days are left out


class PickListing(ValueError):
    """Several listings and none picked yet."""


def _pages(call, url: str, key: str, params: dict) -> list[dict]:
    """Every row of a Google list: it comes in pages, the next one named by nextPageToken."""
    out, token, seen = [], "", set()
    while True:
        got = call("GET", url, "gbp", params={**params, **({"pageToken": token} if token else {})}) or {}
        out += got.get(key) or []
        token = got.get("nextPageToken") or ""
        if not token or token in seen:
            return out
        seen.add(token)


def listings(call=None) -> list[dict]:
    """[{id, title, account, accountId}] of every listing the Google account manages."""
    call = call or gapi.call
    out = []
    for acc in _pages(call, ACCOUNTS, "accounts", {}):
        out += [{"id": str(l.get("name", "")).split("/")[-1], "title": l.get("title") or "", "account": acc.get("accountName") or "",
                 "accountId": str(acc.get("name", "")).split("/")[-1]}
                for l in _pages(call, f"{INFO}/{acc['name']}/locations", "locations", {"readMask": "name,title", "pageSize": "100"})]
    return [l for l in out if l["id"].isdigit()]


def _saved(key: str = "location") -> str:
    try:
        return re.sub(r"\D", "", str(json.loads(SAVED.read_text(encoding="utf-8")).get(key) or ""))
    except (OSError, ValueError, AttributeError):
        return ""


def _env() -> str:
    """STUDIO_GBP_LOCATION's digits: the number on business.google.com, which these APIs may not know."""
    return re.sub(r"\D", "", os.environ.get("STUDIO_GBP_LOCATION", ""))


def _all() -> dict:
    try:
        got = json.loads(SAVED.read_text(encoding="utf-8"))
        return got if isinstance(got, dict) else {}
    except (OSError, ValueError):
        return {}


def _write(data: dict) -> None:
    SAVED.parent.mkdir(parents=True, exist_ok=True)
    SAVED.write_text(json.dumps(data, ensure_ascii=False) + "\n", encoding="utf-8")


def save_listing(loc: str, account: str = "") -> dict:
    loc = re.sub(r"\D", "", str(loc or ""))
    if not loc:
        raise ValueError("location: the listing's number")
    account = re.sub(r"\D", "", str(account or ""))
    keep = {k: v for k, v in _all().items() if k not in ("location", "account", "env")}  # the access application stays
    env = _env()  # the .env number this choice was made beside: it is looked at again only when it changes
    _write({**keep, "location": loc, **({"account": account} if account else {}), **({"env": env} if env else {})})
    return {"location": loc, **({"account": account} if account else {})}


CASE_RX = re.compile(r"^[A-Za-z0-9-]{1,40}$")


def applied() -> dict | None:
    """When the person applied for Basic API Access ({"on": YYYY-MM-DD, "case": Google's case id or ""}), or None.
    Google asks for one request per project (a second one slows the review), so the studio stops offering the form."""
    got = _all().get("applied")
    return got if isinstance(got, dict) and re.match(r"^\d{4}-\d\d-\d\d$", str(got.get("on") or "")) else None


def save_applied(case: str = "", on: str = "", remove: bool = False) -> dict:
    data = _all()
    if remove:
        data.pop("applied", None)
        _write(data)
        return {"applied": None}
    case = str(case or "").strip()
    if case and not CASE_RX.match(case):
        raise ValueError("case: Google's case id, letters, digits and dashes (for example 2-1234567890123)")
    on = on or date.today().isoformat()
    if not re.match(r"^\d{4}-\d\d-\d\d$", on):
        raise ValueError("on: a day, YYYY-MM-DD")
    data["applied"] = {"on": on, "case": case}
    _write(data)
    return {"applied": data["applied"]}


def location(call=None) -> str:
    """The listing's number in Google's APIs: the one kept or picked, else STUDIO_GBP_LOCATION when the account has a
    listing of that number, else the only one the account has. With several, a .env number that changed since the pick
    asks again: the old listing would answer for another one. A file from before 0.43.3 names no .env number; its pick
    stays."""
    env, kept = _env(), _saved()
    if kept and env in ("", kept, _saved("env")):
        return kept
    found = listings(call)
    ids = {l["id"]: l for l in found}
    one = ids.get(env) or (found[0] if len(found) == 1 else None) or (None if _saved("env") else ids.get(kept))
    if one:
        return save_listing(one["id"], one.get("accountId", ""))["location"]
    if not found:
        raise ValueError("This Google account manages no Business Profile listing: sign in with the account that owns it.")
    raise PickListing(f"This Google account manages {len(found)} listings: pick the one this project posts to.")


def review_parent(call=None) -> str:
    """accounts/{a}/locations/{l} for the v4 reviews API: the listing as location() finds it, under the account that
    manages it (saved with the listing, else looked up once and saved)."""
    loc = location(call)
    acc = _saved("account") if _saved() == loc else ""
    if not acc:
        mine = next((l for l in listings(call) if l["id"] == loc), None)
        if not mine or not mine.get("accountId"):
            raise ValueError("This Google account does not manage the chosen listing: sign in with the account that owns it.")
        acc = save_listing(loc, mine["accountId"])["account"]
    return f"accounts/{acc}/locations/{loc}"


def _range(start: date, end: date) -> list[tuple[str, str]]:
    q = [("dailyMetrics", m) for m in METRICS]
    for side, d in (("startDate", start), ("endDate", end)):
        q += [(f"dailyRange.{side}.year", str(d.year)), (f"dailyRange.{side}.month", str(d.month)), (f"dailyRange.{side}.day", str(d.day))]
    return q


def parse(got: dict) -> dict[str, dict[str, int]]:
    """{YYYY-MM-DD: {"seen": n, "website": n, ...}} from the API's answer. A day with no value is 0 (the API leaves
    zeros out)."""
    days: dict[str, dict[str, int]] = {}
    for multi in got.get("multiDailyMetricTimeSeries") or []:
        for ser in multi.get("dailyMetricTimeSeries") or []:
            metric = ser.get("dailyMetric")
            key = "seen" if metric in SEEN else ACTS.get(metric)
            if not key:
                continue
            for dv in (ser.get("timeSeries") or {}).get("datedValues") or []:
                d = dv.get("date") or {}
                try:
                    day = date(int(d["year"]), int(d["month"]), int(d["day"])).isoformat()
                except (KeyError, TypeError, ValueError):
                    continue
                row = days.setdefault(day, {"seen": 0, **{k: 0 for k in ACTS.values()}})
                row[key] += int(dv.get("value") or 0)
    return dict(sorted(days.items()))


def series(days: int = 90, today: date | None = None, fetch=None) -> dict[str, dict[str, int]]:
    end = (today or date.today()) - timedelta(days=LAG)
    start = end - timedelta(days=max(14, min(int(days), 540)) - 1)
    fetch = fetch or (lambda q: gapi.call("GET", f"{API}/locations/{location()}:fetchMultiDailyMetricsTimeSeries", "gbp", params=q))
    return parse(fetch(_range(start, end)))


def _sum(days: dict, keys: list[str]) -> dict[str, int]:
    out = {"seen": 0, **{k: 0 for k in ACTS.values()}}
    for k in keys:
        for m, v in days.get(k, {}).items():
            out[m] += v
    return out


def around_posts(days: dict[str, dict[str, int]], post_days: list[str]) -> list[dict]:
    """For each update day with a full week of numbers on both sides: the 7 days before against the 7 from it."""
    have = set(days)
    out = []
    for p in sorted(set(post_days)):
        d0 = date.fromisoformat(p)
        before = [(d0 - timedelta(days=i)).isoformat() for i in range(1, WINDOW + 1)]
        after = [(d0 + timedelta(days=i)).isoformat() for i in range(WINDOW)]
        if not (set(before) <= have and set(after) <= have):
            continue  # too early or too late for a fair week on each side
        out.append({"day": p, "before": _sum(days, before), "after": _sum(days, after)})
    return out


def _sentence(compared: list[dict]) -> str:
    if not compared:
        return "No update has a full week of numbers on both sides yet."
    b = sum(c["before"]["seen"] for c in compared)
    a = sum(c["after"]["seen"] for c in compared)
    ab = sum(sum(v for k, v in c["before"].items() if k != "seen") for c in compared)
    aa = sum(sum(v for k, v in c["after"].items() if k != "seen") for c in compared)
    n = len(compared)
    if n < 3:
        return f"{n} update{'s' if n > 1 else ''} with a full week each side: too few to say whether updates help (seen {b} → {a})."
    pct = round((a - b) / b * 100) if b else None
    return (f"Over {n} updates, the listing was seen {a} times in the week after against {b} in the week before"
            + (f" ({'+' if pct >= 0 else ''}{pct}%)" if pct is not None else "") + f"; actions {ab} → {aa}. Weeks also differ by season and weather.")


def performance(days: int = 90, today: date | None = None, fetch=None) -> dict:
    """{days: [{day, seen, website, ...}], totals, updates: [{day, before, after}], sentence}."""
    from studio.posting import posts

    d = series(days, today, fetch)
    post_days = sorted({str(p.get("at"))[:10] for p in posts() if p["network"] == "gbp" and p["status"] == "posted" and p.get("at")})
    compared = around_posts(d, post_days)
    totals = _sum(d, list(d))
    return {"days": [{"day": k, **v} for k, v in d.items()], "totals": totals, "updates": compared,
            "updateDays": post_days, "sentence": _sentence(compared)}


def main(argv: list[str]) -> int:
    action = argv[0] if argv else "performance"
    req = json.loads(sys.stdin.read() or "{}")
    try:
        if action == "listings":
            out = {"listings": listings(), "chosen": _saved() or _env() or None}
        elif action == "pick":
            out = save_listing(req.get("location"))
        elif action == "applied":
            out = save_applied(req.get("case") or "", req.get("on") or "", bool(req.get("remove")))
        else:
            out = performance(int(req.get("days") or 90))
    except (ValueError, RuntimeError) as e:
        print(json.dumps({"error": str(e)}, ensure_ascii=False))
        return 1
    print(json.dumps(out, ensure_ascii=False))
    return 0


if __name__ == "__main__":
    raise SystemExit(main(sys.argv[1:]))
