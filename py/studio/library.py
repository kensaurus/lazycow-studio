"""
FILE: py/studio/library.py
PURPOSE: Tag every photo and video so it can be found, mixed and reused.
OVERVIEW: For each catalogued asset: three keyframes (or the photo), an OpenCLIP
          embedding, zero-shot tags from the project's vocabulary (the ranch's, or a general one; scene, subject, time
          of day, season), faces (YuNet), sharpness, exposure, orientation, the
          event (its folder), and where it was shot (`place_from`: own GPS, then
          folder, then event folder, then the event folder's name). Search is
          plain words (CLIP text) plus filters. Usage counts come from reel specs
          and projects, so unused footage shows up.
DEPENDENCIES: open_clip (CPU), opencv, Pillow, studio.db, studio.config
USAGE: python -m studio library --scan ; library.items("tent at dusk", filters)
NOTES: Local and free. No cloud call. Re-running only processes assets without a
       library row (or with --force). Google Photos arrives through a Takeout
       export delivered to Drive, which the ingest picks up like any folder.
"""
from __future__ import annotations

import contextlib
import functools
import json
import os
import re
import subprocess
import threading
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime
from pathlib import Path

import cv2
import numpy as np

from studio import cvio
from studio.aesthetic import score as aesthetic_score
from studio.config import DATA, RANCH, SOURCE, clip_weights, ffmpeg_bin
from studio.formats import seek_input
from studio.db import connect
from studio.phrases import kept

THUMBS = DATA / "library"
from studio.media import STILL as PHOTO, VIDEO, taken  # noqa: E402  (one list of formats)

# label: (CLIP prompt, Japanese label, group). The ranch's words: its buildings, deck, tents, pizza oven, dogs.
RANCH_VOCAB = {
    "mountains": ("a wide view of mountains and ridges", "山並み", "scene"),
    "field": ("an open grass field on a hill", "草原", "scene"),
    "forest": ("a forest of trees", "森", "scene"),
    "snow": ("snow covered ground in winter", "雪", "scene"),
    "sky": ("a dramatic sky with clouds", "空", "scene"),
    "sunset": ("a sunset or dusk sky", "夕方", "scene"),
    "night": ("a scene at night in the dark", "夜", "scene"),
    "building": ("the outside of a wooden building with a blue roof", "建物", "scene"),
    "deck": ("a wooden deck with tables and a railing", "デッキ", "scene"),
    "interior": ("the inside of a lounge room", "室内", "scene"),
    "kitchen": ("a kitchen counter with cooking", "キッチン", "scene"),
    "shop": ("shelves of a small shop with goods", "売店", "scene"),
    "desk": ("a laptop on a desk for remote work", "仕事", "scene"),
    "road": ("a road or path", "道", "scene"),
    "parking": ("cars in a parking lot", "駐車場", "scene"),
    "tent": ("a camping tent pitched on grass", "テント", "subject"),
    "fire": ("a campfire with flames", "焚き火", "subject"),
    "grill": ("food cooking on a barbecue grill", "グリル", "subject"),
    "food": ("a plate of food on a table", "料理", "subject"),
    "pizza": ("a pizza oven", "ピザ窯", "subject"),
    "car": ("a car or van parked on grass", "車", "subject"),
    "aerial": ("an aerial drone view from above", "空撮", "subject"),
    "people": ("a group of people", "人", "subject"),
    "working": ("a person working with tools outdoors", "作業", "subject"),
    "dog": ("a dog", "犬", "subject"),
    "sign": ("a sign with text", "看板", "subject"),
    "flowers": ("wild flowers close up", "花", "subject"),
    "autumn": ("autumn leaves in orange and red", "紅葉", "season"),
}
# Any other project (a trip, a shop, a city): general words, so a safari is not tagged "dog" and "pizza oven".
ANY_VOCAB = {
    "mountains": ("a wide view of mountains and ridges", "山並み", "scene"),
    "field": ("open grassland or plains", "草原", "scene"),
    "forest": ("a forest of trees", "森", "scene"),
    "water": ("a lake or a river", "水辺", "scene"),
    "beach": ("a sandy beach by the sea", "ビーチ", "scene"),
    "snow": ("snow covered ground in winter", "雪", "scene"),
    "sky": ("a dramatic sky with clouds", "空", "scene"),
    "sunset": ("a sunset or dusk sky", "夕方", "scene"),
    "night": ("a scene at night in the dark", "夜", "scene"),
    "city": ("a city street with buildings", "街", "scene"),
    "building": ("the outside of a building", "建物", "scene"),
    "interior": ("the inside of a room", "室内", "scene"),
    "market": ("a busy market or a shop", "市場", "scene"),
    "airport": ("an airport, an airplane or a terminal", "空港", "scene"),
    "road": ("a road or path", "道", "scene"),
    "animal": ("a wild animal in nature", "動物", "subject"),
    "bird": ("a bird", "鳥", "subject"),
    "car": ("a car or a jeep", "車", "subject"),
    "boat": ("a boat on the water", "ボート", "subject"),
    "food": ("a plate of food on a table", "料理", "subject"),
    "drink": ("a cup of coffee or a drink", "飲みもの", "subject"),
    "ingredients": ("ingredients, fruit or coffee beans", "食材", "subject"),
    "table": ("a table and chairs", "席", "scene"),
    "product": ("a product on display on a shelf", "商品", "subject"),
    "hands": ("hands making or holding something", "手元", "subject"),
    "fire": ("a campfire with flames", "焚き火", "subject"),
    "aerial": ("an aerial drone view from above", "空撮", "subject"),
    "people": ("a group of people", "人", "subject"),
    "flowers": ("wild flowers close up", "花", "subject"),
    "autumn": ("autumn leaves in orange and red", "紅葉", "season"),
}
VOCAB = RANCH_VOCAB if RANCH else ANY_VOCAB
VOCAB_FILE = DATA / "library-vocab.json"  # which word list this project's tags were made with
SEASON_BY_MONTH = {12: "winter", 1: "winter", 2: "winter", 3: "spring", 4: "spring", 5: "spring", 6: "summer", 7: "summer", 8: "summer", 9: "autumn", 10: "autumn", 11: "autumn"}

