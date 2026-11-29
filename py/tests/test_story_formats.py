"""Story formats (BL-185, shared/story-formats.json): 9:16 Stories made as photo post sets. Each format is complete, its
words pass the copy rules of the ranch and of a neutral project, its sticker zone sits inside Instagram's safe area and is
left for a sticker added by hand (the publishing API takes none), its frames are cut exactly, its Story video holds each
frame as long as the format says, and the ready folder says which sticker to add. The drawing is checked by eye."""
import json
import random
import subprocess

import pytest
from PIL import Image

from studio import stills
from studio.config import ROOT


def _spec_safe() -> dict:
    return json.loads((ROOT / "shared" / "spec.json").read_text(encoding="utf-8"))["formats"]["9x16"]["safe"]


def test_every_format_is_complete_and_its_sticker_zone_is_inside_the_safe_area():
    fm = stills.format_table()
    ids = [f["id"] for f in fm["formats"]]
    assert len(ids) == len(set(ids)) >= 7
    for fid in ("poll", "quiz", "sequence", "countdown"):
        assert fid in ids, fid
    z, safe = fm["zone"], _spec_safe()
    assert safe["x"] <= z["x"] and z["x"] + z["w"] <= safe["right"] and safe["y"] <= z["y"] and z["y"] + z["h"] <= safe["bottom"]
    for f in fm["formats"]:
        assert stills.FORMAT_RX.match(f["id"]) and f["en"] and f["ja"] and f["what"], f["id"]
        assert 1 <= f["frames"] <= 4, f"{f['id']}: a Story sequence stays short (tap-forward is near 90% by frame 5)"
        assert 1 <= f["photos"] <= 3
        assert len(f["holds"]) == f["frames"] and all(3 <= s <= 10 for s in f["holds"]), f["id"]
        assert all(1 <= n <= f["frames"] for n in f["zoneFrames"]), f["id"]
        # a sticker and a zone go together: a format with no sticker posts as it is, with no empty space
        assert bool(f["sticker"]) == bool(f["zoneFrames"]), f["id"]
        if f["sticker"]:
            assert f["sticker"]["kind"] and f["sticker"]["en"] and f["sticker"]["ja"]
            note = stills.sticker_note(f)
            assert "Instagram app" in note["en"] and "without" in note["en"] and "アプリ" in note["ja"]


def test_the_quiz_has_an_answer_frame_and_the_sequence_is_three_frames():
    quiz, seq = stills.story_format("quiz"), stills.story_format("sequence")
    assert quiz["frames"] == 2 and quiz["zoneFrames"] == [1], "the answer frame comes after the question, so it teaches without a sticker"
    assert seq["frames"] == 3 and seq["sticker"] is None
    assert stills.story_format("nope") is None and stills.story_format("../x") is None and stills.story_format(None) is None


def test_every_format_word_passes_the_projects_copy_rules():
    for f in stills.story_formats():
        bad = [(w, p) for w in stills.format_words(f) for p in stills.copy_problems(str(w))]
        assert not bad, f"{f['id']}: {bad}"


@pytest.fixture
def cafe(tmp_path, monkeypatch):
    """A neutral project made in the studio ("Cafe Kumo"): not the ranch."""
    from studio import brand

    monkeypatch.setattr(brand, "RANCH", False)
    monkeypatch.setattr(brand, "DATA", tmp_path)
    monkeypatch.setattr(brand, "BRAND_FILE", tmp_path / "brand.json")
    (tmp_path / "brand.json").write_text(json.dumps({"name": "Cafe Kumo", "nameEn": "Cafe Kumo", "tags": ["#cafekumo"]}), encoding="utf-8")
    return tmp_path


def test_a_neutral_project_gets_formats_with_no_place_and_no_number(cafe, ranch_words):
    text = json.dumps(stills.format_table(), ensure_ascii=False)
    assert not [w for w in ranch_words if w.lower() in text.lower()]
    for f in stills.story_formats():
        for w in stills.format_words(f):
            assert not stills.copy_problems(w), (f["id"], w)
            # no number a project would have to check; only the count of its own frames ("知っておきたい3つ")
            assert all(ch == str(f["frames"]) for ch in w if ch.isdigit()), f"{f['id']}: {w}"


