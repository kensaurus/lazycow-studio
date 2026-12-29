"""The example plugin (examples/plugins/peertube), turned on as a person would and run against a small server on this
computer that answers as PeerTube's own documentation says. Nothing here reaches a real server."""
import shutil
import time
import urllib.parse
from pathlib import Path

import pytest
from tests.test_connectors_own import parts, reel, site  # noqa: F401 - the same stand-in server and file

from studio import plugins, publish

HERE = Path(__file__).resolve().parents[2] / "examples" / "plugins" / "peertube"
JOB = {"key": "k", "title": "Morning at the cafe", "language": "en", "tags": ["#cafe", "a", "morning", "cafe", "1", "tokyo", "coffee", "bread", "sea"]}


@pytest.fixture
def tube(site, tmp_path, monkeypatch):  # noqa: F811
    monkeypatch.setattr(plugins, "HOME", tmp_path / "home")
    monkeypatch.setattr(plugins, "_loaded", {})
    shutil.copytree(HERE, tmp_path / "home" / "plugins" / "peertube", ignore=shutil.ignore_patterns("__pycache__"))
    row = plugins.listing()["plugins"][0]
    assert row["problem"] == "" and row["on"] is False
    plugins.turn("peertube", True, row["hash"])
    site.say("GET", "/api/v1/oauth-clients/local", (200, {"client_id": "cid", "client_secret": "cs"}))
    site.say("POST", "/api/v1/users/token", (200, token("a1", "r1")))
    site.say("GET", "/api/v1/users/me", (200, {"username": "kumo", "videoChannels": [{"id": 3, "name": "cafe_kumo", "displayName": "Cafe Kumo"}, {"id": 4, "name": "second", "displayName": "Second"}]}))
    site.say("POST", "/api/v1/videos/upload", (200, {"video": {"id": 8, "uuid": "9c9de5e8-0a1e-484a-b099-e80766180a6d", "shortUUID": "2y84q2MQUMWPbiEcxNXMgC"}}))
    return publish._registry()["peertube"]


def token(access, refresh, lasts=86400):
    return {"token_type": "Bearer", "access_token": access, "refresh_token": refresh, "expires_in": lasts, "refresh_token_expires_in": 1209600}


def join(tube, site, **more):  # noqa: F811
    return tube.connect({"server": site.at, "username": "kumo", "password": "test-only-word", **more})


def said(call) -> dict:
    return dict(urllib.parse.parse_qsl(call["body"].decode()))


def test_the_password_is_used_once_and_not_kept(tube, site, tmp_path):  # noqa: F811
    st = join(tube, site)
    assert st["connected"] is True and st["account"].startswith("Cafe Kumo · 127.0.0.1") and st["until"] > "2026"
    assert said(site.asked("/api/v1/users/token")[0]) == {"client_id": "cid", "client_secret": "cs", "grant_type": "password", "username": "kumo", "password": "test-only-word"}
    from studio.connectors import kit
    kept = kit.Secret("plugin-peertube").load()
    assert "test-only-word" not in str(kept) and kept["channel"] == 3


def test_a_video_goes_to_the_channel_with_what_the_server_allows(tube, site, reel):  # noqa: F811
    join(tube, site, channel="@second", privacy="2")
    out = tube.post(reel, "Good morning\nhttps://cafe.example", job=JOB)
    assert out == {"url": f"{site.at}/w/2y84q2MQUMWPbiEcxNXMgC", "remote_id": "9c9de5e8-0a1e-484a-b099-e80766180a6d"}
    up = site.asked("/api/v1/videos/upload")[0]
    got = {k: p.get_payload(decode=True) for k, p in parts(up).items()}
    assert up["headers"]["authorization"] == "Bearer a1" and got.pop("videofile") == reel.read_bytes()
    assert {k: v.decode() for k, v in got.items()} == {"channelId": "4", "name": "Morning at the cafe", "privacy": "2", "description": "Good morning\nhttps://cafe.example",
                                                      "language": "en", "tags[0]": "cafe", "tags[1]": "morning", "tags[2]": "tokyo", "tags[3]": "coffee", "tags[4]": "bread"}


def test_an_old_sign_in_is_renewed_and_the_new_one_kept(tube, site, reel, monkeypatch):  # noqa: F811
    join(tube, site)
    now = time.time()
    monkeypatch.setattr(time, "time", lambda: now + 2 * 86400)
    site.say("POST", "/api/v1/users/token", (200, token("a2", "r2")))
    tube.post(reel, "Good morning", job=JOB)
    assert said(site.asked("/api/v1/users/token")[1])["refresh_token"] == "r1"
    assert site.asked("/api/v1/videos/upload")[0]["headers"]["authorization"] == "Bearer a2"
    monkeypatch.setattr(time, "time", lambda: now + 20 * 86400)
    st = tube.status()
    assert st["connected"] is False and "two weeks" in st["error"]


@pytest.mark.parametrize("answer, words", [
    ((400, {"code": "invalid_grant", "detail": "Invalid grant: user credentials are invalid"}), "user credentials are invalid"),
    ((401, {"code": "missing_two_factor", "detail": "Missing two factor header"}), "two-factor code"),
])
def test_a_refused_sign_in_says_why_and_keeps_nothing(tube, site, answer, words):  # noqa: F811
    site.say("POST", "/api/v1/users/token", answer)
    with pytest.raises(ValueError, match=words):
        join(tube, site)
    assert tube.status()["connected"] is False


@pytest.mark.parametrize("answer, again, words", [
    ((413, {"code": "quota_reached", "detail": "The user video quota is exceeded"}), False, "space there is full"),
    ((422, {"detail": "The video file is unreadable"}), False, "unreadable"),
    ((503, {}), True, "could not reach"),
    ((504, {}), False, "Look there before you post it again"),
    ((200, {}), False, "Look there before you post it again"),
])
def test_only_what_was_surely_not_taken_is_tried_again(tube, site, reel, answer, again, words):  # noqa: F811
    from studio.connectors import kit
    join(tube, site)
    site.say("POST", "/api/v1/videos/upload", answer)
    with pytest.raises(RuntimeError, match=words) as err:
        tube.post(reel, "Good morning", job=JOB)
    assert isinstance(err.value, kit.Later) is again and isinstance(err.value, kit.Unsure) is ("Look there" in words)
    assert bool(publish._PASSING.search(str(err.value))) is again, "what the queue tries again (publish.py)"


def test_check_looks_at_the_account_now(tube, site):  # noqa: F811
    join(tube, site)
    assert tube.check()["ok"] is True
    site.say("GET", "/api/v1/users/me", (401, {"detail": "The access token is invalid"}))
    assert tube.check() == {"ok": False, "say": f"{site.at[7:]} did not show the account: The access token is invalid", "fix": "Accounts › PeerTube › connect again."}
