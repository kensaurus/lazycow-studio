"""Scores and predictions (studio.predict): the score's parts and its partial flag, a prediction that follows what
the model learned, wide ranges with no data, 80 % ranges that hold about 80 % of new posts, the rank correlation,
and freeze/report: one frozen prediction per booking, late ones never counted, actual results set beside them."""
import math

import numpy as np

from studio import learn, predict

LOOKS = ("punch", "film", "split", "whip")


def synthetic(n, lift=2.0, seed=7, nets=("tiktok", "youtube")):
    rng = np.random.default_rng(seed)
    units = []
    for i in range(n):
        look = LOOKS[i % 4]
        net = nets[(i // 4) % len(nets)]
        y = (math.log(lift) if look == "punch" else 0.0) + rng.normal(0, 0.3)
        feats = {"theme": "autumn", "style": "column", "look": look, "recipe": "none", "loop": "loop", "length": "12-16 s", "clips": "7-9",
                 "music": "auto", "sfx": "effects", "hook": f"h{i}", "cut": "short", "weekday": "Monday", "hour": "18-20"}
        units.append({"post_id": i, "slug": f"s{i}", "network": net, "metric": "views", "value": math.exp(y) * 100, "y": y, "features": feats})
    return {"units": units, "byPost": {}, "networks": {n_: {"metric": "views", "median": 100.0} for n_ in nets}, "tooNew": 0}


def features_as(look):
    def fake(project, post):
        return {"theme": "autumn", "style": "column", "look": look, "recipe": "none", "loop": "loop", "length": "12-16 s", "clips": "7-9",
                "music": "auto", "sfx": "effects", "hook": "new", "cut": "short", "weekday": "Monday", "hour": "18-20", "seconds": 14.0}
    return fake


def test_score_parts_partial_and_full():
    part = predict.score({"slug": "a", "sameHook": 0}, 20.0, review={})
    assert part["partial"] and set(part["missing"]) == {"hook", "look"} and part["score"] == 100  # fresh + fitting length, of what is known
    full = predict.score({"slug": "a", "sameHook": 3}, 70.0, review={"hook": {"score": 8, "notes": "x"}, "look": {"score": 6}})
    # hook 35*0.8 + look 25*0.6 + fresh 0 + length 0 = 43 of 100
    assert not full["partial"] and full["score"] == 52 and full["parts"]["fresh"]["points"] == 0  # 35 + 16.7 + 0 + 0
    assert predict.score({"slug": "a", "sameHook": 0})["parts"].keys() == {"fresh"}


def test_prediction_follows_the_model_and_is_wide_without_data(monkeypatch):
    data = synthetic(40, lift=2.0)
    model = learn.fit(data["units"])
    monkeypatch.setattr(learn, "reel_features", features_as("punch"))
    hi = predict.predict({}, "tiktok", model=model)
    monkeypatch.setattr(learn, "reel_features", features_as("film"))
    lo = predict.predict({}, "tiktok", model=model)
    assert hi["mid"] > 1.4 * lo["mid"] and hi["lo"] < hi["mid"] < hi["hi"] and hi["posts"] == 20
    none = predict.predict({}, "tiktok", model=None, data={"units": []})
    assert none["mid"] == 1.0 and none["lo"] < 0.35 and none["hi"] > 3 and none["posts"] == 0
    # a choice never posted widens the range (its effect is the prior)
    monkeypatch.setattr(learn, "reel_features", features_as("never-used"))
    new = predict.predict({}, "tiktok", model=model)
    assert new["hi"] / new["lo"] > lo["hi"] / lo["lo"]


def test_eighty_percent_ranges_hold_about_eighty_percent_of_new_posts(monkeypatch):
    model = learn.fit(synthetic(60, lift=2.0, seed=3)["units"])
    rng = np.random.default_rng(11)
    inside = total = 0
    for look in LOOKS:
        monkeypatch.setattr(learn, "reel_features", features_as(look))
        pr = predict.predict({}, "tiktok", model=model)
        for _ in range(150):
            y = (math.log(2.0) if look == "punch" else 0.0) + rng.normal(0, 0.3)
            inside += pr["lo"] <= math.exp(y) <= pr["hi"]
            total += 1
    assert 0.7 <= inside / total <= 0.99  # calibrated or a little wide (the prior noise guess is larger than 0.3), never narrow


def test_a_score_says_what_to_fix_and_how_far_to_trust_it(monkeypatch, tmp_path):
    """29 Dec 2026, "why are there so many videos that are not 100": the number went with views at -0.10 and stood on
    every reel, while four booked reels had a line over the wrong picture and nothing said so."""
    from studio import ai

    film = tmp_path / "a.mp4"
    film.write_bytes(b"film")
    monkeypatch.setattr(ai, "master", lambda slug: film)
    stamp = f"{film.stat().st_size}-{int(film.stat().st_mtime)}"
    wrong = {"line": "\u660e\u65e5\n\u6674\u308c", "at": 8.6, "shows": "rain"}
    assert predict.to_fix("a", {"stamp": stamp, "mismatches": [wrong]}) == [{"line": "\u660e\u65e5 \u6674\u308c", "at": 8.6, "shows": "rain"}]
    assert predict.to_fix("a", {"stamp": stamp, "mismatches": []}) == [], "read, and nothing wrong"
    assert predict.to_fix("a", {"stamp": "older", "mismatches": [wrong]}) is None, "a review of an older version says nothing about this one"
    assert predict._seconds({"slug": "e", "beats": [{"endSec": 3.5}, {"endSec": 18.5}]}) == 18.5, "an explainer's length is its last line's end"
    monkeypatch.setattr(predict, "ai_review", lambda slug: None)
    for rho, trusted in ((-0.10, False), (0.4, True), (None, True)):
        assert predict.scores([], {"spearman": rho, "skill": {"verdict": "none", "rho": 0.1, "n": 40}})["trusted"] is trusted


def test_spearman():
    assert predict._spearman([1, 2, 3, 4], [1, 2, 3, 4]) is None  # fewer than 5: no claim
    assert predict._spearman([1, 2, 3, 4, 5], [10, 20, 30, 40, 50]) == 1.0
    assert predict._spearman([1, 2, 3, 4, 5], [5, 4, 3, 2, 1]) == -1.0


def test_freeze_once_per_booking_and_report_counts_only_timely_predictions(monkeypatch):
    from studio import perf, projects
    from studio.db import connect

    with connect() as con:
        con.executescript(predict.SCHEMA)
        con.execute("DELETE FROM predictions")
    bookings = [{"id": 901, "slug": "a", "network": "tiktok", "status": "posted", "at": "2026-11-01T19:00+09:00"},
                {"id": 902, "slug": "b", "network": "tiktok", "status": "posted", "at": "2026-11-02T19:00+09:00"},
                {"id": 903, "slug": "c", "network": "youtube", "status": "scheduled", "at": "2026-12-01T19:00+09:00"}]
    monkeypatch.setattr(predict, "_bookings", lambda: bookings)
    monkeypatch.setattr(projects, "look", lambda slug: {"slug": slug})
    monkeypatch.setattr(learn, "reel_features", features_as("film"))
    monkeypatch.setattr(perf, "readings", lambda *a, **k: [{"post_id": 902}])  # 902 already had numbers
    monkeypatch.setattr(learn, "comparable", lambda *a, **k: {"units": [], "byPost": {}, "networks": {}, "tooNew": 0})
    assert predict.freeze() == {"made": 3, "late": 1}
    assert predict.freeze() == {"made": 0, "late": 0}  # frozen: never made again
    # numbers arrive: 901 lands inside its (wide) range, 902 is late and not counted
    f = features_as("film")(None, None)
    units = [{"post_id": 901, "network": "tiktok", "y": 0.1, "features": f}, {"post_id": 902, "network": "tiktok", "y": 0.0, "features": f}]
    monkeypatch.setattr(learn, "comparable", lambda *a, **k: {"units": units, "byPost": {}, "networks": {}, "tooNew": 0})
    rep = predict.report([{"slug": "a", "sameHook": 0}])
    by = {r["post"]: r for r in rep["rows"]}
    assert rep["measured"] == 1 and rep["inside"] == 1 and rep["coverage"] == 1.0
    assert by[901]["inside"] is True and by[902]["late"] and by[902]["inside"] is None and by[903]["actual"] is None
    assert "1 of 1 measured posts" in rep["summary"]


def test_a_headline_repeats_only_when_it_goes_out_close_to_another():
    """The owner reuses good headlines on purpose: weeks apart is fine; within FRESH_DAYS it is a repeat a follower sees."""
    from datetime import datetime, timezone

    now = datetime(2025, 5, 10, tzinfo=timezone.utc)
    hooks = {"a": "same", "b": "same", "c": "same", "d": "other", "e": "same"}
    posts = [{"slug": "a", "status": "posted", "at": "2025-05-01T19:00"}, {"slug": "b", "status": "scheduled", "at": "2025-05-08T19:00"},
             {"slug": "c", "status": "scheduled", "at": "2025-06-20T19:00"}, {"slug": "d", "status": "scheduled", "at": "2025-05-02T19:00"},
             {"slug": "e", "status": "skipped", "at": "2025-05-02T19:00"}]
    near = predict.near_repeats(hooks, posts, now=now)
    assert near == {"a": 1, "b": 1, "c": 0, "d": 0, "e": 2}  # e is not booked: judged at now, where a and b go out
    s = predict.score({"slug": "x", "nearHook": 0, "sameHook": 40}, 15.0, review={"hook": {"score": 5}, "look": {"score": 6}})
    assert s["parts"]["fresh"]["points"] == 25 and s["score"] == 74  # 17.5 + 16.7 + 25 + 15 of 100; a headline used 40 times, months apart: still fresh
    assert predict.score({"slug": "x", "nearHook": 1}, 15.0, review={})["parts"]["fresh"]["points"] == 12.5
    assert predict.score({"slug": "x", "nearHook": 2}, 15.0, review={})["parts"]["fresh"]["points"] == 0


def test_the_ai_marks_are_read_on_the_scale_they_are_given_in():
    """The reviewer gives most openings 5 or 6: those read as half and two thirds, not as a failing grade."""
    assert [round(predict.ai_share(v), 3) for v in (0, 2, 5, 6, 8, 10)] == [0, 0, 0.5, 0.667, 1, 1]
    typical = predict.score({"slug": "t", "nearHook": 0}, 20.0, review={"hook": {"score": 6}, "look": {"score": 6}})
    weak = predict.score({"slug": "w", "nearHook": 0}, 20.0, review={"hook": {"score": 3}, "look": {"score": 6}})
    assert typical["score"] == 80 and weak["score"] == 62 and typical["parts"]["hook"]["value"] == 6


def test_bookings_are_ordered_by_the_learned_model_when_the_score_does_not_go_with_views(monkeypatch):
    # BL-109 (24 Nov 2026): the score's rank correlation with views was -0.10, so "best score first" was close to random.
    from studio import predict as P

    out = {"a": {"score": 90}, "b": {"score": 10}}
    monkeypatch.setattr(P.learn, "fit", lambda units: object())
    monkeypatch.setattr(P.learn, "comparable", lambda: {"units": []})
    monkeypatch.setattr("studio.projects.look", lambda slug: {"slug": slug, "shots": [{"src": "a.mp4", "sec": 2}]} if slug != "c" else {"slug": slug})
    asked = []
    monkeypatch.setattr(P, "predict", lambda project, network, model=None, **k: asked.append(network) or {"mid": 2.0 if project["slug"] == "b" else 0.5})
    out["c"] = {"score": 50}
    got = P._rank_by([], out, {"spearman": -0.10})
    assert set(asked) == {"youtube"}, "ranked by YouTube's expectation (29 Nov 2026 review)"
    assert out["c"]["rank"] is None, "a reel with no shots on record gets no invented learned value"
    assert got["rankBy"] == "learned" and "-0.10" in got["rankWhy"]
    assert out["b"]["rank"] > out["a"]["rank"], "the reel the model expects more of comes first, whatever its score"


def test_bookings_keep_the_score_while_it_predicts_views_or_nothing_is_measured():
    from studio import predict as P

    for rho in (0.45, None):
        out = {"a": {"score": 90}, "b": {"score": 10}}
        got = P._rank_by([], out, {"spearman": rho})
        assert got["rankBy"] == "score"
        assert out["a"]["rank"] == 90 and out["b"]["rank"] == 10


def test_one_rule_decides_learned_or_score_for_the_planner_and_the_page(monkeypatch):
    # _learned_model is shared by _rank_by (the planner) and report() (the page's wording): "learned" only when the
    # score does not go with views AND a model fits; a failed fit keeps the score, so the page never claims otherwise.
    from studio import predict as P

    fitted = object()
    monkeypatch.setattr(P.learn, "fit", lambda units: fitted)
    assert P._learned_model(-0.10, [1]) is fitted
    assert P._learned_model(0.45, [1]) is None and P._learned_model(None, [1]) is None
    monkeypatch.setattr(P.learn, "fit", lambda units: None)
    assert P._learned_model(-0.10, [1]) is None

    def boom(units):
        raise RuntimeError("no data")

    monkeypatch.setattr(P.learn, "fit", boom)
    assert P._learned_model(-0.10, [1]) is None


def test_skill_says_whether_predictions_order_posts_better_than_chance():
    """14 Dec 2026: 77 of 81 inside their range read as working while the predicted order was rho -0.06."""
    import random

    from studio import predict as P

    rnd = random.Random(4)
    good = [(m, m * rnd.uniform(0.8, 1.25)) for m in [0.2 + 0.1 * i for i in range(30)]]
    assert P.skill(good)["verdict"] == "ranks" and P.skill(good)["low"] > 0
    noise = [(rnd.uniform(0.5, 2), rnd.uniform(0.1, 5)) for _ in range(40)]
    s = P.skill(noise)
    assert s["verdict"] in ("none", "ranks", "reversed") and s["low"] < s["rho"] < s["high"]
    flat = [(1.0 + 0.01 * i, 1.0 + 0.01 * ((i * 7) % 40)) for i in range(40)]
    assert P.skill(flat)["verdict"] == "none"
    assert P.skill(good[:6])["verdict"] == "unknown", "under SKILL_MIN pairs nothing is judged"
    lo, hi = P.rho_range(0.0, 81)
    assert -0.25 < lo < -0.15 and 0.15 < hi < 0.25
    txt = P.honest_summary(77, 81, 30.0, {"verdict": "none", "rho": -0.06, "low": -0.25, "high": 0.13, "n": 81, "need": 10})
    assert "77 of 81" in txt and "wide" in txt and "no better" not in txt and "not yet put posts in a better order than chance" in txt


def test_plan_does_not_claim_to_follow_a_model_without_skill():
    from studio import predict as P

    out = {"a": {"score": 60}, "b": {"score": 40}}
    got = P._rank_by([], out, {"spearman": -0.10, "skill": {"verdict": "none", "rho": 0.02, "n": 40}})
    assert got["rankBy"] == "score" and "tie-break" in got["rankWhy"] and "目安" in got["rankWhyJa"]
    assert out["a"]["rank"] == 60
