"""What a channel's viewers saw again (studio.seen, 24 Dec 2026)."""
from datetime import datetime, timedelta, timezone

import numpy as np

from studio import seen

NOW = datetime(2026, 12, 24, tzinfo=timezone.utc)
E = {1: [1, 0, 0], 2: [0.99, 0.1, 0], 3: [0, 1, 0], 4: [0, 0, 1], 5: [0.6, 0.6, 0.5]}


def row(i, name, top=(), **more):
    return {"id": i, "path": f"/footage/{name}", "file": name, "kind": "photo", "place": "ranch", "faces": 0, "person": 0, "junk": 0,
            "top": list(top), "thumbs": [f"/t/{i}.jpg"], "aesthetic": 5 + i / 10, "event_date": "2026-11-08", **more}


ROWS = [row(1, "a.jpg"), row(2, "a-again.jpg"), row(3, "oven.jpg", ["pizza"]), row(4, "leaves.jpg", ["autumn"]), row(5, "guest.jpg", faces=1)]


def lib():
    return seen.Library(ROWS, {k: np.array(v, dtype="float32") for k, v in E.items()})


def reel(slug, srcs, lines=("新しい朝",), **more):
    return {"slug": slug, "title_ja": slug, "shots": [{"src": s, "sec": 2} for s in srcs],
            "beats": [{"kind": "hook" if i == 0 else "line", "ja": x} for i, x in enumerate(lines)] + [{"kind": "end", "ja": "予約はサイトから"}], **more}


def test_the_same_view_under_another_file_name_is_seen_again_and_other_scenes_are_not():
    a, b = reel("a", ["a.jpg", "oven.jpg"], ["1晩5組だけ"]), reel("b", ["a-again.jpg", "leaves.jpg"], ["満員でも、5組まで", "静かな夜"])
    data = seen.book([a, b], [], lib())
    got = seen.again("b", ["a"], data)
    assert got["footage"] == 0.5 and got["clips"] == ["a-again.jpg"]
    assert got["lines"] == 0.5  # both state 5 groups, in other words
    assert seen.again("b", ["b"], data)["share"] == 0  # not compared with itself; the end card is no line


def test_an_explainers_footage_counts_from_its_scenes_before_it_is_rendered():
    ex = {"slug": "ex-x", "kind": "explainer", "shots": [], "explainer": {"scenes": [{"kind": "cover", "sec": 3.5, "src": "lib:1@0+3"}, {"kind": "number", "sec": 4}]}}
    assert seen.footage(ex, {1: "/footage/a.jpg"}) == [("a.jpg", 3.5)]


def test_a_reel_has_the_season_it_shows_or_is_named_after():
    tags = lib().tags
    assert seen.season({"season": "mixed"}, [("leaves.jpg", 2), ("a.jpg", 2)], tags) == "autumn"
    assert seen.season({"season": "mixed"}, [("leaves.jpg", 1), ("a.jpg", 4)], tags) is None
    assert seen.season({"season": "mixed", "theme": "autumn"}, [("a.jpg", 2)], tags) == "autumn"
    assert seen.season({"season": "winter"}, [], tags) == "winter"


def test_a_small_library_looks_back_fewer_days():
    assert [seen.window(n) for n in (0, 50, 1000)] == [7, 10, 60]


def test_the_report_says_per_channel_what_was_seen_before_and_what_nobody_saw(monkeypatch):
    monkeypatch.setattr(seen, "there", set)
    projects = [reel("a", ["a.jpg"]), reel("b", ["a-again.jpg"], ["静かな夜"])]
    day = lambda n: (NOW + timedelta(days=n)).isoformat()  # noqa: E731
    rows = [{"slug": "a", "network": "youtube", "status": "posted", "at": day(-3)}, {"slug": "b", "network": "youtube", "status": "scheduled", "at": day(2)},
            {"slug": "b", "network": "x", "status": "scheduled", "at": day(2)}, {"slug": "a", "network": "all", "status": "skipped", "at": day(1)}]
    r = seen.report(now=NOW, projects=projects, rows=rows, lib=lib())
    yt = r["networks"]["youtube"]
    assert yt["past"] == {"n": 1, "footage": 0.0, "lines": 0.0} and yt["ahead"]["footage"] == 1.0 and yt["videos"][1]["over"]
    assert r["networks"]["x"]["ahead"]["footage"] == 0.0  # that channel never showed it
    assert "all" not in r["networks"]
    assert (r["scenes"], r["shown"], r["freshCount"]) == (3, 1, 2)  # the guest's photo is no scene a reel may use
    assert r["most"][0]["times"] == 2 and [c["file"] for c in r["fresh"]] == ["leaves.jpg", "oven.jpg"]


def test_a_file_that_is_gone_is_not_there_whatever_its_case(tmp_path):
    (tmp_path / "A.JPG").write_bytes(b"x")
    here, gone, off = str(tmp_path / "a.jpg"), str(tmp_path / "b.jpg"), str(tmp_path / "no-such-folder" / "c.jpg")
    assert seen.there([here, gone, off]) == {here}


def test_grouping_and_likeness_give_the_same_answer_in_blocks():
    import numpy as np

    from studio import seen

    rng = np.random.default_rng(3)
    base = rng.normal(size=(40, 32))
    embs = {f"c{i:04d}": seen._unit(base[i % 40] + rng.normal(scale=0.05, size=32)) for i in range(700)}
    keys = list(embs)
    groups = seen.scenes_of(keys, embs)
    assert len(groups) == 40 and sorted(k for g in groups for k in g) == keys
    near = seen.alike(keys, embs)
    assert all(set(near[g[0]]) == set(g[1:]) for g in groups)  # 700 clips are three blocks
    assert seen.alike(["c0000"], embs, among=keys)["c0000"] == near["c0000"]
    assert seen.scenes_of([], embs) == [] and seen.alike(["none"], embs) == {}
