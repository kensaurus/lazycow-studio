"""studio.config.write_whole and the rule for keys other programs set on this computer."""
import json
import os

import pytest

from studio import ai, config, research


def test_a_save_replaces_the_whole_file_and_leaves_nothing_beside_it(tmp_path):
    f = tmp_path / "deep" / "themes.json"
    config.write_whole(f, '{"a": 1}')
    config.write_whole(f, '{"a": 2}')
    assert json.loads(f.read_text(encoding="utf-8")) == {"a": 2} and [p.name for p in f.parent.iterdir()] == ["themes.json"]


def test_a_save_that_stops_keeps_the_old_file(tmp_path, monkeypatch):
    f = tmp_path / "themes.json"
    config.write_whole(f, '{"a": 1}')
    monkeypatch.setattr(config.os, "fsync", lambda _: (_ for _ in ()).throw(OSError("disk full")))
    with pytest.raises(OSError, match="disk full"):
        config.write_whole(f, '{"a": 2}')
    assert f.read_text(encoding="utf-8") == '{"a": 1}' and len(list(tmp_path.iterdir())) == 1


def test_a_damaged_list_is_set_aside_before_it_is_written_over(tmp_path, monkeypatch):
    from studio import assemble

    f = tmp_path / "themes.json"
    f.write_text('{"themes": {"my-theme": {"hook": "x"', encoding="utf-8")
    monkeypatch.setattr(assemble, "THEME_FILE", f)
    config.write_whole(f, '{"themes": {}}')
    aside = [p for p in tmp_path.iterdir() if ".damaged-" in p.name]
    assert len(aside) == 1 and "my-theme" in aside[0].read_text(encoding="utf-8")
    config.write_whole(f, '{"themes": {"b": {}}}')
    assert len([p for p in tmp_path.iterdir() if ".damaged-" in p.name]) == 1, "a healthy file is not copied"


@pytest.fixture
def keys(tmp_path, monkeypatch):
    monkeypatch.setattr(config, "own_dir", lambda *_: tmp_path)
    monkeypatch.setattr(research, "own_dir", lambda *_: tmp_path)
    monkeypatch.setattr(ai, "ENV_FILE", tmp_path / ".env")
    for name in ("STUDIO_COMPUTER_KEYS", "STUDIO_HOST", "FIRECRAWL_API_KEY", "STUDIO_PAID_TAGGING"):
        monkeypatch.delenv(name, raising=False)
    return tmp_path


def test_a_key_of_another_program_is_used_only_after_a_yes(keys, monkeypatch):
    monkeypatch.setenv("OPENROUTER_API_KEY", "sk-or-belongs-to-something-else")
    monkeypatch.setenv("FIRECRAWL_API_KEY", "fc-belongs-to-something-else")
    assert ai.reviewer_key() == ai.key_for("openrouter") == config.openrouter_key() == research.api_key() == "" and research.key_from() is None
    assert ai.computer_keys() == {"used": False, "found": ["openrouter", "firecrawl"]}
    assert "belongs" not in ai._scrub("error for sk-or-belongs-to-something-else"), "never shown, used or not"
    assert ai.use_computer_keys({"on": True})["used"] is True
    assert ai.reviewer_key() == config.openrouter_key() == os.environ["OPENROUTER_API_KEY"] and research.key_from() == "computer"
    ai.use_computer_keys({"on": False})
    assert ai.reviewer_key() == research.api_key() == ""
    with pytest.raises(ai.AiError):
        ai.use_computer_keys({"on": "yes"})


def test_the_studios_own_key_needs_no_yes_and_a_server_has_said_it(keys, monkeypatch):
    (keys / ".env").write_text("OPENROUTER_API_KEY=sk-or-own-own-own-own\n", encoding="utf-8")
    assert ai.reviewer_key() == config.openrouter_key() == "sk-or-own-own-own-own" and ai.computer_keys()["found"] == []
    monkeypatch.setenv("FAL_KEY", "fal-from-the-container")
    assert ai.fal_key() == ""
    monkeypatch.setenv("STUDIO_HOST", "0.0.0.0")
    assert ai.fal_key() == "fal-from-the-container"
    (keys / ".env").write_text("STUDIO_COMPUTER_KEYS=0\n", encoding="utf-8")
    assert ai.fal_key() == "", "a no counts on a server too"
