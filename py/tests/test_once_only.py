"""Nothing goes out twice by itself: a lost answer on the publishing request is looked up on the network and never sent
again, two senders never take the same row, and a studio that stopped in the middle of a post leaves it to a person."""
import json
import urllib.error
from datetime import datetime, timedelta, timezone

import pytest

from studio import live, posting, publish, stills
from studio.connectors import bluesky, facebook, instagram_reel, instagram_story, kit
from studio.db import connect

LOST = urllib.error.URLError(TimeoutError("timed out"))
RESET = ConnectionResetError(10054, "reset")
BUSY = (503, {"error": {"message": "Service temporarily unavailable"}})


class Net:
    """A network by (method, piece of the address): each route is an answer, an error, or a list of them (the last repeats)."""

    def __init__(self, routes):
        self.routes, self.calls = routes, []

    def __call__(self, method, url, *, data=None, headers=None, timeout=120):
        self.calls.append((method, url, data))
        for (m, part), say in self.routes.items():
            if m == method and part in url:
                if isinstance(say, list):
                    say = say.pop(0) if len(say) > 1 else say[0]
                if isinstance(say, Exception):
                    raise say
                return say[0], {}, json.dumps(say[1]).encode()
        raise AssertionError(f"unexpected call {method} {url}")

    def count(self, part):
        return sum(part in u for _, u, _ in self.calls)


@pytest.fixture
def reel(tmp_path, monkeypatch):
    p = tmp_path / "reel.mp4"
    p.write_bytes(b"x" * 64)
    monkeypatch.setattr(kit, "_wait", lambda s: None)
    monkeypatch.setattr(publish, "file_for", lambda slug, n: (p, "hello"))
    monkeypatch.setattr(publish, "review_status", lambda slug: "approved")
    return p


# ---------- each network's last step ----------

NOW = datetime.now(timezone.utc).isoformat(timespec="seconds")


def _bluesky(mp, last, there):
    net = Net({("POST", "createRecord"): last, ("GET", "getRecord"): there})
    mp.setattr(bluesky, "account", lambda: ("did:plc:abc", "https://pds", "cafe.example", bluesky._http))
    mp.setattr(bluesky, "_check_limits", lambda *a: None)
    mp.setattr(bluesky, "_upload", lambda *a: {"ref": "blob"})
    mp.setattr(bluesky, "_aspect", lambda v: None)
    mp.setattr(bluesky, "_call", net)
    return bluesky, net, "createRecord", (200, {"uri": "at://did:plc:abc/app.bsky.feed.post/3abc"}), (400, {"error": "RecordNotFound"})


def _facebook(mp, last, there):
    steps = [(200, {"video_id": "77", "upload_url": "https://rupload/77"}), *(last if isinstance(last, list) else [last])]
    net = Net({("POST", "video_reels"): steps, ("POST", "rupload"): (200, {"success": True}), ("GET", "/77"): there})
    mp.setattr(facebook, "_load", lambda: {"page_id": "123", "token": "t"})
    mp.setattr(facebook, "_call", net)
    phase = lambda p: (200, {"status": {"video_status": "ready", "publishing_phase": p}})  # noqa: E731
    return facebook, net, "video_reels", phase({"status": "complete", "publish_status": "published"}), phase({"status": "not_started"})


def _instagram(mod, edge):
    def use(mp, last, there):
        net = Net({("POST", "/media_publish"): last, ("POST", "/9/media"): (200, {"id": "c1", "uri": "https://rupload/c1"}), ("POST", "rupload"): (200, {"success": True}),
                   ("GET", "/c1"): [(200, {"status_code": "FINISHED"}), *(there if isinstance(there, list) else [there])],
                   ("GET", f"/9/{edge}"): (200, {"data": [{"id": "m5", "timestamp": NOW}]}), ("GET", "/m5"): (200, {"permalink": "https://www.instagram.com/p/5/"})})
        mp.setattr(mod, "_creds", lambda: {"page_id": "123", "token": "t"})
        mp.setattr(mod, "account", lambda creds=None: {"id": "9", "username": "cafe", "followers": 10})
        mp.setattr(facebook, "_call", net)
        if mod is instagram_reel:
            mp.setattr(mod, "_quota_left", lambda *a: None)
            mp.setattr(mod, "trial_setting", lambda: None)
        return mod, net, "media_publish", (200, {"status_code": "PUBLISHED"}), (200, {"status_code": "FINISHED"})
    return use


