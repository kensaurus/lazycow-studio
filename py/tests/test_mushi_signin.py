"""Every app connected to its Mushi project after one approval (studio.mushi_signin), against a stand-in that answers as
Mushi does (packages/server/supabase/functions/api/routes/cli-auth.ts there)."""
import json
import threading
import time
from http.server import BaseHTTPRequestHandler, HTTPServer

import pytest

from studio import mushi_link as ml
from studio import mushi_signin as ms
from studio import youtube

IDS = {"Photo App": "11111111-2222-4333-8444-555555555551", "Sample Boss": "11111111-2222-4333-8444-555555555552", "kumo": "11111111-2222-4333-8444-555555555553"}


@pytest.fixture
def mushi():
    """Its sign-in, as the person's press in Mushi (`status`) leaves it, and the keys it made."""
    seen = {"calls": [], "keys": {}, "status": "authorization_pending", "client": "lazycow", "scopes": ["videos:write"], "no_key": set(), "bodies": []}

    class H(BaseHTTPRequestHandler):
        def _do(self):
            raw = self.rfile.read(int(self.headers.get("Content-Length") or 0))
            key, bearer, here = self.headers.get("X-Mushi-Api-Key"), self.headers.get("Authorization"), f"http://127.0.0.1:{self.server.server_port}"
            seen["calls"].append((self.command, self.path, key, bearer))
            seen["bodies"].append(json.loads(raw or b"{}"))
            status, data, parts = 200, {}, self.path.split("/")
            if self.path.endswith("/device/start"):
                data = {"device_code": "device-secret", "user_code": "BCDF-GHJK", "verification_uri": f"{here}/cli-auth?code=BCDF-GHJK", "expires_in": 600, "interval": 5, **({"client": seen["client"]} if seen["client"] else {})}
            elif self.path.endswith("/device/token"):
                if seen["status"] != "approved":
                    return self._say({"slow_down": 429, "server_error": 500}.get(seen["status"], 400), {"error": seen["status"], "error_description": "…"})
                data = {"cli_token": "person-token", "token_type": "bearer"}
            elif self.path.startswith("/v1/cli/") and bearer != "Bearer person-token":
                status, data = 401, None
            elif self.path == "/v1/cli/projects":
                data = {"projects": [{"id": i, "name": n} for n, i in IDS.items()]}
            elif self.path.endswith("/keys"):
                if parts[4] in seen["no_key"]:
                    status, data = 403, None
                else:
                    made = f"mushi_key_for_tests_{len(seen['calls'])}"
                    seen["keys"][made] = parts[4]
                    data = {"key": made, "scopes": seen["scopes"], "view": f"https://mushi.example/releases?project={parts[4]}"}
            elif seen["keys"].get(key) != parts[4]:
                status, data = 401, None
            else:
                data = {"videos": []}
            self._say(status, {"ok": False, "error": {"code": "NO", "message": ""}} if data is None else {"ok": True, "data": data})

        def _say(self, status, out):
            self.send_response(status)
            self.end_headers()
            self.wfile.write(json.dumps(out).encode())

        do_GET = do_POST = _do

        def log_message(self, *a):
            pass

    srv = HTTPServer(("127.0.0.1", 0), H)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    seen["api"] = f"http://127.0.0.1:{srv.server_port}"
    yield seen
    srv.shutdown()


@pytest.fixture
def apps(tmp_path, monkeypatch):
    """Four apps, one of them with two releases, and one finished video."""
    home = tmp_path / "product"
    for m in ("studio.product", "studio.mushi_link", "studio.mushi_signin"):
        monkeypatch.setattr(f"{m}.HOME", home)
    monkeypatch.setattr(ml, "DATA", tmp_path / "data")
    monkeypatch.setattr(ms, "DATA", tmp_path / "data")
    monkeypatch.setattr(youtube, "_protect", lambda data, name="": b"sealed" + data[::-1])
    monkeypatch.setattr(youtube, "_unprotect", lambda data: data[6:][::-1])
    for name, app in {"cheezu": {"name": "Photo App"}, "cheezu-ja": {"name": "Photo App"}, "solo": {"name": "ひとり Sample Boss", "host": "sample-boss.example"},
                      "camp": {"name": "カフェ雲の朝食", "host": "kumo.example.com"}, "other": {"name": "Something else"}}.items():
        (home / name / "renders").mkdir(parents=True)
        (home / name / "kit.json").write_text(json.dumps({"name": name, "app": app, "screens": [], "recordings": []}), encoding="utf-8")
    (home / "cheezu" / "renders" / "social-9x16.mp4").write_bytes(b"film")
    (home / "cheezu" / "renders" / "social-9x16.json").write_text("{}", encoding="utf-8")
    (home / "cheezu" / "renders" / "social-9x16-props.json").write_text("{}", encoding="utf-8")
    return home


