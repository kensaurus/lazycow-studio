"""studio.novelty: exposure with time decay, the Gumbel draw, headline patterns, freshness, and the music draw."""
import math
import random
from datetime import datetime, timedelta, timezone

import pytest

from studio import novelty

NOW = datetime(2026, 12, 1, 12, 0, tzinfo=timezone(timedelta(hours=9)))


def reel(slug, clips, hook="山で働く。", music=None, made="2026-11-20T10:00:00", caption=None, look=None):
    p = {"slug": slug, "made_at": made, "shots": [{"src": f"2026/{c}"} for c in clips],
         "beats": [{"kind": "hook", "ja": hook}, {"kind": "line", "ja": f"{slug}の一行。"}],
         "posts": {"ja": caption if caption is not None else hook}, "look": look}
    if music:
        p["music"] = {"id": music}
    return p


def booking(slug, at, status="scheduled", network="youtube"):
    return {"slug": slug, "at": at, "status": status, "network": network}


def test_exposure_halves_every_half_life_and_counts_future_bookings():
    projects = [reel("a", ["x.mp4"]), reel("b", ["x.mp4"]), reel("c", ["x.mp4"])]
    bookings = [booking("a", NOW.isoformat()), booking("b", (NOW + timedelta(days=14)).isoformat()),
                booking("c", (NOW - timedelta(days=28)).isoformat(), "posted")]
    led = novelty.ledger(projects=projects, bookings=bookings, now=NOW)
    assert led.exposure("clip", "x.mp4") == pytest.approx(1 + 0.5 + 0.25)
    assert led.exposure("clip", "x.mp4", without="a") == pytest.approx(0.75)


def test_unbooked_reels_weigh_less_than_booked_ones():
    led = novelty.ledger(projects=[reel("d", ["y.mp4"], made=NOW.isoformat())], bookings=[], now=NOW)
    assert led.exposure("clip", "y.mp4") == pytest.approx(novelty.DRAFT_WEIGHT)


def test_dropped_bookings_do_not_count():
    led = novelty.ledger(projects=[reel("e", ["z.mp4"], made="2026-01-01T00:00:00")],
                         bookings=[booking("e", NOW.isoformat(), "dropped")], now=NOW)
    assert led.exposure("clip", "z.mp4") < 0.01


def test_gumbel_pick_matches_softmax():
    scored = [(0.30, "a"), (0.27, "b"), (0.20, "c")]
    rng, tau, n = random.Random(7), 0.03, 20000
    counts = {"a": 0, "b": 0, "c": 0}
    for _ in range(n):
        counts[scored[novelty.gumbel_pick(scored, rng, tau)][1]] += 1
    z = sum(math.exp(s / tau) for s, _ in scored)
    for s, k in scored:
        assert counts[k] / n == pytest.approx(math.exp(s / tau) / z, abs=0.02)


def test_gumbel_pick_without_temperature_takes_the_best_and_respects_k():
    scored = [(0.1, "a"), (0.9, "b"), (0.5, "c")]
    assert novelty.gumbel_pick(scored, random.Random(1), 0) == 1
    picks = {novelty.gumbel_pick(scored, random.Random(i), 10, k=2) for i in range(200)}
    assert picks == {1, 2}  # never the third-best with k=2


@pytest.mark.parametrize("ja,fam", [
    ("不便だからこそ、この尾根が見える。", "koso"),
    ("お店がないから、ひとつの火を囲む。", "nai-kara"),
    ("夜の草原って、どれくらい暗い？", "question"),
    ("東京の逆を、標高1,444mで。", "contrast"),
    ("3つの持ち物で、山の夜を越す。", "number"),
    ("車で来て、車で寝る。", "statement"),
])
def test_family(ja, fam):
    assert novelty.family(ja) == fam


def test_family_weight_favours_the_rare_pattern():
    projects = [reel(f"k{i}", [f"c{i}.mp4"], hook="寒いからこそ、こたつがうれしい。") for i in range(6)]
    projects.append(reel("q", ["cq.mp4"], hook="夜の草原って、どれくらい暗い？"))
    led = novelty.ledger(projects=projects, bookings=[booking(p["slug"], NOW.isoformat()) for p in projects], now=NOW)
    present = {"koso", "question", "statement"}
    assert led.family_weight("暗いからこそ、上を向く。", present) < 1 < led.family_weight("車で来て、車で寝る。", present)
    assert 0.15 <= led.family_weight("暗いからこそ、上を向く。", present) <= 3


