"""
FILE: py/studio/posting.py
PURPOSE: The posting log: what is planned, what is scheduled, what went out, and where.
OVERVIEW: One `posts` table in the catalog. YouTube rows are written by studio.youtube
          when it uploads. Every other network is posted by a person: the studio keeps a
          planned time (the reminder), and "Mark posted" stores the live link.
          `skip(slug)` marks a reel "not to be posted" (network "all", status "skipped").
          `ics()` turns a plan into a calendar reminder file, `calendar()` every booking into one (server/calendar.mjs). `requeue` / `retry_of`: a studio-sent post that failed on
          a passing error waits in the queue for another try (studio.publish BL-156).
          `stop_from(day)`: every booking from a day on taken back (dry run first), `stopped(id, day)` for one
          taken back on the network by hand or by the Chrome helper.
DEPENDENCIES: studio.db
USAGE: python -m studio posts list | plan SLUG NETWORK --at 2026-11-08T19:00 |
       done ID --url URL | drop ID | ics ID | stop --from 2026-11-30 [--networks x,youtube] [--dry-run]
NOTES: Times are stored with their offset (said: a bare time somebody gives is the audience's, STUDIO_TZ; with_offset:
       a bare clock reading is this PC's, kept in STUDIO_TZ); readers
       still take an older bare one as this PC's time (aware). Only planned rows can be
       dropped; a posted or scheduled row stays as the record of what went out.
"""
from __future__ import annotations

import re
from datetime import date, datetime, timedelta, timezone

from studio import networks as known_nets  # `networks` is an argument below
from studio.db import connect


def __getattr__(name: str):
    """NETWORKS: every network a booking may name, read when asked, since a plugin adds one (studio.networks)."""
    if name == "NETWORKS":
        return known_nets.ids()
    raise AttributeError(name)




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


def said(at: str | None) -> str | None:
    """A time a person or a program gave, with its offset: a bare "2026-11-10T18:00" is 18:00 on the audience's clock
    (STUDIO_TZ), as Settings shows it, whatever zone this computer is in; without that setting, this computer's. Only for
    times that come in: a clock read here (now) and an older bare row are this computer's (with_offset, aware)."""
    try:
        t = datetime.fromisoformat(str(at).replace("Z", "+00:00"))
    except ValueError:
        return at
    aud = audience_tz()
    return with_offset(at) if t.tzinfo or aud is None else t.replace(tzinfo=aud).isoformat(timespec="minutes")


def aware(at: str | None) -> datetime | None:
    """A stored time as a moment, for readers: an offset is kept; a bare (older) one is this PC's local time; junk is None."""
    if not at:
        return None
    try:
        t = datetime.fromisoformat(str(at).replace("Z", "+00:00"))
    except ValueError:
        return None
    return t if t.tzinfo else t.astimezone()


def day_of(at) -> date | None:
    """The audience's calendar day of a stored time (STUDIO_TZ, else this computer's own), whatever offset it is written in."""
    t = at if isinstance(at, datetime) else aware(at)
    return t.astimezone(audience_tz()).date() if t else None


def record(slug: str, network: str, status: str, at: str | None = None, remote_id: str | None = None, url: str | None = None, note: str = "") -> int:
    at = with_offset(at)
    with connect() as con:
        cur = con.execute("INSERT INTO posts (slug, network, status, at, remote_id, url, note) VALUES (?, ?, ?, ?, ?, ?, ?)",
                          (slug, network, status, at, remote_id, url, note))
        return int(cur.lastrowid)


def record_once(slug: str, network: str, status: str, at: str) -> int | None:
    """Like record, for something that goes out once: None when a row of it still counts (booked, out, or maybe out). The
    look and the writing are one step, so two presses at the same moment make one row."""
    at = with_offset(at)
    with connect() as con:
        con.execute("BEGIN IMMEDIATE")
        for r in con.execute("SELECT * FROM posts WHERE slug = ? AND network = ?", (slug, network)):
            if r["status"] in ("queued", "posted") or in_doubt(r):
                return None
        return int(con.execute("INSERT INTO posts (slug, network, status, at, note) VALUES (?, ?, ?, ?, '')", (slug, network, status, at)).lastrowid)


