"""Genre presets any project can use (BL-195, shared/genre-presets.json, studio.genres): each is a theme the editor
would save on either page, in words that pass the copy guard of a neutral project and of the ranch, with no ranch word;
applying one saves the theme and keeps what the genre sets on each reel (one take, music off, look, recipe, kicker),
which Make reels and the single make then use; deleting the theme forgets it."""
import json

import pytest

from studio import assemble, genres, guard, research
from studio.staging import LOOKS, RECIPES

JA = lambda s: any("぀" <= ch <= "鿿" for ch in s)  # noqa: E731


@pytest.fixture
def own(tmp_path, monkeypatch):
    """This project's themes.json and theme-genres.json in the test's own folder; no AI asked."""
    monkeypatch.setattr(assemble, "THEME_FILE", tmp_path / "themes.json")
    monkeypatch.setattr(genres, "GENRE_FILE", tmp_path / "theme-genres.json")
    monkeypatch.setattr(research, "_llm", lambda *a, **k: None)
    assemble._THEMES_SEEN[0] = object()
    yield tmp_path
    monkeypatch.undo()
    assemble._THEMES_SEEN[0] = object()
    assemble.load_themes()


@pytest.fixture
def cafe(tmp_path, monkeypatch):
    """A neutral project made in the studio ("Cafe Kumo"): not the ranch."""
    from studio import brand

    monkeypatch.setattr(brand, "RANCH", False)
    monkeypatch.setattr(brand, "DATA", tmp_path)
    monkeypatch.setattr(brand, "BRAND_FILE", tmp_path / "brand.json")
    (tmp_path / "brand.json").write_text(json.dumps({"name": "Cafe Kumo", "nameEn": "Cafe Kumo", "tags": ["#cafekumo"]}), encoding="utf-8")
    return tmp_path


def _words(p: dict) -> list[str]:
    t = p["theme"]
    out = [p["kind"]["en"], p["kind"]["ja"], p["about"]["en"], p["about"]["ja"]]
    for f in ("title", "hook"):
        out += [t[f]["en"], t[f]["ja"]]
    out += [x for ln in t["lines"] for x in (ln["en"], ln["ja"])] + t["shots"] + t["shotsJa"] + t["tags"]
    k = (p.get("make") or {}).get("kicker")
    return out + ([k["en"], k["ja"]] if k else [])


def test_the_six_genres_are_there_and_each_sets_what_its_genre_needs():
    ps = {p["id"]: p for p in genres.presets()}
    assert set(ps) == {"myth", "before", "which", "sound", "take", "note"}
    assert genres.make_settings(ps["sound"])["music"] == "off", "just the sound: no music"
    assert genres.make_settings(ps["take"])["cut"] == "take", "one take: two held shots"
    assert genres.make_settings(ps["which"])["look"] == "split", "which one: two pictures side by side"
    assert genres.make_settings(ps["before"])["recipe"] == "countdown"
    assert genres.make_settings(ps["myth"])["recipe"] == "myth" and genres.make_settings(ps["which"])["recipe"] == "quiz"
    assert genres.make_settings(ps["myth"])["kicker"] == {"en": "A common myth", "ja": "よくある誤解"}
    for p in ps.values():
        m = p.get("make") or {}
        assert set(m) <= {"cut", "music", "look", "recipe", "typeKit", "palette", "motion", "kicker", "words"}, p["id"]
        assert set(genres.make_settings(p)) >= set(m) - {"cut"}, f"{p['id']}: every value it sets is a known one"
        assert m.get("cut", "short") in genres.CUTS and m.get("music") in (None, "off")
        assert m.get("look") in (None, *LOOKS) and m.get("recipe") in (None, *RECIPES), p["id"]


