"""Finished app videos in the app's Mushi project (studio.mushi_link), against a stand-in that answers as Mushi does."""
import base64
import hashlib
import json
import threading
from http.server import BaseHTTPRequestHandler, HTTPServer

import pytest

from studio import mushi_link as ml
from studio import youtube

PROJECT, KEY = "11111111-2222-4333-8444-555555555555", "mushi_key_for_tests"


@pytest.fixture
def mushi():
    seen = {"calls": [], "files": {}, "status": 0}

    class H(BaseHTTPRequestHandler):
        def _do(self):
            raw = self.rfile.read(int(self.headers.get("Content-Length") or 0))
            key = self.headers.get("X-Mushi-Api-Key")
            seen["calls"].append((self.command, self.path, key))
            out, status = {}, 200
            if self.path.startswith("/store/"):
                seen["files"][self.path[7:]] = hashlib.sha256(raw).hexdigest()
            elif seen["status"] or key != KEY:
                status = seen["status"] or 401
                out = {"ok": False, "error": {"code": "TOO_MANY", "message": seen.get("why", "")}}
            elif self.command == "POST" and self.path.endswith("/videos"):
                seen["asked"] = json.loads(raw)
                have = seen["asked"]["file"]["sha256"] in seen["files"].values()  # Mushi keeps one copy of a file
                out = {"ok": True, "data": {"video": {"id": "v1"}, "upload": None if have else {"url": f"http://127.0.0.1:{self.server.server_port}/store/v1", "method": "PUT", "headers": {}}}}
            elif self.path.endswith("/finalize") and seen.get("busy"):
                status = seen["busy"].pop(0)
            elif self.path.endswith("/videos/voices"):
                seen["voices"] = json.loads(raw)
                out = {"ok": True, "data": {"voices": {"ref": seen["voices"]["ref"], "count": len(seen["voices"]["options"])}}}
            elif self.path.endswith("/voices/picks"):
                out = {"ok": True, "data": {"picks": seen.get("picks", [])}}
            else:
                out = {"ok": True, "data": {"video": {"id": "v1"}, "videos": []}}
            self.send_response(status)
            self.end_headers()
            self.wfile.write(json.dumps(out).encode())

        do_GET = do_POST = do_PUT = _do

        def log_message(self, *a):
            pass

    srv = HTTPServer(("127.0.0.1", 0), H)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    yield {**seen, "seen": seen, "api": f"http://127.0.0.1:{srv.server_port}"}
    srv.shutdown()


@pytest.fixture
def app(tmp_path, monkeypatch):
    monkeypatch.setattr(ml, "HOME", tmp_path / "product")
    monkeypatch.setattr("studio.product.HOME", tmp_path / "product")
    monkeypatch.setattr(ml, "DATA", tmp_path / "data")
    monkeypatch.setattr(ml, "kit_view", lambda name: ml.load_kit(name))
    monkeypatch.setattr(youtube, "_protect", lambda data, name="": b"sealed" + data[::-1])
    monkeypatch.setattr(youtube, "_unprotect", lambda data: data[6:][::-1])
    out = tmp_path / "product" / "demo" / "renders"
    out.mkdir(parents=True)
    (out.parent / "kit.json").write_text(json.dumps({"name": "demo", "app": {"name": "Demo"}, "screens": [], "recordings": []}), encoding="utf-8")
    (out / "social-9x16.mp4").write_bytes(b"film one")
    (out / "social-9x16.json").write_text(json.dumps({"width": 1080, "height": 1920, "seconds": 15.0, "film": {"take": 2}}), encoding="utf-8")
    return out


def code(api, **more):
    return "mushi1." + base64.urlsafe_b64encode(json.dumps({"api": api, "project": PROJECT, "name": "Demo app", "key": KEY, "view": "https://mushi.example/videos", **more}).encode()).decode().rstrip("=")


@pytest.mark.parametrize("bad", ["", "hello", "mushi1.", "mushi1.aGVsbG8", None])
def test_something_else_pasted_gets_a_plain_sentence(bad):
    with pytest.raises(ml.KitError, match="not a Mushi connect code"):
        ml.read_code(bad)


@pytest.mark.parametrize("api", ["http://mushi.example", "https://192.168.1.4", "file:///c:/x", "ftp://localhost"])
def test_a_code_cannot_point_the_studio_at_another_kind_of_address(api):
    with pytest.raises(ml.KitError):
        ml.read_code(code(api))


