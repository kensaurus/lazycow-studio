"""Bluesky's refresh token works once. Two programs of the studio that need a new sign-in in the same minute take turns."""
import json
import threading
import time

from studio.connectors import bluesky_oauth as oauth


def test_two_programs_that_refresh_at_once_both_stay_signed_in(tmp_path, monkeypatch):
    kept = tmp_path / "session.json"
    good, asked = ["r1"], []

    def service(url, form, jwk, nonce):
        asked.append(form["refresh_token"])
        time.sleep(0.2)
        if form["refresh_token"] != good[0]:
            return 400, {"error": "invalid_grant"}, nonce
        good[0] = f"r{len(asked) + 1}"
        return 200, {"access_token": "a-" + good[0], "refresh_token": good[0], "expires_in": 3600, "sub": "did:plc:cafe"}, nonce

    monkeypatch.setattr(oauth, "_auth_post", service)
    monkeypatch.setattr(oauth, "SECRETS", tmp_path)
    start = {"did": "did:plc:cafe", "refresh": "r1", "access": "old", "expires": 0, "started": time.time(), "client_id": "c", "token_endpoint": "t", "key": {"x": "1"}}
    kept.write_text(json.dumps(start), encoding="utf-8")

    def load():
        return json.loads(kept.read_text(encoding="utf-8"))

    def save(s):
        kept.write_text(json.dumps(s), encoding="utf-8")
    sessions, wrong = [load(), load()], []

    def program(s):
        try:
            oauth.fresh(s, save, load)
        except RuntimeError as err:
            wrong.append(str(err))
    both = [threading.Thread(target=program, args=(s,)) for s in sessions]
    [t.start() for t in both]
    [t.join() for t in both]
    assert not wrong and asked == ["r1"]
    assert not load().get("ran_out") and [s["access"] for s in sessions] == [load()["access"]] * 2