def test_format_style_is_the_post_look_with_one_story_frame_per_panel():
    st = stills.format_style(stills.story_format("poll"))
    assert st == {"id": "story-poll", "en": "This or that (poll)", "ja": "どっち派？（投票）", "panels": 2, "photos": 2, "format": "poll"}


def test_make_refuses_an_unknown_format_before_it_touches_anything():
    with pytest.raises(ValueError, match="format: one of poll"):
        stills.make(1, format_id="sticker")


def test_story_frames_are_cut_exactly_9_16(tmp_path):
    still = Image.new("RGB", (stills.STORY_W * 3, stills.STORY_H), "#336")
    still.save(tmp_path / "still.png")
    names = stills.slice_slides(tmp_path / "still.png", tmp_path, 3, stills.STORY_W, stills.STORY_H)
    assert names == ["slide-01.jpg", "slide-02.jpg", "slide-03.jpg"]
    for n in names:
        with Image.open(tmp_path / n) as im:
            assert im.size == (1080, 1920)
    with pytest.raises(ValueError):
        stills.slice_slides(tmp_path / "still.png", tmp_path, 2, stills.STORY_W, stills.STORY_H)


def test_the_guide_marks_the_zone_and_leaves_the_rest_of_the_frame_alone(tmp_path):
    frame = tmp_path / "slide-01.jpg"
    Image.new("RGB", (1080, 1920), (20, 20, 20)).save(frame, quality=95)
    zone = stills.format_table()["zone"]
    stills.draw_guide(frame, tmp_path / "guide-01.jpg", zone, stills.guide_label(stills.story_format("poll")))
    with Image.open(tmp_path / "guide-01.jpg") as g, Image.open(frame) as f:
        assert g.size == f.size
        inside = g.crop((zone["x"], zone["y"], zone["x"] + zone["w"], zone["y"] + zone["h"])).convert("L")
        assert inside.getextrema()[1] > 200, "the dashed outline and the label are drawn"
        outside = g.crop((0, 0, 1080, zone["y"] - 20)).convert("L")
        assert outside.getextrema()[1] < 60, "nothing is drawn outside the zone"
    assert stills.guide_label(stills.story_format("quiz")) == "クイズスタンプ · QUIZ"


def _format_set(out, fmt="poll", sid="1129-120000-01-story-poll-views"):
    f = stills.story_format(fmt)
    d = out / sid
    d.mkdir(parents=True)
    slides = []
    for k in range(f["frames"]):
        Image.new("RGB", (stills.STORY_W, stills.STORY_H), ("#c84", "#48c", "#8c4")[k % 3]).save(d / f"slide-{k + 1:02d}.jpg")
        slides.append(f"slide-{k + 1:02d}.jpg")
    (d / "story.jpg").write_bytes((d / "slide-01.jpg").read_bytes())
    guides = []
    for n in f["zoneFrames"]:
        (d / f"guide-{n:02d}.jpg").write_bytes((d / slides[n - 1]).read_bytes())
        guides.append(f"guide-{n:02d}.jpg")
    meta = {"id": d.name, "style": f"story-{fmt}", "theme": "views", "styleJa": f["ja"], "styleEn": f["en"], "themeJa": "景色", "themeEn": "Views",
            "slides": slides, "story": "story.jpg", "guides": guides, "format": fmt, "sticker": stills.sticker_note(f),
            "captions": {"instagram": "ig", "facebook": "fb", "threads": "th", "x": "x", "bluesky": "b"}}
    (d / "meta.json").write_text(json.dumps(meta, ensure_ascii=False), encoding="utf-8")
    return d


