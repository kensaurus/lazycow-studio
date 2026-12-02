"""BL-252: YouTube metadata (tags within the cap, the other language, chapters YouTube shows, the link first)."""
from studio import vlog, youtube


def test_tags_are_counted_as_youtube_counts_them():
    assert youtube.tags_length(["camp", "tent"]) == 4 + 4 + 1, "a comma between"
    assert youtube.tags_length(["mountain camp"]) == 13 + 2, "a tag with a space counts its quotes"


def test_tags_fit_the_500_character_cap_and_keep_their_order():
    tags = ["#Camp", "camp", "a<b>", "x,y", ""] + [f"word{n:03d} long tag" for n in range(60)]
    out = youtube.fit_tags(tags)
    assert out[:3] == ["Camp", "ab", "xy"], "# < > and commas dropped; the same tag (case ignored) once"
    assert youtube.tags_length(out) <= 500 < youtube.tags_length(out + ["word999 long tag"])
    # a tag too long for what is left is skipped, a shorter one after it still goes in
    full = youtube.fit_tags(["a" * 100] * 1 + [f"b{n}" * 30 for n in range(4)] + ["c"])
    assert full[-1] == "c" and youtube.tags_length(full) <= 500


def test_chapters_count_only_when_youtube_would_show_them():
    ok = [{"at": 0}, {"at": 10}, {"at": 25}]
    assert youtube.chapters_ok(ok)
    assert not youtube.chapters_ok(ok[:2]), "fewer than three"
    assert not youtube.chapters_ok([{"at": 1}, {"at": 20}, {"at": 40}]), "the first not at 0:00"
    assert not youtube.chapters_ok([{"at": 0}, {"at": 9}, {"at": 40}]), "one shorter than 10 s"


def test_a_chapter_list_youtube_ignores_is_taken_out():
    desc = "Hook.\n\nChapters\n0:00 Intro\n0:05 Lions\n\nFilmed on our own phones."
    assert youtube.strip_chapters(desc) == "Hook.\n\nFilmed on our own phones."


def test_the_other_language_goes_in_as_a_localization():
    assert youtube.localizations("ja", {"title": "Morning fog over the field", "description": "Fog."}) == {
        "en": {"title": "Morning fog over the field", "description": "Fog."}}
    assert youtube.localizations("en", {"title": "朝霧の草原"}) == {"ja": {"title": "朝霧の草原", "description": "朝霧の草原"}}
    assert youtube.localizations("ja", {"title": "朝霧"}) == {}, "a second Japanese text is not a translation"
    assert youtube.localizations("ja", {}) == {}


def test_a_long_video_gets_the_project_link_first_on_its_own_channel_only(monkeypatch):
    from studio import brand

    monkeypatch.setattr(brand, "brand", lambda: {"link": "https://example.org/stay"})
    monkeypatch.setattr(youtube, "ACCOUNT", "main")
    out = youtube.link_first("Hook.\n\nMore.", "vlog-3")
    assert out.split("\n")[0] == "https://example.org/stay?utm_source=youtube&utm_medium=social&utm_campaign=vlog-3"
    assert youtube.link_first(out, "vlog-3") == out, "not twice"
    monkeypatch.setattr(youtube, "ACCOUNT", "a2")
    assert youtube.link_first("Hook.", "vlog-3") == "Hook.", "a personal channel is not the business's to advertise"
    monkeypatch.setattr(brand, "brand", lambda: {"link": ""})
    monkeypatch.setattr(youtube, "ACCOUNT", "main")
    assert youtube.link_first("Hook.", "vlog-3") == "Hook.", "no website, no line"


def test_a_short_goes_up_in_its_own_language_with_the_english_version(monkeypatch, tmp_path):
    folder = tmp_path / "youtube-shorts"
    folder.mkdir()
    (folder / "post.txt").write_text("TITLE: 朝霧の草原\n\nDESCRIPTION:\n朝の草原。", encoding="utf-8")
    monkeypatch.setattr(youtube, "_folder", lambda slug: folder)
    monkeypatch.setattr(youtube, "RANCH", False)
    monkeypatch.setattr(youtube, "_english", lambda slug: "Morning fog on the field.\nSecond line.")
    from studio import projects

    monkeypatch.setattr(projects, "load", lambda slug: {"tags": ["#camp", "#fog"]})
    m = youtube.metadata("fog-1")
    assert m["lang"] == "ja" and m["tags"] == ["camp", "fog"]
    assert m["localizations"]["en"]["title"] == "Morning fog on the field."
    assert m["localizations"]["en"]["description"].startswith("Morning fog on the field.\nSecond line.")


def test_a_trip_is_tagged_with_where_it_went_not_a_fixed_region():
    chapters = [{"day": "2026-01-01", "dayNo": 1, "atSec": 20, "title": "Lions", "place": "Serengeti"},
                {"day": "2026-01-02", "dayNo": 2, "atSec": 40, "title": "Fog", "place": "Ngorongoro"}]
    out = vlog.youtube_text({"title": "Part 1", "n": 1, "span": "2 days"}, chapters, 120.0, "Trip")
    assert "Serengeti" in out["tags"] and "Ngorongoro" in out["tags"]
    assert "safari" not in out["tags"] and "East Africa" not in out["tags"]
