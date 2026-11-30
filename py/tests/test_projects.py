"""A reel project's slug becomes a command-line argument (`studio reels --build <slug>`), so it may never start
with "-", where argparse would read it as an option."""
import pytest

from studio import projects


@pytest.mark.parametrize("slug", ["--build", "-h", "-x1", "", "Fire-1", "fire_1", "../x"])
def test_a_slug_that_could_be_an_option_or_a_path_is_refused(slug, monkeypatch, tmp_path):
    monkeypatch.setattr(projects, "DIR", tmp_path)
    with pytest.raises(ValueError, match="slug"):
        projects.save({"slug": slug})
    assert not list(tmp_path.iterdir())


def test_an_ordinary_slug_is_saved(monkeypatch, tmp_path):
    monkeypatch.setattr(projects, "DIR", tmp_path)
    assert projects.save({"slug": "fire-1110"}).name == "fire-1110.json"


def test_a_save_that_cannot_be_written_leaves_the_saved_project_as_it_was(monkeypatch, tmp_path):
    # 30 Nov 2026: text with a lone surrogate (a shell that mangled UTF-8) failed half way and left the file empty,
    # and every reel read failed with it.
    monkeypatch.setattr(projects, "DIR", tmp_path)
    projects.save({"slug": "fire-1110", "title_ja": "焚き火"})
    with pytest.raises(UnicodeEncodeError):
        projects.save({"slug": "fire-1110", "title_ja": "\udc81"})
    assert projects.load("fire-1110")["title_ja"] == "焚き火"
    assert [p.name for p in tmp_path.iterdir()] == ["fire-1110.json"], "no temporary file left behind"


def test_one_unreadable_project_does_not_hide_the_others(monkeypatch, tmp_path, capsys):
    monkeypatch.setattr(projects, "DIR", tmp_path)
    projects.save({"slug": "fire-1110"})
    (tmp_path / "broken-1.json").write_text("", encoding="utf-8")
    assert [p["slug"] for p in projects.all_projects()] == ["fire-1110"]
    assert "broken-1.json" in capsys.readouterr().err
