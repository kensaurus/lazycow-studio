"""
FILE: py/studio/credit.py
PURPOSE: One line under a post that says the video was made with Lazycow, for people who want to say so. Off until a
         person turns it on (Settings › This project), and only in the text: never on the picture.
OVERVIEW: Only on networks with "credit" in shared/channels.json (or a plugin's plugin.json): long texts, where one more line
          costs nothing. X and Bluesky count letters, TikTok, Instagram and LINE read a second address as an advert, and Google Maps does not allow it.
          The choice is this project's (<data>/credit.json) and is used when a video's posts are written, so it shows in
          the next videos made; posts already written stay as they are.
DEPENDENCIES: studio.config, studio.networks
USAGE: with_credit(text, channel); view(); save({"on": true})
"""
from __future__ import annotations

import json
import re

from studio import networks
from studio.config import DATA

FILE = DATA / "credit.json"
SITE = "https://kensaur.us/lazycow"
LINE = {"en": f"Made with Lazycow, free and open source: {SITE}", "ja": f"この動画はLazycow（無料・オープンソース）で作りました：{SITE}"}
KANA = re.compile(r"[぀-ヿ]")


def on() -> bool:
    try:
        return json.loads(FILE.read_text(encoding="utf-8")).get("on") is True
    except (OSError, ValueError, AttributeError):
        return False


def view() -> dict:
    return {"on": on(), "line": LINE, "networks": [n for n, c in networks.facts().items() if c.get("credit") is True]}


def save(fields: dict) -> dict:
    if not isinstance(fields.get("on"), bool):
        raise ValueError("on: true or false")
    FILE.parent.mkdir(parents=True, exist_ok=True)
    FILE.write_text(json.dumps({"on": fields["on"]}) + "\n", encoding="utf-8")
    return view()


def with_credit(text: str, channel: str) -> str:
    """The post with the line at its end, in the post's own language; unchanged when the choice is off or the network does not
    carry it ("credit" in shared/channels.json or a plugin's plugin.json)."""
    if not text.strip() or SITE in text or not on():
        return text
    return networks.with_line(text, channel, LINE["ja" if KANA.search(text) else "en"], "credit")
