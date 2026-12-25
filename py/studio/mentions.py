"""
OVERVIEW: Who talks about the project (BL-251): recent Bluesky posts (app.bsky.feed.searchPosts) and YouTube videos
          (search.list, one search of 100 quota units) that name the project, its handle or its website, other than
          the project's own. The writing model (studio.research._llm, your own server when set: free) sorts each into
          praise, question, complaint, visit (someone was there), or just-a-mention, with one line on what to do; with
          no model, every mention is listed as unsorted. READ-ONLY: nothing is posted, liked or answered. The answer is
          kept an hour in DATA/mentions.json.
DEPENDENCIES: studio.engage (Reader: Bluesky's public host, then the signed-in account), studio.youtube (_get),
              studio.research (_llm), studio.brand
NAMED EXPORTS: terms, gather, sort, mentions, main
PHASE: Post › Comments › Mentions; GET /api/mentions; MCP mentions
"""
from __future__ import annotations

import json
import sys
import time
import urllib.parse
from datetime import datetime, timedelta, timezone

from studio.config import DATA

CACHE = DATA / "mentions.json"
DAYS = 14
KINDS = ("praise", "question", "complaint", "visit", "mention")
SCHEMA = {"type": "object", "properties": {"items": {"type": "array", "items": {"type": "object", "properties": {
    "i": {"type": "integer"}, "kind": {"type": "string", "enum": list(KINDS)}, "todo": {"type": "string"}},
    "required": ["i", "kind", "todo"]}}}, "required": ["items"]}
SYSTEM = ("You sort posts and videos that mention a small business or project. For each numbered item say what it is: "
          "praise, question (someone asks something the business could answer), complaint, visit (the author was there) "
          "or mention (named in passing). todo: one short plain sentence on what the owner could do, or \"nothing\". "
          "Never invent facts about the business. Reply as JSON: {\"items\": [{\"i\", \"kind\", \"todo\"}]}.")


def terms() -> list[str]:
    """What the project is called and where it lives: its names, its handle, its website's host. Short or generic words
    are left out (they would find everyone else)."""
    from studio.brand import brand

    b = brand()
    host = (urllib.parse.urlparse(b.get("link") or "").hostname or "").removeprefix("www.")
    out = [b.get("name") or "", b.get("nameEn") or "", (b.get("handle") or "").lstrip("@"), host]
    return [t for t in dict.fromkeys(x.strip() for x in out) if len(t) >= 4]


def _own() -> set[str]:
    from studio import engage

    own = {engage._own_handle()}
    try:
        from studio import youtube

        youtube.use("main")
        ch = (youtube._load_token() or {}).get("channel") or {}
        own |= {ch.get("id") or "", (ch.get("handle") or "").lstrip("@").lower()}
    except Exception:
        pass
    return {o for o in own if o}


def _bluesky(words: list[str], since: datetime, own: set[str]) -> tuple[list[dict], list[str]]:
    from studio import engage

    r, got, failed = engage.Reader(), {}, []
    for w in words:
        try:
            res = r.get("app.bsky.feed.searchPosts", [("q", f'"{w}"'), ("sort", "latest"), ("limit", "50"),
                                                      ("since", since.isoformat(timespec="seconds").replace("+00:00", "Z"))])
        except engage.EngageError as e:
            failed.append(f"Bluesky: {e}")
            break
        for p in res.get("posts") or []:
            a = p.get("author") or {}
            if a.get("did") in own or (a.get("handle") or "").lower() in own:
                continue
            got.setdefault(p.get("uri"), {"network": "bluesky", "id": p.get("uri"), "url": engage.post_url(p.get("uri", ""), a.get("handle", "")),
                                          "who": a.get("displayName") or a.get("handle"), "handle": a.get("handle"),
                                          "at": (p.get("record") or {}).get("createdAt"), "text": engage.excerpt((p.get("record") or {}).get("text") or "", 400),
                                          "likes": int(p.get("likeCount") or 0), "kind": None, "todo": None, "term": w})
    return list(got.values()), failed


