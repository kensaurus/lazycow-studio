"""
FILE: py/studio/connectors/webhook.py
PURPOSE: Hand a finished reel to something of the person's own at its time: n8n, Make, Zapier or a script.
OVERVIEW: One POST per post to the address the person typed: multipart/form-data with `event` (JSON: the words and the
          facts) and `video` (the file itself, since the studio cannot be reached from outside to fetch it). It is
          signed the way Standard Webhooks says, over the `event` text; the event names the video's SHA-256, so the
          signature covers the file too. Connecting sends a small test event, so a wrong address shows at once.
          The studio sends at the booked time. A receiver that answers 410 Gone is switched off here.
DEPENDENCIES: studio.connectors.kit
USAGE: from studio.connectors import REGISTRY; REGISTRY["webhook"].post(Path("reel.mp4"), "text")
TECHNICAL DETAILS (Standard Webhooks, read 2026-12-28, github.com/standard-webhooks/standard-webhooks):
  webhook-id         the same for every try of one post: what a receiver uses to act once
  webhook-timestamp  seconds since 1970, of this try
  webhook-signature  "v1," + base64(HMAC-SHA256(key, f"{id}.{timestamp}.{event}")); key = base64 after "whsec_"
  2xx taken; 410 stop sending; 429, 502, 503, 504 slow down, Retry-After respected; anything else a refusal
NOTES: https only, or http on this computer and the person's own network. No redirect is followed: the file goes to the
       address that was typed or nowhere. docs/integrations.md shows the event and how to check the signature.
       The address may hold a key of its own, so it is stored encrypted and only its host is ever shown.
"""
from __future__ import annotations

import base64
import binascii
import hashlib
import hmac
import json
import time
import urllib.parse
from datetime import datetime, timezone
from pathlib import Path

from studio.connectors import kit

NAME = "Webhook"
HOW = "Paste the address your workflow gives you (in n8n, Make and Zapier it is called a webhook URL). Press Make a key and keep a copy of it: your side checks with it that a post really came from here."
HOW_JA = "ワークフローのWebhook URL（n8n・Make・Zapier）を貼り付けます。「キーを作る」を押して控えておくと、受け取る側で本物かどうかを確かめられます。"
SENDS = [{"value": "video", "label": "Video, words and facts", "labelJa": "動画・文章・情報"},
         {"value": "words", "label": "Words and facts only (small files)", "labelJa": "文章と情報だけ（小さく送る）"}]
FIELDS = [
    {"key": "url", "label": "Address", "labelJa": "アドレス", "secret": False, "placeholder": "https://…"},
    {"key": "secret", "label": "Signing key", "labelJa": "署名キー", "secret": True, "placeholder": "whsec_…", "make": "whsec"},
    {"key": "send", "label": "What it gets", "labelJa": "送る内容", "secret": False, "placeholder": "", "options": SENDS},
]
LINKS = [{"label": "How your side reads it", "labelJa": "受け取り方", "url": "https://github.com/kensaurus/lazycow-studio/blob/main/docs/integrations.md"}]
can_schedule = False
WANTS_JOB = True

SECRET = kit.Secret("webhook", NAME)
TIMEOUT = 30           # seconds without a sign of life; a long upload that moves is not cut off
GONE = "The receiver said it is gone (410), so nothing is sent there any more. Connect again with its new address."


def _key(raw: str) -> bytes:
    """The bytes of a "whsec_…" key: 24 to 64 of them, as the standard says."""
    text = str(raw or "").strip()
    try:
        key = base64.b64decode(text.removeprefix("whsec_"), validate=True)
    except (binascii.Error, ValueError):
        key = b""
    if not 24 <= len(key) <= 64:
        raise ValueError("The signing key is whsec_ and 32 or more letters. Press Make a key for a new one.")
    return key


def sign(secret: str, mid: str, stamp: int, event: str) -> str:
    return "v1," + base64.b64encode(hmac.new(_key(secret), f"{mid}.{stamp}.{event}".encode("utf-8"), hashlib.sha256).digest()).decode("ascii")


def status() -> dict:
    try:
        creds = SECRET.load()
    except RuntimeError as err:
        return {"connected": False, "account": None, "error": str(err)}
    if not creds:
        return {"connected": False, "account": None, "error": None}
    gone = bool(creds.get("gone"))
    return {"connected": not gone, "account": creds["host"], "error": GONE if gone else None}