def set_parts(post_id: int, three: bool) -> None:
    """Does this Story go out in three parts (studio.story_three)? Kept on the row, so a restart, a move or another try knows."""
    with connect() as con:
        con.execute("UPDATE posts SET parts = ? WHERE id = ?", (3 if three else None, post_id))


def posts() -> list[dict]:
    with connect() as con:
        return [dict(r) for r in con.execute("SELECT * FROM posts ORDER BY COALESCE(at, created) DESC, id DESC")]


def _check_time(at: str) -> str:
    return datetime.fromisoformat(at).isoformat(timespec="minutes")


def plan(slug: str, network: str, at: str, note: str = "") -> int:
    if network not in (known := known_nets.ids()):
        raise ValueError(f"network: one of {', '.join(known)}")
    return record(slug, network, "planned", said(_check_time(at)), note=note)


def _went_out_at(row_status: str, row_at: str | None, at: str | None) -> str:
    """When a post went out: the time given; else its scheduled time if that has passed (it went out by
    itself then, and "Mark posted" is pressed later); else now. Keeps the posting hour honest for learning."""
    if at:
        return said(_check_time(at))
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
        row = con.execute("SELECT status, at, note, slug, network, created FROM posts WHERE id = ?", (post_id,)).fetchone()
        if not row:
            raise KeyError(post_id)
        maybe = maybe_out(row)  # it was out all along: at its own time, and the doubt is gone from the note
        con.execute("UPDATE posts SET status = 'posted', url = COALESCE(NULLIF(?, ''), url), at = ?, note = ? WHERE id = ?",
                    (url, with_offset(_went_out_at("scheduled" if maybe else row["status"], row["at"], at)), "" if maybe else row["note"], post_id))
    if maybe:
        _long_found(row, url)


def _long_found(row, url: str, at: str | None = None) -> None:
    if row["network"] == "youtube" and str(row["slug"]).startswith("vlog-"):
        from studio import youtube

        youtube.found_long(row, url, at)


def not_there(post_id: int) -> None:
    """A person looked on the network and the post is not there: the doubt is over, and it may be booked or sent again."""
    with connect() as con:
        row = con.execute("SELECT status, note FROM posts WHERE id = ?", (post_id,)).fetchone()
        if not row:
            raise KeyError(post_id)
        if not in_doubt(row):
            raise ValueError("only a post that may be out needs this answer")
        con.execute("UPDATE posts SET status = 'failed', note = ? WHERE id = ? AND status = ? AND note = ?",
                    ("a person looked: it is not there", post_id, row["status"], row["note"]))


def link(post_id: int, url: str) -> None:
    """Add or fix the link to a post that is out (or booked), without touching its time or state."""
    if not url.startswith("https://"):
        raise ValueError("the link must start with https://")
    with connect() as con:
        row = con.execute("SELECT status FROM posts WHERE id = ?", (post_id,)).fetchone()
        if not row:
            raise KeyError(post_id)
        con.execute("UPDATE posts SET url = ? WHERE id = ?", (url, post_id))


def booked(post_id: int, url: str = "", at: str | None = None) -> None:
    """Scheduled in the network's own tool (Business Suite, TikTok, LinkedIn): it will go out by itself at `at`."""
    if url and not url.startswith("https://"):
        raise ValueError("the link must start with https://")
    with connect() as con:
        row = con.execute("SELECT status, at, note, slug, network, created FROM posts WHERE id = ?", (post_id,)).fetchone()
        if not row:
            raise KeyError(post_id)
        if row["status"] == "posted":
            raise ValueError("this one already went out")
        con.execute("UPDATE posts SET status = 'scheduled', url = COALESCE(NULLIF(?, ''), url), at = ?, note = CASE WHEN note GLOB 'publishing since *' OR note GLOB 'maybe out: *' THEN '' ELSE note END WHERE id = ?",
                    (url, said(_check_time(at)) if at else with_offset(row["at"]), post_id))
    if in_doubt(row):
        _long_found(row, url, said(at) if at else with_offset(row["at"]))


