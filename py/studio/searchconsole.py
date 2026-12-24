"""
OVERVIEW: What people searched on Google before they found the project's website (BL-253), from its own Search Console:
          the top queries for web search and for video search over the last days, with clicks, impressions, the share
          that clicked and the average position. Search Console has no campaign dimension, so it cannot say which reel
          brought a visit (that is studio.visits); it says which words the site is found by, for titles and captions.
          Read-only, with the main Google sign-in plus the Search Console permission (studio.gapi).
DEPENDENCIES: studio.gapi, studio.brand
NAMED EXPORTS: sites, pick_site, queries, main
PHASE: Research › For your website; GET /api/site/searches; MCP website_searches
"""
from __future__ import annotations

import json
import sys
import urllib.parse
from datetime import date, timedelta

from studio import gapi

API = "https://www.googleapis.com/webmasters/v3"
TYPES = ("web", "video")


def sites() -> list[str]:
    """The Search Console properties this Google account can read (siteUrl: "https://host/" or "sc-domain:host")."""
    got = gapi.call("GET", f"{API}/sites", "search")
    return [s["siteUrl"] for s in got.get("siteEntry") or [] if s.get("permissionLevel") != "siteUnverifiedUser"]


def pick_site(link: str, have: list[str]) -> str | None:
    """The property for the project's website link: the domain property first, then the URL-prefix one."""
    host = urllib.parse.urlparse(link).hostname or ""
    bare = host.removeprefix("www.")
    for want in (f"sc-domain:{bare}", f"https://{host}/", f"https://www.{bare}/", f"http://{host}/"):
        if want in have:
            return want
    return next((s for s in have if bare and bare in s), None)


def queries(days: int = 28, kind: str = "web", limit: int = 25, site: str | None = None) -> dict:
    """{site, kind, days, rows: [{query, clicks, impressions, ctr, position}], sentence, chance, next}. Search Console's
    numbers are about 2 days behind, so the window ends 2 days ago. `chance` is the search shown most often while few
    of the people who saw it clicked (see chance()); `next` says it in one line."""
    from studio.brand import brand

    if kind not in TYPES:
        raise ValueError("kind: web or video")
    days = max(1, min(int(days), 480))
    if not site:
        link = brand().get("link") or ""
        if not link:
            raise ValueError("Add the website link first (Settings › General › This project).")
        site = pick_site(link, sites())
        if not site:
            raise ValueError(f"Search Console has no property for {link}: add the site in Search Console with this Google account.")
    end = date.today() - timedelta(days=2)
    body = {"startDate": (end - timedelta(days=days - 1)).isoformat(), "endDate": end.isoformat(), "dimensions": ["query"],
            "type": kind, "rowLimit": max(1, min(int(limit), 100))}
    got = gapi.call("POST", f"{API}/sites/{urllib.parse.quote(site, safe='')}/searchAnalytics/query", "search", body=body)
    rows = [{"query": r["keys"][0], "clicks": int(r.get("clicks", 0)), "impressions": int(r.get("impressions", 0)),
             "ctr": round(float(r.get("ctr", 0)), 4), "position": round(float(r.get("position", 0)), 1)} for r in got.get("rows") or []]
    clicks = sum(r["clicks"] for r in rows)
    sentence = (f"{len(rows)} searches found the site in {kind} search over {days} days ({clicks} clicks among them); the top: \"{rows[0]['query']}\"."
                if rows else f"No {kind} searches found the site in the last {days} days (or too few for Google to show).")
    best = chance(rows)
    nxt = (f"Worth a reel or a page: \"{best['query']}\" was shown {best['impressions']} times but clicked {best['clicks']}"
           f" (place {best['position']:g}). Something made for that search can win those clicks." if best else "")
    return {"site": site, "kind": kind, "days": days, "rows": rows, "sentence": sentence, "chance": best, "next": nxt}


def chance(rows: list[dict], min_shown: int = 50) -> dict | None:
    """The search worth making something for: shown at least `min_shown` times, on Google's first two pages (place 3-20,
    not already on top), and clicked at under the site's own rate. The one shown most often wins."""
    shown = sum(r["impressions"] for r in rows)
    if not shown:
        return None
    rate = sum(r["clicks"] for r in rows) / shown
    fit = [r for r in rows if r["impressions"] >= min_shown and 3 <= r["position"] <= 20 and r["ctr"] < rate]
    return max(fit, key=lambda r: r["impressions"], default=None)


def main(argv: list[str]) -> int:
    req = json.loads(sys.stdin.read() or "{}")
    try:
        out = queries(int(req.get("days") or 28), str(req.get("kind") or "web"))
    except (ValueError, RuntimeError) as e:  # gapi.NotAllowed is a RuntimeError
        print(json.dumps({"error": str(e)}, ensure_ascii=False))
        return 1
    print(json.dumps(out, ensure_ascii=False))
    return 0


if __name__ == "__main__":
    raise SystemExit(main(sys.argv[1:]))
