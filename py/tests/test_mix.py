"""The seeded mix of type, places and motion (studio.mix): the same film always looks the same, films differ from the ones
around them, and no draw breaks a rule of the page."""
import json
import random
import re
from datetime import datetime, timedelta, timezone
from types import SimpleNamespace

import pytest

from studio import mix

SCENES = [{"kind": "cover", "sec": 3, "ja": "雪の\n朝", "src": "lib:1"}, {"kind": "icons", "sec": 4, "ja": "持ち物", "items": [{"icon": "fire", "ja": "火"}]},
          {"kind": "quote", "sec": 4, "ja": "静か"}, {"kind": "end", "sec": 3, "ja": "また来る"}]


def script(slug="a-film", **more):
    return {"slug": slug, "title": "t", "scenes": [dict(s) for s in SCENES], **more}


@pytest.fixture(autouse=True)
def no_library(monkeypatch):
    monkeypatch.setattr(mix, "thumbs_of", lambda scenes: [None] * len(scenes))


NOBODY = SimpleNamespace(uses={}, weight={})


def looks(m):
    return {k: m[k] for k in [*mix.table()["axes"], "place", "frame", "craft"] if k in m}


def test_the_same_film_always_gets_the_same_mix():
    a, b = mix.of(script(), "paper", led=NOBODY), mix.of(script(), "paper", led=NOBODY)
    assert a == b
    assert a["scenes"] and len(a["scenes"]) == len(SCENES)


def test_another_turn_is_another_draw():
    got = {json.dumps(looks(mix.of(script(mix={"turn": t}), "paper", led=NOBODY)), sort_keys=True) for t in range(8)}
    assert len(got) >= 7


def test_a_person_who_asks_for_another_one_sees_another():
    for name in ("a", "b", "c", "d"):
        got = [looks(mix.of(script(name, mix={"turn": t}), "contour", led=NOBODY)) for t in range(6)]
        assert max(mix.likeness(a, b) for a, b in zip(got, got[1:])) < 0.7
        assert len({g["face"] for g in got}) >= 3


def test_a_part_fixed_by_hand_leaves_the_rest_as_it_was():
    for i in range(20):
        first = mix.of(script(f"f{i}"), "contour", led=NOBODY)
        face = next(v for v in mix.allowed(script(), "contour")["face"] if v != first["face"])
        after = mix.of(script(f"f{i}", mix={"turn": 0, "face": face}), "contour", {"mix": first}, NOBODY)
        moved = [k for k in looks(first) if k != "face" and after[k] != first[k]]
        assert after["face"] == face and len(moved) <= 1, (first, after)
        if moved:  # only what the choice clashed with
            assert not mix.fine({**looks(first), "face": face})
        back = mix.of(script(f"f{i}", mix={"turn": 0}), "contour", {"mix": after}, NOBODY)
        assert looks(back) == looks(first), "let go again, it is what it was"


def test_a_mix_that_was_kept_is_read_again_when_the_script_has_changed():
    kept = {**{k: next(iter(v)) for k, v in mix.table()["axes"].items()}, **mix.of(script(), "signboard", led=NOBODY)}
    kept["drawn"] = {**looks(kept), "face": "dela", "cover": "low", "side": "center"}
    kept.update(kept["drawn"])
    now = lambda **more: mix.of(script(**more), "signboard", {"mix": kept}, NOBODY)
    assert now()["cover"] == "low" and now()["face"] == "dela"
    assert now(scenes=[{**SCENES[0], "ja": "霧の朝"}, *SCENES[1:]])["face"] != "dela"
    assert now(scenes=[{**SCENES[0], "big": "1,200m"}, *SCENES[1:]])["cover"] == "top"
    assert now(voice="auto")["cover"] != "low"
    assert now(scenes=[*SCENES[:2], {"kind": "checklist", "sec": 4, "ja": "持ち物", "items": []}])["side"] == "left"
    two = now(scenes=[*SCENES[:2], {**SCENES[0], "big": "1,200m"}, SCENES[3]])
    assert two["cover"] == "low" and two["scenes"][2]["cover"] == "top", "a second cover with a number of its own"
    assert now(mix={"turn": 0, "cover": "low"}, scenes=[{**SCENES[0], "big": "1,200m"}, *SCENES[1:]])["cover"] == "top"


