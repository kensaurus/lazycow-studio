"""
FILE: py/studio/ingest.py
PURPOSE: Catalog the Drive media tree and make 720p proxies.
OVERVIEW: Walks the source, records hash, EXIF, GPS, and ffprobe. Copies nothing
          back. Proxies and the catalog live on the data disk.
DEPENDENCIES: studio.db, studio.media, studio.config
USAGE: ingest(source, do_hash=True, do_proxy=False, limit=None)
NOTES: A file whose size and mtime already match is left alone, including its hash.
       An Insta360 recording stored one lens per file is one item: the _00_ file (the
       renderer stitches it with its _10_ partner); the _10_ file and LRV_ proxies are skipped.
"""
from __future__ import annotations

import contextlib
import re
import sqlite3
import subprocess
from pathlib import Path

from studio.config import DATA, RANCH_BRAND, ensure_dirs, ffmpeg_bin
from studio.db import connect_autocommit
from studio.media import PHOTO, VIDEO, captured_from_name, device_of, exif_photo, file_sha256, is_camera_file, near_ranch, only_footage, parse_srt, probe_video

KEEP = VIDEO | PHOTO | {".srt"}


OUTPUT_DIRS = {*([RANCH_BRAND["driveFolder"]] if RANCH_BRAND.get("driveFolder") else []), "ready", "drafts", "_superseded_20261107"}
EDITED_NAME = re.compile(r"_reel_|_(9x16|16x9|4x5)(_|\.)", re.I)


