"""Backups (studio.backup) and the catalog's one schema (studio.db): a backup put back gives the same catalog, plans and
words; keys and sign-ins are never in one; a zip that is not ours, or that reaches outside, changes nothing; an old
catalog gets its missing column and the status guard once; a status nobody knows is refused."""
import json
import os
import signal
import socket
import sqlite3
import subprocess
import sys
import time
import zipfile
from pathlib import Path

import pytest

from studio import backup, db, posting


@pytest.fixture
def studio(tmp_path, monkeypatch):
    """A whole small studio in its own folder."""
    data, projects = tmp_path / "data", tmp_path / "projects"
    (data / "catalog").mkdir(parents=True)
    projects.mkdir()
    monkeypatch.setattr(backup, "DATA", data)
    monkeypatch.setattr(backup, "PROJECTS", projects)
    monkeypatch.setattr(backup, "PLAN", tmp_path / "reels.json")
    monkeypatch.setattr(backup, "SETTINGS_FILE", data / "backup.json")
    monkeypatch.setattr(backup, "LAST_FILE", data / "backup-last.json")
    monkeypatch.setattr(backup, "_words", lambda: tmp_path / "words.json")
    monkeypatch.setattr(backup, "catalog_path", lambda: data / "catalog" / "catalog.sqlite")
    monkeypatch.setattr(db, "catalog_path", lambda: data / "catalog" / "catalog.sqlite")
    monkeypatch.setattr(backup, "PROJECT", "main")
    monkeypatch.delenv("STUDIO_WORKSPACE", raising=False)
    (projects / "bread-1.json").write_text('{"slug": "bread-1"}', encoding="utf-8")
    (tmp_path / "words.json").write_text('{"hooks": ["朝のパン"]}', encoding="utf-8")
    (data / "networks.json").write_text('{"on": ["youtube"]}', encoding="utf-8")
    (data / "facebook_app.json").write_text('{"id": "1", "secret": "x"}', encoding="utf-8")
    (data / "secrets").mkdir()
    (data / "secrets" / "youtube.json").write_text('{"refresh": "x"}', encoding="utf-8")
    (data / "renders").mkdir()
    (data / "renders" / "big.json").write_text("{}", encoding="utf-8")
    (data / "stills" / "set-1").mkdir(parents=True)
    (data / "stills" / "set-1" / "meta.json").write_text('{"id": "set-1"}', encoding="utf-8")
    posting.record("bread-1", "youtube", "scheduled", "2030-01-01T19:00+09:00")
    return tmp_path


def test_a_backup_put_back_gives_the_same_studio(studio):
    made = backup.make()
    assert made["posts"] == 1 and backup.status()["last"]["ok"] is True
    # Everything goes wrong: the catalog is emptied, a plan and the words are lost, a setting is changed.
    with db.connect() as con:
        con.execute("DELETE FROM posts")
    (studio / "projects" / "bread-1.json").unlink()
    (studio / "words.json").write_text("{}", encoding="utf-8")
    (studio / "projects" / "made-later.json").write_text('{"slug": "made-later"}', encoding="utf-8")
    out = backup.restore(made["file"])
    assert [p["slug"] for p in posting.posts()] == ["bread-1"]
    assert json.loads((studio / "projects" / "bread-1.json").read_text(encoding="utf-8")) == {"slug": "bread-1"}
    assert json.loads((studio / "words.json").read_text(encoding="utf-8"))["hooks"] == ["朝のパン"]
    assert (studio / "projects" / "made-later.json").is_file()  # made since the backup: kept
    # What was there before the restore can be put back too.
    backup.restore(out["before"])
    assert [p["status"] for p in posting.posts()] == ["scheduled"], "YouTube has this booking: no copy of the log can make it unknown"
    assert not (studio / "words.json").read_text(encoding="utf-8").count("hooks")


def test_keys_sign_ins_and_renders_are_not_in_a_backup(studio):
    names = zipfile.ZipFile(backup.make()["file"]).namelist()
    assert {"catalog.sqlite", "backup.json", "projects/bread-1.json", "words.json", "data/networks.json", "data/stills/set-1/meta.json"} <= set(names)
    assert not [n for n in names if "secret" in n or "facebook_app" in n or "renders" in n]