SCHEMA = """
CREATE TABLE IF NOT EXISTS library (
  asset_id INTEGER PRIMARY KEY,
  thumbs TEXT,
  emb BLOB,
  tags TEXT,
  top TEXT,
  faces INTEGER,
  sharp REAL,
  expo REAL,
  orientation TEXT,
  event TEXT,
  event_date TEXT,
  season TEXT,
  tod TEXT,
  scanned_at TEXT,
  person REAL
);
"""


def _migrate(con) -> None:
    con.executescript(SCHEMA)
    con.execute("CREATE TABLE IF NOT EXISTS vetoes (path TEXT PRIMARY KEY, note TEXT, at TEXT)")
    con.execute("CREATE TABLE IF NOT EXISTS kept (path TEXT PRIMARY KEY, at TEXT)")
    cols = {r[1] for r in con.execute("PRAGMA table_info(library)")}
    if "person" not in cols:
        con.execute("ALTER TABLE library ADD COLUMN person REAL")
    if "junk" not in cols:
        con.execute("ALTER TABLE library ADD COLUMN junk REAL")


_MODEL = None
_MODEL_LOCK = threading.Lock()  # the service loads it behind its first answers: a search that needs it meanwhile waits, never loads a second


def _model():
    if _MODEL is None:
        with _MODEL_LOCK:
            _load_model()
    return _MODEL


def _load_model() -> None:
    global _MODEL
    if _MODEL is None:
        import open_clip
        import torch

        # The OpenAI weights were trained with QuickGELU; plain "ViT-B-32" silently degrades them.
        model, _, preprocess = open_clip.create_model_and_transforms(CLIP_ARCH, pretrained=clip_weights())
        model.eval()
        tok = open_clip.get_tokenizer(CLIP_ARCH)
        with torch.no_grad():
            text = model.encode_text(tok([v[0] for v in VOCAB.values()]))
            text = text / text.norm(dim=-1, keepdim=True)
            who = model.encode_text(tok(WHO + WHO_SCENES))
            who = who / who.norm(dim=-1, keepdim=True)
        _MODEL = (model, preprocess, tok, text, torch, who.numpy().astype("float32"))


CLIP_ARCH = "ViT-B-32-quickgelu"
PERSON_PROMPTS = ["a photo of a person", "a photo of people", "a photo of a person seen from behind", "a photo of hands",
                  "a photo of feet, legs or shoes"]
SCENE_PROMPTS = [
    "a photo of a landscape", "a photo of mountains", "a photo of a building", "a photo of an empty room",
    "a photo of a grass field", "a photo of food", "a photo of a car", "a photo of a tent", "a photo of the sky", "a photo of a fire",
]


JUNK_PROMPTS = [
    "a close-up of the ground, weeds, grass or dirt", "a blurry out of focus photo", "a screenshot of a phone screen",
    "a document, a paper or a printed sign", "a close-up of a hand", "a photo of a ceiling or a plain wall",
]
# Any other project (20 Dec 2026). The lists above were made on one campsite: with nothing but landscapes to compare with, a
# cup of coffee was "a close-up of the ground" and the hands around it were "a person", so Make reels refused 62% of 88
# cafe photos (41% as filler, 47% as a person). These compare with what a small business films as well. Hands are not
# filler here, and not a person either: nobody is known by them, and a starter story asks for "hands making coffee".
# Measured on the same photos: 1% filler, 8% a person (the ones with people in them). Of 88 blurred ones 95% are still
# filler (was 80%), and of 300 clips with a face in them 83% are still "a person" (was 59%).
ANY_SCENES = SCENE_PROMPTS + [
    "a photo of a cup of coffee or a drink", "a close-up photo of food", "a photo of ingredients, fruit or coffee beans", "a photo of a table and chairs",
    "a photo of a shop counter or shelves", "a photo of a product on display", "a photo of plants or flowers", "a photo of an animal",
    "a photo of water, a lake or the sea", "a photo of a street", "a photo of a room with a bed or a sofa", "a photo of a wooden deck or a garden",
]
ANY_JUNK = [p for p in JUNK_PROMPTS if "hand" not in p] + [
    "grass and weeds seen from above", "an accidental photo of the floor", "a dark photo with nothing in it", "a blurry smear of motion",
    "a computer screen with text", "a page of text",
]
ANY_PERSON = [p for p in PERSON_PROMPTS if "hands" not in p] + [
    "a photo of a man", "a photo of a woman", "a photo of a child", "a photo of a person standing outdoors", "a photo of a person at work",
    "a photo of a person walking away", "a photo of a crowd", "a portrait",
]
# More scenes to compare with lower every score: this much (in log-odds) brings them back to the limits the rest of the
# studio uses (JUNK_MAX, PERSON_MAX).
ANY_SHIFT = 0.7
JUNK, JUNK_SCENES, WHO, WHO_SCENES, SHIFT = ((JUNK_PROMPTS, SCENE_PROMPTS, PERSON_PROMPTS, SCENE_PROMPTS, 0.0) if RANCH
                                             else (ANY_JUNK, ANY_SCENES, ANY_PERSON, ANY_SCENES, ANY_SHIFT))
_JUNK = None


def _share(vecs: np.ndarray, n: int, emb: np.ndarray) -> float:
    """The chance that a picture is one of the first n phrases rather than one of the others."""
    logits = 100.0 * vecs @ emb
    logits[:n] += SHIFT
    p = np.exp(logits - logits.max())
    return float(p[:n].sum() / p.sum())


