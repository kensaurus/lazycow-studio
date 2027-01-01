"""
FILE: py/studio/netcheck.py
PURPOSE: Check every connection before a post needs it: is each sign-in still alive, does it carry every permission
         the studio uses, and what to press when it does not. Accounts › Check every connection, GET
         /api/connections/check, the MCP tool check_connections.
OVERVIEW: One entry per network in use: booked or posted in the last 30 days, or one the project uses (the page sends
          the networks Settings › Accounts counts as "in use", BL-135: the check said "No network is in use yet" under
          "6 networks in use"). Its checks, each
          {id, ok, say, fix, url}, where ok is True (fine), False (posting or a feature fails) or None (worth a look).
          - YouTube, per connected account: the sign-in refreshes, and Google's own record of the token's scopes
            (tokeninfo) has upload; comments, playlists and Analytics are features.
          - Facebook: the Page token is valid and, with the owner's Meta app, debug_token lists its permissions:
            the three posting ones are needed; read_insights, the comment pair, the Instagram pair and
            instagram_manage_insights are features. A missing one is fixed in the app's use cases, then Connect again.
          - Instagram Stories: the Instagram account linked to the Page.
          - Bluesky: connected, and when a browser sign-in (not an app password) runs out.
          - Networks the owner's Chrome posts (TikTok, X, LinkedIn, ...): whether Chrome is linked (the server says).
          - Each entry also says in one word what a booking needs to know: signedIn, until (when the network tells it),
            daysLeft, willPost and why (health(), below).
          - Every network: its latest post that failed or went missing in the last 14 days, unless a later one went out.
DEPENDENCIES: studio.youtube, studio.connectors (facebook, instagram_story, bluesky), studio.posting
USAGE: python -m studio.netcheck check   (request JSON on stdin: {"chrome": true|false|null, "nets": [network, ...]?,
       "signins": {network: true|false|null}?}: signins is what the server's Chrome helper last saw)
       prints RESULT {"ok": true, "data": {...}}
TECHNICAL DETAILS (read 2026-11-18):
  Google: GET https://oauth2.googleapis.com/tokeninfo?access_token=<token> -> {scope: "a b c", expires_in}.
  Meta Graph v27.0: GET /debug_token?input_token=<page token>&access_token=<app id>|<app secret>
       -> data {is_valid, scopes[], expires_at (0 = never), type}.
       (developers.facebook.com/docs/graph-api/reference/debug_token)
NOTES: Read-only: nothing here posts, signs in or changes a connection. No token or secret is ever returned; errors
       are scrubbed the same way as studio.perf's.
"""
from __future__ import annotations

import json
import re
import sys
import urllib.parse
from datetime import datetime, timedelta, timezone

from studio import networks

YT = "https://www.googleapis.com/auth/"
# Scope -> (what it does in the studio, needed to post?)
YT_SCOPES = {
    YT + "youtube.upload": ("upload and schedule Shorts", True),
    YT + "youtube": ("add uploads to playlists", False),
    YT + "youtube.force-ssl": ("read and answer comments", False),
    YT + "yt-analytics.readonly": ("read % watched and subscribers in Results", False),
}
# Facebook permission -> (what it does in the studio, needed to post?)
FB_PERMS = {
    "pages_show_list": ("find your Page", True),
    "pages_read_engagement": ("read your Page", True),
    "pages_manage_posts": ("post and schedule Page reels", True),
    "read_insights": ("read each reel's plays in Results", False),
    "pages_read_user_content": ("read comments on your Page", False),
    "pages_manage_engagement": ("answer comments on your Page", False),
    "instagram_basic": ("find the Instagram account linked to the Page", False),
    "instagram_content_publish": ("post Instagram Stories", False),
    "instagram_manage_insights": ("read Instagram Story numbers (they last 24 hours)", False),
    "business_management": ("find a Page kept in a business portfolio", False),
}
STUDIO_NETS = ("youtube", "facebook", "instagram-story", "photo-story", "bluesky")  # those with a check of their own, below
NAMES = {n: c["name"] if n == "instagram-story" or c.get("photo") else c["short"] for n, c in networks.BUILT_IN.items()}
FAIL_DAYS = 14
IN_USE_DAYS = 30
# Networks the owner's Chrome posts to (server/autoplan.mjs CHROME_NETS, plus the ones the helper fills in): a network
# the project uses but never booked gets the Chrome check only if it is one of these (Instagram is posted by hand).
CHROME_POSTS = tuple(n for n, c in networks.BUILT_IN.items() if c.get("helper") and c["send"] != "studio")
# Sent by the studio once it is connected, by the person until then (X and its paid API): not connected is no problem.
HAND_UNTIL = tuple(n for n, c in networks.BUILT_IN.items() if c.get("optional") and c.get("helper"))
EXPIRY_WARN_DAYS = 14