def _not_on_its_way(row) -> None:
    """Refuse a change to a post that is being sent, or that the network may have already."""
    if row["status"] == "queued" and (sending_of(row["note"]) or ("", False))[1]:
        raise ValueError("this post is going out right now: look at it again in a few minutes")
    if in_doubt(row):
        raise ValueError("the network may have this post already: look there first, it may be there")


def move(post_id: int, at: str) -> str:
    """Move a booking the studio holds itself (queued: the studio sends it; planned: a reminder) to another time.
    A booking already on a network is moved there, not here. One post per network per day still holds, except that an
    explainer (ex-*) has a slot of its own beside the day's reel (server/helper.mjs explainerHour, 27 Nov 2026)."""
    when = datetime.fromisoformat(said(at))
    if when.timestamp() < datetime.now(timezone.utc).timestamp() + 15 * 60:
        raise ValueError("pick a time at least 15 minutes from now")
    with connect() as con:
        row = con.execute("SELECT status, network, slug, note FROM posts WHERE id = ?", (post_id,)).fetchone()
        if not row:
            raise KeyError(post_id)
        _not_on_its_way(row)
        if row["status"] not in ("queued", "planned"):
            raise ValueError("this one is booked on the network itself: move it there (only posts the studio sends, and reminders, move here)")
        explainer = str(row["slug"] or "").startswith("ex-")
        for other in con.execute("SELECT at, slug FROM posts WHERE network = ? AND id != ? AND status IN ('scheduled', 'queued', 'planned') AND at IS NOT NULL",
                                 (row["network"], post_id)):
            if str(other["slug"] or "").startswith("ex-") != explainer:
                continue  # a reel and an explainer may share a day
            if day_of(other["at"]) == day_of(when):
                name = known_nets.name(row["network"])
                raise ValueError(f"{name} already has a post that day (one a day)")
        stored = when.isoformat(timespec="minutes")
        # A Story somebody moved is theirs: else the hourly run puts it back beside its YouTube booking. The tries of the old
        # time are over. Only the row as it was read: a send that began meanwhile keeps it.
        if con.execute("UPDATE posts SET at = ?, chosen = CASE WHEN network = 'instagram-story' THEN 1 ELSE chosen END, "
                       "note = CASE WHEN note GLOB 'retry *' OR note GLOB 'sending since *' THEN '' ELSE note END WHERE id = ? AND status = ? AND note IS ?",
                       (stored, post_id, row["status"], row["note"])).rowcount != 1:
            raise ValueError("this post changed just now: look at it again")
    return stored


def retire(post_id: int) -> None:
    """Make room for a new booking of the same reel: a planned, queued or failed row is removed (as drop); a missing
    one (studio.live: not seen after its time) stays as history, "replaced", so the log keeps what happened."""
    with connect() as con:
        row = con.execute("SELECT status, note FROM posts WHERE id = ?", (post_id,)).fetchone()
    if row and row["status"] == "missing":
        note = (row["note"] or "").strip()
        settle(post_id, "replaced", note=(note + " · " if note else "") + "booked again")
        return
    drop(post_id)


