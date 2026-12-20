"""Each project tags its footage with fitting words: the ranch's own list, or a general one (studio.library)."""
import sqlite3

import numpy as np

import studio.library as lib


class _Rows(sqlite3.Connection):
    """As studio.db.connect: rows by name."""
    def __init__(self, *a, **k):
        super().__init__(*a, **k)
        self.row_factory = sqlite3.Row


def test_other_projects_get_general_words():
    for ranch_only in ("pizza", "dog", "deck", "tent", "grill", "working", "parking", "shop", "desk", "sign"):
        assert ranch_only not in lib.ANY_VOCAB, ranch_only
    for word in ("animal", "bird", "water", "city", "people", "night", "sunset", "drink", "product", "hands"):
        assert word in lib.ANY_VOCAB, word
    assert all(len(v) == 3 and v[1] for v in lib.ANY_VOCAB.values()), "every word has a prompt, a Japanese label and a group"


def test_the_list_in_use_follows_the_project():
    assert lib.VOCAB is (lib.RANCH_VOCAB if lib.RANCH else lib.ANY_VOCAB)


def test_a_general_project_is_not_judged_by_landscapes():
    """20 Dec 2026: Make reels refused 62% of 88 cafe photos: a cup was "the ground" and hands were "a person"."""
    assert not [p for p in lib.ANY_JUNK + lib.ANY_PERSON if "hand" in p], "hands at work are neither filler nor a person"
    assert [p for p in lib.ANY_SCENES if "coffee" in p] and set(lib.SCENE_PROMPTS) < set(lib.ANY_SCENES)
    assert any("behind" in p for p in lib.ANY_PERSON), "somebody seen from behind still counts as a person"
    if lib.RANCH:
        assert (lib.JUNK, lib.WHO, lib.SHIFT) == (lib.JUNK_PROMPTS, lib.PERSON_PROMPTS, 0.0), "that library's scores stay as they were"
    else:
        assert (lib.JUNK, lib.WHO) == (lib.ANY_JUNK, lib.ANY_PERSON)


def test_the_share_is_a_chance_and_the_shift_raises_it(monkeypatch):
    vecs, emb = np.eye(4, dtype="float32"), np.full(4, 0.5, dtype="float32")
    monkeypatch.setattr(lib, "SHIFT", 0.0)
    assert abs(lib._share(vecs, 1, emb) - 0.25) < 1e-6
    monkeypatch.setattr(lib, "SHIFT", 0.7)
    assert 0.39 < lib._share(vecs, 1, emb) < 0.41


def test_a_library_scored_the_old_way_is_scored_again_once(tmp_path, monkeypatch):
    """The clips a project already has get the new scores from their saved keyframes; no footage is read."""
    import json

    frame = tmp_path / "f.jpg"
    frame.write_bytes(b"x")
    db = tmp_path / "c.sqlite"
    connect = lambda: sqlite3.connect(db, factory=_Rows)  # noqa: E731
    monkeypatch.setattr(lib, "connect", connect)
    monkeypatch.setattr(lib, "VOCAB_FILE", tmp_path / "vocab.json")
    monkeypatch.setattr(lib, "RANCH", False)
    monkeypatch.setattr(lib, "_model", lambda: (None, None, None, np.eye(len(lib.VOCAB), 4, dtype="float32")))
    looked = []
    monkeypatch.setattr(lib, "_clip", lambda frames: looked.append(frames) or (None, None, 0.05, 0.1))
    with connect() as con:
        lib._migrate(con)
        for i, thumbs in ((1, [str(frame)]), (2, [str(tmp_path / "gone.jpg")])):
            con.execute("INSERT INTO library (asset_id, emb, expo, thumbs, person, junk) VALUES (?, ?, 0.5, ?, 0.9, 0.8)",
                        (i, np.ones(4, dtype="float32").tobytes(), json.dumps(thumbs)))
    assert lib.retag()["retagged"] == 2
    with connect() as con:
        assert [tuple(r) for r in con.execute("SELECT person, junk FROM library ORDER BY asset_id")] == [(0.05, 0.1), (0.9, 0.8)]
    assert looked == [[str(frame)]], "a clip whose keyframes are gone keeps its scores"
    assert lib.retag()["retagged"] == 0, "once"


def test_clips_left_without_tags_are_found_again_but_not_missing_files(tmp_path, monkeypatch):
    """The studio closed while it tagged: the next look finds nothing new, and the clips must still get their tags."""
    db = tmp_path / "c.sqlite"
    monkeypatch.setattr(lib, "connect", lambda: sqlite3.connect(db, factory=_Rows))
    here = tmp_path / "a.mp4"
    here.write_bytes(b"x")
    with lib.connect() as con:
        con.execute("CREATE TABLE assets (id INTEGER PRIMARY KEY, path TEXT, kind TEXT, duration REAL, captured_at TEXT)")
        con.executemany("INSERT INTO assets (id, path, kind) VALUES (?, ?, 'video')", [(1, str(here)), (2, str(tmp_path / "gone.mp4"))])
    assert lib.waiting() == 1
    with lib.connect() as con:
        con.execute("INSERT INTO library (asset_id) VALUES (1)")
    assert lib.waiting() == 0


def test_an_empty_project_loads_no_model(tmp_path, monkeypatch):
    monkeypatch.setattr(lib, "connect", lambda: sqlite3.connect(tmp_path / "c.sqlite", factory=_Rows))
    monkeypatch.setattr(lib, "VOCAB_FILE", tmp_path / "vocab.json")
    monkeypatch.setattr(lib, "RANCH", False)
    monkeypatch.setattr(lib, "_model", lambda: (_ for _ in ()).throw(AssertionError("the model was loaded")))
    assert lib.retag()["retagged"] == 0


def test_an_original_replaces_its_google_photos_copy():
    rows = [{"path": "C:/p/imports/google-photos/20261111/MVI_0125.MP4", "kind": "video"},
            {"path": "D:/footage/trip/MVI_0125.MP4", "kind": "video"},
            {"path": "C:/p/imports/google-photos/20261111/IMG_20260913_064411.jpg", "kind": "photo"}]
    kept = [r["path"] for r in lib.prefer_originals(rows)]
    assert kept == [rows[1]["path"], rows[2]["path"]], "the camera file wins; a phone photo with no original stays"
