"""
FILE: py/studio/story_three.py
PURPOSE: A reel's Instagram Story in three parts: its cover as a teaser, the reel, its last picture as the close (BL-051).
OVERVIEW: check(video) says whether it fits; build(video, dest) makes the one file studio.publish sends. Off unless a person
          ticks it at a booking (posts.parts = 3).
NOTES: One video, not three Stories. POST /{ig-id}/media_publish takes one creation_id, and Meta's publishing guide names no call
       for a row of Stories (developers.facebook.com/documentation/instagram-platform/content-publishing, read 2027-01-01). Each
       part would be its own send, and the studio waits up to five minutes for each (connectors/instagram_story.py): a second
       part that failed, or whose answer was lost, would leave a teaser alone for 24 hours or send it twice. In one file the order is certain and it is sent once. "Three in a
       row" of the photo posts goes out the same way (studio.stills.story_video).
"""
from __future__ import annotations

import json
import subprocess
import tempfile
from pathlib import Path

TEASER_S, CLOSE_S = 2.5, 3.0
MARGIN_S = 0.5              # an encoded file can run a little longer than its parts
MAX_MB = 100                # the same page: 100 MB
MAX_S = 60.0                # "60 seconds maximum" (…/instagram-graph-api/reference/ig-user/media, Story video, read 2027-01-01)
W, H, FPS = 1080, 1920, 30
DARK = 18                   # a last frame darker than this (0 to 255) is a fade to black


def _length(video: Path) -> tuple[float, bool]:
    """(seconds, has sound)."""
    from studio.config import ffprobe_bin

    raw = subprocess.run([str(ffprobe_bin()), "-v", "error", "-show_entries", "stream=codec_type:format=duration", "-of", "json", str(video)],
                         capture_output=True, text=True, timeout=60, stdin=subprocess.DEVNULL, check=True).stdout
    info = json.loads(raw)
    return float(info["format"]["duration"]), any(s.get("codec_type") == "audio" for s in info["streams"])


def check(video: Path) -> float:
    """The reel's seconds, or a ValueError when three parts are longer than a Story may be."""
    sec, _ = _length(Path(video))
    if sec + TEASER_S + CLOSE_S > MAX_S - MARGIN_S:
        raise ValueError(f"three parts need a reel of {MAX_S - MARGIN_S - TEASER_S - CLOSE_S:.0f} seconds or less (a Story holds {MAX_S:.0f}); this one has {sec:.0f}. Send the reel alone.")
    return sec


def _frame(video: Path, at: float, dest: Path) -> Path:
    from studio.config import ffmpeg_bin

    subprocess.run([str(ffmpeg_bin()), "-y", "-v", "error", "-ss", f"{max(0.0, at):.2f}", "-i", str(video), "-frames:v", "1", "-q:v", "2", str(dest)],
                   check=True, capture_output=True, timeout=60, stdin=subprocess.DEVNULL)
    return dest


def _close(video: Path, sec: float, tmp: Path) -> Path:
    """The reel's last picture that is not black."""
    from PIL import Image, ImageStat

    made = None
    for back in (0.3, 1.0, 2.0):
        made = _frame(video, sec - back, tmp / f"close{back}.jpg")
        with Image.open(made) as im:
            if ImageStat.Stat(im.convert("L")).mean[0] >= DARK:
                return made
    return made


def build(video: Path, dest: Path) -> Path:
    """Teaser, reel and close, one after another in one 9:16 file with the reel's own sound."""
    from studio.config import ffmpeg_bin

    video, dest = Path(video), Path(dest)
    sec = check(video)
    _, sound = _length(video)
    with tempfile.TemporaryDirectory(prefix="story-three-") as t:
        tmp = Path(t)
        cover = video.parent / f"cover_{W}x{H}.jpg"  # the picture with the headline, as the network's own cover (studio.reels.package)
        teaser = cover if cover.is_file() else _frame(video, min(2.4, sec / 3), tmp / "teaser.jpg")
        cmd = [str(ffmpeg_bin()), "-y", "-v", "error"]
        for still, hold in ((teaser, TEASER_S), (_close(video, sec, tmp), CLOSE_S)):
            cmd += ["-loop", "1", "-framerate", str(FPS), "-t", str(hold), "-i", str(still)]
        cmd += ["-i", str(video)]
        for hold in (TEASER_S, CLOSE_S, sec):
            cmd += ["-f", "lavfi", "-t", f"{hold:.3f}", "-i", "anullsrc=channel_layout=stereo:sample_rate=48000"]
        fit = f"fps={FPS},scale={W}:{H}:force_original_aspect_ratio=increase,crop={W}:{H},setsar=1,format=yuv420p"
        voice = f"[{'2:a' if sound else '5:a'}]aresample=48000,aformat=channel_layouts=stereo,apad,atrim=0:{sec:.3f}[a1]"
        graph = ";".join([f"[0:v]{fit}[v0]", f"[2:v]{fit}[v1]", f"[1:v]{fit}[v2]", voice,
                          "[v0][3:a][v1][a1][v2][4:a]concat=n=3:v=1:a=1[v][a]"])
        dest.parent.mkdir(parents=True, exist_ok=True)
        subprocess.run([*cmd, "-filter_complex", graph, "-map", "[v]", "-map", "[a]", "-c:v", "libx264", "-preset", "medium", "-crf", "18",
                        "-c:a", "aac", "-aac_coder", "fast", "-b:a", "160k", "-map_metadata", "-1", "-movflags", "+faststart", str(dest)],
                       check=True, capture_output=True, timeout=600, stdin=subprocess.DEVNULL)
    if dest.stat().st_size > MAX_MB * 1_000_000:
        raise ValueError(f"the three parts together are over {MAX_MB} MB, which a Story does not take. Send the reel alone.")
    return dest
