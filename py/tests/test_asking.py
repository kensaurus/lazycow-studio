"""Ask, then answer (studio.asking): a question is approved words, asked once, answered once, over a shot that shows the
answer; what is owed is worked out from the reels, their reviews and their bookings."""
import json

import pytest

from studio import asking, db, posting, projects, wording

Q = {"ja": "山は、\n見える？", "en": "Will the mountain show?", "answerJa": "見えた", "answerEn": "Yes", "seriesJa": "きょうの山", "seriesEn": "Today's mountain", "shows": "a mountain in clear weather"}


@pytest.fixture
def studio(tmp_path, monkeypatch):
    monkeypatch.setattr(wording, "WORDS", tmp_path / "words.json")
    monkeypatch.setattr(projects, "DIR", tmp_path / "projects")
    monkeypatch.setattr(db, "catalog_path", lambda: tmp_path / "catalog.sqlite")
    # A clip named "mountain…" shows the mountain; the picture search itself is studio.library's.
    monkeypatch.setattr(asking, "shot_match", lambda reel, shows: [0.29 if "mountain" in s["src"] else 0.18 for s in reel["shots"]])

    def reel(slug, clips=("field.mp4", "tent.mp4", "fire.mp4", "deck.mp4"), made="2026-12-01T10:00:00", **more):
        projects.save({"slug": slug, "made_at": made, "shots": [{"src": c, "sec": 3.0} for c in clips],
                       "beats": [{"kind": "hook", "ja": "朝。", "en": "", "startSec": 0, "endSec": 2.5}, {"kind": "line", "ja": "静か。", "en": "", "startSec": 3, "endSec": 8},
                                 {"kind": "end", "ja": "Farm", "en": "", "startSec": 10.5, "endSec": 12}], **more})
        return slug
    return reel


def status(slug, to):
    with db.connect() as con:
        con.execute("DELETE FROM drafts WHERE slug = ?", (f"story-{slug}",))
        cols = {r["name"]: r for r in con.execute("PRAGMA table_info(drafts)")}
        row = {"slug": f"story-{slug}", "status": to, **{n: "" for n, r in cols.items() if r["notnull"] and r["dflt_value"] is None and n not in ("slug", "status", "id")}}
        con.execute(f"INSERT INTO drafts ({', '.join(row)}) VALUES ({', '.join('?' * len(row))})", tuple(row.values()))


def ledger():
    return {r["slug"]: r for r in asking.ledger()}


def test_a_question_keeps_the_rules_of_approved_words(studio):
    q = asking.save_question(Q)
    assert q["status"] == "approved" and asking.listing()["free"] == 1
    for bad in ({"ja": "山は見える"}, {"answerJa": "はい 見えた"}, {"answerJa": "とてもよく見えました"}, {"seriesJa": ""}, {"shows": ""}, {"ja": "とても長い質問なので一つの画面にはとても入りきらないはずですよね、\nどうでしょうか？"}):
        with pytest.raises(ValueError):
            asking.save_question({**Q, "ja": "別の問い？", **bad})
    with pytest.raises(ValueError, match="already"):
        asking.save_question(Q)
    assert json.loads(wording.WORDS.read_text(encoding="utf-8"))["asks"][0]["id"] == q["id"], "beside the other approved words"
    assert not [r for r in wording.bank() if "見える" in r["ja"]], "never drawn as a headline or a line"


def test_an_assistant_only_suggests_and_a_person_approves(studio, monkeypatch):
    import studio.research as research

    monkeypatch.setattr(research, "approved_copy", lambda: [("a", "標高1200m")])
    q = asking.propose(Q)
    assert q["status"] == "suggested" and asking.free() == []
    with pytest.raises(ValueError, match="yes"):
        asking.give(studio("a-1"), q["id"])
    with pytest.raises(ValueError, match="approved copy"):
        asking.propose({**Q, "ja": "気温は20度？"})
    asking.set_status(q["id"], "approved")
    assert asking.give("a-1", q["id"])["seriesJa"] == "きょうの山"


