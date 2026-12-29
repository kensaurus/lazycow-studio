"""
FILE: py/studio/connectors/mastodon.py
PURPOSE: Post a finished reel to a Mastodon account, on whichever server the account lives.
OVERVIEW: The person makes an application on their own server and pastes its access token beside the server's address.
          A post reads what this server takes (letters, file size, kinds of file), sends the video, waits until the server
          has made it ready, then writes the post with the visibility chosen at connecting. The studio sends at the
          booked time.
DEPENDENCIES: studio.connectors.kit, studio.connectors.bluesky (counting letters as people see them)
USAGE: from studio.connectors import REGISTRY; REGISTRY["mastodon"].post(Path("reel.mp4"), "text")
TECHNICAL DETAILS (read 2026-12-28, github.com/mastodon/documentation):
  GET  /api/v2/instance                       -> configuration.statuses {max_characters, characters_reserved_per_url},
       configuration.media_attachments {video_size_limit, description_limit, supported_mime_types}
  GET  /api/v1/accounts/verify_credentials    -> {username, acct, url}
  POST /api/v2/media (write:media)            file, description -> 200 ready, or 202 still being made ready
  GET  /api/v1/media/:id                      -> 200 ready, 206 not yet, 422 it could not be read
  POST /api/v1/statuses (write:statuses)      {status, media_ids, visibility, language}; Idempotency-Key: the server keeps
       it up to one hour and answers the first post again -> {id, url}
NOTES: Every limit is the server's own. USUAL is only for a server that does not tell them: Mastodon's own defaults.
       Other servers that answer the same API (Pixelfed, GoToSocial, Pleroma) may work; none was tried.
"""
from __future__ import annotations

import json
import re
import time
import urllib.parse
from datetime import datetime
from pathlib import Path

from studio.connectors import kit
from studio.connectors.bluesky import graphemes

NAME = "Mastodon"
HOW = ("On your server open Preferences › Development › New application. Tick only profile (read:accounts on older servers), write:media and "
       "write:statuses, save, open the application and copy \"Your access token\".")
HOW_JA = ("サーバーの「ユーザー設定 › 開発 › 新規アプリ」を開き、profile・write:media・write:statuses だけにチェックを入れて保存します。"
          "作ったアプリを開き、「アクセストークン」をコピーしてください。")
SEEN = [{"value": "public", "label": "Everyone", "labelJa": "公開"},
        {"value": "unlisted", "label": "Everyone, but not in the public timelines", "labelJa": "公開（公開タイムラインには出さない）"},
        {"value": "private", "label": "Followers only", "labelJa": "フォロワーのみ"}]
FIELDS = [
    {"key": "server", "label": "Your server", "labelJa": "サーバー", "secret": False, "placeholder": "mastodon.example"},
    {"key": "token", "label": "Access token", "labelJa": "アクセストークン", "secret": True, "placeholder": ""},
    {"key": "visibility", "label": "Who sees the posts", "labelJa": "公開範囲", "secret": False, "placeholder": "", "options": SEEN},
]
LINKS = [{"label": "What an application is", "labelJa": "アプリとは", "url": "https://docs.joinmastodon.org/client/token/"}]
can_schedule = False
WANTS_JOB = True

SECRET = kit.Secret("mastodon", NAME)
USUAL = {"letters": 500, "url": 23, "bytes": 103_809_024, "description": 1500, "kinds": []}
POLL = 3.0            # seconds between looks at a video that is being made ready
POLL_LIMIT = 15 * 60
SEND_TIMEOUT = 120
URL = re.compile(r"https?://\S+")
_wait = time.sleep    # tests replace this


def _limits(server: str) -> dict:
    """What this server takes, from its own answer; the usual value for each thing it does not say."""
    a = kit.call("GET", f"{server}/api/v2/instance", name=_host(server))
    conf = a.json.get("configuration") if a.status == 200 else None
    conf = conf if isinstance(conf, dict) else {}
    st, media = conf.get("statuses") or {}, conf.get("media_attachments") or {}

    def number(v, usual: int) -> int:
        return v if isinstance(v, int) and not isinstance(v, bool) and v > 0 else usual

    kinds = media.get("supported_mime_types")
    return {"letters": number(st.get("max_characters"), USUAL["letters"]), "url": number(st.get("characters_reserved_per_url"), USUAL["url"]),
            "bytes": number(media.get("video_size_limit"), USUAL["bytes"]), "description": number(media.get("description_limit"), USUAL["description"]),
            "kinds": [k for k in kinds if isinstance(k, str)] if isinstance(kinds, list) else []}


def _host(server: str) -> str:
    return urllib.parse.urlsplit(server).netloc


def _who(server: str, token: str) -> str:
    """The account behind the token, "@name@server". ValueError when the server does not take it."""
    a = kit.call("GET", f"{server}/api/v1/accounts/verify_credentials", headers={"Authorization": f"Bearer {token}"}, name=_host(server))
    kit.busy(a, _host(server))
    if a.status == 401:
        raise ValueError(f"{_host(server)} did not accept the access token. Copy it again from the application's page.")
    if a.status == 403:
        raise ValueError(f"The token is not allowed to read the account: tick profile, write:media and write:statuses on the application, save, and copy the new token. ({a.said})")
    if 300 <= a.status < 400:
        raise ValueError(f"{_host(server)} sends its visitors to {a.headers.get('location', 'another address')}: type that server's own address.")
    name = a.json.get("username")
    if a.status != 200 or not isinstance(name, str) or not name:
        raise ValueError(f"{_host(server)} does not answer like a Mastodon server (HTTP {a.status}). Check the address.")
    return f"@{name}@{_host(server)}"


