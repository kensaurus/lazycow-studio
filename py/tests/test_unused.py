"""Why an approved video is not booked (studio.unused): one reason per network, the day it could go, and what to do."""
import json
import re
from datetime import datetime, timedelta, timezone

import pytest

from studio import live, posting, unused
from studio.config import ROOT
from studio.db import connect

JST = timezone(timedelta(hours=9))
NOW = datetime(2027, 3, 1, 10, 0, tzinfo=JST)  # a Monday
CHANNELS = {"youtube": {"id": "youtube-shorts", "ahead": 60, "maxSec": 60, "send": "studio"},
            "bluesky": {"id": "bluesky", "ahead": 60, "maxSec": 180, "send": "studio"}}


def day(n, hour=19):
    return (NOW + timedelta(days=n)).replace(hour=hour).isoformat(timespec="minutes")


@pytest.fixture
def world(monkeypatch):
    """{slug: manifest}: approved videos with nothing booked, on two networks that are connected."""
    monkeypatch.setenv("STUDIO_TZ", "Asia/Tokyo")
    with connect() as con:
        con.execute("DELETE FROM posts")
    men, book = {}, {"window": 30, "max": 0.55, "footageWeight": 0.7, "edge": 21, "shots": {}, "alike": {}, "lines": {}, "season": {}}
    monkeypatch.setattr(unused, "_manifests", lambda: men)
    monkeypatch.setattr(unused, "_approved", lambda: set(men))
    monkeypatch.setattr(unused, "_spec", lambda: CHANNELS)
    monkeypatch.setattr("studio.asking.must_follow", lambda: {})

    def add(slug, **m):
        men[slug] = {"slug": slug, "title": m.pop("title", f"Title of {slug}"), "durationSec": 20, **m}
        return slug
    yield add, book
    with connect() as con:
        con.execute("DELETE FROM posts")


def ask(book, **kw):
    kw = {"ready": {"youtube": True, "bluesky": True}, "paused": [], **kw}
    out = unused.why(now=NOW, book=book, **kw)
    return out, {v["slug"]: v for v in out["videos"]}


def test_every_free_video_has_one_reason_and_a_next_step(world):
    add, book = world
    add("bread-1")
    add("snow-1")
    add("soup-1", durationSec=70)
    add("tea-1", title="Morning tea")
    add("tea-2", title="Morning tea")
    add("cake-1")
    add("cake-2")
    book["season"]["snow-1"] = "winter"
    book["shots"] = {"cake-1": [["a.mp4", 5], ["b.mp4", 5]], "cake-2": [["a.mp4", 5], ["b.mp4", 5]]}
    posting.record("cake-1", "youtube", "posted", day(-10))
    posting.record("cake-1", "bluesky", "posted", day(-10))
    posting.record("tea-1", "youtube", "scheduled", day(4))
    posting.record("bread-9", "bluesky", "posted", day(-1))
    posting.skip("tea-2")
    out, by = ask(book)
    assert out["approved"] == 7 and out["booked"] == 1 and out["free"] == 6 and sum(out["counts"].values()) == 6
    assert "tea-1" not in by  # booked: not a question
    assert by["bread-1"]["code"] == "ready" and by["bread-1"]["networks"]["youtube"]["from"] == "2027-03-01"
    assert by["soup-1"]["networks"]["youtube"] == {"code": "not_for", "from": None}
    soup = ask(book, slug="story-soup-1")[0]["videos"]
    assert len(soup) == 1 and "70 s" in soup[0]["networks"]["youtube"]["why"]
    with pytest.raises(ValueError, match="not an approved"):
        ask(book, slug="nothing-1")
    assert by["snow-1"]["code"] == "ready"  # the winter's edge: until 21 March
    assert by["cake-1"]["code"] == "had" and by["cake-1"]["been"] == ["bluesky", "youtube"]
    assert by["cake-2"]["code"] == "repeats" and by["cake-2"]["from"] == "2027-03-22"  # 30 days and one after 19 February
    assert by["tea-2"]["code"] == "dont_post"
    assert by["tea-2"]["networks"] == {} and "Don't post" in by["tea-2"]["why"]
    for v in out["videos"]:
        assert all(v[k] for k in ("why", "whyJa", "do", "doJa")), v
        full = ask(book, slug=v["slug"])[0]["videos"][0]
        assert {k: full[k] for k in full if k != "networks"} == {k: v[k] for k in v if k != "networks"}
        assert all(all(x[k] for k in ("why", "whyJa", "do", "doJa")) for x in full["networks"].values())
    json.dumps(out)


