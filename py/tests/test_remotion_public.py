"""Renders read from a folder of links, so Remotion never copies the long videos' working files (15 Nov: 104 GB a reel)."""
import os
import time

from studio import remotion


def test_public_dir_links_each_folder_and_copies_small_files(tmp_path, monkeypatch):
    (tmp_path / "public" / "mezz" / "vlog-1").mkdir(parents=True)
    (tmp_path / "public" / "mezz" / "vlog-1" / "big.mp4").write_bytes(b"x" * 10)
    (tmp_path / "public" / "fonts").mkdir()
    (tmp_path / "public" / "logo.png").write_bytes(b"png")
    monkeypatch.setattr(remotion, "ROOT", tmp_path)
    out = remotion.public_dir()
    mezz = out / "mezz"
    assert mezz.is_symlink() or getattr(mezz, "is_junction", lambda: False)() or os.path.realpath(mezz) != str(mezz)
    assert (mezz / "vlog-1" / "big.mp4").read_bytes() == b"x" * 10  # the same file, reached through the link
    assert (out / "logo.png").read_bytes() == b"png"
    assert remotion.public_dir() == out  # a second call leaves the links alone


def test_render_cmd_points_remotion_at_the_linked_folder(tmp_path, monkeypatch):
    (tmp_path / "public").mkdir()
    monkeypatch.setattr(remotion, "ROOT", tmp_path)
    monkeypatch.setattr(remotion, "tidy_bundles", lambda: 0)
    cmd = remotion.render_cmd("Story-9x16", tmp_path / "p.json", tmp_path / "o.mp4", "--concurrency=4")
    assert f"--public-dir={tmp_path / '.remotion-public'}" in cmd and cmd[-1] == "--concurrency=4"
    assert "--timeout=120000" in cmd, "a slow computer gets time for each picture"


def test_only_stale_bundles_are_tidied(tmp_path, monkeypatch):
    monkeypatch.setattr(remotion.tempfile, "gettempdir", lambda: str(tmp_path))
    old, new, other = tmp_path / "remotion-webpack-bundle-old", tmp_path / "remotion-webpack-bundle-new", tmp_path / "keep-me"
    for d in (old, new, other):
        d.mkdir()
    long_ago = time.time() - remotion.STALE_BUNDLE_S - 60
    os.utime(old, (long_ago, long_ago))
    os.utime(other, (long_ago, long_ago))
    assert remotion.tidy_bundles() == 1
    assert not old.exists() and new.exists() and other.exists()


def test_a_program_that_cannot_be_written_to_links_both_folders_and_follows_a_move(tmp_path, monkeypatch):
    """The Microsoft Store version (STUDIO_OWN_DIR): the fonts come with the program, the cut clips lie in the studio's
    own folder, and each update installs the program somewhere else."""
    keep = tmp_path / "keep"
    (keep / "public" / "mezz").mkdir(parents=True)
    for v in ("v1", "v2"):
        (tmp_path / v / "public" / "fonts").mkdir(parents=True)
        (tmp_path / v / "public" / "fonts" / "which.txt").write_text(v)
    monkeypatch.setenv("STUDIO_OWN_DIR", str(keep))
    monkeypatch.setattr(remotion, "ROOT", tmp_path / "v1")
    out = remotion.public_dir()
    assert out == keep / ".remotion-public" and not (tmp_path / "v1" / ".remotion-public").exists()
    assert (out / "fonts" / "which.txt").read_text() == "v1" and (out / "mezz").exists()
    monkeypatch.setattr(remotion, "ROOT", tmp_path / "v2")
    assert (remotion.public_dir() / "fonts" / "which.txt").read_text() == "v2", "the old link was replaced"
    assert (tmp_path / "v1" / "public" / "fonts" / "which.txt").read_text() == "v1", "the link went, not what it led to"


def test_a_program_that_cannot_be_written_to_starts_its_own_remotion(tmp_path, monkeypatch):
    monkeypatch.delenv("STUDIO_OWN_DIR", raising=False)
    assert remotion.cli()[1] == "remotion" and remotion.no_cache() == []
    monkeypatch.setenv("STUDIO_OWN_DIR", str(tmp_path))
    monkeypatch.setattr(remotion, "ROOT", tmp_path)
    monkeypatch.setattr(remotion, "tidy_bundles", lambda: 0)
    cmd = remotion.render_cmd("Story-9x16", tmp_path / "p.json", tmp_path / "o.mp4")
    assert cmd[1].endswith("remotion-cli.js") and cmd[2] == "render" and "--bundle-cache=false" in cmd


def test_a_folder_in_both_places_is_the_studios_own_and_stays_linked(tmp_path, monkeypatch):
    for d, what in ((tmp_path / "program", "old"), (tmp_path / "keep", "own")):
        (d / "public" / "mezz").mkdir(parents=True)
        (d / "public" / "mezz" / "which.txt").write_text(what)
    monkeypatch.setenv("STUDIO_OWN_DIR", str(tmp_path / "keep"))
    monkeypatch.setattr(remotion, "ROOT", tmp_path / "program")
    made = []
    link = remotion._link_dir
    monkeypatch.setattr(remotion, "_link_dir", lambda a, b: (made.append(b.name), link(a, b)))
    for _ in range(3):
        assert (remotion.public_dir() / "mezz" / "which.txt").read_text() == "own"
    assert made == ["mezz"], "a render that is running never sees the link change"
