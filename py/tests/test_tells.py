"""Signs of machine-written copy (BL-244, studio.tells): the patterns catch generated phrasing in English and Japanese,
leave plain copy alone, follow each project's settings, and keep AI suggestions that read as generated off the bank."""
import json

import pytest

from studio import tells, wording


@pytest.fixture
def cfg(tmp_path, monkeypatch):
    monkeypatch.setattr(tells, "SETTINGS", tmp_path / "tells.json")
    monkeypatch.setattr(wording, "WORDS", tmp_path / "words.json")
    return tmp_path


def ids(text):
    return [t["id"] for t in tells.find(text)]


@pytest.mark.parametrize("text, want", [
    ("Not just a farm, it's a way of life.", "en-not-just"),
    ("Nestled in the hills, a hidden gem.", "en-travel-cliche"),
    ("Immerse yourself in the magic of autumn", "en-magic"),
    ("The barn serves as a café.", "en-copula"),
    ("Whether you're a family or a couple", "en-whether"),
    ("Did you know cows sleep standing?", "en-question-hook"),
    ("It's worth noting that we open at 9.", "en-filler"),
    ("Morning — mist — then sun.", "en-dashes"),
    ("Fresh bread ✨", "sparkles"),
    ("特別なひとときを。", "ja-cliche-time"),
    ("魅力が詰まったカフェです。", "ja-inflated"),
    ("景色だけでなく、空気もごちそうです。", "ja-not-only"),
    ("さあ、出かけよう。", "ja-sa"),
    ("いかがでしたか？", "ja-closing-question"),
])
def test_each_pattern_finds_its_sign(cfg, text, want):
    assert want in ids(text)


@pytest.mark.parametrize("text", [
    "Lunch is 12 seats. Bread is baked at 6.",
    "The calves are out from 9 to 11.",
    "A cow in the coworking lounge.",  # "cow" is not a sign; Latin phrases match whole words only
    "席は12だけ。",
    "パンは毎朝焼きます。",
    "Morning — then sun.",  # one long dash is fine
    "The realms of the old kingdom",  # "realm" is a whole word only: "realms" is a different word, and allowed
])
def test_plain_copy_has_no_signs(cfg, text):
    assert ids(text) == []


def test_english_patterns_read_latin_text_and_japanese_patterns_read_japanese(cfg):
    assert ids("ぜひ一度 hidden gem") == ["en-travel-cliche", "ja-sales"]


def test_a_project_switches_a_pattern_off_and_adds_its_own(cfg):
    assert "en-travel-cliche" in ids("In the heart of town")
    out = tells.save_settings({"off": ["en-travel-cliche"], "extra": [{"phrase": "world-class", "why": "Every hotel says it."}]})
    assert out["off"] == ["en-travel-cliche"] and out["extra"][0]["phrase"] == "world-class"
    assert ids("In the heart of town") == [] and ids("A world-class view") == ["own"]
    assert json.loads((cfg / "tells.json").read_text(encoding="utf-8"))["off"] == ["en-travel-cliche"]


def test_settings_refuse_an_unknown_level_or_pattern(cfg):
    with pytest.raises(ValueError, match="level"):
        tells.save_settings({"level": "loud"})
    with pytest.raises(ValueError, match="no such pattern"):
        tells.save_settings({"off": ["en-nope"]})


def test_off_checks_nothing_and_the_brief_is_empty(cfg):
    tells.save_settings({"level": "off"})
    assert ids("Not just a farm, it's a journey") == [] and tells.brief() == ""


def test_the_writer_brief_names_words_to_avoid(cfg):
    b = tells.brief()
    assert "hidden gem" in b and "特別なひととき" in b


def test_strict_refuses_a_persons_line_with_a_sign_and_warn_saves_it(cfg):
    wording.save_line("line", "特別なひととき。", "A special moment.")  # warn: saved, flagged on the Words page
    row = next(r for r in wording.report()["lines"] if r["ja"] == "特別なひととき。")
    assert [t["id"] for t in row["tells"]] == ["ja-cliche-time"]
    tells.save_settings({"level": "strict"})
    with pytest.raises(ValueError, match="machine-written"):
        wording.save_line("line", "至福のひととき。", "Bliss.")


def test_ai_suggestions_that_read_as_generated_are_dropped(cfg, monkeypatch):
    from studio import research

    monkeypatch.setattr(research, "approved_copy", lambda: [("x", "Bread is baked at 6 every morning.")])
    monkeypatch.setattr(research, "_llm", lambda *a, **k: {"lines": [
        {"kind": "line", "ja": "パンは6時に焼きます。", "en": "Bread is baked at 6."},
        {"kind": "hook", "ja": "特別なひとときを。", "en": "A special moment awaits."},
    ]})
    out = wording.suggest_lines({"n": 2})
    assert [s["ja"] for s in out["suggested"]] == ["パンは6時に焼きます。"]
    assert out["dropped"][0]["why"].startswith("reads as machine-written")


def test_check_answers_each_text(cfg):
    out = tells.check(["Nestled in the hills", "Open at 9"])
    assert out["count"] == 1 and out["items"][1]["tells"] == [] and out["level"] == "warn"
