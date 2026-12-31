"""
FILE: py/studio/connectors/x.py
PURPOSE: Post a finished video to the person's own X account through X's paid API, with their own developer app.
OVERVIEW: setup() keeps the app's Client ID once (and its secret, for an app of the type "Web App"). start_signin() and
          finish_signin() are X's own sign-in page and the way back. post() sends the video in pieces, waits until X has
          it ready and writes the post. Until it is connected, X stays a network the person posts on by hand.
DEPENDENCIES: studio.connectors.kit, studio.lock, studio.reels (x_length)
USAGE: from studio.connectors import x; x.post(Path("reel.mp4"), "text", job={"key": "..."})
TECHNICAL DETAILS (docs.x.com, read 2026-12-31):
  Sign-in: OAuth 2.0 with PKCE. https://x.com/i/oauth2/authorize -> http://127.0.0.1:<port>/oauth/x?code&state
    -> POST api.x.com/2/oauth2/token (form). The code lives 30 seconds, the access token 2 hours; offline.access gives a
    refresh token. A new one that comes with a refresh replaces the old one, which may not work a second time.
  1. POST /2/media/upload/initialize {media_type, total_bytes, media_category: tweet_video} -> data.id
  2. POST /2/media/upload/{id}/append  multipart: segment_index, media (8 MB at most)
  3. POST /2/media/upload/{id}/finalize -> data.processing_info; GET /2/media/upload?command=STATUS&media_id=
     (pending, in_progress, succeeded, failed; check_after_secs)
  4. POST /2/tweets {text, media: {media_ids}} -> 201 data.id
  Prices per call (docs.x.com/x-api/getting-started/pricing): a post $0.015, a post with a link $0.200, reading one of your
    own posts $0.001. Bought as credits at console.x.com, where a limit per month can be set. The console is what counts.
  Limits: 280 letters, counted X's way (Japanese 2, a link 23); video 0.5 s to 20 min, 512 MB.
NOTES: Links are left out of the post unless the person asks for them: one costs thirteen times as much. A lost answer to
       step 4 is looked up in the account's newest posts, never sent again blindly. No token appears in an error message.
"""
from __future__ import annotations

import base64
import contextlib
import hashlib
import html
import json
import re
import secrets
import time
import urllib.parse
from datetime import datetime, timezone
from pathlib import Path

from studio import youtube
from studio.connectors import kit
from studio.lock import only

NAME = "X"
HOW = ("Uses X's own paid service with your own developer app: about $0.015 a post. Without it X stays a network you post "
       "on by hand.")
HOW_JA = "Xの有料サービスを、自分の開発者アプリで使います（1投稿 約0.015ドル）。つながない場合は、これまでどおり自分で投稿します。"
FIELDS: list[dict] = []
can_schedule = False  # X's API posts at once: the studio keeps the post and sends it at its time
WANTS_JOB = True

API = "https://api.x.com"
PAGE = "https://x.com/i/oauth2/authorize"
PATH = "/oauth/x"
CONSOLE = "https://console.x.com"
SCOPES = ("tweet.read", "tweet.write", "users.read", "media.write", "offline.access")
NEW_NAMES = {"media.write": "media"}  # X takes the old name on its page and answers with the new one
COST = {"post": 0.015, "link": 0.2, "read": 0.001, "asOf": "2026-12-31"}

LETTERS = 280
MOST_BYTES = 512_000_000
PIECE = 4 * 1024 * 1024
POLL, POLL_LIMIT = 5.0, 15 * 60
EARLY = 120                 # refresh this long before the access token runs out
PENDING_TTL = 60 * 60       # X's page may wait open while the person is called away (31 Dec 2026)
REFRESH_WAIT = 90           # seconds one program waits for another that is refreshing
_wait = time.sleep          # tests replace this

