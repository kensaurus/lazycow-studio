"""
FILE: py/studio/posting.py
PURPOSE: The posting log: what is planned, what is scheduled, what went out, and where.
OVERVIEW: One `posts` table in the catalog. YouTube rows are written by studio.youtube
          when it uploads. Every other network is posted by a person: the studio keeps a
          planned time (the reminder), and "Mark posted" stores the live link.
          `skip(slug)` marks a reel "not to be posted" (network "all", status "skipped").
          `ics()` turns a plan into a calendar reminder file. `requeue` / `retry_of`: a studio-sent post that failed on
          a passing error waits in the queue for another try (studio.publish BL-156).
          `stop_from(day)`: every booking from a day on taken back (dry run first), `stopped(id, day)` for one
          taken back on the network by hand or by the Chrome helper.
DEPENDENCIES: studio.db
USAGE: python -m studio posts list | plan SLUG NETWORK --at 2026-11-08T19:00 |
       done ID --url URL | drop ID | ics ID | stop --from 2026-11-30 [--networks x,youtube] [--dry-run]
NOTES: Times are stored with their offset (with_offset: a bare time is this PC's, kept in STUDIO_TZ); readers
       still take an older bare one as this PC's time (aware). Only planned rows can be
       dropped; a posted or scheduled row stays as the record of what went out.
"""
from __future__ import annotations

import re
from datetime import datetime, timedelta, timezone

from studio.db import connect

NETWORKS = ("youtube", "instagram", "instagram-story", "photo-story", "threads", "facebook", "tiktok", "x", "linkedin", "gbp", "line-voom", "line-oa", "pinterest", "bluesky", "xiaohongshu", "kensaurus", "zenn", "note")

POSTS_SQL = """
CREATE TABLE IF NOT EXISTS posts (
  id INTEGER PRIMARY KEY,
  slug TEXT NOT NULL,
  network TEXT NOT NULL,
  status TEXT NOT NULL,          -- planned | scheduled | queued | posted | missing | failed | replaced | dropped | skipped
  at TEXT,                       -- planned or scheduled time (local ISO), or when it went out
  remote_id TEXT,
  url TEXT,
  note TEXT,
  created TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
);
CREATE INDEX IF NOT EXISTS posts_slug ON posts(slug, network);
"""


def _ready(con) -> None:
    con.executescript(POSTS_SQL)
    # seen_at: when the post was seen live on the network (studio.live); empty = not confirmed yet.
    if "seen_at" not in {r[1] for r in con.execute("PRAGMA table_info(posts)")}:
        con.execute("ALTER TABLE posts ADD COLUMN seen_at TEXT")


def audience_tz():
    """The audience's time zone (STUDIO_TZ, the same setting as server/review.mjs AUDIENCE_TZ), or None when unset.
    Without Python's time-zone database (Windows without tzdata) a zone that never moves its clocks still works."""
    import os

    name = os.environ.get("STUDIO_TZ", "").strip()
    if not name:
        return None
    try:
        from zoneinfo import ZoneInfo

        return ZoneInfo(name)
    except Exception:  # noqa: BLE001 - no tz database here, or not a zone name
        from studio.vlog import zone_hours

        h = zone_hours(name)
        return timezone(timedelta(hours=h)) if h is not None else None


def with_offset(at: str | None) -> str | None:
    """A time with its UTC offset. A bare "2026-11-10T18:00" is this computer's local time (the page reads it so too)
    and is stored in the audience's zone (STUDIO_TZ, e.g. 19:00+09:00 when this PC is at +08:00), the same moment;
    a time that has its offset keeps it. BL-060: a bare time stored as it came is read differently once the PC
    changes zone (YouTube autumn-1108-3, "2026-11-27T18:00", written 10 Nov at +08:00)."""
    if not at:
        return at
    try:
        t = datetime.fromisoformat(at.replace("Z", "+00:00"))
    except ValueError:
        return at
    if t.tzinfo is None:
        t = t.astimezone()
        aud = audience_tz()
        if aud is not None:
            t = t.astimezone(aud)
    return t.isoformat(timespec="minutes")


