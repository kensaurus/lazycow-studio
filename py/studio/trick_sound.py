"""
FILE: py/studio/trick_sound.py
PURPOSE: The sounds of a trick film (studio.trick), made here with numpy: a crank, a falling capsule, torn paper, a turning
         board. No recording, so no licence.
OVERVIEW: SOUNDS maps a name to a function that gives samples from -1 to 1; track_of() lays them at their moments in one file.
"""
from __future__ import annotations

import random
import wave
from pathlib import Path

import numpy as np

RATE = 48000


def _t(sec: float) -> np.ndarray:
    return np.arange(int(sec * RATE)) / RATE


def _noise(sec: float, lo: float, hi: float, rng: np.random.Generator) -> np.ndarray:
    """Noise between two pitches, loudest sample 1."""
    n = int(sec * RATE)
    f = np.fft.rfftfreq(n, 1 / RATE)
    spec = np.fft.rfft(rng.standard_normal(n)) * (1 / (1 + (lo / np.maximum(f, 1)) ** 6)) * (1 / (1 + (f / hi) ** 6))
    x = np.fft.irfft(spec, n)
    return x / (np.abs(x).max() + 1e-9)


def _knock(pitch: float, sec: float, rng, hard: float = 0.5) -> np.ndarray:
    """Something light hits something hard: a ring that dies at once and a click before it."""
    t = _t(sec)
    ring = sum(a * np.sin(2 * np.pi * pitch * m * t) * np.exp(-t * d) for m, a, d in ((1, 1, 38), (2.32, 0.45, 60), (3.9, 0.22, 95)))
    return 0.7 * ring + hard * _noise(sec, 1500, 9000, rng) * np.exp(-t * 300)


def _lay(sec: float, *bits: tuple[float, float, np.ndarray]) -> np.ndarray:
    out = np.zeros(int(sec * RATE))
    for at, vol, x in bits:
        i = int(at * RATE)
        x = x[: max(0, len(out) - i)]
        out[i:i + len(x)] += vol * x
    return out


def crank(r):
    return _lay(0.6, *((0.03 + 0.4 * (k / 7) ** 0.85, 0.42 + 0.03 * k, _knock(900 + 60 * (k % 2), 0.07, r, 0.9)) for k in range(8)), (0.46, 0.8, _knock(210, 0.14, r, 0.6)))


def drop(r):
    return _lay(0.55, *((0.02 + a, v, _knock(1250 + 90 * i, 0.09, r, 0.5)) for i, (a, v) in enumerate(((0, 0.8), (0.11, 0.55), (0.19, 0.4), (0.25, 0.28), (0.29, 0.18)))), (0.0, 0.25, _noise(0.4, 300, 1400, r) * np.exp(-_t(0.4) * 6)))


def pop(r):
    t = _t(0.22)
    return _lay(0.4, (0, 0.8, np.sin(2 * np.pi * (380 * t + 1900 * t ** 2)) * np.exp(-t * 26)), (0, 0.5, _noise(0.22, 900, 6000, r) * np.exp(-t * 46)))


def shine(r):
    bells = [(0.05 + 0.075 * i, 0.4, sum(a * np.sin(2 * np.pi * p * m * _t(1.5)) * np.exp(-_t(1.5) * d) for m, a, d in ((1, 1, 3.4), (2.76, 0.32, 7), (5.4, 0.12, 13)))) for i, p in enumerate((1046.5, 1318.5, 1568, 2093, 2637))]
    return _lay(1.9, (0, 0.8, pop(r)), *bells)


def steps(r):
    foot = lambda: _noise(0.13, 60, 420, r) * np.exp(-_t(0.13) * 34) + 0.35 * _noise(0.13, 900, 3200, r) * np.exp(-_t(0.13) * 90)
    return _lay(0.8, (0.06, 0.7, foot()), (0.36, 0.6, foot()), (0.62, 0.35, foot()))


def hush(r):
    return _lay(0.2, (0, 0.24, _knock(2400, 0.08, r, 0.8)))


