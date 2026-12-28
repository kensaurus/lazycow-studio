"""Explainer skins and the seven newer scene kinds (BL-184, docs/research/2026-11-29-reel-genres-and-variety.md §4c):
the skin table agrees with the composition, a script's skin is checked, a script without one gets the skin seen least
around now (novelty exposure kind "skin") and keeps it, each new kind's fields and room are checked in plain words,
and every number the new kinds put on screen is still held to the cited facts. Neutral words only (Cafe Kumo): this
file is exported."""
import json
import re
from datetime import datetime, timezone

import pytest

from studio import explainer as ex
from studio import novelty
from studio.config import ROOT

FACTS = {
    "kumo-seats": {"id": "kumo-seats", "topic": "property", "ja": "席は30、テラスは5組まで", "en": "30 seats, 5 groups on the terrace", "numbers": ["30", "5組"],
                   "source": {"title": "Cafe Kumo", "publisher": "Cafe Kumo", "url": "https://example.org/", "read": "2026-11-01"}},
    "kumo-height": {"id": "kumo-height", "topic": "area", "ja": "標高820m", "en": "820 m up", "numbers": ["820m", "40m"],
                    "source": {"title": "Map", "publisher": "Map office", "url": "https://example.org/map", "read": "2026-11-01"}},
}


@pytest.fixture
def lib(tmp_path):
    a = tmp_path / "a.jpg"
    a.write_bytes(b"x")
    return {101: {"id": 101, "path": str(a), "kind": "photo", "duration": None, "person": 0.0, "faces": 0, "captured_at": "2026-11-03T07:40:00", "tod": "day"}}


NEW = [
    {"kind": "capacity", "sec": 5, "value": 5, "of": 5, "icon": "mug", "unit": "組", "ja": "テラスは*5組*まで", "en": "Five groups on the terrace", "facts": ["kumo-seats"]},
    {"kind": "elevation", "sec": 5, "value": 820, "base": 40, "unit": "m", "ja": "*820m*の高さ", "en": "820 m up", "facts": ["kumo-height"],
     "from": {"ja": "駅前", "en": "The station"}, "to": {"ja": "カフェ", "en": "The cafe"}},
    {"kind": "plan", "sec": 5, "ja": "*どこに*何が", "en": "What is where", "pins": [{"ja": "入口", "en": "Door"}, {"ja": "テラス", "en": "Terrace", "x": 70, "y": 30}]},
    {"kind": "myth", "sec": 5, "ja": "よくある*誤解*", "en": "A myth", "myth": {"ja": "予約がいる", "en": "You must book"}, "fact": {"ja": "*予約なし*で入れる", "en": "Walk in"}},
    {"kind": "type", "sec": 4, "ja": "ゆっくり\n*どうぞ*", "en": "Take your time"},
    {"kind": "report", "sec": 4, "src": "lib:101", "ja": "朝の*テラス*", "en": "The terrace in the morning"},
    {"kind": "inout", "sec": 5, "ja": "*外*と*中*", "en": "Out and in", "left": {"icon": "sun", "ja": "テラス", "en": "Terrace", "items": ["風が気持ちいい"]},
     "right": {"icon": "mug", "ja": "店内", "en": "Inside", "items": ["静かな席"]}},
]


def script(**over):
    s = {
        "slug": "cafe-kumo-skins", "title": "Cafe Kumo の話 #Shorts", "music": "off", "facts": [],
        "scenes": [
            {"kind": "cover", "sec": 4, "src": "lib:101", "ja": "Cafe Kumo の*話*", "en": "About Cafe Kumo"},
            *json.loads(json.dumps(NEW, ensure_ascii=False)),  # a fresh copy: a test may change its scenes
            {"kind": "end", "sec": 4, "src": "lib:101", "ja": "また*あした*", "en": "See you", "lines": ["Cafe Kumo で検索"]},
        ],
        "yt": "Cafe Kumo の話。", "ig": "Cafe Kumo の話。", "tags": ["カフェ"],
    }
    s.update(over)
    return s


def check(s, lib):
    return ex.check(s, lib=lib, facts=FACTS, others=[])


