"""The posting log and YouTube's guard rails: plans become reminders, a reel is not sent twice,
a schedule is always in the future, and the stored token is never readable as text."""
from datetime import datetime, timedelta

import pytest

from studio import posting, youtube


def test_a_plan_becomes_a_reminder_then_a_posted_record():
    at = (datetime.now() + timedelta(days=1)).replace(hour=19, minute=0, second=0, microsecond=0).isoformat(timespec="minutes")
    pid = posting.plan("test-reel", "instagram", at)
    row = next(p for p in posting.posts() if p["id"] == pid)
    # Stored with its offset: the same moment, readable the same way whatever the computer's or audience's zone.
    assert row["status"] == "planned" and datetime.fromisoformat(row["at"]) == datetime.fromisoformat(at).astimezone()
    assert datetime.fromisoformat(row["at"]).tzinfo is not None

    cal = posting.ics(pid)
    assert "BEGIN:VEVENT" in cal and "TRIGGER:-PT10M" in cal and "Post test-reel on instagram" in cal
    assert "\r\n" in cal

    with pytest.raises(ValueError):
        posting.done(pid, "http://not-https.example")
    posting.done(pid, "https://www.instagram.com/reel/abc/")
    row = next(p for p in posting.posts() if p["id"] == pid)
    assert row["status"] == "posted" and row["url"].startswith("https://")
    with pytest.raises(ValueError):
        posting.drop(pid)  # what went out stays on record


def test_marking_posted_keeps_the_time_it_really_went_out():
    # A scheduled post that went out by itself keeps its scheduled time when "Mark posted" is pressed later;
    # a given time wins; a plan marked posted without a time is stamped now.
    past = (datetime.now() - timedelta(hours=14)).replace(second=0, microsecond=0).isoformat(timespec="minutes")
    pid = posting.plan("test-reel", "tiktok", (datetime.now() + timedelta(days=1)).isoformat(timespec="minutes"))
    posting.booked(pid, "https://www.tiktok.com/@x/video/1", past)
    posting.done(pid, "https://www.tiktok.com/@x/video/1")
    assert posting.aware(next(p for p in posting.posts() if p["id"] == pid)["at"]) == posting.aware(past)  # same moment, now with its offset

    pid2 = posting.plan("test-reel", "x", (datetime.now() + timedelta(days=1)).isoformat(timespec="minutes"))
    posting.done(pid2, "https://x.com/a/status/1", "2026-11-08T20:00+09:00")
    assert next(p for p in posting.posts() if p["id"] == pid2)["at"].startswith("2026-11-08T20:00")

    pid3 = posting.plan("test-reel", "threads", (datetime.now() + timedelta(days=1)).isoformat(timespec="minutes"))
    before = datetime.now().replace(second=0, microsecond=0)
    posting.done(pid3, "https://www.threads.com/@x/post/1")
    assert posting.aware(next(p for p in posting.posts() if p["id"] == pid3)["at"]) >= before.astimezone()


def test_only_known_networks_can_be_planned_and_plans_can_be_dropped():
    with pytest.raises(ValueError):
        posting.plan("test-reel", "myspace", "2030-01-01T10:00")
    pid = posting.plan("test-reel", "threads", "2030-01-01T10:00")
    posting.drop(pid)
    assert all(p["id"] != pid for p in posting.posts())


def test_a_schedule_must_be_at_least_15_minutes_ahead():
    with pytest.raises(RuntimeError):
        youtube._rfc3339((datetime.now() + timedelta(minutes=5)).isoformat(timespec="minutes"))
    out = youtube._rfc3339((datetime.now() + timedelta(days=2)).isoformat(timespec="minutes"))
    assert out.endswith("Z") and "T" in out


def test_a_reel_already_on_youtube_is_not_uploaded_twice(monkeypatch):
    from studio import publish

    monkeypatch.setattr(publish, "review_status", lambda slug: "approved")
    posting.record("dup-reel", "youtube", "scheduled", "2030-01-01T19:00", "abc123", "https://youtube.com/shorts/abc123")
    with pytest.raises(RuntimeError, match="already on YouTube"):
        youtube.upload("dup-reel", at="2030-01-02T19:00")


def test_the_stored_token_is_not_plain_text(tmp_path, monkeypatch):
    monkeypatch.setattr(youtube, "SECRETS", tmp_path)
    youtube._save_token({"refresh_token": "1//secret-refresh-value", "access_token": "x", "expires": 0})
    raw = (tmp_path / "youtube_token.bin").read_bytes()
    if youtube.sys.platform == "win32":
        assert b"secret-refresh-value" not in raw
    assert youtube._load_token()["refresh_token"] == "1//secret-refresh-value"


def test_sign_in_state_must_match(tmp_path, monkeypatch):
    monkeypatch.setattr(youtube, "SECRETS", tmp_path)
    monkeypatch.setattr(youtube, "client", lambda: ("id.apps.googleusercontent.com", "s"))
    url = youtube.auth_url()
    assert "code_challenge_method=S256" in url and "access_type=offline" in url and "127.0.0.1%3A4317%2Foauth%2Fyoutube" in url
    with pytest.raises(RuntimeError, match="state did not match"):
        youtube.exchange("code", "wrong-state")


