"""Approve refuses a face without consent, and a draft with no master."""
import os

import pytest

os.environ.setdefault("STUDIO_DATA", os.environ.get("STUDIO_DATA", str(__import__("pathlib").Path(__import__("tempfile").gettempdir()) / "studio-test-data")))

from studio.db import connect
from studio.review_actions import approve, consent


def test_approve_blocks_faces():
    with connect() as con:
        con.execute("DELETE FROM drafts WHERE slug = 'unit-face'")
        con.execute(
            """INSERT INTO drafts (slug, recipe, edl_json, status, faces, consent, render_natural, created_at)
               VALUES ('unit-face', 'day', '{}', 'rendered', 1, 0, 'missing.mp4', '2026-11-07')"""
        )
    with pytest.raises(SystemExit):
        approve("unit-face")
    consent("unit-face")
    with pytest.raises(SystemExit, match="not rendered"):
        approve("unit-face")


def test_reject_keeps_reason_and_counts_it():
    """Reject in the review queue keeps a one-tap reason with the reel's look; reasons() counts the last 30 days."""
    from datetime import datetime, timedelta

    from studio.review_actions import REASONS, reasons, reject

    with connect() as con:
        con.execute("DELETE FROM rejections")
        con.execute("DELETE FROM drafts WHERE slug LIKE 'unit-rej-%'")
        for s in ("unit-rej-a", "unit-rej-b", "unit-rej-c"):
            con.execute("INSERT INTO drafts (slug, status, created_at) VALUES (?, 'rendered', '2026-11-24')", (s,))
    out = reject("unit-rej-a", "  the opening says nothing  ", "weak-hook", "film")
    assert out["reason"] == "weak-hook" and out["note"] == "the opening says nothing"
    reject("unit-rej-b", "", "wrong-clip", "iris")
    reject("unit-rej-c", "too dark")  # a note with no reason still counts, as "note"
    with connect() as con:
        row = con.execute("SELECT status, notes FROM drafts WHERE slug = 'unit-rej-a'").fetchone()
        # an old rejection, outside the window
        con.execute("INSERT INTO rejections (slug, reason, note, look, at) VALUES ('unit-rej-old', 'repeats', '', 'film', ?)",
                    ((datetime.now().astimezone() - timedelta(days=45)).isoformat(timespec="seconds"),))
    assert row["status"] == "rejected" and row["notes"] == "the opening says nothing"
    r = reasons(30)
    assert r["total"] == 3
    assert r["by"] == {"weak-hook": 1, "wrong-clip": 1, "repeats": 0, "wrong-words": 0, "note": 1}
    assert r["looks"] == {"film": 1, "iris": 1}
    assert [x["slug"] for x in r["recent"]][0] == "unit-rej-c"  # newest first
    assert reasons(60)["by"]["repeats"] == 1
    assert set(REASONS) == {"weak-hook", "wrong-clip", "repeats", "wrong-words"}
    reject("unit-rej-b", "", "wrong-words")  # 30 Nov 2026: the words do not fit the picture
    assert reasons(30)["by"]["wrong-words"] == 1


def test_reject_refuses_an_unknown_reason():
    from studio.review_actions import reject

    with pytest.raises(ValueError, match="reason"):
        reject("unit-rej-a", "", "ugly")


def test_a_reel_is_found_by_either_name_and_an_unknown_one_is_refused():
    """The API said "rejected" for a name without "story-" and changed nothing (25 Dec 2026)."""
    from studio.review_actions import reject, set_note

    with connect() as con:
        con.execute("DELETE FROM drafts WHERE slug = 'story-unit-name'")
        con.execute("INSERT INTO drafts (slug, status, created_at) VALUES ('story-unit-name', 'rendered', '2026-12-25')")

    def row():
        with connect() as con:
            return dict(con.execute("SELECT status, consent FROM drafts WHERE slug = 'story-unit-name'").fetchone())

    assert reject("unit-name", "", "repeats")["slug"] == "story-unit-name" and row()["status"] == "rejected"
    set_note("unit-name", "reroll", "again")
    consent("unit-name")
    assert row() == {"status": "reroll", "consent": 1}
    with connect() as con:
        before = con.execute("SELECT COUNT(*) FROM rejections").fetchone()[0]
    for act in (lambda: reject("unit-nobody"), lambda: set_note("unit-nobody", "reroll", ""), lambda: consent("unit-nobody")):
        with pytest.raises(SystemExit, match="no draft"):
            act()
    with connect() as con:
        assert con.execute("SELECT COUNT(*) FROM rejections").fetchone()[0] == before