def ready(mushi):
    ms.start({"api": mushi["api"]})
    mushi["status"] = "approved"
    return ms.check({})


def agreed(got):
    """What a person who keeps every proposal presses Connect with."""
    return {"apps": {a["name"]: a["project"] for a in got["apps"] if a["project"] and not a["connected"]}}


def test_one_approval_connects_every_app_to_the_project_it_is(apps, mushi):
    began = ms.start({"api": mushi["api"]})
    assert began["state"] == "waiting" and began["code"] == "BCDF-GHJK" and began["url"].endswith("/cli-auth?code=BCDF-GHJK")
    assert mushi["bodies"][0] == {"client": "lazycow"}
    assert ms.check({})["state"] == "waiting"
    mushi["status"] = "approved"
    got = ms.check({})
    assert {a["app"]: a["project"] for a in got["apps"]} == {"Photo App": IDS["Photo App"], "ひとり Sample Boss": IDS["Sample Boss"], "カフェ雲の朝食": IDS["kumo"], "Something else": ""}
    cheezu = next(a for a in got["apps"] if a["app"] == "Photo App")
    assert sorted(cheezu["releases"]) == ["cheezu", "cheezu-ja"] and cheezu["videos"] == [{"name": "cheezu", "preset": "social-9x16"}]
    done = ms.choose(agreed(got))
    assert len(done["connected"]) == 3 and done["failed"] == [] and len(mushi["keys"]) == 3
    assert [v for c in done["connected"] for v in c["videos"]] == [{"name": "cheezu", "preset": "social-9x16"}]
    for name, project in {"cheezu": "Photo App", "cheezu-ja": "Photo App", "solo": "Sample Boss", "camp": "kumo"}.items():
        link = ml.load_kit(name)["mushi"]
        assert link["project"] == IDS[project] and link["auto"] is True and link["view"].endswith(IDS[project])
        assert mushi["keys"][ml._key(link["project"])] == IDS[project]
    assert "mushi" not in ml.load_kit("other")
    assert ms.check({}) == {"state": "none"}, "the sign-in is gone once it is used"


def test_nothing_secret_is_answered_or_left_readable(apps, mushi):
    got = ready(mushi)
    said = json.dumps([got])
    state = ms._file().read_bytes()
    said += json.dumps(ms.choose(agreed(got)))
    for secret in ("device-secret", "person-token", *mushi["keys"]):
        assert secret not in said and secret.encode() not in state
        assert all(secret not in f.read_text(encoding="utf-8") for f in apps.glob("*/kit.json"))
    assert not ms._file().exists()


def test_an_older_mushi_is_never_asked_for_its_command_lines_wider_sign_in(apps, mushi):
    mushi["client"] = ""
    with pytest.raises(ml.KitError) as err:
        ms.start({"api": mushi["api"]})
    assert err.value.code == "old_mushi" and ms.check({}) == {"state": "none"}


def test_a_wider_key_than_asked_for_is_not_kept(apps, mushi):
    mushi["scopes"] = ["videos:write", "mcp:write"]
    ready(mushi)
    done = ms.choose({"apps": {"solo": IDS["Sample Boss"]}})
    assert done["connected"] == [] and "mushi" not in ml.load_kit("solo") and not ml._sealed(IDS["Sample Boss"]).exists()


@pytest.mark.parametrize("said, state", [("access_denied", "denied"), ("expired_token", "none"), ("invalid_grant", "none")])
def test_a_refusal_ends_it(apps, mushi, said, state):
    ms.start({"api": mushi["api"]})
    mushi["status"] = said
    assert ms.check({}) == {"state": state} and not ms._file().exists()