# ---------- the skin table ----------
def test_the_skins_are_the_researchs_seven_and_the_composition_draws_each_of_their_styles():
    table = json.loads((ROOT / "shared" / "explainer-skins.json").read_text(encoding="utf-8"))
    assert list(table["skins"]) == ["paper", "contour", "blueprint", "chalk", "riso", "signboard", "cutout"] == list(ex.SKINS)
    assert table["default"] == "paper"
    tsx = (ROOT / "src" / "Explainer.tsx").read_text(encoding="utf-8")
    assert 'import SKIN_TABLE from "../shared/explainer-skins.json"' in tsx, "the composition reads the same table"
    fonts = set(re.findall(r"([a-z]+): ", tsx.split("const FAMILY", 1)[1].split("};", 1)[0]))
    for name, sk in table["skins"].items():
        for key in ("bg", "ink", "soft", "line", "mark", "panel", "fill", "track", "cool", "no", "kick"):
            assert isinstance(sk.get(key), str) and sk[key], (name, key)
        assert sk["accent"] is None or re.match(r"^#[0-9a-f]{6}$", sk["accent"]), name
        for role in ("head", "latin", "num"):
            assert sk["fonts"][role] in fonts, (name, role, sk["fonts"][role])
        for key in ("texture", "motion", "frame", "cover"):
            # every style value is drawn somewhere ("grain", "rise", "ring", "shade" are the paper skin's defaults)
            assert f'"{sk[key]}"' in tsx or sk[key] in ("grain", "rise", "ring", "shade"), (name, key, sk[key])
        assert 0 < sk["weight"] <= 1.5 and 0 <= sk["boil"] <= 1.5, name
    for f in ("ZenKakuGothicNew-Bold.ttf", "ZenMaruGothic-Bold.ttf", "ZenOldMincho-Bold.ttf", "DMSans.ttf", "DotGothic16-Regular.ttf"):
        assert (ROOT / "public" / "fonts" / f).exists() and f in tsx, f


def test_the_second_ink_wraps_where_the_headline_does():
    """The riso skin prints a headline twice. The second copy starts a few pixels to the right: without the headline's own
    width it had that much less room, wrapped one character early and landed on the English line."""
    tsx = (ROOT / "src" / "Explainer.tsx").read_text(encoding="utf-8")
    copies = re.findall(r"left: k\.misregister,[^}]*", tsx)
    assert len(copies) == 2, "the cover's headline and a scene's"
    assert all('width: "100%"' in c for c in copies), copies


def test_a_script_names_a_skin_or_none(lib):
    assert check(script(skin="chalk"), lib)["ok"]
    assert check(script(skin="auto"), lib)["ok"]
    errs = check(script(skin="neon"), lib)["errors"]
    assert any(e.startswith("skin: one of paper, contour") for e in errs), errs


# ---------- drawing a skin by novelty ----------
def _explainer(slug, skin, at="2026-11-28T09:00:00+09:00"):
    return {"slug": slug, "kind": "explainer", "skin": skin, "skinDrawn": True, "made_at": at, "explainer": {"slug": slug}}


NOW = datetime(2026, 11, 29, 9, 0, tzinfo=timezone.utc)


def test_the_skin_drawn_is_the_one_seen_least_around_now():
    seen = [_explainer(f"e{i}", sk) for i, sk in enumerate(["paper", "contour", "blueprint", "chalk", "riso", "signboard"])]
    led = novelty.ledger(projects=seen, bookings=[], now=NOW)
    assert led.exposure("skin", "paper") > 0 and led.exposure("skin", "cutout") == 0
    assert {ex.pick_skin(f"new-{i}", led) for i in range(12)} == {"cutout"}, "the only unseen skin, whatever the seed"
    # Two equally unseen skins: the slug's seed picks between them, the same answer every time.
    led2 = novelty.ledger(projects=seen[:5], bookings=[], now=NOW)
    picks = {ex.pick_skin(f"new-{i}", led2) for i in range(30)}
    assert picks == {"signboard", "cutout"}
    assert ex.pick_skin("new-3", led2) == ex.pick_skin("new-3", led2)


def test_a_booked_explainer_weighs_more_than_one_long_ago():
    old = _explainer("old", "chalk", at="2026-08-01T09:00:00+09:00")
    near = _explainer("near", "riso")
    led = novelty.ledger(projects=[old, near], bookings=[{"slug": "near", "network": "youtube-shorts", "status": "scheduled", "at": "2026-11-30T09:00:00+09:00"}], now=NOW)
    assert led.exposure("skin", "riso") > 0.9 > 0.05 > led.exposure("skin", "chalk") > 0


