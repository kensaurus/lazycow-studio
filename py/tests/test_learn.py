import json


def test_each_lesson_the_loop_acts_on_is_written_down(tmp_path, monkeypatch):
    # BL-112: a reel made from a lesson, a retired headline and a test-hour booking each leave one line in lessons.jsonl.
    import studio.config as config
    from studio import learn

    monkeypatch.setattr(config, "DATA", tmp_path)
    learn.note_lesson("reel", "fire-1124", mode="learned", why="Learned: Punch look 1.7×")
    learn.note_lesson("retired", None, ja="区画がないから、好きな場所に張る。")
    got = [json.loads(x) for x in (tmp_path / "lessons.jsonl").read_text(encoding="utf-8").splitlines()]
    assert [g["kind"] for g in got] == ["reel", "retired"]
    assert got[0]["slug"] == "fire-1124" and got[0]["mode"] == "learned"


def test_a_lesson_line_never_stops_the_work(monkeypatch):
    import studio.config as config
    from studio import learn

    monkeypatch.setattr(config, "DATA", None)  # no data folder: the note is skipped, nothing raises
    learn.note_lesson("reel", "x", mode="explore")


def test_the_hour_the_plan_posts_at_comes_from_the_channels(monkeypatch):
    from studio import learn, live, unused

    spec = {"a": {"short": "Net A", "ahead": 60, "postTimesJst": ["19:00", "12:00"]}, "b": {"short": "Net B", "ahead": 60, "postTimesJst": ["08:00", "12:00"]},
            "c": {"short": "Net C", "ahead": 7, "postTimesJst": ["Sat 10:00"]}, "d": {"short": "Net D", "postTimesJst": ["07:00"]}}
    monkeypatch.setattr(unused, "_spec", lambda: spec)
    monkeypatch.setattr(live, "settings", lambda: {"plan": {"networks": None}})
    monkeypatch.setenv("STUDIO_TZ", "Asia/Tokyo")
    assert learn.plan_hours("b") == "The plan posts at 08:00 (Asia/Tokyo)."
    assert learn.plan_hours() == "The plan posts at 19:00 on Net A, 08:00 on Net B (Asia/Tokyo)."
    assert learn.plan_hours("c") == "" and learn.plan_hours("d") == ""
    monkeypatch.setenv("STUDIO_TZ", "Europe/Paris")  # the listed hours are Japan time: the planner uses 19:00 elsewhere
    assert learn.plan_hours() == "The plan posts at 19:00 (Europe/Paris)."
    assert "posting time is" not in learn.suggest(data={"units": [], "networks": {}}, network="b")["note"]
