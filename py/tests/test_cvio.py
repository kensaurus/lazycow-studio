"""OpenCV opens no path with Japanese or accented letters on Windows, and says nothing: 1 Jan 2027, a new person called 健二 could
install the studio, and every clip stayed "unreadable frame"."""
import json
import re
from pathlib import Path

import cv2
import numpy as np
import pytest

from studio import cvio, library


@pytest.mark.parametrize("name", ["plain", "健二", "Zoë", "テスト [2026] & co"])
def test_pictures_and_the_face_model_open_in_a_folder_of_any_name(tmp_path, name):
    folder = tmp_path / name
    folder.mkdir()
    picture = np.full((40, 60, 3), (10, 120, 240), np.uint8)
    for file in ("a.png", "a.jpg"):
        assert cvio.imwrite(folder / file, picture, [cv2.IMWRITE_JPEG_QUALITY, 95] if file.endswith("jpg") else ())
        back = cvio.imread(folder / file)
        assert back is not None and back.shape == (40, 60, 3) and abs(int(back[20, 30, 2]) - 240) < 6
    assert cvio.imread(folder / "missing.jpg") is None
    (folder / "empty.jpg").write_bytes(b"")
    (folder / "text.jpg").write_text("not a picture", encoding="utf-8")
    assert cvio.imread(folder / "empty.jpg") is None and cvio.imread(folder / "text.jpg") is None


def test_a_photo_is_turned_the_way_its_camera_says(tmp_path):
    from PIL import Image

    im = Image.new("RGB", (60, 40))
    exif = im.getexif()
    exif[0x0112] = 6
    im.save(tmp_path / "turned.jpg", exif=exif)
    assert cvio.imread(tmp_path / "turned.jpg").shape == cv2.imread(str(tmp_path / "turned.jpg")).shape == (60, 40, 3)


def test_nothing_hands_opencv_a_path():
    for f in Path(cvio.__file__).parent.rglob("*.py"):
        if f.name != "cvio.py":
            assert not re.search(r"cv2\.(imread|imwrite|imreadmulti|FaceDetectorYN|VideoCapture|VideoWriter)\b", f.read_text(encoding="utf-8")), f"{f.name}: use studio.cvio"


def test_clips_left_aside_for_the_folders_name_are_looked_at_again():
    assert library._tries(json.dumps({"error": "unreadable frame", "tries": 3})) == 0
    assert library._tries(json.dumps({"error": "unreadable picture", "tries": 3})) == library.LOOKS
