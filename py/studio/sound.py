"""
FILE: py/studio/sound.py
PURPOSE: Music and sound effects for the reels, free and licence-clean, mixed locally.
OVERVIEW: - fetch(): CC0 / public-domain music and effects from the Openverse API
            (Freesound, Wikimedia Commons, Jamendo), each saved with a JSON sidecar
            that records title, creator, licence and the landing page.
          - synth(): whoosh, riser and soft hit made here with ffmpeg, so no third
            party holds any right in them.
          - choose_music() / sfx_plan(): which bed and which hits a reel gets.
          - mix(): rendered picture + clip sound + music (auto-ducked under the clip
            sound) + effects, then one loudness pass. The picture is copied, not re-encoded.
DEPENDENCIES: ffmpeg (studio build), urllib (Openverse, no key), studio.config
USAGE: python -m studio audio --synth ; python -m studio audio --fetch music "calm piano"
       reels.build() calls mix(); reels.remix(slug) re-runs only the audio.
NOTES: Openverse anonymous limits: 20 requests/min, 200/day, 20 results per page
       (checked 2026-11-07). Only cc0 and pdm are fetched: no credit is owed and no
       NC term applies. Credits are still written beside every delivery.
       Sound design follows the research: few whooshes, starting ~0.25 s before the
       cut; music well under the clip sound; final loudness from shared/spec.json.
"""
from __future__ import annotations

import hashlib
import json
import math
import ssl
import subprocess
import threading
import time
import urllib.parse
import urllib.request
from pathlib import Path

from studio.config import DATA, SPEC, STUDIO_NAME, ffmpeg_bin, ffprobe_bin
from studio.remotion import _has_audio

LIB = DATA / "audio"
OPENVERSE = "https://api.openverse.org/v1/audio/"
UA = "lazycow-studio/1.0 (local reel tool; https://github.com/kensaurus/lazycow-studio)"
LICENSES = "cc0,pdm"
AUDIO_EXT = {".mp3", ".ogg", ".wav", ".flac", ".m4a", ".oga"}

# Theme / house reel -> the search words its music is fetched and chosen with.
MOOD = {
    "office": "calm piano",
    "winter": "calm piano",
    "carstay": "acoustic guitar",
    "field": "acoustic guitar",
    "fire": "warm acoustic",
    "autumn": "ambient cinematic",
    "view": "ambient cinematic",
    # The genre themes of 29 Nov 2026 (docs/research/2026-11-29-reel-genres-and-variety.md §4a), on the moods already
    # fetched: a new search word is fetched first (python -m studio audio --fetch music "<query>").
    "report": "calm piano",
    "myth": "acoustic guitar",
    "packing": "warm acoustic",
    "route": "ambient cinematic",
    "quiz": "acoustic guitar",
}
SEED_QUERIES = {"music": sorted(set(MOOD.values())), "sfx": ["whoosh", "wind"]}
# Field recordings and noise that a word search for "music" still returns.
NOT_MUSIC = ("city", "street", "traffic", "crowd", "bar ", "voice", "speech", "talk", "vocal", "noise", "thriller",
             "horror", "metal", "scream", "siren", "rain", "pickup", "plugging", "single note", "chord ", "sample pack",
             "battle", "war ", "epic", "trailer", "dubstep", "glitch")


def _sidecar(path: Path) -> Path:
    return path.with_suffix(path.suffix + ".json")


def _duration(path: Path) -> float:
    out = subprocess.run(
        [str(ffprobe_bin()), "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", str(path)],
        capture_output=True, text=True, encoding="utf-8", errors="replace", timeout=60,
    ).stdout.strip()
    try:
        return round(float(out), 2)
    except ValueError:
        return 0.0


def _tls() -> ssl.SSLContext:
    """Verified TLS. This PC's default store holds an expired chain for cdn.freesound.org; certifi's is current."""
    try:
        import certifi

        return ssl.create_default_context(cafile=certifi.where())
    except ImportError:
        return ssl.create_default_context()


def _open(url: str, accept: str = "*/*", timeout: int = 60):
    req = urllib.request.Request(url, headers={"User-Agent": UA, "Accept": accept})
    return urllib.request.urlopen(req, timeout=timeout, context=_tls())


def _get(url: str) -> dict:
    with _open(url, "application/json", 30) as resp:
        return json.loads(resp.read().decode("utf-8"))


_taken: set[Path] = set()  # files a download already has in hand: two searches at once may find the same track
_take = threading.Lock()


def seed_music(each: int = 4, say=print) -> int:
    """The first free music: `each` tracks for every mood, the moods side by side. One after another took over five minutes
    of a new user's install (22 Dec 2026): the hosts are slow, the PC is not. The searches start 3.5 s apart (Openverse
    allows 20 a minute without a key). Returns how many arrived; a mood that fails leaves the others alone."""
    from concurrent.futures import ThreadPoolExecutor

    moods = SEED_QUERIES["music"]

    def one(at: int) -> int:
        time.sleep(3.5 * at)
        try:
            got = len(fetch("music", moods[at], n=each))
        except (OSError, ValueError) as e:
            say(f"    {moods[at]}: could not be fetched ({e})")
            return 0
        say(f"    {moods[at]}: {got} track{'' if got == 1 else 's'}")
        return got

    with ThreadPoolExecutor(max_workers=max(1, len(moods))) as pool:
        return sum(pool.map(one, range(len(moods))))


def fetch(kind: str, query: str, n: int = 6) -> list[dict]:
    """Download up to n new CC0 / public-domain tracks for one query. kind: music | sfx."""
    if kind not in ("music", "sfx"):
        raise ValueError(kind)
    folder = LIB / kind
    folder.mkdir(parents=True, exist_ok=True)
    # Freesound results carry no category, so `category=music` drops them all; search words instead.
    params = {
        "q": (f"{query} music" if kind == "music" else query)[:200],
        "license": LICENSES,
        "page_size": 20,
        "filter_dead": "true",
    }
    data = _get(OPENVERSE + "?" + urllib.parse.urlencode(params))
    got = []
    for r in data.get("results", []):
        if len(got) >= n:
            break
        dur = (r.get("duration") or 0) / 1000
        if kind == "music" and not 25 <= dur <= 360:
            continue
        if kind == "sfx" and not 0.2 <= dur <= 6:
            continue
        words = f"{r.get('title', '')} {' '.join(t.get('name', '') for t in r.get('tags') or [])}".lower()
        if kind == "music" and any(w in words for w in NOT_MUSIC):
            continue
        if (r.get("license") or "").lower() not in ("cc0", "pdm"):
            continue
        ext = "." + (r.get("filetype") or Path(urllib.parse.urlparse(r["url"]).path).suffix.lstrip(".") or "mp3").lower()
        if ext not in AUDIO_EXT:
            ext = ".mp3"
        dest = folder / f"ov_{r['id']}{ext}"
        with _take:
            if dest.exists() or dest in _taken:
                continue
            _taken.add(dest)
        try:
            with _open(r["url"]) as resp:
                blob = resp.read()
            if len(blob) < 2000:
                continue
            part = dest.with_name(dest.name + ".part")  # a fetch that is stopped never leaves half a track under its real name
            part.write_bytes(blob)
            part.replace(dest)
            real = _duration(dest)
            if real <= 0:
                dest.unlink()
                continue
        except OSError:
            continue
        finally:
            with _take:
                _taken.discard(dest)  # a track that failed may be tried again; one that arrived is on the disk
        meta = {
            "kind": kind,
            "title": r.get("title") or dest.stem,
            "creator": r.get("creator") or "unknown",
            "license": (r.get("license") or "").upper(),
            "licenseUrl": r.get("license_url"),
            "landing": r.get("foreign_landing_url"),
            "source": r.get("source") or r.get("provider"),
            "attribution": r.get("attribution"),
            "duration": real,
            "query": query,
            "fetched": time.strftime("%Y-%m-%d"),
            "via": "Openverse API",
        }
        _sidecar(dest).write_text(json.dumps(meta, ensure_ascii=False, indent=2), encoding="utf-8")
        got.append({"file": str(dest), **meta})
    return got


