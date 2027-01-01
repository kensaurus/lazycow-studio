"""7 Dec 2026: a reel's mood, story shape and shot treatments (studio.arcs), and the cuts that follow them."""
import random

import pytest

from studio import arcs, sound


def test_every_arc_opens_on_a_short_hook_and_ends_on_a_held_shot():
    for mood in arcs.MOODS:
        for arc in arcs.ARCS:
            t = arcs.targets(9, mood, arc)
            assert len(t) == 9 and all(arcs.SHOT_RANGE[0] <= x <= arcs.SHOT_RANGE[1] for x in t)
            assert t[0] <= 2.0, (mood, arc, t)
            assert t[-1] >= max(t[1:-1]) - 0.75, "the last shot is held for the loop"
            assert sum(t) <= arcs.MAX_TOTAL + 0.01


def test_the_arcs_and_moods_differ_in_the_way_they_say():
    build, settle = arcs.targets(9, "steady", "build"), arcs.targets(9, "steady", "settle")
    assert build[1] > build[-2] and settle[1] < settle[-2], "build gets quicker, settle slows down"
    pulse = arcs.targets(9, "steady", "pulse")
    assert pulse[1] < pulse[2] > pulse[3], "short and long in turn"
    assert sum(arcs.targets(9, "calm", "even")) > sum(arcs.targets(9, "steady", "even")) > sum(arcs.targets(9, "lively", "even"))


def test_the_draw_keeps_a_given_choice_and_avoids_what_was_seen_lately():
    kept = arcs.draw(random.Random(1), mood="calm", arc="pulse")
    assert (kept["mood"], kept["arc"]) == ("calm", "pulse") and "chosen" in kept["why"]
    with pytest.raises(ValueError):
        arcs.draw(random.Random(1), mood="angry")

    class Led:
        def penalty(self, kind, key):
            return 5.0 if key in ("lively", "build") else 0.0

    seen = [arcs.draw(random.Random(s), Led()) for s in range(60)]
    assert not any(d["mood"] == "lively" or d["arc"] == "build" for d in seen)
    assert {d["mood"] for d in seen} == {"calm", "steady"} and len({d["arc"] for d in seen}) == 3


def test_a_learned_choice_gets_its_bonus_and_says_so():
    picks = [arcs.draw(random.Random(s), None, {"mood": "lively"}) for s in range(200)]
    share = sum(d["mood"] == "lively" for d in picks) / len(picks)
    assert share > 0.6
    assert any("learned" in d["why"] for d in picks)


def test_tempo_fits_its_mood_with_half_and_double_time():
    assert arcs.tempo_fits(80, "calm") and not arcs.tempo_fits(150, "calm")
    assert arcs.tempo_fits(70, "lively"), "70 bpm reads as 140 under quick cuts"
    assert not arcs.tempo_fits(None, "steady") and not arcs.tempo_fits(100, None)


def _beats(bpm=120.0, n=60):
    return [round(i * 60 / bpm, 3) for i in range(n)]


def test_cuts_aim_for_the_targets_and_stay_on_the_beat():
    beats = _beats()
    want = arcs.targets(9, "steady", "build")
    got = sound.fit_cuts(beats, 9, rng=random.Random(3), targets=want)
    assert got and len(got) == 9 and 8 <= sum(got) <= 25
    cuts = [sum(got[: i + 1]) for i in range(9)]
    assert all(min(abs(c - b) for b in beats) <= 0.125 for c in cuts), "every cut on a beat"
    assert got[0] <= 1.5 and got[1] >= got[-2], "a short hook, then shorter shots towards the end"
    calm = sound.fit_cuts(beats, 9, rng=random.Random(3), targets=arcs.targets(9, "calm", "even"))
    lively = sound.fit_cuts(beats, 9, rng=random.Random(3), targets=arcs.targets(9, "lively", "even"))
    assert sum(calm) > sum(lively)


