"""BL-247: the footage map (clips laid out by what they show, coloured by use, with what to film next)."""
import numpy as np

from studio import footmap


def _lib(n_per=8, used=lambda g, i: [], seasons=("summer",)):
    """Three kinds of picture (three directions in embedding space), n_per clips each, a little noise."""
    rng = np.random.default_rng(1)
    base = np.eye(16, dtype="float32")[:3]
    out, cid = [], 0
    for g, tag in enumerate(("field", "tent", "cow")):
        for i in range(n_per):
            e = base[g] + rng.normal(0, 0.05, 16).astype("float32")
            out.append(({"id": cid, "file": f"c{cid}.mp4", "kind": "video", "tags": [tag], "thumbs": [f"t{cid}.jpg"],
                         "usedIn": used(g, i), "season": seasons[cid % len(seasons)], "vetoed": False}, e))
            cid += 1
    return out


def test_clips_that_show_the_same_thing_sit_together_and_are_named_by_their_tag():
    m = footmap.footage_map(items=_lib(), k=3)
    assert m["count"] == 24 and len(m["groups"]) == 3
    assert sorted(g["label"] for g in m["groups"]) == ["cow", "field", "tent"]
    for g in m["groups"]:
        assert len({p["tag"] for p in m["points"] if p["group"] == g["id"]}) == 1, "one kind of picture per group"
    assert all(0 <= p["x"] <= 1 and 0 <= p["y"] <= 1 for p in m["points"])


def test_use_is_unused_used_or_over_used_at_the_projects_threshold():
    assert [footmap.use_of(n, 3) for n in (0, 1, 2, 3, 9)] == ["unused", "used", "used", "over", "over"]
    m = footmap.footage_map(items=_lib(used=lambda g, i: ["r"] * (4 if g == 0 else 0)), k=3, over=5)
    assert {p["use"] for p in m["points"]} == {"used", "unused"}, "4 uses is not over-used when the line is 5"


def test_film_next_names_the_group_that_is_used_up_and_the_missing_season():
    worn = _lib(used=lambda g, i: ["a", "b", "c"] if g == 0 and i > 0 else [], seasons=("summer", "autumn", "spring"))
    m = footmap.footage_map(items=worn, k=3)
    assert m["filmNext"][0]["kind"] == "worn" and m["filmNext"][0]["says"].startswith("field: 1 of 8 clips not used yet (7 used in 3+ reels)")
    assert any(f["kind"] == "season" and f["season"] == "winter" and f["says"].startswith("Winter: 0 of 24 clips") for f in m["filmNext"])


def test_a_name_two_groups_share_is_told_apart():
    lib = _lib()
    for it, _ in lib:
        it["tags"] = ["field"]  # every clip the same tag: three groups called "field"
    names = [g["label"] for g in footmap.footage_map(items=lib, k=3)["groups"]]
    assert len(set(names)) == 3 and names[0] == "field"


def test_vetoed_clips_are_left_out_and_an_empty_library_says_so():
    lib = _lib()
    lib[0][0]["vetoed"] = True
    assert footmap.footage_map(items=lib, k=3)["count"] == 23
    assert footmap.footage_map(items=[])["sentence"].startswith("No clips")


def test_the_same_clips_give_the_same_picture():
    e = np.stack([e for _, e in _lib()])
    assert np.allclose(footmap.layout(e), footmap.layout(e))
    assert footmap.layout(e[:3]).shape == (3, 2), "a tiny library is laid out too"