def aware(at: str | None) -> datetime | None:
    """A stored time as a moment, for readers: an offset is kept; a bare (older) one is this PC's local time; junk is None."""
    if not at:
        return None
    try:
        t = datetime.fromisoformat(str(at).replace("Z", "+00:00"))
    except ValueError:
        return None
    return t if t.tzinfo else t.astimezone()


def record(slug: str, network: str, status: str, at: str | None = None, remote_id: str | None = None, url: str | None = None, note: str = "") -> int:
    at = with_offset(at)
    with connect() as con:
        _ready(con)
        cur = con.execute("INSERT INTO posts (slug, network, status, at, remote_id, url, note) VALUES (?, ?, ?, ?, ?, ?, ?)",
                          (slug, network, status, at, remote_id, url, note))
        return int(cur.lastrowid)


def posts() -> list[dict]:
    with connect() as con:
        _ready(con)
        return [dict(r) for r in con.execute("SELECT * FROM posts ORDER BY COALESCE(at, created) DESC, id DESC")]


def _check_time(at: str) -> str:
    return datetime.fromisoformat(at).isoformat(timespec="minutes")


def plan(slug: str, network: str, at: str, note: str = "") -> int:
    if network not in NETWORKS:
        raise ValueError(f"network: one of {', '.join(NETWORKS)}")
    return record(slug, network, "planned", _check_time(at), note=note)


def _went_out_at(row_status: str, row_at: str | None, at: str | None) -> str:
    """When a post went out: the time given; else its scheduled time if that has passed (it went out by
    itself then, and "Mark posted" is pressed later); else now. Keeps the posting hour honest for learning."""
    if at:
        return _check_time(at)
    if row_status == "scheduled" and row_at:
        try:
            when = datetime.fromisoformat(row_at)
            now = datetime.now(when.tzinfo) if when.tzinfo else datetime.now()
            if when <= now:
                return row_at
        except ValueError:
            pass
    return datetime.now().isoformat(timespec="minutes")


def done(post_id: int, url: str = "", at: str | None = None) -> None:
    if url and not url.startswith("https://"):
        raise ValueError("the link must start with https://")
    with connect() as con:
        _ready(con)
        row = con.execute("SELECT status, at FROM posts WHERE id = ?", (post_id,)).fetchone()
        if not row:
            raise KeyError(post_id)
        con.execute("UPDATE posts SET status = 'posted', url = COALESCE(NULLIF(?, ''), url), at = ? WHERE id = ?",
                    (url, with_offset(_went_out_at(row["status"], row["at"], at)), post_id))


def link(post_id: int, url: str) -> None:
    """Add or fix the link to a post that is out (or booked), without touching its time or state."""
    if not url.startswith("https://"):
        raise ValueError("the link must start with https://")
    with connect() as con:
        _ready(con)
        row = con.execute("SELECT status FROM posts WHERE id = ?", (post_id,)).fetchone()
        if not row:
            raise KeyError(post_id)
        con.execute("UPDATE posts SET url = ? WHERE id = ?", (url, post_id))


def booked(post_id: int, url: str = "", at: str | None = None) -> None:
    """Scheduled in the network's own tool (Business Suite, TikTok, LinkedIn): it will go out by itself at `at`."""
    if url and not url.startswith("https://"):
        raise ValueError("the link must start with https://")
    with connect() as con:
        _ready(con)
        row = con.execute("SELECT status, at FROM posts WHERE id = ?", (post_id,)).fetchone()
        if not row:
            raise KeyError(post_id)
        if row["status"] == "posted":
            raise ValueError("this one already went out")
        con.execute("UPDATE posts SET status = 'scheduled', url = COALESCE(NULLIF(?, ''), url), at = ? WHERE id = ?",
                    (url, with_offset(_check_time(at) if at else row["at"]), post_id))


