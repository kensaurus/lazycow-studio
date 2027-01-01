"""
OVERVIEW: Snippets for the project's own website (BL-253), to paste in, not posted anywhere. For each reel that is out on
          YouTube: the embed code and its schema.org VideoObject JSON-LD (name, description, thumbnail, upload date,
          duration, embed address), which search engines read to show a video result for the page it sits on. And an
          llms.txt draft (llmstxt.org: a Markdown file at the site's root that tells AI assistants what the place is),
          built from the project's own name and link, its fact registry (each fact with its source) and its videos.
          Nothing is invented: a field the studio does not know is left out. speed() runs Lighthouse on the home and
          booking pages through Google's PageSpeed Insights API v5 (mobile): the four scores, the loading numbers and
          the fixes worth most. Google gives that API no quota without a key (429, limit 0, probed 2 Dec 2026), so it
          uses the person's own free key (PAGESPEED_API_KEY in .env, saved from Research › For your website).
DEPENDENCIES: studio.posting (posts), studio.youtube (metadata), studio.media (probe_video), studio.brand, studio.facts
NAMED EXPORTS: video_object, videos, llms_txt, speed, main
PHASE: Research › For your website; GET /api/site/videos, GET /api/site/llms; MCP website_snippets
"""
from __future__ import annotations

import html
import json
import re
import sys
from datetime import datetime

YT_ID = re.compile(r"^[A-Za-z0-9_-]{11}$")


def _iso_duration(seconds: float | None) -> str | None:
    if not seconds or seconds <= 0:
        return None
    s = round(seconds)
    m, s = divmod(s, 60)
    return f"PT{m}M{s}S" if m else f"PT{s}S"


def _upload_date(at: str | None) -> str | None:
    """The post's time with its offset (ISO 8601), as schema.org asks; a time with no offset is left out."""
    try:
        t = datetime.fromisoformat(str(at))
    except (TypeError, ValueError):
        return None
    return t.isoformat() if t.tzinfo else None


def plain_description(text: str, limit: int = 300) -> str:
    """What the video is, for a website and Google's video result: the post text without what only works on YouTube
    (hashtags, links, "Music:" credits, @handles), cut at a sentence end within `limit` characters."""
    keep = []
    for line in str(text or "").splitlines():
        line = re.sub(r"https?://\S+|(?<!\w)[#＃@]\S+", "", line).strip(" ・-:：|")
        if not line or re.match(r"(?i)(music|♪|bgm)\s*[:：]", line):
            continue
        keep.append(line)
    out = re.sub(r"\s+", " ", " ".join(keep)).strip()
    if len(out) <= limit:
        return out
    cut = max(out.rfind(end, 0, limit) for end in ("。", ". ", "！", "？", "! ", "? "))
    return out[: cut + 1].strip() if cut > limit // 3 else out[:limit].rstrip() + "…"


def video_object(row: dict, title: str, description: str, seconds: float | None) -> dict:
    """schema.org VideoObject for one YouTube upload (row: a posts row with remote_id and at)."""
    vid = str(row.get("remote_id") or "")
    if not YT_ID.match(vid):
        raise ValueError(f"not a YouTube video id: {vid!r}")
    obj = {"@context": "https://schema.org", "@type": "VideoObject", "name": title[:100],
           "description": (description or title).strip()[:500],
           "thumbnailUrl": [f"https://i.ytimg.com/vi/{vid}/hqdefault.jpg"],
           "embedUrl": f"https://www.youtube.com/embed/{vid}"}
    when, dur = _upload_date(row.get("at")), _iso_duration(seconds)
    if when:
        obj["uploadDate"] = when
    if dur:
        obj["duration"] = dur
    return obj


