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
    # A large face is blurred at a quarter of its size and scaled back: the radius there times 4 is the blur it gets.
    assert radii[0] * shot.BLUR_SHRINK == 40, "a large face is blurred far harder than the old radius 6"
    assert "crop=240:300:0:0,scale=60:74:flags=area," in piece and ",scale=240:300:flags=bicubic[face0]" in piece
    assert radii[1] <= 16 // 2 - 1 and chroma[1] <= 16 // 4 - 1
    assert "crop=16:16:10:10,boxblur" in piece, "a small face is blurred at its own size"
    assert "luma_power=3" in piece and last == "b1"


def test_a_shot_with_many_timed_4k_boxes_renders_in_reasonable_time(tmp_path):
    # 30 Nov 2026: 23 timed boxes on a 4K frame (radius up to 181) took over 20 minutes for 6 s. A 2 s 4K test clip
    # with the same 23 boxes must render well inside a minute.
    import subprocess
    import time
    from studio.config import ffmpeg_bin
    boxes = [(198, 0, 776, 1004, 0.0, 1.5), (1590, 2164, 374, 286, 0.0, 2.0), (0, 2478, 1086, 1090, 0.8, 2.0)] * 7 + [(644, 1434, 664, 896, 0.0, 0.7)] * 2
    piece, last = shot.blur_graph(boxes)
    out = tmp_path / "blur.mp4"
    t0 = time.time()
    subprocess.run([str(ffmpeg_bin()), "-y", "-f", "lavfi", "-i", "testsrc2=size=2160x3840:rate=30:duration=2",
                    "-filter_complex", f"{piece};[{last}]scale=1080:1920[v]", "-map", "[v]", "-c:v", "libx264", "-preset", "ultrafast",
                    str(out)], check=True, capture_output=True, timeout=300)
    assert out.exists() and time.time() - t0 < 60


# 30 Nov 2026: a frame-by-frame check of the 29 Nov renders found a face cut off by the top edge unblurred, a small
# face far off in the grass unblurred, a walking head beside its box, and a box over half the frame.

def test_a_timed_box_is_blurred_only_in_its_window():
    piece, last = shot.blur_graph([(10, 20, 100, 120, 1.25, 2.5), (300, 300, 60, 60)])
    assert "overlay=10:20:enable='between(t,1.25,2.50)'" in piece
    assert "overlay=300:300[b1]" in piece, "a box without a window stays on for the whole shot"
    assert last == "b1"


def test_a_face_cut_by_the_top_edge_is_found_inside_a_border(monkeypatch):
    import numpy as np
    image = np.zeros((1080, 1920, 3), np.uint8)
    top = int(1080 * shot.EDGE_PAD[0])

    def boxes(img, *a):
        # Only the bordered frame shows the whole face: it starts 30 px above the picture.
        return [(900 + int(1920 * shot.EDGE_PAD[1]), top - 30, 120, 140)] if img.shape[0] > 1080 else []
    monkeypatch.setattr(shot, "_face_boxes", boxes)
    found = shot._detect_all(image)
    assert found and found[0][1] == 0 and found[0][0] == 900, "mapped back into the picture and kept at its top edge"
    assert found[0][3] == 140 - 30, "the part above the picture is cut off"


def test_a_small_face_is_found_in_an_enlarged_tile(monkeypatch):
    import numpy as np
    image = np.zeros((1080, 1920, 3), np.uint8)
    tw = int(1920 * (1 + shot.TILE_OVERLAP) / 2)

    def boxes(img, *a):
        # The detector sees the face only at tile size: 40 px there, about 30 px in the frame.
        return [(800, 600, 40, 40)] if img.shape[1] == shot.TILE_WIDTH else []
    monkeypatch.setattr(shot, "_face_boxes", boxes)
    found = shot._detect_all(image)
    k = tw / shot.TILE_WIDTH
    assert len(found) == 4, "each of the four tiles"
    assert (int(800 * k) - int(800 * k) % 2, int(600 * k) - int(600 * k) % 2) in [(b[0], b[1]) for b in found], "the top-left tile at its own place"
    assert all(b[2] < 40 for b in found), "back at frame size"