def move(post_id: int, at: str) -> str:
    """Move a booking the studio holds itself (queued: the studio sends it; planned: a reminder) to another time.
    A booking already on a network is moved there, not here. One post per network per day still holds, except that an
    explainer (ex-*) has a slot of its own beside the day's reel (server/helper.mjs explainerHour, 27 Nov 2026)."""
    when = datetime.fromisoformat(with_offset(at))
    if when.timestamp() < datetime.now(timezone.utc).timestamp() + 15 * 60:
        raise ValueError("pick a time at least 15 minutes from now")
    with connect() as con:
        _ready(con)
        row = con.execute("SELECT status, network, slug FROM posts WHERE id = ?", (post_id,)).fetchone()
        if not row:
            raise KeyError(post_id)
        if row["status"] not in ("queued", "planned"):
            raise ValueError("this one is booked on the network itself: move it there (only posts the studio sends, and reminders, move here)")
        explainer = str(row["slug"] or "").startswith("ex-")
        for other in con.execute("SELECT at, slug FROM posts WHERE network = ? AND id != ? AND status IN ('scheduled', 'queued', 'planned') AND at IS NOT NULL",
                                 (row["network"], post_id)):
            if str(other["slug"] or "").startswith("ex-") != explainer:
                continue  # a reel and an explainer may share a day
            try:
                o = datetime.fromisoformat(with_offset(other["at"]))
            except ValueError:
                continue
            if o.astimezone(when.tzinfo).date() == when.date():
                name = {"x": "X", "gbp": "Google Maps", "line-oa": "LINE", "youtube": "YouTube", "tiktok": "TikTok", "linkedin": "LinkedIn",
                        "facebook": "Facebook", "bluesky": "Bluesky", "threads": "Threads", "pinterest": "Pinterest"}.get(row["network"], row["network"])
                raise ValueError(f"{name} already has a post that day (one a day)")
        stored = when.isoformat(timespec="minutes")
        con.execute("UPDATE posts SET at = ? WHERE id = ?", (stored, post_id))
    return stored


def retire(post_id: int) -> None:
    """Make room for a new booking of the same reel: a planned, queued or failed row is removed (as drop); a missing
    one (studio.live: not seen after its time) stays as history, "replaced", so the log keeps what happened."""
    with connect() as con:
        _ready(con)
        row = con.execute("SELECT status, note FROM posts WHERE id = ?", (post_id,)).fetchone()
    if row and row["status"] == "missing":
        note = (row["note"] or "").strip()
        settle(post_id, "replaced", note=(note + " · " if note else "") + "booked again")
        return
    drop(post_id)


def drop(post_id: int) -> None:
    with connect() as con:
        _ready(con)
        row = con.execute("SELECT status FROM posts WHERE id = ?", (post_id,)).fetchone()
        if not row:
            raise KeyError(post_id)
        if row["status"] not in ("planned", "queued", "failed"):
            raise ValueError("only a planned post can be removed; this one already went out")
        con.execute("DELETE FROM posts WHERE id = ? AND status IN ('planned', 'queued', 'failed')", (post_id,))


def queue(slug: str, network: str, at: str) -> int:
    """The studio itself posts this at `at` (a connected network that cannot hold a schedule, e.g. Bluesky)."""
    if network not in NETWORKS:
        raise ValueError(f"network: one of {', '.join(NETWORKS)}")
    return record(slug, network, "queued", _check_time(at))


def due(now: datetime | None = None) -> list[dict]:
    """Queued rows whose time has come. Times carry their offset; a naive one is this PC's zone."""
    now = now or datetime.now(timezone.utc).astimezone()
    out = []
    for r in posts():
        if r["status"] != "queued" or not r["at"]:
            continue
        at = datetime.fromisoformat(r["at"])
        if at.tzinfo is None:
            at = at.astimezone()
        if at <= now:
            out.append(r)
    return out


