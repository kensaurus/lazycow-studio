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
