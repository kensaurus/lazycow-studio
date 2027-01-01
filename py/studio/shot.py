"""
FILE: py/studio/shot.py
PURPOSE: Render one graded shot at an exact output size (9:16 or 16:9).
OVERVIEW: Measures the clip, normalises its levels, then lays the house film
          look on top (S-curve with lifted blacks, warm highlights, cool
          shadows, a touch more saturation, vignette, grain). The 9:16 window
          follows the subject (a face, else the sharpest part) instead of the
          middle of the frame. Optional slow motion for 60 fps phone clips.
          blur=True softens each detected face before the crop.
          Stills: JPEG/PNG/WebP/TIFF, HEIC/AVIF (pillow-heif), DNG and camera RAW (rawpy).
          360 sources (2:1 equirect, or Insta360 dual-fisheye which is stitched first) are not
          cropped: studio.sphere reframes them with an eased virtual-camera move instead.
          Between shots (reels.shot_looks decides, render_shot applies): probe_window measures a
          window once (Lab colour statistics, shake); color_correction pulls a shot's cast toward
          the reel's median (color=, before the look); stab_transforms + stab_filter steady a
          handheld clip with two-pass vidstab (stab=, before the crop). Both default to off here.
DEPENDENCIES: ffmpeg, numpy, opencv, Pillow, pillow-heif, rawpy, studio.config, studio.sphere
USAGE: render_shot(src, start, seconds, out, (1080, 1920), pan=(0.3, 0.7), speed=0.5,
       move=("unroll", 1))
NOTES: Sources are read only. Display size is read from a decoded frame, so a
       phone clip with rotation metadata crops the right way up.
"""
from __future__ import annotations

import os
import subprocess
from dataclasses import dataclass
from pathlib import Path
from uuid import uuid4

import cv2
import numpy as np

from studio import cvio
from studio.config import DATA, ffmpeg_bin


@dataclass
class Measure:
    width: int
    height: int
    lo: tuple[float, float, float]
    hi: tuple[float, float, float]
    mean: float
    cx: float
    cy: float = 0.5
    faces: list | None = None


def _run(cmd: list[str], timeout: int = 60 * 20) -> None:
    try:
        subprocess.run(cmd, check=True, capture_output=True, timeout=timeout)
    except subprocess.CalledProcessError as exc:
        raise RuntimeError((exc.stderr or b"").decode("utf-8", "replace")[-1500:]) from exc


from studio.formats import EIGHT_BIT, SEEKLESS, filter_path, seek_input  # noqa: E402


class ShotError(RuntimeError):
    """A shot that came out wrong (black, white, short, empty) twice: the plain way did not save it either."""


def hdr_prefix(src: Path) -> str:
    """The filter that brings any source to plain 8-bit 4:2:0 BT.709 before the grade (studio.formats.head): HDR
    tone-mapped, BT.2020 converted, interlaced deinterlaced, full range limited, 10/12-bit and 4:2:2/4:4:4 brought to
    8-bit 4:2:0. "" for a plain 8-bit SDR source, whose render is unchanged."""
    from studio import formats

    return formats.prefix(src)


from studio.media import RAW as RAW_EXT, STILL as PHOTO_EXT, only_footage  # noqa: E402


def open_photo(src: Path):
    """Any still as an upright RGB Pillow image: HEIC/AVIF through pillow-heif, camera RAW and
    DNG developed by rawpy (camera white balance), everything else through Pillow."""
    from PIL import Image, ImageOps

    if src.suffix.lower() in RAW_EXT:
        import rawpy

        with rawpy.imread(str(src)) as raw:
            return Image.fromarray(raw.postprocess(use_camera_wb=True, output_bps=8))
    if src.suffix.lower() in {".heic", ".heif", ".avif"}:
        import pillow_heif

        pillow_heif.register_heif_opener()
    with Image.open(src) as im:
        return ImageOps.exif_transpose(im).convert("RGB")


def save_whole(im, dest: Path) -> None:
    """Write a PNG under a temporary name and rename it into place, so a render stopped mid-write (a restart, a crash)
    never leaves a cut-off keyframe that every later render would reuse ("no frame from …png")."""
    import os

    part = dest.with_name(dest.stem + ".part.png")
    im.save(part, format="PNG")
    os.replace(part, dest)


def whole_png(path: Path) -> bool:
    """True when a cached PNG reads to the end; a cut-off one is removed so it is made again."""
    from PIL import Image

    try:
        with Image.open(path) as im:
            im.verify()
        return True
    except Exception:
        path.unlink(missing_ok=True)
        return False


def flat_photo(src: Path) -> Path:
    """A photo as an upright PNG. ffmpeg's JPEG path leaves a green band on these phone files.
    An unstitched 360 (two fisheye circles) comes back stitched to equirect."""
    from hashlib import sha1

    from PIL import Image

    from studio import sphere

    digest = sha1(str(src).encode()).hexdigest()[:16]
    flat = DATA / "keyframes" / f"photo_{digest}.png"
    globe = DATA / "keyframes" / f"sphere_{digest}.png"  # a 360 that came stitched
    seamed = DATA / "keyframes" / f"stitch_{digest}.png"  # a 360 stitched here (rough seams)
    for done in (globe, seamed):
        if done.exists() and whole_png(done):
            return done
    if flat.exists() and whole_png(flat):
        with Image.open(flat) as im:
            if not sphere.is_equirect(*im.size, src):
                return flat
    flat.parent.mkdir(parents=True, exist_ok=True)
    im = open_photo(src)
    if sphere.is_tall_pair(*im.size):
        im = sphere.side_by_side(im)
    if not sphere.is_equirect(*im.size, src):
        im.thumbnail((3840, 3840))
        save_whole(im, flat)
        return flat
    im.thumbnail((5760, 5760))
    # Stitching reads a file, so the layout test runs on the upright copy written here.
    raw = globe.with_name(globe.stem + "_raw.png")
    im.save(raw)
    try:
        if sphere.layout(raw) == "dfisheye":
            sphere.stitch_still(raw, seamed)
            pitch, roll = sphere.level(seamed)
            if (pitch, roll) != (0, 0):
                tilted = seamed.with_name(seamed.stem + "_tilt.png")
                seamed.replace(tilted)
                try:
                    sphere.apply_level(tilted, seamed, pitch, roll)
                finally:
                    tilted.unlink(missing_ok=True)
            result = seamed
        else:
            raw.replace(globe)
            result = globe
    finally:
        raw.unlink(missing_ok=True)
    flat.unlink(missing_ok=True)
    return result


def is_360(src: Path) -> bool:
    """True for a 360 source (stitched or dual-fisheye), from its decoded size."""
    from studio import sphere

    if src.suffix.lower() in PHOTO_EXT:
        from PIL import Image

        with Image.open(flat_photo(src)) as im:
            return sphere.is_equirect(*im.size, src)
    from studio.config import ffprobe_bin

    probe = subprocess.run(
        [str(ffprobe_bin()), "-v", "error", *only_footage(src), "-select_streams", "v:0", "-show_entries", "stream=width,height", "-of", "csv=p=0", str(src)],
        capture_output=True, text=True, encoding="utf-8", errors="replace", timeout=60,
    )
    try:
        w, h = (int(x) for x in probe.stdout.strip().split(",")[:2])
    except ValueError:
        return False
    return sphere.is_equirect(w, h, src)


_DET: dict = {}  # (score threshold) -> detector