def connect(fields: dict) -> dict:
    url = kit.address(fields.get("url", ""), "address")
    secret = str(fields.get("secret") or "").strip()
    _key(secret)
    send = fields.get("send") or SENDS[0]["value"]
    if send not in [s["value"] for s in SENDS]:
        raise ValueError("Pick what it gets from the list.")
    creds = {"url": url, "secret": secret, "send": send, "host": urllib.parse.urlsplit(url).netloc}
    try:
        _deliver(creds, "test_" + hashlib.sha256(f"{url}{time.time_ns()}".encode()).hexdigest()[:24], _event("lazycow.test", {}), None)
    except RuntimeError as err:
        raise ValueError(f"The test did not arrive: {err}") from err
    SECRET.save(creds)
    return status()


def disconnect() -> None:
    SECRET.forget()


def _event(kind: str, data: dict) -> str:
    return json.dumps({"type": kind, "timestamp": datetime.now(timezone.utc).isoformat(timespec="seconds").replace("+00:00", "Z"), "data": data}, ensure_ascii=False)


def _deliver(creds: dict, mid: str, event: str, video: Path | None) -> kit.Answer:
    host = creds["host"]

    def once() -> kit.Answer:
        stamp = int(time.time())
        form = kit.Form({"event": event}, {"video": (video, video.name, "video/mp4")} if video else None, progress=bool(video))
        a = kit.call("POST", creds["url"], data=form, timeout=TIMEOUT, name=host,
                     headers={"webhook-id": mid, "webhook-timestamp": str(stamp), "webhook-signature": sign(creds["secret"], mid, stamp, event)})
        kit.busy(a, host)
        return a

    kit.going_out()  # a second try carries the same webhook-id, so the receiver can tell; hours later it is not sent again
    a = kit.patient(once)
    if 200 <= a.status < 300:
        return a
    if a.status == 410:
        raise Gone(GONE)
    if 300 <= a.status < 400:
        raise RuntimeError(f"{host} sends it on to another address (HTTP {a.status}). The studio does not follow: paste the final address.")
    if a.status == 413:
        raise RuntimeError(f"{host} does not take a file this big (HTTP 413). Settings › Accounts › Webhook › connect again and pick \"Words and facts only\".")
    raise RuntimeError(f"{host} refused it (HTTP {a.status}): {a.said or 'no reason given'}")


class Gone(RuntimeError):
    """410: this address wants nothing more."""


def _sha(video: Path) -> str:
    with video.open("rb") as f:
        return hashlib.file_digest(f, "sha256").hexdigest()


def post(video: Path, text: str, at: datetime | None = None, job: dict | None = None) -> dict:
    job = job or {}
    creds = SECRET.load()
    if not creds or creds.get("gone"):
        raise RuntimeError("Webhook is not connected")
    with_file = creds["send"] == "video"
    # On this very computer the receiver can open the file itself; anywhere else a path says nothing but a folder's name.
    here = {"path": str(video)} if kit.is_here((urllib.parse.urlsplit(creds["url"]).hostname or "").lower()) else {}
    event = _event("post.due", {
        "id": job.get("slug", ""), "title": job.get("title", ""), "text": text.strip(), "language": job.get("language", ""),
        "tags": job.get("tags") or [], "link": job.get("link", ""),
        "video": {"name": video.name, "type": "video/mp4", "bytes": video.stat().st_size, "sha256": _sha(video),
                  "seconds": job.get("seconds"), "attached": with_file, **here}})
    mid = "post_" + (job.get("key") or hashlib.sha256(f"{video.name}{time.time_ns()}".encode()).hexdigest()[:32])
    print(f"STAGE 1/1 sending {video.name if with_file else 'the words'} to {creds['host']}", flush=True)
    try:
        a = _deliver(creds, mid, event, video if with_file else None)
    except Gone:
        SECRET.save({**creds, "gone": True})
        raise
    link = a.json.get("url")  # a receiver that posted it somewhere may say where
    return {"url": link if isinstance(link, str) and link.startswith("https://") and len(link) <= 2000 else "", "remote_id": mid}