NETS = {"bluesky": _bluesky, "facebook": _facebook, "instagram": _instagram(instagram_reel, "media"), "story": _instagram(instagram_story, "stories")}


@pytest.mark.parametrize("which", NETS)
@pytest.mark.parametrize("trouble", [LOST, RESET, BUSY], ids=["timeout", "reset", "503"])
def test_a_lost_answer_is_looked_up_and_the_post_is_sent_once(which, trouble, reel, monkeypatch):
    use = NETS[which]
    *_, yes, no = use(monkeypatch, trouble, None)
    mod, net, last, *_ = use(monkeypatch, trouble, [no, yes])  # there at the second look
    sent = mod.post(reel, "hello")
    assert sent["remote_id"], "found on the network: it counts as posted, with its own number"
    before = 1 if which == "facebook" else 0  # Facebook opens the upload at the same address
    assert net.count(last) == 1 + before
    mod, net, last, *_ = use(monkeypatch, trouble, no)
    with pytest.raises(kit.Unsure, match="did not say whether") as e:
        mod.post(reel, "hello")
    assert net.count(last) == 1 + before and not publish.passing(e.value)


@pytest.mark.parametrize("which", NETS)
def test_a_connection_that_never_began_is_worth_another_try_and_a_refusal_is_said(which, reel, monkeypatch):
    mod, *_ = NETS[which](monkeypatch, urllib.error.URLError(ConnectionRefusedError(10061, "refused")), None)
    with pytest.raises(RuntimeError) as e:
        mod.post(reel, "hello")
    assert publish.passing(e.value) and not isinstance(e.value, kit.Unsure)
    mod, *_ = NETS[which](monkeypatch, (400, {"error": {"message": "no", "code": 100}} if which != "bluesky" else {"error": "InvalidRequest", "message": "no"}), None)
    with pytest.raises(RuntimeError) as e:
        mod.post(reel, "hello")
    assert not isinstance(e.value, kit.Unsure) and "400" in str(e.value)


def test_blueskys_record_name_is_a_tid_and_later_ones_sort_after():
    import re
    import time

    a = bluesky.tid()
    time.sleep(0.002)
    b = bluesky.tid()
    assert re.fullmatch(r"[234567abcdefghij][234567a-z]{12}", a) and a < b


# ---------- the row ----------

class Fake:
    NAME, HOW, FIELDS, can_schedule = "Fake", "", [], False

    def __init__(self, act):
        self.act, self.calls = act, 0

    def status(self):
        return {"connected": True, "account": "@fake", "error": None}

    def post(self, video, text, at=None):
        self.calls += 1
        self.act(self)
        return {"url": "https://example.com/p/1", "remote_id": "r1", "scheduled": False}


def _due(slug, note="", net="bluesky", minutes=1):
    with connect() as con:
        con.execute("UPDATE posts SET status = 'dropped' WHERE status = 'queued'")
    at = (datetime.now(timezone.utc) - timedelta(minutes=minutes)).isoformat(timespec="seconds")
    return posting.record(slug, net, "queued", at, note=note)


def _row(pid):
    return next(p for p in posting.posts() if p["id"] == pid)


def _run(pid):
    return [r for r in publish.run_due() if r["id"] == pid]


def _use(monkeypatch, act):
    mod = Fake(act)
    monkeypatch.setattr(publish, "_registry", lambda: {"bluesky": mod})
    return mod


def _raise(err):
    raise err


def test_a_post_that_may_be_out_is_not_sent_again_whatever_was_tried_before(reel, monkeypatch):
    mod = _use(monkeypatch, lambda m: _raise(RuntimeError("could not reach Fake (HTTP 503)") if m.calls == 1 else kit.lost("Fake")))
    clock = {"t": datetime.now(timezone.utc).astimezone()}
    monkeypatch.setattr(publish, "_now", lambda: clock["t"])
    pid = _due("once-a")
    assert _run(pid)[0]["status"] == "retrying"
    clock["t"] += timedelta(minutes=11)
    assert _run(pid)[0]["status"] == "failed"
    assert posting.maybe_out(_row(pid)) and _row(pid)["note"].startswith("maybe out: Fake did not say")
    clock["t"] += timedelta(minutes=11)
    assert not _run(pid) and mod.calls == 2


