"""
FILE: py/studio/moments.py
PURPOSE: Moments: every video read once a second and split into the stretches that show one thing, so Make reels can
         find a view in the middle of a long clip, not only what its three thumbnails showed (7 Dec 2026).
OVERVIEW: build() samples each video at FPS (keyframes when the file has one at least every KEY_GAP s), embeds each
          frame with MODEL (Meta's PE-Core-B-16; the library's CLIP B/32 when it cannot load), and cuts the frames into
          moments where the picture moves away from the moment so far (SPLIT), each MIN_S to MAX_S long. One row per
          video in the table `moments`: the frame times, the frame embeddings (float16) and the moments.
          search(query) scores every moment of every indexed video against a text; fit_for() gives one video's
          per-second fit for studio.pick.best_window. Nothing changes where no video is indexed.
DEPENDENCIES: ffmpeg, numpy, torch + open_clip (as studio.library), studio.db
USAGE: python -m studio footage moments [--limit N] [--force]; POST /api/footage/moments; MCP index_moments
NOTES: Measured 7 Dec 2026 on the studio PC: the library described a 196 s drone flight from three frames (15, 50,
       85 %), so its forest, village and lake were one "aerial" clip, and reels used 10 % of the seconds of clips of
       60 s or more. CLIP B/32 19 ms, SigLIP 2 B/16 65 ms, PE-Core B/16 67 ms, MobileCLIP2-S2 94 ms a frame on that CPU
       (16 threads); a 137 s 4K drone file reads in 33 s, 16 s with -hwaccel auto.
"""
from __future__ import annotations

import json
import subprocess
import time
from functools import lru_cache
from pathlib import Path

import numpy as np

from studio.config import clip_weights, ffmpeg_bin, ffprobe_bin
from studio.media import only_footage
from studio.phrases import kept

MODEL = ("PE-Core-B-16", "meta")               # Meta Perception Encoder (arXiv 2504.13181): a far closer text-picture
# match than the 2021 CLIP; open_clip's own tokenizer (SigLIP 2 needs the transformers package for its text side)
FALLBACK = ("ViT-B-32-quickgelu", "openai")    # the library's own model: offline, or the download failed
FPS = 1.0          # frames a second read from each video
KEY_GAP = 1.5      # a file with a keyframe at least this often is read by its keyframes (fast: no full decode)
MIN_S = 1.5        # the shortest moment (a reel's shortest shot is 1 s; 1.5 s holds a shot and its handles)
MAX_S = 8.0        # a long even stretch (a slow drone pass) is cut into pieces of at most this
SPLIT = 0.10       # a frame this far (1 - cosine) from the moment's mean so far starts a new moment
SIDE = 224         # frames are read at this height (the models take 224 or 256)
BATCH = 32
TOP = 4            # moments of a video search() returns, best first


def _migrate(con) -> None:
    con.execute(
        """CREATE TABLE IF NOT EXISTS moments (
             asset_id INTEGER PRIMARY KEY, path TEXT, mtime REAL, model TEXT, times BLOB, embs BLOB, segs TEXT, built_at TEXT)"""
    )


# --- model -------------------------------------------------------------------------------------------------------------

_LOADED: dict = {}


def _load(want: tuple[str, str] | None = None):
    """(model, preprocess, tokenizer, name): MODEL, else FALLBACK; loaded once per process."""
    import open_clip
    import torch

    for arch, weights in ([want] if want else [MODEL, FALLBACK]):
        name = f"{arch}/{weights}"
        if name in _LOADED:
            return _LOADED[name]
        try:
            model, _, pre = open_clip.create_model_and_transforms(arch, pretrained=clip_weights() if weights == "openai" else weights)
            model.eval()
            torch.set_grad_enabled(False)
            _LOADED[name] = (model, pre, open_clip.get_tokenizer(arch), name)
            return _LOADED[name]
        except Exception as e:  # noqa: BLE001 - offline or no weights: the next model
            print(f"moments: {name} did not load ({str(e)[:120]})", flush=True)
    raise RuntimeError("no picture model could be loaded for the moment index")


def _model_named(name: str):
    arch, weights = name.split("/", 1)
    return _load((arch, weights))