def test_connect_send_once_and_the_key_stays_out_of_the_kit_and_the_upload(app, mushi):
    kit = ml.connect({"name": "demo", "code": code(mushi["api"])})
    assert kit["mushi"]["project"] == PROJECT and kit["mushi"]["auto"] is True
    assert KEY not in (app.parent / "kit.json").read_text(encoding="utf-8")
    assert KEY.encode() not in ml._sealed(PROJECT).read_bytes()
    first = ml.send({"name": "demo", "preset": "social-9x16"})
    calls, seen = len(mushi["calls"]), mushi["seen"]
    assert first["sent"]["id"] == "v1" and seen["files"]["v1"] == hashlib.sha256(b"film one").hexdigest()
    assert seen["asked"]["format"] == "tall" and seen["asked"]["take"] == 2 and seen["asked"]["file"]["durationMs"] == 15000
    assert [k for m, p, k in mushi["calls"] if p.startswith("/store/")] == [None]
    ml.send({"name": "demo", "preset": "social-9x16"})
    assert [m for m, _, _ in mushi["calls"][calls:]] == ["POST"], "the same file is asked about, not uploaded twice"


@pytest.mark.parametrize("pid, more, title", [
    ("social-9x16", {}, "Demo intro"),
    ("social-9x16", {"tagline": "写真を一本のフィルムに"}, "Demoの紹介"),
    ("social-9x16--camera", {}, "One roll, start to finish"),
    ("social-9x16--gone", {}, "Demo"),
])
def test_each_video_goes_under_its_own_name(app, mushi, pid, more, title):
    at = app.parent / "kit.json"
    kit = json.loads(at.read_text(encoding="utf-8"))
    kit["app"].update(more)
    kit["stories"] = [{"id": "camera", "kind": "feature", "title": "One roll, start to finish", "scenes": []}]
    at.write_text(json.dumps(kit), encoding="utf-8")
    for kind in ("mp4", "json"):
        (app / f"{pid}.{kind}").write_bytes((app / f"social-9x16.{kind}").read_bytes())
    ml.connect({"name": "demo", "code": code(mushi["api"])})
    ml.send({"name": "demo", "preset": pid})
    assert (mushi["seen"]["asked"]["title"], mushi["seen"]["asked"]["app"]) == (title, "Demo")


def test_a_refused_code_is_not_kept(app, mushi):
    with pytest.raises(ml.KitError, match="does not accept this code"):
        ml.connect({"name": "demo", "code": code(mushi["api"], key="another_key_12345")})
    assert "mushi" not in ml.load_kit("demo") and not ml._sealed(PROJECT).exists()


def test_a_render_is_never_lost_to_mushi(app, mushi):
    assert ml.after_build("demo", "social-9x16") == []
    ml.connect({"name": "demo", "code": code(mushi["api"])})
    mushi["seen"]["status"] = 500
    notes = ml.after_build("demo", "social-9x16")
    assert len(notes) == 1 and notes[0].startswith("Not sent to Mushi")
    ml.run({"name": "demo", "do": "auto", "auto": False})
    assert ml.after_build("demo", "social-9x16") == []


def test_a_busy_mushi_is_asked_again_without_sending_the_file_twice(app, mushi, monkeypatch):
    monkeypatch.setattr(ml, "AGAIN", (0, 0))
    ml.connect({"name": "demo", "code": code(mushi["api"])})
    mushi["seen"]["busy"] = [546, 503]
    assert ml.send({"name": "demo", "preset": "social-9x16"})["sent"]["id"] == "v1"
    asked = [p for _, p, _ in mushi["seen"]["calls"]]
    assert sum(p.endswith("/finalize") for p in asked) == 3 and sum(p.startswith("/store/") for p in asked) == 1


@pytest.mark.parametrize("busy, times", [([546] * 5, 3), ([409], 1)])
def test_a_check_that_keeps_failing_or_is_refused_is_said(app, mushi, monkeypatch, busy, times):
    monkeypatch.setattr(ml, "AGAIN", (0, 0))
    ml.connect({"name": "demo", "code": code(mushi["api"])})
    mushi["seen"]["busy"] = list(busy)
    with pytest.raises(ml.KitError):
        ml.send({"name": "demo", "preset": "social-9x16"})
    assert sum(p.endswith("/finalize") for _, p, _ in mushi["seen"]["calls"]) == times


def test_forget_removes_the_key(app, mushi):
    ml.connect({"name": "demo", "code": code(mushi["api"])})
    ml.run({"name": "demo", "do": "forget"})
    assert not ml._sealed(PROJECT).exists()
    with pytest.raises(ml.KitError, match="Connect this app"):
        ml.send({"name": "demo", "preset": "social-9x16"})


