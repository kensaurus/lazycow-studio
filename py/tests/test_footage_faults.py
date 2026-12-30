"""Footage that comes in badly: a file that is open elsewhere, a clip still being copied, a download that stops half way.
One of them never costs the others."""
import io
import json
import os

import pytest

from studio import config, gphotos, ingest, library
from studio.db import connect


@pytest.fixture
def folder(tmp_path, monkeypatch):
    config.ensure_dirs()
    monkeypatch.setattr(ingest, "is_camera_file", lambda p: True)
    monkeypatch.setattr(ingest, "exif_photo", lambda p: {})
    monkeypatch.setattr(ingest, "probe_video", lambda p: {"duration": 5.0})
    yield tmp_path
    with connect() as con:
        library._migrate(con)
        con.execute("DELETE FROM library WHERE asset_id IN (SELECT id FROM assets WHERE path LIKE ?)", (f"{tmp_path}%",))
        con.execute("DELETE FROM assets WHERE path LIKE ?", (f"{tmp_path}%",))


def paths(under):
    with connect() as con:
        return {os.path.basename(r[0]): r[1] for r in con.execute("SELECT path, id FROM assets WHERE path LIKE ?", (f"{under}%",))}


def test_a_file_that_is_open_elsewhere_or_gone_does_not_stop_the_scan(folder, monkeypatch, capsys):
    files = [folder / n for n in ("a.jpg", "b.jpg", "c.jpg", "d.jpg")]
    for f in files[:3]:
        f.write_bytes(b"picture")
    real = ingest.file_sha256

    def locked(p):
        if p.name == "a.jpg":
            raise PermissionError(13, "Permission denied")
        return real(p)
    monkeypatch.setattr(ingest, "file_sha256", locked)
    out = ingest.ingest(folder, paths=[files[0], files[3], *files[1:3]])  # d.jpg was moved away since it was listed
    assert out == {"seen": 4, "upserted": 2, "unread": 2} and set(paths(folder)) == {"b.jpg", "c.jpg"}
    assert "a.jpg" in capsys.readouterr().out
    monkeypatch.setattr(ingest, "file_sha256", real)
    assert ingest.ingest(folder)["upserted"] == 1 and set(paths(folder)) == {"a.jpg", "b.jpg", "c.jpg"}


def looks(asset):
    return asset in [r["id"] for r in library._untagged()[1]]


def test_a_clip_that_could_not_be_read_is_looked_at_again_but_not_for_ever(folder, monkeypatch):
    (folder / "clip.mp4").write_bytes(b"half")
    ingest.ingest(folder, do_hash=False)
    clip = paths(folder)["clip.mp4"]
    monkeypatch.setattr(library, "retag", lambda: None)
    monkeypatch.setattr(library, "_analyse", lambda row: {"asset_id": row["id"], "error": "moov atom not found"} if row["id"] == clip else None)
    for n in range(library.LOOKS):
        assert looks(clip), n
        assert library.scan()["errors"] == 1
    assert not looks(clip) and library.scan()["errors"] == 0
    (folder / "clip.mp4").write_bytes(b"the whole clip")  # the copy is finished
    ingest.ingest(folder, do_hash=False)
    assert looks(clip)


class Answer(io.BytesIO):
    status = 200

    def __init__(self, body, size):
        super().__init__(body)
        self.headers = {"content-length": str(size)}


def test_a_download_that_stops_half_way_is_not_kept(tmp_path, monkeypatch):
    """Read in pieces, a dropped line looks like the end of the file: half a clip was filed as done and never fetched again."""
    monkeypatch.setattr(gphotos, "_access", lambda: "t")
    monkeypatch.setattr("urllib.request.urlopen", lambda req, **k: Answer(b"12345", 10))
    with pytest.raises(OSError, match="5 of 10"):
        gphotos._fetch("https://example.invalid/a", tmp_path / "a.mp4")
    assert list(tmp_path.iterdir()) == []
    monkeypatch.setattr("urllib.request.urlopen", lambda req, **k: Answer(b"12345", 5))
    assert gphotos._fetch("https://example.invalid/a", tmp_path / "a.mp4") == 200 and (tmp_path / "a.mp4").read_bytes() == b"12345"


def test_one_bad_item_does_not_lose_the_rest_of_an_import(tmp_path, monkeypatch):
    from studio import eyes

    monkeypatch.setattr(gphotos, "IMPORTS", tmp_path / "imports")
    monkeypatch.setattr(gphotos, "INDEX", tmp_path / "index.json")
    monkeypatch.setattr(gphotos, "SAID", tmp_path / "said.json")
    monkeypatch.setattr(gphotos, "_access", lambda: "t")
    item = lambda i, **f: {"id": i, "type": "PHOTO", "createTime": "2026-11-30T10:00:00Z", "mediaFile": {"baseUrl": f"https://example.invalid/{i}", "filename": f"{i}.jpg", **f}}  # noqa: E731
    page = {"mediaItems": [item("one"), item("two", baseUrl=None), item("three"), item("four")]}
    monkeypatch.setattr(gphotos, "_api", lambda method, path, body=None: page if method == "GET" else {})

    def fetch(url, dest, timeout=900):
        if url.endswith("three=d"):
            raise RuntimeError("Google ended the sign-in")
        dest.write_bytes(b"x")
        return 200
    monkeypatch.setattr(gphotos, "_fetch", fetch)
    seen = []
    monkeypatch.setattr(ingest, "ingest", lambda *a, **k: seen.extend(p.name for p in k["paths"]))
    monkeypatch.setattr(library, "set_aside_copies", lambda p: 0)
    monkeypatch.setattr(library, "scan", lambda: {})
    monkeypatch.setattr(eyes, "after_tagging", lambda *a: None)
    (tmp_path / "index.json").write_text("{ half", encoding="utf-8")
    out = gphotos.import_session("s1")
    assert out["downloaded"] == 2 and out["failed"] == 2 and sorted(seen) == ["four.jpg", "one.jpg"]
    assert set(json.loads((tmp_path / "index.json").read_text(encoding="utf-8"))) == {"one", "four"}


def test_flight_logs_are_found_by_an_index():
    with connect() as con:
        plan = " ".join(r["detail"] for r in con.execute("EXPLAIN QUERY PLAN SELECT * FROM telemetry WHERE asset_id = 1"))
    assert "telemetry_asset" in plan
