"""
FILE: py/studio/visits.py
PURPOSE: Which reels bring people to the website (BL-209). Every link the studio posts carries utm_source=<network>,
         utm_medium=social and utm_campaign=<reel slug> (studio.reels._utm); this module reads the website's own
         analytics for those tags, from whichever tool the project uses.
OVERVIEW: One project, one source (Learn › Where views come from › Website visits; DATA/visits.json):
            umami      GET  {url}/api/websites/{site}/utm/metrics?type=utm_campaign|utm_source  -> [{utm, views}]
                       (self-hosted: url is the instance; Umami Cloud: https://api.umami.is/v1). Bearer token or API key.
            plausible  POST {url}/api/v2/query {site_id, metrics: [visitors, visits], date_range, dimensions:
                       [visit:utm_campaign, visit:utm_source]} -> {results: [{dimensions, metrics}]}. Bearer key.
            ga4        POST https://analyticsdata.googleapis.com/v1beta/properties/{property}:runReport with
                       sessionCampaignName and sessionSource, metrics sessions and keyEvents. A service account (its JSON
                       key pasted in Settings; the account added as a Viewer on the property) signs a JWT for the
                       analytics.readonly scope (Google's server-to-server OAuth flow).
            none       nothing is read (the default).
          by_reel(days) joins the campaigns with the reels this project posted: visits per reel and per network, reels
          posted with a link that brought none, and campaigns that are not a reel (another campaign on the same site).
DEPENDENCIES: studio.config, studio.research (_call: one HTTP request with the studio's TLS and User-Agent),
              cryptography (already used for Bluesky; signs the GA4 JWT), studio.posting (what was posted)
USAGE: python -m studio.visits view|save|reels  (JSON on stdin for save and reels; last stdout line is the answer)
NOTES: The key is kept in this project's data folder and never sent back to the page; view() says only whether one is set.
       Search Console has no campaign dimension, so it cannot answer this; the booking system's own UTM report can.
"""
from __future__ import annotations

import base64
import json
import re
import sys
import time
import urllib.parse
from datetime import datetime, timedelta, timezone

from studio.config import DATA, write_private

SETTINGS = DATA / "visits.json"
SOURCES = ("none", "umami", "plausible", "ga4")
GA4_API = "https://analyticsdata.googleapis.com/v1beta/properties/{p}:runReport"
GA4_SCOPE = "https://www.googleapis.com/auth/analytics.readonly"
UMAMI_CLOUD = "https://api.umami.is/v1"
PLAUSIBLE_CLOUD = "https://plausible.io"
HELP = {
    "umami": "Your Umami address (your own server, or https://api.umami.is/v1 for Umami Cloud), the website's ID (Settings › Websites › Edit in Umami) and an API key (Cloud) or a login token (self-hosted).",
    "plausible": "Your Plausible address (https://plausible.io, or your own server), the site's domain as Plausible shows it, and a Stats API key (Account settings › API keys).",
    "ga4": "The GA4 property ID (Admin › Property details: digits only) and a service account's JSON key. Add the service account's e-mail to the property as a Viewer (Admin › Property access management).",
}


class VisitsError(ValueError):
    pass


def _raw() -> dict:
    try:
        v = json.loads(SETTINGS.read_text(encoding="utf-8"))
        return v if isinstance(v, dict) else {}
    except (OSError, ValueError):
        return {}


def settings() -> dict:
    r = _raw()
    return {"source": r.get("source") if r.get("source") in SOURCES else "none", "url": str(r.get("url") or ""),
            "site": str(r.get("site") or ""), "property": str(r.get("property") or ""), "key": r.get("key") or ""}


def view() -> dict:
    """GET /api/visits/settings: the choice without the key itself."""
    s = settings()
    key = s.pop("key")
    who = key.get("client_email") if isinstance(key, dict) else None
    return {**s, "keySet": bool(key), "account": who, "sources": list(SOURCES), "help": HELP,
            "defaults": {"umami": UMAMI_CLOUD, "plausible": PLAUSIBLE_CLOUD}}