def _name(net: str) -> str:
    return NAMES.get(net) or networks.name(net)


def _now() -> datetime:
    return datetime.now(timezone.utc).astimezone()


def _when(at) -> datetime | None:
    if not at:
        return None
    try:
        d = datetime.fromisoformat(str(at))
    except ValueError:
        return None
    return d if d.tzinfo else d.replace(tzinfo=_now().tzinfo)


def _check(cid: str, ok: bool | None, say: str, fix: str = "", url: str = "", until: datetime | None = None) -> dict:
    """One finding. `until`: when this sign-in ends, only where the network tells it."""
    return {"id": cid, "ok": ok, "say": say, "fix": fix, "url": url, **({"until": until.isoformat(timespec="seconds")} if until else {})}


def _state(checks: list[dict]) -> str:
    if any(c["ok"] is False for c in checks):
        return "bad"
    if any(c["ok"] is None for c in checks):
        return "warn"
    return "ok"


def health(via: str, checks: list[dict], now: datetime) -> dict:
    """What a booking needs to know, from the checks already made: is it signed in, until when, and will a post go out.
    None is "not known", never a guess: YouTube and the sites Chrome posts to do not say when a sign-in ends, and a
    network posted by hand has no sign-in here. A post that failed last week does not mean the next one will."""
    mine = [c for c in checks if c["id"] != "lastpost" and not re.match(r"(signin|scopes?)-(?!main\b)", c["id"])]  # a further YouTube account is its own matter
    stops = next((c for c in mine if c["ok"] is False), None)
    sign = [c for c in mine if c["id"] in ("app", "signin", "signin-main", "valid", "session", "account")]
    until = _when(next((c["until"] for c in mine if c.get("until")), None))
    over = bool(until and until <= now)
    signed = None if via == "hand" or not sign else not over and all(c["ok"] is True for c in sign)
    unknown = any(c["ok"] is None and c["id"] in ("error", "chrome") for c in mine)
    will = False if over or stops else None if via == "hand" or signed is None or unknown else True
    return {"signedIn": signed, "until": until.isoformat(timespec="seconds") if until else None,
            "daysLeft": max(0, (until - now).days) if until else None, "willPost": will,
            "why": stops["say"] if stops else "The sign-in has ended." if over else None}


def _scrub(text: str) -> str:
    from studio.perf import _scrub as s

    return s(str(text))


# ---------- YouTube ----------