SYNTH = {
    # name: (filter graph producing [a], seconds)
    "whoosh_1": ("anoisesrc=d=0.7:c=pink:a=0.7,highpass=f=250,lowpass=f=3800,afade=t=in:d=0.42:curve=qsin,afade=t=out:st=0.42:d=0.28:curve=exp", 0.7),
    "whoosh_2": ("anoisesrc=d=0.6:c=pink:a=0.7,highpass=f=400,lowpass=f=6000,afade=t=in:d=0.36:curve=qsin,afade=t=out:st=0.36:d=0.24:curve=exp", 0.6),
    "whoosh_3": ("anoisesrc=d=0.8:c=brown:a=0.9,highpass=f=150,lowpass=f=2600,afade=t=in:d=0.5:curve=qsin,afade=t=out:st=0.5:d=0.3:curve=exp", 0.8),
    "riser": ("anoisesrc=d=1.2:c=white:a=0.25,highpass=f=900,afade=t=in:d=1.15:curve=exp[n];"
              "aevalsrc='0.25*sin(2*PI*(180*t+260*t*t))':d=1.2:s=48000,afade=t=in:d=1.15:curve=exp[s];"
              "[n][s]amix=inputs=2:normalize=0", 1.2),
    "hit": ("aevalsrc='0.8*sin(2*PI*55*t)*exp(-4.5*t)+0.25*sin(2*PI*110*t)*exp(-7*t)':d=1.6:s=48000,lowpass=f=900", 1.6),
    # Small sounds of the long video's layers (studio.devices.ticks): a shutter-like tick on a snapshot, a paper slap
    # as a print lands, a short swish as a split screen or an inset slides in.
    "tick": ("anoisesrc=d=0.12:c=white:a=0.9,highpass=f=1800,lowpass=f=9000,afade=t=out:st=0.006:d=0.1:curve=exp[n];"
             "aevalsrc='0.35*sin(2*PI*2400*t)*exp(-90*t)':d=0.12:s=48000[s];[n][s]amix=inputs=2:normalize=0", 0.12),
    "paper": ("anoisesrc=d=0.22:c=pink:a=0.8,bandpass=f=1400:width_type=q:w=0.8,afade=t=in:d=0.01,afade=t=out:st=0.03:d=0.19:curve=exp", 0.22),
    "swish": ("anoisesrc=d=0.4:c=pink:a=0.6,highpass=f=700,lowpass=f=7000,afade=t=in:d=0.22:curve=qsin,afade=t=out:st=0.22:d=0.18:curve=exp", 0.4),
}


def synth() -> list[str]:
    """Make the house effects. Made here from noise and sine waves: no third-party rights."""
    folder = LIB / "sfx"
    folder.mkdir(parents=True, exist_ok=True)
    made = []
    for name, (graph, sec) in SYNTH.items():
        dest = folder / f"synth_{name}.wav"
        if not dest.exists():
            subprocess.run(
                [str(ffmpeg_bin()), "-y", "-filter_complex", f"{graph},aformat=sample_rates=48000:channel_layouts=stereo[a]",
                 "-map", "[a]", "-t", f"{sec}", str(dest)],
                check=True, capture_output=True, timeout=60,
            )
            meta = {"kind": "sfx", "title": name.replace("_", " "), "creator": f"{STUDIO_NAME} (synthesised)", "license": "OWN",
                    "licenseUrl": None, "landing": None, "source": "ffmpeg lavfi", "duration": sec, "query": name, "via": "made locally"}
            _sidecar(dest).write_text(json.dumps(meta, ensure_ascii=False, indent=2), encoding="utf-8")
        made.append(str(dest))
    return made


def library() -> list[dict]:
    """Every music and effect file with its licence record, music first."""
    out = []
    for kind in ("music", "sfx"):
        for path in sorted((LIB / kind).glob("*")) if (LIB / kind).exists() else []:
            if path.suffix.lower() not in AUDIO_EXT:
                continue
            side = _sidecar(path)
            meta = json.loads(side.read_text(encoding="utf-8")) if side.exists() else {"title": path.stem, "license": "UNKNOWN"}
            out.append({"id": path.name, "file": str(path), "kind": kind, **meta})
    return out


def lead_in(track: dict) -> float:
    """Seconds of near-silence at the top of a track (cached in its sidecar). The hook starts on sound."""
    if "lead" in track:
        return float(track["lead"])
    proc = subprocess.run(
        [str(ffmpeg_bin()), "-hide_banner", "-t", "15", "-i", track["file"], "-af", "silencedetect=n=-40dB:d=0.2", "-f", "null", "-"],
        capture_output=True, text=True, encoding="utf-8", errors="replace", timeout=120,
    )
    lead = 0.0
    lines = proc.stderr.splitlines()
    starts = [ln for ln in lines if "silence_start: 0" in ln or "silence_start: -0" in ln]
    if starts:
        ends = [ln for ln in lines if "silence_end:" in ln]
        if ends:
            lead = round(float(ends[0].split("silence_end:")[1].split("|")[0]), 2)
    side = _sidecar(Path(track["file"]))
    if side.exists():
        meta = json.loads(side.read_text(encoding="utf-8"))
        meta["lead"] = lead
        side.write_text(json.dumps(meta, ensure_ascii=False, indent=2), encoding="utf-8")
    return lead


def _mood_of(reel: dict) -> str:
    slug = reel["slug"]
    key = reel.get("theme") or slug.split("-")[0]
    return MOOD.get(key, "ambient cinematic")


