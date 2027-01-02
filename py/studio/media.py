"""
FILE: py/studio/media.py
PURPOSE: Read-only probes of a source file. Nothing here writes the source.
OVERVIEW: ffprobe, sha256, EXIF GPS, DJI SRT rows, distance to the ranch. Owns the list of
          formats (VIDEO, PHOTO for ingest, STILL for anything the renderer can show).
          HEIC/AVIF read through pillow-heif; camera RAW / DNG sized by rawpy, with GPS and
          time taken from the JPEG / INSP the camera wrote beside it.
DEPENDENCIES: studio.config, Pillow, pillow-heif, rawpy
USAGE: probe_video(path), exif_photo(path), file_sha256(path), parse_srt(path)
NOTES: A failed probe returns an empty dict. The caller still records the path.
"""
from __future__ import annotations

import hashlib
import json
import math
import re
import subprocess
from datetime import datetime, timedelta, timezone
from pathlib import Path

from studio.config import SPEC, ffprobe_bin

# The ranch's point (spec.json). A project's own home place comes from studio.brand.home_place().
RANCH_LAT = SPEC["ranch"]["lat"]
RANCH_LON = SPEC["ranch"]["lon"]

# The one list of formats. Ingest takes camera files; graphics (.png, .webp) are only used
# when a user adds them by hand, so they are not swept up from Drive.
RAW = {".dng", ".arw", ".cr2", ".cr3", ".nef", ".raf", ".orf", ".rw2"}
# Video: phones and action cams (.mp4 .mov .m4v), 360 (.insv Insta360, .360 GoPro Max), camcorders (.mts .m2ts
# AVCHD, .mxf pro), other containers (.mkv .webm .avi .3gp .mpg .mpeg). The renderer reads them all through
# studio.formats; camera proxies (.lrv .lrf) are left out on purpose.
VIDEO = {".mp4", ".mov", ".m4v", ".insv", ".360", ".mts", ".m2ts", ".mxf", ".mkv", ".webm", ".avi", ".3gp", ".mpg", ".mpeg"}
PHOTO = {".jpg", ".jpeg", ".heic", ".heif", ".avif", ".tif", ".tiff", ".insp"} | RAW
STILL = PHOTO | {".png", ".webp"}


# What a footage file may be to ffmpeg. Never a playlist (DASH, HLS, concat): those name other files, and one called
# IMG_2041.mp4 made Windows open a share on a stranger's computer (security review 24 Dec 2026).
FOOTAGE_FORMATS = ["-format_whitelist", "mov,mp4,m4a,3gp,3g2,mj2,matroska,webm,mpegts,mpeg,mpegvideo,avi,mxf"]
# A recorded or generated voice: the sound files people have, and sound taken from a video.
SOUND_FORMATS = ["-format_whitelist", "wav,w64,mp3,flac,ogg,aac,caf,aiff,mov,mp4,m4a,3gp,3g2,mj2,matroska,webm"]
_PLAYLIST = re.compile(rb"<MPD|<SmoothStreamingMedia|#EXTM3U|ffconcat", re.I)


def only_footage(path: Path | str) -> list[str]:
    """What stands before -i (or before ffprobe's file) when a video from the library is opened: its real kinds only."""
    return FOOTAGE_FORMATS if Path(path).suffix.lower() in VIDEO else []


def is_camera_file(path: Path) -> bool:
    """Whether the first bytes are a photo's or a video's, whatever the name says (the same list as cameraBytes in
    server/dropbox.mjs). A file that cannot be read counts as one: the reader says what is wrong with it."""
    try:
        with path.open("rb") as f:
            b = f.read(65536)
    except OSError:
        return True
    if not b:
        return True
    # Every playlist is text, and ffmpeg looks for one only up to the first zero byte. A photo or video has a zero byte
    # within its first bytes, so one without any in 4 KB is text, and only what stands before it can be a playlist.
    text = b.split(b"\0", 1)[0]
    if len(text) > 4096 or _PLAYLIST.search(text):
        return False

    def beat(first: int, size: int) -> bool:  # a transport stream's packets
        return all(b[first + n * size:first + n * size + 1] in (b"G", b"") for n in range(4))

    return bool(b.startswith((b"\xff\xd8\xff", b"II*", b"IIR", b"IIU", b"II+\0", b"MM\0*", b"MM\0+", b"MMOR", b"FUJIFILM", b"\x1a\x45\xdf\xa3", b"\0\0\x01\xba", b"\0\0\x01\xb3", b"\x89PNG"))
                or (b[:4] == b"RIFF" and b[8:12] in (b"AVI ", b"WEBP")) or b[4:8] in (b"ftyp", b"styp", b"moov", b"mdat", b"free", b"skip", b"wide", b"pnot", b"uuid")
                or (b[:1] == b"G" and beat(0, 188)) or (b[4:5] == b"G" and beat(4, 192)) or b[:4] == b"\x06\x0e\x2b\x34")