def _yt_checks() -> tuple[list[dict], str | None]:
    from studio import youtube as y

    st = y.status()
    if not st.get("app"):
        return [_check("app", False, "No Google app is set up, so the studio cannot sign in to YouTube.",
                       "Settings › Accounts › YouTube: follow the 10-minute Google Cloud steps.")], None
    accts = y.accounts()
    if not accts:
        return [_check("signin", False, "YouTube is not connected.", "Accounts › YouTube › Connect YouTube.")], None
    out, keep = [], y.ACCOUNT
    try:
        for a in accts:
            label = a.get("channel") or a.get("id")
            y.ACCOUNT = a["id"]
            try:
                token = y.access_token()
            except Exception as err:  # noqa: BLE001 - any refusal is the finding
                out.append(_check(f"signin-{a['id']}", False, _scrub(f"{label}: the sign-in no longer works: {err}"),
                                  "Accounts › YouTube › Connect YouTube again.",
                                  "https://console.cloud.google.com/auth/audience"))
                continue
            if "tools" in a:  # a sign-in for Google tools only (Search Console, the Maps listing): no channel, no uploads
                out.append(_check(f"signin-{a['id']}", True, f"{a.get('email') or label}: signed in for Google tools ({', '.join(a['tools']) or 'none yet'})."))
                continue
            out.append(_check(f"signin-{a['id']}", True, f"{label}: signed in."))
            status, _, body = y._call("GET", "https://oauth2.googleapis.com/tokeninfo?" + urllib.parse.urlencode({"access_token": token}))
            if status != 200:
                out.append(_check(f"scopes-{a['id']}", None, f"{label}: Google did not say which permissions the sign-in has (HTTP {status}).",
                                  "Press Check again in a minute."))
                continue
            granted = set(str(json.loads(body.decode("utf-8") or "{}").get("scope") or "").split())
            for scope, (use, needed) in YT_SCOPES.items():
                if scope in granted:
                    continue
                out.append(_check(f"scope-{a['id']}-{scope.rsplit('/', 1)[-1]}", False if needed else None,
                                  f"{label}: the sign-in cannot {use}.",
                                  "Accounts › YouTube › Connect YouTube again and tick every box Google shows."))
            if not any(c["id"].startswith(f"scope-{a['id']}") for c in out):
                out.append(_check(f"scopes-{a['id']}", True, f"{label}: every permission the studio uses is granted."))
    finally:
        y.ACCOUNT = keep
    main = next((a for a in accts if a.get("id") == "main"), next((a for a in accts if "tools" not in a), accts[0]))
    return out, main.get("channel") or main.get("email")


# ---------- Facebook and Instagram ----------

def _fb_checks() -> tuple[list[dict], str | None]:
    from studio.connectors import facebook as fb

    st = fb.status()
    if not st.get("connected"):
        if st.get("error"):
            return [_check("signin", False, _scrub(st["error"]), "Accounts › Facebook › Connect.")], st.get("account")
        return [_check("signin", False, "Facebook is not connected.", "Accounts › Facebook › Connect.")], None
    out = [_check("signin", True, "The Page's sign-in works.")]
    app = fb.app()
    if not app:
        out.append(_check("permissions", None, "Without your Meta app's ID and secret the studio cannot list the sign-in's permissions.",
                          "Accounts › Facebook › set up the Meta app once (App settings › Basic)."))
        return out, st.get("account")
    creds = fb._load() or {}
    # The app access token (app id|secret) asks; the Page token is the one inspected.
    code, data, _ = fb._get("debug_token", f"{app[0]}|{app[1]}", input_token=creds.get("token", ""))
    d = data.get("data") if isinstance(data, dict) else None
    if code != 200 or not isinstance(d, dict):
        out.append(_check("permissions", None, "Facebook did not say which permissions the sign-in has.", "Press Check again in a minute."))
        return out, st.get("account")
    if d.get("is_valid") is False:
        out.append(_check("valid", False, "Facebook says the sign-in is no longer valid.", "Accounts › Facebook › Connect again."))
    exp = int(d.get("expires_at") or 0)
    ends = datetime.fromtimestamp(exp, timezone.utc) if exp else None
    if ends and ends - _now() < timedelta(days=EXPIRY_WARN_DAYS):
        out.append(_check("expires", None, f"The sign-in ends {ends.date().isoformat()}.",
                          "Add the App secret (Accounts › Facebook) and connect again: the Page token then has no end date.", until=ends))
    elif ends:
        out[0] = _check("signin", True, out[0]["say"], until=ends)
    granted = set(d.get("scopes") or [])
    use_cases = f"https://developers.facebook.com/apps/{app[0]}/use_cases/"
    missing = [p for p in FB_PERMS if p not in granted]
    # One line per kind (6 Dec 2026: three missing Instagram permissions were three rows, each naming the Page again,
    # above the Instagram rows they caused): the ones posting needs, then the ones a feature needs.
    for needed, cid in ((True, "perm-needed"), (False, "perm-optional")):
        these = [p for p in missing if FB_PERMS[p][1] is needed]
        if not these:
            continue
        names = _and(these)
        out.append(_check(cid, False if needed else None,
                          f"The sign-in lacks {names}, so the studio cannot {_and([FB_PERMS[p][0] for p in these])}.",
                          f"Add {'it' if len(these) == 1 else 'them'} to your Meta app (Use cases › Customize › Permissions and features › Add), "
                          f"then Accounts › Facebook › Connect again and allow {'it' if len(these) == 1 else 'all of them'}.",
                          use_cases))
    if not missing:
        out.append(_check("permissions", True, "Every permission the studio uses is granted."))
    return out, st.get("account")