def test_the_row_says_how_far_the_send_is_and_nobody_else_takes_it(reel, monkeypatch):
    seen = []

    def act(mod):
        seen.append(_row(pid)["note"].split(" ")[0])
        assert not posting.claim(pid) and pid not in [r["id"] for r in posting.due()]
        with pytest.raises(publish.AlreadySending):
            publish.publish("once-b", "bluesky", None, pid)
        assert not live.catch_up(datetime.now(timezone.utc) + timedelta(days=2))["missed"], "a row being sent is not a missed one"
        kit.going_out()
        seen.append(_row(pid)["note"].split(" ")[0])

    mod = _use(monkeypatch, act)
    pid = _due("once-b")
    assert _run(pid)[0]["status"] == "posted" and seen == ["sending", "publishing"] and mod.calls == 1
    assert _row(pid)["status"] == "posted" and not _row(pid)["note"]
    with pytest.raises(publish.AlreadySending):
        publish.publish("once-b", "bluesky", None, pid)
    assert _row(pid)["status"] == "posted" and mod.calls == 1


def _since(step, minutes):
    return f"{step} since {(datetime.now(timezone.utc) - timedelta(minutes=minutes)).isoformat(timespec='seconds')}"


def test_a_studio_that_stopped_in_the_middle(reel, monkeypatch):
    mod = _use(monkeypatch, lambda m: None)
    pid = _due("once-c", _since("publishing", 40))
    got = _run(pid)
    assert got[0]["status"] == "failed" and "stopped while it handed" in got[0]["error"] and mod.calls == 0 and posting.maybe_out(_row(pid))
    pid = _due("once-d", _since("publishing", 5))
    assert not _run(pid) and mod.calls == 0 and _row(pid)["status"] == "queued", "somebody may still be at it"
    pid = _due("once-e", _since("sending", 40))
    assert _run(pid)[0]["status"] == "posted" and mod.calls == 1, "nothing had been published yet: sent now"


def test_the_pause_a_network_asks_for_is_kept_through_the_whole_way(reel, monkeypatch):
    _use(monkeypatch, lambda m: _raise(kit.Later("could not reach Fake now (HTTP 503)", 1800)))
    pid = _due("once-f")
    assert _run(pid)[0]["status"] == "retrying"
    assert posting.retry_of(_row(pid)["note"])[1] - datetime.now(timezone.utc) > timedelta(minutes=28)


def test_a_photo_story_follows_the_same_rules(monkeypatch):
    monkeypatch.setattr(stills, "_meta", lambda s: {"id": s})
    monkeypatch.setattr(stills, "story_video", lambda s: "story.mp4")
    calls = []
    monkeypatch.setattr(instagram_story, "post", lambda v: calls.append(1) or _raise(kit.lost("Instagram")))
    pid = _due("set-1", net=stills.STORY_NET)
    assert _run(pid)[0]["status"] == "failed" and posting.maybe_out(_row(pid))
    assert not _run(pid) and len(calls) == 1
    pid = _due("set-2", _since("publishing", 40), net=stills.STORY_NET)
    assert "Look on Instagram" in _run(pid)[0]["error"] and len(calls) == 1


def test_tidying_up_leaves_a_post_that_may_be_out(monkeypatch):
    monkeypatch.setattr(live, "settings", lambda: {"tidy": {"on": True}})
    at = "2026-12-27T19:00:00+09:00"
    pid = posting.record("once-g", "facebook", "failed", at, note=posting.MAYBE + "x")
    posting.record("once-h", "facebook", "posted", at)
    live.tidy()
    assert posting.maybe_out(_row(pid))


# ---------- after the network's yes, and whoever took the row over ----------

@pytest.fixture
def town():
    """A server that answers one POST as told, counts them, and can stop in the middle of its words."""
    import threading
    from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

    class Town(BaseHTTPRequestHandler):
        status, stall, posts, quit = 200, False, 0, threading.Event()

        def do_POST(self):
            Town.posts += 1
            self.rfile.read(int(self.headers.get("Content-Length") or 0))  # unread words make Windows cut the line before the answer is read
            self.send_response(Town.status)
            self.send_header("Content-Length", "40" if Town.stall else "2")
            self.end_headers()
            self.wfile.write(b"{}")
            if Town.stall:
                Town.quit.wait(5)

        def log_message(self, *_a):
            pass

    server = ThreadingHTTPServer(("127.0.0.1", 0), Town)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    Town.url = f"http://127.0.0.1:{server.server_port}/"
    yield Town
    Town.quit.set()
    server.shutdown()
    server.server_close()


