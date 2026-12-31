"""
FILE: py/studio/scissors.py
PURPOSE: The outline along which scissors would cut the main thing out of a picture, and how sure that cut is.
OVERVIEW: outline() learns the background from the rim of the picture, takes what differs from it near the middle, lets
          GrabCut settle the edge, and gives the edge as points (shares of the picture), few enough to look cut by hand.
          sure() is 0 to 1: one whole thing, a real edge, a colour of its own, not running out of the frame.
          When nothing can be cut, round_print() gives a round print instead, so a film never shows a broken shape.
DEPENDENCIES: opencv, numpy. No model and no download: it works on any computer the studio runs on.
NOTES: The same picture always gives the same points. Used by studio.trick for the set "collage"; drawn by src/trick/Collage.tsx.
"""
from __future__ import annotations

from functools import lru_cache
from pathlib import Path

import cv2
import numpy as np

SIDE = 240  # pixels of the longer side it is cut at: scissors do not follow hairs
SURE = 0.7  # from here on a cut is shown; under it the picture is a round print


def outline(img: np.ndarray | None) -> tuple[list[list[float]], float] | None:
    """(the points of the edge, how sure it is) of the main thing in a BGR picture; None when nothing stands out."""
    if img is None or min(img.shape[:2]) < 40:
        return None
    k = SIDE / max(img.shape[:2])
    small = cv2.resize(img, None, fx=k, fy=k, interpolation=cv2.INTER_AREA if k < 1 else cv2.INTER_LINEAR)
    h, w = small.shape[:2]
    lab = cv2.cvtColor(small, cv2.COLOR_BGR2LAB).astype(np.float32)
    soft, b = cv2.GaussianBlur(lab, (0, 0), 1.6), max(4, round(0.06 * min(h, w)))
    rim = np.concatenate([soft[:b].reshape(-1, 3), soft[:, :b].reshape(-1, 3), soft[:, -b:].reshape(-1, 3)])[::5]
    behind = _four(rim)
    far = np.min(np.stack([np.linalg.norm(soft - c, axis=2) for c in behind]), 0)
    yy, xx = np.mgrid[0:h, 0:w]
    stands_out = far / (np.percentile(far, 97) + 1e-3) * np.exp(-(((xx / w - 0.5) / 0.32) ** 2 + ((yy / h - 0.52) / 0.34) ** 2))
    if np.percentile(far, 97) < 6:
        return None  # one flat colour, or a picture that is the same all over
    mask, e = np.full((h, w), cv2.GC_PR_BGD, np.uint8), max(2, round(0.02 * min(h, w)))
    mask[stands_out > 0.32], mask[stands_out > 0.72] = cv2.GC_PR_FGD, cv2.GC_FGD
    mask[:e] = mask[-e:] = cv2.GC_BGD
    mask[:, :e] = mask[:, -e:] = cv2.GC_BGD
    if (mask == cv2.GC_FGD).sum() < 40:
        return None
    try:
        cv2.setRNGSeed(1)
        cv2.grabCut(small, mask, None, np.zeros((1, 65)), np.zeros((1, 65)), 4, cv2.GC_INIT_WITH_MASK)
    except cv2.error:
        return None
    inside = np.isin(mask, (cv2.GC_FGD, cv2.GC_PR_FGD)).astype(np.uint8)
    inside = cv2.morphologyEx(cv2.morphologyEx(inside, cv2.MORPH_OPEN, np.ones((4, 4), np.uint8)), cv2.MORPH_CLOSE, np.ones((9, 9), np.uint8))
    found, _ = cv2.findContours(inside, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)
    if not found:
        return None
    edge = max(found, key=cv2.contourArea)
    if cv2.contourArea(edge) < 0.02 * h * w:
        return None
    solid = cv2.contourArea(edge) / max(1.0, cv2.contourArea(cv2.convexHull(edge)))
    points = cv2.approxPolyDP(cv2.convexHull(edge) if solid > 0.93 else edge, 0.007 * cv2.arcLength(edge, True), True)[:, 0]
    if len(points) < 3:
        return None
    return [[round(float(x) / w, 4), round(float(y) / h, 4)] for x, y in points], sure(lab, edge, solid, int(inside.sum()), e)