def test_another_one_is_away_from_the_one_on_the_screen():
    crowd = SimpleNamespace(uses={f"o{i}": {"mix": mix.said(mix.of(script(f"o{i}"), "contour", led=NOBODY))} for i in range(9)}, weight={f"o{i}": 1.0 for i in range(9)})
    for i in range(20):
        shown = mix.of(script(f"f{i}"), "contour", led=NOBODY)
        assert mix.likeness(looks(shown), looks(mix.of(script(f"f{i}", mix={"turn": 1}), "contour", {"mix": shown}, crowd))) < 0.7


@pytest.mark.parametrize("name", list(mix.table()["tricks"]))
@pytest.mark.parametrize("ja", ["雪", "霧"])
@pytest.mark.parametrize("saves", [False, True])
def test_another_one_for_a_picture_film_is_never_the_one_on_the_screen(name, ja, saves):
    s = {"slug": "p", "trick": name, "scenes": [{"kind": "cover", "ja": ja}, {"kind": "part", "ja": ja}]}
    for n in range(4):
        s["slug"], shown = f"p{n}", mix.of({**s, "slug": f"p{n}"}, None, led=NOBODY)
        kept = {"mix": shown}
        for turn in range(1, 13):
            now = mix.of({**s, "mix": {"turn": turn}}, None, kept, NOBODY)
            assert looks(now) != looks(shown), (n, turn)
            shown = now
            if saves:
                kept = {"mix": now}


def test_another_first_picture_is_another_place_for_the_title(monkeypatch):
    seen = {"/busy-low.jpg": {"top": 1.0, "middle": 0.9, "low": 0.05}, "/busy-top.jpg": {"top": 0.05, "middle": 0.9, "low": 1.0}}
    monkeypatch.setattr(mix, "thumbs_of", lambda scenes: [s.get("src") for s in scenes])
    monkeypatch.setattr(mix, "calm", lambda f: seen.get(f, {}))
    for i in range(20):
        film = lambda src: script(f"f{i}", scenes=[{**SCENES[0], "src": src}, *SCENES[1:]])
        first = mix.of(film("/busy-top.jpg"), "contour", led=NOBODY)
        after = mix.of(film("/busy-low.jpg"), "contour", {"mix": first}, NOBODY)
        assert first["cover"] != "top" and after["cover"] != "low"
        assert [k for k in looks(first) if k != "cover" and first[k] != after[k]] == [], "only the place moves"
        assert looks(mix.of(film("/busy-low.jpg"), "contour", {"mix": after}, NOBODY)) == looks(after)
        fixed = mix.of({**film("/busy-low.jpg"), "mix": {"turn": 0, "cover": "low"}}, "contour", {"mix": first}, NOBODY)
        assert fixed["cover"] == "low", "a place a person chose stands"
    board = lambda src: {"slug": "b", "trick": "board", "scenes": [{"kind": "part", "ja": "雪", "src": src}]}
    first = mix.of(board("/busy-top.jpg"), None, led=NOBODY)
    assert first["place"] != "high" and mix.of(board("/busy-low.jpg"), None, {"mix": {**first, "drawn": {**first["drawn"], "place": "low"}}}, NOBODY)["place"] != "low"