def junk_score(emb: np.ndarray) -> float:
    """Zero-shot chance a frame is filler (ground close-up, blur, screenshot, paper) rather than a scene."""
    global _JUNK
    if _JUNK is None:
        model, _, tok, _, torch, _ = _model()
        with torch.no_grad():
            v = model.encode_text(tok(JUNK + JUNK_SCENES))
            v = v / v.norm(dim=-1, keepdim=True)
        _JUNK = v.numpy().astype("float32")
    return _share(_JUNK, len(JUNK), emb)


PERSON_MAX = 0.35  # "no faces" also means no one in frame. People from behind scored 0.58-0.79, drone views 0.01-0.18.


def person_score(emb: np.ndarray) -> float:
    """Zero-shot chance that a person is in frame, for one image embedding."""
    return _share(_model()[5], len(WHO), emb)


@functools.lru_cache(maxsize=2048)
def text_embedding(query: str) -> np.ndarray:
    """CLIP's vector for a search phrase. Kept per phrase: themes ask the same ~35 searches on every footage check and
    every reel (about 30 ms of CPU each). Read-only, so no caller can change the shared copy."""
    def make() -> np.ndarray:
        model, _, tok, _, torch, _ = _model()
        with torch.no_grad():
            v = model.encode_text(tok([query]))
            v = v / v.norm(dim=-1, keepdim=True)
        return v[0].numpy().astype("float32")

    out = kept(f"{CLIP_ARCH}/openai", query, make)
    out.setflags(write=False)
    return out


def event_of(path: Path) -> tuple[str, str | None]:
    """The event is the dated folder under media/<year>/; the date comes from its name."""
    try:
        rel = path.relative_to(SOURCE)
    except ValueError:
        return (path.parent.name, None)
    parts = rel.parts
    name = parts[1] if len(parts) > 2 else parts[0]
    m = re.search(r"(20\d{2})(\d{2})(\d{2})?", name)
    date = None
    if m:
        date = f"{m.group(1)}-{m.group(2)}-{m.group(3) or '01'}"
    return (name if len(parts) > 1 else SOURCE.name), date  # a loose file belongs to its folder: each one stood alone, as a "folder" called IMG_3007.mp4


def event_dir(path: Path) -> str:
    """media/<year>/<event> as a lowercase key; the parent folder outside the media root."""
    return _event_dir(str(path))


@functools.lru_cache(maxsize=65536)
def _event_dir(path: str) -> str:
    # Pure in the path (SOURCE is fixed for the process); a footage check asks it ~170,000 times.
    p = Path(path)
    try:
        parts = p.relative_to(SOURCE).parts
    except ValueError:
        return str(p.parent).lower()
    return str(SOURCE.joinpath(*parts[:2])).lower() if len(parts) > 2 else str(p.parent).lower()


def place_from(
    near_ranch: int | None,
    folder: tuple[int, int],
    event: tuple[int, int],
    event_name: str,
    captured: str | None = None,
    event_date: str | None = None,
    home: dict | None | bool = False,
) -> str:
    """Where a file was shot. Own GPS, then its folder's, then its event's, then the event's name.

    "ranch…" means at the project's home place (the ranch in the main project; studio.brand.home_place).
    The name test reads only the event folder: the media root itself is often named after the place (20_cafe-kumo).
    A file without GPS taken more than a day before its event's date is the trip there, not the ranch.
    An event the owner has declared off-site (spec.json ranch.awayEvents) is away whatever its GPS says.
    A project with no home place uses every clip it has: "ranch (no home place)".
    `home` is the project's home place when the caller already has it (False = look it up).
    """
    if home is False:
        from studio.brand import home_place

        home = home_place()
    if home is None:
        return "ranch (no home place)"
    if event_name.lower() in {e.lower() for e in home.get("awayEvents", [])}:
        return "away (owner)"
    if near_ranch == 1:
        return "ranch"
    if near_ranch == 0:
        return "away"
    if captured and event_date and len(captured) >= 10:
        from datetime import date, timedelta

        try:
            if date.fromisoformat(captured[:10]) < date.fromisoformat(event_date[:10]) - timedelta(days=1):
                return "unknown (before the event)"
        except ValueError:
            pass
    for (near, far), label in ((folder, "folder"), (event, "event")):
        if far > 0:
            return f"away ({label})" if far >= near else f"ranch ({label})"
        if near > 0:
            return f"ranch ({label})"
    names = [re.escape(n) for n in home.get("names", []) if n]
    return "ranch (folder name)" if names and re.search("|".join(names), event_name, re.I) else "unknown"


def _wide(path: Path) -> bool:
    """A 2:1 (or stacked 1:2) still of 2000 px or more: worth checking as a 360."""
    from studio import sphere

    try:
        from PIL import Image

        with Image.open(path) as im:
            w, h = im.size
    except Exception:  # noqa: BLE001  (RAW and HEIC are sized elsewhere)
        return False
    return sphere.is_equirect(w, h) or sphere.is_tall_pair(w, h)


def _keyframes(path: Path, asset_id: int, duration: float | None) -> list[Path]:
    out = []
    THUMBS.mkdir(parents=True, exist_ok=True)
    if path.suffix.lower() in PHOTO:
        dest = THUMBS / f"{asset_id}_0.jpg"
        if not dest.exists():
            from studio import sphere
            from studio.shot import flat_photo, open_photo

            flat = flat_photo(path) if path.suffix.lower() in {".insp", ".dng"} or _wide(path) else None
            if flat is not None and flat.name.startswith(("sphere_", "stitch_")):
                # A 360 is tagged from a level, normal-lens look ahead, not the stretched sphere.
                sphere.front_view(flat, dest)
            else:
                im = open_photo(path)
                im.thumbnail((480, 480))
                im.save(dest, quality=82)
        return [dest]
    dur = duration or 0
    from studio import sphere
    from studio.shot import is_360

    globe = is_360(path)
    for k, frac in enumerate((0.15, 0.5, 0.85)):
        dest = THUMBS / f"{asset_id}_{k}.jpg"
        if not dest.exists() and globe:
            sphere.front_view(path, dest, at=max(0.0, dur * frac) if dur else k * 1.0)
        elif not dest.exists():
            t = max(0.0, dur * frac) if dur else k * 1.0
            subprocess.run(
                [str(ffmpeg_bin()), "-y", *seek_input(path, t), "-frames:v", "1", "-vf", "scale='if(gt(iw,ih),480,-2)':'if(gt(iw,ih),-2,480)'", "-update", "1", "-q:v", "4", str(dest)],
                capture_output=True, timeout=180,
            )
        if dest.exists():
            out.append(dest)
    return out



