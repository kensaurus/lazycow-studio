"""studio.keep: films a camera deletes are copied before they go; an address never becomes an option or a command."""
import json
import os
import subprocess

import pytest

from studio import keep


@pytest.fixture
def data(tmp_path, monkeypatch):
    d = tmp_path / "data"
    d.mkdir()
    monkeypatch.setattr(keep, "DATA", d)
    monkeypatch.setattr(keep, "FILE", d / "keep.json")
    monkeypatch.setattr(keep, "STILL", -9e9)  # a film made a moment ago is taken at once; the tests of the wait set it back
    return d


@pytest.fixture
def camera(tmp_path):
    c = tmp_path / "camera"
    c.mkdir()
    return c


def names(folder):
    return sorted(p.name for p in folder.glob("*") if not p.name.startswith(".")) if folder.exists() else []


def test_new_files_are_copied_once_and_stay_when_the_camera_deletes_them(data, camera):
    (camera / "2026-12-20.mp4").write_bytes(b"film one")
    (camera / "notes.txt").write_text("not footage")
    row = keep.add(str(camera), label="Sky camera")
    assert row["id"] == "sky-camera"
    assert keep.run(lambda _: None)["copied"] == 1
    assert names(data / "imports" / "sky-camera") == names(data / "kept" / "sky-camera") == ["2026-12-20.mp4"]
    assert keep.run(lambda _: None)["copied"] == 0
    (camera / "2026-12-20.mp4").unlink()
    (camera / "2026-12-21.mp4").write_bytes(b"film two")
    assert keep.run(lambda _: None)["copied"] == 1
    assert names(data / "imports" / "sky-camera") == ["2026-12-20.mp4", "2026-12-21.mp4"]
    v = keep.view()["places"][0]
    assert (v["kept"], v["error"], v["far"]) == (2, None, False)


def test_a_film_thrown_out_of_the_library_does_not_come_back(data, camera):
    (camera / "a.mp4").write_bytes(b"film")
    keep.add(str(camera), label="cam")
    keep.run(lambda _: None)
    (data / "imports" / "cam" / "a.mp4").unlink()
    assert keep.run(lambda _: None)["copied"] == 0
    assert names(data / "imports" / "cam") == []


def test_match_takes_only_the_files_it_names(data, camera):
    for n in ("d-vertical.mp4", "d.mp4"):
        (camera / n).write_bytes(b"x")
    keep.add(str(camera), label="cam", match="*-vertical.mp4")
    keep.run(lambda _: None)
    assert names(data / "imports" / "cam") == ["d-vertical.mp4"]


def test_title_cards_are_cut_off_and_the_original_is_kept_whole(data, camera):
    from studio.config import ffmpeg_bin
    from studio.media import probe_video

    subprocess.run([str(ffmpeg_bin()), "-v", "error", "-f", "lavfi", "-i", "testsrc=size=64x64:rate=10:duration=8", "-pix_fmt", "yuv420p", str(camera / "day.mp4")], check=True)
    keep.add(str(camera), label="cam", skip_start=2, skip_end=3)
    assert keep.run(lambda _: None)["copied"] == 1
    assert names(data / "imports" / "cam") == ["day-cut.mp4"]
    assert probe_video(data / "imports" / "cam" / "day-cut.mp4")["duration"] == pytest.approx(3, abs=0.2)
    assert probe_video(data / "kept" / "cam" / "day.mp4")["duration"] == pytest.approx(8, abs=0.2)


