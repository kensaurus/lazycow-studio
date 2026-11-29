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