def _all_tries(monkeypatch, pid):
    """Every try the studio would make by itself within an hour."""
    clock = {"t": datetime.now(timezone.utc).astimezone()}
    monkeypatch.setattr(publish, "_now", lambda: clock["t"])
    for _ in range(6):
        publish.run_due()
        clock["t"] += timedelta(minutes=11)
    return _row(pid)


@pytest.mark.parametrize("status, stall", [(502, True), (200, True), (502, False), (504, False)])
def test_a_plugins_post_goes_out_once_whatever_becomes_of_the_answer(status, stall, town, reel, monkeypatch):
    town.status, town.stall = status, stall

    def act(_mod):
        a = kit.call("POST", town.url, data=b"x", timeout=0.4, name="Fake", once=True)
        kit.busy(a, "Fake")

    _use(monkeypatch, act)
    row = _all_tries(monkeypatch, _due(f"once-p{status}{stall}"))
    assert town.posts == 1 and posting.maybe_out(row)


def test_a_503_is_not_taken_and_is_tried_again(town, reel, monkeypatch):
    town.status = 503

    def act(_mod):
        kit.busy(kit.call("POST", town.url, data=b"x", timeout=30, name="Fake", once=True), "Fake")

    _use(monkeypatch, act)
    row = _all_tries(monkeypatch, _due("once-q"))
    assert town.posts == 3 and row["status"] == "failed" and not posting.maybe_out(row)


@pytest.mark.parametrize("after", [kit.Later("could not reach Fake"), KeyError("url"), ConnectionRefusedError(10061, "refused"), RuntimeError("timed out")])
def test_trouble_after_the_networks_yes_never_sends_again(after, town, reel, monkeypatch):
    def act(_mod):
        kit.call("POST", town.url, data=b"x", timeout=2, name="Fake", once=True)
        raise after

    _use(monkeypatch, act)
    row = _all_tries(monkeypatch, _due("once-r"))
    assert town.posts == 1 and posting.maybe_out(row) and "Fake took the post" in row["note"]


def test_a_refusal_after_the_networks_yes_is_still_said_as_one(town, reel, monkeypatch):
    def act(_mod):
        kit.call("POST", town.url, data=b"x", timeout=2, name="Fake", once=True)
        raise RuntimeError("Fake refused the video: too long")

    _use(monkeypatch, act)
    row = _all_tries(monkeypatch, _due("once-s"))
    assert row["status"] == "failed" and not posting.maybe_out(row) and "too long" in row["note"]


@pytest.mark.parametrize("err, again", [(TimeoutError("timed out"), False), (ConnectionResetError(10054, "reset"), False), (RuntimeError("connection reset by peer"), False),
                                        (kit.Later("could not reach Fake"), True), (RuntimeError("the video is too long"), None)])
def test_only_later_sends_a_plugins_post_again(err, again, reel, monkeypatch):
    from types import SimpleNamespace

    from studio import plugins

    sent = []
    code = SimpleNamespace(HOW="", FIELDS=[], can_schedule=False, connect=lambda f: {}, disconnect=lambda: None,
                           status=lambda: {"connected": True}, post=lambda v, t, at=None: sent.append(1) or _raise(err))
    monkeypatch.setattr(publish, "_registry", lambda: {"bluesky": plugins.Running(code, "Fake")})
    row = _all_tries(monkeypatch, _due("once-t"))
    assert len(sent) == (3 if again else 1) and posting.maybe_out(row) == (again is False)


def _took_over(pid):
    """What a second studio process does with a row whose sender has been at it for over half an hour."""
    with connect() as con:
        con.execute("UPDATE posts SET note = ? WHERE id = ?", (_since("sending", 31), pid))
    posting.interrupted()
    mine = posting.claim(pid)
    assert mine
    return posting.publishing(pid, mine)