_LOCAL = threading.local()


def _faces(img: np.ndarray) -> int:
    model = DATA / "bin" / "face_detection_yunet_2023mar.onnx"
    if not model.exists():
        return 0
    if not hasattr(_LOCAL, "face"):
        _LOCAL.face = cvio.face_detector(model, (320, 320), 0.75)
    _LOCAL.face.setInputSize((img.shape[1], img.shape[0]))
    _, found = _LOCAL.face.detect(img)
    return 0 if found is None else len(found)


def _analyse(row: dict) -> dict | None:
    path = Path(row["path"])
    if not path.exists() or path.suffix.lower() not in VIDEO | PHOTO:
        return None
    try:
        frames = _keyframes(path, row["id"], row["duration"])
    except Exception as exc:  # unreadable file: record, do not stop the scan
        return {"asset_id": row["id"], "error": str(exc)[:200]}
    if not frames:
        return {"asset_id": row["id"], "error": "no frame"}
    imgs = [cvio.imread(str(f)) for f in frames]
    imgs = [i for i in imgs if i is not None]
    if not imgs:
        return {"asset_id": row["id"], "error": "unreadable picture"}
    gray = [cv2.cvtColor(i, cv2.COLOR_BGR2GRAY) for i in imgs]
    h, w = imgs[0].shape[:2]
    return {
        "asset_id": row["id"],
        "frames": [str(f) for f in frames],
        "faces": max(_faces(i) for i in imgs),
        "sharp": float(np.mean([cv2.Laplacian(g, cv2.CV_64F).var() for g in gray])),
        "expo": float(np.mean([g.mean() / 255 for g in gray])),
        "orientation": "portrait" if h > w else "landscape" if w > h else "square",
    }


def _clip(frames: list[str]) -> tuple[np.ndarray, list[tuple[str, float]], float, float]:
    """Mean embedding, tag scores, and the highest per-frame person and junk scores
    (someone, or a weeds close-up, in one keyframe of three is still in the clip)."""
    model, preprocess, _, text, torch, _ = _model()
    from PIL import Image

    batch = torch.stack([preprocess(Image.open(f).convert("RGB")) for f in frames])
    with torch.no_grad():
        v = model.encode_image(batch)
        v = v / v.norm(dim=-1, keepdim=True)
        mean = v.mean(dim=0)
        mean = mean / mean.norm()
        sims = (100.0 * mean @ text.T).softmax(dim=-1).numpy()
    labels = list(VOCAB.keys())
    scored = sorted(((labels[i], float(sims[i])) for i in range(len(labels))), key=lambda x: -x[1])
    per_frame = v.numpy().astype("float32")
    person = max(person_score(f) for f in per_frame)
    junk = max(junk_score(f) for f in per_frame)
    return mean.numpy().astype("float32"), scored, person, junk


def _vocab_id() -> str:
    import hashlib

    words = [[k, v[0]] for k, v in VOCAB.items()]
    return hashlib.sha1(json.dumps(words if RANCH else [words, JUNK, WHO, WHO_SCENES, SHIFT]).encode()).hexdigest()[:12]


def retag(force: bool = False) -> dict:
    """Tag every clip again from its saved embedding when this project's word list changed (no footage is read), and score
    again from its saved keyframes whether it is filler or shows a person (about a minute for 1,000 clips).
    A ranch library with no record yet was tagged with the ranch's list already: it is only recorded."""
    want = _vocab_id()
    try:
        have = json.loads(VOCAB_FILE.read_text(encoding="utf-8")).get("id")
    except (OSError, ValueError):
        have = None
    if not force and (have == want or (have is None and RANCH)):
        if have is None:
            VOCAB_FILE.write_text(json.dumps({"id": want}), encoding="utf-8")
        return {"retagged": 0, "vocab": want}
    from studio.tagcheck import apply as fix_tags, fixes

    with connect() as con:
        _migrate(con)
        rows = [dict(r) for r in con.execute("SELECT asset_id, emb, expo, thumbs, person, junk FROM library WHERE emb IS NOT NULL")]
    if not rows:  # an empty project: nothing to judge again, so no model to load
        VOCAB_FILE.write_text(json.dumps({"id": want}), encoding="utf-8")
        return {"retagged": 0, "vocab": want}
    text = _model()[3]
    t = (text.numpy() if hasattr(text, "numpy") else np.asarray(text)).astype("float32")
    labels = list(VOCAB.keys())
    out = []  # worked out first, written at once: looking at the keyframes must not hold the catalog
    for r in rows:
        logits = 100.0 * (t @ np.frombuffer(r["emb"], dtype="float32"))  # as _clip: softmax over the mean embedding
        p = np.exp(logits - logits.max())
        p /= p.sum()
        scored = sorted(((labels[i], float(p[i])) for i in range(len(labels))), key=lambda x: -x[1])
        top = [label for label, score in scored[:5] if score >= 0.06][:4] or [scored[0][0]]
        person, junk = r["person"], r["junk"]
        frames = [] if RANCH else [f for f in json.loads(r["thumbs"] or "[]") if Path(f).exists()]
        if frames:
            with contextlib.suppress(Exception):  # an unreadable keyframe: the scores stay as they were
                person, junk = _clip(frames)[2:]
        out.append((r, scored[:8], top, person, junk))
    fx = fixes()  # tags a person or the picture check corrected stay corrected, also one made while this ran

    def row(r: dict, scored: list, top: list[str], person: float, junk: float) -> tuple:
        top = fix_tags(r["asset_id"], top, fx)
        dark = (r["expo"] or 1) < 0.22 or "night" in top
        return json.dumps(scored), json.dumps(top), "night" if dark else "dusk" if "sunset" in top else "day", person, junk, r["asset_id"]

    with connect() as con:
        con.executemany("UPDATE library SET tags = ?, top = ?, tod = ?, person = ?, junk = ? WHERE asset_id = ?", [row(*o) for o in out])
    VOCAB_FILE.write_text(json.dumps({"id": want}), encoding="utf-8")
    return {"retagged": len(out), "vocab": want}


