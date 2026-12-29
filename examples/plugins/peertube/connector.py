"""
FILE: examples/plugins/peertube/connector.py
PURPOSE: An example plugin that is useful by itself: uploads a finished reel to a channel on a PeerTube server.
OVERVIEW: Copy the folder to <STUDIO_HOME>/plugins/peertube, look at it, and turn it on in Settings › Accounts › Plugins.
          Connecting trades the name and the password once for a sign-in of two weeks; the password is never stored.
          Every upload renews the sign-in, so it only runs out when nothing was uploaded for two weeks.
DEPENDENCIES: studio.connectors.kit (one HTTP call, files sent in pieces, encrypted storage)
TECHNICAL DETAILS (PeerTube's OpenAPI file, read 2026-12-28, github.com/Chocobozzz/PeerTube):
  GET  /api/v1/oauth-clients/local  -> {client_id, client_secret}: the same for everybody on that server
  POST /api/v1/users/token          form: grant_type password (x-peertube-otp for a two-factor code) or refresh_token
                                    -> {access_token (1 day), refresh_token (2 weeks), expires_in, refresh_token_expires_in}
  GET  /api/v1/users/me             -> {username, videoChannels: [{id, name, displayName}]}
  POST /api/v1/videos/upload        multipart: channelId, name (3-120), videofile, description (3-10000), privacy, tags[]
                                    -> {video: {id, uuid, shortUUID}}
NOTES: docs/plugins.md explains each name below. Tried against a stand-in server only, not a real one.
"""
from __future__ import annotations

import time
import urllib.parse
from datetime import datetime, timezone
from pathlib import Path

from studio.connectors import kit

NAME = "PeerTube"
HOW = "Type your server, your name and your password. The password is used once to sign in and is not stored."
HOW_JA = "サーバー・ユーザー名・パスワードを入力します。パスワードはサインインに一度使うだけで、保存しません。"
SEEN = [{"value": "1", "label": "Everyone", "labelJa": "公開"}, {"value": "2", "label": "Only with the link", "labelJa": "リンクを知っている人だけ"},
        {"value": "3", "label": "Only me", "labelJa": "自分だけ"}]
FIELDS = [
    {"key": "server", "label": "Your server", "labelJa": "サーバー", "secret": False, "placeholder": "video.example"},
    {"key": "username", "label": "Name", "labelJa": "ユーザー名", "secret": False, "placeholder": ""},
    {"key": "password", "label": "Password", "labelJa": "パスワード", "secret": True, "placeholder": ""},
    {"key": "code", "label": "Two-factor code, if you use one", "labelJa": "2段階認証のコード（使っている場合）", "secret": False, "placeholder": ""},
    {"key": "channel", "label": "Channel, if you have several", "labelJa": "チャンネル（複数ある場合）", "secret": False, "placeholder": ""},
    {"key": "privacy", "label": "Who sees the videos", "labelJa": "公開範囲", "secret": False, "placeholder": "", "options": SEEN},
]
LINKS = [{"label": "What PeerTube is", "labelJa": "PeerTubeとは", "url": "https://joinpeertube.org/"}]
can_schedule = False  # the studio uploads at the booked time
WANTS_JOB = True      # post() is also given the title, the tags and the language

SECRET = kit.Secret("plugin-peertube", NAME)
FORM = {"Content-Type": "application/x-www-form-urlencoded"}


def _host(server: str) -> str:
    return urllib.parse.urlsplit(server).netloc


def _token(server: str, grant: dict, code: str = "") -> dict:
    """What the server gives for a password or for the renewing token: both tokens, and when each ends."""
    host = _host(server)
    a = kit.call("GET", f"{server}/api/v1/oauth-clients/local", name=host)
    kit.busy(a, host)
    if a.status != 200 or not a.json.get("client_id"):
        raise ValueError(f"{host} does not answer like a PeerTube server (HTTP {a.status}). Check the address.")
    body = urllib.parse.urlencode({"client_id": a.json["client_id"], "client_secret": a.json.get("client_secret", ""), **grant}).encode()
    a = kit.call("POST", f"{server}/api/v1/users/token", data=body, headers={**FORM, **({"x-peertube-otp": code} if code else {})}, name=host)
    kit.busy(a, host)
    if a.json.get("code") == "missing_two_factor":
        raise ValueError(f"{host} asks for your two-factor code: type it too.")
    if a.status != 200 or not a.json.get("access_token") or not a.json.get("refresh_token"):
        raise ValueError(f"{host} did not accept the sign-in: {a.said or f'HTTP {a.status}'}")
    now = time.time()
    return {"access": a.json["access_token"], "refresh": a.json["refresh_token"], "access_until": now + float(a.json.get("expires_in") or 3600),
            "refresh_until": now + float(a.json.get("refresh_token_expires_in") or 14 * 86400)}


def _me(server: str, access: str) -> dict:
    a = kit.call("GET", f"{server}/api/v1/users/me", headers={"Authorization": f"Bearer {access}"}, name=_host(server))
    kit.busy(a, _host(server))
    if a.status != 200:
        raise ValueError(f"{_host(server)} did not show the account: {a.said or f'HTTP {a.status}'}")
    return a.json


