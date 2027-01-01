"""
FILE: py/studio/pick.py
PURPOSE: Find the best few seconds of a clip, and whether a face is in them.
OVERVIEW: Decodes small grey frames, scores sharpness and motion per frame,
          and returns the window with the highest mean score. Long drone files
          decode keyframes only, so a 200 s 5.4K clip is read in seconds.
DEPENDENCIES: ffmpeg, numpy, opencv (YuNet face model from studio.shots)
USAGE: best_window(src, seconds) -> (start, score_info); faces_at(src, start, seconds) -> int
NOTES: Research rule (2026-11-07): keep the 1-2 s where something moves, cut the
       shaky head and tail. The first and last 0.3 s are never picked.
"""
from __future__ import annotations

import subprocess
from pathlib import Path

import cv2
import numpy as np

from studio import cvio
from studio.config import DATA, ffmpeg_bin, ffprobe_bin
from studio.formats import seek_input
from studio.media import only_footage

W = 160


def _duration(src: Path) -> float:
    out = subprocess.run(
        [str(ffprobe_bin()), "-v", "error", *only_footage(src), "-show_entries", "format=duration", "-of", "csv=p=0", str(src)],
        capture_output=True, text=True, encoding="utf-8", errors="replace", timeout=60,
    ).stdout.strip()
    return float(out or 0)


def _frames(src: Path, fps: float, keyframes: bool) -> tuple[np.ndarray, list[float]]:
    pre = ["-skip_frame", "nokey"] if keyframes else []
    vf = f"scale={W}:-2,format=gray" if keyframes else f"fps={fps},scale={W}:-2,format=gray"
    cmd = [str(ffmpeg_bin()), *pre, *only_footage(src), "-i", str(src), "-vf", vf, "-fps_mode", "vfr", "-an", "-f", "rawvideo", "-pix_fmt", "gray", "-"]
    probe = subprocess.run(
        [str(ffmpeg_bin()), *pre, *only_footage(src), "-i", str(src), "-vf", vf, "-frames:v", "1", "-f", "image2pipe", "-vcodec", "png", "-"],
        capture_output=True, timeout=120,
    )
    first = cv2.imdecode(np.frombuffer(probe.stdout, np.uint8), cv2.IMREAD_GRAYSCALE)
    if first is None:
        return np.zeros((0, 1, 1), np.uint8), []
    h, w = first.shape
    proc = subprocess.run(cmd, capture_output=True, timeout=900)
    if proc.returncode != 0:
        raise RuntimeError("frame sampling failed: " + proc.stderr.decode("utf-8", "replace")[-400:])
    raw = proc.stdout
    n = len(raw) // (w * h)
    frames = np.frombuffer(raw[: n * w * h], np.uint8).reshape(n, h, w)
    dur = _duration(src)
    times = list(np.linspace(0, max(dur - 0.05, 0), n)) if n else []
    return frames, times


FIT_FRAMES = 16    # colour frames read across a clip to see what each stretch shows
FIT_SLACK = 0.02   # a stretch (on average) this much less like the shot's picture idea than the clip's best is not that picture
# 7 Dec 2026: a stretch no other reel has shown may be this much less like the idea and still be taken over a shown one
# (a re-cut picked the shown best window of a drone flight while 8 unseen seconds of the same view were 0.03 below it).
UNSEEN_SLACK = 0.04


def _colour_frames(src: Path, dur: float, n: int = FIT_FRAMES) -> tuple[list, list[float]]:
    """Up to n RGB frames (PIL images) spread across the clip, with their times. One ffmpeg pass."""
    from PIL import Image

    rate = max(n / max(dur, 0.1), 0.05)
    side = 224
    cmd = [str(ffmpeg_bin()), "-v", "error", *only_footage(src), "-i", str(src), "-vf", f"fps={rate:.4f},scale={side}:{side}:force_original_aspect_ratio=increase,crop={side}:{side}",
           "-frames:v", str(n), "-an", "-f", "rawvideo", "-pix_fmt", "rgb24", "-"]
    raw = subprocess.run(cmd, capture_output=True, timeout=600).stdout
    size = side * side * 3
    k = len(raw) // size
    imgs = [Image.frombytes("RGB", (side, side), raw[i * size:(i + 1) * size]) for i in range(k)]
    times = [min(dur, (i + 0.5) / rate) for i in range(k)]
    return imgs, times


