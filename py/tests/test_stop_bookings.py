"""Stopping every booking from a day on (posting.stop_from, 29 Nov 2026): a dry run says per row what would happen; a
real run removes the studio's own rows, makes YouTube Shorts private with no publish time (kept, never deleted), takes
Facebook bookings back, and leaves X/TikTok to the Chrome helper and Pinterest/LinkedIn/Google Maps/LINE to a person.
Each test has its own empty catalog; no network is called (YouTube and Facebook are stand-ins)."""
from datetime import datetime, timedelta, timezone

import pytest

from studio import db, posting


@pytest.fixture(autouse=True)
def own_catalog(tmp_path, monkeypatch):
    path = tmp_path / "catalog.sqlite"
    monkeypatch.setattr(db, "catalog_path", lambda: path)
    # The audience's zone is one where it is about noon now: "later today" (23:59) is then always still to come. In Tokyo the
    # tests failed when they ran in the last minute before midnight there (24 Dec 2026, on GitHub).
    east = 12 - datetime.now(timezone.utc).hour
    monkeypatch.setenv("STUDIO_TZ", f"Etc/GMT{-east:+d}" if east else "Etc/GMT")
    return path


def _day(days: int) -> str:
    return (datetime.now(timezone.utc).astimezone(posting.audience_tz()) + timedelta(days=days)).date().isoformat()


def _at(days: int, hhmm: str = "19:00") -> str:
    return datetime.fromisoformat(f"{_day(days)}T{hhmm}").replace(tzinfo=posting.audience_tz()).isoformat(timespec="minutes")


def _row(pid):
    return next((p for p in posting.posts() if p["id"] == pid), None)


@pytest.fixture
def bookings():
    """Today's, tomorrow's and later bookings on every kind of network, plus some that must never be touched."""
    ids = {
        "today_yt": posting.record("r-today", "youtube", "scheduled", _at(0, "23:59"), "todayVID001"),
        "yt": posting.record("r-1", "youtube", "scheduled", _at(1), "abcDEF12345"),
        "fb": posting.record("r-1", "facebook", "scheduled", _at(1, "20:00"), "1234567890"),
        "bsky": posting.record("r-1", "bluesky", "queued", _at(1, "19:05")),
        "story": posting.record("r-1", "instagram-story", "queued", _at(1)),
        "plan": posting.record("r-2", "threads", "planned", _at(2)),
        "failed": posting.record("r-2", "instagram", "failed", _at(2, "18:00")),
        "x": posting.record("r-2", "x", "scheduled", _at(2, "12:00")),
        "tt": posting.record("r-3", "tiktok", "scheduled", _at(3, "18:00")),
        "pin": posting.record("r-3", "pinterest", "scheduled", _at(3, "21:00")),
        "li": posting.record("r-4", "linkedin", "scheduled", _at(4, "09:00")),
        "gbp": posting.record("r-4", "gbp", "scheduled", _at(4, "12:00")),
        "line": posting.record("r-5", "line-oa", "scheduled", _at(5, "10:00")),
        "posted": posting.record("r-0", "youtube", "posted", _at(1, "08:00"), "outVID00001"),
        "dropped": posting.record("r-0", "facebook", "dropped", _at(2, "08:00"), "999"),
    }
    posting.skip("r-9")  # network "all": never a booking
    return ids