def test_freshness_drops_when_a_reel_repeats_its_neighbours():
    worn = [reel(f"w{i}", ["same.mp4", f"o{i}.mp4"], hook="不便だからこそ、景色がいい。", music="t1", caption="不便だからこそ、景色がいい。")
            for i in range(4)]
    copy = reel("copy", ["same.mp4", "o1.mp4"], hook="不便だからこそ、景色がいい。", music="t1", caption="不便だからこそ、景色がいい。")
    new = reel("new", ["fresh.mp4"], hook="夜の草原って、どれくらい暗い？", music="t2", caption="夜の草原って、どれくらい暗い？")
    projects = [*worn, copy, new]
    led = novelty.ledger(projects=projects, bookings=[booking(p["slug"], NOW.isoformat()) for p in projects], now=NOW)
    stale, fresh = novelty.freshness(copy, led), novelty.freshness(new, led)
    assert stale["score"] < 40 < 85 < fresh["score"]
    assert "same.mp4" in stale["repeatClips"] and stale["family"] == "koso"


def test_booked_near_counts_reels_within_the_window():
    projects = [reel(f"n{i}", ["cap.mp4"]) for i in range(4)]
    bookings = [booking("n0", NOW.isoformat()), booking("n1", (NOW + timedelta(days=5)).isoformat()),
                booking("n2", (NOW - timedelta(days=10)).isoformat(), "posted"), booking("n3", (NOW + timedelta(days=40)).isoformat())]
    led = novelty.ledger(projects=projects, bookings=bookings, now=NOW)
    assert led.booked_near("clip", "cap.mp4", days=15) == 3


def test_music_draw_moves_off_a_worn_track(monkeypatch):
    from studio import sound

    tracks = [{"id": f"t{i}", "kind": "music", "license": "CC0", "query": "calm piano", "duration": 60, "file": f"t{i}.mp3"}
              for i in range(4)]
    projects = [reel(f"m{i}", [f"c{i}.mp4"], music="t0") for i in range(8)]
    led = novelty.ledger(projects=projects, bookings=[booking(p["slug"], NOW.isoformat()) for p in projects], now=NOW)
    monkeypatch.setattr(novelty, "ledger", lambda **kw: led)
    picks = [sound.draw_track({"slug": f"office-{i}", "theme": "office"}, 12, tracks)["id"] for i in range(200)]
    # 8 reels on t0 this week: penalty 0.45 x ln 9 = 0.99 against tau 0.12, odds e^-8 against each other track
    assert picks.count("t0") <= 2
    assert {"t1", "t2", "t3"} <= set(picks) and max(picks.count(t) for t in ("t1", "t2", "t3")) < 100
    # the same reel, the same ledger: the same track
    assert sound.draw_track({"slug": "office-x", "theme": "office"}, 12, tracks) == sound.draw_track({"slug": "office-x", "theme": "office"}, 12, tracks)


def test_a_rerender_keeps_its_track_unless_the_track_is_worn(monkeypatch):
    from studio import sound

    tracks = [{"id": f"t{i}", "kind": "music", "license": "CC0", "query": "calm piano", "duration": 60, "file": f"t{i}.mp3"}
              for i in range(3)]
    monkeypatch.setattr(sound, "library", lambda: tracks)
    monkeypatch.setattr(sound, "lead_in", lambda t: 0.0)
    monkeypatch.setattr(novelty, "rendered_music", lambda slug: "t0")
    real = novelty.ledger
    quiet = real(projects=[], bookings=[], now=NOW)
    monkeypatch.setattr(novelty, "ledger", lambda **kw: quiet)
    assert sound.choose_music({"slug": "office-x", "theme": "office"}, 12)["id"] == "t0"
    worn = real(projects=[reel(f"w{i}", [f"c{i}.mp4"], music="t0") for i in range(4)],
                          bookings=[booking(f"w{i}", NOW.isoformat()) for i in range(4)], now=NOW)
    monkeypatch.setattr(novelty, "ledger", lambda **kw: worn)
    assert sound.choose_music({"slug": "office-x", "theme": "office"}, 12)["id"] != "t0"


@pytest.mark.parametrize("en,fam", [
    ("Why is everyone working from a mountain?", "question"),
    ("3 things nobody tells you about winter camping", "number"),
    ("Before you come: bring your own food", "warning"),
    ("Honestly, it gets dark here.", "confession"),
    ("No shops. Fibre at 1,444 m.", "absence"),
    ("POV: your desk today", "pov"),
    ("Work in the mountains, even in winter.", "statement"),
])
def test_family_reads_english_headlines_too(en, fam):
    # Lazycow is used anywhere: an English headline mix is balanced as well (29 Nov 2026).
    assert novelty.family(en) == fam


