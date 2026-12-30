"""Bookings that were lost, sent twice, or explained wrongly: a swap that failed after the old post was gone, a booking
moved while it was going out, a retry days late, a day read on the wrong clock (30 Dec 2026)."""
from datetime import datetime, timedelta, timezone

import pytest

from studio import live, posting, publish
from studio.db import connect

JST = timezone(timedelta(hours=9))


def iso(t):
    return t.isoformat(timespec="minutes")


def ahead(**kw):
    return iso(datetime.now(timezone.utc).astimezone(JST) + timedelta(**kw))


def row(pid):
    return next((p for p in posting.posts() if p["id"] == pid), None)


def set_row(pid, **kw):
    with connect() as con:
        con.execute(f"UPDATE posts SET {', '.join(f'{k} = ?' for k in kw)} WHERE id = ?", (*kw.values(), pid))


@pytest.fixture(autouse=True)
def alone(monkeypatch):
    with connect() as con:
        con.execute("DELETE FROM posts")
    monkeypatch.setenv("STUDIO_TZ", "Asia/Tokyo")
    yield
    with connect() as con:
        con.execute("DELETE FROM posts")


class Net:
    NAME, HOW, FIELDS = "Townboard", "", []

    def __init__(self, can_schedule=False, connected=True, fail=None):
        self.can_schedule, self.connected, self.fail, self.calls = can_schedule, connected, fail, []

    def status(self):
        return {"connected": self.connected, "account": "@cafe", "error": None}

    def post(self, video, text, at=None):
        self.calls.append(at)
        if self.fail:
            raise RuntimeError(self.fail)
        return {"url": "https://example.com/p/1", "remote_id": "r1", "scheduled": at is not None}


@pytest.fixture
def net(monkeypatch, tmp_path):
    video = tmp_path / "v.mp4"
    video.write_bytes(b"x")
    monkeypatch.setattr(publish, "file_for", lambda slug, n: (video, "hello"))
    monkeypatch.setattr(publish, "review_status", lambda slug: "approved")

    def use(mod, name="bluesky"):
        monkeypatch.setattr(publish, "_registry", lambda: {name: mod})
        return mod
    return use


# ---------- moving ----------

@pytest.mark.parametrize("step", ["sending", "publishing"])
def test_a_booking_that_is_going_out_is_not_moved(step):
    pid = posting.queue("a-1", "bluesky", ahead(minutes=-1))
    set_row(pid, note=posting._send_note(step))
    with pytest.raises(ValueError, match="going out right now"):
        posting.move(pid, ahead(days=3))
    assert row(pid)["note"].startswith(step)


def test_a_booking_that_may_be_out_is_looked_at_before_it_moves():
    pid = posting.queue("a-1", "bluesky", ahead(hours=-2))
    set_row(pid, note="publishing since " + iso(datetime.now(timezone.utc) - timedelta(hours=2)))
    with pytest.raises(ValueError, match="may be there"):
        posting.move(pid, ahead(days=3))


def test_a_moved_retry_starts_afresh():
    pid = posting.queue("a-1", "bluesky", ahead(minutes=-1))
    posting.requeue(pid, 1, 2, datetime.now(timezone.utc) + timedelta(minutes=5), "could not reach Bluesky")
    posting.move(pid, ahead(days=3))
    assert not posting.retry_of(row(pid)["note"])


def test_one_a_day_is_the_audiences_day_whatever_clock_the_time_is_written_in():
    """10 March 08:00 and 20:00 in Tokyo are 9 and 10 March in UTC: one day to the people who watch."""
    year = datetime.now().year + 1
    posting.queue("a-1", "bluesky", f"{year}-03-10T08:00+09:00")
    b = posting.queue("a-2", "bluesky", f"{year}-03-14T20:00+09:00")
    with pytest.raises(ValueError, match="one a day"):
        posting.move(b, f"{year}-03-10T11:00+00:00")
    posting.move(b, f"{year}-03-10T15:30+00:00")  # the 11th in Tokyo


# ---------- after the PC was off ----------

def test_a_retry_is_not_sent_days_late():
    """The studio stopped while a post waited for its second try, and came back two days later: it was sent then."""
    now = datetime.now(timezone.utc)
    pid = posting.queue("a-1", "bluesky", iso(now - timedelta(hours=49)))
    posting.requeue(pid, 1, 2, now - timedelta(hours=48, minutes=55), "could not reach Bluesky")
    assert live.catch_up()["missed"] == [pid]
    assert row(pid)["status"] == "missing"


