"""The picker really reads frames (an ffmpeg flag change once made it fall back silently)."""
import subprocess

from studio.config import ffmpeg_bin
from studio.pick import best_window


def test_picker_reads_frames(tmp_path):
    clip = tmp_path / "t.mp4"
    subprocess.run(
        [str(ffmpeg_bin()), "-y", "-f", "lavfi", "-i", "testsrc2=size=320x240:rate=30:duration=6", "-c:v", "libx264", "-pix_fmt", "yuv420p", str(clip)],
        check=True, capture_output=True,
    )
    pick = best_window(clip, 1.5)
    assert pick["method"] == "4 fps"
    assert pick["score"] is not None
    assert 0.3 <= pick["start"] <= 6 - 1.5 - 0.3


def test_a_moment_shown_elsewhere_is_left_for_another_one(tmp_path):
    """Two videos of one trip that both use a clip show different moments of it, not the same best one twice."""
    clip = tmp_path / "t.mp4"
    subprocess.run(
        [str(ffmpeg_bin()), "-y", "-f", "lavfi", "-i", "testsrc2=size=320x240:rate=30:duration=12", "-c:v", "libx264", "-pix_fmt", "yuv420p", str(clip)],
        check=True, capture_output=True,
    )
    first = best_window(clip, 3.0)
    again = best_window(clip, 3.0, avoid=[(first["start"], first["start"] + 3.0)])
    assert again["free"] == first["start"], "without the shown moment it would have been the same window"
    assert again["start"] + 3.0 <= first["start"] + 0.05 or again["start"] >= first["start"] + 3.0 - 0.05, (first, again)
    full = best_window(clip, 3.0, avoid=[(0.0, 12.0)])
    assert full["start"] is not None, "every moment shown: still a window (the least repeated)"


def test_a_stretch_that_does_not_show_the_shots_picture_idea_is_left_out(tmp_path):
    """MVI_8180 was picked for its deck, but its busiest stretch was a drive through town, which then played under
    "no buildings outside the window". With the picture idea, only stretches that look like it are picked."""
    clip = tmp_path / "t.mp4"
    subprocess.run(
        [str(ffmpeg_bin()), "-y", "-f", "lavfi", "-i", "testsrc2=size=320x240:rate=30:duration=12", "-c:v", "libx264", "-pix_fmt", "yuv420p", str(clip)],
        check=True, capture_output=True,
    )
    plain = best_window(clip, 2.0)
    # Say the deck is only in the first 4 s; the rest (wherever the plain pick went) looks like something else.
    times = [0.5 * k + 0.25 for k in range(24)]
    sims = [0.30 if t < 4.0 else 0.20 for t in times]
    fitted = best_window(clip, 2.0, prompt="a wooden deck", fit=(times, sims))
    assert fitted["start"] + 2.0 <= 4.0 + 0.3, fitted
    assert fitted["fit"] == "a wooden deck"
    same = best_window(clip, 2.0, prompt="a wooden deck", fit=(times, [0.25] * len(times)))
    assert same["start"] == plain["start"], "a clip that looks the same all through keeps its sharpest moment"


def test_an_unseen_stretch_a_little_less_on_the_idea_beats_a_shown_one(tmp_path):
    """7 Dec 2026: a re-cut took a drone flight's shown best window while the unseen first seconds showed the same view,
    0.03 less like the idea. Unseen stretches get UNSEEN_SLACK; one far off the idea is still left out."""
    clip = tmp_path / "t.mp4"
    subprocess.run(
        [str(ffmpeg_bin()), "-y", "-f", "lavfi", "-i", "testsrc2=size=320x240:rate=30:duration=12", "-c:v", "libx264", "-pix_fmt", "yuv420p", str(clip)],
        check=True, capture_output=True,
    )
    times = [0.5 * k + 0.25 for k in range(24)]
    near = [0.30 if t >= 6.0 else 0.27 for t in times]   # the best of the idea is in the second half, shown already
    got = best_window(clip, 2.0, prompt="hills", fit=(times, near), avoid=[(6.0, 12.0)])
    assert got["start"] + 2.0 <= 6.05, got
    far = [0.30 if t >= 6.0 else 0.20 for t in times]    # the first half is something else: the idea wins, repeating least
    got = best_window(clip, 2.0, prompt="hills", fit=(times, far), avoid=[(6.0, 12.0)])
    assert got["start"] + 1.0 >= 6.0, got
    alone = best_window(clip, 2.0, prompt="hills", fit=(times, near))
    assert alone["start"] >= 5.95, "nothing to avoid: the best of the idea, as before"