def test_only_explainers_count_towards_a_skin():
    assert novelty.uses({"slug": "r", "kind": "reel", "skin": "chalk"})["skin"] == []
    assert novelty.uses(_explainer("e", "chalk"))["skin"] == ["chalk"]
    assert novelty.uses({"slug": "e", "kind": "explainer", "explainer": {"skin": "riso"}})["skin"] == ["riso"]


def test_a_scripts_own_skin_wins_and_a_drawn_one_is_kept(monkeypatch):
    led = novelty.ledger(projects=[], bookings=[], now=NOW)
    assert ex.skin_of({"slug": "x", "skin": "blueprint"}, None, led) == ("blueprint", False)
    assert ex.skin_of({"slug": "x"}, {"skin": "chalk", "skinDrawn": True}, led) == ("chalk", True), "a new render looks like the last"
    got, drawn = ex.skin_of({"slug": "x"}, {"skin": "chalk", "skinDrawn": False}, led)  # it was the script's: the script dropped it
    assert drawn and got in ex.SKINS
    assert ex.skin_of({"slug": "x", "skin": "auto"}, None, led)[1] is True


def test_a_draft_keeps_its_skin_on_the_project(lib, tmp_path, monkeypatch):
    from studio import projects

    monkeypatch.setattr(projects, "DIR", tmp_path / "projects")
    monkeypatch.setattr(ex, "SCRIPTS", tmp_path / "scripts")
    monkeypatch.setattr(ex, "pick_skin", lambda slug, led=None: "riso")
    monkeypatch.setattr(ex, "check", lambda s, **k: {"ok": True, "errors": [], "warnings": [], "seconds": 30, "slug": s["slug"]})
    assert ex.draft(script(), lib=lib)["saved"]
    p = projects.load("cafe-kumo-skins")
    assert (p["skin"], p["skinDrawn"]) == ("riso", True)
    monkeypatch.setattr(ex, "pick_skin", lambda slug, led=None: "chalk")
    ex.draft(script(), lib=lib)
    assert projects.load("cafe-kumo-skins")["skin"] == "riso", "drawn once, kept"
    ex.draft(script(skin="contour"), lib=lib)
    assert (projects.load("cafe-kumo-skins")["skin"], projects.load("cafe-kumo-skins")["skinDrawn"]) == ("contour", False)


# ---------- the new scene kinds ----------
def test_a_script_with_every_new_kind_passes(lib):
    res = check(script(facts=["kumo-seats", "kumo-height"]), lib)
    assert res["ok"], res["errors"]
    assert {"capacity", "elevation", "plan", "myth", "type", "report", "inout"} <= set(ex.SCENES)


@pytest.mark.parametrize("i, change, said", [
    (1, lambda s: s.update(of=13), "of must be a whole number, 1 to 12"),
    (1, lambda s: s.update(value=6), "value must be a whole number, 0 to 5"),
    (1, lambda s: s.update(icon="rocket"), "icon is one of tent"),
    (1, lambda s: s.update(unit="グループ様"), "too wide beside the count"),
    (2, lambda s: s.update(value="high"), "value must be a number (the height)"),
    (2, lambda s: s.update(base=900), "base must be under value"),
    (2, lambda s: s.update(to={"ja": "とても長い名前の山の上のカフェです", "en": ""}), "too long for one line"),
    (3, lambda s: s.update(pins=[]), "pins is missing"),
    (3, lambda s: s.update(pins=[{"ja": str(n)} for n in range(7)]), "pins has 7; 1 to 6 fit"),
    (3, lambda s: s["pins"][1].update(x=120), "x and y together, each 0 to 100"),
    (3, lambda s: s["pins"][0].pop("ja"), 'pins[1]: {"ja"'),
    (4, lambda s: s.pop("fact"), "fact is missing"),
    (4, lambda s: s["myth"].update(ja="一\n二\n三"), "3 lines, at most 2 fit"),
    (5, lambda s: s.update(ja="とても長い言葉が一行に"), "too long for one line"),
    (5, lambda s: s.update(ja="一\n二\n三\n四"), "4 lines, at most 3 fit"),
    (6, lambda s: s.update(tod="noon"), "tod is one of morning, day, dusk, night"),
    (6, lambda s: s.pop("src"), "src is missing"),
    (7, lambda s: s["left"].update(icon="rocket"), "a photo (src) or a drawn icon"),
    (7, lambda s: s["left"].update(src="lib:101"), "both sides a photo, or both a drawn icon"),
    (7, lambda s: s["right"].update(items=["a", "b", "c", "d"]), "at most 3 fit under each side"),
    (7, lambda s: s["right"].update(ja="店の中はとても静かです"), "too long for one line"),
])
def test_each_new_kind_says_what_is_wrong(lib, i, change, said):
    s = script(facts=["kumo-seats", "kumo-height"])
    change(s["scenes"][i])
    errs = check(s, lib)["errors"]
    assert any(said in e for e in errs), errs


