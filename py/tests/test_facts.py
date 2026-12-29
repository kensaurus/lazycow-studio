"""The fact registry explainers cite (studio.facts): numbers read the same however they are written, every number on
screen comes from a cited fact, unknown and expired facts are refused, sources reach the screen and the YouTube
description, repeats across recent explainers are counted, and stock filler is said. Neutral words only (Cafe Kumo):
this file is exported."""
import json
from datetime import date, datetime, timedelta

import pytest

from studio import explainer as ex
from studio import facts as fx

REAL_SLOP = fx.slop_rules  # the shared list plus the project's, before the neutral fixture swaps it

SRC = {"title": "Cafe Kumo menu", "publisher": "Cafe Kumo", "url": "https://cafe-kumo.example.com/menu", "read": "2026-11-20"}
FACTS = {
    "cafe-seats": {"id": "cafe-seats", "topic": "property", "ja": "席は30。", "en": "30 seats.", "numbers": ["30"], "source": SRC},
    "cafe-hours": {"id": "cafe-hours", "topic": "property", "ja": "ランチは12時から15時。", "en": "Lunch 12:00 to 15:00.",
                   "numbers": ["12時", "15時"], "source": {**SRC, "url": "https://cafe-kumo.example.com/hours"}},
    "cafe-cold": {"id": "cafe-cold", "topic": "winter", "ja": "最低気温は−14.9℃（2026年2月8日）。", "en": "Low of −14.9 °C.",
                  "numbers": ["−14.9", "2026年2月8日"], "source": {"title": "Town weather", "publisher": "Town Weather Office", "short": "Town weather",
                                                               "url": "https://weather.example.org/town", "read": "2026-11-21"}},
    "cafe-closed": {"id": "cafe-closed", "topic": "property", "ja": "12/8〜12/21はお休み。", "en": "Closed 8–21 Dec.",
                    "numbers": ["12/8", "12/21"], "source": SRC, "expires": "2026-12-21"},
}


def script(**over):
    s = {
        "slug": "cafe-kumo-facts", "title": "Cafe Kumo のランチ #Shorts", "music": "off", "facts": ["cafe-hours"],
        "scenes": [
            {"kind": "cover", "sec": 4, "src": "lib:101", "kicker": "解説 · Explained", "ja": "ランチは\n*12時から*", "en": "Lunch from 12:00", "big": "12:00"},
            {"kind": "number", "sec": 5, "value": 30, "unit": "席", "ja": "席は*30*", "en": "30 seats", "facts": ["cafe-seats"]},
            {"kind": "icons", "sec": 5, "kicker": "2 / 3", "ja": "ここに*ある3つ*", "en": "Three things here",
             "items": [{"icon": "mug", "ja": "コーヒー", "en": "coffee"}, {"icon": "wifi", "ja": "Wi-Fi", "en": "wifi"}, {"icon": "sun", "ja": "テラス", "en": "terrace"}]},
            {"kind": "end", "sec": 4, "src": "lib:101", "ja": "15時まで*開いています*", "en": "Open until 3 pm", "lines": ["cafe-kumo.example.com"]},
        ],
        "yt": "Cafe Kumo のランチの話。", "ig": "Cafe Kumo のランチ。", "tags": ["カフェ"],
    }
    s.update(over)
    return s


@pytest.fixture
def lib(tmp_path):
    f = tmp_path / "a.jpg"
    f.write_bytes(b"x")
    return {101: {"id": 101, "path": str(f), "kind": "photo", "duration": None, "person": 0.0, "faces": 0}}


@pytest.fixture(autouse=True)
def neutral_brand(monkeypatch):
    monkeypatch.setattr(fx, "_brand_words", lambda: ("Cafe Kumo",))
    monkeypatch.setattr(fx, "_link_host", lambda: "cafe-kumo.example.com")
    monkeypatch.setattr(fx, "today", lambda: date(2026, 11, 27))
    monkeypatch.setattr(fx, "slop_rules", lambda: fx._rules_from([{"ja": ["魅力たっぷり", "絶景"], "en": ["nestled", "hidden gem", "elevate"],
                                                                     "patterns": [{"re": "まるで.{0,15}?(?:の)?よう", "say": "まるで…のよう"},
                                                                                  {"re": "(?:し|て)みませんか", "say": "〜してみませんか"},
                                                                                  {"re": "\\bwhether you(?:'re| are)\\b.{1,40}?\\bor\\b", "say": "whether you're … or …"}]}]))


