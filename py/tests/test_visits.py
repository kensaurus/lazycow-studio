"""Website visits per reel (BL-209, studio.visits): each source is read in its documented shape, the campaigns are
joined with what this project posted, the key never leaves the data folder, and GA4's service-account JWT verifies."""
import base64
import json
from datetime import datetime, timedelta

import pytest

from studio import posting, visits


@pytest.fixture(autouse=True)
def cfg(tmp_path, monkeypatch):
    monkeypatch.setattr(visits, "SETTINGS", tmp_path / "visits.json")
    now = datetime.now().astimezone()
    monkeypatch.setattr(posting, "posts", lambda: [
        {"slug": "fire-1", "network": "youtube", "status": "posted", "at": (now - timedelta(days=2)).isoformat()},
        {"slug": "lake-2", "network": "bluesky", "status": "posted", "at": (now - timedelta(days=3)).isoformat()},
        {"slug": "old-3", "network": "youtube", "status": "posted", "at": (now - timedelta(days=90)).isoformat()},
        {"slug": "plan-4", "network": "youtube", "status": "planned", "at": (now + timedelta(days=1)).isoformat()},
    ])
    return tmp_path


def fake(monkeypatch, answers):
    calls = []

    def call(method, url, data=None, headers=None, timeout=30):
        calls.append({"method": method, "url": url, "data": data, "headers": headers})
        for part, (status, body) in answers.items():
            if part in url:
                return status, {}, json.dumps(body).encode()
        return 404, {}, b"{}"

    import studio.research

    monkeypatch.setattr(studio.research, "_call", call)
    return calls


def test_plausible_visits_per_reel_and_network(monkeypatch):
    visits.save_settings({"source": "plausible", "site": "example.com", "key": "secret-key"})
    calls = fake(monkeypatch, {"/api/v2/query": (200, {"results": [
        {"dimensions": ["fire-1", "youtube"], "metrics": [8, 9]}, {"dimensions": ["fire-1", "bluesky"], "metrics": [1, 1]},
        {"dimensions": ["spring-sale", "newsletter"], "metrics": [30, 31]}]})})
    out = visits.by_reel(30)
    assert out["reels"] == [{"slug": "fire-1", "visits": 10, "keyEvents": 0, "networks": {"youtube": 9, "bluesky": 1}}]
    assert out["none"] == ["lake-2"] and out["other"][0]["campaign"] == "spring-sale"  # old-3 is outside the window
    assert "10 visits in 30 days came from 1 reel" in out["sentence"] and "1 posted reel brought none" in out["sentence"]
    body = json.loads(calls[0]["data"])
    assert calls[0]["url"] == "https://plausible.io/api/v2/query" and body["dimensions"] == ["visit:utm_campaign", "visit:utm_source"]
    assert calls[0]["headers"]["Authorization"] == "Bearer secret-key"


def test_umami_reads_campaigns_per_network(monkeypatch):
    visits.save_settings({"source": "umami", "url": "https://stats.example.com/", "site": "a1b2-c3", "key": "tok"})
    calls = fake(monkeypatch, {"utmSource=bluesky": (200, [{"utm": "lake-2", "views": 1}]),
                               "utmSource=youtube": (200, [{"utm": "lake-2", "views": 3}, {"utm": "nope", "views": 2}]),
                               "type=utm_source": (200, [{"utm": "bluesky", "views": 1}, {"utm": "youtube", "views": 5}])})
    out = visits.by_reel(30)
    assert out["reels"][0]["slug"] == "lake-2" and out["reels"][0]["visits"] == 4 and out["byNetwork"] is True
    assert out["reels"][0]["networks"] == {"youtube": 3, "bluesky": 1}
    assert calls[0]["url"].startswith("https://stats.example.com/api/websites/a1b2-c3/utm/metrics?") and "type=utm_source" in calls[0]["url"]
    assert "utmSource=youtube" in calls[1]["url"], "the busiest network is read first"


def test_umami_without_sources_still_counts_campaigns(monkeypatch):
    visits.save_settings({"source": "umami", "url": "https://stats.example.com/", "site": "a1b2-c3", "key": "tok"})
    fake(monkeypatch, {"type=utm_source": (200, []), "type=utm_campaign": (200, [{"utm": "lake-2", "views": 4}])})
    out = visits.by_reel(30)
    assert out["reels"][0]["visits"] == 4 and out["reels"][0]["networks"] == {}


