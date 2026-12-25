"""
FILE: py/studio/review_actions.py
PURPOSE: Approve, reject, consent, and re-roll a draft.
OVERVIEW: Approve copies into the Drive ready folder: for a story reel, its whole
          set of channel folders (video, no-music copy, cover, post, credits); for
          older drafts, the 9:16 master, cover and caption. A face on camera needs
          consent first.
DEPENDENCIES: studio.db, studio.config
USAGE: approve(slug)
NOTES: The source tree is not modified. Ready is a new folder under the SNS edit dir.
"""
from __future__ import annotations

import shutil
from datetime import date
from pathlib import Path

from studio.config import READY
from studio.db import connect


def _row(slug: str):
    """The draft, by its own name or the reel's: a reel is kept as "story-<slug>", and an API caller often sends <slug>.
    25 Dec 2026: reject answered "rejected" for a name no draft had, and the reel went on waiting for its review."""
    with connect() as con:
        row = next((r for name in (slug, f"story-{slug}") if (r := con.execute("SELECT * FROM drafts WHERE slug = ?", (name,)).fetchone())), None)
    if not row:
        raise SystemExit(f"no draft {slug}")
    return row


def list_drafts() -> list[dict]:
    with connect() as con:
        rows = con.execute("SELECT slug, recipe, status, faces, consent, notes, render_natural, render_scored FROM drafts ORDER BY id").fetchall()
    return [dict(row) for row in rows]


def set_note(slug: str, status: str, note: str) -> None:
    slug = _row(slug)["slug"]
    with connect() as con:
        con.execute("UPDATE drafts SET status = ?, notes = ? WHERE slug = ?", (status, note, slug))


# One-tap reasons in the review queue (BL-111): a short key each, so learning and Check count them, not free text.
# 30 Nov 2026: "wrong-words" (the words do not fit the picture). "wrong-clip" and "repeats" also steer the picker
# (studio.novelty: a wrong clip stays out of its theme for 60 days, a repeat counts as capped for 30).
REASONS = ("weak-hook", "wrong-clip", "repeats", "wrong-words")


def reject(slug: str, note: str = "", reason: str | None = None, look: str | None = None) -> dict:
    """Send a reel back: the draft's status and note as before, plus one row in rejections with the reason (one of
    REASONS, or none for a note only) and the reel's look, so Check can show why reels go back and learning can use it."""
    from datetime import datetime

    if reason is not None and reason not in REASONS:
        raise ValueError(f"reason: one of {', '.join(REASONS)}")
    note, slug = (note or "").strip()[:500], _row(slug)["slug"]
    at = datetime.now().astimezone().isoformat(timespec="seconds")
    with connect() as con:
        con.execute("UPDATE drafts SET status = ?, notes = ? WHERE slug = ?", ("rejected", note, slug))
        con.execute("INSERT INTO rejections (slug, reason, note, look, at) VALUES (?, ?, ?, ?, ?)", (slug, reason, note, look, at))
    return {"slug": slug, "reason": reason, "note": note, "at": at}


def reasons(days: int = 30, now=None) -> dict:
    """Why reels were sent back in the last `days`: a count per reason ("note" = a note with no reason), the total,
    a count per look, and the newest five with their notes. Read-only."""
    from datetime import datetime, timedelta

    now = now or datetime.now().astimezone()
    cut = now - timedelta(days=max(1, int(days)))
    with connect() as con:
        rows = [dict(r) for r in con.execute("SELECT slug, reason, note, look, at FROM rejections ORDER BY at DESC, id DESC")]

    def moment(s):  # stored with their zone offset: compared as moments, not as text
        try:
            d = datetime.fromisoformat(s)
            return d if d.tzinfo else d.replace(tzinfo=now.tzinfo)
        except (TypeError, ValueError):
            return None

    rows = [r for r in rows if (m := moment(r["at"])) and m >= cut]
    by = {k: 0 for k in (*REASONS, "note")}
    looks: dict = {}
    for r in rows:
        by[r["reason"] if r["reason"] in REASONS else "note"] += 1
        if r["look"]:
            looks[r["look"]] = looks.get(r["look"], 0) + 1
    return {"days": int(days), "total": len(rows), "by": by, "looks": looks, "recent": rows[:5]}


def consent(slug: str) -> None:
    slug = _row(slug)["slug"]
    with connect() as con:
        con.execute("UPDATE drafts SET consent = 1 WHERE slug = ?", (slug,))


def _blurred(slug: str) -> bool:
    """A reel rendered with Blur faces needs no consent tick: the face is not recognisable."""
    from studio.projects import load

    name = slug[len("story-"):] if slug.startswith("story-") else slug
    project = load(name)
    return bool(project and project.get("blurFaces"))


def _copy_readable(src, dst):
    """Copy one file into the ready folder; one Google Drive has locked for good (12 Nov: not even readable) is left out
    with a note instead of failing the approval. That network's post then shows in Needs a look if it lacks the file."""
    try:
        return shutil.copy2(src, dst)
    except PermissionError as err:
        print(f"NOTE {Path(src).parent.name}: {Path(src).name} could not be read ({err.strerror or err}); left out of ready", flush=True)
        return dst


def approve(slug: str, copy: bool = True) -> Path:
    """Approve a draft and copy its files to the ready folder (returned). copy=False approves at once and leaves the copy
    to copy_ready: posting reads the reel's own files, never this folder, so nothing waits for Drive."""
    row = _row(slug)
    slug = row["slug"]
    if row["faces"] and not row["consent"] and not _blurred(slug):
        raise SystemExit("faces on camera: tick consent before approve, or turn on Blur faces and render again")
    if not Path(row["render_natural"] or "").is_file():
        raise SystemExit("natural master is not rendered yet")
    folder = copy_ready(slug) if copy else _ready_folder(slug)
    with connect() as con:
        con.execute("UPDATE drafts SET status = 'approved' WHERE slug = ?", (slug,))
    return folder


def _ready_folder(slug: str) -> Path:
    from studio.reels import DRAFTS

    bare = slug[len("story-"):] if slug.startswith("story-") else ""
    return READY / f"{date.today().strftime('%Y%m%d')}_{bare if bare and (DRAFTS / bare).is_dir() else slug}"


def copy_ready(slug: str) -> Path:
    row = _row(slug)
    slug = row["slug"]
    folder = _ready_folder(slug)
    natural = Path(row["render_natural"] or "")
    if slug.startswith("story-"):
        from studio.reels import DRAFTS

        drafts = DRAFTS / slug[len("story-"):]
        if drafts.is_dir():
            # One folder per network, ready to post: video(s), cover, post text, credits.
            shutil.copytree(drafts, folder, dirs_exist_ok=True, ignore=shutil.ignore_patterns("desktop.ini", "*.old-*"), copy_function=_copy_readable)
            return folder
    folder.mkdir(parents=True, exist_ok=True)
    shutil.copy2(natural, folder / f"{slug}_9x16.mp4")
    if row["render_scored"] and Path(row["render_scored"]).exists():
        shutil.copy2(row["render_scored"], folder / f"{slug}_9x16_scored.mp4")
    if row["cover"] and Path(row["cover"]).exists():
        shutil.copy2(row["cover"], folder / "cover.jpg")
    if row["caption_txt"] and Path(row["caption_txt"]).exists():
        shutil.copy2(row["caption_txt"], folder / "caption.txt")
    return folder