def file_sha256(path: Path, chunk: int = 1024 * 1024) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as handle:
        while True:
            block = handle.read(chunk)
            if not block:
                break
            digest.update(block)
    return digest.hexdigest()


def haversine_km(lat: float, lon: float, to: tuple[float, float] | None = None) -> float:
    """Kilometres from (lat, lon) to `to`, else to the project's home place (the ranch in the main project)."""
    if to is None:
        from studio.brand import home_place

        home = home_place()
        to = (home["lat"], home["lon"]) if home else (RANCH_LAT, RANCH_LON)
    r = 6371.0
    p1, p2 = math.radians(lat), math.radians(to[0])
    dphi = math.radians(to[0] - lat)
    dl = math.radians(to[1] - lon)
    a = math.sin(dphi / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return 2 * r * math.asin(math.sqrt(a))


def near_ranch(lat: float | None, lon: float | None) -> int | None:
    """1 near the project's home place, 0 far, None unknown. A 0,0 fix is a phone placeholder, not a place.
    A project with no home place (studio.brand) has nothing to be near: None, and its footage is placed by
    studio.library.place_from as home."""
    from studio.brand import home_place

    home = home_place()
    if home is None or lat is None or lon is None or (abs(lat) < 0.01 and abs(lon) < 0.01):
        return None
    return 1 if haversine_km(lat, lon, (home["lat"], home["lon"])) <= home["radiusKm"] else 0


def video_time(stamp: str | None, now: datetime | None = None) -> str | None:
    """A video says when it was filmed in UTC ("Z"). Some cameras (the DJI Avata) write their own clock there and call it
    UTC, so film made this afternoon in Japan was dated tomorrow night. A video cannot come from the future: such a stamp
    is the camera's clock, and loses its false zone. A file brought in later than the zone's hours cannot be told apart."""
    try:
        when = datetime.fromisoformat(str(stamp or "").replace("Z", "+00:00"))
    except ValueError:
        return stamp
    if when.tzinfo is None or when <= (now or datetime.now(timezone.utc)) + timedelta(minutes=10):
        return stamp
    return when.replace(tzinfo=None).isoformat(timespec="seconds")


def probe_video(path: Path) -> dict:
    cmd = [
        str(ffprobe_bin()),
        "-v",
        "error",
        *FOOTAGE_FORMATS,
        "-show_entries",
        "format=duration:format_tags:stream=codec_name,codec_type,width,height,r_frame_rate,avg_frame_rate",
        "-of",
        "json",
        str(path),
    ]
    try:
        raw = subprocess.run(cmd, check=True, capture_output=True, text=True, encoding="utf-8", errors="replace", timeout=120)
    except subprocess.CalledProcessError as err:
        return {"refused": True} if "whitelist" in (err.stderr or "") else {}
    except (subprocess.SubprocessError, OSError):
        return {}
    data = json.loads(raw.stdout or "{}")
    video = next((s for s in data.get("streams", []) if s.get("codec_type") == "video"), {})
    rate = video.get("avg_frame_rate") or video.get("r_frame_rate") or "0/1"
    num, _, den = rate.partition("/")
    fps = float(num) / float(den) if den and float(den) else 0.0
    tags = (data.get("format") or {}).get("tags") or {}
    from studio.gps import gps_from_tags

    fix = gps_from_tags(tags)  # a phone's or camera's own position (ISO 6709), when it wrote one
    return {
        "lat": fix[0] if fix else None,
        "lon": fix[1] if fix else None,
        "codec": video.get("codec_name"),
        "width": video.get("width"),
        "height": video.get("height"),
        "fps": round(fps, 3) if fps else None,
        "duration": float((data.get("format") or {}).get("duration") or 0) or None,
        "captured_at": video_time(tags.get("creation_time")),
    }


def _ratio(values) -> float | None:
    try:
        deg, minutes, seconds = values
        return float(deg) + float(minutes) / 60 + float(seconds) / 3600
    except (TypeError, ValueError):
        return None


def _raw_size(path: Path) -> tuple[int | None, int | None]:
    """Developed size of a camera RAW / DNG (rawpy), turned the way the camera recorded it."""
    try:
        import rawpy

        with rawpy.imread(str(path)) as raw:
            s = raw.sizes
            w, h = s.width, s.height
            return (h, w) if s.flip in (5, 6) else (w, h)
    except Exception:  # noqa: BLE001  (an unreadable RAW is recorded without a size)
        return None, None


def _sibling(path: Path) -> Path | None:
    """The JPEG / INSP written next to a RAW of the same moment: it carries the GPS and time."""
    for ext in (".insp", ".jpg", ".JPG", ".jpeg", ".heic", ".HEIC"):
        twin = path.with_suffix(ext)
        if twin != path and twin.exists():
            return twin
    return None


def taken(captured_at: str | None, kind: str | None) -> str | None:
    """A catalogue time as every reader should take it. A photo's EXIF time is the camera's own clock and says no zone,
    yet until 24 Dec 2026 it was stored as if it were UTC ("+00:00"), so a photo taken after 15:00 in Japan was counted
    to the next day. Such a stamp loses its false zone here; new ones are stored without it. A photo whose time really
    is UTC ends in Z."""
    text = str(captured_at or "")
    return text.removesuffix("+00:00") if kind == "photo" and text.endswith("+00:00") else captured_at


def exif_photo(path: Path) -> dict:
    try:
        from PIL import Image
        from PIL.ExifTags import GPSTAGS, TAGS
    except ImportError:
        return {}
    ext = path.suffix.lower()
    if ext in RAW:
        width, height = _raw_size(path)
        twin = _sibling(path)
        info = exif_photo(twin) if twin else {"lat": None, "lon": None, "captured_at": None, "tags_hint": None}
        return {**info, "width": width, "height": height}
    if ext in {".heic", ".heif", ".avif"}:
        try:
            import pillow_heif

            pillow_heif.register_heif_opener()
        except ImportError:
            return {"width": None, "height": None}
    try:
        with Image.open(path) as image:
            width, height = image.size
            exif = image.getexif()
            gps_ifd = exif.get_ifd(0x8825) if hasattr(exif, "get_ifd") else {}
    except (OSError, ValueError):
        return {"width": None, "height": None}
    named = {}
    for key, value in (gps_ifd or {}).items():
        named[GPSTAGS.get(key, str(key))] = value
    lat = _ratio(named.get("GPSLatitude"))
    lon = _ratio(named.get("GPSLongitude"))
    if lat is not None and str(named.get("GPSLatitudeRef", "N")).upper() == "S":
        lat = -lat
    if lon is not None and str(named.get("GPSLongitudeRef", "E")).upper() == "W":
        lon = -lon
    captured = None
    try:
        raw = exif.get(306) or exif.get(36867)
        if raw:
            captured = datetime.strptime(str(raw), "%Y:%m:%d %H:%M:%S").isoformat()  # the camera's own clock: no zone
    except (ValueError, TypeError, AttributeError):
        captured = None
    return {"width": width, "height": height, "lat": lat, "lon": lon, "captured_at": captured, "tags_hint": TAGS.get(271)}


def device_of(path: Path) -> str:
    name = path.name.lower()
    folder = str(path.parent).lower()
    if "dji" in folder or name.startswith("dji"):
        return "dji"
    if "gopro" in folder or name.startswith("gx"):
        return "gopro"
    if "canon" in folder or name.startswith("mvi"):
        return "canon"
    if "insta" in folder or path.suffix.lower() in {".insp", ".insv"}:
        return "insta360"
    if name.startswith("vid"):
        return "phone"
    return "unknown"


def parse_srt(path: Path) -> list[dict]:
    """A DJI flight log's rows (studio.gps.srt_points reads every format seen: rel_alt, altitude, GPS(...))."""
    from studio.gps import srt_points

    return srt_points(path.read_text(encoding="utf-8", errors="replace"))


def captured_from_name(path: Path) -> str | None:
    match = re.search(r"(20\d{6})[_-]?(\d{6})?", path.name)
    if not match:
        return None
    day = match.group(1)
    clock = match.group(2) or "000000"
    try:
        return datetime.strptime(day + clock, "%Y%m%d%H%M%S").isoformat()
    except ValueError:
        return None
