"""The director of app films (studio.film): a direction of its own for each app and take, a storyboard that fits its
preset, and only stages and sounds that src/Film.tsx and studio.score know."""
from __future__ import annotations

import re

import pytest

from studio import film, pictures, product, score
from studio.config import ROOT

FILMS = ["play-promo", "social-9x16", "social-1x1"]
LINES = ["Every guest gets a camera", "See it all at once", "No app to install", "Photos land the next day", "One link is enough"]


def look(photo: bool = False, pieces: int = 2) -> dict:
    """What studio.pictures would say of a screen: a photo, or a screen of text, with some cards on it."""
    return {**pictures.PLAIN, "vivid": 0.7 if photo else 0.1, "colors": ["#fc5c4e", "#1234aa", "#ffe600"],
            "words": [] if photo else [{"text": "two words", "x": 0.2, "y": 0.04 * i, "w": 0.2, "h": 0.02} for i in range(22)],
            "focus": [{"x": 0.1, "y": 0.1, "w": 0.6, "h": 0.3, "score": 0.8}, {"x": 0.1, "y": 0.5, "w": 0.6, "h": 0.3, "score": 0.6}],
            "pieces": [{"x": 0.1, "y": 0.1 + 0.25 * i, "w": 0.6, "h": 0.15, "score": 1.2 - 0.1 * i} for i in range(pieces)]}


def item(i: int, line: str = "", photo: bool = False, pieces: int = 2, **more) -> dict:
    return {"id": f"s{i}", "surface": "", "src": f"s{i}.png", "w": 1179, "h": 2556, "device": "phone", "look": look(photo, pieces), "lines": [line] if line else [], "before": None, **more}


def app(name: str = "Demo") -> dict:
    return {"name": "demo", "app": {"name": name, "tagline": "A party in one roll"}, "brand": {"colors": {}}, "screens": [], "changelog": []}


RICH = [item(i, line, photo=i % 2 == 0) for i, line in enumerate(LINES)]


def board(items: list[dict], pid: str = "social-9x16", length: str = "short", take: int = 0, hold: dict | None = None, said: dict | None = None, name: str = "Demo") -> tuple[dict, dict]:
    kit, p, looks = app(name), product.PRESETS[pid], [x["look"] for x in items]
    d = film.direct(kit, looks, take, [], hold)
    f = film.storyboard(kit, [dict(x) for x in items], d, film.paints({}, looks), p, 30, length, {"cta": "Get Demo", "say": "Demo. A party in one roll", "news": []}, said, p["maxSec"] - 0.25)
    return {**f, "fps": 30}, d


def words(shot: dict) -> str:
    return film.spoken(shot["lines"], "en")


# ---------- the direction ----------

def test_the_same_app_and_take_give_the_same_direction():
    looks = [x["look"] for x in RICH]
    assert film.direct(app(), looks, 1) == film.direct(app(), looks, 1)
    assert film.direct(app("Demo"), looks) != film.direct(app("Another"), looks)
    assert board(RICH, take=1) == board(RICH, take=1)


def test_another_take_keeps_away_from_the_openings_and_type_used_before():
    looks = [x["look"] for x in RICH]
    again = {"opening": 0, "type": 0}
    for n in range(40):
        first = film.direct(app(f"App {n}"), looks, 0)
        second = film.direct(app(f"App {n}"), looks, 1, [first])
        assert {k: first[k] for k in film.PARTS} != {k: second[k] for k in film.PARTS}
        for k in again:
            again[k] += first[k] == second[k]
    assert max(again.values()) <= 4, again  # by chance alone it would be about one in five


def test_a_part_the_person_holds_stays_through_every_take():
    looks = [x["look"] for x in RICH]
    for take in range(6):
        d = film.direct(app(), looks, take, [], {"song": "glass", "type": "poster"})
        lo, hi = film.LANG["songs"]["glass"]["bpm"]
        assert d["song"] == "glass" and d["type"] == "poster" and lo <= d["bpm"] <= hi
    good, bad = film.check_direction({"opening": "pile", "type": "auto", "colour": "red", "song": "polka"})
    assert good == {"opening": "pile"} and len(bad) == 2 and "look.colour is not a part" in bad[0] and "look.song must be one of" in bad[1]


# ---------- the storyboard ----------

@pytest.mark.parametrize("pid", FILMS)
@pytest.mark.parametrize("length", ["short", "full"])
def test_a_film_fits_its_preset_and_its_shots_join_end_to_end(pid, length):
    p = product.PRESETS[pid]
    for items in (RICH, RICH[:1], [item(0)], [item(i) for i in range(12)], [item(0, LINES[0], clip=90.0)], [item(i, LINES[i], before="b.png") for i in range(4)]):
        for take in range(4):
            f, _ = board(items, pid, length, take)
            assert p["minSec"] <= f["durationInFrames"] / 30 <= p["maxSec"], (pid, length, take)
            at = 0
            for s in f["shots"]:
                assert s["from"] == at and s["dur"] > 0, s["id"]
                assert {"bg", "ink", "mate", "onMate"} <= set(s["paint"]) and film.contrast(s["paint"]["ink"], s["paint"]["bg"]) >= 4.5, s["id"]
                at += s["dur"]
            assert at == f["durationInFrames"] and f["shots"][-1]["stage"] == "end"