def test_opener_is_the_first_words_in_english_and_characters_in_japanese():
    assert novelty.opener("Why is everyone working from a mountain?") == "why is everyone"
    assert novelty.opener("不便だからこそ、景色がいい。") == "不便だからこ"


def test_a_skipped_reel_is_never_seen_so_it_does_not_count():
    projects = [reel("kept", ["k.mp4"], made=NOW.isoformat()), reel("set-aside", ["k.mp4"], made=NOW.isoformat())]
    bookings = [{"slug": "set-aside", "network": "all", "status": "skipped", "at": NOW.isoformat()}]
    led = novelty.ledger(projects=projects, bookings=bookings, now=NOW)
    assert led.exposure("clip", "k.mp4") == pytest.approx(novelty.DRAFT_WEIGHT) and "set-aside" not in led.uses


def test_facts_are_numbers_with_their_unit_whatever_the_words():
    assert novelty.facts_of("1晩5組で、もう満員です。") == {"5組"}
    assert novelty.facts_of("実は、1晩5組まで。") == {"5組"}
    assert novelty.facts_of("標高1,444m、100Mbpsの光回線。") == {"1,444m", "100mbps"}
    assert novelty.facts_of("車で来て、車で寝る。") == set()
    led = novelty.ledger(projects=[reel("a", ["x.mp4"], hook="1晩5組で、もう満員です。")], bookings=[booking("a", NOW.isoformat())], now=NOW)
    assert led.exposure("fact", "5組") == pytest.approx(1.0)


# --- BL-186: sameness gate, DPP, theme plan, MMR ---------------------------------------------------------------------

def test_sameness_is_one_for_the_same_reel_and_zero_for_nothing_shared():
    a = {**reel("s1", ["a.mp4", "b.mp4"], hook="山で働く。", music="t1", look="punch"), "theme": "office", "style": "column"}
    # another kind of reel too (studio.premise: a countdown against the plain loop), so nothing is shared but the shot count
    b = {**reel("s2", ["c.mp4", "d.mp4"], hook="標高1,444mで働く？", music="t2", look="plain"), "theme": "night", "style": "stack",
         "recipe": "countdown"}
    w = 1 - novelty.SAME_PARTS["mood"] - novelty.SAME_PARTS["arc"]  # neither has a mood or story shape: those parts sit out
    count = novelty.SAME_PARTS["count"] / w  # both are two-shot reels: built alike, the one part they share
    assert novelty.sameness(novelty.uses(a), novelty.uses(a)) == pytest.approx(1.0)
    assert novelty.sameness(novelty.uses(a), novelty.uses(b)) == pytest.approx(count, abs=1e-3)
    half = {**b, "shots": [{"src": "2026/a.mp4"}, {"src": "2026/d.mp4"}]}  # opens on a.mp4, one clip of three shared
    # the opening clip and a third of the clips; not rendered, so the clips stand in for the seconds
    first, clip, seg = (novelty.SAME_PARTS[k] for k in ("first", "clip", "seg"))
    assert novelty.sameness(novelty.uses(a), novelty.uses(half)) == pytest.approx((first + clip / 3 + seg / 3) / w + count, abs=1e-3)
    nine = {**b, "shots": [{"src": f"2026/x{k}.mp4"} for k in range(9)]}
    assert novelty.sameness(novelty.uses(a), novelty.uses(nine)) == pytest.approx(0.0, abs=1e-3), "two shots against nine: built differently"


def test_the_same_clips_in_another_mood_and_story_shape_read_as_less_alike():
    """0.39.0: a re-cut of the same clips in a new mood and shape is a different reel to the gate, a little."""
    a = {**reel("s1", ["a.mp4", "b.mp4"], hook="山で働く。", music="t1", look="punch"), "theme": "office", "style": "column",
         "mood": "calm", "arc": "settle"}
    twin, recut, old = {**a, "slug": "s2"}, {**a, "slug": "s3", "mood": "lively", "arc": "build"}, {**a, "slug": "s4"}
    old.pop("mood"); old.pop("arc")
    assert novelty.sameness(novelty.uses(twin), novelty.uses(a)) == pytest.approx(1.0)
    assert novelty.sameness(novelty.uses(recut), novelty.uses(a)) == pytest.approx(1 - novelty.SAME_PARTS["mood"] - novelty.SAME_PARTS["arc"], abs=1e-3)
    assert novelty.sameness(novelty.uses(old), novelty.uses(a)) == pytest.approx(1.0), "a reel from before moods: judged on the rest"


