"""Check every connection (studio.netcheck): which networks are in use, the latest failed post unless a later one went
out, Facebook permissions from debug_token turned into fixes, YouTube scopes from tokeninfo, Bluesky's sign-in end date,
Chrome-posted networks, and that one network's crash never hides the others. No network: every call is faked."""
import json
from datetime import datetime, timedelta, timezone

import pytest

from studio import netcheck as nc

NOW = datetime(2026, 11, 18, 20, 0, tzinfo=timezone(timedelta(hours=9)))
SECRET_TOKEN = "EAAB" + "z" * 40


def at(hours: float) -> str:
    return (NOW + timedelta(hours=hours)).isoformat(timespec="minutes")


@pytest.fixture(autouse=True)
def fixed_clock(monkeypatch):
    monkeypatch.setattr(nc, "_now", lambda: NOW)


def test_networks_in_use_and_the_latest_failure_unless_a_later_post_went_out():
    posts = [{"network": "bluesky", "status": "failed", "at": at(-1), "note": "Bluesky 401 (verify the account email)"},
             {"network": "x", "status": "failed", "at": at(-50)}, {"network": "x", "status": "posted", "at": at(-24)},
             {"network": "tiktok", "status": "scheduled", "at": at(20)},
             {"network": "pinterest", "status": "posted", "at": at(-24 * 45)},  # too old to count as in use
             {"network": "all", "status": "planned", "at": at(5)}]
    assert nc._in_use(posts, NOW) == {"bluesky", "x", "tiktok"}
    assert nc.last_failure(posts, "bluesky", NOW)["note"].startswith("Bluesky 401")
    assert nc.last_failure(posts, "x", NOW) is None, "a later post went out"
    old = [{"network": "x", "status": "failed", "at": at(-24 * 20)}]
    assert nc.last_failure(old, "x", NOW) is None, "older than 14 days"
    rebooked = [{"network": "bluesky", "slug": "focus", "status": "failed", "at": at(-1)},
                {"network": "bluesky", "slug": "focus", "status": "queued", "at": at(24 * 25)}]
    assert nc.last_failure(rebooked, "bluesky", NOW) is None, "booked again: handled"
    assert nc.last_failure(rebooked[:1] + [{**rebooked[1], "slug": "other"}], "bluesky", NOW) is not None, "another reel does not count"


def test_check_lists_each_network_with_its_fix_and_survives_one_crash(monkeypatch):
    monkeypatch.setattr(nc, "_bsky_checks", lambda: ([nc._check("signin", True, "Signed in as @shop.")], "@shop"))
    monkeypatch.setattr(nc, "_yt_checks", lambda: (_ for _ in ()).throw(RuntimeError("boom")))
    posts = [{"network": "bluesky", "status": "failed", "at": at(-1), "note": "Bluesky 401"},
             {"network": "youtube", "status": "scheduled", "at": at(3)}, {"network": "tiktok", "status": "scheduled", "at": at(3)}]
    out = nc.check({"chrome": False}, posts=posts)
    by = {n["network"]: n for n in out["networks"]}
    assert by["bluesky"]["state"] == "bad" and by["bluesky"]["checks"][-1]["id"] == "lastpost"
    assert by["youtube"]["state"] == "warn" and "could not finish" in by["youtube"]["checks"][0]["say"]
    assert by["tiktok"]["via"] == "chrome" and by["tiktok"]["state"] == "bad" and "not linked" in by["tiktok"]["checks"][0]["say"]
    assert [n["network"] for n in out["networks"]][:2] == ["bluesky", "youtube"], "the studio's own networks first"
    assert out["counts"] == {"ok": 0, "warn": 1, "bad": 2}
    unknown = nc.check({"chrome": None}, posts=[{"network": "x", "status": "scheduled", "at": at(3)}])
    assert unknown["networks"][0]["checks"] == [] and unknown["networks"][0]["state"] == "ok", "no Chrome news: no claim either way"