def _face_boxes(image, width: int = 640, score: float = 0.75, with_score: bool = False) -> list[tuple]:
    """Face rectangles in full-frame pixels (with the detector's confidence as a fifth value when with_score). Empty
    when the model is missing or nobody is there.
    width / score: the size the frame is read at and the confidence a face needs. Framing reads 640 px at 0.75; blurring
    reads 1280 px at 0.5 (BLUR_DETECT), where missing a face is worse than blurring a shadow: on 29 Nov 2026 two people
    setting up a tent, faces about 60 px in a 1920 px frame, were not found at 640 px at all."""
    model = DATA / "bin" / "face_detection_yunet_2023mar.onnx"
    if not model.exists():
        return []
    h, w = image.shape[:2]
    dw = min(width, w - w % 2)
    dh = max(2, int(round(h * dw / w)))
    dh -= dh % 2 or 0
    small = cv2.resize(image, (dw, max(2, dh)))
    det = _DET.get(score)
    if det is None:
        det = _DET[score] = cvio.face_detector(model, (small.shape[1], small.shape[0]), score)
    det.setInputSize((small.shape[1], small.shape[0]))
    _, found = det.detect(small)
    if found is None:
        return []
    sx, sy = w / small.shape[1], h / small.shape[0]
    boxes = []
    for row in found:
        x, y, bw, bh = (int(row[0] * sx), int(row[1] * sy), int(row[2] * sx), int(row[3] * sy))
        bw -= bw % 2
        bh -= bh % 2
        x -= x % 2
        y -= y % 2
        x, y = max(0, x), max(0, y)
        bw, bh = min(bw, w - x), min(bh, h - y)
        bw -= bw % 2
        bh -= bh % 2
        if bw >= 12 and bh >= 12:
            boxes.append((x, y, bw, bh, float(row[14])) if with_score else (x, y, bw, bh))
    return boxes