def settle(post_id: int, status: str, url: str = "", remote_id: str = "", note: str = "") -> None:
    """What happened to a post the studio sent: posted, scheduled (the network holds it) or failed (note says why).
    "dropped": a booking taken back on the network with no replacement (publish.unbook); the row stays as history."""
    if status not in ("posted", "scheduled", "failed", "replaced", "missing", "dropped"):
        raise ValueError("status: posted, scheduled, failed, replaced, missing or dropped")
    with connect() as con:
        _ready(con)
        con.execute("UPDATE posts SET status = ?, url = COALESCE(NULLIF(?, ''), url), remote_id = COALESCE(NULLIF(?, ''), remote_id), note = ? WHERE id = ?",
                    (status, url, remote_id, note, post_id))


RETRY_NOTE = re.compile(r"^retry (\d+)/(\d+) after (\S+?): ")


def retry_of(note: str | None) -> tuple[int, datetime | None] | None:
    """(tries so far, when the next one is due) of a queued post that failed on a passing error and waits for another
    try (studio.publish BL-156), from its note "retry 1/2 after 2026-11-27T19:05+09:00: <why>"; None for any other."""
    m = RETRY_NOTE.match(note or "")
    if not m:
        return None
    try:
        after = datetime.fromisoformat(m.group(3))
    except ValueError:
        return int(m.group(1)), None
    return int(m.group(1)), after if after.tzinfo else after.astimezone()


def requeue(post_id: int, tries: int, of: int, after: datetime, why: str) -> None:
    """Back in the queue for another try after `after`, at the same booked time (a Story stays matched to its YouTube
    booking), the reason kept in the note so the Posting page says what happened."""
    note = f"retry {tries}/{of} after {after.isoformat(timespec='minutes')}: {why}"[:400]
    with connect() as con:
        _ready(con)
        con.execute("UPDATE posts SET status = 'queued', note = ? WHERE id = ?", (note, post_id))


# ---------- stopping every booking from a day on (29 Nov 2026, the owner: "stop the scheduled tasks from tomorrow
# onwards — a good test to make sure all stop functions work in the console via UI/UX") ----------
STOP_OWN = ("planned", "queued", "failed")   # the studio's own rows: removed, as drop() does
STOP_HELPER = ("x", "tiktok")                # taken back in your Chrome (server/helper.mjs UNSCHEDULERS)
# Networks whose bookings nothing in the studio can take back yet (BL-021): where a person removes them, and how.
# A row is marked "dropped" only once the person says it is done there (stopped()).
STOP_BY_HAND = {
    "pinterest": ("https://www.pinterest.com/", "Profile › Created › Scheduled Pins › the pin's ⋯ › Delete"),
    "linkedin": ("https://www.linkedin.com/company/{linkedin}/admin/page-posts/published/", "Page admin › Posts › View scheduled posts › the post's ⋯ › Delete"),
    "gbp": ("https://business.google.com/posts/l/{gbp}", "Google Business Profile › Updates › Scheduled › the update's ⋮ › Delete"),
    "line-oa": ("https://manager.line.biz/", "LINE Official Account Manager › the account › Messages › Scheduled (予約済み) › Delete"),
    "line-voom": ("https://manager.line.biz/", "LINE Official Account Manager › the account › VOOM › Scheduled › Delete"),
    "instagram": ("https://business.facebook.com/latest/content_calendar", "Meta Business Suite › Planner › the post › ⋯ › Delete"),
    "threads": ("https://www.threads.com/", "Threads › Profile › Scheduled › Delete"),
    "youtube": ("https://studio.youtube.com/", "YouTube Studio › Content › the Short › Visibility › Private (no schedule)"),
    "facebook": ("https://business.facebook.com/latest/content_calendar", "Meta Business Suite › Planner › the reel › ⋯ › Delete"),
}


def _stop_place(network: str) -> tuple[str, str]:
    """(link, steps) where a person removes a booking on `network` by hand."""
    import os

    url, steps = STOP_BY_HAND.get(network, ("", f"Remove it on {network} itself"))
    li = re.sub(r"\D", "", os.environ.get("STUDIO_LINKEDIN_PAGE", ""))
    gbp = re.sub(r"\D", "", os.environ.get("STUDIO_GBP_LOCATION", ""))
    if "{linkedin}" in url and not li:
        url = "https://www.linkedin.com/feed/"
    if "{gbp}" in url and not gbp:
        url = "https://business.google.com/"
    return url.format(linkedin=li, gbp=gbp), steps