def picture_fit(src: Path, prompt: str, dur: float, frames=None) -> tuple[list[float], list[float]] | None:
    """(times, similarity of each sampled frame to `prompt`) with the library's CLIP, or None when it cannot tell.
    frames: (images, times) to use instead of reading the clip (tests)."""
    try:
        from studio.library import _model, text_embedding

        imgs, times = frames if frames is not None else _colour_frames(src, dur)
        if len(imgs) < 2:
            return None
        model, preprocess, _, _, torch, _ = _model()
        with torch.no_grad():
            v = model.encode_image(torch.stack([preprocess(i) for i in imgs]))
            v = v / v.norm(dim=-1, keepdim=True)
        sims = (v.numpy().astype("float32") @ text_embedding(prompt)).tolist()
        return times, [float(x) for x in sims]
    except Exception as err:  # never stop a render over the fit check: the old pick stands
        print(f"PICK fit check skipped for {Path(src).name}: {err}", flush=True)
        return None


def best_window(src: Path, seconds: float, speed: float = 1.0, avoid: list | None = None, prompt: str | None = None,
                fit=None, within: tuple[float, float] | None = None, role: str | None = None, prev: dict | None = None,
                loop_to: list | None = None, action: bool = False) -> dict:
    """Start time of the best window of `seconds` output (seconds*speed of source).
    prompt: the shot's picture idea ("a wooden deck with tables"). A long clip can show other things too: MVI_8180 was
    picked for its deck but the busiest stretch was a drive through town, and played under "no buildings outside"
    (13 Nov). With a prompt, stretches that look clearly less like it than the clip's best (FIT_SLACK) are left out.
    fit: (times, sims) to use instead of measuring (tests; studio.moments.fit_for, once a second, for an indexed video).
    7 Dec 2026, how an editor cuts (docs: Netflix "Match Cutting", WACV 2023; continuity editing; Shorts loops):
    within: (start, end) of the moment the shot was picked for (studio.moments): the window stays in it when one fits.
    role "hook": the reel's opening shot starts on movement (HOOK_W), not on a still frame.
    prev: the shot before's "tail" and "flowOut" (this function's own result): a start whose layout is like the frame
    the cut leaves (MATCH_W) and whose sideways movement runs the same way (FLOW_W) is preferred, so cuts flow.
    loop_to: the reel's first frame ("head" of shot one): the closing shot ends on a frame like it (LOOP_W), so the
    loop back to the start reads as one move.
    action (1 Jan 2027, BL-011): a window whose cut falls on a peak of movement, or ends as it settles, is preferred
    (ACTION_W). Every result has "head", "tail", "flowIn" and "flowOut" for the next.
    avoid: [(start, end), ...] of the source already shown elsewhere (another video of the same trip). The best window
    that does not overlap them wins; when every window overlaps, the one overlapping least. "free" is the start the
    window would have had without `avoid` (the caller can tell whether the moment moved)."""
    spans = [(float(a), float(b)) for a, b in (avoid or [])]
    dur = _duration(src)
    need = seconds * speed
    if dur <= need + 0.6:
        return {"start": max(0.0, (dur - need) / 2), "score": None, "duration": dur, "method": "whole clip"}
    long_file = dur > 40
    frames, times = _frames(src, 4.0, keyframes=long_file)
    if len(frames) < 3:
        raise RuntimeError(f"picker read {len(frames)} frames from {src}; refusing to guess a window")
    fitted = fit if fit is not None else (picture_fit(src, prompt, dur) if prompt else None)
    sharp = np.array([cv2.Laplacian(f, cv2.CV_32F).var() for f in frames], np.float32)
    motion = np.zeros(len(frames), np.float32)
    motion[1:] = np.abs(frames[1:].astype(np.int16) - frames[:-1].astype(np.int16)).mean(axis=(1, 2))
    expo = frames.mean(axis=(1, 2)) / 255.0
    z = lambda a: (a - a.mean()) / (a.std() + 1e-6)
    score = z(np.log1p(sharp)) + 0.6 * z(motion) - 2.0 * ((expo < 0.06) | (expo > 0.96))
    if long_file:
        motion_cap = np.percentile(motion, 90)
        score -= 1.5 * (motion > motion_cap * 1.5)
    t = np.array(times)
    parts: dict = {}
    extra = _cut_terms(frames, t, need, lo_hi=(0.10 * dur, 0.85 * dur) if long_file else (0.3, dur - 0.3), motion=motion,
                       role=role, prev=prev, loop_to=loop_to, parts=parts, action=action)
    # Long files are drone flights: the first 10% is the take-off and the last 15% the landing.
    lo, hi = (0.10 * dur, 0.85 * dur) if long_file else (0.3, dur - 0.3)
    if within:
        a_w, b_w = float(within[0]), float(within[1])
        inside = [x for x in t if lo <= x and x + need <= hi and x >= a_w - 0.25 * need and x + need <= b_w + 0.25 * need]
        lo_w, hi_w = (a_w - 0.25 * need, b_w + 0.25 * need) if inside else (None, None)
    else:
        lo_w = hi_w = None
    best, best_s, free, free_s, least = None, -1e9, None, -1e9, None
    overlap = lambda a, b: sum(max(0.0, min(b, y) - max(a, x)) for x, y in spans)  # noqa: E731
    unlike = lambda start, unseen=False: False  # noqa: E731
    if fitted:
        ft, fs = np.array(fitted[0]), np.array(fitted[1])

        def window_sim(start: float) -> float:
            inside = fs[(ft >= start) & (ft <= start + need)]
            return float(inside.mean()) if inside.size else float(fs[np.abs(ft - (start + need / 2)).argmin()])  # most of it, not one frame

        top = max(window_sim(float(s)) for s in t if lo <= s and s + need <= hi) if any(lo <= s and s + need <= hi for s in t) else fs.max()
        unlike = lambda start, unseen=False: window_sim(start) < top - (UNSEEN_SLACK if unseen else FIT_SLACK)  # noqa: E731
    for i, start in enumerate(t):
        if start < lo or start + need > hi:
            continue
        if lo_w is not None and (start < lo_w or start + need > hi_w):
            continue
        unseen = bool(spans) and overlap(float(start), float(start) + need) <= 0.05
        if unlike(float(start), unseen):
            continue
        if unseen and unlike(float(start)):  # a little less on the idea: only taken when no shown-free window fits better
            s = float(score[(t >= start) & (t <= start + need)].mean()) - 10.0 if ((t >= start) & (t <= start + need)).any() else None
            if s is not None and s > best_s:
                best, best_s = float(start), s
            continue
        mask = (t >= start) & (t <= start + need)
        if mask.sum() == 0:
            continue
        s = float(score[mask].mean()) + extra.get(i, 0.0)
        if s > free_s:
            free, free_s = float(start), s
        ov = overlap(float(start), float(start) + need) if spans else 0.0
        if ov <= 0.05 and s > best_s:
            best, best_s = float(start), s
        if ov > 0.05 and (least is None or (ov, -s) < least[0]):
            least = ((ov, -s), float(start), s)
    if best is None and least is not None:  # every window was shown before: the one that repeats least
        best, best_s = least[1], least[2]
    if best is None and lo_w is not None:  # nothing fits in the moment: the whole clip, as without one
        return best_window(src, seconds, speed, avoid, prompt, fit, None, role, prev, loop_to, action)
    if best is None:
        best = 0.3
    out = {"start": round(best, 2), "score": round(best_s, 3), "duration": round(dur, 2), "method": "keyframes" if long_file else "4 fps",
           "free": round(free if free is not None else best, 2), **_ends(frames, t, best, need)}
    if within and lo_w is not None:  # recorded only when the window was held to the moment
        out["within"] = [round(float(within[0]), 2), round(float(within[1]), 2)]
    if role:
        out["role"] = role
    chosen = parts.get(_at(t, best)) if len(t) else None
    if chosen:  # what the cut terms added to the window that won: {"hook"|"match"|"flow"|"loop"|"action": score}
        out["cut"] = {k: round(v, 2) for k, v in chosen.items()}
    if fitted:
        out["fit"] = prompt or "given"
    return out