def test_a_key_that_was_removed_asks_for_a_new_code(app, mushi):
    ml.connect({"name": "demo", "code": code(mushi["api"])})
    mushi["seen"]["status"] = 401
    with pytest.raises(ml.KitError) as err:
        ml.send({"name": "demo", "preset": "social-9x16"})
    assert err.value.code == "not_connected"


def test_a_mushi_elsewhere_cannot_name_this_computer_for_the_file(app, monkeypatch):
    kit = ml.load_kit("demo")
    kit["mushi"] = {"api": "https://mushi.example", "project": PROJECT, "name": "", "view": "", "auto": True, "sent": {}}
    ml._write_kit(kit)
    monkeypatch.setattr(ml, "_key", lambda project: KEY)
    asked = []
    monkeypatch.setattr(ml, "_ask", lambda method, url, *a, **k: asked.append(method) or {"video": {"id": "v1"}, "upload": {"url": "http://127.0.0.1:4317/x"}})
    with pytest.raises(ml.KitError, match="this computer"):
        ml.send({"name": "demo", "preset": "social-9x16"})
    assert asked == ["POST"]


def test_an_explainer_of_a_connected_app_goes_there_too(app, mushi):
    script = {"scenes": [{"kind": "screen", "src": "app:demo/home"}, {"kind": "end", "src": "lib:4"}]}
    assert ml.apps_in(script) == ["demo"] and ml.explainer_state(script, "how-it-works") is None
    folder = ml.DATA / "renders" / "story-how-it-works"
    folder.mkdir(parents=True)
    (folder / "how-it-works_9x16.mp4").write_bytes(b"explained")
    (folder / "manifest.json").write_text(json.dumps({"title": "How it works #Shorts", "durationSec": 32.5}), encoding="utf-8")
    ml.connect({"name": "demo", "code": code(mushi["api"])})
    assert ml.explainer_state(script, "how-it-works")["sent"] is False
    assert ml.after_explainer(script, "how-it-works") == []
    asked = mushi["seen"]["asked"]
    assert (asked["title"], asked["ref"], asked["format"], asked["file"]["durationMs"]) == ("How it works", "explainer/how-it-works", "tall", 32500)
    assert ml.explainer_state(script, "how-it-works")["sent"] is True
    with pytest.raises(ml.KitError, match="Render this explainer first"):
        ml.send({"name": "demo", "explainer": "../../etc"})


def test_why_mushi_refused_is_said_in_its_own_words(app, mushi):
    ml.connect({"name": "demo", "code": code(mushi["api"])})
    mushi["seen"].update(status=400, why="This app already has 60 videos. Delete one, then send this one again.")
    with pytest.raises(ml.KitError, match="Mushi says: This app already has 60 videos"):
        ml.send({"name": "demo", "preset": "social-9x16"})


OTHER = "99999999-2222-4333-8444-555555555555"


def _kit(name, app="Demo", **more):
    home = ml.HOME / name
    (home / "renders").mkdir(parents=True, exist_ok=True)
    (home / "kit.json").write_text(json.dumps({"name": name, "app": {"name": app}, "screens": [], "recordings": [], **more}), encoding="utf-8")


def test_a_second_project_takes_the_first_ones_key_with_it(app, mushi):
    ml.connect({"name": "demo", "code": code(mushi["api"])})
    ml.connect({"name": "demo", "code": code(mushi["api"], project=OTHER)})
    assert not ml._sealed(PROJECT).exists() and ml._sealed(OTHER).exists()


def test_disconnect_and_auto_cover_every_release_of_the_app_and_no_other_app(app, mushi):
    ml.connect({"name": "demo", "code": code(mushi["api"])})
    link = ml.load_kit("demo")["mushi"]
    _kit("demo-1-5", mushi=link)
    _kit("other", "Other", mushi=link)
    ml.run({"name": "demo-1-5", "do": "auto", "auto": False})
    assert [ml.load_kit(k)["mushi"]["auto"] for k in ("demo", "demo-1-5", "other")] == [False, False, True]
    ml.run({"name": "demo-1-5", "do": "forget"})
    assert [bool(ml.load_kit(k).get("mushi")) for k in ("demo", "demo-1-5", "other")] == [False, False, True]
    assert ml._sealed(PROJECT).exists()  # the other app still uses it
    ml.run({"name": "other", "do": "forget"})
    assert not ml._sealed(PROJECT).exists()


def test_a_video_deleted_in_mushi_can_be_sent_again(app, mushi):
    ml.connect({"name": "demo", "code": code(mushi["api"])})
    ml.send({"name": "demo", "preset": "social-9x16"})
    mushi["seen"]["files"].clear()
    ml.send({"name": "demo", "preset": "social-9x16"})
    assert mushi["seen"]["files"]


