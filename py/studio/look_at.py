"""
FILE: py/studio/look_at.py
PURPOSE: Show the studio's pictures to an assistant that can see (24 Dec 2026): chosen files of the library, or a finished
         reel, as a few numbered contact sheets. Tags say "food, interior"; only looking says whose birthday it was.
OVERVIEW: pictures() puts up to MOST files on sheets, each tile with the file's number (a video shows three moments).
          reel() takes the frames the AI review looks at (studio.ai.frame_times), each with its time and shot.
          Both answer {"sheets": [{"mime", "data" (base64), "shows": [...]}]}. Nothing is kept on disk.
DEPENDENCIES: Pillow, studio.library (thumbnails), studio.ai (a reel's frames)
USAGE: from studio.look_at import pictures, reel; GET /api/look?ids=1,2 or ?reel=<slug>; MCP look_at_pictures
NOTES: Files with people in them are left out and named unless people=True, the same rule as studio.happening.
"""
from __future__ import annotations

import base64
import io
import tempfile
from pathlib import Path

MOST = 24            # files at once
COLS, ROWS = 4, 3    # tiles on a sheet
TILE = (380, 380)    # four across is 1,520 px: as large as a model reads without shrinking it
BAR = 26


def _sheet(tiles: list[tuple[str, Path]]) -> bytes:
    from PIL import Image, ImageDraw, ImageFont, ImageOps

    rows = -(-len(tiles) // COLS)
    cols = min(COLS, len(tiles))
    sheet = Image.new("RGB", (cols * TILE[0], rows * (TILE[1] + BAR)), (16, 16, 16))
    draw = ImageDraw.Draw(sheet)
    try:
        font = ImageFont.load_default(size=18)
    except TypeError:  # Pillow before 10.1
        font = ImageFont.load_default()
    for n, (label, path) in enumerate(tiles):
        x, y = (n % cols) * TILE[0], (n // cols) * (TILE[1] + BAR)
        draw.text((x + 6, y + 3), label, fill=(255, 220, 90), font=font)
        with Image.open(path) as im:
            pic = ImageOps.contain(ImageOps.exif_transpose(im).convert("RGB"), (TILE[0] - 6, TILE[1] - 6))
        sheet.paste(pic, (x + (TILE[0] - pic.width) // 2, y + BAR + (TILE[1] - pic.height) // 2))
    out = io.BytesIO()
    sheet.save(out, "JPEG", quality=82)
    return out.getvalue()


def _packed(jpeg: bytes, shows: list[str]) -> dict:
    return {"mime": "image/jpeg", "data": base64.b64encode(jpeg).decode("ascii"), "shows": shows}


def pictures(ids: list[int], people: bool = False, rows: dict[int, dict] | None = None) -> dict:
    """The library's files `ids` as contact sheets. left_out: {id: why} for the ones not shown."""
    from studio.assemble import can_use

    if rows is None:
        from studio.library import _base_items

        rows = {i["id"]: i for i, _ in _base_items()}
    tiles, left = [], {}
    for no in list(dict.fromkeys(int(i) for i in ids))[:MOST]:
        row = rows.get(no)
        if row is None:
            left[no] = "not in this project's library"
            continue
        if not can_use(row, people):
            left[no] = "has people in it, or is not for reels (people: true shows people)"
            continue
        thumbs = [Path(t) for t in row.get("thumbs") or [] if Path(t).exists()]
        if not thumbs:
            left[no] = "has no picture yet (Footage reads it first)"
            continue
        some = thumbs[:3] if row.get("kind") == "video" else thumbs[:1]
        tiles += [(f"{no}" + (f"  video {k}/{len(some)}" if len(some) > 1 else ""), t) for k, t in enumerate(some, 1)]
    size = COLS * ROWS
    sheets = [_packed(_sheet(tiles[k:k + size]), [name for name, _ in tiles[k:k + size]]) for k in range(0, len(tiles), size)]
    return {"sheets": sheets, "left_out": left}


def reel(slug: str) -> dict:
    """A finished reel as the frames its review looks at, each labelled with its time and shot."""
    from studio import ai

    mp4 = ai.master(slug)
    if not mp4.exists():
        raise FileNotFoundError(f"{slug} is not rendered yet: render_reel makes it, job_status says when it is done")
    frames = ai.frame_times(ai.load_project(slug))
    with tempfile.TemporaryDirectory(prefix="look-") as tmp:
        sheets = [_packed(p.read_bytes(), []) for p in ai._review_sheets(mp4, frames, Path(tmp))]
    return {"sheets": sheets, "frames": frames, "left_out": {}}