def drop(post_id: int) -> None:
    with connect() as con:
        row = con.execute("SELECT status, note FROM posts WHERE id = ?", (post_id,)).fetchone()
        if not row:
            raise KeyError(post_id)
        if row["status"] not in ("planned", "queued", "failed"):
            raise ValueError("only a planned post can be removed; this one already went out")
        if row["status"] == "queued" and (sending_of(row["note"]) or ("", False)) == ("publishing", True):
            raise ValueError("this post is going out right now: look at it again in a few minutes")
        if row["status"] == "queued" and in_doubt(row):
            raise ValueError("the studio stopped while it handed this post over: look on the network first, it may be there")
        if con.execute("DELETE FROM posts WHERE id = ? AND status = ? AND note IS ?", (post_id, row["status"], row["note"])).rowcount != 1:
            raise ValueError("this post changed just now: look at it again")


def queue(slug: str, network: str, at: str, note: str = "") -> int:
    """The studio itself posts this at `at` (a connected network that cannot hold a schedule, e.g. Bluesky)."""
    if network not in (known := known_nets.ids()):
        raise ValueError(f"network: one of {', '.join(known)}")
    return record(slug, network, "queued", _check_time(at), note=note)


def due(now: datetime | None = None) -> list[dict]:
    """Queued rows whose time has come. Times carry their offset; a naive one is this PC's zone."""
    now = now or datetime.now(timezone.utc).astimezone()
    out = []
    for r in posts():
        if r["status"] != "queued" or not r["at"] or (sending_of(r["note"]) or ("", False))[1]:
            continue
        at = datetime.fromisoformat(r["at"])
        if at.tzinfo is None:
            at = at.astimezone()
        if at <= now:
            out.append(r)
    return out


def next_look(now: datetime | None = None) -> str | None:
    """When a run of `publish --due` could next have something to do: the earliest booked time or second try among the
    queued posts; five minutes from now for one whose time has come but that did not go out (it waits for a person's
    approval, or another run is sending it). None: nothing waits. The server runs nothing before (server/recovery.mjs)."""
    now = now or datetime.now(timezone.utc).astimezone()
    times = []
    for r in posts():
        if r["status"] != "queued" or not r["at"]:
            continue
        since = SEND_NOTE.match(r.get("note") or "")
        if since and aware(since.group(2)):  # being sent: looked at again once its sender must be gone (interrupted)
            times.append(max(now + timedelta(minutes=1), aware(since.group(2)) + SEND_STALE))
            continue
        at = datetime.fromisoformat(r["at"])
        at = at if at.tzinfo else at.astimezone()
        again = (retry_of(r.get("note")) or (0, None))[1]
        at = max(at, again) if again else at
        times.append(at if at > now else now + timedelta(minutes=5))
    return min(times).isoformat(timespec="seconds") if times else None


def settle(post_id: int, status: str, url: str = "", remote_id: str = "", note: str = "") -> None:
    """What happened to a post the studio sent: posted, scheduled (the network holds it) or failed (note says why).
    "dropped": a booking taken back on the network with no replacement (publish.unbook); the row stays as history."""
    if status not in ("posted", "scheduled", "failed", "replaced", "missing", "dropped"):
        raise ValueError("status: posted, scheduled, failed, replaced, missing or dropped")
    with connect() as con:
        con.execute("UPDATE posts SET status = ?, url = COALESCE(NULLIF(?, ''), url), remote_id = COALESCE(NULLIF(?, ''), remote_id), note = ? WHERE id = ?",
                    (status, url, remote_id, note, post_id))


# A row that is being sent says so in its note, "sending since <time>", and "publishing since <time>" from the moment the
# post may be public. Two senders never take the same row, and a studio that stopped in the middle knows how far it was.
SEND_NOTE = re.compile(r"^(sending|publishing) since (\S+)$")
SEND_STALE = timedelta(minutes=30)      # a send takes minutes: one this old was left by a studio that stopped
MAYBE = "maybe out: "                   # a failed post that may be public after all: never sent or planned again by itself
SENDABLE = ("planned", "queued", "failed", "missing")
CHOSEN = "chosen for this time"         # the note of a Story a person booked: it does not follow YouTube, and no other takes its time