def test_youtube_refuses_a_reel_nobody_approved(monkeypatch):
    from studio import publish

    monkeypatch.setattr(publish, "review_status", lambda slug: "rendered")
    with pytest.raises(RuntimeError, match="not approved"):
        youtube.upload("unapproved-reel", at="2030-01-02T19:00")


def test_post_times_are_stored_with_their_offset():
    # A bare time is this computer's local time; a time with an offset keeps it; junk is left for the caller to reject.
    bare = "2026-11-10T18:00"
    stored = datetime.fromisoformat(posting.with_offset(bare))
    assert stored == datetime.fromisoformat(bare).astimezone() and stored.tzinfo is not None
    assert posting.with_offset("2026-11-10T19:00+09:00") == "2026-11-10T19:00+09:00"
    assert posting.with_offset("2026-11-10T10:00Z") == "2026-11-10T10:00+00:00"
    assert posting.with_offset(None) is None and posting.with_offset("soon") == "soon"


def test_a_studio_held_post_moves_but_one_a_day_and_network_bookings_stay():
    from datetime import timezone as tz
    base = (datetime.now(tz.utc) + timedelta(days=30)).replace(hour=10, minute=0, second=0, microsecond=0)
    a = posting.queue("move-test-a", "bluesky", base.isoformat(timespec="minutes"))
    b = posting.queue("move-test-b", "bluesky", (base + timedelta(days=1)).isoformat(timespec="minutes"))
    got = posting.move(a, (base + timedelta(days=2)).isoformat(timespec="minutes"))
    assert datetime.fromisoformat(got) == base + timedelta(days=2)
    with pytest.raises(ValueError, match="one a day"):
        posting.move(a, (base + timedelta(days=1, hours=2)).isoformat(timespec="minutes"))
    with pytest.raises(ValueError, match="15 minutes"):
        posting.move(a, datetime.now(tz.utc).isoformat(timespec="minutes"))
    c = posting.record("move-test-c", "facebook", "scheduled", (base + timedelta(days=3)).isoformat(timespec="minutes"))
    with pytest.raises(ValueError, match="booked on the network"):
        posting.move(c, (base + timedelta(days=4)).isoformat(timespec="minutes"))
    # An explainer has a slot of its own beside the day's reel (27 Nov 2026), but two explainers still do not share a day.
    e = posting.queue("ex-move-test", "bluesky", (base + timedelta(days=5)).isoformat(timespec="minutes"))
    got = posting.move(e, (base + timedelta(days=1, hours=11)).isoformat(timespec="minutes"))
    assert datetime.fromisoformat(got) == base + timedelta(days=1, hours=11)
    f = posting.queue("ex-move-test-2", "bluesky", (base + timedelta(days=6)).isoformat(timespec="minutes"))
    with pytest.raises(ValueError, match="one a day"):
        posting.move(f, (base + timedelta(days=1, hours=12)).isoformat(timespec="minutes"))
    for pid in (a, b, e, f):
        posting.drop(pid)


def test_a_bare_time_is_stored_in_the_audiences_zone_and_every_writer_keeps_an_offset(monkeypatch):
    """BL-060: one YouTube booking was stored with no offset ("2026-11-27T18:00", written on a PC at +08:00 for 19:00
    in Japan). Writers store the audience's zone (STUDIO_TZ); readers take an old bare time as this PC's time."""
    monkeypatch.setenv("STUDIO_TZ", "Asia/Tokyo")
    bare = "2026-11-27T18:00"
    stored = posting.with_offset(bare)
    assert stored.endswith("+09:00") and datetime.fromisoformat(stored) == datetime.fromisoformat(bare).astimezone()
    assert posting.with_offset("2026-11-27T18:00+08:00") == "2026-11-27T18:00+08:00"  # an offset is kept as given
    monkeypatch.setenv("STUDIO_TZ", "")
    assert posting.with_offset(bare) == datetime.fromisoformat(bare).astimezone().isoformat(timespec="minutes")
    assert posting.aware(bare) == datetime.fromisoformat(bare).astimezone() and posting.aware("x") is None
    monkeypatch.setenv("STUDIO_TZ", "Asia/Tokyo")
    later = (datetime.now() + timedelta(days=2)).replace(second=0, microsecond=0).isoformat(timespec="minutes")
    pid = posting.plan("tz-reel", "tiktok", later)
    posting.booked(pid, "", later)
    row = next(p for p in posting.posts() if p["id"] == pid)
    assert row["at"].endswith("+09:00")
    pid2 = posting.plan("tz-reel", "x", later)
    posting.done(pid2, "")
    assert datetime.fromisoformat(next(p for p in posting.posts() if p["id"] == pid2)["at"]).tzinfo is not None