def test_loud_bars_get_shorter_shots_and_held_shots_end_on_a_bar():
    beats = _beats()
    flat = [0.5] * len(beats)
    loud = [1.0] * len(beats)
    t = [2.5] * 9
    assert sum(sound.fit_cuts(beats, 9, targets=t, energy=loud)) < sum(sound.fit_cuts(beats, 9, targets=t, energy=flat))
    bars = beats[1::4]  # the bar starts on the second beat
    got = sound.fit_cuts(beats, 9, targets=arcs.targets(9, "steady", "even"), downbeats=bars)
    end = sum(got)
    assert min(abs(end - b) for b in bars) <= 0.125, "the last, held shot ends on a bar's first beat"


def test_without_targets_the_cuts_are_as_before():
    beats = _beats()
    assert sound.fit_cuts(beats, 9, rng=random.Random(5)) == sound.fit_cuts(beats, 9, rng=random.Random(5), targets=None)


def _c(tags=(), fps=30, dur=12.0, kind="video", is360=False):
    return {"cand": {"kind": kind, "top": list(tags), "fps": fps, "duration": dur, "is360": is360}, "sec": 2.0}


def test_treatments_only_go_where_they_read_as_true():
    assert arcs.can_treat("reverse", _c(["aerial", "mountains"])["cand"], 2.0)
    assert not arcs.can_treat("reverse", _c(["aerial", "car"])["cand"], 2.0), "a car driving backwards"
    assert not arcs.can_treat("reverse", _c(["grill", "food"])["cand"], 2.0)
    assert not arcs.can_treat("reverse", _c(["snow"])["cand"], 2.0), "snow falling upwards"
    assert arcs.can_treat("slow", _c(fps=60)["cand"], 2.0) and not arcs.can_treat("slow", _c(fps=30)["cand"], 2.0)
    assert arcs.can_treat("fast", _c(["sky"], dur=6.0)["cand"], 2.0) and not arcs.can_treat("fast", _c(["sky"], dur=4.0)["cand"], 2.0)
    assert not arcs.can_treat("punch", _c(kind="photo")["cand"], 2.0)
    assert not arcs.can_treat("reverse", _c(["aerial"], is360=True)["cand"], 2.0)


def test_at_most_the_moods_number_of_treatments_never_on_the_hook_or_the_last_shot():
    chosen = [_c(["aerial"], fps=60, dur=20.0) for _ in range(9)]
    for seed in range(30):
        for mood, most in arcs.TREATS_FOR_MOOD.items():
            plan = arcs.plan_treatments(chosen, mood, random.Random(seed))
            assert 1 <= len(plan) <= most
            assert all(0 < i < 8 for i, _ in plan) and len({i for i, _ in plan}) == len(plan)
            assert len({k for _, k in plan}) == len(plan), "two different treatments"
            assert all(k in arcs.TREAT_FOR_MOOD[mood] for _, k in plan)
    plain = [_c(["car"], fps=30, dur=3.0) for _ in range(9)]
    assert all(k == "punch" for _, k in arcs.plan_treatments(plain, "lively", random.Random(0)))
    assert arcs.plan_treatments(plain, "calm", random.Random(0)) == [], "nothing safe for a calm reel: none"


def test_apply_sets_what_the_renderer_reads():
    assert arcs.apply({}, "reverse") == {"treat": "reverse", "reverse": True}
    assert arcs.apply({}, "slow")["speed"] == 0.5 and arcs.apply({}, "fast")["speed"] == 2.0
    assert arcs.apply({}, "punch")["push"] == arcs.PUNCH_PUSH


# --- a whole reel through assemble (a tiny library, no music: the arc's own lengths) ------------------------------------

@pytest.fixture
def own_themes(tmp_path, monkeypatch):
    from studio import assemble

    monkeypatch.setattr(assemble, "THEME_FILE", tmp_path / "themes.json")
    assemble._THEMES_SEEN[0] = object()
    yield assemble
    monkeypatch.undo()
    assemble._THEMES_SEEN[0] = object()
    assemble.load_themes()


def _row(i, tags=("aerial", "mountains")):
    return {"id": 20_000 + i, "file": f"v{i}.mp4", "path": f"C:/footage/v{i}.mp4", "kind": "video", "duration": 20.0, "fps": 60,
            "place": "ranch (no home place)", "usedIn": [], "match": 0.3 - i * 0.01, "aesthetic": None, "captured": "2026-11-20",
            "season": None, "top": list(tags), "faces": 0, "person": 0, "junk": 0, "vetoed": False, "device": "dji", "tod": None}


