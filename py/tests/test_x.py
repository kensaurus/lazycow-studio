"""X's paid API (studio.connectors.x) against a small server on this computer that answers as docs.x.com describes: the
sign-in, the video in pieces, the post, and every "no" in plain words. Nothing here reaches X."""
import json
import threading
import time
import urllib.parse
from datetime import datetime, timedelta, timezone

import pytest

from studio import config, networks, perf, posting, publish, youtube
from studio.connectors import contract, kit, x
from studio.lock import only
from tests.test_connectors_own import Site, parts

CID = "Q2xpZW50LWZvci10ZXN0cy0xMjM0"
ME = (200, {"data": {"id": "42", "username": "cafekumo", "name": "Cafe"}})
TOKENS = {"token_type": "bearer", "expires_in": 7200, "access_token": "acc-1", "refresh_token": "ref-1", "scope": " ".join(x.SCOPES)}
NO_CREDITS = (402, {"title": "Payment Required", "type": "https://api.x.com/2/problems/credits-depleted", "detail": "Your enrolled account does not have any credits."})
JOB = {"key": "k" * 32}


@pytest.fixture
def site(tmp_path, monkeypatch):
    s = Site()
    threading.Thread(target=s.serve_forever, kwargs={"poll_interval": 0.02}, daemon=True).start()
    (tmp_path / "secrets").mkdir()
    monkeypatch.setattr(youtube, "SECRETS", tmp_path / "secrets")
    monkeypatch.setattr(x, "API", s.at)
    monkeypatch.setattr(x, "PIECE", 300_000)
    s.waited = []
    monkeypatch.setattr(x, "_wait", s.waited.append)
    monkeypatch.setattr(kit, "_wait", s.waited.append)
    s.say("POST", "/2/oauth2/token", (200, TOKENS))
    s.say("GET", "/2/users/me", ME)
    s.say("POST", "/2/media/upload/initialize", (200, {"data": {"id": "77", "media_key": "13_77"}}))
    s.say("POST", "/2/media/upload/77/append", (200, {"data": {"expires_at": 1}}))
    s.say("POST", "/2/media/upload/77/finalize", (200, {"data": {"id": "77", "processing_info": {"state": "pending", "check_after_secs": 3}}}))
    s.say("GET", "/2/media/upload", (200, {"data": {"processing_info": {"state": "in_progress", "check_after_secs": 1}}}), (200, {"data": {"processing_info": {"state": "succeeded"}}}))
    s.say("POST", "/2/tweets", (201, {"data": {"id": "900", "text": "hi"}}))
    yield s
    s.shutdown()
    s.server_close()


@pytest.fixture
def reel(tmp_path):
    p = tmp_path / "cafe_reel.mp4"
    p.write_bytes(b"\x00\x00\x00\x18ftypmp42" + b"v" * 700_000)
    return p


def sign_in(links="out", **more):
    x.setup({"client_id": CID, "links": links, **more})
    q = urllib.parse.parse_qs(urllib.parse.urlsplit(x.start_signin({}, 4317)["url"]).query)
    return x.finish_signin({"code": "c-1", "state": q["state"][0]}, 4317), q


def test_it_is_a_connector_and_waits_for_nobody():
    assert contract.problems(x) == []
    assert networks.facts()["x"]["send"] == "studio" and networks.facts()["x"]["optional"] is True


def test_signing_in_goes_through_x_and_comes_back_to_this_computer(site):
    assert x.status() == {"connected": False, "account": None, "error": None}
    with pytest.raises(ValueError, match="Client ID"):
        x.start_signin({}, 4317)
    st, q = sign_in()
    assert (st["connected"], st["account"], st["links"]) == (True, "@cafekumo", "out")
    assert q["redirect_uri"] == ["http://127.0.0.1:4317/oauth/x"] and q["code_challenge_method"] == ["S256"] and q["client_id"] == [CID]
    assert q["scope"] == ["tweet.read tweet.write users.read media.write offline.access"]
    form = urllib.parse.parse_qs(site.asked("/2/oauth2/token")[0]["body"].decode())
    assert form["code"] == ["c-1"] and form["client_id"] == [CID] and 43 <= len(form["code_verifier"][0]) <= 128
    assert "authorization" not in site.asked("/2/oauth2/token")[0]["headers"]
    for said in (st, x.signin(4317)):
        assert not any(t in json.dumps(said) for t in ("acc-1", "ref-1"))
    assert not any(t in f.read_bytes() for f in youtube.SECRETS.glob("x*.bin") for t in (b"acc-1", b"ref-1")) or youtube.os.name != "nt"