def test_the_networks_the_project_uses_are_in_use_before_anything_is_booked(monkeypatch):
    """BL-135: Settings › Accounts said "6 networks in use" above a check that said "No network is in use yet" (it only
    counted booked or posted networks). The page sends its list; each one is checked: the studio's own sign-ins, Chrome
    for the networks Chrome posts, nothing to claim for one posted by hand. A name that is not a network is dropped."""
    monkeypatch.setattr(nc, "_fb_checks", lambda: ([nc._check("signin", False, "Facebook is not connected.", "Accounts › Facebook › Connect.")], None))
    monkeypatch.setattr(nc, "_yt_checks", lambda: ([nc._check("signin", False, "YouTube is not connected.", "Accounts › YouTube › Connect YouTube.")], None))
    nets = ["youtube", "tiktok", "instagram", "facebook", "x", "linkedin", "../etc", "ＸＸ", 7]
    out = nc.check({"chrome": False, "nets": nets}, posts=[])
    by = {n["network"]: n for n in out["networks"]}
    assert sorted(by) == ["facebook", "instagram", "linkedin", "tiktok", "x", "youtube"]
    assert by["facebook"]["state"] == "bad" and by["youtube"]["via"] == "studio"
    # Nothing is booked on TikTok and no Chrome is linked: posted by hand, no problem to report (22 Dec 2026).
    assert by["tiktok"]["via"] == "hand" and by["tiktok"]["checks"] == [] and by["tiktok"]["state"] == "ok"
    assert {n["network"]: n["via"] for n in nc.check({"chrome": True, "nets": nets}, posts=[])["networks"]}["tiktok"] == "chrome"
    assert by["instagram"]["via"] == "hand" and by["instagram"]["checks"] == [] and by["instagram"]["state"] == "ok"
    assert sum(out["counts"].values()) == 6
    assert nc.check({"chrome": None}, posts=[])["networks"] == [], "no list and nothing booked: still nothing in use"


def test_facebook_permissions_come_from_debug_token_and_never_leak_the_token(monkeypatch):
    from studio.connectors import facebook as fb

    monkeypatch.setattr(fb, "status", lambda: {"connected": True, "account": "Shop Page", "error": None})
    monkeypatch.setattr(fb, "app", lambda: ("1234567890123456", "s" * 32))
    monkeypatch.setattr(fb, "_load", lambda: {"token": SECRET_TOKEN, "page_id": "1"})
    seen = {}

    def fake_get(path, token, **params):
        seen.update(path=path, token=token, **params)
        granted = [p for p in nc.FB_PERMS if p not in ("instagram_manage_insights", "pages_manage_posts")]
        return 200, {"data": {"is_valid": True, "expires_at": 0, "scopes": granted}}, b""

    monkeypatch.setattr(fb, "_get", fake_get)
    checks, account = nc._fb_checks()
    assert seen["path"] == "debug_token" and seen["token"] == "1234567890123456|" + "s" * 32 and seen["input_token"] == SECRET_TOKEN
    bad = {c["id"]: c for c in checks if c["ok"] is not True}
    assert bad["perm-needed"]["ok"] is False and "pages_manage_posts" in bad["perm-needed"]["say"], "posting needs it"
    assert bad["perm-optional"]["ok"] is None and "instagram_manage_insights" in bad["perm-optional"]["say"], "a feature, not posting"
    assert "developers.facebook.com/apps/1234567890123456/use_cases" in bad["perm-optional"]["url"]
    assert "Connect again" in bad["perm-optional"]["fix"]
    assert SECRET_TOKEN not in json.dumps(checks) and account == "Shop Page"


def test_youtube_scopes_from_tokeninfo_and_a_dead_sign_in(monkeypatch):
    from studio import youtube as y

    monkeypatch.setattr(y, "status", lambda: {"app": True})
    monkeypatch.setattr(y, "accounts", lambda: [{"id": "main", "channel": "Shop", "email": "a@b.c"}, {"id": "a2", "channel": "Vlog"}])

    def access_token():
        if y.ACCOUNT == "a2":
            raise RuntimeError("invalid_grant (the sign-in expired after about a week: your Google app is probably still in Testing)")
        return "ya29.secret"

    monkeypatch.setattr(y, "access_token", access_token)
    scopes = " ".join(s for s in nc.YT_SCOPES if not s.endswith("yt-analytics.readonly"))
    monkeypatch.setattr(y, "_call", lambda m, url, **kw: (200, {}, json.dumps({"scope": scopes}).encode()))
    checks, account = nc._yt_checks()
    by = {c["id"]: c for c in checks}
    assert by["signin-main"]["ok"] is True and by["scope-main-yt-analytics.readonly"]["ok"] is None
    assert by["signin-a2"]["ok"] is False and "Testing" in by["signin-a2"]["say"] and "audience" in by["signin-a2"]["url"]
    assert account == "Shop" and y.ACCOUNT == "main", "the account in use is put back"


