"""Results › Every post names a photo post by its set's theme and look, not by the set's id (studio.perf._photo_title)."""
import json

from studio import perf, stills


def test_a_photo_post_row_reads_as_its_theme_and_look(tmp_path, monkeypatch):
    monkeypatch.setattr(stills, "OUT", tmp_path)
    (tmp_path / "1129-121452-03-pixel-views").mkdir()
    (tmp_path / "1129-121452-03-pixel-views" / "meta.json").write_text(json.dumps(
        {"id": "1129-121452-03-pixel-views", "themeEn": "Above the clouds", "styleEn": "Pixel game", "themeJa": "雲より上で", "styleJa": "ドット絵ゲーム"}), encoding="utf-8")
    assert perf._photo_title("1129-121452-03-pixel-views") == {"title": "Above the clouds · Pixel game", "titleJa": "雲より上で · ドット絵ゲーム"}
    assert perf._photo_title("story-fire-1107") == {}, "a reel keeps the name the page gives it"
    assert perf._photo_title("../secret") == {}
