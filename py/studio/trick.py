"""
FILE: py/studio/trick.py
PURPOSE: Films carried by one picture idea instead of a headline and a voice: a capsule machine, a small museum, torn paper,
         a turning board, a record player, paper cut-outs (shared/tricks.json, drawn by src/trick/).
OVERVIEW: An explainer script with "trick": <set> and scenes of kind "open", "part" and "close". check() reads it in plain
          words; timing() puts every part on a beat of its music; stage() cuts the pictures and makes the sounds;
          ideas() looks through the library and comes back with a film for each set that fits what is there, leaving out
          pictures and sets people have seen lately. An idea is a script: the page plays it at once, before any render.
DEPENDENCIES: studio.explainer (names, library rows, word checks), studio.trick_sound, studio.sound (tracks, beats), ffmpeg, opencv
USAGE: {"slug": "...", "title": "...", "yt": "...", "ig": "...", "trick": "capsule", "look": 0,
        "scenes": [{"kind": "open", "sec": 1.8, "ja": "One turn,\\none prize"},
                   {"kind": "part", "sec": 2.4, "ja": "Snow", "note": "common", "src": "lib:12@3+2", "crop": [0.5, 0.4, 0.8]}, ...,
                   {"kind": "close", "sec": 2.4, "ja": "One more\\ntry?"}]}
       through only: "way": "in" | "out", and "spot": [x, y] on a part (where it tears).
NOTES: Such a film always waits for a person's yes: whether a joke works is no check's business.
       crop is [x, y, size]: the middle of the cut and its size, as shares of the largest cut that fits the picture.
"""
from __future__ import annotations

import contextlib
import json
import math
import os
import random
import re
import sqlite3
import subprocess
import threading
from collections import Counter, defaultdict
from concurrent.futures import ThreadPoolExecutor
from datetime import date
from pathlib import Path

import numpy as np

from studio import crafts, mix, scissors, tells
from studio.config import DATA, ROOT, ffmpeg_bin
from studio.trick_sound import track_of

SETS: dict = json.loads((ROOT / "shared" / "tricks.json").read_text(encoding="utf-8"))["sets"]
KINDS = ("open", "part", "close")
SECONDS = (5, 60)
BEAT = 0.5  # seconds, for a film without music or with music that has no pulse
SHORTEST = 1.7  # a picture is up at least this long, whatever the tempo
READ = 6.5  # kana a second somebody reads who also looks at a picture (a Latin letter is about half of one)
SEASONS = ("winter", "spring", "summer", "autumn")
TIMES_SEEN = 2  # a picture in this many films already is not proposed again
FPS = 30


def is_trick(script) -> bool:
    return isinstance(script, dict) and bool(script.get("trick"))


def _ems(text: str) -> float:
    return sum(0.55 if c.isascii() else 1.0 for c in text if not c.isspace())


def _num(x) -> bool:
    return isinstance(x, (int, float)) and not isinstance(x, bool) and math.isfinite(x)