_FACE = None


def faces_at(src: Path, start: float, seconds: float) -> int:
    """Largest number of faces YuNet sees in three frames of the window."""
    global _FACE
    model = DATA / "bin" / "face_detection_yunet_2023mar.onnx"
    if not model.exists():
        return -1
    if _FACE is None:
        _FACE = cvio.face_detector(model, (320, 320), 0.75)
    most = 0
    from studio.shot import PHOTO_EXT, flat_photo

    if src.suffix.lower() in PHOTO_EXT:
        img = cvio.imread(str(flat_photo(src)))
        if img is None:
            return -1
        scale = 640 / max(img.shape[1], 1)
        img = cv2.resize(img, (640, max(2, int(img.shape[0] * scale))))
        _FACE.setInputSize((img.shape[1], img.shape[0]))
        _, found = _FACE.detect(img)
        return 0 if found is None else len(found)
    for k in (0.2, 0.5, 0.8):
        t = start + seconds * k
        png = subprocess.run(
            [str(ffmpeg_bin()), *seek_input(src, t), "-frames:v", "1", "-vf", "scale=640:-2", "-f", "image2pipe", "-vcodec", "png", "-"],
            capture_output=True, timeout=120,
        ).stdout
        if not png:
            continue
        img = cv2.imdecode(np.frombuffer(png, np.uint8), cv2.IMREAD_COLOR)
        if img is None:
            continue
        _FACE.setInputSize((img.shape[1], img.shape[0]))
        _, found = _FACE.detect(img)
        most = max(most, 0 if found is None else len(found))
    return most