def test_a_walking_face_is_followed_in_time_not_covered_along_its_whole_path(monkeypatch):
    # A head crosses the frame in 6 s: four samples a second.
    monkeypatch.setattr(shot, "_detect_all", lambda t: [(int(100 + t * 250), 400, 60, 60)])
    frames = [(t / 4 + 0.125, t / 4 + 0.125) for t in range(24)]
    boxes = shot.faces_timed(None, 0.0, 6.0, [], 1920, 1080, frames=frames)
    assert all(len(b) == 6 for b in boxes)
    assert max(b[2] for b in boxes) < 600, "no box covers the whole path (it would be 1,600 px wide)"
    for t, _ in frames:  # at every sample time the head is inside a box that is on then
        x = 100 + t * 250
        assert any(b[4] <= t <= b[5] and b[0] <= x and x + 60 <= b[0] + b[2] for b in boxes), t


def test_timed_boxes_follow_the_input_clock_and_fall_back_when_frames_fail(monkeypatch):
    monkeypatch.setattr(shot, "_detect_all", lambda t: [(500, 300, 50, 50)])
    boxes = shot.faces_timed(None, 0.0, 2.0, [], 1920, 1080, offset=4.0, frames=[(0.25, 0.25), (0.75, 0.75)])
    assert boxes and boxes[0][4] >= 4.0, "a coarse-seeked source's clock starts earlier"

    def broken(*a, **k):
        raise RuntimeError("no frames")
    monkeypatch.setattr(shot, "_frames", broken)
    monkeypatch.setattr(shot, "_face_boxes", lambda image, *a: [(500, 300, 40, 40)])
    monkeypatch.setattr(shot, "_frame", lambda src, t: "frame")
    fallback = shot.faces_timed(None, 0.0, 3.0, [], 1920, 1080)
    assert fallback and all(len(b) == 4 for b in fallback), "whole-shot boxes, never no blur"


def test_too_many_faces_to_follow_fall_back_to_whole_shot_boxes(monkeypatch):
    # A crowd: a new face in a new place every half second (two samples each, so each one is sure).
    monkeypatch.setattr(shot, "_detect_all", lambda t: [(int(t * 2) * 70 % 1800, int(t * 2) * 37 % 900, 30, 30)])
    frames = [(t / 4, t / 4) for t in range(60)]
    boxes = shot.faces_timed(None, 0.0, 15.0, [], 1920, 1080, frames=frames)
    assert boxes and all(len(b) == 4 for b in boxes) and len(boxes) <= shot.FACE_MAX_BOXES


# 30 Nov 2026: the detector at 0.5 found faces in takoyaki, logs and embers and blurred whole frames; a face is blurred
# only once the detector is sure of it (BLUR_STRONG), and then its weaker detections are kept too.

def test_a_weak_detection_alone_is_not_blurred_but_a_sure_face_keeps_its_weak_moments(monkeypatch):
    def seen(t):
        food = (1200, 1500, 200, 200, 0.62)  # the same takoyaki, never sure
        face = (100 + int(t * 20), 400, 60, 60, 0.9 if t < 1 else 0.6)  # sure at first, then turning away
        return [food, face]
    monkeypatch.setattr(shot, "_detect_all", seen)
    frames = [(t / 4 + 0.125, t / 4 + 0.125) for t in range(12)]
    boxes = shot.faces_timed(None, 0.0, 3.0, [], 1920, 1080, frames=frames)
    assert boxes and not any(b[0] <= 1300 <= b[0] + b[2] and b[1] <= 1600 <= b[1] + b[3] for b in boxes), "no blur on the food"
    for t, _ in frames:
        x = 100 + int(t * 20)
        assert any(b[4] <= t <= b[5] and b[0] <= x and x + 60 <= b[0] + b[2] for b in boxes), t