def run(s, lib, others=(), facts=FACTS):
    return ex.check(s, lib=lib, facts=facts, others=list(others))


# ---------- numbers read the same however they are written ----------
@pytest.mark.parametrize("a, b", [
    ("２１：００", "21:00"), ("21時", "21:00"), ("9pm", "21:00"), ("21時30分", "21:30"), ("9時半", "9:30"), ("09:00", "9:00"),
    ("12月8日", "12/8"), ("8 Dec", "12/8"), ("Dec 8", "12/8"), ("−14.9℃", "-14.9"), ("–14.9 °C", "-14.9"), ("－14.9", "-14.9"),
    ("1,444m", "1444"), ("１４４４", "1444"), ("14.90", "14.9"), ("2026年2月8日", "2026 2/8"), ("8 Feb 2026", "2/8 2026"),
])
def test_numbers_read_the_same_however_they_are_written(a, b):
    assert sorted(fx.numbers_in(a)) == sorted(fx.numbers_in(b)), (a, fx.numbers_in(a), b, fx.numbers_in(b))


def test_what_is_not_a_number_claim():
    assert fx.numbers_in("2 / 4") == []  # a kicker counter
    assert fx.numbers_in("cafe-kumo.example.com/2026 @cafe123 #lunch2") == []  # a link, a handle, a hashtag
    assert fx.numbers_in("1日30食まで") == ["30"]  # "1" before a counter reads "per"
    assert fx.numbers_in("12月1日") == ["12/1"]  # but not inside a date
    assert fx.numbers_in("Closed 8–21 Dec") == ["12/8", "12/21"]  # a range of days, not minus 21
    assert fx.numbers_in("24時間") == ["24"] and fx.numbers_in("2 decks") == ["2"]
    assert fx.numbers_in("Winter camping 101") == [] and fx.numbers_in("101号室") == ["101"]


# ---------- the registry ----------
def test_the_registry_file_is_read_and_its_problems_said(tmp_path):
    path = tmp_path / "facts.json"
    assert fx.registry(path) == {} and fx.read_registry(path) == {"facts": []}  # no file: an empty registry
    path.write_text(json.dumps({"facts": list(FACTS.values())}, ensure_ascii=False), encoding="utf-8")
    assert set(fx.registry(path)) == set(FACTS)
    assert fx.registry_problems({"facts": list(FACTS.values())}) == []
    bad = [{"id": "Cafe Seats", "topic": "food", "ja": "", "en": "x", "numbers": ["thirty"], "source": {"title": "t", "publisher": "p", "url": "http://x", "read": "20 Nov"}},
           {**FACTS["cafe-seats"]}, {**FACTS["cafe-seats"], "expires": "soon"}]
    probs = " | ".join(fx.registry_problems({"facts": bad}))
    for said in ("id is lowercase words joined by dashes", "topic is one of property, area, winter, camping", "ja (the fact in one sentence) is missing",
                 "「thirty」, which holds no number", "source.url is the https:// page", "source.read is the day", "the id is used twice",
                 "expires is a day"):
        assert said in probs, (said, probs)


# ---------- scripts cite facts ----------
def test_a_script_whose_numbers_all_come_from_its_facts_passes(lib):
    res = run(script(), lib)
    assert res["ok"], res["errors"]
    assert res["facts"] == ["cafe-hours", "cafe-seats"]
    assert not any("none cited" in w for w in res["warnings"])


def test_an_unknown_or_expired_fact_is_refused(lib, monkeypatch):
    errs = run(script(facts=["cafe-hours", "cafe-menu"]), lib)["errors"]
    assert any("facts: cafe-menu is not in the fact registry" in e and "did you mean" in e for e in errs), errs
    s = script()
    s["scenes"][2]["facts"] = ["cafe-closed"]
    assert run(s, lib)["ok"]
    assert run(s, lib)["ok"]  # 21 Dec, its last day, still holds
    monkeypatch.setattr(fx, "today", lambda: date(2026, 12, 22))
    errs = run(s, lib)["errors"]
    assert any("scene 3 (icons) facts: cafe-closed expired on 2026-12-21" in e for e in errs), errs