def test_no_key_a_person_pasted_is_anywhere_in_a_backup(studio, monkeypatch):
    """Names are not enough: the settings of short links and website visits hold a key in a plain file."""
    from studio import shortlinks, visits
    monkeypatch.setattr(shortlinks, "SETTINGS", studio / "data" / shortlinks.SETTINGS.name)
    monkeypatch.setattr(visits, "SETTINGS", studio / "data" / visits.SETTINGS.name)
    shortlinks.save_settings({"url": "https://s.example.com", "key": "KEY-THAT-STAYS-HOME-1"})
    visits.save_settings({"source": "umami", "url": "https://u.example.com", "site": "abc", "key": "KEY-THAT-STAYS-HOME-2"})
    assert "STAYS-HOME" in shortlinks.SETTINGS.read_text(encoding="utf-8") and "STAYS-HOME" in visits.SETTINGS.read_text(encoding="utf-8")
    with zipfile.ZipFile(backup.make()["file"]) as z:
        assert not [n for n in z.namelist() if b"STAYS-HOME" in z.read(n)]


def test_only_the_newest_are_kept_and_only_this_projects(studio, monkeypatch):
    at = backup.folder()
    at.mkdir()
    own = backup._own_name(create=True)
    for day in range(10, 20):
        (at / f"lazycow-backup-{own}-203001{day}-030000.zip").write_bytes(b"x")
    others = [at / n for n in ("lazycow-backup-main-street-aaaaaa-20300101-030000.zip",  # a project whose id starts the same
                               "lazycow-backup-main-ffffff-20300101-030000.zip",  # another computer's main project, same cloud folder
                               "my-holiday.zip")]
    for f in others:
        f.write_bytes(b"x")
    backup.save_settings({"keep": 3})
    assert backup._own_name() == own, "saving a setting keeps whose backups these are"
    backup.make()
    assert len(backup.backups()) == 3 and all(f.is_file() for f in others)


def test_copies_of_an_emptied_catalog_never_push_out_the_good_ones(studio):
    good = backup.make()
    backup.save_settings({"keep": 1})
    backup.catalog_path().unlink()
    with db.connect():
        pass  # a new, empty one
    assert backup.lost() == 1, "known before the next copy"
    posting.record("new-1", "youtube", "planned", "2030-01-02T19:00+09:00")  # the day's plan goes on by itself
    for _ in range(4):
        out = backup.make()
    have = {b["name"]: b["good"] for b in backup.status()["backups"]}
    assert out["lost"] == 1 and have == {good["name"]: True, out["name"]: False}, "the good one stays, the newer ones take turns"
    backup.restore(good["file"])
    assert backup.lost() == 0
    assert "lost" not in backup.make() and len(backup.backups()) == 1, "tidied again once the posts are back"


def test_plans_a_person_deleted_are_no_lost_catalog(studio):
    backup.save_settings({"keep": 1})
    backup.make()
    with db.connect() as con:
        con.execute("DELETE FROM posts")
    assert backup.lost() == 0
    assert "lost" not in backup.make() and len(backup.backups()) == 1


def test_an_older_empty_copy_put_back_is_no_lost_catalog(studio):
    with db.connect() as con:
        con.execute("DELETE FROM posts")
    empty = backup.make()
    time.sleep(1.1)
    posting.record("bread-1", "youtube", "scheduled", "2030-01-01T19:00+09:00")
    backup.make()
    backup.restore(empty["file"])
    assert backup.lost() == 0 and "lost" not in backup.make()


def test_while_a_list_is_damaged_the_copies_from_before_stay(studio):
    good = backup.make()
    backup.save_settings({"keep": 1})
    (studio / "data" / "themes.json").write_text('{"themes": {"a"', encoding="utf-8")
    for _ in range(4):
        out = backup.make()
    assert [b["name"] for b in backup.backups()] == [out["name"], good["name"]] and out["hurt"] is True
    (studio / "data" / "themes.json").write_text("{}", encoding="utf-8")
    assert "hurt" not in backup.make() and len(backup.backups()) == 1