def test_only_weak_detections_give_no_blur(monkeypatch):
    # 0.77: a takoyaki the detector was nearly sure of; measure()'s box at the start does not make it sure either.
    monkeypatch.setattr(shot, "_detect_all", lambda t: [(500, 300, 400, 400, 0.77), (0, 0, 800, 900, 0.55)])
    assert shot.faces_timed(None, 0.0, 2.0, [(520, 320, 300, 300)], 1920, 1080, frames=[(0.25, 0.25), (1.25, 1.25)]) == []


def test_food_the_detector_is_sure_of_for_one_moment_is_not_blurred_but_a_face_sure_twice_is(monkeypatch):
    # 30 Nov 2026, the v6 renders: a piece of octopus scored 0.86 at one sample and a third of the frame was blurred for
    # eight seconds, through the weaker reads that joined it; the guest at the table was sure in five samples.
    def seen(t):
        octopus = (1090, 1594, 132, 158, 0.86 if abs(t - 1.375) < 0.01 else 0.7)
        guest = (300, 200, 200, 200, 0.85 if t in (0.625, 1.125) else 0.6)
        return [octopus, guest]
    monkeypatch.setattr(shot, "_detect_all", seen)
    frames = [(t / 4 + 0.125, t / 4 + 0.125) for t in range(12)]
    boxes = shot.faces_timed(None, 0.0, 3.0, [], 2160, 3840, frames=frames)
    assert boxes, "the guest is blurred"
    assert not any(b[0] <= 1150 <= b[0] + b[2] and b[1] <= 1670 <= b[1] + b[3] for b in boxes), "no blur on the octopus"
    assert shot.SURE_GAP <= 1.0


def test_a_small_face_on_a_still_is_found_and_a_weak_one_is_not(monkeypatch):
    import numpy as np
    monkeypatch.setattr(shot, "_detect_all", lambda image: [(2780, 1910, 76, 76, 0.91), (100, 100, 500, 500, 0.6)])
    boxes = shot.still_faces(np.zeros((2160, 3840, 3), np.uint8), [], 3840, 2160)
    assert len(boxes) == 1 and boxes[0][0] <= 2780 and 2780 + 76 <= boxes[0][0] + boxes[0][2], "the person in the grass"
    kept = shot.still_faces(None, [(10, 10, 40, 40)], 3840, 2160)
    assert kept and kept[0][0] == 0, "measure()'s boxes stay when the still cannot be read"
    monkeypatch.setattr(shot, "_detect_all", lambda image: [(100, 100, 50, 50, 0.77)])
    assert shot.still_faces(np.zeros((216, 384, 3), np.uint8), [(10, 10, 40, 40)], 384, 216) == [], "otherwise only sure faces"


def test_the_detector_reports_its_confidence_when_asked():
    import inspect
    assert "with_score" in inspect.signature(shot._face_boxes).parameters
    assert shot._scored((1, 2, 3, 4)) == (1, 2, 3, 4, 1.0) and shot._scored((1, 2, 3, 4, 0.6)) == (1, 2, 3, 4, 0.6)


def test_a_fast_walking_head_sure_in_each_sample_is_blurred_all_the_way(monkeypatch):
    # 30 Nov 2026, the tent clip: a head 46 px wide was sure at x 1192, 1290 and 1478 a quarter-second apart, each read
    # in a track of its own; confirming a read only by an overlapping one dropped all three.
    xs = {0.375: 1192, 0.625: 1290, 0.875: 1478}
    monkeypatch.setattr(shot, "_detect_all", lambda t: [(xs[t], 410, 46, 56, 0.9)] if t in xs else [])
    frames = [(t, t) for t in xs]
    boxes = shot.faces_timed(None, 0.0, 1.2, [], 1920, 1080, frames=frames)
    for t, x in xs.items():
        assert any(b[4] <= t <= b[5] and b[0] <= x and x + 46 <= b[0] + b[2] for b in boxes), t
