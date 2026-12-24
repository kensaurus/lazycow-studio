"""BL-249: short links through the project's own Shlink, against a fake Shlink (no network)."""
import json

import pytest

from studio import shortlinks

S = {"on": True, "url": "https://s.example", "key": "k"}


class FakeShlink:
    def __init__(self, fail=False):
        self.made, self.calls, self.fail = {}, [], fail

    def __call__(self, method, url, data=None, headers=None, timeout=None):
        self.calls.append((method, url, headers))
        if self.fail:
            raise OSError("connection refused")
        assert headers["X-Api-Key"] == "k"
        if method == "POST" and url.endswith("/rest/v3/short-urls"):
            body = json.loads(data)
            assert body["findIfExists"] is True
            code = self.made.setdefault(body["longUrl"], (f"c{len(self.made)}", body["tags"]))[0]
            return 200, {}, json.dumps({"shortUrl": f"https://s.example/{code}", "shortCode": code}).encode()
        if method == "GET" and "/short-urls?" in url:
            data_ = [{"shortCode": c, "shortUrl": f"https://s.example/{c}", "tags": t, "visitsSummary": {"total": 9, "nonBots": 5 if c == "c0" else 0}}
                     for c, t in self.made.values()]
            return 200, {}, json.dumps({"shortUrls": {"data": data_}}).encode()
        if "/visits" in url:
            jp = {"countryName": "Japan", "countryCode": "JP"}
            return 200, {}, json.dumps({"visits": {"data": [
                {"date": "2026-11-08T21:00:00+09:00", "referer": "https://www.youtube.com/shorts/abc", "visitLocation": jp},
                {"date": "2026-11-10T09:00:00+09:00", "referer": "", "visitLocation": jp},
                {"date": "2026-11-20T09:00:00+09:00", "referer": "https://m.youtube.com/", "visitLocation": {"countryName": "Taiwan"}}]}}).encode()
        return 404, {}, b"{}"


def test_tagged_links_become_short_links_and_other_links_stay():
    fake = FakeShlink()
    text = "Fog at dawn.\nhttps://fog.example/reserve?utm_source=bluesky&utm_medium=social&utm_campaign=fog-1\nMusic: https://cc0.example/track\n"
    out = shortlinks.shorten_text(text, "bluesky", "fog-1", S, call=fake)
    assert "https://s.example/c0" in out and "utm_source" not in out
    assert "https://cc0.example/track" in out, "a link without the studio's tags is not shortened"
    assert fake.made[next(iter(fake.made))][1] == ["lazycow", "net-bluesky", "reel-fog-1"]


def test_off_or_unreachable_keeps_the_long_link_and_never_fails_the_build():
    text = "https://fog.example/?utm_source=x&utm_medium=social\n"
    assert shortlinks.shorten_text(text, "x", "a", {**S, "on": False}, call=FakeShlink()) == text
    assert shortlinks.shorten_text(text, "x", "a", S, call=FakeShlink(fail=True)) == text


def test_clicks_per_reel_with_the_first_day_and_week_after_the_post(monkeypatch):
    from studio import posting

    fake = FakeShlink()
    shortlinks.shorten_text("https://fog.example/?utm_source=youtube-shorts&utm_campaign=fog-1", "youtube-shorts", "fog-1", S, call=fake)
    shortlinks.shorten_text("https://fog.example/?utm_source=x&utm_campaign=hay-2", "x", "hay-2", S, call=fake)
    monkeypatch.setattr(posting, "posts", lambda: [{"slug": "fog-1", "network": "youtube", "status": "posted", "at": "2026-11-08T20:00+09:00"}])
    out = shortlinks.visits(s=S, call=fake)
    fog = next(r for r in out["links"] if r["reel"] == "fog-1")
    assert fog["network"] == "youtube-shorts" and fog["clicks"] == 5
    assert fog["day1"] == 1 and fog["week1"] == 2, "21:00 the same night in day 1; 10 Nov in week 1; 20 Nov in neither"
    assert {"name": "none", "clicks": 1} in fog["from"], "an app that sends no referrer (LINE, in-app browsers) shows as none"
    assert {f["name"] for f in fog["from"]} == {"youtube.com", "m.youtube.com", "none"}, "www. is dropped from the host"
    assert fog["countries"][0] == {"name": "Japan", "clicks": 2}
    hay = next(r for r in out["links"] if r["reel"] == "hay-2")
    assert hay["day1"] is None, "not posted by the studio: no checkpoint to count from"
    assert out["byReel"][0] == {"reel": "fog-1", "clicks": 5} and "fog-1 (5)" in out["sentence"]


def test_settings_keep_the_key_out_of_view_and_refuse_on_without_a_server(tmp_path, monkeypatch):
    monkeypatch.setattr(shortlinks, "SETTINGS", tmp_path / "shortlinks.json")
    with pytest.raises(shortlinks.ShortError):
        shortlinks.save_settings({"on": True})
    with pytest.raises(shortlinks.ShortError):
        shortlinks.save_settings({"url": "ftp://s.example"})
    v = shortlinks.save_settings({"url": "https://s.example/", "key": "secret", "on": True})
    assert v == {"on": True, "url": "https://s.example", "keySet": True, "ready": True}
    assert "secret" not in json.dumps(shortlinks.view())


def test_another_server_never_gets_the_key_of_the_old_one(tmp_path, monkeypatch):
    monkeypatch.setattr(shortlinks, "SETTINGS", tmp_path / "shortlinks.json")
    shortlinks.save_settings({"url": "https://s.example", "key": "secret", "on": True})
    assert shortlinks.save_settings({"url": "https://s.example/shlink"})["keySet"], "the same server keeps it"
    assert not shortlinks.save_settings({"url": "https://other.example"})["keySet"]
    assert "secret" not in (tmp_path / "shortlinks.json").read_text(encoding="utf-8")