LINKS_WANTED = [{"value": "out", "label": "Leave it out (about $0.015 a post)", "labelJa": "入れない（1投稿 約0.015ドル）"},
                {"value": "keep", "label": "Keep it (about $0.20 a post)", "labelJa": "入れる（1投稿 約0.20ドル）"}]
APP_FIELDS = [
    {"key": "client_id", "label": "Client ID", "labelJa": "Client ID", "secret": False, "placeholder": "console.x.com › your app › Keys and tokens"},
    {"key": "client_secret", "label": "Client Secret (only for an app of the type Web App)", "labelJa": "Client Secret（種類が Web App のときだけ）",
     "secret": True, "placeholder": "", "optional": True},
    {"key": "links", "label": "The link in your post text", "labelJa": "投稿文のリンク", "secret": False, "placeholder": "", "options": LINKS_WANTED},
]

SESSION = kit.Secret("x", NAME)
APP = kit.Secret("x_app", "X app")
PENDING = kit.Secret("x_pending", "X sign-in")

AGAIN = "Press Connect with X again."
RAN_OUT = f"The X sign-in ended. {AGAIN}"
_L, _B = "[a-z0-9](?:[a-z0-9-]*[a-z0-9])?", "a-z0-9"
# X makes a link of an address without https:// too, and charges for it. One that ends where Japanese begins:
# 「https://a.example（無料）」. The page has the same pattern (server/ui/js/78-x-account.js X_URL; test/fixtures/x-text.json).
URL = re.compile(rf"https?://[!-~]+|(?<![{_B}_@./-])(?:(?:{_L}\.)+(?:com|net|org|info|biz|dev|app|page|site|online|shop|store|blog|xyz|link|live|cloud|travel|tokyo"
                 rf"|io|ai|me|tv|co|us|it|jp|gg|be|ly)|(?:{_L}\.){{2,}}[a-z]{{2}}|{_L}\.[a-z]{{2}}(?=/))(?![{_B}-]|\.[{_B}])(?:/[!-~]*)?", re.I)


# ---------- the person's own app ----------

def redirect_uri(port: int) -> str:
    return f"http://127.0.0.1:{int(port)}{PATH}"


def signin(port: int = 4317) -> dict:
    a = APP.load() or {}
    return {"ready": bool(a), "app": a.get("client_id"), "links": a.get("links") or "out", "fields": APP_FIELDS, "link": CONSOLE,
            "redirect": redirect_uri(port), "cost": COST}


def setup(fields: dict) -> dict:
    """Keep the app once. X has no free way to check a Client ID: a wrong one shows on X's own sign-in page."""
    had = APP.load() or {}
    cid = re.sub(r"\s", "", str(fields.get("client_id") or "")) or had.get("client_id", "")
    sec = re.sub(r"\s", "", str(fields.get("client_secret") or ""))
    links = fields.get("links") or had.get("links") or "out"
    if not re.fullmatch(r"[A-Za-z0-9_:-]{16,120}", cid):
        raise ValueError("Paste the Client ID from console.x.com › your app › Keys and tokens, under OAuth 2.0. It is a line of about 34 letters and digits.")
    if sec and not re.fullmatch(r"[A-Za-z0-9_-]{20,200}", sec):
        raise ValueError("That does not look like a Client Secret. Leave the box empty for an app of the type Native App.")
    if links not in [o["value"] for o in LINKS_WANTED]:
        raise ValueError("Pick from the list whether the link stays in the post.")
    same = cid == had.get("client_id")
    if had and not same:
        with _alone():
            SESSION.forget()  # a sign-in belongs to the app it was made with
    APP.save({"client_id": cid, "client_secret": sec or (had.get("client_secret", "") if same else ""), "links": links})
    return {"ready": True, "app": cid}


# ---------- signing in ----------

def _b64(raw: bytes) -> str:
    return base64.urlsafe_b64encode(raw).rstrip(b"=").decode("ascii")


