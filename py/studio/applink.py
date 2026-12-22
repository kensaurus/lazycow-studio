"""
FILE: py/studio/applink.py
PURPOSE: A release kit (docs/product-kit.md) from an app's public store page: paste the App Store or Google Play link and
         get the app's name, line, icon and store pictures, with no manifest to write.
OVERVIEW: App Store: Apple's own lookup (itunes.apple.com/lookup), which is JSON. Google Play: the page's structured data
          (its schema.org block) and its screenshot pictures. Only the page the person pasted is read, once.
          A store picture is usually finished artwork: it already has words and a drawn phone. It is marked "art", so the
          video shows it as it is, and no App Store preview is made from it (App Review Guideline 2.3.4: a preview shows
          the app itself).
DEPENDENCIES: none (the download is studio.product's own: https only, public addresses, size-capped)
USAGE: manifest(link, download) -> a kit manifest, or None when the link is not a store page
"""
from __future__ import annotations

import html
import json
import re
import urllib.parse

MAX_PICTURES = 8
MAX_PAGE = 6 * 1024 * 1024
APPLE_HOSTS = {"apps.apple.com", "itunes.apple.com"}
JA = {"cta": "今すぐダウンロード", "labels": {"before": "以前", "after": "現在", "news": "新機能"}}


class LinkError(ValueError):
    pass


def parse(link: str) -> dict | None:
    """{"store": "app-store" | "google-play", "id", "country", "lang"} for a store page's link, else None."""
    u = urllib.parse.urlsplit(str(link or "").strip())
    host, q = (u.hostname or "").lower(), urllib.parse.parse_qs(u.query)
    if u.scheme != "https":
        return None
    if host in APPLE_HOSTS:
        m = re.search(r"/id(\d{5,12})(?:/|$)", u.path)
        if not m:
            return None
        c = re.match(r"^/([a-z]{2})/", u.path)
        country = c.group(1) if c else "us"
        return {"store": "app-store", "id": m.group(1), "country": country, "lang": "ja" if country == "jp" else ""}
    if host == "play.google.com" and u.path.rstrip("/") == "/store/apps/details":
        app = (q.get("id") or [""])[0]
        if not re.match(r"^[A-Za-z][\w]*(\.[A-Za-z][\w]*)+$", app):
            return None
        lang = (q.get("hl") or ["en"])[0].split("-")[0].split("_")[0].lower()
        return {"store": "google-play", "id": app, "country": (q.get("gl") or ["us"])[0].lower()[:2], "lang": lang if re.match(r"^[a-z]{2,3}$", lang) else "en"}
    return None


def on_page(raw: bytes) -> str | None:
    """The one app a website links to in a store (its App Store page first), or None when there is none or more than one."""
    text = html.unescape(raw.decode("utf-8", "replace"))
    found: dict[str, dict[str, str]] = {"app-store": {}, "google-play": {}}
    for m in re.finditer(r"https://(?:apps\.apple\.com|itunes\.apple\.com|play\.google\.com)/[^\s\"'<>\\\\)]+", text):
        at = parse(m.group(0))
        if at:
            found[at["store"]].setdefault(at["id"], m.group(0))
    for store in ("app-store", "google-play"):
        if len(found[store]) == 1:
            return next(iter(found[store].values()))
    return None


def split_name(full: str) -> tuple[str, str]:
    """"Cheezu – Disposable Camera" -> ("Cheezu", "Disposable Camera"): stores put the app's line after its name."""
    m = re.match(r"^(.{2,40}?)\s*(?:\s[-–—|·]\s|[:：]\s*)(.{3,})$", full.strip())
    return (m.group(1).strip(), m.group(2).strip()) if m else (full.strip(), "")


def _picture(url: str, i: int, platform: str, device: str) -> dict:
    size = {"phone": (390, 844), "tablet": (820, 1180)}[device]
    return {"id": f"{'tablet-' if device == 'tablet' else ''}store-{i + 1}", "art": True, "after": {"url": url},
            "viewport": {"width": size[0], "height": size[1], "device": device, "platform": platform}}