def stop_start(since: str, now: datetime | None = None) -> datetime:
    """The moment stopping starts: the beginning of `since` (YYYY-MM-DD, or a full time) in the audience's zone (STUDIO_TZ,
    else this PC's), never before now: what is already out, or going out this minute, is never touched."""
    now = now or datetime.now(timezone.utc)
    s = str(since or "").strip()
    if not re.fullmatch(r"\d{4}-\d\d-\d\d(T\d\d:\d\d(:\d\d)?([+-]\d\d:\d\d|Z)?)?", s):
        raise ValueError("from: a day, YYYY-MM-DD")
    t = datetime.fromisoformat(s.replace("Z", "+00:00"))
    if t.tzinfo is None:
        t = t.replace(tzinfo=audience_tz() or datetime.now().astimezone().tzinfo)
    return max(t, now.astimezone(t.tzinfo))


def stop_how(row: dict) -> str:
    """How one booking is taken back: drop (the studio's own: removed), youtube (made private with no publish time, kept),
    facebook (publish.unbook), helper (your Chrome, X and TikTok) or by-hand (BL-021: nothing can take it back yet)."""
    if row["status"] in STOP_OWN:
        return "drop"
    net = row["network"]
    if net == "youtube" and row.get("remote_id"):
        return "youtube"
    if net == "facebook" and row.get("remote_id"):
        return "facebook"
    if net in STOP_HELPER:
        return "helper"
    return "by-hand"


HELD = ("planned", "queued", "scheduled", "posted")  # what counts toward a week's posts (server/helper.mjs HOLDS)


def _week(at) -> str:
    """The Monday of the week a booking falls in, in the audience's zone (server/helper.mjs weekOf)."""
    t = aware(at)
    tz = audience_tz()
    day = (t.astimezone(tz) if tz else t).date()
    return (day - timedelta(days=day.weekday())).isoformat()


def over_cap_ids(per_week: int, rows: list[dict] | None = None) -> set[int]:
    """The bookings past `per_week` on their network in their week (Monday to Sunday, audience zone): the earliest
    `per_week` held ones are kept (what went out counts first), the later ones are over. Every network counts alone,
    as the posting plan does (helper.mjs planWeek perWeek); "all" rows are not bookings."""
    per_week = max(1, int(per_week))
    seen: dict[tuple[str, str], int] = {}
    over = set()
    held = [r for r in (rows if rows is not None else posts()) if r["status"] in HELD and r["network"] != "all" and aware(r["at"])]
    for r in sorted(held, key=lambda x: (aware(x["at"]), x["id"])):
        k = (r["network"], _week(r["at"]))
        seen[k] = seen.get(k, 0) + 1
        if seen[k] > per_week:
            over.add(int(r["id"]))
    return over


def stop_rows(since: str, networks: list[str] | None = None, now: datetime | None = None, slugs: list[str] | None = None,
              over_cap: int | None = None) -> list[dict]:
    """Every booking from `since` on that has not gone out (planned, queued, failed, scheduled), oldest first, each with
    how it is taken back (stop_how) and, for by-hand ones, the link and the steps. slugs: only these reels' bookings
    ("story-" or not), e.g. a reel found to show the wrong place after it was booked. over_cap: only the bookings past
    that many a week on their network (over_cap_ids), e.g. after the weekly limit went down."""
    start = stop_start(since, now)
    nets = set(networks or [])
    only = {str(s).removeprefix("story-") for s in slugs or []}
    unknown = nets - set(NETWORKS)
    if unknown:
        raise ValueError(f"networks: one of {', '.join(NETWORKS)} (not {', '.join(sorted(unknown))})")
    out = []
    every = posts()
    over = over_cap_ids(over_cap, every) if over_cap else None
    for r in every:
        if r["network"] == "all" or r["status"] not in STOP_OWN + ("scheduled",) or (nets and r["network"] not in nets):
            continue
        if only and str(r["slug"]).removeprefix("story-") not in only:
            continue
        if over is not None and int(r["id"]) not in over:
            continue
        when = aware(r["at"])
        if not when or when < start:
            continue
        how = stop_how(r)
        one = {"id": r["id"], "slug": r["slug"], "network": r["network"], "at": r["at"], "status": r["status"], "how": how,
               "remote_id": r.get("remote_id") or ""}
        if how == "by-hand":
            one["url"], one["steps"] = _stop_place(r["network"])
        out.append(one)
    out.sort(key=lambda x: (aware(x["at"]), x["id"]))
    return out


