"""BL-253: snippets for the project's own website (VideoObject JSON-LD per reel on YouTube, an llms.txt draft)."""
import json

import pytest

from studio import website

ROW = {"slug": "fog-1", "network": "youtube", "status": "posted", "remote_id": "aaaaaaaaaaa",
       "url": "https://youtube.com/shorts/aaaaaaaaaaa", "at": "2026-11-08T20:00+09:00"}


def test_a_reel_on_youtube_gets_a_videoobject_with_what_search_engines_ask_for():
    obj = website.video_object(ROW, "Morning fog", "Fog over the field at 6:00.", 20.4)
    assert obj["@type"] == "VideoObject" and obj["name"] == "Morning fog"
    assert obj["thumbnailUrl"] == ["https://i.ytimg.com/vi/aaaaaaaaaaa/hqdefault.jpg"]
    assert obj["embedUrl"] == "https://www.youtube.com/embed/aaaaaaaaaaa"
    assert obj["uploadDate"] == "2026-11-08T20:00:00+09:00" and obj["duration"] == "PT20S"
    assert website.video_object(ROW, "x", "", 95)["duration"] == "PT1M35S"


def test_what_the_studio_does_not_know_is_left_out():
    obj = website.video_object({**ROW, "at": "2026-11-08T20:00"}, "Fog", "", None)
    assert "uploadDate" not in obj and "duration" not in obj, "no offset, no length: left out, not guessed"
    with pytest.raises(ValueError):
        website.video_object({**ROW, "remote_id": "not an id"}, "x", "", 1)


def test_the_snippet_cannot_break_out_of_its_script_tag():
    obj = website.video_object(ROW, 'A "quoted" title </script><b>', "", 20)
    s = website._snippet(obj, vertical=True)
    assert s.count("</script>") == 1 and 'width="315" height="560"' in s
    assert json.loads(s.split('<script type="application/ld+json">\n', 1)[1].rsplit("\n</script>", 1)[0])["name"].startswith('A "quoted"')


def test_llms_txt_is_built_from_the_projects_own_name_facts_and_videos(monkeypatch):
    from studio import brand, facts

    monkeypatch.setattr(brand, "brand", lambda: {"name": "霧の宿", "nameEn": "Fog Inn", "link": "https://fog.example/?a=1"})
    monkeypatch.setattr(facts, "registry", lambda: {"alt": {"id": "alt", "en": "The inn is at 900 m.", "source": {"title": "Town page", "url": "https://town.example/inn"}},
                                                   "old": {"id": "old", "en": "Old price.", "expires": "2000-01-01", "source": {}}})
    out = website.llms_txt([{"title": "Morning fog", "url": "https://youtube.com/shorts/aaaaaaaaaaa"}])
    t = out["text"]
    assert t.startswith("# Fog Inn\n\n> Fog Inn (霧の宿)\n\nWebsite: https://fog.example/")
    assert "- The inn is at 900 m. (source: [Town page](https://town.example/inn))" in t
    assert "Old price" not in t, "an expired fact is not offered"
    assert "## Videos\n\n- [Morning fog](https://youtube.com/shorts/aaaaaaaaaaa)" in t
    assert out["missing"] == [] and out["facts"] == 1


def test_llms_txt_says_what_is_missing_instead_of_inventing_it(monkeypatch):
    from studio import brand, facts

    monkeypatch.setattr(brand, "brand", lambda: {"name": "", "nameEn": "", "link": ""})
    monkeypatch.setattr(facts, "registry", lambda: {})
    out = website.llms_txt([])
    assert len(out["missing"]) == 3 and out["text"].startswith("# This project")


def test_llms_txt_opens_with_the_projects_own_line_when_it_has_one(monkeypatch):
    """BL-263: llms.txt's opening quote is a description, and there was no field for it."""
    from studio import brand, facts

    monkeypatch.setattr(facts, "registry", lambda: {})
    monkeypatch.setattr(brand, "brand", lambda: {"name": "霧の宿", "nameEn": "Fog Inn", "about": "A six-room inn above the clouds.", "link": ""})
    assert website.llms_txt([])["text"].startswith("# Fog Inn\n\n> A six-room inn above the clouds.\n\nFog Inn (霧の宿)\n")


PSI_ANSWER = {"lighthouseResult": {"categories": {"performance": {"score": 0.42}, "seo": {"score": 0.91}, "accessibility": {"score": None}},
              "audits": {"largest-contentful-paint": {"displayValue": "4.1 s"}, "cumulative-layout-shift": {"displayValue": "0.02"},
                         "total-blocking-time": {"displayValue": "350 ms"},
                         "render-blocking-resources": {"title": "Eliminate render-blocking resources", "score": 0.3, "details": {"type": "opportunity", "overallSavingsMs": 900}},
                         "uses-webp": {"title": "Serve images in next-gen formats", "score": 0.5, "details": {"type": "opportunity", "overallSavingsMs": 40}},
                         "fine": {"title": "Already fine", "score": 1, "details": {"type": "opportunity", "overallSavingsMs": 2000}}}}}


def test_page_speed_reads_scores_numbers_and_the_fixes_worth_most():
    asked = []

    def call(method, url, headers=None, timeout=None):
        asked.append(url)
        return 200, {}, json.dumps(PSI_ANSWER).encode()

    out = website.speed(["https://fog.example/"], key="k1", call=call)
    p = out["pages"][0]
    assert p["scores"] == {"performance": 42, "seo": 91} and p["numbers"]["lcp"] == "4.1 s"
    assert p["fixes"] == [{"title": "Eliminate render-blocking resources", "ms": 900}], "a passing audit and a tiny saving are left out"
    assert "strategy=mobile" in asked[0] and "category=seo" in asked[0] and "key=k1" in asked[0]
    assert out["sentence"] == "Lowest: performance 42/100 on https://fog.example/."


def test_page_speed_without_a_key_says_how_to_get_one_and_calls_nothing():
    with pytest.raises(ValueError, match="PageSpeed Insights API"):
        website.speed(["https://fog.example/"], key="", call=lambda *a, **k: pytest.fail("called Google without a key"))
    over = lambda *a, **k: (429, {}, b'{"error": {"message": "Quota exceeded ... limit \'Queries per day\' ... 0"}}')
    assert "API key" in website.speed(["https://fog.example/"], key="k", call=over)["pages"][0]["error"]



def test_the_description_on_a_website_has_no_hashtags_links_or_music_credits():
    from studio.website import plain_description

    text = "\n".join(["いらないもの：ポケットWi-Fi。", "・日が落ちると、フィールドは真っ暗。",
                      "24時間ライブ配信中：https://www.youtube.com/@cafekumo/live", 'Music: "Chill Lofi" by holizna (CC0)',
                      "#ワーケーション #デイキャンプ", "@cafekumo"])
    out = plain_description(text)
    assert out == "いらないもの：ポケットWi-Fi。 日が落ちると、フィールドは真っ暗。 24時間ライブ配信中"
    long = "A quiet field. " * 40
    assert len(plain_description(long)) <= 300 and plain_description(long).endswith(".")
