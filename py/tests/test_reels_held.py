"""A draft file Drive is still syncing is tried again before packaging fails (studio.reels._held)."""
import pytest

from studio import reels


def test_a_file_held_for_a_moment_is_tried_again(monkeypatch):
    monkeypatch.setattr("time.sleep", lambda s: None)
    calls = []

    def flaky():
        calls.append(1)
        if len(calls) < 3:
            raise PermissionError("held by another process")
        return "done"

    assert reels._held(flaky) == "done" and len(calls) == 3


def test_a_file_held_for_good_still_fails(monkeypatch):
    monkeypatch.setattr("time.sleep", lambda s: None)

    def held():
        raise PermissionError("held")

    with pytest.raises(PermissionError):
        reels._held(held, tries=3)


def test_a_finished_file_a_player_holds_is_replaced_once_it_lets_go(monkeypatch, tmp_path):
    from pathlib import Path

    from studio import held

    monkeypatch.setattr("time.sleep", lambda s: None)
    src, dest = tmp_path / "new.mp4", tmp_path / "reel.mp4"
    src.write_bytes(b"new")
    dest.write_bytes(b"old")
    real, calls = Path.replace, []

    def busy(self, target):
        calls.append(1)
        if len(calls) < 3:
            raise PermissionError(5, "Access is denied")  # the Versions page was playing it
        return real(self, target)

    monkeypatch.setattr(Path, "replace", busy)
    held.replace(src, dest)
    assert dest.read_bytes() == b"new" and len(calls) == 3


def test_a_file_a_page_is_streaming_is_moved_aside_and_the_new_one_takes_its_name(monkeypatch, tmp_path):
    """Windows lets a file a reader holds be renamed but not deleted or replaced: waiting never helps (12 Nov)."""
    from pathlib import Path

    from studio import held

    monkeypatch.setattr("time.sleep", lambda s: None)
    src, dest = tmp_path / "new.mp4", tmp_path / "reel.mp4"
    src.write_bytes(b"new")
    dest.write_bytes(b"old")
    real = Path.replace

    def onto_open_file(self, target):
        if Path(target).exists():
            raise PermissionError(5, "Access is denied")  # dest is open in a page
        return real(self, target)

    monkeypatch.setattr(Path, "replace", onto_open_file)
    held.replace(src, dest)
    assert dest.read_bytes() == b"new"
    assert not list(tmp_path.glob("reel.mp4.old-*"))  # removed (nothing holds it in the test)


def test_a_draft_copy_that_cannot_be_deleted_is_moved_aside_so_the_new_one_can_be_made(monkeypatch, tmp_path):
    from pathlib import Path

    from studio import held

    monkeypatch.setattr("time.sleep", lambda s: None)
    old = tmp_path / "cafekumo_x_1920x1080.mp4"
    old.write_bytes(b"old")
    monkeypatch.setattr(Path, "unlink", lambda self, missing_ok=False: (_ for _ in ()).throw(PermissionError(5, "Access is denied")))
    held.remove(old)
    assert not old.exists() and list(tmp_path.glob("*.mp4")) == []  # the folder's video list no longer sees it
    assert len(list(tmp_path.glob("cafekumo_x_1920x1080.mp4.old-*"))) == 1


def test_one_network_whose_old_copy_is_locked_does_not_stop_the_others(monkeypatch, tmp_path, capsys):
    from pathlib import Path

    from studio import held, reels

    monkeypatch.setattr(reels, "DRAFTS", tmp_path / "drafts")
    out = tmp_path / "renders" / "story-r1"
    out.mkdir(parents=True)
    for a in ("9x16", "4x5", "16x9"):
        (out / f"r1_{a}.mp4").write_bytes(b"v")
    monkeypatch.setattr(reels, "DATA", tmp_path)
    monkeypatch.setattr(reels, "get_reel", lambda slug: {"slug": slug})
    monkeypatch.setattr(reels, "post_of", lambda reel: {})
    monkeypatch.setattr(reels, "CHANNELS", {"bluesky": {"files": [{"aspect": "16x9", "w": 1920, "h": 1080}], "cover": (1920, 1080)},
                                            "x": {"files": [{"aspect": "9x16", "w": 1080, "h": 1920}], "cover": (1080, 1920)}})
    monkeypatch.setattr(reels, "wants", lambda reel, spec: True)
    monkeypatch.setattr(reels, "_cover", lambda *a, **k: None)
    monkeypatch.setattr(reels, "_post_text", lambda reel, ch: "")
    (tmp_path / "drafts" / "r1" / "bluesky").mkdir(parents=True)
    stuck = tmp_path / "drafts" / "r1" / "bluesky" / "old.mp4"
    stuck.write_bytes(b"old")

    def locked(path):
        if Path(path).name == "old.mp4":
            raise PermissionError(13, "Permission denied")

    monkeypatch.setattr(held, "remove", locked)
    assert reels.package("r1") == ["x"]
    assert "NOTE bluesky" in capsys.readouterr().out