def stir_of(clip: Path) -> float:
    """How much moves in an upright clip: the mean change of a pixel (0 to 255) between small grey frames a quarter
    second apart (studio.reels.few_pushes). Measured on 36 graded shots on 1 Jan 2027: eight read 0.17 to
    0.22, the others 5.46 or more, nothing between."""
    w, h = 90, 160
    raw = subprocess.run([str(ffmpeg_bin()), "-v", "error", "-i", str(clip), "-vf", f"fps=4,scale={w}:{h},format=gray", "-an", "-f", "rawvideo", "-"],
                         stdin=subprocess.DEVNULL, capture_output=True, timeout=120).stdout
    n = len(raw) // (w * h)
    if n < 2:  # nothing to compare: not known to be still, so it is not given a push for that
        return 255.0
    frames = np.frombuffer(raw[: n * w * h], np.uint8).reshape(n, h, w)
    return round(float(np.abs(np.diff(frames.astype(np.int16), axis=0)).mean()), 2)


# --- how the cut reads (7 Dec 2026) ----------------------------------------------------------------------------------------
HOOK_W = 0.5    # standard deviations of window score for movement in the opening shot's first second
MATCH_W = 0.35  # for a start laid out like the frame the cut leaves (a soft match cut; most cuts stay free)
FLOW_W = 0.25   # for sideways movement that carries on the way the shot before moved
LOOP_W = 0.5    # for a closing shot that ends on a frame like the reel's first
ACTION_W = 0.3  # for a cut on a peak of movement, or one that leaves as the movement settles
ACTION_MIN = 1.5  # grey levels (0 to 255) a peak stands over the second around it, before it counts as one
ACTION_GAP = 0.6  # s between frames at most: a long drone file is read by its keyframes, too far apart to place a peak
FLOW_MIN = 0.3  # px a frame (160 px wide) of sideways movement that counts as a direction


def _layout(frame: np.ndarray) -> np.ndarray:
    """A frame's layout: 16 x 9 cells of brightness, zero mean, unit spread (what a match cut matches)."""
    x = cv2.resize(frame, (16, 9), interpolation=cv2.INTER_AREA).astype(np.float32)
    return ((x - x.mean()) / (x.std() + 1e-6)).ravel()


def _alike(a: np.ndarray, b) -> float:
    b = np.asarray(b, np.float32)
    return float(a @ b / len(a)) if b.size == a.size else 0.0


def _flow_x(f0: np.ndarray, f1: np.ndarray) -> float:
    """Mean sideways movement (px a frame step) from f0 to f1, Farneback optical flow."""
    if f0.shape != f1.shape:
        return 0.0
    flow = cv2.calcOpticalFlowFarneback(f0, f1, None, 0.5, 2, 9, 2, 5, 1.1, 0)
    return float(np.median(flow[..., 0]))


def _at(t: np.ndarray, x: float) -> int:
    return int(np.abs(t - x).argmin())


def _z(values: dict) -> dict:
    if len(values) < 2:
        return {k: 0.0 for k in values}
    v = np.array(list(values.values()), np.float32)
    mu, sd = float(v.mean()), float(v.std())
    return {k: ((x - mu) / sd if sd > 1e-6 else 0.0) for k, x in values.items()}


def _peak(motion, i: int, k: int) -> float:
    """How far frame i's movement stands over the quietest of the k frames either side; 0 when it is not the most of them."""
    around = motion[max(0, i - k):i + k + 1]
    return float(motion[i] - around.min()) if motion[i] >= around.max() else 0.0