def test_an_app_with_a_secret_signs_its_requests_and_the_secret_never_comes_back(site):
    sign_in(client_secret="s3cret-" + "a" * 30)
    assert site.asked("/2/oauth2/token")[0]["headers"]["authorization"].startswith("Basic ")
    assert "s3cret" not in json.dumps([x.signin(4317), x.status()])


@pytest.mark.parametrize("params,says", [({"error": "access_denied"}, "Cancel"), ({"code": "c", "state": "made-up"}, "not started from the studio"), ({}, "not started from the studio")])
def test_a_sign_in_that_was_stopped_or_made_up_is_refused(site, params, says):
    x.setup({"client_id": CID})
    x.start_signin({}, 4317)
    with pytest.raises(ValueError, match=says):
        x.finish_signin(params, 4317)
    assert not x.status()["connected"] and not site.asked("/2/oauth2/token")


@pytest.mark.parametrize("minutes,comes_back", [(45, True), (61, False)])
def test_x_s_page_may_stay_open_for_an_hour(site, monkeypatch, minutes, comes_back):
    x.setup({"client_id": CID})
    q = urllib.parse.parse_qs(urllib.parse.urlsplit(x.start_signin({}, 4317)["url"]).query)
    now = time.time
    monkeypatch.setattr(x.time, "time", lambda: now() + minutes * 60)
    if comes_back:
        assert x.finish_signin({"code": "c-1", "state": q["state"][0]}, 4317)["connected"]
    else:
        with pytest.raises(ValueError, match="longer than an hour"):
            x.finish_signin({"code": "c-1", "state": q["state"][0]}, 4317)


@pytest.mark.parametrize("named,ok", [("media", True), ("media.write", True), ("", False)])
def test_x_may_call_the_right_to_send_media_by_its_new_name(site, monkeypatch, named, ok):
    """X's page asks for media.write and its answer says media (1 Jan 2027)."""
    monkeypatch.setitem(TOKENS, "scope", f"users.read tweet.read tweet.write {named} offline.access")
    if ok:
        assert sign_in()[0]["connected"]
    else:
        with pytest.raises(ValueError, match="missing: media"):
            sign_in()
        assert not x.status()["connected"]


def test_a_way_back_works_once(site):
    _, q = sign_in()
    with pytest.raises(ValueError, match="already used"):
        x.finish_signin({"code": "c-1", "state": q["state"][0]}, 4317)


@pytest.mark.parametrize("cid", ["", "short", "has spaces and ümlauts in it, long enough", "<script>alert(1)</script>"])
def test_a_client_id_that_cannot_be_one_is_said(site, cid):
    with pytest.raises(ValueError, match="Client ID"):
        x.setup({"client_id": cid})


def test_the_link_can_be_changed_without_signing_in_again_but_another_app_needs_it(site):
    sign_in()
    x.setup({"client_id": CID, "links": "keep"})
    assert x.status()["connected"] and x.status()["links"] == "keep"
    x.setup({"client_id": CID[::-1]})
    assert not x.status()["connected"]


def test_no_credits_at_the_sign_in_is_said_as_that(site):
    site.say("GET", "/2/users/me", NO_CREDITS)
    with pytest.raises(ValueError, match="no credits left"):
        sign_in()


def test_a_post_goes_out_in_pieces_and_without_its_link(site, reel, capsys):
    sign_in()
    out = x.post(reel, "おはよう\nhttps://cafe.example/x\n", None, job=JOB)
    assert out == {"url": "https://x.com/cafekumo/status/900", "remote_id": "900"}
    assert json.loads(site.asked("/2/media/upload/initialize")[0]["body"]) == {"media_type": "video/mp4", "total_bytes": reel.stat().st_size, "media_category": "tweet_video"}
    got = [parts(c) for c in site.asked("/2/media/upload/77/append")]
    assert [g["segment_index"].get_payload() for g in got] == ["0", "1", "2"]
    assert b"".join(g["media"].get_payload(decode=True) for g in got) == reel.read_bytes()
    sent = site.asked("/2/tweets")[0]
    assert json.loads(sent["body"]) == {"text": "おはよう", "media": {"media_ids": ["77"]}}
    assert sent["headers"]["idempotency-key"] == JOB["key"] and sent["headers"]["authorization"] == "Bearer acc-1"
    assert site.waited == [3.0, 1.0], "as long as X asks for"
    assert "PROGRESS 100/100" in capsys.readouterr().out


def test_the_link_stays_when_it_is_wanted(site, reel):
    sign_in(links="keep")
    x.post(reel, "Morning\nhttps://cafe.example/x")
    assert json.loads(site.asked("/2/tweets")[0]["body"])["text"] == "Morning\nhttps://cafe.example/x"


def test_too_many_letters_are_said_before_anything_is_sent_or_paid(site, reel):
    sign_in()
    with pytest.raises(RuntimeError, match="at most 280 letters .* has 282"):
        x.post(reel, "あ" * 141)
    assert not site.asked("/2/media/upload/initialize")