def test_overview_made_view_is_short_and_safe():
    """The overview row carries who made a reel and why it looks that way (Review's chip), never the whole steer."""
    from studio.service import _made_view

    made = {"by": "auto", "at": "2026-11-24T09:00:00+09:00",
            "steer": {"mode": "learned", "why": "Film look did best.", "whyJa": "フィルムが一番。", "picks": [{"look": "film"}]}}
    assert _made_view(made) == {"by": "auto", "at": "2026-11-24T09:00:00+09:00", "mode": "learned", "why": "Film look did best.", "whyJa": "フィルムが一番。"}
    assert _made_view(None) is None and _made_view("auto") is None
    assert _made_view({"by": "person", "steer": "odd"})["mode"] is None


def test_approve_with_no_network_keeps_the_reel_and_books_nothing(tmp_path, monkeypatch):
    """BL-132: what Approve does when no network is connected (it was never tried live). It marks the draft approved and
    copies the reel's files to the ready folder; it books and posts nothing (the daily plan books approved reels only on
    networks it can post to: server/review.mjs autoPlan, autoReady). Review now says exactly that."""
    from studio import posting, review_actions, reels

    drafts = tmp_path / "drafts"
    (drafts / "unit-none" / "instagram").mkdir(parents=True)
    (drafts / "unit-none" / "instagram" / "post.txt").write_text("caption", encoding="utf-8")
    master = tmp_path / "story_9x16.mp4"
    master.write_bytes(b"\0")
    monkeypatch.setattr(reels, "DRAFTS", drafts)
    monkeypatch.setattr(review_actions, "READY", tmp_path / "ready")
    with connect() as con:
        con.execute("DELETE FROM drafts WHERE slug = 'story-unit-none'")
        con.execute("INSERT INTO drafts (slug, recipe, edl_json, status, faces, consent, render_natural, created_at) VALUES ('story-unit-none', 'story', '{}', 'rendered', 0, 0, ?, '2026-11-26')", (str(master),))
    before = [p for p in posting.posts() if p.get("slug") in ("unit-none", "story-unit-none")]
    folder = approve("story-unit-none")
    with connect() as con:
        assert con.execute("SELECT status FROM drafts WHERE slug = 'story-unit-none'").fetchone()["status"] == "approved"
    assert (folder / "instagram" / "post.txt").read_text(encoding="utf-8") == "caption", "kept ready: its files are in the ready folder"
    assert folder.parent == tmp_path / "ready"
    assert [p for p in posting.posts() if p.get("slug") in ("unit-none", "story-unit-none")] == before == [], "nothing booked or posted"


def test_approve_can_leave_the_copy_for_later(tmp_path, monkeypatch):
    """BL-261: approving answered only after Drive had taken every file (70 to 90 s). copy=False approves at once, and
    `ready` copies the same folder afterwards; a copy that fails leaves the approval as it is."""
    from studio import review_actions as ra
    from studio import reels

    drafts, ready = tmp_path / "drafts", tmp_path / "ready"
    (drafts / "unit-ready" / "x").mkdir(parents=True)
    master = drafts / "unit-ready" / "x" / "reel.mp4"
    master.write_bytes(b"video")
    monkeypatch.setattr(reels, "DRAFTS", drafts)
    monkeypatch.setattr(ra, "READY", ready)
    with connect() as con:
        con.execute("DELETE FROM drafts WHERE slug = 'story-unit-ready'")
        con.execute("INSERT INTO drafts (slug, status, faces, render_natural, created_at) VALUES ('story-unit-ready', 'rendered', 0, ?, '2026-12-16')", (str(master),))
    status = lambda: ra._row("story-unit-ready")["status"]  # noqa: E731
    folder = approve("story-unit-ready", copy=False)
    assert status() == "approved" and not folder.exists()
    assert ra.copy_ready("story-unit-ready") == folder and (folder / "reel.mp4").read_bytes() == b"video"
    with connect() as con:
        con.execute("UPDATE drafts SET status = 'rendered' WHERE slug = 'story-unit-ready'")
    monkeypatch.setattr(ra.shutil, "copy2", lambda *a, **k: (_ for _ in ()).throw(OSError("Drive is full")))
    with pytest.raises(OSError):
        approve("story-unit-ready")
    assert status() == "rendered", "with the copy inside the approval, a failed copy still stops it"