def _waiting() -> dict:
    try:
        rows = PENDING.load() or {}
    except RuntimeError:
        return {}
    return {k: v for k, v in rows.items() if time.time() - v.get("at", 0) < PENDING_TTL}


def start_signin(_fields: dict, port: int) -> dict:
    """{"url"}: X's own page, where the person allows their app."""
    a = APP.load()
    if not a:
        raise ValueError("First paste your app's Client ID (console.x.com › your app › Keys and tokens). It is a one-time step.")
    state, verifier = secrets.token_urlsafe(24), secrets.token_urlsafe(48)
    PENDING.save({**_waiting(), state: {"at": time.time(), "verifier": verifier, "client_id": a["client_id"], "redirect_uri": redirect_uri(port)}})
    q = {"response_type": "code", "client_id": a["client_id"], "redirect_uri": redirect_uri(port), "scope": " ".join(SCOPES), "state": state,
         "code_challenge": _b64(hashlib.sha256(verifier.encode("ascii")).digest()), "code_challenge_method": "S256"}
    return {"url": PAGE + "?" + urllib.parse.urlencode(q, quote_via=urllib.parse.quote)}


def finish_signin(params: dict, _port: int) -> dict:
    p = {k: str(v or "") for k, v in (params or {}).items()}
    rows = _waiting()
    state = next((k for k in rows if secrets.compare_digest(k.encode(), p.get("state", "").encode())), None)
    pend = rows.pop(state) if state else None
    if rows:
        PENDING.save(rows)
    else:
        PENDING.forget()
    if p.get("error"):
        if p["error"] == "access_denied":
            raise ValueError(f"You pressed Cancel on X, so nothing was connected. {AGAIN[:-1]} when you are ready.")
        raise ValueError(f"X stopped the sign-in ({p.get('error_description') or p['error']}). {AGAIN}")
    if not pend or not p.get("code"):
        raise ValueError(f"This X sign-in was not started from the studio, was already used, or took longer than an hour. {AGAIN}")
    a = APP.load() or {}
    if a.get("client_id") != pend["client_id"]:
        raise ValueError(f"The app was changed while you were signing in. {AGAIN}")
    got = _token(a, {"grant_type": "authorization_code", "code": p["code"], "redirect_uri": pend["redirect_uri"], "code_verifier": pend["verifier"]})
    if got.status != 200 or not got.json.get("access_token"):
        raise ValueError(f"X did not finish the sign-in ({got.said or got.status}). {AGAIN} If the app is of the type Web App, its Client Secret is needed too.")
    scope = str(got.json.get("scope") or " ".join(SCOPES)).split()
    lacks = [s for s in SCOPES if s not in scope and NEW_NAMES.get(s) not in scope]
    if lacks:
        raise ValueError(f"X allowed less than posting needs (missing: {', '.join(lacks)}). In console.x.com give the app Read and write, then press Connect with X again.")
    sess = {"access": got.json["access_token"], "refresh": got.json.get("refresh_token") or "", "expires": time.time() + int(got.json.get("expires_in") or 7200) - EARLY}
    me = kit.call("GET", f"{API}/2/users/me", headers={"Authorization": f"Bearer {sess['access']}"}, name=NAME)
    if me.status != 200:
        raise _refused(me, "the sign-in", ValueError)
    who = me.json.get("data") or {}
    if not re.fullmatch(r"\d{1,25}", str(who.get("id") or "")) or not re.fullmatch(r"\w{1,30}", str(who.get("username") or "")):
        raise ValueError(f"X did not say which account this is. {AGAIN}")
    with _alone():
        SESSION.save({**sess, "id": str(who["id"]), "username": who["username"]})
    return status()


@contextlib.contextmanager
def _alone():
    """Nobody renews the sign-in while it is changed: a renewal that ends later would put the old one back."""
    with only(youtube.SECRETS, "x.lock", REFRESH_WAIT) as mine:
        if not mine:
            raise ValueError("The studio is talking to X right now. Try again in a minute.")
        yield


