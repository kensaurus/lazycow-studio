"""
FILE: py/studio/phrases.py
PURPOSE: A search phrase as the picture model sees it, kept on disk. The themes ask the same phrases for ever, and working
         them out again after each start of the studio cost about 14 s (loading a model and running it 20 times), in which
         no page got an answer.
OVERVIEW: kept(model, phrase, make) -> the vector: from DATA/phrases when it is there, else make() and written down. One
          small file for each phrase, named by a hash of the model and the phrase. At most MOST files: phrases a person
          types once must not fill the folder. The folder can be deleted at any time.
DEPENDENCIES: numpy; studio.config (DATA)
USAGE: from studio.phrases import kept
"""
from __future__ import annotations

import hashlib
import json
import os
from pathlib import Path
from typing import Callable

import numpy as np

from studio import config

MOST = 3000


def _file(model: str, phrase: str) -> Path:
    name = hashlib.sha256(json.dumps([model, phrase]).encode("utf-8")).hexdigest()[:32]
    return config.DATA / "phrases" / f"{name}.npy"


def kept(model: str, phrase: str, make: Callable[[], np.ndarray]) -> np.ndarray:
    f = _file(model, phrase)
    try:
        v = np.load(f, allow_pickle=False)
        if v.ndim == 1 and v.size and np.isfinite(v).all():
            return v
    except (OSError, ValueError, EOFError):
        pass  # not there, or half written by a power cut: worked out again
    v = np.asarray(make())
    try:
        f.parent.mkdir(parents=True, exist_ok=True)
        if sum(1 for _ in os.scandir(f.parent)) < MOST:
            part = f.with_suffix(f".{os.getpid()}.part")
            with open(part, "wb") as out:
                np.save(out, v, allow_pickle=False)
            os.replace(part, f)
    except OSError:
        pass  # a full disk costs time, not the answer
    return v