def test_a_film_too_short_for_the_cut_is_no_fault_and_is_tried_again_when_the_cut_changes(data, camera):
    from studio.config import ffmpeg_bin

    subprocess.run([str(ffmpeg_bin()), "-v", "error", "-f", "lavfi", "-i", "testsrc=size=64x64:rate=10:duration=5", "-pix_fmt", "yuv420p", str(camera / "day.mp4")], check=True)
    keep.add(str(camera), label="cam", skip_start=2, skip_end=3)
    for _ in range(2):
        out = keep.run(lambda _: None)
        assert out["copied"] == 0 and not out["places"][0].get("error")
    assert names(data / "imports" / "cam") == [] and "day.mp4" in names(data / "kept" / "cam")
    rows = keep.load()
    rows[0]["skipEnd"] = 0
    keep.FILE.write_text(json.dumps(rows), encoding="utf-8")
    assert keep.run(lambda _: None)["copied"] == 1
    assert names(data / "imports" / "cam") == ["day-cut.mp4"]


def test_a_film_that_cannot_be_read_is_kept_and_said(data, camera):
    (camera / "z.mp4").write_bytes(b"no film at all")
    keep.add(str(camera), label="cam", skip_start=2)
    out = keep.run(lambda _: None)
    assert out["copied"] == 0 and "z.mp4" in out["places"][0]["error"]
    assert names(data / "kept" / "cam") == ["z.mp4"]


def test_a_place_that_is_gone_is_said_and_the_others_still_run(data, camera, tmp_path):
    gone = tmp_path / "gone"
    gone.mkdir()
    keep.add(str(gone), label="a gone one")
    keep.add(str(camera), label="cam")
    gone.rmdir()
    (camera / "b.mp4").write_bytes(b"x")
    out = keep.run(lambda _: None)
    assert out["places"][0]["error"] and out["places"][1]["copied"] == 1


@pytest.mark.parametrize("bad", [
    "-oProxyCommand=calc@host:/films", "me@-oProxyCommand=calc:/films", 'me@host:/films"\n!calc', "me@host:/a\nget x", "me@host:/a*", "me@host:",
    "me@ho st:/films", "me@host:/a\\b", "\\\\server\\share", "//server/share", "\\??\\UNC\\server\\share", " \\/server/share", "", "relative/folder"])
def test_an_address_is_never_an_option_a_command_or_a_network_folder(data, bad):
    with pytest.raises(ValueError):
        keep.add(bad)
    assert not (data / "keep.json").exists()


def test_the_studio_never_copies_from_itself(data):
    (data / "imports").mkdir()
    for p in (data, data / "imports", data.parent):
        with pytest.raises(ValueError):
            keep.add(str(p))


def test_seconds_and_match_are_checked(data, camera):
    for kw in ({"skip_start": -1}, {"skip_end": 999}, {"skip_start": "x"}, {"match": "../*"}, {"match": 'a"b'}):
        with pytest.raises(ValueError):
            keep.add(str(camera), **kw)


def test_another_computer_is_asked_with_sftp_no_shell_and_no_new_keys(data, monkeypatch):
    calls = []
    ls = ("sftp> cd \"films\"\nsftp> ls -ln\n-rw-r--r--    ? 1000     1000            4 Dec 23 17:02 2026-12-23.mp4\n"
          "drwxr-xr-x    ? 1000     1000         4096 Dec 23 17:02 raw\n-rw-r--r--    ? 1000     1000            4 Dec 23 17:02 a b.mp4\n"
          "-rw-r--r--    ? 1000     1000            4 Dec 23 17:02 -oops.mp4\n")

    def sftp(cmd, **kw):
        calls.append((cmd, kw))
        if "get -p" in kw["input"]:
            with open(os.path.join(kw["cwd"], "file"), "wb") as f:
                f.write(b"film")
        return subprocess.CompletedProcess(cmd, 0, ls if "ls -ln" in kw["input"] else "", "")

    monkeypatch.setattr(keep.shutil, "which", lambda _: "sftp")
    monkeypatch.setattr(keep.subprocess, "run", sftp)
    keep.add("me@camera-pc:~/films", label="cam")
    assert keep.run(lambda _: None)["copied"] == 2
    assert names(data / "imports" / "cam") == ["2026-12-23.mp4", "a b.mp4"]
    for cmd, kw in calls:
        assert isinstance(cmd, list) and cmd[-1] == "me@camera-pc" and not kw.get("shell")
        assert "StrictHostKeyChecking=yes" in cmd and "BatchMode=yes" in cmd
    assert 'cd "films"' in calls[0][1]["input"]