def test_a_missed_post_says_why(net):
    """Held back because the video went back to review: the note blamed a studio that was running all along."""
    held = posting.queue("a-1", "bluesky", ahead(hours=-5))
    with pytest.MonkeyPatch.context() as mp:
        mp.setattr(publish, "review_status", lambda slug: "rendered")
        live.catch_up()
    assert row(held)["status"] == "missing"
    assert "not approved" in row(held)["note"] and "not running" not in row(held)["note"]
    off = posting.queue("a-2", "bluesky", ahead(hours=-5))
    live.catch_up()
    assert "not running" in row(off)["note"]


def test_a_post_refused_before_the_send_says_so_at_once(net):
    """Signed out: the row stayed "queued", was tried every five minutes, and two hours later was called missed because
    "the studio was not running"."""
    net(Net(connected=False))
    pid = posting.queue("a-1", "bluesky", ahead(minutes=-1))
    got = [r for r in publish.run_due() if r["id"] == pid]
    assert got[0]["status"] == "failed"
    assert row(pid)["status"] == "failed" and "not connected" in row(pid)["note"]


# ---------- a swap ----------

def test_a_swap_that_cannot_be_booked_leaves_the_old_post(net, monkeypatch):
    from studio.connectors import facebook

    gone = []
    monkeypatch.setattr(facebook, "delete", gone.append)
    old = posting.record("a-1", "facebook", "scheduled", ahead(days=2), "123", "")
    net(Net(can_schedule=True, connected=False), "facebook")
    with pytest.raises(ValueError, match="not connected"):
        publish.replace(old)
    assert not gone and row(old)["status"] == "scheduled"

    def no_file(slug, n):
        raise ValueError("a-1 has no facebook file yet")
    net(Net(can_schedule=True), "facebook")
    monkeypatch.setattr(publish, "file_for", no_file)
    with pytest.raises(ValueError, match="no facebook file"):
        publish.replace(old)
    assert not gone and row(old)["status"] == "scheduled"


@pytest.mark.parametrize("minutes, takes", [(12, False), (45, True)])
def test_a_short_is_not_deleted_too_late_to_book_it_again(minutes, takes, net, monkeypatch):
    """YouTube takes a publish time 15 minutes ahead or more; a swap was allowed from 10: the video was deleted, then refused."""
    from studio import youtube

    calls = []
    monkeypatch.setattr(youtube, "ready_to_upload", lambda slug: None)
    monkeypatch.setattr(youtube, "delete_video", lambda v: calls.append("del"))
    monkeypatch.setattr(youtube, "upload", lambda slug, at=None, force=False: (youtube._rfc3339(at), calls.append("up"), {"id": "n", "url": "u"})[2])
    old = posting.record("a-1", "youtube", "scheduled", ahead(minutes=minutes), "abcDEF12345", "")
    if takes:
        publish.replace(old)
        assert calls == ["del", "up"]
    else:
        with pytest.raises(ValueError, match="few minutes"):
            publish.replace(old)
        assert not calls and row(old)["status"] == "scheduled"


def test_a_swap_that_fails_half_way_leaves_a_row_that_says_so(net, monkeypatch):
    """The old Short is gone and the new one was refused: the day was empty and nothing said it."""
    from studio import youtube

    monkeypatch.setattr(youtube, "ready_to_upload", lambda slug: None)
    monkeypatch.setattr(youtube, "delete_video", lambda v: None)

    def refuse(slug, at=None, force=False):
        raise RuntimeError("YouTube 403: quotaExceeded")
    monkeypatch.setattr(youtube, "upload", refuse)
    at = ahead(days=2)
    old = posting.record("a-1", "youtube", "scheduled", at, "abcDEF12345", "")
    with pytest.raises(RuntimeError, match="quotaExceeded"):
        publish.replace(old)
    new = [p for p in posting.posts() if p["id"] != old]
    assert row(old)["status"] == "replaced"
    assert len(new) == 1 and new[0]["status"] == "failed" and new[0]["at"] == at and "quotaExceeded" in new[0]["note"]


# ---------- twice ----------

def test_the_same_request_twice_is_one_post(net):
    """A caller whose answer was lost asks again: the reel was on the network twice."""
    mod = net(Net())
    publish.publish("a-1", "bluesky")
    with pytest.raises(ValueError, match="minutes ago"):
        publish.publish("a-1", "bluesky")
    assert len(mod.calls) == 1
    at = ahead(days=2)
    first = publish.publish("a-2", "bluesky", at)
    with pytest.raises(ValueError, match="already"):
        publish.publish("a-2", "bluesky", at)
    assert [p["id"] for p in posting.posts() if p["slug"] == "a-2"] == [first["id"]]


