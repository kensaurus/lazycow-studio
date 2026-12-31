"""The Microsoft Store version (scripts/store, docs in config.own_dir): the program folder is only read, and no program is downloaded."""
import importlib
from pathlib import Path

import pytest

from studio import config, engines, voice_models


def test_what_is_kept_beside_the_code_moves_with_one_setting(tmp_path, monkeypatch):
    monkeypatch.delenv("STUDIO_OWN_DIR", raising=False)
    assert config.own_dir() == config.ROOT and config.own_dir(tmp_path) == tmp_path
    monkeypatch.setenv("STUDIO_OWN_DIR", str(tmp_path / "keep"))
    assert config.own_dir() == config.own_dir(Path("/elsewhere")) == tmp_path / "keep"


def test_the_picture_model_can_come_with_the_program(monkeypatch):
    monkeypatch.delenv("STUDIO_CLIP_WEIGHTS", raising=False)
    assert config.clip_weights() == "openai"
    monkeypatch.setenv("STUDIO_CLIP_WEIGHTS", "/program/clip.safetensors")
    assert config.clip_weights() == "/program/clip.safetensors"


def test_the_store_version_downloads_no_programs(monkeypatch):
    for m in (engines, voice_models):
        monkeypatch.setattr(m, "STORE", True)
    assert engines.status()["hyperframes"]["offered"] is False and voice_models.status() == []
    with pytest.raises(RuntimeError, match="downloads no others"):
        engines.install()
    with pytest.raises(RuntimeError, match="downloads no others"):
        voice_models.install("irodori")


def test_every_other_studio_is_as_before(monkeypatch):
    assert importlib.import_module("studio.config").STORE is False
    assert engines.status()["hyperframes"]["offered"] is True