LOOKS = 3  # times a clip that could not be read is looked at before it is left alone


def _tries(tags: str | None) -> int:
    """How often a clip could not be read: 0 for one that was."""
    try:
        said = json.loads(tags or "{}")
    except ValueError:
        return LOOKS
    if isinstance(said, dict) and said.get("error") == "unreadable frame":
        return 0  # before 0.71.0: the folder's name could not be read, not the clip (studio.cvio). Looked at afresh.
    return int(said.get("tries") or 1) if isinstance(said, dict) and "error" in said else LOOKS


def _untagged(force: bool = False) -> tuple[list[dict], list[dict]]:
    """Every clip in the catalog, and the ones with no tags yet (force: all of them)."""
    from studio.ingest import is_output

    with connect() as con:
        _migrate(con)
        # A look that failed (the file was open elsewhere, a drive that dropped out) is tried again, LOOKS times in all.
        done = {r[0] for r in con.execute("SELECT asset_id, emb IS NULL AS failed, tags FROM library") if not r[1] or _tries(r[2]) >= LOOKS} if not force else set()
        rows = [dict(r) for r in con.execute("SELECT id, path, kind, duration, captured_at FROM assets WHERE kind IN ('video', 'photo') ORDER BY id")]
    return rows, [r for r in rows if r["id"] not in done and Path(r["path"]).suffix.lower() in VIDEO | PHOTO and not is_output(Path(r["path"]))]


def waiting() -> int:
    """How many clips are in the catalog without tags: the tagging was cut off (the studio closed, no model yet). A file that
    is gone, or on a drive that is not plugged in, is not waiting: it cannot be tagged now."""
    return sum(Path(r["path"]).exists() for r in _untagged()[1])