@pytest.mark.parametrize("settled", [True, False])
def test_a_sender_that_took_too_long_does_not_send_after_somebody_else(settled, reel, monkeypatch):
    sent = []

    def act(_mod):
        theirs = _took_over(pid)
        assert theirs
        if settled:
            posting.settle(pid, "posted", "https://example.com/theirs", "r9")
        kit.going_out()
        sent.append(1)

    _use(monkeypatch, act)
    pid = _due("once-u")
    got = _run(pid)
    assert not sent and got[0]["status"] != "posted"
    row = _row(pid)
    assert (row["status"], row["remote_id"]) == ("posted", "r9") if settled else row["note"].startswith("publishing since")


def test_its_late_failure_does_not_open_the_row_again(reel, monkeypatch):
    def act(_mod):
        _took_over(pid)
        raise kit.Later("could not reach Fake")

    _use(monkeypatch, act)
    pid = _due("once-v")
    _run(pid)
    assert _row(pid)["note"].startswith("publishing since"), "the other sender's claim stands"


def test_a_booking_taken_back_while_the_video_goes_up_is_not_published(reel, monkeypatch):
    sent = []

    def act(_mod):
        posting.drop(pid)
        kit.going_out()
        sent.append(1)

    _use(monkeypatch, act)
    pid = _due("once-w")
    _run(pid)
    assert not sent


# ---------- YouTube, your Chrome, photo Stories ----------

class Tube:
    """YouTube's side of a resumable upload. `lose`: how many answers never arrive once the last piece is in; `half`: the first piece
    arrives in part and the line drops; `deaf`: no answer at all after the last piece."""

    def __init__(self, size, lose=0, half=False, deaf=False):
        self.size, self.got, self.lose, self.half, self.deaf, self.opened, self.made = size, 0, lose, half, deaf, 0, 0

    def __call__(self, method, url, *, data=None, headers=None, timeout=120):
        if method == "POST":
            self.opened += 1
            return 200, {"Location": "https://up/1"}, b""
        rng = headers["content-range"]
        if not rng.startswith("bytes */"):
            start = int(rng.split(" ")[1].split("-")[0])
            assert start == self.got, "goes on from where the last answer said"
            if self.half:
                self.half, self.got = False, self.got + len(data) // 2
                raise ConnectionResetError(10054, "reset")
            self.got += len(data)
        if self.got < self.size:
            return 308, {"Range": f"bytes=0-{self.got - 1}"} if self.got else {}, b""
        self.made = 1
        if self.deaf or self.lose:
            self.lose -= 1
            raise TimeoutError("timed out")
        return 201, {}, json.dumps({"id": "vid1", "status": {"privacyStatus": "private"}}).encode()


@pytest.fixture
def tube(tmp_path, monkeypatch):
    from studio import youtube

    p = tmp_path / "short.mp4"
    p.write_bytes(b"x" * 1000)
    monkeypatch.setattr(youtube, "CHUNK", 400)
    monkeypatch.setattr(youtube, "access_token", lambda: "t")
    monkeypatch.setattr(youtube, "_load_token", lambda *a: {})
    monkeypatch.setattr(youtube, "channel_mismatch", lambda c: None)
    monkeypatch.setattr(youtube, "synthetic", lambda s: False)
    monkeypatch.setattr(youtube, "metadata", lambda s: {"video": p, "title": "A", "description": "", "tags": [], "lang": "en", "localizations": None})
    monkeypatch.setattr(youtube.time, "sleep", lambda s: None)
    monkeypatch.setattr(publish, "review_status", lambda slug: "approved")

    def use(**k):
        net = Tube(1000, **k)
        monkeypatch.setattr(youtube, "_call", net)
        return net
    return youtube, use


SOON = "2027-01-20T18:00:00+09:00"


@pytest.mark.parametrize("trouble", [{}, {"lose": 2}, {"half": True}])
def test_a_youtube_upload_asks_what_arrived_and_goes_on(trouble, tube):
    youtube, use = tube
    net = use(**trouble)
    slug = "yt-" + "-".join(trouble or ["fine"])
    assert youtube.upload(slug, at=SOON)["id"] == "vid1" and net.opened == 1 and net.got == 1000
    row = next(p for p in posting.posts() if p["slug"] == slug)
    assert (row["status"], row["remote_id"], row["url"]) == ("scheduled", "vid1", "https://youtube.com/shorts/vid1") and row["note"].startswith("private until")


