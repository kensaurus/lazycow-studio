"""Words on screen that read like a children's book (studio.kana): said before anything renders, never a block, and the
way out (kanji on screen, the reading for the voice) changes nothing the viewer hears."""
from studio import explainer, kana, reading


def test_picture_book_spacing_and_kana_words_are_named():
    assert kana.childish("ねこは *すこし* わらった")
    assert "すこし → 少し" in kana.childish("すこし、待って")
    assert kana.childish("ぼうけんはまだつづく")


def test_usual_japanese_is_left_alone():
    for line in ("猫は少し笑った", "どっちから？", "ください", "コーヒーは、\n先に飲む", "見てみて", "3つのこと", "Wi-Fi あります", "ゆっくり、どうぞ"):
        assert kana.childish(line) == [], line


def test_a_script_is_told_and_still_passes():
    script = {"slug": "cafe-kumo-cat", "title": "猫の話", "accent": "#2f6b3f", "music": "off", "yt": "猫の話。", "ig": "猫の話。", "tags": ["猫"],
              "scenes": [{"kind": "cover", "sec": 5, "ja": "ねこが すこし 太った", "say": "ねこが、すこし太りました。"}, {"kind": "card", "sec": 6, "ja": "冬の毛です"}, {"kind": "end", "sec": 5, "ja": "また明日"}]}
    got = explainer.check(script, lib={}, facts={}, others=[])
    mine = [w for w in got["warnings"] if "children's book" in w]
    assert len(mine) == 1 and mine[0].startswith("scene 1") and "voice.readings" in mine[0]
    assert not any("children's book" in e for e in got["errors"])


def test_the_voice_says_the_same_with_kanji_on_screen():
    assert reading.read("昨夜は少し寒い", "ja", {"昨夜": "ゆうべ", "少し": "すこし"}) == "ゆうべはすこし寒い"


def test_a_clip_reels_line_is_only_judged_when_it_is_childish_for_certain():
    from studio import tells

    cfg = {"level": "warn", "off": [], "extra": []}
    named = lambda t: [x["id"] for x in tells.find(t, cfg)]  # noqa: E731
    for line in ("ねこは すこし わらった", "ぜんぶ、まちがえた", "ぼうけんはまだつづく"):
        assert "ja-childish" in named(line), line
    for line in ("いちばん近い駅まで、\n道のりで約10km。", "ぜんぶ込みの券", "寒いからこそ、\nぬくもりがうれしい。", "Coffee at 9."):
        assert "ja-childish" not in named(line), line
    assert named("ねこは すこし わらった") and "ja-childish" not in [x["id"] for x in tells.find("ねこは すこし わらった", {**cfg, "off": ["ja-childish"]})]


def test_the_post_under_a_film_is_read_too():
    script = {"slug": "cafe-kumo-cat", "title": "猫の話", "accent": "#2f6b3f", "music": "off", "yt": "ねこは すこし わらった", "ig": "猫の話。", "tags": ["猫"],
              "scenes": [{"kind": "cover", "sec": 5, "ja": "猫が少し太った"}, {"kind": "card", "sec": 6, "ja": "冬の毛です"}, {"kind": "end", "sec": 5, "ja": "また明日"}]}
    mine = [w for w in explainer.check(script, lib={}, facts={}, others=[])["warnings"] if "children's book" in w]
    assert len(mine) == 1 and mine[0].startswith("yt:")


def test_names_children_and_everyday_hiragana_are_left_alone(monkeypatch):
    monkeypatch.setattr("studio.brand.brand", lambda: {"name": "すこしぜんぶ"})
    for line in ("まちがいやすい所", "ちょっと待ってください", "そのままでどうぞ。", "してはいけないこと、していいこと", "ゆっくりしていってください", "ここでしかできないこと", "今月のおすすめは「ちいさな おおきい」です",
                 "すこしぜんぶ、本日開店", "はじめての えほん", "絵本『すこし まって』を読む"):
        assert kana.sure(line) == [], line
    assert kana.sure("すこし、まちがいました")  # two words of a grown-up line
    assert kana.childish("まちがい") == ["まちがい → 間違い"]


def test_a_reels_plan_says_it_and_never_stops_for_it(monkeypatch):
    from studio import plancheck, tells

    reel = {"slug": "tea-1", "shots": [], "beats": [{"ja": "ねこは すこし わらった", "startSec": 0, "endSec": 9}]}
    monkeypatch.setattr(tells, "settings", lambda: {"level": "strict", "off": [], "extra": []})
    monkeypatch.setattr(plancheck, "settings", lambda: {**plancheck.DEFAULTS, "level": "refuse"})
    words = next(p for p in plancheck.gate(reel)["parts"] if p["id"] == "words")
    assert words["verdict"] == "look" and "children's book" in words["says"] and "machine" not in words["says"]