def scan(force: bool = False, limit: int | None = None, workers: int = 8) -> dict:
    with contextlib.suppress(Exception):  # tags made with another word list are made again first (cheap)
        retag()
    rows, todo = _untagged(force)
    if limit:
        todo = todo[:limit]
    tagged = errors = 0
    with ThreadPoolExecutor(max_workers=workers) as pool:
        for result in pool.map(_analyse, todo):
            if not result:
                continue
            row = next(r for r in todo if r["id"] == result["asset_id"])
            if "error" in result:
                errors += 1
                with connect() as con:
                    was = con.execute("SELECT tags FROM library WHERE asset_id = ? AND emb IS NULL", (row["id"],)).fetchone()
                    tries = 1 + (_tries(was[0]) if was else 0)
                    con.execute("INSERT OR REPLACE INTO library (asset_id, tags, scanned_at) VALUES (?, ?, ?)", (row["id"], json.dumps({"error": result["error"], "tries": tries}), datetime.now().isoformat(timespec="seconds")))
                continue
            emb, scored, person, junk = _clip(result["frames"])
            from studio.tagcheck import apply as fix_tags

            top = fix_tags(row["id"], [label for label, score in scored[:5] if score >= 0.06][:4] or [scored[0][0]])
            event, event_date = event_of(Path(row["path"]))
            when = row["captured_at"] or event_date
            month = int(when[5:7]) if when and len(when) >= 7 else None
            season = SEASON_BY_MONTH.get(month) if month else None
            dark = result["expo"] < 0.22 or "night" in top
            tod = "night" if dark else "dusk" if "sunset" in top else "day"
            with connect() as con:
                con.execute(
                    """INSERT OR REPLACE INTO library (asset_id, thumbs, emb, tags, top, faces, sharp, expo, orientation, event, event_date, season, tod, scanned_at, person, junk)
                       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
                    (row["id"], json.dumps(result["frames"]), emb.tobytes(), json.dumps(scored[:8]), json.dumps(top),
                     result["faces"], result["sharp"], result["expo"], result["orientation"], event, event_date, season, tod,
                     datetime.now().isoformat(timespec="seconds"), person, junk),
                )
            tagged += 1
    return {"tagged": tagged, "errors": errors, "skipped": len(rows) - len(todo)}


def reembed() -> dict:
    """Recompute embeddings and tags from the saved keyframes (no footage is re-read)."""
    with connect() as con:
        _migrate(con)
        rows = [dict(r) for r in con.execute("SELECT asset_id, thumbs, expo FROM library WHERE thumbs IS NOT NULL")]
    done = missing = 0
    for row in rows:
        frames = [f for f in json.loads(row["thumbs"] or "[]") if Path(f).exists()]
        if not frames:
            missing += 1
            continue
        emb, scored, person, junk = _clip(frames)
        top = [label for label, score in scored[:5] if score >= 0.06][:4] or [scored[0][0]]
        dark = (row["expo"] or 1) < 0.22 or "night" in top
        tod = "night" if dark else "dusk" if "sunset" in top else "day"
        with connect() as con:
            con.execute(
                "UPDATE library SET emb = ?, tags = ?, top = ?, tod = ?, person = ?, junk = ? WHERE asset_id = ?",
                (emb.tobytes(), json.dumps(scored[:8]), json.dumps(top), tod, person, junk, row["asset_id"]),
            )
        done += 1
    return {"reembedded": done, "noThumbs": missing, "model": CLIP_ARCH}


def veto(asset_id: int, on: bool, note: str = "") -> dict:
    """A person's "never auto-pick this" (feet, a stranger, a bad take). Still usable by hand."""
    with connect() as con:
        _migrate(con)
        row = con.execute("SELECT path FROM assets WHERE id = ?", (asset_id,)).fetchone()
        if not row:
            raise KeyError(asset_id)
        if on:
            con.execute("INSERT OR REPLACE INTO vetoes (path, note, at) VALUES (?, ?, ?)",
                        (row["path"], note[:200], datetime.now().isoformat(timespec="seconds")))
        else:
            con.execute("DELETE FROM vetoes WHERE path = ?", (row["path"],))
    return {"id": asset_id, "vetoed": on}


def keep(asset_id: int, on: bool = True) -> dict:
    """A person's "use it anyway" for a clip the studio took for filler: snow, a wall, a field (2 Jan 2027: five of seven
    clips of a snowy morning were refused, and nothing said which or let them in). Only that guess is overruled."""
    with connect() as con:
        _migrate(con)
        row = con.execute("SELECT path FROM assets WHERE id = ?", (asset_id,)).fetchone()
        if not row:
            raise KeyError(asset_id)
        if on:
            con.execute("INSERT OR REPLACE INTO kept (path, at) VALUES (?, ?)", (row["path"], datetime.now().isoformat(timespec="seconds")))
            con.execute("DELETE FROM vetoes WHERE path = ?", (row["path"],))
        else:
            con.execute("DELETE FROM kept WHERE path = ?", (row["path"],))
    return {"id": asset_id, "kept": on, **({"vetoed": False} if on else {})}


def set_aside_copies(paths: list[Path]) -> int:
    """The same picture came in a second time from another place (a phone's folder on Drive, then Google Photos, which hands
    over a smaller file, so the bytes differ): the later one is set aside, or a reel would take it for new footage. The same
    picture = same file name, same kind, taken in the same minute. A file whose first copy may not be used, or is gone, stays."""
    from studio.config import held

    fresh, aside = {str(p) for p in paths}, 0
    with connect() as con:
        _migrate(con)
        out = {r[0] for r in con.execute("SELECT path FROM vetoes")}
        first: dict[tuple, str] = {}
        rows = con.execute("SELECT path, kind, captured_at FROM assets WHERE captured_at IS NOT NULL ORDER BY id").fetchall()
        key = lambda r: (re.split(r"[\\/]", r["path"])[-1].lower(), r["kind"], (taken(r["captured_at"], r["kind"]) or "")[:16])  # noqa: E731
        there = still_there([r["path"] for r in rows if r["path"] not in fresh])  # a deleted picture may be picked again
        for r in rows:
            if r["path"] in there and not held(r["path"]):
                first.setdefault(key(r), r["path"])
        for r in rows:
            if r["path"] in fresh and r["path"] not in out and key(r) in first:
                con.execute("INSERT OR REPLACE INTO vetoes (path, note, at) VALUES (?, ?, ?)",
                            (r["path"], f"copy of {first[key(r)]}"[:200], datetime.now().isoformat(timespec="seconds")))
                aside += 1
    return aside


def prefer_originals(rows: list) -> list:
    """The same shot twice, once picked from Google Photos (a 1080p copy at a fraction of the bitrate, its location
    removed) and once as the camera's own file in a footage folder: only the original counts. Same file name and kind;
    a Google Photos pick with no original stays."""
    def gp(r) -> bool:
        return "google-photos" in Path(r["path"]).parts
    have = {(Path(r["path"]).name.lower(), r["kind"]) for r in rows if not gp(r)}
    return [r for r in rows if not (gp(r) and (Path(r["path"]).name.lower(), r["kind"]) in have)]


def vlog_usage() -> dict[str, list[int]]:
    """path (lower) -> the long-video parts (studio.vlog's plan) it is in. Kept apart from usage(): short reels may use
    the same moments again (they point to the long video), so it never counts against a clip when reels are picked."""
    try:
        plan_ = json.loads((DATA / "vlog-plan.json").read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return {}
    out: dict[str, list[int]] = {}
    for v in plan_.get("videos", []):
        for s in [*v.get("cold", []), *(x for c in v.get("chapters", []) for x in c.get("shots", []))]:
            parts = out.setdefault(str(s.get("path") or "").lower(), [])
            if v.get("n") not in parts:
                parts.append(v.get("n"))
    return out


def usage() -> dict[str, list[str]]:
    """path (lower) -> list of reel/project slugs that use it."""
    try:  # the house reels; none without the ranch overlay
        from studio.reel_specs import REELS
    except ModuleNotFoundError:
        REELS = []

    from studio.projects import kept_projects

    used: dict[str, list[str]] = {}
    for reel in list(REELS) + kept_projects():
        for shot in reel["shots"]:
            key = Path(shot["src"]).name.lower()
            used.setdefault(key, [])
            if reel["slug"] not in used[key]:
                used[key].append(reel["slug"])
    return used


def _is360_row(path: Path, width: int | None, height: int | None) -> bool:
    from studio import sphere

    return sphere.is_equirect(width, height, path) or bool(width and height and sphere.is_tall_pair(width, height))


def redo_360() -> int:
    """Forget the library rows of 360 assets so the next scan re-tags them from a level front
    view (they were first tagged from the raw, stretched sphere). Sources are not touched."""
    with connect() as con:
        rows = con.execute("SELECT a.id, a.path, a.width, a.height FROM assets a JOIN library l ON l.asset_id = a.id").fetchall()
        ids = [r["id"] for r in rows if _is360_row(Path(r["path"]), r["width"], r["height"])]
        for asset_id in ids:
            for thumb in THUMBS.glob(f"{asset_id}_*.jpg"):
                thumb.unlink(missing_ok=True)
            con.execute("DELETE FROM library WHERE asset_id = ?", (asset_id,))
        con.commit()
    return len(ids)


_BATCH: dict | None = None


@contextlib.contextmanager
def batch():
    """Inside it, items() builds the catalog rows (places, usage, scores) once and only searches and filters per call.
    A footage check or a run of Make reels asks items() dozens of times in a row; each built the whole library again
    (about 0.9 s apiece on 3,000 clips). Outside a batch nothing is kept, so every call sees the catalog as it is now."""
    global _BATCH
    outer = _BATCH is not None
    if not outer:
        _BATCH = {}
    try:
        yield
    finally:
        if not outer:
            _BATCH = None


SEEN_BOOST = 0.05  # about the gap between a good and a middling CLIP match: a word match lifts a clip, not over all


def _seen_hit(query: str, seen: dict) -> bool:
    """Every word of the query (2 characters or more) appears in the clip's look (its words or what happens)."""
    text = f"{seen.get('words', '')} {seen.get('happens', '')}".casefold()
    words = [w for w in query.casefold().split() if len(w) >= 2]
    return bool(words) and all(w in text for w in words)


def items(query: str = "", filters: dict | None = None, limit: int = 400) -> list[dict]:
    """Library rows for the editor: tags, usage, location, newest first, or by text match."""
    filters = filters or {}
    if _BATCH is not None and "base" in _BATCH:
        base = _BATCH["base"]
    else:
        base = _base_items()
        if _BATCH is not None:
            _BATCH["base"] = base
    # The picture search reads English: a Japanese query goes through the shot glossary first (BL-137, studio.shotwords).
    # A file name (Footage › By subject › Find in Library, or typed) finds that file, not pictures that look like
    # the words in it: the picture search reads "IMG_0412.jpg" as text.
    name = query.strip().lower()
    if name and " " not in name and re.search(r"\.[a-z0-9]{2,4}$", name):
        hits = [dict(it) for it, _ in base if str(it.get("file") or "").lower() == name]
        if hits:
            return _filtered(hits, filters, False, limit)
    if (named := _named(name)) is not None:  # a day or a part of a file name, as the search box offers
        hits = [dict(it) for it, _ in base if named(it)]
        if hits:
            return _filtered(hits, filters, False, limit)
    from studio.shotwords import search_form

    q = text_embedding(search_form(query)) if query.strip() else None
    out = []
    for item0, emb in base:
        item = dict(item0)  # callers may change their copy; the batch keeps the original
        for k in ("top", "tagsJa", "tags", "thumbs", "usedIn"):
            item[k] = list(item[k])
        if q is not None:
            item["match"] = round(float(emb @ q), 4)
            seen = item.get("seen")
            if seen and _seen_hit(query, seen):  # words on a sign or what happens: the picture search cannot read them
                item["match"] = round(item["match"] + SEEN_BOOST, 4)
        out.append(item)
    if q is not None:
        _lift_by_moments(out, search_form(query))
    return _filtered(out, filters, q is not None, limit)


def _named(q: str):
    """What a query names instead of describes: a day or month ("2026-10-20", "20261020", "2026-10", "10月20日") or a part
    of a file or folder name with a number in it ("img_04"). None for words, which the picture search reads. The day is
    the day where it was filmed, not UTC's."""
    from studio.staging import capture_day

    if m := re.fullmatch(r"(20\d\d)[-/.]?(0[1-9]|1[0-2])(?:[-/.]?(0[1-9]|[12]\d|3[01]))?", q):
        day = "-".join(x for x in m.groups() if x)
        return lambda it: (capture_day(it.get("captured")) or "").startswith(day)
    if m := re.fullmatch(r"(\d{1,2})月(\d{1,2})日", q):
        day = f"-{int(m[1]):02d}-{int(m[2]):02d}"
        return lambda it: (capture_day(it.get("captured")) or "")[4:10] == day
    if len(q) >= 4 and " " not in q and re.search(r"\d", q):
        return lambda it: q in str(it.get("file") or "").lower() or q in str(it.get("event") or "").lower()
    return None


MOMENT_LIFT_MAX = 0.06  # at most about a good match's lead: a moment can bring a clip to the top, not far past it


def _lift_by_moments(out: list[dict], query: str) -> None:
    """7 Dec 2026 (studio.moments): a video whose best moment fits the query better than the whole clip's three
    thumbnails did is lifted by the difference, both measured in standard deviations of their own scale (the moment
    index uses another model) and given back in this match's units, at most MOMENT_LIFT_MAX. Each indexed video gets
    "clipMatch" (the match before) and "moments" (its best few, for Make reels to pick a view from)."""
    try:
        from studio import moments

        found = moments.search(query)
    except Exception:  # noqa: BLE001 - no index, no model: the clip matches stand as they are
        return
    stats = found.pop("_stats", None) if found else None
    if not stats:
        return
    matches = [i["match"] for i in out if "match" in i]
    if len(matches) < 2:
        return
    mu, sd = float(np.mean(matches)), float(np.std(matches) + 1e-6)
    for item in out:
        ms = found.get(item.get("id")) if item.get("kind") == "video" else None
        if not ms:
            continue
        z_moment = (ms[0]["sim"] - stats[0]) / stats[1]
        z_clip = (item["match"] - mu) / sd
        item["clipMatch"] = item["match"]
        item["moments"] = [{**m, "z": round((m["sim"] - stats[0]) / stats[1], 2)} for m in ms]
        if z_moment > z_clip:
            item["match"] = round(item["match"] + min(MOMENT_LIFT_MAX, (z_moment - z_clip) * sd), 4)


def still_there(paths: list[str]) -> set[str]:
    """The paths a reel can use. A folder that answers without the file: the file is gone (the sky camera's old cuts were
    replaced; a reel was made of one on 29 Dec 2026 and could not be rendered). A folder that does not answer is on a drive
    that is not plugged in: its files count as there. One listing per folder, not one question per file."""
    folders: dict[str, set[str] | None] = {}
    ok = set()
    for path in paths:
        folder, name = os.path.split(path)
        if folder not in folders:
            try:
                folders[folder] = {n.lower() for n in os.listdir(folder)}
            except OSError:
                folders[folder] = None
        if folders[folder] is None or name.lower() in folders[folder]:
            ok.add(path)
    return ok


def _base_items() -> list[tuple[dict, "np.ndarray"]]:
    """Every catalog row as the editor sees it, before any search: (item, CLIP embedding)."""
    with connect() as con:
        _migrate(con)
        rows = [dict(r) for r in con.execute(
            """SELECT a.id, a.path, a.kind, a.duration, a.width, a.height, a.fps, a.device, a.captured_at, a.near_ranch,
                      l.thumbs, l.emb, l.tags, l.top, l.faces, l.sharp, l.expo, l.orientation, l.event, l.event_date, l.season, l.tod, l.person, l.junk
               FROM assets a JOIN library l ON l.asset_id = a.id WHERE l.emb IS NOT NULL"""
        )]
        vetoed = {r[0] for r in con.execute("SELECT path FROM vetoes")}
        kept = {r[0] for r in con.execute("SELECT path FROM kept")}
        folder_gps, event_gps = {}, {}
        for r in con.execute("SELECT path, near_ranch FROM assets"):
            p = Path(r["path"])
            for key, table in ((str(p.parent).lower(), folder_gps), (event_dir(p), event_gps)):
                near, far = table.get(key, (0, 0))
                table[key] = (near + (r["near_ranch"] == 1), far + (r["near_ranch"] == 0))
    from studio.ingest import is_output

    rows = [r for r in rows if not is_output(Path(r["path"]))]
    there = still_there([r["path"] for r in rows])
    rows = prefer_originals([r for r in rows if r["path"] in there])
    used = usage()
    in_vlogs = vlog_usage()
    from studio.eyes import seen_of

    seen = seen_of()  # BL-246: the closer look on the project's own vision model, where it ran
    from studio.brand import home_place
    from studio.config import held_imports, trusted_roots

    home = home_place()
    trusted = tuple(str(root).lower().rstrip("\\/") + os.sep for root in trusted_roots())  # read once, not per clip
    held = tuple(str(root).lower().rstrip("\\/") + os.sep for root in held_imports())  # Google Photos nobody vouched for yet
    out = []
    for r in rows:
        name = Path(r["path"]).name
        p = Path(r["path"])
        place = place_from(
            r["near_ranch"],
            folder_gps.get(str(p.parent).lower(), (0, 0)),
            event_gps.get(event_dir(p), (0, 0)),
            Path(event_dir(p)).name,
            home=home,
            captured=taken(r["captured_at"], r["kind"]),
            event_date=r["event_date"],
        )
        if home is not None and str(p).lower().startswith(held):
            place = "unknown (nobody said)"  # whatever another file of the import says: the person was promised a question
        elif not place.startswith("ranch") and r["near_ranch"] != 0 and str(p).lower().startswith(trusted):
            place = "ranch (trusted folder)"
        item = {
            "id": r["id"],
            "path": r["path"],
            "file": name,
            "kind": r["kind"],
            "duration": r["duration"],
            "width": r["width"], "height": r["height"], "fps": r["fps"],
            "device": r["device"],
            "captured": taken(r["captured_at"], r["kind"]) or r["event_date"],
            "event": event_of(Path(r["path"]))[0] if r["event"] == Path(r["path"]).name else r["event"],
            "season": r["season"], "tod": r["tod"],
            "orientation": r["orientation"],
            "faces": r["faces"],
            "sharp": round(r["sharp"] or 0, 1),
            "top": json.loads(r["top"] or "[]"),
            "tagsJa": [VOCAB[t][1] for t in json.loads(r["top"] or "[]") if t in VOCAB],
            "tags": [t for t in json.loads(r["top"] or "[]") if t in VOCAB],  # the same tags as keys (tagsJa[i] is tags[i] in Japanese)
            "thumbs": json.loads(r["thumbs"] or "[]"),
            "place": place,
            "usedIn": used.get(name.lower(), []),
            "inVlogs": in_vlogs.get(str(r["path"]).lower(), []),
            "is360": _is360_row(p, r["width"], r["height"]),
            "seen": seen.get(r["id"]),
        }
        emb = np.frombuffer(r["emb"], dtype="float32")
        item["person"] = round(r["person"] if r["person"] is not None else person_score(emb), 3)
        item["junk"] = round(r["junk"] if r["junk"] is not None else junk_score(emb), 3)
        aes = aesthetic_score(emb)
        item["aesthetic"] = round(aes, 2) if aes is not None else None
        item["vetoed"] = r["path"] in vetoed
        item["kept"] = r["path"] in kept
        out.append((item, emb))
    return out


def _filtered(out: list[dict], f: dict, searched: bool, limit: int) -> list[dict]:
    if f.get("kind"):
        out = [i for i in out if i["kind"] == f["kind"]]
    if f.get("is360"):
        out = [i for i in out if i["is360"]]
    if f.get("ranch"):
        out = [i for i in out if i["place"].startswith("ranch")]
    if f.get("noFaces"):
        out = [i for i in out if not i["faces"] and i["person"] < PERSON_MAX]
    if f.get("unused"):
        out = [i for i in out if not i["usedIn"] and not i.get("inVlogs")]  # a clip in a long video is used too
    if f.get("season"):
        out = [i for i in out if i["season"] == f["season"]]
    if f.get("tag"):
        out = [i for i in out if f["tag"] in i["top"]]
    if f.get("event"):
        out = [i for i in out if i["event"] == f["event"]]
    if searched:
        out.sort(key=lambda i: -i["match"])
    else:
        out.sort(key=lambda i: (i["captured"] or ""), reverse=True)
    return out[:limit]