@lru_cache(maxsize=256)
def _text(name: str, query: str) -> np.ndarray:
    def make() -> np.ndarray:
        import torch

        model, _, tok, _ = _model_named(name)
        with torch.no_grad():
            v = model.encode_text(tok([query])).float().numpy()[0]
        return v / (np.linalg.norm(v) + 1e-9)

    return kept(name, query, make)


# --- reading a video -----------------------------------------------------------------------------------------------------

def _keyframe_gap(src: Path) -> float:
    """The median gap between keyframes over the first 20 s (a drone file: 1 s; some cameras: 4 s or more)."""
    out = subprocess.run(
        [str(ffprobe_bin()), "-v", "error", *only_footage(src), "-skip_frame", "nokey", "-select_streams", "v:0", "-read_intervals", "%+20",
         "-show_entries", "frame=pts_time", "-of", "csv=p=0", str(src)],
        capture_output=True, text=True, timeout=120,
    ).stdout.split()
    ts = sorted(float(x) for x in out if x.replace(".", "", 1).isdigit())
    gaps = [b - a for a, b in zip(ts, ts[1:]) if b > a]
    return float(np.median(gaps)) if gaps else 99.0


def shown_size(src: Path) -> tuple[int, int] | None:
    """The picture's width and height as played: a phone stores a portrait video as landscape with a rotation of 90 or
    -90, and ffmpeg turns it upright on decode. (7 Dec 2026: the stored size cut every frame of such a video wrong and
    read a third of it.)"""
    import json as _json

    out = subprocess.run([str(ffprobe_bin()), "-v", "error", *only_footage(src), "-select_streams", "v:0", "-show_entries",
                          "stream=width,height:stream_side_data=rotation:stream_tags=rotate", "-of", "json", str(src)],
                         capture_output=True, text=True, timeout=60).stdout
    try:
        st = _json.loads(out)["streams"][0]
        w, h = int(st["width"]), int(st["height"])
    except (ValueError, KeyError, IndexError, TypeError):
        return None
    rot = 0.0
    for sd in st.get("side_data_list") or []:
        if "rotation" in sd:
            rot = float(sd["rotation"])
    if not rot and (st.get("tags") or {}).get("rotate"):
        rot = float(st["tags"]["rotate"])
    return (h, w) if round(abs(rot)) % 180 == 90 else (w, h)


def sample(src: Path, duration: float) -> tuple[np.ndarray, list[float]]:
    """RGB frames (n, SIDE, w, 3) once every 1/FPS s and their times."""
    keys = _keyframe_gap(src) <= KEY_GAP
    pre = ["-skip_frame", "nokey"] if keys else []
    vf = f"fps={FPS},scale=-2:{SIDE}"
    size = shown_size(src)
    if size is None:
        return np.zeros((0, SIDE, SIDE, 3), np.uint8), []
    w0, h0 = size
    w = int(round(w0 * SIDE / h0 / 2)) * 2
    n = 0
    # The GPU decodes when it can: half the time on 4K. Where it cannot even start (8 Dec 2026: "Failed to create
    # Direct3D device", then ffmpeg crashed), the video read as empty: the processor reads it instead.
    for gpu in (["-hwaccel", "auto"], []):
        proc = subprocess.run([str(ffmpeg_bin()), "-v", "error", *gpu, *pre, *only_footage(src), "-i", str(src), "-vf", vf, "-an", "-f", "rawvideo",
                               "-pix_fmt", "rgb24", "-"], capture_output=True, timeout=1800)
        n = len(proc.stdout) // (w * SIDE * 3)
        if n and proc.returncode == 0:
            break
    if n == 0:
        return np.zeros((0, SIDE, w, 3), np.uint8), []
    frames = np.frombuffer(proc.stdout[: n * w * SIDE * 3], np.uint8).reshape(n, SIDE, w, 3)
    times = [min(k / FPS, max(0.0, duration - 0.05)) for k in range(n)]
    return frames, times


