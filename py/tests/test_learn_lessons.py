"""The 29 Nov 2026 lessons review: what the learner keeps, forgets and leaves out."""
import math
import random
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

    posts = [{"id": i, "slug": f"r{i}", "network": "facebook" if i < 6 else "youtube", "at": "2026-11-20T19:00"} for i in range(12)]
    values = {0: 100, 1: 0, 2: 0, 3: 1, 4: 0, 5: 0, 6: 10, 7: 20, 8: 15, 9: 5000, 10: 12, 11: 18}
    rows = [{"post_id": i, "age_h": 100, "fetched_at": "x", "source": "api", "views": v} for i, v in values.items()]
    monkeypatch.setattr(learn, "_value", lambda r, m: r.get("views") if m == "views" else None)
    monkeypatch.setattr("studio.projects.look", lambda slug: {"slug": slug})
    data = learn.comparable(posts=posts, rows=rows)
    assert data["networks"]["facebook"]["thin"] and not data["networks"]["facebook"]["silent"]  # it showed one post: thin, not silent
    assert all(u["network"] == "youtube" for u in data["units"])
    assert max(u["y"] for u in data["units"]) == math.log(4)  # the 5000-view post counts as 4x, not 300x


# ---------- BL-190 (1 Jan 2027): posts counted on the network that steers; explore turns try a headline or a length too ----------

def _posts(**nets):
    """{network: [(look, hook, length), ...]}: one measured post each, every one at its network's median."""
    units = []
    for net, rows in nets.items():
        for look, hook, length in rows:
            feats = dict.fromkeys(learn.FEATURES, "x") | {"look": look, "hook": hook, "length": length, "style": "column"}
            units.append({"post_id": len(units), "slug": f"s{len(units)}", "network": net, "metric": "views", "value": 100, "y": 0.0, "features": feats})
    return {"units": units, "byPost": {}, "tooNew": 0, "networks": {n: {"metric": "views", "median": 100.0, "posts": len(r)} for n, r in nets.items()}}


SAME = ("plain", "koso", "16-22 s")


def test_posts_elsewhere_do_not_make_the_steered_network_ready():
    data = _posts(youtube=[SAME] * 4, tiktok=[SAME] * 40)
    d = learn.steer_draw("column", random.Random(1), network="youtube", data=data)
    assert d["mode"] == "random" and "4 of 15 posts measured on YouTube" in d["why"] and "YouTubeで計測済みの投稿は4件" in d["whyJa"]
    assert learn.explore_turn(random.Random(1), ["koso", "question"], network="youtube", data=data) == {}
    s = learn.suggest(network="youtube", data=data, n=2, seed=1)
    assert not s["ready"] and s["measured"] == 4 and "4 of 15 measured posts on YouTube" in s["note"]
    assert learn.suggest(data=data, n=2, seed=1)["measured"] == 44, "all networks asked for: all of them counted"
    assert learn.summary(data=data)["steer"] == {"network": "youtube", "name": "YouTube", "measured": 4, "needed": 15}


def test_a_project_without_youtube_steers_by_its_busiest_network():
    data = _posts(tiktok=[SAME] * 20, x=[SAME] * 6)
    assert learn.steered_net(data, "youtube") == "tiktok" and learn.steering(data)["measured"] == 20
    data["networks"]["youtube"] = {"metric": "views", "median": 0, "posts": 9, "silent": True}
    assert learn.steered_net(data, "youtube") == "tiktok", "a network that shows its posts to nobody teaches nothing"
    assert learn.steered_net(_posts(), "youtube") is None and learn.steering(_posts())["measured"] == 0


def test_explore_turns_try_a_look_a_headline_or_a_length_and_take_the_least_measured(monkeypatch):
    from collections import Counter

    monkeypatch.setattr(learn, "explore_share", lambda: 1.0)
    data = _posts(youtube=[SAME] * 20 + [("plain", "question", "12-16 s")] * 3)
    turns = [learn.explore_turn(random.Random(s), ["koso", "question", "contrast"], learn.TRY_SECONDS, "youtube", data) for s in range(300)]
    kinds = Counter(t["feature"] for t in turns)
    assert set(kinds) == {"look", "hook", "length"} and min(kinds.values()) > 70
    assert {t["level"] for t in turns if t["feature"] == "hook"} == {"contrast"} and {t["level"] for t in turns if t["feature"] == "length"} == {"22-35 s"}
    only = {learn.explore_turn(random.Random(s), ["koso"], (), "youtube", data)["feature"] for s in range(50)}
    assert only == {"look"}, "one pattern in the bank is nothing to compare"
    monkeypatch.setattr(learn, "explore_share", lambda: 0.0)
    assert learn.explore_turn(random.Random(1), ["koso", "question"], learn.TRY_SECONDS, "youtube", data) == {}