# ---------- reading a script ----------
def check(script: dict, lib: dict | None = None, *, facts: dict | None = None, others: list[dict] | None = None) -> dict:
    """The answer studio.explainer.check gives, for a trick film: the same keys, so every page and agent reads it alike."""
    from studio import explainer as ex
    from studio import explainer_ja, kana
    from studio import facts as fx
    from studio.finished import NO_PULL

    errors, warnings, media, total = ex.head_errors(script), [], [], 0.0
    spec = SETS.get(str(script.get("trick")))
    if not spec:
        errors.append(f"trick: one of {', '.join(SETS)}")
    if script.get("way") is not None and (not spec or script["way"] not in spec.get("ways", ())):
        errors.append("way: in or out, for the set through only")
    if script.get("look") is not None and not (isinstance(script["look"], int) and not isinstance(script["look"], bool) and 0 <= script["look"] < len((spec or {"looks": "123"})["looks"])):
        errors.append(f"look: a number from 0 to {len((spec or {'looks': '123'})['looks']) - 1}")
    errors.extend(ex.music_errors(script))
    errors.extend(mix.errors(script))
    scenes = script.get("scenes")
    if not isinstance(scenes, list) or not scenes or not all(isinstance(s, dict) for s in scenes):
        errors.append("scenes: a list of parts, each with its picture and its words")
        scenes = []
    parts = [s for s in scenes if s.get("kind") == "part"]
    if spec and scenes and not spec["parts"][0] <= len(parts) <= spec["parts"][1]:
        errors.append(f"scenes: this set takes {spec['parts'][0]} to {spec['parts'][1]} pictures, and there are {len(parts)}")
    for i, s in enumerate(scenes):
        at, sec, kind = f"scene {i + 1} ({s.get('kind')})", s.get("sec"), s.get("kind")
        if kind not in KINDS:
            errors.append(f"{at}: this film has parts of kind {', '.join(KINDS)} only")
            continue
        if kind == "open" and i or kind == "close" and i != len(scenes) - 1:
            errors.append(f"{at}: {'the first one only' if kind == 'open' else 'the last one only'}")
        if kind != "part" and spec and not spec[kind]:
            errors.append(f"{at}: the set {script['trick']} does not show {'first' if kind == 'open' else 'last'} words; put them on a picture, or leave this part out")
        if not _num(sec) or not 0 < sec <= 12:
            errors.append(f"{at} sec: how many seconds it is up, over 0 and up to 12")
            continue
        total += float(sec)
        if any(s.get(k) is not None and not isinstance(s.get(k), str) for k in ("ja", "en", "note", "src")):
            errors.append(f"{at}: ja, en, note and src are text")
            continue
        rows = [r for r in str(s.get("ja") or "").split("\n") if r.strip()]
        if len(rows) > 3 or any(_ems(r) > 16 for r in rows):
            errors.append(f"{at} ja: at most 3 lines of 16 letters; a longer line would be too small to read")
        elif (need := _ems("".join(rows) + str(s.get("note") or "")) / READ + 0.7) > float(sec) + ((spec or {}).get("stays", 0) if kind == "open" else 0) + 0.05:  # stays: the first words are still there after it
            warnings.append(f"{at}: the words are too long to read in {float(sec):g} s; about {need:.1f} s, or fewer words")
        warnings.extend(kana.look(at, s))
        if kind != "part":
            if not rows:
                errors.append(f"{at} ja: the words of this part, or leave the part out")
            continue
        for key, n, lo in (("crop", 3, 0.15), ("spot", 2, 0.0)):
            v = s.get(key)
            if v is not None and not (isinstance(v, list) and len(v) == n and all(_num(x) and 0 <= x <= 1 for x in v) and v[-1] >= lo):
                errors.append(f"{at} {key}: {'[x, y, size]' if n == 3 else '[x, y]'}, numbers from 0 to 1")
        ref = ex.parse_lib(s.get("src"))
        if not ref or not isinstance(ref["id"], int):
            errors.append(f'{at} src: the library picture, as "lib:<id>" or "lib:<id>@<start>+<seconds>"')
            continue
        media.append({"scene": i, "field": "src", "shape": "full", "sec": float(sec), **ref})
    if scenes and spec and not errors and not SECONDS[0] <= total <= SECONDS[1]:
        errors.append(f"scenes: the film is {total:g} s long; it should run from {SECONDS[0]} to {SECONDS[1]} s")
    if drafts := sum(bool(s.get("draft")) for s in scenes):
        warnings.append(f"{drafts} lines still only name what is in the picture; write your own, a joke or a surprise lives in them")
    errors.extend(ex.word_errors(script))
    rows = lib if lib is not None else ex.lib_rows(m["id"] for m in media)
    for m in media:
        row, at = rows.get(m["id"]), f"scene {m['scene'] + 1} src"
        if not row:
            errors.append(f"{at}: library id {m['id']} is not in the library (Footage › Library shows each clip's id)")
            continue
        m["kind"] = row.get("kind")
        if row.get("kind") == "video" and row.get("duration"):
            m.setdefault("start", 0.0)
            if m["start"] + 0.5 > float(row["duration"]) or m["start"] + float(m.get("len") or 0) > float(row["duration"]) + 0.1:
                errors.append(f"{at}: that clip runs {float(row['duration']):g} s, and the part asked for ends after it")
        if (row.get("person") or 0) >= ex.PERSON_MAX or (row.get("faces") or 0) > 0:
            warnings.append(f"{at}: library id {m['id']} may show people (person {float(row.get('person') or 0):.2f}, faces {int(row.get('faces') or 0)}); check the frame before approving")
    seen = Counter(m["id"] for m in media)
    if again := [i for i, n in seen.items() if n > 1]:
        warnings.append(f"scenes: library id {', '.join(map(str, again))} comes twice in this film")
    found = fx.lint({**script, "scenes": scenes}, facts=fx.registry() if facts is None else facts,
                    others=fx.recent(exclude=str(script.get("slug") or "")) if others is None else others)
    errors.extend(found["errors"])
    warnings.extend(found["warnings"])
    signs = tells.film(script)
    warnings.extend(tells.told(signs))
    return {"ok": not errors, "errors": errors, "warnings": warnings, "warningsJa": [explainer_ja.ja(w) or w for w in warnings], "signs": signs,
            "seconds": round(total, 2), "slug": script.get("slug") or None, "scenes": len(scenes), "media": media,
            "facts": fx.all_cited({**script, "scenes": scenes}), "sources": {}, "repeats": found["repeats"], "pull": NO_PULL}


