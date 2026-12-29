"""Mastodon and the webhook against a small server on this computer that answers as the real one is documented to:
a post goes out, waits while the video is made ready, is refused in plain words, is tried again on a passing trouble,
and is never posted twice. Nothing here reaches a real network."""
import base64
import hashlib
import hmac
import json
import re
import threading
from email import message_from_bytes
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

import pytest

from studio import networks, publish, youtube
from studio.connectors import REGISTRY, contract, kit, mastodon, webhook

TOKEN = "tok-not-a-real-one"
KEY = "whsec_" + base64.b64encode(bytes(range(32))).decode()


class Site(ThreadingHTTPServer):
    daemon_threads = True

    def __init__(self):
        super().__init__(("127.0.0.1", 0), Hand)
        self.calls, self.answers = [], {}
        self.at = f"http://127.0.0.1:{self.server_address[1]}"

    def say(self, method, path, *replies):
        """replies: (status, json) or (status, json, headers); the last one repeats."""
        self.answers[(method, path)] = list(replies)

    def asked(self, path):
        return [c for c in self.calls if c["path"] == path]


class Hand(BaseHTTPRequestHandler):
    def _do(self):
        body = self.rfile.read(int(self.headers.get("content-length") or 0))
        path = self.path.split("?")[0]
        self.server.calls.append({"method": self.command, "path": path, "headers": {k.lower(): v for k, v in self.headers.items()}, "body": body})
        replies = self.server.answers.get((self.command, path)) or [(404, {"error": "Record not found"})]
        status, out, *more = replies.pop(0) if len(replies) > 1 else replies[0]
        data = json.dumps(out).encode()
        self.send_response(status)
        for k, v in (more[0] if more else {}).items():
            self.send_header(k, v)
        self.send_header("content-length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    do_GET = do_POST = _do

    def log_message(self, *_a):
        pass


@pytest.fixture
def site(tmp_path, monkeypatch):
    s = Site()
    threading.Thread(target=s.serve_forever, kwargs={"poll_interval": 0.02}, daemon=True).start()
    monkeypatch.setattr(youtube, "SECRETS", tmp_path / "secrets")
    monkeypatch.setattr(mastodon, "_wait", lambda s: None)
    monkeypatch.setattr(kit, "_wait", lambda s: waited.append(s))
    waited = s.waited = []
    yield s
    s.shutdown()
    s.server_close()


@pytest.fixture
def reel(tmp_path):
    p = tmp_path / "cafe_reel.mp4"
    p.write_bytes(b"\x00\x00\x00\x18ftypmp42" + b"v" * 700_000)
    return p


def parts(call) -> dict:
    """The parts of a multipart body, read by the standard library: a real reader, not our own writer turned round."""
    m = message_from_bytes(b"content-type: " + call["headers"]["content-type"].encode() + b"\r\n\r\n" + call["body"])
    return {p.get_param("name", header="content-disposition"): p for p in m.get_payload()}


def instance(letters=500, size=100_000_000, kinds=("video/mp4", "image/png")):
    return {"configuration": {"statuses": {"max_characters": letters, "characters_reserved_per_url": 23},
                              "media_attachments": {"video_size_limit": size, "description_limit": 10, "supported_mime_types": list(kinds)}}}


def on_mastodon(site, **limits):
    site.say("GET", "/api/v2/instance", (200, instance(**limits)))
    site.say("GET", "/api/v1/accounts/verify_credentials", (200, {"username": "cafekumo"}))
    return mastodon.connect({"server": site.at, "token": TOKEN})


JOB = {"key": "k" * 32, "title": "Morning at the cafe", "language": "en"}


def test_every_connector_keeps_the_contract():
    assert {"mastodon", "webhook"} <= set(REGISTRY)
    assert {n: contract.problems(m) for n, m in REGISTRY.items() if contract.problems(m)} == {}


# ---------- Mastodon ----------

def test_mastodon_posts_once_the_server_has_the_video_ready(site, reel, capsys):
    st = on_mastodon(site)
    assert st == {"connected": True, "account": "@cafekumo@" + site.at[7:], "error": None}
    assert TOKEN not in json.dumps(st)
    site.say("POST", "/api/v2/media", (202, {"id": "77", "url": None}))
    site.say("GET", "/api/v1/media/77", (206, {"id": "77", "url": None}), (206, {"id": "77"}), (200, {"id": "77", "url": "https://x/v.mp4"}))
    site.say("POST", "/api/v1/statuses", (200, {"id": "900", "url": "https://mastodon.example/@cafekumo/900"}))

    out = mastodon.post(reel, "Good morning\n", None, job=JOB)

    assert out == {"url": "https://mastodon.example/@cafekumo/900", "remote_id": "900"}
    up = site.asked("/api/v2/media")[0]
    got = parts(up)
    assert got["file"].get_payload(decode=True) == reel.read_bytes() and got["file"].get_content_type() == "video/mp4"
    assert got["description"].get_payload() == "Morning at", "no longer than this server's own description limit"
    assert len(site.asked("/api/v1/media/77")) == 3
    sent = site.asked("/api/v1/statuses")[0]
    assert json.loads(sent["body"]) == {"status": "Good morning", "media_ids": ["77"], "visibility": "public", "language": "en"}
    assert sent["headers"]["idempotency-key"] == JOB["key"] and sent["headers"]["authorization"] == f"Bearer {TOKEN}"
    assert re.search(r"^PROGRESS \d+/100 ", capsys.readouterr().out, re.M)


def test_mastodon_takes_its_limits_from_the_server_and_falls_back_where_it_says_nothing(site, reel):
    on_mastodon(site, letters=11)
    assert mastodon.text_limit() == 11 and networks.text_max("mastodon") == 11
    with pytest.raises(RuntimeError, match="at most 11 letters and this post has 16") as e:
        mastodon.post(reel, "sixteen letters.", job=JOB)
    assert not publish.passing(e.value)
    site.say("GET", "/api/v2/instance", (200, instance(size=1000)))
    with pytest.raises(RuntimeError, match="at most 0 MB"):
        mastodon.post(reel, "hi", job=JOB)
    assert mastodon.text_limit() == 500, "the limit it said last is the one kept"
    site.say("GET", "/api/v2/instance", (200, instance(kinds=["image/png"])))
    with pytest.raises(RuntimeError, match="MP4"):
        mastodon.post(reel, "hi", job=JOB)
    assert not site.asked("/api/v2/media"), "nothing was sent"
    site.say("GET", "/api/v2/instance", (200, {"configuration": {"statuses": {"max_characters": "many"}}}))
    assert mastodon._limits(site.at) == {**mastodon.USUAL}


def test_mastodon_counts_a_link_as_the_server_does():
    assert mastodon.count("see https://example.org/" + "a" * 300, 23) == 4 + 23
    assert mastodon.count("おはよう👨‍👩‍👧", 23) == 5


def test_mastodon_refuses_a_bad_token_and_keeps_nothing(site):
    site.say("GET", "/api/v1/accounts/verify_credentials", (401, {"error": "The access token is invalid"}))
    with pytest.raises(ValueError, match="did not accept"):
        mastodon.connect({"server": site.at, "token": TOKEN})
    site.say("GET", "/api/v1/accounts/verify_credentials", (403, {"error": "outside the authorized scopes"}))
    with pytest.raises(ValueError, match="tick profile"):
        mastodon.connect({"server": site.at, "token": TOKEN})
    site.say("GET", "/api/v1/accounts/verify_credentials", (200, {"hello": "I am a blog"}))
    with pytest.raises(ValueError, match="does not answer like a Mastodon server"):
        mastodon.connect({"server": site.at, "token": TOKEN})
    with pytest.raises(ValueError, match="https"):
        mastodon.connect({"server": "http://mastodon.example.com", "token": TOKEN})
    assert mastodon.status()["connected"] is False


def test_a_redirect_never_carries_the_token_away(site):
    other = Site()
    threading.Thread(target=other.serve_forever, kwargs={"poll_interval": 0.02}, daemon=True).start()
    site.say("GET", "/api/v1/accounts/verify_credentials", (301, {}, {"location": other.at + "/api/v1/accounts/verify_credentials"}))
    with pytest.raises(ValueError, match="sends its visitors to"):
        mastodon.connect({"server": site.at, "token": TOKEN})
    other.shutdown()
    other.server_close()
    assert other.calls == []


def test_mastodon_says_a_refusal_plainly_and_tries_a_passing_trouble_again(site, reel):
    on_mastodon(site)
    site.say("POST", "/api/v2/media", (200, {"id": "1", "url": "https://x/v"}))
    site.say("POST", "/api/v1/statuses", (403, {"error": "This action is outside the authorized scopes"}))
    with pytest.raises(RuntimeError, match="write:statuses") as e:
        mastodon.post(reel, "hi", job=JOB)
    assert not publish.passing(e.value)
    site.say("POST", "/api/v1/statuses", (503, {}))
    with pytest.raises(kit.Later) as e:
        mastodon.post(reel, "hi", job=JOB)
    assert publish.passing(e.value)
    site.say("POST", "/api/v2/media", (429, {"error": "Too many requests"}, {"retry-after": "600"}))
    with pytest.raises(kit.Later) as e:
        mastodon.post(reel, "hi", job=JOB)
    assert publish.passing(e.value) and e.value.retry_after == 600
    site.say("POST", "/api/v2/media", (422, {"error": "Validation failed: File content type is invalid"}))
    with pytest.raises(RuntimeError, match="File content type is invalid") as e:
        mastodon.post(reel, "hi", job=JOB)
    assert not publish.passing(e.value)


def test_a_short_pause_is_waited_out_with_the_same_key(site, reel):
    on_mastodon(site)
    site.say("POST", "/api/v2/media", (200, {"id": "1", "url": "https://x/v"}))
    site.say("POST", "/api/v1/statuses", (503, {}, {"retry-after": "3"}), (200, {"id": "5", "url": "https://x/5"}))
    assert mastodon.post(reel, "hi", job=JOB)["remote_id"] == "5"
    assert site.waited == [3.0]
    assert [c["headers"]["idempotency-key"] for c in site.asked("/api/v1/statuses")] == [JOB["key"]] * 2


def test_mastodon_check_reads_the_account_now(site):
    on_mastodon(site)
    assert mastodon.check()["ok"] is True
    site.say("GET", "/api/v1/accounts/verify_credentials", (401, {}))
    assert mastodon.check()["ok"] is False


# ---------- webhook ----------

def verified(call) -> dict:
    """The event, after the check a receiver makes (Standard Webhooks, over the `event` text)."""
    h, event = call["headers"], parts(call)["event"].get_payload(decode=True)
    want = base64.b64encode(hmac.new(bytes(range(32)), f"{h['webhook-id']}.{h['webhook-timestamp']}.".encode() + event, hashlib.sha256).digest()).decode()
    assert h["webhook-signature"] == "v1," + want
    return json.loads(event)


def on_webhook(site, send="video"):
    site.say("POST", "/hook", (200, {}))
    return webhook.connect({"url": site.at + "/hook?key=s3cret", "secret": KEY, "send": send})


def test_the_signature_is_the_one_in_the_standards_own_example():
    # docs of Standard Webhooks: the reference libraries' test vector
    assert webhook.sign("whsec_MfKQ9r8GKYqrTwjUPD8ILPZIo2LaLaSw", "msg_p5jXN8AQM9LWM0D4loKWxJek", 1614265330, '{"test": 2432232314}') == "v1,g0hM9SsE+OTPJTGt/tmIKtSyZlE3uFJELVlNIOLJ1OE="


def test_the_webhook_gets_the_file_the_words_and_a_signature(site, reel):
    st = on_webhook(site)
    assert st == {"connected": True, "account": site.at[7:], "error": None}, "the address may hold a key: only its host is shown"
    assert verified(site.calls[0])["type"] == "lazycow.test" and "video" not in parts(site.calls[0])
    site.say("POST", "/hook", (200, {"url": "https://example.org/p/1"}))
    out = webhook.post(reel, "Good morning", None, job={**JOB, "slug": "cafe-1", "seconds": 12.5, "tags": ["#cafe"], "link": "https://cafe.example"})
    assert out["url"] == "https://example.org/p/1"
    call = site.calls[-1]
    event = verified(call)
    data, video = event["data"], parts(call)["video"].get_payload(decode=True)
    assert event["type"] == "post.due" and re.fullmatch(r"\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ", event["timestamp"])
    assert data["text"] == "Good morning" and data["id"] == "cafe-1" and data["tags"] == ["#cafe"]
    assert video == reel.read_bytes() and hashlib.sha256(video).hexdigest() == data["video"]["sha256"] and data["video"]["bytes"] == len(video)
    assert data["video"]["path"] == str(reel), "a receiver on this very computer may open the file itself"
    webhook.post(reel, "Good morning", None, job=JOB)
    assert site.calls[-1]["headers"]["webhook-id"] == call["headers"]["webhook-id"], "the same post: the same id"


def test_a_path_of_this_computer_is_never_told_to_another(site, reel, monkeypatch):
    on_webhook(site, "words")
    webhook.SECRET.save({**webhook.SECRET.load(), "url": "https://hooks.example.org/a", "host": "hooks.example.org"})
    seen = {}
    monkeypatch.setattr(kit, "call", lambda m, url, **k: seen.update(k) or kit.Answer(200, {}, b"{}"))
    webhook.post(reel, "hi", None, job=JOB)
    event = next(p for p in seen["data"].parts if isinstance(p, bytes) and b'"post.due"' in p)
    assert str(reel.parent).encode() not in event and json.loads(event)["data"]["video"]["attached"] is False
    assert not any(not isinstance(p, bytes) for p in seen["data"].parts), "words only: no file"


def test_410_switches_the_webhook_off(site, reel):
    on_webhook(site)
    site.say("POST", "/hook", (410, {}))
    with pytest.raises(RuntimeError, match="gone") as e:
        webhook.post(reel, "hi", None, job=JOB)
    assert not publish.passing(e.value)
    st = webhook.status()
    assert st["connected"] is False and "410" in st["error"]
    n = len(site.calls)
    with pytest.raises(RuntimeError, match="not connected"):
        webhook.post(reel, "hi", None, job=JOB)
    assert len(site.calls) == n, "nothing is sent there again"


@pytest.mark.parametrize("status,more,again,words", [
    (503, {}, True, "HTTP 503"), (429, {"retry-after": "900"}, True, "pause of 900 s"), (502, {}, True, "HTTP 502"),
    (413, {}, False, "Words and facts only"), (302, {"location": "http://127.0.0.1:1/"}, False, "final address"), (400, {}, False, "refused it")])
def test_each_answer_is_read_for_what_it_means(site, reel, status, more, again, words):
    on_webhook(site)
    n = len(site.calls)
    site.say("POST", "/hook", (status, {}, more))
    with pytest.raises(RuntimeError, match=words) as e:
        webhook.post(reel, "hi", None, job=JOB)
    assert publish.passing(e.value) is again
    assert len(site.calls) == n + 1


def test_the_webhook_is_not_connected_when_the_test_does_not_arrive(site):
    site.say("POST", "/hook", (404, {"error": "unknown workflow"}))
    with pytest.raises(ValueError, match="unknown workflow"):
        webhook.connect({"url": site.at + "/hook", "secret": KEY})
    with pytest.raises(ValueError, match="Make a key"):
        webhook.connect({"url": site.at + "/hook", "secret": "hunter2"})
    with pytest.raises(ValueError, match="https"):
        webhook.connect({"url": "http://hooks.example.org/a", "secret": KEY})
    assert webhook.status()["connected"] is False


def test_which_addresses_are_taken():
    for good in ("https://hooks.example.org/a?b=c", "http://localhost:5678/x", "http://192.168.1.20/x", "http://n8n:5678/x", "http://nas.local/x", "http://[::1]:80/x"):
        assert kit.address(good) == good
    for bad in ("http://example.org/", "ftp://example.org/", "https://me:pw@example.org/", "http://169.254.169.254/latest", "http://0.0.0.0/", "https://", "", "https://a b/"):
        with pytest.raises(ValueError):
            kit.address(bad)


# ---------- through studio.publish ----------

def test_one_booking_keeps_one_key_and_two_bookings_never_share_it(monkeypatch):
    rows = [{"id": 3, "created": "2026-12-28 10:00:00"}]
    monkeypatch.setattr(publish.posting, "posts", lambda: rows)
    monkeypatch.setattr("studio.reels.get_reel", lambda s: {"slug": s, "title_ja": "朝のカフェ", "shots": [{"sec": 2}, {"sec": 3.5}]})
    a = publish._job("cafe-1", "mastodon", 3)
    assert a["key"] == publish._job("cafe-1", "mastodon", 3)["key"] and re.fullmatch(r"[0-9a-f]{32}", a["key"])
    assert (a["title"], a["language"], a["seconds"]) == ("朝のカフェ", "ja", 5.5)
    rows[0]["created"] = "2026-12-28 11:00:00"  # the row was dropped and its number given out again
    assert publish._job("cafe-1", "mastodon", 3)["key"] != a["key"]


def test_the_pages_list_holds_no_secret(site):
    on_mastodon(site)
    on_webhook(site)
    said = json.dumps(publish.connections())
    assert '"mastodon"' in said and '"webhook"' in said
    for secret in (TOKEN, KEY, "s3cret"):
        assert secret not in said


def test_a_request_that_must_go_out_once_is_not_called_later_when_its_answer_is_lost(monkeypatch):
    import socket
    import urllib.error

    from studio.connectors import kit

    def fails(err):
        opener = type("Opener", (), {"open": lambda self, *a, **k: (_ for _ in ()).throw(err)})
        monkeypatch.setattr(kit.urllib.request, "build_opener", lambda *a: opener())

    for lost in (TimeoutError("timed out"), urllib.error.URLError(ConnectionResetError(10054, "reset"))):
        fails(lost)
        with pytest.raises(RuntimeError) as e:
            kit.call("POST", "https://x.example/", data=b"", once=True, name="Town")
        assert not isinstance(e.value, kit.Later) and "did not say" in str(e.value) and not publish.passing(e.value)
        with pytest.raises(kit.Later):
            kit.call("GET", "https://x.example/")
    for never in (ConnectionRefusedError(10061, "refused"), socket.gaierror(11001, "getaddrinfo failed")):
        fails(urllib.error.URLError(never))
        with pytest.raises(kit.Later):
            kit.call("POST", "https://x.example/", data=b"", once=True)
