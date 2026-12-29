"""Plugins (studio.plugins): off until a person says yes, off again when a file changes, a broken one stops nobody, and
what runs is what was looked at."""
import json
import sys

import pytest

from studio import networks, plugins, posting, publish, reels

GOOD = '''
from .words import HELLO
NAME = "Ignored"
HOW = "Type anything."
FIELDS = [{"key": "key", "label": "Key", "secret": True, "placeholder": ""}]
can_schedule = False
def status(): return {"connected": True, "account": HELLO, "error": None}
def connect(fields): return status()
def disconnect(): pass
def post(video, text, at=None): return {"url": "https://example.org/1", "remote_id": "1"}
'''


@pytest.fixture
def home(tmp_path, monkeypatch):
    monkeypatch.setattr(plugins, "HOME", tmp_path)
    monkeypatch.setattr(plugins, "_loaded", {})
    keep = list(sys.meta_path)
    yield tmp_path
    sys.meta_path[:] = keep


def put(home, pid="town-tube", code=GOOD, **more):
    d = home / "plugins" / pid
    d.mkdir(parents=True, exist_ok=True)
    (d / "plugin.json").write_text(json.dumps({"api": 1, "id": pid, "name": "Town Tube", "version": "1.0", "channel": {"textMax": 40}, **more}), encoding="utf-8")
    (d / "connector.py").write_text(code, encoding="utf-8")
    (d / "words.py").write_text('HELLO = "@town"\n', encoding="utf-8")
    return d


def row(pid="town-tube"):
    return next(p for p in plugins.listing()["plugins"] if p["id"] == pid)


def test_a_plugin_is_off_until_a_person_turns_it_on(home, tmp_path):
    put(home, code=f"open({str(tmp_path / 'ran')!r}, 'w').close()\n" + GOOD)
    r = row()
    assert (r["on"], r["changed"], r["problem"]) == (False, False, "") and [f["name"] for f in r["files"]] == ["connector.py", "plugin.json", "words.py"]
    assert plugins.active() == {} and plugins.channels() == [] and "town-tube" not in networks.ids()
    assert not (tmp_path / "ran").exists(), "looking at a plugin runs none of it"

    with pytest.raises(ValueError, match="while you were looking"):
        plugins.turn("town-tube", True, "0" * 64)
    plugins.turn("town-tube", True, r["hash"])

    assert row()["on"] is True and (tmp_path / "ran").exists()
    assert publish.connections()["town-tube"].items() >= {"name": "Town Tube", "connected": True, "account": "@town"}.items()
    assert "town-tube" in posting.NETWORKS and networks.name("town-tube") == "Town Tube" and networks.text_max("town-tube") == 40
    ch = plugins.channels()[0]
    assert ch["off"] is True and ch["optional"] is True and ch["tier"] == "more", "turned on is not switched on for a project"
    plugins.turn("town-tube", False)
    assert plugins.active() == {} and "town-tube" not in networks.ids()


@pytest.mark.parametrize("file", ["connector.py", "words.py", "new.py"])
def test_one_changed_file_turns_it_off_again(home, file):
    d = put(home)
    plugins.turn("town-tube", True, row()["hash"])
    with (d / file).open("a", encoding="utf-8") as f:
        f.write("\n# one more line\n")
    r = row()
    assert (r["on"], r["changed"]) == (False, True) and "changed" in r["problem"]
    assert plugins.active() == {} and plugins.channels() == []
    with pytest.raises(ValueError, match="The plugin Town Tube is off"):
        publish._module("town-tube")
    plugins.turn("town-tube", True, r["hash"])
    assert row()["on"] is True


def test_what_a_computer_adds_by_itself_changes_nothing(home):
    d = put(home)
    seen = row()["hash"]
    (d / "__pycache__").mkdir()
    (d / "__pycache__" / "connector.cpython-313.pyc").write_bytes(b"x")
    (d / "desktop.ini").write_text("x")
    assert row()["hash"] == seen


@pytest.mark.parametrize("code,words", [
    ("def broken(:\n", "could not start: SyntaxError"), ("import not_a_real_library_xyz\n", "not_a_real_library_xyz"),
    ("raise SystemExit(3)\n", "tried to end the studio"), ("NAME = 'x'\n", "HOW (a text) is missing"),
    (GOOD.replace('"key": "key"', '"key": "Not This"'), "FIELDS needs key")])
def test_a_broken_plugin_says_why_and_stops_nobody(home, code, words):
    put(home, "a-broken", code=GOOD)
    put(home, "town-tube")
    for pid in ("a-broken", "town-tube"):
        plugins.turn(pid, True, row(pid)["hash"])
    put(home, "a-broken", code=code)
    with pytest.raises(ValueError, match="(?s)" + words.replace("(", r"\(").replace(")", r"\)")):
        plugins.turn("a-broken", True, row("a-broken")["hash"])
    # A yes from before that no longer starts (a library was taken away): the same, without stopping the list.
    yes = json.loads((home / "plugins.json").read_text(encoding="utf-8"))
    yes["on"]["a-broken"]["hash"] = row("a-broken")["hash"]
    (home / "plugins.json").write_text(json.dumps(yes), encoding="utf-8")
    assert words in row("a-broken")["problem"] and row("a-broken")["on"] is False
    assert list(plugins.active()) == ["town-tube"] and publish.connections()["bluesky"]


