"""
FILE: py/studio/otio.py
PURPOSE: A finished reel as an OpenTimelineIO file (.otio), to go on with it in DaVinci Resolve, Premiere or another editor (BL-015).
OVERVIEW: timeline(manifest) turns what the last render wrote down (renders/story-<slug>/manifest.json) into the format's plain JSON:
          one video track with each clip's own file, its in and out point and its speed; the pictures laid over it on tracks above;
          the reel's words as markers on the timeline. export(slug) reads the manifest; GET /api/reel/otio?slug= sends it.
DEPENDENCIES: none beyond Python (the format is JSON)
TECHNICAL DETAILS (read 2027-01-01: opentimelineio docs, "otio-serialized-schema" and "otio-file-format-specification", main branch):
  Times are frames at the reel's own rate (30), rounded from its start, so the clips add up to the reel without drift.
  A LinearTimeWarp does not change how long its clip lasts on the track; it says how fast the file runs under it. So a clip's
  source_range is its in point and its length on the track, and time_scalar its speed.
  Clip.2 and Marker.2 are what the released opentimelineio 0.18.1 writes. Marker.3 is in the main branch's documents; 0.18.1
  refuses a file with it (tried 2027-01-01).
NOTES: The colours, text styling, sound and movement are not in it: those are made in the render. Reads only.
"""
from __future__ import annotations

import json
from pathlib import Path

FPS = 30
NOT_CUT = "This video is drawn, not cut from clips, so there is no cut list to take into an editor. Use its finished file."


def _time(frames: int) -> dict:
    return {"OTIO_SCHEMA": "RationalTime.1", "rate": float(FPS), "value": float(frames)}


def _range(start: int, length: int) -> dict:
    return {"OTIO_SCHEMA": "TimeRange.1", "start_time": _time(start), "duration": _time(length)}


def _frames(sec: float) -> int:
    return round(float(sec or 0) * FPS)


def _item(schema: str, name: str, source_range: dict | None, **more) -> dict:
    return {"OTIO_SCHEMA": schema, "metadata": {}, "name": name, "source_range": source_range, "effects": [], "markers": [], "enabled": True, **more}


def _clip(shot: dict, length: int) -> dict:
    path, source = Path(shot["path"]), shot.get("source") or {}
    whole = _frames(source.get("duration"))
    start, speed = _frames(shot.get("in")), float(shot.get("speed") or 1.0)
    media = {"OTIO_SCHEMA": "ExternalReference.1", "metadata": {}, "name": path.name, "available_image_bounds": None,
             "available_range": _range(0, whole) if whole > 1 else None,  # a photo has no length of its own
             "target_url": path.as_uri() if path.is_absolute() else path.as_posix()}
    warp = [{"OTIO_SCHEMA": "LinearTimeWarp.1", "metadata": {}, "name": "", "effect_name": "LinearTimeWarp", "enabled": True, "time_scalar": speed}]
    said = {k: shot[k] for k in ("role", "treat", "captured") if shot.get(k)}
    return _item("Clip.2", path.name, _range(start, length), effects=warp if speed != 1.0 else [], metadata={"lazycow": said} if said else {},
                 media_references={"DEFAULT_MEDIA": media}, active_media_reference_key="DEFAULT_MEDIA")


def _track(name: str, children: list[dict]) -> dict:
    return _item("Track.1", name, None, kind="Video", children=children)


def _marker(beat: dict) -> dict:
    start, end = _frames(beat.get("startSec")), _frames(beat.get("endSec"))
    ja, en = (" ".join(str(beat.get(k) or "").split()) for k in ("ja", "en"))
    return {"OTIO_SCHEMA": "Marker.2", "metadata": {"lazycow": {"kind": beat.get("kind"), "ja": beat.get("ja") or "", "en": beat.get("en") or ""}},
            "name": ja or en, "color": "RED" if beat.get("kind") == "hook" else "GREEN", "marked_range": _range(start, max(0, end - start)),
            "comment": en if ja else ""}


def timeline(m: dict) -> dict:
    shots = m.get("shots") or []
    if not shots or any("timelineStart" not in s or not s.get("path") for s in shots):
        raise ValueError(NOT_CUT)
    clips, at, sec = [], 0, 0.0
    for s in shots:
        sec += float(s["sec"])
        clips.append(_clip(s, _frames(sec) - at))
        at = _frames(sec)
    above: list[tuple[int, list[dict]]] = []  # (where the track ends, what is on it)
    for x in sorted((x for x in m.get("layers") or [] if x.get("path")), key=lambda x: float(x.get("at") or 0)):
        start, length = _frames(x.get("at")), _frames(x.get("sec"))
        k = next((k for k, (end, _) in enumerate(above) if end <= start), None)
        if k is None:
            above.append((0, []))
            k = len(above) - 1
        end, on = above[k]
        gap = [_item("Gap.1", "", _range(0, start - end))] if start > end else []
        above[k] = (start + length, [*on, *gap, _clip(x, length)])
    tracks = [_track("V1", clips), *(_track(f"V{k}", on) for k, (_, on) in enumerate(above, 2))]
    words = [_marker(b) for b in m.get("beats") or [] if (b.get("ja") or b.get("en")) and b.get("startSec") is not None]
    return {"OTIO_SCHEMA": "Timeline.1", "metadata": {"lazycow": {"slug": m.get("slug"), "width": 1080, "height": 1920}}, "name": m.get("title") or m.get("slug") or "",
            "global_start_time": None, "tracks": _item("Stack.1", "tracks", None, children=tracks, markers=words)}


def export(slug: str) -> dict:
    from studio.config import DATA

    path = DATA / "renders" / f"story-{slug}" / "manifest.json"
    if not path.is_file():
        raise ValueError("There is no finished video by this name yet. Make it first.")
    return timeline(json.loads(path.read_text(encoding="utf-8")))
