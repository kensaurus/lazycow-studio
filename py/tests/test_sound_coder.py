"""Every place that encodes sound names the fast coder: ffmpeg's usual one never finished on some real recordings."""
import re

from studio.config import ROOT


def test_every_aac_encode_names_the_fast_coder():
    files = [*(ROOT / "py" / "studio").rglob("*.py"), *(ROOT / "server").glob("*.mjs"), *(ROOT / "scripts").glob("*.mjs")]
    found = [(f, m) for f in files for m in re.finditer(r'"-c:a",\s*"aac"(,\s*"-aac_coder",\s*"fast")?', f.read_text(encoding="utf-8"))]
    assert found
    assert [f.name for f, m in found if not m[1]] == []
