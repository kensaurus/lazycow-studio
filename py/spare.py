"""
FILE: py/spare.py
PURPOSE: A Python that has started and loaded the outside libraries before anybody asks for something, so a short question
         (server/py.mjs) is answered about 0.35 s sooner. It answers one question and ends, like any other.
OVERVIEW: The first line on stdin says what to run: {"args": ["studio.wording", "report"], "env": {...}}; the rest of
          stdin is the module's own. No code of the studio is loaded ahead: a setting saved or a file changed since this
          process started is read afresh. When the studio ends, stdin closes and so does this.
DEPENDENCIES: Python stdlib; numpy and Pillow when they are there
USAGE: python -m spare   (started by server/py.mjs; STUDIO_SPARES=0 turns it off)
"""
from __future__ import annotations

import json
import os
import runpy
import sys


def load() -> None:
    """The libraries most questions need; one that is missing is the question's own business."""
    for name in ("concurrent.futures", "dataclasses", "hashlib", "sqlite3", "ssl", "subprocess", "urllib.request", "zoneinfo",
                 "numpy", "PIL.Image", "PIL.ImageDraw", "PIL.ImageFont"):
        try:
            __import__(name)
        except Exception:  # noqa: BLE001 - never a reason to answer nothing
            pass


def main() -> None:
    load()
    line = sys.stdin.buffer.readline()
    if not line.strip():
        return
    job = json.loads(line)
    os.environ.clear()
    os.environ.update({str(k): str(v) for k, v in job["env"].items()})
    sys.argv = list(job["args"])
    runpy.run_module(sys.argv[0], run_name="__main__", alter_sys=True)


if __name__ == "__main__":
    main()