def test_a_made_reel_keeps_its_mood_arc_and_treatments(own_themes, monkeypatch):
    assemble = own_themes
    assemble.save_theme("hills", {"hook": {"ja": "Above the hills.", "en": ""}, "lines": [{"ja": "Morning light.", "en": ""}],
                                  "shots": ["hills from above", "clouds over a ridge", "a forest from the air", "a field at dawn",
                                            "a valley from a drone", "the sky at sunset"], "style": "lower"})
    rows = [_row(i) for i in range(12)]
    monkeypatch.setattr(assemble, "items", lambda query, filters=None, limit=400: [r for r in rows if not (filters or {}).get("kind") or r["kind"] == filters["kind"]][:limit])
    monkeypatch.setattr(assemble, "save", lambda p: None)
    p = assemble.assemble(assemble.THEMES["hills"], "hills-1207", seed=4, words="theme", with_layers=False, mood="lively", arc="build")
    assert (p["mood"], p["arc"]) == ("lively", "build") and "lively" in p["arcWhy"]
    secs = [s["sec"] for s in p["shots"]]
    assert secs[0] <= 1.5, "a short hook shot"
    treated = [s for s in p["shots"] if s.get("treat")]
    assert 1 <= len(treated) <= 2 and p["shots"][0].get("treat") is None and p["shots"][-1].get("treat") is None
    plain = assemble.assemble(assemble.THEMES["hills"], "hills-1207b", seed=4, words="theme", with_layers=False, treatments=False)
    assert plain["mood"] in arcs.MOODS and plain["arc"] in arcs.ARCS
    assert not any(s.get("treat") for s in plain["shots"])


def test_a_make_request_names_a_known_mood_and_arc_or_is_refused():
    from studio.service import _shape_of

    assert _shape_of({"mood": "calm", "arc": "pulse", "treatments": False}) == {"mood": "calm", "arc": "pulse", "treatments": False}
    assert _shape_of({"mood": "any", "arc": None}) == {}, "left out or any: drawn"
    with pytest.raises(ValueError, match="unknown mood"):
        _shape_of({"mood": "angry"})


# --- 7 Dec 2026 review fixes ------------------------------------------------------------------------------------------

def test_target_cuts_keep_the_beat_on_a_quiet_track_at_any_tempo():
    for bpm in (70, 100, 140):
        beats = [round(i * 60 / bpm, 3) for i in range(90)]
        for mood in arcs.MOODS:
            for arc in arcs.ARCS:
                for seed in range(15):
                    got = sound.fit_cuts(beats, 9, rng=random.Random(seed), targets=arcs.targets(9, mood, arc), energy=[0.0] * len(beats))
                    assert got and 8 <= sum(got) <= 25, (bpm, mood, arc, seed)


def test_a_late_split_look_takes_the_treatments_off():
    p = {"look": "split", "shots": [{"src": "a"}, arcs.apply({"src": "b"}, "fast"), arcs.apply({"src": "c"}, "reverse"), {"src": "d", "speed": 0.5}]}
    arcs.strip(p)
    assert p["shots"][1] == {"src": "b"} and p["shots"][2] == {"src": "c"}
    assert p["shots"][3]["speed"] == 0.5, "a speed a person set by hand stays"


def test_review_gets_how_a_reel_was_cut_from_the_overview():
    from studio.service import _made_view

    reel = {"mood": "calm", "arc": "settle", "shots": [{"src": "a"}, {"src": "b", "treat": "slow", "moment": [4.0, 9.0]}]}
    cut = {"mood": "calm", "arc": "settle", "treat": ["slow"], "shots": 2, "moments": 1}
    assert _made_view({"by": "person", "steer": {"why": "x"}}, reel)["cut"] == cut
    assert _made_view(None, reel) == {"cut": cut}
    assert _made_view(None, {}) is None and "cut" not in _made_view({"by": "auto"}, {})