def test_a_film_still_being_written_waits_for_the_next_look(data, camera, monkeypatch):
    (camera / "now.mp4").write_bytes(b"half")
    keep.add(str(camera), label="cam")
    monkeypatch.setattr(keep, "_listing", lambda row: ([("now.mp4", 99, None)], 0))
    assert "still being written" in keep.run(lambda _: None)["places"][0]["error"]
    assert names(data / "kept" / "cam") == []


def test_adding_a_place_again_changes_it_and_keeps_its_folder(data, camera):
    a = keep.add(str(camera), label="cam")
    b = keep.add(str(camera), label="Other name", skip_start=3)
    rows = json.loads((data / "keep.json").read_text(encoding="utf-8"))
    assert a["id"] == b["id"] and len(rows) == 1 and rows[0]["skipStart"] == 3
    assert keep.remove(a["id"])["removed"] == 1 and keep.load() == []


def test_a_network_folder_is_refused_before_it_is_looked_at(data, monkeypatch):
    monkeypatch.setattr(keep.Path, "is_dir", lambda self: pytest.fail(f"looked at {self}"))
    for bad in ("\\??\\UNC\\server\\share", "\\\\server\\share", "relative/folder"):
        with pytest.raises(ValueError):
            keep.add(bad)


def test_another_computer_is_only_added_by_a_person(data):
    for text in ("me@pi:films", " me@pi:films", "\u00a0me@pi:films"):
        with pytest.raises(ValueError, match="by a person"):
            keep.add(text, local=True)
    assert keep.load() == [] and keep.add("me@pi:films")["id"] == "films"


def test_a_name_used_again_is_another_film_and_replaces_nothing(data, camera):
    rec = camera / "REC001.mp4"
    keep.add(str(camera), label="cam")
    rec.write_bytes(b"MONDAY film")
    keep.run(lambda _: None)
    rec.write_bytes(b"TUE")  # another size
    keep.run(lambda _: None)
    rec.write_bytes(b"WED")  # the same size, three days later
    os.utime(rec, (rec.stat().st_mtime + 3 * 86400,) * 2)
    assert keep.run(lambda _: None)["copied"] == 1
    assert keep.run(lambda _: None)["copied"] == 0
    for folder in ("kept", "imports"):
        assert {p.read_bytes() for p in (data / folder / "cam").glob("*.mp4")} == {b"MONDAY film", b"TUE", b"WED"}


def test_one_film_that_cannot_be_copied_does_not_hold_up_the_others(data, camera, monkeypatch):
    for n in ("cam1_now.mp4", "cam2_a.mp4", "cam2_b.mp4"):
        (camera / n).write_bytes(b"film")
    keep.add(str(camera), label="cam")
    real = keep.shutil.copy2

    def copy(src, dst):
        real(src, dst)
        if "now" in str(src):  # it grew while it was copied
            with open(dst, "ab") as f:
                f.write(b"+")

    monkeypatch.setattr(keep.shutil, "copy2", copy)
    out = keep.run(lambda _: None)
    assert out["copied"] == 2 and "cam1_now.mp4 is still being written" in out["places"][0]["error"]
    assert names(data / "kept" / "cam") == ["cam2_a.mp4", "cam2_b.mp4"]


def test_no_connection_stops_that_place_at_once(data, monkeypatch):
    asked = []

    def sftp(cmd, **kw):
        asked.append(kw["input"])
        assert kw["env"]["LC_ALL"].endswith("UTF-8")
        if "ls -ln" in kw["input"]:
            return subprocess.CompletedProcess(cmd, 0, "".join(f"-rw-r--r-- ? 1 1 4 Dec 23 17:02 {n}\n" for n in ("a.mp4", "b.mp4", "\\201.mp4")), "")
        return subprocess.CompletedProcess(cmd, 255, "", "Connection closed")

    monkeypatch.setattr(keep.shutil, "which", lambda _: "sftp")
    monkeypatch.setattr(keep.subprocess, "run", sftp)
    keep.add("me@pi:films", label="cam")
    place = keep.run(lambda _: None)["places"][0]
    assert place["there"] == 3 and place["error"] == "Connection closed" and len(asked) == 2


