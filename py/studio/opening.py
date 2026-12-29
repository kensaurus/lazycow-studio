"""
FILE: py/studio/opening.py
PURPOSE: Read the first second of a rendered video the way a feed shows it: do the words stand whole on the first frame,
         and does the picture move at once? Review shows both marks beside Approve.
OVERVIEW: Most people decide in the first second whether to stay. check() gives two parts, each "ok" or "look" (advice:
          it never stops an approval, and nothing is changed):
            words  a headline that starts at 0 is drawn whole on frame one (shared/looks.mjs opensShown); one that starts
                   later leaves the first frame empty.
            moves  the mean change between neighbouring frames, ten a second for the first second, over the lower
                   middle of the picture, where the headline does not hide it (0 = a still picture, 255 = everything).
          STILL is where the studio's own posted Shorts parted (28 Dec 2026, 22 Shorts with a headline on frame one): the
          8 under it kept 14.8 % of the people it was shown to, the other 14 kept 19.4 %. A small sample from one
          channel, so it is advice and no gate.
DEPENDENCIES: ffmpeg, studio.config; the render's manifest.json for its words
USAGE: check(slug) -> {slug, verdict, parts: [{id, verdict, says, value?, limit?, fix?}]}; python -m studio.opening <slug>
NOTES: The answer is kept beside the render (opening.json) for as long as the video file stays the same.
       liveliest() picks, from some clips, one whose opening moves (studio.assemble.alternate_opening).
"""
from __future__ import annotations

import json
import subprocess
import sys
from pathlib import Path

from studio.config import DATA, ffmpeg_bin

STILL = 2.0      # under this the first second reads as a photo
LIVELY = 4.0     # a source clip must move this much to be offered as a moving opening: the grade and the crop take some
SNAP = 0.5       # s: a headline this early is put on frame one when the video is made (studio.reels), so making it again helps
FRAME0 = 1 / 30  # shared/looks.mjs OPEN_SEC
W, H = 54, 43
LOWER = "crop=iw:ih*0.45:0:ih*0.52"
UPRIGHT = "crop=min(iw\\,ih*9/16):ih"  # what a 9:16 reel shows of a wide clip


def movement(path: Path, start: float = 0.0, upright: bool = False) -> float | None:
    """How much the picture changes in the second after `start`; None when it cannot be read."""
    crop = f"{UPRIGHT},{LOWER}" if upright else LOWER
    try:
        raw = subprocess.run(
            [str(ffmpeg_bin()), "-v", "error", *(["-ss", f"{start:.2f}"] if start else []), "-i", str(path), "-t", "1.05",
             "-vf", f"fps=10,{crop},scale={W}:{H},format=gray", "-f", "rawvideo", "-"],
            capture_output=True, timeout=60).stdout
    except (OSError, subprocess.SubprocessError):
        return None
    n = W * H
    frames = [raw[i:i + n] for i in range(0, len(raw) - n + 1, n)]
    if len(frames) < 3:
        return None
    steps = [sum(abs(a - b) for a, b in zip(p, q)) / n for p, q in zip(frames, frames[1:])]
    return round(sum(steps) / len(steps), 2)


def _words(beats: list[dict]) -> dict | None:
    """None when the render says nothing about its words (an app film): not judged."""
    said = [b for b in beats if str(b.get("ja") or b.get("en") or "").strip() and b.get("kind") != "end"]
    if not said:
        return None
    at = min(float(b.get("startSec") or 0) for b in said)
    if at < FRAME0:
        return {"id": "words", "verdict": "ok", "value": 0, "says": "The words are there on the first frame."}
    again = at <= SNAP
    return {"id": "words", "verdict": "look", "value": round(at, 2), **({"fix": "again"} if again else {}),
            "says": f"The first frame has no words: they come after {at:.1f} s. "
                    + ("Make the video again and they stand there from the start." if again else "Let the headline start at 0 in the editor.")}


def _moves(value: float | None) -> dict | None:
    if value is None:
        return None
    if value >= STILL:
        return {"id": "moves", "verdict": "ok", "value": value, "limit": STILL, "says": "The picture moves in the first second."}
    return {"id": "moves", "verdict": "look", "value": value, "limit": STILL,
            "says": "The first second stands almost still, and people decide then whether to stay. Open on a clip where something moves."}


def judge(beats: list[dict], value: float | None) -> list[dict]:
    return [p for p in (_words(beats), _moves(value)) if p]


def check(slug: str) -> dict:
    """The two marks of one rendered video; no parts while it has not been rendered."""
    folder = DATA / "renders" / f"story-{slug}"
    master, kept = folder / f"{slug}_9x16.mp4", folder / "opening.json"
    out = {"slug": slug, "verdict": "ok", "parts": []}
    if not master.exists():
        return out
    st = master.stat()
    stamp = [st.st_size, st.st_mtime_ns]
    try:
        was = json.loads(kept.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        was = {}
    if isinstance(was, dict) and was.get("stamp") == stamp:
        value = was.get("moves")
    else:
        value = movement(master)
        if value is not None:
            try:
                kept.write_text(json.dumps({"stamp": stamp, "moves": value}), encoding="utf-8")
            except OSError:
                pass  # a folder that cannot be written: measured again next time
    try:
        man = json.loads((folder / "manifest.json").read_text(encoding="utf-8"))
    except (OSError, ValueError):
        man = {}
    out["parts"] = judge(man.get("beats") or [], value)
    out["verdict"] = "look" if any(p["verdict"] == "look" for p in out["parts"]) else "ok"
    return out


def liveliest(clips: list[dict], seconds: float, most: int = 8) -> dict | None:
    """The first of `clips` ({path, …}, best match first) whose opening moves, as {clip, start, moves}; None when none of
    the first `most` does. The start is the one a render would take (studio.pick, role "hook")."""
    from studio.pick import best_window

    for clip in clips[:most]:
        src = Path(clip["path"])
        try:
            start = float(best_window(src, seconds, role="hook")["start"])
        except Exception as err:  # noqa: BLE001 - one clip that cannot be read is passed over, the next is tried
            print(f"opening: {src.name} was passed over ({type(err).__name__}: {err})", file=sys.stderr, flush=True)
            continue
        value = movement(src, start, upright=True)
        if value is not None and value >= LIVELY:
            return {"clip": clip, "start": round(start, 2), "moves": value}
    return None


if __name__ == "__main__":
    print(json.dumps(check(sys.argv[1]), ensure_ascii=False, indent=2))