def test_the_ready_folder_holds_each_video_once(tmp_path):
    """Google Drive has no links: a 175 MB video for 12 networks took 2 GB there (1 Jan 2027)."""
    from studio import review_actions as ra

    drafts, folder = tmp_path / "drafts", tmp_path / "ready"
    for net, name, data in (("x", "r_1080x1920.mp4", b"tall"), ("tiktok", "r_1080x1920.mp4", b"tall"), ("facebook", "r_1080x1350.mp4", b"feed"),
                            ("old", "r_1080x1920.mp4", b"another")):
        (drafts / net).mkdir(parents=True, exist_ok=True)
        (drafts / net / name).write_bytes(data)
        (drafts / net / "post.txt").write_text(f"words for {net}", encoding="utf-8")
    (drafts / "x" / "r.old-1.mp4").write_bytes(b"gone")
    (folder / "tiktok").mkdir(parents=True)
    (folder / "tiktok" / "r_1080x1920.mp4").write_bytes(b"approved this morning, on 0.70.0")
    (folder / "tiktok" / "mine.mp4").write_bytes(b"put there by the person")
    ra._ready_copy(drafts, folder)
    assert (folder / "tiktok" / "mine.mp4").is_file(), "only the studio's own older copy goes"
    videos = sorted(p.relative_to(folder).as_posix() for p in folder.rglob("*.mp4") if p.name != "mine.mp4")
    assert len(videos) == 3 and {(folder / v).read_bytes() for v in videos} == {b"tall", b"feed", b"another"}, videos
    assert "r_1080x1350.mp4" in videos and "r_1080x1920.mp4" in videos
    assert all((folder / n / "post.txt").read_text(encoding="utf-8") == f"words for {n}" for n in ("x", "tiktok", "facebook", "old"))
    lines = dict(l.split(": ") for l in (folder / "README.txt").read_text(encoding="utf-8").splitlines() if ": " in l)
    assert lines["facebook"] == "r_1080x1350.mp4" and {(folder / lines[n]).read_bytes() for n in ("x", "tiktok")} == {b"tall"}


def test_a_yes_or_a_no_is_taken_back_until_a_booking_used_it(tmp_path):
    """POST /api/undecide: back to waiting; refused once a network has the video, never for a booking of an older render."""
    import os
    import time
    from datetime import datetime, timedelta

    from studio import posting
    from studio.review_actions import TAKEN_BACK, Used, reject, undecide

    film = tmp_path / "a.mp4"
    film.write_bytes(b"x")
    with connect() as con:
        con.execute("DELETE FROM drafts WHERE slug = 'story-back-a'")
        con.execute("DELETE FROM posts WHERE slug = 'back-a'")
        con.execute("DELETE FROM rejections WHERE slug = 'story-back-a'")
        con.execute("INSERT INTO drafts (slug, status, faces, render_natural, created_at) VALUES ('story-back-a', 'rendered', 0, ?, '2026-12-01')", (str(film),))

    def row():
        with connect() as con:
            return dict(con.execute("SELECT status, notes FROM drafts WHERE slug = 'story-back-a'").fetchone())

    with pytest.raises(Used, match="no yes or no"):
        undecide("back-a")
    reject("back-a", "", "repeats")
    assert undecide("back-a")["was"] == "rejected" and row() == {"status": "rendered", "notes": TAKEN_BACK}
    with connect() as con:
        assert con.execute("SELECT COUNT(*) FROM rejections WHERE slug = 'story-back-a'").fetchone()[0] == 0

    approve("back-a", copy=False)
    assert row() == {"status": "approved", "notes": ""}
    soon = (datetime.now().astimezone() + timedelta(days=3)).isoformat(timespec="minutes")
    q = posting.queue("back-a", "bluesky", soon)  # the studio's own: it waits for the next yes
    assert [w["id"] for w in undecide("story-back-a")["waiting"]] == [q]
    approve("back-a", copy=False)
    with connect() as con:
        con.execute("UPDATE posts SET note = ? WHERE id = ?", (posting._send_note("sending"), q))
    with pytest.raises(Used, match="being sent"):
        undecide("back-a")
    posting.settle(q, "posted")
    with pytest.raises(Used, match="went out"):
        undecide("back-a")
    with connect() as con:
        con.execute("DELETE FROM posts WHERE slug = 'back-a'")
    y = posting.record("back-a", "youtube", "scheduled", soon, remote_id="v1")
    with pytest.raises(Used, match="Take that booking off"):
        undecide("back-a")
    assert row()["status"] == "approved", "a refusal changes nothing"
    later = time.time() + 3600  # the reel was made again after that booking: this yes is for the new render
    os.utime(film, (later, later))
    assert undecide("back-a")["status"] == "rendered"
    with connect() as con:
        assert con.execute("SELECT status FROM posts WHERE id = ?", (y,)).fetchone()[0] == "scheduled", "the network is left alone"
        con.execute("DELETE FROM posts WHERE slug = 'back-a'")