def test_a_place_that_cannot_be_written_does_not_stop_the_next(data, camera):
    (camera / "a.mp4").write_bytes(b"x")
    keep.add(str(camera), label="cam")
    other = camera.parent / "other"
    other.mkdir()
    (other / "b.mp4").write_bytes(b"x")
    keep.add(str(other), label="second")
    (data / "kept").mkdir()
    (data / "kept" / "cam").write_text("a file where the folder should be")
    out = keep.run(lambda _: None)
    assert out["places"][0]["error"] and out["places"][1]["copied"] == 1


def test_a_name_windows_keeps_is_not_a_folder_name(data, camera):
    assert keep.add(str(camera), label="NUL")["id"] == "camera-nul"


def test_a_camera_added_again_does_not_bring_its_films_twice(data, camera):
    (camera / "a.mp4").write_bytes(b"film")
    first = keep.add(str(camera), label="Sky")
    keep.run(lambda _: None)
    keep.remove(first["id"])
    assert keep.add(str(camera), label="Another name")["id"] == "sky"
    assert keep.run(lambda _: None)["copied"] == 0
    assert names(data / "imports" / "sky") == ["a.mp4"]


def test_places_from_a_changed_file_are_checked_again(data, camera):
    ok = {"id": "cam", "from": str(camera)}
    rows = [ok, {"id": "../../x", "from": str(camera)}, {"id": "nul", "from": str(camera)}, {"id": "a", "from": "//server/share"}, {"id": "b", "from": 5}, 7]
    (data / "keep.json").write_text(json.dumps(rows), encoding="utf-8")
    assert keep.load() == [ok]
    (data / "keep.json").write_text("{}", encoding="utf-8")
    assert keep.load() == []


def test_two_films_that_would_get_one_name_after_the_cut_both_arrive(data, camera):
    from studio.config import ffmpeg_bin

    for n in ("a.mp4", "a.mov"):
        subprocess.run([str(ffmpeg_bin()), "-v", "error", "-f", "lavfi", "-i", "testsrc=size=64x64:rate=10:duration=5", "-pix_fmt", "yuv420p", str(camera / n)], check=True)
    keep.add(str(camera), label="cam", skip_start=1)
    assert keep.run(lambda _: None)["copied"] == 2
    assert names(data / "imports" / "cam") == ["a-cut-2.mp4", "a-cut.mp4"]


def test_the_time_in_a_listing():
    import time

    y = time.localtime().tm_year
    assert time.localtime(keep._when("Jan 1 00:30"))[:5] == (y, 1, 1, 0, 30)
    assert time.localtime(keep._when("Mar  5  2020"))[:3] == (2020, 3, 5)
    assert keep._when("23 déc. 17:02") is None
    assert keep._when(time.strftime("%b %d  %Y")) is None  # today without a clock: a time still to come, not noon
    soon = time.localtime(time.time() + 40 * 86400)  # a day that has not come yet this year was last year's
    if soon.tm_year == y:
        assert time.localtime(keep._when(time.strftime("%b %d 12:00", soon))).tm_year == y - 1


def far(monkeypatch, films, get):
    """A computer reached with sftp: films is its listing, get(name, cwd) what a copy does."""
    asked = []

    def sftp(cmd, **kw):
        if "ls -ln" in kw["input"]:
            return subprocess.CompletedProcess(cmd, 0, "".join(f"-rw-r--r-- ? 1 1 4 Dec 23 17:02 {n}\n" for n in films), "")
        asked.append(name := kw["input"].split('"')[3])
        get(name, kw)
        with open(os.path.join(kw["cwd"], "file"), "wb") as f:
            f.write(b"film")
        return subprocess.CompletedProcess(cmd, 0, "", "")

    monkeypatch.setattr(keep.shutil, "which", lambda _: "sftp")
    monkeypatch.setattr(keep.subprocess, "run", sftp)
    return asked


