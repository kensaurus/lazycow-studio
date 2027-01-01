"""A photo post as one post with every slide, on the Facebook Page and on Bluesky (studio.stills, BL-052): the files go
straight to the network, each with its alt text; a lost answer is looked up and never sent twice; a booking waits in the
posting log, goes out at its time and is looked for afterwards. The networks' answers are made up here: nothing is sent."""
import json
from datetime import datetime, timedelta, timezone

import pytest
from PIL import Image

from studio import live, posting, publish, stills
from studio.connectors import bluesky, facebook, kit
from test_once_only import BUSY, LOST, Net

NOW = datetime.now(timezone.utc).isoformat(timespec="seconds")
SETS = iter(range(1, 90))


@pytest.fixture
def photos(tmp_path, monkeypatch):
    """photos(n): a carousel of n slides, and its id."""
    monkeypatch.setattr(stills, "OUT", tmp_path)
    monkeypatch.setattr(stills, "faces_in", lambda s: [])
    monkeypatch.setattr(kit, "_wait", lambda s: None)
    for mod in (facebook, bluesky):
        monkeypatch.setattr(mod, "status", lambda: {"connected": True})

    def make(n=3, **more):
        sid = f"0101-0900{next(SETS):02d}-01-contact-autumn"
        (tmp_path / sid).mkdir()
        names = [f"slide-{k:02d}.jpg" for k in range(1, n + 1)]
        for k, name in enumerate(names):
            Image.new("RGB", (stills.SLIDE_W, stills.SLIDE_H), (20 * k, 90, 90)).save(tmp_path / sid / name)
        meta = {"id": sid, "style": "contact", "theme": "autumn", "styleJa": "コンタクトシート", "themeJa": "秋の山", "slides": names, "story": "story.jpg",
                "captions": {"facebook": "秋の山。\n#autumn", "bluesky": "秋の山。 #autumn"}, "photos": [{"tagsJa": ["紅葉", "湖"]}, {"tagsJa": ["湖", "朝霧"]}], **more}
        (tmp_path / sid / "meta.json").write_text(json.dumps(meta, ensure_ascii=False), encoding="utf-8")
        return sid
    return make


def _fb(mp, feed=(200, {"id": "123_9"}), posts=(200, {"data": []}), one=(200, {"permalink_url": "https://www.facebook.com/cafe/posts/9", "is_published": True}), photo=None):
    net = Net({("POST", "/123/photos"): photo or [(200, {"id": f"p{i}"}) for i in range(1, 12)], ("POST", "/123/feed"): feed,
               ("GET", "/123/published_posts"): posts, ("GET", "/123_9"): one})
    mp.setattr(facebook, "_load", lambda: {"page_id": "123", "token": "t0ken"})
    mp.setattr(facebook, "_call", net)
    return net


def _bsky(mp, create=(200, {"uri": "at://did:plc:abc/app.bsky.feed.post/3abc"}), there=(400, {"error": "RecordNotFound"})):
    net = Net({("POST", "uploadBlob"): (200, {"blob": {"$type": "blob", "ref": {"$link": "b"}, "mimeType": "image/jpeg", "size": 9}}),
               ("POST", "createRecord"): create, ("GET", "getRecord"): there})
    mp.setattr(bluesky, "account", lambda: ("did:plc:abc", "https://pds", "cafe.example", bluesky._http))
    mp.setattr(bluesky, "_call", net)
    return net


def _sent(net, part):
    return [d for _, u, d in net.calls if part in u and d]


def _row(pid):
    return next((p for p in posting.posts() if p["id"] == pid), None)


def test_facebook_gets_each_photo_unpublished_with_its_alt_text_then_one_post(photos, monkeypatch):
    net = _fb(monkeypatch)
    sid = photos(3)
    out = stills.post_photos(sid, "facebook")
    forms = _sent(net, "/123/photos")
    assert len(forms) == 3
    for i, (form, slide) in enumerate(zip(forms, ("slide-01.jpg", "slide-02.jpg", "slide-03.jpg")), 1):
        assert b'name="published"\r\n\r\nfalse\r\n' in form and (stills.OUT / sid / slide).read_bytes() in form
        assert f"秋の山 {i}/3".encode() in form.split(b'name="alt_text_custom"')[1].split(b"--")[0]
    from urllib.parse import parse_qsl
    feed = dict(parse_qsl(_sent(net, "/123/feed")[0].decode()))
    assert [json.loads(feed[f"attached_media[{i}]"]) for i in range(3)] == [{"media_fbid": "p1"}, {"media_fbid": "p2"}, {"media_fbid": "p3"}]
    assert feed["message"] == "秋の山。\n#autumn" and "scheduled_publish_time" not in feed
    assert all("t0ken" not in u for m, u, _ in net.calls if m == "POST")
    row = _row(out["post"])
    assert (row["network"], row["status"], row["remote_id"], row["url"]) == ("photo-facebook", "posted", "123_9", "https://www.facebook.com/cafe/posts/9")
    assert row["seen_at"], "asked for after sending, and there"
    with pytest.raises(ValueError, match="went to Facebook"):
        stills.post_photos(sid, "facebook")
    assert net.count("/123/feed") == 1


