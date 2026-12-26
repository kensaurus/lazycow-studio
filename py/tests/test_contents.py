"""What a project holds (studio/contents.py): one story in several shapes is one video, and a part that fails is not known, never 0."""
from studio import contents


def test_one_story_in_four_shapes_is_one_video():
    assert contents.films_of(["social-9x16--tour", "store--tour", "social-1x1--tour", "social-9x16--night"]) == 2
    assert contents.films_of(["social-9x16", "store"]) == 1  # made before stories had names: one video
    assert contents.films_of([]) == 0


def test_a_part_that_cannot_be_read_is_none_and_the_rest_still_answers(monkeypatch):
    def broken():
        raise OSError("the folder is away")

    monkeypatch.setattr(contents, "_apps", broken)
    monkeypatch.setattr(contents, "_photos", lambda: {"n": 2})
    monkeypatch.setattr(contents, "_words", lambda: {"n": 0})
    monkeypatch.setattr(contents, "_comments", lambda: {"n": 1, "open": 1})
    monkeypatch.setattr(contents, "_versions", lambda: {"n": 0})
    out = contents.view()
    assert out["apps"] is None and out["photos"] == {"n": 2} and out["words"] == {"n": 0} and out["comments"]["open"] == 1
