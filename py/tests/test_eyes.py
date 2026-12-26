"""BL-246: a closer look at each clip on the project's own vision model (opt-in, never paid)."""
import json

import pytest

from studio import eyes, library
from studio.db import connect

OWN = {"url": "http://127.0.0.1:11434/v1/chat/completions", "model": "gemma-vision", "key": ""}


@pytest.fixture
def clips(tmp_path, monkeypatch):
    monkeypatch.setattr(eyes, "SETTINGS", tmp_path / "eyes.json")
    frames = []
    for n in range(3):
        f = tmp_path / f"k{n}.jpg"
        f.write_bytes(b"jpg")
        frames.append(str(f))
    ids = (910001, 910002)
    with connect() as con:
        library._migrate(con)
        con.executescript(eyes.TABLE)
        for i in ids:
            con.execute("DELETE FROM seen WHERE asset_id = ?", (i,))
            con.execute("INSERT OR REPLACE INTO assets (id, path, kind, captured_at) VALUES (?, ?, 'video', ?)", (i, str(tmp_path / f"c{i}.mp4"), f"2099-01-0{i % 10}T10:00:00"))
            con.execute("INSERT OR REPLACE INTO library (asset_id, thumbs, tod) VALUES (?, ?, 'day')", (i, json.dumps(frames)))
    yield ids
    with connect() as con:
        for i in ids:
            for table, col in (("seen", "asset_id"), ("library", "asset_id"), ("assets", "id")):
                con.execute(f"DELETE FROM {table} WHERE {col} = ?", (i,))


def test_it_is_off_by_default_and_cannot_be_turned_on_without_an_own_vision_model(clips, monkeypatch):
    monkeypatch.setattr(eyes, "own_llm", lambda vision=False: None)
    assert eyes.settings() == {"on": False, "perRun": 40}
    with pytest.raises(eyes.EyesError, match="own vision model"):
        eyes.save_settings({"on": True})
    assert eyes.run() == {"looked": 0, "skipped": "off"}


def test_on_it_looks_at_each_clip_once_and_a_dusk_answer_marks_the_clip(clips, monkeypatch):
    monkeypatch.setattr(eyes, "own_llm", lambda vision=False: OWN)
    eyes.save_settings({"on": True, "perRun": 50})
    seen_calls = []

    def fake(frames, asset_id):
        seen_calls.append(asset_id)
        return {"words": "RENTAL TENTS" if asset_id == clips[0] else "", "happens": "Someone lights a fire.", "tod": "dusk"}

    out = eyes.run(look_fn=fake)
    assert set(clips) <= set(seen_calls) and out["looked"] >= 2
    looked = eyes.seen_of()
    assert looked[clips[0]] == {"words": "RENTAL TENTS", "happens": "Someone lights a fire.", "tod": "dusk"}
    with connect() as con:
        assert con.execute("SELECT tod FROM library WHERE asset_id = ?", (clips[0],)).fetchone()[0] == "dusk"
    seen_calls.clear()
    eyes.run(look_fn=fake)
    assert not set(clips) & set(seen_calls), "a clip is looked at once"


def test_a_failed_look_is_skipped_and_tried_again_next_run(clips, monkeypatch):
    monkeypatch.setattr(eyes, "own_llm", lambda vision=False: OWN)
    eyes.save_settings({"on": True})

    def broken(frames, asset_id):
        raise RuntimeError("model busy")

    calls = []

    def broken_count(frames, asset_id):
        calls.append(asset_id)
        return broken(frames, asset_id)

    out = eyes.run(look_fn=broken_count)
    assert out["looked"] == 0 and out["failed"] >= 2
    assert clips[0] not in eyes.seen_of()
    eyes.run(look_fn=broken_count)
    assert calls.count(clips[0]) == 2, "tried once more on the next run"
    eyes.run(look_fn=broken_count)
    assert calls.count(clips[0]) == 2, "then left: a clip the model never answers for does not take every run"
    assert eyes.status()["noAnswer"] >= 2


def test_the_look_never_goes_to_a_paid_service(monkeypatch, tmp_path):
    monkeypatch.setattr(eyes, "own_llm", lambda vision=False: None)
    with pytest.raises(eyes.EyesError, match="never uses a paid service"):
        eyes.look([tmp_path / "a.jpg"], 1)


def test_the_library_search_finds_words_the_picture_search_cannot_read():
    seen = {"words": "Rental tents 4,000 yen", "happens": "A man pitches a tent."}
    assert library._seen_hit("rental", seen) and library._seen_hit("pitches tent", seen)
    assert not library._seen_hit("rental cabin", seen), "every word must appear"
    assert not library._seen_hit("a", seen), "one-letter words do not count"