def test_a_format_story_video_is_its_frames_full_screen_each_held_as_the_format_says(tmp_path, monkeypatch):
    from studio.config import ffmpeg_bin, ffprobe_bin

    monkeypatch.setattr(stills, "OUT", tmp_path)
    d = _format_set(tmp_path)
    video = stills.story_video(d.name)
    probe = subprocess.run([str(ffprobe_bin()), "-v", "error", "-show_entries", "stream=codec_type,width,height:format=duration",
                            "-of", "json", str(video)], capture_output=True, text=True, check=True)
    info = json.loads(probe.stdout)
    v = next(s for s in info["streams"] if s["codec_type"] == "video")
    assert (v["width"], v["height"]) == (1080, 1920)
    held = sum(stills.story_format("poll")["holds"])
    assert held - 1.0 <= float(info["format"]["duration"]) <= held + 0.6  # 5 s + 4 s, less the slide between them
    # the first frame of the video is the first frame itself (not a card on a blurred background)
    frame = tmp_path / "f.png"
    subprocess.run([str(ffmpeg_bin()), "-y", "-v", "error", "-i", str(video), "-frames:v", "1", str(frame)], check=True)
    with Image.open(frame) as im:
        r, g, b = im.convert("RGB").getpixel((40, 40))
        assert abs(r - 0xcc) < 20 and abs(g - 0x88) < 20 and abs(b - 0x44) < 20


def test_a_single_frame_format_makes_a_video_too(tmp_path, monkeypatch):
    monkeypatch.setattr(stills, "OUT", tmp_path)
    d = _format_set(tmp_path, "slider", "1129-120000-02-story-slider-views")
    assert stills.story_video(d.name).is_file()


def test_the_ready_folder_has_the_frames_the_guides_and_the_sticker_to_add(tmp_path, monkeypatch):
    from studio import config

    out, ready = tmp_path / "stills", tmp_path / "ready"
    monkeypatch.setattr(stills, "OUT", out)
    monkeypatch.setattr(config, "READY", ready)
    d = _format_set(out, "quiz", "1129-120000-03-story-quiz-views")
    r = stills.approve(d.name)
    dest = next(ready.iterdir())
    names = sorted(p.name for p in dest.iterdir())
    assert {"slide-01.jpg", "slide-02.jpg", "story.jpg", "guide-01.jpg", "README.txt"} <= set(names)
    assert r["files"] == len(names)
    readme = (dest / "README.txt").read_text(encoding="utf-8")
    assert "Quiz sticker" in readme and "クイズスタンプ" in readme and "Instagram app" in readme
    # a format with no sticker says there is nothing to add
    d2 = _format_set(out, "sequence", "1129-120000-04-story-sequence-views")
    stills.approve(d2.name)
    readme2 = next(p for p in ready.iterdir() if p.name.endswith(d2.name)) / "README.txt"
    assert "Nothing to add" in readme2.read_text(encoding="utf-8")


def test_a_set_files_route_serves_its_guides_and_nothing_else_new(tmp_path, monkeypatch):
    monkeypatch.setattr(stills, "OUT", tmp_path)
    d = _format_set(tmp_path)
    assert stills.file_path(d.name, "guide-01.jpg") == d / "guide-01.jpg"
    assert stills.file_path(d.name, "guide-1.jpg") is None and stills.file_path(d.name, "../guide-01.jpg") is None


def test_formats_rotate_subjects_like_carousels():
    plan = stills._plan(4, None, None, random.Random(3), stills.themes())
    themes = [th["id"] for _, th in plan]
    assert all(a != b for a, b in zip(themes, themes[1:]))


def test_a_one_photo_format_is_drawn_from_one_photo_and_a_carousel_still_needs_two():
    """29 Nov review: the old rule (at least two photos) skipped every quiz, slider, countdown and Add Yours set."""
    for fid in ("quiz", "slider", "countdown", "addyours"):
        st = stills.format_style(stills.story_format(fid))
        assert stills.enough_photos(st, 1) and not stills.enough_photos(st, 0), fid
    poll = stills.format_style(stills.story_format("poll"))
    assert stills.enough_photos(poll, 2) and not stills.enough_photos(poll, 1)
    pano = next(x for x in stills.styles() if x["id"] == "pano")
    assert not stills.enough_photos(pano, 1) and stills.enough_photos(pano, 2)
    big = max(stills.styles(), key=lambda x: x["photos"])
    assert not stills.enough_photos(big, big["photos"] // 2 - 1) and stills.enough_photos(big, big["photos"] // 2)
