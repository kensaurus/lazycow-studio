"""Footage health: cameras named from the file's own data, in the names people use."""
from studio import footage


def test_camera_names_use_the_market_name_and_drop_a_repeated_maker():
    assert footage._clean("Xiaomi", "2407FPN8EG") == "Xiaomi 14T Pro"  # the phone's video code = its photos' name
    assert footage._clean("DJI", "FC3411") == "DJI Air 2S"
    assert footage._clean("Arashi Vision", "Insta360 OneRS") == "Insta360 ONE RS"
    assert footage._clean("Canon", "Canon EOS R8") == "Canon EOS R8"
    assert footage._clean("", "") is None and footage._clean(None, None) is None


def test_the_family_follows_the_maker():
    assert footage.family_of("Xiaomi 14T Pro") == "phone"
    assert footage.family_of("DJI Air 2S") == "dji"
    assert footage.family_of("Insta360 ONE RS") == "insta360"
    assert footage.family_of("Canon EOS R8") == "canon"
    assert footage.family_of("") is None and footage.family_of(None) is None


def test_places_cluster_on_a_100_m_grid_and_never_give_a_file_its_own_position():
    home = {"lat": 36.5893, "lon": 138.5096, "radiusKm": 2}
    rows = [
        {"id": 1, "lat": 36.58934, "lon": 138.50962, "kind": "photo", "used": True},
        {"id": 2, "lat": 36.58941, "lon": 138.50958, "kind": "video", "used": False},  # same ~100 m square as 1
        {"id": 3, "lat": 35.4351, "lon": 140.3982, "kind": "photo", "used": False},    # far away
        {"id": 4, "lat": 0.0, "lon": 0.0, "kind": "photo", "used": False},             # a phone's placeholder fix
        {"id": 5, "lat": None, "lon": None, "kind": "video", "used": False},
    ]
    p = footage.cluster_places(rows, home)
    first, far = p["clusters"]
    assert (first["lat"], first["lon"], first["clips"], first["videos"], first["unused"]) == (36.589, 138.51, 2, 1, 1)
    assert first["home"] and sorted(first["ids"]) == [1, 2]
    assert not far["home"] and far["km"] > 200 and (far["lat"], far["lon"]) == (35.435, 140.398)
    assert p["placed"] == 3 and p["unplaced"] == 2 and p["home"] == home
    assert footage.cluster_places(rows, None)["clusters"][0]["home"] is False


def test_a_playlist_called_a_video_never_reaches_the_video_reader(tmp_path, monkeypatch):
    """Review 24 Dec: ffmpeg opens what a playlist names, also on a stranger's computer, whatever the file is called."""
    from studio import ingest, media

    fake, real = tmp_path / "IMG_2041.mp4", tmp_path / "IMG_2042.mp4"
    real.write_bytes(b"\0\0\0\x14ftypqt  " + b"0" * 40)
    opened = []
    monkeypatch.setattr(ingest, "probe_video", lambda p: opened.append(p.name) or {})
    for body in (b"#EXTM3U\n#EXTINF:1,\n//host.example/s/a.ts\n", b"<?xml version='1.0'?><MPD></MPD>", b"ffconcat version 1.0\nfile a.mp4\n", b"<svg/>",
                 b"<!--G" + b"x" * 191 + b"G" + b"x" * 70_000 + b"--><MPD></MPD>", b"G" + b"x" * 187 + b"G<MPD>",
                 b"ID3\4\0\0\0\0\0\x40\6\x0e\x2b\x34" + b"\0" * 60 + b"ffconcat version 1.0"):
        fake.write_bytes(body)
        assert not media.is_camera_file(fake)
    assert media.is_camera_file(real)
    for head in (b"\x89PNG\r\n\x1a\n\0", b"RIFF\0\0\0\0WEBP", b"\0\0\0\x18stypmsdh", b"\xff\xd8\xff\xe0\0\x10JFIF<mpd ffconcat", b"\x06\x0e\x2b\x34\x02"):
        fake.write_bytes(head)
        assert media.is_camera_file(fake), head
    fake.write_bytes(b"<svg/>")
    ingest.ingest(tmp_path, do_hash=False, paths=[fake, real])
    assert opened == ["IMG_2042.mp4"]


def test_the_video_reader_is_told_which_kinds_it_may_open(tmp_path):
    from studio import media

    trick = tmp_path / "a.mp4"
    trick.write_bytes(b"ffconcat version 1.0\nfile b.mp4\n")
    assert media.probe_video(trick) == {"refused": True}
    assert media.only_footage(trick) == media.FOOTAGE_FORMATS and media.only_footage("a.jpg") == []
    assert "concat" not in media.FOOTAGE_FORMATS[1] and "hls" not in media.FOOTAGE_FORMATS[1]


def test_no_library_video_is_opened_without_saying_which_kinds_it_may_be():
    """One opening without the list is enough for a playlist (24 Dec 2026: camera_of had none)."""
    import re
    from pathlib import Path

    at = Path(footage.__file__).parent
    for name in ("footage", "gps", "ingest", "moments", "pick", "shot", "speech", "sphere", "lut"):
        code = (at / f"{name}.py").read_text(encoding="utf-8")
        for m in re.finditer(r'"-i",\s*str\((src|path|a|b|partner)\)|str\(ffprobe_bin\(\)\), [^\n]*', code):
            line = code[max(0, m.start() - 40):m.end()]
            assert "only_footage(" in line or '"-loop"' in code[max(0, m.start() - 90):m.start()], f"{name}.py: {line}"


def test_every_video_of_a_folder_is_read_and_counted(tmp_path, monkeypatch):
    """24 Dec: what one video held took the place of the counter, and the file after it stopped the whole reading."""
    from studio import ingest

    for n in range(3):
        (tmp_path / f"v{n}.mp4").write_bytes(b"\0\0\0\x14ftypqt  " + bytes([n]) * 40)
    monkeypatch.setattr(ingest, "probe_video", lambda p: {"duration": 3.0})
    paths = sorted(tmp_path.glob("*.mp4"))
    assert ingest.ingest(tmp_path, do_hash=False, paths=paths) == {"seen": 3, "upserted": 3}
