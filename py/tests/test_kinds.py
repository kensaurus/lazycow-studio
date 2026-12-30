"""The broad kinds of video (studio.kinds, 29 Dec 2026): a project's own kinds take turns, and each changes how a reel is
made; what a request names itself always stands."""
import random

import pytest

from studio import arcs, kinds, live, premise

AUTO = {k: "auto" for k in premise.PARTS}


def drawn(kind, asked=None, n=200):
    return [premise.draw(random.Random(s), None, asked or AUTO, None, kinds.lean(kind)) for s in range(n)]


def test_every_kind_names_only_what_the_generator_knows():
    known = {"cut": (*premise.CUTS, "long"), "format": premise.FORMATS, "sound": premise.SOUNDS, "text": premise.TEXTS}
    for k in kinds.KINDS.values():
        for part, values in known.items():
            assert set(k["make"][part]) <= set(values), (k["id"], part)
        assert k["make"]["mood"] in arcs.MOODS and k["make"]["arc"] in arcs.ARCS
        assert k["name"]["en"] and k["name"]["ja"] and k["about"]["en"] and k["about"]["ja"]


def test_they_stand_in_four_groups_of_six():
    v = kinds.view()
    assert [g["id"] for g in v["groups"]] == ["sell", "teach", "fun", "feel"] and len(v["kinds"]) == 24
    for g in v["groups"]:
        assert g["name"]["en"] and g["name"]["ja"] and sum(k["group"] == g["id"] for k in v["kinds"]) == 6


def test_two_kinds_give_two_different_videos():
    vlog, advert, music = drawn("vlog"), drawn("advert"), drawn("music")
    assert {p["sound"] for p in vlog} == {"ambient", "under"} and {p["sound"] for p in advert} == {"music"}
    assert {p["cut"] for p in advert} == {"short"} and {p["cut"] for p in music} == {"take", "walk"}
    assert {p["text"] for p in music} == {"single"} and "topline" in {p["text"] for p in vlog}
    assert "long" in {p["cut"] for p in drawn("explainer")} and "long" not in {p["cut"] for p in drawn(None)}
    assert kinds.shape("vlog", None)["mood"] == "calm" and kinds.shape("advert", None)["mood"] == "lively"
    for k in kinds.KINDS:
        for p in drawn(k, n=60):
            assert p == {**p, **premise.fits(p)}, "the parts always agree"


def test_what_a_request_names_stands():
    assert {p["sound"] for p in drawn("advert", {**AUTO, "sound": "ambient"})} == {"ambient"}
    assert {p["cut"] for p in drawn("explainer", {**AUTO, "text": "stack"})} == {"short"}, "the long one holds no stack"
    assert kinds.shape("vlog", {"mood": "lively"})["mood"] == "lively"


def test_the_kinds_take_turns():
    made = []
    for n in range(6):
        k = kinds.turn(["vlog", "travel", "advert"], made)
        made.append({"slug": f"r-{n}", "made_at": f"2026-12-29T10:0{n}:00", "shots": [1], "made": {"kind": {"id": k}}})
    assert [p["made"]["kind"]["id"] for p in made] == ["vlog", "travel", "advert"] * 2
    assert kinds.turn([], made) is None


def test_the_setting_is_kept_and_an_unknown_kind_is_refused(monkeypatch, tmp_path):
    monkeypatch.setattr(live, "SETTINGS_FILE", tmp_path / "live.json")
    assert kinds.of_project() == []
    live.save_settings({"drafts": {"kinds": ["vlog", "dj", "vlog"]}})
    assert kinds.of_project() == ["vlog", "dj"] and live.settings()["drafts"]["perDay"] == 2
    for bad in (["opera"], ["vlog", "dj", "travel", "music"], "vlog"):
        with pytest.raises(ValueError):
            live.save_settings({"drafts": {"kinds": bad}})
    assert kinds.view()["chosen"] == ["vlog", "dj"]