def test_a_bare_time_somebody_gives_is_on_the_audiences_clock(monkeypatch):
    """30 Dec 2026: "19:00" for an audience in Japan was planned at 20:00 there, on a computer one hour behind it."""
    monkeypatch.setenv("STUDIO_TZ", "Asia/Tokyo")
    at = lambda pid: next(p for p in posting.posts() if p["id"] == pid)["at"]  # noqa: E731
    pid = posting.plan("their-clock", "x", "2099-01-05T19:00")
    assert at(pid) == "2099-01-05T19:00+09:00"
    assert posting.move(pid, "2099-01-06T08:30") == "2099-01-06T08:30+09:00"
    posting.booked(pid, "", "2099-01-07T07:15")
    assert at(pid) == "2099-01-07T07:15+09:00"
    assert posting.said("2099-01-05T19:00+02:00") == "2099-01-05T19:00+02:00" and posting.said("soon") == "soon"
    now = posting.plan("their-clock", "threads", "2099-01-05T19:00")
    posting.done(now)  # the clock read here is this computer's, whatever the audience's zone
    assert abs((datetime.fromisoformat(at(now)) - datetime.now().astimezone()).total_seconds()) < 120
    monkeypatch.setenv("STUDIO_TZ", "")
    assert posting.said("2099-01-05T19:00") == posting.with_offset("2099-01-05T19:00")


def test_a_booking_taken_back_is_kept_as_dropped_history():
    pid = posting.record("drop-hist", "facebook", "scheduled", "2026-12-24T12:00+09:00", "555", "")
    posting.settle(pid, "dropped", note="taken off Facebook")
    row = next(p for p in posting.posts() if p["id"] == pid)
    assert row["status"] == "dropped" and row["remote_id"] == "555" and row["at"] == "2026-12-24T12:00+09:00"
    with pytest.raises(ValueError):
        posting.settle(pid, "gone")


def test_a_skip_written_with_the_review_slug_is_stored_under_the_reel():
    # 30 Nov 2026: Skip rows for story-warm-1129-4 were never read by Plan posts, which matches warm-1129-4.
    posting.skip("story-skip-test-1130")
    rows = [p for p in posting.posts() if p["network"] == "all" and "skip-test-1130" in p["slug"]]
    assert [(r["slug"], r["status"]) for r in rows] == [("skip-test-1130", "skipped")]
    posting.skip("story-skip-test-1130", on=False)
    assert not [p for p in posting.posts() if p["network"] == "all" and "skip-test-1130" in p["slug"]]


def _events(text: str) -> list[dict]:
    """The events of a calendar, each {name: value}, with the folded lines joined again."""
    lines = text.replace("\r\n ", "").split("\r\n")
    out = []
    for x in lines:
        if x == "BEGIN:VEVENT":
            out.append({})
        elif out and ":" in x:
            out[-1].setdefault(x.split(":", 1)[0], x.split(":", 1)[1])
    return out


def test_the_calendar_holds_every_booking_and_only_title_network_and_time(tmp_path, monkeypatch):
    import json

    from studio import config

    monkeypatch.setattr(config, "PROJECTS", tmp_path)
    (tmp_path / "cal-a.json").write_text(json.dumps({"beats": [{"kind": "hook", "ja": "朝の\nコーヒー, 一杯; どうぞ" + "。とても長い題名です" * 6}]}), encoding="utf-8")
    now = datetime.now().astimezone().replace(second=0, microsecond=0)
    at = lambda days: (now + timedelta(days=days)).isoformat(timespec="minutes")  # noqa: E731
    ids = {k: posting.record("cal-a", net, status, at(days), note="a private note", url="https://example.com/secret")
           for k, net, status, days in [("hand", "tiktok", "planned", 1), ("sent", "bluesky", "queued", 2), ("held", "youtube", "scheduled", 400), ("out", "x", "posted", -3),
                                        ("old", "x", "posted", -90), ("failed", "x", "failed", 1), ("gone", "x", "dropped", 1)]}
    text = posting.calendar("My cafe; two", now=now)
    assert "a private note" not in text and "example.com" not in text and str(config.READY) not in text
    assert all(len(x.encode("utf-8")) <= 75 for x in text.split("\r\n")), "RFC 5545: 75 bytes a line"
    assert "X-WR-CALNAME:My cafe\\; two\r\n" in text
    mine = {e["UID"].split("@")[0].rsplit("-", 1)[1]: e for e in _events(text)}
    assert {k for k, i in ids.items() if str(i) in mine} == {"hand", "sent", "held", "out"}
    hand, held = mine[str(ids["hand"])], mine[str(ids["held"])]
    monkeypatch.setattr(config, "RANCH", False)
    here = {e["UID"] for e in _events(posting.calendar("a", now=now))}
    monkeypatch.setattr(config, "DATA", tmp_path / "second-project")
    assert here and not here & {e["UID"] for e in _events(posting.calendar("b", now=now))}, "two projects in one calendar"
    assert hand["SUMMARY"].startswith("Post by hand: 朝の コーヒー\\, 一杯\\; どうぞ") and hand["TRIGGER"] == "-PT10M"
    assert "TRIGGER" not in held and held["SUMMARY"].endswith("· YouTube")
    assert held["DTSTART"] == posting._stamp(now + timedelta(days=400))
    assert "自分で投稿：" in "".join(e["SUMMARY"] for e in _events(posting.calendar(ja=True, now=now)))
