"""Two projects of one program never cut the clips of a reel of the same name into the same folder (studio.config.shelf)."""
from pathlib import Path

from studio import config, reels


def test_only_the_main_project_uses_the_name_alone():
    main = Path("E:/studio/data")
    assert config.shelf_prefix(main, main) == config.shelf_prefix(Path("e:/Studio/data/"), main) == ""
    cafe, inn = (config.shelf_prefix(Path(p), main) for p in ("E:/projects/cafe/data", "E:/projects/inn/data"))
    assert cafe != inn and len(cafe) == len(inn) == 8 and cafe[0] == "p" and cafe[-1] == "-"
    assert cafe == "p82796b-", "the mark server/shelf.mjs writes, too (test/shelf.test.mjs)"


def test_the_moment_a_clip_starts_at_is_read_from_the_projects_own_folder(tmp_path, monkeypatch):
    import json

    monkeypatch.setattr(reels, "ROOT", tmp_path)
    shot = {"src": "a.mp4", "sec": 2.0}
    for name, at in (("cafe-1226", 1.0), (config.shelf("cafe-1226"), 7.0)):
        (tmp_path / "public" / "mezz" / name).mkdir(parents=True)
        (tmp_path / "public" / "mezz" / name / "picks.json").write_text(json.dumps({reels._pick_key(shot): {"start": at}}), encoding="utf-8")
    assert config.shelf("cafe-1226") != "cafe-1226", "the tests' data folder is not the main project's"
    assert reels.picked("cafe-1226", shot) == 7.0
