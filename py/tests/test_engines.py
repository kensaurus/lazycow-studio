"""Settings › General › Render engine (studio.engines, BL-242): Remotion, HyperFrames (the person's own composition) or both."""
import json

import pytest

from studio import engines

PROPS = {"shots9x16": [{"src": "mezz/r/00_t.mp4", "durationSec": 2.0, "push": 0.04}, {"src": "mezz/r/01_t.mp4", "durationSec": 1.5}],
         "shots16x9": [{"src": "mezz/r/00_w.mp4", "durationSec": 2.0}, {"src": "mezz/r/01_w.mp4", "durationSec": 1.5}],
         "beats": [{"kind": "hook", "ja": "持ちもの：\nテント。", "en": "Bring <a> tent", "startSec": 0, "endSec": 1.8},
                   {"kind": "end", "ja": "雲カフェ", "en": "", "startSec": 2.5, "endSec": 9.0}],
         "handle": "@fog"}


@pytest.fixture(autouse=True)
def own_files(tmp_path, monkeypatch):
    monkeypatch.setattr(engines, "SAVED", tmp_path / "render-engine.json")
    monkeypatch.setattr(engines, "ENGINE_DIR", tmp_path / "engine")
    return tmp_path


def test_remotion_is_the_default_and_hyperframes_needs_installing_first(own_files):
    assert engines.settings() == {"engine": "remotion", "template": ""}
    with pytest.raises(ValueError, match="Install HyperFrames"):
        engines.save("hyperframes")
    with pytest.raises(ValueError, match="engine: one of"):
        engines.save("blender")
    pkg = own_files / "engine" / "node_modules" / "hyperframes"
    pkg.mkdir(parents=True)
    (pkg / "package.json").write_text(json.dumps({"version": "0.10.7"}))
    assert engines.save("both")["engine"] == "both" and engines.status()["hyperframes"]["installed"] == "0.10.7"


def test_a_composition_folder_needs_the_scene_mark(own_files):
    bad = own_files / "mine"
    with pytest.raises(ValueError, match="There is no folder"):
        engines.save("remotion", str(bad))
    bad.mkdir()
    with pytest.raises(ValueError, match="not a HyperFrames design"):
        engines.save("remotion", str(bad))
    (bad / "index.html").write_text("<html></html>")
    with pytest.raises(ValueError, match="lazycow:scene"):
        engines.save("remotion", str(bad))
    (bad / "index.html").write_text(f"<html><body>{engines.MARK}</body></html>")
    assert engines.save("remotion", str(bad))["template"] == str(bad)


def test_the_scene_times_every_shot_back_to_back_and_every_line_inside_the_reel():
    out = engines.scene_html(PROPS, "9x16")
    assert 'data-duration="3.5"' in out and 'data-width="1080" data-height="1920"' in out
    assert 'src="media/mezz/r/00_t.mp4" data-start="0" data-duration="2"' in out
    assert 'src="media/mezz/r/01_t.mp4" data-start="2" data-duration="1.5"' in out and 'data-has-audio="true"' in out
    assert 'class="clip lc-line lc-hook" data-start="0" data-duration="1.8"' in out
    assert "持ちもの：<br>テント。" in out and "Bring &lt;a&gt; tent" in out, "line breaks kept, markup escaped"
    assert 'lc-end" data-start="2.5" data-duration="1"' in out and "@fog" in out, "the end card is cut at the reel's end"
    quiet = engines.scene_html(PROPS, "9x16", sounds=lambda src: not src.endswith("01_t.mp4"))
    assert quiet.count('data-has-audio="true"') == 1 and quiet.count(" muted ") == 1, "a shot with no sound track is muted"
    wide = engines.scene_html(PROPS, "16x9")
    assert "00_w.mp4" in wide and 'data-width="1920" data-height="1080"' in wide


def test_the_starter_composition_has_the_mark_and_loads_nothing_from_the_web():
    page = (engines.STARTER / "index.html").read_text(encoding="utf-8")
    assert engines.MARK in page and "http" not in page.split("<style>")[0].split("-->")[-1]


def test_both_makes_the_reel_with_remotion_and_a_hyperframes_copy_at_9x16(own_files, tmp_path, monkeypatch):
    raw = tmp_path / "raw_9x16.mp4"
    made = []
    rem = lambda: made.append("remotion") or True  # noqa: E731
    hf = lambda props, aspect, out: made.append(("hyperframes", aspect, out.name)) or True  # noqa: E731
    monkeypatch.setattr(engines, "settings", lambda: {"engine": "both", "template": ""})
    assert engines.render_story("9x16", tmp_path / "p.json", raw, rem, hf)
    assert made == ["remotion", ("hyperframes", "9x16", "raw_9x16_hyperframes.mp4")]
    made.clear()
    assert engines.render_story("16x9", tmp_path / "p.json", tmp_path / "raw_16x9.mp4", rem, hf) and made == ["remotion"]
    monkeypatch.setattr(engines, "settings", lambda: {"engine": "hyperframes", "template": ""})
    made.clear()
    assert engines.render_story("9x16", tmp_path / "p.json", raw, rem, hf) and made == [("hyperframes", "9x16", "raw_9x16.mp4")]
    failing = lambda props, aspect, out: False  # noqa: E731
    monkeypatch.setattr(engines, "settings", lambda: {"engine": "both", "template": ""})
    assert engines.render_story("9x16", tmp_path / "p.json", raw, rem, failing), "a failed copy never fails the reel"


def test_a_hyperframes_render_works_in_the_temp_folder_and_leaves_nothing_behind(tmp_path, monkeypatch):
    """The work folder links to the whole public folder: it must never outlive the render (or sit in a render folder,
    where a Drive copy would follow the link)."""
    import tempfile

    monkeypatch.setattr(tempfile, "tempdir", str(tmp_path))
    seen = {}

    def compose(props, aspect, work, template=None):
        (work / "media").mkdir(parents=True)  # stands in for the link
        seen["work"] = work
        return work

    def run(work, aspect, out):
        assert work.exists() and tmp_path in work.parents
        raise RuntimeError("the render failed")

    monkeypatch.setattr(engines, "compose", compose)
    monkeypatch.setattr(engines, "_run_render", run)
    with pytest.raises(RuntimeError):
        engines._hyperframes(tmp_path / "props.json", "9x16", tmp_path / "out" / "raw.mp4")
    assert not seen["work"].parent.exists(), "removed even when the render fails"