@pytest.mark.parametrize("answer,says", [
    (NO_CREDITS, "no credits left"),
    ((403, {"title": "Forbidden", "detail": "You are not allowed to create a Tweet with duplicate content."}), "exact words"),
    ((429, {"title": "SpendCapReached", "type": "https://api.x.com/2/problems/spend-cap-reached", "detail": "Spend cap reached"}), "monthly limit you set"),
    ((403, {"title": "Forbidden", "detail": "You are not permitted to perform this action."}), "Read and write"),
    ((400, {"errors": [{"message": "Your media IDs are invalid."}], "title": "Invalid Request"}), "Your media IDs are invalid|Invalid Request|HTTP 400"),
])
def test_a_no_is_said_in_plain_words_and_not_tried_again(site, reel, answer, says):
    sign_in()
    site.say("POST", "/2/tweets", answer)
    with pytest.raises(RuntimeError, match=says) as e:
        x.post(reel, "hello")
    assert not publish.passing(e.value) and len(site.asked("/2/tweets")) == 1 and "acc-1" not in str(e.value)


def test_too_many_at_once_is_worth_another_try(site, reel):
    sign_in()
    site.say("POST", "/2/tweets", (429, {"title": "Too Many Requests", "detail": "Too Many Requests"}))
    with pytest.raises(kit.Later) as e:
        x.post(reel, "hello")
    assert publish.passing(e.value)


def test_a_video_x_cannot_use_says_why(site, reel):
    sign_in()
    site.say("GET", "/2/media/upload", (200, {"data": {"processing_info": {"state": "failed", "error": {"code": 1, "name": "InvalidMedia", "message": "Unsupported video format"}}}}))
    with pytest.raises(RuntimeError, match="Unsupported video format"):
        x.post(reel, "hello")
    assert not site.asked("/2/tweets")


def test_a_lost_answer_is_looked_up_among_the_newest_posts(site, reel):
    sign_in()
    site.say("POST", "/2/tweets", (503, {}))
    now = datetime.now(timezone.utc)
    old = {"id": "1", "text": "hello", "created_at": "2026-01-01T00:00:00.000Z"}
    site.say("GET", "/2/users/42/tweets", (200, {"data": [old]}), (200, {"data": [{"id": "901", "text": "hello https://t.co/abc", "created_at": now.isoformat().replace("+00:00", "Z")}, old]}))
    assert x.post(reel, "hello")["remote_id"] == "901"
    site.say("GET", "/2/users/42/tweets", (200, {"data": [{"id": "902", "text": "Work&amp;Play &lt;3 https://t.co/abc", "created_at": now.isoformat().replace("+00:00", "Z")}]}))
    assert x.post(reel, "Work&Play <3")["remote_id"] == "902", "X writes & as &amp;"
    site.say("GET", "/2/users/42/tweets", (200, {"data": [old]}))
    with pytest.raises(kit.Unsure, match="did not say whether"):
        x.post(reel, "hello")
    assert len(site.asked("/2/tweets")) == 3, "once for each of the three posts"


def test_the_sign_in_is_renewed_and_the_new_one_kept(site, reel):
    sign_in()
    x.SESSION.save({**x.SESSION.load(), "expires": time.time() - 1})
    site.say("POST", "/2/oauth2/token", (200, {**TOKENS, "access_token": "acc-2", "refresh_token": "ref-2"}))
    x.post(reel, "hello")
    form = urllib.parse.parse_qs(site.asked("/2/oauth2/token")[-1]["body"].decode())
    assert form["grant_type"] == ["refresh_token"] and form["refresh_token"] == ["ref-1"]
    assert site.asked("/2/tweets")[0]["headers"]["authorization"] == "Bearer acc-2" and x.SESSION.load()["refresh"] == "ref-2"


def test_a_token_x_no_longer_takes_is_renewed_once(site):
    sign_in()
    site.say("GET", "/2/tweets", (401, {"title": "Unauthorized"}), (200, {"data": []}))
    site.say("POST", "/2/oauth2/token", (200, {**TOKENS, "access_token": "acc-2"}))
    assert x.numbers(["900"]) == {}
    assert [c["headers"]["authorization"] for c in site.asked("/2/tweets")] == ["Bearer acc-1", "Bearer acc-2"]


def test_a_sign_in_that_ended_says_so_and_stays_ended(site, reel):
    sign_in()
    x.SESSION.save({**x.SESSION.load(), "expires": time.time() - 1})
    site.say("POST", "/2/oauth2/token", (400, {"error": "invalid_request", "error_description": "Value passed for the token was invalid."}))
    with pytest.raises(RuntimeError, match="sign-in ended"):
        x.post(reel, "hello")
    st = x.status()
    assert (st["connected"], st["account"]) == (False, "@cafekumo") and "Connect with X" in st["error"]
    assert x.check()["ok"] is False


