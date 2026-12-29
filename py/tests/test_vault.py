"""Login tokens: round-trip on this OS, owner-only files off Windows, the key-store marker path."""
import json
import os
import re
import sys

from studio import youtube as yt


def test_token_round_trip_on_this_computer(tmp_path, monkeypatch):
    monkeypatch.setattr(yt, "SECRETS", tmp_path)
    monkeypatch.setattr(yt, "_vault_put", lambda name, data: False)  # no OS key store: the file path
    tok = {"refresh_token": "r-unit", "access_token": "a", "expires": 1}
    yt._save_token(tok)
    assert yt._load_token() == tok
    if sys.platform != "win32":
        assert oct(os.stat(tmp_path / "youtube_token.bin").st_mode & 0o777) == "0o600"


def test_key_store_marker_is_read_back(monkeypatch):
    store = {}
    monkeypatch.setattr(yt.sys, "platform", "linux")
    monkeypatch.setattr(yt, "_vault_put", lambda name, data: store.__setitem__(name, data) or True)
    monkeypatch.setattr(yt, "_vault_get", lambda name: store[name])
    raw = json.dumps({"refresh_token": "r"}).encode()
    blob = yt._protect(raw, "youtube_token")
    assert re.fullmatch(rb"vault:youtube_token_[0-9a-f]{8}", blob)
    assert yt._unprotect(blob) == raw


def test_two_projects_never_share_a_sign_in(monkeypatch, tmp_path):
    """On a Mac and a Linux desktop the system keeps the sign-ins of all projects in one list, by name."""
    store = {}
    monkeypatch.setattr(yt.sys, "platform", "linux")
    monkeypatch.setattr(yt, "_vault_put", lambda name, data: store.__setitem__(name, data) or True)
    monkeypatch.setattr(yt, "_vault_get", lambda name: store[name])
    monkeypatch.setattr(yt, "_vault_drop", lambda name: store.pop(name, None))
    files = {}
    for who in ("cafe", "bakery"):
        monkeypatch.setattr(yt, "SECRETS", tmp_path / who)
        (tmp_path / who).mkdir()
        files[who] = tmp_path / who / "facebook.bin"
        files[who].write_bytes(yt._protect(who.encode(), "facebook"))
    assert [yt._unprotect(files[w].read_bytes()) for w in ("cafe", "bakery")] == [b"cafe", b"bakery"]
    yt._forget_secret(files["bakery"])
    assert not files["bakery"].exists() and len(store) == 1 and yt._unprotect(files["cafe"].read_bytes()) == b"cafe"
    store["facebook"] = b"from before"  # the name of an older version is still read
    assert yt._unprotect(b"vault:facebook") == b"from before"
    assert yt._own_name("alerts_0a1b2c3d") == "alerts_0a1b2c3d"


def test_disconnecting_leaves_a_sign_in_another_project_still_uses(monkeypatch, tmp_path):
    """Until 0.64.0 the projects of a Mac or Linux computer could point at one and the same entry."""
    store, home = {}, tmp_path / "home"
    monkeypatch.setattr(yt.sys, "platform", "linux")
    monkeypatch.setattr(yt, "_vault_drop", lambda name: store.pop(name, None))
    monkeypatch.setenv("STUDIO_HOME", str(home))
    home.mkdir()

    def file(who, body=b"vault:facebook"):
        (tmp_path / who / "secrets").mkdir(parents=True, exist_ok=True)
        f = tmp_path / who / "secrets" / "facebook.bin"
        f.write_bytes(body)
        return f

    def listed(**k):
        (home / "workspaces.json").write_text(json.dumps({x: [{"id": w, "env": {"STUDIO_DATA": str(tmp_path / w)}} for w in ws] for x, ws in k.items()}), encoding="utf-8")

    def disconnect(who):
        store["facebook"] = b"token"
        yt._forget_secret(file(who))
        assert not (tmp_path / who / "secrets" / "facebook.bin").exists()
        return "facebook" in store

    assert not disconnect("first"), "the only project: nothing is left behind"
    listed(list=["cafe"])
    file("cafe")
    assert disconnect("first"), "the cafe still uses it"
    assert disconnect("cafe"), "the first project may still use it"
    file("cafe", b"vault:facebook_0a1b2c3d")
    assert not disconnect("first"), "the cafe has an entry of its own by now"
    listed(list=[], gone=["cafe"])
    file("cafe")
    assert disconnect("first"), "a project taken off the list can come back"
    (home / "workspaces.json").write_text("{", encoding="utf-8")
    assert disconnect("first"), "a list that cannot be read is not a reason to sign somebody out"