@pytest.mark.parametrize("odd", [{"project": 5}, {"key": None}, {"api": 7}])
def test_a_code_with_odd_parts_gets_a_plain_sentence_too(odd):
    with pytest.raises(ml.KitError, match="not a Mushi connect code"):
        ml.read_code(code("https://mushi.example", **odd) if "api" not in odd else code(7))


def _release(app, name):
    from studio import product

    home = app.parent.parent / name
    home.mkdir()
    kit = {"name": name, "app": {"name": "Demo"}, "screens": [], "recordings": []}
    product._keep_mushi(kit)
    (home / "kit.json").write_text(json.dumps(kit), encoding="utf-8")
    return kit


def test_an_app_moved_to_another_mushi_project_leaves_the_old_one_in_every_release(app, mushi):
    other = PROJECT.replace("1", "9")
    ml.connect({"name": "demo", "code": code(mushi["api"])})
    _release(app, "demo-1-5")
    ml.connect({"name": "demo-1-5", "code": code(mushi["api"], project=other)})
    assert {k["mushi"]["project"] for k in ml.kits()} == {other} and not ml._sealed(PROJECT).exists()
    ml.send({"name": "demo", "preset": "social-9x16"})  # the older release is the one written last
    assert _release(app, "demo-1-6")["mushi"]["project"] == other
    ml.forget({"name": "demo-1-5"})
    assert not any(k.get("mushi") for k in ml.kits()) and not ml._sealed(other).exists() and "mushi" not in _release(app, "demo-1-7")


def test_a_key_that_cannot_be_read_asks_to_connect_again(app, mushi, monkeypatch):
    ml.connect({"name": "demo", "code": code(mushi["api"])})

    def gone(_data):
        raise OSError("the stored key is missing")

    monkeypatch.setattr(youtube, "_unprotect", gone)
    with pytest.raises(ml.KitError, match="Connect Mushi again") as err:
        ml.send({"name": "demo", "preset": "social-9x16"})
    assert err.value.code == "not_connected"


def test_each_studio_project_has_its_own_entry_in_the_key_store(tmp_path):
    assert ml._entry(PROJECT, tmp_path / "a") != ml._entry(PROJECT, tmp_path / "b")


VOICES = [{"id": "a:1", "name": "Aoi", "lang": "ja", "natural": "1", "engine": "aivis"}, {"id": "b:2", "name": "Ken", "lang": "ja", "natural": "1", "engine": "irodori"},
          {"id": "paid:x:y:z", "name": "Kore", "lang": "ja", "natural": "1", "engine": "paid:x:y", "paid": True}]


@pytest.fixture
def voices(app, mushi, monkeypatch, tmp_path):
    """A connected app whose film has two lines, and three voices; what is read aloud is a stand-in."""
    said = tmp_path / "said.wav"
    said.write_bytes(b"wav")
    ml.connect({"name": "demo", "code": code(mushi["api"])})
    monkeypatch.setattr(ml, "plan", lambda kit, pid: {"film": {"lang": "ja"}})
    monkeypatch.setattr(ml, "said_lines", lambda pl: ["短い。", "これは少し長い行です。"])
    monkeypatch.setattr(ml.voice, "voices", lambda lang="", paid=False: [v for v in VOICES if paid or not v.get("paid")])
    monkeypatch.setattr(ml.voice, "speak", lambda lines, who, speed, folder, say=None, why=None, buy=True: ({lines[0]: {"file": str(said), "seconds": 2.0}}, []))
    monkeypatch.setattr(ml.paid_voice, "voices", lambda lang: [VOICES[2]])
    monkeypatch.setattr(ml.paid_voice, "services", lambda lang: [])

    def mp3(cmd, **_):
        ml.Path(cmd[-1]).write_bytes(b"ID3 sound")
        return type("R", (), {"returncode": 0})()

    monkeypatch.setattr(ml, "ffmpeg_bin", lambda: "ffmpeg")
    monkeypatch.setattr(ml.subprocess, "run", mp3)
    return mushi["seen"]


def test_the_voices_that_are_here_go_to_mushi_and_none_that_costs(voices):
    ml.edit_kit({"name": "demo", "film": {"voice": {"kind": "computer"}}})
    assert ml.run({"name": "demo", "do": "voices", "preset": "social-9x16"})["voices"] == 2
    sent = voices["voices"]
    assert sent["ref"] == "demo/social-9x16" and sent["line"] == "これは少し長い行です。" and sent["lang"] == "ja"
    assert [o["id"] for o in sent["options"]] == ["a:1", "b:2"] and sent["current"] == "a:1"
    assert base64.b64decode(sent["options"][0]["audio"]) == b"ID3 sound"