def test_the_gate_flags_a_reel_like_the_ones_booked_around_now():
    old = [{**reel(f"o{i}", ["a.mp4", "b.mp4"], music="t1"), "theme": "office"} for i in range(3)]
    bookings = [booking(f"o{i}", (NOW + timedelta(days=i)).isoformat()) for i in range(3)]
    led = novelty.ledger(projects=old, bookings=bookings, now=NOW)
    twin = {**reel("new", ["a.mp4", "b.mp4"], music="t1"), "theme": "office"}
    # another kind of reel too: a plain reel after three plain ones is three of a kind in a row (studio.premise)
    other = {**reel("new2", ["x.mp4", "y.mp4"], hook="標高1,444mで働く？", music="t9"), "theme": "night", "textMode": "single"}
    same = novelty.same_as_recent(twin, led)
    assert same["too"] and same["max"] > novelty.SAME_MAX and same["against"] == 3
    assert not novelty.same_as_recent(other, led)["too"]
    assert novelty.same_as_recent(other, novelty.ledger(projects=[], bookings=[], now=NOW)) == {
        "max": 0.0, "mean": 0.0, "with": None, "too": False, "against": 0}


def test_dpp_gain_is_lower_for_a_clip_like_one_already_there():
    np = pytest.importorskip("numpy")
    x, y = np.array([1.0, 0.0, 0.0]), np.array([0.0, 1.0, 0.0])
    assert novelty.DppWindow([]).gain(x) == 0.0, "nothing selected: no loss"
    w = novelty.DppWindow([x])
    near = w.gain(np.array([0.99, 0.14, 0.0]))
    far = w.gain(y)
    assert near < far < 0 and near < -2.5
    assert w.gain(None) == pytest.approx(novelty.DPP_UNKNOWN)
    assert novelty.DppWindow([x, x * 1.0]).gain(y) == pytest.approx(far, abs=0.05), "a repeated clip in the window is stable"


def test_theme_plan_never_repeats_and_prefers_themes_not_seen_lately():
    seen = [{**reel(f"w{i}", [f"{i}.mp4"]), "theme": "winter"} for i in range(4)]
    led = novelty.ledger(projects=seen, bookings=[booking(f"w{i}", NOW.isoformat()) for i in range(4)], now=NOW)
    themes = ["winter", "office", "fire", "night"]
    first = {t: 0 for t in themes}
    for s in range(400):
        plan = novelty.plan_themes(themes, 3, random.Random(s), led)
        assert len(plan) == 3 and len({p["theme"] for p in plan}) == 3
        first[plan[0]["theme"]] += 1
    assert first["winter"] < min(first[t] for t in themes if t != "winter") / 3
    assert novelty.plan_themes(["a", "a", "b"], 5, random.Random(1), led)[0]["theme"] in ("a", "b")
    assert len(novelty.plan_themes(["a", "a", "b"], 5, random.Random(1), led)) == 2


def test_pick_diverse_takes_the_different_reel_before_a_twin():
    led = novelty.ledger(projects=[], bookings=[], now=NOW)
    a = {**reel("a", ["a.mp4", "b.mp4"], music="t1"), "theme": "office"}
    twin = {**reel("twin", ["a.mp4", "b.mp4"], music="t1"), "theme": "office"}
    other = {**reel("other", ["x.mp4", "y.mp4"], hook="標高1,444mで働く？", music="t9", look="punch"), "theme": "night", "recipe": "pov"}
    picked = novelty.pick_diverse([a, twin, other], 2, led=led)
    # only their shot count (two each) is alike
    assert [p["slug"] for p in picked][1] == "other" and picked[1]["sameness"] == pytest.approx(novelty.SAME_PARTS["count"] / (1 - novelty.SAME_PARTS["mood"] - novelty.SAME_PARTS["arc"]), abs=1e-3)
    assert len(novelty.pick_diverse([a, twin, other], 9, led=led)) == 3