def test_a_photo_facebook_does_not_take_stops_it_before_anything_is_public(photos, monkeypatch):
    net = _fb(monkeypatch, photo=[(200, {"id": "p1"}), (400, {"error": {"message": "no", "code": 100}})])
    sid = photos(3)
    with pytest.raises(RuntimeError, match="photo 2 was not taken; nothing was posted"):
        stills.post_photos(sid, "facebook")
    assert not net.count("/123/feed")
    assert stills.list_sets()[0]["posts"]["facebook"]["state"] == "failed"


@pytest.mark.parametrize("n,kind,key", [(4, "app.bsky.embed.images", "images"), (5, "app.bsky.embed.gallery", "items")])
def test_bluesky_up_to_four_pictures_are_an_images_post_more_a_gallery(n, kind, key, photos, monkeypatch):
    net = _bsky(monkeypatch)
    stills.post_photos(photos(n), "bluesky")
    assert net.count("uploadBlob") == n
    rec = json.loads(_sent(net, "createRecord")[0])["record"]
    items = rec["embed"][key]
    assert rec["embed"]["$type"] == kind and len(items) == n
    assert all(i["alt"].strip() and i["aspectRatio"] == {"width": 1080, "height": 1350} and i["image"]["$type"] == "blob" for i in items)
    assert all(i.get("$type") == ("app.bsky.embed.gallery#image" if n > 4 else None) for i in items)
    assert items[0]["alt"] == f"秋の山 1/{n}。写真に写るもの：紅葉、湖、朝霧" and items[1]["alt"] == f"秋の山 2/{n}"
    assert rec["facets"][0]["features"][0]["tag"] == "autumn"


def test_a_slide_too_heavy_for_bluesky_is_sent_a_little_smaller_and_the_set_keeps_its_own(photos, monkeypatch):
    import os

    net = _bsky(monkeypatch)
    sid = photos(3)
    big = stills.OUT / sid / "slide-01.jpg"
    Image.frombytes("RGB", (1080, 1350), os.urandom(1080 * 1350 * 3)).save(big, quality=98)
    was = big.stat().st_size
    assert was > bluesky.MAX_PHOTO
    stills.post_photos(sid, "bluesky")
    assert all(len(d) <= bluesky.MAX_PHOTO for d in _sent(net, "uploadBlob")) and big.stat().st_size == was
    assert not (stills.OUT / sid / "_send").exists()


def test_neither_network_sends_a_picture_without_alt_text_or_more_than_ten(photos, monkeypatch):
    nets = {facebook: _fb(monkeypatch), bluesky: _bsky(monkeypatch)}
    file = stills.OUT / photos(3) / "slide-01.jpg"
    for mod, net in nets.items():
        with pytest.raises(RuntimeError, match="no alt text"):
            mod.post_photos([{"path": file, "alt": " "}], "hello")
        with pytest.raises(RuntimeError, match="at most"):
            mod.post_photos([{"path": file, "alt": "a"}] * 11, "hello")
        assert not net.calls


@pytest.mark.parametrize("trouble", [LOST, BUSY], ids=["timeout", "503"])
@pytest.mark.parametrize("to", ["facebook", "bluesky"])
def test_a_lost_answer_is_looked_up_and_never_sent_again_by_itself(to, trouble, photos, monkeypatch):
    def use(there):
        NOW = datetime.now(timezone.utc).isoformat()
        if to == "facebook":
            return _fb(monkeypatch, feed=trouble, posts=(200, {"data": [{"id": "123_9", "message": "秋の山。 #autumn", "created_time": NOW}] if there else [
                {"id": "123_8", "message": "another post", "created_time": NOW}, {"id": "123_7", "message": "秋の山。 #autumn", "created_time": "2026-01-01T00:00:00+0000"}]})), "/123/feed"
        return _bsky(monkeypatch, create=trouble, there=(200, {"uri": "at://did:plc:abc/app.bsky.feed.post/3abc"}) if there else (400, {"error": "RecordNotFound"})), "createRecord"

    net, last = use(True)
    assert stills.post_photos(photos(3), to)["id"] and net.count(last) == 1
    net, last = use(False)
    sid = photos(3)
    with pytest.raises(kit.Unsure):
        stills.post_photos(sid, to)
    was = net.count(last)
    p = next(s for s in stills.list_sets() if s["id"] == sid)["posts"][to]
    assert p["state"] == "failed" and p["maybe"]
    for again in (lambda: stills.post_photos(sid, to), lambda: stills.schedule_post(sid, to)):
        with pytest.raises(ValueError, match="may be on"):
            again()
    assert net.count(last) == was
    posting.not_there(p["id"])  # a person looked
    assert stills.schedule_post(sid, to)["queued"]
    stills.unschedule_post(sid, to)