def test_undo_does_not_send_a_post_a_second_time(studio):
    with db.connect() as con:
        con.execute("DELETE FROM posts")
    posting.record("bread-1", "bluesky", "queued", "2030-01-01T10:30+09:00")
    made = backup.make()
    way_back = backup.restore(made["file"])["before"]
    with db.connect() as con:  # it goes out after the restore
        con.execute("UPDATE posts SET status = 'posted', url = 'https://bsky.app/x'")
    backup.restore(way_back)
    assert [(p["slug"], p["status"]) for p in posting.posts()] == [("bread-1", "posted")]


def test_only_a_few_ways_back_are_kept(studio):
    made = backup.make()
    first = backup.restore(made["file"])["before"]
    for _ in range(7):
        backup.restore(made["file"])
    assert len(backup.status()["before"]) == backup.KEEP_BEFORE and not Path(first).exists()


def test_a_missing_disk_is_said_and_remembered(studio):
    disk = studio / "usb"
    disk.mkdir()
    backup.save_settings({"folder": str(disk)})
    disk.rmdir()
    with pytest.raises(backup.BackupError, match="Is its disk connected"):
        backup.make()
    assert backup.status()["last"]["ok"] is False
    with pytest.raises(backup.BackupError):
        backup.save_settings({"folder": str(studio / "nowhere")})
    for bad in ({"keep": 0}, {"keep": True}, {"on": "yes"}):
        with pytest.raises(backup.BackupError):
            backup.save_settings(bad)


@pytest.mark.parametrize("name", ["../evil.json", "projects/../../evil.json", "/etc/evil.json", "C:/evil.json", "data/secrets/youtube.json", "data/facebook_app.json", "data/renders/big.json", "projects/run.py", "other.txt"])
def test_a_zip_with_a_file_that_does_not_belong_changes_nothing(studio, name):
    bad = studio / "bad.zip"
    with zipfile.ZipFile(bad, "w") as z:
        z.writestr("backup.json", json.dumps({"format": "lazycow-backup", "version": 1, "project": "main"}))
        z.writestr("projects/bread-1.json", '{"slug": "changed"}')
        z.writestr(name, "{}")
    with pytest.raises(backup.BackupError, match="does not belong"):
        backup.restore(str(bad))
    assert json.loads((studio / "projects" / "bread-1.json").read_text(encoding="utf-8")) == {"slug": "bread-1"}


def test_other_files_and_other_projects_are_refused(studio, monkeypatch):
    plain = studio / "plain.zip"
    with zipfile.ZipFile(plain, "w") as z:
        z.writestr("a.txt", "a")
    (studio / "text.zip").write_text("not a zip", encoding="utf-8")
    for f in (plain, studio / "text.zip", studio / "gone.zip"):
        with pytest.raises(backup.BackupError):
            backup.restore(str(f))
    made = backup.make()
    monkeypatch.setattr(backup, "PROJECT", "cafe-kumo")
    with pytest.raises(backup.BackupError, match='of the project "main"'):
        backup.restore(made["file"])
    assert backup.restore(made["file"], other_project=True)["project"] == "cafe-kumo"  # the person named the project


def test_app_videos_come_back_without_their_finished_files(studio):
    app = studio / "data" / "product" / "demo"
    for name, body in (("kit.json", b'{"name": "demo"}'), ("files/s-home.png", b"picture"), ("voice/own-1.wav", b"voice"), ("renders/social-9x16.mp4", b"video")):
        (app / name).parent.mkdir(parents=True, exist_ok=True)
        (app / name).write_bytes(body)
    made = backup.make()
    for f in ("kit.json", "files/s-home.png", "voice/own-1.wav"):
        (app / f).unlink()
    backup.restore(made["file"])
    assert (app / "files" / "s-home.png").read_bytes() == b"picture" and (app / "voice" / "own-1.wav").is_file() and (app / "kit.json").is_file()
    with zipfile.ZipFile(made["file"]) as z:
        assert not any("renders" in n for n in z.namelist())


