"""
FILE: py/studio/networks.py
PURPOSE: What the studio knows about each network, from one place: shared/channels.json, and the plugins that are on.
OVERVIEW: facts() is every network by the name bookings use ("youtube", where the channel is youtube-shorts), with who
          sends it (send: studio, chrome or hand), the connector's module, the letters a post may have (textMax) and
          its short name. ids(), names(), text_max() and channel() read from it. server/networks.mjs is the same for the
          server and the page.
DEPENDENCIES: shared/channels.json, studio.plugins
USAGE: from studio import networks; networks.ids(); networks.text_max("bluesky")
NOTES: To add a network, add its line to shared/channels.json (and the public copy) and, when the studio sends it, a
       module in studio/connectors. Always the shared file, never a project's own copy: a project chooses which networks
       it uses, not what they are. test/networks.test.mjs and py/tests/test_networks.py keep the lists that were written
       out by hand before 28 Dec 2026 equal to what comes out of here.
"""
from __future__ import annotations

import json

from studio.config import ROOT

SHARED: dict = json.loads((ROOT / "shared" / "channels.json").read_text(encoding="utf-8"))


def _by_net(channels: list[dict]) -> dict[str, dict]:
    return {c.get("net") or c["id"]: c for c in channels}


BUILT_IN: dict[str, dict] = {**_by_net(SHARED["channels"]), **_by_net(SHARED.get("also", []))}


def facts() -> dict[str, dict]:
    from studio import plugins

    extra = plugins.channels()
    return {**BUILT_IN, **_by_net(extra)} if extra else BUILT_IN


def ids() -> tuple[str, ...]:
    """Every network a booking may name."""
    return tuple(facts())


def name(net: str) -> str:
    return (facts().get(net) or {}).get("short") or net


def photo_of(net: str) -> str | None:
    """A photo post's network ("photo-facebook") -> the one whose connection sends it ("facebook"); None for any other."""
    return (facts().get(net) or {}).get("photo")


def sent_by(*how: str) -> tuple[str, ...]:
    """The networks sent by the studio, by your Chrome, or by hand."""
    return tuple(n for n, c in facts().items() if c.get("send") in how)


def of_channel(channel: str) -> dict:
    """The facts of a channel by its id in channels.json ("youtube-shorts"), or of a network."""
    f = facts()
    return next((c for c in f.values() if c["id"] == channel), None) or f.get(channel) or {}


def with_line(text: str, channel: str, line: str, allowed: str) -> str:
    """The post with `line` under it, on a network that allows it (`allowed`: "credit" or "question" in channels.json) and
    while both fit in the letters it takes; otherwise the post as it was."""
    if of_channel(channel).get(allowed) is not True:
        return text
    out, most = f"{text.rstrip(chr(10))}\n\n{line}\n", text_max(channel)
    return text if most and len(out.strip()) > most else out


def text_max(channel: str) -> int | None:
    """Letters one post may have: what the connected server told (Mastodon), else what channels.json says."""
    c = of_channel(channel)
    if c.get("connector"):
        from studio.publish import _registry

        ask = getattr(_registry().get(c.get("net") or c["id"]), "text_limit", None)
        try:
            told = ask() if callable(ask) else None
        except Exception:  # noqa: BLE001 - a sign-in that does not read: the usual number
            told = None
        if isinstance(told, int) and told > 0:
            return told
    return c.get("textMax")