def captured_time(tagged: str | None, path: Path, mtime: float) -> str | None:
    """When it was filmed: the file's own tag, unless it is the zero date (Google Photos' video copies carry
    1970-01-01); else the date in its name; else, for a Google Photos import only, the file time (the import sets it
    to the item's creation time). A copied file's time is never trusted elsewhere."""
    if tagged and str(tagged)[:4] >= "1990":
        return tagged
    named = captured_from_name(path)
    if named:
        return named
    if "google-photos" in {part.lower() for part in path.parts}:
        from datetime import datetime, timezone

        return datetime.fromtimestamp(mtime, timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")  # Z: truly UTC (media.taken)
    return None

def is_output(path: Path) -> bool:
    """Studio renders, their Drive copies and finished edits filed beside footage are outputs, never footage."""
    return any(part in OUTPUT_DIRS or part.startswith("_superseded") for part in path.parts) or bool(EDITED_NAME.search(path.name))


def lens_extra(path: Path) -> bool:
    """The second lens (_10_) of an Insta360 pair, or an LRV_ proxy: not an item of its own."""
    from studio.sphere import is_lens_extra

    return is_lens_extra(path)


def iter_media(source: Path):
    for path in source.rglob("*"):
        if path.is_file() and path.suffix.lower() in KEEP and not is_output(path) and not lens_extra(path):
            yield path


def _proxy(src: Path, asset_id: int) -> Path | None:
    dest = DATA / "proxies" / f"{asset_id}.mp4"
    if dest.exists() and dest.stat().st_size > 0:
        return dest
    dest.parent.mkdir(parents=True, exist_ok=True)
    cmd = [
        str(ffmpeg_bin()),
        "-y",
        *only_footage(src),
        "-i",
        str(src),
        "-t",
        "25",
        "-vf",
        "scale=-2:720",
        "-c:v",
        "libx264",
        "-preset",
        "veryfast",
        "-crf",
        "28",
        "-c:a",
        "aac",
        "-aac_coder",
        "fast",
        "-ar",
        "48000",
        "-b:a",
        "96k",
        "-movflags",
        "+faststart",
        str(dest),
    ]
    try:
        subprocess.run(cmd, check=True, capture_output=True, timeout=60 * 30)
    except (subprocess.SubprocessError, OSError):
        if dest.exists():
            dest.unlink()
        return None
    return dest


def _look_again(con, asset_id: int) -> None:
    """A file that changed is looked at again when the first look failed: it was still being copied then (library.scan)."""
    with contextlib.suppress(sqlite3.OperationalError):  # nothing was tagged yet: no such table
        con.execute("DELETE FROM library WHERE asset_id = ? AND emb IS NULL", (asset_id,))


def ingest(
    source: Path,
    do_hash: bool = True,
    do_proxy: bool = False,
    limit: int | None = None,
    only: str | None = None,
    paths: list[Path] | None = None,
) -> dict:
    """Catalog every media file under source, or just `paths` when given."""
    ensure_dirs()
    seen = 0
    added = unread = 0
    with connect_autocommit() as con:
        def one(path: Path) -> bool:
            """Catalogs one file; True when it was new or had changed."""
            stat = path.stat()
            row = con.execute("SELECT id, size, mtime, sha256, proxy_path FROM assets WHERE path = ?", (str(path),)).fetchone()
            if row and row["size"] == stat.st_size and abs((row["mtime"] or 0) - stat.st_mtime) < 1:
                asset_id = row["id"]
                if do_hash and not row["sha256"]:
                    con.execute("UPDATE assets SET sha256 = ? WHERE id = ?", (file_sha256(path), asset_id))
                if do_proxy and path.suffix.lower() in VIDEO and not row["proxy_path"]:
                    proxy = _proxy(path, asset_id)
                    if proxy:
                        con.execute("UPDATE assets SET proxy_path = ? WHERE id = ?", (str(proxy), asset_id))
                return False
            if path.suffix.lower() in VIDEO | PHOTO and not is_camera_file(path):
                print(f"left out {path.name}: it is not a photo or a video, whatever its name says", flush=True)
                return False
            kind = "video" if path.suffix.lower() in VIDEO else "photo" if path.suffix.lower() in PHOTO else "telemetry"
            fields = {
                "path": str(path),
                "kind": kind,
                "size": stat.st_size,
                "mtime": stat.st_mtime,
                "sha256": file_sha256(path) if do_hash and kind != "telemetry" else None,
                "captured_at": captured_from_name(path),
                "lat": None,
                "lon": None,
                "near_ranch": None,
                "device": device_of(path),
                "width": None,
                "height": None,
                "fps": None,
                "duration": None,
                "codec": None,
                "proxy_path": None,
            }
            if kind == "video":
                probed = probe_video(path)
                if probed.pop("refused", False):
                    print(f"left out {path.name}: it is not a video, whatever its name says", flush=True)
                    return False
                fields.update(probed)
            elif kind == "photo":
                fields.update({k: v for k, v in exif_photo(path).items() if k in fields or k in ("lat", "lon", "captured_at", "width", "height")})
            fields["near_ranch"] = near_ranch(fields.get("lat"), fields.get("lon"))
            from studio.footage import camera_of, family_of

            fields["camera"] = (camera_of(path, kind) or "") if kind in ("photo", "video") else None
            if fields["device"] == "unknown" and family_of(fields["camera"]):
                fields["device"] = family_of(fields["camera"])
            fields["captured_at"] = captured_time(fields["captured_at"], path, stat.st_mtime)
            con.execute(
                """INSERT INTO assets (path, kind, size, mtime, sha256, captured_at, lat, lon, near_ranch, device,
                   width, height, fps, duration, codec, proxy_path, camera)
                   VALUES (:path, :kind, :size, :mtime, :sha256, :captured_at, :lat, :lon, :near_ranch, :device,
                   :width, :height, :fps, :duration, :codec, :proxy_path, :camera)
                   ON CONFLICT(path) DO UPDATE SET
                     size=excluded.size, mtime=excluded.mtime, sha256=COALESCE(excluded.sha256, assets.sha256),
                     captured_at=excluded.captured_at, lat=excluded.lat, lon=excluded.lon, near_ranch=excluded.near_ranch,
                     device=excluded.device, width=excluded.width, height=excluded.height, fps=excluded.fps,
                     duration=excluded.duration, codec=excluded.codec, camera=COALESCE(excluded.camera, assets.camera)""",
                fields,
            )
            if row:
                _look_again(con, row["id"])
            asset_id = con.execute("SELECT id FROM assets WHERE path = ?", (str(path),)).fetchone()["id"]
            if kind == "telemetry":  # a DJI flight log: its rows wait under its own id; join_srt below hands them to its video
                con.execute("DELETE FROM telemetry WHERE asset_id = ?", (asset_id,))
                con.executemany(
                    "INSERT INTO telemetry (asset_id, t, lat, lon, rel_alt) VALUES (?, ?, ?, ?, ?)",
                    [(asset_id, r["t"], r["lat"], r["lon"], r["rel_alt"]) for r in parse_srt(path)],
                )
            if do_proxy and kind == "video":
                proxy = _proxy(path, asset_id)
                if proxy:
                    con.execute("UPDATE assets SET proxy_path = ? WHERE id = ?", (str(proxy), asset_id))
            return True

        for path in paths if paths is not None else iter_media(source):
            if only and only.lower() not in str(path).lower():
                continue
            if lens_extra(path):  # a pair's _10_ lens / an LRV_ proxy handed in by path
                continue
            if limit is not None and seen >= limit:
                break
            seen += 1
            try:
                added += one(path)
            except OSError as err:  # one file that is open elsewhere, or gone since it was listed, never stops the others
                unread += 1
                print(f"left out for now {path.name}: it could not be read ({err.strerror or err}). The next scan tries it again.", flush=True)
        # A drone video takes its own log's first fix (same name, same folder); then files with no position take one
        # from a GPS file filmed close in time (studio.gps; estimates are kept apart and recomputed every run).
        from studio import gps

        gps.join_srt(con)
        if added:
            gps.estimate_all(con)
    return {"seen": seen, "upserted": added, **({"unread": unread} if unread else {})}
