"""
FILE: py/studio/crafts.py
PURPOSE: One picture of a thing, made again in another art style: comic, pixel, print (a woodblock print) or fold (folded
         paper). "paper" is the photo as it is.
OVERVIEW: make(picture, points, craft) gives (picture, points): the points are the thing's outline (studio.scissors); pixel
          art gets an outline that follows its blocks. Colours come from the photo itself, so a yellow thing stays yellow.
DEPENDENCIES: opencv, numpy. No model and no download.
NOTES: The same picture always gives the same result. src/trick/crafts.tsx draws the world round it, under the same names.
"""
from __future__ import annotations

import cv2
import numpy as np

VERSION = 1  # one more when a style is drawn differently: pictures kept from before are then made again
SIDE = 1000  # every picture is worked on, and given back, at this size
BLOCKS = 62  # pixel art: so many blocks across
# The pigments of the prints: indigo, blue, pale blue, grey green, ochre, vermilion, madder, green, straw, paper, grey (BGR).
PIGMENTS = np.array([[58, 40, 28], [128, 84, 38], [176, 140, 84], [205, 196, 170], [52, 150, 216], [58, 84, 200], [70, 60, 140], [92, 122, 86], [128, 172, 206],
                     [196, 222, 236], [120, 130, 136]], np.uint8)
DITHER = np.array([[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]], np.float32) / 16 - 0.5


def _lab(img: np.ndarray) -> np.ndarray:
    return cv2.cvtColor(img, cv2.COLOR_BGR2LAB).astype(np.float32)


def _bgr(lab: np.ndarray) -> np.ndarray:
    return cv2.cvtColor(np.clip(lab, 0, 255).astype(np.uint8), cv2.COLOR_LAB2BGR)