def _settle(motion, j: int, k: int) -> float:
    """How far the movement has dropped by frame j, against the k frames before it; 0 when it goes on after j."""
    before, after = motion[max(0, j - k):j], motion[j:j + 2]
    return max(0.0, float(before.max() - after.max())) if len(before) else 0.0


def _action(t, motion, starts, need: float, role, loop_to) -> dict:
    """{start: 0 to 1}: how well the window's cuts sit on the movement, by the better of its two edges. In: on a peak (the
    cut hides in the movement). Out: on a peak, or as the movement settles (the gesture is seen to its end). The
    opening shot's start (HOOK_W) and a looping shot's end (LOOP_W) have rules of their own."""
    gap = float(np.median(np.diff(t))) if len(t) > 2 else 9.0
    if gap > ACTION_GAP:
        return {}
    k, out = max(1, round(1.0 / gap)), {}
    for i in starts:
        j = _at(t, t[i] + need)
        edges = [0.0]
        if role != "hook" and i > 0:  # frame 0 has no frame before it to have moved from
            edges.append(_peak(motion, i, k))
        if not loop_to:
            edges += [_peak(motion, j, k), _settle(motion, j, k)]
        if max(edges) >= ACTION_MIN:
            out[i] = max(edges)
    most = max(out.values(), default=1.0)
    return {i: x / most for i, x in out.items()}  # against the clearest one this clip has


def _cut_terms(frames, t, need, lo_hi, motion, role, prev, loop_to, parts: dict | None = None, action: bool = False) -> dict:
    """{frame index: score to add} for every start in reach: HOOK_W, MATCH_W, FLOW_W, LOOP_W and ACTION_W (best_window).
    parts, when given, gets {frame index: {term: score}} for the record."""
    lo, hi = lo_hi
    starts = [i for i, x in enumerate(t) if lo <= x and x + need <= hi]
    out = _Terms({i: 0.0 for i in starts}, parts)
    if not starts:
        return out
    if role == "hook":
        first = {i: float(motion[(t >= t[i]) & (t <= t[i] + min(1.0, need))].mean() if ((t >= t[i]) & (t <= t[i] + min(1.0, need))).any() else 0.0)
                 for i in starts}
        for i, z in _z(first).items():
            out.add(i, "hook", HOOK_W * z)
    if prev and prev.get("tail"):
        alike = _z({i: _alike(_layout(frames[i]), prev["tail"]) for i in starts})
        for i, z in alike.items():
            out.add(i, "match", MATCH_W * z)
        before = float(prev.get("flowOut") or 0.0)
        if abs(before) >= FLOW_MIN:
            for i in starts:
                j = min(i + 1, len(frames) - 1)
                dx = _flow_x(frames[i], frames[j]) if j != i else 0.0
                if abs(dx) >= FLOW_MIN:
                    out.add(i, "flow", FLOW_W if (dx > 0) == (before > 0) else -FLOW_W)
    if loop_to:
        ends = _z({i: _alike(_layout(frames[_at(t, t[i] + need)]), loop_to) for i in starts})
        for i, z in ends.items():
            out.add(i, "loop", LOOP_W * z)
    if action:
        for i, x in _action(t, motion, starts, need, role, loop_to).items():
            out.add(i, "action", ACTION_W * x)
    return out


class _Terms(dict):
    """A dict of totals that also files each addition under its term (out.add(i, "hook", x))."""

    def __init__(self, base, parts):
        super().__init__(base)
        self.parts = parts if parts is not None else {}

    def add(self, i, term, x):
        self[i] += x
        self.parts.setdefault(i, {})[term] = self.parts.get(i, {}).get(term, 0.0) + x


def _ends(frames, t, start: float, need: float) -> dict:
    """The chosen window's first and last frame layouts and sideways movement, for the next cut (best_window prev)."""
    if len(frames) == 0:
        return {}
    i, j = _at(t, start), _at(t, start + need)
    f_in = _flow_x(frames[i], frames[min(i + 1, len(frames) - 1)]) if i + 1 < len(frames) else 0.0
    f_out = _flow_x(frames[max(j - 1, 0)], frames[j]) if j > 0 else 0.0
    return {"head": [round(float(x), 2) for x in _layout(frames[i])], "tail": [round(float(x), 2) for x in _layout(frames[j])],
            "flowIn": round(f_in, 2), "flowOut": round(f_out, 2)}