def test_autopilot_draws_again_while_the_reel_is_too_like_the_booked_ones(monkeypatch, tmp_path):
    import studio.assemble as assemble
    import studio.projects as projects
    from studio import service

    monkeypatch.setattr(projects, "DIR", tmp_path)
    monkeypatch.setattr(assemble, "THEMES", {"autumn": {"title": "t", "style": "column"}})
    seeds = iter(range(100))
    monkeypatch.setattr(assemble, "assemble", lambda theme, slug, **kw: {"slug": slug, "seed": next(seeds), "shots": [{"src": "a.mp4", "sec": 2}], "made_by": "assembler"})
    verdicts = iter([{"max": 0.9, "mean": 0.5, "too": True}, {"max": 0.6, "mean": 0.4, "too": True}, {"max": 0.2, "mean": 0.1, "too": False}])
    monkeypatch.setattr(novelty, "same_as_recent", lambda project, led=None, n=5: {**next(verdicts), "with": "x", "against": 5})
    made = service._autopilot(["autumn"], None, False)[0]
    p = projects.load(made["slug"])
    assert p["seed"] == 2 and p["made"]["sameness"]["tries"] == 3 and p["made"]["sameness"]["max"] == 0.2
    verdicts = iter([{"max": 0.5, "mean": 0.31, "too": True}] + [{"max": 0.9, "mean": 0.9, "too": True}] * 10)
    seeds = iter(range(100, 200))
    p = projects.load(service._autopilot(["autumn"], None, False)[0]["slug"])
    assert p["seed"] == 100 and p["made"]["sameness"]["tries"] == novelty.SAME_TRIES, "all too alike: the least alike is kept"


def test_service_diversity_commands(monkeypatch):
    from studio import service

    monkeypatch.setattr(novelty, "ledger", lambda *a, **k: novelty.Ledger([], [], NOW))
    plan = service.handle({"cmd": "theme_plan", "themes": ["a", "b", "c"], "n": 2, "seed": 3})
    assert len(plan) == 2 and {p["theme"] for p in plan} <= {"a", "b", "c"}


def test_service_plan_inputs_and_diverse(monkeypatch):
    import studio.projects as projects
    from studio import service

    rs = [{**reel("a", ["a.mp4", "b.mp4"], music="t1"), "theme": "office"},
          {**reel("twin", ["a.mp4", "b.mp4"], music="t1"), "theme": "office"},
          {**reel("other", ["x.mp4"], hook="標高1,444mで働く？", music="t9", look="punch"), "theme": "night"}]
    monkeypatch.setattr(projects, "all_projects", lambda: rs)
    monkeypatch.setattr(novelty, "ledger", lambda *a, **k: novelty.Ledger([], [], NOW))
    got = service.handle({"cmd": "plan_inputs", "slugs": ["story-a", "nope"]})
    assert list(got) == ["a"] and got["a"]["clips"] == ["a.mp4", "b.mp4"] and 0 <= got["a"]["fresh"] <= 100
    d = service.handle({"cmd": "diverse", "k": 2, "slugs": ["a", "twin", "other"]})
    assert d["from"] == 3 and d["k"] == 2 and [p["slug"] for p in d["picked"]][1] == "other"


# ---------- 30 Nov 2026: the clip cap counts approved, booked or posted reels of the last 90 days ----------

def test_the_cap_counts_only_reels_people_see_within_90_days():
    projects = [reel(f"c{i}", ["cap.mp4"], made=(NOW - timedelta(days=5)).isoformat()) for i in range(7)]
    bookings = [booking("c0", (NOW - timedelta(days=80)).isoformat(), "posted"),   # posted 80 days ago: counts
                booking("c1", (NOW + timedelta(days=20)).isoformat()),            # booked for later: counts
                booking("c2", (NOW - timedelta(days=100)).isoformat(), "posted"),  # 100 days ago: too old
                booking("c3", NOW.isoformat(), "skipped", "all")]                  # set aside: never seen
    statuses = {"c4": "approved", "c5": "rendered", "c6": "rejected"}             # approved counts; a draft, a rejection do not
    led = novelty.ledger(projects=projects, bookings=bookings, now=NOW, statuses=statuses)
    assert led.cap_count("clip", "cap.mp4") == 3
    assert led.capped("clip", "cap.mp4") and not led.capped("clip", "other.mp4")
    two = novelty.ledger(projects=projects, bookings=bookings[1:], now=NOW, statuses=statuses)
    assert two.cap_count("clip", "cap.mp4") == 2 and not two.capped("clip", "cap.mp4")
    drafts = novelty.ledger(projects=projects, bookings=[], now=NOW, statuses={f"c{i}": "rendered" for i in range(7)})
    assert drafts.cap_count("clip", "cap.mp4") == 0, "seven drafts use nothing up"


