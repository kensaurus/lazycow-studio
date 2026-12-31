"""
FILE: py/studio/finished.py
PURPOSE: A finished film as a video type: made in any editor, by hand or by a program, it goes through the same checks,
         Review, calendar and results as a film the studio drew.
OVERVIEW: An explainer script with "film": {"file"} and scenes of kind "shown" (the words that stand in the film, and how long).
          keep() copies the file into the project's data (data/films/<hash>.mp4), so the film stays when the original goes.
          check() reads the script and the file; settle() makes the scenes as long as the film; make() brings the picture
          to 1080x1920 at 30 frames, encoded again only when it is something else.
DEPENDENCIES: ffmpeg, ffprobe; studio.explainer (words, slug and library checks), studio.facts, studio.guard
USAGE: {"slug": "...", "title": "...", "yt": "...", "ig": "...", "tags": [...], "film": {"file": "C:/films/x.mp4"},
        "scenes": [{"kind": "shown", "sec": 3, "ja": "The words on screen", "src": "lib:12"}]}
NOTES: The studio cannot read the words inside a finished picture, so somebody writes them down here: the fact guard, the
       sameness check and search read those. Such a film always waits for a person's yes.
       src on a scene names the library picture seen there, so its use is counted like any other.
"""
from __future__ import annotations

import json
import re
import shutil
import subprocess
from pathlib import Path

from studio.config import DATA, ffmpeg_bin, ffprobe_bin

FILMS = DATA / "films"
KIND = "shown"
KEPT = re.compile(r"^[0-9a-f]{16}\.(?:mp4|mov|m4v|webm|mkv)$")
TYPES = (".mp4", ".mov", ".m4v", ".webm", ".mkv")
SECONDS = (5, 180)  # Shorts and Reels both take up to three minutes
UPRIGHT = 9 / 16
SMALL = 720  # narrower than this, the picture looks soft on a phone
MOST_SCENES = 40
NO_PULL = {"parts": [], "good": 0, "of": 0, "opens": "none"}  # those marks are for a script the studio films


def is_finished(script) -> bool:
    return isinstance(script, dict) and bool(script.get("film"))


def file_of(script: dict) -> Path | None:
    """Where the film lies: a kept one by its name, else the path as written. A film on another computer is not looked at."""
    film = script.get("film")
    name = film.get("file") if isinstance(film, dict) else None
    if not isinstance(name, str) or not name.strip() or re.match(r"[\\/]{2}", name):
        return None
    return FILMS / name if KEPT.match(name) else Path(name)


def probe(path: Path) -> dict:
    """{width, height, seconds, fps, codec, pix, audio}; ValueError in plain words when it is no film."""
    r = subprocess.run([str(ffprobe_bin()), "-v", "error", "-show_entries", "stream=codec_type,codec_name,width,height,avg_frame_rate,pix_fmt,duration:stream_side_data=rotation:format=duration",
                        "-of", "json", str(path)], capture_output=True, text=True, encoding="utf-8", errors="replace", timeout=60)
    try:
        got = json.loads(r.stdout or "{}")
    except ValueError:
        got = {}
    video = next((s for s in got.get("streams") or [] if s.get("codec_type") == "video"), None)
    seconds = float((video or {}).get("duration") or (got.get("format") or {}).get("duration") or 0)
    if not video or seconds <= 0:
        raise ValueError(f"{path.name} is not a video this computer can read")
    num, _, den = str(video.get("avg_frame_rate") or "0/1").partition("/")
    w, h = int(video.get("width") or 0), int(video.get("height") or 0)
    if any(abs(int(float(d.get("rotation") or 0))) % 180 == 90 for d in video.get("side_data_list") or []):
        w, h = h, w
    return {"width": w, "height": h, "seconds": round(seconds, 2), "fps": round(float(num) / float(den), 3) if den and float(den) else 0.0,
            "codec": video.get("codec_name"), "pix": video.get("pix_fmt"), "audio": any(s.get("codec_type") == "audio" for s in got["streams"])}