def _token(app: dict, form: dict, what: str = "token", timeout: float = 60) -> kit.Answer:
    head = {"Content-Type": "application/x-www-form-urlencoded"}
    if app.get("client_secret"):
        head["Authorization"] = "Basic " + base64.b64encode(f"{app['client_id']}:{app['client_secret']}".encode()).decode()
    else:
        form = {**form, "client_id": app["client_id"]}
    return kit.call("POST", f"{API}/2/oauth2/{what}", data=urllib.parse.urlencode(form).encode(), headers=head, timeout=timeout, name=NAME)


def _fresh(spent: str = "") -> dict:
    """The sign-in with an access token that still works. spent: a token X just turned down."""
    sess = SESSION.load()
    if not sess:
        raise RuntimeError("X is not connected")
    if sess.get("ran_out"):
        raise RuntimeError(RAN_OUT)
    if sess["access"] != spent and sess["expires"] > time.time():
        return sess
    with only(youtube.SECRETS, "x.lock", REFRESH_WAIT) as mine:
        if not mine:
            raise kit.Later("could not reach X now: another part of the studio is renewing the access")
        sess = SESSION.load() or {}
        if not sess:
            raise RuntimeError("X is not connected")
        if sess["access"] != spent and sess["expires"] > time.time():
            return sess  # renewed while this one waited
        if sess.get("refresh"):
            a = _token(APP.load() or {"client_id": ""}, {"grant_type": "refresh_token", "refresh_token": sess["refresh"]})
            kit.busy(a, NAME)
            if a.status == 200 and a.json.get("access_token"):
                sess.update(access=a.json["access_token"], refresh=a.json.get("refresh_token") or sess["refresh"],
                            expires=time.time() + int(a.json.get("expires_in") or 7200) - EARLY)
                SESSION.save(sess)
                return sess
            if a.status not in (400, 401):
                raise RuntimeError(f"X did not renew the sign-in (HTTP {a.status}: {a.said or 'no reason given'})")
        SESSION.save({**sess, "ran_out": True})
        raise RuntimeError(RAN_OUT)


def status() -> dict:
    try:
        app, sess = APP.load(), SESSION.load()
    except RuntimeError as err:
        return {"connected": False, "account": None, "error": str(err)}
    if not app or not sess:
        return {"connected": False, "account": None, "error": None}
    who = f"@{sess['username']}"
    if sess.get("ran_out"):
        return {"connected": False, "account": who, "error": RAN_OUT}
    return {"connected": True, "account": who, "error": None, "links": app.get("links") or "out", "cost": COST}


def connect(_fields: dict) -> dict:
    raise ValueError("X is connected with its own sign-in page: Accounts › X › Connect with X.")


def disconnect() -> None:
    """Forget the sign-in and tell X to forget it too. The app's Client ID stays for the next time."""
    with _alone():
        try:
            sess = SESSION.load() or {}
            if sess.get("refresh"):
                _token(APP.load() or {"client_id": ""}, {"token": sess["refresh"], "token_type_hint": "refresh_token"}, "revoke", 10)
        except RuntimeError:
            pass  # it is forgotten here all the same
        SESSION.forget()


def check() -> dict:
    """A live look that costs nothing: the sign-in is renewed when it is due, which also keeps it alive."""
    try:
        return {"ok": True, "say": f"Signed in as @{_fresh()['username']}. Credits are shown only at console.x.com."}
    except kit.Later as err:
        return {"ok": None, "say": str(err)}
    except RuntimeError as err:
        return {"ok": False, "say": str(err), "fix": "Accounts › X › Connect with X."}


# ---------- what X says ----------