def _flat(img: np.ndarray, rounds: int) -> np.ndarray:
    """Without its small grain, its edges kept: a drawing has none of the first and lives on the second."""
    s = cv2.resize(img, (SIDE // 2, SIDE // 2), interpolation=cv2.INTER_AREA)
    for _ in range(rounds):
        s = cv2.bilateralFilter(s, 9, 45, 9)
    return cv2.resize(s, (SIDE, SIDE), interpolation=cv2.INTER_CUBIC)


def _rich(img: np.ndarray, colour: float, contrast: float) -> np.ndarray:
    h = cv2.cvtColor(img, cv2.COLOR_BGR2HSV).astype(np.float32)
    h[..., 1] = np.clip(h[..., 1] * colour, 0, 255)
    h[..., 2] = np.clip((h[..., 2] - 128) * contrast + 136, 0, 255)
    return cv2.cvtColor(h.astype(np.uint8), cv2.COLOR_HSV2BGR)


def _lines(img: np.ndarray, wide: float, least: float) -> np.ndarray:
    """0 to 1: where a pen would draw a line, which is where it is darker than what is round it."""
    g = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY).astype(np.float32) / 255
    return np.clip((cv2.GaussianBlur(g, (0, 0), wide * 2.2) - cv2.GaussianBlur(g, (0, 0), wide) - least) / least, 0, 1)[..., None]


def _colours(lab: np.ndarray, many: int) -> np.ndarray:
    """The few colours these points are made of (fewer when there are fewer), always the same ones."""
    own = np.unique(lab, axis=0)
    if len(own) <= many:
        return own
    cv2.setRNGSeed(1)
    return cv2.kmeans(lab, many, None, (cv2.TERM_CRITERIA_EPS + cv2.TERM_CRITERIA_MAX_ITER, 25, 1.0), 2, cv2.KMEANS_PP_CENTERS)[2]


def _nearest(lab: np.ndarray, colours: np.ndarray) -> np.ndarray:
    return np.stack([((lab - c) ** 2).sum(-1) for c in colours]).argmin(0)


def comic(img: np.ndarray, inside: np.ndarray) -> np.ndarray:
    lab = _lab(_rich(_flat(img, 4), 1.7, 1.0))
    light = lab[..., 0] / 255
    low, high = np.percentile(light[inside], (2, 97))
    light = np.clip((light - low) / max(0.05, high - low), 0, 1)
    lab[..., 0] = 70 + 165 * np.select([light > 0.62, light > 0.3], [1.0, 0.74], 0.46)  # three tones, as a comic has
    out = _bgr(lab).astype(np.float32)
    yy, xx = np.mgrid[0:SIDE, 0:SIDE]
    u, v = (xx + yy) / 15.0, (xx - yy) / 15.0
    out[(np.hypot(u % 1 - 0.5, v % 1 - 0.5) < 0.36) & (light < 0.52) & (light > 0.3)] *= 0.66
    ink = _lines(_flat(img, 2), 2.6, 0.014)
    return out * (1 - ink) + np.array([24, 14, 18]) * ink


def print_(img: np.ndarray, inside: np.ndarray) -> np.ndarray:
    lab = _lab(_rich(_flat(img, 5), 1.35, 1.15))
    found = _colours(lab[inside][::97], 6)
    pigment = (((found[:, None] - _lab(PIGMENTS[None])[0][None]) * np.array([0.7, 1.5, 1.5])) ** 2).sum(2).argmin(1)  # the hue counts more than the light
    out = PIGMENTS[pigment[cv2.medianBlur(_nearest(lab, found).astype(np.uint8), 13)]].astype(np.float32)
    grain = cv2.GaussianBlur(np.random.default_rng(2).normal(0, 1, (SIDE, SIDE)).astype(np.float32), (0, 0), sigmaX=40, sigmaY=1.2)
    ink = _lines(_flat(img, 3), 3.2, 0.013) * 0.92
    return (out + grain[..., None] / grain.std() * 7) * (1 - ink) + np.array([46, 30, 22]) * ink


def fold(img: np.ndarray, inside: np.ndarray) -> np.ndarray:
    """Flat faces between the picture's own corners, each a little lighter or darker, as light falls on folded paper."""
    s = _rich(_flat(img, 3), 1.25, 1.1)
    corners = cv2.goodFeaturesToTrack(cv2.cvtColor(s, cv2.COLOR_BGR2GRAY), 230, 0.01, 34)
    grid = [(x, y) for x in [*range(0, SIDE, 125), SIDE - 1] for y in [*range(0, SIDE, 125), SIDE - 1]]
    net = cv2.Subdiv2D((0, 0, SIDE, SIDE))
    for x, y in [*(corners[:, 0].tolist() if corners is not None else []), *grid]:
        net.insert((float(min(SIDE - 1, max(0, x))), float(min(SIDE - 1, max(0, y)))))
    out, small = s.copy(), cv2.resize(s, (SIDE // 4, SIDE // 4), interpolation=cv2.INTER_AREA)
    for face in net.getTriangleList().reshape(-1, 3, 2):
        if (face < 0).any() or (face >= SIDE).any():
            continue
        here = np.zeros(small.shape[:2], np.uint8)
        cv2.fillConvexPoly(here, (face / 4).astype(np.int32), 1)
        way = face[1] - face[0]
        tone = np.clip(np.array(cv2.mean(small, here)[:3]) * (1 + 0.16 * np.sin(np.arctan2(way[1], way[0]) * 2 + face[:, 0].sum() * 0.01)), 0, 255)
        cv2.fillConvexPoly(out, face.astype(np.int32), tone.tolist(), cv2.LINE_AA)
        cv2.polylines(out, [face.astype(np.int32)], True, np.clip(tone * 1.12 + 8, 0, 255).tolist(), 1, cv2.LINE_AA)
    return out


def pixel(img: np.ndarray, inside: np.ndarray) -> np.ndarray:
    s = _lab(cv2.resize(_rich(img, 1.45, 1.25), (BLOCKS, BLOCKS), interpolation=cv2.INTER_AREA))
    found = _colours(s.reshape(-1, 3), 12)
    s[..., 0] += np.tile(DITHER, (BLOCKS // 4 + 1, BLOCKS // 4 + 1))[:BLOCKS, :BLOCKS] * 16
    return cv2.resize(_bgr(found[_nearest(s, found)]), (SIDE, SIDE), interpolation=cv2.INTER_NEAREST)


def blocks(points: list[list[float]]) -> list[list[float]]:
    """The outline that follows the blocks of pixel art; the one it was given when no block is left."""
    big = np.zeros((BLOCKS * 8, BLOCKS * 8), np.uint8)
    cv2.fillPoly(big, [(np.array(points) * BLOCKS * 8).astype(np.int32)], 255)
    on = (cv2.resize(big, (BLOCKS, BLOCKS), interpolation=cv2.INTER_AREA) > 127).astype(np.uint8)
    found, _ = cv2.findContours(np.kron(on, np.ones((4, 4), np.uint8)), cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
    if not found:
        return points
    edge = max(found, key=cv2.contourArea)[:, 0]  # its pixels are the last ones inside, so the far sides go one further
    return [[round((x + (x % 4 == 3)) / 4 / BLOCKS, 4), round((y + (y % 4 == 3)) / 4 / BLOCKS, 4)] for x, y in edge.tolist()]


CRAFTS = {"comic": comic, "pixel": pixel, "print": print_, "fold": fold}


def edge(points: list[list[float]], craft: str) -> list[list[float]]:
    """The outline a thing has in this style."""
    return blocks(points) if craft == "pixel" else points


def make(img: np.ndarray, points: list[list[float]], craft: str) -> tuple[np.ndarray, list[list[float]]]:
    """(the picture in this style, the outline to cut it along). A style nobody knows, and paper, leave both as they are."""
    if craft not in CRAFTS:
        return img, points
    img = cv2.resize(img, (SIDE, SIDE), interpolation=cv2.INTER_AREA)
    mask = np.zeros((SIDE, SIDE), np.uint8)
    cv2.fillPoly(mask, [(np.array(points) * SIDE).astype(np.int32)], 1)
    inside = mask > 0 if mask.any() else np.ones_like(mask, bool)
    return np.clip(CRAFTS[craft](img, inside), 0, 255).astype(np.uint8), edge(points, craft)
