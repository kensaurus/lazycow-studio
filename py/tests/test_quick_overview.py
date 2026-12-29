"""
FILE: py/tests/test_quick_overview.py
PURPOSE: What the reel list keeps between two page loads (studio.service, studio.projects.kept_projects) is dropped the
         moment its file changes, and a run of `publish --due` says when the next one is worth it (studio.posting.next_look).
"""
from __future__ import annotations

import json
import os
from datetime import datetime, timedelta, timezone

import pytest

from studio import posting, projects, service, versions


def _put(folder, slug, **more):
    p = folder / f"{slug}.json"
    p.write_text(json.dumps({"slug": slug, "shots": [], **more}), encoding="utf-8")
    return p


def test_a_project_is_read_again_only_when_its_file_changes(tmp_path, monkeypatch, capsys):
    monkeypatch.setattr(projects, "DIR", tmp_path)
    monkeypatch.setattr(projects, "_KEPT", {})
    _put(tmp_path, "b"), _put(tmp_path, "a")
    first = projects.kept_projects()
    assert [p["slug"] for p in first] == ["a", "b"] and first == projects.all_projects()
    again = projects.kept_projects()
    assert all(x is y for x, y in zip(first, again)), "the same records"
    _put(tmp_path, "b", title_ja="new words")
    now = projects.kept_projects()
    assert now[0] is first[0] and now[1]["title_ja"] == "new words"
    os.utime(tmp_path / "a.json", (1, 1))
    assert [p["slug"] for p in projects.kept_projects(newest=1)] == ["b"] and len(projects._KEPT) == 2
    (tmp_path / "a.json").write_text('{"slug": "a', encoding="utf-8")  # half written
    assert [p["slug"] for p in projects.kept_projects()] == ["b"] and "a.json left out" in capsys.readouterr().err
    _put(tmp_path, "a")
    (tmp_path / "b.json").unlink()
    assert [p["slug"] for p in projects.kept_projects()] == ["a"] and len(projects._KEPT) == 1


def test_work_is_kept_until_what_it_is_made_from_changes(monkeypatch):
    monkeypatch.setattr(service, "_SAME", {})
    done = []
    ask = lambda *of: service._same("t", "one", of, lambda: done.append(1) or len(done))  # noqa: E731
    reel, rows = {"slug": "one"}, {}
    assert ask(reel, rows, frozenset("a")) == 1 and ask(reel, rows, frozenset("a")) == 1
    assert ask(reel, rows, frozenset("ab")) == 2, "another reel was approved"
    assert ask(dict(reel), rows, frozenset("ab")) == 3, "the file was read again"
    monkeypatch.setattr("time.monotonic", lambda: 10**9)
    assert ask(reel, rows, frozenset("ab")) == 4, "and never longer than its time"


def test_a_folder_is_read_in_one_listing_and_a_missing_one_is_empty(tmp_path):
    (tmp_path / "hook.jpg").write_bytes(b"123")
    (tmp_path / "x").mkdir()
    files = service._files(tmp_path)
    assert set(files) == {"hook.jpg"} and files["hook.jpg"].st_size == 3
    assert service._files(tmp_path / "none") == {}


def test_a_count_of_network_folders_stays_longer_for_a_reel_that_is_still(tmp_path, monkeypatch):
    monkeypatch.setattr(service, "_SUBDIRS", {})
    clock = [1000.0]
    monkeypatch.setattr("time.monotonic", lambda: clock[0])
    still, fresh = 0.0, datetime.now().timestamp()
    (tmp_path / "x").mkdir()
    assert service._subdirs(tmp_path, still) == 1
    (tmp_path / "youtube").mkdir()
    clock[0] += service.SUBDIRS_TTL + 1
    assert service._subdirs(tmp_path, still) == 1
    assert service._subdirs(tmp_path, fresh) == 2, "rendered just now: packaged just now"
    (tmp_path / "facebook").mkdir()
    clock[0] += service.SUBDIRS_TTL_STILL + 1
    assert service._subdirs(tmp_path, still) == 3


