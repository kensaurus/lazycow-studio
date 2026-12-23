"""The sealed address of the alerts (studio.alert_key): kept, read back, taken away, and never named in an error."""
import io
import json

import pytest

from studio import alert_key as ak
from studio import youtube

ADDRESS = "https://hooks.example/very-secret"


@pytest.fixture(autouse=True)
def store(tmp_path, monkeypatch):
    seen = {"dropped": []}
    monkeypatch.setattr(ak, "DATA", tmp_path)
    monkeypatch.setattr(ak, "FILE", tmp_path / "secrets" / "alerts.bin")
    monkeypatch.setattr(youtube, "_protect", lambda data, name="": seen.update(name=name) or b"sealed" + data[::-1])
    monkeypatch.setattr(youtube, "_unprotect", lambda data: data[6:][::-1])
    monkeypatch.setattr(youtube, "_vault_drop", seen["dropped"].append)
    return seen


def run(monkeypatch, capsys, action, given=None):
    monkeypatch.setattr("sys.stdin", io.StringIO(json.dumps(given or {})))
    ak.main([action])
    return json.loads(capsys.readouterr().out.removeprefix("RESULT "))


def test_kept_sealed_read_back_and_taken_away(store, monkeypatch, capsys):
    assert run(monkeypatch, capsys, "save", {"address": ADDRESS, "key": "k"}) == {"ok": True, "data": {"saved": True}}
    assert ADDRESS.encode() not in ak.FILE.read_bytes()
    assert run(monkeypatch, capsys, "read")["data"] == {"address": ADDRESS, "key": "k"}
    run(monkeypatch, capsys, "drop")
    assert not ak.FILE.exists() and store["dropped"] == [store["name"]]
    assert run(monkeypatch, capsys, "drop")["ok"], "nothing there is no error"


def test_each_project_has_its_own_entry(store, tmp_path, monkeypatch):
    mine = ak._entry()
    monkeypatch.setattr(ak, "DATA", tmp_path / "other")
    assert ak._entry() != mine


def test_errors_never_name_the_address(monkeypatch, capsys):
    assert run(monkeypatch, capsys, "read")["code"] == "alerts_key"
    ak.FILE.parent.mkdir(parents=True)
    ak.FILE.write_bytes(b"sealed" + ADDRESS.encode()[::-1])
    out = json.dumps([run(monkeypatch, capsys, "read"), run(monkeypatch, capsys, "save", {"address": 1}), run(monkeypatch, capsys, "nonsense")])
    assert "very-secret" not in out and '"ok": true' not in out