def test_approval_leaves_out_a_draft_file_drive_has_locked(monkeypatch, tmp_path, capsys):
    import shutil

    from studio import review_actions

    real = shutil.copy2

    def copy(src, dst, **kw):
        if str(src).endswith("locked.mp4"):
            raise PermissionError(13, "Permission denied")
        return real(src, dst, **kw)

    monkeypatch.setattr(shutil, "copy2", copy)
    src = tmp_path / "drafts" / "r" / "bluesky"
    src.mkdir(parents=True)
    (src / "locked.mp4").write_bytes(b"x")
    (src / "post.txt").write_text("words")
    shutil.copytree(tmp_path / "drafts" / "r", tmp_path / "ready", copy_function=review_actions._copy_readable)
    assert (tmp_path / "ready" / "bluesky" / "post.txt").exists() and not (tmp_path / "ready" / "bluesky" / "locked.mp4").exists()
    assert "NOTE bluesky" in capsys.readouterr().out


def test_a_network_share_is_never_opened_as_footage(tmp_path, monkeypatch):
    """Review 13 Nov: only looking at \\host\share makes Windows sign in to that host with the owner's account."""
    import pytest

    from studio import reels

    monkeypatch.setattr(reels, "SOURCE", tmp_path)
    for rel in ("\\\\attacker.example\\s\\a.mp4", "//attacker.example/s/a.mp4"):
        with pytest.raises(FileNotFoundError):
            reels.resolve(rel)
    (tmp_path / "a.mp4").write_bytes(b"x")
    assert reels.resolve("a.mp4") == tmp_path / "a.mp4"


def test_a_moved_clip_is_found_in_the_catalogue_and_a_missing_one_is_looked_for_once(tmp_path, monkeypatch):
    """29 Dec 2026: every look for a clip that is gone walked the whole footage folder, 37 s on a Google Drive."""
    from pathlib import Path

    import pytest

    from studio import reels
    from studio.db import connect

    monkeypatch.setattr(reels, "SOURCE", tmp_path)
    walks, real = [], Path.rglob
    monkeypatch.setattr(Path, "rglob", lambda self, name: walks.append(name) or real(self, name))
    (tmp_path / "2026" / "autumn").mkdir(parents=True)
    now = tmp_path / "2026" / "autumn" / "moved_1.mp4"
    now.write_bytes(b"x")
    with connect() as con:
        con.execute("INSERT INTO assets (path, kind) VALUES (?, 'video')", (str(now),))
        con.execute("INSERT INTO assets (path, kind) VALUES (?, 'video')", (str(tmp_path / "2025" / "movedX1.mp4"),))
    assert reels.resolve("moved_1.mp4") == now and walks == []
    assert reels.resolve("2026/moved_1.mp4") == now and walks == []
    for _ in range(3):
        with pytest.raises(FileNotFoundError):
            reels.resolve("gone.mp4")
    assert walks == ["gone.mp4"], "one walk, not one for each shot that names it"
    (tmp_path / "gone.mp4").write_bytes(b"x")
    assert reels.resolve("gone.mp4") == tmp_path / "gone.mp4", "back in its place: found at once"
    (tmp_path / "2026" / "new.mp4").write_bytes(b"x")
    assert reels.resolve("new.mp4") == tmp_path / "2026" / "new.mp4", "not in the catalogue yet: the walk still finds it"


def test_a_pasted_key_with_a_line_break_cannot_add_another_setting(tmp_path, monkeypatch):
    from studio import ai

    monkeypatch.setattr(ai, "ENV_FILE", tmp_path / ".env")
    (tmp_path / ".env").write_text("A=1\n", encoding="utf-8")
    ai._upsert_env("FAL_KEY", "abc\nSTUDIO_PY=C:\\evil.exe\r\n")
    assert (tmp_path / ".env").read_text(encoding="utf-8").splitlines() == ["A=1", "FAL_KEY=abcSTUDIO_PY=C:\\evil.exe"]


def test_the_cover_is_taken_while_the_headline_is_there():
    from studio.reels import cover_at

    hook = lambda a, z: {"beats": [{"kind": "hook", "startSec": a, "endSec": z}, {"kind": "line", "startSec": z, "endSec": 9}]}  # noqa: E731
    assert cover_at(hook(0, 3.0)) == 2.4, "as before"
    assert cover_at(hook(0, 2.3)) == 1.7 and cover_at(hook(0, 1.3)) == 0.7, "2.4 s was after these headlines"
    assert cover_at(hook(0.5, 0.9)) == 0.7, "a very short one: its middle"
    assert cover_at({**hook(0, 2.3), "coverAt": 5}) == 5.0, "a person's choice stands"
    assert cover_at({"beats": []}) == 2.4


def test_the_first_stage_counts_forward_from_its_first_clip(capsys):
    """30 Dec 2026: it said 1% with the same words for two minutes while the best moments were looked for."""
    for i in range(3):
        reels._clip_step(3, i, "grading the best moment of each clip")
    for step in range(1, 7):
        reels._clip_step(3, 3 + step, "grading a.mp4")
    said = [line.split()[1] for line in capsys.readouterr().out.splitlines()]
    assert said == ["0/9", "1/9", "2/9", "4/9", "5/9", "6/9", "7/9", "8/9", "9/9"]