def rsa_key():
    from cryptography.hazmat.primitives import serialization
    from cryptography.hazmat.primitives.asymmetric import rsa

    pk = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    pem = pk.private_bytes(serialization.Encoding.PEM, serialization.PrivateFormat.PKCS8, serialization.NoEncryption()).decode()
    return pk, {"type": "service_account", "client_email": "reader@example.com", "private_key": pem}


def test_ga4_signs_a_jwt_google_can_verify_and_reads_sessions(monkeypatch):
    from cryptography.hazmat.primitives import hashes
    from cryptography.hazmat.primitives.asymmetric import padding

    pk, key = rsa_key()
    view = visits.save_settings({"source": "ga4", "property": "properties/123456", "key": json.dumps(key)})
    assert view["keySet"] and view["account"] == "reader@example.com" and "private_key" not in json.dumps(view)
    jwt = visits.ga4_assertion(visits.settings()["key"], now=1_700_000_000)
    head, claims, sig = jwt.split(".")
    pad = lambda s: base64.urlsafe_b64decode(s + "=" * (-len(s) % 4))
    pk.public_key().verify(pad(sig), f"{head}.{claims}".encode(), padding.PKCS1v15(), hashes.SHA256())  # raises if wrong
    c = json.loads(pad(claims))
    assert c["scope"].endswith("analytics.readonly") and c["exp"] - c["iat"] == 3600 and c["aud"] == "https://oauth2.googleapis.com/token"
    calls = fake(monkeypatch, {"oauth2.googleapis.com/token": (200, {"access_token": "at"}), ":runReport": (200, {"rows": [
        {"dimensionValues": [{"value": "fire-1"}, {"value": "youtube"}], "metricValues": [{"value": "5"}, {"value": "2"}]},
        {"dimensionValues": [{"value": "(direct)"}, {"value": "(direct)"}], "metricValues": [{"value": "99"}, {"value": "0"}]}]})})
    out = visits.by_reel(30)
    assert out["reels"][0] == {"slug": "fire-1", "visits": 5, "keyEvents": 2, "networks": {"youtube": 5}} and out["other"] == []
    assert "properties/123456:runReport" in calls[1]["url"] and calls[1]["headers"]["Authorization"] == "Bearer at"


def test_a_refused_key_says_so(monkeypatch):
    visits.save_settings({"source": "plausible", "site": "example.com", "key": "bad"})
    fake(monkeypatch, {"/api/v2/query": (401, {"error": "Invalid API key"})})
    with pytest.raises(visits.VisitsError, match="401: Invalid API key. Check the key"):
        visits.by_reel(30)


def test_settings_refuse_nonsense_and_off_reads_nothing():
    with pytest.raises(visits.VisitsError, match="Website visits are off"):
        visits.by_reel(30)
    with pytest.raises(visits.VisitsError, match="source"):
        visits.save_settings({"source": "matomo"})
    with pytest.raises(visits.VisitsError, match="https"):
        visits.save_settings({"source": "umami", "url": "ftp://x"})
    with pytest.raises(visits.VisitsError, match="digits"):
        visits.save_settings({"source": "ga4", "property": "G-ABC123"})
    with pytest.raises(visits.VisitsError, match="service account"):
        visits.save_settings({"source": "ga4", "key": '{"type": "authorized_user"}'})
    visits.save_settings({"source": "umami", "url": "https://u.example", "site": "s", "key": "k"})
    assert visits.save_settings({"source": "plausible"})["site"] == ""  # a new source keeps nothing of the old one
    with pytest.raises(visits.VisitsError, match="site, key not set"):
        visits.campaigns(7)


def test_another_server_never_gets_the_key_of_the_old_one():
    visits.save_settings({"source": "umami", "url": "https://u.example", "site": "s", "key": "k"})
    visits.save_settings({"url": "https://u.example/stats"})
    assert visits.settings()["key"] == "k", "the same server keeps it"
    visits.save_settings({"url": "https://other.example"})
    assert visits.settings()["key"] == ""
