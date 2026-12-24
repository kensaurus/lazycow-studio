"""
OVERVIEW: Short links through the project's own Shlink server (BL-249; shlink.io, self-hosted, MIT). When it is set up
          and on, every tagged link in a post text (one with utm_source=, as studio.reels._utm writes it) becomes a
          short link for that reel on that network, made once (findIfExists) and tagged lazycow, the network and the reel.
          Shlink counts each click itself, bots apart, so a reel's clicks are known even on networks whose links the
          website's analytics never sees (a link in a LINE message, a Pin opened in the app). visits() reads them back,
          with the clicks in the first day and the first week after each post.
          Shlink REST v3 (shlink-js-sdk ShlinkApiClient, read 2 Dec 2026): POST /rest/v3/short-urls {longUrl, tags,
          findIfExists}; GET /rest/v3/short-urls?tags[]=..; GET /rest/v3/short-urls/{code}/visits?excludeBots=true;
          header X-Api-Key. Not set up, or the server unreachable: the long link stays. A build never fails on it.
DEPENDENCIES: studio.config (DATA), studio.research (_call), studio.posting (posts, for the checkpoints)
NAMED EXPORTS: settings, view, save_settings, shorten_text, visits, main
PHASE: Learn › Where views come from › Short links; GET/POST /api/shortlinks, GET /api/shortlinks/visits; MCP short_link_clicks
"""
from __future__ import annotations

import json
import re
import sys
import urllib.parse
from datetime import datetime, timedelta

from studio.config import DATA, write_private

SETTINGS = DATA / "shortlinks.json"
TAG = "lazycow"
NET = {"youtube": "youtube-shorts", "instagram-story": "instagram"}  # posting network -> the channel a post text is written for
URL_RX = re.compile(r"https?://[^\s<>\"')\]]+")


class ShortError(ValueError):
    pass


def _raw() -> dict:
    try:
        v = json.loads(SETTINGS.read_text(encoding="utf-8"))
        return v if isinstance(v, dict) else {}
    except (OSError, ValueError):
        return {}


def settings() -> dict:
    r = _raw()
    return {"on": bool(r.get("on")), "url": str(r.get("url") or ""), "key": str(r.get("key") or "")}


def view() -> dict:
    """The settings without the key itself."""
    s = settings()
    return {"on": s["on"], "url": s["url"], "keySet": bool(s["key"]), "ready": bool(s["on"] and s["url"] and s["key"])}


def save_settings(req: dict) -> dict:
    cur = settings()
    if "url" in req:
        u = str(req["url"] or "").strip().rstrip("/")
        p = urllib.parse.urlparse(u)
        if u and not (p.scheme == "https" and p.netloc or p.scheme == "http" and p.hostname in ("localhost", "127.0.0.1")):
            raise ShortError("url: your Shlink server's https:// address (http:// only for this computer)")
        if cur["url"] and urllib.parse.urlparse(cur["url"])[:2] != p[:2]:
            cur["key"] = ""  # another server never gets the old one's key
        cur["url"] = u
    if "key" in req:
        cur["key"] = str(req["key"] or "").strip()[:200]
    if "on" in req:
        if req["on"] and not (cur["url"] and cur["key"]):
            raise ShortError("Add the Shlink address and its API key first.")
        cur["on"] = bool(req["on"])
    write_private(SETTINGS, json.dumps(cur, ensure_ascii=False, indent=2) + "\n")
    return view()


def _http(method: str, path: str, s: dict, body: dict | None = None, query: list | None = None, call=None):
    from studio.research import _call

    call = call or _call
    url = f"{s['url']}/rest/v3{path}" + (f"?{urllib.parse.urlencode(query, doseq=True)}" if query else "")
    h = {"X-Api-Key": s["key"], "Accept": "application/json", **({"Content-Type": "application/json"} if body else {})}
    try:
        status, _, raw = call(method, url, data=json.dumps(body).encode() if body else None, headers=h, timeout=20)
    except OSError as e:
        raise ShortError(f"could not reach {urllib.parse.urlparse(url).netloc}: {e}") from None
    try:
        v = json.loads((raw or b"").decode("utf-8") or "null")
    except (ValueError, UnicodeDecodeError):
        v = None
    if status >= 400:
        detail = (v or {}).get("detail") or (v or {}).get("title") if isinstance(v, dict) else None
        raise ShortError(f"Shlink answered {status}: {detail or 'no reason given'}{' (check the API key)' if status in (401, 403) else ''}")
    return v


def _tags(network: str, slug: str) -> list[str]:
    clean = lambda t: re.sub(r"[^a-z0-9-]+", "-", t.lower()).strip("-")[:60]
    return [TAG, f"net-{clean(network)}", f"reel-{clean(slug)}"]


