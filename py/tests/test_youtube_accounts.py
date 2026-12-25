"""A project can connect several YouTube accounts (studio.youtube use/accounts), and long videos upload to the one chosen."""
import json
import os

import pytest

from studio import youtube


@pytest.fixture
def secrets(monkeypatch, tmp_path):
    monkeypatch.setattr(youtube, "SECRETS", tmp_path)
    monkeypatch.setattr(youtube, "ACCOUNT", "main")
    monkeypatch.setattr(youtube, "_protect", lambda data, name="": data)
    monkeypatch.setattr(youtube, "_unprotect", lambda data: data)
    return tmp_path


def test_each_account_has_its_own_token_and_main_stays_the_old_file(secrets):
    assert youtube._token_path().name == "youtube_token.bin"  # the one connected before accounts existed keeps working
    youtube.use("a2")
    assert youtube._token_path().name == "youtube_token-a2.bin"
    with pytest.raises(RuntimeError):
        youtube.use("../main")


def test_a_new_account_is_main_first_then_a2_a3(secrets):
    assert youtube._next_account() == "main"
    (secrets / "youtube_token.bin").write_text("{}")
    assert youtube._next_account() == "a2"
    (secrets / "youtube_token-a2.bin").write_text("{}")
    assert youtube._next_account() == "a3"


def test_accounts_lists_every_channel_main_first_and_leaves_the_account_in_use_alone(secrets):
    (secrets / "youtube_token.bin").write_text(json.dumps({"account": "ranch@example.com", "channel": {"id": "UC1", "title": "Ranch"}}))
    (secrets / "youtube_token-a10.bin").write_text(json.dumps({"account": "me@example.com", "channel": {"id": "UC10", "title": "Me"}}))
    (secrets / "youtube_token-a2.bin").write_text(json.dumps({"account": "two@example.com", "channel": {"id": "UC2", "title": "Two"}}))
    youtube.use("a2")
    got = youtube.accounts()
    assert [a["id"] for a in got] == ["main", "a2", "a10"]
    assert got[0]["shorts"] and not got[1]["shorts"] and got[2]["channel"] == "Me"
    assert youtube.ACCOUNT == "a2"


def test_the_sign_in_remembers_which_account_it_is_for(secrets, monkeypatch):
    monkeypatch.setattr(youtube, "client", lambda: ("id", "secret"))
    (secrets / "youtube_token.bin").write_text("{}")
    url = youtube.auth_url(4317, account="new")
    assert "accounts.google.com" in url
    assert json.loads((secrets / "youtube_pending.json").read_text())["account"] == "a2"


def test_a_part_not_built_is_not_uploaded(secrets, monkeypatch, tmp_path):
    monkeypatch.setattr(youtube, "DATA", tmp_path)
    with pytest.raises(RuntimeError, match="not built"):
        youtube.upload_vlog(3, privacy="unlisted")
    with pytest.raises(RuntimeError, match="privacy"):
        youtube.upload_vlog(3, privacy="friends")


def test_google_tools_go_to_the_persons_own_account_when_the_channel_is_a_brand_account(secrets, monkeypatch):
    import urllib.parse

    monkeypatch.setattr(youtube, "client", lambda: ("cid", "sec"))
    (secrets / "youtube_token.bin").write_text(json.dumps({"account": "ranch-123" + youtube.BRAND_ACCOUNT, "scopes": [youtube.SCOPES],
                                                           "channel": {"id": "UC1", "title": "Ranch"}}))
    q = dict(urllib.parse.parse_qsl(urllib.parse.urlsplit(youtube.auth_url(4317, extra=("search", "gbp"))).query))
    pend = json.loads((secrets / "youtube_pending.json").read_text())
    assert pend["account"] == "a2" and pend["tools"]
    assert "youtube.upload" not in q["scope"] and youtube.EXTRA_SCOPES["search"] in q["scope"] and youtube.EXTRA_SCOPES["gbp"] in q["scope"]
    # after that sign-in, the scope is found on a2 and the channel list leaves it out of uploads
    (secrets / "youtube_token-a2.bin").write_text(json.dumps({"account": "me@example.com", "tools": True, "scopes": [youtube.EXTRA_SCOPES["search"]]}))
    assert youtube.scope_account("search") == "a2" and youtube.scope_account("gbp") is None and youtube.ACCOUNT == "main"
    assert youtube.accounts()[1]["tools"] == ["search"]
    youtube.auth_url(4317, extra=("gbp",))  # asked again: the same tools sign-in, not a3
    assert json.loads((secrets / "youtube_pending.json").read_text())["account"] == "a2"