def test_a_status_that_fails_does_not_hide_the_other_networks(home):
    put(home, code=GOOD.replace("def status(): return", "def status():\n    print('noise')\n    raise SystemExit(1)\n    return"))
    plugins.turn("town-tube", True, row()["hash"])
    got = publish.connections()
    assert got["town-tube"]["connected"] is False and "end the studio" in got["town-tube"]["error"] and got["facebook"]["name"]


def test_a_plugins_print_never_mixes_with_the_studios_answers(home, capsys):
    put(home, code="print('hello from import')\n" + GOOD.replace("def status(): return", "def status():\n    print('{\"_rid\": 1}')\n    return"))
    plugins.turn("town-tube", True, row()["hash"])
    publish.connections()
    assert capsys.readouterr().out == ""


@pytest.mark.parametrize("change,words", [
    ({"api": 2}, "another version"), ({"api": True}, "another version"), ({"id": "other"}, "same as the folder"), ({"name": ""}, "name must be"),
    ({"connector": "../../evil.py"}, "connector names"), ({"channel": {"maxSec": "long"}}, "maxSec"), ({"channel": {"color": "red"}}, "color"),
    ({"channel": {"files": []}}, "files"), ({"name": "<img src=x>"}, "name must be")])
def test_plugin_json_is_checked_word_by_word(home, change, words):
    put(home, **change)
    assert words in row()["problem"]


def test_it_cannot_take_the_place_of_a_network_the_studio_has(home):
    for pid in ("bluesky", "youtube", "youtube-shorts", "all"):
        put(home, pid)
        assert "already has a network" in row(pid)["problem"]


def test_a_link_out_of_the_folder_is_refused(home, tmp_path):
    d = put(home)
    try:
        (d / "more.py").symlink_to(tmp_path / "elsewhere.py")
    except OSError:
        pytest.skip("this computer does not let a test make links")
    assert "link to another place" in row()["problem"]


def test_only_what_a_channel_may_say_gets_through(home):
    put(home, channel={"off": False, "tier": "common", "send": "chrome", "evil": "<b>", "maxSec": 60, "mark": "TT"})
    ch = row()["channel"]
    assert ch["off"] is True and ch["tier"] == "more" and ch["send"] == "studio" and ch["maxSec"] == 60 and "evil" not in ch


def test_the_running_service_sees_a_plugin_at_once(home, monkeypatch):
    put(home)
    held = reels.CHANNELS
    try:
        plugins.turn("town-tube", True, row()["hash"])
        reels.read_channels_again()
        assert held is reels.CHANNELS and held["town-tube"]["off"] is True
        assert reels.wants({"shots": []}, held["town-tube"]) is False, "no files are made for it in a project that did not switch it on"
    finally:
        plugins.turn("town-tube", False)
        reels.read_channels_again()
    assert "town-tube" not in reels.CHANNELS


def test_the_fingerprint_is_the_one_the_server_makes():
    """The same sample is in test/plugins.test.mjs: both sides must agree, or a plugin that is on is missing from the page."""
    assert plugins.fingerprint({"b.py": b"x = 1\n", "a/c.txt": "あ".encode(), "plugin.json": b"{}"}) == "0e65e44c61ddf9eccc4690ef2cc20599a76801e153ff9ebd7c0b9e8c299f7d2d"


def test_the_running_service_sees_a_network_the_moment_it_is_switched_on(home, tmp_path, monkeypatch):
    """28 Dec 2026: the helper kept the list from its start, so a network switched on got no files until a restart."""
    from studio import service

    monkeypatch.setattr(reels, "DATA", tmp_path)
    monkeypatch.setattr(reels, "_seen_switches", reels._switches())
    try:
        (tmp_path / "networks.json").write_text(json.dumps({"on": ["mastodon"], "off": ["youtube-shorts"]}), encoding="utf-8")
        service.handle({"cmd": "plugins"})
        assert not reels.CHANNELS["mastodon"].get("off") and reels.CHANNELS["youtube-shorts"].get("off")
        put(home)
        service.handle({"cmd": "plugins", "action": "turn", "id": "town-tube", "on": True, "hash": row()["hash"]})
        service.handle({"cmd": "plugins"})
        assert "town-tube" in reels.CHANNELS
    finally:
        monkeypatch.undo()
        reels.read_channels_again()


def test_an_incomplete_plugin_leaves_no_import_hook_behind(home):
    put(home, code="NAME = 'x'\n")
    before = list(sys.meta_path)
    with pytest.raises(ValueError):
        plugins.turn("town-tube", True, row()["hash"])
    assert sys.meta_path == before