def picked(row) -> bool:
    """Did a person choose this Story? Its note says so while it waits; `chosen` says so from the first try to send it."""
    return bool(row["chosen"]) or str(row["note"] or "").startswith(CHOSEN)


def sending_of(note: str | None) -> tuple[str, bool] | None:
    """("sending" or "publishing", is somebody still at it?), or None."""
    m = SEND_NOTE.match(note or "")
    since = aware(m.group(2)) if m else None
    return (m.group(1), datetime.now(timezone.utc) - since < SEND_STALE) if m and since else None


def maybe_out(row) -> bool:
    return row["status"] == "failed" and str(row["note"] or "").startswith(MAYBE)


def in_doubt(row) -> bool:
    """May the network have this post although nobody can say so? "maybe out", or handed over by a studio that stopped."""
    return maybe_out(row) or (row["status"] == "queued" and sending_of(row["note"]) == ("publishing", False))


def _send_note(step: str) -> str:
    return f"{step} since {datetime.now(timezone.utc).isoformat(timespec='microseconds')}"  # exact: the note is also the sender's claim


def claim(post_id: int) -> str:
    """Take the row for sending: the claim (the row's note), or "" when somebody else is sending it, or it is out or
    taken back already."""
    with connect() as con:
        row = con.execute("SELECT status, note, chosen FROM posts WHERE id = ?", (post_id,)).fetchone()
        if not row:
            raise ValueError(f"no booking {post_id}")
        if row["status"] not in SENDABLE or (row["status"] == "queued" and (sending_of(row["note"]) or ("", False))[1]):
            return ""
        mine = _send_note("sending")
        took = con.execute("UPDATE posts SET status = 'queued', note = ?, chosen = ? WHERE id = ? AND status = ? AND note IS ?",
                           (mine, 1 if picked(row) else None, post_id, row["status"], row["note"])).rowcount == 1
        return mine if took else ""


def publishing(post_id: int, mine: str) -> str:
    """The next request makes the post public: the new claim, or "" when the row is no longer this sender's (it took so
    long that another one took over, or a person took the booking back). Then nothing may be sent."""
    now = _send_note("publishing")
    with connect() as con:
        return now if con.execute("UPDATE posts SET note = ? WHERE id = ? AND status = 'queued' AND note = ?", (now, post_id, mine)).rowcount == 1 else ""


def still_mine(post_id: int, mine: str) -> bool:
    with connect() as con:
        return con.execute("SELECT 1 FROM posts WHERE id = ? AND status = 'queued' AND note = ?", (post_id, mine)).fetchone() is not None


# A post handed over outside studio.publish (your Chrome presses Schedule, a Short's last piece goes to YouTube): the row is
# written before, so an answer that never comes, or a studio that stops there, still leaves something the plan can see.

def handing(slug: str, network: str, at: str, post_id: int | None = None) -> dict:
    """{id, note}: the row that says this post is being handed over; `note` is the planned row's own, for handed()."""
    if post_id is None:
        return {"id": record(slug, network, "queued", _check_time(at), note=_send_note("publishing")), "note": None}
    with connect() as con:
        row = con.execute("SELECT note FROM posts WHERE id = ? AND status = 'planned'", (post_id,)).fetchone()
        if not row or con.execute("UPDATE posts SET status = 'queued', note = ? WHERE id = ? AND status = 'planned'", (_send_note("publishing"), post_id)).rowcount != 1:
            raise ValueError(f"post {post_id} is not planned any more")
        return {"id": post_id, "note": row["note"] or ""}


def handed(post_id: int, unsure: str = "", note: str | None = None) -> None:
    """The hand-over ended without a booking. unsure: why nobody can tell whether the network has the post; the row stays,
    "maybe out". Empty: it was surely not taken, so the row goes, or is planned again with the `note` it had."""
    if unsure:
        return settle(post_id, "failed", note=(MAYBE + unsure)[:400])
    with connect() as con:
        if note is None:
            con.execute("DELETE FROM posts WHERE id = ? AND status = 'queued'", (post_id,))
        else:
            con.execute("UPDATE posts SET status = 'planned', note = ? WHERE id = ? AND status = 'queued'", (note, post_id))