def embed(frames: np.ndarray, name: str | None = None) -> tuple[np.ndarray, str]:
    """Unit picture embeddings (n, d) of RGB frames, and the model's name."""
    import torch
    from PIL import Image

    model, pre, _, used = _model_named(name) if name else _load()
    out = []
    for i in range(0, len(frames), BATCH):
        x = torch.stack([pre(Image.fromarray(f)) for f in frames[i:i + BATCH]])
        with torch.no_grad():
            v = model.encode_image(x).float().numpy()
        out.append(v / (np.linalg.norm(v, axis=1, keepdims=True) + 1e-9))
    return (np.concatenate(out) if out else np.zeros((0, 1), np.float32)), used


def motion_of(frames: np.ndarray) -> np.ndarray:
    """How much the picture changes from each frame to the next (0 for the first), on small grey frames."""
    if len(frames) == 0:
        return np.zeros(0, np.float32)
    grey = frames[:, ::4, ::4].mean(axis=3)
    m = np.zeros(len(frames), np.float32)
    m[1:] = np.abs(np.diff(grey, axis=0)).mean(axis=(1, 2))
    return m


def segment(embs: np.ndarray, times: list[float], duration: float, split: float = SPLIT,
            min_s: float = MIN_S, max_s: float = MAX_S) -> list[tuple[float, float]]:
    """Moments [(start, end)] over the whole video: a new one starts where a frame is `split` away (1 - cosine) from
    the moment's mean so far and the moment is at least min_s long, or where it reached max_s. A last piece shorter
    than min_s joins the one before."""
    if len(times) == 0:
        return []
    bounds = [0]
    mean = embs[0].copy()
    count = 1
    for k in range(1, len(times)):
        length = times[k] - times[bounds[-1]]
        unit = mean / (np.linalg.norm(mean) + 1e-9)
        if (length >= min_s and 1.0 - float(unit @ embs[k]) > split) or length >= max_s:
            bounds.append(k)
            mean, count = embs[k].copy(), 1
        else:
            mean, count = mean + embs[k], count + 1
    # the end is the video's end, or a second past the last frame read when the read stopped short
    edges = [times[b] for b in bounds] + [min(duration, times[-1] + 1.0 / FPS) if duration - times[-1] > 3.0 / FPS else duration]
    segs = [(round(a, 2), round(b, 2)) for a, b in zip(edges, edges[1:]) if b > a]
    if len(segs) > 1 and segs[-1][1] - segs[-1][0] < min_s:
        segs[-2:] = [(segs[-2][0], segs[-1][1])]
    return segs


# --- the index -----------------------------------------------------------------------------------------------------------

def _videos(con) -> list[dict]:
    """Every tagged video, the ones Make reels can use first (filmed at the home place, no faces), longest first:
    a long clip gains the most from being read into moments."""
    rows = [dict(r) for r in con.execute(
        "SELECT a.id, a.path, a.duration, a.near_ranch, l.faces FROM assets a JOIN library l ON l.asset_id = a.id "
        "WHERE a.kind = 'video' AND l.emb IS NOT NULL AND a.duration > 0")]
    return sorted(rows, key=lambda r: (r.get("near_ranch") != 1, bool(r.get("faces") and r["faces"] not in ("0", 0, "[]")), -float(r["duration"] or 0)))


AHEAD = 3  # videos decoded ahead while one is embedded (decoding 4K is the slow part)