def test_a_film_too_slow_to_copy_goes_last_and_holds_up_nothing(data, monkeypatch):
    def get(name, kw):
        if name == "a_big.mp4":
            raise subprocess.TimeoutExpired("sftp", 1)

    asked = far(monkeypatch, ["a_big.mp4", "b.mp4", "c.mp4"], get)
    keep.add("me@pi:films", label="cam")
    out = keep.run(lambda _: None)
    assert out["copied"] == 2 and "in time" in out["places"][0]["error"]
    far(monkeypatch, ["a_big.mp4", "b.mp4", "c.mp4", "d.mp4"], get)
    assert keep.run(lambda _: None)["copied"] == 1
    assert asked == ["a_big.mp4", "b.mp4", "c.mp4"] and names(data / "kept" / "cam") == ["b.mp4", "c.mp4", "d.mp4"]


def test_a_computer_that_never_finishes_is_left_after_two_films(data, monkeypatch):
    def get(name, kw):
        raise subprocess.TimeoutExpired("sftp", 1)

    asked = far(monkeypatch, ["a.mp4", "b.mp4", "c.mp4", "d.mp4"], get)
    keep.add("me@pi:films", label="cam")
    keep.run(lambda _: None)
    assert asked == ["a.mp4", "b.mp4"]
    keep.run(lambda _: None)
    assert asked[2:] == ["c.mp4", "d.mp4"]  # the two that failed wait behind the others


def test_a_name_used_again_the_next_day_at_the_same_size_is_another_film(data, camera):
    today = camera / "today.mp4"
    keep.add(str(camera), label="cam")
    for i, film in enumerate((b"MON", b"TUE", b"WED")):
        today.write_bytes(film)
        os.utime(today, (1_790_000_000 + i * 86400,) * 2)
        keep.run(lambda _: None)
    assert {p.read_bytes() for p in (data / "imports" / "cam").glob("*.mp4")} == {b"MON", b"TUE", b"WED"}


def test_the_same_film_with_another_time_on_it_comes_once(data, camera):
    (camera / "a.mp4").write_bytes(b"film")
    keep.add(str(camera), label="cam")
    keep.run(lambda _: None)
    os.utime(camera / "a.mp4", (1_790_000_000,) * 2)
    assert keep.run(lambda _: None)["copied"] == 0
    assert names(data / "kept" / "cam") == names(data / "imports" / "cam") == ["a.mp4"]


@pytest.mark.parametrize("before_it_was_noted", [False, True])
def test_a_look_that_is_cut_off_brings_nothing_twice(data, camera, monkeypatch, before_it_was_noted):
    for i in range(4):
        (camera / f"f{i}.mp4").write_bytes(b"film %d" % i)
    keep.add(str(camera), label="cam")
    real, n = keep._hand_over, []

    def stop(row, src):
        n.append(src)
        if len(n) == 3:
            if before_it_was_noted:
                real(row, src)
            raise KeyboardInterrupt
        return real(row, src)

    monkeypatch.setattr(keep, "_hand_over", stop)
    with pytest.raises(KeyboardInterrupt):
        keep.run(lambda _: None)
    monkeypatch.setattr(keep, "_hand_over", real)
    keep.run(lambda _: None)
    assert names(data / "imports" / "cam") == names(data / "kept" / "cam") == ["f0.mp4", "f1.mp4", "f2.mp4", "f3.mp4"]