def _and(items: list[str]) -> str:
    items = list(items)
    return items[0] if len(items) == 1 else ", ".join(items[:-1]) + " and " + items[-1]


def _ig_checks() -> tuple[list[dict], str | None]:
    from studio.connectors import instagram_story as ig

    st = ig.status()
    if st.get("connected"):
        return [_check("account", True, f"Stories go to {st.get('account')}.")], st.get("account")
    return [_check("account", False, _scrub(st.get("error") or "No Instagram account is linked to the Page."),
                   "Link the Instagram professional account to the Page in Meta Business Suite, then Accounts › Facebook › Connect again.",
                   "https://business.facebook.com/latest/settings/instagram_account")], None


def _own_check(net: str) -> tuple[list[dict], str | None]:
    """Any other network the studio sends to itself (Mastodon, a webhook, a plugin): its stored sign-in, and the live look
    its connector offers (check())."""
    from studio.publish import _module

    try:
        mod = _module(net)
    except ValueError as err:  # a plugin that is off
        return [_check("signin", False, str(err), "Settings › Accounts › Plugins.")], None
    st = mod.status()
    if not st.get("connected"):
        return [_check("signin", False, _scrub(st.get("error") or f"{mod.NAME} is not connected."), f"Accounts › {mod.NAME} › Connect.")], st.get("account")
    until = _when(st.get("until"))
    live = mod.check() if callable(getattr(mod, "check", None)) else {"ok": True, "say": f"Connected to {st.get('account')}."}
    ok = live.get("ok") if live.get("ok") in (True, False) else None
    return [_check("signin", ok, _scrub(str(live.get("say") or "")), str(live.get("fix") or ""), until=until)], st.get("account")


def _sent_here(net: str) -> bool:
    """Connected, or it was until its sign-in ended."""
    from studio.publish import _module

    st = _module(net).status()
    return bool(st.get("connected") or st.get("error"))


def _bsky_checks() -> tuple[list[dict], str | None]:
    from studio.connectors import bluesky as bs

    st = bs.status()
    if not st.get("connected"):
        return [_check("signin", False, _scrub(st.get("error") or "Bluesky is not connected."), "Accounts › Bluesky › Sign in.")], st.get("account")
    until = _when(st.get("until"))
    out = [_check("signin", True, f"Signed in as {st.get('account')}" + (" with an app password." if st.get("via") != "signin" else "."), until=until)]
    if until and until - _now() < timedelta(days=EXPIRY_WARN_DAYS):
        out.append(_check("expires", None, f"The sign-in ends {until.date().isoformat()}; posts booked after that will not go out.",
                          "Accounts › Bluesky › Add app password: it never signs out.",
                          "https://bsky.app/settings/app-passwords"))
    out.extend(_bsky_video_checks(bs))
    return out, st.get("account")