def test_a_network_that_is_away_does_not_end_the_sign_in(site):
    sign_in()
    x.SESSION.save({**x.SESSION.load(), "expires": time.time() - 1})
    site.say("POST", "/2/oauth2/token", (503, {}))
    assert x.check()["ok"] is None and x.status()["connected"]


def test_taking_it_off_forgets_the_sign_in_and_keeps_the_app(site):
    sign_in()
    x.disconnect()
    assert not x.status()["connected"] and x.signin(4317)["ready"] and len(site.asked("/2/oauth2/revoke")) == 1
    sign_in(client_secret="s" * 40)
    x.disconnect()
    assert site.asked("/2/oauth2/revoke")[-1]["headers"]["authorization"].startswith("Basic "), "X takes it from a Web App only with its secret"


def test_nothing_changes_the_sign_in_while_it_is_being_renewed(site, monkeypatch):
    """A renewal that ended after Disconnect put the sign-in back."""
    sign_in()
    monkeypatch.setattr(x, "REFRESH_WAIT", 0.2)
    with only(youtube.SECRETS, "x.lock", 1) as mine:
        assert mine
        for change in (x.disconnect, lambda: x.setup({"client_id": "B" * 34})):
            with pytest.raises(ValueError, match="Try again in a minute"):
                change()
        x.SESSION.save({**x.SESSION.load(), "expires": 0})
        with pytest.raises(kit.Later) as busy:
            x._fresh()
    assert publish.passing(busy.value), "it goes out a few minutes later"
    x.disconnect()
    assert not x.status()["connected"]


def test_its_own_numbers_are_read_only_while_it_is_connected(site):
    post = {"id": 5, "slug": "cafe", "network": "x", "url": "https://x.com/cafekumo/status/900001", "remote_id": ""}
    col = perf.COLLECTORS["x"]
    assert not perf.collected(post), "read in Chrome or typed in, as before"
    sign_in()
    assert perf.collected(post) and not perf.collected({**post, "url": ""})
    site.say("GET", "/2/tweets", (200, {"data": [{"id": "900001", "public_metrics": {"impression_count": 120, "like_count": 4, "reply_count": 1, "retweet_count": 2, "quote_count": 1, "bookmark_count": 3}}]}))
    out, notes = col.fetch([post, {**post, "id": 6, "slug": "gone", "url": "https://x.com/cafekumo/status/900002"}])
    assert out[0]["numbers"] == {"views": 120, "likes": 4, "comments": 1, "shares": 3, "saves": 3} and out[0]["remote_id"] == "900001"
    assert len(out) == 1 and "gone" in notes[0] and col.gone == [6]
    x.disconnect()
    assert not perf.collected(post), "seen at once, although the answer is kept"


def test_a_deleted_post_is_asked_for_once_per_checkpoint(site, monkeypatch):
    sign_in()
    at = (datetime.now(timezone.utc) - timedelta(hours=30)).isoformat(timespec="minutes")
    pid = posting.record("cafe", "x", "posted", at, "900009", "https://x.com/cafekumo/status/900009")
    site.say("GET", "/2/tweets", (200, {"data": []}))
    for fresh in (False, False, True):
        perf.collect({"post_ids": [pid], "fresh": fresh})
    assert len(site.asked("/2/tweets")) == 2, "once by itself, once because a person pressed"


def test_the_connection_check_says_nothing_about_x_until_it_is_connected(site, monkeypatch):
    from studio import netcheck

    planned = [{"id": 1, "slug": "cafe", "network": "x", "status": "planned", "at": datetime.now(timezone.utc).isoformat()}]
    look = lambda: next(n for n in netcheck.check({"chrome": True, "nets": ["x"]}, planned)["networks"] if n["network"] == "x")  # noqa: E731
    assert (look()["via"], look()["checks"]) == ("hand", []), "not \"the studio posts here through your Chrome\""
    sign_in()
    assert look()["via"] == "studio" and "@cafekumo" in look()["checks"][0]["say"]
    x.SESSION.save({**x.SESSION.load(), "ran_out": True})
    assert look()["state"] == "bad"


def test_the_words_and_the_count_are_the_ones_the_page_shows():
    from studio.reels import x_length

    for c in json.loads((config.ROOT / "test" / "fixtures" / "x-text.json").read_text(encoding="utf-8")):
        assert (x.words(c["text"], "out"), x.words(c["text"], "keep"), x_length(c["text"])) == (c["out"], c["keep"], c["count"]), c["text"]
