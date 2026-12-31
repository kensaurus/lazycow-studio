"""FILE: py/tests/test_empty_settings.py
PURPOSE: A folder setting left empty in .env means "the usual place", never the folder the program runs in.
OVERVIEW: .env.example ships STUDIO_PROJECTS=, STUDIO_READY= and STUDIO_DRAFTS= empty. An empty name read as a folder is
          the current one, so a new install took package.json for a reel (31 Dec 2026).
"""
import json
import os
import subprocess
import sys
from pathlib import Path

PY = Path(__file__).resolve().parents[1]
NAMES = ("STUDIO_DATA", "STUDIO_SOURCE", "STUDIO_PROJECTS", "STUDIO_READY", "STUDIO_TOOLS", "STUDIO_DRAFTS")
ASK = ("import json; from studio import config as c, reels, research; "
       "print(json.dumps([str(p) for p in (c.DATA, c.SOURCE, c.PROJECTS, c.READY, c.TOOLS, reels.DRAFTS)]))")


def folders(tmp_path: Path, **env: str) -> list[str]:
    own = tmp_path / "own"  # no .env here, so this computer's own settings stay out of it
    own.mkdir(exist_ok=True)
    clean = {k: v for k, v in os.environ.items() if k not in NAMES}
    out = subprocess.run([sys.executable, "-X", "utf8", "-c", ASK], cwd=tmp_path, capture_output=True, encoding="utf-8", timeout=120,
                         env={**clean, "PYTHONPATH": str(PY), "STUDIO_OWN_DIR": str(own), "STUDIO_RANCH": "0", **env})
    assert out.returncode == 0, out.stderr
    return json.loads(out.stdout.strip().splitlines()[-1])


def test_an_empty_folder_setting_is_the_usual_place(tmp_path):
    data = str(tmp_path / "data")
    usual = folders(tmp_path, STUDIO_DATA=data)
    empty = folders(tmp_path, STUDIO_DATA=data, **{n: "" for n in NAMES if n != "STUDIO_DATA"})
    assert empty == usual
    assert "." not in empty and all(p.startswith(data) for p in empty)


def test_an_empty_one_from_the_shell_does_not_hide_the_one_in_env(tmp_path):
    (tmp_path / "own").mkdir()
    (tmp_path / "own" / ".env").write_text(f"STUDIO_PROJECTS={tmp_path / 'mine'}\n", encoding="utf-8")
    assert folders(tmp_path, STUDIO_DATA=str(tmp_path / "data"), STUDIO_PROJECTS="")[2] == str(tmp_path / "mine"), "as server/review.mjs reads it"


def test_an_empty_data_folder_is_the_usual_one_too(tmp_path):
    got = folders(tmp_path, STUDIO_DATA="")
    assert got[0] == str(PY.parent / "data")