def test_a_number_no_cited_fact_holds_is_named_with_its_scene(lib):
    s = script()
    s["scenes"][1]["en"] = "30 seats, 40 at the counter"
    errs = run(s, lib)["errors"]
    assert any(e.startswith("scene 2 (number) en: 「40」 (40) is not in a fact this scene or the script cites") for e in errs), errs
    # A scene's own facts ground that scene only; the script's ground every scene.
    s = script()
    s["scenes"][0]["en"] = "Lunch from 12:00 for 30"
    errs = run(s, lib)["errors"]
    assert any("scene 1 (cover) en: 「30」" in e and "the registry has it in cafe-seats" in e for e in errs), errs
    s["facts"] = ["cafe-hours", "cafe-seats"]
    assert run(s, lib)["ok"]


def test_numbers_inside_lists_values_and_sources_are_read_too(lib):
    s = script()
    s["scenes"][1]["value"] = 31
    s["scenes"][1]["source"] = "店のメモ 2025年"
    s["scenes"][2]["items"][0]["en"] = "coffee from 7 am"
    errs = run(s, lib)["errors"]
    for said in ("scene 2 (number) value: 「31」", "scene 2 (number) source: 「2025年」", "scene 3 (icons) items[1].en: 「7 am」 (7:00)"):
        assert any(e.startswith(said) for e in errs), (said, errs)


def test_counters_and_a_count_of_the_list_need_no_fact(lib):
    s = script()
    s["scenes"][2]["ja"] = "ここに*ある4つ*"  # 3 items: "4" is a claim
    errs = run(s, lib)["errors"]
    assert any("scene 3 (icons) ja: 「4」" in e for e in errs) and not any("kicker" in e for e in errs), errs


def test_a_script_with_no_facts_is_legacy_a_warning_never_an_error(lib):
    s = script()
    s.pop("facts")
    s["scenes"][1].pop("facts")
    res = run(s, lib)
    assert res["ok"], res["errors"]
    assert any(w.startswith("facts: none cited, so 5 number(s) on screen are not checked") and "12:00 in scene 1" in w for w in res["warnings"]), res["warnings"]
    # A project with no registry (a public clone) is not asked to cite what it has not got.
    assert not any("none cited" in w for w in run(s, lib, facts={})["warnings"])


# ---------- sources reach the screen and the description ----------
def test_a_scene_without_a_source_gets_its_first_cited_facts(lib):
    s = script()
    s["scenes"][1]["facts"] = ["cafe-cold", "cafe-seats"]
    s["scenes"][1]["en"] = "30 seats"
    res = run(s, lib)
    assert res["sources"] == {2: "Town weather · 2026/11/21"}, res["sources"]  # short publisher and the day it was read
    filled = fx.with_sources(s, FACTS)
    assert filled["scenes"][1]["source"] == "Town weather · 2026/11/21" and "source" not in s["scenes"][1]  # the script itself is untouched
    assert "source" not in filled["scenes"][2]  # icons show no source line
    s["scenes"][1]["source"] = "written by hand"
    assert fx.with_sources(s, FACTS)["scenes"][1]["source"] == "written by hand"
    long = {**FACTS["cafe-seats"], "source": {**SRC, "short": "", "publisher": "The Very Long Name Of A Publisher " * 4}}
    assert ex.text_em(fx.source_line(long)) <= 54


def test_the_youtube_description_lists_each_source_once(monkeypatch):
    from studio import brand

    monkeypatch.setattr(brand, "brand", lambda: {"link": "https://cafe-kumo.example.com/", "name": "Cafe Kumo", "nameEn": "", "handle": "", "tags": []})
    monkeypatch.setattr(fx, "registry", lambda path=None: FACTS)
    sc = script(facts=["cafe-hours", "cafe-seats", "cafe-closed"])
    yt = ex.post_text({"slug": sc["slug"], "explainer": sc, "tags": []}, "youtube-shorts")
    block = yt.split("出典 / Sources\n", 1)[1]
    assert block.splitlines() == ["・Cafe Kumo https://cafe-kumo.example.com/hours", "・Cafe Kumo https://cafe-kumo.example.com/menu"], block
    assert "出典" not in ex.post_text({"slug": "x", "explainer": script(facts=[], scenes=[]), "tags": []}, "youtube-shorts")
    assert "出典" not in ex.post_text({"slug": sc["slug"], "explainer": sc, "tags": []}, "instagram")