def interrupted() -> list[dict]:
    """Rows whose sender is gone. Those it had not begun to publish are free again; the others are returned."""
    gone = []
    with connect() as con:
        for r in posts():
            step = sending_of(r["note"]) if r["status"] == "queued" else None
            if step and not step[1]:
                if step[0] == "publishing":
                    gone.append(r)
                else:
                    con.execute("UPDATE posts SET note = '' WHERE id = ? AND note = ?", (r["id"], r["note"]))
    return gone


def leave_to_person() -> list[dict]:
    """Every post whose sender is gone in the middle of handing it over becomes "maybe out": a person looks before it is
    posted again. Returns those rows, each with `why`."""
    gone = interrupted()
    for r in gone:
        where = "Instagram" if r["network"] == "photo-story" else known_nets.name(known_nets.photo_of(r["network"]) or r["network"])
        r["why"] = f"The studio stopped while it handed this post over. Look on {where} before you post it again."
        settle(int(r["id"]), "failed", note=MAYBE + r["why"])
    return gone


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
        con.execute(f"UPDATE posts SET status = 'queued', note = ?, {_KEEP_CHOSEN} WHERE id = ?", (note, post_id))


# The note of a Story a person chose is written over by what became of it: the choice stays in its own column.
_KEEP_CHOSEN = f"chosen = CASE WHEN note GLOB '{CHOSEN}*' THEN 1 ELSE chosen END"


def refused_early(row: dict, why: str) -> bool:
    """A due post that was refused before its send began (signed out, no file): "failed" with the reason, as any other
    refusal. Only while the row is still as `row` was read. True if that changed it."""
    with connect() as con:
        return con.execute(f"UPDATE posts SET status = 'failed', {_KEEP_CHOSEN}, note = ? WHERE id = ? AND status = 'queued' AND note IS ?",
                           (why[:400], row["id"], row["note"])).rowcount == 1


