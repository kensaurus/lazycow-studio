"""
FILE: py/studio/connectors/contract.py
PURPOSE: What a connector is: the one description that the built-in networks and plugins both follow.
OVERVIEW: Connector is the interface as a typing.Protocol; Job is what a connector gets beside the video and the words
          when it sets WANTS_JOB = True. problems(module) lists what is missing or of the wrong kind, in words the
          plugin's author can act on (studio.plugins refuses to start a plugin that has any).
DEPENDENCIES: Python stdlib
USAGE: from studio.connectors.contract import problems; problems(module) -> []
NOTES: docs/plugins.md explains it with an example (examples/plugins/peertube). API 1. Something new is only ever added
       as optional; a change that would break a plugin gets a new number.
"""
from __future__ import annotations

import re
from datetime import datetime
from pathlib import Path
from typing import Protocol, TypedDict

API = 1


class Field(TypedDict, total=False):
    """One box of the connect form. key, label, secret and placeholder are needed."""
    key: str           # a-z and _
    label: str
    labelJa: str
    secret: bool       # typed as dots, never shown again
    placeholder: str
    options: list      # [{"value", "label", "labelJa"}]: a list to pick from; the first is the usual one
    make: str          # "whsec": a button beside the box writes a new signing secret into it


class Status(TypedDict, total=False):
    connected: bool
    account: str | None  # who posts, as people know it: "@cafe@example.org"
    error: str | None    # why it is not connected, and what to press
    until: str           # ISO time the sign-in ends, when the network tells it


class Job(TypedDict, total=False):
    """What the studio knows about this post. Every value is plain data."""
    key: str             # the same for every try of this one post, and for no other: for Idempotency-Key and the like
    slug: str
    network: str
    title: str
    language: str        # "ja" or "en", from the words
    seconds: float
    link: str
    tags: list
    cover: Path | None   # a JPEG


class Posted(TypedDict, total=False):
    url: str             # where people see it, or ""
    remote_id: str       # the network's own id
    scheduled: bool      # True when the network holds it until `at`


class Connector(Protocol):
    NAME: str
    HOW: str             # one or two sentences: where the person finds what the boxes ask for
    FIELDS: list[Field]
    can_schedule: bool   # True: the network itself can hold a post until a time

    def status(self) -> Status:
        """From what is stored, without a call to the network: the page asks often."""
        ...

    def connect(self, fields: dict) -> Status:
        """Check the boxes with the network, store the sign-in, answer status(). ValueError says what to change."""
        ...

    def disconnect(self) -> None: ...

    def post(self, video: Path, text: str, at: datetime | None = None) -> Posted:
        """Send one video. `at` is only given when can_schedule. With WANTS_JOB = True it is also given job=Job.
        kit.Later (or any error with "could not reach" or "HTTP 5xx" in its words) is tried again a few minutes
        later; every other error is kept as the reason the post failed."""
        ...

    # Optional: HOW_JA: str · LINKS: [{"label", "labelJa", "url"}] · WANTS_JOB: bool
    #           text_limit() -> int | None    letters the network takes, when the sign-in tells it
    #           check() -> {"ok", "say", "fix"}    a live look at the sign-in, for "Check every connection"


def problems(mod) -> list[str]:
    """What this module lacks to be a connector; [] when it is one."""
    out = []
    for key in ("NAME", "HOW"):
        if not isinstance(getattr(mod, key, None), str) or not getattr(mod, key).strip():
            out.append(f"{key} (a text) is missing")
    if not isinstance(getattr(mod, "can_schedule", None), bool):
        out.append("can_schedule (True or False) is missing")
    fields = getattr(mod, "FIELDS", None)
    if not isinstance(fields, list):
        out.append("FIELDS (a list) is missing")
    else:
        for f in fields:
            if not isinstance(f, dict) or not {"key", "label", "secret", "placeholder"} <= set(f) or not re.fullmatch(r"[a-z_]{1,30}", str(f["key"])):
                out.append("each of FIELDS needs key (a-z and _), label, secret and placeholder")
                break
    for fn in ("status", "connect", "disconnect", "post"):
        if not callable(getattr(mod, fn, None)):
            out.append(f"{fn}() is missing")
    return out