def stop_note(since: str, how: str, old: str | None = None) -> str:
    """The note a stopped booking keeps: "stopped from 2026-11-30" and how, after what it said before."""
    day = str(since)[:10]
    old = (old or "").strip()
    return ((old + " · ") if old else "") + f"stopped from {day}" + (f" ({how})" if how else "")


def stopped(post_id: int, since: str, how: str = "removed by hand") -> dict:
    """A booking taken back on the network (by hand, or by the Chrome helper): "dropped", with a note saying from when;
    the row stays as history. One the studio holds itself (planned, queued, failed) is removed as drop() does."""
    with connect() as con:
        _ready(con)
        row = con.execute("SELECT * FROM posts WHERE id = ?", (post_id,)).fetchone()
    if not row:
        raise KeyError(post_id)
    if row["status"] in STOP_OWN:
        drop(post_id)
        return {"id": post_id, "status": "removed"}
    if row["status"] == "dropped":
        return {"id": post_id, "status": "dropped", "already": True}  # a second tick changes nothing
    if row["status"] != "scheduled":
        raise ValueError(f"booking {post_id} is {row['status']}: only one that has not gone out can be stopped")
    settle(post_id, "dropped", note=stop_note(since, how, row["note"]))
    return {"id": post_id, "status": "dropped"}


def stop_from(since: str, networks: list[str] | None = None, dry_run: bool = True, on_step=None, slugs: list[str] | None = None,
              over_cap: int | None = None) -> dict:
    """Stop every booking from `since` on. dry_run: only says what would happen, per row and in counts by how.
    A real run takes back what the studio can itself, one row at a time (a failure is kept on its row and the rest go on):
      drop      the studio's own rows (planned, queued, failed) are removed, as drop() does (a photo Story through
                stills.unschedule_story, so its set can be booked again);
      youtube   the Short is made private with no publish time on YouTube (youtube.unschedule; never deleted), the row
                "dropped" with the note "stopped from <day>";
      facebook  publish.unbook (deleted on Facebook, the row "dropped").
    helper rows (X, TikTok) are left for the server's Chrome helper queue, which calls stopped() after each one;
    by-hand rows are left as they are until the person says each is done there (stopped())."""
    rows = stop_rows(since, networks, slugs=slugs, over_cap=over_cap)
    counts: dict[str, int] = {}
    for r in rows:
        counts[r["how"]] = counts.get(r["how"], 0) + 1
    day = stop_start(since).date().isoformat() if len(str(since)) > 10 else str(since)[:10]
    out = {"from": day, "start": stop_start(since).isoformat(timespec="minutes"), "dryRun": bool(dry_run), "total": len(rows),
           "counts": counts, "rows": rows, **({"overCap": int(over_cap)} if over_cap else {})}
    if dry_run:
        return out
    done = failed = 0
    mine = [r for r in rows if r["how"] in ("drop", "youtube", "facebook")]
    for i, r in enumerate(mine, 1):
        if on_step:
            on_step(i, len(mine), f"{r['how']}: {r['network']} {r['slug']}")
        try:
            r["result"] = _stop_one(r, day)
            r["done"] = True
            done += 1
        except Exception as err:  # noqa: BLE001 - one refusal must not stop the rest
            r["done"], r["error"] = False, str(err).splitlines()[0][:300] if str(err) else type(err).__name__
            failed += 1
    out.update(done=done, failed=failed, left={"helper": [r for r in rows if r["how"] == "helper"], "by-hand": [r for r in rows if r["how"] == "by-hand"]})
    return out