def test_a_personal_main_account_takes_google_tools_itself(secrets, monkeypatch):
    monkeypatch.setattr(youtube, "client", lambda: ("cid", "sec"))
    (secrets / "youtube_token.bin").write_text(json.dumps({"account": "owner@example.com", "scopes": [youtube.SCOPES]}))
    youtube.auth_url(4317, extra=("search",))
    pend = json.loads((secrets / "youtube_pending.json").read_text())
    assert pend["account"] == "main" and not pend["tools"]


def test_a_tools_sign_in_with_the_brand_account_is_refused_and_keeps_no_token(secrets, monkeypatch):
    monkeypatch.setattr(youtube, "client", lambda: ("cid", "sec"))
    (secrets / "youtube_pending.json").write_text(json.dumps({"state": "s", "verifier": "v", "at": __import__("time").time(), "account": "a2", "tools": True}))
    monkeypatch.setattr(youtube, "_call", lambda *a, **k: (200, {}, json.dumps({"refresh_token": "r", "access_token": "a", "scope": youtube.EXTRA_SCOPES["search"]}).encode()))
    monkeypatch.setattr(youtube, "_email_from", lambda t: "ranch-123" + youtube.BRAND_ACCOUNT)
    monkeypatch.setattr(youtube, "app_info", lambda: {})
    with pytest.raises(RuntimeError, match="Brand Account"):
        youtube.exchange("code", "s")
    assert not (secrets / "youtube_token-a2.bin").exists()


@pytest.mark.parametrize("granted, kept, says", [([], False, "Search Console or Google Business Profile"), (["search"], True, "Google Business Profile"), (["search", "gbp"], True, "")])
def test_a_tools_sign_in_with_an_empty_box_says_which(secrets, monkeypatch, granted, kept, says):
    """Google's last page signs the person in with no box ticked: that must not replace a sign-in that works, or look like one."""
    monkeypatch.setattr(youtube, "client", lambda: ("cid", "sec"))
    old, path = json.dumps({"tools": True, "refresh_token": "old", "scopes": []}), secrets / "youtube_token-a2.bin"
    path.write_text(old)
    (secrets / "youtube_token.bin").write_text(json.dumps({"account": "cafe-1" + youtube.BRAND_ACCOUNT}))
    state = __import__("urllib.parse").parse.parse_qs(youtube.auth_url(4317, extra=("search", "gbp")).split("?")[1])["state"][0]
    monkeypatch.setattr(youtube, "_call", lambda *a, **k: (200, {}, json.dumps({"refresh_token": "new", "access_token": "a",
                        "scope": " ".join(["openid", *(youtube.EXTRA_SCOPES[g] for g in granted)])}).encode()))
    monkeypatch.setattr(youtube, "_email_from", lambda t: "me@example.com")
    monkeypatch.setattr(youtube, "app_info", lambda: {})
    if says:
        with pytest.raises(RuntimeError, match=f"no permission for {says}\\. Sign in again and tick every box"):
            youtube.exchange("code", state)
    else:
        assert youtube.exchange("code", state)["tools"] is True
    assert ("new" in path.read_text()) is kept


YT = ["https://www.googleapis.com/auth/youtube.upload", "https://www.googleapis.com/auth/youtube.readonly"]