def test_every_letter_is_as_wide_as_the_table_says():
    from PIL import ImageFont

    from studio.config import ROOT

    text = (ROOT / "shared" / "letters.mjs").read_text(encoding="utf-8")
    files = {"klee": "KleeOne-SemiBold", "zenkaku": "ZenKakuGothicNew-Bold", "zenmaru": "ZenMaruGothic-Bold", "zenold": "ZenOldMincho-Bold",
             "shippori": "ShipporiMincho-Bold", "kaisei": "KaiseiDecol-Bold", "yuji": "YujiSyuku-Regular", "dela": "DelaGothicOne-Regular"}
    assert set(files) == set(mix.table()["axes"]["face"]["values"])
    bold, medium = (ImageFont.truetype(str(ROOT / "public" / "fonts" / f"ShipporiMincho-{w}.ttf"), 1000) for w in ("Bold", "Medium"))
    assert all(medium.getlength(chr(c)) <= bold.getlength(chr(c)) + 20 for c in range(32, 127)), "the small mincho is sized by its bold (src/trick/kit.tsx)"
    for face, name in files.items():
        widths = json.loads(re.search(rf'"{face}": (\[[^\]]+\])', text)[1])
        font = ImageFont.truetype(str(ROOT / "public" / "fonts" / f"{name}.ttf"), 1000)
        real = [font.getlength(chr(c)) / 1000 for c in range(32, 127)]
        # 31 Dec 2026: Chrome and Linux's Pillow (both HarfBuzz) give the backtick no width in two of these faces, the font file
        # and Pillow's plain layout give it 0.38. The table keeps the wider one: a line can only turn out shorter than reckoned.
        off = [(chr(c), w, r) for c, w, r in zip(range(32, 127), widths, real) if not 0 <= w - r < 0.0101 and (chr(c), r) != ("`", 0)]
        assert len(widths) == 95 and not off, (face, off)
        for line in ("Two warm meals from the menu", "Swimming in the warm stream", "WHY MAMMOTHS WALKED"):
            assert font.getlength(line) / 1000 <= sum(widths[ord(c) - 32] for c in line) * 1.02, (face, line)


@pytest.mark.parametrize("broken", [{}, {"scenes": "x"}, {"scenes": 5}, {"scenes": True}, {"scenes": [None, 3]}, {"scenes": [{"kind": "tally", "count": "5"}]}, {"scenes": [{"kind": "icons", "items": 5}]}])
def test_a_broken_script_has_no_mix_and_breaks_nothing(broken):
    mix.of({"slug": "b", **broken}, "paper", led=NOBODY)


def test_twelve_films_in_a_row_do_not_look_alike():
    led = SimpleNamespace(uses={}, weight={})
    alike = []
    for i in range(12):
        m = mix.of(script(f"film-{i}"), "cutout", led=led)
        now = looks(m)
        alike += [mix.likeness(now, dict(x.split("=", 1) for x in u["mix"])) for u in led.uses.values()]
        led.uses[f"film-{i}"] = {"mix": mix.said(now)}
        led.weight[f"film-{i}"] = 1.0
    free = []
    drawn = [looks(mix.of(script(f"film-{i}"), "cutout", led=NOBODY)) for i in range(12)]
    for i, a in enumerate(drawn):
        free += [mix.likeness(a, b) for b in drawn[:i]]
    assert max(alike) < 0.75
    assert sum(alike) / len(alike) < sum(free) / len(free)  # further apart than chance alone would leave them


def test_no_draw_breaks_a_rule_of_the_page():
    lists = script(scenes=[*SCENES[:1], {"kind": "checklist", "sec": 4, "ja": "持ち物", "kicker": "1 / 3", "items": []}, SCENES[-1]])
    for t in range(150):
        for skin, fits in mix.table()["skins"].items():
            m = mix.draw("x", mix.allowed(script(), skin), [], t)
            assert mix.fine(m) and m["face"] in fits
        m = mix.draw("x", mix.allowed(lists, "riso"), [], t)
        assert m["side"] == "left" and m["bar"] != "count"


