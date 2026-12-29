"""A Google Photos import in a project with a home place waits for one answer, "were these taken here?" (BL-199): on 29 Nov
2026 photos of other places, imported with an album, had reached 21 reels."""
import json
from datetime import date

import pytest

from studio import brand, config, gphotos, library
from studio.db import connect

HOME = {"lat": 36.4, "lon": 138.5, "radiusKm": 2, "awayEvents": [], "names": []}
DAY = date.today().strftime("%Y%m%d")


@pytest.fixture
def place(tmp_path, monkeypatch):
    config.ensure_dirs()  # the catalogue stays in the tests' data folder; only the imports move to tmp_path
    monkeypatch.setattr(config, "DATA", tmp_path)
    monkeypatch.setattr(gphotos, "IMPORTS", tmp_path / "imports" / "google-photos")
    monkeypatch.setattr(gphotos, "SAID", tmp_path / "imports" / "google-photos-place.json")
    monkeypatch.setattr(brand, "home_place", lambda: HOME)
    return tmp_path


def _add(path, thumbs="[]"):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes(b"x")
    with connect() as con:
        library._migrate(con)
        con.execute("INSERT INTO assets (path, kind, size, mtime) VALUES (?, 'photo', 1, 0)", (str(path),))
        con.execute("INSERT INTO library (asset_id, thumbs, emb, top) VALUES ((SELECT id FROM assets WHERE path = ?), ?, ?, '[]')",
                    (str(path), thumbs, b"\0" * 4 * 512))


@pytest.fixture
def clean():
    yield
    with connect() as con:
        con.execute("DELETE FROM library WHERE asset_id IN (SELECT id FROM assets WHERE path LIKE '%google-photos%')")
        con.execute("DELETE FROM assets WHERE path LIKE '%google-photos%'")


def test_a_new_import_is_not_used_until_a_person_says_it_was_taken_here(place, clean):
    folder = gphotos._folder_today()
    photo = folder / "a.jpg"
    _add(photo, '["t.jpg"]')
    assert not config.trusted_folder(photo)
    assert [(a["folder"], [i["file"] for i in a["items"]], a["items"][0]["thumb"]) for a in gphotos.places()] == [(DAY, ["a.jpg"], "t.jpg")]
    row = lambda: next(i for i, _ in library._base_items() if i["path"] == str(photo))["place"]  # noqa: E731
    assert not row().startswith("ranch")
    assert gphotos.say_place(DAY, "here")["ask"] == [] and config.trusted_folder(photo) and row() == "ranch (trusted folder)"
    gphotos.say_place(DAY, "away")
    assert not config.trusted_folder(photo) and not row().startswith("ranch") and gphotos.places() == []


def test_an_import_never_joins_a_folder_that_was_answered_or_is_older_than_the_question(place):
    old = gphotos.IMPORTS / DAY
    old.mkdir(parents=True)
    assert gphotos._folder_today().name == f"{DAY}-2"  # from before the question: stays trusted, gets no new files
    assert config.trusted_folder(old / "a.jpg")
    (gphotos.IMPORTS / f"{DAY}-2").mkdir()
    assert gphotos._folder_today().name == f"{DAY}-2"  # still waiting: a stopped import goes on in it
    gphotos.say_place(f"{DAY}-2", "here")
    assert gphotos._folder_today().name == f"{DAY}-3"


def test_a_second_import_while_the_first_waits_gets_its_own_question(place, clean):
    first = gphotos._folder_today("pick-a")
    _add(first / "a.jpg")
    second = gphotos._folder_today("pick-b")
    assert second != first and gphotos._folder_today("pick-a") == first, "the same pick, started again, goes on in its folder"
    _add(second / "b.jpg")
    gphotos.say_place(first.name, "here")
    assert config.trusted_folder(first / "a.jpg") and not config.trusted_folder(second / "b.jpg")
    assert [a["folder"] for a in gphotos.places()] == [second.name]


def test_a_position_in_one_photo_does_not_let_the_unanswered_rest_through(place, clean):
    folder = gphotos._folder_today("pick-a")
    _add(folder / "a.jpg")
    _add(folder / "b.jpg")
    with connect() as con:
        con.execute("UPDATE assets SET near_ranch = 1 WHERE path = ?", (str(folder / "a.jpg"),))
    where = lambda: {i["file"]: i["place"] for i, _ in library._base_items() if i["file"] in ("a.jpg", "b.jpg")}  # noqa: E731
    from studio import reels

    assert not any(p.startswith("ranch") for p in where().values()) and reels.off_site(folder / "b.jpg")
    gphotos.say_place(folder.name, "here")
    assert all(p.startswith("ranch") for p in where().values())