def status() -> dict:
    try:
        creds = SECRET.load()
    except RuntimeError as err:
        return {"connected": False, "account": None, "error": str(err)}
    return {"connected": bool(creds), "account": creds["account"] if creds else None, "error": None}


def connect(fields: dict) -> dict:
    u = urllib.parse.urlsplit(kit.address(fields.get("server", ""), "server address"))
    server = f"{u.scheme}://{u.netloc}"  # a link to a profile or a page is fine too
    token = str(fields.get("token") or "").strip()
    if not re.fullmatch(r"[\x21-\x7e]{8,2000}", token):
        raise ValueError("Paste the access token from the application's page.")
    seen = fields.get("visibility") or SEEN[0]["value"]
    if seen not in [s["value"] for s in SEEN]:
        raise ValueError("Pick who sees the posts from the list.")
    account = _who(server, token)
    SECRET.save({"server": server, "token": token, "visibility": seen, "account": account, "limits": _limits(server)})
    return status()


def disconnect() -> None:
    SECRET.forget()


def text_limit() -> int | None:
    """Letters this server takes in one post, as it said when it was connected or last posted to."""
    try:
        return int((SECRET.load() or {})["limits"]["letters"])
    except (RuntimeError, KeyError, TypeError, ValueError):
        return None


def check() -> dict:
    creds = SECRET.load() or {}
    if not creds:
        return {"ok": False, "say": "Mastodon is not connected.", "fix": "Accounts › Mastodon › Connect."}
    try:
        return {"ok": True, "say": f"Signed in as {_who(creds['server'], creds['token'])}."}
    except ValueError as err:
        return {"ok": False, "say": str(err), "fix": "Accounts › Mastodon › connect again."}


def count(text: str, url: int) -> int:
    """Letters as Mastodon counts them: every link the same, however long it is."""
    links = URL.findall(text)
    return graphemes(URL.sub("", text)) + url * len(links)


def _refused(a: kit.Answer, host: str, what: str) -> RuntimeError:
    if a.status in (401, 403):
        return RuntimeError(f"{host} did not allow {what}: the token was taken back or lacks write:media and write:statuses. Accounts › Mastodon › connect again. ({a.said})")
    return RuntimeError(f"{host} refused {what} (HTTP {a.status}): {a.said or 'no reason given'}")


def _send(video: Path, creds: dict, limits: dict, words: str) -> str:
    """The id of the video on the server, once it is ready to be posted."""
    host, head = _host(creds["server"]), {"Authorization": f"Bearer {creds['token']}"}
    print(f"STAGE 1/3 sending {video.name} to {host}", flush=True)

    def once() -> kit.Answer:
        form = kit.Form({"description": words[: limits["description"]]} if words else {}, {"file": (video, video.name, "video/mp4")}, progress=True)
        a = kit.call("POST", f"{creds['server']}/api/v2/media", data=form, headers=head, timeout=SEND_TIMEOUT, name=host)
        kit.busy(a, host)
        return a

    a = kit.patient(once)
    media = a.json.get("id")
    if a.status not in (200, 202) or not media:
        raise _refused(a, host, "the video")
    if a.status == 200 and a.json.get("url"):
        return str(media)
    print(f"STAGE 2/3 waiting until {host} has the video ready", flush=True)
    until = time.monotonic() + POLL_LIMIT
    look = f"{creds['server']}/api/v1/media/{urllib.parse.quote(str(media), safe='')}"
    while time.monotonic() < until:
        _wait(POLL)
        a = kit.call("GET", look, headers=head, name=host)
        if a.status == 200:
            return str(media)
        if a.status == 206:
            continue
        kit.busy(a, host)
        raise _refused(a, host, "the video")
    raise kit.Later(f"{host} is still processing the video after {POLL_LIMIT // 60} minutes")


def post(video: Path, text: str, at: datetime | None = None, job: dict | None = None) -> dict:
    job = job or {}
    creds = SECRET.load()
    if not creds:
        raise RuntimeError("Mastodon is not connected")
    host, server = _host(creds["server"]), creds["server"]
    limits = _limits(server)
    if limits != creds.get("limits"):
        SECRET.save({**creds, "limits": limits})
    text = text.strip()
    long = count(text, limits["url"])
    if long > limits["letters"]:
        raise RuntimeError(f"{host} takes at most {limits['letters']} letters and this post has {long}: shorten it, or press Prepare files again")
    size = video.stat().st_size
    if size > limits["bytes"]:
        raise RuntimeError(f"{host} takes videos of at most {limits['bytes'] / 1e6:.0f} MB and this one has {size / 1e6:.0f} MB")
    if limits["kinds"] and "video/mp4" not in limits["kinds"]:
        raise RuntimeError(f"{host} is not allowed to take MP4 videos by its own settings")
    media = _send(video, creds, limits, str(job.get("title") or ""))
    print(f"STAGE 3/3 writing the post on {host}", flush=True)
    body = {"status": text, "media_ids": [media], "visibility": creds["visibility"], **({"language": job["language"]} if job.get("language") else {})}
    head = {"Authorization": f"Bearer {creds['token']}", "Content-Type": "application/json", **({"Idempotency-Key": job["key"]} if job.get("key") else {})}

    def once() -> kit.Answer:
        a = kit.call("POST", f"{server}/api/v1/statuses", data=json.dumps(body).encode("utf-8"), headers=head, timeout=60, name=host)
        kit.busy(a, host)
        return a

    kit.going_out()  # a second try carries the same key; a studio that stopped here for hours does not make one
    a = kit.patient(once)
    if a.status != 200 or not a.json.get("id"):
        raise _refused(a, host, "the post")
    link = str(a.json.get("url") or "")
    return {"url": link if link.startswith(("https://", "http://")) else "", "remote_id": str(a.json["id"])}