def _bsky_video_checks(bs) -> list[dict]:
    """Can this account post a video today? Bluesky refuses video from an account whose email is not verified (the
    upload answers 401), and caps videos a day. com.atproto.server.getSession -> emailConfirmed;
    app.bsky.video.getUploadLimits -> canUpload, message (read 2026-11-18, atproto lexicons)."""
    out = []
    try:
        _did, pds, _handle, call = bs.account()
    except RuntimeError as err:
        return [_check("session", False, _scrub(str(err)), "Accounts › Bluesky › Sign in again.")]
    status, _, body = call("GET", f"{pds}/xrpc/com.atproto.server.getSession")
    sess = bs._json(body) if status == 200 else {}
    if sess.get("emailConfirmed") is False:
        out.append(_check("email", False, "The account's email is not verified, so Bluesky refuses its videos (the upload answers 401).",
                          "In Bluesky open Settings › Account › Email and verify it, then book the failed post again.",
                          "https://bsky.app/settings/account"))
    try:
        token = bs._service_token(pds, call, bs.VIDEO_DID, "app.bsky.video.getUploadLimits")
        status, _, body = bs._http("GET", f"{bs.VIDEO}/xrpc/app.bsky.video.getUploadLimits", headers={"authorization": f"Bearer {token}"})
    except RuntimeError:
        return out
    # A refusal comes as an error status with the reason in the body: 401 {canUpload: false, error: "unconfirmed_email",
    # message: "Confirm your email address to upload videos"} (seen 2026-11-18 on a new account).
    lim = bs._json(body)
    if lim.get("error") == "unconfirmed_email" and any(c["id"] == "email" for c in out):
        return out
    if lim.get("error") == "unconfirmed_email":
        out.append(_check("email", False, "The account's email is not verified, so Bluesky refuses its videos (the upload answers 401).",
                          "In Bluesky open Settings › Account › Email and verify it, then book the failed post again.",
                          "https://bsky.app/settings/account"))
    elif lim.get("canUpload") is False:
        out.append(_check("video", False, _scrub(f"Bluesky will not take a video from this account now: {lim.get('message') or lim.get('error') or 'no reason given'}."),
                          "Verify the account's email in Bluesky settings; a daily limit resets the next day."))
    elif lim.get("canUpload") is True and not out:
        left = lim.get("remainingDailyVideos")
        out.append(_check("video", True, "Bluesky takes videos from this account" + (f" ({left} left today)." if isinstance(left, int) else ".")))
    return out


# ---------- the posting log ----------

def _in_use(posts: list[dict], now: datetime) -> set[str]:
    nets = set()
    for p in posts:
        at = _when(p.get("at"))
        if p.get("network") in (None, "", "all") or not at:
            continue
        if p.get("status") in ("planned", "queued", "scheduled") and at >= now - timedelta(days=1):
            nets.add(p["network"])
        elif p.get("status") in ("posted", "failed", "missing") and at >= now - timedelta(days=IN_USE_DAYS):
            nets.add(p["network"])
    return nets


def last_failure(posts: list[dict], net: str, now: datetime) -> dict | None:
    """The newest post on this network that failed or went missing in the last FAIL_DAYS, unless a later one went out
    or that reel is booked again on this network (the fix the check itself gives)."""
    mine = sorted((p for p in posts if p.get("network") == net and _when(p.get("at"))), key=lambda p: _when(p["at"]))
    bad = None
    for p in mine:
        at = _when(p["at"])
        if at > now:
            continue
        if p.get("status") in ("failed", "missing") and at >= now - timedelta(days=FAIL_DAYS):
            bad = p
        elif p.get("status") == "posted" and bad and at > _when(bad["at"]):
            bad = None
    if bad and any(p.get("slug") == bad.get("slug") and p.get("status") in ("planned", "queued", "scheduled", "posted")
                   and _when(p["at"]) > _when(bad["at"]) for p in mine):
        return None
    return bad