def build(limit: int | None = None, force: bool = False, paths: list[str] | None = None) -> dict:
    """Index the videos not indexed yet (or changed since, or read with another model; force: all). Prints PROGRESS
    lines for the studio's job view. Returns {"indexed", "skipped", "failed", "moments", "model", "seconds"}."""
    from studio.db import connect

    t0 = time.time()
    with connect() as con:
        _migrate(con)
        have = {r[0]: (r[1], r[2]) for r in con.execute("SELECT asset_id, mtime, model FROM moments")}
        todo = []
        for v in _videos(con):
            p = Path(v["path"])
            if paths and str(p) not in paths:
                continue
            try:
                mt = p.stat().st_mtime
            except OSError:
                continue
            old = have.get(v["id"])
            if force or not old or abs((old[0] or 0) - mt) > 1 or (old[1] or "") != _model_name_wanted():
                todo.append((v, mt))
    if limit:
        todo = todo[:limit]
    done = failed = n_moments = 0
    used = None
    from concurrent.futures import ThreadPoolExecutor

    def read(item):
        try:
            return sample(Path(item[0]["path"]), float(item[0]["duration"]))
        except Exception as e:  # noqa: BLE001
            return e

    pool = ThreadPoolExecutor(max_workers=AHEAD)
    ahead = {k: pool.submit(read, todo[k]) for k in range(min(AHEAD, len(todo)))}
    for k, (v, mt) in enumerate(todo):
        src = Path(v["path"])
        print(f"PROGRESS {k + 1}/{len(todo)} reading moments of {src.name}", flush=True)
        got = ahead.pop(k).result()
        if k + AHEAD < len(todo):
            ahead[k + AHEAD] = pool.submit(read, todo[k + AHEAD])
        try:
            if isinstance(got, Exception):
                raise got
            frames, times = got
            if len(times) < 2:
                failed += 1
                continue
            embs, used = embed(frames)
            segs = segment(embs, times, float(v["duration"]))
            mot = motion_of(frames)
            rows = [[a, b, round(float(mot[[i for i, t in enumerate(times) if a <= t < b] or [0]].mean()), 2)] for a, b in segs]
            with connect() as con:
                con.execute("INSERT OR REPLACE INTO moments VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
                            (v["id"], str(src), mt, used, np.asarray(times, np.float32).tobytes(),
                             embs.astype(np.float16).tobytes(), json.dumps(rows), time.strftime("%Y-%m-%dT%H:%M:%S")))
            done += 1
            n_moments += len(segs)
        except Exception as e:  # noqa: BLE001 - one unreadable file never stops the index
            print(f"moments: {src.name}: {str(e)[:160]}", flush=True)
            failed += 1
    pool.shutdown(wait=False, cancel_futures=True)
    _cache.clear()
    return {"indexed": done, "skipped": 0 if force else None, "failed": failed, "moments": n_moments, "model": used or _model_name_wanted(),
            "seconds": round(time.time() - t0, 1)}


def _model_name_wanted() -> str:
    return f"{MODEL[0]}/{MODEL[1]}"


def status() -> dict:
    """{"videos": catalogued videos, "indexed": videos with moments, "moments": how many, "model": the model}."""
    from studio.db import connect

    try:
        with connect() as con:
            _migrate(con)
            rows = con.execute("SELECT segs, model FROM moments").fetchall()
            try:
                videos = len(_videos(con))
            except Exception:  # noqa: BLE001 - no footage tagged yet (no library table)
                videos = 0
    except Exception:  # noqa: BLE001
        return {"videos": 0, "indexed": 0, "moments": 0, "model": None}
    models = sorted({r[1] for r in rows if r[1]})
    return {"videos": videos, "indexed": len(rows), "moments": sum(len(json.loads(r[0] or "[]")) for r in rows),
            "model": models[0] if len(models) == 1 else (models or [None])[0]}


_cache: dict = {}


def _index() -> dict | None:
    """Every indexed video's frames in one matrix, read once until the table changes: {"model", "embs", "times",
    "owner" (asset id per frame), "rows" {asset_id: (first, last, segs)}}; None when nothing is indexed."""
    from studio.db import connect

    if _cache.get("index") and time.monotonic() - _cache.get("asked", 0.0) < 2.0:
        return _cache["index"]  # one footage check asks 44 times in a row
    try:
        with connect() as con:
            _migrate(con)
            stamp = tuple(con.execute("SELECT COUNT(*), MAX(built_at) FROM moments").fetchone())
            if stamp[0] == 0:
                return None
            if _cache.get("stamp") == stamp:
                _cache["asked"] = time.monotonic()
                return _cache["index"]
            rows = con.execute("SELECT asset_id, model, times, embs, segs FROM moments").fetchall()
    except Exception:  # noqa: BLE001
        return None
    by_model: dict[str, list] = {}
    for r in rows:
        by_model.setdefault(r[1], []).append(r)
    model, rows = max(by_model.items(), key=lambda kv: len(kv[1]))  # one model's vectors only: never mixed
    embs, times, owner, meta, at = [], [], [], {}, 0
    for aid, _, tb, eb, sj in rows:
        t = np.frombuffer(tb, np.float32)
        e = np.frombuffer(eb, np.float16).reshape(len(t), -1).astype(np.float32)
        embs.append(e)
        times.append(t)
        owner.append(np.full(len(t), aid))
        meta[aid] = (at, at + len(t), [tuple(s) for s in json.loads(sj or "[]")])
        at += len(t)
    index = {"model": model, "embs": np.concatenate(embs), "times": np.concatenate(times), "owner": np.concatenate(owner), "rows": meta}
    index["segs"] = _spans(index["times"], meta)
    _cache.update(stamp=stamp, index=index, asked=time.monotonic())
    return index


