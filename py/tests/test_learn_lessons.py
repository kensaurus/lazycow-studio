"""The 29 Nov 2026 lessons review: what the learner keeps, forgets and leaves out."""
import math
from datetime import datetime, timedelta, timezone

from studio import learn


def test_hook_is_learned_as_a_pattern_not_its_exact_words():
    a = learn.reel_features({"slug": "a", "beats": [{"kind": "hook", "ja": "不便だからこそ、景色がいい。"}], "shots": [{"sec": 2}]}, None)
    b = learn.reel_features({"slug": "b", "beats": [{"kind": "hook", "ja": "寒いからこそ、こたつが沁みる。"}], "shots": [{"sec": 2}]}, None)
    assert a["hook"] == b["hook"] == "koso"


def test_a_reel_without_shots_has_unknown_length_and_clips():
    f = learn.reel_features({"slug": "ex-bears"}, None)
    assert f["length"] == "unknown" and f["clips"] == "unknown"
    assert learn.length_bucket(17) == "16-22 s"


def test_recency_halves_every_thirty_days():
    now = datetime(2026, 12, 1, tzinfo=timezone.utc)
    assert learn._recency((now - timedelta(days=30)).isoformat(), now) == 0.5
    assert learn._recency(None, now) == 1.0


def _unit(i, net, value, at):
    return {"post_id": i, "slug": f"r{i}", "network": net, "metric": "views", "value": value, "age_h": 100, "source": "api", "at": at,
            "features": {}}


def test_thin_networks_leave_the_fit_and_outliers_are_clipped(monkeypatch):
    from studio import perf

    posts = [{"id": i, "slug": f"r{i}", "network": "facebook" if i < 6 else "youtube", "at": "2026-11-20T19:00"} for i in range(12)]
    values = {0: 100, 1: 0, 2: 0, 3: 1, 4: 0, 5: 0, 6: 10, 7: 20, 8: 15, 9: 5000, 10: 12, 11: 18}
    rows = [{"post_id": i, "age_h": 100, "fetched_at": "x", "source": "api", "views": v} for i, v in values.items()]
    monkeypatch.setattr(learn, "_value", lambda r, m: r.get("views") if m == "views" else None)
    monkeypatch.setattr("studio.projects.load", lambda slug: {"slug": slug})
    data = learn.comparable(posts=posts, rows=rows)
    assert data["networks"]["facebook"]["thin"] and not data["networks"]["facebook"]["silent"]  # it showed one post: thin, not silent
    assert all(u["network"] == "youtube" for u in data["units"])
    assert max(u["y"] for u in data["units"]) == math.log(4)  # the 5000-view post counts as 4x, not 300x