def _url(u: str) -> str:
    u = str(u or "").strip().rstrip("/")
    p = urllib.parse.urlparse(u)
    if p.scheme == "https" and p.netloc or p.scheme == "http" and p.hostname in ("localhost", "127.0.0.1"):
        return u
    raise VisitsError("url: an https:// address (http:// only for this computer)")


def _ga4_key(text) -> dict:
    try:
        k = json.loads(text) if isinstance(text, str) else text
    except ValueError:
        raise VisitsError("key: paste the whole service account JSON file") from None
    if not isinstance(k, dict) or k.get("type") != "service_account" or not k.get("client_email") or "PRIVATE KEY" not in str(k.get("private_key")):
        raise VisitsError("key: this is not a service account JSON key (it needs type, client_email and private_key)")
    return {"client_email": k["client_email"], "private_key": k["private_key"], "token_uri": k.get("token_uri") or "https://oauth2.googleapis.com/token"}


def save_settings(req: dict) -> dict:
    """POST /api/visits/settings: only the keys sent change. A new source keeps nothing of the old one's site or key."""
    cur = settings()
    if "source" in req:
        if req["source"] not in SOURCES:
            raise VisitsError(f"source: one of {', '.join(SOURCES)}")
        if req["source"] != cur["source"]:
            cur = {"source": req["source"], "url": "", "site": "", "property": "", "key": ""}
    if "url" in req:
        old, cur["url"] = cur["url"], _url(req["url"]) if str(req["url"] or "").strip() else ""
        if old and urllib.parse.urlsplit(old)[:2] != urllib.parse.urlsplit(cur["url"])[:2] and cur["source"] != "ga4":
            cur["key"] = ""  # another server never gets the old one's key
    if "site" in req:
        site = str(req["site"] or "").strip()
        if site and not re.fullmatch(r"[A-Za-z0-9._:-]{1,120}", site):
            raise VisitsError("site: the website ID (Umami) or the domain (Plausible), as the tool shows it")
        cur["site"] = site
    if "property" in req:
        prop = str(req["property"] or "").strip().removeprefix("properties/")
        if prop and not prop.isdigit():
            raise VisitsError("property: the GA4 property ID, digits only")
        cur["property"] = prop
    if "key" in req:
        k = req["key"]
        cur["key"] = "" if not k else _ga4_key(k) if cur["source"] == "ga4" else str(k).replace("\n", "").strip()[:500]
    write_private(SETTINGS, json.dumps(cur, ensure_ascii=False, indent=2) + "\n")
    return view()


# ---------- reading one source ----------

def _http(method: str, url: str, *, body: dict | bytes | None = None, headers: dict | None = None):
    from studio.research import _call

    data = body if isinstance(body, bytes) or body is None else json.dumps(body).encode()
    h = {"Accept": "application/json", **({"Content-Type": "application/json"} if isinstance(body, dict) else {}), **(headers or {})}
    try:
        status, _, raw = _call(method, url, data=data, headers=h, timeout=30)
    except OSError as e:
        raise VisitsError(f"could not reach {urllib.parse.urlparse(url).netloc}: {e}") from None
    try:
        v = json.loads(raw.decode("utf-8") or "null")
    except (ValueError, UnicodeDecodeError):
        v = None
    if status >= 400:
        msg = (v or {}).get("error") if isinstance(v, dict) else None
        msg = msg.get("message") if isinstance(msg, dict) else msg
        hint = " Check the key." if status in (401, 403) else " Check the website ID or property." if status == 404 else ""
        raise VisitsError(f"{urllib.parse.urlparse(url).netloc} answered {status}: {msg or 'no reason given'}.{hint}")
    return v


def _need(s: dict, *keys: str) -> None:
    missing = [k for k in keys if not s.get(k)]
    if missing:
        raise VisitsError(f"Website visits: {', '.join(missing)} not set yet (Learn › Where views come from › Website visits)")


