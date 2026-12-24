"""The moment index (studio.moments): each video split into the stretches that show one thing, searched by text."""
import json
import time

import numpy as np
import pytest

from studio import library, moments
from studio.db import connect


def unit(*v):
    x = np.array(v, np.float32)
    return x / np.linalg.norm(x)


def test_a_video_is_cut_where_the_picture_changes_and_never_into_slivers():
    # 0-5 s a forest, 6-11 s a village, then a long even stretch: cut at the change, and the even part every MAX_S
    forest, village, lake = unit(1, 0, 0), unit(0, 1, 0), unit(0, 0, 1)
    embs = np.stack([forest] * 6 + [village] * 6 + [lake] * 20)
    times = [float(k) for k in range(len(embs))]
    segs = moments.segment(embs, times, 32.0)
    assert segs[0] == (0.0, 6.0) and segs[1] == (6.0, 12.0)
    assert all(b - a <= moments.MAX_S + 1e-6 for a, b in segs)
    assert segs[-1][1] == 32.0 and all(b - a >= moments.MIN_S for a, b in segs)
    # one odd frame inside a moment (a bird across the lens) does not cut a 1 s sliver
    blip = np.stack([forest] * 3 + [village] + [forest] * 4)
    assert moments.segment(blip, [float(k) for k in range(8)], 8.0) == [(0.0, 3.0), (3.0, 8.0)] or \
        all(b - a >= moments.MIN_S for a, b in moments.segment(blip, [float(k) for k in range(8)], 8.0))


@pytest.fixture
def indexed(monkeypatch):
    """Two videos in the index: a.mp4 (a forest, then a lake) and b.mp4 (a village); texts are fixed vectors."""
    texts = {"lake": unit(0, 0, 1), "forest": unit(1, 0, 0), "village": unit(0, 1, 0)}
    monkeypatch.setattr(moments, "_text", lambda name, q: texts[q])
    rows = {101: ("C:/footage/a.mp4", [unit(1, 0, 0)] * 4 + [unit(0, 0.2, 1)] * 4, [[0, 4, 1.0], [4, 8, 2.0]]),
            102: ("C:/footage/b.mp4", [unit(0, 1, 0.1)] * 5, [[0, 5, 0.5]])}
    with connect() as con:
        moments._migrate(con)
        con.execute("DELETE FROM moments")
        for aid, (path, embs, segs) in rows.items():
            e = np.stack(embs)
            con.execute("INSERT INTO moments VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
                        (aid, path, 0.0, "test/model", np.arange(len(e), dtype=np.float32).tobytes(), e.astype(np.float16).tobytes(),
                         json.dumps(segs), time.strftime("%Y-%m-%dT%H:%M:%S") + str(time.time())))
    moments._cache.clear()
    yield
    with connect() as con:
        con.execute("DELETE FROM moments")
    moments._cache.clear()


def test_search_finds_the_moment_inside_a_clip(indexed):
    found = moments.search("lake")
    assert found[101][0]["start"] == 4.0 and found[101][0]["end"] == 8.0, "the lake is the second half of a.mp4"
    assert found[101][0]["sim"] > found[101][1]["sim"]
    mu, sd = found["_stats"]
    assert sd > 0
    st = moments.status()
    assert st["indexed"] == 2 and st["moments"] == 3 and st["model"] == "test/model"


def test_search_reads_all_stretches_at_once_and_says_what_one_by_one_would(monkeypatch):
    """Many videos of uneven length, with stretches that hold no frame: the same answer as a plain loop."""
    rng = np.random.default_rng(7)
    embs, times, rows, at = [], [], {}, 0
    for aid in range(1, 30):
        n = int(rng.integers(1, 40))
        cuts = sorted({0.0, float(n), *(round(float(x), 1) for x in rng.uniform(0, n, 5))})
        rows[aid] = (at, at + n, [(a, b, 0.5) for a, b in zip(cuts, cuts[1:])] + [(n + 5.0, n + 6.0)])
        embs.append(rng.normal(size=(n, 4)).astype("float32")), times.append(np.arange(n, dtype="float32"))
        at += n
    idx = {"model": "t/m", "embs": np.concatenate(embs), "times": np.concatenate(times), "rows": {**rows, 99: (at, at, [])}}
    idx["segs"] = moments._spans(idx["times"], idx["rows"])
    q = np.array([0.5, 0.5, 0.5, 0.5], dtype="float32")
    monkeypatch.setattr(moments, "_index", lambda: idx)
    monkeypatch.setattr(moments, "_text", lambda name, query: q)
    found, every = moments.search("x"), []
    for aid, (a, b, segs) in rows.items():
        t, s, want = idx["times"][a:b], idx["embs"][a:b] @ q, []
        for g in segs:
            inside = s[(t >= g[0]) & (t < g[1])]
            if inside.size:
                want.append((float(inside.mean()), g[0]))
        every += [w[0] for w in want]
        best = sorted(want, key=lambda w: -w[0])[:moments.TOP]
        assert [m["start"] for m in found[aid]] == [w[1] for w in best]
        assert [m["sim"] for m in found[aid]] == pytest.approx([w[0] for w in best], abs=1.1e-4)
    assert found[99] == [] and found["_stats"] == pytest.approx((np.mean(every), np.std(every)), abs=1e-5)