# ---------- stopping every booking from a day on (29 Nov 2026, the owner: "stop the scheduled tasks from tomorrow
# onwards — a good test to make sure all stop functions work in the console via UI/UX") ----------
STOP_OWN = ("planned", "queued", "failed")   # the studio's own rows: removed, as drop() does
STOP_HELPER = ("tiktok",)                     # taken back in your Chrome (server/helper.mjs UNSCHEDULERS)
# Networks whose bookings nothing in the studio can take back yet (BL-021): where a person removes them, and how.
# A row is marked "dropped" only once the person says it is done there (stopped()).
STOP_BY_HAND = {
    "x": ("https://x.com/compose/post/unsent/scheduled", "X › Post › Drafts › Scheduled › Edit › tick the post › Delete"),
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

    network = known_nets.photo_of(network) or network
    url, steps = STOP_BY_HAND.get(network, ("", f"Remove it on {known_nets.name(network)} itself"))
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
    facebook (publish.unbook), helper (your Chrome, TikTok) or by-hand (BL-021: nothing can take it back yet).
    A post that may be on the network after all (in_doubt) is never only dropped here: it is taken back there, or a
    person looks."""
    net = row["network"]
    if in_doubt(row):
        return "youtube" if net == "youtube" and row.get("remote_id") else "helper" if net in STOP_HELPER else "by-hand"
    if row["status"] in STOP_OWN:
        return "drop"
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
    day = day_of(at)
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
    unknown = nets - set(known_nets.ids())
    if unknown:
        raise ValueError(f"networks: one of {', '.join(known_nets.ids())} (not {', '.join(sorted(unknown))})")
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
               "remote_id": r.get("remote_id") or "", **({"maybe": True} if in_doubt(r) else {})}
        if how == "by-hand":
            one["url"], one["steps"] = _stop_place(r["network"])
        out.append(one)
    out.sort(key=lambda x: (aware(x["at"]), x["id"]))
    return out


def booked_ahead(slug: str | None = None, now: datetime | None = None) -> list[dict]:
    """Bookings still to come, the next first (of one reel, "story-" or not, or all): {id, slug, network, at, status, goes_out}.
    goes_out: the network holds it, so it goes out at its time whatever the studio thinks; else the studio sends it itself."""
    now = now or datetime.now(timezone.utc)
    bare = str(slug).removeprefix("story-") if slug else None
    out = [{**{k: r[k] for k in ("id", "slug", "network", "at", "status")}, "goes_out": r["status"] == "scheduled"} for r in posts()
           if r["status"] in ("queued", "scheduled") and r["network"] != "all" and (bare is None or r["slug"].removeprefix("story-") == bare)
           and (t := aware(r["at"])) and t > now]
    return sorted(out, key=lambda x: (aware(x["at"]), x["id"]))


def stop_note(since: str, how: str, old: str | None = None) -> str:
    """The note a stopped booking keeps: "stopped from 2026-11-30" and how, after what it said before."""
    day = str(since)[:10]
    old = (old or "").strip()
    return ((old + " · ") if old else "") + f"stopped from {day}" + (f" ({how})" if how else "")


def stopped(post_id: int, since: str, how: str = "removed by hand") -> dict:
    """A booking taken back on the network (by hand, or by the Chrome helper): "dropped", with a note saying from when;
    the row stays as history. One the studio holds itself (planned, queued, failed) is removed as drop() does, unless the
    network may have it (in_doubt): then somebody has looked now, and the row stays as history too."""
    with connect() as con:
        row = con.execute("SELECT * FROM posts WHERE id = ?", (post_id,)).fetchone()
    if not row:
        raise KeyError(post_id)
    if in_doubt(row):
        settle(post_id, "dropped", note=stop_note(since, how, row["note"]))
        return {"id": post_id, "status": "dropped"}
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
    if not dry_run:
        leave_to_person()  # what a stopped studio left half handed over is a doubt, not a row to remove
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
        con.execute("DELETE FROM posts WHERE slug IN (?, ?) AND network = 'all' AND status = 'skipped'", (slug, "story-" + slug))
        if on:
            con.execute("INSERT INTO posts (slug, network, status, at) VALUES (?, 'all', 'skipped', ?)",
                        (slug, with_offset(datetime.now().isoformat(timespec="minutes"))))


def _esc(text: str) -> str:
    return text.replace("\\", "\\\\").replace(";", "\\;").replace(",", "\\,").replace("\n", "\\n")


def _stamp(t: datetime) -> str:
    return t.astimezone(timezone.utc).strftime("%Y%m%dT%H%M%SZ")


def _fold(line: str) -> str:
    """A calendar line is 75 bytes at most; the rest goes on in the next one, after a space (RFC 5545, 3.1)."""
    out, size = [], 0
    for ch in line:
        n = len(ch.encode("utf-8"))
        if size + n > 75:
            out.append("\r\n ")
            size = 1
        out.append(ch)
        size += n
    return "".join(out)


def _event(row: dict, title: str, body: str, alarm: bool) -> list[str]:
    from hashlib import sha1

    from studio.config import DATA, RANCH, RANCH_BRAND

    start = aware(row["at"])
    # Every project counts its posts from 1, and a calendar takes two events of one id for the same event: the project's folder is in it.
    uid = (RANCH and RANCH_BRAND.get("calendarUid")) or f"lazycow-post-{sha1(str(DATA).lower().encode('utf-8')).hexdigest()[:8]}"
    return ["BEGIN:VEVENT", f"UID:{uid}-{row['id']}@studio.local", f"DTSTAMP:{_stamp(datetime.now(timezone.utc))}",
            f"DTSTART:{_stamp(start)}", f"DTEND:{_stamp(start + timedelta(minutes=15))}", f"SUMMARY:{_esc(title)}",
            *([f"DESCRIPTION:{_esc(body)}"] if body else []),
            *(["BEGIN:VALARM", "ACTION:DISPLAY", f"DESCRIPTION:{_esc(title)}", "TRIGGER:-PT10M", "END:VALARM"] if alarm else []), "END:VEVENT"]


def _calendar(events: list[list[str]], head: list[str] | None = None) -> str:
    from studio.config import STUDIO_NAME

    lines = ["BEGIN:VCALENDAR", "VERSION:2.0", f"PRODID:-//{STUDIO_NAME}//posting plan//EN", *(head or []), *[x for e in events for x in e], "END:VCALENDAR", ""]
    return "\r\n".join(_fold(x) for x in lines)


def _files_at(row: dict) -> str:
    from studio.config import RANCH, RANCH_BRAND, READY

    drive = RANCH_BRAND.get("driveFolder") if RANCH else None
    where = f"Drive {drive} › ready" if drive else str(READY)
    return f"Video: {where} › {row['slug']}. Cover and post text: its folder {row['network']}. Then press Mark posted in Lazycow Studio."


def ics(post_id: int) -> str:
    """A calendar reminder for one planned post (Outlook, Google Calendar import, phone)."""
    row = next((p for p in posts() if p["id"] == post_id), None)
    if not row or not row["at"]:
        raise KeyError(post_id)
    return _calendar([_event(row, f"Post {row['slug']} on {row['network']}", _files_at(row), alarm=True)])


CALENDAR_BACK = timedelta(days=60)  # how long a post that went out stays in the calendar


def _headline(slug: str, photos: bool = False) -> str:
    """A video by its headline, as the pages name it (server/review.mjs reelTitle); its slug when there is no plan. photos: a
    photo post's subject (studio.stills)."""
    import json

    from studio.config import PROJECTS

    try:
        if photos:
            from studio.stills import _meta

            return str(_meta(slug).get("themeJa") or slug)
        p = json.loads((PROJECTS / f"{slug.removeprefix('story-')}.json").read_text(encoding="utf-8"))
        hook = next((b.get("ja") for b in p.get("beats") or [] if b.get("kind") == "hook"), "")
        return " ".join(str(hook or p.get("title_ja") or slug).split())
    except (OSError, ValueError, AttributeError, TypeError):
        return slug


def calendar(name: str = "", ja: bool = False, now: datetime | None = None) -> str:
    """Every booking of this project as one calendar: what is planned, booked, and out in the last weeks. Only the title,
    the network and the time, since a calendar is often shared. One to post by hand rings ten minutes before."""
    since = (now or datetime.now(timezone.utc)) - CALENDAR_BACK
    rows = [r for r in posts() if r["status"] in HELD and r["network"] != "all" and (t := aware(r["at"])) and t >= since]
    rows.sort(key=lambda r: (aware(r["at"]), r["id"]))
    titles = {r["slug"]: _headline(str(r["slug"]), bool(known_nets.photo_of(r["network"]))) for r in rows}

    def one(r: dict) -> list[str]:
        c = known_nets.facts().get(r["network"]) or {}
        net = (ja and c.get("shortJa")) or c.get("short") or r["network"]
        hand = r["status"] == "planned"
        said = ("自分で投稿：" if ja else "Post by hand: ") if hand else ""
        return _event(r, f"{said}{titles[r['slug']]} · {net}", "", alarm=hand)

    title = _esc(name or ("投稿の予定" if ja else "Posts"))
    return _calendar([one(r) for r in rows], ["METHOD:PUBLISH", f"NAME:{title}", f"X-WR-CALNAME:{title}", "REFRESH-INTERVAL;VALUE=DURATION:PT1H", "X-PUBLISHED-TTL:PT1H"])
