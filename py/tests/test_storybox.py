"""Story boxes (studio.storybox): a box is a stranger's file. Only its known fields are read, each is plain text with a
limit, and one bad story never keeps the others out. Adding asks no AI, replaces nothing and adds nothing twice; a box made
from this project's own stories opens in another one with the same words. The winter box that comes with the studio is whole
in English and Japanese and says nothing a cafe would have to check."""
import copy
import hashlib
import json

import pytest

from studio import assemble, genres, research, service, storybox
from studio.config import ROOT

WINTER = (ROOT / "shared" / "story-boxes" / "winter-cafe.json").read_text(encoding="utf-8")
JA = lambda s: any("\u3040" <= ch <= "\u9fff" for ch in s)  # noqa: E731


@pytest.fixture
def own(tmp_path, monkeypatch):
    """This project's themes in the test's own folder. `own.asked`: what the AI was asked (nothing, ever)."""
    asked = []
    monkeypatch.setattr(assemble, "THEME_FILE", tmp_path / "themes.json")
    monkeypatch.setattr(assemble, "BOX_FILE", tmp_path / "theme-boxes.json")
    monkeypatch.setattr(genres, "GENRE_FILE", tmp_path / "theme-genres.json")
    monkeypatch.setattr(research, "_llm", lambda *a, **k: asked.append(a) or None)
    assemble._THEMES_SEEN[0] = object()
    yield asked
    monkeypatch.undo()
    assemble._THEMES_SEEN[0] = object()
    assemble.load_themes()


@pytest.fixture
def cafe(tmp_path, monkeypatch):
    """A project made in the studio (not the ranch). cafe(banned=[...], noPrices=True) sets its word rules."""
    from studio import brand

    monkeypatch.setattr(brand, "RANCH", False)
    monkeypatch.setattr(brand, "DATA", tmp_path)
    monkeypatch.setattr(brand, "BRAND_FILE", tmp_path / "brand.json")
    rules = lambda **more: (tmp_path / "brand.json").write_text(json.dumps({"name": "Cafe Kumo", "nameEn": "Cafe Kumo", **more}), encoding="utf-8")  # noqa: E731
    rules()
    return rules


def story(**theme):
    return {"theme": {"title": "Soup", "hook": "Hot soup.", "lines": ["In a bowl."], "shots": ["a bowl", "a spoon", "steam", "a table"], **theme}}


def box(*stories, **head):
    return json.dumps({"format": "lazycow-story-box", "version": 1, "name": "Soups", "stories": list(stories) or [story()], **head}, ensure_ascii=False)


def refused(text):
    with pytest.raises(storybox.BoxError) as e:
        storybox.look(text)
    return e.value.code


# ---------- the file itself ----------

@pytest.mark.parametrize("text, code", [
    ("", "not_box"), (None, "not_box"), (["a"], "not_box"), ("PK\x03\x04", "not_box"), ("{", "not_box"), ("[]", "not_box"), ("null", "not_box"),
    ("[" * 100_000, "not_box"), ('{"format": "something-else", "version": 1}', "not_box"),
    ('{"format": "lazycow-story-box"}', "not_box"), ('{"format": "lazycow-story-box", "version": "1"}', "not_box"), ('{"format": "lazycow-story-box", "version": true}', "not_box"),
    ('{"format": "lazycow-project", "version": 1}', "project"),
    ('{"format": "lazycow-story-box", "version": 2}', "newer"), ('{"format": "lazycow-story-box", "version": 1}', "empty"),
    ('{"format": "lazycow-story-box", "version": 1, "stories": []}', "empty"), ('{"format": "lazycow-story-box", "version": 1, "stories": {"a": 1}}', "empty"),
])
def test_a_file_that_is_no_box_says_so(own, text, code):
    assert refused(text) == code