# ---------- repeats across explainers ----------
def other(slug, *, facts=(), line="ここだけの*話*", first="ほかの*はじまり*"):
    return {"slug": slug, "facts": list(facts), "scenes": [{"kind": "cover", "ja": first}, {"kind": "quote", "ja": line},
                                                           {"kind": "end", "ja": "また", "lines": ["cafe-kumo.example.com", "Cafe Kumo で検索"]}]}


def test_the_signature_under_the_end_card_may_be_the_same_in_every_film(lib):
    s, others = script(), [other(f"cafe-{n}", line=f"話 {n}") for n in range(4)]
    for x in [s, *others]:
        x["scenes"][-1] = {"kind": "end", "sec": 4, "ja": "見に来て" if x is s else "また", "lines": ["Quiet Notes", "App Store and Google Play"]}
    assert not [r for r in run(s, lib, others)["repeats"]["lines"] if "app store" in r["text"]]


def test_a_line_on_screen_in_three_other_explainers_is_refused(lib):
    s = script()
    s["scenes"][2]["en"] = "Coffee, wifi and a terrace"
    others = [other(f"cafe-{n}", line="Coffee, wifi and a *terrace*") for n in range(3)]
    res = run(s, lib, others)
    assert any(e.startswith("scene 3 (icons) en: 「coffee, wifi and a terrace」 is on screen in 3 other explainers in the last 30 days (cafe-0, cafe-1, cafe-2)")
               for e in res["errors"]), res["errors"]
    assert res["repeats"]["lines"][0]["count"] == 3
    assert run(s, lib, others[:2])["ok"]  # in two others: allowed
    legacy = script(facts=None, scenes=json.loads(json.dumps(s["scenes"])))
    legacy["scenes"][1].pop("facts")
    res = run(legacy, lib, others)
    assert res["ok"] and any("on screen in 3 other explainers" in w for w in res["warnings"])  # a legacy script: a warning


def test_the_link_line_and_short_lines_are_not_repeats(lib):
    s = script()
    s["scenes"][3]["lines"] = ["cafe-kumo.example.com", "Cafe Kumo で検索"]
    s["scenes"][2]["ja"] = "ここに*ある3つ*"
    others = [{**other(f"cafe-{n}"), "scenes": [{"kind": "cover", "ja": "x"}, {"kind": "icons", "ja": "ここに*ある3つ*"},
                                                {"kind": "end", "ja": "y", "lines": ["cafe-kumo.example.com", "Cafe Kumo で検索"]}]} for n in range(4)]
    res = run(s, lib, others)
    assert res["ok"] and res["repeats"]["lines"] == [], res["repeats"]


def test_a_fact_in_three_other_explainers_is_said_with_the_count(lib):
    others = [other(f"cafe-{n}", facts=["cafe-seats"]) for n in range(4)]
    res = run(script(), lib, others)
    assert res["ok"]
    assert any(w.startswith("fact cafe-seats: used in 4 other explainers in the last 30 days") for w in res["warnings"]), res["warnings"]
    assert res["repeats"]["facts"] == [{"id": "cafe-seats", "count": 4, "in": ["cafe-0", "cafe-1", "cafe-2", "cafe-3"]}]
    assert not any("cafe-seats: used" in w for w in run(script(), lib, others[:2])["warnings"])


def test_the_same_opener_as_another_explainer_is_said(lib):
    res = run(script(), lib, [other("cafe-open", first="ランチは\n*12時から*"), other("cafe-self", first="x") | {"slug": "cafe-kumo-facts"}])
    assert res["repeats"]["opener"] == ["cafe-open"]
    assert any(w.startswith("scene 1 (opener): the same first words as 1 other explainer(s) (cafe-open)") for w in res["warnings"]), res["warnings"]