def _apple(at: dict, download) -> dict:
    ask = {"id": at["id"], "country": at["country"], "entity": "software", **({"lang": "ja_jp"} if at["lang"] == "ja" else {})}
    raw = download("https://itunes.apple.com/lookup?" + urllib.parse.urlencode(ask), MAX_PAGE, "The App Store page")
    try:
        found = [r for r in json.loads(raw.decode("utf-8")).get("results") or [] if r.get("trackName")]
    except (UnicodeDecodeError, ValueError, AttributeError):
        raise LinkError("The App Store did not answer with an app. Try again in a minute.") from None
    if not found:
        raise LinkError(f"The App Store has no app with that link in its \"{at['country']}\" store. Copy the link from the store where the app is on sale.")
    r = found[0]
    # The list gives small pictures; the same address with a bigger box gives the ones the developer uploaded.
    big = lambda u, box: re.sub(r"/\d+x\d+(bb)?\.(jpg|png|webp)$", f"/{box}bb.jpg", str(u))  # noqa: E731
    shots = [_picture(big(u, "1290x2796"), i, "ios", "phone") for i, u in enumerate((r.get("screenshotUrls") or [])[:MAX_PICTURES])]
    if not shots:
        shots = [_picture(big(u, "2064x2752"), i, "ios", "tablet") for i, u in enumerate((r.get("ipadScreenshotUrls") or [])[:MAX_PICTURES])]
    return {"name": r["trackName"], "line": "", "icon": big(r.get("artworkUrl512") or "", "512x512") or None, "shots": shots, "stores": ["app-store"], "about": str(r.get("description") or "")}


def _play(at: dict, download) -> dict:
    ask = urllib.parse.urlencode({"id": at["id"], "hl": at["lang"], "gl": at["country"].upper()})
    page = download(f"https://play.google.com/store/apps/details?{ask}", MAX_PAGE, "The Google Play page").decode("utf-8", "replace")
    app = {}
    for block in re.findall(r'<script[^>]*application/ld\+json[^>]*>(.*?)</script>', page, re.S):
        try:
            d = json.loads(block)
        except ValueError:
            continue
        if isinstance(d, dict) and d.get("@type") == "SoftwareApplication":
            app = d
            break
    if not app.get("name"):
        raise LinkError("Google Play's page did not say which app it is. Drop your screenshots in instead.")
    urls: list[str] = []
    for tag in re.findall(r"<img[^>]*data-screenshot-index[^>]*>|<button[^>]*data-screenshot-index[^>]*>\s*<img[^>]*>", page):
        m = re.search(r'src="(https://play-lh\.googleusercontent\.com/[^"=]+)', tag)
        if m and html.unescape(m.group(1)) not in urls:
            urls.append(html.unescape(m.group(1)))
    icon = str(app.get("image") or "").split("=")[0]
    return {"name": str(app["name"]), "line": str(app.get("description") or ""), "icon": f"{icon}=s512-rj" if icon.startswith("https://") else None,
            "shots": [_picture(f"{u}=w2160-h2160-rj", i, "android", "phone") for i, u in enumerate(urls[:MAX_PICTURES])], "stores": ["google-play"]}


def manifest(link: str, download) -> dict | None:
    """The kit manifest of a store page. download(url, limit, what) -> bytes. None: not a store link."""
    at = parse(link)
    if not at:
        return None
    got = (_apple if at["store"] == "app-store" else _play)(at, download)
    if not got["shots"]:
        raise LinkError("That store page shows no screenshots yet. Drop your own screenshots or a screen recording in instead.")
    name, line = split_name(got["name"])
    kit = {"schema": "lazycow.release-kit", "version": 1, "app": {"name": name, "tagline": line or got["line"], "stores": got["stores"], "about": got.get("about") or got["line"]},
           "brand": {**({"logo": {"url": got["icon"]}} if got["icon"] else {})}, "screens": got["shots"]}
    if at["lang"] == "ja":
        kit["labels"] = JA["labels"]
        kit["brand"]["cta"] = JA["cta"]
    return kit