def test_a_film_still_being_recorded_waits_until_it_is_still(data, camera, monkeypatch):
    monkeypatch.setattr(keep, "STILL", 300)
    now = [keep.time.time()]
    monkeypatch.setattr(keep.time, "time", lambda: now[0])
    rec = camera / "rec.mp4"
    keep.add(str(camera), label="cam")
    for i in range(1, 4):  # it grows between the looks
        rec.write_bytes(b"x" * 10 * i)
        os.utime(rec, (now[0],) * 2)
        out = keep.run(lambda _: None)
        assert (out["copied"], out["places"][0]["waiting"], out["places"][0].get("error")) == (0, 1, None)
        now[0] += 3600
    assert keep.view()["places"][0]["waiting"] == 1
    assert keep.run(lambda _: None)["copied"] == 1 and names(data / "imports" / "cam") == ["rec.mp4"]
    ahead = camera / "ahead.mp4"  # a camera whose clock is wrong: the film was the same an hour ago
    ahead.write_bytes(b"film")
    os.utime(ahead, (now[0] + 9 * 86400,) * 2)
    assert keep.run(lambda _: None)["copied"] == 0
    now[0] += 3600
    assert keep.run(lambda _: None)["copied"] == 1


@pytest.mark.parametrize("text", ["{half", "[]", '{"films": 5}', '{"films": [{"file": "a.mp4"}, 7]}', '{"films": [{"name": "a.mp4", "file": "../a.mp4", "bytes": 4}]}'])
def test_a_damaged_list_brings_nothing_back_and_is_said(data, camera, text):
    for n in ("a.mp4", "b.mp4"):
        (camera / n).write_bytes(b"film " + n.encode())
    keep.add(str(camera), label="cam")
    keep.run(lambda _: None)
    (data / "imports" / "cam" / "a.mp4").unlink()  # thrown out by a person
    (data / "kept" / "cam" / keep.INDEX).write_text(text, encoding="utf-8")
    (camera / "c.mp4").write_bytes(b"film c")
    out = keep.run(lambda _: None)
    assert out["copied"] == 1 and "damaged" in out["places"][0]["error"]
    assert names(data / "imports" / "cam") == ["b.mp4", "c.mp4"] and names(data / "kept" / "cam") == ["a.mp4", "b.mp4", "c.mp4"]
    assert "error" not in keep.run(lambda _: None)["places"][0]


def test_two_looks_at_once_do_not_copy_from_one_place(data, camera):
    from studio.lock import only

    (camera / "a.mp4").write_bytes(b"film")
    keep.add(str(camera), label="cam")
    (data / "kept" / "cam").mkdir(parents=True)
    with only(data / "kept" / "cam", ".lock", 0):
        out = keep.run(lambda _: None)
    assert out["copied"] == 0 and "another look" in out["places"][0]["error"]
    assert keep.run(lambda _: None)["copied"] == 1


def test_a_real_error_is_said_before_an_odd_name(data, monkeypatch):
    def get(name, kw):
        raise OSError(28, "No space left on device")

    far(monkeypatch, ["-x.mp4", "a.mp4"], get)
    keep.add("me@pi:films", label="cam")
    assert "No space left" in keep.run(lambda _: None)["places"][0]["error"]
    far(monkeypatch, ["-x.mp4"], get)
    assert keep.run(lambda _: None)["places"][0]["error"] == "1 film has a name that cannot be used here"


def test_an_unexpected_error_never_stops_the_look_for_new_footage(data, camera, monkeypatch):
    keep.add(str(camera), label="cam")
    monkeypatch.setattr(keep, "_listing", lambda row: {}["no such key"])
    assert "no such key" in keep.run(lambda _: None)["places"][0]["error"]


def test_two_films_with_the_same_bytes_and_like_names_are_settled_after_one_look(data, camera, monkeypatch):
    for n in ("b-2.mp4", "b.mp4"):
        (camera / n).write_bytes(b"film")
    keep.add(str(camera), label="cam")
    assert keep.run(lambda _: None)["copied"] == 2
    monkeypatch.setattr(keep, "_fetch", lambda *a: pytest.fail("copied again"))
    assert keep.run(lambda _: None)["copied"] == 0
