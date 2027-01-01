"""
FILE: studio/cvio.py
PURPOSE: OpenCV reads and writes pictures, and loads its face model, in a folder with any name.
OVERVIEW: On Windows OpenCV's own file functions open a path in the old one-byte alphabet: "C:\\Users\\健二" or "C:\\Users\\Zoë" cannot be
          opened, and imread answers None without an error. Until 0.71.0 a person with such a name in their Windows account had
          every clip marked "unreadable frame" and could make no reel. Python opens the file here, OpenCV gets only the bytes.
USAGE: cvio.imread(path), cvio.imwrite(path, image, params), cvio.face_detector(model, size, score). Never cv2.imread / cv2.imwrite
       (py/tests/test_cvio.py looks for them).
"""
from __future__ import annotations

from pathlib import Path


def imread(path, flags: int | None = None):
    """The picture (turned the way its EXIF says, like cv2.imread), or None when it is missing or not a picture."""
    import cv2
    import numpy as np

    try:
        raw = np.fromfile(str(path), np.uint8)
    except OSError:
        return None
    if not raw.size:
        return None
    try:
        return cv2.imdecode(raw, cv2.IMREAD_COLOR if flags is None else flags)
    except cv2.error:
        return None


def imwrite(path, image, params=()) -> bool:
    import cv2

    ok, raw = cv2.imencode(Path(path).suffix, image, list(params))
    if ok:
        raw.tofile(str(path))
    return bool(ok)


def face_detector(model, size: tuple[int, int] = (320, 320), score: float = 0.9):
    """YuNet from its bytes: FaceDetectorYN.create(path) has the same trouble with the folder's name."""
    import cv2
    import numpy as np

    return cv2.FaceDetectorYN.create("onnx", np.fromfile(str(model), np.uint8), np.empty(0, np.uint8), size, score)
