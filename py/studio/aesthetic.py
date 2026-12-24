"""
FILE: py/studio/aesthetic.py
PURPOSE: How good a frame looks, 1-10, from the CLIP embedding the library already stores.
OVERVIEW: The LAION aesthetic predictor (v1, MIT): one linear layer on an L2-normalised
          OpenAI CLIP ViT-B/32 image embedding, trained on human ratings of photos (SAC,
          LAION-Logos, AVA). The library uses the same CLIP weights, so scoring a clip is one
          dot product: no new model run, no network call once the 3 KB head is on disk.
DEPENDENCIES: numpy, torch (to read the .pth once; a plain copy serves after that), <data>/bin/sa_0_4_vit_b_32_linear.pth
              from github.com/LAION-AI/aesthetic-predictor
USAGE: score(emb) -> float | None. studio.library puts it on each item as "aesthetic";
       studio.assemble nudges the pick by at most +-0.02 (the size of the "recent" nudge).
NOTES: A nudge, never a gate: the predictor was trained on photos people liked online, so it
       favours tidy, saturated pictures and can undervalue a raw ranch moment. Missing head:
       score() returns None and nothing changes.
"""
from __future__ import annotations

import os
from pathlib import Path

import numpy as np

from studio.config import DATA

HEAD = DATA / "bin" / "sa_0_4_vit_b_32_linear.pth"
URL = "https://github.com/LAION-AI/aesthetic-predictor/raw/814214009feff106add4bb983807704ccdd5a0db/sa_0_4_vit_b_32_linear.pth"
WEIGHT = 0.01  # rank nudge per point away from 5, capped at 2 points
_W: tuple[np.ndarray, float] | None = None
_MISSING = False


def _head() -> tuple[np.ndarray, float] | None:
    global _W, _MISSING
    if _W is not None or _MISSING:
        return _W
    from studio.config import TOOLS

    # A project made in the studio has its own data folder and never had the head (a trip project scored every picture
    # a flat 4.5, 13 Nov). Look beside the shared tools too, then fetch it once (3 KB).
    found = next((p for p in (HEAD, TOOLS / HEAD.name) if p.exists()), None)
    if found is None and os.environ.get("STUDIO_AESTHETIC_FETCH", "1") != "0":  # tests switch the download off
        try:
            fetch()
            found = HEAD if HEAD.exists() else None
        except Exception:  # noqa: BLE001 - offline: no aesthetic score, nothing else changes
            found = None
    if found is None:
        _MISSING = True
        return None
    _W = _plain(found)
    return _W


def _plain(head: Path) -> tuple[np.ndarray, float]:
    """The head's 513 numbers, from a plain copy in <data>/bin once torch has read it: importing torch only for this was
    3 s of the first page after every start (25 Dec 2026)."""
    copy = DATA / "bin" / f"{head.stem}.npy"
    try:
        if copy.stat().st_mtime >= head.stat().st_mtime:
            w = np.load(copy, allow_pickle=False)
            if w.dtype == np.float32 and w.ndim == 1 and w.size > 1 and np.isfinite(w).all():
                return w[:-1], float(w[-1])
    except (OSError, ValueError, EOFError):
        pass  # no copy yet, or a damaged one: torch reads the head and it is written again
    import torch

    state = torch.load(str(head), map_location="cpu", weights_only=True)
    w = np.concatenate([state[k].numpy().reshape(-1)[:n].astype("float32") for k, n in (("weight", None), ("bias", 1))])
    try:
        copy.parent.mkdir(parents=True, exist_ok=True)
        part = copy.with_suffix(f".{os.getpid()}.part")
        with open(part, "wb") as out:
            np.save(out, w, allow_pickle=False)
        os.replace(part, copy)
    except OSError:
        pass
    return w[:-1], float(w[-1])


def score(emb: np.ndarray | None) -> float | None:
    head = _head()
    if head is None or emb is None or emb.shape[-1] != head[0].shape[0]:
        return None
    v = emb / (np.linalg.norm(emb) + 1e-8)
    return float(v @ head[0] + head[1])


def nudge(aes: float | None) -> float:
    """Rank change for a clip: +-0.01 per point from a middling 5, at most +-0.02."""
    if aes is None:
        return 0.0
    return WEIGHT * max(-2.0, min(2.0, aes - 5.0))


def fetch() -> bool:
    """Download the head once (3 KB). Kept beside the other local models in <data>/bin."""
    from studio.natural_voice import fetch as take

    take(URL, HEAD, 3047, "c7b14cead230694acc7b9447974d3cad78003c72da032e402a303b6c2429e85f", lambda n: None)
    return HEAD.exists()