def test_bluesky_says_an_unverified_email_blocks_videos(monkeypatch):
    """18 Nov: getUploadLimits answered 401 {canUpload: false, error: unconfirmed_email}; the post had failed with a bare 401."""
    from studio.connectors import bluesky as bs

    monkeypatch.setattr(bs, "account", lambda: ("did:plc:x", "https://pds.example", "shop", lambda m, url, **kw: (200, {}, b'{"handle": "shop"}')))
    monkeypatch.setattr(bs, "_service_token", lambda *a: "svc")
    monkeypatch.setattr(bs, "_http", lambda m, url, **kw: (401, {}, json.dumps({"canUpload": False, "error": "unconfirmed_email",
                                                                                  "message": "Confirm your email address to upload videos"}).encode()))
    checks = nc._bsky_video_checks(bs)
    assert [c["id"] for c in checks] == ["email"] and checks[0]["ok"] is False and "verify" in checks[0]["fix"]
    monkeypatch.setattr(bs, "_http", lambda m, url, **kw: (200, {}, json.dumps({"canUpload": True, "remainingDailyVideos": 24}).encode()))
    assert nc._bsky_video_checks(bs)[0]["say"].endswith("(24 left today).")


def test_bluesky_warns_before_a_browser_sign_in_ends(monkeypatch):
    from studio.connectors import bluesky as bs

    monkeypatch.setattr(nc, "_bsky_video_checks", lambda bs: [])
    monkeypatch.setattr(bs, "status", lambda: {"connected": True, "account": "@shop", "via": "signin", "until": at(24 * 5)})
    checks, _ = nc._bsky_checks()
    assert checks[1]["id"] == "expires" and checks[1]["ok"] is None and "app password" in checks[1]["fix"]
    monkeypatch.setattr(bs, "status", lambda: {"connected": True, "account": "@shop", "via": "app password"})
    assert [c["id"] for c in nc._bsky_checks()[0]] == ["signin"], "an app password never signs out"


def test_a_google_tools_sign_in_is_not_checked_as_a_channel(monkeypatch):
    """2 Dec: the account added for Search Console (no channel) showed four red 'cannot upload' lines in Accounts."""
    from studio import youtube as y

    monkeypatch.setattr(y, "status", lambda: {"app": True})
    monkeypatch.setattr(y, "accounts", lambda: [{"id": "main", "channel": "Shop"}, {"id": "a2", "email": "me@example.com", "tools": ["search"]}])
    monkeypatch.setattr(y, "access_token", lambda: "ya29.secret")
    monkeypatch.setattr(y, "_call", lambda m, url, **kw: (200, {}, json.dumps({"scope": " ".join(nc.YT_SCOPES)}).encode()))
    checks, account = nc._yt_checks()
    a2 = [c for c in checks if c["id"].endswith("a2") or "-a2-" in c["id"]]
    assert [c["ok"] for c in a2] == [True] and "Google tools (search)" in a2[0]["say"]
    assert account == "Shop"


def test_one_line_for_missing_feature_permissions_and_photo_stories_checked_as_instagram(monkeypatch):
    """6 Dec 2026: three missing Instagram permissions were three rows, photo-story was checked as a Chrome network under
    its raw id, and its failed post repeated the Instagram account problem word for word."""
    from studio.connectors import facebook as fb

    monkeypatch.setattr(fb, "status", lambda: {"connected": True, "account": "Shop Page", "error": None})
    monkeypatch.setattr(fb, "app", lambda: ("1234567890123456", "s" * 32))
    monkeypatch.setattr(fb, "_load", lambda: {"token": SECRET_TOKEN, "page_id": "1"})
    granted = [p for p in nc.FB_PERMS if not p.startswith("instagram_")]
    monkeypatch.setattr(fb, "_get", lambda path, token, **kw: (200, {"data": {"is_valid": True, "expires_at": 0, "scopes": granted}}, b""))
    checks, _ = nc._fb_checks()
    open_ = [c for c in checks if c["ok"] is not True]
    assert [c["id"] for c in open_] == ["perm-optional"]
    assert "instagram_basic, instagram_content_publish and instagram_manage_insights" in open_[0]["say"]
    gone = "Facebook does not show an Instagram account for this Page: link the Instagram professional account to the Page"
    monkeypatch.setattr(nc, "_ig_checks", lambda: ([nc._check("account", False, gone, "Link it, then connect again.")], None))
    posts = [{"network": "photo-story", "slug": "p1", "status": "failed", "at": at(-3), "note": gone + " in Meta Business Suite"}]
    out = nc.check({"chrome": True, "nets": ["photo-story"]}, posts=posts)
    ps = next(n for n in out["networks"] if n["network"] == "photo-story")
    assert ps["name"] == "Instagram Stories (photo posts)" and ps["via"] == "studio"
    assert [c["id"] for c in ps["checks"]] == ["account", "lastpost"]
    assert ps["checks"][1]["say"].endswith("because of the problem above.") and gone not in ps["checks"][1]["say"]