def _four(colours: np.ndarray) -> np.ndarray:
    """The four colours a rim is made of (fewer when it has fewer), always the same ones for the same rim."""
    if len(np.unique(colours, axis=0)) < 5:
        return np.unique(colours, axis=0)
    cv2.setRNGSeed(1)
    return cv2.kmeans(colours, 4, None, (cv2.TERM_CRITERIA_EPS + cv2.TERM_CRITERIA_MAX_ITER, 20, 1.0), 2, cv2.KMEANS_PP_CENTERS)[2]


def sure(lab: np.ndarray, edge: np.ndarray, solid: float, all_inside: int, rim: int) -> float:
    """0 to 1. 0 for what cannot be one thing: in pieces, nearly nothing, nearly everything, or running out of the picture."""
    h, w = lab.shape[:2]
    area, p = cv2.contourArea(edge), edge[:, 0]
    at_rim = ((p[:, 0] <= rim + 1) | (p[:, 0] >= w - rim - 2) | (p[:, 1] <= rim + 1) | (p[:, 1] >= h - rim - 2)).mean()
    if not 0.08 < area / (h * w) < 0.72 or area / max(1, all_inside) < 0.8 or solid < 0.68 or at_rim > 0.12:
        return 0.0
    one = np.zeros((h, w), np.uint8)
    cv2.drawContours(one, [edge], -1, 1, -1)
    outer, inner = cv2.dilate(one, np.ones((7, 7))) - one, one - cv2.erode(one, np.ones((7, 7)))
    light = cv2.GaussianBlur(lab[:, :, 0], (0, 0), 1)
    step = cv2.magnitude(cv2.Sobel(light, cv2.CV_32F, 1, 0), cv2.Sobel(light, cv2.CV_32F, 0, 1))
    real = float((cv2.dilate(step, np.ones((3, 3)))[p[:, 1], p[:, 0]] > np.percentile(step, 75)).mean())
    apart = float(np.linalg.norm(lab[outer > 0].mean(0) - lab[inner > 0].mean(0))) if outer.any() and inner.any() else 0.0
    return round(0.3 * solid + 0.4 * real + 0.3 * min(1.0, apart / 35), 3)


def round_print() -> list[list[float]]:
    """A round print cut by hand: what a picture is shown as when nothing in it can be cut out."""
    turn = np.linspace(0, 2 * np.pi, 22, endpoint=False)
    return [[round(0.5 + r * float(np.cos(a)), 4), round(0.5 + r * float(np.sin(a)), 4)] for a, r in zip(turn, 0.46 + 0.012 * np.sin(turn * 5 + 1))]


@lru_cache(maxsize=1024)
def _of_file(path: str, stamp: float, box: tuple[int, int, int, int] | None) -> tuple[list[list[float]], float] | None:
    img = cv2.imdecode(np.fromfile(path, np.uint8), cv2.IMREAD_COLOR)
    if img is not None and box:
        left, top, w, h = box
        img = img[top:top + h, left:left + w]
    return outline(img)


def of_file(path: str | Path | None, box: tuple[int, int, int, int] | None = None) -> tuple[list[list[float]], float] | None:
    """outline() of a picture file, or of a piece of it (left, top, width, height in pixels). None: no such file, or nothing to cut."""
    try:
        return _of_file(str(path), Path(str(path)).stat().st_mtime, box) if path else None
    except (OSError, cv2.error):
        return None


def shape_of(path: str | Path | None, box: tuple[int, int, int, int] | None = None) -> list[list[float]]:
    """The points this picture is cut along in a film: its main thing when the cut is sure, else a round print."""
    got = of_file(path, box)
    return got[0] if got and got[1] >= SURE else round_print()