UMAMI_SOURCES = 20  # one call per network that sent visits (utm_source), the busiest first


def _umami(s: dict, since: datetime, until: datetime) -> list[dict]:
    """Umami counts one UTM field at a time; its utmSource filter splits the campaigns by network (docs.umami.is,
    GET /api/websites/{id}/utm/metrics, read 2 Dec 2026): the sources first, then the campaigns of each."""
    _need(s, "url", "site", "key")
    q = lambda t, **f: f"{s['url']}/api/websites/{urllib.parse.quote(s['site'])}/utm/metrics?" + urllib.parse.urlencode(
        {"startAt": int(since.timestamp() * 1000), "endAt": int(until.timestamp() * 1000), "type": t, **f})
    h = {"Authorization": f"Bearer {s['key']}"}
    rows = lambda got: [r for r in (got or []) if isinstance(r, dict) and r.get("utm")]
    sources = sorted(rows(_http("GET", q("utm_source"), headers=h)), key=lambda r: -int(r.get("views") or 0))[:UMAMI_SOURCES]
    out = []
    for src in sources:
        for r in rows(_http("GET", q("utm_campaign", utmSource=src["utm"]), headers=h)):
            out.append({"campaign": str(r["utm"]), "network": str(src["utm"]), "visits": int(r.get("views") or 0)})
    if not sources:  # links without utm_source (older posts): campaigns alone, as before
        out = [{"campaign": str(r["utm"]), "network": None, "visits": int(r.get("views") or 0)} for r in rows(_http("GET", q("utm_campaign"), headers=h))]
    return out


def _plausible(s: dict, since: datetime, until: datetime) -> list[dict]:
    _need(s, "site", "key")
    body = {"site_id": s["site"], "metrics": ["visitors", "visits"], "date_range": [since.date().isoformat(), until.date().isoformat()],
            "dimensions": ["visit:utm_campaign", "visit:utm_source"]}
    v = _http("POST", f"{s['url'] or PLAUSIBLE_CLOUD}/api/v2/query", body=body, headers={"Authorization": f"Bearer {s['key']}"}) or {}
    return [{"campaign": str(r["dimensions"][0] or ""), "network": str(r["dimensions"][1] or "") or None, "visitors": int(r["metrics"][0] or 0),
             "visits": int(r["metrics"][1] or 0)} for r in v.get("results") or [] if len(r.get("dimensions") or []) == 2]


def _b64(b: bytes) -> str:
    return base64.urlsafe_b64encode(b).rstrip(b"=").decode()


def ga4_assertion(key: dict, now: float | None = None) -> str:
    """The signed JWT a service account trades for an access token (RS256, one hour, analytics.readonly)."""
    from cryptography.hazmat.primitives import hashes, serialization
    from cryptography.hazmat.primitives.asymmetric import padding

    iat = int(now or time.time())
    head = _b64(json.dumps({"alg": "RS256", "typ": "JWT"}).encode())
    claims = _b64(json.dumps({"iss": key["client_email"], "scope": GA4_SCOPE, "aud": key["token_uri"], "iat": iat, "exp": iat + 3600}).encode())
    pk = serialization.load_pem_private_key(key["private_key"].encode(), password=None)
    sig = pk.sign(f"{head}.{claims}".encode(), padding.PKCS1v15(), hashes.SHA256())
    return f"{head}.{claims}.{_b64(sig)}"