def test_a_dry_run_lists_every_booking_from_the_day_with_how_and_changes_nothing(bookings):
    before = posting.posts()
    out = posting.stop_from(_day(1))
    assert out["dryRun"] is True and posting.posts() == before
    by_id = {r["id"]: r for r in out["rows"]}
    b = bookings
    assert b["today_yt"] not in by_id and b["posted"] not in by_id and b["dropped"] not in by_id  # today, out, history
    assert all(r["network"] != "all" for r in out["rows"])
    assert {k: by_id[b[k]]["how"] for k in ("yt", "fb", "bsky", "story", "plan", "failed", "x", "tt", "pin", "li", "gbp", "line")} == {
        "yt": "youtube", "fb": "facebook", "bsky": "drop", "story": "drop", "plan": "drop", "failed": "drop",
        "x": "helper", "tt": "helper", "pin": "by-hand", "li": "by-hand", "gbp": "by-hand", "line": "by-hand"}
    assert out["counts"] == {"youtube": 1, "facebook": 1, "drop": 4, "helper": 2, "by-hand": 4} and out["total"] == 12
    for k in ("pin", "li", "gbp", "line"):
        assert by_id[b[k]]["url"].startswith("https://") and by_id[b[k]]["steps"]
    assert [r["at"] for r in out["rows"]] == sorted((r["at"] for r in out["rows"]), key=posting.aware)  # oldest first
    one = by_id[b["yt"]]
    assert set(one) >= {"id", "slug", "network", "at", "status", "how"} and one["slug"] == "r-1" and one["status"] == "scheduled"


def test_networks_narrow_the_stop_and_an_unknown_network_or_day_is_refused(bookings):
    out = posting.stop_from(_day(1), ["x", "pinterest"])
    assert {r["network"] for r in out["rows"]} == {"x", "pinterest"}
    with pytest.raises(ValueError, match="networks"):
        posting.stop_from(_day(1), ["myspace"])
    for bad in ("", "tomorrow", "30/11/2026"):
        with pytest.raises(ValueError, match="from"):
            posting.stop_from(bad)


def test_slugs_narrow_the_stop_to_those_reels(bookings):
    """29 Nov 2026: reels found to show a town tyre shop as the ranch had their bookings stopped, and only theirs."""
    out = posting.stop_from(_day(1), slugs=["story-r-3", "r-4"])
    assert {r["slug"] for r in out["rows"]} == {"r-3", "r-4"}
    assert {r["network"] for r in out["rows"]} == {"tiktok", "pinterest", "linkedin", "gbp"}
    both = posting.stop_from(_day(1), ["gbp"], slugs=["r-4"])
    assert [r["network"] for r in both["rows"]] == ["gbp"]
    assert posting.stop_from(_day(1), slugs=["nobody"])["total"] == 0


def test_a_day_in_the_past_never_reaches_what_already_went_or_is_going_now(bookings):
    past = posting.record("r-p", "bluesky", "queued", (datetime.now(timezone.utc) - timedelta(hours=1)).isoformat(timespec="minutes"))
    out = posting.stop_from(_day(-3))
    ids = {r["id"] for r in out["rows"]}
    assert past not in ids and bookings["today_yt"] in ids  # from now on: later today counts, an hour ago does not


def test_a_real_run_takes_back_what_the_studio_can_and_leaves_the_rest(bookings, monkeypatch):
    from studio import youtube
    from studio.connectors import facebook

    calls = []
    monkeypatch.setattr(youtube, "unschedule", lambda vid: calls.append(("yt", vid)) or {"id": vid, "privacy": "private", "publishAt": None, "was": "x"})
    monkeypatch.setattr(youtube, "delete_video", lambda vid: pytest.fail("a stopped Short is kept, never deleted"))
    monkeypatch.setattr(facebook, "delete", lambda rid: calls.append(("fb", rid)))
    steps = []
    out = posting.stop_from(_day(1), dry_run=False, on_step=lambda i, n, label: steps.append((i, n)))
    b = bookings
    assert out["dryRun"] is False and out["done"] == 6 and out["failed"] == 0
    assert sorted(calls) == [("fb", "1234567890"), ("yt", "abcDEF12345")] and steps[-1] == (6, 6)
    for k in ("bsky", "story", "plan", "failed"):
        assert _row(b[k]) is None  # the studio's own rows: removed, as drop() does
    yt = _row(b["yt"])
    assert yt["status"] == "dropped" and yt["remote_id"] == "abcDEF12345" and f"stopped from {_day(1)}" in yt["note"]
    fb = _row(b["fb"])
    assert fb["status"] == "dropped" and f"stopped from {_day(1)}" in fb["note"]
    for k in ("x", "tt", "pin", "li", "gbp", "line"):
        assert _row(b[k])["status"] == "scheduled"  # helper and by-hand rows wait for their own confirmation
    assert [r["id"] for r in out["left"]["helper"]] == [b["x"], b["tt"]]
    assert {r["network"] for r in out["left"]["by-hand"]} == {"pinterest", "linkedin", "gbp", "line-oa"}
    assert _row(b["today_yt"])["status"] == "scheduled" and _row(b["posted"])["status"] == "posted"


