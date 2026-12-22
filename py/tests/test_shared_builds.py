"""BL-191: counting what each theme would find, and what to film next, asked the library once per search line, and each
ask built every catalog row again (about a second on 3,000 clips): 24 themes held the one Python service for 5 minutes."""
import pytest

import studio.assemble as assemble
import studio.library as library
from studio import service

THEMES = {f"t{n}": {"title_ja": f"t{n}", "slots": [f"line {n} {k}" for k in range(6)], "beats": [], "cues": []} for n in range(3)}


@pytest.fixture()
def builds(monkeypatch):
    """The number of times the catalog rows are built, on an empty library with three themes."""
    count = []
    monkeypatch.setattr(library, "_base_items", lambda: count.append(1) or [])
    monkeypatch.setattr(library, "text_embedding", lambda q: None)
    monkeypatch.setattr(assemble, "THEMES", THEMES)
    return count


def test_every_theme_is_counted_on_one_build_of_the_catalog(builds):
    assert assemble.theme_fit() == {"t0": 0, "t1": 0, "t2": 0}
    assert len(builds) == 1
    assert [t["theme"] for t in assemble.film_next()] == ["t0", "t1", "t2"]
    assert len(builds) == 2, "one more for what to film next"


def test_a_reel_is_picked_on_one_build_and_the_next_reel_sees_the_catalog_as_it_is_then(builds):
    for n in (1, 2):
        with pytest.raises(RuntimeError, match="usable assets"):
            assemble.assemble(THEMES["t0"], "t0-1222", seed=1)
        assert len(builds) == n


def test_a_slow_count_is_kept_from_when_it_is_done(monkeypatch):
    now, counted = [1000.0], []

    def slow(keys, faces=False):
        now[0] += 300  # five minutes of work
        counted.append(keys)
        return {}

    monkeypatch.setattr("time.time", lambda: now[0])
    monkeypatch.setattr(assemble, "THEMES", THEMES)
    monkeypatch.setattr(assemble, "theme_fit", slow)
    monkeypatch.setattr(service, "_library_counts", lambda: {"ranch": 3})
    service._FIT.clear()
    service._theme_fit(None, False)
    service._theme_fit(None, False)
    assert len(counted) == 1, "the answer was already two minutes old when it was done"
    service._FIT.clear()