def _made(hook="静かな夜は、いりますか？", secs=(2.0,) * 7, **more):
    return {"slug": "view-1", "theme": "view", "shots": [{"src": f"{i}.mp4", "sec": s} for i, s in enumerate(secs)],
            "beats": [{"kind": "hook", "ja": hook, "startSec": 0, "endSec": 2}], **more}


def test_a_reel_says_what_it_tries_only_when_it_got_it():
    hook, length = {"feature": "hook", "level": "question", "posts": 2}, {"feature": "length", "level": "12-16 s", "posts": 0}
    d = learn.tried(_made(), hook)
    assert d["picks"] == {"hook": "question"} and d["why"] == "Trying something new: a headline that asks a question has 2 measured posts so far."
    assert d["whyJa"] == "新しく試す：問いかける見出しは計測2件だけ。"
    assert learn.tried(_made("山の朝。"), hook) is None, "no such headline suited the shots"
    assert learn.tried(_made(), length)["why"] == "Trying something new: a length of 12-16 seconds is not tried yet."
    assert learn.tried(_made(secs=(3.0,) * 7), length) is None and learn.tried(_made(variant="site-walk"), length) is None
    assert learn.tried(_made(), {"feature": "look"}) is None and learn.tried(_made(), {}) is None and learn.tried(_made(), None) is None


def test_every_headline_pattern_has_words_for_people():
    from studio import novelty

    assert set(learn.HOOK_WORDS) == {n for n, _ in novelty.FAMILIES + novelty.EN_FAMILIES} | {"statement"}


def test_a_headline_or_length_turn_keeps_the_drawn_look_and_a_missed_one_tries_a_look(monkeypatch):
    from studio.service import vary_look

    data = _posts(youtube=[SAME] * 30)
    monkeypatch.setattr(learn, "comparable", lambda *a, **k: data)
    turn = {"feature": "hook", "level": "question", "posts": 0}
    plain = vary_look(_made(), "column", random.Random(4))
    got = vary_look(_made(), "column", random.Random(4), learned=True, turn=turn)
    assert got["look"] == plain["look"] and got["odds"]["look"] == plain["odds"]["look"] and got["made"]["steer"]["picks"] == {"hook": "question"}
    missed = vary_look(_made("山の朝。"), "column", random.Random(4), learned=True, turn=turn)["made"]["steer"]
    assert missed["mode"] == "explore" and set(missed["picks"]) == {"look"}
    modes = {vary_look(_made(), "column", random.Random(s), learned=True, turn={})["made"]["steer"]["mode"] for s in range(30)}
    assert modes == {"random"}, "settled before: this reel follows what worked, and nothing is clearly better"


def test_a_reel_aims_for_the_length_it_tries():
    from studio import arcs, assemble

    for bucket, aim in learn.TRY_SECONDS.items():
        for mood in arcs.MOODS:
            for n in (7, 9):
                chosen = [{"sec": round(t * 2) / 2, "cand": {"kind": "video", "duration": 12}} for t in arcs.targets(n, mood, "build", aim)]
                assemble._into_length(chosen, bucket)
                assert learn.length_bucket(sum(c["sec"] for c in chosen)) == bucket and sum(c["sec"] for c in chosen) <= 25, (bucket, mood, n)
    short = [{"sec": 2.0, "cand": {"kind": "photo"}} for _ in range(5)]
    assemble._into_length(short, "22-35 s")
    assert sum(c["sec"] for c in short) == 10, "photos hold 2 s: the reel stays as long as its clips allow"
    assert arcs.targets(9, "calm", "even") == arcs.targets(9, "calm", "even", None)