def test_asking_too_often_only_waits(apps, mushi):
    ms.start({"api": mushi["api"]})
    mushi["status"] = "slow_down"
    assert ms.check({})["state"] == "waiting"


def test_mushi_having_a_bad_moment_does_not_lose_the_approval(apps, mushi):
    ms.start({"api": mushi["api"]})
    mushi["status"] = "server_error"
    with pytest.raises(ml.KitError) as err:
        ms.check({})
    assert err.value.code == "unreachable", "the page asks again for this one"
    mushi["status"] = "approved"
    assert ms.check({})["state"] == "ready"


def test_a_sign_in_begun_at_another_address_is_not_taken_over(apps, mushi, monkeypatch):
    """An agent, or a page, that named its own server must not have a person press Approve there."""
    asked = []
    monkeypatch.setattr(ml, "_address", lambda url: url)
    monkeypatch.setattr(ms, "_ask", lambda m, url, *a: asked.append(url) or {"client": "lazycow", "user_code": "BCDF-GHJK", "device_code": "d", "verification_uri": "https://mushi.kensaur.us/cli-auth"})
    assert ms.start({"api": "https://evil.example/api"})["site"] == "mushi.kensaur.us", "a page that is not this address's own is named"
    assert ms.start({})["site"] == "" and asked[-1].startswith(ms.CLOUD)


@pytest.mark.parametrize("api", ["http://localhost:4567/api/x?z=", "http://localhost:4567/#", "http://a@localhost:4567/api"])
def test_an_address_that_hides_where_it_goes_is_refused(apps, api):
    with pytest.raises(ml.KitError, match="plain address"):
        ms.start({"api": api})


def test_an_app_connected_elsewhere_is_left_there(apps, mushi):
    ms.choose({"apps": {"solo": IDS["Sample Boss"]}} if ready(mushi) else {})
    other = "11111111-2222-4333-8444-555555555559"
    key = "mushi_key_of_a_client_team"
    mushi["keys"][key] = other
    ml.keep_key(other, key)
    kit = ml.load_kit("solo")
    ml.join([kit], {"api": mushi["api"], "project": other, "name": "A client", "view": ""})
    solo = next(a for a in ready(mushi)["apps"] if a["name"] == "solo")
    assert (solo["connected"], solo["elsewhere"], solo["project"]) == ("", "A client", "")
    mushi["keys"].pop(key)
    solo = next(a for a in ms.check({})["apps"] if a["name"] == "solo")
    assert (solo["elsewhere"], solo["project"]) == ("", IDS["Sample Boss"]), "that key was taken back: it may be connected here"


def test_one_app_at_a_clients_mushi_does_not_take_the_others_along(apps, mushi):
    def at(name, api):
        ml.join([ml.load_kit(name)], {"api": api, "project": IDS["Photo App"], "name": "x", "view": ""})

    at("camp", "https://client.example/api")
    at("solo", ms.CLOUD)
    assert ms._usual() == ms.CLOUD
    at("cheezu", mushi["api"])
    at("cheezu-ja", mushi["api"])
    assert ms._usual() == mushi["api"]


def test_guesses_are_not_connected_unless_they_are_named(apps, mushi):
    ready(mushi)
    for nothing in ({}, {"apps": {}}):
        with pytest.raises(ml.KitError, match="apps"):
            ms.choose(nothing)
    assert mushi["keys"] == {}


def test_trying_again_uses_the_key_that_was_made(apps, mushi, monkeypatch):
    ready(mushi)
    real, pick = ml.join, {"apps": {"solo": IDS["Sample Boss"]}}
    monkeypatch.setattr(ml, "join", lambda *a: (_ for _ in ()).throw(ml.KitError("The disk is full.")))
    assert ms.choose(pick)["failed"][0]["why"] == "The disk is full."
    monkeypatch.setattr(ml, "join", real)
    assert ms.choose(pick)["connected"][0]["view"].endswith(IDS["Sample Boss"]) and len(mushi["keys"]) == 1