def test_a_title_moves_only_when_nothing_stands_there():
    first = {"kind": "cover", "src": "lib:1", "ja": "x"}
    assert mix.places(first, False) == ["top", "middle", "low"]
    assert "low" not in mix.places(first, True)
    for k in ("big", "mascot", "source", "screenshot"):
        assert mix.places({**first, k: "1"}, False) == ["top"]
    have = mix.allowed(script(), "paper", {"top": 0.1, "middle": 1.0, "low": 0.2})
    assert list(have["cover"]) == ["middle"]


def test_the_heavy_face_is_not_used_where_it_closes_up():
    assert mix.strokes("霧") >= mix.FULL > mix.strokes("月")
    foggy = script(scenes=[{**SCENES[0], "ja": "霧の朝"}, *SCENES[1:]])
    assert "dela" in mix.allowed(script(), "riso")["face"] and "dela" not in mix.allowed(foggy, "riso")["face"]
    assert "dela" not in mix.allowed(script(scenes=[{**SCENES[0], "ja": "Snow"}]), "riso")["face"]


def test_scenes_next_to_each_other_come_in_differently_and_all_ways_are_used():
    for seed in range(40):
        got = mix.deal(["a", "b", "c"], 9, random.Random(seed))
        assert all(x != y for x, y in zip(got, got[1:]))
        assert {got.count(x) for x in "abc"} == {3}


def test_tilts_are_spread_and_never_alike_side_by_side():
    got = [mix.golden(0.37, i) for i in range(20)]
    assert all(-1 <= x <= 1 for x in got) and min(abs(a - b) for a, b in zip(got, got[1:])) > 0.3
    assert min(got) < -0.7 and max(got) > 0.7


def test_a_film_from_before_keeps_its_look_and_a_kept_mix_stays():
    assert mix.of(script(), "paper", old={"kind": "explainer"}, led=NOBODY) is None
    assert mix.of(script(mix="auto"), "paper", old={"kind": "explainer"}, led=NOBODY)
    first = mix.of(script(), "paper", led=NOBODY)
    crowd = SimpleNamespace(uses={"other": {"mix": mix.said(looks(first))}}, weight={"other": 5.0})
    assert looks(mix.of(script(), "paper", old={"kind": "explainer", "mix": first}, led=crowd)) == looks(first)


def test_a_choice_a_person_made_stands_and_a_wrong_one_is_named():
    for t in range(10):
        assert mix.of(script(mix={"turn": t, "face": "yuji", "size": "0.89"}), "paper", led=NOBODY)["face"] == "yuji"
    assert mix.of(script(mix="off"), "paper", led=NOBODY) is None
    assert "mix face" in mix.errors(script(mix={"face": "comic"}))[0]
    assert "no choice called colour" in mix.errors(script(mix={"colour": "red"}))[0]
    assert mix.errors(script(mix={"turn": True})) and mix.errors(script(mix=3)) and not mix.errors(script(mix={"turn": 2}))


def test_lessons_drawn_and_finished_films_keep_their_own_look():
    assert mix.of(script(learn={"lang": "th"}), "paper", led=NOBODY) is None
    assert mix.of(script(scenes=[{"kind": "draw", "sec": 3}]), "paper", led=NOBODY) is None
    assert mix.of(script(film="x.mp4"), None, led=NOBODY) is None


@pytest.mark.parametrize("name", ["capsule", "museum", "through", "board", "record", "collage"])
def test_every_picture_set_has_its_own_choices(name):
    s = {"slug": "p", "trick": name, "scenes": [{"kind": "part", "sec": 2, "ja": "雪", "src": "lib:1"}] * 3}
    seen = {tuple(mix.said(mix.of({**s, "mix": {"turn": t}}, led=NOBODY))) for t in range(12)}
    assert len(seen) >= 3
    assert mix.errors({**s, "mix": {"cover": "low"}})  # an explainer's choice, not a picture film's