def _spans(times: np.ndarray, rows: dict) -> dict:
    """Every stretch of every video as columns, for search(): owner, start, end, motion, and lo/hi, its frames in the
    matrix (a video's times rise, so a stretch is one run of them). Stretches without a frame are left out."""
    out = []
    for aid, (a, b, segs) in rows.items():
        if not segs:
            continue
        s = np.array([(x[0], x[1], x[2] if len(x) > 2 else 0.0) for x in segs], dtype=np.float64)
        lo, hi = (np.searchsorted(times[a:b].astype(np.float64), s[:, k], side="left") + a for k in (0, 1))
        keep = hi > lo
        out.append((np.full(int(keep.sum()), aid), s[keep], lo[keep], hi[keep]))
    if not out:
        return {"owner": np.zeros(0, np.int64), "seg": np.zeros((0, 3)), "lo": np.zeros(0, np.int64), "hi": np.zeros(0, np.int64)}
    return {k: np.concatenate([o[n] for o in out]) for n, k in enumerate(("owner", "seg", "lo", "hi"))}


def search(query: str) -> dict:
    """{asset_id: [{"start", "end", "sim", "motion"}, ... TOP best]} for a text, and "_stats": (mean, std) of every
    moment's similarity (the scale studio.library compares with its own match). {} when nothing is indexed."""
    idx = _index()
    if not idx or not query.strip():
        return {}
    q = _text(idx["model"], query)
    # All stretches at once (25 Dec 2026): one by one, the footage check's 44 searches were 5 s in which no page got an answer.
    seg = idx["segs"]
    run = np.concatenate([[0.0], np.cumsum(idx["embs"] @ q, dtype=np.float64)])
    every = (run[seg["hi"]] - run[seg["lo"]]) / (seg["hi"] - seg["lo"])
    sim = np.round(every, 4)
    out: dict = {aid: [] for aid in idx["rows"]}
    for n in np.argsort(-sim, kind="stable").tolist():
        best = out[int(seg["owner"][n])]
        if len(best) < TOP:
            start, end, motion = seg["seg"][n].tolist()
            best.append({"start": start, "end": end, "sim": float(sim[n]), "motion": motion})
    if every.size:
        out["_stats"] = (float(every.mean()), float(every.std() + 1e-6))
    return out


def fit_for(asset_id: int, query: str) -> tuple[list[float], list[float]] | None:
    """One video's per-second fit to a text, (times, sims), for studio.pick.best_window, on CLIP B/32's spread (the
    scale FIT_SLACK was tuned on): its sims are z-scored over the video and scaled by FIT_SPREAD. None when the video is
    not indexed."""
    idx = _index()
    if not idx or asset_id not in idx["rows"] or not query.strip():
        return None
    a, b, _ = idx["rows"][asset_id]
    s = idx["embs"][a:b] @ _text(idx["model"], query)
    z = (s - s.mean()) / (s.std() + 1e-6)
    return [float(t) for t in idx["times"][a:b]], [float(FIT_BASE + FIT_SPREAD * v) for v in z]


FIT_BASE, FIT_SPREAD = 0.25, 0.015   # a CLIP B/32 clip's frame sims sit near 0.25 and vary by ~0.015 within one clip


def asset_id_of(path: str) -> int | None:
    idx = _index()
    if not idx:
        return None
    from studio.db import connect

    try:
        with connect() as con:
            r = con.execute("SELECT asset_id FROM moments WHERE path = ?", (str(path),)).fetchone()
        return int(r[0]) if r else None
    except Exception:  # noqa: BLE001
        return None