def _ga4(s: dict, since: datetime, until: datetime) -> list[dict]:
    _need(s, "property", "key")
    form = urllib.parse.urlencode({"grant_type": "urn:ietf:params:oauth:grant-type:jwt-bearer", "assertion": ga4_assertion(s["key"])}).encode()
    tok = (_http("POST", s["key"]["token_uri"], body=form, headers={"Content-Type": "application/x-www-form-urlencoded"}) or {}).get("access_token")
    if not tok:
        raise VisitsError("Google gave no access token for this service account")
    body = {"dateRanges": [{"startDate": since.date().isoformat(), "endDate": until.date().isoformat()}],
            "dimensions": [{"name": "sessionCampaignName"}, {"name": "sessionSource"}], "metrics": [{"name": "sessions"}, {"name": "keyEvents"}],
            "limit": 10000}
    v = _http("POST", GA4_API.format(p=s["property"]), body=body, headers={"Authorization": f"Bearer {tok}"}) or {}
    out = []
    for r in v.get("rows") or []:
        d, m = [x.get("value") for x in r.get("dimensionValues") or []], [x.get("value") for x in r.get("metricValues") or []]
        if len(d) == 2 and len(m) == 2 and d[0] not in ("(not set)", "(direct)", "(organic)", "(referral)"):
            out.append({"campaign": d[0], "network": d[1] or None, "visits": int(float(m[0] or 0)), "keyEvents": int(float(m[1] or 0))})
    return out


READERS = {"umami": _umami, "plausible": _plausible, "ga4": _ga4}


def campaigns(days: int = 30, s: dict | None = None) -> list[dict]:
    s = s or settings()
    if s["source"] == "none":
        raise VisitsError("Website visits are off: choose where your website counts visits (Learn › Where views come from › Website visits)")
    until = datetime.now(timezone.utc)
    return READERS[s["source"]](s, until - timedelta(days=max(1, min(365, int(days)))), until)


def by_reel(days: int = 30, s: dict | None = None) -> dict:
    """GET /api/visits/reels: visits per reel (its campaign) and per network, against what this project posted."""
    from studio import posting

    s = s or settings()
    rows = campaigns(days, s)
    since = datetime.now(timezone.utc) - timedelta(days=days)
    posted = {p["slug"] for p in posting.posts() if p["status"] == "posted" and (posting.aware(p.get("at")) or since) >= since}
    reels: dict[str, dict] = {}
    other = []
    for r in rows:
        if r["campaign"] not in posted:  # another campaign on the same site, or a reel posted before the window
            other.append(r)
            continue
        e = reels.setdefault(r["campaign"], {"slug": r["campaign"], "visits": 0, "keyEvents": 0, "networks": {}})
        e["visits"] += r["visits"]
        e["keyEvents"] += r.get("keyEvents", 0)
        if r.get("network"):
            e["networks"][r["network"]] = e["networks"].get(r["network"], 0) + r["visits"]
    ranked = sorted(reels.values(), key=lambda e: -e["visits"])
    none = sorted(set(posted) - set(reels))
    total = sum(e["visits"] for e in ranked)
    lead = (f"{total} visit{'s' if total != 1 else ''} in {days} days came from {len(ranked)} reel{'s' if len(ranked) != 1 else ''}"
            + (f"; the most from {ranked[0]['slug']} ({ranked[0]['visits']})." if ranked else ".")
            + (f" {len(none)} posted reel{'s' if len(none) != 1 else ''} brought none." if none else ""))
    return {"source": s["source"], "days": days, "total": total, "reels": ranked, "none": none, "other": other[:50],
            "byNetwork": True, "sentence": lead}


def main(argv: list[str]) -> int:
    action = argv[0] if argv else "view"
    req = json.loads(sys.stdin.read() or "{}") if action in ("save", "reels", "test") else {}
    try:
        if action == "view":
            out = view()
        elif action == "save":
            out = save_settings(req)
        elif action == "reels":
            out = by_reel(int(req.get("days") or 30))
        elif action == "test":  # Settings › "Check": one read of the last 7 days
            rows = campaigns(7)
            out = {"ok": True, "campaigns": len(rows), "visits": sum(r["visits"] for r in rows)}
        else:
            raise VisitsError(f"unknown action {action}")
        print(json.dumps(out, ensure_ascii=False))
        return 0
    except VisitsError as e:
        print(json.dumps({"error": str(e)}, ensure_ascii=False))
        return 1


if __name__ == "__main__":
    raise SystemExit(main(sys.argv[1:]))