def track_beats(path: str) -> list[float]:
    """Beat times in seconds, cached in the licence sidecar. Empty when the track has no pulse."""
    side = _sidecar(Path(path))
    if side.exists():
        meta = json.loads(side.read_text(encoding="utf-8"))
        if "beats" in meta:
            return [float(b) for b in meta["beats"]]
    else:
        meta = {}
    try:
        import librosa

        samples, rate = librosa.load(path, sr=22050, mono=True)
        _, frames = librosa.beat.beat_track(y=samples, sr=rate)
        times = [round(float(t), 3) for t in librosa.frames_to_time(frames, sr=rate)[:80]]
    except Exception:
        times = []
    if side.exists() or meta:
        meta["beats"] = times
        side.write_text(json.dumps(meta, ensure_ascii=False, indent=2), encoding="utf-8")
    return times


ONSETS_FOR = 75  # seconds of a track read for its onsets: longer than any reel plays


def track_onsets(path: str) -> list[float]:
    """The moments a note or a hit begins (librosa), in seconds from the track's own beginning, cached in the licence
    sidecar next to the beats. [] when none can be found."""
    side = _sidecar(Path(path))
    meta = json.loads(side.read_text(encoding="utf-8")) if side.exists() else {}
    if isinstance(meta.get("onsets"), list):
        return [float(t) for t in meta["onsets"]]
    try:
        import librosa

        samples, rate = librosa.load(path, sr=22050, mono=True, duration=ONSETS_FOR)
        times = [round(float(t), 3) for t in librosa.onset.onset_detect(y=samples, sr=rate, units="time")]
    except Exception:  # noqa: BLE001 - a track that cannot be read: the words come in on the cut, as before
        return []
    if meta:
        meta["onsets"] = times
        side.write_text(json.dumps(meta, ensure_ascii=False, indent=2), encoding="utf-8")
    return times


def track_energy(path: str) -> dict:
    """{"energy": loudness at each beat (0..1, the track's own range), "downbeats": the beats that start a bar}.
    The bar's first beats come from Beat This! when it is there (tracked_downbeats); otherwise the phase of four whose
    beats are loudest on average (librosa has no downbeat tracker; a bar of four is the common case). Cached in the licence sidecar next to the beats; {} when the track has no pulse."""
    beats = track_beats(path)
    if len(beats) < 8:
        return {}
    side = _sidecar(Path(path))
    meta = json.loads(side.read_text(encoding="utf-8")) if side.exists() else {}
    tracked_ok = meta.get("downbeatsBy") == "beat-this" or _beat_this() is None  # nothing better to recount with
    if isinstance(meta.get("energy"), list) and len(meta["energy"]) == len(beats) and "downbeats" in meta and tracked_ok:
        return {"energy": [float(e) for e in meta["energy"]], "downbeats": [float(b) for b in meta["downbeats"]]}
    try:
        import librosa
        import numpy as np

        samples, rate = librosa.load(path, sr=22050, mono=True)
        rms = librosa.feature.rms(y=samples)[0]
        times = librosa.times_like(rms, sr=rate)
        at = np.interp(beats, times, rms)
        lo, hi = float(at.min()), float(at.max())
        energy = [round((float(e) - lo) / (hi - lo), 3) if hi > lo else 0.5 for e in at]
    except Exception:
        return {}
    phase = max(range(4), key=lambda k: sum(energy[k::4]) / max(1, len(energy[k::4])))
    tracked = tracked_downbeats(path, beats)
    shape = {"energy": energy, "downbeats": tracked or beats[phase::4]}
    if side.exists() or meta:
        meta.update(shape, downbeatsBy="beat-this" if tracked else "loudest")
        side.write_text(json.dumps(meta, ensure_ascii=False, indent=2), encoding="utf-8")
    return shape


_BEAT_THIS: list = []  # [tracker or None] once tried in this process


def _beat_this():
    """Beat This! (CPJKU, ISMIR 2024: beats and the bar's first beats from a small model on the CPU), or None when the
    package or its checkpoint is not there. LAZYCOW_BEAT_THIS names a local checkpoint file; otherwise the package's
    own "small0", which it downloads from its authors once. (7 Dec 2026: their server's certificate had expired, so
    the studio fell back to the loudest of four beats; nothing is fetched from an unofficial copy.)"""
    if not _BEAT_THIS:
        try:
            import os

            from beat_this.inference import File2Beats

            _BEAT_THIS.append(File2Beats(checkpoint_path=os.environ.get("LAZYCOW_BEAT_THIS") or "small0", device="cpu", dbn=False))
        except Exception:  # noqa: BLE001 - not installed, offline or no checkpoint
            _BEAT_THIS.append(None)
    return _BEAT_THIS[0]


SNAP_S = 0.12  # a tracked bar start this close to one of librosa's beats is that beat


def tracked_downbeats(path: str, beats: list[float]) -> list[float] | None:
    """The beats (of `beats`) that start a bar by Beat This!, None without it or when it finds fewer than two."""
    tracker = _beat_this()
    if tracker is None or not beats:
        return None
    try:
        _, downs = tracker(path)
    except Exception:  # noqa: BLE001
        return None
    import bisect

    out = set()
    for d in downs:
        k = bisect.bisect_left(beats, float(d))
        near = min((b for b in beats[max(0, k - 1):k + 1]), key=lambda b: abs(b - float(d)), default=None)
        if near is not None and abs(near - float(d)) <= SNAP_S:
            out.add(near)
    return sorted(out) if len(out) >= 2 else None