def test_a_reel_called_secret_is_in_the_backup(studio):
    for slug in ("secret-garden", "token-of-love"):
        (studio / "projects" / f"{slug}.json").write_text("{}", encoding="utf-8")
    made = backup.make()
    assert {"projects/secret-garden.json", "projects/token-of-love.json"} <= set(zipfile.ZipFile(made["file"]).namelist())
    (studio / "projects" / "secret-garden.json").unlink()
    backup.restore(made["file"])
    assert (studio / "projects" / "secret-garden.json").is_file()


@pytest.mark.parametrize("stops", ["file", "catalog", "killed"])
def test_a_restore_that_stops_changes_nothing(studio, monkeypatch, stops):
    (studio / "projects" / "bread-2.json").write_text('{"slug": "bread-2"}', encoding="utf-8")
    made = backup.make()
    with db.connect() as con:
        con.execute("DELETE FROM posts")
    (studio / "projects" / "bread-1.json").write_text('{"slug": "now"}', encoding="utf-8")
    (studio / "projects" / "bread-2.json").unlink()
    before = {f: f.read_bytes() for f in studio.rglob("*.json")}
    real = os.replace

    def locked(a, b):
        if str(b).endswith("words.json"):
            raise PermissionError(13, "another program is using the file")
        real(a, b)

    def full(_new, _live):
        raise MemoryError if stops == "killed" else sqlite3.OperationalError("database or disk is full")

    if stops == "file":
        monkeypatch.setattr(backup.os, "replace", locked)
    else:
        monkeypatch.setattr(backup, "_replace_catalog", full)
    with pytest.raises(MemoryError if stops == "killed" else backup.BackupError, match=None if stops == "killed" else "Everything is as it was before.*before-restore-main-"):
        backup.restore(made["file"])
    monkeypatch.undo()
    assert {f: f.read_bytes() for f in studio.rglob("*.json")} == before
    assert not list(studio.rglob("*.restoring"))


def test_a_catalog_that_cannot_be_read_can_still_be_replaced(studio):
    made = backup.make()
    db.catalog_path().write_bytes(b"this is not a database, the disk broke it" * 200)
    with pytest.raises(backup.BackupError):
        backup.make()  # a broken catalog never becomes the newest backup
    out = backup.restore(made["file"])
    assert [p["slug"] for p in posting.posts()] == ["bread-1"]
    assert Path(out["damaged"]).read_bytes().startswith(b"this is not a database")


def test_each_backup_goes_back_into_its_own_project(tmp_path):
    """The real command, as a person runs it, with two projects whose names are both Japanese: they share no file name and
    neither lands in the main project."""
    with socket.socket() as s:
        s.bind(("127.0.0.1", 0))
        port = str(s.getsockname()[1])
    env = {**os.environ, "STUDIO_HOME": str(tmp_path / "home"), "STUDIO_PORT": port, "PYTHONIOENCODING": "utf-8", "STUDIO_RANCH": "0",
           "PYTHONPATH": str(backup.ROOT / "py")}
    at = {"main": tmp_path / "main", "project": tmp_path / "pan", "project-2": tmp_path / "yado"}
    own = {k: {"STUDIO_DATA": str(d), "STUDIO_PROJECTS": str(d / "projects"), "STUDIO_SOURCE": str(d / "footage"), "STUDIO_DRAFTS": str(d / "drafts"), "STUDIO_READY": str(d / "ready")} for k, d in at.items()}
    env.update(own["main"])
    names = {"project": "朝のパン", "project-2": "山の宿"}
    (tmp_path / "home").mkdir()
    (tmp_path / "home" / "workspaces.json").write_text(json.dumps({"active": "main", "list": [{"id": k, "name": n, "env": {**own[k], "STUDIO_WORKSPACE": n}} for k, n in names.items()]}), encoding="utf-8")
    plan = {k: d / "projects" / "reel-1.json" for k, d in at.items()}
    for k, f in plan.items():
        f.parent.mkdir(parents=True)
        f.write_text(json.dumps({"of": k}), encoding="utf-8")

    def run(*args):
        ran = subprocess.run([sys.executable, "-m", "studio", "backup", *args], env=env, capture_output=True, encoding="utf-8")
        return json.loads([line for line in ran.stdout.splitlines() if line.startswith("RESULT ")][-1][7:])

    made = run("now", "--project", "project-2")
    for f in plan.values():
        f.write_text('{"of": "changed"}', encoding="utf-8")
    out = run("restore", made["file"])  # nobody says which project: the backup knows
    assert out.get("project") == "project-2", out
    assert {k: json.loads(f.read_text(encoding="utf-8"))["of"] for k, f in plan.items()} == {"main": "changed", "project": "changed", "project-2": "project-2"}
    assert "no project" in run("now", "--project", "gone")["error"]


