"""
FILE: py/studio/willpost.py
PURPOSE: Will it post? One video, one network: its length, shape, size, words and hashtags beside what that network takes, with
         one plain sentence on what to change for each thing that does not fit (BL-074).
OVERVIEW: check_all(slug) asks it for every network the video has files for. check(slug, network) looks at the file and the words that would be sent (studio.publish.file_for, the same ones), reads
          the network's numbers from shared/channels.json ("takes": only what was read on the network's own page) and the connected
          account (networks.text_max), and returns {slug, network, name, ok, checks, read, from}: the day and the pages. A check is {id, ok, n, max, say}: ok True (it fits), False (the network refuses it, cuts
          it or ignores it) or None (it goes out, and would do better otherwise). The page says the same in its own language by id.
DEPENDENCIES: studio.networks, studio.publish, studio.reels (x_length)
USAGE: willpost.check("bread-1230", "bluesky"); GET /api/posts/fits?slug=&network= ; the MCP tools reel_details and publish_reel
NOTES: A number that is not in "takes" is not compared, and a network without any says so ("unread"). Reads only. Whether a person has approved the video is asked where it is sent, not here.
"""
from __future__ import annotations

import re

from studio import networks

URL = re.compile(r"https?://\S+")
TAG = re.compile(r"(?<![\w&/])[#＃](?=[^\s#＃]*[^\W\d_])[^\s#＃]+")  # "#1" alone is a number, not a hashtag
TITLE_LINE = re.compile(r"^TITLE:\s*(.*)$", re.M)
NOT_POSTED = re.compile(r"^(?:LINK:|――― )", re.M)  # Pinterest's own link box, the link for Threads' first reply


def parts(text: str) -> tuple[str, str]:
    """(title, words) of a post.txt: TITLE: and DESCRIPTION: where the network has both, else all of it is the words."""
    after = NOT_POSTED.search(text)
    text = text[:after.start()] if after else text
    title = TITLE_LINE.search(text)
    _, mark, body = text.partition("DESCRIPTION:\n")
    return (title[1].strip() if title else ""), (body if mark else TITLE_LINE.sub("", text, count=1)).strip()


def letters(text: str, net: str) -> int:
    """Letters as the network counts them: X weighs them, Mastodon counts every link the same."""
    if net == "x":
        from studio.connectors import x
        from studio.reels import x_length

        return x_length(x.words(text, (x.APP.load() or {}).get("links") or "out"))
    if net == "bluesky":
        from studio.connectors.bluesky import graphemes

        return graphemes(text)
    link = networks.of_channel(net).get("linkLen")
    return len(URL.sub("x" * link, text) if link else text)


def judge(spec: dict, video: dict, text: str, most: int | None = None) -> list[dict]:
    """The checks of one video ({w, h, sec, mb}) and its words against a network's numbers. most: letters the account takes."""
    net, name, takes = spec["id"], spec.get("short") or spec["name"], spec.get("takes") or {}
    out: list[dict] = []

    def add(cid: str, ok: bool | None, n, top, say: str) -> None:
        out.append({"id": cid, "ok": ok, "n": n, "max": top, "say": "" if ok else say})

    if not takes:
        add("unread", None, None, None, f"The studio has no checked limits for {name}: look at its own page before you post.")
    sec, (low, high), short = float(video.get("sec") or 0), takes.get("sec") or (0, 0), takes.get("asShort")
    if sec and low and sec < low:
        add("short", False, round(sec, 1), low, f"It runs {sec:g} s and {name} takes videos from {low} s: add a picture or hold one longer.")
    elif sec and high:
        add("long", sec <= high, round(sec, 1), high, f"It runs {sec:g} s and {name} takes up to {high} s: take out a part, or send a shorter video there.")
    elif sec and short:
        add("asshort", True if sec <= short else None, round(sec, 1), short, f"It runs {sec:g} s and {name} counts up to {short} s as a Short.")
    w, h = int(video.get("w") or 0), int(video.get("h") or 0)
    if w and h and spec.get("files"):
        tall_only = all(f["h"] > f["w"] for f in spec["files"])
        add("shape", None if tall_only and w > h else True, f"{w}×{h}", None,
            f"It is a wide video, and the studio makes upright ones for {name}.")
    mb, cap = float(video.get("mb") or 0), takes.get("mb")
    if mb and cap:
        add("size", mb <= cap, round(mb, 1), cap, f"The file has {mb:g} MB and {name} takes {cap} MB: a shorter video is a smaller file.")
    title, words = parts(text)
    if title and takes.get("title"):
        n, top = len(title), takes["title"]
        add("title", n <= top, n, top, f"The title has {n} letters and {name} takes {top}: take out {n - top}.")
    top = most or takes.get("letters")
    if words and top:
        n = letters(words, net)
        add("words", n <= top, n, top, f"The text counts {n} letters and {name} takes {top}: make it {n - top} shorter.")
    tags, top = len(TAG.findall(URL.sub("", words))), takes.get("tags")
    if words and top:
        add("tags", tags <= top, tags, top, f"The text has {tags} hashtags and {name} takes {top} at most: take out {tags - top}.")
    return out


def check(slug: str, net: str) -> dict:
    """Will this video go out on this network as it is? The file and the words are the ones a post would send."""
    from pathlib import Path

    from studio.publish import BORROW, file_for
    from studio.reels import _channel_info

    spec = networks.of_channel(net)
    if not spec or "name" not in spec:
        raise ValueError(f"network must be one of: {', '.join(networks.ids())}")
    cid, name = spec["id"], spec.get("short") or spec["name"]
    try:
        path, text = file_for(slug, cid)
    except ValueError:
        say = f"The file or the text of this video for {name} is not ready yet: press Prepare files first."
        return {"slug": slug, "network": net, "name": name, "ok": False, "checks": [{"id": "file", "ok": False, "n": None, "max": None, "say": say}]}
    path = Path(path)
    video = next((v for c in _channel_info(slug) if Path(c["dir"]) == path.parent for v in c["videos"] if v["file"] == path.name), {})
    told, takes = networks.text_max(cid), spec.get("takes") or {}
    checks = judge(spec, video, "" if cid in BORROW else text, told if told != spec.get("textMax") else None)  # what the account's own server said
    bad, look = any(c["ok"] is False for c in checks), any(c["ok"] is None for c in checks)
    return {"slug": slug, "network": net, "name": name, "ok": False if bad else None if look else True, "checks": checks,
            "read": takes.get("read"), "from": takes.get("from") or []}


def check_all(slug: str) -> dict:
    from studio.reels import _channel_info

    return {"slug": slug, "networks": [check(slug, c["name"]) for c in _channel_info(slug) if c["videos"]]}
