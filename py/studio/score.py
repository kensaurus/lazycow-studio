"""
FILE: py/studio/score.py
PURPOSE: The sound of an app film, made on this computer from its direction (studio.film): a short piece of music of its
         own, on the same beat grid as the cuts, and the effects that go with what happens on screen.
OVERVIEW: compose(d, film, dest): chords, bass, drums and a small tune in the film's key and tempo. It starts light, the drums
            come in with the second shot, they hold their breath before the end, and the last chord rings on the end card.
          effects(events, seconds, dest): every effect of studio.film.sounds on one track. No two are quite the same.
          Everything is made from sine waves and noise here: no samples, no third party's rights, nothing to credit or buy.
DEPENDENCIES: NumPy, SciPy (librosa brings it), soundfile.
USAGE: from studio import score; score.compose(direction, film, Path("music.wav")); score.effects(events, 16.0, Path("fx.wav"))
NOTES: The same direction gives the same music. Levels here are raw: studio.sound.mix ducks, balances and sets the loudness.
"""
from __future__ import annotations

from pathlib import Path

import numpy as np
from scipy.signal import butter, fftconvolve, sosfilt

from studio.film import LANG

SR = 48000
MAJOR, MINOR = (0, 2, 4, 5, 7, 9, 11), (0, 2, 3, 5, 7, 8, 10)


def _t(sec: float) -> np.ndarray:
    return np.arange(max(1, int(sec * SR))) / SR


def _band(x: np.ndarray, lo: float | None, hi: float | None, order: int = 2) -> np.ndarray:
    if lo and hi:
        sos = butter(order, [lo, hi], "bandpass", fs=SR, output="sos")
    elif lo:
        sos = butter(order, lo, "highpass", fs=SR, output="sos")
    else:
        sos = butter(order, hi, "lowpass", fs=SR, output="sos")
    return sosfilt(sos, x, axis=0)


def _env(n: int, attack: float, decay: float, hold: float = 0.0, release: float = 0.03) -> np.ndarray:
    t = np.arange(n) / SR
    e = np.minimum(1, t / max(1e-4, attack)) * np.exp(-np.maximum(0, t - attack - hold) / max(1e-3, decay))
    k = min(n, int(release * SR))
    e[-k:] *= np.linspace(1, 0, k)
    return e


def hz(note: float) -> float:
    return 440.0 * 2 ** ((note - 69) / 12)


# ---------- instruments: (note, seconds, how hard) -> mono ----------

def _epiano(note: float, sec: float, vel: float, rng) -> np.ndarray:
    t, f = _t(sec), hz(note)
    body = np.sin(2 * np.pi * f * t + (1.1 * vel + 0.35) * np.exp(-t * 3.2) * np.sin(2 * np.pi * f * t))
    tine = 0.16 * vel * np.exp(-t * 16) * np.sin(2 * np.pi * f * 7.01 * t)
    return (body * (1 + 0.1 * np.sin(2 * np.pi * 4.6 * t)) + tine) * _env(len(t), 0.004, 0.9) * vel


def _organ(note: float, sec: float, vel: float, rng) -> np.ndarray:
    t, f = _t(sec), hz(note)
    x = sum(a * np.sin(2 * np.pi * f * k * t + p) for k, a, p in ((1, 1, 0), (2, 0.55, 0.4), (3, 0.3, 1.1), (4, 0.16, 2.0), (6, 0.07, 0.3)))
    return x * 0.55 * _env(len(t), 0.008, 0.35, hold=min(0.1, sec / 2)) * vel


def _saw(f: float, t: np.ndarray, phase: float) -> np.ndarray:
    """A saw without the harsh edge of a naive one: its first harmonics only."""
    top = max(1, min(24, int(9000 / f)))
    return sum(np.sin(2 * np.pi * f * k * t + phase * k) / k for k in range(1, top + 1)) * 0.6