def test_a_restore_waits_until_the_studio_is_closed(monkeypatch):
    with socket.socket() as s:  # takes the call and never answers: a studio that hangs is still running
        s.bind(("127.0.0.1", 0))
        s.listen(1)
        monkeypatch.setenv("STUDIO_PORT", str(s.getsockname()[1]))
        with pytest.raises(backup.BackupError, match="Close it first"):
            backup.refuse_while_running()
    backup.refuse_while_running()  # closed: nothing to say


@pytest.mark.parametrize("when", ["before", "during"])
def test_a_restore_gives_up_when_another_program_writes(studio, monkeypatch, when):
    """Python asks a locked catalog again for ever by itself: the restore must end, with nothing changed."""
    made = backup.make()
    plan = studio / "projects" / "bread-1.json"
    plan.write_text('{"slug": "now"}', encoding="utf-8")
    monkeypatch.setattr(backup, "BUSY", 0.3)
    writer = sqlite3.connect(db.catalog_path(), isolation_level=None)
    real = backup._replace_catalog

    def late(new, live):
        writer.execute("BEGIN IMMEDIATE")
        real(new, live)

    if when == "before":
        writer.execute("BEGIN IMMEDIATE")
    else:
        monkeypatch.setattr(backup, "_replace_catalog", late)
    began = time.monotonic()
    with pytest.raises(backup.BackupError, match="writing to the catalog"):
        backup.restore(made["file"])
    writer.close()
    assert time.monotonic() - began < 15 and plan.read_text(encoding="utf-8") == '{"slug": "now"}'


def test_ctrl_c_waits_for_the_end_of_a_restore(studio, monkeypatch):
    made = backup.make()
    with db.connect() as con:
        con.execute("DELETE FROM posts")
    real = backup._replace_catalog

    def pressed(new, live):
        signal.raise_signal(signal.SIGINT)
        real(new, live)

    monkeypatch.setattr(backup, "_replace_catalog", pressed)
    backup.restore(made["file"])
    assert [p["slug"] for p in posting.posts()] == ["bread-1"]
    with pytest.raises(KeyboardInterrupt):  # and works again afterwards
        signal.raise_signal(signal.SIGINT)


def test_a_write_that_a_crash_cut_short_does_not_stop_a_restore(studio):
    """The process dies with half a write in the catalog and its journal beside it: SQLite puts that right by itself."""
    made = backup.make()
    half = ("import os, sqlite3, sys; c = sqlite3.connect(sys.argv[1], isolation_level=None); c.execute('PRAGMA cache_size = 1'); "
            "c.execute('PRAGMA cache_spill = 1'); c.execute('BEGIN'); c.execute('CREATE TABLE junk (a)'); "
            "c.executemany('INSERT INTO junk VALUES (?)', [('x' * 3000,)] * 400); os._exit(1)")
    subprocess.run([sys.executable, "-c", half, str(db.catalog_path())], check=False)
    journal = db.catalog_path().with_name(db.catalog_path().name + "-journal")
    assert journal.is_file() and journal.stat().st_size
    out = backup.restore(made["file"])
    assert "damaged" not in out and [p["slug"] for p in posting.posts()] == ["bread-1"]


def test_a_damaged_zip_says_so(studio):
    made = Path(backup.make()["file"])
    with zipfile.ZipFile(made) as z:
        at = z.getinfo("catalog.sqlite").header_offset + 60
    raw = bytearray(made.read_bytes())
    raw[at:at + 40] = b"\xff" * 40
    made.write_bytes(raw)
    with pytest.raises(backup.BackupError, match="damaged"):
        backup.restore(str(made))