def test_rejections_teach_the_picker():
    """wrong-clip: the reel's clips are kept out of its theme for 60 days; repeats: its clips count as capped for 30."""
    projects = [{**reel("office-1", ["w.mp4"]), "theme": "office"}, {**reel("night-1", ["r.mp4"]), "theme": "night"},
                {**reel("office-2", ["old.mp4"]), "theme": "office"}]
    rejections = [{"slug": "story-office-1", "reason": "wrong-clip", "at": (NOW - timedelta(days=10)).isoformat()},
                  {"slug": "story-night-1", "reason": "repeats", "at": (NOW - timedelta(days=3)).isoformat()},
                  {"slug": "story-office-2", "reason": "wrong-clip", "at": (NOW - timedelta(days=61)).isoformat()}]
    led = novelty.ledger(projects=projects, bookings=[], now=NOW, rejections=rejections)
    assert led.wrong_clip("office", "w.mp4") and not led.wrong_clip("night", "w.mp4") and not led.wrong_clip(None, "w.mp4")
    assert not led.wrong_clip("office", "old.mp4"), "after 60 days the clip may come back"
    assert led.capped("clip", "r.mp4") and led.cap_count("clip", "r.mp4") == 0
    later = novelty.ledger(projects=projects, bookings=[], now=NOW + timedelta(days=28), rejections=rejections)
    assert not later.capped("clip", "r.mp4"), "repeats holds a clip for 30 days"


def _slot_rows(n=6):
    def row(name, match):
        return {"id": name, "file": name, "path": f"C:/media/{name}", "kind": "video", "duration": 12.0, "captured": None,
                "match": match, "usedIn": [], "top": [], "season": None, "tod": "day", "aesthetic": None}
    return {f"slot {k}": [row(f"worn{k}.mp4", 0.5), row(f"fresh{k}.mp4", 0.1)] for k in range(n)}


def test_a_capped_clip_is_used_by_hand_but_never_by_the_automatic_loop(monkeypatch):
    import studio.assemble as A

    rows = _slot_rows()
    monkeypatch.setattr(A, "items", lambda slot, filters, limit=80: [dict(r) for r in rows[slot]])
    monkeypatch.setattr(A, "can_use", lambda p, allow_faces=False: True)
    theme = {"slots": list(rows), "beats": [], "cues": []}
    worn = {f"worn{k}.mp4" for k in range(6)}
    monkeypatch.setattr(novelty.Ledger, "capped", lambda self, kind, key, duration=None: key in worn)
    monkeypatch.setattr(novelty, "ledger", lambda *a, **k: novelty.Ledger([], [], NOW))
    chosen, trace, _ = A._pick_shots(theme, [2.0] * 6, False, None, random.Random(1), 0, {}, None, strict_cap=True)
    assert {c["cand"]["file"] for c in chosen} == {f"fresh{k}.mp4" for k in range(6)}, "fresh clips win over capped ones"
    assert not any(s.get("worn") for s in trace)
    rows["slot 2"] = rows["slot 2"][:1]  # slot 2 has only a capped clip
    chosen, trace, _ = A._pick_shots(theme, [2.0] * 6, False, None, random.Random(1), 0, {}, None)
    assert "worn2.mp4" in {c["cand"]["file"] for c in chosen}, "a reel asked for by hand still falls back to it"
    chosen, trace, _ = A._pick_shots(theme, [2.0] * 6, False, None, random.Random(1), 0, {}, None, strict_cap=True)
    assert "worn2.mp4" not in {c["cand"]["file"] for c in chosen} and trace[2]["worn"] is True and trace[2]["picked"] is None


def test_a_wrong_clip_is_left_out_of_its_theme_only(monkeypatch):
    import studio.assemble as A

    rows = _slot_rows(4)
    monkeypatch.setattr(A, "items", lambda slot, filters, limit=80: [dict(r) for r in rows[slot]])
    monkeypatch.setattr(A, "can_use", lambda p, allow_faces=False: True)
    monkeypatch.setattr(novelty.Ledger, "wrong_clip", lambda self, theme, key: theme == "office" and key.startswith("worn"))
    monkeypatch.setattr(novelty, "ledger", lambda *a, **k: novelty.Ledger([], [], NOW))
    theme = {"slots": list(rows), "beats": [], "cues": []}
    office, _, _ = A._pick_shots(theme, [2.0] * 4, False, None, random.Random(1), 0, {}, None, theme_key="office")
    night, _, _ = A._pick_shots(theme, [2.0] * 4, False, None, random.Random(1), 0, {}, None, theme_key="night")
    assert not any(c["cand"]["file"].startswith("worn") for c in office)
    assert all(c["cand"]["file"].startswith("worn") for c in night), "the best match wins for another theme"