def test_a_voice_picked_in_mushi_is_used_once_and_a_later_choice_here_stays(voices):
    ml.run({"name": "demo", "do": "voices", "preset": "social-9x16"})
    now = lambda: (((ml.load_kit("demo").get("film") or {}).get("sound") or {}).get("voice") or {}).get("id")  # noqa: E731
    voices["picks"] = [{"ref": "demo/social-9x16", "pick": None, "pickedAt": None}, {"ref": "other/social-9x16", "pick": "a:1", "pickedAt": "2026-12-22T11:00:00Z"}]
    assert ml.run({"name": "demo", "do": "picks"}) == {"picked": None}, "nothing picked, or for another app"
    voices["picks"] = [{"ref": "demo/social-9x16", "pick": "b:2", "pickedAt": "2026-12-22T10:00:00Z"}]
    ml.before_build("demo")
    assert now() == "b:2"
    ml.edit_kit({"name": "demo", "film": {"voice": {"kind": "computer", "id": "a:1"}}})
    assert ml.run({"name": "demo", "do": "picks"}) == {"picked": None} and now() == "a:1"
    voices["picks"][0].update(pick="gone:9", pickedAt="2026-12-22T12:00:00Z")
    assert ml.run({"name": "demo", "do": "picks"}) == {"picked": None} and now() == "a:1", "a voice that is no longer here changes nothing"


def _voice():
    return ml.film_settings(ml.load_kit("demo"))["sound"]["voice"]


def test_a_newer_choice_here_and_the_persons_own_recording_win(voices):
    ml.run({"name": "demo", "do": "voices", "preset": "social-9x16"})
    voices["picks"] = [{"ref": "demo/social-9x16", "pick": "b:2", "pickedAt": "2020-01-01T10:00:00Z"}]
    ml.edit_kit({"name": "demo", "film": {"voice": {"kind": "computer", "id": "a:1"}}})  # later than that pick, which was not read yet
    ml.before_build("demo")
    assert _voice()["id"] == "a:1"
    ml.edit_kit({"name": "demo", "film": {"voice": {"kind": "own"}}})
    voices["picks"][0].update(pickedAt="2099-01-01T10:00:00Z")
    ml.before_build("demo")
    assert _voice()["kind"] == "own"
    ml.edit_kit({"name": "demo", "film": {"voice": {"kind": "computer"}}})
    ml.before_build("demo")
    assert _voice()["id"] == "b:2", "picked after the choice here"


def test_mushi_cannot_name_a_voice_that_was_not_sent(voices):
    ml.edit_kit({"name": "demo", "film": {"voice": {"kind": "computer", "id": "a:1"}}})
    ml.run({"name": "demo", "do": "voices", "preset": "social-9x16"})
    voices["picks"] = [{"ref": "demo/social-9x16", "pick": VOICES[2]["id"], "pickedAt": "2099-01-01T10:00:00Z"}]
    ml.before_build("demo")
    assert VOICES[2]["paid"] and _voice()["id"] == "a:1"


def test_a_new_code_for_the_same_project_keeps_the_pick(voices, mushi):
    ml.run({"name": "demo", "do": "voices", "preset": "social-9x16"})
    ml.connect({"name": "demo", "code": code(mushi["api"])})
    voices["picks"] = [{"ref": "demo/social-9x16", "pick": "b:2", "pickedAt": "2099-01-01T10:00:00Z"}]
    assert ml.run({"name": "demo", "do": "picks"})["picked"]["id"] == "b:2"


def test_an_older_mushi_without_voices_never_stops_a_video(voices):
    ml.run({"name": "demo", "do": "voices", "preset": "social-9x16"})
    voices["status"] = 404
    ml.before_build("demo")
    assert ml.after_build("demo", "social-9x16")[0].startswith("Not sent to Mushi")


def test_the_voice_for_new_videos_is_only_taken_when_a_voice_is_switched_on(app, monkeypatch):
    monkeypatch.setattr(ml.voice, "liked", lambda: {"en": "paid:x:y:z", "ja": "paid:x:y:z"})
    ml.edit_kit({"name": "demo", "film": {"voice": {"kind": "computer"}}})
    assert _voice()["id"] == "paid:x:y:z", "a new video: the person asked for this start"
    ml.edit_kit({"name": "demo", "film": {"voice": {"id": ""}}})
    ml.edit_kit({"name": "demo", "film": {"voice": {"kind": "computer", "speed": 1.1}}})
    assert _voice()["id"] == "", "a video that has a voice already does not begin to cost"