def _scenes(tmp_path):
    """8 s: a still grey card 0-4 s, then testsrc2 (moving) 4-8 s."""
    clip = tmp_path / "s.mp4"
    subprocess.run(
        [str(ffmpeg_bin()), "-y", "-f", "lavfi", "-i", "color=c=gray:size=320x240:rate=30:duration=4", "-f", "lavfi", "-i",
         "testsrc2=size=320x240:rate=30:duration=4", "-filter_complex", "[0:v][1:v]concat=n=2:v=1[v]", "-map", "[v]",
         "-c:v", "libx264", "-pix_fmt", "yuv420p", str(clip)],
        check=True, capture_output=True,
    )
    return clip


def test_the_window_stays_in_the_moment_it_was_picked_for(tmp_path):
    clip = _scenes(tmp_path)
    got = best_window(clip, 1.5, within=(0.3, 3.9))
    assert 0.3 - 0.4 <= got["start"] and got["start"] + 1.5 <= 3.9 + 0.4, got
    assert got["within"] == [0.3, 3.9]
    assert len(got["head"]) == 144 and len(got["tail"]) == 144 and "flowOut" in got


def test_the_opening_shot_starts_on_movement(tmp_path):
    clip = _scenes(tmp_path)
    hook = best_window(clip, 1.0, role="hook")
    assert hook["start"] >= 3.5 and hook["role"] == "hook", hook


def test_the_cut_terms_favour_movement_a_matching_layout_and_a_loop():
    """studio.pick._cut_terms on frames made here: a left-bright, a right-bright and a top-bright picture."""
    import numpy as np
    from studio import pick

    left, right, top = (np.zeros((90, 160), np.uint8) for _ in range(3))
    left[:, :60], right[:, 100:], top[:30, :] = 220, 220, 220
    frames = np.stack([left] * 4 + [right] * 4 + [top] * 4)
    t = np.arange(len(frames), dtype=float)
    still = np.zeros(len(frames), np.float32)
    # a loop back to a right-bright first frame: the 1 s windows that end on right-bright frames gain the most
    terms = pick._cut_terms(frames, t, 1.0, (0.0, 11.0), still, None, None, list(pick._layout(right)))
    assert max(terms, key=terms.get) in (3, 4, 5, 6)
    # a cut from a top-bright frame: the starts laid out like it gain
    terms = pick._cut_terms(frames, t, 1.0, (0.0, 11.0), still, None, {"tail": list(pick._layout(top)), "flowOut": 0.0}, None)
    assert max(terms, key=terms.get) >= 8
    # the opening shot: the start with movement in its first second wins
    moving = still.copy()
    moving[6] = 9.0
    terms = pick._cut_terms(frames, t, 1.0, (0.0, 11.0), moving, "hook", None, None)
    assert max(terms, key=terms.get) in (5, 6)


def test_a_looping_reel_passes_its_first_frame_to_the_last_shot(tmp_path):
    clip = _scenes(tmp_path)
    first = best_window(clip, 1.0, within=(6.0, 7.4))["head"]
    looped = best_window(clip, 1.0, loop_to=first)
    assert looped["start"] is not None and len(looped["tail"]) == 144


def test_a_pick_records_the_cut_terms_that_chose_it(tmp_path):
    """7 Dec 2026: the render's manifest says what chose each window (studio.reels: pick.cut)."""
    clip = _scenes(tmp_path)
    opening = best_window(clip, 1.0, role="hook")
    assert set(opening.get("cut", {})) <= {"hook"} and "hook" in opening.get("cut", {"hook": 0})
    first = best_window(clip, 1.0, within=(6.0, 7.4))
    after = best_window(clip, 1.0, prev={"tail": first["tail"], "flowOut": 0.0})
    assert "match" in after.get("cut", {})