def track_bpm(beats: list[float]) -> float | None:
    """The median tempo of the beats (beats 0.3 to 1.5 s apart), or None."""
    gaps = sorted(b2 - b1 for b1, b2 in zip(beats, beats[1:]) if 0.3 < b2 - b1 < 1.5)
    return round(60 / gaps[len(gaps) // 2]) if gaps else None


ENERGY_SWAY = 0.35  # how far a loud passage shortens a shot (and a quiet one lengthens it): 1 +- ENERGY_SWAY / 2


def fit_cuts(beats: list[float], n: int, grid: float = 0.5, rng=None, targets: list[float] | None = None,
             energy: list[float] | None = None, downbeats: list[float] | None = None) -> list[float] | None:
    """n shot lengths on the grid whose cuts land on musical beats.

    Each length is 1 to 3 seconds. The total stays inside 8 to 25 seconds.
    Returns None when the track has too few beats to follow.
    With `rng`, each cut picks among the lengths that land on a beat (not always the shortest), and one shot in the
    middle holds longer, so two reels on the same track do not share one rhythm (an even, template rhythm is the
    clearest sign of a machine edit: docs/research/2026-11-10-multilayer-editing.md).
    targets (7 Dec 2026, studio.arcs): the length each shot aims for; each cut takes the on-beat length nearest it
    (with `energy`, shorter where the track is loud and longer where it is quiet), and the longest-aimed shot and the
    last one end on a bar's first beat (`downbeats`) when one is in reach. Without targets the cuts are as before.
    """
    marks = sorted(b for b in beats if b >= grid)
    if len(marks) < 4 or n < 4:
        return None
    if targets:
        # Over 25 s (a quiet track stretches each aim; an off-beat step adds more): try without the stretch, then with
        # shorter aims, before giving up the beat (assemble then cuts the shape's lengths on the 0.5 s grid).
        for aims, feel in ((targets, energy), (targets, None), ([t * 0.85 for t in targets], None), ([t * 0.7 for t in targets], None)):
            got = _fit_targets(marks, beats, n, grid, rng, aims, feel, downbeats)
            if got:
                return got
        return None
    hold = rng.randrange(2, n - 1) if rng is not None and n > 4 else None
    cuts = [0.0]
    while len(cuts) <= n:
        t = cuts[-1]
        options = []
        for step in (1.0, 1.5, 2.0, 2.5, 3.0):
            nxt = round((t + step) / grid) * grid
            options.append((min(abs(nxt - b) for b in marks), nxt, step))
        best = min(options)[:2]
        if rng is not None:
            on_beat = [o for o in options if o[0] <= grid / 4]
            if len(cuts) - 1 == hold:
                on_beat = [o for o in on_beat if o[2] >= 2.5] or on_beat
            elif on_beat:
                on_beat = [o for o in on_beat if o[2] <= 2.0] or on_beat
            if on_beat:
                best = rng.choice(on_beat)[:2]
        dist, nxt = best
        if dist > grid / 2:
            nxt = round((t + 1.5) / grid) * grid
        if nxt <= t:
            nxt = t + grid
        cuts.append(round(nxt, 2))
        if cuts[-1] > 25:
            return None
    lengths = [round(cuts[i + 1] - cuts[i], 2) for i in range(n)]
    total = round(sum(lengths), 2)
    if not 8 <= total <= 25 or any(step < grid or abs(step / grid - round(step / grid)) > 1e-6 for step in lengths):
        return None
    return lengths


def _fit_targets(marks, beats, n, grid, rng, targets, energy, downbeats) -> list[float] | None:
    import bisect

    targets = (list(targets) + [targets[-1]] * n)[:n]
    held = {max(range(n), key=lambda i: (targets[i], -i)), n - 1}
    bars = sorted(downbeats or [])
    cuts = [0.0]
    for i in range(n):
        t, aim = cuts[-1], targets[i]
        if energy and beats:
            k = min(len(energy) - 1, max(0, bisect.bisect_left(beats, t + aim / 2) - 1))
            aim *= 1 + ENERGY_SWAY * (0.5 - float(energy[k]))
        options = []
        for step in (1.0, 1.5, 2.0, 2.5, 3.0, 3.5):
            nxt = round((t + step) / grid) * grid
            off = min(abs(nxt - b) for b in marks)
            if off > grid / 4:
                continue
            bar = bool(bars) and min(abs(nxt - b) for b in bars) <= grid / 4
            options.append((abs(step - aim) - (0.6 if bar and i in held else 0.0) + (rng.random() * 0.2 if rng else 0.0), nxt))
        nxt = min(options)[1] if options else round((t + max(1.0, min(3.5, aim))) / grid) * grid
        if nxt <= t:
            nxt = t + grid
        cuts.append(round(nxt, 2))
        if cuts[-1] > 25:
            return None
    lengths = [round(cuts[i + 1] - cuts[i], 2) for i in range(n)]
    return lengths if 8 <= sum(lengths) <= 25 else None


def choose_music(reel: dict, seconds: float) -> dict | None:
    """The reel's bed. reel["music"]: None / "off" = none, {"id": ...} = that track, "auto" or missing = picked."""
    choice = reel.get("music", "auto")
    if choice in (None, "off", False):
        return None
    tracks = [t for t in library() if t["kind"] == "music" and t.get("license") in ("CC0", "PDM")]
    if isinstance(choice, dict) and choice.get("id"):
        # A bed made for one reel by studio.ai (sidecar "ai": true) is used only when that reel names it; never auto-picked.
        made = [t for t in library() if t["kind"] == "music" and t.get("ai") is True and t.get("license") == "AI-GENERATED"]
        hit = next((t for t in tracks + made if t["id"] == choice["id"]), None)
        if not hit:
            return None
        start = choice.get("start")
        from studio.premise import UNDER_VOLUME

        under = reel.get("sound") == "under" and "volume" not in choice
        return {**hit, "start": float(lead_in(hit) if start is None else start), "volume": UNDER_VOLUME if under else float(choice.get("volume", 1.0))}
    if not tracks:
        return None
    # A reel rendered before keeps its track on a new render (the ledger moves as other reels are made); "redraw" asks
    # for a fresh draw.
    from studio.novelty import ledger, rendered_music

    slug = str(reel.get("slug", ""))
    before = None if choice == "redraw" else rendered_music(slug)
    kept = next((t for t in tracks if t["id"] == before and t.get("duration", 0) >= seconds + 1), None)
    if kept and ledger().exposure("music", kept["id"], without=slug) >= WORN_MUSIC:
        kept = None  # worn: the track plays in that many other reels seen around now, so this render draws another
    pick = kept or draw_track(reel, seconds, tracks)
    # A reel whose sound is its clips' own with the track far under it (studio.premise "under")
    from studio.premise import UNDER_VOLUME

    return {**pick, "start": lead_in(pick), "volume": UNDER_VOLUME if reel.get("sound") == "under" else 1.0}


def made_music(reel: dict, seconds: float, folder: Path) -> dict | None:
    """A piece of the reel's own (studio.score), for a reel that wants music while the library has none: a first install
    whose downloads failed made silent reels (23 Dec 2026). The same reel gets the same piece; the song's tempo follows
    the reel's mood. None when the reel wants no music, names a track, or there are tracks to choose from."""
    if reel.get("music", "auto") not in ("auto", "redraw") or reel.get("sound") == "ambient":
        return None
    if any(t["kind"] == "music" and t.get("license") in ("CC0", "PDM") for t in library()):
        return None
    import random

    from studio import score
    from studio.arcs import tempo_fits
    from studio.film import LANG
    from studio.premise import UNDER_VOLUME

    rng = random.Random(hashlib.sha256(f"music|{reel.get('slug', '')}".encode()).hexdigest())
    songs = LANG["songs"]
    fit = [k for k, s in songs.items() if tempo_fits(sum(s["bpm"]) / 2, reel.get("mood") or "steady")] or list(songs)
    name = rng.choice(sorted(fit))
    d = {"song": name, "bpm": rng.randint(*songs[name]["bpm"]), "key": rng.randint(0, 11), "chords": rng.choice(songs[name]["chords"]),
         "seed": rng.randrange(1 << 30), "traits": {"energy": songs[name]["at"]["energy"]}}
    fps, at, starts = 30, 0.0, []
    for s in reel.get("shots") or [{"sec": seconds}]:
        starts.append({"from": round(at * fps)})
        at += float(s["sec"])
    film = {"durationInFrames": round(seconds * fps), "fps": fps, "shots": starts}
    return score.compose(d, film, folder / "made-music.wav") | {"volume": UNDER_VOLUME if reel.get("sound") == "under" else 1.0}


MOOD_FIT, OTHER_FIT, MUSIC_TAU = 1.0, 0.75, 0.12
TEMPO_FIT = 0.2  # a track whose tempo suits the reel's mood (studio.arcs.tempo_fits)
WORN_MUSIC = 3.0  # a track this exposed (studio.novelty) is not kept on a new render


def draw_track(reel: dict, seconds: float, tracks: list[dict] | None = None, chance: list | None = None) -> dict:
    """One CC0 track for a reel: the mood's own tracks score 1.0, any other long-enough track 0.75, each minus
    novelty's penalty for how often it plays in reels seen around now (0.45 x ln(1 + exposure)); one Gumbel draw at
    tau 0.12, seeded by the slug (the same reel gets the same track while nothing around it changes).
    It replaced a hash of the slug inside the mood (29 Nov 2026: 61 booked reels on 15 tracks, one in 15 of them).
    assemble() stores the pick on the reel, so a later render keeps it whatever the ledger says then.
    chance: a list that gets the chance the drawn track had."""
    import random

    from studio import novelty

    tracks = tracks if tracks is not None else [t for t in library() if t["kind"] == "music" and t.get("license") in ("CC0", "PDM")]
    mood = _mood_of(reel)
    long_enough = [t for t in tracks if t.get("duration", 0) >= seconds + 1] or tracks
    led = novelty.ledger(skip=reel.get("slug"))
    # 7 Dec 2026 (studio.arcs): a reel cut in a mood also wants a track at that mood's tempo
    from studio.arcs import tempo_fits

    feel = reel.get("mood")
    scored = [((MOOD_FIT if t.get("query") == mood else OTHER_FIT) + (TEMPO_FIT if feel and tempo_fits(track_bpm(t.get("beats") or []), feel) else 0.0)
               - led.penalty("music", t["id"]), t) for t in long_enough]
    rng = random.Random(int(hashlib.sha1(str(reel.get("slug", "")).encode()).hexdigest(), 16))
    i = novelty.gumbel_pick(scored, rng, MUSIC_TAU, k=len(scored))
    if chance is not None:
        chance.append(novelty.draw_share(scored, i, MUSIC_TAU, k=len(scored)))
    return scored[i][1]


def sfx_plan(reel: dict) -> list[dict]:
    """Few, quiet hits: a whoosh into each caption line (peaking on its cut), a riser into
    the end card and a soft hit on it. reel["sfx"] = False turns them off.
    Recipes (studio.staging): a myth gets a soft hit as the line strikes through its headline (staging.strike_at);
    a packing list ticks each item onto its checklist instead of a whoosh."""
    if reel.get("sfx") is False:
        return []
    from studio.staging import staging, strike_at

    try:
        recipe = staging(reel).get("recipe")
    except ValueError:  # a kicker the guard refuses: the render refuses it too; the sound plan just has no recipe
        recipe = None
    have = {p.stem.replace("synth_", ""): p for p in (LIB / "sfx").glob("synth_*.wav")} if (LIB / "sfx").exists() else {}
    if not have:
        synth()
        have = {p.stem.replace("synth_", ""): p for p in (LIB / "sfx").glob("synth_*.wav")}
    plan = []
    whooshes = sorted(k for k in have if k.startswith("whoosh"))
    lines = [b for b in reel["beats"] if b["kind"] == "line"][:3]
    if recipe == "packing" and "tick" in have:
        for b in [b for b in reel["beats"] if b["kind"] == "line"]:
            plan.append({"name": "tick", "file": str(have["tick"]), "at": round(b["startSec"] + 0.15, 2), "gain": 0.4})
        lines = []
    for k, b in enumerate(lines):
        name = whooshes[k % len(whooshes)]
        cut = b.get("cutSec")  # a line that waits for a note of the music; moved by hand since, its own time counts again
        cut = cut if cut is not None and -0.2 <= b["startSec"] - 0.1 - cut <= 0.3 else b["startSec"] - 0.1
        plan.append({"name": name, "file": str(have[name]), "at": round(max(0.0, cut - 0.42), 2), "gain": 0.32})
    hook = next((b for b in reel["beats"] if b["kind"] == "hook"), None)
    if recipe == "myth" and hook and "hit" in have:
        plan.append({"name": "hit", "file": str(have["hit"]), "at": strike_at(hook), "gain": 0.3})  # softer than the end card's
    end = next((b for b in reel["beats"] if b["kind"] == "end"), None)
    if end:
        plan.append({"name": "riser", "file": str(have["riser"]), "at": round(max(0.0, end["startSec"] - 1.2), 2), "gain": 0.28})
        plan.append({"name": "hit", "file": str(have["hit"]), "at": round(end["startSec"], 2), "gain": 0.5})
    return plan


PEAK_SAFE = -1.3  # dBTP a finished mix must stay under (the QA gate allows -1.0; AAC adds a few tenths)


def _measure(path: Path, first: str = "") -> dict:
    from studio.verify import parse_ebur128

    err = subprocess.run([str(ffmpeg_bin()), "-hide_banner", "-nostats", "-i", str(path), "-map", "0:a:0?", "-af", f"{first}ebur128=peak=true", "-f", "null", "-"],
                         capture_output=True, text=True, encoding="utf-8", errors="replace", timeout=900).stderr
    return parse_ebur128(err)


def trim_loudness(path: Path, target: float, tolerance: float = 0.5, lossless: Path | None = None) -> float:
    """One-pass loudnorm lands 1-2 LU off its target, and its true-peak limit is not kept after the AAC encode (the QA
    gate, studio.verify, measured -0.7 dBTP on long films mixed for -2.5). Measure the finished mix; when its level is
    more than `tolerance` off or its true peak is over PEAK_SAFE, make it again from the sound as it was, in one pass:
    the gain onto the level, then a limiter run at 4x the sample rate (so it sees the peaks between samples). Still over
    after the encode: once more from the same sound with a lower limit. Every try starts from the original, never from
    a re-encode (fire crackle went from -1.0 to +0.8 dBTP over three encodes of plain gain). The picture is copied.
    `lossless`: the same sound before it was encoded at all. Give it when it is there: footsteps in a quiet room stayed at
    -0.6 dBTP at every limit when they were encoded a second time, and went to -2.8 from the sound itself (31 Dec 2026).
    Returns the gain applied in dB (0.0 when nothing was needed or the mix could not be measured)."""
    import shutil

    m = _measure(path)
    lufs, tp = m.get("lufs"), m.get("truePeak")
    if lufs is None or (abs(target - lufs) <= tolerance and (tp is None or tp <= PEAK_SAFE)):
        return 0.0
    gain = round(max(-12.0, min(12.0, target - lufs)), 2) if abs(target - lufs) > tolerance else 0.0
    src = path.with_name(path.stem + "_src" + path.suffix)
    shutil.copy2(path, src)
    best = None
    try:
        for limit_db in (-2.0, -3.0, -4.0, -5.5):
            af = (f"volume={gain}dB,aresample=192000,alimiter=limit={10 ** (limit_db / 20):.4f}:attack=1:release=60:level=disabled,"
                  "aresample=48000")
            out = path.with_name(path.stem + "_try" + path.suffix)
            proc = subprocess.run([str(ffmpeg_bin()), "-y", "-hide_banner", "-loglevel", "error", "-i", str(src), *(["-i", str(lossless)] if lossless else []),
                                   "-map", "0:v:0?", "-map", "1:a:0" if lossless else "0:a:0", "-c:v", "copy", "-af", af, "-c:a", "aac", "-aac_coder", "fast", "-ar", "48000", "-b:a", "256k", "-map_metadata", "-1",
                                   "-movflags", "+faststart", str(out)], capture_output=True, timeout=900)
            if proc.returncode:
                out.unlink(missing_ok=True)
                break
            got = _measure(out)
            ok = got.get("truePeak") is None or got["truePeak"] <= PEAK_SAFE
            if best is None or ok or (got.get("truePeak") or 99) < (best[1].get("truePeak") or 99):
                if best:
                    best[0].unlink(missing_ok=True)
                keep = path.with_name(path.stem + f"_best{abs(int(limit_db * 10))}" + path.suffix)
                out.replace(keep)
                best = (keep, got)
            else:
                out.unlink(missing_ok=True)
            if ok:
                break
        if best is None:
            return 0.0
        new_tp, new_lufs = best[1].get("truePeak"), best[1].get("lufs") or lufs
        if tp is not None and tp > PEAK_SAFE:  # it clipped: a cure wins even if limiting it costs some level
            better = new_tp is not None and new_tp <= PEAK_SAFE
        else:  # only the level was off: closer to it, and no new peak over the line
            better = abs(target - new_lufs) < abs(target - lufs) and (new_tp is None or new_tp <= PEAK_SAFE)
        if not better:  # never leave it worse than it was
            best[0].unlink(missing_ok=True)
            return 0.0
        from studio.held import replace

        replace(best[0], path)  # a player or scan may hold the file for a moment
        return round((best[1].get("lufs") or lufs) - lufs, 2)
    finally:
        src.unlink(missing_ok=True)
        for extra in path.parent.glob(path.stem + "_best*" + path.suffix):
            extra.unlink(missing_ok=True)


BED_UNDER = (10.0, 16.0)  # LU the bed of the place's own sound lies under the clips' sound: with no music, and under music
BED_SEC = (4.0, 10.0)  # s, the stretch it is made of (a judgement, not measured)
BED_REACH = 4.0      # s before and after the seconds a shot shows that may be listened to
BED_SPREAD = 8.0     # dB between its loud and quiet tenths of a second at most; sound that swings further (made-up syllables in test_ambience.py) is not even
BED_HEARD = -55.0    # dBFS: quieter than this counts as nothing worth hearing (a judgement)
BED_MELT = 0.8       # s its end melts into its beginning


def steady_stretch(samples, rate: int) -> dict | None:
    """The longest even stretch of a mono sound: {"at", "sec", "spread", "db"}, or None when it is silent, windy, or never
    even for BED_SEC[0] seconds. It measures levels only: it does not know speech from any other sound."""
    import numpy as np

    from studio.quality import wind_of, windy

    step = rate // 10
    n = len(samples) // step
    db = 10 * np.log10((np.asarray(samples[: n * step], np.float64).reshape(n, step) ** 2).mean(1) + 1e-12) if n else np.zeros(0)
    for size in range(min(n, round(BED_SEC[1] * 10)), round(BED_SEC[0] * 10) - 1, -5):
        found = []
        for at in range(0, n - size + 1, 2):
            lo, hi = np.percentile(db[at:at + size], (5, 98))
            found.append((float(hi - lo), at))
        for spread, at in sorted(found)[:3]:
            part = samples[at * step:(at + size) * step]
            level = float(db[at:at + size].mean())
            if spread <= BED_SPREAD and level >= BED_HEARD and not windy(wind_of(part, rate)):
                return {"at": at / 10, "sec": size / 10, "spread": round(spread, 1), "db": round(level, 1)}
    return None


EVEN_OVER, EVEN_UNDER, EVEN_LIFT = 3.0, 9.0, 8.0  # dB a clip may be over and under the common level, and the most a quiet one is raised


def even_levels(video: Path, shots: list[float], overlap: float = 0.0) -> list[dict]:
    """A gain for each shot whose own sound is far louder or quieter than the others' (a fire close to the phone beside a
    quiet field was 33 dB, 1 Jan 2027: a blast, then nothing). `shots`: their seconds, in order, as `video` plays them.
    `overlap`: the seconds each clip already sounds before its cut (studio.staging.overlap_sec). They belong to two clips,
    so nothing is measured there and the smaller of the two gains holds: a roar never arrives early and unturned.
    The common level is that of the louder clips, so quiet ones are raised a little and the hiss in them is not.
    [{"at", "sec", "gain"}], only for shots that change; [] when fewer than two carry a sound."""
    import numpy as np

    from studio.quality import audio_of

    rate, x, at, rows = 16000, audio_of(video), 0.0, []
    for k, sec in enumerate(shots):
        alone = sec - (overlap if k < len(shots) - 1 else 0.0)  # until the next clip starts to sound under it
        cut = x[round((at + 0.05) * rate):max(0, round((at + alone - 0.05) * rate))]
        rows.append((at, sec, max(0.0, alone), 20 * math.log10(float(np.sqrt(np.mean(cut ** 2))) + 1e-6) if len(cut) else -120.0))
        at += sec
    heard = [db for *_, db in rows if db > -60]
    if len(heard) < 2:
        return []
    common = float(np.percentile(heard, 75))
    gains = []
    for *_, db in rows:
        gain = (min(0.0, common + EVEN_OVER - db) or min(EVEN_LIFT, max(0.0, common - EVEN_UNDER - db))) if db > -60 else 0.0
        gains.append(round(10 ** (gain / 20), 3) if abs(gain) >= 1 else 1.0)
    out = []
    for k, (start, sec, alone, _) in enumerate(rows):
        parts = [(start, alone, gains[k])]
        if alone < sec:
            parts.append((start + alone, sec - alone, min(gains[k], gains[k + 1])))
        out += [{"at": round(a, 3), "sec": round(s, 3), "gain": g} for a, s, g in parts if g != 1.0 and s > 0]
    return out


def _even_filter(even: list[dict] | None) -> str:
    """Those gains as one ffmpeg filter (with its comma), or "". Small frames: the change falls on the cut."""
    if not even:
        return ""
    steps = "+".join(f"{e['gain'] - 1:.3f}*gte(t,{e['at']:.3f})*lt(t,{e['at'] + e['sec']:.3f})" for e in even)
    return f"asetnsamples=n=128,volume='1+{steps}':eval=frame,".replace("+-", "-")


def ambience(clips: list[dict], seconds: float, video: Path, folder: Path, music: bool = False, even: list[dict] | None = None) -> dict | None:
    """One quiet bed of the footage's own sound for the whole reel, so the place falls silent and jumps less at a cut
    (BL-010): the most even stretch of any of its clips, near the seconds that are shown, melted into itself, BED_UNDER
    below the clips' own sound (`video`, the render before its music) and never louder than it was recorded.
    `even`: the gains of even_levels(), which the mix gives those clips.
    clips: [{"src", "start", "sec"}]. {"file", "gain", "from", "at", "sec", "lufs"}, or None when no clip has one worth
    hearing, or the reel plays no sound of its clips at all."""
    import numpy as np
    import soundfile as sf

    from studio.formats import seek_input
    from studio.quality import audio_of

    rate, best = 16000, None
    for c in clips:
        start = max(0.0, float(c["start"]) - BED_REACH)
        got = steady_stretch(audio_of(c["src"], start, float(c["start"]) + float(c["sec"]) + BED_REACH - start, rate), rate)
        if got and (best is None or (got["sec"], -got["spread"]) > (best["sec"], -best["spread"])):
            best = {**got, "src": Path(c["src"]), "at": round(start + got["at"], 2)}
    under = _measure(video, _even_filter(even)).get("lufs") if best else None
    if under is None or under < -60:
        return None
    raw = subprocess.run([str(ffmpeg_bin()), "-v", "error", *seek_input(best["src"], best["at"], best["sec"]), "-map", "0:a:0", "-af", "highpass=f=70,lowpass=f=9000",
                          "-ac", "2", "-ar", "48000", "-f", "f32le", "-"], stdin=subprocess.DEVNULL, capture_output=True, timeout=120).stdout
    one = np.frombuffer(raw[: len(raw) // 8 * 8], np.float32).reshape(-1, 2).copy()
    melt, want = round(BED_MELT * 48000), round(seconds * 48000)
    if len(one) < 3 * melt:
        return None
    up = np.sin(np.linspace(0, np.pi / 2, melt, dtype=np.float32))[:, None]
    bed = one
    while len(bed) < want:
        bed = np.concatenate([bed[:-melt], bed[-melt:] * up[::-1] + one[:melt] * up, one[melt:]])
    dest = folder / "ambience.wav"
    sf.write(str(dest), bed[:want], 48000, subtype="PCM_16")
    own = _measure(dest).get("lufs")
    if own is None:
        dest.unlink(missing_ok=True)
        return None
    gain = min(0.0, under - BED_UNDER[1 if music else 0] - own)
    return {"file": str(dest), "gain": round(10 ** (gain / 20), 4), "from": best["src"].name, "at": best["at"], "sec": best["sec"], "lufs": round(own + gain, 1)}


def mix(video: Path, dest: Path, seconds: float, music: dict | None, sfx: list[dict], voice: dict | None = None,
        foley: list[dict] | None = None, peak: float = -1.5, duck: tuple[float, float] = (0.05, 4.0), ambience: dict | None = None,
        even: list[dict] | None = None) -> dict:
    """Picture copied from `video`; sound = clip + ducked music + effects, loudness-normalised.
    `voice` (studio.ai): {"lines": [{"file", "at", "tempo"}], "gain"}: a read-aloud track over the rest; music and
    clip sound dip under it. Without a voice the filter graph is exactly the one before voices existed.
    `duck`: (threshold, ratio) of the music's dip under the clip's own sound. A long video passes a higher threshold
    so the music dips for speech, not for every breeze or bird (its windy stretches are already turned down).
    `ambience` (ambience(), above): one quiet bed of the place under the whole reel. It moves no other level: the music
    dips for the clips, not for it. Without one the filter graph is exactly the one before it existed.
    `even` (even_levels(), above): gains that bring the clips' own sounds nearer to each other."""
    lines = [v for v in ((voice or {}).get("lines") or []) if v.get("file") and Path(str(v["file"])).is_file()]
    level = SPEC["loudnessLufs"]
    ff = str(ffmpeg_bin())
    inputs = ["-i", str(video)]
    graph = []
    if _has_audio(video):
        graph.append(f"[0:a]aresample=48000,aformat=channel_layouts=stereo,{_even_filter(even)}atrim=0:{seconds:.3f}[clip0]")
    else:
        graph.append(f"anullsrc=channel_layout=stereo:sample_rate=48000,atrim=0:{seconds:.3f}[clip0]")
    n = 1
    # Natural sound made for silent shots (studio.ai foley): laid into the clip track at each shot's place, with short
    # fades, so it ducks under a voice and lifts the music's ducking exactly like the clip's own sound.
    fol = [f for f in (foley or []) if f.get("file") and Path(str(f["file"])).is_file()]
    if fol:
        graph[-1] = graph[-1].replace("[clip0]", "[cliprw]")
        parts = ["[cliprw]"]
        for f in fol:
            inputs += ["-i", str(f["file"])]
            ms, sec = int(float(f["at"]) * 1000), float(f["seconds"])
            graph.append(f"[{n}:a]aresample=48000,aformat=channel_layouts=stereo,atrim=0:{sec:.3f},afade=t=in:d=0.12,"
                         f"afade=t=out:st={max(0.0, sec - 0.25):.3f}:d=0.25,volume={float(f.get('gain', 0.8)):.2f},adelay={ms}|{ms}[fo{n}]")
            parts.append(f"[fo{n}]")
            n += 1
        graph.append(f"{''.join(parts)}amix=inputs={len(parts)}:duration=first:normalize=0[clip0]")
    graph.append("[clip0]asplit=2[clip][key]")
    mixes = ["[clip]"]
    if lines:
        gain = float((voice or {}).get("gain", 1.0))
        parts = []
        for v in lines:
            inputs += ["-i", str(v["file"])]
            ms = int(float(v["at"]) * 1000)
            tempo = min(2.0, max(0.5, float(v.get("tempo", 1.0))))
            graph.append(f"[{n}:a]aresample=48000,aformat=channel_layouts=stereo,{f'atempo={tempo:.3f},' if abs(tempo - 1) > 0.004 else ''}volume={gain:.2f},adelay={ms}|{ms}[vl{n}]")
            parts.append(f"[vl{n}]")
            n += 1
        graph.append(f"{''.join(parts)}amix=inputs={len(parts)}:duration=longest:normalize=0,apad,atrim=0:{seconds:.3f},asplit=3[vo][vokey][vokey2]")
        # The clip's own sound dips under the voice; the music (below) dips under clip and voice together.
        graph[graph.index("[clip0]asplit=2[clip][key]")] = "[clip0]asplit=2[clipv][key]"
        graph.append("[clipv][vokey2]sidechaincompress=threshold=0.02:ratio=3:attack=20:release=300[clip]")
        graph.append("[key][vokey]amix=inputs=2:normalize=0[key2]" if music else "[key][vokey]amix=inputs=2:normalize=0,anullsink")
        mixes.append("[vo]")
    if music:
        inputs += ["-stream_loop", "-1", "-i", music["file"]]
        fade_out = max(0.0, seconds - 1.6)
        graph.append(
            f"[{n}:a]atrim=start={music.get('start', 0):.2f},asetpts=PTS-STARTPTS,aresample=48000,aformat=channel_layouts=stereo,"
            f"atrim=0:{seconds:.3f},loudnorm=I=-21:TP=-3:LRA=9,volume={music.get('volume', 1.0):.2f},"
            f"afade=t=in:d=0.12,afade=t=out:st={fade_out:.2f}:d=1.5[mus]"
        )
        # Auto-ducking: the music dips when the clip itself has something to say (and deeper under a voice).
        if lines:
            graph.append("[mus][key2]sidechaincompress=threshold=0.03:ratio=8:attack=30:release=500[duck]")
        else:
            graph.append(f"[mus][key]sidechaincompress=threshold={duck[0]:g}:ratio={duck[1]:g}:attack=60:release=450[duck]")
        mixes.append("[duck]")
        n += 1
    elif not lines:
        graph.append("[key]anullsink")
    for s in sfx:
        inputs += ["-i", s["file"]]
        ms = int(s["at"] * 1000)
        graph.append(f"[{n}:a]aresample=48000,aformat=channel_layouts=stereo,volume={s['gain']:.2f},adelay={ms}|{ms}[fx{n}]")
        mixes.append(f"[fx{n}]")
        n += 1
    if ambience:
        inputs += ["-i", str(ambience["file"])]
        graph.append(f"[{n}:a]aresample=48000,aformat=channel_layouts=stereo,atrim=0:{seconds:.3f},volume={float(ambience['gain']):.4f},"
                     f"afade=t=in:d=0.12,afade=t=out:st={max(0.0, seconds - 0.8):.2f}:d=0.8[amb]")
        mixes.append("[amb]")
        n += 1
    # loudnorm rides the level from what it heard in the first seconds: after a loud opening shot and two quiet ones it put
    # the opening 8 dB over everything (1 Jan 2027). Clips that were evened get one gain for the whole reel, and trim_loudness does the rest.
    heard = _measure(video, _even_filter(even)).get("lufs") if even and not music and not lines else None
    onto = f"loudnorm=I={level}:TP={peak}:LRA=11"
    if heard is not None and heard > -50:
        onto = f"volume={max(-20.0, min(30.0, level - heard)):.2f}dB,alimiter=limit={10 ** (peak / 20):.4f}:attack=1:release=60:level=disabled"
    graph.append(
        f"{''.join(mixes)}amix=inputs={len(mixes)}:duration=first:normalize=0,"
        f"{onto},atrim=0:{seconds:.3f}[out]"
    )
    dest.parent.mkdir(parents=True, exist_ok=True)
    cmd = [ff, "-y", *inputs, "-filter_complex", ";".join(graph), "-map", "0:v", "-map", "[out]",
           "-c:v", "copy", "-c:a", "aac", "-aac_coder", "fast", "-ar", "48000", "-b:a", "192k", "-map_metadata", "-1", "-shortest", str(dest)]
    proc = subprocess.run(cmd, capture_output=True, timeout=600)
    if proc.returncode:
        raise RuntimeError(proc.stderr.decode("utf-8", "replace")[-1500:])
    trim_loudness(dest, level)
    out = {
        "music": {k: music.get(k) for k in ("id", "title", "creator", "license", "licenseUrl", "landing", "source", "start", "volume")} if music else None,
        "sfx": [{"name": s["name"], "at": s["at"]} for s in sfx],
    }
    if music and music.get("ai"):
        out["music"].update(ai=True, licenceNote=music.get("licenceNote"))
    if lines:
        out["voice"] = {"ai": True, "model": (voice or {}).get("model"), "voiceId": (voice or {}).get("voiceId"), "lines": len(lines)}
    if fol:
        out["foley"] = {"ai": True, "model": "fal-ai/mmaudio-v2", "shots": len(fol)}
    if ambience:
        out["ambience"] = {k: ambience.get(k) for k in ("from", "at", "sec", "lufs")}
    return out


def credits(audio: dict) -> str:
    """Plain-text record kept beside each delivery, even when CC0 asks for none."""
    lines = ["Sound in this video", ""]
    if audio.get("own"):  # a film brought in finished: what music it has, and under which licence, only its maker knows
        return "\n".join([*lines, "The film's own sound, as it was brought in. Its maker answers for the music and its licence."]) + "\n"
    m = audio.get("music")
    if m:
        lines += [f"Music: \"{m['title']}\" by {m['creator']}", f"Licence: {m['license']} {m.get('licenseUrl') or ''}".rstrip(),
                  f"Source: {m.get('landing') or m.get('source') or ''}", ""]
    else:
        lines += ["Music: none (clip sound only)", ""]
    if m and m.get("licenceNote"):
        lines += [m["licenceNote"], ""]
    if audio.get("foley"):
        lines.append(f"Natural sound: AI-made ambience for {audio['foley']['shots']} silent shot(s) (MMAudio V2 via fal.ai), from the shots' own picture.")
    if (audio.get("voice") or {}).get("made"):
        lines += [f"{audio['voice']['made']}. Say so where the video is posted: its licence (OpenRAIL-M) asks for that.", ""]
    elif audio.get("voice"):
        v = audio["voice"]
        lines += [f"Voice: AI-generated Japanese voice ({v.get('model')}, {v.get('voiceId')}) reading the reel's approved words.",
                  "Label it as AI-made content where the platform asks.", ""]
    if audio.get("sfx"):
        lines += [f"Effects: whoosh / riser / hit synthesised locally by {STUDIO_NAME} (no third-party rights)."]
    lines += ["", "Instagram / TikTok: a *_no-music.mp4 is included if you add trending audio in the app."]
    return "\n".join(lines) + "\n"