def test_a_youtube_upload_nobody_can_vouch_for_is_kept_and_not_planned_again(tube):
    youtube, use = tube
    use(deaf=True)
    with pytest.raises(kit.Unsure, match="YouTube did not say"):
        youtube.upload("yt-deaf", at=SOON)
    row = next(p for p in posting.posts() if p["slug"] == "yt-deaf")
    assert posting.maybe_out(row) and row["at"].startswith("2027-01-20T18:00")
    posting.booked(row["id"], "https://youtube.com/shorts/x")  # the person looked: it is there
    row = _row(row["id"])
    assert row["status"] == "scheduled" and not row["note"]


def test_a_youtube_upload_that_was_refused_leaves_no_row(tube, monkeypatch):
    youtube, use = tube
    net = use()
    monkeypatch.setattr(youtube, "_call", lambda m, u, **k: (403, {}, b'{"error": {"message": "quotaExceeded"}}') if m == "PUT" and net.got >= 800 else net(m, u, **k))
    with pytest.raises(RuntimeError) as e:
        youtube.upload("yt-no", at=SOON)
    assert not isinstance(e.value, kit.Unsure) and not [p for p in posting.posts() if p["slug"] == "yt-no"]


def test_a_studio_that_stops_during_the_last_piece_leaves_the_short_to_a_person(tube, monkeypatch):
    youtube, use = tube
    net = use()

    def stops(m, u, **k):
        if m == "PUT" and net.got >= 800:
            raise KeyboardInterrupt
        return net(m, u, **k)

    monkeypatch.setattr(youtube, "_call", stops)
    with pytest.raises(KeyboardInterrupt):
        youtube.upload("yt-stop", at=SOON)
    row = next(p for p in posting.posts() if p["slug"] == "yt-stop")
    assert row["status"] == "queued" and row["note"].startswith("publishing since")
    look = datetime.fromisoformat(posting.next_look())
    assert look - datetime.now(timezone.utc) < timedelta(minutes=31), "looked at within the hour, not on 20 January"
    with connect() as con:
        con.execute("UPDATE posts SET note = ? WHERE id = ?", (_since("publishing", 31), row["id"]))
    assert "Look on YouTube" in _run(row["id"])[0]["error"] and posting.maybe_out(_row(row["id"]))


def test_a_booking_in_your_chrome_has_its_row_before_the_press():
    at = "2027-01-21T19:00+09:00"
    new = posting.handing("ch-a", "x", at)
    assert _row(new["id"])["note"].startswith("publishing since") and new["note"] is None
    with pytest.raises(ValueError, match="going out right now"):
        posting.drop(new["id"])
    posting.handed(new["id"])
    assert not [p for p in posting.posts() if p["id"] == new["id"]], "surely not made: no row"
    pid = posting.plan("ch-b", "x", at, note="mine")
    had = posting.handing("ch-b", "x", at, pid)
    with pytest.raises(ValueError, match="not planned any more"):
        posting.handing("ch-b", "x", at, pid)
    posting.handed(pid, note=had["note"])
    assert (_row(pid)["status"], _row(pid)["note"]) == ("planned", "mine")
    posting.handing("ch-b", "x", at, pid)
    posting.handed(pid, "X: Schedule was pressed but the post box is still open.")
    assert posting.maybe_out(_row(pid))


def test_a_photo_story_a_person_found_on_instagram_is_out(tmp_path, monkeypatch):
    sid = "1121-090000-09-shapes-stay"
    (tmp_path / sid).mkdir()
    (tmp_path / sid / "meta.json").write_text(json.dumps({"id": sid, "created": "2026-12-28T10:00"}), encoding="utf-8")
    monkeypatch.setattr(stills, "OUT", tmp_path)
    at = (datetime.now(timezone.utc) - timedelta(hours=2)).isoformat(timespec="minutes")
    pid = posting.record(sid, stills.STORY_NET, "failed", at, note=posting.MAYBE + "Instagram did not say.")
    failed = stills.list_sets()[0]["storyFailed"]
    assert failed["maybe"] is True and failed["why"] == "Instagram did not say."
    posting.done(pid)
    got = stills.list_sets()[0]
    assert "storyFailed" not in got and posting.aware(got["storyPosted"]["at"]) == posting.aware(at), "out at its own time, not when the button was pressed"
    for again in (stills.schedule_story, stills.post_story):
        with pytest.raises((ValueError, RuntimeError), match="went to Instagram"):
            again(sid)