def keep(path: Path) -> str:
    """The film copied into the project's data, named after what is in it: the same film twice is one file."""
    from studio.media import file_sha256

    name = file_sha256(path)[:16] + path.suffix.lower()
    if not (FILMS / name).is_file():
        FILMS.mkdir(parents=True, exist_ok=True)
        part = FILMS / f"{name}.part"
        shutil.copyfile(path, part)
        part.replace(FILMS / name)
    return name


def start(path: str | Path, name: str = "", lang: str = "en") -> dict:
    """{file, seconds, width, height, script}: a film taken in, and the script to finish for it. Saves no draft."""
    src = Path(path)
    if re.match(r"[\\/]{2}", str(path)) or not src.is_file():
        raise ValueError("there is no such file on this computer")
    if src.suffix.lower() not in TYPES:
        raise ValueError(f"a film is one of {', '.join(t[1:] for t in TYPES)}")
    got = probe(src)
    file = keep(src)
    stem = Path(name or src.name).stem
    title = re.sub(r"[_\s-]+", " ", stem).strip()[:80] or "Film"
    slug = re.sub(r"[^a-z0-9]+", "-", stem.lower()).strip("-")[:50].strip("-") or f"film-{file[:6]}"
    script = {"slug": slug, "title": title, "film": {"file": file}, "scenes": [{"kind": KIND, "sec": got["seconds"], "ja": "", "en": ""}],
              "yt": "", "ig": "", "tags": [], "ask": True, "lang": lang}
    return {"file": file, **{k: got[k] for k in ("seconds", "width", "height", "audio")}, "script": script}


def check(script: dict, lib: dict | None = None, *, facts: dict | None = None, others: list[dict] | None = None) -> dict:
    """The answer studio.explainer.check gives, for a finished film: the same keys, so every page and agent reads it alike."""
    from studio import explainer as ex
    from studio import explainer_ja, kana
    from studio import facts as fx

    errors, warnings = ex.head_errors(script), []
    path, seconds = file_of(script), 0.0
    if path is None:
        errors.append('film: {"file": the finished video on this computer}')
    elif path.suffix.lower() not in TYPES:
        errors.append(f"film: a film is one of {', '.join(t[1:] for t in TYPES)}")
    elif not path.is_file():
        errors.append(f"film: {path.name} is not there any more; add the film again")
    else:
        try:
            got = probe(path)
        except (ValueError, subprocess.SubprocessError, OSError) as err:
            errors.append(f"film: {err}")
        else:
            seconds = got["seconds"]
            if abs(got["width"] / max(1, got["height"]) - UPRIGHT) > 0.02:
                errors.append(f"film: it is {got['width']} x {got['height']}; Shorts, Reels and TikTok need an upright 9:16 picture (1080 x 1920)")
            elif got["width"] < SMALL:
                warnings.append(f"film: only {got['width']} wide, so it looks soft on a phone; 1080 x 1920 is sharp")
            if not SECONDS[0] <= seconds <= SECONDS[1]:
                errors.append(f"film: it runs {seconds:g} s; {SECONDS[0]} to {SECONDS[1]} s fit here")
            if not got["audio"]:
                warnings.append("film: it has no sound; most people hear Shorts and TikTok with the sound on")
    scenes, media, total = script.get("scenes"), [], 0.0
    if not isinstance(scenes, list) or not 1 <= len(scenes) <= MOST_SCENES or not all(isinstance(s, dict) for s in scenes):
        errors.append(f"scenes: 1 to {MOST_SCENES} parts of the film, each with the words that stand in it")
        scenes = []
    for i, s in enumerate(scenes):
        at, sec = f"scene {i + 1} ({s.get('kind')})", s.get("sec")
        if s.get("kind") != KIND:
            errors.append(f'{at}: a finished film has parts of kind "{KIND}" only')
        if not isinstance(sec, (int, float)) or isinstance(sec, bool) or not 0 < sec <= SECONDS[1]:
            errors.append(f"{at}: sec must be how many seconds this part lasts")
            continue
        total += float(sec)
        if any(s.get(k) is not None and not isinstance(s.get(k), str) for k in ("ja", "en", "src")):
            errors.append(f"{at}: ja, en and src are text")
            continue
        warnings.extend(kana.look(at, s))
        if s.get("src"):
            ref = ex.parse_lib(s["src"])
            if not ref:
                errors.append(f'{at} src: the library picture seen here, as "lib:<id>"')
                continue
            media.append({"scene": i, "field": "src", "shape": "full", "sec": float(sec), **ref})
    if scenes and not any(str(s.get("ja") or "").strip() for s in scenes):
        errors.append("scenes: write the words that stand in the film (ja), or for a film without words one line that says what happens")
    if seconds and total > seconds + 0.5:
        errors.append(f"scenes: they add up to {total:g} s, and the film is {seconds:g} s long")
    errors.extend(ex.word_errors(script))
    rows = lib if lib is not None else ex.lib_rows(m["id"] for m in media)
    for m in media:
        row, at = rows.get(m["id"]), f"scene {m['scene'] + 1} src"
        if not row:
            errors.append(f"{at}: library id {m['id']} is not in the library (Footage › Library shows each clip's id)")
            continue
        m["kind"] = row.get("kind")
        if (row.get("person") or 0) >= ex.PERSON_MAX or (row.get("faces") or 0) > 0:
            warnings.append(f"{at}: library id {m['id']} may show people (person {float(row.get('person') or 0):.2f}, faces {int(row.get('faces') or 0)}); check the frame before approving")
    found = fx.lint({**script, "scenes": scenes}, facts=fx.registry() if facts is None else facts,
                    others=fx.recent(exclude=str(script.get("slug") or "")) if others is None else others)
    errors.extend(found["errors"])
    warnings.extend(found["warnings"])
    return {"ok": not errors, "errors": errors, "warnings": warnings, "warningsJa": [explainer_ja.ja(w) or w for w in warnings],
            "seconds": round(seconds or total, 2), "slug": script.get("slug") or None, "scenes": len(scenes), "media": media,
            "facts": fx.all_cited({**script, "scenes": scenes}), "sources": {}, "repeats": found["repeats"], "pull": NO_PULL}