def _youtube(words: list[str], since: datetime, own: set[str]) -> tuple[list[dict], list[str]]:
    from studio import youtube

    try:
        youtube.use("main")
        if not youtube._load_token():
            return [], []
        q = " | ".join(f'"{w}"' for w in words[:3])
        res = youtube._get("search", part="snippet", q=q, type="video", order="date", maxResults=25,
                           publishedAfter=since.isoformat(timespec="seconds").replace("+00:00", "Z"))
    except RuntimeError as e:
        return [], [f"YouTube: {e}"]
    out = []
    for it in res.get("items") or []:
        sn = it.get("snippet") or {}
        if sn.get("channelId") in own:
            continue
        vid = (it.get("id") or {}).get("videoId")
        out.append({"network": "youtube", "id": vid, "url": f"https://www.youtube.com/watch?v={vid}", "who": sn.get("channelTitle"),
                    "handle": sn.get("channelId"), "at": sn.get("publishedAt"), "text": f"{sn.get('title') or ''}\n{sn.get('description') or ''}"[:400],
                    "likes": None, "kind": None, "todo": None, "term": ""})
    return out, []


def sort(items: list[dict], ask=None) -> bool:
    """Fill kind and todo from the writing model; False when there is none (the items stay unsorted)."""
    if not items:
        return True
    if ask is None:
        from studio.research import _llm as ask
    got = ask(SYSTEM, json.dumps({"items": [{"i": i, "network": m["network"], "text": m["text"]} for i, m in enumerate(items)]}, ensure_ascii=False),
              purpose="mentions", max_tokens=60 * len(items) + 200, schema=SCHEMA)
    if not isinstance(got, dict):
        return False
    for row in got.get("items") or []:
        i = row.get("i")
        if isinstance(i, int) and 0 <= i < len(items) and row.get("kind") in KINDS:
            items[i]["kind"], items[i]["todo"] = row["kind"], str(row.get("todo") or "")[:200]
    return True


def gather(days: int = DAYS, now: datetime | None = None, bluesky=_bluesky, youtube=_youtube, ask=None) -> dict:
    words = terms()
    if not words:
        raise ValueError("Add the project's name or website first (Settings › General › This project): mentions are searched by them.")
    now = now or datetime.now(timezone.utc)
    since, own = now - timedelta(days=days), _own()
    bs, f1 = bluesky(words, since, own)
    yt, f2 = youtube(words, since, own)
    items = sorted(bs + yt, key=lambda m: str(m.get("at") or ""), reverse=True)[:60]
    sorted_ok = sort(items, ask)
    count = {k: sum(1 for m in items if m["kind"] == k) for k in KINDS}
    ask_n = count["question"] + count["complaint"]
    sentence = (f"{len(items)} mentions in {days} days" + (f"; {ask_n} worth an answer (questions and complaints)." if ask_n else ".")
                if items else f"Nobody else named {', '.join(words[:2])} on Bluesky or YouTube in the last {days} days.")
    return {"terms": words, "days": days, "items": items, "count": count, "sorted": sorted_ok, "failed": f1 + f2,
            "sentence": sentence, "at": now.isoformat(timespec="seconds")}


def mentions(fresh: bool = False) -> dict:
    try:
        hit = json.loads(CACHE.read_text(encoding="utf-8"))
        if not fresh and time.time() - hit.get("_t", 0) < 3600:
            return {**hit, "cached": True}
    except (OSError, ValueError):
        pass
    out = gather()
    CACHE.parent.mkdir(parents=True, exist_ok=True)
    CACHE.write_text(json.dumps({**out, "_t": time.time()}, ensure_ascii=False), encoding="utf-8")
    return out


def main(argv: list[str]) -> int:
    req = json.loads(sys.stdin.read() or "{}")
    try:
        out = mentions(bool(req.get("fresh")))
    except (ValueError, RuntimeError) as e:
        print(json.dumps({"error": str(e)}, ensure_ascii=False))
        return 1
    print(json.dumps(out, ensure_ascii=False))
    return 0


if __name__ == "__main__":
    raise SystemExit(main(sys.argv[1:]))