def test_another_programs_changes_to_the_index_are_seen_after_two_seconds(indexed, monkeypatch):
    now = [1000.0]
    monkeypatch.setattr(moments.time, "monotonic", lambda: now[0])
    moments._cache.clear()
    assert set(moments._index()["rows"]) == {101, 102}
    with connect() as con:  # read again by a job in a process of its own
        con.execute("DELETE FROM moments WHERE asset_id = 102")
    now[0] += 1.9
    assert set(moments._index()["rows"]) == {101, 102}, "one footage check asks 44 times: the catalog is read once"
    now[0] += 0.2
    assert set(moments._index()["rows"]) == {101}


def test_fit_for_gives_one_video_a_fit_per_second_on_clips_scale(indexed):
    times, sims = moments.fit_for(101, "lake")
    assert len(times) == len(sims) == 8
    assert np.mean(sims[4:]) > np.mean(sims[:4])
    assert abs(np.mean(sims) - moments.FIT_BASE) < 1e-3, "centred on the scale best_window's FIT_SLACK was tuned on"
    assert moments.fit_for(999, "lake") is None and moments.asset_id_of("C:/footage/a.mp4") == 101


def test_a_clip_whose_moment_fits_better_than_its_thumbnails_is_lifted(indexed):
    out = [{"id": 101, "kind": "video", "match": 0.20}, {"id": 102, "kind": "video", "match": 0.24},
           {"id": 103, "kind": "photo", "match": 0.22}]
    library._lift_by_moments(out, "lake")
    a = out[0]
    assert a["clipMatch"] == 0.20 and a["match"] > 0.20, "the lake half lifts a.mp4"
    assert a["match"] - 0.20 <= library.MOMENT_LIFT_MAX + 1e-9
    assert a["moments"][0]["start"] == 4.0 and "z" in a["moments"][0]
    assert "moments" not in out[2], "a photo has no moments"


def test_nothing_indexed_changes_nothing():
    moments._cache.clear()
    out = [{"id": 1, "kind": "video", "match": 0.2}, {"id": 2, "kind": "video", "match": 0.3}]
    library._lift_by_moments(out, "lake")
    assert out == [{"id": 1, "kind": "video", "match": 0.2}, {"id": 2, "kind": "video", "match": 0.3}]
    assert moments.search("lake") == {}


def test_a_portrait_phone_video_is_read_upright_and_whole(tmp_path):
    """7 Dec 2026: a phone stores portrait video as landscape with a rotation flag; the stored size cut every frame
    wrong and read a third of the video."""
    import subprocess

    from studio.config import ffmpeg_bin

    src = tmp_path / "phone.mp4"
    subprocess.run([str(ffmpeg_bin()), "-y", "-display_rotation:v:0", "-90", "-f", "lavfi", "-i",
                    "testsrc2=size=320x180:rate=30:duration=6", "-c:v", "libx264", "-pix_fmt", "yuv420p", str(src)],
                   check=True, capture_output=True)
    assert moments.shown_size(src) == (180, 320)
    frames, times = moments.sample(src, 6.0)
    assert frames.shape[1:] == (moments.SIDE, 126, 3), frames.shape
    assert len(times) >= 5


def test_a_video_the_gpu_cannot_read_is_read_by_the_processor(monkeypatch, tmp_path):
    from types import SimpleNamespace

    asked = []

    def run(cmd, **kw):
        asked.append("-hwaccel" in cmd)
        return SimpleNamespace(returncode=3221225477, stdout=b"") if asked[-1] else SimpleNamespace(returncode=0, stdout=bytes(224 * 126 * 3 * 2))

    monkeypatch.setattr(moments, "shown_size", lambda src: (180, 320))
    monkeypatch.setattr(moments, "_keyframe_gap", lambda src: 99)
    monkeypatch.setattr(moments.subprocess, "run", run)
    frames, times = moments.sample(tmp_path / "a.mp4", 2.0)
    assert asked == [True, False] and len(frames) == len(times) == 2


def test_a_read_that_stopped_short_ends_its_last_moment_at_the_last_frame():
    lake = unit(0, 0, 1)
    segs = moments.segment(np.stack([lake] * 4), [0.0, 1.0, 2.0, 3.0], 60.0)
    assert segs[-1][1] == 4.0
