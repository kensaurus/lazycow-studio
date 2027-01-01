"""
FILE: py/tests/test_phrases.py
PURPOSE: A search phrase's vector is worked out once and then read from disk, never mixed up between models, and a
         damaged file is worked out again. And the service answers before its picture model is there.
"""
import io
import json
import sys
import threading

import numpy as np
import pytest

from studio import config, library, phrases, service


@pytest.fixture(autouse=True)
def _own_folder(monkeypatch, tmp_path):
    monkeypatch.setattr(config, "DATA", tmp_path)


def test_a_phrase_is_worked_out_once(tmp_path):
    asked = []

    def make():
        asked.append(1)
        return np.array([0.6, 0.8], dtype="float32")

    first, second = phrases.kept("m/a", "雪の朝", make), phrases.kept("m/a", "雪の朝", make)
    assert len(asked) == 1 and first.tolist() == second.tolist() and second.dtype == np.float32
    phrases.kept("m/b", "雪の朝", make)  # another model sees it another way
    assert len(asked) == 2 and len(list((tmp_path / "phrases").iterdir())) == 2


def test_a_damaged_file_is_worked_out_again(tmp_path):
    phrases.kept("m", "x", lambda: np.ones(4))
    f = next((tmp_path / "phrases").iterdir())
    f.write_bytes(f.read_bytes()[:20])
    assert phrases.kept("m", "x", lambda: np.full(4, 2.0)).tolist() == [2.0] * 4


def test_phrases_typed_once_do_not_fill_the_folder(tmp_path, monkeypatch):
    monkeypatch.setattr(phrases, "MOST", 2)
    for n in range(5):
        assert phrases.kept("m", str(n), lambda: np.ones(2)).size == 2
    assert len(list((tmp_path / "phrases").iterdir())) == 2


def test_the_service_answers_while_its_picture_model_still_loads(monkeypatch):
    go_on, loaded = threading.Event(), []
    monkeypatch.setattr(service, "MODEL_AFTER_S", 0.0)
    monkeypatch.setattr(library, "_model", lambda: (go_on.wait(5), loaded.append(1)))
    monkeypatch.setattr(sys, "stdin", io.StringIO(json.dumps({"cmd": "nope", "_rid": 1}) + "\n"))
    out = io.StringIO()
    monkeypatch.setattr(sys, "stdout", out)
    service.main()
    assert not loaded, "the answers waited for the model"
    go_on.set()
    assert [json.loads(x).get("_rid") for x in out.getvalue().splitlines()] == [None, 1]


def test_the_picture_score_is_read_from_a_plain_copy_after_the_first_time(tmp_path, monkeypatch):
    torch = pytest.importorskip("torch")
    from studio import aesthetic

    monkeypatch.setattr(aesthetic, "DATA", tmp_path)
    head = tmp_path / "head.pth"
    torch.save({"weight": torch.arange(4.0).reshape(1, 4) / 7, "bias": torch.tensor([0.3])}, head)
    w, b = aesthetic._plain(head)
    monkeypatch.setitem(sys.modules, "torch", None)  # a second import would now fail
    again, b2 = aesthetic._plain(head)
    assert w.tolist() == again.tolist() == pytest.approx([0, 1 / 7, 2 / 7, 3 / 7]) and b == b2 == pytest.approx(0.3)
    monkeypatch.undo()
    monkeypatch.setattr(aesthetic, "DATA", tmp_path)
    (tmp_path / "bin" / "head.npy").write_bytes(b"half")
    assert aesthetic._plain(head)[0].tolist() == w.tolist()


class _Torch:
    """As much of torch as working out a phrase needs."""
    @staticmethod
    def no_grad():
        import contextlib

        return contextlib.nullcontext()


class _Row(np.ndarray):
    def norm(self, dim, keepdim):
        return np.linalg.norm(self, axis=dim, keepdims=keepdim)

    def float(self):
        return self

    def numpy(self):
        return np.asarray(self)


def _model(asked):
    class Model:
        def encode_text(self, words):
            asked.append(words)
            return np.array([[3.0, 4.0]], dtype="float32").view(_Row)

    return Model()


