"""
FILE: py/studio/review_actions.py
PURPOSE: Approve, reject, consent, re-roll a draft, and take a yes or a no back.
OVERVIEW: Approve copies into the Drive ready folder: for a story reel, its whole
          set of channel folders (video, no-music copy, cover, post, credits); for
          older drafts, the 9:16 master, cover and caption. A face on camera needs
          consent first.
DEPENDENCIES: studio.db, studio.config
USAGE: approve(slug) · undecide(slug) · python -m studio.review_actions undecide  (request JSON on stdin: {"slug"})
NOTES: The source tree is not modified. Ready is a new folder under the SNS edit dir.
"""
from __future__ import annotations

import os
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
    from studio.posting import booked_ahead

    # Sent back after it was booked: what the networks hold goes out all the same, so the days are said here.
    return {"slug": slug, "reason": reason, "note": note, "at": at, "booked": booked_ahead(slug)}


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


def _same(a: Path, b: Path) -> bool:
    """Is it the same video? One file under two names (a link) answers at once; otherwise every byte is compared."""
    import filecmp

    try:
        return os.path.samefile(a, b) or (a.stat().st_size == b.stat().st_size and filecmp.cmp(a, b, shallow=False))
    except OSError:
        return False


def _drop(old: Path) -> None:
    try:
        old.unlink(missing_ok=True)
    except OSError as err:
        print(f"NOTE {old.name}: the older video in {old.parent.name} could not be removed ({err.strerror or err})", flush=True)


def _ready_copy(drafts: Path, folder: Path) -> None:
    """A reel's files for a person to post by hand: each different video once, in the folder itself; one folder per network
    with its cover, post text and credits; README.txt says which video each network gets. The drafts folder holds the video
    once per network, which costs nothing where links work, but on Google Drive every copy is a whole one: 295 GB for 91 GB
    of videos on 1 Jan 2027. Two different videos of one name (an old draft) stay in their network's folder."""
    kept: list[tuple[Path, str]] = []  # (the draft, where it is in the ready folder)
    which: dict[str, list[str]] = {}
    for src in sorted(p for p in drafts.rglob("*") if p.is_file()):
        rel = src.relative_to(drafts)
        if src.name == "desktop.ini" or ".old-" in src.name:
            continue
        place = rel.as_posix()
        if src.suffix.lower() == ".mp4":
            seen = next((at for one, at in kept if _same(src, one)), None)
            if not seen and src.name not in {at for _, at in kept}:
                place = src.name
            which.setdefault(rel.parts[0], []).append(seen or place)
            if (seen or place) != rel.as_posix():  # approved earlier the same day: that video lay here, and would be the old one
                _drop(folder / rel)
            if seen:
                continue
            kept.append((src, place))
        (folder / place).parent.mkdir(parents=True, exist_ok=True)
        _copy_readable(src, folder / place)
    if which:
        (folder / "README.txt").write_text("Each video is here once. A network's folder has its cover and its words.\n動画はここに1本ずつ。カバーと文章は、各ネットワークのフォルダにあります。\n\n"
                                           + "".join(f"{net}: {', '.join(files)}\n" for net, files in which.items()), encoding="utf-8")


def approve(slug: str, copy: bool = True) -> Path:
    """Approve a draft and copy its files to the ready folder (returned). copy=False approves at once and leaves the copy
    to copy_ready: posting reads the reel's own files, never this folder, so nothing waits for Drive."""
    row = _row(slug)
    slug = row["slug"]
    if row["faces"] and not row["consent"] and not _blurred(slug):
        raise SystemExit("faces on camera: tick consent before approve, or turn on Blur faces and render again")
    if not Path(row["render_natural"] or "").is_file():
        raise SystemExit("this video is not rendered yet: press Render, then approve it")
    folder = copy_ready(slug) if copy else _ready_folder(slug)
    with connect() as con:
        con.execute("UPDATE drafts SET status = 'approved', notes = CASE WHEN notes = ? THEN '' ELSE notes END WHERE slug = ?", (TAKEN_BACK, slug))
    return folder


# The note of a video whose answer a person took back. The automatic approval leaves such a video to a person
# (server/review.mjs approveExplainers): else it would say yes again at its next look.
TAKEN_BACK = "answer taken back"