def test_the_automatic_loop_skips_a_theme_with_worn_footage_and_says_why(monkeypatch, tmp_path):
    import studio.assemble as assemble
    import studio.projects as projects
    from studio import service

    monkeypatch.setattr(projects, "DIR", tmp_path)
    monkeypatch.setattr(assemble, "THEMES", {"autumn": {"title": "t", "style": "column"}, "night": {"title": "n", "style": "column"}})
    asked = []

    def fake(theme, slug, **kw):
        asked.append(kw.get("strict_cap"))
        if kw.get("strict_cap") and slug.startswith("autumn"):
            raise assemble.WornFootage("not enough fresh footage: every clip for this theme is already in 3 reels")
        return {"slug": slug, "seed": 1, "shots": [{"src": "a.mp4", "sec": 2}], "made_by": "assembler"}

    monkeypatch.setattr(assemble, "assemble", fake)
    monkeypatch.setattr(novelty, "same_as_recent", lambda project, led=None, n=5: {"max": 0.0, "mean": 0.0, "too": False, "with": None, "against": 0})
    made = service._autopilot(["autumn", "night"], None, False, by="auto")
    assert made[0] == {"theme": "autumn", "cut": "short", "skipped": "not enough fresh footage: every clip for this theme is already in 3 reels"}
    assert made[1]["slug"].startswith("night") and asked == [True, True]
    asked.clear()
    by_hand = service._autopilot(["autumn"], None, False)
    assert by_hand[0]["slug"].startswith("autumn") and asked == [False], "a person's batch is never strict"


# --- 7 Dec 2026: a clip is used up by its seconds, not by its name ----------------------------------------------------

def _counted(n, windows, monkeypatch):
    """n booked reels of walk.mp4, reel i showing windows[i] (source seconds) of it."""
    projects = [reel(f"w{i}", ["walk.mp4"]) for i in range(n)]
    shown = {f"w{i}": [("walk.mp4", a, b)] for i, (a, b) in enumerate(windows)}
    monkeypatch.setattr(novelty, "rendered_windows", lambda slug: shown.get(slug, []))
    return novelty.ledger(projects=projects, bookings=[booking(p["slug"], NOW.isoformat()) for p in projects], now=NOW)


def test_a_long_clip_stays_open_while_it_has_unseen_seconds(monkeypatch):
    led = _counted(3, [(0.3, 3.3), (0.3, 3.3), (3.0, 6.0)], monkeypatch)
    assert led.cap_count("clip", "walk.mp4") == 3
    assert led.free_seconds("walk.mp4", 30.0) == pytest.approx(29.4 - 5.7, abs=0.01)
    assert not led.capped("clip", "walk.mp4", 30.0), "24 unseen seconds keep a 30 s clip open"
    assert led.capped("clip", "walk.mp4"), "without its length (a photo) the old cap of three stands"
    short = _counted(3, [(0.3, 2.0), (2.0, 3.5), (3.5, 4.7)], monkeypatch)
    assert short.capped("clip", "walk.mp4", 5.0), "a 5 s clip shown end to end is used up"


def test_a_clip_rests_after_the_ceiling_even_with_unseen_seconds(monkeypatch):
    led = _counted(novelty.CLIP_CEILING, [(i, i + 1.0) for i in range(novelty.CLIP_CEILING)], monkeypatch)
    assert led.free_seconds("walk.mp4", 120.0) > 60
    assert led.capped("clip", "walk.mp4", 120.0)


def test_seconds_shown_count_in_uses_and_in_what_a_render_avoids(monkeypatch):
    led = _counted(2, [(4.5, 7.0), (10.0, 11.0)], monkeypatch)
    assert led.uses["w0"]["seg"] == ["walk.mp4@2", "walk.mp4@3"]
    assert sorted(led.shown("walk.mp4", counted=False, without="w0")) == [(10.0, 11.0)]
    # a long drone file: its take-off (first 10 %) and landing (last 15 %) never count as unseen
    assert novelty.usable_span(100.0) == (10.0, 85.0)