def _snippet(obj: dict, vertical: bool) -> str:
    """The embed and its JSON-LD, ready to paste into one page. A Short is drawn tall (9:16)."""
    w, h = (315, 560) if vertical else (560, 315)
    ld = json.dumps(obj, ensure_ascii=False, indent=1).replace("</", "<\\/")  # never closes the script tag early
    return (f'<iframe width="{w}" height="{h}" src="{obj["embedUrl"]}" title="{html.escape(obj["name"], quote=True)}" '
            'loading="lazy" allow="accelerometer; encrypted-media; gyroscope; picture-in-picture" allowfullscreen></iframe>\n'
            f'<script type="application/ld+json">\n{ld}\n</script>')


def videos(limit: int = 50) -> list[dict]:
    """Every reel out on YouTube (posted, newest first): {slug, url, title, jsonld, snippet}."""
    from studio import youtube
    from studio.media import probe_video
    from studio.posting import posts

    rows = [p for p in posts() if p["network"] == "youtube" and p["status"] == "posted" and YT_ID.match(str(p.get("remote_id") or ""))]
    rows.sort(key=lambda p: str(p.get("at") or ""), reverse=True)
    out = []
    for row in rows[:limit]:
        try:
            meta = youtube.metadata(row["slug"])
        except (OSError, KeyError, IndexError):
            meta = {"title": row["slug"], "description": "", "video": None}  # its post text is gone: the slug stands in
        seconds = (probe_video(meta["video"]).get("duration") if meta.get("video") else None)
        desc = plain_description(meta.get("description") or "")
        obj = video_object(row, meta["title"], desc, seconds)
        out.append({"slug": row["slug"], "url": row.get("url"), "title": meta["title"], "jsonld": obj,
                    "snippet": _snippet(obj, vertical="/shorts/" in str(row.get("url") or ""))})
    return out


def llms_txt(vids: list[dict] | None = None) -> dict:
    """{text, facts, videos, missing}: an llms.txt draft. The name and the project's one line about itself (brand
    "about") come first, then the project's facts with their sources, then its videos. `missing` says what would make it better."""
    from studio.brand import brand
    from studio.facts import expired, registry

    b = brand()
    name = b.get("nameEn") or b.get("name") or ""
    missing = []
    if not name:
        missing.append("the project's name (Settings › General › This project)")
    if not b.get("link"):
        missing.append("the website link (Settings › General › This project)")
    facts = [f for f in registry().values() if not expired(f)]
    if not facts:
        missing.append("facts with sources (the fact registry, Words › Facts)")
    vids = videos() if vids is None else vids
    lines = [f"# {name or 'This project'}", ""]
    both = f"{b['nameEn']} ({b['name']})" if b.get("name") and b.get("nameEn") and b["name"] != b["nameEn"] else ""
    if b.get("about"):  # llms.txt's own opening line: what the place is, as the person wrote it
        lines += [f"> {b['about']}", "", *([both, ""] if both else [])]
    elif both:
        lines += [f"> {both}", ""]
    if b.get("link"):
        lines += [f"Website: {b['link'].split('?')[0]}", ""]
    if facts:
        lines += ["## Facts", ""]
        for f in facts:
            text = (f.get("en") or f.get("ja") or "").strip()
            src = f.get("source") or {}
            if not text:
                continue
            lines.append(f"- {text}" + (f" (source: [{src.get('title') or src.get('publisher') or 'source'}]({src['url']}))" if src.get("url") else ""))
        lines.append("")
    if vids:
        lines += ["## Videos", ""]
        lines += [f"- [{v['title']}]({v['url']})" for v in vids[:30] if v.get("url")]
        lines.append("")
    return {"text": "\n".join(lines).rstrip() + "\n", "facts": len(facts), "videos": len(vids), "missing": missing}


PSI = "https://www.googleapis.com/pagespeedonline/v5/runPagespeed"
CATEGORIES = ("performance", "accessibility", "best-practices", "seo")
NO_KEY = ("Google runs page checks only with a key now: in your Google Cloud project open APIs & Services › Library, enable"
          " PageSpeed Insights API, then Credentials › Create credentials › API key, and paste it here. It is free.")