# ---------- on the beat ----------
def timing(script: dict, beats: list[float]) -> dict:
    """{beat, start, seconds, open, close, parts: [{from, sec, ...the scene}]}: every part begins on a beat of the track.
    start: the second of the track the film begins at. A track without a pulse gives even beats of BEAT."""
    gaps = sorted(b - a for a, b in zip(beats, beats[1:]) if 0.2 < b - a < 1.6)
    beat, start = (gaps[len(gaps) // 2], float(beats[0])) if len(gaps) >= 8 else (BEAT, None)
    at, out = 0, []
    for s in script["scenes"]:
        least = SHORTEST if s["kind"] == "part" else 1.2
        n = max(1, round(float(s["sec"]) / beat), math.ceil(least / beat - 1e-6))
        out.append({**s, "from": round(at * beat, 3), "sec": round(n * beat, 3)})
        at += n
    pick = lambda kind: next((s for s in out if s["kind"] == kind), None)
    return {"beat": round(beat, 4), "start": start, "seconds": round(at * beat, 3), "open": pick("open"), "close": pick("close"), "parts": [s for s in out if s["kind"] == "part"]}


def cues(name: str, t: dict, craft: str = "") -> list[dict]:
    """[{at, sound}] in order: what is heard, and when. The pictures move at the same moments (src/trick/ reads the same list)."""
    spec, parts, out = SETS[name], t["parts"], []
    for i, p in enumerate(parts):
        last, quick = i == len(parts) - 1, min(1.0, max(0.62, p["sec"] / 2.1)) if name == "capsule" else 1.0
        for at, sound in (spec.get("crafts") or {}).get(craft, spec["cues"]):
            if at < 0:  # before the next picture comes
                if not last:
                    out.append({"at": p["from"] + p["sec"] + at, "sound": sound})
            elif sound == "pop" and last and spec["last"] == "rare":
                out.append({"at": p["from"] + at * quick, "sound": "shine"})
            elif not (i == 0 and at == 0 and not t["open"]):  # a film that opens on its first picture opens quietly
                out.append({"at": p["from"] + at * quick, "sound": sound})
    end = parts[-1]
    if spec["last"] == "crowd":
        out += [{"at": end["from"] + 1.12 + 0.17 * k, "sound": "shutter"} for k in range(4) if 1.12 + 0.17 * k < end["sec"] - 0.2]
    if spec["last"] == "wreck":
        out.append({"at": end["from"] + end["sec"] - 0.9, "sound": "brake"})
    if name == "board":
        for part, step in ((t["open"], 1), (t["close"], 2)):
            k = 0 if step == 2 else 1
            while part and k * step * t["beat"] < part["sec"] - 0.1:
                out.append({"at": part["from"] + k * step * t["beat"], "sound": "clack"})
                k += 1
    if name == "capsule" and t["open"]:
        out.append({"at": spec["coin"], "sound": "coin"})
    if name == "museum" and t["close"]:
        out.append({"at": t["close"]["from"], "sound": "steps"})
    return sorted(({**c, "at": round(max(0.0, c["at"]), 3)} for c in out if c["at"] < t["seconds"] - 0.05), key=lambda c: c["at"])


# ---------- pictures ----------
def box_of(w: int, h: int, shape: tuple[int, int], crop=None) -> tuple[int, int, int, int]:
    """(left, top, width, height) in the picture's own pixels: the largest cut of this shape, or the part of it asked for."""
    x, y, size = crop or (0.5, 0.5, 1.0)
    k = min(w / shape[0], h / shape[1]) * size
    cw, ch = min(w, round(shape[0] * k)), min(h, round(shape[1] * k))
    return max(0, min(w - cw, round(x * w - cw / 2))), max(0, min(h - ch, round(y * h - ch / 2))), cw, ch


_MAKING: dict[str, threading.Lock] = {}


def make_once(dest: Path, write) -> None:
    """Make dest with write(a file of its own) and put it in place whole: one cut off halfway would be used for ever. The finder, an
    open page and a render can ask for the same picture at once: here the second waits for the first, and of two processes the
    later one takes what is there (on Windows a file somebody reads cannot be replaced)."""
    if dest.exists():
        return
    with _MAKING.setdefault(str(dest), threading.Lock()):
        if dest.exists():
            return
        part = dest.with_name(f".{os.getpid()}-{threading.get_ident()}-{dest.name}")
        try:
            write(part)
            if not dest.exists():
                part.replace(dest)
        except PermissionError:
            if not dest.exists():
                raise
        finally:
            part.unlink(missing_ok=True)


def cut(row: dict, m: dict, shape: tuple[int, int], crop, folder: Path, still: bool = False) -> tuple[str, bool]:
    """One picture cut for the film, once: (its name in folder, is it moving). still: a clip gives the picture at its start."""
    from studio.formats import seek_input

    src = Path(row["path"])
    tag = "" if crop is None else "-" + "-".join(f"{round(v * 1000)}" for v in crop)
    if row.get("kind") == "photo":
        name = f"{m['id']}-{shape[0]}x{shape[1]}{tag}.jpg"
        dest = folder / name

        def write(part: Path) -> None:
            from studio.shot import open_photo

            photo = open_photo(src).convert("RGB")
            left, top, cw, ch = box_of(*photo.size, shape, crop)
            photo.crop((left, top, left + cw, top + ch)).resize(shape).save(part, "JPEG", quality=91)

        make_once(dest, write)
        return name, False
    start, length = float(m.get("start") or 0), max(1.0, m["sec"] + 0.4)
    name = f"{m['id']}-{shape[0]}x{shape[1]}-{start:g}{tag}.jpg" if still else f"{m['id']}-{shape[0]}x{shape[1]}-{start:g}-{length:.2f}{tag}.mp4"

    def film(part: Path) -> None:
        x, y, size = crop or (0.5, 0.5, 1.0)
        a, k = shape[0] / shape[1], f"*{size:g}"
        w, h = f"min(iw\\,ih*{a:.5f}){k}", f"min(ih\\,iw/{a:.5f}){k}"
        vf = (f"crop=w='{w}':h='{h}':x='max(0\\,min(iw-ow\\,iw*{x:g}-ow/2))':y='max(0\\,min(ih-oh\\,ih*{y:g}-oh/2))',scale={shape[0]}:{shape[1]}:flags=lanczos,setsar=1"
              + ("" if still else f",fps={FPS},tpad=stop_mode=clone:stop_duration={length:.2f},format=yuv420p"))
        kind = ["-frames:v", "1", "-q:v", "2"] if still else ["-c:v", "libx264", "-preset", "fast", "-crf", "18"]
        r = subprocess.run([str(ffmpeg_bin()), "-v", "error", "-y", *seek_input(src, start), "-t", f"{length:.2f}", "-an", "-vf", vf, *kind, str(part)],
                           capture_output=True, text=True, encoding="utf-8", errors="replace", timeout=600)
        if r.returncode or not part.exists():
            raise RuntimeError(f"could not cut library id {m['id']}: {(r.stderr or '').strip()[-300:]}")

    make_once(folder / name, film)
    return name, not still


def cutout(row: dict, start: float = 0.0, crop=None, name: str = "collage", craft: str = "paper") -> tuple[Path, list[list[float]], bool]:
    """(the picture, the points it is cut along, is that its own thing and not a round print). Made once from the original and
    kept: the finder, the page's rough and the film all show this one file, so what a person saw is what the film has.
    A clip gives the picture it starts with: what scissors cut out must not walk out of its own outline. craft: its art style (studio.crafts)."""
    shape, folder = tuple(SETS[name]["cut"]), DATA / "thumbs" / "cutouts"
    folder.mkdir(parents=True, exist_ok=True)
    file, _ = cut(row, {"id": row["id"], "start": start, "sec": 0}, shape, crop, folder, still=True)
    got = scissors.of_file(folder / file)
    sure = bool(got and got[1] >= scissors.SURE)
    points = got[0] if got and sure else scissors.round_print()
    if craft not in crafts.CRAFTS:
        return folder / file, points, sure
    dest = (folder / file).with_suffix(f".{craft}{crafts.VERSION}.jpg")

    def write(part: Path) -> None:
        import cv2

        img, _ = crafts.make(cv2.imdecode(np.fromfile(str(folder / file), np.uint8), cv2.IMREAD_COLOR), points, craft)
        cv2.imencode(".jpg", img, [cv2.IMWRITE_JPEG_QUALITY, 93])[1].tofile(str(part))

    make_once(dest, write)
    return dest, crafts.edge(points, craft), sure


def props_of(script: dict, t: dict, pictures: list[dict], mixed: dict | None = None) -> dict:
    """What the film's drawing takes (TrickProps, src/trick/kit.tsx). pictures: {src, video} for each part, in order."""
    from studio.explainer_sound import lang_of

    words = lambda s: s and {k: v for k, v in (("ja", s.get("ja") or ""), ("note", s.get("note") or ""), ("from", s["from"]), ("sec", s["sec"])) if v != ""}
    parts = [{**words(p), "ja": p.get("ja") or "", **pic, **({"spot": p["spot"]} if p.get("spot") else {}), **({"last": True} if i == len(t["parts"]) - 1 and SETS[script["trick"]]["last"] else {})}
             for i, (p, pic) in enumerate(zip(t["parts"], pictures))]
    look = script.get("look")
    if look is None:
        look = random.Random(f"look:{script.get('slug')}").randrange(len(SETS[script["trick"]]["looks"]))
    return {"is": script["trick"], "look": look, "lang": lang_of(script), "way": script.get("way") or "in", "beat": t["beat"], "seconds": t["seconds"], "open": words(t["open"]), "close": words(t["close"]), "parts": parts, **({"mix": mixed} if mixed else {})}


def mix_of(script: dict) -> dict | None:
    """Its type and places (studio.mix): the ones kept on its project, or a draw for a film that is new."""
    from studio.projects import load

    slug = str(script.get("slug") or "")
    old = load(slug) if slug else None
    return mix.of(script, None, old if (old or {}).get("kind") == "explainer" else None)


def track_for(script: dict, slug: str, seconds: float) -> dict | None:
    """The film's music: the one it names, the one it had before, or a track at a tempo that suits its set. None: none fits."""
    from studio.sound import choose_music, draw_track, lead_in, library, track_bpm

    want = script.get("music", "auto")
    if want in ("off", None, False):
        return None
    if isinstance(want, dict):
        return choose_music({"slug": slug, "music": want}, seconds)
    lo, hi = SETS[script["trick"]]["tempo"]
    fit = [t for t in library() if t["kind"] == "music" and t.get("license") in ("CC0", "PDM") and t.get("duration", 0) >= seconds + 1 and lo <= (track_bpm(t.get("beats") or []) or 0) <= hi]
    lively = [t for t in fit if np.mean(t.get("energy") or [0]) >= 0.35] or fit
    if not lively:
        return None
    from studio.novelty import rendered_music

    before = rendered_music(slug) if want != "redraw" else None
    pick = next((t for t in lively if t["id"] == before), None) or draw_track({"slug": slug}, seconds, lively)
    return {**pick, "start": lead_in(pick), "volume": 1.0}


def stage(script: dict, slug: str, lib: dict | None = None) -> tuple[dict, dict]:
    """(props for Trick-9x16, what audio.json says): pictures cut, music chosen, sounds made on the parts' own moments."""
    import shutil

    from studio import explainer as ex
    from studio import explainer_sound
    from studio.sound import track_beats

    res = check(script, lib, others=[])
    if not res["ok"]:
        raise ValueError("the script does not pass its checks: " + "; ".join(res["errors"][:5]))
    lib = lib or ex.lib_rows(m["id"] for m in res["media"])
    folder, shelf = ex.PUBLIC / ex.shelf(slug), ex.shelf(slug)
    folder.mkdir(parents=True, exist_ok=True)
    want = script.get("music", "auto")
    track = None if want == "made" else track_for(script, slug, res["seconds"] + 4)
    begin = float(want.get("start") or 0) if isinstance(want, dict) else 0.0  # where the person wants the track to start
    t = timing(script, [b for b in track_beats(track["file"]) if b >= begin - 0.05] if track else [])
    if not track and want not in ("off", None, False):
        track = explainer_sound.music(slug, [{"kind": "part", "sec": p["sec"], "ja": p.get("ja") or ""} for p in t["parts"]], folder)
    mixed = mix_of(script)
    craft = (mixed or {}).get("craft", "paper")
    shape, pics = tuple(SETS[script["trick"]]["cut"]), []
    for m, p in zip(res["media"], t["parts"]):
        if SETS[script["trick"]].get("outline"):
            file, points, _ = cutout({**lib[m["id"]], "id": m["id"]}, float(m.get("start") or 0), p.get("crop"), script["trick"], craft)
            shutil.copy2(file, folder / file.name)
            pics.append({"src": f"explainer/{shelf}/{file.name}", "cut": points})
            continue
        name, moving = cut(lib[m["id"]], {**m, "sec": p["sec"]}, shape, p.get("crop"), folder)
        pics.append({"src": f"explainer/{shelf}/{name}", **({"video": True} if moving else {})})
    props, audio = props_of(script, t, pics, mixed), {}
    if track:
        ext = Path(track["file"]).suffix.lower()
        shutil.copy2(track["file"], folder / f"music{ext}")
        vol = want.get("volume") if isinstance(want, dict) else None
        props["music"] = {"src": f"explainer/{shelf}/music{ext}", "volume": float(vol if vol is not None else 0.62), "start": float(t["start"] if t["start"] is not None else track.get("start") or 0)}
        audio["music"] = track
    if script.get("effects") != "off":
        heard = cues(script["trick"], t, craft)
        track_of(heard, t["seconds"], folder / "effects.wav", seed=slug)
        props["effects"] = f"explainer/{shelf}/effects.wav"
        audio["sfx"] = [{"name": n} for n in dict.fromkeys(c["sound"] for c in heard)]
    return props, audio


def _box_ok(crop) -> bool:
    """Is this a piece of a picture, [x, y, size]? A script that is half written may say anything."""
    return isinstance(crop, list) and len(crop) == 3 and all(_num(x) and 0 <= x <= 1 for x in crop) and crop[2] >= 0.15


def stills(ids) -> dict[int, dict]:
    """{id: {file, w, h}}: a still of each library picture, with its real shape (a phone's clip is stored lying down)."""
    from PIL import Image

    from studio.db import connect

    ids, out, rows = sorted({i for i in ids if isinstance(i, int)}), {}, []
    if not ids:
        return out
    with connect() as con, contextlib.suppress(sqlite3.OperationalError):  # a new studio has looked at nothing yet: no such table
        rows = con.execute(f"SELECT asset_id, thumbs FROM library WHERE asset_id IN ({','.join('?' * len(ids))})", ids).fetchall()
    for r in rows:
        files = json.loads(r["thumbs"] or "[]")
        try:
            with Image.open(files[min(1, len(files) - 1)]) as im:
                out[int(r["asset_id"])] = {"file": files[min(1, len(files) - 1)], "w": im.width, "h": im.height}
        except (OSError, IndexError):
            continue
    return out


def rough(script: dict, pictures: dict[int, dict] | None = None, lib: dict[int, dict] | None = None) -> dict:
    """The props for the page's live rough: the film's own drawing with stills and without music. Each part says which piece
    of its still is seen (box: left, top, width, height as shares of it). A set that cuts things out gets the film's own cut-out,
    and whole says where in the still it comes from. A script that is half written still plays."""
    from studio.explainer import lib_rows, parse_lib

    if script.get("trick") not in SETS:
        raise ValueError(f"trick: one of {', '.join(SETS)}")
    scenes = [{**s, "sec": min(12.0, max(0.5, float(s["sec"]))) if _num(s.get("sec")) else 2.4, "ja": str(s.get("ja") or ""), "note": str(s.get("note") or "")}
              for s in (script.get("scenes") if isinstance(script.get("scenes"), list) else []) if isinstance(s, dict) and s.get("kind") in KINDS]
    if not any(s["kind"] == "part" for s in scenes):
        raise ValueError("scenes: at least one picture")
    t = timing({**script, "scenes": scenes}, [])
    asked = [parse_lib(p.get("src")) or {} for p in t["parts"]]
    refs = [a.get("id") for a in asked]
    have = stills(refs) if pictures is None else pictures
    outlined, mixed = bool(SETS[script["trick"]].get("outline")), mix_of(script)
    craft = (mixed or {}).get("craft", "paper")
    if outlined and lib is None:
        lib = lib_rows(i for i in refs if isinstance(i, int))

    def own(k: int):
        """The film's cut-out of part k; None when its original cannot be read just now (another drive, a clip that is gone)."""
        row, crop = (lib or {}).get(refs[k]), t["parts"][k].get("crop")
        try:
            return cutout({**row, "id": refs[k]}, float(asked[k].get("start") or 0), crop if _box_ok(crop) else None, script["trick"], craft) if row else None
        except (OSError, RuntimeError, ValueError, subprocess.SubprocessError):
            return None

    cuts = []
    if outlined:
        with ThreadPoolExecutor(4) as pool:
            cuts = list(pool.map(own, range(len(refs))))
    shape, pics = tuple(SETS[script["trick"]]["cut"]), []
    for k, (p, i) in enumerate(zip(t["parts"], refs)):
        s, crop = have.get(i), p.get("crop")
        if not s:
            pics.append({"src": ""})
            continue
        left, top, w, h = box_of(s["w"], s["h"], shape, crop if _box_ok(crop) else None)
        seen = {"src": s["file"], "box": [round(left / s["w"], 4), round(top / s["h"], 4), round(w / s["w"], 4), round(h / s["h"], 4)]}
        if outlined and (mine := cuts[k]):
            pics.append({"src": str(mine[0]), "cut": mine[1], "whole": seen})
        else:
            pics.append({**seen, **({"cut": scissors.shape_of(s["file"], (left, top, w, h))} if outlined else {})})
    return props_of(script, t, pics, mixed)


def view(lang: str = "en", turn: int = 0, only: str | None = None) -> dict:
    """What the page and an agent get: the ideas with their roughs, and every set there is."""
    got = ideas(lang=lang, turn=turn, only=only)
    have = stills(p["id"] for g in got for p in g["parts"])
    return {"ideas": [{**g, "rough": rough(g["script"], have)} for g in got], "turn": turn,
            "sets": {k: {x: v[x] for x in ("name", "what", "parts", "looks", "sec")} | {"ways": v.get("ways", []), "outline": bool(v.get("outline"))} for k, v in SETS.items()}}


# ---------- ideas ----------
def round_of(row: dict) -> list[float] | None:
    """[x, y, size] of a round thing that fills a good part of the picture, seen from nearly above; None when there is none."""
    import cv2

    thumb = next(iter(row.get("thumbs") or []), None)
    img = cv2.imdecode(np.fromfile(thumb, np.uint8), cv2.IMREAD_GRAYSCALE) if thumb and Path(thumb).is_file() else None
    if img is None:
        return None
    k = 360 / min(img.shape)
    img = cv2.GaussianBlur(cv2.resize(img, None, fx=k, fy=k, interpolation=cv2.INTER_AREA), (0, 0), 1.6)
    h, w = img.shape
    got = cv2.HoughCircles(img, cv2.HOUGH_GRADIENT, 1.4, 60, param1=110, param2=46, minRadius=int(min(h, w) * 0.2), maxRadius=int(min(h, w) * 0.5))
    if got is None:
        return None
    gx, gy = cv2.Sobel(img, cv2.CV_32F, 1, 0), cv2.Sobel(img, cv2.CV_32F, 0, 1)
    a, best = np.linspace(0, 2 * np.pi, 120, endpoint=False), None
    for x, y, r in got[0][:8]:
        if x - r < -0.04 * w or y - r < -0.04 * h or x + r > 1.04 * w or y + r > 1.04 * h:
            continue
        px, py = np.clip((x + r * np.cos(a)).astype(int), 0, w - 1), np.clip((y + r * np.sin(a)).astype(int), 0, h - 1)
        mag = np.hypot(gx[py, px], gy[py, px])
        along = np.abs(gx[py, px] * np.cos(a) + gy[py, px] * np.sin(a)) / (mag + 1e-3)
        score = float(((along > 0.8) & (mag > 40)).mean())  # how much of the rim is really a rim
        if score > 0.5 and (best is None or score > best[0]):
            best = (score, [round(float(x) / w, 3), round(float(y) / h, 3), round(float(2 * r / min(w, h)), 3)])
    return best[1] if best else None


DATED = re.compile(r"(20\d\d)[-_.]?([01]\d)[-_.]?([0-3]\d)")


def day_of(row: dict) -> str:
    """YYYY-MM-DD a picture was taken: its own record, else a date in its file name. "" when nothing says."""
    if row.get("captured"):
        return str(row["captured"])[:10]
    m = DATED.search(Path(str(row.get("path") or "")).name)
    try:
        return date(*map(int, m.groups())).isoformat() if m else ""
    except ValueError:
        return ""


SAME = 0.9  # two pictures this alike in every line are one photo saved twice


def _views(rows: list[tuple[dict, np.ndarray]]) -> list[list[tuple[dict, np.ndarray]]]:
    """Groups of pictures of the same view on different days, the largest first: alike in what they show and where it stands."""
    import cv2

    def lay(row):
        thumb = next(iter(row.get("thumbs") or []), None)
        img = cv2.imdecode(np.fromfile(thumb, np.uint8), cv2.IMREAD_GRAYSCALE) if thumb and Path(thumb).is_file() else None
        if img is None:
            return None
        g = cv2.GaussianBlur(cv2.resize(img, (54, 72 if img.shape[0] >= img.shape[1] else 40), interpolation=cv2.INTER_AREA).astype(np.float32), (0, 0), 1.2)
        g = np.hypot(cv2.Sobel(g, cv2.CV_32F, 1, 0), cv2.Sobel(g, cv2.CV_32F, 0, 1))
        return (g - g.mean()) / (g.std() + 1e-3)

    E, out, taken, plans = np.stack([e for _, e in rows]) if rows else np.zeros((0, 1)), [], set(), {}
    near = E @ E.T if len(rows) else E
    for i in np.argsort(-(near > 0.86).sum(1)) if len(rows) else []:
        if i in taken or not day_of(rows[i][0]):
            continue
        group, days = [i], {day_of(rows[i][0])}
        plan = plans.setdefault(i, lay(rows[i][0]))
        for j in np.argsort(-near[i]):
            day = day_of(rows[j][0])
            if j == i or j in taken or near[i, j] < 0.8 or day in days or not day:
                continue
            other = plans.setdefault(j, lay(rows[j][0]))
            if plan is None or other is None or plan.shape != other.shape or not 0.42 <= float((plan * other).mean()) < SAME:
                continue
            if any(float((plans[q] * other).mean()) >= SAME for q in group):
                continue  # one photo saved twice, with two dates: not another day
            group.append(j)
            days.add(day)
            if len(group) == 6:
                break
        if len(group) >= 3:
            taken.update(group)
            out.append([rows[j] for j in group])
    return sorted(out, key=len, reverse=True)


# From near to far, as the picture search reads it (through). One picture for each step.
ODD = "a close-up of one odd little thing: an insect, a mushroom, a toy, a strange sign, an old tool"
STEPS = ("an extreme close-up of a small thing, macro texture", "an object on a table or in a hand", "the inside of a room, a tent or a car",
         "a building, a tent or a car seen from outside", "a wide landscape with mountains", "an aerial view from a drone, seen from high above")


def _used_ids() -> Counter:
    """How many scripts show each library picture: the explainers' share, which the reels' own count does not have."""
    from studio import explainer as ex

    n: Counter = Counter()
    for f in ex.SCRIPTS.glob("*.json") if ex.SCRIPTS.exists() else []:
        try:
            n.update({int(i) for i in re.findall(r'"lib:(\d+)', f.read_text(encoding="utf-8"))})
        except OSError:
            continue
    return n


def _shelf() -> list[tuple[dict, np.ndarray]]:
    """The library's rows that may go out: the project's own place when it has one, never a vetoed one."""
    from studio import library
    from studio.brand import home_place

    home, used = home_place(), _used_ids()
    return [({**row, "usedIn": [*row["usedIn"], *["script"] * used[row["id"]]]}, emb) for row, emb in library._base_items() if home is None or str(row.get("place") or "").startswith("ranch")]


def cut_of(row: dict) -> float:
    """How well scissors get one thing out of this picture, 0 to 1. The small copy sorts most of them out; the film's own cut decides."""
    from studio.explainer import lib_rows

    thumbs = row.get("thumbs") or []
    file = thumbs[min(1, len(thumbs) - 1)] if thumbs else None
    try:
        from PIL import Image

        with Image.open(file) as im:
            size = im.size
    except (OSError, AttributeError, TypeError, ValueError):
        return 0.0
    got = scissors.of_file(file, box_of(*size, tuple(SETS["collage"]["cut"])))
    if not got or got[1] < scissors.SURE:
        return 0.0
    try:
        return got[1] if (mine := lib_rows([row["id"]]).get(row["id"])) and cutout({**mine, "id": row["id"]})[2] else 0.0
    except (OSError, RuntimeError, ValueError, subprocess.SubprocessError):
        return 0.0


THING = "a photo of one single thing close up: a dish of food, a tool, a toy, a bottle, an insect, a tent, a car"
VIEW = "a wide landscape, sky, mountains, a field, a forest, an empty road, an empty room"


def ideas(n: int = 6, lang: str = "en", turn: int = 0, *, only: str | None = None, rows=None, exposure=None, marks=round_of, cuts=cut_of, near=None, day: str | None = None) -> list[dict]:
    """Up to n films this library could carry now, one for each set that fits, the set seen least lately first:
    [{trick, why, parts: [{id, words}], script}]. turn: another number, other pictures. Nothing that fits: []."""
    from studio import explainer as ex

    if exposure is None:
        from studio import novelty

        led = novelty.ledger()
        exposure = led.exposure
    if rows is None:
        from studio.library import text_embedding

        rows, near = _shelf(), near or text_embedding
    today = date.fromisoformat(day) if day else date.today()
    season = SEASONS[today.month % 12 // 3]
    rng = random.Random(f"{today:%G-%V}:{turn}")
    good = [(r, e) for r, e in rows if not r.get("vetoed") and not r.get("faces") and (r.get("person") or 0) < ex.PERSON_MAX and (r.get("junk") or 0) < 0.5 and not r.get("is360")
            and len(r.get("usedIn") or []) < TIMES_SEEN and r.get("tod") != "night"]
    when = lambda r: r.get("season") or (d := day_of(r)) and SEASONS[int(d[5:7]) % 12 // 3]
    sure = [(r, e) for r, e in good if when(r) == season]
    now = sure if len(sure) >= 60 else [(r, e) for r, e in good if when(r) in (season, "", None)]
    worth = {r["id"]: float(r.get("aesthetic") or 4) - 1.2 * len(r.get("usedIn") or []) + rng.random() * (0.8 + turn) for r, _ in good}
    label = lambda r: ((r.get("tagsJa") if lang == "ja" else [str(x).replace("_", " ").replace("-", " ").capitalize() for x in r.get("tags") or []]) or ["?"])[0]
    named = lambda r: label(r) if label(r) != "?" else "これ" if lang == "ja" else "This"
    month = lambda r: (lambda d: "" if len(d) < 7 else f"{int(d[:4])}年{int(d[5:7])}月" if lang == "ja" else date(int(d[:4]), int(d[5:7]), 1).strftime("%B %Y"))(day_of(r))
    dayof = lambda r: (lambda d: "" if len(d) < 10 else f"{int(d[5:7])}月{int(d[8:10])}日" if lang == "ja" else f"{int(d[8:10])} {date.fromisoformat(d).strftime('%b')}")(day_of(r))

    def page(found):
        """Four of them: the turn's own four, or the ones after the last full page when there are no more."""
        at = 4 * turn if len(found) - 4 * turn >= 3 else 4 * (turn % max(1, len(found) // 4))
        return found[at:at + 4]

    def spread(pool, k, apart):
        return spread_by(sorted(pool, key=lambda x: -worth[x[0]["id"]]), k, apart)

    def spread_by(pool, k, apart):
        """The first k, each unlike the ones before it (their likeness stays under `apart`)."""
        out = []
        for r, e in pool:
            if all(float(e @ f) < apart for _, f in out):
                out.append((r, e))
                if len(out) == k:
                    break
        return out

    def capsule():
        """Four of a kind, then one that is nothing like them: the joke needs both."""
        by = defaultdict(list)
        for r, e in now:
            by[(r.get("tags") or ["?"])[0]].append((r, e))
        found = []
        for tag, pool in by.items():
            if tag == "?" or len(pool) < 3:
                continue
            E = np.stack([e for _, e in pool])
            near_by = E @ E.T
            seed = int(np.argmax((near_by > 0.78).sum(1) + 0.2 * np.array([worth[r["id"]] for r, _ in pool])))
            same = spread([pool[q] for q in np.argsort(-near_by[seed])[:14] if near_by[seed, q] > 0.72], 4, 0.965)
            if len(same) >= 3:
                found.append((len(same) + 0.02 * min(len(pool), 40), tag, same))
        if not found:
            return None
        found.sort(key=lambda x: (-x[0], x[1]))
        _, tag, same = found[turn % min(5, len(found))]
        mid = np.mean([e for _, e in same], axis=0)
        rest = [(r, e) for r, e in now if tag not in (r.get("tags") or [])]
        if not rest:
            return None
        rest.sort(key=lambda x: float(x[1] @ mid) * 6 - worth[x[0]["id"]])
        return [*same, spread_by(rest, turn + 1, 0.9)[-1]], {}

    def museum():
        """Odd small things. Without a picture search: the ones least like all the others."""
        if len(good) < 3:
            return None
        v = near(ODD) if near else None
        mid = np.mean([e for _, e in good], axis=0)
        mid = mid / (np.linalg.norm(mid) + 1e-6)
        odd = sorted((x for x in good if x[0]["kind"] == "photo" or not any(y[0]["kind"] == "photo" for y in good)), key=lambda x: float(x[1] @ mid) * 5 - 0.25 * worth[x[0]["id"]] - (40 * float(x[1] @ v) if v is not None else 0))
        out, tags = [], set()
        for r, e in odd[: max(8, len(odd) // 4)]:  # the turn's own page of them
            tag = (r.get("tags") or ["?"])[0]
            if (tag not in tags or v is not None) and all(float(e @ f) < (0.8 if v is not None else 0.9) for _, f in out):
                out.append((r, e))
                tags.add(tag)
            if len(out) == 4 * (turn + 1):
                break
        out = page(out)
        return (out, {"note": month}) if len(out) >= 3 else None

    def through():
        if near is None:
            return None
        out = []
        for q in STEPS:
            v = near(q)
            fits = sorted((x for x in now if x[0].get("orientation") != "landscape" and all(float(x[1] @ f) < 0.93 for _, f in out)), key=lambda x: -float(x[1] @ v) * 14 - 0.3 * worth[x[0]["id"]])
            if fits:
                out.append(spread_by(fits[:60], turn + 1, 0.93)[-1])
        return (out, {"way": "out"}) if len(out) >= 4 else None

    def board():
        groups = _views([x for x in good if x[0].get("orientation") != "landscape"])
        return (sorted(groups[turn % len(groups)], key=lambda x: day_of(x[0])), {"note": dayof}) if groups else None

    def record():
        if near is None:
            return None
        v, out = near("a round plate, pan or wheel seen from straight above"), []
        for r, e in sorted(good, key=lambda x: -float(x[1] @ v))[:90]:
            if (c := marks(r)) and all(float(e @ f) < 0.93 for _, f, _ in out):
                out.append((r, e, c))
            if len(out) == 4 * (turn + 1):
                break
        out = page(out)
        return ([(r, e) for r, e, _ in out], {"crop": {r["id"]: c for r, _, c in out}}) if len(out) >= 3 else None

    def collage():
        """Things, not views, that scissors can get out of their picture; photos first, a clip gives one frame. Without a picture search: whatever cuts well."""
        far = [near(THING) - near(VIEW)] if near else []
        out = []
        photos = [x for x in good if x[0]["kind"] == "photo"]
        first = sorted(photos if len(photos) >= 20 else good, key=lambda x: -(40 * float(x[1] @ far[0]) if far else 0) - 0.4 * worth[x[0]["id"]])[: 60 + 40 * turn]
        with ThreadPoolExecutor(4) as pool:  # OpenCV works outside Python's lock: four at a time
            for k in range(0, len(first), 8):
                for (r, e), how in zip(first[k:k + 8], pool.map(lambda x: cuts(x[0]), first[k:k + 8])):
                    if len(out) < 4 * (turn + 1) and how >= scissors.SURE + 0.05 and all(float(e @ f) < 0.86 for _, f in out):
                        out.append((r, e))
                if len(out) == 4 * (turn + 1):
                    break
        out = page(out)
        return (out, {}) if len(out) >= 3 else None

    made = []
    for name, find in (("collage", collage), ("capsule", capsule), ("museum", museum), ("through", through), ("board", board), ("record", record)):
        if only and name != only:
            continue
        got = find()
        if not got:
            continue
        picks, more = got
        spec, lg = SETS[name], "ja" if lang == "ja" else "en"
        scenes = [{"kind": "part", "sec": spec["sec"], "ja": named(r), "draft": True, "src": f"lib:{r['id']}", **({"note": x} if more.get("note") and (x := more["note"](r)) else {}),
                   **({"crop": more["crop"][r["id"]]} if more.get("crop") else {})} for r, _ in picks]
        if spec["opens"][lg]:
            scenes.insert(0, {"kind": "open", "sec": spec["open"], "ja": spec["opens"][lg]})
        if spec["closes"][lg]:
            scenes.append({"kind": "close", "sec": spec["close"], "ja": spec["closes"][lg]})
        title = " ".join(spec["opens"][lg].split("\n")) if lg == "en" else spec["opens"][lg].replace("\n", "")
        title = title or f"{spec['name'][lg]}: {named(picks[0][0])}"
        script = {"slug": f"{name}-{today:%m%d}-{turn}" if turn else f"{name}-{today:%m%d}", "title": title, "yt": title, "ig": title, "tags": [], "lang": lg, "trick": name, "look": rng.randrange(len(spec["looks"])),
                  **({"way": more["way"]} if more.get("way") else {}), "scenes": scenes, "ask": True}
        made.append({"trick": name, "seen": round(float(exposure("trick", name)), 2), "parts": [{"id": r["id"], "words": named(r), "kind": r.get("kind")} for r, _ in picks], "script": script})
    return sorted(made, key=lambda x: x["seen"])[:n]