def test_the_full_length_shows_more_pictures_than_the_short_one():
    items = [item(i, f"Line number {i} says something new") for i in range(10)]
    shown = {n: len({q["src"] for s in board(items, length=n, hold={"opening": "type"})[0]["shots"] for q in s.get("pics") or []}) for n in film.LENGTHS}
    assert shown["full"] > shown["short"]


@pytest.mark.parametrize("opening", list(film.LANG["openings"]))
def test_every_opening_builds_and_never_says_the_first_words_twice(opening):
    f, _ = board(RICH, hold={"opening": opening})
    assert f["shots"][0]["stage"] == ("macro" if opening == "burst" else opening)
    if opening == "burst":  # the headline in punches, a hard cut each
        punches = [s for s in f["shots"] if s.get("big")]
        assert len(punches) >= 2 and " ".join(map(words, punches)) == LINES[0] and all(s["cut"]["how"] == "hard" for s in punches)
    assert [s.get("say") for s in f["shots"]].count(LINES[0]) == 1
    before = [item(i, x, before="b.png") for i, x in enumerate(LINES[:3])]  # a picture with a before and after comes again after some openings
    assert [s.get("say") for s in board(before, hold={"opening": opening})[0]["shots"]].count(LINES[0]) == 1


@pytest.mark.parametrize("ending", list(film.LANG["endings"]))
def test_every_ending_shows_what_it_is_named_after(ending):
    f, _ = board(RICH, hold={"ending": ending, "opening": "wall"})
    end = f["shots"][-1]
    assert end["ending"] == ending and end["lines"] == ["Demo"]
    whole = [q["crop"]["w"] * q["crop"]["h"] > 0.6 for q in end["pics"]]
    assert {"phone": whole == [True], "pieces": len(whole) >= 3 and not any(whole)}.get(ending, not whole)


def test_an_ending_needs_the_icon_or_the_pieces_it_shows():
    small, plain = app(), [look(pieces=0)]
    big = {**app(), "brand": {"colors": {}, "logo": {"file": "logo.png", "width": 512, "height": 512}}}
    seen = lambda kit, looks: {film.direct(kit, looks, take)["ending"] for take in range(60)}  # noqa: E731
    assert seen(small, plain) == {"name", "phone"} and seen(big, plain) == {"icon", "name", "phone"}
    assert seen(big, [look()] * 2) == set(film.LANG["endings"])


@pytest.mark.parametrize("opening", ["burst", "window", "macro", "storm", "roll"])
def test_an_opening_the_pictures_do_not_suit_becomes_another(opening):
    f, _ = board([item(0, LINES[0], pieces=0), item(1, pieces=0)], hold={"opening": opening})
    assert f["shots"][0]["stage"] == "type" and words(f["shots"][0]) == LINES[0]


def test_the_apps_own_name_is_never_a_headline():
    f, _ = board([item(0, "Demo"), item(1, LINES[1]), item(2, "DEMO.")])
    assert all(re.sub(r"\W", "", words(s)).lower() != "demo" for s in f["shots"][:-1])
    assert words(f["shots"][0]) == LINES[1] and f["shots"][-1]["lines"] == ["Demo"]


@pytest.mark.parametrize("opening", ["pile", "type", "storm", "roll", "wall"])
def test_two_pictures_with_nothing_to_say_do_not_follow_each_other(opening):
    items = [item(0, LINES[0]), item(1), item(2), item(3, LINES[1]), item(4, LINES[2])]
    for take in range(8):
        middle = [s for s in board(items, length="full", take=take, hold={"opening": opening})[0]["shots"][:-1] if s["beats"] >= 2]
        for i, (a, b) in enumerate(zip(middle, middle[1:])):
            assert a["lines"] or b["lines"] or not any(s["lines"] for s in middle[i + 2:]), (opening, take, [(s["stage"], words(s)) for s in middle])


def test_a_before_and_after_stays_long_enough_to_see_both():
    f, _ = board([item(0, LINES[0]), item(1, before="b.png"), item(2, LINES[1])], length="full")
    both = [s for s in f["shots"] if s["stage"] == "compare"]
    assert both and all(s["dur"] / 30 >= 4 and s["pics"][1]["src"] == "b.png" for s in both)


def test_a_wide_film_breaks_its_words_into_more_lines():
    items = [item(i, "Search finds every note in under a second", pieces=0) for i in range(3)]
    most = {pid: max(len(s["lines"]) for s in board(items, pid, hold={"opening": "wall"})[0]["shots"]) for pid in ("play-promo", "social-9x16")}
    assert most["play-promo"] > most["social-9x16"]