def test_one_refusal_is_kept_on_its_row_and_the_rest_go_on(bookings, monkeypatch):
    from studio import youtube
    from studio.connectors import facebook

    def refuse(vid):
        raise RuntimeError("YouTube 403: quotaExceeded")
    monkeypatch.setattr(youtube, "unschedule", refuse)
    monkeypatch.setattr(facebook, "delete", lambda rid: None)
    out = posting.stop_from(_day(1), dry_run=False)
    yt = next(r for r in out["rows"] if r["id"] == bookings["yt"])
    assert yt["done"] is False and "quotaExceeded" in yt["error"] and out["failed"] == 1 and out["done"] == 5
    assert _row(bookings["yt"])["status"] == "scheduled"  # still booked: nothing claims it stopped
    assert _row(bookings["fb"])["status"] == "dropped"


def test_a_by_hand_or_helper_row_is_dropped_only_when_confirmed_and_keeps_its_history(bookings):
    b = bookings
    posting.stop_from(_day(1), ["pinterest"], dry_run=False)
    assert _row(b["pin"])["status"] == "scheduled"
    out = posting.stopped(b["pin"], _day(1))
    row = _row(b["pin"])
    assert out["status"] == "dropped" and row["status"] == "dropped" and f"stopped from {_day(1)} (removed by hand)" in row["note"]
    assert posting.stopped(b["pin"], _day(1)).get("already") is True and _row(b["pin"])["note"] == row["note"]  # ticked twice
    posting.stopped(b["x"], _day(1), "taken off X in your Chrome")
    assert "taken off X in your Chrome" in _row(b["x"])["note"]
    with pytest.raises(ValueError, match="posted"):
        posting.stopped(b["posted"], _day(1))
    assert posting.stopped(b["plan"], _day(1))["status"] == "removed" and _row(b["plan"]) is None
    with pytest.raises(KeyError):
        posting.stopped(99999, _day(1))


def test_a_queued_photo_story_is_taken_back_through_its_set(monkeypatch):
    from studio import stills

    pid = posting.record("set-1", "photo-story", "queued", _at(1, "12:15"))
    seen = []

    def unschedule(set_id):
        seen.append(set_id)
        posting.drop(pid)
        return {"unbooked": 1}
    monkeypatch.setattr(stills, "unschedule_story", unschedule)
    out = posting.stop_from(_day(1), dry_run=False)
    assert seen == ["set-1"] and out["done"] == 1 and _row(pid) is None


