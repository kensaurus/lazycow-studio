"""A reel's Story in three parts (studio.story_three, BL-051): one video, in order, off unless a person chose it, and the
choice stays with the booking through a restart, a move and another try. Nothing is sent: Instagram is made up here."""
import subprocess
from datetime import datetime, timedelta, timezone

import pytest
from PIL import Image

from studio import posting, publish, story_three
from studio.config import ffmpeg_bin
from studio.connectors import instagram_story


def _video(path, sec, colour="green", fade=False, sound=True):
    src = ["-f", "lavfi", "-t", str(sec), "-i", f"color=c={colour}:s=270x480:r=30"] + (["-f", "lavfi", "-t", str(sec), "-i", "sine=f=440"] if sound else [])
    vf = ["-vf", f"fade=t=out:st={sec - 0.6}:d=0.3"] if fade else []
    subprocess.run([str(ffmpeg_bin()), "-y", "-v", "error", *src, *vf, "-c:v", "libx264", "-preset", "ultrafast", "-pix_fmt", "yuv420p", "-c:a", "aac", "-aac_coder", "fast", str(path)],
                   check=True, stdin=subprocess.DEVNULL, timeout=60)
    return path


def _colour(video, at, tmp_path):
    with Image.open(story_three._frame(video, at, tmp_path / f"at{at}.jpg")) as im:
        assert im.size == (1080, 1920)
        return im.convert("RGB").getpixel((540, 960))


@pytest.mark.parametrize("sound", [True, False], ids=["sound", "silent"])
def test_the_cover_the_reel_and_its_last_picture_follow_one_another_in_one_file(sound, tmp_path):
    reel = _video(tmp_path / "a_9x16.mp4", 3, fade=True, sound=sound)
    Image.new("RGB", (1080, 1920), "red").save(tmp_path / "cover_1080x1920.jpg")
    out = story_three.build(reel, tmp_path / "out" / "story.mp4")
    sec, has_sound = story_three._length(out)
    assert abs(sec - 8.5) < 0.15 and has_sound
    r, g, b = _colour(out, 1.0, tmp_path)
    assert r > 200 and g < 60, "the cover first"
    r, g, b = _colour(out, 3.5, tmp_path)
    assert g > 90 and r < 60, "then the reel"
    r, g, b = _colour(out, 7.5, tmp_path)
    assert g > 90 and r < 60, "its last picture that is not black"


def test_a_reel_too_long_for_it_is_said_before_anything_is_booked(tmp_path, monkeypatch):
    monkeypatch.setattr(story_three, "_length", lambda v: (55.0, True))
    assert story_three.MAX_S - story_three.TEASER_S - story_three.CLOSE_S >= 54
    sent = _use(monkeypatch, tmp_path)
    with pytest.raises(ValueError, match="54 seconds or less"):
        publish.publish("three-long", "instagram-story", "2031-03-01T19:00+09:00", three=True)
    assert not [p for p in posting.posts() if p["slug"] == "three-long"] and not sent


def _use(monkeypatch, tmp_path, act=None):
    """The reel is approved and has its file; Instagram takes what it gets (or does what `act` says)."""
    file, sent = tmp_path / "reel.mp4", []
    file.write_bytes(b"x")
    with posting.connect() as con:  # run_due sends whatever is due: a booking another test left would be counted here
        con.execute("DELETE FROM posts")
    monkeypatch.setattr(publish, "file_for", lambda slug, net: (file, ""))
    monkeypatch.setattr(publish, "assert_approved", lambda slug: None)
    monkeypatch.setattr(instagram_story, "status", lambda: {"connected": True})

    def post(video, *a, **k):
        sent.append(video.name)
        if act:
            act(len(sent))
        return {"url": "https://www.instagram.com/stories/x/1", "remote_id": "1", "scheduled": False}

    monkeypatch.setattr(instagram_story, "post", post)
    return sent


def _past(pid):
    with posting.connect() as con:
        con.execute("UPDATE posts SET at = ?, note = ? WHERE id = ?", ((datetime.now(timezone.utc) - timedelta(minutes=1)).isoformat(timespec="seconds"), posting.CHOSEN, pid))


def _built(monkeypatch):
    monkeypatch.setattr(story_three, "check", lambda v: 20.0)
    monkeypatch.setattr(story_three, "build", lambda v, dest: dest)


def test_off_unless_chosen_and_the_choice_stays_with_the_booking(tmp_path, monkeypatch):
    _built(monkeypatch)
    sent = _use(monkeypatch, tmp_path)
    at = (datetime.now(timezone.utc) + timedelta(days=3)).isoformat(timespec="minutes")
    row = lambda pid: next(p for p in posting.posts() if p["id"] == pid)  # noqa: E731
    alone = publish.publish("three-a", "instagram-story", at)["id"]
    three = publish.publish("three-b", "instagram-story", at, three=True)["id"]
    assert row(alone)["parts"] is None and row(three)["parts"] == 3
    posting.move(three, (datetime.now(timezone.utc) + timedelta(days=5)).isoformat(timespec="minutes"))
    assert row(three)["parts"] == 3
    for pid in (alone, three):  # only the log knows now, as after a restart
        _past(pid)
        publish.run_due()
    assert sent == ["reel.mp4", "three-b_story.mp4"] and row(three)["status"] == "posted"


def test_another_try_after_a_passing_trouble_is_in_three_parts_too(tmp_path, monkeypatch):
    _built(monkeypatch)

    def busy(n):
        if n == 1:
            raise RuntimeError("could not reach Instagram (HTTP 503)")

    sent = _use(monkeypatch, tmp_path, busy)
    at = (datetime.now(timezone.utc) + timedelta(days=3)).isoformat(timespec="minutes")
    pid = publish.publish("three-c", "instagram-story", at, three=True)["id"]
    _past(pid)
    assert [r["status"] for r in publish.run_due() if r["id"] == pid] == ["retrying"]
    monkeypatch.setattr(publish, "_now", lambda: datetime.now(timezone.utc).astimezone() + timedelta(minutes=11))
    assert [r["status"] for r in publish.run_due() if r["id"] == pid] == ["posted"]
    assert sent == ["three-c_story.mp4"] * 2


def test_three_parts_are_for_a_story_only(tmp_path, monkeypatch):
    _use(monkeypatch, tmp_path)
    with pytest.raises(ValueError, match="Instagram Story only"):
        publish.publish("three-d", "facebook", three=True)