@pytest.mark.parametrize("had, extra, granted, kept, says", [
    (YT, (), [], False, "YouTube"),                                                  # no box ticked: the channel stays connected
    (YT, ("search", "gbp"), YT, True, "Search Console or Google Business Profile"),   # connected, and what was asked on top is named
    ([*YT, youtube.EXTRA_SCOPES["gbp"]], ("search",), [*YT, youtube.EXTRA_SCOPES["search"]], False, "Google Business Profile"),  # one gained, one lost
    (YT, (), YT, True, ""),
])
def test_a_channel_sign_in_with_an_empty_box_says_which_and_never_does_less_than_before(secrets, monkeypatch, had, extra, granted, kept, says):
    monkeypatch.setattr(youtube, "client", lambda: ("cid", "sec"))
    monkeypatch.setattr(youtube, "DATA", secrets)
    path = secrets / "youtube_token.bin"
    path.write_text(json.dumps({"account": "me@example.com", "refresh_token": "old", "scopes": had}))
    state = __import__("urllib.parse").parse.parse_qs(youtube.auth_url(4317, extra=extra).split("?")[1])["state"][0]
    monkeypatch.setattr(youtube, "_call", lambda *a, **k: (200, {}, json.dumps({"refresh_token": "new", "access_token": "a", "scope": " ".join(["openid", *granted])}).encode()))
    monkeypatch.setattr(youtube, "_email_from", lambda t: "me@example.com")
    monkeypatch.setattr(youtube, "app_info", lambda: {})
    monkeypatch.setattr(youtube, "channel", lambda: {"id": "UC1"})
    monkeypatch.setattr(youtube, "channel_mismatch", lambda ch: None)
    if says:
        with pytest.raises(RuntimeError, match=f"no permission for {says}\\."):
            youtube.exchange("code", state)
    else:
        assert youtube.exchange("code", state)["connected"] is True
    assert ("new" in path.read_text()) is kept


@pytest.mark.parametrize("error", [OSError("another Windows user"), ValueError("damaged")])
def test_a_saved_sign_in_that_cannot_be_read_is_replaced(secrets, monkeypatch, error):
    def unreadable(data):
        raise error
    (secrets / "youtube_token.bin").write_bytes(b"\x00\x01")
    monkeypatch.setattr(youtube, "_unprotect", unreadable)
    assert youtube._unticked({"youtube"}, {"account": "me@example.com", "scopes": YT}) == (set(), True)


def test_a_smaller_sign_in_replaces_one_that_google_ended(secrets, monkeypatch):
    monkeypatch.setattr(youtube, "DATA", secrets)
    youtube.use("a2")
    (secrets / "youtube_token-a2.bin").write_text(json.dumps({"account": "me@example.com", "tools": True, "scopes": list(youtube.EXTRA_SCOPES.values())}))
    new = {"account": "me@example.com", "scopes": [youtube.EXTRA_SCOPES["gbp"]]}
    assert youtube._unticked({"search", "gbp"}, new) == ({"search"}, False)
    youtube._note_ended({"tools": True}, "invalid_grant")
    assert youtube._unticked({"search", "gbp"}, new) == ({"search"}, True)


def test_a_sign_in_google_ended_leaves_a_note_and_still_says_the_error(secrets, monkeypatch, tmp_path):
    monkeypatch.setattr(youtube, "DATA", tmp_path / "data")
    monkeypatch.setattr(youtube, "client", lambda: ("cid", "sec"))
    monkeypatch.setattr(youtube, "_call", lambda *a, **k: (400, {}, json.dumps({"error": "invalid_grant", "error_description": "Token has been expired or revoked."}).encode()))
    (secrets / "youtube_token-a2.bin").write_text(json.dumps({"account": "me@example.com", "tools": True, "refresh_token": "r", "scopes": [youtube.EXTRA_SCOPES["gbp"]]}))
    youtube.use("a2")
    with pytest.raises(RuntimeError, match="invalid_grant"):
        youtube.access_token()
    raw = (tmp_path / "data" / "perf" / "google-signin.json").read_text(encoding="utf-8")
    note = json.loads(raw)["a2"]
    assert note["tools"] == ["gbp"] and note["code"] == "auth" and note["at"].endswith("+00:00")
    assert "me@example.com" not in raw  # the note names no one
    # Tried again an hour later: the time stays the first one; after a new sign-in that ended too, it is a new time.
    f, bin_ = tmp_path / "data" / "perf" / "google-signin.json", secrets / "youtube_token-a2.bin"
    for at, signed_in, kept in (("2026-12-25T06:00:00+00:00", 1766600000, True), ("2026-12-25T06:00:00+00:00", 1798200000, False)):
        f.write_text(json.dumps({"a2": {**note, "at": at}}), encoding="utf-8")
        os.utime(bin_, (signed_in, signed_in))
        with pytest.raises(RuntimeError, match="invalid_grant"):
            youtube.access_token()
        assert (json.loads(f.read_text(encoding="utf-8"))["a2"]["at"] == at) is kept
