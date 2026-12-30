"""Pictures for an assistant that can see (studio.look_at), a plan made again, and lines it wrote itself (24 Dec 2026)."""
import base64
import io

import pytest
from PIL import Image

from studio import happening, look_at, wording


def _sheet_of(out, n=0):
    return Image.open(io.BytesIO(base64.b64decode(out["sheets"][n]["data"])))


@pytest.fixture
def rows(tmp_path, monkeypatch):
    from studio import assemble

    monkeypatch.setattr(assemble, "why_not", lambda r, people, picked=False: "" if people or not r.get("person") else "has people in it (people: true allows them)")
    made = {}
    for i in range(1, 16):
        pics = []
        for k in range(3):
            p = tmp_path / f"{i}_{k}.jpg"
            Image.new("RGB", (300, 400), (i * 10, 80, 40 * k)).save(p)
            pics.append(str(p))
        made[i] = {"id": i, "kind": "video" if i == 2 else "photo", "thumbs": pics}
    made[3]["person"] = 1
    made[4]["thumbs"] = []
    return made


def test_each_file_is_one_numbered_tile_and_a_video_three_of_its_moments(rows):
    out = look_at.pictures([1, 2, 1], rows=rows)
    assert out["sheets"][0]["shows"] == ["1", "2  video 1/3", "2  video 2/3", "2  video 3/3"] and not out["left_out"]
    im = _sheet_of(out)
    assert im.size == (4 * look_at.TILE[0], look_at.TILE[1] + look_at.BAR)


def test_what_is_not_shown_is_named_with_the_reason(rows):
    out = look_at.pictures([3, 4, 99, 1], rows=rows)
    assert set(out["left_out"]) == {3, 4, 99} and "people" in out["left_out"][3] and out["sheets"][0]["shows"] == ["1"]
    assert look_at.pictures([3], people=True, rows=rows)["sheets"][0]["shows"] == ["3"]


def test_more_than_a_sheet_goes_on_the_next_one(rows):
    out = look_at.pictures([1, *range(5, 16), 2], rows=rows)
    assert [len(s["shows"]) for s in out["sheets"]] == [12, 3]


def test_a_reel_that_is_not_rendered_says_what_to_do(tmp_path, monkeypatch):
    from studio import ai

    monkeypatch.setattr(ai, "master", lambda slug: tmp_path / "none.mp4")
    with pytest.raises(FileNotFoundError, match="render_reel"):
        look_at.reel("ev-one")


def test_only_a_plan_nobody_rendered_or_judged_is_made_again(tmp_path, monkeypatch):
    from studio import ai

    status = {}
    monkeypatch.setattr(ai, "master", lambda slug: tmp_path / f"{slug}.mp4")
    monkeypatch.setattr(ai, "review_status", status.get)
    assert happening.only_planned("ev-one")
    assert not happening.only_planned("fire-1107"), "a reel of another kind is never replaced"
    status["ev-one"] = "rejected"
    assert not happening.only_planned("ev-one")
    status.clear()
    (tmp_path / "ev-one.mp4").write_bytes(b"x")
    assert not happening.only_planned("ev-one")


def test_lines_an_assistant_wrote_pass_the_same_checks_and_wait_for_a_person(monkeypatch):
    from studio import research

    saved = []
    monkeypatch.setattr(research, "approved_copy", lambda: [("site", "Bread baked here every morning from 7:00. Closed on Monday.")])
    monkeypatch.setattr(wording, "bank", lambda: [{"ja": "朝のパン。", "kind": "line"}])
    monkeypatch.setattr(wording, "problems", lambda s: [])
    monkeypatch.setattr(wording, "save_line", lambda kind, ja, en, **k: saved.append((ja, k["status"], k["source"])) or {"ja": ja})
    line = lambda ja, en, src="Bread baked here every morning", kind="line": {"kind": kind, "ja": ja, "en": en, "from": src}
    out = wording.propose_lines({"by": "claude-code", "lines": [
        line("毎朝、焼いています。", "Baked every morning."), line("朝のパン。", "Morning bread."), line("9時から。", "From 9:00."),
        line("月曜は休み。", "Closed on Monday.", "Closed on Monday"), line("世界一。", "The best bread there is.", "We are the best")]})
    assert [s[0] for s in saved] == ["毎朝、焼いています。", "月曜は休み。"] and {s[1] for s in saved} == {"suggested"} and saved[0][2] == "claude-code suggestion"
    assert [d["why"].split(" (")[0] for d in out["dropped"]] == ["already in the bank", "a number not in the approved copy", "its sentence"]
    with pytest.raises(ValueError, match="lines"):
        wording.propose_lines({"lines": []})