def test_youtube_unschedule_reads_again_while_youtube_still_shows_the_old_time(monkeypatch):
    """29 Nov 2026, second stop run: the first re-read of all 10 Shorts still showed the publish time; a minute later
    every one was cleared. The stop reads again (UNSCHEDULE_WAITS) before calling it a failure."""
    from studio import youtube

    held = {"privacyStatus": "private", "publishAt": "2026-12-01T10:00:00Z"}
    reads = iter([dict(held), dict(held), dict(held), {"privacyStatus": "private"}])
    waits = []
    monkeypatch.setattr(youtube, "UNSCHEDULE_WAITS", (0, 1, 2, 3))
    monkeypatch.setattr(youtube.time, "sleep", waits.append)
    monkeypatch.setattr(youtube, "_one", lambda vid, part: {"status": next(reads)})
    monkeypatch.setattr(youtube, "_put", lambda path, res, **p: {"status": dict(held)})
    out = youtube.unschedule("abcDEF12345")
    assert out["publishAt"] is None and out["was"] == "2026-12-01T10:00:00Z" and waits == [0, 1, 2]
    monkeypatch.setattr(youtube, "_one", lambda vid, part: {"status": dict(held)})
    with pytest.raises(RuntimeError, match="kept"):
        youtube.unschedule("abcDEF12345")  # still there after every read: a real failure
    assert waits[-4:] == [0, 1, 2, 3]


def test_youtube_unschedule_keeps_the_short_private_with_no_publish_time(monkeypatch):
    from studio import youtube

    monkeypatch.setattr(youtube.time, "sleep", lambda s: None)  # it asks YouTube again after a while; 45 s of waiting here

    held = {"privacyStatus": "private", "publishAt": "2026-12-01T10:00:00Z", "selfDeclaredMadeForKids": False, "embeddable": True,
            "license": "youtube", "containsSyntheticMedia": False}
    sent = []
    # YouTube as seen live (29 Nov 2026): the update's answer still shows the old publish time; a read after it does not.
    state = {"now": dict(held)}

    def put(path, res, **p):
        sent.append((path, res, p))
        state["now"] = dict(res["status"])
        return {"status": dict(held)}

    monkeypatch.setattr(youtube, "_one", lambda vid, part: {"status": dict(state["now"])})
    monkeypatch.setattr(youtube, "_put", put)
    out = youtube.unschedule("abcDEF12345")
    path, res, params = sent[0]
    assert path == "videos" and params == {"part": "status"} and res["id"] == "abcDEF12345"
    assert "publishAt" not in res["status"] and res["status"]["privacyStatus"] == "private"
    assert res["status"]["license"] == "youtube" and res["status"]["embeddable"] is True  # the other fields go back as they were
    assert out == {"id": "abcDEF12345", "privacy": "private", "publishAt": None, "was": "2026-12-01T10:00:00Z"}

    monkeypatch.setattr(youtube, "_one", lambda vid, part: {"status": {"privacyStatus": "public"}})
    with pytest.raises(RuntimeError, match="out already"):
        youtube.unschedule("abcDEF12345")
    monkeypatch.setattr(youtube, "_one", lambda vid, part: {"status": {"privacyStatus": "private"}})
    assert youtube.unschedule("abcDEF12345")["was"] is None and len(sent) == 1  # already off its schedule: nothing sent
    monkeypatch.setattr(youtube, "_one", lambda vid, part: {"status": dict(held)})  # a re-read that still has the time
    monkeypatch.setattr(youtube, "_put", lambda path, res, **p: {"status": {"privacyStatus": "private"}})
    with pytest.raises(RuntimeError, match="kept"):
        youtube.unschedule("abcDEF12345")


def test_the_service_answers_a_dry_run_and_a_confirmation(bookings):
    from studio import service

    out = service.handle({"cmd": "posts", "action": "stop", "from": _day(1), "networks": ["linkedin"]})
    assert out["dryRun"] and [r["id"] for r in out["rows"]] == [bookings["li"]]
    assert _row(bookings["li"])["status"] == "scheduled"
    assert service.handle({"cmd": "posts", "action": "stopped", "id": bookings["li"], "from": _day(1)})["status"] == "dropped"