def test_the_other_explainers_are_the_recent_ones_not_sent_back(tmp_path, monkeypatch):
    from studio import projects
    from studio.db import connect

    monkeypatch.setattr(projects, "DIR", tmp_path / "projects")
    folder = tmp_path / "scripts"
    folder.mkdir()
    now = datetime.now()
    old = (now - timedelta(days=40)).isoformat(timespec="seconds")
    for slug, made in (("cafe-new", now), ("cafe-old", now - timedelta(days=40)), ("cafe-back", now), ("cafe-posted", now - timedelta(days=40)),
                       ("cafe-self", now), ("cafe-unmade", None)):
        (folder / f"{slug}.json").write_text(json.dumps({"slug": slug, "scenes": []}), encoding="utf-8")
        if made:
            projects.save({"slug": slug, "kind": "explainer", "shots": [], "beats": [], "made": {"at": made.isoformat(timespec="seconds")}})
    with connect() as con:
        con.execute("DELETE FROM drafts WHERE slug LIKE 'story-cafe-%'")
        for slug, status, at in (("cafe-old", "rendered", old), ("cafe-back", "rejected", now.isoformat()), ("cafe-posted", "approved", old)):
            con.execute("INSERT INTO drafts (slug, recipe, status, created_at) VALUES (?, 'explainer', ?, ?)", (f"story-{slug}", status, at))
        con.execute("CREATE TABLE IF NOT EXISTS posts (id INTEGER PRIMARY KEY, slug TEXT NOT NULL, network TEXT NOT NULL, status TEXT NOT NULL, at TEXT, remote_id TEXT, url TEXT, note TEXT, created TEXT)")
        con.execute("DELETE FROM posts WHERE slug LIKE 'cafe-%'")
        con.execute("INSERT INTO posts (slug, network, status, at, created) VALUES ('cafe-posted', 'youtube', 'posted', ?, ?)", (now.isoformat(), now.isoformat()))
    got = sorted(s["slug"] for s in fx.recent(exclude="cafe-self", scripts_dir=folder))
    assert got == ["cafe-new", "cafe-posted"], got  # 40 days old, sent back, not made, and itself: left out


# ---------- stock filler ----------
def test_stock_filler_exclamations_and_emoji_are_warnings(lib):
    s = script()
    s["scenes"][0]["en"] = "Nestled in the hills!"
    s["scenes"][2]["ja"] = "まるで*絵本のよう*"
    s["scenes"][3]["ja"] = "来て*みませんか*"
    s["scenes"][2]["items"][0]["ja"] = "コーヒー☕"
    s["yt"] = "Whether you're a writer or a hiker, a hidden gem! 魅力たっぷり。"
    res = run(s, lib)
    assert res["ok"], res["errors"]
    w = " | ".join(res["warnings"])
    for said in ("scene 1 (cover) en: 「nestled」 is stock filler", "scene 1 (cover) en: an exclamation mark on screen",
                 "scene 3 (icons) ja: 「まるで絵本のよう」 (まるで…のよう)", "scene 4 (end) ja: 「てみませんか」 (〜してみませんか)",
                 "scene 3 (icons) items[1].ja: an emoji (☕)", "yt: 「hidden gem」", "yt: 「Whether you're a writer or」 (whether you're … or …)",
                 "yt: 「魅力たっぷり」"):
        assert said in w, (said, w)
    assert "yt: an exclamation mark" not in w  # ! and emoji count on screen only
    s = script()
    s["scenes"][0]["en"] = "Lunch at our elevation"  # whole words: elevation is not "elevate"
    assert not any("stock filler" in x for x in run(s, lib)["warnings"])


def test_the_filler_list_is_shared_spec_plus_the_project_overlay():
    from studio.config import SPEC

    rules = REAL_SLOP()
    shared = SPEC["slop"]
    assert all(any(r.get("phrase") == p for r in rules) for p in shared["ja"] + shared["en"])
    assert any(r.get("say") == "まるで…のよう" for r in rules)


def test_the_facts_command_says_what_is_wrong(tmp_path, monkeypatch, capsys):
    path = tmp_path / "facts.json"
    path.write_text(json.dumps({"facts": [FACTS["cafe-seats"], {"id": "Bad Id"}]}), encoding="utf-8")
    monkeypatch.setattr(fx, "registry_path", lambda: path)
    assert ex.main(["facts"]) == 1
    out = capsys.readouterr().out
    assert "cafe-seats  [property]" in out and "2 facts in" in out and "error: fact Bad Id: id is lowercase" in out