def test_settings_are_checked():
    with pytest.raises(eyes.EyesError):
        eyes.save_settings({"perRun": 0})
    with pytest.raises(eyes.EyesError):
        eyes.save_settings({"on": "yes"})


def test_after_tagging_off_calls_nothing_and_on_looks_with_one_more_stage(clips, monkeypatch, capsys):
    monkeypatch.setattr(eyes, "own_llm", lambda vision=False: OWN)
    called = []

    def fake(frames, asset_id):
        called.append(asset_id)
        return {"words": "", "happens": "", "tod": "day"}

    assert eyes.after_tagging("4/4", look_fn=fake) is None
    assert called == [] and "STAGE" not in capsys.readouterr().out
    eyes.save_settings({"on": True, "perRun": 50})
    out = eyes.after_tagging("4/4", look_fn=fake)
    assert out["looked"] >= 2 and set(clips) <= set(called)
    assert "STAGE 4/4 a closer look" in capsys.readouterr().out


def _watch_and_photos_fakes(monkeypatch, tmp_path):
    """Both automatic intakes, with the catalog, tagging and Google faked: what is left is when the look runs."""
    from studio import gphotos, sources
    import studio.__main__ as cli

    seen = []
    monkeypatch.setattr(eyes, "after_tagging", lambda stage, look_fn=None: seen.append(stage) or {"looked": 1})
    monkeypatch.setattr(library, "scan", lambda *a, **k: {"tagged": 1})
    diffs = iter([{"new": 1, "sources": [{"new": 1, "exists": True, "path": str(tmp_path)}]}, {"new": 0, "sources": []}])
    monkeypatch.setattr(sources, "diff", lambda: next(diffs))
    monkeypatch.setattr(cli, "ingest", lambda *a, **k: {})
    import studio.ingest as ing
    monkeypatch.setattr(ing, "ingest", lambda *a, **k: {})
    page = {"mediaItems": [{"id": "abc123", "type": "VIDEO", "createTime": "2026-11-30T10:00:00Z",
                            "mediaFile": {"baseUrl": "https://x.invalid/b", "filename": "c.mp4", "mimeType": "video/mp4"}}]}
    monkeypatch.setattr(gphotos, "_api", lambda method, path, body=None: page if method == "GET" else {})
    monkeypatch.setattr(gphotos, "_access", lambda: "t")
    monkeypatch.setattr(gphotos, "_fetch", lambda url, dest, timeout=900: dest.write_bytes(b"v") and 200)
    monkeypatch.setattr(gphotos, "INDEX", tmp_path / "index.json")
    monkeypatch.setattr(gphotos, "IMPORTS", tmp_path / "imports")
    return cli, gphotos, seen


@pytest.mark.parametrize("on", [False, True])
def test_the_folder_watch_and_google_photos_picks_get_the_look_after_tagging(clips, monkeypatch, tmp_path, capsys, on):
    monkeypatch.setattr(eyes, "own_llm", lambda vision=False: OWN)
    if on:
        eyes.save_settings({"on": True})
    cli, gphotos, seen = _watch_and_photos_fakes(monkeypatch, tmp_path)
    monkeypatch.setattr("sys.argv", ["studio", "sources", "watch"])
    cli.main()
    printed = capsys.readouterr().out
    assert ("STAGE 3/4 looking at the new" in printed) is on and ("STAGE 3/3 looking at the new" in printed) is not on
    got = gphotos.import_session("s1")
    printed = capsys.readouterr().out
    assert got["downloaded"] == 1 and ("STAGE 2/3 looking at the new" in printed) is on
    # after_tagging is the one place that decides; it is called after each tagging either way and is a no-op when off
    assert seen == (["4/4", "3/3"] if on else ["4/3", "3/2"])


@pytest.mark.parametrize("on,ingest,want", [(False, True, ["1/2", "2/2"]), (True, True, ["1/3", "2/3", "3/3"]), (True, False, ["1/1"]), (False, False, [])])
def test_the_manual_footage_scan_counts_its_stages_with_the_look(clips, monkeypatch, capsys, on, ingest, want):
    import re
    import studio.__main__ as cli
    import studio.config as config

    monkeypatch.setattr(eyes, "own_llm", lambda vision=False: OWN)
    if on:
        eyes.save_settings({"on": True})
    monkeypatch.setattr(cli, "ingest", lambda *a, **k: {})
    monkeypatch.setattr(config, "extra_sources", lambda: [])
    monkeypatch.setattr(library, "scan", lambda *a, **k: {"tagged": 0})
    monkeypatch.setattr(eyes, "run", lambda limit=None, look_fn=None: {"looked": 0})
    monkeypatch.setattr("sys.argv", ["studio", "library", *(["--ingest"] if ingest else []), "--scan", "--look"])
    cli.main()
    assert re.findall(r"^STAGE (\d+/\d+)", capsys.readouterr().out, re.M) == want
