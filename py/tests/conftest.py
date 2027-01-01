"""Point the catalog at a throwaway folder before studio.config is imported.

The tests' main project is the ranch workspace (the owner's: its themes, place and copy rules are in its overlay,
shared/ranch/*.json, which a public clone does not have), so STUDIO_RANCH defaults to 1 here. A test that needs the
overlay's words is marked `ranch` (skipped in a clone); one that checks a neutral project never shows them takes the
`ranch_words` fixture. Neutral projects are tested with the `neutral` fixture (test_brand.py) and a neutral process
(test_a_neutral_process_...)."""
import os
import tempfile

os.environ["STUDIO_DATA"] = tempfile.mkdtemp(prefix="lazycow-studio-test-")
# Footage too: the owner's is a Google Drive folder, and a search for a made-up clip walked all of it (37 s a test, 29 Dec 2026).
os.environ["STUDIO_SOURCE"] = os.path.join(os.environ["STUDIO_DATA"], "footage")
os.makedirs(os.environ["STUDIO_SOURCE"])
os.environ["STUDIO_AESTHETIC_FETCH"] = "0"  # no download of the aesthetic head during tests
os.environ.setdefault("STUDIO_RANCH", "1")

import pytest  # noqa: E402


@pytest.fixture(autouse=True)
def _ai_health_per_test(tmp_path, monkeypatch):
    """Each test starts with no AI service marked out (studio.fallback's <data>/ai-health.json is per test), so one
    test's "out of credit" never sends another test's step to a backup."""
    from studio import fallback

    monkeypatch.setattr(fallback, "health_file", lambda: tmp_path / "ai-health.json")


@pytest.fixture(autouse=True)
def _no_natural_voice(tmp_path_factory, monkeypatch):
    """The natural voice may be downloaded on this computer (it is shared by every project); a test starts without it."""
    from studio import natural_voice, voice_models

    monkeypatch.setattr(natural_voice, "HOME", tmp_path_factory.getbasetemp() / "no-voice" / "supertonic-3")
    monkeypatch.setattr(voice_models, "HOME", tmp_path_factory.getbasetemp() / "no-voice")


@pytest.fixture(autouse=True)
def _no_real_keys(tmp_path_factory, monkeypatch):
    """No test sees the owner's real API keys: studio.ai reads <repo>/.env before the environment, so a saved key turned
    a free-music test into a paid AI-music call (21 Nov, the day a Stability key was saved). Each test gets an empty
    .env; a test that needs a key sets it with monkeypatch.setenv or writes this file."""
    from studio import ai

    env = tmp_path_factory.mktemp("keys") / ".env"  # its own folder: some tests check their tmp_path stays empty
    monkeypatch.setattr(ai, "ENV_FILE", env)
    for name in [n for names in ai.registry.key_envs().values() for n in names] + ["FAL_KEY", "TOGETHER_API_KEY", "OPENROUTER_API_KEY"]:
        monkeypatch.delenv(name, raising=False)
    monkeypatch.setenv("STUDIO_COMPUTER_KEYS", "1")  # a key a test sets in the environment counts (the rule itself: test_whole_files.py)


@pytest.fixture(autouse=True)
def _default_live_settings(tmp_path_factory, monkeypatch):
    """No test reads the studio's own Runs-by-itself settings (<data>/autopost.json): on 29 Nov the owner's explore share
    went from 30 % to 15 % and a learner test that counts explore turns sat on its edge. Each test starts from the
    defaults; a test that needs a setting saves it with studio.live.save_settings."""
    from studio import live

    monkeypatch.setattr(live, "SETTINGS_FILE", tmp_path_factory.mktemp("live") / "autopost.json")


@pytest.fixture(autouse=True)
def _empty_novelty_ledger(monkeypatch):
    """No test reads what the studio's own reels and bookings have used (studio.novelty): a draw's weights moved every
    time a reel was made, and on 29 Nov a wording test failed only while a batch was being re-worded. A test gets an
    empty ledger unless it passes its own projects and bookings (or patches novelty.ledger itself)."""
    from studio import novelty

    real = novelty.ledger

    def ledger(skip=None, now=None, projects=None, bookings=None, statuses=None, rejections=None):
        if projects is None and bookings is None:
            projects, bookings = [], []
        return real(skip=skip, now=now, projects=projects, bookings=bookings, statuses=statuses, rejections=rejections)

    monkeypatch.setattr(novelty, "ledger", ledger)


def pytest_collection_modifyitems(config, items):
    """A test marked `ranch` reads the owner's own ranch files (the ranch overlay: shared/reels.json, shared/ranch/*.json,
    words, house reels). A public clone has none, so it is skipped there with the reason; in the owner's checkout every one runs."""
    import pytest
    from studio.config import ROOT

    if (ROOT / "shared" / "reels.json").is_file():
        return
    skip = pytest.mark.skip(reason="needs the ranch overlay files (shared/reels.json); not in a public clone")
    for item in items:
        if item.get_closest_marker("ranch"):
            item.add_marker(skip)


@pytest.fixture
def ranch_words() -> tuple:
    """The ranch's own names and markers (shared/ranch/brand.json "markers", part of the ranch overlay), for a test that
    checks a neutral project never shows them. Empty in a public clone, which has no ranch words to leak."""
    from studio.config import RANCH_BRAND

    return tuple(RANCH_BRAND.get("markers") or ())