class Used(ValueError):
    """The approval was used already: the answer stays."""


def _used_by(row, rendered: float | None) -> str | None:
    """Why this booking keeps the yes from being taken back, as a sentence with the next step; None when it does not. A
    booking that holds an older render than the approved one was made with an earlier yes, so it keeps nothing."""
    from studio import networks
    from studio.posting import aware, in_doubt, sending_of

    if row["network"] == "all" or row["status"] in ("planned", "replaced", "dropped", "skipped"):
        return None
    name = networks.name(row["network"])
    if in_doubt(row):
        return f"{name} may have this video already, so the yes stays. Look there first, then say on the Posting page if it is there."
    if row["status"] == "failed":
        return None
    if row["status"] == "queued":  # the studio sends it at its time, and only while the video is approved
        return f"It is being sent to {name} right now, so the yes stays. Look again in a few minutes." if sending_of(row["note"]) else None
    made = aware(row["created"])
    if row["status"] == "posted":  # a reminder is made days before it goes out: the later of the two counts
        made = max((t for t in (made, aware(row["at"])) if t), default=None)
    if rendered and made and made.timestamp() + 60 < rendered:
        return None
    if row["status"] == "scheduled":
        return f"{name} has this video already and will show it at its time, so the yes stays. Take that booking off on the Posting page first, then take the yes back."
    return f"This video went out on {name} already, so the yes stays. To take it down, delete it on {name}."


def undecide(slug: str) -> dict:
    """Take back the yes or the no a person gave: the video waits for review again. Nothing on a network is touched. Refused
    (Used) once a booking used the yes. A no also loses its reason, so nothing is learned from it.
    {slug, was, status, waiting: the studio's own bookings that now wait for a new yes}."""
    from studio import networks

    row = _row(slug)
    slug, was = row["slug"], row["status"]
    if was not in ("approved", "rejected"):
        raise Used("There is no yes or no to take back: this video waits for your answer. Open it in Review.")
    master = Path(row["render_natural"] or "")
    made = master.is_file()
    status = "rendered" if made else "draft"
    bare = slug.removeprefix("story-")
    with connect() as con:
        # Written first: a send that begins now waits for this, then finds no approval (an error below undoes it).
        if con.execute("UPDATE drafts SET status = ?, notes = ? WHERE slug = ? AND status = ?", (status, TAKEN_BACK, slug, was)).rowcount != 1:
            raise Used("This video changed just now. Look at it again, then decide.")
        rows = con.execute("SELECT * FROM posts WHERE slug IN (?, ?) ORDER BY id DESC", (bare, slug)).fetchall()
        if was == "approved":
            why = next((w for r in rows if (w := _used_by(r, master.stat().st_mtime if made else None))), None)
            if why:
                raise Used(why)
        else:
            con.execute("DELETE FROM rejections WHERE id = (SELECT MAX(id) FROM rejections WHERE slug = ?)", (slug,))
    waiting = [{"id": r["id"], "network": r["network"], "name": networks.name(r["network"]), "at": r["at"]} for r in rows if r["status"] == "queued"]
    return {"slug": bare, "was": was, "status": status, "waiting": waiting}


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
            folder.mkdir(parents=True, exist_ok=True)
            _ready_copy(drafts, folder)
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


def main(argv: list[str] | None = None) -> int:
    import json
    import sys

    argv = sys.argv[1:] if argv is None else argv
    try:
        req = json.loads(sys.stdin.read() or "{}")
        if argv[:1] != ["undecide"] or not isinstance(req, dict) or not req.get("slug"):
            raise ValueError('usage: python -m studio.review_actions undecide, with {"slug"} on stdin')
        out = {"ok": True, "data": undecide(str(req["slug"]))}
    except Used as err:
        out = {"ok": False, "error": str(err), "code": "used", "status": 409}
    except SystemExit:  # _row: no such draft
        out = {"ok": False, "error": "There is no video with that name in Review. GET /api/drafts lists them.", "code": "not_found", "status": 404}
    except Exception as err:  # noqa: BLE001
        out = {"ok": False, "error": f"{type(err).__name__}: {err}", "code": "bug", "status": 500}
    sys.stdout.write("RESULT " + json.dumps(out, ensure_ascii=False, default=str) + "\n")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