def test_each_network_says_signed_in_until_when_and_whether_a_post_will_go_out(monkeypatch):
    """BL-085. What is not known is null, never a guess, and an old failed post or a second channel stops nothing."""
    ok, bad = nc._check("signin", True, "Signed in."), nc._check("signin", False, "Bluesky is not connected.")
    by = lambda via, *checks: nc.health(via, list(checks), NOW)  # noqa: E731
    left = nc._check("signin", True, "Signed in.", until=NOW + timedelta(days=5, hours=2))
    assert by("studio", left) == {"signedIn": True, "until": (NOW + timedelta(days=5, hours=2)).isoformat(timespec="seconds"), "daysLeft": 5, "willPost": True, "why": None}
    over = by("studio", nc._check("signin", True, "Signed in.", until=NOW - timedelta(hours=1)))
    assert (over["signedIn"], over["daysLeft"], over["willPost"], over["why"]) == (False, 0, False, "The sign-in has ended.")
    assert (by("studio", bad)["signedIn"], by("studio", bad)["willPost"], by("studio", bad)["why"]) == (False, False, "Bluesky is not connected.")
    assert by("studio", ok, nc._check("lastpost", False, "The post did not go out."))["willPost"] is True
    assert by("studio", nc._check("signin-main", True, "Shop: signed in."), nc._check("signin-a2", False, "Vlog: gone"), nc._check("scope-a2-youtube.upload", False, "Vlog"))["willPost"] is True
    lacks = by("studio", nc._check("signin-main", True, "Shop: signed in."), nc._check("scope-main-youtube.upload", False, "Shop: the sign-in cannot upload."))
    assert (lacks["signedIn"], lacks["willPost"], lacks["why"]) == (True, False, "Shop: the sign-in cannot upload.")
    assert by("studio", nc._check("error", None, "The check could not finish."))["willPost"] is None
    assert by("hand") == {"signedIn": None, "until": None, "daysLeft": None, "willPost": None, "why": None}
    posts = [{"network": n, "status": "scheduled", "at": at(3)} for n in ("tiktok", "linkedin", "pinterest")]
    out = {n["network"]: n for n in nc.check({"chrome": True, "signins": {"tiktok": True, "linkedin": False, "pinterest": None}}, posts=posts)["networks"]}
    assert [(out[n]["signedIn"], out[n]["willPost"]) for n in ("tiktok", "linkedin", "pinterest")] == [(True, True), (False, False), (None, None)]
    assert out["linkedin"]["state"] == "bad" and "signed out" in out["linkedin"]["why"]
    assert nc.check({"chrome": False, "signins": {"tiktok": True}}, posts=posts[:1])["networks"][0]["willPost"] is False, "no Chrome, no post"


def test_the_end_of_a_sign_in_is_given_also_when_it_is_far_away(monkeypatch):
    from studio.connectors import bluesky as bs
    from studio.connectors import facebook as fb

    monkeypatch.setattr(nc, "_bsky_video_checks", lambda bs: [])
    monkeypatch.setattr(bs, "status", lambda: {"connected": True, "account": "@shop", "via": "signin", "until": at(24 * 40)})
    assert nc.health("studio", nc._bsky_checks()[0], NOW)["daysLeft"] == 40
    monkeypatch.setattr(fb, "status", lambda: {"connected": True, "account": "Shop Page", "error": None})
    monkeypatch.setattr(fb, "app", lambda: ("1234567890123456", "s" * 32))
    monkeypatch.setattr(fb, "_load", lambda: {"token": SECRET_TOKEN})
    for days, checks in ((40, ["signin", "permissions"]), (5, ["signin", "expires", "permissions"])):
        ends = int((NOW + timedelta(days=days, hours=1)).timestamp())
        monkeypatch.setattr(fb, "_get", lambda path, token, ends=ends, **kw: (200, {"data": {"is_valid": True, "expires_at": ends, "scopes": list(nc.FB_PERMS)}}, b""))
        got, _ = nc._fb_checks()
        assert [c["id"] for c in got] == checks and nc.health("studio", got, NOW)["daysLeft"] == days
