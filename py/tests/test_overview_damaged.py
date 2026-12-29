"""One damaged record or reel never stops the list of reels (review 24 Dec 2026)."""
import json
import os

import pytest

from studio import config, reels, review_actions, service


def test_a_damaged_record_or_reel_leaves_the_other_reels_on_the_page(tmp_path, monkeypatch, capsys):
    monkeypatch.setattr(config, "DATA", tmp_path)
    monkeypatch.setattr(service, "_library_rows", lambda: {})
    monkeypatch.setattr(service, "_library_counts", lambda: {})
    monkeypatch.setattr(service, "_film_next", lambda: None)
    monkeypatch.setattr(review_actions, "list_drafts", lambda: [])
    beats = [{"kind": "hook", "ja": "朝", "en": ""}]
    plans = [{"slug": s, "title_ja": s, "shots": [{"src": "a.mp4", "sec": 2}], "beats": beats} for s in ("list", "nofile", "cut", "fine")]
    monkeypatch.setattr(reels, "all_reels", lambda look=False: [*plans, {**plans[0], "slug": "odd", "shots": [{"src": "a.mp4", "sec": "x"}]}])
    for slug, record in (("list", "[1]"), ("nofile", json.dumps({"shots": [{"path": "x"}]})), ("cut", '{"shots": ['), ("fine", json.dumps({"shots": []}))):
        at = tmp_path / "renders" / f"story-{slug}"
        at.mkdir(parents=True)
        (at / "manifest.json").write_text(record, encoding="utf-8")
    assert {r["slug"] for r in service._overview()["reels"]} == {"list", "nofile", "cut", "fine"}
    assert "odd" in capsys.readouterr().err


def test_the_list_says_the_season_the_daily_plan_holds_a_reel_to(tmp_path, monkeypatch):
    """25 Dec 2026: the page knew only a season a person chose, and offered a snowy reel for July."""
    monkeypatch.setattr(config, "DATA", tmp_path)
    monkeypatch.setattr(service, "_library_rows", lambda: {"snow.mp4": {"id": 1, "path": "x/snow.mp4", "top": ["snow"]}})
    monkeypatch.setattr(service, "_library_counts", lambda: {})
    monkeypatch.setattr(service, "_film_next", lambda: None)
    monkeypatch.setattr(review_actions, "list_drafts", lambda: [])
    plan = lambda slug, src, **more: {"slug": slug, "season": "mixed", "shots": [{"src": src, "sec": 2}], "beats": [], **more}  # noqa: E731
    monkeypatch.setattr(reels, "all_reels", lambda look=False: [plan("a", "snow.mp4"), plan("b", "field.mp4"), plan("c", "field.mp4", theme="autumn"), plan("d", "snow.mp4", season="spring")])
    assert {r["slug"]: (r["season"], r["seasonSeen"]) for r in service._overview()["reels"]} == {"a": (None, "winter"), "b": (None, None), "c": (None, "autumn"), "d": ("spring", "spring")}


@pytest.mark.skipif(os.name == "nt", reason="Windows has no such permissions")
def test_a_private_file_keeps_its_old_text_until_the_new_one_is_written(tmp_path, monkeypatch):
    f = tmp_path / ".env"
    f.write_text("OLD=1", encoding="utf-8")
    config.write_private(f, "NEW=1")
    assert f.read_text(encoding="utf-8") == "NEW=1" and f.stat().st_mode & 0o777 == 0o600
    assert [p.name for p in tmp_path.iterdir()] == [".env"]