def test_words_wrap_into_balanced_lines_and_keep_every_word():
    assert film.wrap("Fast") == ["Fast"] and film.wrap("") == [] and film.wrap("One\nTwo") == ["One", "Two"]
    got = film.wrap("Keep the whole party in one roll and share it", 3)
    assert " ".join(got) == "Keep the whole party in one roll and share it" and len(got) == 3 and max(map(len, got)) <= 20
    ja = film.wrap("翌日に写真がみんなに届くアプリです", 3, "ja")
    assert "".join(ja) == "翌日に写真がみんなに届くアプリです" and len(ja) >= 2


@pytest.mark.parametrize("opening", list(film.LANG["openings"]))
@pytest.mark.parametrize("sec", [0.7, 2.13, 5.6])
def test_a_line_with_a_voice_never_ends_before_its_voice(opening, sec):
    lines = [*LINES, "Demo. A party in one roll"]
    for take in range(5):
        f, _ = board(RICH, take=take, hold={"opening": opening}, said=dict.fromkeys(lines, sec))
        says = [(s["from"], s["say"]) for s in f["shots"] if s.get("say")]
        assert says[0][1] == LINES[0] and says[-1][1] == lines[-1]
        for (a, line), (b, _) in zip(says, [*says[1:], (f["durationInFrames"], "")]):  # a voice starts 0.12 s into its shot (product._sound)
            assert (b - a) / 30 >= sec + 0.12, line
        assert all(a["from"] + a["dur"] == b["from"] for a, b in zip(f["shots"], f["shots"][1:])), "a shot held for its voice still meets the next one"


# ---------- what the other files must know ----------

def test_every_sound_of_a_film_is_one_the_score_can_make():
    for opening in film.LANG["openings"]:
        for topics in ([], *([t] for t in film.LANG["topics"])):
            f, d = board(RICH, hold={"opening": opening})
            assert {x["name"] for x in film.sounds(f, {**d, "topics": topics})} <= set(score.NAMES)
    named = {c["sound"] for c in film.LANG["cuts"].values()} | {s for t in film.LANG["topics"].values() for s in t["sounds"].values()}
    assert named <= set(score.NAMES)


def test_every_stage_cut_and_way_of_moving_is_drawn():
    drawn = (ROOT / "src" / "Film.tsx").read_text(encoding="utf-8")
    made = set(re.findall(r'b\.add\("(\w+)"', (ROOT / "py" / "studio" / "film.py").read_text(encoding="utf-8"))) | {"demo"}  # demo: studio.film_story
    assert made == set(film.STAGES), "a new stage needs its plain words in film.STAGES"
    for stage in made - {"end"}:  # the end is what Stage draws when nothing else matched
        assert f's.stage === "{stage}"' in drawn, stage
    assert "return <End " in drawn
    for ending in set(film.LANG["endings"]) - {"pieces"}:  # pieces is what End draws when no other is named
        assert f's.ending === "{ending}"' in drawn, ending
    for how in set(film.LANG["cuts"]) - {"hard"}:
        assert f'"{how}"' in drawn, how
    for part in ("words", "patterns", "textures"):
        for name in set(film.LANG[part]) - {"plain", "none", "rise"}:  # nothing to draw, and what words do when no other way is named
            assert f'"{name}"' in drawn, f"{part}: {name}"


def test_a_close_up_under_a_headline_never_stands_on_words_in_the_picture():
    """22 Dec 2026: "Everyone's photos develop together" lay over the picture's own "The roll is ready"."""
    lk = look(photo=True)
    lk["words"] = [{"text": "The roll is ready", "x": 0.2, "y": 0.6, "w": 0.4, "h": 0.03}]  # in the second lively place only
    items = [{**item(i, line), "look": lk} for i, line in enumerate(LINES)]
    seen = 0
    for take in range(30):
        for pid in FILMS:
            for s in board(items, pid, take=take)[0]["shots"]:
                if s["stage"] == "macro" and s.get("lines"):
                    seen += 1
                    assert all(not film._read_in(k["rect"], lk) for k in s["cam"]), (take, pid)
    assert seen > 10


def test_an_app_with_one_picture_shows_more_of_it_instead_of_standing_still():
    """22 Dec 2026: a 15 s film of one web page was its name for seven seconds and then the page for five."""
    page = [item(0, "Demo LLC", pieces=3)]
    for take in range(20):
        f, _ = board(page, "play-promo", take=take, name="Demo合同会社")
        body = f["shots"][:-1]
        assert "llc" not in " ".join(words(s) for s in body).lower(), "the name is not a reason to watch"
        assert len(body) >= 3 and max(s["dur"] for s in body) / 30 < 5.5, (take, [(s["stage"], round(s["dur"] / 30, 1)) for s in f["shots"]])
        assert f["durationInFrames"] / 30 >= product.PRESETS["play-promo"]["minSec"]