def _problem(a: kit.Answer) -> str | None:
    """Money and rules, in plain words. None for anything else."""
    j = a.json
    first = next((e for e in j.get("errors") or [] if isinstance(e, dict)), {})
    said = " ".join(str(d.get(k) or "") for d in (j, first) for k in ("type", "title", "detail", "reason", "message")).lower()
    if a.status == 402 or "credits" in said:
        return f"The X developer account has no credits left. Add some at {CONSOLE} (Billing), then send it again."
    if "spend" in said and "cap" in said:
        return f"The monthly limit you set at {CONSOLE} is reached. Raise it there, or wait for the next month."
    if "usage" in said and "cap" in said:
        return f"X's monthly limit for this app is reached. {CONSOLE} shows when it starts again."
    if a.status == 403 and "duplicate" in said:
        return "X already has a post with these exact words. Change the text, then send it again."
    if "not-enrolled" in said or "not enrolled" in said or "client-forbidden" in said:
        return f"X does not let this app post yet. At {CONSOLE} open the app and check that it belongs to a pay-per-use project."
    return None


def _refused(a: kit.Answer, what: str, kind: type[Exception] = RuntimeError) -> Exception:
    known = _problem(a)
    if known:
        return kind(known)
    first = next((e for e in a.json.get("errors") or [] if isinstance(e, dict)), {})
    said = a.said or str(first.get("message") or "")[:200] or "no reason given"
    if a.status in (401, 403):
        return kind(f"X did not allow {what} ({said}). In {CONSOLE} the app needs Read and write; then Accounts › X › Connect with X again.")
    return kind(f"X refused {what} (HTTP {a.status}): {said}")


def _ask(method: str, path: str, *, body: dict | None = None, form: dict | None = None, files: dict | None = None, headers: dict | None = None,
         timeout: float = 60, wait: bool = True) -> kit.Answer:
    """One signed request. A token X no longer takes is renewed once. wait: "not now" is raised as Later."""
    spent = ""
    for turn in (0, 1):
        sess = _fresh(spent)
        head = {"Authorization": f"Bearer {sess['access']}", **(headers or {})}
        data = kit.Form(form, files) if form is not None else None
        if body is not None:
            data, head["Content-Type"] = json.dumps(body).encode("utf-8"), "application/json"
        elif method == "POST" and data is None:
            data = b""
        a = kit.call(method, API + path, data=data, headers=head, timeout=timeout, name=NAME)
        if a.status == 401 and turn == 0:
            spent = sess["access"]
            continue
        break
    if wait and not _problem(a):
        kit.busy(a, NAME)
    return a


# ---------- the post ----------

def words(text: str, links: str = "out") -> str:
    """The text as it goes out: without its links, unless they are wanted. The post panel shows the same (server/ui/js/78-x-account.js xWords)."""
    if links != "keep":
        text = URL.sub("", text)
    text = re.sub(r"[ \t]+$", "", text, flags=re.M)
    return re.sub(r"\n{3,}", "\n\n", text).strip()


def _send(video: Path) -> str:
    """The video's id on X, once it is ready to be posted."""
    size = video.stat().st_size
    print(f"STAGE 1/3 sending {video.name} to X", flush=True)
    a = kit.patient(lambda: _ask("POST", "/2/media/upload/initialize", body={"media_type": "video/mp4", "total_bytes": size, "media_category": "tweet_video"}))
    media = str((a.json.get("data") or {}).get("id") or "")
    if a.status >= 300 or not re.fullmatch(r"\d{1,25}", media):
        raise _refused(a, "the video")
    with video.open("rb") as f:
        for n, piece in enumerate(iter(lambda: f.read(PIECE), b"")):
            a = kit.patient(lambda n=n, piece=piece: _ask("POST", f"/2/media/upload/{media}/append", form={"segment_index": n},
                                                          files={"media": (piece, video.name, "video/mp4")}, timeout=180))
            if a.status >= 300:
                raise _refused(a, "the video")
            print(f"PROGRESS {min(100, 100 * f.tell() // size)}/100 sent", flush=True)
    a = kit.patient(lambda: _ask("POST", f"/2/media/upload/{media}/finalize"))
    if a.status >= 300:
        raise _refused(a, "the video")
    print("STAGE 2/3 waiting until X has the video ready", flush=True)
    until = time.monotonic() + POLL_LIMIT
    while info := (a.json.get("data") or {}).get("processing_info"):
        state = info.get("state")
        if state == "succeeded":
            break
        if state == "failed":
            err = info.get("error") or {}
            raise RuntimeError(f"X could not use this video: {err.get('message') or err.get('name') or 'no reason given'}")
        if time.monotonic() > until:
            raise kit.Later(f"could not reach the end of X's work on the video in {POLL_LIMIT // 60} minutes")
        after = info.get("check_after_secs")
        _wait(min(60.0, max(1.0, float(after))) if isinstance(after, (int, float)) else POLL)
        a = kit.patient(lambda: _ask("GET", f"/2/media/upload?command=STATUS&media_id={media}"))
        if a.status >= 300:
            raise _refused(a, "the video")
    return media


