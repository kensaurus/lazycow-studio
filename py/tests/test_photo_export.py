"""A photo set in another size, to download (studio.stills.export, BL-079): Xiaohongshu's 3:4 keeps the whole slide, Nap
camp's 3:2 is the set's plain photos with nothing written in the file. Nothing is posted."""
import json
import zipfile

import pytest
from PIL import Image

from studio import stills

SID = "0101-090000-01-contact-autumn"


@pytest.fixture
def made(tmp_path, monkeypatch):
    monkeypatch.setattr(stills, "OUT", tmp_path)
    photos = {}
    monkeypatch.setattr(stills, "_photo_path", lambda a: photos.get(a))

    def make(**more):
        folder = tmp_path / SID
        folder.mkdir()
        im = Image.new("RGB", (1080, 1350), (240, 240, 240))
        im.paste((200, 0, 0), (0, 0, 1080, 30)); im.paste((0, 0, 200), (0, 1320, 1080, 1350)); im.paste((0, 0, 0), (200, 1290, 800, 1315))
        for n in ("slide-01.jpg", "slide-02.jpg"):
            im.save(folder / n, quality=95)
        meta = {"id": SID, "slides": ["slide-01.jpg", "slide-02.jpg"], "story": "story.jpg", "photos": [], **more}
        (folder / "meta.json").write_text(json.dumps(meta), encoding="utf-8")
        return folder
    make.photos = photos
    return make


def _near(a, b):
    return all(abs(x - y) < 14 for x, y in zip(a, b))


def test_xiaohongshu_is_3_to_4_with_the_whole_slide_and_its_own_edge_around_it(made):
    folder = made()
    out = stills.export(SID, "xiaohongshu")
    assert out["files"] == ["xiaohongshu-01.jpg", "xiaohongshu-02.jpg"] and zipfile.ZipFile(folder / out["zip"]).namelist() == out["files"]
    with Image.open(folder / "xiaohongshu-01.jpg") as im, Image.open(folder / "slide-01.jpg") as slide:
        assert im.size == (1080, 1440)
        for y in (15, 200, 700, 1300, 1335):  # nothing of the slide is cut or squeezed
            assert _near(im.getpixel((540, y + 45)), slide.getpixel((540, y))), y
        assert _near(im.getpixel((540, 10)), (200, 0, 0)) and _near(im.getpixel((540, 1430)), (0, 0, 200)), "the edge goes on; the line near it is not repeated"


def test_nap_camp_gets_the_plain_photos_around_their_subject_and_says_what_is_left_out(made, tmp_path):
    big = Image.new("RGB", (3000, 4000), "white")
    big.paste((0, 160, 0), (1400, 3300, 1600, 3500))
    exif = Image.Exif(); exif[0x010F] = "PhoneMaker"; exif.get_ifd(0x8825)[1] = "N"
    big.save(tmp_path / "big.jpg", exif=exif)
    Image.new("RGB", (1500, 1000), "blue").save(tmp_path / "mid.jpg")
    Image.new("RGB", (1000, 4000), "red").save(tmp_path / "small.jpg")
    made.photos.update({1: tmp_path / "big.jpg", 2: tmp_path / "mid.jpg", 3: tmp_path / "small.jpg"})
    p = lambda a, fy=0.5: {"asset": a, "fx": 0.5, "fy": fy}  # noqa: E731
    folder = made(format="poll", photos=[p(1, 0.85), p(1, 0.85), p(2), p(3), p(4)])
    out = stills.export(SID, "nap-camp")
    assert len(out["files"]) == 2 and out["small"] == 1 and out["missing"] == 1, "a photo used twice comes once"
    with Image.open(folder / "nap-camp-01.jpg") as im:
        assert im.size == (1920, 1280) and not im.getexif()
        greens = [y for y in range(0, 1280, 8) if im.getpixel((960, y))[0] < 90]
        assert greens and 500 < sum(greens) / len(greens) < 900, "the subject is near the middle"
    with Image.open(folder / "nap-camp-02.jpg") as im:
        assert im.size == (1500, 1000), "never larger than the photo is"
    assert all((folder / f).stat().st_size <= 5_000_000 for f in out["files"])
    assert not (folder / "_whole.jpg").exists()
    made.photos.clear()
    with pytest.raises(ValueError, match="not on this computer now"):
        stills.export(SID, "nap-camp")


def test_a_story_has_no_3_to_4_and_an_unknown_size_is_refused(made):
    made(format="poll")
    with pytest.raises(ValueError, match="only a carousel"):
        stills.export(SID, "xiaohongshu")
    with pytest.raises(ValueError, match="size: one of"):
        stills.export(SID, "../x")


def test_the_page_the_route_the_tool_and_the_command_know_the_same_sizes():
    from studio.config import ROOT
    for f in ("server/routes/stills.mjs", "server/mcp.mjs", "server/ui/js/04-photos.js", "docs/openapi.yaml"):
        text = (ROOT / f).read_text(encoding="utf-8")
        assert all(z in text for z in stills.EXPORTS), f