def test_a_box_has_a_size(own):
    assert refused(box(note="x" * storybox.MAX_BYTES)) == "too_big"
    assert refused(box(note="あ" * (storybox.MAX_BYTES // 2))) == "too_big", "bytes, not letters"
    assert refused(box(*[story()] * 41)) == "too_many"
    assert len(storybox.look(box(*[story(hook=f"Soup {n}.") for n in range(40)]))["stories"]) == 40


def test_a_file_saved_by_notepad_opens(own):
    assert storybox.look("\ufeff" + box())["name"] == "Soups"


def test_a_newer_box_takes_nothing_in(own):
    with pytest.raises(storybox.BoxError, match="Update Lazycow"):
        storybox.add(box(version=2), [0])
    assert assemble.read_own_themes() == {}


# ---------- a stranger's story ----------

@pytest.mark.parametrize("theme, code", [
    ({"hook": ""}, "shape"), ({"hook": 5}, "shape"), ({"hook": {"en": ["a"]}}, "shape"), ({"lines": "one"}, "shape"), ({"shots": [1, 2, 3, 4]}, "shape"),
    ({"hook": "x" * 81}, "long"), ({"title": "x" * 61}, "long"), ({"shots": ["x" * 121, "b", "c", "d"]}, "long"),
    ({"lines": ["a"] * 7}, "lines"), ({"shots": ["a", "b", "c"]}, "shots"), ({"shots": ["a"] * 13}, "shots"), ({"shots": []}, "shots"),
    ({"tags": ["#a b"]}, "tags"), ({"tags": ["#a"] * 7}, "tags"),
    ({"hook": "See https://example.com"}, "link"), ({"lines": ["詳しくはexample.comへ"]}, "link"), ({"lines": ["ｗｗｗ．example．jp"]}, "link"),
    ({"title": "javascript:alert(1)"}, "link"), ({"shots": ["data:text/html,x", "b", "c", "d"]}, "link"), ({"tags": ["#t.me/x"]}, "link"),
    ({"shots": ["C:/Users/me/a.mp4", "b", "c", "d"]}, "path"), ({"shots": ["\\\\host\\share", "b", "c", "d"]}, "path"), ({"lines": ["../../etc"]}, "path"),
    ({"shots": ["/home/me/a", "b", "c", "d"]}, "path"),
    ({"hook": "a\u202eb"}, "marks"), ({"hook": "a\x00b"}, "marks"), ({"hook": "a\ud800b"}, "marks"), ({"hook": "a\ufffdb"}, "marks"),
])
def test_a_story_with_something_wrong_stays_out_and_the_others_come_in(own, theme, code):
    text = json.dumps(json.loads(box(story(**theme), story(hook="Cold soup."))))  # as another program writes it: \u escapes
    rows = storybox.look(text)["stories"]
    assert rows[0]["why"]["code"] == code and rows[0]["why"]["says"] and "why" not in rows[1]
    out = storybox.add(text, [0, 1])
    assert [a["n"] for a in out["added"]] == [1] and [x["n"] for x in out["left"]] == [0]
    assert len(assemble.read_own_themes()) == 1


@pytest.mark.parametrize("words", ["Open 24/7", "Tea/coffee/cake", "Mr. Bean's cup.", "Note: warm.", "お茶/コーヒー", "Data: none.", "ก็ได้\u200bนะ", "👩\u200d🍳 cooks", "Soup… and bread.", "<b>Bold</b> & 'quoted'"])
def test_everyday_words_are_no_link_and_no_path(own, words):
    assert "why" not in storybox.look(box(story(hook=words)))["stories"][0]


def test_only_known_fields_are_kept(own):
    got = {**story(), "script": "x", "icon": '"><script>', "make": {"music": "off"}}
    got["theme"].update(look="split", music="/tmp/x.mp3", posts_from="view")
    out = storybox.add(box(got, picture="data:image/png;base64,xx", note={"en": ["no"]}, **{"from": "12-01", "to": "13-99"}), [0])
    saved = assemble.read_own_themes()[out["added"][0]["key"]]
    assert set(saved) == {"title", "hook", "lines", "shots", "shotsEn", "tags", "style"} and saved["style"] == "column"
    seen = storybox.look(box(got, note="see www.example.com", **{"from": "12-01", "to": "13-99"}))
    assert seen["note"] == "" and seen["from"] == "" == seen["to"] and "script" not in json.dumps(seen)


# ---------- adding ----------

def test_ticked_stories_become_this_projects_themes_and_no_ai_is_asked(own):
    out = storybox.add(WINTER, [0, 7], "en")
    assert [a["title"] for a in out["added"]] == ["Steam on a cold morning", "Almost spring"] and out["left"] == []
    mine = assemble.read_own_themes()
    assert list(mine) == ["steam-on-a-cold-morning", "almost-spring"]
    first = mine["steam-on-a-cold-morning"]
    assert first["hook"] == {"ja": "Cold outside.\nSteam inside.", "en": ""} and first["shots"][0] == "steam rising from a cup by a window"
    assert not own, "the words are in the box: nothing to translate"
    japanese = storybox.add(box(story(shots=["窓ぎわのテーブル", "カップ", "謎語", "湯気"])), [0], "ja")
    assert japanese["added"] and not own, "Japanese shots go through the word list, never through an AI"


def test_what_to_film_next_has_the_japanese_words_of_a_box_added_on_the_english_page(own):
    storybox.add(WINTER, [0], "en")
    assert assemble.shot_ja("steam rising from a cup by a window") == "窓ぎわのカップから立つ湯気"
    assert assemble.load_themes()["steam-on-a-cold-morning"]["slots_ja"][0] == "窓ぎわのカップから立つ湯気"


@pytest.mark.parametrize("lang, title", [("en", "First cup of the year"), ("ja", "今年最初の一杯")])
def test_a_story_that_knows_two_languages_has_its_name_in_both(own, lang, title):
    key, both = storybox.add(WINTER, [4], lang)["added"][0]["key"], {"en": "First cup of the year", "ja": "今年最初の一杯"}
    assert assemble.read_own_themes()[key]["title"] == title and assemble.theme_list()[key]["names"] == both
    assemble.save_theme(key, {**assemble.read_own_themes()[key], "title": "Our cup"})
    assert "names" not in assemble.theme_list()[key], "a name somebody gave it stays"


def test_a_numbered_story_has_the_number_in_both_languages_and_one_language_needs_no_pair(own):
    assemble.save_theme("mine", {"title": "Almost spring", "hook": {"ja": "Mine."}, "shots": ["a bowl", "a spoon", "steam", "a table"]})
    added = storybox.add(WINTER, [7], "en")["added"][0]
    assert added["title"] == "Almost spring 2" and assemble.names_of(added["key"], added["title"])["names"] == {"en": "Almost spring 2", "ja": "もうすぐ春 2"}
    plain = storybox.add(box(), [0])["added"][0]
    assert assemble.names_of(plain["key"], plain["title"]) == {}


# ---------- the drawings of the winter box ----------

def test_every_shot_of_the_winter_box_has_its_drawing_and_the_order_is_the_sheets(own):
    from PIL import Image

    for lang in ("en", "ja"):
        assert [r["drawn"] for r in storybox.look(WINTER, lang)["stories"]] == [[[n, k] for k in range(5)] for n in range(8)]
    # The sheet is 8 stories wide and 5 shots high, 45 by 75 each. Another order or another shot needs another sheet.
    assert Image.open(ROOT / "server" / "brand" / "story-shots.png").size == (8 * 45, 5 * 75)
    shots = "\n".join(assemble.drawn_shots())
    assert len(assemble.drawn_shots()) == 40 and hashlib.sha256(shots.encode()).hexdigest()[:12] == "968a70c1ceeb"


def test_a_strangers_box_has_no_drawing_and_a_shot_rewritten_loses_its_own(own):
    assert "drawn" not in storybox.look(box())["stories"][0]
    mine = json.loads(WINTER)
    mine["stories"][0]["theme"]["shots"][1] = "tea being poured into a cup"
    assert storybox.look(json.dumps(mine))["stories"][0]["drawn"] == [[0, 0], None, [0, 2], [0, 3], [0, 4]]


def test_what_to_film_next_shows_a_new_box_at_once(own, monkeypatch):
    monkeypatch.setattr(assemble, "film_next", lambda: [{"theme": k, "left": 0} for k in assemble.read_own_themes()])
    service._film_next()
    out = service.handle({"cmd": "box_add", "text": box(), "picks": [0], "lang": "en"})
    assert [t["theme"] for t in service._film_next()] == [out["added"][0]["key"]]


@pytest.mark.parametrize("first, again", [("en", "en"), ("en", "ja"), ("ja", "en")])
def test_a_box_opened_twice_adds_nothing_twice(own, first, again):
    assert len(storybox.add(WINTER, list(range(8)), first)["added"]) == 8
    assert all(r["here"] for r in storybox.look(WINTER, again)["stories"])
    out = storybox.add(WINTER, list(range(8)), again)
    assert out["added"] == [] and len(out["left"]) == 8 and len(assemble.read_own_themes()) == 8


def test_a_story_changed_since_is_still_the_same_and_a_deleted_one_can_come_back(own):
    key = storybox.add(box(), [0])["added"][0]["key"]
    assemble.save_theme(key, {**assemble.read_own_themes()[key], "hook": {"ja": "Our soup."}})
    assert storybox.look(box())["stories"][0]["here"]
    service.handle({"cmd": "theme_delete", "key": key})
    assert "here" not in storybox.look(box())["stories"][0]
    assert storybox.add(box(), [0])["added"]


def test_a_name_that_is_taken_gets_a_number_and_nothing_is_replaced(own):
    storybox.add(box(), [0])
    before = copy.deepcopy(assemble.read_own_themes())
    other = box(story(hook="Another soup."))
    assert storybox.look(other)["stories"][0]["as"] == "Soup 2"
    out = storybox.add(other, [0])
    assert out["added"][0] == {"n": 0, "key": "soup-2", "title": "Soup 2"}
    assert {k: assemble.read_own_themes()[k] for k in before} == before


def test_a_studios_own_name_is_never_taken(own):
    assert storybox.add(box(story(title="Winter")), [0])["added"][0]["key"] == "winter-2"
    assert storybox.add(box(story(title="冬", hook="冬です。")), [0], "ja")["added"][0]["key"] == "story"


def test_one_story_against_this_projects_word_rules_stays_out_with_the_reason(own, cafe):
    cafe(banned=["cheap"], noPrices=True)
    text = box(story(hook="Cheap soup."), story(hook="Soup, ¥500"), story(hook="Good soup.", tags=["#cheap"]), story(hook="Plain soup."))
    rows = storybox.look(text)["stories"]
    assert [r.get("why", {}).get("code") for r in rows] == ["word", "price", "word", None]
    assert rows[0]["why"]["word"] == "cheap" and "cheap" in rows[0]["why"]["says"]
    assert [a["n"] for a in storybox.add(text, [0, 1, 2, 3])["added"]] == [3]


def test_the_same_story_twice_in_one_box_comes_in_once(own):
    rows = storybox.look(box(story(), story()))["stories"]
    assert "why" not in rows[0] and rows[1]["why"]["code"] == "same"


@pytest.mark.parametrize("picks", [None, [], "all", [9], [-1], [True], [0.0], {"0": 1}])
def test_nothing_ticked_adds_nothing(own, picks):
    with pytest.raises(storybox.BoxError) as e:
        storybox.add(box(), picks)
    assert e.value.code == "none" and assemble.read_own_themes() == {}


def test_a_refusal_reaches_the_page_as_a_code(own):
    assert service.handle({"cmd": "box_look", "text": "no"})["refused"]["code"] == "not_box"
    assert service.handle({"cmd": "box_add", "text": box(), "picks": []})["refused"]["code"] == "none"
    assert service.handle({"cmd": "box_save", "keys": []})["refused"]["code"] == "none"


# ---------- saving my stories as a box ----------

def _clear():
    for k in list(assemble.read_own_themes()):
        service.handle({"cmd": "theme_delete", "key": k})


@pytest.mark.parametrize("lang, theme", [
    ("en", {"hook": {"ja": "Hot soup.\nCold day.", "en": ""}, "lines": [{"ja": "In a bowl.", "en": ""}]}),
    ("en", {"hook": {"ja": "ซุปร้อน", "en": "Hot soup."}, "lines": [{"ja": "ในชาม", "en": "In a bowl."}]}),
    ("en", {"hook": {"ja": "熱湯", "en": "Hot water."}, "lines": [{"ja": "喝水", "en": "Drink."}]}),
    ("ja", {"hook": {"ja": "熱いスープ。", "en": "Hot soup."}, "lines": [{"ja": "器に。", "en": "In a bowl."}], "shots": ["器", "スプーン", "湯気", "テーブル"]}),
])
def test_my_stories_as_a_box_open_again_with_the_same_words(own, lang, theme):
    assemble.save_theme("mine", {"title": "My soup", "shots": ["a bowl", "a spoon", "steam", "a table"], "tags": ["#soup"], "style": "lower", **theme})
    before = assemble.read_own_themes()["mine"]
    made = storybox.pack({"keys": ["mine", "nobody"], "name": "My soups", "place": "Kitchen"})
    assert made["name"] == "My-soups.storybox.json" and made["stories"] == 1 and made["left"] == []
    assert storybox.look(made["text"], lang)["stories"][0]["here"] == "My soup", "in this project it is there already"
    _clear()
    key = storybox.add(made["text"], [0], lang)["added"][0]["key"]
    after = assemble.read_own_themes()[key]
    assert {k: after[k] for k in ("hook", "lines", "shots", "shotsEn", "tags", "style")} == {k: before[k] for k in ("hook", "lines", "shots", "shotsEn", "tags", "style")}


def test_a_japanese_story_in_a_box_gives_an_english_page_its_english(own):
    assemble.save_theme("mine", {"hook": {"ja": "熱いスープ。", "en": "Hot soup."}, "shots": ["器", "スプーン", "湯気", "テーブル"], "shotsEn": ["a bowl", "a spoon", "steam", "a table"]})
    row = storybox.look(storybox.pack({"keys": ["mine"], "name": "冬"})["text"], "en")["stories"][0]
    assert row["hook"] == "Hot soup." and row["shots"][0] == "a bowl"


def test_a_story_that_cannot_travel_is_named_and_the_others_go(own):
    assemble.save_theme("site", {"hook": {"ja": "See www.example.com"}, "shots": ["a", "b", "c", "d"]})
    assert storybox.pack({"keys": ["site"], "name": "Mine"})["text"] == ""
    assemble.save_theme("fine", {"hook": {"ja": "Hot soup."}, "shots": ["a", "b", "c", "d"]})
    made = storybox.pack({"keys": ["site", "fine"], "name": "Mine"})
    assert made["stories"] == 1 and made["left"][0]["key"] == "site" and made["left"][0]["why"]["code"] == "link"
    assert "example" not in made["text"]


@pytest.mark.parametrize("name, code", [("", "no_name"), ("x" * 61, "long"), ("www.example.com", "link")])
def test_a_box_needs_a_name(own, name, code):
    assemble.save_theme("fine", {"hook": {"ja": "Hot soup."}, "shots": ["a", "b", "c", "d"]})
    with pytest.raises(storybox.BoxError) as e:
        storybox.pack({"keys": ["fine"], "name": name})
    assert e.value.code == code


def test_a_box_says_nothing_about_who_made_it(own, cafe):
    cafe(url="https://example.com")
    assemble.save_theme("fine", {"hook": {"ja": "Hot soup."}, "shots": ["a", "b", "c", "d"]})
    got = json.loads(storybox.pack({"keys": ["fine"], "name": "Mine"})["text"])
    assert set(got) == {"format", "version", "name", "stories"} and "Kumo" not in json.dumps(got)


# ---------- the box that comes with the studio ----------

@pytest.mark.parametrize("lang", ["en", "ja"])
def test_the_winter_box_opens_whole_on_either_page(own, cafe, lang):
    seen = storybox.look(WINTER, lang)
    assert len(seen["stories"]) == 8 and (seen["from"], seen["to"]) == ("12-01", "02-28")
    for r in seen["stories"]:
        assert "why" not in r and "as" not in r and r["about"] and r["date"], r
        assert len(r["shots"]) == 5 and len(r["lines"]) == 2
        for w in (r["title"], r["hook"], r["about"], *r["lines"], *r["shots"]):
            assert JA(w) == (lang == "ja"), w
    assert len({r["shots"][0] for r in seen["stories"]}) == 8, "What to film next shows the first shot: each its own"
    days = [r["date"] for r in seen["stories"]]
    assert sorted(days, key=lambda d: (d < "06", d)) == days, "in the order of the winter"


def test_each_line_of_the_winter_box_stands_on_the_shot_it_belongs_to(own):
    for r in storybox.add(WINTER, list(range(8)))["added"]:
        assert assemble.load_themes()[r["key"]]["cues"] == [1, 2]


def test_the_winter_box_claims_nothing(own, cafe, ranch_words):
    cafe(noPrices=True)
    stories = storybox.read(WINTER)["stories"]
    words = [w for s in stories for x in (s["about"], *[v if isinstance(v, dict) else {} for v in s["theme"].values()], *s["theme"]["lines"]) for w in x.values()]
    words += [w for s in stories for w in s["theme"]["shots"] + s["theme"]["shotsJa"]]
    assert len(words) > 150
    for w in words:
        assert not any(c in w for c in "¥$€£円%★"), w
        assert not any(x in w.lower() for x in ("best", "homemade", "fresh", "organic", "every day", "always", "free", "open until", "face", "child", "smil")), w
        assert not any(x in w for x in ("自家製", "手作り", "新鮮", "毎日", "いつも", "無料", "営業", "笑顔", "子ども", "一番")), w
        assert not [r for r in ranch_words if r.lower() in w.lower()], w


def test_a_story_that_stays_out_still_says_its_name(own):
    bad = story()
    bad["theme"]["title"] = "Soup of the day"
    bad["theme"]["shots"] = ["one"]
    assert storybox.look(box(bad))["stories"][0]["title"] == "Soup of the day"
    bad["theme"]["title"] = "see example.com/x"  # a name that is itself the trouble is not shown
    assert storybox.look(box(bad))["stories"][0]["title"] == ""


def test_what_to_film_needs_no_picture_search_before_the_first_clip(own, monkeypatch):
    def items(query="", filters=None, limit=400):
        assert not query, "nothing is searched in an empty library"
        return []

    monkeypatch.setattr(assemble, "items", items)
    key = storybox.add(box(story(title="Tea")), [0], "en")["added"][0]["key"]
    assert any(t["theme"] == key and t["left"] == 0 for t in assemble.film_next())


def test_what_to_film_lists_every_scene_of_a_story_of_your_own(own, monkeypatch):
    from studio import footage, library

    for at in (assemble, library):
        monkeypatch.setattr(at, "items", lambda query="", filters=None, limit=400: [])
    key = storybox.add(WINTER, [0], "en")["added"][0]["key"]
    card = next(t for t in footage.health()["shoot"] if t["theme"] == key)
    assert len(card["shots"]) == 5 and card["shotsJa"][0] == "窓ぎわのカップから立つ湯気"
    assert card["drawn"] == [0, 0] and card["clip"] is None and card["names"]["ja"] == "寒い朝の湯気"

    clip = {"path": "C:/f/a.mp4", "file": "a.mp4", "kind": "video", "device": "phone", "top": [], "usedIn": [], "match": 0.3, "duration": 5, "thumbs": ["C:/t/a.jpg"]}
    monkeypatch.setattr(assemble, "items", lambda query="", filters=None, limit=400: [clip])
    card = next(t for t in footage.health()["shoot"] if t["theme"] == key)
    assert card["left"] == 1 and card["clip"] == "C:/t/a.jpg", "a clip that is there is the picture"
    clip["usedIn"] = ["another-reel"]
    card = next(t for t in footage.health()["shoot"] if t["theme"] == key)
    assert card["left"] == 0 and card["clip"] == "C:/t/a.jpg", "also when it is in a reel already"