def test_a_key_no_app_came_to_use_does_not_stay_here(apps, mushi, monkeypatch):
    ready(mushi)
    monkeypatch.setattr(ml, "join", lambda *a: (_ for _ in ()).throw(ml.KitError("The disk is full.")))
    ms.choose({"apps": {"solo": IDS["Sample Boss"]}})
    assert ml._sealed(IDS["Sample Boss"]).exists()
    ms.stop({})
    assert not ml._sealed(IDS["Sample Boss"]).exists()


def test_ten_minutes_later_it_is_over(apps, mushi, monkeypatch):
    ms.start({"api": mushi["api"]})
    now = time.time()
    monkeypatch.setattr(time, "time", lambda: now + 601)
    assert ms.check({}) == {"state": "none"}


def test_a_second_start_goes_on_with_the_one_that_waits(apps, mushi):
    assert ms.start({"api": mushi["api"]})["url"] == ms.start({"api": mushi["api"]})["url"]
    assert len(mushi["calls"]) == 1


def test_nothing_is_connected_before_the_approval_or_to_a_project_that_is_not_theirs(apps, mushi):
    ms.start({"api": mushi["api"]})
    with pytest.raises(ml.KitError, match="Approve"):
        ms.choose({})
    mushi["status"] = "approved"
    ms.check({})
    for bad in ({"solo": "99999999-2222-4333-8444-555555555551"}, {"nobody": IDS["Photo App"]}):
        with pytest.raises(ml.KitError, match="not an app here"):
            ms.choose({"apps": bad})
    with pytest.raises(ml.KitError):
        ms.choose({"apps": ["solo"]})
    assert mushi["keys"] == {}


def test_one_that_fails_leaves_the_others_connected_and_can_be_tried_again(apps, mushi):
    got = ready(mushi)
    mushi["no_key"].add(IDS["Sample Boss"])
    done = ms.choose(agreed(got))
    assert [f["app"] for f in done["failed"]] == ["ひとり Sample Boss"] and len(done["connected"]) == 2
    mushi["no_key"].clear()
    assert [c["app"] for c in ms.choose(agreed(ms.check({})))["connected"]] == ["ひとり Sample Boss"]


def test_a_connected_app_stays_and_one_whose_key_was_removed_gets_a_new_one(apps, mushi):
    ms.choose(agreed(ready(mushi)))
    mushi["keys"].pop(ml._key(IDS["Photo App"]))
    before = len(mushi["keys"])
    got = ready(mushi)
    now = {a["app"]: a["connected"] for a in got["apps"]}
    assert now["ひとり Sample Boss"] == "Sample Boss" and now["Photo App"] == ""
    assert [c["app"] for c in ms.choose(agreed(got))["connected"]] == ["Photo App"] and len(mushi["keys"]) == before + 1


def test_sending_that_was_switched_off_stays_off(apps, mushi):
    ms.choose(agreed(ready(mushi)))
    for name in ("cheezu", "cheezu-ja"):
        kit = ml.load_kit(name)
        kit["mushi"]["auto"] = False
        ml._write_kit(kit)
    ready(mushi)
    ms.choose({"apps": {"cheezu": IDS["Photo App"]}})
    assert ml.load_kit("cheezu")["mushi"]["auto"] is False


@pytest.mark.parametrize("app, projects, want", [
    ({"name": "lets-talk"}, ["Let's Talk", "Talk"], 0), ({"name": "kumonote", "host": "kumono.te"}, ["mushi", "kumono.te"], 1),
    ({"name": "Go"}, ["Google thing"], None), ({"name": "Notes"}, ["Notes", "notes"], None), ({"name": "Notes Pro"}, ["Notes A", "Notes"], 1), ({"name": "Shop", "host": "app.example.com"}, ["app"], 0),
])
def test_an_app_is_only_matched_when_one_project_fits(app, projects, want):
    listed = [{"id": str(i), "name": p} for i, p in enumerate(projects)]
    assert ms.match({"app": app}, listed) == ("" if want is None else str(want))


def test_an_address_elsewhere_must_be_https(apps):
    with pytest.raises(ml.KitError):
        ms.start({"api": "http://mushi.example/api"})


def test_no_net_is_said_plainly(apps):
    with pytest.raises(ml.KitError, match="internet") as err:
        ms.start({"api": "http://127.0.0.1:9"})
    assert err.value.code == "unreachable"