@pytest.mark.parametrize("lang", ["en", "ja"])
def test_every_preset_is_a_theme_the_editor_saves_on_either_page(own, lang):
    for p in genres.presets():
        got = assemble.clean_theme(f"g-{p['id']}", genres.editor_theme(p, lang))
        assert got["shotsEn"] == p["theme"]["shots"] and got["style"] == p["theme"]["style"]
        assert len(got["lines"]) == len(p["theme"]["lines"]) and len(got["shots"]) >= assemble.SHOTS_MIN
        assert JA(got["hook"]["ja"]) == (lang == "ja"), "the page's language is the first box"
        for ln in p["theme"]["lines"]:
            assert len(ln["en"]) <= 80 and len(ln["ja"]) <= 80
        assert not JA(p["theme"]["hook"]["en"]) and JA(p["theme"]["hook"]["ja"])
        assert all(not JA(s) for s in p["theme"]["shots"]) and all(JA(s) for s in p["theme"]["shotsJa"])


def test_every_word_passes_the_copy_guard_of_a_neutral_project(cafe, ranch_words):
    for p in genres.presets():
        for w in _words(p):
            assert not guard.problems(w), (p["id"], w)
            assert not [r for r in ranch_words if r.lower() in w.lower()], (p["id"], w)


def test_every_word_passes_the_ranch_copy_guard_too():
    for p in genres.presets():
        bad = [(w, guard.problems(w)) for w in _words(p) if guard.problems(w)]
        assert not bad, p["id"]


def test_no_placeholder_price_or_number_in_any_preset():
    marks = ("[", "]", "{", "}", "<", ">", "TODO", "XXX", "○○", "〇〇", "__", "...")
    for p in genres.presets():
        for w in _words(p):
            assert not any(m in w for m in marks), f"{p['id']}: a placeholder in {w!r}"
            assert not any(ch.isdigit() for ch in w), f"{p['id']}: no number a business would have to check: {w!r}"
            assert not any(c in w for c in "¥$€£円"), f"{p['id']}: no price: {w!r}"


def test_applying_a_preset_saves_the_theme_and_its_genre_and_deleting_forgets_it(own):
    from studio import service

    out = service.handle({"cmd": "genre_apply", "id": "sound", "lang": "en"})
    assert out["key"] == "sound" and out["genre"] == {"preset": "sound", "music": "off"}
    assert "sound" in assemble.read_own_themes() and assemble.read_own_themes()["sound"]["hook"]["ja"].startswith("No music today")
    rows = service.handle({"cmd": "themes"})
    assert rows["sound"]["genre"] == "sound" and rows["sound"]["music"] == "off" and rows["sound"]["own"]
    again = service.handle({"cmd": "genre_apply", "id": "sound", "lang": "ja"})
    assert again["key"] == "sound-2" and assemble.read_own_themes()["sound-2"]["hook"]["ja"].startswith("今日は音楽なし")
    take = genres.apply("take", "slow-view")
    assert take["key"] == "slow-view" and genres.cut_for("slow-view", "short") == "take"
    assert genres.cut_for("slow-view", "auto") == "take", "a drawn cut (studio.premise) keeps the genre's one take"
    assert genres.cut_for("slow-view", "long") == "long", "a cut the run asks for wins"
    service.handle({"cmd": "theme_delete", "key": "sound"})
    assert genres.defaults("sound") == {} and "sound" not in json.loads((own / "theme-genres.json").read_text(encoding="utf-8"))
    with pytest.raises(ValueError, match="preset: one of myth"):
        genres.apply("nope")


def test_a_genre_key_on_a_ranch_built_in_is_never_taken(own, monkeypatch):
    monkeypatch.setattr(assemble, "RANCH_THEMES", {**assemble.RANCH_THEMES, "myth": {}})
    assert genres.free_key("myth") == "myth-2"