def test_a_video_of_another_season_says_when_it_can_go(world):
    add, book = world
    add("leaves-1")
    book["season"]["leaves-1"] = "autumn"
    _, by = ask(book)
    assert by["leaves-1"]["code"] == "out_of_season" and by["leaves-1"]["from"] == "2027-08-11" and "11 Aug" in by["leaves-1"]["do"]


def test_the_weekly_limit_is_said_as_that_and_a_higher_one_opens_days(world):
    add, book = world
    add("bread-1")
    for n in range(14):
        for net in ("youtube", "bluesky"):
            if (n % 7) in (0, 1, 2, 4, 5):
                posting.record(f"t{n}-{net}", net, "scheduled", day(n))
    out, by = ask(book, days=14)
    assert by["bread-1"]["code"] == "week_full" and by["bread-1"]["from"] == "2027-03-15" and out["networks"][0]["openDays"] == []
    live.save_settings({"plan": {"perWeek": 7}})
    out, by = ask(book, days=14)
    assert by["bread-1"]["code"] == "ready" and out["networks"][0]["openDays"] == ["2027-03-04", "2027-03-07", "2027-03-11", "2027-03-14"]


def test_a_network_that_is_not_connected_is_not_the_reason_when_another_is(world):
    add, book = world
    add("bread-1")
    _, by = ask(book, ready={"youtube": False, "bluesky": True})
    assert by["bread-1"]["code"] == "ready" and by["bread-1"]["networks"]["youtube"]["code"] == "not_connected"
    out, by = ask(book, ready={"youtube": False, "bluesky": False})
    assert by["bread-1"]["code"] == "not_connected" and "Accounts" in by["bread-1"]["do"]


def test_a_paused_network_says_so(world):
    add, book = world
    add("bread-1")
    out, by = ask(book, paused=["youtube", "bluesky"])
    assert by["bread-1"]["code"] == "paused" and out["networks"][0]["paused"] and out["networks"][0]["openDays"] == []


def test_an_answer_waits_for_its_question(world, monkeypatch):
    add, book = world
    add("ask-1")
    add("reply-1")
    monkeypatch.setattr("studio.asking.must_follow", lambda: {"reply-1": "ask-1"})
    _, by = ask(book)
    assert by["reply-1"]["code"] == "waits_question" and "ask-1" in by["reply-1"]["why"] and by["ask-1"]["code"] == "ready"


def test_the_rules_have_the_planners_numbers():
    js = (ROOT / "server" / "helper.mjs").read_text(encoding="utf-8")

    def of(name):
        return re.search(rf"^export const {name} = (.+?);", js, re.M)[1]
    assert int(of("PER_WEEK")) == unused.PER_WEEK and int(of("HEADLINE_DAYS")) == unused.HEADLINE_DAYS and int(of("EXPLAINER_GAP")) == unused.EXPLAINER_GAP
    for name in ("GAP", "THEME_DAYS"):
        assert {k: int(v) for k, v in re.findall(r"(\w+): (\d+)", of(name))} == getattr(unused, name)


def test_the_command_answers_one_json_line(world, monkeypatch, capsys):
    import io

    add, _ = world
    add("bread-1")
    monkeypatch.setattr("studio.seen.book", lambda: None)
    monkeypatch.setattr("sys.stdin", io.StringIO('{"days": 7, "ready": {"youtube": true, "bluesky": true}}'))
    assert unused.main(["why"]) == 0
    out = json.loads(capsys.readouterr().out)
    assert out["days"] == 7 and out["videos"][0]["slug"] == "bread-1"