def test_an_old_catalog_is_brought_up_to_date_once(studio):
    path = db.catalog_path()
    path.unlink()
    con = sqlite3.connect(path)  # the loose table studio.activity used to make
    con.execute("CREATE TABLE posts (id INTEGER PRIMARY KEY, slug TEXT, network TEXT, status TEXT, at TEXT, remote_id TEXT, url TEXT, note TEXT, created TEXT)")
    con.execute("INSERT INTO posts (slug, network, status) VALUES ('old-1', 'x', 'posted'), ('old-2', 'x', 'done?')")  # a state nobody knows today
    con.commit()
    con.close()
    for _ in range(2):
        with db.connect() as c:
            assert c.execute("PRAGMA user_version").fetchone()[0] == db.MIGRATIONS[-1][0]
            assert "seen_at" in {r[1] for r in c.execute("PRAGMA table_info(posts)")}
            assert c.execute("SELECT COUNT(*) FROM posts").fetchone()[0] == 2, "an old row is never lost over its state"
            c.execute("UPDATE posts SET note = 'x' WHERE slug = 'old-2'")  # and the rest of it can still be written


def test_a_status_nobody_knows_is_refused(studio):
    for s in db.POST_STATUSES:
        posting.record("bread-1", "x", s)
    with pytest.raises(sqlite3.IntegrityError, match="not a known state"):
        posting.record("bread-1", "x", "sheduled")
    with pytest.raises(sqlite3.IntegrityError), db.connect() as con:
        con.execute("UPDATE posts SET status = 'done'")


def test_one_place_makes_the_posts_table():
    from studio.config import ROOT

    makers = [f.name for f in (ROOT / "py" / "studio").glob("*.py") if "CREATE TABLE IF NOT EXISTS posts" in f.read_text(encoding="utf-8")]
    assert makers == ["db.py"]


def _post(pid):
    return next(p for p in posting.posts() if p["id"] == pid)


def test_a_restore_does_not_post_again_what_went_out_since(studio):
    """The backup is of this morning: a post it still holds as waiting went out at noon. Put back as it was, the studio sent
    it a second time, or planned the video again."""
    from datetime import datetime, timedelta

    from studio import live

    now = datetime.now().astimezone()
    sent = posting.queue("bread-2", "bluesky", (now - timedelta(minutes=20)).isoformat(timespec="minutes"))
    waits = posting.queue("bread-3", "bluesky", (now + timedelta(days=2)).isoformat(timespec="minutes"))
    made = backup.make()
    posting.settle(sent, "posted", "https://example.com/p/1", "r1")
    posting.drop(waits)
    later = posting.record("bread-4", "youtube", "scheduled", (now + timedelta(days=3)).isoformat(timespec="minutes"), "abcDEF12345")
    out = backup.restore(made["file"])
    assert _post(sent)["status"] == "posted" and _post(sent)["url"].endswith("/p/1")
    assert [p["remote_id"] for p in posting.posts() if p["slug"] == "bread-4"] == ["abcDEF12345"] and later
    assert _post(waits)["status"] == "queued"  # taken away here only: back, as asked
    assert out["carried"] == 2 and not posting.due() and live.catch_up() == {"send": [], "missed": []}


def test_a_restore_onto_a_new_disk_asks_about_what_was_due_since(studio, monkeypatch):
    """Nothing is left to ask: a post that was due after the backup may be out, so a person looks before it is sent."""
    from datetime import datetime, timedelta

    now = datetime.now().astimezone()
    pid = posting.queue("bread-2", "bluesky", (now - timedelta(minutes=20)).isoformat(timespec="minutes"))
    old = posting.queue("bread-3", "bluesky", (now - timedelta(hours=9)).isoformat(timespec="minutes"))
    real = backup._write_zip
    monkeypatch.setattr(backup, "_write_zip", lambda final, started, catalog=True: real(final, now - timedelta(hours=5), catalog))
    made = backup.make()
    monkeypatch.setattr(backup, "_write_zip", real)
    (studio / "data" / "catalog" / "catalog.sqlite").unlink()
    assert backup.restore(made["file"])["look"] == 1
    assert posting.maybe_out(_post(pid)) and _post(old)["status"] == "queued" and pid not in [p["id"] for p in posting.due()]