def test_over_cap_takes_back_only_what_is_past_the_weekly_limit_keeping_the_earliest():
    """2 Dec 2026: weeks booked before the 5-a-week limit held 11 YouTube Shorts; only the 6 latest of that week go."""
    monday = datetime.now(timezone.utc).astimezone(posting.audience_tz()).date()
    monday += timedelta(days=7 - monday.weekday())  # next week's Monday: every booking is still ahead
    zone = posting.audience_tz()
    at = lambda d, h=19: datetime.combine(monday + timedelta(days=d), datetime.min.time(), zone).replace(hour=h).isoformat(timespec="minutes")
    yt = [posting.record(f"r-{i}", "youtube", "scheduled", at(i % 7, 8 + i), f"vid{i:08d}") for i in range(7)]
    bs = [posting.record(f"r-{i}", "bluesky", "queued", at(i)) for i in range(3)]
    nxt = posting.record("r-9", "youtube", "scheduled", at(7), "vidNEXTWEEK")  # the week after: its own count
    out = posting.stop_from(monday.isoformat(), over_cap=5)
    assert [r["id"] for r in out["rows"]] == yt[5:] and out["overCap"] == 5, "the two latest YouTube bookings of the week"
    assert not set(bs) & {r["id"] for r in out["rows"]} and nxt not in {r["id"] for r in out["rows"]}
    assert posting.over_cap_ids(2) >= set(yt[2:]) | {bs[2]}


# ---------- a post that may be on the network after all (28 Dec 2026) ----------
def _since(step, minutes):
    return f"{step} since {(datetime.now(timezone.utc) - timedelta(minutes=minutes)).isoformat()}"


@pytest.fixture
def doubts():
    return {"x": posting.record("m-1", "x", "failed", _at(5), note=posting.MAYBE + "no answer"),
            "yt": posting.record("m-2", "youtube", "failed", _at(5), note=posting.MAYBE + "no answer"),
            "yt_id": posting.record("m-3", "youtube", "failed", _at(6), "abcDEF12345", note=posting.MAYBE + "no answer"),
            "li": posting.record("m-4", "linkedin", "failed", _at(5), note=posting.MAYBE + "no answer"),
            "stopped": posting.record("m-5", "youtube", "queued", _at(7), note=_since("publishing", 45)),
            "refused": posting.record("m-6", "x", "failed", _at(5), note="X said no")}


def test_stop_never_forgets_a_post_that_may_be_out(doubts, monkeypatch):
    from studio import youtube

    private = []
    monkeypatch.setattr(youtube, "unschedule", lambda vid: private.append(vid) or {"was": "2027"})
    want = {"x": "helper", "yt": "by-hand", "yt_id": "youtube", "li": "by-hand", "stopped": "by-hand", "refused": "drop"}
    dry = {r["id"]: r for r in posting.stop_from(_day(1))["rows"]}
    assert {k: dry[i]["how"] for k, i in doubts.items()} == want
    assert {k for k, i in doubts.items() if dry[i].get("maybe")} == set(want) - {"refused"}
    assert _row(doubts["stopped"])["status"] == "queued", "a dry run changes nothing"
    out = posting.stop_from(_day(1), dry_run=False)
    assert (out["done"], out["failed"]) == (2, 0) and private == ["abcDEF12345"]
    assert [r["id"] for r in out["left"]["helper"]] == [doubts["x"]] and len(out["left"]["by-hand"]) == 3
    assert _row(doubts["refused"]) is None and _row(doubts["yt_id"])["status"] == "dropped"
    for k in ("x", "yt", "li", "stopped"):
        assert posting.maybe_out(_row(doubts[k])), k + " waits for somebody to look"
    assert posting.stopped(doubts["yt"], _day(1))["status"] == "dropped" and "stopped from" in _row(doubts["yt"])["note"]


def test_remove_waits_until_somebody_looked_at_a_half_handed_over_post(doubts):
    with pytest.raises(ValueError, match="look on the network first"):
        posting.drop(doubts["stopped"])
    assert [r["id"] for r in posting.leave_to_person()] == [doubts["stopped"]] and "YouTube" in _row(doubts["stopped"])["note"]
    posting.drop(doubts["stopped"])  # they looked: it is not there
    assert _row(doubts["stopped"]) is None