def test_a_render_avoids_the_seconds_other_reels_showed_of_the_same_clip(monkeypatch):
    from pathlib import Path

    from studio import reels

    led = _counted(3, [(4.0, 7.0), (10.0, 12.0), (0.5, 2.0)], monkeypatch)
    built = []
    monkeypatch.setattr(novelty, "ledger", lambda **k: built.append(k) or led)
    memo = {}
    got = reels._shown_elsewhere("w1", Path("C:/footage/2026/walk.mp4"), memo)
    assert sorted(got) == [(0.5, 2.0), (4.0, 7.0)], "its own earlier render (w1) is not avoided"
    reels._shown_elsewhere("w1", Path("C:/footage/2026/other.mp4"), memo)
    assert len(built) == 1, "one ledger for every shot of the render"
    monkeypatch.setattr(novelty, "ledger", lambda **k: (_ for _ in ()).throw(OSError("no catalog")))
    assert reels._shown_elsewhere("w1", Path("C:/footage/walk.mp4")) == [], "no ledger: the window is picked as before"


def test_a_window_past_the_usable_span_counts_nothing():
    assert novelty._union([(12.0, 14.0)], 0.3, 9.7) == 0.0
    assert novelty._union([(12.0, 14.0), (2.0, 4.0)], 0.3, 9.7) == pytest.approx(2.0)


def test_a_new_draft_against_a_rendered_twin_still_reads_as_the_same(monkeypatch):
    a = {**reel("s1", ["a.mp4", "b.mp4"], hook="山で働く。", music="t1", look="punch"), "theme": "office", "style": "column"}
    monkeypatch.setattr(novelty, "rendered_windows", lambda slug: [("a.mp4", 1.0, 3.0)] if slug == "s1" else [])
    draft = {**a, "slug": "s2"}
    assert novelty.sameness(novelty.uses(draft), novelty.uses(a)) == pytest.approx(1.0)


def test_two_reels_of_the_same_kind_share_their_premise_and_three_in_a_row_are_drawn_again():
    """7 Dec 2026 (studio.premise): the kind of reel is the largest single part of the sameness, and a reel of the same
    kind as each of the two reels nearest now is too alike, however different its clips and words."""
    a = {**reel("p1", ["a.mp4"], hook="朝のコーヒー。", music="t1"), "theme": "cafe"}
    b = {**reel("p2", ["b.mp4"], hook="窓ぎわの席？", music="t2"), "theme": "room"}
    c = {**b, "slug": "p3", "recipe": "timeline"}
    w = 1 - novelty.SAME_PARTS["mood"] - novelty.SAME_PARTS["arc"]
    shared = (novelty.SAME_PARTS["premise"] + novelty.SAME_PARTS["count"] + novelty.SAME_PARTS["look"]) / w  # both plain pictures too
    assert novelty.uses(a)["premise"] == ["none/short/music/captions"]
    assert novelty.sameness(novelty.uses(a), novelty.uses(b)) == pytest.approx(shared, abs=1e-3)
    assert novelty.sameness(novelty.uses(a), novelty.uses(c)) == pytest.approx((novelty.SAME_PARTS["count"] + novelty.SAME_PARTS["look"]) / w, abs=1e-3)
    led = novelty.ledger(projects=[a, b], bookings=[booking("p1", NOW.isoformat()), booking("p2", NOW.isoformat())], now=NOW)
    new = {**reel("p9", ["z.mp4"], hook="夜の灯り。", music="t9"), "theme": "night"}
    assert novelty.same_as_recent(new, led)["too"] is True and novelty.same_as_recent(new, led)["run"] is True
    other = {**new, "textMode": "single"}
    assert not novelty.same_as_recent(other, led).get("run")


def test_caption_overlap_skips_only_what_cannot_win():
    # The short cuts (heaviest first, the length bound) must never change the answer.
    import random

    from studio import novelty

    rng = random.Random(4)
    words = ["朝の山", "焚き火", "夜の森", "静かな湖", "coffee", "deck", "星空の下", "薪を割る音"]
    led = novelty.Ledger([], [])
    led.captions = sorted(((f"r{i}", rng.random(), novelty.grams("".join(rng.choices(words, k=rng.randint(0, 9))))) for i in range(120)), key=lambda c: -c[1])
    for i in range(0, 120, 7):
        text = "".join(rng.choices(words, k=rng.randint(0, 9)))
        g = novelty.grams(text)
        full = max((novelty.jaccard(g, o) * min(1.0, w * 2) for s, w, o in led.captions if s != f"r{i}"), default=0.0)
        assert led.caption_overlap(text, without=f"r{i}") == pytest.approx(full)