def test_numbers_on_screen_in_the_new_kinds_are_held_to_the_cited_facts(lib):
    """The fact check reads the new kinds' numbers too: a capacity's count and slots, an elevation's height and start,
    a plan's pins, a myth's lines, an inout side's lines."""
    s = script(facts=["kumo-seats", "kumo-height"])
    s["scenes"][1].update(value=4, of=6)
    s["scenes"][2].update(value=950, base=40)
    s["scenes"][3]["pins"][0]["ja"] = "入口（24時間）"
    s["scenes"][4]["fact"]["ja"] = "*予約なし*で15時まで"
    s["scenes"][7]["right"]["items"] = ["静かな席が12"]
    errs = check(s, lib)["errors"]
    for scene, raw in ((2, "4"), (2, "6"), (3, "950"), (4, "24"), (5, "15時"), (8, "12")):
        assert any(e.startswith(f"scene {scene} ") and f"「{raw}" in e and "is not in a fact" in e for e in errs), (scene, raw, errs)
    assert not any("「40" in e for e in errs), "a start height in a cited fact is grounded"
    # Grounded: the same script with the cited values passes.
    assert check(script(facts=["kumo-seats", "kumo-height"]), lib)["ok"]


def test_the_new_kinds_words_are_read_by_the_word_guards(lib, monkeypatch):
    from studio import brand

    monkeypatch.setattr(brand, "copy_rules", lambda: {"banned": ["forbidden"], "noPrices": True, "registered": None, "bare": None})
    s = script(facts=["kumo-seats", "kumo-height"])
    s["scenes"][4]["myth"]["en"] = "a forbidden myth"
    s["scenes"][7]["left"]["items"] = ["forbidden"]
    s["scenes"][3]["pins"][1]["en"] = "forbidden door"
    errs = check(s, lib)["errors"]
    for where in ("myth.en", "left.items[1]", "pins[2].en"):
        assert any(where in e and "forbidden" in e for e in errs), (where, errs)


def test_a_report_says_when_its_picture_was_shot():
    assert ex.report_stamp({"captured_at": "2026-11-03T07:40:00", "tod": "day"}) == ("2026.11.03", "morning")
    assert ex.report_stamp({"captured_at": "2026-11-03T17:10:00", "tod": "dusk"}) == ("2026.11.03", "dusk")
    assert ex.report_stamp({"captured_at": "2026-11-03T13:00:00", "tod": None}) == ("2026.11.03", "day")
    # A UTC stamp (Google Photos imports) is read in the audience zone: 22:30Z on the 3rd is 07:30 on the 4th in Japan.
    assert ex.report_stamp({"captured_at": "2026-11-03T22:30:00Z", "tod": "day"}) == ("2026.11.04", "morning")
    assert ex.report_stamp({"captured_at": None, "tod": "night"}) == (None, "night")
    assert ex.report_stamp({}) == (None, None)


def test_a_drawing_fills_the_screen_without_the_camcorder_marks(lib):
    s = script(facts=["kumo-seats", "kumo-height"])
    r = next(sc for sc in s["scenes"] if sc["kind"] == "report")
    r["plain"] = True
    assert check(s, lib)["ok"]
    r["plain"] = "yes"
    assert any("plain is true or false" in e for e in check(s, lib)["errors"])
    tsx = (ROOT / "src" / "Explainer.tsx").read_text(encoding="utf-8")
    drawn = tsx.split("const Report: ", 1)[1].split("<Snow ", 1)[0]
    assert "s.plain ? null : <svg" in drawn and "s.tod && !s.plain" in drawn and "s.stamp !== false && !s.plain" in drawn


def test_an_inout_side_photo_is_cut_to_its_half(lib):
    s = script(facts=["kumo-seats", "kumo-height"])
    s["scenes"][7]["left"]["src"] = "lib:101"
    s["scenes"][7]["right"]["src"] = "lib:101"
    res = check(s, lib)
    assert res["ok"], res["errors"]
    assert [(m["field"], m["shape"]) for m in res["media"] if m["scene"] == 7] == [("left.src", "half"), ("right.src", "half")]
    assert ex.SHAPES["half"] == (800, 1000)