def test_the_faces_exist_in_the_drawing_code():
    from studio.config import ROOT

    ex, kit = ((ROOT / "src" / f).read_text(encoding="utf-8") for f in ("Explainer.tsx", "trick/kit.tsx"))
    for face in mix.table()["axes"]["face"]["values"]:
        assert f'"{face}"' in ex.split("type FontKey =", 1)[1].split(";", 1)[0]
        assert f"{face}: `" in ex or f"{face}: DELA" in ex
    for spec in mix.table()["tricks"].values():
        assert all(f'{face}: "T' in kit for face in spec["face"])
    for way in {w for ws in mix.table()["enters"].values() for w in ws}:
        assert f'how === "{way}"' in ex or way == "rise"


def cut_outs(slug, **more):
    return {"slug": slug, "title": "t", "ig": "", "tags": [], "trick": "collage", "lang": "ja", "scenes": [{"kind": "part", "sec": 2, "ja": "雪", "src": "lib:1"}] * 3, **more}


def kept(film, got, at):
    """The record the studio saves for a film, made at this moment."""
    from studio import explainer

    project = explainer.project_of(film, NOBODY)
    assert "made_at" not in project, "an explainer says when it was made in made.at"
    return {**project, "mix": got, "made": {**project["made"], "at": at.isoformat()}}


@pytest.mark.parametrize("days", [0, 1, 3, 14, 60])
@pytest.mark.parametrize("booked", [False, True])
def test_the_next_cut_outs_never_have_the_art_style_of_the_film_before(days, booked):
    """With the studio's own records and ledger: films made some days apart, their names in no order, some of them plain (drawn as
    paper), booked in a row far ahead or not at all."""
    from studio.novelty import Ledger

    films, plan, seen, names = [], [], [], random.Random(f"{days}{booked}")
    for n in range(40):
        now = datetime(2026, 1, 1, tzinfo=timezone.utc) + timedelta(days=days * n, minutes=n)
        film = cut_outs(f"c{names.randrange(16**8):08x}")
        got = mix.of(film, led=Ledger(films, plan, now=now))
        assert got["craft"] not in seen[-2:], f"film {n}: {got['craft']} after {seen[-2:]}"
        plain = n % 7 == 6
        seen.append("paper" if plain else got["craft"])
        films.append(kept(film, None if plain else got, now))
        if booked:
            plan.append({"slug": film["slug"], "network": "youtube", "status": "scheduled", "at": (now + timedelta(days=30)).isoformat()})
        films.sort(key=lambda p: p["slug"])  # as they are read from the folder
    assert set(seen) == set(mix.table()["tricks"]["collage"]["craft"]), "all of them are used"
    assert mix.of(cut_outs("mine", mix={"craft": seen[-1]}), led=Ledger(films, plan, now=now))["craft"] == seen[-1], "what a person chose stands"


def test_the_cut_outs_booked_last_are_not_followed_by_their_like():
    from studio.novelty import Ledger

    now = datetime(2026, 6, 1, tzinfo=timezone.utc)
    films = [kept(cut_outs(s), {"craft": c}, now - timedelta(days=d)) for s, c, d in (("a", "fold", 30), ("b", "comic", 2), ("c", "pixel", 1))]
    plan = [{"slug": "a", "network": "youtube", "status": "scheduled", "at": (now + timedelta(days=9)).isoformat()}]
    got = {mix.of(cut_outs(f"n{i}"), led=Ledger(films, plan, now=now))["craft"] for i in range(30)}
    assert got == {"paper", "print"}


def test_every_art_style_is_drawn_made_and_heard():
    from studio import crafts, trick
    from studio.config import ROOT

    drawn = (ROOT / "src" / "trick" / "crafts.tsx").read_text(encoding="utf-8").split("CRAFTS: Record", 1)[1]
    for craft in mix.table()["tricks"]["collage"]["craft"]:
        assert f"\n  {craft}: {{" in drawn
        assert craft == "paper" or (craft in crafts.CRAFTS and craft in trick.SETS["collage"]["crafts"])