def rip(r):
    t = _t(0.5)
    grain = np.repeat(r.random(len(t) // 160 + 1) ** 3, 160)[: len(t)]
    return _noise(0.5, 1300, 8500, r) * (0.25 + 1.2 * grain) * np.sin(np.pi * np.clip(t / 0.5, 0, 1)) ** 0.6


def whoosh(r):
    t = _t(0.62)
    low, high, k = _noise(0.62, 160, 900, r), _noise(0.62, 700, 3600, r), np.clip(t / 0.4, 0, 1)
    return 0.75 * (low * (1 - k) + high * k) * np.sin(np.pi * (t / 0.62) ** 1.5)


def clack(r):
    return _lay(0.8, *((0.04 + 0.055 * c + 0.3, 0.5 - 0.04 * c, _knock(520 + 40 * r.random(), 0.08, r, 0.8)) for c in range(6)), (0, 0.12, _noise(0.7, 90, 380, r) * np.sin(np.pi * _t(0.7) / 0.7)))


def thud(r):
    t = _t(0.3)
    return 0.95 * np.sin(2 * np.pi * (74 * t - 42 * t ** 2)) * np.exp(-t * 15) + 0.4 * _noise(0.3, 120, 1500, r) * np.exp(-t * 48)


def needle(r):
    t = _t(0.6)
    dust = (r.random(len(t)) > 0.99965) * r.random(len(t))
    return _lay(0.7, (0, 0.5, _knock(320, 0.1, r, 0.9)), (0.02, 0.9, np.convolve(dust, np.exp(-np.arange(60) / 9), "same")), (0, 0.07, _noise(0.6, 2000, 9000, r)))


def brake(r):
    t = _t(0.95)
    tone = np.sin(2 * np.pi * np.cumsum(330 * (1 - t / 0.95) ** 1.6 + 24) / RATE)
    return 0.42 * np.sign(tone) * np.abs(tone) ** 0.6 * np.minimum(1, (0.95 - t) / 0.2) * np.minimum(1, t / 0.03)


def coin(r):
    ring = lambda p, d: sum(a * np.sin(2 * np.pi * p * m * _t(0.5)) * np.exp(-_t(0.5) * d) for m, a in ((1, 1), (1.51, 0.5), (2.9, 0.25)))
    return _lay(0.7, (0, 0.4, ring(2350, 16)), (0.09, 0.3, ring(2790, 20)), (0.2, 0.5, _knock(700, 0.1, r, 0.8)))


def shutter(r):
    return _lay(0.16, (0, 0.45, _knock(3100, 0.04, r, 1.2)), (0.062, 0.35, _knock(2500, 0.05, r, 1.2)))


def snip(r):
    blade = lambda: _noise(0.16, 2600, 9500, r) * np.exp(-_t(0.16) * 17) * np.minimum(1, _t(0.16) / 0.05)
    return _lay(0.42, (0, 0.34, blade()), (0.1, 0.3, _knock(3300, 0.05, r, 0.9)), (0.17, 0.3, blade()), (0.27, 0.36, _knock(2900, 0.05, r, 0.9)))


def slap(r):
    t = _t(0.2)
    return 0.6 * np.sin(2 * np.pi * (130 * t - 90 * t ** 2)) * np.exp(-t * 30) + 0.55 * _noise(0.2, 250, 3200, r) * np.exp(-t * 55)


SOUNDS = {f.__name__: f for f in (crank, drop, pop, shine, steps, hush, rip, whoosh, clack, thud, needle, brake, coin, shutter, snip, slap)}


def track_of(cues: list[dict], seconds: float, dest: Path, seed: str = "") -> Path:
    """One stereo file as long as the film with every sound at its moment. The same film gets the same file."""
    side, rng = random.Random(f"sounds:{seed}"), np.random.default_rng(random.Random(f"noise:{seed}").randrange(1 << 30))
    out = np.zeros((int((seconds + 0.02) * RATE), 2))
    for c in cues:
        x, i, pan = SOUNDS[c["sound"]](rng) * side.uniform(0.86, 1.0), int(c["at"] * RATE), side.uniform(-0.16, 0.16)
        x = x[: max(0, len(out) - i)]
        out[i:i + len(x)] += np.stack([x * (1 - pan), x * (1 + pan)], 1)
    peak = np.abs(out).max()
    out = np.tanh(out * (0.8 / peak if peak > 0.8 else 1.0)) * 0.9
    dest.parent.mkdir(parents=True, exist_ok=True)
    with wave.open(str(dest), "wb") as w:
        w.setnchannels(2)
        w.setsampwidth(2)
        w.setframerate(RATE)
        w.writeframes((out * 32767).astype("<i2").tobytes())
    return dest