def test_asked_once_and_answered_once_over_a_shot_that_shows_it(studio):
    q = asking.save_question(Q)
    asking.give(studio("ask-1"), q["id"])
    with pytest.raises(ValueError, match="asked once"):
        asking.give(studio("ask-2"), q["id"])
    with pytest.raises(ValueError, match="no shot"):
        asking.answer(studio("no-1"), "ask-1")
    got = asking.answer(studio("yes-1", ("field.mp4", "tent.mp4", "mountain.mp4", "deck.mp4")), "ask-1")
    assert got["src"] == "mountain.mp4" and got["at"] == 6.0 and got["answerJa"] == "見えた"
    with pytest.raises(ValueError, match="answered once"):
        asking.answer(studio("yes-2", ("mountain.mp4", "tent.mp4", "mountain2.mp4", "deck.mp4")), "ask-1")
    with pytest.raises(ValueError, match="own question"):
        asking.answer("ask-1", "ask-1")
    assert ledger()["ask-1"]["state"] == "answered" and asking.must_follow() == {"yes-1": "ask-1"}
    with pytest.raises(ValueError, match="stay as they are"):
        asking.save_question({**Q, "id": q["id"], "answerJa": "だめ"})


def test_a_person_who_looked_may_say_a_shot_shows_it(studio):
    asking.give(studio("ask-1"), asking.save_question(Q)["id"])
    assert asking.answer(studio("no-1"), "ask-1", anyway=True)["of"] == "ask-1"


def test_what_is_owed_follows_the_reviews(studio):
    asking.give(studio("ask-1"), asking.save_question(Q)["id"])
    assert ledger()["ask-1"]["state"] == "open"
    status("ask-1", "approved")
    assert ledger()["ask-1"]["state"] == "owed" and asking.listing()["owed"] == 1
    asking.answer(studio("yes-1", ("field.mp4", "tent.mp4", "mountain.mp4", "deck.mp4")), "ask-1")
    assert ledger()["ask-1"]["state"] == "answered"
    status("yes-1", "rejected")
    assert ledger()["ask-1"]["state"] == "owed", "the answer was rejected: owed again"


def test_a_rejected_question_takes_its_answer_along_but_never_from_an_approved_reel(studio):
    q = asking.save_question(Q)
    asking.give(studio("ask-1"), q["id"])
    asking.answer(studio("yes-1", ("field.mp4", "tent.mp4", "mountain.mp4", "deck.mp4")), "ask-1")
    assert asking.after_gone("ask-1") == [], "still there: nothing to do"
    status("ask-1", "rejected")
    assert asking.after_gone("ask-1") == ["yes-1"] and "answer" not in projects.load("yes-1")
    assert asking.free()[0]["id"] == q["id"], "the question may be asked again"
    asking.give(studio("ask-2"), q["id"])
    asking.answer("yes-1", "ask-2")
    status("yes-1", "approved")
    status("ask-2", "rejected")
    assert asking.after_gone("ask-2") == [] and asking.stray() == [{"slug": "yes-1", "of": "ask-2"}]


def test_an_answer_booked_first_is_said_and_follows_a_moved_question(studio):
    asking.give(studio("ask-1"), asking.save_question(Q)["id"])
    asking.answer(studio("yes-1", ("field.mp4", "tent.mp4", "mountain.mp4", "deck.mp4")), "ask-1")
    ask = posting.record("ask-1", "bluesky", "queued", "2027-01-05T19:00+09:00")
    posting.record("yes-1", "bluesky", "queued", "2027-01-06T12:00+09:00")
    assert ledger()["ask-1"]["early"] == []
    posting.record("other", "bluesky", "queued", "2027-01-09T19:00+09:00")
    posting.move(ask, "2027-01-08T19:00+09:00")
    assert ledger()["ask-1"]["early"] == ["bluesky"]
    asking.follow_move(ask)
    row = next(r for r in posting.posts() if r["slug"] == "yes-1")
    assert row["at"].startswith("2027-01-10T12:00") and ledger()["ask-1"]["early"] == [], "the first free day after, at its own hour"