def read_psi(got: dict) -> dict:
    """{scores: {category: 0..100}, numbers: {lcp, cls, tbt}, fixes: [{title, ms}]} from one PageSpeed answer."""
    lr = got.get("lighthouseResult") or {}
    a = lr.get("audits") or {}
    scores = {k: round(float(v["score"]) * 100) for k, v in (lr.get("categories") or {}).items() if v.get("score") is not None}
    numbers = {n: (a.get(k) or {}).get("displayValue") for n, k in (("lcp", "largest-contentful-paint"), ("cls", "cumulative-layout-shift"), ("tbt", "total-blocking-time"))}
    fixes = sorted(({"title": v.get("title"), "ms": int((v.get("details") or {}).get("overallSavingsMs") or 0)} for v in a.values()
                    if (v.get("details") or {}).get("type") == "opportunity" and (v.get("score") if v.get("score") is not None else 1) < 0.9),
                   key=lambda f: -f["ms"])
    return {"scores": scores, "numbers": numbers, "fixes": [f for f in fixes if f["ms"] >= 100][:5]}


def speed(urls: list[str] | None = None, key: str | None = None, call=None) -> dict:
    """{pages: [{url, scores, numbers, fixes} | {url, error}], sentence}: the home page and the booking page by default."""
    import urllib.parse

    from studio.research import _call, approved_facts

    if key is None:  # .env first (what the page saves), read fresh each call; the shell's value only as the fallback
        from studio.config import computer_key
        from studio.research import ROOT, _parse_env, own_dir

        key = next((v for v in (_parse_env(f).get("PAGESPEED_API_KEY", "").strip() for f in (own_dir(ROOT) / ".env", own_dir(ROOT) / ".env.local")) if v),
                   computer_key("PAGESPEED_API_KEY"))
    if not key:
        raise ValueError(NO_KEY)
    if not urls:
        f = approved_facts()
        urls = [u for u in dict.fromkeys([f.get("site"), f.get("booking")]) if u]
    if not urls:
        raise ValueError("Add the website link first (Settings › General › This project).")
    call = call or _call
    pages = []
    for u in urls[:3]:
        q = urllib.parse.urlencode([("url", u), ("strategy", "mobile"), ("key", key), *(("category", c) for c in CATEGORIES)])
        try:
            status, _, raw = call("GET", f"{PSI}?{q}", headers={"Accept": "application/json"}, timeout=120)
            got = json.loads((raw or b"{}").decode("utf-8") or "{}")
        except (OSError, ValueError) as e:
            pages.append({"url": u, "error": f"could not reach Google: {e}"})
            continue
        if status != 200:
            msg = ((got.get("error") or {}).get("message") or f"HTTP {status}")[:200]
            pages.append({"url": u, "error": NO_KEY if status == 429 and "limit" in msg.lower() and "0" in msg else msg})
            continue
        pages.append({"url": u, **read_psi(got)})
    ok = [p for p in pages if "scores" in p]
    low = sorted(((p["url"], k, v) for p in ok for k, v in p["scores"].items() if v < 50), key=lambda x: x[2])
    sentence = ("Could not check the pages." if not ok else
                f"Lowest: {low[0][1]} {low[0][2]}/100 on {low[0][0]}." if low else f"{len(ok)} page{'s' if len(ok) > 1 else ''} checked: every score 50 or more.")
    return {"pages": pages, "sentence": sentence}


def main(argv: list[str]) -> int:
    """python -m studio.website videos|llms|speed (server/review.mjs pyJson)."""
    action = argv[0] if argv else "videos"
    req = json.loads(sys.stdin.read() or "{}")
    try:
        if action == "speed":
            out = speed([str(u) for u in (req.get("urls") or [])][:3] or None)
        elif action == "videos":
            out = {"videos": videos()}
        elif action == "llms":
            out = llms_txt()
        else:
            raise ValueError(f"unknown action {action}")
    except ValueError as e:
        print(json.dumps({"error": str(e)}, ensure_ascii=False))
        return 1
    print(json.dumps(out, ensure_ascii=False))
    return 0


if __name__ == "__main__":
    raise SystemExit(main(sys.argv[1:]))