def _signed_in() -> dict:
    """The stored sign-in, renewed when the short token is about to end."""
    c = SECRET.load()
    if not c:
        raise RuntimeError("PeerTube is not connected")
    if time.time() < c["access_until"] - 600:
        return c
    try:
        c = {**c, **_token(c["server"], {"grant_type": "refresh_token", "refresh_token": c["refresh"]})}
    except ValueError as err:
        raise RuntimeError(f"The PeerTube sign-in ended. Accounts › PeerTube › connect again. ({err})") from err
    SECRET.save(c)  # at once: the server takes each renewing token only one time
    return c


def status() -> dict:
    try:
        c = SECRET.load()
    except RuntimeError as err:
        return {"connected": False, "account": None, "error": str(err)}
    if not c:
        return {"connected": False, "account": None, "error": None}
    if time.time() > c["refresh_until"]:
        return {"connected": False, "account": c["account"], "error": "The sign-in ended after two weeks without an upload. Connect again."}
    return {"connected": True, "account": c["account"], "error": None, "until": datetime.fromtimestamp(c["refresh_until"], timezone.utc).isoformat(timespec="seconds")}


def connect(fields: dict) -> dict:
    u = urllib.parse.urlsplit(kit.address(fields.get("server", ""), "server address"))
    server, name = f"{u.scheme}://{u.netloc}", str(fields.get("username") or "").strip()
    if not name or not fields.get("password"):
        raise ValueError("Type your name and your password.")
    privacy = str(fields.get("privacy") or SEEN[0]["value"])
    if privacy not in [s["value"] for s in SEEN]:
        raise ValueError("Pick who sees the videos from the list.")
    got = _token(server, {"grant_type": "password", "username": name, "password": fields["password"]}, str(fields.get("code") or "").strip())
    channels = [c for c in _me(server, got["access"]).get("videoChannels") or [] if isinstance(c, dict) and c.get("id") is not None]
    want = str(fields.get("channel") or "").strip().removeprefix("@").lower()
    mine = [c for c in channels if not want or want in (str(c.get("name", "")).lower(), str(c.get("displayName", "")).lower())]
    if not mine:
        raise ValueError(f"There is no channel called {want} there. Yours: {', '.join(str(c.get('name')) for c in channels) or 'none, so make one first'}.")
    SECRET.save({**got, "server": server, "privacy": privacy, "channel": mine[0]["id"], "account": f"{mine[0].get('displayName') or mine[0].get('name')} · {u.netloc}"})
    return status()


def disconnect() -> None:
    SECRET.forget()


def check() -> dict:
    """A live look, for "Check every connection"."""
    try:
        c = _signed_in()
        _me(c["server"], c["access"])
    except (RuntimeError, ValueError) as err:
        return {"ok": False, "say": str(err), "fix": "Accounts › PeerTube › connect again."}
    return {"ok": True, "say": f"Signed in: {c['account']}."}


def post(video: Path, text: str, at: datetime | None = None, job: dict | None = None) -> dict:
    job, c = job or {}, _signed_in()
    host = _host(c["server"])
    words = text.strip()
    title = " ".join((job.get("title") or (words.splitlines() or [""])[0]).split())
    title = (title if len(title) >= 3 else video.stem)[:120]
    fields = {"channelId": c["channel"], "name": title, "privacy": c["privacy"]}
    if len(words) >= 3:
        fields["description"] = words[:10000]
    if job.get("language"):
        fields["language"] = job["language"]
    tags = list(dict.fromkeys(t for t in (str(t).lstrip("#").strip() for t in job.get("tags") or []) if 2 <= len(t) <= 30))[:5]
    fields.update({f"tags[{i}]": t for i, t in enumerate(tags)})
    _me(c["server"], c["access"])  # the server answers and knows us, so what goes wrong from here on is about the upload
    print(f"STAGE 1/1 uploading {video.name} to {host}", flush=True)
    # PeerTube has no key that makes a second try harmless. So when the answer is lost after the file went out, nobody
    # knows whether the video is there: once=True says so (also for a 5xx), and the studio does not try again.
    a = kit.call("POST", f"{c['server']}/api/v1/videos/upload", data=kit.Form(fields, {"videofile": (video, video.name, "video/mp4")}, progress=True),
                 headers={"Authorization": f"Bearer {c['access']}"}, timeout=300, name=host, once=True)
    if a.status in (429, 503):
        kit.busy(a, host)  # it was not taken: later is fine
    if a.status == 413:
        raise RuntimeError(f"{host} does not take a video this big, or your space there is full. {a.said}".strip())
    made = a.json.get("video") if isinstance(a.json.get("video"), dict) else {}
    if a.status != 200:
        raise RuntimeError(f"{host} refused the video (HTTP {a.status}): {a.said or 'no reason given'}")
    if not made.get("uuid"):
        raise kit.lost(host)  # it said yes, but not to what
    return {"url": f"{c['server']}/w/{urllib.parse.quote(str(made.get('shortUUID') or made['uuid']), safe='')}", "remote_id": str(made["uuid"])}
