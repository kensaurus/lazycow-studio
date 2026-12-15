"""Footage from a vouched-for folder counts as the project's own, the taste nudge stays small, and older reels get a trace."""
from pathlib import Path

from studio.activity import _trace_from_roles
from studio.config import DATA, trusted_folder


def test_imports_and_listed_folders_are_trusted(monkeypatch):
    monkeypatch.setenv("STUDIO_EXTRA_SOURCES", "X:/ranch photos;Y:/more")  # forward slashes: folders on Windows and on Linux
    assert trusted_folder(Path("X:/ranch photos/deck.jpg"))
    assert trusted_folder(DATA / "imports" / "google-photos" / "20261108" / "a.mp4")
    assert not trusted_folder(Path("X:/ranch photos2/deck.jpg"))
    assert not trusted_folder(Path(r"Z:\trip\beach.jpg"))


def test_the_aesthetic_nudge_is_small_and_capped():
    from studio.aesthetic import nudge

    assert nudge(None) == 0 and nudge(5.0) == 0
    assert nudge(6.0) == 0.01 and nudge(9.5) == 0.02 and nudge(1.0) == -0.02


def test_older_reels_get_a_trace_from_their_shot_notes():
    project = {"shots": [{"src": "2026/a/DJI_1.MP4", "role": "auto: a wide view of mountains (match 0.2876)"},
                         {"src": "2026/b/IMG_2.jpg", "role": "swapped in by hand"}]}
    trace = _trace_from_roles(project)
    assert trace[0]["prompt"] == "a wide view of mountains" and trace[0]["candidates"][0]["match"] == 0.2876
    assert trace[1]["prompt"] == "swapped in by hand" and trace[1]["picked"] == "IMG_2.jpg"