def test_the_library_asks_its_model_for_a_phrase_once_in_all_starts(monkeypatch):
    asked = []
    monkeypatch.setattr(library, "_model", lambda: (_model(asked), None, lambda q: q, None, _Torch, None))
    library.text_embedding.cache_clear()
    first = library.text_embedding("a fire at dusk")
    library.text_embedding.cache_clear()  # what a new start of the studio has: nothing in memory
    again = library.text_embedding("a fire at dusk")
    library.text_embedding.cache_clear()
    assert len(asked) == 1, "14 s of every start were phrases worked out again"
    assert first.tolist() == again.tolist() == pytest.approx([0.6, 0.8]) and not again.flags.writeable


def test_the_moments_ask_their_model_for_a_phrase_once_in_all_starts(monkeypatch):
    from studio import moments

    asked = []
    monkeypatch.setitem(sys.modules, "torch", _Torch)
    monkeypatch.setattr(moments, "_model_named", lambda name: (_model(asked), None, lambda q: q, name))
    moments._text.cache_clear()
    first = moments._text("t/m", "a fire at dusk")
    moments._text.cache_clear()
    again = moments._text("t/m", "a fire at dusk")
    moments._text.cache_clear()
    assert len(asked) == 1 and first.tolist() == again.tolist() == pytest.approx([0.6, 0.8])


def test_two_searches_at_once_load_the_model_once(monkeypatch):
    import time

    loads = []

    def load():
        if library._MODEL is None:
            loads.append(1)
            time.sleep(0.1)
            library._MODEL = "the model"

    monkeypatch.setattr(library, "_MODEL", None)
    monkeypatch.setattr(library, "_load_model", load)
    got = []
    both = [threading.Thread(target=lambda: got.append(library._model())) for _ in range(4)]
    [t.start() for t in both], [t.join() for t in both]
    assert loads == [1] and got == ["the model"] * 4


def test_the_footage_count_is_kept_with_the_stamp_the_studio_really_makes(monkeypatch, tmp_path):
    """28 Dec 2026: the stamp became a time with decimals, read here as whole numbers: "Is the footage enough" answered 400."""
    from studio import config

    (tmp_path / "a.json").write_text("{}", encoding="utf-8")
    monkeypatch.setattr(config, "PROJECTS", tmp_path)
    monkeypatch.setattr(service, "_FOOTAGE", {})
    monkeypatch.setattr(service, "_library_counts", lambda: {"ranch": 4})
    of = service.handle({"cmd": "footage", "peek": True})["count"]
    service.handle({"cmd": "footage", "counted": {"reelsLeft": 7}, "of": of})
    assert service.handle({"cmd": "footage", "peek": True}) == {"reelsLeft": 7}


def test_the_footage_count_is_handed_in_and_kept_only_for_the_state_it_was_begun_on(monkeypatch):
    from studio import footage

    monkeypatch.setattr(service, "_FOOTAGE", {})
    monkeypatch.setattr(service, "_library_counts", lambda: {"ranch": 4})
    state = [(3, 1766599873123456789)]
    monkeypatch.setattr(service, "_reels_stamp", lambda: state[0])
    monkeypatch.setattr(footage, "report", lambda: pytest.fail("the service counted itself: every page waits"))
    peek = lambda **more: service.handle({"cmd": "footage", "peek": True, **more})  # noqa: E731
    of = peek()["count"]
    assert isinstance(of, str), "a number this large comes back from the server rounded: nothing was ever kept"
    assert service.handle({"cmd": "footage", "counted": {"reelsLeft": 7}, "of": of}) == {"reelsLeft": 7}
    assert peek() == {"reelsLeft": 7} == service.handle({"cmd": "footage"}), "kept"
    assert "count" in peek(fresh=True)
    monkeypatch.setattr(service, "_library_counts", lambda: {"ranch": 7})
    assert "count" in peek(), "clips came in: counted again"
    state[0] = (4, 200)  # a reel was made
    of = peek()["count"]
    service._themes_changed()  # and a theme saved while the count ran
    assert service.handle({"cmd": "footage", "counted": {"reelsLeft": 6}, "of": of}) == {"reelsLeft": 6}
    assert "count" in peek(), "the count from before the theme is not kept"