@pytest.mark.parametrize("to", ["facebook", "bluesky"])
def test_a_booking_waits_in_the_log_goes_out_at_its_time_once_and_is_looked_for(to, photos, monkeypatch):
    net = _fb(monkeypatch, one=(400, {"error": {"code": 2}})) if to == "facebook" else _bsky(monkeypatch, there=(500, {}))
    last = "/123/feed" if to == "facebook" else "createRecord"
    sid = photos(3)
    b = stills.schedule_post(sid, to)
    assert posting.aware(b["at"]).astimezone(stills._tz()).strftime("%H:%M") == "12:15"
    assert next(s for s in stills.list_sets() if s["id"] == sid)["posts"][to] == {"state": "booked", "id": b["id"], "at": b["at"]}
    with pytest.raises(ValueError, match="already booked"):
        stills.schedule_post(sid, to)
    other = photos(3)
    assert posting.day_of(stills.schedule_post(other, to)["at"]) > posting.day_of(b["at"]), "one photo post a day"
    stills.unschedule_post(other, to)
    publish.run_due()
    assert not net.calls, "not before its time"
    # The studio was closed and opened again: the booking is only in the posting log.
    with posting.connect() as con:
        con.execute("UPDATE posts SET at = ? WHERE id = ?", ((datetime.now(timezone.utc) - timedelta(minutes=1)).isoformat(timespec="seconds"), b["id"]))
    done = [r for r in publish.run_due() if r["id"] == b["id"]]
    assert done[0]["status"] == "posted" and net.count(last) == 1
    assert _row(b["id"])["status"] == "posted" and not _row(b["id"])["seen_at"], "nobody could say yet"
    publish.run_due()
    assert net.count(last) == 1
    _fb(monkeypatch) if to == "facebook" else _bsky(monkeypatch, there=(200, {"uri": "at://x"}))
    assert b["id"] in live.check_api()["seen"]
    assert _row(b["id"])["seen_at"] and next(s for s in stills.list_sets() if s["id"] == sid)["posts"][to]["seen"]


def test_a_photo_post_the_network_no_longer_has_is_said_after_some_hours(photos, monkeypatch):
    _bsky(monkeypatch)  # the record is not there when it is asked for
    out = stills.post_photos(photos(3), "bluesky")
    assert _row(out["post"])["status"] == "posted", "too early to say"
    late = datetime.now(timezone.utc).astimezone() + timedelta(hours=live.settings()["verify"]["missingAfterH"] + 1)
    assert out["post"] in live.check_api(late)["missing"] and _row(out["post"])["status"] == "missing"


def test_a_face_a_story_format_or_no_connection_stops_it(photos, monkeypatch):
    net = _bsky(monkeypatch)
    sid = photos(3)
    monkeypatch.setattr(stills, "faces_in", lambda s: [2])
    with pytest.raises(stills.FacesFound, match="slide 2"):
        stills.post_photos(sid, "bluesky")
    with pytest.raises(stills.FacesFound):
        stills.schedule_post(sid, "bluesky")
    with pytest.raises(ValueError, match="is a Story"):
        stills.schedule_post(photos(3, format="poll"), "bluesky")
    with pytest.raises(ValueError, match="one of facebook, bluesky"):
        stills.post_photos(sid, "instagram")
    monkeypatch.setattr(bluesky, "status", lambda: {"connected": False})
    with pytest.raises(ValueError, match="not connected"):
        stills.post_photos(sid, "bluesky", force=True)
    assert not net.calls and not [r for r in posting.posts() if r["slug"] == sid]


def test_a_photo_post_keeps_away_from_a_reel_on_the_same_account():
    tz = stills._tz()
    now = datetime(2031, 3, 1, 8, 0, tzinfo=tz)
    assert stills.next_post_slot("bluesky", now).day == 1
    pid = posting.queue("a-reel", "bluesky", datetime(2031, 3, 1, 12, 30, tzinfo=tz).isoformat(timespec="minutes"))
    try:
        assert stills.next_post_slot("bluesky", now).day == 2 and stills.next_post_slot("facebook", now).day == 1
    finally:
        posting.drop(pid)