def test_a_moment_too_short_for_the_shot_gives_way_to_the_whole_clip(tmp_path):
    """7 Dec 2026: a 2.5 s shot held to a 1.7 s moment found no window and fell back to 0.3 s with score -1e9."""
    clip = _scenes(tmp_path)
    out = best_window(clip, 2.5, within=(0.3, 2.0))
    assert out["score"] is not None and out["score"] > -1e6 and "within" not in out


def test_a_shot_only_gets_a_moment_as_long_as_it():
    from studio import assemble

    cand = {"kind": "video", "file": "a.mp4", "duration": 30.0,
            "moments": [{"start": 4.0, "end": 6.0, "z": 3.0}, {"start": 10.0, "end": 16.0, "z": 1.0}]}
    assert assemble._moment_for(cand, None, need=1.5) == [4.0, 6.0]
    assert assemble._moment_for(cand, None, need=2.5) == [10.0, 16.0]
    assert assemble._moment_for(cand, None, need=7.0) is None


def _action_scores(motion, gap=0.25, need=1.0, role=None, loop_to=None, on=True):
    import numpy as np
    from studio import pick

    n = len(motion)
    frames, t, parts = np.zeros((n, 90, 160), np.uint8), np.arange(n) * gap, {}
    pick._cut_terms(frames, t, need, (0.0, t[-1]), np.array(motion, np.float32), role, None, loop_to, parts, action=on)
    return {i: round(p["action"], 3) for i, p in parts.items() if "action" in p}


def test_a_cut_on_a_peak_of_movement_or_as_it_settles_is_preferred():
    """BL-011. 6 s at 4 frames a second, almost still, with one gesture that peaks at frame 12 and has settled by 15."""
    motion = [1.0] * 24
    motion[11:15] = [5.0, 20.0, 12.0, 6.0]
    got = _action_scores(motion)
    assert max(got.values()) == got[12], "in on the peak"
    assert got[8] == got[12], "or out on it: the 1 s window that ends at frame 12"
    assert got[11] > 0 and 11 + 4 == 15, "or out as it settles"
    assert not {0, 2, 4, 18} & set(got), "a cut where nothing happens gains nothing"


def test_the_action_term_stays_out_of_the_way():
    from studio import pick

    motion = [1.0] * 24
    motion[11:15] = [5.0, 20.0, 12.0, 6.0]
    assert _action_scores(motion, on=False) == {}, "off unless asked for: older reels are picked as before"
    assert 12 in _action_scores(motion, need=2.5) and 12 not in _action_scores(motion, need=2.5, role="hook"), "the opening's start has its own rule"
    assert set(_action_scores(motion, loop_to=[0.0] * 144)) == {12}, "a looping shot's end has its own rule"
    assert _action_scores([1.0, 1.4] * 12) == {}, "noise is not a gesture"
    assert _action_scores(motion, gap=1.0) == {}, "a long file's keyframes are too far apart to place a peak"
    assert pick.ACTION_W < pick.LOOP_W, "a nudge among good windows, never a reason to take a bad one"


def test_best_window_cuts_on_the_movement_when_asked(tmp_path):
    """A box that stands, jumps across in the middle of the clip, and stands again."""
    clip = tmp_path / "j.mp4"
    subprocess.run(
        [str(ffmpeg_bin()), "-y", "-f", "lavfi", "-i", "color=c=gray:size=320x240:rate=20:duration=8", "-f", "lavfi", "-i", "testsrc2=size=120x120:rate=20:duration=8",
         "-filter_complex", "[1:v]select='eq(n,0)',loop=-1:1,trim=duration=8,setpts=N/20/TB[b];[0:v][b]overlay=x='if(lt(t,4),10,if(lt(t,5),10+180*(t-4),190))':y=60:shortest=1[v]",
         "-map", "[v]", "-c:v", "libx264", "-pix_fmt", "yuv420p", str(clip)], check=True, capture_output=True, stdin=subprocess.DEVNULL)
    got = best_window(clip, 1.5, action=True)
    assert got["cut"]["action"] > 0, got
    assert "action" not in best_window(clip, 1.5).get("cut", {})