def settle(script: dict) -> dict:
    """A checked script as it is kept: its film in the project's data, its last part as long as the film still runs."""
    path = file_of(script)
    scenes = [dict(s) for s in script["scenes"]]
    left = probe(path)["seconds"] - sum(float(s["sec"]) for s in scenes)
    scenes[-1]["sec"] = round(max(0.1, float(scenes[-1]["sec"]) + left), 2)
    return {**script, "film": {**script["film"], "file": path.name if path.parent == FILMS else keep(path)}, "scenes": scenes}


def make(script: dict, raw: Path) -> dict:
    """The film as raw_9x16.mp4, for the loudness step. Returns what audio.json says of its sound."""
    path = file_of(script)
    got = probe(path)
    fits = got["codec"] == "h264" and got["pix"] == "yuv420p" and (got["width"], got["height"]) == (1080, 1920) and abs(got["fps"] - 30) < 0.05
    cmd = [str(ffmpeg_bin()), "-v", "error", "-nostats", "-y", "-i", str(path)]
    if not got["audio"]:
        cmd += ["-f", "lavfi", "-i", "anullsrc=r=48000:cl=stereo", "-shortest"]
    cmd += ["-map", "0:v:0", "-map", "0:a:0" if got["audio"] else "1:a:0"]
    cmd += ["-c:v", "copy"] if fits else ["-vf", "scale=1080:1920:flags=lanczos:out_color_matrix=bt709:out_range=tv,setsar=1,fps=30,format=yuv420p", "-c:v", "libx264", "-preset", "fast", "-crf", "17",
                                          "-maxrate", "20M", "-bufsize", "40M", "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709", "-color_range", "tv"]
    cmd += ["-c:a", "aac", "-aac_coder", "fast", "-ar", "48000", "-b:a", "256k", "-map_metadata", "-1", "-movflags", "+faststart", str(raw)]
    subprocess.run(cmd, check=True, capture_output=True, timeout=900)
    return {"own": bool(got["audio"])}