def test_photo_posts_stay_out_of_what_the_studio_learns_about_reels():
    from studio import learn, perf

    post = {"id": 1, "slug": "a", "network": "photo-bluesky", "status": "posted", "at": "2026-11-21T13:00+09:00", "out_at": "2026-11-21T13:00+09:00", "age_h": 30}
    row = {"network": "photo-bluesky", "slug": "a", "fetched_at": "2026-11-22T10:00:00+09:00", "likes": 9, "extra": {}, "age_h": 21, "post_id": 1, "source": "api"}
    assert learn.comparable(posts=[post], rows=[row])["units"] == []
    assert perf.collected(post), "Bluesky's public counts are read"
    assert "photo-facebook" in perf.NO_NUMBERS, "Facebook's are not: nobody is asked to type them in"


def test_nothing_sends_photos_to_the_instagram_feed():
    from studio import networks

    assert {networks.photo_of(n) for n in networks.ids() if networks.photo_of(n)} == {"instagram-story", "facebook", "bluesky"}


@pytest.mark.parametrize("to", ["facebook", "bluesky"])
def test_two_presses_at_the_same_moment_make_one_booking(to, photos, monkeypatch):
    """The second press came while the first one looked for faces: both had seen an empty log, and a lost answer then sent the
    set twice (review of 1 Jan 2027)."""
    _fb(monkeypatch) if to == "facebook" else _bsky(monkeypatch)
    sid, second = photos(3), []

    def faces(s):
        if not second:
            second.append(None)
            second[0] = stills.schedule_post(sid, to)
        return []

    monkeypatch.setattr(stills, "faces_in", faces)
    with pytest.raises(ValueError, match="already booked"):
        stills.schedule_post(sid, to)
    rows = [r for r in posting.posts() if r["slug"] == sid]
    assert [r["id"] for r in rows] == [second[0]["id"]]
    stills.unschedule_post(sid, to)


@pytest.mark.parametrize("to", ["facebook", "bluesky"])
def test_a_second_booking_is_not_sent_when_the_first_may_be_out(to, photos, monkeypatch):
    net = _fb(monkeypatch, feed=LOST) if to == "facebook" else _bsky(monkeypatch, create=LOST)
    last, sid = "/123/feed" if to == "facebook" else "createRecord", photos(3)
    past = (datetime.now(timezone.utc) - timedelta(minutes=1)).isoformat(timespec="seconds")
    two = [posting.queue(sid, stills.PHOTO_NETS[to], past) for _ in range(2)]  # as an older version could have left them
    publish.run_due()
    was = net.count(last)
    publish.run_due()
    assert net.count(last) == was, "sent for one of them only"
    rows = [_row(i) for i in two]
    assert {r["status"] for r in rows} == {"failed"} and sum(posting.maybe_out(r) for r in rows) == 1
    assert any("may be on" in r["note"] for r in rows)


def test_deleting_a_set_takes_its_bookings_back(photos, monkeypatch):
    _bsky(monkeypatch)
    sid, gone = photos(3), photos(3)
    b = stills.schedule_post(sid, "bluesky")
    assert stills.delete(sid) and _row(b["id"]) is None
    row = posting.queue(gone, stills.PHOTO_NETS["bluesky"], b["at"])
    (stills.OUT / gone / "meta.json").unlink()
    assert stills.unschedule_post(gone, "bluesky")["unbooked"] == 1 and _row(row) is None


def test_a_photo_post_facebook_will_not_show_is_gone_only_when_the_page_does_not_list_it(monkeypatch):
    no = (400, {"error": {"code": 100, "error_subcode": 33}})
    _fb(monkeypatch, one=no, posts=(200, {"data": [{"id": "123_8"}]}))
    assert facebook.photos_state("123_9")[0] == "gone"
    for posts in ((200, {"data": [{"id": "123_9"}]}), (200, {"data": []}), (400, {"error": {"code": 200}})):
        _fb(monkeypatch, one=no, posts=posts)
        assert facebook.photos_state("123_9")[0] == "unknown"


def test_the_calendar_names_a_photo_post_by_its_subject(photos, monkeypatch):
    _bsky(monkeypatch)
    sid = photos(3)
    stills.schedule_post(sid, "bluesky")
    text = posting.calendar()
    assert "秋の山" in text and sid not in text
    stills.unschedule_post(sid, "bluesky")