def test_a_post_that_may_be_out_is_not_booked_over(net):
    mod = net(Net())
    pid = posting.record("a-1", "bluesky", "failed", ahead(hours=-1), note=posting.MAYBE + "no answer")
    for args in ((None, None), (None, pid), (ahead(days=1), pid)):
        with pytest.raises(ValueError, match="may be there"):
            publish.publish("a-1", "bluesky", *args)
    assert not mod.calls and row(pid)["status"] == "failed"
    posting.not_there(pid)
    assert publish.publish("a-1", "bluesky", None, pid)["status"] == "posted"


# ---------- tidying ----------

def test_tidying_hides_a_failure_only_when_its_own_place_was_booked_again():
    day = datetime(2026, 11, 23, 19, 0, tzinfo=JST)
    early = posting.record("a-1", "bluesky", "posted", iso(day - timedelta(hours=9)))
    lost = posting.record("a-2", "bluesky", "failed", iso(day), note="signed out")          # after the day's other post
    reel = posting.record("a-3", "facebook", "failed", iso(day), note="signed out")
    posting.record("ex-tips", "facebook", "scheduled", iso(day + timedelta(hours=2)))       # an explainer has its own slot
    utc = posting.record("a-4", "x", "failed", "2026-11-23T23:30+00:00", note="signed out")  # the 24th in Tokyo
    posting.record("a-5", "x", "scheduled", iso(day))
    again = posting.record("a-6", "pinterest", "failed", iso(day), note="signed out")
    posting.record("a-6", "pinterest", "scheduled", iso(day + timedelta(hours=1)))
    assert live.tidy()["replaced"] == [again]
    assert [row(i)["status"] for i in (early, lost, reel, utc)] == ["posted", "failed", "failed", "failed"]


# ---------- moved on YouTube itself ----------

def test_a_short_moved_in_youtube_studio_is_moved_here_and_not_called_missing(monkeypatch):
    """The person gave it a later day on YouTube: the studio said it never appeared and offered to book it again (twice)."""
    later = (datetime.now(timezone.utc) + timedelta(days=2)).replace(second=0, microsecond=0)
    pid = posting.record("a-1", "youtube", "scheduled", ahead(hours=-9), "abcDEF12345", "")
    was = posting.record("a-2", "youtube", "missing", ahead(hours=-20), "abcDEF12346", "")
    from studio import youtube
    monkeypatch.setattr(youtube, "_get", lambda path, **kw: {"items": [{"status": {"privacyStatus": "private", "publishAt": later.strftime("%Y-%m-%dT%H:%M:%SZ")}}]})
    out = live.check_api()
    assert not out["missing"] and sorted(out["moved"]) == [pid, was]
    for i in (pid, was):
        assert row(i)["status"] == "scheduled" and posting.aware(row(i)["at"]) == later and row(i)["at"].endswith("+09:00")


# ---------- approval taken back ----------

def test_a_reel_sent_back_says_which_bookings_it_had():
    from studio import review_actions

    with connect() as con:
        con.execute("INSERT OR REPLACE INTO drafts (slug, status) VALUES ('story-a-1', 'approved')")
    posting.record("a-1", "youtube", "posted", ahead(days=-3))
    tube = posting.record("a-1", "youtube", "scheduled", ahead(days=2), "abcDEF12345", "")
    own = posting.queue("a-1", "bluesky", ahead(days=1))
    assert [b["id"] for b in posting.booked_ahead("a-1")] == [own, tube]
    out = review_actions.reject("a-1", reason="wrong-words")
    assert [(b["id"], b["goes_out"]) for b in out["booked"]] == [(own, False), (tube, True)]
    with connect() as con:
        assert con.execute("SELECT status FROM drafts WHERE slug = 'story-a-1'").fetchone()[0] == "rejected"
        con.execute("DELETE FROM drafts WHERE slug = 'story-a-1'")


def test_a_swap_is_refused_before_the_old_short_goes_when_youtube_is_signed_out(net, monkeypatch):
    from studio import youtube

    monkeypatch.setattr(youtube, "_load_token", lambda: None)
    monkeypatch.setattr(youtube, "delete_video", lambda v: pytest.fail("deleted, and nothing can take its place"))
    old = posting.record("a-1", "youtube", "scheduled", ahead(days=2), "abcDEF12345", "")
    with pytest.raises(RuntimeError, match="not connected"):
        publish.replace(old)
    assert row(old)["status"] == "scheduled"


def test_the_posts_a_week_can_be_chosen():
    assert live.settings()["plan"]["perWeek"] == 5
    assert live.save_settings({"plan": {"perWeek": 7}})["plan"]["perWeek"] == 7
    with pytest.raises(ValueError, match="1 to 28"):
        live.save_settings({"plan": {"perWeek": 0}})
