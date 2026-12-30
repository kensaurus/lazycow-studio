"""How a film closes (studio.explainer.with_ending): each new film gets a bright ending seen least lately, and a film
from before endings had a name keeps the one its viewers and its owner said yes to."""
from studio import explainer as ex


class Led:
    def __init__(self, seen=None):
        self.seen = seen or {}

    def exposure(self, kind, key, without=None):
        assert kind == "ending"
        return self.seen.get(key, 0.0)


def film(slug="oven-day", **end):
    return {"slug": slug, "scenes": [{"kind": "cover", "ja": "窯", "sec": 3}, {"kind": "end", "ja": "焼けました", "sec": 4, "src": "lib:1", **end}]}


def last(s):
    return s["scenes"][-1].get("ending")


def test_a_new_film_gets_the_ending_seen_least_and_never_the_dark_card():
    assert last(ex.with_ending(film(), None, Led({"page": 3, "print": 2, "split": 1}))) == "stamp"
    got = {last(ex.with_ending(film(f"film-{i}"), None, Led())) for i in range(40)}
    assert got == set(ex.ENDINGS) - {"shade"}, "films written together do not all close alike"
    assert last(ex.with_ending(film(), None, Led())) == last(ex.with_ending(film(), None, Led())), "the same film, the same answer"


def test_its_own_choice_stands_and_a_kept_film_keeps_its_ending():
    assert last(ex.with_ending(film(ending="print"), film(ending="stamp"), Led())) == "print"
    assert last(ex.with_ending(film(), film(ending="stamp"), Led())) == "stamp", "saved again without it"
    old = film()
    assert ex.with_ending(old, film(), Led()) is old, "made before endings had a name: a new render looks the same"


def test_an_end_without_a_picture_a_drawn_film_and_a_lesson_close_in_their_own_way():
    bare = film()
    del bare["scenes"][-1]["src"]
    drawn = film()
    drawn["scenes"].insert(1, {"kind": "draw", "ja": "絵", "sec": 3})
    lesson = film()
    lesson["scenes"].insert(1, {"kind": "tones", "ja": "声", "sec": 3})
    for s in (bare, drawn, lesson):
        assert last(ex.with_ending(s, None, Led())) is None
    assert ex.with_ending({"slug": "x"}, None, Led()) == {"slug": "x"}


def test_the_check_names_a_wrong_ending():
    def said(s):
        return [e for e in ex.check({**s, "title": "t", "yt": "y", "ig": "i"}, lib={"facts": {}})["errors"] if "ending" in e]
    assert "one of page, print, stamp, split, shade" in said(film(ending="sparkle"))[0]
    on_cover = film()
    on_cover["scenes"][0]["ending"] = "page"
    assert "for the end" in said(on_cover)[0]
    bare = film(ending="stamp")
    del bare["scenes"][-1]["src"]
    assert "give the end a src" in said(bare)[0]