def _stop_one(r: dict, day: str) -> str:
    if r["how"] == "drop":
        if r["network"] == "photo-story" and r["status"] == "queued":
            from studio import stills

            try:
                stills.unschedule_story(r["slug"])  # clears the set's storyQueued as well
                return "removed"
            except (ValueError, FileNotFoundError):
                pass  # the set is gone: the row alone is removed
        drop(int(r["id"]))
        return "removed"
    if r["how"] == "youtube":
        from studio import youtube

        got = youtube.unschedule(str(r["remote_id"]))
        with connect() as con:
            _ready(con)
            old = con.execute("SELECT note FROM posts WHERE id = ?", (r["id"],)).fetchone()
        settle(int(r["id"]), "dropped", note=stop_note(day, "kept private on YouTube, no publish time", old["note"] if old else ""))
        return f"private on YouTube (was {got.get('was') or 'already off its schedule'})"
    if r["how"] == "facebook":
        from studio import publish

        publish.unbook(int(r["id"]), why=f"stopped from {day}")
        return "taken off Facebook"
    raise ValueError(f"{r['how']} is not taken back here")


def skip(slug: str, on: bool = True) -> None:
    """Not to be posted: one row (network "all", status "skipped"). Off removes it. Stored under the reel's own slug: a
    review slug ("story-<slug>") is read as the reel (30 Nov 2026: three Skip rows written as story-… were never read by
    Plan posts, which matches the bare slug, so two pulled reels could have been booked again)."""
    slug = slug.removeprefix("story-")
    with connect() as con:
        _ready(con)
        con.execute("DELETE FROM posts WHERE slug IN (?, ?) AND network = 'all' AND status = 'skipped'", (slug, "story-" + slug))
        if on:
            con.execute("INSERT INTO posts (slug, network, status, at) VALUES (?, 'all', 'skipped', ?)",
                        (slug, datetime.now().isoformat(timespec="minutes")))


def _esc(text: str) -> str:
    return text.replace("\\", "\\\\").replace(";", "\\;").replace(",", "\\,").replace("\n", "\\n")


def ics(post_id: int) -> str:
    """A calendar reminder for one planned post (Outlook, Google Calendar import, phone)."""
    row = next((p for p in posts() if p["id"] == post_id), None)
    if not row or not row["at"]:
        raise KeyError(post_id)
    start = datetime.fromisoformat(row["at"])
    if start.tzinfo is None:
        start = start.astimezone()
    start = start.astimezone(timezone.utc)
    end = start + timedelta(minutes=15)
    fmt = "%Y%m%dT%H%M%SZ"
    stamp = datetime.now(timezone.utc).strftime(fmt)
    title = f"Post {row['slug']} on {row['network']}"
    from studio.config import RANCH, RANCH_BRAND, READY, STUDIO_NAME

    drive = RANCH_BRAND.get("driveFolder") if RANCH else None
    where = f"Drive {drive} › ready" if drive else str(READY)
    uid = (RANCH and RANCH_BRAND.get("calendarUid")) or "lazycow-post"
    body = f"Files and post text: {where} › {row['slug']} › {row['network']}. Then press Mark posted in Lazycow Studio."
    return "\r\n".join([
        "BEGIN:VCALENDAR", "VERSION:2.0", f"PRODID:-//{STUDIO_NAME}//posting plan//EN", "BEGIN:VEVENT",
        f"UID:{uid}-{row['id']}@studio.local", f"DTSTAMP:{stamp}", f"DTSTART:{start.strftime(fmt)}", f"DTEND:{end.strftime(fmt)}",
        f"SUMMARY:{_esc(title)}", f"DESCRIPTION:{_esc(body)}",
        "BEGIN:VALARM", "ACTION:DISPLAY", f"DESCRIPTION:{_esc(title)}", "TRIGGER:-PT10M", "END:VALARM",
        "END:VEVENT", "END:VCALENDAR", "",
    ])