def check(req: dict | None = None, posts: list[dict] | None = None) -> dict:
    req = req or {}
    now = _now()
    if posts is None:
        from studio import posting

        posts = posting.posts()
    used = _in_use(posts, now)
    asked = {n for n in (req.get("nets") or []) if isinstance(n, str) and re.fullmatch(r"[a-z0-9-]{1,40}", n)}
    nets = used | asked
    # A photo post's Story goes out through the same Instagram account as a reel's (studio.stills, publish.py), not Chrome.
    runners = {"youtube": _yt_checks, "facebook": _fb_checks, "instagram-story": _ig_checks, "photo-story": _ig_checks, "bluesky": _bsky_checks,
               "photo-facebook": _fb_checks, "photo-bluesky": _bsky_checks}
    runners |= {n: (lambda n=n: _own_check(n)) for n in networks.sent_by("studio") if n not in runners and n != "instagram"}
    by_hand = {n for n in HAND_UNTIL if not _sent_here(n)}
    out = []
    for net in sorted(nets | {n for n in STUDIO_NETS if n in nets or req.get("all")}, key=lambda n: (n not in STUDIO_NETS, n)):
        if net in runners and net not in by_hand:
            try:
                checks, account = runners[net]()
            except Exception as err:  # noqa: BLE001 - one network's problem never hides the others
                checks, account = [_check("error", None, _scrub(f"The check could not finish: {type(err).__name__}: {err}"), "Press Check again.")], None
            via = "studio"
        else:
            # Nothing booked here and no Chrome linked: the person posts it by hand, which needs no Chrome. Someone new
            # read "Problem: Your Chrome is not linked" about three networks the same page calls Ready (22 Dec 2026).
            by_chrome = net not in by_hand and (net in used or (net in CHROME_POSTS and req.get("chrome") is not False))
            via, account = ("chrome" if by_chrome else "hand"), None
            chrome = req.get("chrome") if via == "chrome" else None  # posted by hand: nothing to check here
            checks = [_check("chrome", True, "Your Chrome is linked: the studio posts here through it.")] if chrome is True else (
                [_check("chrome", False, "Your Chrome is not linked, so posts booked here wait.",
                        "Settings › General › Chrome link key, or open the studio's Chrome helper.")] if chrome is False else [])
            seen = (req.get("signins") or {}).get(net) if by_chrome and chrome is not False else None
            if seen is False:
                checks.append(_check("signin", False, f"{_name(net)} is signed out in Chrome.", f"Accounts › {_name(net)} › Sign in."))
            elif seen is True:
                checks.append(_check("signin", True, f"{_name(net)} is signed in in Chrome."))
        fail = last_failure(posts, net, now)
        if fail:
            note = str(fail.get("note") or "")
            # The failure a check on this network already names is not written out a second time.
            same = note and any(c["ok"] is False and c["say"][:60] and c["say"][:60] in note for c in checks)
            when = str(fail.get("at"))[:16].replace("T", " ")
            checks.append(_check("lastpost", False, _scrub(f"The post booked for {when} did not go out"
                                                          + (" because of the problem above." if same else f": {note}" if note else ".")),
                                 "Fix that, then Post › book it again (or post it by hand)." if same else
                                 "Fix what it says, then Post › book it again (or post it by hand)."))
        out.append({"network": net, "name": _name(net), "via": via, "account": account, "state": _state(checks), **health(via, checks, now), "checks": checks})
    counts = {k: sum(1 for n in out if n["state"] == k) for k in ("ok", "warn", "bad")}
    return {"at": now.isoformat(timespec="seconds"), "networks": out, "counts": counts}


def main(argv: list[str] | None = None) -> int:
    argv = sys.argv[1:] if argv is None else argv
    try:
        raw = sys.stdin.read() if not sys.stdin.isatty() else ""
        req = json.loads(raw or "{}")
        if (argv[:1] or [""])[0] != "check" or not isinstance(req, dict):
            raise ValueError("usage: python -m studio.netcheck check")
        out = {"ok": True, "data": check(req)}
    except Exception as err:  # noqa: BLE001
        out = {"ok": False, "error": _scrub(f"{type(err).__name__}: {err}"), "code": "bug", "status": 500}
    sys.stdout.write("RESULT " + json.dumps(out, ensure_ascii=False, default=str) + "\n")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