def test_a_booking_the_network_holds_is_left_and_said(studio):
    asking.give(studio("ask-1"), asking.save_question(Q)["id"])
    asking.answer(studio("yes-1", ("field.mp4", "tent.mp4", "mountain.mp4", "deck.mp4")), "ask-1")
    ask = posting.record("ask-1", "facebook", "scheduled", "2027-01-08T19:00+09:00")
    posting.record("yes-1", "facebook", "scheduled", "2027-01-06T12:00+09:00")
    assert asking.follow_move(ask) is None and ledger()["ask-1"]["early"] == ["facebook"]


def test_a_run_answers_what_waits_then_asks_something_its_footage_does_not_show(studio):
    asking.give(studio("ask-1"), asking.save_question(Q)["id"])
    asking.save_question({**Q, "ja": "山は、\nきれい？"})
    done = asking.for_run(studio("new-1", ("field.mp4", "tent.mp4", "mountain.mp4", "deck.mp4")))
    assert done["answers"] == "ask-1" and "asks" not in done, "its own footage shows the answer to the free question"
    done = asking.for_run(studio("new-2"))
    assert "answers" not in done and done["asks"]
    assert "no approved question" in asking.for_run(studio("new-3"))["why"]


def test_the_picture_the_end_card_is_long_enough_and_the_answer_stands_on_its_shot(studio):
    q = asking.save_question(Q)
    asking.give(studio("ask-1"), q["id"])
    reel = projects.load("ask-1")
    beats, series = asking.on_screen(reel, reel["beats"])
    end = next(b for b in beats if b["kind"] == "end")
    assert end["endSec"] - end["startSec"] == pytest.approx(asking.ASK_SEC) and end["startSec"] >= 8 and series["ask"]["nextJa"] == asking.NEXT[0]
    asking.answer(studio("yes-1", ("field.mp4", "tent.mp4", "mountain.mp4", "deck.mp4")), "ask-1")
    reel = projects.load("yes-1")
    a = asking.on_screen(reel, reel["beats"])[1]["answer"]
    assert (a["from"], a["at"], a["to"]) == (2.5, 6.0, 10.5)
    reel["shots"][2]["src"] = "cow.mp4"
    with pytest.raises(RuntimeError, match="not in the reel any more"):
        asking.on_screen(reel, reel["beats"])
    assert asking.places({**reel, "textMode": "single"}) == [] and asking.places({**reel, "recipe": "quiz"}) == []
    plain = {"slug": "p", "shots": [], "beats": reel["beats"]}
    assert asking.on_screen(plain, plain["beats"]) == (plain["beats"], None) and asking.mark(plain) is None, "a reel that asks nothing is drawn as before"


def test_the_post_asks_too_where_people_can_answer(studio):
    asking.give(studio("ask-1"), asking.save_question(Q)["id"])
    reel = projects.load("ask-1")
    assert asking.with_question("本文\n", "tiktok", reel) == "本文\n\n山は、見える？\n答えは次の動画で\n"
    assert asking.with_question("本文\n", "x", reel) == "本文\n" and asking.with_question("本文\n", "tiktok", {}) == "本文\n"


def test_an_approved_reel_and_a_drawn_one_are_left_alone(studio):
    q = asking.save_question(Q)
    status(studio("ask-1"), "approved")
    with pytest.raises(ValueError, match="approved"):
        asking.give("ask-1", q["id"])
    projects.save({"slug": "ex-1", "kind": "explainer", "beats": []})
    with pytest.raises(ValueError, match="drawn"):
        asking.give("ex-1", q["id"])