def _plain(text: str) -> str:
    """Words to compare: X puts its own short links into a post, and gives & and < as &amp; and &lt;."""
    return " ".join(URL.sub("", html.unescape(str(text))).split())


def _newest(text: str, since: float):
    """After a lost answer: the post with these words among the account's newest, as the answer that was lost."""
    a = _ask("GET", f"/2/users/{_fresh()['id']}/tweets?max_results=5&tweet.fields=created_at")
    for t in a.json.get("data") or []:
        try:
            when = datetime.fromisoformat(str(t["created_at"]).replace("Z", "+00:00")).timestamp()
        except (KeyError, ValueError):
            continue
        if when >= since - 60 and _plain(t.get("text")) == _plain(text):
            return kit.Answer(201, {}, json.dumps({"data": {"id": t["id"]}}).encode())
    return None


def post(video: Path, text: str, at: datetime | None = None, job: dict | None = None) -> dict:
    from studio.reels import x_length

    app = APP.load() or {}
    who = _fresh()["username"]
    text = words(text, app.get("links") or "out")
    if (long := x_length(text)) > LETTERS:
        raise RuntimeError(f"X takes at most {LETTERS} letters (a Japanese one counts as two) and this post has {long}: shorten it")
    if (size := video.stat().st_size) > MOST_BYTES:
        raise RuntimeError(f"X takes videos of at most {MOST_BYTES / 1e6:.0f} MB and this one has {size / 1e6:.0f} MB")
    media = _send(video)
    print("STAGE 3/3 writing the post on X", flush=True)
    head = {"Idempotency-Key": job["key"]} if (job or {}).get("key") else {}
    _fresh()  # renewed before the last step, so that step is one request
    began = datetime.now(timezone.utc).timestamp()
    a = kit.last_step(NAME, lambda: _ask("POST", "/2/tweets", body={"text": text, "media": {"media_ids": [media]}}, headers=head, wait=False),
                      lambda: _newest(text, began))
    made = str((a.json.get("data") or {}).get("id") or "")
    if a.status >= 300 or not made:
        if not _problem(a):
            kit.busy(a, NAME)
        raise _refused(a, "the post")
    return {"url": f"https://x.com/{who}/status/{made}", "remote_id": made}


def numbers(ids: list[str]) -> dict[str, dict]:
    """{post id: its public numbers}, about $0.001 each. A post that is gone is left out."""
    out: dict[str, dict] = {}
    for k in range(0, len(ids), 100):
        a = _ask("GET", "/2/tweets?" + urllib.parse.urlencode({"ids": ",".join(ids[k:k + 100]), "tweet.fields": "public_metrics"}))
        if a.status != 200:
            raise _refused(a, "reading your posts' numbers")
        out |= {str(t["id"]): t["public_metrics"] for t in a.json.get("data") or [] if isinstance(t.get("public_metrics"), dict)}
    return out