def test_the_shot_count_follows_the_mood():
    """7 Dec 2026: 87 of 135 reels had exactly nine shots. Calm drops some, lively films a slot twice."""
    import random
    from studio import arcs

    for mood, (lo, hi) in (("calm", (6, 8)), ("steady", (8, 10)), ("lively", (10, 12))):
        for seed in range(30):
            plan = arcs.shot_plan(9, mood, random.Random(seed))
            assert lo <= len(plan) <= hi, (mood, plan)
            assert plan[0] == 0 and plan[-1] == 8, "the first and last slot stay where they are"
            assert all(plan.count(n) <= 2 for n in plan), "a slot is filmed at most twice"
            assert plan == sorted(plan), "slots keep their order (a twice-filmed one right after itself)"
    assert arcs.shot_plan(5, "lively", random.Random(1)) == [0, 1, 2, 3, 4], "a short theme keeps its own"


def test_a_speed_ramp_needs_smooth_footage_and_sets_its_mean_speed():
    from studio import arcs

    fast60 = {"kind": "video", "fps": 59.94, "duration": 10.0, "top": ["field"]}
    assert arcs.can_treat("ramp", fast60, 3.0)
    assert not arcs.can_treat("ramp", {**fast60, "fps": 30}, 3.0), "30 fps would stutter at half speed"
    shot = arcs.apply({"sec": 3.0}, "ramp")
    assert shot["ramp"] == arcs.RAMP_TO and shot["speed"] == pytest.approx(0.7213, abs=1e-3)
    assert "ramp" not in arcs.strip({"shots": [shot]})["shots"][0]


def test_tracked_bar_starts_replace_the_loudest_of_four_and_snap_to_the_beats(monkeypatch, tmp_path):
    """7 Dec 2026: Beat This! (when its checkpoint loads) gives the bar's first beats; they snap onto librosa's beats.
    Without it, the loudest of four as before."""
    from studio import sound

    beats = [0.5 * k for k in range(16)]
    monkeypatch.setattr(sound, "_beat_this", lambda: (lambda path: ([], [0.03, 2.04, 3.98, 6.5, 9.0])))
    assert sound.tracked_downbeats("x.mp3", beats) == [0.0, 2.0, 4.0, 6.5]
    monkeypatch.setattr(sound, "_beat_this", lambda: None)
    assert sound.tracked_downbeats("x.mp3", beats) is None


def test_a_reel_that_tries_a_length_lands_in_it_and_a_headline_it_tries_reaches_the_words(own_themes, monkeypatch):
    """BL-190: an explore turn's length shapes the cuts; its headline pattern is handed to the word draw."""
    from studio import learn, wording

    assemble = own_themes
    assemble.save_theme("hills", {"hook": {"ja": "Above the hills.", "en": ""}, "lines": [{"ja": "Morning light.", "en": ""}],
                                  "shots": ["hills from above", "clouds over a ridge", "a forest from the air", "a field at dawn",
                                            "a valley from a drone", "the sky at sunset"], "style": "lower"})
    rows = [_row(i) for i in range(12)]
    monkeypatch.setattr(assemble, "items", lambda query, filters=None, limit=400: [r for r in rows if not (filters or {}).get("kind") or r["kind"] == filters["kind"]][:limit])
    monkeypatch.setattr(assemble, "save", lambda p: None)
    for seed, level in enumerate(learn.TRY_SECONDS):
        p = assemble.assemble(assemble.THEMES["hills"], "hills-0101", seed=seed, words="theme", with_layers=False, mood="steady", arc="even",
                              turn={"feature": "length", "level": level, "posts": 0})
        assert learn.tried(p, {"feature": "length", "level": level, "posts": 0}), (level, sum(s["sec"] for s in p["shots"]))
    asked = []
    draw = wording.draw
    monkeypatch.setattr(wording, "draw", lambda *a, **k: asked.append(k.get("pattern")) or draw(*a, **k))
    assemble.assemble(assemble.THEMES["hills"], "hills-0101", seed=1, with_layers=False, turn={"feature": "hook", "level": "question", "posts": 0})
    assert "question" in asked