def test_a_project_without_a_home_place_is_never_asked(place, monkeypatch):
    monkeypatch.setattr(brand, "home_place", lambda: None)
    assert gphotos._folder_today().name == DAY and not gphotos.SAID.exists() and gphotos.places() == []


def test_a_wrong_answer_folder_changes_nothing_and_a_broken_file_trusts_nothing(place):
    with pytest.raises(ValueError):
        gphotos.say_place("20200101", "here")
    gphotos._folder_today()
    with pytest.raises(ValueError):
        gphotos.say_place(DAY, "maybe")
    assert json.loads(gphotos.SAID.read_text(encoding="utf-8"))[DAY]["answer"] == "ask"
    gphotos.SAID.write_text("{", encoding="utf-8")
    folder = gphotos.IMPORTS / DAY
    folder.mkdir(parents=True, exist_ok=True)
    assert config.held_imports() == [folder] and not config.trusted_folder(folder / "a.jpg"), "an answers file that cannot be read trusts nothing"


def test_a_sign_in_google_ended_is_not_shown_as_connected(monkeypatch):
    """29 Dec 2026: "Add from Google Photos" looked ready and failed with "invalid_grant"."""
    kept = {"refresh_token": "r", "access_token": "a", "expires": 0, "account": "me@example.com"}
    monkeypatch.setattr(gphotos, "_load", lambda: dict(kept))
    monkeypatch.setattr(gphotos, "_save", lambda tok: (kept.clear(), kept.update(tok)))
    monkeypatch.setattr(gphotos, "client", lambda: ("id", "secret"))
    monkeypatch.setattr(gphotos, "_call", lambda *a, **k: (503, {}, b"{}"))
    with pytest.raises(RuntimeError):
        gphotos.session()
    assert gphotos.status()["connected"], "Google being away for a moment does not end the sign-in"
    monkeypatch.setattr(gphotos, "_call", lambda *a, **k: (400, {}, b'{"error": "invalid_grant", "error_description": "Token has been expired or revoked."}'))
    with pytest.raises(RuntimeError, match="Sign in again"):
        gphotos.session()
    st = gphotos.status()
    assert st["ended"] and not st["connected"]


def test_a_photo_that_is_already_here_from_another_folder_is_set_aside(place, clean):
    old, away = place / "camera" / "IMG_1.jpg", gphotos.IMPORTS / "20260101" / "IMG_3.jpg"
    new = gphotos._folder_today()
    same, other, only = new / "IMG_1.JPG", new / "IMG_2.jpg", new / "IMG_3.jpg"
    files = {old: "2026-07-19T13:25:24+00:00", same: "2026-07-19T13:25:24", other: "2026-07-19T13:25:24", only: "2026-07-19T13:25:24",
             away: "2026-07-19T13:25:24"}
    for p in files:
        _add(p)
    gphotos._say("20260101", "away")  # its first copy may not be used, so this one stays
    try:
        with connect() as con:
            for p, at in files.items():
                con.execute("UPDATE assets SET captured_at = ? WHERE path = ?", (at, str(p)))
        assert library.set_aside_copies([same, other, only]) == 1
        assert library.set_aside_copies([same, other, only]) == 0
        with connect() as con:
            assert [tuple(r) for r in con.execute("SELECT path, note FROM vetoes WHERE note LIKE 'copy of%'")] == [(str(same), f"copy of {old}")]
            con.execute("UPDATE assets SET captured_at = '2026-07-19T14:00:00' WHERE path = ?", (str(old),))
            con.execute("DELETE FROM vetoes")
        assert library.set_aside_copies([same]) == 0  # the same name from another time is another picture
        with connect() as con:
            con.execute("UPDATE assets SET captured_at = ? WHERE path = ?", (files[old], str(old)))
        old.unlink()
        assert library.set_aside_copies([same]) == 0, "a deleted picture that is picked again is the only one"
        old.parent.rmdir()
        assert library.set_aside_copies([same]) == 1, "a drive that is not plugged in still has its pictures"
    finally:
        with connect() as con:
            con.execute("DELETE FROM library WHERE asset_id IN (SELECT id FROM assets WHERE path = ?)", (str(old),))
            con.execute("DELETE FROM assets WHERE path = ?", (str(old),))