def test_which_reels_have_versions(tmp_path, monkeypatch):
    monkeypatch.setattr(versions, "VERS", tmp_path / "none")
    assert versions.with_versions() == set()
    (tmp_path / "none" / "fire").mkdir(parents=True)
    assert versions.with_versions() == {"fire"}


NOW = datetime(2026, 12, 28, 10, 0, tzinfo=timezone.utc)


@pytest.mark.parametrize("rows, want", [
    ([], None),
    ([("posted", -60, None), ("failed", -5, None), ("scheduled", 5, None)], None),
    ([("queued", 90, None), ("queued", 30, None)], 30),
    ([("queued", -3, None), ("queued", 30, None)], 5),   # its time has come and it is still here: it waits for approval
    ([("queued", -3, 7)], 7),                             # a second try, 7 minutes from now
])
def test_when_the_next_look_at_what_is_due_is_worth_it(monkeypatch, rows, want):
    def row(status, minutes, retry):
        note = f"retry 1/2 after {(NOW + timedelta(minutes=retry)).isoformat(timespec='minutes')}: could not reach it" if retry else ""
        return {"status": status, "at": (NOW + timedelta(minutes=minutes)).isoformat(), "note": note}

    monkeypatch.setattr(posting, "posts", lambda: [row(*r) for r in rows])
    got = posting.next_look(NOW)
    assert (got and round((datetime.fromisoformat(got) - NOW).total_seconds() / 60)) == want


def test_publish_due_answers_with_its_results_and_the_next_look(monkeypatch, capsys):
    from studio import __main__ as cli
    from studio import publish

    monkeypatch.setattr(publish, "run_due", lambda: [{"id": 1, "status": "held"}])
    monkeypatch.setattr(posting, "next_look", lambda now=None: "2026-12-28T10:05:00+00:00")
    monkeypatch.setattr("sys.argv", ["studio", "publish", "--due"])
    cli.main()
    line = next(x for x in capsys.readouterr().out.splitlines() if x.startswith("RESULT "))
    assert json.loads(line[7:]) == {"results": [{"id": 1, "status": "held"}], "next": "2026-12-28T10:05:00+00:00"}


def test_one_project_is_looked_at_without_reading_it_twice(tmp_path, monkeypatch):
    monkeypatch.setattr(projects, "DIR", tmp_path)
    monkeypatch.setattr(projects, "_KEPT", {})
    _put(tmp_path, "a")
    first = projects.look("a")
    assert first == projects.load("a") and projects.look("a") is first and projects.kept_projects()[0] is first
    _put(tmp_path, "a", title_ja="new words")
    assert projects.look("a")["title_ja"] == "new words" and projects.look("none") is None


def test_the_model_is_worked_out_again_only_when_a_number_or_a_choice_changes(monkeypatch):
    from studio import learn

    monkeypatch.setattr(learn, "_FIT", None)
    unit = lambda y, look: {"network": "youtube", "y": y, "at": None, "features": {"look": look}}  # noqa: E731
    units = [unit(0.1, "film"), unit(0.4, "punch")]
    first = learn.fit(units)
    assert learn.fit([unit(0.1, "film"), unit(0.4, "punch")]) is first
    assert learn.fit([unit(0.1, "film"), unit(0.5, "punch")]) is not first, "a number changed"
    again = learn.fit([unit(0.1, "film"), unit(0.5, "film")])
    assert again is not first and learn.fit([]) is None
    monkeypatch.setattr("time.monotonic", lambda: 10**9)
    assert learn.fit([unit(0.1, "film"), unit(0.5, "film")]) is not again, "and never longer than its time"


def test_nothing_new_to_predict_works_out_no_model(monkeypatch):
    from studio import learn, predict

    monkeypatch.setattr(predict, "_bookings", lambda: [])
    monkeypatch.setattr(learn, "fit", lambda units: pytest.fail("no booking needs it"))
    assert predict.freeze() == {"made": 0, "late": 0}
