"""One row of text from a headline's rows (studio.onerow), and the first music fetched side by side (studio.sound)."""

import threading

from studio import sound
from studio.onerow import one_row


def test_latin_rows_keep_their_space_and_japanese_rows_join():
    assert one_row("Coffee,\nmade slowly.") == "Coffee, made slowly."
    assert one_row("コーヒーは、\nゆっくり淹れる。") == "コーヒーは、ゆっくり淹れる。"
    assert one_row("Wi-Fiも、\nある。") == "Wi-Fiも、ある。"
    assert one_row("one") == "one"


def test_the_first_music_is_fetched_mood_by_mood_at_once_and_one_failure_stops_nothing(monkeypatch):
    moods = sound.SEED_QUERIES["music"]
    monkeypatch.setattr(sound.time, "sleep", lambda s: None)
    together = threading.Barrier(len(moods))  # opens only when every mood is being fetched at once

    def fetch(kind, q, n):
        together.wait(timeout=10)
        if q == moods[0]:
            raise OSError("no answer")
        return [{}] * n

    monkeypatch.setattr(sound, "fetch", fetch)
    said = []
    assert sound.seed_music(4, say=said.append) == 4 * (len(moods) - 1)
    assert any("could not be fetched" in s for s in said)