def _sawkeys(note: float, sec: float, vel: float, rng) -> np.ndarray:
    t = _t(sec)
    x = sum(_saw(hz(note + c / 100), t, rng.uniform(0, 6)) for c in (-9, 1, 8)) / 3
    open_, shut = _band(x, None, 5200), _band(x, None, 900)
    k = np.exp(-t * 7)
    return (open_ * k + shut * (1 - k)) * _env(len(t), 0.006, 0.5) * vel


def _pad(note: float, sec: float, vel: float, rng) -> np.ndarray:
    t = _t(sec + 0.5)
    x = sum(_saw(hz(note + c / 100), t, rng.uniform(0, 6)) for c in (-11, -3, 6, 12)) / 4
    a = min(0.5, sec * 0.3)
    e = np.clip(t / a, 0, 1) * np.clip((sec + 0.5 - t) / 0.5, 0, 1)
    return _band(x, 180, 1900) * e * vel * 1.2


def _pluck(note: float, sec: float, vel: float, rng) -> np.ndarray:
    """A plucked string (Karplus-Strong), whole periods at a time."""
    f, n = hz(note), int((sec + 0.4) * SR)
    p = max(2, int(round(SR / f)))
    line = _band(rng.uniform(-1, 1, p * 3), None, 6500)[p: 2 * p]
    out = np.empty((n // p + 1, p))
    for i in range(len(out)):
        out[i] = line
        line = 0.996 * (0.5 * line + 0.25 * np.roll(line, 1) + 0.25 * np.roll(line, -1))
    return out.ravel()[:n] * _env(n, 0.001, 0.7) * vel * 1.3


def _marimba(note: float, sec: float, vel: float, rng) -> np.ndarray:
    t, f = _t(max(0.5, sec)), hz(note)
    return (np.sin(2 * np.pi * f * t) * np.exp(-t * 6) + 0.35 * np.sin(2 * np.pi * f * 3.93 * t) * np.exp(-t * 24) + 0.1 * np.sin(2 * np.pi * f * 9.2 * t) * np.exp(-t * 60)) * _env(len(t), 0.002, 1) * vel


def _bell(note: float, sec: float, vel: float, rng) -> np.ndarray:
    t, f = _t(max(1.6, sec)), hz(note)
    return np.sin(2 * np.pi * f * t + 1.4 * np.exp(-t * 4) * np.sin(2 * np.pi * f * 3.5 * t)) * np.exp(-t * 2.3) * _env(len(t), 0.003, 3) * vel * 0.8


def _square(note: float, sec: float, vel: float, rng) -> np.ndarray:
    t, f = _t(sec), hz(note)
    x = sum(np.sin(2 * np.pi * f * k * t) / k for k in range(1, max(2, int(6000 / f)), 2))
    return _band(x, None, 3200) * _env(len(t), 0.004, 0.3) * vel * 0.7


KEYS = {"epiano": _epiano, "organ": _organ, "saw": _sawkeys, "pad": _pad}
LEAD = {"pluck": _pluck, "marimba": _marimba, "bell": _bell, "square": _square}


def _bass(note: float, sec: float, vel: float) -> np.ndarray:
    t, f = _t(sec), hz(note)
    return np.tanh(1.6 * (np.sin(2 * np.pi * f * t) + 0.28 * np.sin(4 * np.pi * f * t))) * _env(len(t), 0.006, 0.5, hold=sec * 0.4) * vel


def _kick(vel: float, deep: float = 1.0) -> np.ndarray:
    t = _t(0.32)
    f = 46 * deep + 110 * np.exp(-t * 34)
    return (np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 10) + 0.25 * np.exp(-t * 400)) * vel


def _clap(vel: float, rng, dusty: bool = False) -> np.ndarray:
    n = int(0.22 * SR)
    t = np.arange(n) / SR
    hit = sum(np.where(t >= d, np.exp(-np.maximum(0, t - d) * (150 if d < 0.02 else 24)), 0) for d in (0, 0.009, 0.021))
    x = _band(rng.normal(0, 1, n), 700, 3600 if dusty else 7000) * hit * 0.4
    return (x + (0.5 * np.sin(2 * np.pi * 185 * t) * np.exp(-t * 28) if dusty else 0)) * vel


def _hat(vel: float, rng, long: bool = False) -> np.ndarray:
    t = _t(0.2 if long else 0.06)
    return _band(rng.normal(0, 1, len(t)), 7200, None) * np.exp(-t * (18 if long else 75)) * vel * 0.55


# ---------- the piece ----------

def _room(x: np.ndarray, sec: float, rng, wet: float) -> np.ndarray:
    n = int(sec * SR)
    ir = rng.normal(0, 1, (n, 2)) * np.exp(-np.arange(n) / SR * 5.5 / sec)[:, None]
    ir = _band(ir, 260, 5200)
    ir /= np.sqrt((ir ** 2).sum(axis=0)).max()
    tail = np.stack([fftconvolve(x[:, c], ir[:, c])[: len(x)] for c in (0, 1)], axis=1)
    return x + wet * tail


DRUMS = {  # steps of a bar in sixteenths: kick, clap, hat, open hat
    "dusty": ((0, 7, 10), (4, 12), (0, 2, 4, 6, 8, 10, 12, 14), (15,)),
    "clap": ((0, 8, 11), (4, 12), (2, 6, 10, 14), ()),
    "four": ((0, 4, 8, 12), (4, 12), (2, 6, 10, 14), (2, 10)),
    "break": ((0, 6, 10), (4, 12), tuple(range(0, 16, 1)), (14,)),
    "soft": ((0, 10), (), (4, 12), ()),
}


def compose(d: dict, film: dict, dest: Path) -> dict:
    """The film's music as a stereo WAV of its length (and a tail). Returns what it is, for the credits."""
    import soundfile as sf

    song = LANG["songs"][d["song"]]
    rng = np.random.default_rng(d["seed"])
    beat, sec = 60.0 / d["bpm"], film["durationInFrames"] / film["fps"]
    step = beat / 4
    n = int((sec + 1.0) * SR)
    keys, low, drum, top = (np.zeros((n, 2)) for _ in range(4))
    scale = MAJOR if song["mode"] == "major" else MINOR
    root = 48 + (d["key"] + 5) % 12 - 5
    warm = d["traits"]["energy"]

    def put(bus: np.ndarray, x: np.ndarray, at: float, pan: float = 0.0) -> None:
        a = int(max(0.0, at) * SR)
        if a >= n:
            return
        x = x[: n - a]
        bus[a: a + len(x), 0] += x * np.sqrt(0.5 * (1 - pan))
        bus[a: a + len(x), 1] += x * np.sqrt(0.5 * (1 + pan))

    def tone(degree: int, octave: int = 0) -> int:
        return root + scale[degree % 7] + 12 * (degree // 7 + octave)

    def when(bar: int, s: float) -> float:
        swung = song["swing"] * step if int(s) % 2 else 0.0
        return bar * 4 * beat + s * step + swung

    end = film["shots"][-1]["from"] / film["fps"]
    body = film["shots"][1]["from"] / film["fps"] if len(film["shots"]) > 2 else 0.0
    bars = int(np.ceil(sec / (4 * beat)))
    chord_of = lambda bar: d["chords"][bar % len(d["chords"])]  # noqa: E731
    play = KEYS[song["keys"]]
    comp = {"pad": [(0, 16)], "organ": [(2, 1.6), (6, 1.6), (10, 1.6), (14, 1.6)], "saw": [(0, 2.6), (3, 2.6), (6, 2.6), (10, 2.6), (13, 2)], "epiano": [(0, 7), (7, 5), (10, 6)]}[song["keys"]]

    # A tune of two bars, sung again with a changed ending: something to remember, not a scale.
    sung = sorted(rng.choice([0, 2, 3, 4, 6, 7, 8, 10, 11, 12, 14], size=int(rng.integers(4, 7)), replace=False).tolist())
    moves = [int(x) for x in rng.choice([0, 0, 1, 2, 2, 4, 4, 5], size=len(sung))]
    kick, clap, hat, open_ = DRUMS[song["drums"]]
    kicks: list[float] = []
    for bar in range(bars):
        root_deg = chord_of(bar)
        tones = [root_deg, root_deg + 2, root_deg + 4] + ([root_deg + 6] if song["colour"] == 7 else [root_deg + 8] if song["colour"] == 9 else [])
        for s, long in comp:
            at = when(bar, s)
            if at >= end - 0.02:
                continue
            for i, deg in enumerate(tones):
                note = tone(deg, 1)
                note -= 12 if note > root + 22 else 0
                put(keys, play(note, min(long * step, end - at + 0.05), 0.24 + 0.05 * rng.random(), rng), at + i * (0.012 if song["keys"] == "epiano" else 0), (-0.4, 0.35, -0.1, 0.5)[i % 4])
        rhythm = [(0, 3.4), (6, 1.6), (8, 3), (14, 1.6)] if warm > 0 else [(0, 7), (8, 7)]
        if song["drums"] == "four":
            rhythm = [(s, 1.7) for s in (2, 6, 10, 14)] + [(0, 1.6), (8, 1.6)]
        for s, long in rhythm:
            at = when(bar, s)
            if body - 0.05 <= at < end - 0.02:
                deg = root_deg + (4 if s == 14 and rng.random() < 0.5 else 0)
                put(low, _bass(tone(deg, -1), min(long * step, end - at + 0.02), 0.62), at)
        if bar % 4 != 3:
            for k, (s, m) in enumerate(zip(sung, moves)):
                at = when(bar, s)
                if at < body - 0.05 and s % 4:
                    continue  # the opening has only the tune's strong beats
                if at < end - beat * 0.5:
                    m2 = m + (2 if bar % 2 and k == len(sung) - 1 else 0)
                    put(top, LEAD[song["lead"]](tone(root_deg + m2, 2), step * 2.4, 0.3 + 0.12 * (s % 4 == 0), rng), at, 0.25 if k % 2 else -0.25)
        for s in range(16):
            at = when(bar, s)
            if at < body - 0.05 or at >= end - beat * 1.05:  # in with the second shot, out for a breath before the end
                continue
            late = rng.normal(0, 0.003)
            if s in kick:
                put(drum, _kick(0.8 if song["drums"] != "soft" else 0.45), at)
                kicks.append(at)
            if s in clap:
                put(drum, _clap(0.55, rng, song["drums"] == "dusty"), at + 0.004 + abs(late), 0.05)
            if s in hat:
                put(drum, _hat(0.34 * (1 if s % 4 == 0 else 0.62) * rng.uniform(0.8, 1.1), rng), at + late, 0.3)
            if s in open_ and bar % 2:
                put(drum, _hat(0.24, rng, True), at, -0.25)
    # The last chord rings on the end card.
    for i, deg in enumerate((0, 2, 4, 7) if song["mode"] == "major" else (0, 2, 4, 8)):
        put(keys, play(tone(deg, 1), min(3.6, sec - end), 0.34, rng), end + 0.01 * i, (-0.4, 0.4, 0, 0.2)[i])
        put(top, LEAD[song["lead"]](tone(deg, 2), 1.2, 0.34, rng), end + step * i, (0.3, -0.3, 0.2, 0)[i])
    put(low, _bass(tone(0, -1), min(2.2, sec - end), 0.7), end)
    put(drum, _kick(0.95, 0.9), end)
    put(drum, _hat(0.5, rng, True), end)
    # Keys and bass give way to each kick.
    dip = np.ones(n)
    for k in kicks:
        a = int(k * SR)
        m = min(n - a, int(0.24 * SR))
        dip[a: a + m] = np.minimum(dip[a: a + m], 1 - (0.42 if warm > 0.2 else 0.2) * np.exp(-np.arange(m) / SR * 14))
    music = _room((keys * 0.9 + top * 0.8) * dip[:, None], 1.5 if warm < 0 else 0.9, rng, 0.42) + low * 0.6 * dip[:, None] + _room(drum, 0.4, rng, 0.12) * 0.85
    music = _band(music, 32, None)
    music = np.tanh(music / (np.percentile(np.abs(music), 99.8) or 1) * 0.9) * 0.8
    k = int(1.0 * SR)
    a = max(0, int(sec * SR) - k)
    music[a: a + k] *= np.linspace(1, 0, k)[:, None] ** 1.4
    music = music[: int(sec * SR)]
    dest.parent.mkdir(parents=True, exist_ok=True)
    sf.write(str(dest), music.astype(np.float32), SR, subtype="PCM_16")
    return {"id": dest.name, "file": str(dest), "title": f"{d['song'].title()} in {'C C# D Eb E F F# G Ab A Bb B'.split()[root % 12]} {song['mode']}, {d['bpm']} BPM", "creator": "made by Lazycow for this video",
            "license": "OWN", "licenseUrl": None, "landing": None, "source": "studio.score", "start": 0.0, "volume": 1.0}


# ---------- effects ----------

def _noise(sec: float, rng, lo: float, hi: float) -> np.ndarray:
    return _band(rng.normal(0, 1, int(sec * SR)), lo, hi)


def _sweep(sec: float, rng, lo: float, hi: float, peak: float = 0.55) -> np.ndarray:
    """Air going past: noise whose pitch rises to a peak and falls."""
    t = _t(sec) / sec
    shape = np.exp(-((t - peak) / 0.2) ** 2)
    a, b, c = _noise(sec, rng, lo, lo * 3), _noise(sec, rng, lo * 2.4, hi * 0.6), _noise(sec, rng, hi * 0.5, hi)
    return (a * shape ** 0.7 + b * shape + c * 0.8 * shape ** 2.2) * 0.35


def _fx(name: str, rng) -> np.ndarray:
    v = 2 ** (rng.uniform(-2, 2) / 12)  # never the same pitch twice
    if name == "tick":
        t = _t(0.07)
        return (_noise(0.07, rng, 1800, 8000) * 0.4 + np.sin(2 * np.pi * 1500 * v * t) * 0.4) * np.exp(-t * 95)
    if name == "tap":
        t = _t(0.09)
        return (np.sin(2 * np.pi * 420 * v * t) * 0.7 + _noise(0.09, rng, 900, 4000) * 0.35) * np.exp(-t * 60)
    if name == "pop":
        t = _t(0.16)
        f = (260 + 620 * (1 - np.exp(-t * 42))) * v
        return np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 26) * 0.9
    if name == "swish":
        return _sweep(0.34 * rng.uniform(0.9, 1.15), rng, 500 * v, 7000)
    if name == "whoosh":
        x = _sweep(0.62 * rng.uniform(0.9, 1.1), rng, 170 * v, 4200, 0.5) * 1.3
        t = np.arange(len(x)) / SR  # from the count: seconds and back can lose a sample
        return x + 0.16 * np.sin(2 * np.pi * (70 + 60 * t) * t) * np.exp(-((t - 0.3) / 0.12) ** 2)
    if name == "paper":
        x = _noise(0.2, rng, 700 * v, 5200)
        t = _t(0.2)
        return x * (np.exp(-t * 60) + 0.35 * np.exp(-(((t - 0.055) / 0.018) ** 2))) * 0.75 + 0.35 * np.sin(2 * np.pi * 120 * t) * np.exp(-t * 48)
    if name == "shutter":  # a mirror up, a curtain, a mirror down: two clacks and a spring
        t = _t(0.26)
        out = np.zeros(len(t))
        for at, g, f in ((0.0, 1.0, 1900), (0.012, 0.5, 900), (0.085 * rng.uniform(0.9, 1.15), 0.85, 1500), (0.1, 0.4, 700)):
            k = np.maximum(0, t - at)
            on = t >= at
            out += on * g * np.exp(-k * 120) * (rng.normal(0, 0.45, len(t)) + 0.5 * np.sin(2 * np.pi * f * v * k))
        return _band(out, 240, 9000) * 0.95
    if name == "winder":  # a thumb wheel winding film on: quickening clicks
        t = _t(0.62)
        out, at, i = np.zeros(len(t)), 0.0, 0
        while at < 0.56:
            k = np.maximum(0, t - at)
            out += (t >= at) * np.exp(-k * 320) * (rng.normal(0, 0.5, len(t)) + 0.4 * np.sin(2 * np.pi * (2300 + 60 * i) * k)) * (0.5 + 0.5 * at / 0.56)
            at, i = at + max(0.024, 0.052 - 0.0022 * i) * rng.uniform(0.9, 1.1), i + 1
        return _band(out, 700, 9000) * 0.7
    if name == "chime":
        t = _t(1.1)
        return sum(np.sin(2 * np.pi * f * v * t + 0.6 * np.exp(-t * 6) * np.sin(2 * np.pi * f * 2.76 * v * t)) * np.exp(-t * (3 + i)) * 0.3 for i, f in enumerate((880, 1318.5, 1760)))
    if name == "coin":
        t = _t(0.5)
        return np.where(t < 0.07, np.sin(2 * np.pi * 988 * t), np.sin(2 * np.pi * 1319 * t)) * np.where(t < 0.07, 1, np.exp(-(t - 0.07) * 9)) * 0.45
    if name == "thud":
        t = _t(0.34)
        return np.sin(2 * np.pi * np.cumsum(52 * v + 90 * np.exp(-t * 30)) / SR) * np.exp(-t * 13) + _noise(0.34, rng, 200, 1800) * np.exp(-t * 70) * 0.5
    if name == "riser":
        t = _t(1.2)
        up = (t / 1.2) ** 2.4
        return (_noise(1.2, rng, 900, 9000) * 0.4 + 0.25 * np.sin(2 * np.pi * (170 * t + 210 * t * t))) * up * np.clip((1.2 - t) / 0.02, 0, 1)
    if name == "hit":
        t = _t(1.5)
        return np.tanh(1.5 * np.sin(2 * np.pi * np.cumsum(48 + 70 * np.exp(-t * 18)) / SR)) * np.exp(-t * 3.6) + _noise(1.5, rng, 2500, 11000) * np.exp(-t * 6) * 0.2
    raise ValueError(f"no effect called {name}: one of {', '.join(NAMES)}")


NAMES = ("tick", "tap", "pop", "swish", "whoosh", "paper", "shutter", "winder", "chime", "coin", "thud", "riser", "hit")
LEAD_IN = {"swish": 0.12, "whoosh": 0.24}  # air peaks on the cut, so it starts before it


def effects(events: list[dict], seconds: float, dest: Path, seed: int = 1, level: float = 1.0) -> Path:
    """All the effects of a film on one stereo track."""
    import soundfile as sf

    rng = np.random.default_rng(seed)
    n = int(seconds * SR)
    out = np.zeros((n, 2))
    for i, e in enumerate(events):
        x = _fx(e["name"], rng) * e["gain"] * level
        a = int(max(0.0, e["at"] - LEAD_IN.get(e["name"], 0.0)) * SR)
        x = x[: max(0, n - a)]
        pan = 0.0 if e["name"] in ("hit", "thud", "riser") else float(rng.uniform(-0.35, 0.35))
        out[a: a + len(x), 0] += x * np.sqrt(0.5 * (1 - pan))
        out[a: a + len(x), 1] += x * np.sqrt(0.5 * (1 + pan))
    out = _room(out, 0.5, rng, 0.1)
    peak = np.abs(out).max() or 1
    if peak > 0.95:
        out *= 0.95 / peak
    dest.parent.mkdir(parents=True, exist_ok=True)
    sf.write(str(dest), out.astype(np.float32), SR, subtype="PCM_16")
    return dest
