"""Face blur through a whole shot (29 Nov 2026: a face measured on one frame walked out of the blur, and a tight box
with a radius of 6 left glasses, a chin and a smile recognisable at 1080 px)."""
import re

from studio import shot


def test_a_box_grows_on_every_side_and_stays_in_the_frame_on_even_pixels():
    x, y, w, h = shot.pad_box((100, 100, 40, 50), 1920, 1080)
    assert (x, y) == (80, 70) and (w, h) == (80, 110)  # half the width / 0.6 of the height on each side
    edge = shot.pad_box((0, 0, 40, 40), 50, 50)
    assert edge[0] == 0 and edge[1] == 0 and edge[0] + edge[2] <= 50 and edge[1] + edge[3] <= 50
    assert all(v % 2 == 0 for v in shot.pad_box((101, 99, 41, 53), 1920, 1080))


def test_overlapping_boxes_join_and_separate_ones_stay():
    joined = shot.join_boxes([(0, 0, 10, 10), (5, 5, 10, 10), (100, 100, 10, 10)])
    assert sorted(joined) == [(0, 0, 15, 15), (100, 100, 10, 10)]


def test_faces_are_looked_for_across_the_whole_shot(monkeypatch):
    seen_at = []

    def frame_at(t):
        seen_at.append(round(t, 2))
        return t  # stands for an image; _face_boxes below reads the time

    # A person walks from the left to the right of the frame during the shot.
    monkeypatch.setattr(shot, "_face_boxes", lambda image, *a: [(int(100 + image * 100), 400, 60, 60)])
    boxes = shot.faces_through(None, 0.0, 8.0, [(100, 400, 60, 60)], 1920, 1080, frame_at=frame_at)
    assert len(seen_at) == 9 and seen_at[0] > 0 and seen_at[-1] < 8.0  # up to one sample a second, inside the shot
    x0 = min(b[0] for b in boxes)
    x1 = max(b[0] + b[2] for b in boxes)
    assert x0 <= 100 - 30 and x1 >= 100 + 7.6 * 100 + 60, "the blur covers where the face was at the start and the end"
    assert len(boxes) <= shot.FACE_MAX_BOXES


def test_a_frame_that_will_not_decode_does_not_stop_the_rest(monkeypatch):
    def frame_at(t):
        if t < 1:
            raise RuntimeError("no frame")
        return t

    monkeypatch.setattr(shot, "_face_boxes", lambda image, *a: [(500, 300, 40, 40)])
    assert shot.faces_through(None, 0.0, 3.0, [], 1920, 1080, frame_at=frame_at)


def test_the_blur_radius_grows_with_the_face_and_stays_inside_ffmpeg_limits():
    piece, last = shot.blur_graph([(0, 0, 240, 300), (10, 10, 16, 16)])
    radii = [int(r) for r in re.findall(r"luma_radius=(\d+)", piece)]
    chroma = [int(r) for r in re.findall(r"chroma_radius=(\d+)", piece)]
    assert radii[0] == 40 and radii[0] > 6, "a large face is blurred far harder than the old radius 6"
    assert radii[1] <= 16 // 2 - 1 and chroma[1] <= 16 // 4 - 1
    assert "luma_power=3" in piece and last == "b1"