def test_an_upload_that_may_be_out_is_not_repeated_by_asking_again(tube):
    youtube, use = tube
    row = posting.handing("yt-again", "youtube", SOON)["id"]
    posting.handed(row, "no answer")
    net = use()
    with pytest.raises(RuntimeError, match="Look in YouTube Studio first"):
        youtube.upload("yt-again", at=SOON)
    assert net.opened == 0
    assert youtube.upload("yt-again", at=SOON, force=True)["id"] == "vid1"  # a person looked: it goes


def test_not_there_ends_the_doubt_and_only_a_doubt(tube):
    youtube, use = tube
    row = posting.handing("yt-gone", "youtube", SOON)["id"]
    with pytest.raises(ValueError):
        posting.not_there(row)  # it is being handed over right now
    posting.handed(row, "no answer")
    posting.not_there(row)
    use()
    assert youtube.upload("yt-gone", at=SOON)["id"] == "vid1"  # no force needed
    with pytest.raises(ValueError):
        posting.not_there(row)


FILM = "2026-12-01T10:00:00"


@pytest.fixture
def long_one(tube, tmp_path, monkeypatch):
    """Part 7 of a series, built, on a channel that counts its uploads."""
    youtube, use = tube
    d = tmp_path / "vlog-7"
    d.mkdir()
    (d / "master.mp4").write_bytes(b"x" * 1000)
    meta = {"title": "Part 7", "template": "Hook.", "series": {"n": 7, "of": 7}}
    (d / "youtube.json").write_text(json.dumps({"made": FILM, "youtube": meta}), encoding="utf-8")
    monkeypatch.setattr(youtube, "_vlog_dir", lambda n: d)
    monkeypatch.setattr(youtube, "_series_links", lambda n: {})
    with connect() as con:
        con.execute("DELETE FROM posts WHERE slug = 'vlog-7'")
    row = posting.handing("vlog-7", "youtube", SOON)["id"]
    posting.handed(row, "no answer")
    return youtube, use(), d, row


def test_an_episode_that_may_be_out_waits_and_is_not_repeated_once_it_was_found(long_one):
    youtube, net, d, row = long_one
    with pytest.raises(RuntimeError, match="Look in YouTube Studio first"):
        youtube.upload_vlog(7)
    (d / "uploaded.json").write_text(json.dumps({"id": "older", "made": "2026-11-01T10:00:00"}), encoding="utf-8")
    posting.booked(row, "https://youtu.be/abcdefghijk", SOON)
    up = json.loads((d / "uploaded.json").read_text(encoding="utf-8"))
    assert (up["id"], up["made"], up["publishAt"]) == ("abcdefghijk", FILM, "2027-01-20T18:00+09:00") and (d / "uploaded-older.json").exists()
    with pytest.raises(RuntimeError, match="already on YouTube"):
        youtube.upload_vlog(7)
    assert net.opened == 0


def test_an_episode_marked_as_out_without_its_link_is_not_repeated(long_one):
    youtube, net, d, row = long_one
    posting.done(row)
    with pytest.raises(RuntimeError, match="already on YouTube"):
        youtube.upload_vlog(7)
    assert net.opened == 0 and not (d / "uploaded.json").exists()


@pytest.mark.parametrize("how", ["not there", "next film"])
def test_an_episode_goes_up_when_it_is_not_there_or_the_doubt_was_another_film(how, long_one):
    youtube, net, d, row = long_one
    if how == "not there":
        posting.not_there(row)
    else:
        with connect() as con:
            con.execute("UPDATE posts SET created = '2026-11-20 10:00:00' WHERE id = ?", (row,))
    assert youtube.upload_vlog(7)["id"] == "vid1" and net.opened == 1


@pytest.mark.parametrize("settle", [posting.done, posting.booked])
def test_an_earlier_films_link_is_not_given_to_the_film_built_since(settle, long_one):
    youtube, net, d, row = long_one
    with connect() as con:
        con.execute("UPDATE posts SET created = '2026-11-20 10:00:00' WHERE id = ?", (row,))
    settle(row, "https://youtu.be/abcdefghijk")
    assert not (d / "uploaded.json").exists()
    assert youtube.upload_vlog(7)["id"] == "vid1" and net.opened == 1