def test_make_reels_uses_the_genre_one_take_music_off_look_recipe_and_kicker(own, monkeypatch, tmp_path):
    import studio.projects as projects
    from studio import service

    monkeypatch.setattr(projects, "DIR", tmp_path / "projects")
    (tmp_path / "projects").mkdir()
    for pid in ("take", "sound", "before", "which"):
        genres.apply(pid, f"g-{pid}")
    seen = {}

    def fake(theme, slug, **kw):
        seen[slug] = kw
        return {"slug": slug, "seed": 7, "look": None, "music": {"id": "x"}, "shots": [{"src": "a.mp4", "sec": 7}], "made_by": "assembler"}

    monkeypatch.setattr(assemble, "assemble", fake)
    made = {m["theme"]: m for m in service._autopilot(["g-take", "g-sound", "g-before", "g-which"], None, False, cut="short", vary=True)}
    assert made["g-take"]["cut"] == "take" and seen[made["g-take"]["slug"]]["variant"] == "one-take"
    assert made["g-sound"]["cut"] == "short"
    sound, before, which = (projects.load(made[k]["slug"]) for k in ("g-sound", "g-before", "g-which"))
    assert sound["music"] == "off" and sound["sfx"] is False
    assert before["recipe"] == "countdown" and before["kicker"] == {"en": "Before you come", "ja": "来る前に"}
    assert which["look"] == "split", "the genre's look wins over Vary the look"
    assert which["recipe"] == "quiz" and seen[made["g-which"]["slug"]]["recipe"] == "quiz", "the genre recipe also picks and times the reel"
    # the single make (POST /api/assemble) uses them too
    monkeypatch.setattr(service, "_themes_changed", lambda: None)
    one = service.handle({"cmd": "assemble", "theme": "g-take", "slug": "g-take-one"})
    assert seen["g-take-one"]["variant"] == "one-take" and one["slug"] == "g-take-one"
    s2 = service.handle({"cmd": "assemble", "theme": "g-sound", "slug": "g-sound-one"})
    assert s2["music"] == "off" and projects.load("g-sound-one")["music"] == "off"


def test_the_owners_note_is_handwritten_slow_and_in_the_owners_voice(own, monkeypatch, tmp_path):
    """BL-234, G10: whatever letters the reel drew, the note's are kept; an unknown value in the file is left out."""
    import studio.projects as projects
    from studio import service

    monkeypatch.setattr(projects, "DIR", tmp_path / "projects")
    (tmp_path / "projects").mkdir()
    genres.apply("note", "g-note")
    want = {"typeKit": "journal", "palette": "paper", "motion": "type"}
    assert genres.defaults("g-note") == {"preset": "note", "cut": "walk", "words": "theme", **want}
    asked = []

    def fake(theme, slug, **kw):
        asked.append((kw["variant"], kw.get("words"), kw.get("text"), kw.get("recipe")))
        return {"slug": slug, "seed": 7, "look": None, "music": {"id": "x"}, "shots": [{"src": "a.mp4", "sec": 7}], "made_by": "assembler",
                "typeKit": "modern", "palette": "mono", "motion": "pop"}

    monkeypatch.setattr(assemble, "assemble", fake)
    made = service._autopilot(["g-note"], None, False, cut="short", vary=True)
    got = projects.load(made[0]["slug"])
    assert asked == [("site-walk", "theme", None, None)] and {k: got[k] for k in want} == want
    assert genres.make_settings({"id": "x", "make": {"typeKit": "nope", "motion": "rise"}}) == {"preset": "x", "motion": "rise"}
    words = [ln["en"] for ln in genres.preset("note")["theme"]["lines"]]
    assert all(w.startswith("I ") for w in words), "first person"


def test_the_owners_note_says_the_owners_own_lines(own, monkeypatch):
    """A reel of it made on 1 Jan 2027 showed one line of the word bank instead of the three that were written."""
    note, take = genres.apply("note", lang="ja")["key"], genres.apply("take", lang="ja")["key"]
    assert genres.words_for(note) == "theme" and genres.words_for(take) == "fresh" and genres.words_for("no-such-theme") == "fresh"
    from studio import service

    asked = []
    monkeypatch.setattr(assemble, "assemble", lambda *a, **k: asked.append(k) or (_ for _ in ()).throw(ValueError("far enough")))
    with pytest.raises(ValueError, match="far enough"):
        service.handle({"cmd": "assemble", "theme": note, "slug": "note-x"})
    assert asked[0]["words"] == "theme"