def blur_graph(boxes: list[tuple[int, int, int, int]], label: str = "0:v") -> tuple[str, str]:
    """Blur each face on `label`. Returns the filter piece and the label it leaves.
    The radius grows with the box (a sixth of its short side, three passes): on 29 Nov 2026 a fixed radius of 6 left a
    face recognisable at 1080 px. ffmpeg needs a radius under half the plane, and chroma is half size.
    A large box is blurred at a quarter of its size and scaled back (the same blur for a sixteenth of the work): on 30 Nov
    2026 a 4K shot with 23 timed boxes (radius up to 181) ran past the 20-minute limit, since every box's blur runs on
    every frame, its window only decides whether it is laid on."""
    # One split of the source into the base and a copy per face, then the blurred faces laid on the base in turn. A
    # split per face taken from the previous overlay's output made ffmpeg's queues grow with each box (30 Nov 2026,
    # 4K: 16 boxes 1.9 s, 20 boxes 18 s, 23 boxes over 2 minutes for one second of video).
    if not boxes:
        return "", label
    parts = [f"[{label}]split={len(boxes) + 1}[base]" + "".join(f"[cut{i}]" for i in range(len(boxes)))]
    overlays = []
    current = "base"
    for i, box in enumerate(boxes):
        x, y, bw, bh = box[:4]
        # A box with a time window (faces_timed: x, y, w, h, from, to in the input's own seconds) is blurred only then.
        when = f":enable='between(t,{box[4]:.2f},{box[5]:.2f})'" if len(box) >= 6 else ""
        luma = max(4, min(min(bw, bh) // 6, min(bw, bh) // 2 - 1))
        k = BLUR_SHRINK if min(bw, bh) >= 16 * BLUR_SHRINK else 1
        sw, sh = max(2, bw // k - (bw // k) % 2), max(2, bh // k - (bh // k) % 2)
        small = max(2, min(luma // k, min(sw, sh) // 2 - 1))
        chroma = max(1, min(small // 2, min(sw, sh) // 4 - 1))
        shrink = f"scale={sw}:{sh}:flags=area," if k > 1 else ""
        grow = f",scale={bw}:{bh}:flags=bicubic" if k > 1 else ""
        parts.append(f"[cut{i}]crop={bw}:{bh}:{x}:{y},{shrink}boxblur=luma_radius={small}:luma_power=3:chroma_radius={chroma}:chroma_power=3{grow}[face{i}]")
        overlays.append(f"[{current}][face{i}]overlay={x}:{y}{when}[b{i}]")
        current = f"b{i}"
    return ";".join(parts + overlays), current


BLUR_SHRINK = 4  # a box at least 64 px on its short side is blurred at a quarter of its size (blur_graph)


# Faces through a whole shot (29 Nov 2026: the boxes came from one frame, so a person who moved walked out of the blur,
# and the box was tight to the face, so a chin, glasses and a smile showed). Frames are sampled across the shot, each
# box is grown on every side, and boxes that overlap are joined.
BLUR_VERSION = 7               # in shot cache keys: shots blurred an older way (1: one frame at 640 px, radius 6; 3: whole-shot boxes; 4: full-size blur; 5: weak detections blurred on their own; 6: one sure read was enough) are drawn again
BLUR_DETECT = (1280, 0.5)    # width / score faces are looked for at when they are blurred (_face_boxes)
# A face is blurred only when the detector is sure of it (BLUR_STRONG; in a video, twice: SURE_GAP); its weaker detections are then
# kept too, so a face that turns, leaves by an edge or goes dark stays blurred. 30 Nov 2026: at 0.5 on its own the
# detector found faces in takoyaki, logs, embers and foil (0.50-0.77) and blurred whole frames, while every real face
# checked (a tent 60 px away, a person in the grass, a guest at the table) scored 0.80-0.92 at least once, and the
# same guest's face leaving by the top edge scored only 0.66. measure()'s quick 640 px read is not sure enough either
# (it took the takoyaki for a face): its boxes join a track but never make one sure.
# In a video a sure read counts once a second sure read, in another sample no more than SURE_GAP seconds away, overlaps
# it (30 Nov 2026, the v6 renders: a takoyaki scored 0.81-0.82 and a piece of octopus 0.86, each at one moment only, and
# a third of the frame was blurred for up to eight seconds; the guest at the table was sure in five samples, and a
# walking head is sure in samples a quarter-second apart even as its box moves from one track to the next). A head that
# walks fast moves more than its own width between samples (the tent clip: 1192 -> 1290 -> 1478 px a quarter-second
# apart), so the second read may land up to SURE_REACH box sizes away. A still has one sample and keeps the one-read
# rule (still_faces).
BLUR_STRONG = 0.8
SURE_GAP = 0.6
SURE_REACH = 1.5
FACE_SAMPLES = 10            # frames checked per shot (at most one a second)
FACE_PAD = (0.5, 0.6)        # share of a box's width / height added on each side
FACE_MAX_BOXES = 12          # past this the joined boxes are joined again into fewer, larger ones


def pad_box(box: tuple[int, int, int, int], w: int, h: int, pad: tuple[float, float] = FACE_PAD) -> tuple[int, int, int, int]:
    x, y, bw, bh = box
    px, py = int(bw * pad[0]), int(bh * pad[1])
    x0, y0 = max(0, x - px), max(0, y - py)
    x1, y1 = min(w, x + bw + px), min(h, y + bh + py)
    x0 -= x0 % 2
    y0 -= y0 % 2
    nw, nh = x1 - x0, y1 - y0
    return x0, y0, nw - nw % 2, nh - nh % 2


def join_boxes(boxes: list[tuple[int, int, int, int]]) -> list[tuple[int, int, int, int]]:
    """Boxes that overlap or touch become their bounding box, until none do."""
    out = [list(b) for b in boxes]
    changed = True
    while changed:
        changed = False
        for i in range(len(out)):
            for j in range(i + 1, len(out)):
                a, b = out[i], out[j]
                if a[0] <= b[0] + b[2] and b[0] <= a[0] + a[2] and a[1] <= b[1] + b[3] and b[1] <= a[1] + a[3]:
                    x0, y0 = min(a[0], b[0]), min(a[1], b[1])
                    x1, y1 = max(a[0] + a[2], b[0] + b[2]), max(a[1] + a[3], b[1] + b[3])
                    out[i] = [x0, y0, x1 - x0, y1 - y0]
                    out.pop(j)
                    changed = True
                    break
            if changed:
                break
    return [tuple(b) for b in out]


def faces_through(src: Path, start: float, seconds: float, first: list | None, w: int, h: int, frame_at=None) -> list:
    """Every face seen in the shot (src from `start` for `seconds`), padded and joined, in full-frame pixels.
    `first`: the boxes measure() already found. frame_at(t) -> image (a test passes its own)."""
    frame_at = frame_at or (lambda t: _frame(src, t))
    n = max(1, min(FACE_SAMPLES, int(seconds) + 1))
    found = list(first or [])
    for k in range(n):
        try:
            image = frame_at(start + seconds * (k + 0.5) / n)
        except Exception:  # noqa: BLE001 - a frame that will not decode: the others still count
            continue
        if image is not None:
            found += _face_boxes(image, *BLUR_DETECT)
    boxes = join_boxes([pad_box(b, w, h) for b in found])
    while len(boxes) > FACE_MAX_BOXES:
        boxes = join_boxes([pad_box(b, w, h, (0.25, 0.25)) for b in boxes])
    return boxes


# Faces through a shot, in time (30 Nov 2026, a frame-by-frame check of the 29 Nov renders: a face cut off by the top of
# the frame was not found at all, a small face far off in the grass was not found, a walking head slipped out beside
# its box between one-a-second samples, and one box covering everywhere a moving head had been blurred half the frame).
# Each sampled frame is read three ways (whole, inside a border so an edge face is whole to the detector, and in
# enlarged tiles for small faces); samples come four a second; each face is blurred only from the sample before it to
# the sample after it, so the blur follows the head instead of covering its whole path.
FACE_RATE = 4.0              # samples a second
FACE_MAX_FRAMES = 48         # samples per shot at most
EDGE_PAD = (0.25, 0.15)      # border added above and below / left and right, as a share of the frame, for edge faces
TILE_WIDTH = 1600            # width each of the four overlapping tiles is read at, for small faces
TILE_OVERLAP = 0.25          # how far the tiles overlap
TRACK_GROW = 2.5             # a box joins a face's track while the joined box stays under this times its own area
FACE_MAX_TRACKS = 24         # past this the shot falls back to boxes that stay on for the whole shot


def _clip_box(x: int, y: int, bw: int, bh: int, w: int, h: int) -> tuple[int, int, int, int] | None:
    x0, y0 = max(0, x), max(0, y)
    x1, y1 = min(w, x + bw), min(h, y + bh)
    x0 -= x0 % 2
    y0 -= y0 % 2
    nw, nh = x1 - x0, y1 - y0
    nw -= nw % 2
    nh -= nh % 2
    return (x0, y0, nw, nh) if nw >= 12 and nh >= 12 else None


def _scored(box) -> tuple:
    """(x, y, w, h, score): a box from a reader without a score counts as sure."""
    return tuple(box[:5]) if len(box) >= 5 else (*box[:4], 1.0)


def _detect_all(image) -> list[tuple]:
    """Faces on one frame, read whole, inside a border (a face cut by the edge is whole to the detector) and in four
    enlarged overlapping tiles (a small face far off), as (x, y, w, h, score) in full-frame pixels."""
    h, w = image.shape[:2]
    found = [_scored(b) for b in _face_boxes(image, *BLUR_DETECT, True)]
    top, side = int(h * EDGE_PAD[0]), int(w * EDGE_PAD[1])
    framed = cv2.copyMakeBorder(image, top, top, side, side, cv2.BORDER_CONSTANT, value=(0, 0, 0))
    for box in _face_boxes(framed, int(BLUR_DETECT[0] * (1 + 2 * EDGE_PAD[1])), BLUR_DETECT[1], True):
        x, y, bw, bh, sc = _scored(box)
        if (b := _clip_box(x - side, y - top, bw, bh, w, h)):
            found.append((*b, sc))
    tw, th = int(w * (1 + TILE_OVERLAP) / 2), int(h * (1 + TILE_OVERLAP) / 2)
    for ox in (0, w - tw):
        for oy in (0, h - th):
            tile = image[oy:oy + th, ox:ox + tw]
            big = cv2.resize(tile, (TILE_WIDTH, max(2, int(round(th * TILE_WIDTH / tw)))))
            k = tw / TILE_WIDTH
            for box in _face_boxes(big, TILE_WIDTH, BLUR_DETECT[1], True):
                x, y, bw, bh, sc = _scored(box)
                if (b := _clip_box(ox + int(x * k), oy + int(y * k), int(bw * k), int(bh * k), w, h)):
                    found.append((*b, sc))
    return found


def still_faces(image, first: list | None, w: int, h: int) -> list[tuple[int, int, int, int]]:
    """Every face on a still, padded and joined: the ones the detector is sure of when the still is read whole, inside
    a border and in enlarged tiles (30 Nov 2026: a person sitting in the grass, 75 px in a 4K
    photo, was too small for measure()'s 640 px read and went out unblurred)."""
    if image is None:  # measure()'s boxes only when the still cannot be read again
        found = [tuple(b[:4]) for b in (first or [])]
    else:
        found = [b[:4] for b in map(_scored, _detect_all(image)) if b[4] >= BLUR_STRONG]
    return join_boxes([pad_box(b, w, h) for b in found])


def _frames(src: Path, start: float, seconds: float, n: int) -> list[tuple[float, object]]:
    """n frames spread through the shot, decoded in one ffmpeg run: [(seconds from the shot's start, image)]."""
    folder = DATA / "keyframes" / f"_faces_{os.getpid()}_{uuid4().hex[:8]}"
    folder.mkdir(parents=True, exist_ok=True)
    pre = hdr_prefix(src)
    rate = n / max(seconds, 0.05)
    try:
        _run([str(ffmpeg_bin()), "-y", *seek_input(src, start, seconds), "-vf", f"{pre}fps={rate:.4f}",
              "-frames:v", str(n), str(folder / "f%03d.png")], 600)
        files = sorted(folder.glob("f*.png"))
        step = seconds / max(1, len(files))
        return [(step * (i + 0.5), cvio.imread(str(f))) for i, f in enumerate(files)]
    finally:
        for f in folder.glob("*"):
            f.unlink(missing_ok=True)
        folder.rmdir()


def _area(b) -> int:
    return b[2] * b[3]


def _overlap(a, b) -> bool:
    return a[0] <= b[0] + b[2] and b[0] <= a[0] + a[2] and a[1] <= b[1] + b[3] and b[1] <= a[1] + a[3]


def _near(a, b, reach: float = SURE_REACH) -> bool:
    """Does b overlap a grown by `reach` times its larger side on every side (where a moving face can be next)?"""
    g = int(max(a[2], a[3]) * reach)
    return _overlap((a[0] - g, a[1] - g, a[2] + 2 * g, a[3] + 2 * g), b)


def faces_timed(src: Path, start: float, seconds: float, first: list | None, w: int, h: int, offset: float = 0.0,
                frames: list | None = None) -> list:
    """Every face in the shot as (x, y, w, h, from, to): padded, in full-frame pixels, blurred from the sample before it
    was seen to the sample after (seconds on the input's own clock: `offset` is added, for a source opened with a
    coarse seek first). `first`: boxes measure() found near the start. frames: [(t, image)] (a test passes its own).
    Falls back to whole-shot boxes (faces_through's shape) when the faces are too many to follow."""
    n = max(1, min(FACE_MAX_FRAMES, int(seconds * FACE_RATE + 0.999)))
    if frames is None:
        try:
            frames = _frames(src, start, seconds, n)
        except Exception:  # noqa: BLE001 - frames that will not decode: whole-shot boxes, never no blur
            return faces_through(src, start, seconds, first, w, h)
    samples = [(0.0, [(pad_box(b[:4], w, h), 0.0) for b in (first or [])])]
    for t, image in frames:
        if image is None:
            continue
        try:
            samples.append((t, [(pad_box(b[:4], w, h), b[4]) for b in map(_scored, _detect_all(image))]))
        except Exception:  # noqa: BLE001 - one frame that fails: the rest still count
            continue
    samples.sort(key=lambda s: s[0])
    times = [t for t, _ in samples]
    tracks: list[list] = []  # [box, from, to, own area]
    sure = [(k, t, box) for k, (t, boxes) in enumerate(samples) for box, score in boxes if score >= BLUR_STRONG]
    sure = [p for p in sure if any(q[0] != p[0] and abs(q[1] - p[1]) <= SURE_GAP and _near(p[2], q[2]) for q in sure)]
    for k, (t, boxes) in enumerate(samples):
        t0 = max(0.0, (times[k - 1] if k else 0.0) - 0.1)
        t1 = min(seconds, (times[k + 1] if k + 1 < len(times) else seconds) + 0.1)
        for box, _score in boxes:
            for tr in tracks:
                if tr[2] >= t0 - 1e-6 and _overlap(tr[0], box):
                    x0, y0 = min(tr[0][0], box[0]), min(tr[0][1], box[1])
                    x1, y1 = max(tr[0][0] + tr[0][2], box[0] + box[2]), max(tr[0][1] + tr[0][3], box[1] + box[3])
                    joined = (x0, y0, x1 - x0, y1 - y0)
                    if _area(joined) <= TRACK_GROW * max(tr[3], _area(box)):
                        tr[0], tr[2] = joined, max(tr[2], t1)
                        break
            else:
                tracks.append([box, t0, t1, _area(box)])
    # a face the detector was sure of twice, and the weaker reads that follow it
    tracks = [tr for tr in tracks if any(tr[1] <= t <= tr[2] and _overlap(tr[0], b) for _, t, b in sure)]
    if not tracks:
        return []
    if len(tracks) > FACE_MAX_TRACKS:
        return faces_through(src, start, seconds, [tr[0] for tr in tracks], w, h, frame_at=lambda t: None)
    return [(*tr[0], round(tr[1] + offset, 2), round(tr[2] + offset, 2)) for tr in tracks]


def _frame(src: Path, t: float):
    """One decoded frame at display orientation (as measure() reads it)."""
    dest = DATA / "keyframes" / f"_face_{os.getpid()}_{uuid4().hex[:8]}.png"
    dest.parent.mkdir(parents=True, exist_ok=True)
    pre = hdr_prefix(src)
    vf = ["-vf", pre.rstrip(",")] if pre else []
    try:
        _run([str(ffmpeg_bin()), "-y", *seek_input(src, t), "-frames:v", "1", *vf, "-update", "1", str(dest)], 180)
        return cvio.imread(str(dest))
    finally:
        dest.unlink(missing_ok=True)


def measure(src: Path, t: float) -> Measure:
    """Decode one frame at display orientation and read its levels."""
    if src.suffix.lower() in PHOTO_EXT and src.parent != DATA / "keyframes":
        src, t = flat_photo(src), 0.0
    # One file per call: builds run side by side and a shared name was read mid-write.
    dest = DATA / "keyframes" / f"_measure_{os.getpid()}_{uuid4().hex[:8]}.png"
    dest.parent.mkdir(parents=True, exist_ok=True)
    pre = hdr_prefix(src)
    vf = ["-vf", pre.rstrip(",")] if pre else []
    try:
        _run([str(ffmpeg_bin()), "-y", *seek_input(src, t), "-frames:v", "1", *vf, "-update", "1", str(dest)], 180)
        image = cvio.imread(str(dest))
    finally:
        dest.unlink(missing_ok=True)
    if image is None:
        raise RuntimeError(f"no frame from {src}")
    h, w = image.shape[:2]
    small = cv2.resize(image, (480, max(2, int(480 * h / w))))
    rgb = small[..., ::-1].astype(np.float32) / 255.0
    lo = tuple(float(np.percentile(rgb[..., c], 1)) for c in range(3))
    hi = tuple(float(np.percentile(rgb[..., c], 99.5)) for c in range(3))
    gray = cv2.cvtColor(small, cv2.COLOR_BGR2GRAY)
    energy = cv2.GaussianBlur(np.abs(cv2.Laplacian(gray, cv2.CV_32F)), (0, 0), 9)
    xs = np.arange(gray.shape[1], dtype=np.float32)
    ys = np.arange(gray.shape[0], dtype=np.float32)
    cx = float((energy.sum(axis=0) * xs).sum() / (energy.sum() + 1e-6) / gray.shape[1])
    cy = float((energy.sum(axis=1) * ys).sum() / (energy.sum() + 1e-6) / gray.shape[0])
    boxes = _face_boxes(image)
    if boxes:
        cx = sum((x + bw / 2) / w for x, _, bw, _ in boxes) / len(boxes)
        cy = sum((y + bh / 2) / h for _, y, _, bh in boxes) / len(boxes)
    else:
        cx = min(0.82, max(0.18, cx))
        cy = min(0.82, max(0.18, cy))
    return Measure(w, h, lo, hi, float(gray.mean() / 255.0), cx, cy, boxes)


def look_chain(m: Measure, natural: bool = False, safe: bool = False) -> str:
    """Normalise, then the house film look. Night clips keep their dark.
    natural: for a long film. Exposure is evened gently (blacks are never crushed, highlights never pushed), and the
    colour stays what the camera saw: no S-curve, no extra saturation. A look's own grade is laid before this.
    safe: the retry after a shot came out wrong (render_shot): the same look without its levels step."""
    if safe:
        full = look_chain(m, natural)
        return full.split(",", 1)[1] if "," in full else "null"
    luma_lo = sum(m.lo) / 3
    luma_hi = sum(m.hi) / 3
    night = m.mean < 0.22
    parts = []
    if natural:
        lo = [0.0, 0.0, 0.0] if night else [min(0.045, 0.6 * c + 0.4 * luma_lo) for c in m.lo]
        hi = [max(0.88, 0.6 * c + 0.4 * luma_hi) for c in m.hi]
        return ("colorlevels="
                f"rimin={lo[0]:.3f}:gimin={lo[1]:.3f}:bimin={lo[2]:.3f}:rimax={hi[0]:.3f}:gimax={hi[1]:.3f}:bimax={hi[2]:.3f}"
                + ("" if night else ",curves=master='0/0.006 0.25/0.232 0.5/0.5 0.75/0.775 1/0.998',eq=saturation=1.06"))
    lo = [min(0.12, 0.6 * c + 0.4 * luma_lo) for c in m.lo]
    hi = [max(0.70, 0.6 * c + 0.4 * luma_hi) for c in m.hi]
    if night:
        lo = [0.0, 0.0, 0.0]
    parts.append(
        "colorlevels="
        f"rimin={lo[0]:.3f}:gimin={lo[1]:.3f}:bimin={lo[2]:.3f}:"
        f"rimax={hi[0]:.3f}:gimax={hi[1]:.3f}:bimax={hi[2]:.3f}"
    )
    if night:
        parts.append("curves=master='0/0.02 0.3/0.26 0.6/0.62 1/0.98'")
        parts.append("colorbalance=rs=0.0:bs=0.0:rm=0.02:bm=-0.02:rh=0.02:bh=-0.02")
        parts.append("eq=saturation=1.08:contrast=1.03")
    else:
        parts.append("curves=master='0/0.03 0.25/0.215 0.5/0.5 0.75/0.79 1/0.99'")
        parts.append("colorbalance=rs=-0.02:bs=0.02:rm=0.012:bm=-0.008:rh=0.012:gh=0.004:bh=-0.006")
        parts.append("eq=saturation=1.16:contrast=1.04")
    return ",".join(parts)


# ---- One low-resolution decode of a shot's window: colour statistics (colour match) and shake (stabilise) ----

PROBE_PX = 320  # frames are read as PROBE_PX x PROBE_PX (aspect squashed): shifts are kept as a share of each side
PROBE_FPS = 30
PROBE_VERSION = 1  # bump when color_stats or shake_of change, so cached probes are measured again


def window_key(src: Path, start: float, length: float) -> str:
    """Cache key for one window of one source: the file (path, size, mtime) and the window to the millisecond.
    A re-render of the same window reuses its probe and its stabilisation transforms."""
    from hashlib import sha1

    try:
        st = src.stat()
        stamp = f"{st.st_size}:{int(st.st_mtime)}"
    except OSError:
        stamp = "missing"
    return sha1(f"{src.resolve()}|{stamp}|{start:.3f}|{length:.3f}".encode("utf-8")).hexdigest()[:20]


def _probe_dir() -> Path:
    d = DATA / "mezz" / "probe"
    d.mkdir(parents=True, exist_ok=True)
    return d


def color_stats(frames: list) -> dict:
    """Mean and spread of a* and b* (CIE Lab), Lab L and luma (Y', 0-1) over a few RGB uint8 frames."""
    rgb = np.concatenate([f.reshape(-1, 3) for f in frames]).astype(np.float32) / 255.0
    lab = cv2.cvtColor(rgb.reshape(-1, 1, 3), cv2.COLOR_RGB2Lab).reshape(-1, 3)
    luma = rgb @ np.array([0.299, 0.587, 0.114], dtype=np.float32)
    return {
        "L": round(float(lab[:, 0].mean()), 3),
        "a": round(float(lab[:, 1].mean()), 3),
        "b": round(float(lab[:, 2].mean()), 3),
        "aStd": round(float(lab[:, 1].std()), 3),
        "bStd": round(float(lab[:, 2].std()), 3),
        "luma": round(float(luma.mean()), 4),
    }


def shake_of(frames: list, fps: float = PROBE_FPS) -> float | None:
    """Handheld jitter as a percentage of the frame: phase correlation gives the shift between neighbouring
    frames, the shifts add up to the camera path, and the path minus its own 0.5 s moving average is the shake
    (a deliberate pan or walk is slow and stays in the average). Returned as the median of that residue, in %
    of the frame side: a median, so one quick deliberate reframe does not read as shake. None for fewer than
    8 frames. Measured (Nov 2026, 3.6 s windows): DJI aircraft 0.006-0.024, steady phone 0.10-0.18, visibly
    shaky phone 0.28-0.84."""
    if len(frames) < 8:
        return None
    grey = [cv2.cvtColor(f, cv2.COLOR_RGB2GRAY).astype(np.float32) for f in frames]
    h, w = grey[0].shape
    win = cv2.createHanningWindow((w, h), cv2.CV_32F)
    steps = [(0.0, 0.0)]
    for a, b in zip(grey, grey[1:]):
        (dx, dy), _ = cv2.phaseCorrelate(a, b, win)
        steps.append((dx / w, dy / h))
    path = np.cumsum(np.array(steps, dtype=np.float64), axis=0)
    k = max(3, int(round(fps * 0.5)) | 1)
    padded = np.pad(path, ((k // 2, k // 2), (0, 0)), mode="edge")
    kernel = np.ones(k) / k
    smooth = np.stack([np.convolve(padded[:, c], kernel, mode="valid") for c in range(2)], axis=1)
    resid = path - smooth
    return round(float(np.median(np.hypot(resid[:, 0], resid[:, 1]))) * 100, 4)


def probe_window(src: Path, start: float, length: float, photo: bool = False) -> dict:
    """Colour statistics (3 frames at 20/50/80 % of the window) and shake (every frame at 30 fps) from one
    low-resolution ffmpeg decode. Cached per source + window in DATA/mezz/probe. Never raises: a failed read
    comes back with "error" set and no numbers."""
    import json
    import time

    cache = _probe_dir() / f"{window_key(src, start, length)}.json"
    if cache.exists():
        try:
            done = json.loads(cache.read_text(encoding="utf-8"))
            if done.get("v") == PROBE_VERSION:
                return done
        except ValueError:
            pass
    t0 = time.monotonic()
    out: dict = {"v": PROBE_VERSION, "color": None, "shake": None, "frames": 0}
    try:
        if photo or src.suffix.lower() in PHOTO_EXT:
            image = cvio.imread(str(flat_photo(src) if src.parent != DATA / "keyframes" else src))
            if image is None:
                raise RuntimeError(f"no picture in {src.name}")
            small = cv2.resize(image, (PROBE_PX, PROBE_PX), interpolation=cv2.INTER_AREA)[..., ::-1]
            out.update(color=color_stats([small]), frames=1)
        else:
            pre = hdr_prefix(src)
            vf = f"fps={PROBE_FPS},scale={PROBE_PX}:{PROBE_PX}:flags=area," + (pre if pre else "") + "format=rgb24"
            proc = subprocess.run(
                [str(ffmpeg_bin()), "-v", "error", *seek_input(src, start, max(0.1, length)),
                 "-an", "-vf", vf, "-f", "rawvideo", "-pix_fmt", "rgb24", "-"],
                capture_output=True, timeout=600,
            )
            size = PROBE_PX * PROBE_PX * 3
            n = len(proc.stdout) // size
            if n == 0:
                raise RuntimeError((proc.stderr or b"").decode("utf-8", "replace")[-300:] or "no frames")
            frames = np.frombuffer(proc.stdout[: n * size], dtype=np.uint8).reshape(n, PROBE_PX, PROBE_PX, 3)
            picks = sorted({min(n - 1, int(n * f)) for f in (0.2, 0.5, 0.8)})
            out.update(color=color_stats([frames[i] for i in picks]), shake=shake_of(list(frames)), frames=n)
    except Exception as exc:  # measuring never stops a render
        out["error"] = str(exc)[:300]
    out["sec"] = round(time.monotonic() - t0, 2)
    if "error" not in out:
        cache.write_text(json.dumps(out), encoding="utf-8")
    return out


# ---- Colour match: pull each shot's cast part of the way toward the reel's median ----

MATCH_STRENGTH = 0.5
MAX_GAIN = 0.08  # no channel gain moves more than +-8 %
MAX_LUMA = 0.06  # luma moves at most +-6 %
NIGHT_LUMA = 0.22  # the same line look_chain draws: darker shots keep their dark and are not matched


def match_target(stats: list[dict | None]) -> dict | None:
    """The reel's target: the median of each statistic over the shots that take part (day, not 360)."""
    rows = [s for s in stats if s]
    if not rows:
        return None
    return {k: round(float(np.median([r[k] for r in rows])), 4) for k in ("L", "a", "b", "aStd", "bStd", "luma")}


def _lab_to_rgb(L: float, a: float, b: float) -> np.ndarray:
    px = np.array([[[L, a, b]]], dtype=np.float32)
    return np.clip(cv2.cvtColor(px, cv2.COLOR_Lab2RGB).reshape(3).astype(np.float64), 1e-3, 1.0)


def color_correction(stats: dict | None, target: dict | None, strength: float = MATCH_STRENGTH) -> dict:
    """Per-channel gains that move this shot's mean a*/b* `strength` of the way to the target's, at its own
    lightness, and its luma the same share of the way to the target luma. The colour part keeps luma; luma
    is clamped to +-6 % and each final channel gain to +-8 %. Identity (gains 1, empty filter) when the stats
    equal the target. filter is a colorchannelmixer step, placed before look_chain."""
    if not stats or not target:
        return {"gains": [1.0, 1.0, 1.0], "luma": 1.0, "filter": ""}
    weights = np.array([0.299, 0.587, 0.114])
    a = stats["a"] + strength * (target["a"] - stats["a"])
    b = stats["b"] + strength * (target["b"] - stats["b"])
    now = _lab_to_rgb(stats["L"], stats["a"], stats["b"])
    want = _lab_to_rgb(stats["L"], a, b)
    gains = want / now
    gains *= float(weights @ now) / float(weights @ (now * gains))  # colour only: luma unchanged
    luma = 1.0
    if stats.get("luma") and target.get("luma"):
        luma = 1.0 + strength * (target["luma"] / stats["luma"] - 1.0)
        luma = min(1.0 + MAX_LUMA, max(1.0 - MAX_LUMA, luma))
    final = np.clip(gains * luma, 1.0 - MAX_GAIN, 1.0 + MAX_GAIN)
    final = [round(float(g), 4) for g in final]
    if all(abs(g - 1.0) < 0.002 for g in final):
        return {"gains": [1.0, 1.0, 1.0], "luma": round(luma, 4), "filter": ""}
    return {
        "gains": final,
        "luma": round(luma, 4),
        "filter": f"colorchannelmixer=rr={final[0]:.4f}:gg={final[1]:.4f}:bb={final[2]:.4f}",
    }


# ---- Stabilise: handheld phone clips only, two-pass vidstab, transforms cached per source + window ----

# shake_of units (% of the frame side). Calibrated on the ranch's footage (Nov 2026): DJI 0.006-0.024, steady
# phone 0.10-0.18, shaky phone 0.28-0.84; vidstab halved the shaky ones. 0.20 sits in the gap.
SHAKE_AUTO = 0.20
STAB_MODES = ("auto", "off", "on")


def has_vidstab() -> bool:
    """True when the studio's ffmpeg was built with libvidstab (vidstabdetect + vidstabtransform)."""
    global _VIDSTAB
    if _VIDSTAB is None:
        try:
            listing = subprocess.run([str(ffmpeg_bin()), "-hide_banner", "-filters"], capture_output=True, text=True, encoding="utf-8", errors="replace", timeout=60).stdout
            _VIDSTAB = "vidstabdetect" in listing and "vidstabtransform" in listing
        except (OSError, subprocess.SubprocessError):
            _VIDSTAB = False
    return _VIDSTAB


_VIDSTAB: bool | None = None


def is_drone(src: Path, device: str | None = None) -> bool:
    """A DJI aircraft clip (the catalog's device, or DJI's file name). Gimbal footage needs no stabilising."""
    return (device or "").lower() == "dji" or src.name.upper().startswith("DJI_")


def stab_decision(mode: str, shake: float | None, *, photo: bool = False, is360: bool = False, drone: bool = False,
                  ai: bool = False, vidstab: bool = True, threshold: float = SHAKE_AUTO) -> tuple[bool, str]:
    """(stabilise?, reason). Photos, 360 shots, drone clips and AI clips are never stabilised. "off" never;
    "on" every other video clip whatever its shake; "auto" only when the measured shake reaches the threshold."""
    mode = mode if mode in STAB_MODES else "auto"
    if mode == "off":
        return False, "off"
    if photo:
        return False, "photo"
    if is360:
        return False, "360"
    if drone:
        return False, "drone"
    if ai:
        return False, "AI clip"
    if not vidstab:
        return False, "this ffmpeg has no vidstab"
    if mode == "on":
        return True, "on"
    if shake is None:
        return False, "shake not measured"
    if shake >= threshold:
        return True, f"shake {shake:.3f} >= {threshold:g}"
    return False, f"shake {shake:.3f} < {threshold:g}"


def _ffesc(path: Path) -> str:
    """ffmpeg filter arguments treat a drive-letter colon as a separator."""
    return filter_path(path.resolve())


def stab_transforms(src: Path, start: float, length: float) -> Path:
    """Pass 1 (vidstabdetect) over exactly the frames render_shot reads, cached in DATA/mezz/stab by
    window_key; a re-render reuses the file. Raises RuntimeError when ffmpeg fails."""
    d = DATA / "mezz" / "stab"
    d.mkdir(parents=True, exist_ok=True)
    trf = d / f"{window_key(src, start, length)}.trf"
    if trf.exists() and trf.stat().st_size > 0:
        return trf
    part = trf.with_name(trf.stem + f".{os.getpid()}.part")
    try:
        _run([str(ffmpeg_bin()), "-y", *seek_input(src, start, length), "-an",
              "-vf", f"vidstabdetect=shakiness=6:accuracy=9:stepsize=6:result='{_ffesc(part)}'", "-f", "null", "-"], 600)
        os.replace(part, trf)
    finally:
        part.unlink(missing_ok=True)
    return trf


def stab_filter(trf: Path) -> str:
    """Pass 2: smooth the camera path over ~0.5 s each side and zoom just enough that no border shows."""
    return f"vidstabtransform=input='{_ffesc(trf)}':smoothing=15:optzoom=1:interpol=bicubic"


def crop_for(m: Measure, out_w: int, out_h: int, cx: float) -> tuple[int, int, int, int]:
    target = out_w / out_h
    if m.width / m.height >= target:
        ch = m.height - m.height % 2
        cw = int(ch * target)
        cw -= cw % 2
        x = int(round(cx * m.width - cw / 2))
        return cw, ch, max(0, min(m.width - cw, x)), 0
    cw = m.width - m.width % 2
    ch = int(cw / target)
    ch -= ch % 2
    y = int(round(m.cy * m.height - ch / 2))
    return cw, ch, 0, max(0, min(m.height - ch, y))


def _room(at: float, crop: float, whole: float, *offsets: float) -> float:
    """The focus moved just enough that the crop, at each of these offsets from it (in crops), stays inside the photo."""
    low, high = crop / 2 - min(0, *offsets) * crop, whole - crop / 2 - max(0, *offsets) * crop
    return min(max(at, low), high) if low <= high else at


def glide_clip(src: Path, size: tuple[int, int], seconds: float, glide: dict, out: Path, fps: int = 30) -> Path:
    """A clip of a camera travelling over a photo, from one crop to another (glide: studio.happening glide_path). Each frame is drawn from the photo at
    sub-pixel places (ffmpeg's zoompan steps by whole pixels and trembles), lossless, for render_shot to grade."""
    img = cvio.imread(str(flat_photo(src)))
    if img is None:
        raise RuntimeError(f"cannot read {src}")
    h, w = img.shape[:2]
    out_w, out_h = size
    focus, start, end = glide["focus"], glide["from"], glide["to"]
    wide = min(w, h * out_w / out_h)  # the widest crop of the frame's shape, in the photo's pixels
    frames = max(2, round(seconds * fps))
    # The photo is halved while the closest crop still has twice the pixels the frame needs: a 48 MP one stays sharp and quick.
    while wide / max(start[2], end[2]) > 2 * out_w:
        img, w, h, wide = cv2.resize(img, (w // 2, h // 2), interpolation=cv2.INTER_AREA), w // 2, h // 2, wide / 2
    out.parent.mkdir(parents=True, exist_ok=True)
    enc = subprocess.Popen([str(ffmpeg_bin()), "-y", "-v", "error", "-f", "rawvideo", "-pix_fmt", "bgr24", "-s", f"{out_w}x{out_h}", "-r", str(fps), "-i", "-",
                            "-c:v", "ffv1", "-pix_fmt", "yuv444p", str(out)], stdin=subprocess.PIPE)
    try:
        for f in range(frames):
            t = f / (frames - 1)
            t = 0.45 * t + 0.55 * (1 - (1 - t) ** 3)  # quick into the cut, then settling, and never quite still
            right, down = (a + (b - a) * t for a, b in zip(start[:2], end[:2]))
            zoom = start[2] * (end[2] / start[2]) ** t
            cw = wide / zoom
            ch = cw * out_h / out_w
            # The path stays its own length at the photo's edge: the focus gives way, not the travel.
            fx, fy = _room(focus[0] * w, cw, w, start[0], end[0]), _room(focus[1] * h, ch, h, start[1], end[1])
            cx, cy = min(max(fx + right * cw, cw / 2), w - cw / 2), min(max(fy + down * ch, ch / 2), h - ch / 2)
            k = out_w / cw
            m = np.float32([[k, 0, out_w / 2 - k * cx], [0, k, out_h / 2 - k * cy]])
            enc.stdin.write(cv2.warpAffine(img, m, size, flags=cv2.INTER_AREA if k < 0.5 else cv2.INTER_CUBIC, borderMode=cv2.BORDER_REPLICATE).tobytes())
        enc.stdin.close()
        if enc.wait(120):
            raise RuntimeError(f"the camera over {src.name} could not be drawn")
    finally:
        if enc.poll() is None:
            enc.kill()
    return out


def _input(src: Path, start: float, length: float, photo: bool) -> list[str]:
    """A still loops for the shot length; motion comes from Remotion's push-in."""
    if photo:
        return ["-loop", "1", "-framerate", "30", "-t", f"{length:.3f}", "-i", str(src)]
    return seek_input(src, start, length)


def speed_filter(speed: float, ramp: float | None, source_len: float) -> list[str]:
    """The timing step of a shot: none at 1x, setpts at a steady speed, or a speed ramp (7 Dec 2026, studio.arcs
    "ramp"): the speed eases from 1x down to `ramp` across the shot, linearly in source time, so the picture slows into
    the cut with no step. Output time for source time u of D seconds: D/(r-1) * ln(1 + (r-1) u / D), which is the
    shot's length when speed = (r-1)/ln(r) (arcs.RAMP_AVG)."""
    if ramp and 0 < ramp < 1 and source_len > 0:
        k = ramp - 1.0
        return [f"setpts={source_len / k:.6f}*log(1+({k / source_len:.6f})*(PTS-STARTPTS)*TB)/TB"]
    return [f"setpts={1 / speed:.4f}*PTS"] if speed != 1.0 else []


def render_shot(
    src: Path,
    start: float,
    seconds: float,
    out: Path,
    size: tuple[int, int],
    pan: tuple[float, float] | None = None,
    speed: float = 1.0,
    keep_audio: bool = True,
    blur: bool = False,
    move: tuple[str, int] | None = None,
    color: str = "",
    stab: Path | None = None,
    natural: bool = False,
    lut: str | None = None,
    lut_strength: float = 1.0,
    reverse: bool = False,
    ramp: float | None = None,
) -> Path:
    """One graded shot (_make_shot), read back at once (studio.formats.problem). A shot that came out black, white,
    short or empty while its source was fine is made again the plain way (no levels step, colour match, steadying or
    colour preset) and checked again; wrong twice raises ShotError naming the file, seconds into the build instead
    of after the long render. Arguments as _make_shot. Written to "<name>.part" and renamed when it is whole: a build
    that was stopped mid-shot left half a file under the final name, and every later build used it and failed."""
    import os

    from studio import formats

    final, out = out, out.with_name(f"{out.stem}.part{out.suffix}")

    kw = dict(pan=pan, speed=speed, keep_audio=keep_audio, blur=blur, move=move, color=color, stab=stab, natural=natural,
              lut=lut, lut_strength=lut_strength, reverse=reverse, ramp=ramp)
    m = _make_shot(src, start, seconds, out, size, **kw)
    why = formats.problem(out, seconds, m.mean if m else None)
    if not why:
        if out.exists():
            os.replace(out, final)
        return final
    print(f"SHOT {src.name} at {start:.1f} s {why}; made again the plain way", flush=True)
    m = _make_shot(src, start, seconds, out, size, **{**kw, "color": "", "stab": None, "lut": None}, safe=True)
    again = formats.problem(out, seconds, m.mean if m else None)
    if again:
        out.unlink(missing_ok=True)
        raise ShotError(f"{src.name} at {start:.1f} s {again}, also when made the plain way. "
                        "Swap this shot for another clip, or pick another moment of it.")
    print(f"SHOT {src.name} at {start:.1f} s fixed: the plain way came out right", flush=True)
    if out.exists():
        os.replace(out, final)
    return final


def _make_shot(
    src: Path,
    start: float,
    seconds: float,
    out: Path,
    size: tuple[int, int],
    pan: tuple[float, float] | None = None,
    speed: float = 1.0,
    keep_audio: bool = True,
    blur: bool = False,
    move: tuple[str, int] | None = None,
    color: str = "",
    stab: Path | None = None,
    natural: bool = False,
    lut: str | None = None,
    lut_strength: float = 1.0,
    safe: bool = False,
    reverse: bool = False,
    ramp: float | None = None,
) -> Measure:
    """safe: the retry (render_shot): every source brought to 8-bit first and the look without its levels step.
    Returns the source's Measure (its brightness judges the result).
    natural: a long film's finish (look_chain natural; no vignette, no added grain).
    seconds is the output length. speed < 1 is slow motion. move = (sphere move, direction)
    for a 360 source; a 360 without one gets a calm pan.
    color: a colour-match step (color_correction()["filter"]) laid before the look grade; "" leaves the
    chain exactly as it was. stab: vidstab transforms from stab_transforms() for this window; None (the
    default) does not stabilise. A 360 source ignores both.
    lut: a colour preset (studio.lut) laid right after the look grade, at lut_strength (0..1); None (the
    default) leaves the chain exactly as it was. A 360 source takes it too.
    reverse: play the window backwards (studio.arcs "reverse": clouds, a drone pull-back), silent. It is laid after the
    crop and scale, so ffmpeg holds a few seconds of output frames, not of the full-size source. A photo or a 360
    source ignores it."""
    from studio import lut as luts
    from studio import sphere

    lut_parts = [f] if lut and (f := luts.filter(lut, lut_strength)) else []
    out.parent.mkdir(parents=True, exist_ok=True)
    out_w, out_h = size
    original = src
    photo = src.suffix.lower() in PHOTO_EXT
    if photo:
        src, start, speed, keep_audio, reverse = flat_photo(src), 0.0, 1.0, False, False
    if reverse and Path(src).suffix.lower() in SEEKLESS:  # its -t bounds the output, not the input: reverse would hold the file
        reverse = False
    m = measure(src, start + (0.0 if photo else 0.3))
    if blur and m.faces is not None:
        # A still keeps its own boxes, padded; a 360 lens every face through the shot (faces_through); any other shot
        # each face in time (faces_timed), on the input's own clock: a source opened with a coarse seek first
        # (formats.SEEKLESS) starts its clock that much earlier.
        from studio.formats import PRE_ROLL
        if photo:
            try:
                still = cvio.imread(str(src))
            except Exception:  # noqa: BLE001 - an unreadable still keeps measure()'s boxes
                still = None
            m.faces = still_faces(still, m.faces, m.width, m.height)
        elif sphere.is_equirect(m.width, m.height, original):
            m.faces = faces_through(src, start, seconds * speed, m.faces, m.width, m.height)
        else:
            offset = (start - max(0.0, start - PRE_ROLL)) if src.suffix.lower() in SEEKLESS else 0.0
            m.faces = faces_timed(src, start, seconds * speed, m.faces, m.width, m.height, offset=offset)
    if sphere.is_equirect(m.width, m.height, original):
        pair = None if photo else sphere.pair_of(original)  # one lens per file: stitched from both
        rough = False if pair else (src.name.startswith("stitch_") if photo else sphere.layout(src) == "dfisheye")
        _render_360(src, start, seconds, out, size, m, speed, keep_audio and not photo, blur, move or ("pan", 1), photo, rough=rough,
                    lut_parts=lut_parts, pair=pair, safe=safe, natural=natural)
        return m
    a, b = pan if pan else (m.cx, m.cx)
    cw, ch, x0, y0 = crop_for(m, out_w, out_h, a)
    _, _, x1, y1 = crop_for(m, out_w, out_h, b)
    source_len = seconds * speed
    timing = speed_filter(speed, ramp if not photo else None, source_len)
    t_expr = f"t/{seconds:.3f}"
    x_expr = f"{x0}+({x1}-{x0})*{t_expr}"
    y_expr = f"{y0}+({y1}-{y0})*{t_expr}"
    chain = []
    pre = hdr_prefix(src) or (EIGHT_BIT + "," if safe else "")
    if pre:
        chain.append(pre.rstrip(","))
    # Stabilise the whole source frame before the moving crop picks its window.
    stab_parts = [stab_filter(stab)] if stab and not photo else []
    chain += stab_parts
    chain += timing
    color_parts = [color] if color else []
    chain += [
        f"crop={cw}:{ch}:x='{x_expr}':y='{y_expr}'",
        f"scale={out_w}:{out_h}:flags=lanczos",
        *(["reverse"] if reverse else []),
        *color_parts,
        look_chain(m, natural, safe),
        *lut_parts,
        *([] if natural else ["vignette=angle=PI/8:mode=forward", "noise=alls=4:allf=t+u"]),
        "fps=30",
        "format=yuv420p",
    ]
    portrait_in_wide = m.height > m.width and out_w > out_h
    if portrait_in_wide:
        # A phone held upright, shown in 16:9: the picture whole in the middle,
        # a soft, dark copy of itself behind. Cropping it to a strip would lose the subject.
        pre_parts = [p for p in chain[: 1 if pre else 0]]
        speed_parts = list(timing)
        # An RGB still graded before split/boxblur crashes ffmpeg 8 (access violation); YUV first.
        photo_parts = ["format=yuv444p"] if photo else []
        head = ",".join(photo_parts + pre_parts + stab_parts + speed_parts + color_parts + [look_chain(m, natural, safe)] + lut_parts) or "null"
        graph = (
            f"[0:v]{head},split[a][b];"
            f"[a]scale={out_w}:{out_h}:force_original_aspect_ratio=increase,crop={out_w}:{out_h},boxblur=28:2,eq=brightness=-0.12:saturation=0.8[bg];"
            f"[b]scale=-2:{out_h}:flags=lanczos[fg];"
            f"[bg][fg]overlay=(W-w)/2:0,{'reverse,' if reverse else ''}{'' if natural else 'vignette=angle=PI/8:mode=forward,noise=alls=4:allf=t+u,'}fps=30,format=yuv420p[v]"
        )
        if blur and m.faces:
            piece, last = blur_graph(m.faces)
            graph = piece + ";" + graph.replace("[0:v]", f"[{last}]", 1)
        cmd = [str(ffmpeg_bin()), "-y", *_input(src, start, source_len, photo), "-filter_complex", graph, "-map", "[v]"]
        if keep_audio and speed == 1.0 and not reverse:
            cmd += ["-map", "0:a?"]
    elif blur and m.faces:
        piece, last = blur_graph(m.faces)
        graph = piece + f";[{last}]{','.join(chain)}[v]"
        cmd = [str(ffmpeg_bin()), "-y", *_input(src, start, source_len, photo), "-filter_complex", graph, "-map", "[v]"]
    else:
        cmd = [str(ffmpeg_bin()), "-y", *_input(src, start, source_len, photo), "-vf", ",".join(chain)]
    if keep_audio and speed == 1.0 and not reverse:
        cmd += ["-c:a", "aac", "-aac_coder", "fast", "-ar", "48000", "-ac", "2", "-b:a", "160k"]
    else:
        cmd += ["-an"]
    cmd += ["-t", f"{seconds:.3f}", "-c:v", "libx264", "-preset", "medium", "-crf", "15", str(out)]
    _run(cmd)
    return m


def _render_360(src, start, seconds, out, size, m, speed, keep_audio, blur, move, photo, rough=False, lut_parts=(), pair=None,
                safe=False, natural=False) -> Path:
    """A 360 source reframed to a flat (or tiny-planet) shot with an eased virtual-camera move.
    move = (name, direction) or (name, direction, head, tail): head / tail a sphere transition
    (whip, rollx, tilt, planetx) the shot starts / ends with, or None. A fifth part, 0..1, says where across the
    sphere the camera ends (a person chose what to look at); without it the move starts on what stands out.
    Faces are blurred on the sphere before reprojection, so the blur follows the move.
    rough: stitched here from dual fisheye without lens calibration, so the seams and poles
    do not line up; the camera then stays inside one lens (a pan, no planet).
    pair: the _10_ lens file of a raw pair (src is the _00_ one): the two are stitched first."""
    from studio import sphere

    name, direction, *edges = move
    head_tr, tail_tr = (list(edges) + [None, None])[:2]
    if rough:
        name = "pan"
        head_tr, tail_tr = (None if t in ("planetx", "tilt") else t for t in (head_tr, tail_tr))
    elif pair is not None and name in sphere.SG_MOVES:
        # A raw pair is stitched without lens calibration: a tiny planet or rabbit hole shows the seam as a straight
        # line through the middle (checked 13 Nov). Flat moves rest inside a lens; planets stay for clean 360 files.
        name = {"planet": "drone", "unroll": "reveal", "rabbit": "lookaround", "morph": "roll", "crystal": "drone"}[name]
        head_tr, tail_tr = (None if t == "planetx" else t for t in (head_tr, tail_tr))
    script = DATA / "tmp" / "sendcmd" / f"{out.stem}_{uuid4().hex[:8]}.cmd"
    chain = []
    pre = hdr_prefix(src) or (EIGHT_BIT + "," if safe else "")
    if pre:
        chain.append(pre.rstrip(","))
    fisheye = pair is None and not photo and sphere.layout(src) == "dfisheye"
    if fisheye:
        chain.append(sphere.DFISHEYE_PRE)
    if speed != 1.0:
        chain.append(f"setpts={1/speed:.4f}*PTS")
    if len(edges) > 2 and edges[2] is not None:
        yaw0 = sphere.ending_on(float(edges[2]), name, seconds, direction)
    elif rough or (pair is not None and name == "pan"):
        yaw0 = sphere.lens_centre(direction, seconds)  # a pan stays inside one lens, off the seams
    elif pair is not None:
        yaw0 = sphere.seam_safe_yaw0(name, seconds, direction)  # holds and slow ends rest inside a lens
    else:
        yaw0 = (m.cx - 0.5) * 360
    chain += sphere.chain(name, seconds, size, script, direction=direction, yaw0=yaw0, head=head_tr, tail=tail_tr)
    chain += [look_chain(m, natural, safe), *(() if safe else lut_parts), *(() if natural else ("noise=alls=4:allf=t+u",)), "fps=30", "format=yuv420p"]
    body = ",".join(chain)
    head = [str(ffmpeg_bin()), "-y", *_input(src, start, seconds * speed, photo)]
    if pair is not None:
        head += _input(pair, start, seconds * speed, photo)
        piece, lens0 = "", "0:v"
        if blur and m.faces:  # faces found on the _00_ lens are blurred there, before the stitch
            piece, lens0 = blur_graph(m.faces)
            piece += ";"
        stitch = sphere.pair_pre(sphere.pair_fov(src), (5760, 2880), inputs=(lens0, "1:v"))
        cmd = head + ["-filter_complex", f"{piece}{stitch},{body}[v]", "-map", "[v]"]
        if keep_audio and speed == 1.0:
            cmd += ["-map", "0:a?"]
    elif blur and m.faces:
        piece, last = blur_graph(m.faces)
        cmd = head + ["-filter_complex", piece + f";[{last}]{body}[v]", "-map", "[v]"]
        if keep_audio and speed == 1.0:
            cmd += ["-map", "0:a?"]
    else:
        cmd = head + ["-filter_complex", f"[0:v]{body}[v]", "-map", "[v]"]
        if keep_audio and speed == 1.0:
            cmd += ["-map", "0:a?"]
    if keep_audio and speed == 1.0:
        cmd += ["-c:a", "aac", "-aac_coder", "fast", "-ar", "48000", "-ac", "2", "-b:a", "160k"]
    else:
        cmd += ["-an"]
    cmd += ["-t", f"{seconds:.3f}", "-c:v", "libx264", "-preset", "medium", "-crf", "15", str(out)]
    try:
        _run(cmd)
    finally:
        script.unlink(missing_ok=True)
    return out


def before_after(src: Path, t: float, out: Path, size: tuple[int, int] = (1080, 1920)) -> Path:
    """Left half as shot, right half graded, same crop. Proof that a grade happened."""
    if src.suffix.lower() in PHOTO_EXT:
        src, t = flat_photo(src), 0.0
    m = measure(src, t)
    cw, ch, x, y = crop_for(m, size[0], size[1], m.cx)
    base = f"{hdr_prefix(src)}crop={cw}:{ch}:{x}:{y},scale={size[0]}:{size[1]}"
    graph = (
        f"[0:v]{base},split[a][b];"
        f"[b]{look_chain(m)},vignette=angle=PI/8[g];"
        f"[a]crop={size[0]//2}:{size[1]}:0:0[l];"
        f"[g]crop={size[0]//2}:{size[1]}:{size[0]//2}:0[r];"
        "[l][r]hstack,drawbox=x=iw/2-1:y=0:w=3:h=ih:color=white@0.9:t=fill"
    )
    out.parent.mkdir(parents=True, exist_ok=True)
    _run([str(ffmpeg_bin()), "-y", "-ss", f"{t:.3f}", *only_footage(src), "-i", str(src), "-frames:v", "1", "-filter_complex", graph, "-update", "1", str(out)], 180)
    return out