def shorten_text(text: str, network: str, slug: str, s: dict | None = None, call=None) -> str:
    """The text with each tagged link (utm_source=...) replaced by its short link. Anything goes wrong: the text as it
    was."""
    s = s or settings()
    if not (s["on"] and s["url"] and s["key"]):
        return text
    out, cache = text, {}
    for long in dict.fromkeys(m.group(0).rstrip(".,;:!?。、") for m in URL_RX.finditer(text)):
        if "utm_source=" not in long or long.startswith(s["url"]):
            continue
        try:
            got = _http("POST", "/short-urls", s, {"longUrl": long, "tags": _tags(network, slug), "findIfExists": True}, call=call)
            short = (got or {}).get("shortUrl")
        except ShortError:
            return text  # the server is down or refuses: post the long links, all of them, as before
        if short:
            cache[long] = short
    for long, short in cache.items():
        out = out.replace(long, short)
    return out


def _when(v: str | None) -> datetime | None:
    try:
        return datetime.fromisoformat(str(v).replace("Z", "+00:00"))
    except (TypeError, ValueError):
        return None


def _host(referer) -> str:
    """The referring site's host without www, or "none" when the click carried no referrer."""
    host = urllib.parse.urlsplit(str(referer or "")).hostname or ""
    return host.removeprefix("www.") or "none"


def _top(values, n: int = 3) -> list[dict]:
    """[{name, clicks}] for the n most common non-empty values."""
    from collections import Counter

    return [{"name": k, "clicks": c} for k, c in Counter(v for v in values if v).most_common(n)]


def visits(limit: int = 60, s: dict | None = None, call=None) -> dict:
    """{links: [{reel, network, short, clicks, day1, week1, from, countries}], byReel: [{reel, clicks}], sentence}. clicks
    are Shlink's non-bot visits; day1 and week1 count from the reel's post on that network (when the studio posted it),
    worked out from the visit dates each time rather than stored. from: the top referring sites ("none" when the app
    sent no referrer, as LINE and most in-app browsers do); countries: the top countries Shlink's GeoLite lookup gave."""
    from studio.posting import posts

    s = s or settings()
    if not (s["url"] and s["key"]):
        raise ShortError("Short links are not set up: add your Shlink address and API key (Learn › Where views come from › Short links).")
    got = _http("GET", "/short-urls", s, query=[("tags[]", TAG), ("itemsPerPage", str(max(1, min(limit, 200)))), ("orderBy", "dateCreated-DESC")], call=call)
    items = ((got or {}).get("shortUrls") or {}).get("data") or []
    posted = {(p["slug"], NET.get(p["network"], p["network"])): _when(p.get("at")) for p in posts() if p["status"] == "posted"}
    links = []
    for it in items:
        tags = it.get("tags") or []
        net = next((t[4:] for t in tags if t.startswith("net-")), "")
        reel = next((t[5:] for t in tags if t.startswith("reel-")), "")
        clicks = int(((it.get("visitsSummary") or {}).get("nonBots")) or 0)
        row = {"reel": reel, "network": net, "short": it.get("shortUrl"), "clicks": clicks, "day1": None, "week1": None,
               "from": [], "countries": []}
        at = posted.get((reel, net))
        if clicks:
            v = _http("GET", f"/short-urls/{urllib.parse.quote(str(it.get('shortCode')))}/visits", s,
                      query=[("excludeBots", "true"), ("itemsPerPage", "5000")], call=call)
            data = ((v or {}).get("visits") or {}).get("data") or []
            row["from"] = _top(_host(x.get("referer")) for x in data)
            row["countries"] = _top(((x.get("visitLocation") or {}).get("countryName") or "") for x in data if x.get("visitLocation"))
            if at:
                dates = [d for d in (_when(x.get("date")) for x in data) if d]
                if at.tzinfo is None:
                    at = at.astimezone()
                row["day1"] = sum(1 for d in dates if at <= d < at + timedelta(days=1))
                row["week1"] = sum(1 for d in dates if at <= d < at + timedelta(days=7))
        elif at:
            row["day1"] = row["week1"] = 0
        links.append(row)
    by: dict[str, int] = {}
    for r in links:
        by[r["reel"]] = by.get(r["reel"], 0) + r["clicks"]
    by_reel = sorted(({"reel": k, "clicks": v} for k, v in by.items()), key=lambda r: -r["clicks"])
    total = sum(by.values())
    sentence = (f"{total} clicks on {len(links)} short links; the most: {by_reel[0]['reel']} ({by_reel[0]['clicks']})." if total
                else f"{len(links)} short links, no clicks yet." if links else "No short links made yet: they are made when a reel's posts are written.")
    return {"links": links, "byReel": by_reel, "sentence": sentence}


def main(argv: list[str]) -> int:
    action = argv[0] if argv else "view"
    req = json.loads(sys.stdin.read() or "{}")
    try:
        out = view() if action == "view" else save_settings(req) if action == "save" else visits() if action == "visits" else None
        if out is None:
            raise ShortError(f"unknown action {action}")
    except ShortError as e:
        print(json.dumps({"error": str(e)}, ensure_ascii=False))
        return 1
    print(json.dumps(out, ensure_ascii=False))
    return 0


if __name__ == "__main__":
    raise SystemExit(main(sys.argv[1:]))
