"""
FILE: py/studio/product.py
PURPOSE: Product videos from an app's release kit (docs/product-kit.md): app screenshots before and after a release,
         short screen recordings, changelog lines and brand tokens, turned into an App Store app preview, a Google Play
         promo or a social cut by the ProductPreview composition (src/ProductPreview.tsx).
OVERVIEW: fetch: read a kit's manifest (an https URL, such as a release kit's signed link, or a folder on this computer),
          check it against the schema, download each file with a size cap, check what the bytes really are, and keep
          clean copies (images re-saved without their metadata, recordings re-encoded without sound or metadata) in
          <data>/product/<name>/. Nothing in a kit is ever run: no script, no SVG, no HTML.
          plan: the timeline for one preset (shared/product-presets.json): which screens fit, how long each one holds,
          the captions, checked against the preset's spec (length, fps, size) before anything renders.
          build: render that timeline, encode it with the render's encoding (studio.product_encoding: the preset's
          defaults, the kit's hints, this project's defaults, the render's own choice), then check the file itself with
          ffprobe against the preset and its store's rules. Footage sources are not touched: kits live in their own folder.
          review / estimate: the studio's AI reviewer (studio.ai.review_file) on a rendered product video, priced first
          and inside the same AI limits; optional, never part of a render.
DEPENDENCIES: Pillow, ffmpeg + ffprobe (studio.config), npx remotion (studio.remotion)
USAGE: python -m studio.product <action> with the request JSON on stdin; prints one line:
         RESULT {"ok": true, "data": {...}} or RESULT {"ok": false, "error": "<one plain sentence>", "code": "...", "status": 4xx|5xx}
       actions: presets, fetch, kits, kit, plan, encoding (check settings), encoding-info, encoding-save (this project's
       defaults), prepare (check and keep a render's encoding before it is queued), estimate, review, last-review.
       python -m studio product build <video id> renders one (the studio's render queue runs it, STAGE/PROGRESS lines).
NOTES: A video id is pv-<kit name>--<preset> (both lowercase, digits and single dashes), so it is a studio slug and a
       job key. A kit URL's query string (a signed link's token) is never written to disk.
"""
from __future__ import annotations

import hashlib
import ipaddress
import json
import math
import re
import shutil
import socket
import subprocess
import sys
import tempfile
import time
import unicodedata
import urllib.error
import urllib.parse
import urllib.request
import wave
from datetime import datetime, timezone
from pathlib import Path

from studio import applink, film, film_story, natural_voice, paid_voice, pictures, reading, voice, voice_models
from studio import product_encoding as pe
from studio.config import DATA, ROOT, ffmpeg_bin, ffprobe_bin, on_network

PRESETS: dict = json.loads((ROOT / "shared" / "product-presets.json").read_text(encoding="utf-8"))["presets"]
HOME = DATA / "product"
SCHEMA = "lazycow.release-kit"
MAJOR = 1

NAME_RX = re.compile(r"^[a-z0-9]+(?:-[a-z0-9]+)*$")
ID_RX = re.compile(r"^[a-z0-9][a-z0-9-]{0,39}$")
VIDEO_RX = re.compile(r"^pv-([a-z0-9]+(?:-[a-z0-9]+)*)--([a-z0-9]+(?:-[a-z0-9]+)*(?:--[a-z0-9]+(?:-[a-z0-9]+)*)?)$")
COLOR_RX = re.compile(r"^#[0-9a-fA-F]{6}$")
FAMILY_RX = re.compile(r"^[A-Za-z0-9 ]{1,60}$")
SHA_RX = re.compile(r"^[0-9a-f]{64}$")

MAX_MANIFEST = 1 * 1024 * 1024
MAX_IMAGE = 25 * 1024 * 1024
MAX_VIDEO = 250 * 1024 * 1024
MAX_FONT = 8 * 1024 * 1024
MAX_LOGO = 5 * 1024 * 1024
MAX_TOTAL = 1536 * 1024 * 1024
MAX_SCREENS, MAX_RECORDINGS, MAX_LINES = 24, 8, 30
MAX_SIDE, MAX_PIXELS = 12000, 40_000_000  # a long page capture is tall; Pillow refuses bigger (a decompression bomb)
MAX_CLIP_SEC, MAX_VIDEO_SIDE = 120.0, 4096
CAPTION_MAX, LINE_MAX = 120, 140
IMAGE_TYPES = {"image/png", "image/jpeg", "image/webp"}
VIDEO_TYPES = {"video/mp4", "video/webm", "video/quicktime"}
FONT_TYPES = {"font/woff2", "font/woff", "font/ttf", "font/otf"}
DEVICES = ("phone", "tablet", "desktop")
# support.google.com/googleplay/android-developer/answer/9866151, "Preview video" (read 23 Dec 2026). "New" and "top" are on its
# list too, but both have too many plain uses to warn about each time.
PLAY_WORDS = re.compile(r"#1\b|\b(?:best|free|sale|discount|award|(?:download|install|play|try|get it) now|(?:download|install) (?:it|today|the app)|app store)\b|無料|割引|セール|今すぐ|第1位|No\.1", re.I)
STORES = {"app-store": "App Store", "google-play": "Google Play", "web": "the web"}
# Bundled faces (public/fonts, OFL) a kit may name by family instead of sending a file.
BUNDLED = {
    "DM Sans": [("DMSans.ttf", "100 1000", "normal")],
    "Jost": [("Jost.ttf", "100 900", "normal")],
    "Fraunces": [("Fraunces.ttf", "100 900", "normal")],
    "Playfair Display": [("PlayfairDisplay.ttf", "400 900", "normal")],
    "Bodoni Moda": [("BodoniModa.ttf", "400 900", "normal")],
    "Cinzel": [("Cinzel.ttf", "400 900", "normal")],
    "Anton": [("Anton-Regular.ttf", "400", "normal")],
    "Bebas Neue": [("BebasNeue-Regular.ttf", "400", "normal")],
    "Barlow Condensed": [("BarlowCondensed-SemiBold.ttf", "600", "normal")],
    "IBM Plex Mono": [("IBMPlexMono-Medium.ttf", "500", "normal")],
    "Zen Kaku Gothic New": [("ZenKakuGothicNew-Medium.ttf", "500", "normal"), ("ZenKakuGothicNew-Bold.ttf", "700", "normal")],
    "Zen Maru Gothic": [("ZenMaruGothic-Medium.ttf", "500", "normal"), ("ZenMaruGothic-Bold.ttf", "700", "normal")],
    "Zen Old Mincho": [("ZenOldMincho-Medium.ttf", "500", "normal"), ("ZenOldMincho-Bold.ttf", "700", "normal")],
    "Kaisei Decol": [("KaiseiDecol-Bold.ttf", "700", "normal")],
    "Dela Gothic One": [("DelaGothicOne-Regular.ttf", "400", "normal")],
    "DotGothic16": [("DotGothic16-Regular.ttf", "400", "normal")],
}
DEFAULT_FAMILY = "DM Sans"
CJK_FAMILY = "Zen Kaku Gothic New"
KIT_FAMILY = "KitBrand"  # a kit's own font file is loaded under this name; its family name never reaches CSS
DEFAULT_BRAND = {"background": "#0d0f14", "text": "#f5f6f8", "primary": "#7c9cff", "accent": "#7c9cff"}

# Seconds on screen in an App Store preview (docs/product-kit.md › Timing). A film's shots are timed by studio.film.
SEC_SCREEN, SEC_HOLD = 3.4, 2.0  # a still screen of an App Store preview; its last one, held under the app's name
SEC_CLIP = (2.5, 10.0)
# Every file says its colours outright: a player that has to guess shows the brand colour wrong.
BT709 = "setparams=range=tv:colorspace=bt709:color_primaries=bt709:color_trc=bt709"
MAX_OWN_SEC = 30.0  # a screen recording the person drops in: its first seconds are used, however long it is
OVERLAP = 0.5  # scenes cross-fade over this much


class KitError(ValueError):
    def __init__(self, message: str, code: str = "bad_kit", status: int = 400, errors: list | None = None):
        super().__init__(message)
        self.code, self.status, self.errors = code, status, errors


# ---------- names ----------

def parse_video_id(vid: str) -> tuple[str, str] | None:
    m = VIDEO_RX.match(str(vid or ""))
    if not m or pe.base(m.group(2)) not in PRESETS:
        return None
    return m.group(1), m.group(2)


def kit_name(raw) -> str:
    name = str(raw or "").strip().lower()
    if not NAME_RX.match(name) or len(name) > 40:
        raise KitError("name: lowercase letters, digits and single dashes, at most 40 characters, e.g. \"my-app-1-4\".", "bad_input")
    return name


def _slugify(text: str) -> str:
    plain = "".join(c for c in unicodedata.normalize("NFKD", str(text or "")) if not unicodedata.combining(c))
    s = re.sub(r"[^a-z0-9]+", "-", plain.lower()).strip("-")
    return re.sub(r"-{2,}", "-", s)[:40].strip("-")


def _short_hash(text: str) -> str:
    return hashlib.sha256(text.encode("utf-8")).hexdigest()[:6]


def default_name(kit: dict, other: str = "", room: int = 40) -> str:
    """The kit's folder name, from the app's name and version. A name whose letters a folder name cannot hold (天気) gets
    a short code of the whole name, so two such apps never share one kit. other: a second code to add (two apps of one name)."""
    app = unicodedata.normalize("NFKC", kit["app"]["name"])
    base = _slugify(app) or "app"
    lost = any(ord(c) > 127 and c.isalnum() for c in unicodedata.normalize("NFKD", app))
    tail = "".join(f"-{x}" for x in (_short_hash(app) if lost else "", other, _slugify(kit.get("release", {}).get("version", ""))[:16]) if x)
    return re.sub(r"-{2,}", "-", f"{base[: room - len(tail)].strip('-')}{tail}").strip("-")


# ---------- the manifest (docs/product-kit.schema.json) ----------

def _text(v, limit: int) -> str:
    """Plain text: control characters become spaces, runs of space fold, cut at limit."""
    s = re.sub(r"[\u0000-\u001f\u007f​-‏ -‮]", " ", str(v if v is not None else ""))
    return re.sub(r"\s+", " ", s).strip()[:limit]


def validate_manifest(m) -> dict:
    """A release kit's manifest, checked and cleaned. Raises KitError listing what is wrong (each with its path).
    Unknown fields are ignored; an unknown major version is refused."""
    errs: list[str] = []
    warn: list[str] = []
    if not isinstance(m, dict):
        raise KitError("The kit is not a JSON object (docs/product-kit.md).")
    if m.get("schema") != SCHEMA:
        errs.append(f'schema: must be "{SCHEMA}"')
    ver = m.get("version")
    if not isinstance(ver, int) or isinstance(ver, bool):
        errs.append("version: a whole number (1)")
    elif ver != MAJOR:
        raise KitError(f"This kit is version {ver}; this studio reads version {MAJOR}. Update Lazycow Studio, or export the kit as version {MAJOR}.", "bad_version")

    app = m.get("app") if isinstance(m.get("app"), dict) else None
    if not app or not _text(app.get("name"), 60):
        errs.append("app.name: the app's name is required")
    app = app or {}
    stores = [s for s in (app.get("stores") or []) if s in STORES] if isinstance(app.get("stores"), list) else []
    url = str(app.get("url") or "")
    host = (urllib.parse.urlsplit(url).hostname or "").removeprefix("www.") if url.startswith("https://") else None
    out = {"schema": SCHEMA, "version": MAJOR,
           "app": {"name": _text(app.get("name"), 60), "tagline": _text(app.get("tagline"), 90), "host": host or "", "stores": stores,
                   "about": _text(app.get("about"), 1200)}}

    rel = m.get("release") if isinstance(m.get("release"), dict) else {}
    out["release"] = {"version": _text(rel.get("version"), 24), "date": _text(rel.get("date"), 10), "title": _text(rel.get("title"), 80)}

    brand = m.get("brand") if isinstance(m.get("brand"), dict) else {}
    colors = brand.get("colors") if isinstance(brand.get("colors"), dict) else {}
    pal = {}
    for k in ("background", "text", "primary", "accent"):
        v = colors.get(k)
        if v is None:
            continue
        if not isinstance(v, str) or not COLOR_RX.match(v):
            errs.append(f"brand.colors.{k}: a colour like #1a2b3c")
        else:
            pal[k] = v.lower()
    font = brand.get("font") if isinstance(brand.get("font"), dict) else {}
    family = font.get("family")
    if family is not None and (not isinstance(family, str) or not FAMILY_RX.match(family)):
        errs.append("brand.font.family: letters, digits and spaces only")
        family = None
    out["brand"] = {"colors": pal, "font": {"family": family or "", "file": _asset(font.get("file"), "brand.font.file", FONT_TYPES, errs)
                                            if font.get("file") is not None else None},
                    "logo": _asset(brand.get("logo"), "brand.logo", IMAGE_TYPES, errs) if brand.get("logo") is not None else None,
                    "cta": _text(brand.get("cta"), 40)}
    labels = m.get("labels") if isinstance(m.get("labels"), dict) else {}
    out["labels"] = {"before": _text(labels.get("before"), 20) or "Before", "after": _text(labels.get("after"), 20) or "Now",
                     "news": _text(labels.get("news"), 30) or "What's new"}

    seen: set[str] = set()

    def ident(v, where: str) -> str:
        if not isinstance(v, str) or not ID_RX.match(v):
            errs.append(f"{where}.id: lowercase letters, digits and dashes (at most 40)")
            return ""
        if v in seen:
            errs.append(f"{where}.id: \"{v}\" is used twice")
        seen.add(v)
        return v

    screens = m.get("screens") if m.get("screens") is not None else []
    recs = m.get("recordings") if m.get("recordings") is not None else []
    if not isinstance(screens, list):
        errs.append("screens: a list")
        screens = []
    if not isinstance(recs, list):
        errs.append("recordings: a list")
        recs = []
    if len(screens) > MAX_SCREENS:
        errs.append(f"screens: at most {MAX_SCREENS}")
    if len(recs) > MAX_RECORDINGS:
        errs.append(f"recordings: at most {MAX_RECORDINGS}")
    out["screens"] = []
    for i, s in enumerate(screens[:MAX_SCREENS]):
        where = f"screens[{i}]"
        if not isinstance(s, dict):
            errs.append(f"{where}: an object")
            continue
        sid = ident(s.get("id"), where)
        vp = _viewport(s.get("viewport"), where, errs)
        after = _asset(s.get("after"), f"{where}.after", IMAGE_TYPES, errs)
        before = _asset(s.get("before"), f"{where}.before", IMAGE_TYPES, errs) if s.get("before") is not None else None
        focus = s.get("focus") if isinstance(s.get("focus"), dict) else {}
        fx, fy = focus.get("x", 0.5), focus.get("y", 0.35)
        if not all(isinstance(v, (int, float)) and not isinstance(v, bool) and 0 <= v <= 1 for v in (fx, fy)):
            errs.append(f"{where}.focus: x and y from 0 to 1")
            fx, fy = 0.5, 0.35
        out["screens"].append({"id": sid, "surface": _text(s.get("surface"), 40), "viewport": vp, "after": after, "before": before, "art": s.get("art") is True,
                               "caption": _text(s.get("caption"), CAPTION_MAX), "focus": {"x": float(fx), "y": float(fy)}})
    out["recordings"] = []
    for i, r in enumerate(recs[:MAX_RECORDINGS]):
        where = f"recordings[{i}]"
        if not isinstance(r, dict):
            errs.append(f"{where}: an object")
            continue
        rid = ident(r.get("id"), where)
        vp = _viewport(r.get("viewport"), where, errs)
        f = _asset(r.get("file"), f"{where}.file", VIDEO_TYPES, errs)
        trim = r.get("trim") if isinstance(r.get("trim"), dict) else {}
        t0, t1 = trim.get("from", 0), trim.get("to")
        if not isinstance(t0, (int, float)) or isinstance(t0, bool) or t0 < 0 or (t1 is not None and (not isinstance(t1, (int, float)) or isinstance(t1, bool) or t1 <= t0)):
            errs.append(f"{where}.trim: from >= 0 and to after from, in seconds")
            t0, t1 = 0, None
        out["recordings"].append({"id": rid, "surface": _text(r.get("surface"), 40), "viewport": vp, "file": f,
                                  "caption": _text(r.get("caption"), CAPTION_MAX), "trim": {"from": float(t0), "to": float(t1) if t1 is not None else None}})
    if not out["screens"] and not out["recordings"] and not any(e.startswith(("screens", "recordings")) for e in errs):
        errs.append("screens or recordings: a kit needs at least one screenshot or recording")

    lines = m.get("changelog") if m.get("changelog") is not None else []
    if not isinstance(lines, list):
        errs.append("changelog: a list of lines")
        lines = []
    if len(lines) > MAX_LINES:
        warn.append(f"changelog: only the first {MAX_LINES} lines are used")
    out["changelog"] = []
    for i, ln in enumerate(lines[:MAX_LINES]):
        if isinstance(ln, str):
            text, surface = ln, ""
        elif isinstance(ln, dict):
            text, surface = ln.get("text"), ln.get("surface") or ""
        else:
            errs.append(f"changelog[{i}]: a line of text or {{text, surface}}")
            continue
        t = _text(text, LINE_MAX)
        if t:
            out["changelog"].append({"text": t, "surface": _text(surface, 40)})
    exp = m.get("expiresAt")
    if isinstance(exp, str):
        try:
            when = datetime.fromisoformat(exp.replace("Z", "+00:00"))
            if when.tzinfo and when < datetime.now(timezone.utc):
                warn.append("expiresAt: the kit's links have expired; export a fresh kit if downloads fail")
        except ValueError:
            errs.append("expiresAt: an ISO 8601 time, e.g. 2026-11-28T00:00:00Z")
    enc = m.get("encoding")
    if enc is not None:
        # The kit's encoding hints (docs/product-kit.md › Encoding): only their shape here; their values are checked
        # when a render resolves them (studio.product_encoding), where a bad hint is a warning and is left out.
        if not isinstance(enc, dict) or set(enc) - {"default", "presets"}:
            warn.append("encoding: an object with default and presets (left out)")
        elif len(json.dumps(enc)) > 20000:
            warn.append("encoding: longer than 20000 characters (left out)")
        else:
            keep = {}
            if isinstance(enc.get("default"), dict):
                keep["default"] = enc["default"]
            per = enc.get("presets") if isinstance(enc.get("presets"), dict) else {}
            unknown = sorted(str(k) for k in per if k not in PRESETS)
            if unknown:
                warn.append(f"encoding.presets: not a preset here: {', '.join(unknown[:5])} (left out)")
            mine = {k: v for k, v in per.items() if k in PRESETS and isinstance(v, dict)}
            if mine:
                keep["presets"] = mine
            if keep:
                out["encoding"] = keep
    if errs:
        more = f" (and {len(errs) - 8} more)" if len(errs) > 8 else ""
        raise KitError("The kit does not match docs/product-kit.md: " + "; ".join(errs[:8]) + more + ".")
    out["warnings"] = warn
    return out


def _asset(a, where: str, types: set[str], errs: list[str]) -> dict | None:
    if not isinstance(a, dict):
        errs.append(f"{where}: an object with a url")
        return None
    url = a.get("url")
    if not isinstance(url, str) or not url.strip() or len(url) > 4000:
        errs.append(f"{where}.url: required")
        return None
    t = a.get("type")
    if t is not None and t not in types:
        errs.append(f"{where}.type: one of {', '.join(sorted(types))}")
    b = a.get("bytes")
    if b is not None and (not isinstance(b, int) or isinstance(b, bool) or b <= 0):
        errs.append(f"{where}.bytes: a whole number of bytes")
        b = None
    sha = a.get("sha256")
    if sha is not None and (not isinstance(sha, str) or not SHA_RX.match(sha.lower())):
        errs.append(f"{where}.sha256: 64 hex characters")
        sha = None
    return {"url": url.strip(), "type": t, "bytes": b, "sha256": sha.lower() if isinstance(sha, str) else None}


def _viewport(v, where: str, errs: list[str]) -> dict:
    if not isinstance(v, dict):
        errs.append(f"{where}.viewport: an object with width and height")
        return {"width": 390, "height": 844, "device": "phone", "platform": ""}
    w, h = v.get("width"), v.get("height")
    if not all(isinstance(x, int) and not isinstance(x, bool) and 100 <= x <= 8000 for x in (w, h)):
        errs.append(f"{where}.viewport: width and height, whole pixels from 100 to 8000")
        w, h = 390, 844
    dev = v.get("device")
    if dev is not None and dev not in DEVICES:
        errs.append(f"{where}.viewport.device: one of {', '.join(DEVICES)}")
        dev = None
    plat = v.get("platform") if v.get("platform") in ("ios", "android", "web") else ""
    return {"width": w, "height": h, "device": dev or infer_device(w, h), "platform": plat}


def infer_device(w: int, h: int) -> str:
    if h >= w * 1.55:
        return "phone"
    if w >= h * 1.2 and w >= 960:
        return "desktop"
    return "tablet"


# ---------- spec checks (shared/product-presets.json) ----------

def preset(pid) -> dict:
    p = PRESETS.get(pe.base(pid))
    if not p:
        raise KitError(f"preset: one of {', '.join(PRESETS)}.", "bad_input")
    return p


def _fps_max(pid: str) -> float | None:
    """The store's highest frame rate, when it requires one (App Store: 30)."""
    return next((r["max"] for r in pe.store_of(pid).get("rules", []) if r["field"] == "fps" and "max" in r and r["level"] == "error"), None)


def check_spec(pid: str, seconds: float, fps: float, width: int, height: int, want_fps: float | None = None) -> list[str]:
    """What breaks the preset's spec, in plain words ([] when it fits). want_fps: the render's frame rate (its encoding),
    else the preset's."""
    p = preset(pid)
    want = want_fps or p["fps"]
    top = _fps_max(pid)
    out = []
    if seconds < p["minSec"] - 1e-6 or seconds > p["maxSec"] + 1e-6:
        out.append(f"{p['label']} must be {p['minSec']}-{p['maxSec']} s long; this would be {seconds:.1f} s")
    if (top and fps > top + 1e-6) or abs(fps - want) > 1e-6:
        out.append(f"{p['label']} plays at {want:g} fps{f' (at most {top:g})' if top else ''}; this would be {fps:g} fps")
    if (width, height) != (p["width"], p["height"]):
        out.append(f"{p['label']} is {p['width']}x{p['height']}; this would be {width}x{height}")
    return out


def verify_report(pid: str, probe: dict, size_bytes: int, settings: dict | None = None) -> dict:
    """{"errors": [...], "warnings": [...], "measured": {...}}: the file's structure (codec, profile, level, pixels,
    stereo, size, length, picture size) and the store's rules (studio.product_encoding.check_file), in plain words."""
    p = preset(pid)
    enc = p["encode"]
    s = settings or pe.finish(pid, pe.defaults(pid))[0]
    measured = pe.measure(probe, size_bytes)
    streams = probe.get("streams") or []
    v = next((s for s in streams if s.get("codec_type") == "video"), None)
    a = next((s for s in streams if s.get("codec_type") == "audio"), None)
    if not v:
        return {"errors": ["the file has no picture"], "warnings": [], "measured": measured}
    num, _, den = str(v.get("avg_frame_rate") or v.get("r_frame_rate") or "0/1").partition("/")
    try:
        fps = float(num) / float(den or 1)
    except (ValueError, ZeroDivisionError):
        fps = 0.0
    try:  # the picture's own length: AAC priming can make the container a few milliseconds longer
        seconds = float(v.get("duration") or (probe.get("format") or {}).get("duration") or 0)
    except ValueError:
        seconds = 0.0
    out = check_spec(pid, round(seconds, 2), round(fps, 3), int(v.get("width") or 0), int(v.get("height") or 0), s["fps"])
    if v.get("codec_name") != "h264":
        out.append(f"the picture must be H.264 (it is {v.get('codec_name')})")
    if str(v.get("profile") or "").lower() not in ("high", "main", "constrained baseline", "baseline"):
        out.append(f"H.264 profile must be High or lower (it is {v.get('profile')})")
    level = s.get("level") or enc["level"]
    want = int(round(float(level) * 10))
    if int(v.get("level") or 0) > want:
        out.append(f"H.264 level must be {level} or lower (it is {int(v.get('level') or 0) / 10:g})")
    if v.get("pix_fmt") != "yuv420p":
        out.append(f"pixels must be yuv420p (they are {v.get('pix_fmt')})")
    if not a:
        out.append("the file needs a stereo sound track (a quiet one is fine)")
    else:
        if a.get("codec_name") != "aac" or int(a.get("channels") or 0) != 2:
            out.append(f"sound must be stereo AAC (it is {a.get('codec_name')}, {a.get('channels')} channels)")
        if int(a.get("sample_rate") or 0) not in (44100, 48000):
            out.append(f"sound must be 44.1 or 48 kHz (it is {a.get('sample_rate')} Hz)")
    if size_bytes > enc["maxMb"] * 1024 * 1024:
        out.append(f"the file must be at most {enc['maxMb']} MB (it is {size_bytes / 1024 / 1024:.0f} MB)")
    # The store's rules on the measured rates (a digitally silent track measures about 2 kbps against Apple's 256 kbps
    # AAC; the quiet bed about 253 kbps), and the frame rate the render was set to (once: check_spec said it already).
    errs, warns = pe.check_file(pid, measured, s)
    said_fps = any("fps" in x for x in out)
    out += [e["text"] for e in errs if not (e["field"] == "fps" and said_fps)]
    return {"errors": out, "warnings": [w["text"] for w in warns], "measured": measured}


# ---------- fetching a kit ----------

class _Hop(urllib.request.HTTPRedirectHandler):
    """Every redirect is checked like the first address: https, public, at most 5."""
    max_redirections = 5

    def redirect_request(self, req, fp, code, msg, headers, newurl):
        _public_https(newurl)
        return super().redirect_request(req, fp, code, msg, headers, newurl)


def _public_https(url: str) -> str:
    p = urllib.parse.urlsplit(url)
    if p.scheme != "https" or not p.hostname or len(url) > 4000:
        raise KitError("Kit links must start with https:// (or use a kit folder on this computer).", "bad_url")
    host = p.hostname.lower()
    if host == "localhost" or host.endswith((".local", ".internal", ".localhost")):
        raise KitError("That link points at this computer or this network; a kit link must be a public https address.", "bad_url")
    try:
        infos = socket.getaddrinfo(host, p.port or 443, proto=socket.IPPROTO_TCP)
    except OSError:
        raise KitError(f"Could not find {host}. Check the kit link, or your internet connection.", "unreachable", 502) from None
    for info in infos:
        ip = ipaddress.ip_address(info[4][0].split("%")[0])
        if not ip.is_global or ip.is_multicast or ip.is_reserved:  # not global: private, this computer, and a VPN's 100.64.0.0/10
            raise KitError("That link points at this computer or this network; a kit link must be a public https address.", "bad_url")
    return url


def _shown(url: str) -> str:
    """A link without its query or fragment (a signed link's token stays out of logs, errors and files)."""
    p = urllib.parse.urlsplit(url)
    return urllib.parse.urlunsplit((p.scheme, p.netloc, p.path, "", "")) if p.scheme else url


def _download(url: str, limit: int, what: str) -> bytes:
    from studio.providers.http import _tls, with_agent

    _public_https(url)
    opener = urllib.request.build_opener(_Hop, urllib.request.HTTPSHandler(context=_tls()))
    req = urllib.request.Request(url, headers=with_agent({"Accept": "*/*"}))
    try:
        with opener.open(req, timeout=60) as r:
            declared = r.headers.get("Content-Length")
            if declared and declared.isdigit() and int(declared) > limit:
                raise KitError(f"{what} is {int(declared) / 1024 / 1024:.0f} MB; at most {limit // 1024 // 1024} MB.", "too_big", 413)
            chunks, got = [], 0
            while True:
                c = r.read(1 << 16)
                if not c:
                    break
                got += len(c)
                if got > limit:
                    raise KitError(f"{what} is over {limit // 1024 // 1024} MB.", "too_big", 413)
                chunks.append(c)
            return b"".join(chunks)
    except urllib.error.HTTPError as err:
        hint = "" if err.code not in (400, 401, 403, 404, 410) else " Check the address." if what == "That page" else " The kit's links may have expired: export a fresh kit."
        raise KitError(f"{what} could not be downloaded ({err.code} from {_shown(url)}).{hint}", "download", 502) from None
    except (urllib.error.URLError, TimeoutError, socket.timeout, OSError) as err:
        if isinstance(err, KitError):
            raise
        reason = getattr(err, "reason", err)
        raise KitError(f"{what} could not be downloaded from {_shown(url)} ({str(reason)[:120]}).", "download", 502) from None


class _Source:
    """Where a kit's files come from: https links (relative ones against the manifest's link) or one folder here."""

    def __init__(self, kit_url: str | None = None, folder: Path | None = None, temp: bool = False):
        self.url, self.folder, self.temp = kit_url, folder.resolve() if folder else None, temp

    def read(self, ref: str, limit: int, what: str) -> bytes:
        if self.folder is not None:
            if re.match(r"^[a-z][a-z0-9+.-]*:", ref, re.I) or ref.startswith(("/", "\\")) or re.match(r"^[A-Za-z]:", ref):
                raise KitError(f"{what}: in a kit folder, files are named by their path inside the folder (got {ref[:80]}).")
            path = (self.folder / ref).resolve()
            if not path.is_relative_to(self.folder):
                raise KitError(f"{what}: {ref[:80]} is outside the kit folder.")
            if not path.is_file():
                raise KitError(f"{what}: {ref[:80]} is not in the kit folder.", "missing", 404)
            if path.stat().st_size > limit:
                raise KitError(f"{what} is over {limit // 1024 // 1024} MB.", "too_big", 413)
            return path.read_bytes()
        absolute = urllib.parse.urljoin(self.url or "", ref)
        return _download(absolute, limit, what)


def sniff(raw: bytes) -> str | None:
    """What the bytes are, from their first bytes (never from a name or a claimed type)."""
    if raw.startswith(b"\x89PNG\r\n\x1a\n"):
        return "image/png"
    if raw.startswith(b"\xff\xd8\xff"):
        return "image/jpeg"
    if raw[:4] == b"RIFF" and raw[8:12] == b"WEBP":
        return "image/webp"
    if raw[4:8] == b"ftyp":
        return "video/quicktime" if raw[8:10] == b"qt" else "video/mp4"
    if raw.startswith(b"\x1a\x45\xdf\xa3"):
        return "video/webm"
    if raw.startswith(b"wOF2"):
        return "font/woff2"
    if raw.startswith(b"wOFF"):
        return "font/woff"
    if raw.startswith((b"\x00\x01\x00\x00", b"true")):
        return "font/ttf"
    if raw.startswith(b"OTTO"):
        return "font/otf"
    return None


def _checked(raw: bytes, asset: dict, allowed: set[str], what: str) -> str:
    kind = sniff(raw)
    if kind not in allowed:
        raise KitError(f"{what} is not {' or '.join(sorted(t.split('/')[1].upper() for t in allowed))} (its bytes say {kind or 'something else'}).", "bad_file", 415)
    if asset.get("bytes") and asset["bytes"] != len(raw):
        raise KitError(f"{what} is {len(raw)} bytes; the kit says {asset['bytes']}. Export a fresh kit.", "bad_file", 422)
    if asset.get("sha256") and hashlib.sha256(raw).hexdigest() != asset["sha256"]:
        raise KitError(f"{what} does not match the kit's sha256. Export a fresh kit.", "bad_file", 422)
    return kind


def _clean_image(raw: bytes, dest: Path, what: str, max_side: int = MAX_SIDE) -> tuple[int, int]:
    """Re-save a picture as PNG: its pixels only (no metadata), the right way up."""
    from io import BytesIO

    from PIL import Image, ImageOps

    Image.MAX_IMAGE_PIXELS = MAX_PIXELS
    try:
        with Image.open(BytesIO(raw)) as im:
            if im.format not in ("PNG", "JPEG", "WEBP"):
                raise KitError(f"{what} is not a PNG, JPEG or WebP picture.", "bad_file", 415)
            w, h = im.size
            if w > max_side or h > max_side or w * h > MAX_PIXELS or w < 16 or h < 16:
                raise KitError(f"{what} is {w}x{h}; pictures may be at most {max_side} px a side and {MAX_PIXELS // 1_000_000} megapixels.", "too_big", 413)
            im = ImageOps.exif_transpose(im)
            im = im.convert("RGBA" if im.mode in ("RGBA", "LA", "P") else "RGB")
            dest.parent.mkdir(parents=True, exist_ok=True)
            im.save(dest, "PNG", optimize=False)
            return im.size
    except KitError:
        raise
    except Exception as err:  # Pillow's own errors for a broken or bomb-sized file
        raise KitError(f"{what} could not be read as a picture ({type(err).__name__}).", "bad_file", 415) from None


def _thumb(src: Path, dest: Path, width: int = 360) -> None:
    from PIL import Image

    with Image.open(src) as im:
        top = im.crop((0, 0, im.width, min(im.height, round(im.width * 2.4))))  # a long page: its first screens
        h = max(1, round(top.height * width / top.width))
        top.convert("RGB").resize((width, h)).save(dest, "JPEG", quality=82)


def _probe(path: Path) -> dict:
    r = subprocess.run([str(ffprobe_bin()), "-v", "error", "-protocol_whitelist", "file", "-show_streams", "-show_format", "-of", "json", str(path)],
                       capture_output=True, text=True, encoding="utf-8", errors="replace", timeout=60)
    try:
        return json.loads(r.stdout or "{}")
    except ValueError:
        return {}


def _clean_video(raw: bytes, dest: Path, poster: Path, trim: dict, what: str, longest: float = MAX_CLIP_SEC) -> dict:
    """A recording re-encoded for the composition: H.264 at 30 fps, even sizes, no sound, no metadata."""
    tmp = dest.with_suffix(".in")
    tmp.write_bytes(raw)
    try:
        info = _probe(tmp)
        v = next((s for s in info.get("streams") or [] if s.get("codec_type") == "video"), None)
        if not v:
            raise KitError(f"{what} has no picture ffprobe can read.", "bad_file", 415)
        w, h = int(v.get("width") or 0), int(v.get("height") or 0)
        try:
            dur = float((info.get("format") or {}).get("duration") or v.get("duration") or 0)
        except ValueError:
            dur = 0.0
        if not (16 <= w <= MAX_VIDEO_SIDE and 16 <= h <= MAX_VIDEO_SIDE):
            raise KitError(f"{what} is {w}x{h}; recordings may be at most {MAX_VIDEO_SIDE} px a side.", "too_big", 413)
        if dur <= 0.3 or dur > longest:
            raise KitError(f"{what} is {dur:.1f} s; recordings may be up to {longest:.0f} s.", "too_big", 413)
        t0 = min(trim.get("from") or 0.0, max(0.0, dur - 0.5))
        t1 = min(trim.get("to") or dur, dur)
        ff = str(ffmpeg_bin())
        cmd = [ff, "-y", "-v", "error", "-protocol_whitelist", "file", "-ss", f"{t0:.3f}", "-i", str(tmp), "-t", f"{max(0.5, t1 - t0):.3f}",
               "-map", "0:v:0", "-an", "-sn", "-dn", "-map_metadata", "-1",
               "-vf", f"fps=30,scale=trunc(iw/2)*2:trunc(ih/2)*2:out_range=tv:out_color_matrix=bt709,format=yuv420p,{BT709}",
               "-c:v", "libx264", "-preset", "veryfast", "-crf", "17", "-movflags", "+faststart", str(dest)]
        r = subprocess.run(cmd, capture_output=True, text=True, encoding="utf-8", errors="replace", timeout=60 * 10)
        if r.returncode != 0 or not dest.exists():
            raise KitError(f"{what} could not be re-encoded: {(r.stderr or '').strip().splitlines()[-1:] or ['ffmpeg failed']}", "bad_file", 415)
        subprocess.run([ff, "-y", "-v", "error", "-i", str(dest), "-frames:v", "1", "-vf", "scale=360:-2", "-q:v", "5", str(poster)],
                       capture_output=True, timeout=60)
        out = _probe(dest)
        ov = next((s for s in out.get("streams") or [] if s.get("codec_type") == "video"), {})
        try:
            seconds = float((out.get("format") or {}).get("duration") or 0)
        except ValueError:
            seconds = t1 - t0
        return {"width": int(ov.get("width") or w), "height": int(ov.get("height") or h), "seconds": round(seconds, 3)}
    finally:
        tmp.unlink(missing_ok=True)


def _from_store(url: str) -> tuple[_Source, dict, str]:
    try:
        return _Source(kit_url=url), applink.manifest(url, _download), _shown(url)
    except applink.LinkError as err:
        raise KitError(str(err), "no_app", 404) from None


def _from_web(url: str) -> tuple[_Source, dict, str]:
    """A web app: its own page, opened at phone size and photographed (scripts/film-web.mjs)."""
    folder = Path(tempfile.mkdtemp(prefix="lazycow-web-"))
    said = ""
    for _ in range(2):  # a slow first visit is common: once more before saying no
        try:
            r = subprocess.run([shutil.which("node") or "node", str(ROOT / "scripts" / "film-web.mjs"), url, str(folder)], cwd=ROOT, capture_output=True, text=True, encoding="utf-8", errors="replace",
                               timeout=100, creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0))
            said = (r.stderr or "").strip().splitlines()[-1][:300] if (r.stderr or "").strip() else ""
            if r.returncode == 0:
                got = json.loads((folder / "manifest.json").read_text(encoding="utf-8"))
                own: list[dict] = []
                for s in got["screens"]:  # a page that stays put however far it is scrolled gives one picture, not seven
                    if not any(pictures.same(folder / s["after"]["url"], folder / o["after"]["url"]) for o in own):
                        own.append(s)
                return _Source(folder=folder, temp=True), {**got, "screens": own}, _shown(url)
        except (OSError, ValueError, subprocess.SubprocessError):
            said = "That page took too long to open."
        if "sign-in" in said or "answered with" in said:
            break
    shutil.rmtree(folder, ignore_errors=True)
    raise KitError(said or "That page could not be filmed. Drop screenshots and screen recordings in instead.", "not_app", 422)


def _locate(req: dict) -> tuple[_Source, dict, str]:
    """The manifest and where its files come from, from {kitUrl} (https or file:) or {kitPath} (a folder or a .json)."""
    url = req.get("kitUrl")
    path = req.get("kitPath")
    if isinstance(url, str) and url.startswith("file:"):
        path, url = urllib.request.url2pathname(urllib.parse.urlsplit(url).path), None
    if isinstance(path, str) and path.strip():
        if on_network(path):
            raise KitError("Use a kit folder on this computer. For a network folder, give it a drive letter or a mount point first.", "bad_input")
        p = Path(path.strip()).expanduser()
        if p.is_dir():
            p = p / "manifest.json"
        if not p.is_file():
            raise KitError(f"No kit at {p}: a kit folder holds manifest.json beside its files.", "missing", 404)
        if p.stat().st_size > MAX_MANIFEST:
            raise KitError("The kit's manifest is over 1 MB.", "too_big", 413)
        raw = p.read_bytes()
        source, shown = _Source(folder=p.parent.resolve()), str(p)
    elif isinstance(url, str) and applink.parse(url):
        return _from_store(url.strip())
    elif isinstance(url, str) and url.strip():
        url = url.strip()
        raw = _download(url, applink.MAX_PAGE, "That page")
        if re.match(rb"(?:\xef\xbb\xbf)?(?:\s|<!--.*?-->|<\?xml.*?\?>)*<(?:!doctype\s+html|html)", raw[:20_000], re.I | re.S):
            # An app's own website: the one store page it links to is the app.
            store = applink.on_page(raw)
            if store:
                return _from_store(store)
            return _from_web(url)
        if len(raw) > MAX_MANIFEST:
            raise KitError("The kit's manifest is over 1 MB.", "too_big", 413)
        source, shown = _Source(kit_url=url), _shown(url)
    else:
        raise KitError("kitUrl: the release kit's https link (or a kit folder on this computer).", "bad_input")
    try:
        manifest = json.loads(raw.decode("utf-8-sig"))
    except (UnicodeDecodeError, ValueError):
        raise KitError("The kit's manifest is not valid JSON.") from None
    return source, manifest, shown


def fetch(req: dict, say=print) -> dict:
    """Check and download a kit into <data>/product/<name>/ (a kit of the same name is replaced)."""
    source, manifest, shown = _locate(req)
    try:
        return _fetch(req, source, manifest, shown, say)
    finally:
        if source.temp:
            shutil.rmtree(source.folder, ignore_errors=True)


def _fetch(req: dict, source: _Source, manifest: dict, shown: str, say) -> dict:
    kit = validate_manifest(manifest)
    at = applink.parse(source.url or "")  # the store page itself, also when a website led to it
    other = f"-{at['lang']}" if at and at["lang"] not in ("", "en") else ""  # the Japanese page's video stands beside the English one
    store_id = f"{at['store']}:{at['id']}" if at else ""
    if req.get("name"):
        name = kit_name(req["name"])
    else:
        name = kit_name(default_name(kit, room=36) + other)
        held = (_had(HOME / name).get("source") or {}).get("app", "")
        if store_id and held.split(":")[0] == at["store"] and held != store_id:  # another app of the same name
            name = kit_name(default_name(kit, _short_hash(store_id), 36) + other)
    if name in (req.get("busy") or []):
        raise KitError(f"A video of the kit {name} is rendering now; add this kit when it is done, or under another name.", "busy", 409)
    home = HOME / name
    home.mkdir(parents=True, exist_ok=True)
    for old in home.glob("files.new*"):  # left by a run that was cut off; a running one is younger than an hour
        if time.time() - old.stat().st_mtime > 3600:
            shutil.rmtree(old, ignore_errors=True)
    files = Path(tempfile.mkdtemp(prefix="files.new-", dir=home))  # its own, so two adds of one app cannot spoil each other
    total = 0

    def get(asset: dict, limit: int, allowed: set[str], what: str) -> tuple[bytes, str]:
        nonlocal total
        raw = source.read(asset["url"], limit, what)
        total += len(raw)
        if total > MAX_TOTAL:
            raise KitError(f"The kit is over {MAX_TOTAL // 1024 // 1024} MB in all.", "too_big", 413)
        return raw, _checked(raw, asset, allowed, what)

    steps = len(kit["screens"]) + len(kit["recordings"]) + 1
    n = 0
    try:
        for s in kit["screens"]:
            n += 1
            say(f"PROGRESS {n}/{steps} screen {s['id']}", flush=True)
            for side in ("before", "after"):
                if not s[side]:
                    continue
                raw, _ = get(s[side], MAX_IMAGE, IMAGE_TYPES, f"Screen {s['id']} ({side})")
                dest = files / f"s-{s['id']}-{side}.png"
                w, h = _clean_image(raw, dest, f"Screen {s['id']} ({side})")
                _thumb(dest, files / f"s-{s['id']}-{side}.thumb.jpg")
                s[side] = {"file": dest.name, "thumb": f"s-{s['id']}-{side}.thumb.jpg", "width": w, "height": h}
        for r in kit["recordings"]:
            n += 1
            say(f"PROGRESS {n}/{steps} recording {r['id']}", flush=True)
            raw, _ = get(r["file"], MAX_VIDEO, VIDEO_TYPES, f"Recording {r['id']}")
            meta = _clean_video(raw, files / f"r-{r['id']}.mp4", files / f"r-{r['id']}.thumb.jpg", r["trim"], f"Recording {r['id']}")
            r["file"] = {"file": f"r-{r['id']}.mp4", "thumb": f"r-{r['id']}.thumb.jpg", **meta}
        b = kit["brand"]
        if b["logo"]:
            raw, _ = get(b["logo"], MAX_LOGO, IMAGE_TYPES, "The logo")
            w, h = _clean_image(raw, files / "logo.png", "The logo", max_side=4096)
            b["logo"] = {"file": "logo.png", "width": w, "height": h}
        if b["font"]["file"]:
            raw, kind = get(b["font"]["file"], MAX_FONT, FONT_TYPES, "The brand font")
            ext = {"font/woff2": ".woff2", "font/woff": ".woff", "font/ttf": ".ttf", "font/otf": ".otf"}[kind]
            (files / f"brand-font{ext}").write_bytes(raw)
            b["font"]["file"] = {"file": f"brand-font{ext}"}
    except Exception:
        shutil.rmtree(files, ignore_errors=True)
        raise
    if any(s["art"] for s in kit["screens"]) and not kit["brand"]["colors"]:
        kit["brand"]["colors"] = art_colors([files / s["after"]["file"] for s in kit["screens"] if s["art"]])
    old = home / "files"
    if any(s["art"] for s in kit["screens"]):
        _keep_own(home, files, kit, store_id)
    stories = _keep_stories(home, files, kit, store_id)
    shutil.rmtree(old, ignore_errors=True)
    files.rename(old)
    _shelve(home)  # made from the kit this one replaces: never shown as current
    shutil.rmtree(home / "renders", ignore_errors=True)
    kit["name"] = name
    if (kept := _had(home).get("film")) and "film" not in kit:  # the person's sound and look stay when the pictures are new
        kit["film"] = {k: v for k, v in kept.items() if k != "direction"}
    kit["source"] = {"from": shown, "fetched": datetime.now().isoformat(timespec="seconds"), "bytes": total, **({"app": store_id} if store_id else {})}
    if stories:
        kit["stories"] = stories
    _keep_mushi(kit, _had(home))
    (home / "kit.json").write_text(json.dumps(kit, ensure_ascii=False, indent=2), encoding="utf-8")
    say(f"PROGRESS {steps}/{steps} kit ready", flush=True)
    return kit_view(name)


# ---------- a kit from the person's own files, and its words ----------

def art_colors(paths: list[Path]) -> dict:
    """The colour the store pictures share along their edges, as the video's background, so they sit on it with no seam.
    {} when they share none."""
    from collections import Counter

    from PIL import Image

    votes: Counter = Counter()
    for p in paths:
        with Image.open(p) as im:
            im = im.convert("RGB")
            w, h = im.size
            edge = [im.getpixel((x, y)) for x in (2, w - 3) for y in range(2, h // 2, max(1, h // 60))] + [im.getpixel((x, 2)) for x in range(2, w - 2, max(1, w // 40))]
        flat = Counter(tuple(c // 6 for c in px) for px in edge)
        top, n = flat.most_common(1)[0]
        if n >= 0.7 * len(edge):
            votes[tuple(sorted(px for px in edge if tuple(c // 6 for c in px) == top)[n // 2])] += 1
    if not votes:
        return {}
    near = lambda a, b: max(abs(x - y) for x, y in zip(a, b)) <= 10  # noqa: E731
    best = max(votes, key=lambda c: sum(n for o, n in votes.items() if near(c, o)))
    if sum(n for o, n in votes.items() if near(best, o)) * 2 < len(paths):
        return {}
    bg = "#%02x%02x%02x" % best
    ink = "#ffffff" if contrast("#ffffff", bg) >= contrast("#14121a", bg) else "#14121a"
    return {"background": bg, "text": ink, "primary": ink, "accent": ink}


def _square(path: Path) -> bool:
    from PIL import Image

    try:
        with Image.open(path) as im:
            return im.width == im.height <= 1024
    except (OSError, ValueError, Image.DecompressionBombError):
        return False  # what is wrong with it is said when it is read in full


def _own_viewport(w: int, h: int) -> dict:
    dev = infer_device(w, h)
    vw = {"phone": 390, "tablet": 820, "desktop": 1440}[dev]
    return {"width": vw, "height": max(100, min(8000, round(vw * h / w))), "device": dev, "platform": ""}


def add_files(req: dict, say=print) -> dict:
    """Screenshots and screen recordings from this computer, into a new kit or one there is. {files: [path], labels: [the
    files' own names], app, tagline, name}. An exactly square picture of at most 1024 px is the app's icon: no screen is. The files are copied and
    cleaned; the originals are never touched."""
    paths = [Path(str(p)).expanduser() for p in (req.get("files") or [])]
    if not paths:
        raise KitError("files: the screenshots (PNG, JPEG, WebP) or screen recordings (MP4, MOV, WebM) to use.", "bad_input")
    labels = req.get("labels") or []
    named = _text(req.get("app"), 60)
    if req.get("name") and (HOME / kit_name(req["name"]) / "kit.json").is_file():
        kit = load_kit(req["name"])
    else:
        if not named:
            raise KitError("app: what is the app called?", "bad_input")
        kit = validate_manifest({"schema": SCHEMA, "version": MAJOR, "app": {"name": named, "tagline": req.get("tagline") or ""},
                                 "screens": [{"id": "x", "viewport": {"width": 390, "height": 844}, "after": {"url": "x"}}]})
        kit["screens"], kit["warnings"] = [], []
        kit["name"] = kit_name(req["name"]) if req.get("name") else default_name(kit)
        if (HOME / kit["name"] / "kit.json").is_file():
            kit = load_kit(kit["name"])
        else:
            _keep_mushi(kit)
    name = kit["name"]
    if name in (req.get("busy") or []):
        raise KitError(f"A video of {kit['app']['name']} is rendering now; add these when it is done.", "busy", 409)
    files = HOME / name / "files"
    files.mkdir(parents=True, exist_ok=True)
    taken = {x["id"] for x in kit["screens"] + kit["recordings"]}
    had, aside = set(taken), bool(req.get("storyOnly"))
    for i, p in enumerate(paths):
        shown = _text(labels[i] if i < len(labels) and labels[i] else p.name, 80)
        if not p.is_file():
            raise KitError(f"{shown} is not on this computer.", "missing", 404)
        with p.open("rb") as f:
            kind = sniff(f.read(64))
        if kind not in IMAGE_TYPES | VIDEO_TYPES:
            raise KitError(f"{shown} is not a picture (PNG, JPEG, WebP) or a video (MP4, MOV, WebM).", "bad_file", 415)
        film = kind in VIDEO_TYPES
        if p.stat().st_size > (MAX_VIDEO if film else MAX_IMAGE):
            raise KitError(f"{shown} is over {(MAX_VIDEO if film else MAX_IMAGE) // 1024 // 1024} MB.", "too_big", 413)
        if not film and _square(p):
            say(f"PROGRESS {i + 1}/{len(paths)} icon", flush=True)
            w, h = _clean_image(p.read_bytes(), files / "logo.png", shown, max_side=1024)
            kit["brand"]["logo"] = {"file": "logo.png", "width": w, "height": h}
            continue
        if len(kit["recordings"] if film else kit["screens"]) >= (MAX_RECORDINGS if film else MAX_SCREENS):
            raise KitError(f"At most {MAX_SCREENS} pictures and {MAX_RECORDINGS} recordings.", "too_many", 413)
        base = re.sub(r"[^a-z0-9]+", "-", Path(shown).stem.lower()).strip("-")[:32].strip("-") or ("recording" if film else "screen")
        ident, n = base, 2
        while ident in taken:
            ident, n = f"{base}-{n}", n + 1
        taken.add(ident)
        say(f"PROGRESS {i + 1}/{len(paths)} {ident}", flush=True)
        raw = p.read_bytes()
        if film:
            meta = _clean_video(raw, files / f"r-{ident}.mp4", files / f"r-{ident}.thumb.jpg", {"from": 0.0, "to": MAX_OWN_SEC}, shown, longest=30 * 60.0)
            kit["recordings"].append({"id": ident, "surface": "", "viewport": _own_viewport(meta["width"], meta["height"]), "caption": "", "trim": {"from": 0.0, "to": None},
                                      "file": {"file": f"r-{ident}.mp4", "thumb": f"r-{ident}.thumb.jpg", **meta}})
        else:
            w, h = _clean_image(raw, files / f"s-{ident}-after.png", shown)
            _thumb(files / f"s-{ident}-after.png", files / f"s-{ident}-after.thumb.jpg")
            kit["screens"].append({"id": ident, "surface": "", "viewport": _own_viewport(w, h), "before": None, "art": False, "caption": "", "focus": {"x": 0.5, "y": 0.35},
                                   "after": {"file": f"s-{ident}-after.png", "thumb": f"s-{ident}-after.thumb.jpg", "width": w, "height": h}})
    kit.setdefault("source", {"from": "", "fetched": datetime.now().isoformat(timespec="seconds"), "bytes": 0})
    if aside and had:  # for a story only: the videos there are do not change
        for x in kit["screens"] + kit["recordings"]:
            if x["id"] not in had:
                x["storyOnly"] = True
        _write_kit(kit)
        return kit_view(name)
    return _save_kit(kit)


def _keep_mushi(kit: dict, *had: dict) -> None:
    """An app that is connected to Mushi already stays so: a new release or new pictures need no new code. Another app
    under the same folder name starts without. Where only the name says that it is the same app, nothing is sent by itself."""
    kit.pop("mushi", None)
    linked = [(k["mushi"], same_app(k, kit)) for k in [*had, *kits()] if k.get("mushi")]
    if link := next((m for m, same in linked if same == "sure"), None):
        kit["mushi"] = link
    elif link := next((m for m, same in linked if same), None):
        kit["mushi"] = {**link, "auto": False, "sent": {}}


def kits() -> list[dict]:
    """Every kit in this project, the one changed last first."""
    return [k for f in sorted(HOME.glob("*/kit.json"), key=lambda f: -f.stat().st_mtime) if (k := _had(f.parent)).get("app")]


def same_app(a: dict, b: dict) -> str:
    """Whether two kits are of one app: "sure" (the same store page or website, or one name with nothing else known of
    either), "maybe" (the same name, in the other store or on a website: another maker's app may have it too) or ""."""
    ids = [str((k.get("source") or {}).get("app") or "").split(":") for k in (a, b)]  # "app-store:123"
    if ids[0][0] and ids[0][0] == ids[1][0]:
        return "sure" if ids[0] == ids[1] else ""
    names, hosts = ([unicodedata.normalize("NFKC", str((k.get("app") or {}).get(x) or "")).strip().casefold() for k in (a, b)] for x in ("name", "host"))
    if all(hosts):
        return "sure" if hosts[0] == hosts[1] and names[0] == names[1] else ""
    if not names[0] or names[0] != names[1]:
        return ""
    return "maybe" if any(hosts) or ids[0][0] or ids[1][0] else "sure"


def _had(home: Path) -> dict:
    try:
        return json.loads((home / "kit.json").read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return {}


def _keep_own(home: Path, files: Path, kit: dict, store_id: str = "") -> None:
    """A store page read again brings new store pictures. What the person did stays: the screenshots and recordings they
    added, the words they changed, and the store pictures they took out. Another app under this name starts clean."""
    had = _had(home)
    was = (had.get("source") or {}).get("app", "")
    if not had or (was and store_id and was.split(":")[0] == store_id.split(":")[0] and was != store_id):
        return
    mine = had.get("edited") or {}
    for key, box, field in (("app", "app", "name"), ("tagline", "app", "tagline"), ("cta", "brand", "cta")):
        if key in mine:
            kit[box][field] = mine[key]
    out = set(mine.get("removed") or [])
    stay = [s for s in kit["screens"] if not (s["art"] and _file_hash(files / s["after"]["file"]) in out)]
    kit["screens"] = stay or kit["screens"]
    if mine:
        kit["edited"] = mine
    for key, prefix in (("screens", "s-"), ("recordings", "r-")):
        for x in had.get(key) or []:
            got = [f for f in (home / "files").glob(f"{prefix}{x['id']}[-.]*") if f.is_file()]
            if x.get("art") or not got or x["id"] in {y["id"] for y in kit[key]}:
                continue
            for f in got:
                shutil.copy2(f, files / f.name)
            kit[key].append(x)


def _keep_stories(home: Path, files: Path, kit: dict, store_id: str = "") -> list[dict]:
    """The films told scene by scene stay when the kit is read again, each with every picture it shows: one the new kit
    does not have is carried over, for the stories only. Another app under this name starts without."""
    had = _had(home)
    a, b = str((had.get("source") or {}).get("app") or ""), store_id
    hosts = [str((k.get("app") or {}).get("host") or "").casefold() for k in (had, kit)]
    if not had.get("stories") or (a and b and a != b and a.split(":")[0] == b.split(":")[0]) or (all(hosts) and hosts[0] != hosts[1]):
        return []
    shown = {x for s in had["stories"] for c in s["scenes"] for x in (c.get("pic"), c.get("to")) if x}
    here = {x["id"] for x in kit["screens"] + kit["recordings"]}
    for key, sides in (("screens", ("before", "after")), ("recordings", ("file",))):
        for x in had.get(key) or []:
            names = [n for side in sides for n in ((x.get(side) or {}).get("file"), (x.get(side) or {}).get("thumb")) if n]
            if x["id"] not in shown or x["id"] in here or not all((home / "files" / n).is_file() for n in names):
                continue
            for n in names:
                shutil.copy2(home / "files" / n, files / n)
            kit[key].append({**x, "storyOnly": True})
    kept = [s for s in had["stories"] if not film_story.check(kit, [s])[1]]
    for s in had["stories"]:
        if s not in kept:
            print(f"WARN the video {s.get('title') or s['id']} was left out: a picture it shows is gone", flush=True)
    return kept


def _file_hash(path: Path) -> str:
    try:
        return hashlib.sha256(path.read_bytes()).hexdigest()[:16]
    except OSError:
        return ""


VERSIONS_KEPT = 5  # earlier videos of one format; older ones are removed, the newest first to stay
_VERSION = re.compile(r"[a-z0-9-]{1,64}~\d{14}")


def versions(name: str) -> list[dict]:
    """The earlier videos of an app, newest first: every new take keeps the one before it, to compare."""
    out = []
    for f in (HOME / name / "versions").glob("*.json"):
        try:
            if f.with_suffix(".mp4").is_file():
                out.append({**json.loads(f.read_text(encoding="utf-8")), "id": f.stem})
        except (OSError, ValueError):
            continue
    return sorted(out, key=lambda v: str(v.get("made")), reverse=True)


def _shelve(home: Path, only: str = "") -> None:
    """Move the finished videos (or one format's) out of the way of a new one instead of deleting them."""
    shelf = home / "versions"
    for res in sorted((home / "renders").glob("*.json")):
        pid, mp4 = res.stem, res.with_suffix(".mp4")
        if pe.base(pid) not in PRESETS or (only and pid != only) or not mp4.is_file():
            continue
        try:
            r = json.loads(res.read_text(encoding="utf-8"))
            stamp = re.sub(r"\D", "", str(r.get("made")))[:14].ljust(14, "0")
            shelf.mkdir(exist_ok=True)
            mp4.replace(shelf / f"{pid}~{stamp}.mp4")
            keep = {k: r.get(k) for k in ("preset", "seconds", "width", "height", "bytes", "made", "ok", "film")}
            (shelf / f"{pid}~{stamp}.json").write_text(json.dumps(keep, ensure_ascii=False), encoding="utf-8")
            res.unlink()
        except (OSError, ValueError) as err:  # open in a player: it stays where it is and is written over
            print(f"WARN the earlier video of {pid} could not be kept ({err})", flush=True)
    for pid in {v["preset"] for v in versions(home.name)}:
        for v in [x for x in versions(home.name) if x["preset"] == pid][VERSIONS_KEPT:]:
            for ext in (".mp4", ".json"):
                (shelf / f"{v['id']}{ext}").unlink(missing_ok=True)


def drop_version(req: dict) -> dict:
    """Delete one earlier video: {name, version}."""
    kit, vid = load_kit(str(req.get("name") or "")), str(req.get("version") or "")
    if not _VERSION.fullmatch(vid) or not (HOME / kit["name"] / "versions" / f"{vid}.mp4").is_file():
        raise KitError("There is no such earlier video.", "not_found", 404)
    for ext in (".mp4", ".json"):
        (HOME / kit["name"] / "versions" / f"{vid}{ext}").unlink(missing_ok=True)
    return kit_view(kit["name"])


def _write_kit(kit: dict) -> None:
    f = HOME / kit["name"] / "kit.json"
    tmp = f.with_suffix(".tmp")
    tmp.write_text(json.dumps(kit, ensure_ascii=False, indent=2), encoding="utf-8")
    tmp.replace(f)


def _save_kit(kit: dict) -> dict:
    home = HOME / kit["name"]
    _shelve(home)  # made from the kit as it was: kept as earlier videos
    shutil.rmtree(home / "renders", ignore_errors=True)
    (home / "kit.json").write_text(json.dumps(kit, ensure_ascii=False, indent=2), encoding="utf-8")
    return kit_view(kit["name"])


def _lang(kit: dict) -> str:
    return ((kit.get("film") or {}).get("direction") or {}).get("lang") or film.language(kit, [])


def _edit_film(kit: dict, want) -> None:
    """How the film looks and sounds, changed part by part (what is not named stays): {take: "next" or a number, length,
    look: {part: value or "auto"}, music, musicVolume, effects, voice: {kind, id, speed, volume}}."""
    if not isinstance(want, dict):
        raise KitError("film must be an object: take, length, look, music, musicVolume, effects, voice.", "bad_input")
    had, f = film_settings(kit), dict(kit.get("film") or {})
    wrong: list[str] = [f"film.{k} is not a setting" for k in want if k not in ("take", "length", "look", "music", "musicVolume", "effects", "voice")]

    def one_of(key: str, v, allowed) -> object:
        if v not in allowed:
            wrong.append(f"film.{key} must be one of {', '.join(allowed)}")
        return v

    def number(key: str, v, lo: float, hi: float) -> float:
        if isinstance(v, bool) or not isinstance(v, (int, float)) or not lo <= v <= hi:
            wrong.append(f"film.{key} must be a number from {lo:g} to {hi:g}")
            return lo
        return round(float(v), 2)

    look = dict(had["look"])
    if "look" in want:
        good, bad = film.check_direction(want["look"])
        wrong += [f"film.{b}" for b in bad]
        look = {k: v for k, v in {**look, **good}.items() if (want["look"] if isinstance(want["look"], dict) else {}).get(k, v) not in (None, "", "auto")}
    take = had["take"]
    if want.get("take") == "next":
        take += 1
    elif "take" in want:
        take = int(number("take", want["take"], 0, 9999))
    sound = {**had["sound"], "voice": dict(had["sound"]["voice"])}
    if "music" in want:
        sound["music"] = str(want["music"] or "off")
        if sound["music"] not in ("auto", "off") and sound["music"] not in {m["id"] for m in pe.view()["music"]}:
            wrong.append("film.music must be auto (made for this film), off, or the id of a track in the audio library")
    if "musicVolume" in want:
        sound["musicVolume"] = number("musicVolume", want["musicVolume"], 0.1, 1)
    if "effects" in want:
        sound["effects"] = one_of("effects", want["effects"], ("full", "soft", "off"))
    if "voice" in want:
        v = want["voice"] if isinstance(want["voice"], dict) else {"kind": want["voice"]}
        if "kind" in v:
            sound["voice"]["kind"] = one_of("voice.kind", v["kind"], ("off", "computer", "own"))
        if "id" in v:
            sound["voice"]["id"] = str(v["id"] or "")[:300]
        if sound["voice"]["kind"] == "computer" and had["sound"]["voice"]["kind"] != "computer" and not sound["voice"]["id"]:
            sound["voice"]["id"] = voice.liked().get(_lang(kit), "")  # the project's own voice, also one that costs: only here, where a voice is switched on
        elif (sound["voice"]["kind"], sound["voice"]["id"]) != (had["sound"]["voice"]["kind"], had["sound"]["voice"]["id"]):
            f["voiceAt"] = datetime.now(timezone.utc).isoformat(timespec="seconds")  # a voice picked in Mushi before this does not take its place
        if "say" in v:  # how this app's names are said: {word: reading}
            sound["voice"]["say"] = reading.own(v["say"])
        for k, lo, hi in (("speed", 0.6, 1.6), ("volume", 0.2, 1.5)):
            if k in v:
                sound["voice"][k] = number(f"voice.{k}", v[k], lo, hi)
    length = one_of("length", want["length"], tuple(film.LENGTHS)) if "length" in want else had["length"]
    if wrong:
        raise KitError(". ".join(wrong) + ".", "bad_input")
    now = {"take": take, "length": length, "look": look, "sound": sound}
    if {k: had[k] for k in now} == now:
        return  # nothing changed: the finished videos stay as they are
    if f.get("direction") and take != had["take"]:
        f["past"] = [f["direction"], *(f.get("past") or [])][:6]
    kit["film"] = {**f, **now}


def keep_voice(req: dict) -> dict:
    """The person's own recording of one line the film says: {name, line, file}; without file, the recording is removed."""
    kit, line = load_kit(str(req.get("name") or "")), " ".join(str(req.get("line") or "").split())
    folder = HOME / kit["name"] / "voice"
    if not line or len(line) > 400:
        raise KitError("line: the words this recording says, as the plan lists them.", "bad_input")
    if req.get("file"):
        try:
            voice.keep(folder, line, Path(str(req["file"])))
        except (ValueError, OSError, subprocess.SubprocessError) as err:
            raise KitError(str(err) if isinstance(err, ValueError) else "That recording could not be read. Try again.", "bad_input", 422) from None
    else:
        (folder / f"own-{voice.key(line)}.wav").unlink(missing_ok=True)
    return {"line": line, "recorded": bool(req.get("file")), "id": voice.key(line)}


def plan_view(req: dict) -> dict:
    """The plan of one format as the page and the tools see it, with the lines a voice would read."""
    kit = load_kit(str(req.get("name") or ""))
    if req.get("film") is not None:
        _edit_film(kit, req["film"])  # only for this answer: nothing is saved
    pl = plan(kit, str(req.get("preset") or ""), _fps(req.get("fps")))
    if pl.get("film"):
        lines = said_lines(pl)
        got = voice.own(HOME / kit["name"] / "voice", lines)
        pl["names"] = reading.names(lines, pl["film"]["lang"], film_settings(kit)["sound"]["voice"]["say"])
        pl["voiceLines"] = [{"id": voice.key(x), "line": x, "recorded": x in got, "seconds": got[x]["seconds"] if x in got else None} for x in lines]
    return pl


def edit_kit(req: dict) -> dict:
    """What the video says, shows and sounds like: {name, app, tagline, cta, captions: {id: line}, remove: [id], film}."""
    kit = load_kit(str(req.get("name") or ""))
    if kit["name"] in (req.get("busy") or []):
        raise KitError(f"A video of {kit['app']['name']} is rendering now; change it when it is done.", "busy", 409)
    before = json.dumps(kit, sort_keys=True)
    mine = dict(kit.get("edited") or {})  # what the person set themselves: kept when the store page is read again
    for key, box, field, limit in (("app", "app", "name", 60), ("tagline", "app", "tagline", 90), ("cta", "brand", "cta", 40)):
        if key not in req:
            continue
        said = _text(req[key], limit)
        if (said or key != "app") and said != (kit[box].get(field) or ""):
            kit[box][field] = mine[key] = said
    captions = req.get("captions") if isinstance(req.get("captions"), dict) else {}
    remove = set(map(str, req.get("remove") or [])) if isinstance(req.get("remove"), list) else set()
    if req.get("film") is not None:
        _edit_film(kit, req["film"])
    known = {x["id"] for x in kit["screens"] + kit["recordings"]}
    aside = req.get("storyOnly") if isinstance(req.get("storyOnly"), dict) else {}
    unknown = sorted((set(captions) | remove | set(aside)) - known)
    if unknown:
        raise KitError(f"Not in this kit: {', '.join(unknown[:5])}.", "bad_input")
    if known and not known - remove:
        raise KitError("A video needs at least one picture or recording.", "bad_input")
    for x in kit["screens"] + kit["recordings"]:
        if x["id"] in captions:
            x["caption"] = _text(captions[x["id"]], CAPTION_MAX)
        if x["id"] in aside:  # seen in a story only, not in the short intro
            x["storyOnly"] = bool(aside[x["id"]])
    gone = [_file_hash(HOME / kit["name"] / "files" / x["after"]["file"]) for x in kit["screens"] if x["id"] in remove and x.get("art") and x.get("after")]
    if gone:
        mine["removed"] = sorted({*(mine.get("removed") or []), *filter(None, gone)})
    if mine:
        kit["edited"] = mine
    kit["screens"] = [x for x in kit["screens"] if x["id"] not in remove]
    kit["recordings"] = [x for x in kit["recordings"] if x["id"] not in remove]
    was = {s["id"] for s in kit.get("stories") or []}
    if remove and req.get("stories") is None:
        for s in kit.get("stories") or []:
            for n, c in enumerate(s["scenes"], 1):
                if used := remove & {c.get("pic"), c.get("to")}:
                    raise KitError(f"{sorted(used)[0]} is shown in the video {s.get('title') or s['id']}, scene {n}. Give that scene another picture first.", "bad_input")
    if req.get("stories") is not None or remove:
        kit["stories"], wrong = film_story.check(kit, req["stories"] if req.get("stories") is not None else kit.get("stories") or [])
        if wrong:
            raise KitError(". ".join(wrong[:6]) + ".", "bad_input")
        for sid in was - {s["id"] for s in kit["stories"]}:  # its videos move to the earlier ones: never shown as a new story's
            for pid in PRESETS:
                _shelve(HOME / kit["name"], f"{pid}--{sid}")
    after = json.dumps(kit, sort_keys=True)
    if after == before:
        return kit_view(kit["name"])
    still = {"film": None, "stories": None}
    if json.dumps({**kit, **still}, sort_keys=True) == json.dumps({**json.loads(before), **still}, sort_keys=True):
        _write_kit(kit)  # another look or sound: the videos made so far still say what is true
        return kit_view(kit["name"])
    return _save_kit(kit)


# ---------- reading kits ----------

def load_kit(name: str) -> dict:
    name = kit_name(name)
    try:
        return json.loads((HOME / name / "kit.json").read_text(encoding="utf-8"))
    except (OSError, ValueError):
        raise KitError(f"There is no product kit called {name}. Add it first (kitUrl).", "not_found", 404) from None


def _board(props: Path) -> dict | None:
    """The shots a finished film was made of, for the row of frames under it."""
    try:
        pl = json.loads(props.read_text(encoding="utf-8"))
        return {"preset": {k: pl["preset"][k] for k in ("width", "height", "fps", "orientation")}, "app": pl["app"], "logo": bool(pl.get("logo")),
                "film": {"lang": pl["film"]["lang"], "shots": [{k: s.get(k) for k in ("stage", "from", "dur", "lines", "paint", "pics")} for s in pl["film"]["shots"]]}}
    except (OSError, ValueError, KeyError, TypeError):
        return None


def films(kit: dict) -> list[str]:
    """Every film this app can have: the short intro in each format, and each story in the formats that are not a store's own."""
    return [*PRESETS, *(f"{pid}--{s['id']}" for s in kit.get("stories") or [] for pid, p in PRESETS.items() if p["frame"] != "none")]


def kit_view(name: str) -> dict:
    kit = load_kit(name)
    renders = {}
    for pid in films(kit):
        res = HOME / name / "renders" / f"{pid}.json"
        if res.is_file():
            try:
                renders[pid] = json.loads(res.read_text(encoding="utf-8"))
                if renders[pid].get("film"):
                    renders[pid]["board"] = _board(HOME / name / "renders" / f"{pid}-props.json")
            except ValueError:
                pass
    fits = {}
    for pid in films(kit):
        try:
            pl = plan(kit, pid)
            fits[pid] = {"ok": True, "seconds": pl["seconds"], "scenes": len(pl["scenes"]), "warnings": pl["warnings"]}
        except KitError as err:
            fits[pid] = {"ok": False, "why": str(err)}
    lang = _lang(kit)
    looks = _film_looks(kit) if any(s.get("art") for s in kit["screens"]) else {}
    reads = {x: film.spoken(film.mend(lk["headline"], kit["app"].get("about") or ""), lang) for x, lk in looks.items() if lk["headline"]}
    return {**kit, "folder": str(HOME / name / "files"), "renders": renders, "fits": fits, "versions": versions(name), "reads": reads,
            "filmSettings": film_settings(kit), "filmChoices": {"voices": voice.voices(lang, paid=True), "liked": voice.liked().get(lang, ""), "paid": paid_voice.services(lang), "natural": natural_voice.status(), "engines": voice_models.status(), "lang": lang, **film.choices(lang)}}


def list_kits() -> list[dict]:
    out = []
    if not HOME.is_dir():
        return out
    for d in sorted(HOME.iterdir(), key=lambda p: p.stat().st_mtime, reverse=True):
        try:
            kit = json.loads((d / "kit.json").read_text(encoding="utf-8"))
        except (OSError, ValueError):
            continue
        rendered = sorted(p.stem for p in (d / "renders").glob("*.json") if pe.base(p.stem) in PRESETS and not p.stem.endswith(("-props", "-encoding"))) if (d / "renders").is_dir() else []
        def small(pic: dict) -> str:  # an app from an older file may have no small copy: one stopped this whole list
            return pic.get("thumb") or pic["file"]

        thumb = next((small(s["after"]) for s in kit.get("screens", []) if s.get("after")), None) \
            or next((small(r["file"]) for r in kit.get("recordings", [])), None)
        out.append({"name": d.name, "app": kit["app"]["name"], "tagline": kit["app"].get("tagline", ""), "version": kit.get("release", {}).get("version", ""), "screens": len(kit.get("screens", [])),
                    "recordings": len(kit.get("recordings", [])), "rendered": rendered, "thumb": thumb, "logo": "logo.png" if (kit.get("brand") or {}).get("logo") else None,
                    "pics": [{"id": s["id"], "thumb": small(s["after"])} for s in kit.get("screens", []) if s.get("after")], "fetched": kit.get("source", {}).get("fetched"), "mushi": bool(kit.get("mushi"))})
    return out


# ---------- the timeline ----------

def _lum(hex_color: str) -> float:
    rgb = [int(hex_color[i:i + 2], 16) / 255 for i in (1, 3, 5)]
    lin = [c / 12.92 if c <= 0.03928 else ((c + 0.055) / 1.055) ** 2.4 for c in rgb]
    return 0.2126 * lin[0] + 0.7152 * lin[1] + 0.0722 * lin[2]


def contrast(a: str, b: str) -> float:
    la, lb = sorted((_lum(a), _lum(b)), reverse=True)
    return (la + 0.05) / (lb + 0.05)


def palette(kit: dict) -> dict:
    """The kit's colours, with words that stay readable: text that is too close to the background turns white or ink."""
    c = {**DEFAULT_BRAND, **(kit.get("brand", {}).get("colors") or {})}
    if "accent" not in (kit.get("brand", {}).get("colors") or {}) and "primary" in (kit.get("brand", {}).get("colors") or {}):
        c["accent"] = c["primary"]
    if contrast(c["text"], c["background"]) < 4.5:
        c["text"] = "#ffffff" if contrast("#ffffff", c["background"]) >= contrast("#111111", c["background"]) else "#111111"
    # Words on the accent (the end card's call to action).
    c["onAccent"] = "#ffffff" if contrast("#ffffff", c["accent"]) >= contrast("#111111", c["accent"]) else "#111111"
    return c


def fonts(kit: dict, base: str) -> tuple[str, list[dict]]:
    """The family to set the words in, and the faces the composition loads first."""
    faces = [{"family": DEFAULT_FAMILY, "src": "fonts/DMSans.ttf", "weight": "100 1000", "style": "normal"}]
    faces += [{"family": CJK_FAMILY, "src": f"fonts/{f}", "weight": w, "style": s} for f, w, s in BUNDLED[CJK_FAMILY]]
    font = kit.get("brand", {}).get("font") or {}
    if isinstance(font.get("file"), dict) and font["file"].get("file"):
        faces.insert(0, {"family": KIT_FAMILY, "src": f"{base}/{font['file']['file']}", "weight": "100 900", "style": "normal"})
        return KIT_FAMILY, faces
    fam = font.get("family") or ""
    if fam in BUNDLED and fam not in (DEFAULT_FAMILY, CJK_FAMILY):
        faces[:0] = [{"family": fam, "src": f"fonts/{f}", "weight": w, "style": s} for f, w, s in BUNDLED[fam]]
        return fam, faces
    return (fam if fam in BUNDLED else DEFAULT_FAMILY), faces


def _aspect_ok(w: int, h: int, cw: int, ch: int) -> bool:
    """Close enough to fill the picture with a gentle crop (App Store: the app full screen)."""
    return abs((w / h) / (cw / ch) - 1) <= 0.18


def _foreign(item: dict, p: dict) -> bool:
    """A screen known to be another platform's: an Android or web screen has no place in an App Store preview."""
    return p["store"] == "app-store" and item["viewport"].get("platform") in ("android", "web")


def film_settings(kit: dict) -> dict:
    """What the person chose for this app's film, with the defaults filled in."""
    f = kit.get("film") or {}
    s = f.get("sound") or {}
    v = s.get("voice") or {}
    return {"take": int(f.get("take") or 0), "length": f.get("length") if f.get("length") in film.LENGTHS else "short", "look": f.get("look") or {},
            "sound": {"music": s.get("music") or "auto", "musicVolume": s.get("musicVolume", 0.7), "effects": s.get("effects") or "full",
                      "voice": {"kind": v.get("kind") or "off", "id": v.get("id") or "", "speed": v.get("speed", 1.0), "volume": v.get("volume", 1.0), "say": reading.own(v.get("say"))}}}


def _film_looks(kit: dict) -> dict[str, dict]:
    """studio.pictures' record of each picture, by the screen's id. A picture that cannot be studied is shown whole."""
    files = HOME / kit["name"] / "files"
    lang = "ja" if (kit.get("labels") or {}).get("before") == applink.JA["labels"]["before"] or film.CJK.search(kit["app"].get("tagline") or "") else "en"
    screens = [s for s in kit.get("screens", []) if s.get("after")]
    try:
        got = pictures.read([(files / s["after"]["file"], bool(s.get("art"))) for s in screens], lang)
    except (OSError, ValueError) as err:
        print(f"WARN the pictures could not be studied ({err}); they are shown whole", flush=True)
        got = [pictures.PLAIN for _ in screens]
    return {s["id"]: g for s, g in zip(screens, got)}


def direction(kit: dict, looks: dict[str, dict] | None = None) -> dict:
    """This app's creative direction: the one its current take was given, or a new one away from what was used lately."""
    want = film_settings(kit)
    had = (kit.get("film") or {}).get("direction")
    if had and had.get("take") == want["take"]:
        was = had.get("held") or {}
        if was == want["look"]:
            return had
        if set(was) <= set(want["look"]):  # one part chosen by hand: the rest of this take stays as it is
            return {**film.held(had, {k: v for k, v in want["look"].items() if was.get(k) != v}), "held": want["look"]}
    looks = looks if looks is not None else _film_looks(kit)
    past = list((kit.get("film") or {}).get("past") or [])
    for f in sorted(HOME.glob("*/kit.json"), key=lambda q: -q.stat().st_mtime):  # other apps' films: this one should not look like them
        if f.parent.name != kit["name"]:
            try:
                other = (json.loads(f.read_text(encoding="utf-8")).get("film") or {}).get("direction")
            except (OSError, ValueError):
                continue
            # The same app in another language shares its look on purpose.
            if other and other.get("app") != kit["app"]["name"].lower():
                past.append(other)
    d = film.direct(kit, list(looks.values()), want["take"], past, want["look"])
    return {**d, "held": want["look"], "app": kit["app"]["name"].lower()}


def _film_colors(kit: dict, looks: dict[str, dict], screens: list[dict]) -> list[dict]:
    """The film's grounds: the kit's own colours, or those of its icon and pictures."""
    logo = HOME / kit["name"] / "files" / "logo.png"
    brand = palette(kit) if (kit.get("brand", {}).get("colors") or {}).get("background") else {}
    seen = [pictures.colors_of(logo)] if not brand and logo.is_file() else []
    return film.paints(brand, seen + [looks[s["id"]] for s in screens] or [pictures.PLAIN])


def _story(kit: dict, pid: str) -> dict | None:
    """The story a film's id names, or None for the short intro."""
    sid = pid.partition("--")[2]
    if not sid:
        return None
    got = next((s for s in kit.get("stories") or [] if s["id"] == sid), None)
    if not got:
        raise KitError(f"{kit['app']['name']} has no story called {sid}.", "not_found", 404)
    return got


def _film_plan(kit: dict, pid: str, p: dict, fps: int, base: str, caption_for, lines: list[dict], used: set[int], voices: dict | None) -> dict:
    """The timeline of a film (studio.film): every preset but the App Store's own, which may only show the app itself."""
    W, H = p["width"], p["height"]
    warn: list[str] = []
    looks = _film_looks(kit)
    d = direction(kit, looks)
    lang = d["lang"]
    items, skipped = [], []
    story = _story(kit, pid)
    screens = [s for s in kit.get("screens", []) if s.get("after") and (story or not s.get("storyOnly"))] or [s for s in kit.get("screens", []) if s.get("after")]
    for s in screens:
        a = s["after"]
        lk = looks[s["id"]]
        said = caption_for(s) if not s.get("art") or s.get("caption") else ""
        items.append({"id": s["id"], "surface": s.get("surface", ""), "src": f"{base}/{a['file']}", "w": a["width"], "h": a["height"], "look": lk, "device": s["viewport"]["device"],
                      "lines": film.wrap(said, 3, lang) if said else film.mend(lk["headline"], kit["app"].get("about") or ""), "before": f"{base}/{s['before']['file']}" if s.get("before") else None})
    dim = [x for x in items if x["look"].get("full", 1) < 0.2 and x["look"]["light"] < 0.2]
    if dim and not story:
        if len(items) - len(dim) >= 3:
            items = [x for x in items if x not in dim]
        warn.append(f"Too dark or empty to read on a phone{', so not used' if len(dim) and not any(x in items for x in dim) else ''}: {', '.join(x['id'] for x in dim)}. A picture of a full, bright screen works best.")
    for r in kit.get("recordings", []):
        if r.get("storyOnly") and not story:
            continue
        a = r["file"]
        said = caption_for(r)
        it = {"id": r["id"], "surface": r.get("surface", ""), "src": f"{base}/{a['file']}", "w": a["width"], "h": a["height"], "look": pictures.PLAIN, "device": r["viewport"]["device"],
              "lines": film.wrap(said, 3, lang) if said else [], "clip": float(a["seconds"]), "before": None}
        at = next((i for i, x in enumerate(items) if x["surface"] and x["surface"] == it["surface"]), None)
        items.insert(len(items) if at is None else at + 1, it)
    if not items:
        raise KitError(f"Nothing in this kit fits {p['label']}: it needs a screenshot or recording.", "no_fit", 422)
    # A store page may hold the same screens for a tablet: one device's pictures make one film. What a person chose is all used.
    kinds = [x["device"] for x in items]
    if not story and len(set(kinds)) > 1 and (kit["app"].get("store") or any(s.get("art") for s in screens)):
        main = max(dict.fromkeys(kinds), key=kinds.count)
        skipped = [x["id"] for x in items if x["device"] != main]
        items = [x for x in items if x["device"] == main]
        warn.append(f"Not used (another device): {', '.join(skipped)}.")
    stores = [STORES[s] for s in kit["app"].get("stores", []) if s in STORES]
    cta = kit.get("brand", {}).get("cta") or (f"{kit['app']['name']}を入手" if lang == "ja" else f"Get {kit['app']['name']}")[:40]
    if p["store"] == "google-play":  # Google asks for no button, and another store's name has no place there
        cta, stores = "", []
    end = {"cta": cta, "say": f"{kit['app']['name']}{'。' if lang == 'ja' else '. '}{kit['app'].get('tagline', '')}".strip(), "news": [ln["text"] for i, ln in enumerate(lines) if i not in used]}
    want = film_settings(kit)
    colors = _film_colors(kit, looks, screens)
    if story:
        try:
            f = film_story.board(story, {x["id"]: x for x in items}, d, colors, p, fps, kit["app"], end, voices, p["maxSec"] - 0.25)
        except ValueError as err:
            raise KitError(str(err), "spec", 422) from None
    else:
        f = film.storyboard(kit, items, d, colors, p, fps, want["length"], end, voices, p["maxSec"] - 0.25)
    f["fps"] = fps
    tagline = ((story or {}).get("end") or {}).get("words") or kit["app"].get("tagline", "")
    if p["store"] == "google-play":
        told = " | ".join([tagline, *(f"{film.spoken(s['lines'], lang)} {s.get('say', '')}" for s in f["shots"])])
        if words := sorted({m.lower() for m in PLAY_WORDS.findall(told)}):
            warn.append(f"Google Play asks for no prices, rankings or calls to download in a video. Look again at: {', '.join(words)}.")
        if f["durationInFrames"] / fps > 30:
            warn.append("Google Play plays only the first 30 seconds by itself.")
    family, faces = fonts(kit, base)
    need = [f["type"]["display"], f["type"]["body"]]
    if family == KIT_FAMILY and "type" not in want["look"]:
        f["type"].update(display=KIT_FAMILY, weight=800, upper=None)  # the app's own font says more than any of ours
    elif family in BUNDLED and family == ((kit.get("brand") or {}).get("font") or {}).get("family") and "type" not in want["look"]:
        f["type"].update(display=family, weight=800, upper=None)  # and so does one the kit asks for by name
    for fam in dict.fromkeys(need):
        if fam in BUNDLED and not any(x["family"] == fam for x in faces):
            faces += [{"family": fam, "src": f"fonts/{file}", "weight": w, "style": st} for file, w, st in BUNDLED[fam]]
    f["sounds"] = film.sounds(f, d)
    seconds = round(f["durationInFrames"] / fps, 3)
    problems = check_spec(pid, seconds, fps, W, H, fps)
    if problems:
        raise KitError("The video would not fit the preset: " + "; ".join(problems) + ".", "spec", 422)
    left = [x["id"] for x in items if not any(q["src"] == x["src"] for sh in f["shots"] for q in sh.get("pics") or [])]
    if left and not story:
        warn.append(f"Left out to keep it short: {', '.join(left)}.{'' if want['length'] == 'full' else ' The longer length shows more of them.'}")
    scenes = [{"kind": "film", "id": s["id"], "src": (s.get("pics") or [{"src": ""}])[0]["src"], "caption": film.spoken(s["lines"], lang), "from": s["from"], "dur": s["dur"]} for s in f["shots"]]
    return {
        "preset": {"id": pid, "label": p["label"], "width": W, "height": H, "fps": fps, "frame": p["frame"], "orientation": p["orientation"], "store": p["store"]},
        "durationInFrames": f["durationInFrames"], "seconds": seconds, "overlap": 0,
        "app": {"name": kit["app"]["name"], "tagline": tagline, "host": "" if p["store"] == "google-play" else kit["app"].get("host", ""), "version": kit.get("release", {}).get("version", ""), "cta": cta, "stores": stores},
        "brand": {**palette(kit), "family": family}, "fonts": faces, "logo": f"{base}/{kit['brand']['logo']['file']}" if kit.get("brand", {}).get("logo") else None,
        "labels": kit.get("labels") or {"before": "Before", "after": "Now", "news": "What's new"},
        "scenes": scenes, "end": {"from": scenes[-1]["from"], "dur": scenes[-1]["dur"], "kind": "card"},
        "film": f, "direction": d, "warnings": warn,
    }


def plan(kit: dict, pid: str, fps: float | None = None, voices: dict | None = None) -> dict:
    """The timeline for one preset at its frame rate (or the render's, fps): a film (_film_plan), or for the App Store's
    presets (frame "none") the app's own screens and recordings, full screen, one after another. Raises KitError when
    nothing in the kit fits or the result breaks the spec."""
    p = preset(pid)
    W, H, fps = p["width"], p["height"], int(fps or p["fps"])
    warn: list[str] = []
    base = f"product-kits/{kit['name']}/files"
    lines = list(kit.get("changelog") or [])
    used: set[int] = set()

    def caption_for(item: dict) -> str:
        if item.get("caption"):
            return item["caption"]
        keys = {item["id"], (item.get("surface") or "").lower()}
        for i, ln in enumerate(lines):
            if i not in used and ln["surface"] and ln["surface"].lower() in keys:
                used.add(i)
                return ln["text"]
        for i, ln in enumerate(lines):
            if i not in used and not ln["surface"]:
                used.add(i)
                return ln["text"]
        return ""

    if p["frame"] == "none" and "--" in pid:
        raise KitError("The App Store's own preview shows the app's screens only. Make this video in the tall, square or wide format.", "bad_input")
    if p["frame"] != "none":
        return _film_plan(kit, pid, p, fps, base, caption_for, lines, used, voices)
    items: list[dict] = []
    skipped = []
    for s in kit.get("screens", []):
        if not s.get("after") or s.get("art") or s.get("storyOnly"):
            continue
        dev = s["viewport"]["device"]
        w, h = s["after"]["width"], s["after"]["height"]
        if dev not in p["screens"] or not _aspect_ok(w, h, W, H) or _foreign(s, p):
            skipped.append(s["id"])
            continue
        items.append({"kind": "screen", "id": s["id"], "surface": s.get("surface", ""), "device": dev,
                      "platform": s["viewport"].get("platform", ""), "src": f"{base}/{s['after']['file']}", "before": None, "w": w, "h": h,
                      "vw": s["viewport"]["width"], "vh": s["viewport"]["height"], "focus": s.get("focus") or {"x": 0.5, "y": 0.35},
                      "sec": SEC_SCREEN, "_item": s})
    recs = []
    for r in kit.get("recordings", []):
        dev = r["viewport"]["device"]
        w, h = r["file"]["width"], r["file"]["height"]
        if dev not in p["screens"] or not _aspect_ok(w, h, W, H) or _foreign(r, p):
            skipped.append(r["id"])
            continue
        clip = float(r["file"]["seconds"])
        recs.append({"kind": "recording", "id": r["id"], "surface": r.get("surface", ""), "device": dev, "platform": r["viewport"].get("platform", ""),
                     "src": f"{base}/{r['file']['file']}", "before": None, "w": w, "h": h, "focus": {"x": 0.5, "y": 0.5},
                     "clipSec": clip, "sec": min(max(clip, SEC_CLIP[0]), SEC_CLIP[1]), "_item": r})
    # A recording follows the screen of its surface; the rest come after the screens.
    for r in recs:
        at = next((i for i, it in enumerate(items) if it["surface"] and it["surface"] == r["surface"]), None)
        if at is None:
            items.append(r)
        else:
            items.insert(at + 1, r)
    if items and not recs:
        warn.append("Apple asks for video captured in the app (App Review Guideline 2.3.4), and this is made from still screenshots. A screen recording is safer.")
    if not items and any(s.get("art") and s.get("after") for s in kit.get("screens", [])):
        raise KitError(f"{p['label']} may only show the app itself (App Review Guideline 2.3.4), not store artwork. Add a screen recording or plain screenshots from your phone.", "no_fit", 422)
    if not items:
        need = f"captures from the {' or '.join(p['screens'])} app, close to {W}x{H} in shape"
        named = {"android": "Android", "web": "website"}
        other = sorted({named[x["viewport"]["platform"]] for x in kit["screens"] + kit["recordings"] if _foreign(x, p)})
        if other:
            need = f"captures from the iPhone or iPad app itself; this kit marks some as {' and '.join(other)} screens, which Apple does not accept"
        raise KitError(f"Nothing in this kit fits {p['label']}: it needs {need}." + (f" Skipped: {', '.join(skipped)}." if skipped else ""), "no_fit", 422)
    if skipped:
        warn.append(f"Not used in this preset (wrong shape or device): {', '.join(skipped)}.")

    def total(xs: list[dict]) -> float:  # each scene overlaps the one before it, and the end overlaps the last
        return sum(x["sec"] for x in xs) + SEC_HOLD - OVERLAP * len(xs)

    top = p["maxSec"] - 0.25  # a margin under the limit: the encoder may pad the sound by a few milliseconds
    # Too long: drop from the end (a store preview keeps its first screens, which carry the most).
    while len(items) > 1 and total(items) > top:
        gone = items.pop()
        warn.append(f"{gone['id']} left out: {p['label']} is at most {p['maxSec']} s.")
    for it in items:
        it["caption"] = caption_for(it["_item"])
    rest = [ln for i, ln in enumerate(lines) if i not in used][:4]
    if rest:
        warn.append(f"{len(rest)} changelog line{'s' if len(rest) != 1 else ''} not shown. App Store previews show the app itself (Guideline 2.3.4), so lines without a screen stay out.")
    # Too short: screens hold longer (up to 1.8x toward the target, then whatever reaching the minimum takes); a
    # recording holds its last frame.
    t = total(items)
    if t < p["targetSec"]:
        stretch = [x for x in items if x["kind"] != "recording"]
        room = sum(x["sec"] for x in stretch) or 1.0
        k = min(1.8, 1 + (p["targetSec"] - t) / room)
        for x in stretch:
            x["sec"] *= k
        t = total(items)
    if t < p["minSec"]:
        stretch = [x for x in items if x["kind"] != "recording"] or items
        room = sum(x["sec"] for x in stretch)
        k = 1 + (p["minSec"] - t + 0.05) / room
        for x in stretch:
            x["sec"] *= k
        t = total(items)

    def frames(sec: float) -> int:
        return max(1, round(sec * fps))

    ov = frames(OVERLAP)
    at = 0
    scenes = []
    for it in items:
        d = frames(it["sec"])
        sc = {k: v for k, v in it.items() if k not in ("_item", "sec")}
        sc.update({"from": at, "dur": d})
        if it["kind"] == "recording":
            sc["clipFrames"] = max(1, math.floor(it["clipSec"] * fps))
        scenes.append(sc)
        at += d - ov
    end = {"from": at, "dur": frames(SEC_HOLD), "kind": "overlay"}
    duration = end["from"] + end["dur"]
    seconds = round(duration / fps, 3)
    problems = check_spec(pid, seconds, fps, W, H, fps)
    if problems:
        raise KitError("The video would not fit the preset: " + "; ".join(problems) + ".", "spec", 422)
    family, faces = fonts(kit, base)
    stores = [STORES[s] for s in kit["app"].get("stores", []) if s in STORES]
    return {
        "preset": {"id": pid, "label": p["label"], "width": W, "height": H, "fps": fps, "frame": p["frame"], "orientation": p["orientation"], "store": p["store"]},
        "durationInFrames": duration, "seconds": seconds, "overlap": ov,
        "app": {"name": kit["app"]["name"], "tagline": kit["app"].get("tagline", ""), "host": kit["app"].get("host", ""),
                "version": kit.get("release", {}).get("version", ""), "cta": kit.get("brand", {}).get("cta") or f"Get {kit['app']['name']}"[:40],
                "stores": stores},
        "brand": {**palette(kit), "family": family}, "fonts": faces,
        "logo": f"{base}/{kit['brand']['logo']['file']}" if kit.get("brand", {}).get("logo") else None,
        "labels": kit.get("labels") or {"before": "Before", "after": "Now", "news": "What's new"},
        "scenes": scenes, "end": end, "warnings": warn,
    }


# ---------- render ----------

def _stage(n: int, of: int, what: str) -> None:
    print(f"STAGE {n}/{of} {what}", flush=True)


def _link_kits() -> None:
    """<remotion public>/product-kits -> <data>/product, so staticFile() reaches the kit's files (the open project's)."""
    import os

    from studio.remotion import _link_dir, public_dir

    HOME.mkdir(parents=True, exist_ok=True)
    link = public_dir() / "product-kits"
    if link.is_symlink() or getattr(link, "is_junction", lambda: False)():
        try:
            if Path(os.readlink(link)).resolve() == HOME.resolve():
                return
        except OSError:
            pass
        link.unlink() if link.is_symlink() else os.rmdir(link)
    elif link.exists():
        raise KitError(f"{link} is in the way of the kit link; remove it and render again.", "bad_setup", 500)
    _link_dir(HOME.resolve(), link)


def _has_sound(path: Path) -> bool:
    return any(x.get("codec_type") == "audio" for x in _probe(path).get("streams") or [])


def _silence(path: Path, seconds: float, rate: int) -> None:
    """A quiet stereo bed (App Store previews need a 256 kbps AAC track), written here: no ffmpeg filter needed.

    Digital silence encodes to about 2 kbps whatever -b:a says (measured 27 Nov 2026, ffmpeg 9.0 aac), and Apple lists
    256 kbps AAC. So the bed is TPDF dither of one 16-bit step (about -90 dBFS: below hearing, what any 16-bit master
    carries), each channel its own: with intensity and mid/side stereo off (encode_args) the encoder then holds about
    253 kbps. Seeded, so the same plan gives the same bytes."""
    import random
    from array import array

    rnd = random.Random(0x1A2C0)
    steps = (-1, 0, 0, 1)  # two uniform +-0.5 step draws, summed and rounded: triangular (TPDF) dither

    def second() -> bytes:  # one second, both channels interleaved, 16-bit little-endian
        block = array("h", rnd.choices(steps, k=2 * rate))
        if sys.byteorder != "little":
            block.byteswap()
        return block.tobytes()

    frames = int(math.ceil(seconds * rate)) + rate
    with wave.open(str(path), "wb") as w:
        w.setnchannels(2)
        w.setsampwidth(2)
        w.setframerate(rate)
        while frames > 0:
            n = min(frames, rate)
            w.writeframes(second()[: n * 4])
            frames -= n


def encode_args(pid: str, src: Path, wav: Path, dest: Path, seconds: float, settings: dict | None = None, music: dict | None = None, own: bool = False) -> list[str]:
    """ffmpeg arguments for the render's encoding (studio.product_encoding: finished settings; the preset's own when
    None). music: {"file", "volume"} from the audio library, mixed over the quiet bed (which keeps the sound's bit rate
    up through the track's own quiet moments) with a short fade in and out."""
    p = preset(pid)
    s = settings or pe.finish(pid, pe.defaults(pid))[0]
    rate = s["audioRate"]
    args = [str(ffmpeg_bin()), "-y", "-v", "error", "-protocol_whitelist", "file", "-i", str(src), "-i", str(wav)]
    if own:  # the film's finished mix, over the quiet bed
        args += ["-filter_complex", f"[0:a]aresample={rate},aformat=sample_fmts=fltp:channel_layouts=stereo[m];[1:a]aformat=sample_fmts=fltp:sample_rates={rate}:channel_layouts=stereo[d];"
                 "[d][m]amix=inputs=2:duration=first:normalize=0[a]", "-map", "0:v:0", "-map", "[a]"]
    elif music:
        fade = max(0.0, seconds - 1.5)
        mix = (f"[2:a]aformat=sample_fmts=fltp:sample_rates={rate}:channel_layouts=stereo,volume={float(music['volume']):.3f},"
               f"afade=t=in:d=0.4,afade=t=out:st={fade:.3f}:d=1.5[m];"
               f"[1:a]aformat=sample_fmts=fltp:sample_rates={rate}:channel_layouts=stereo[d];[d][m]amix=inputs=2:duration=first:normalize=0[a]")
        args += ["-stream_loop", "-1", "-i", str(music["file"]), "-filter_complex", mix, "-map", "0:v:0", "-map", "[a]"]
    else:
        args += ["-map", "0:v:0", "-map", "1:a:0"]
    return args + ["-t", f"{seconds:.3f}", "-r", str(s["fps"]), "-vf", f"scale={p['width']}:{p['height']}:flags=lanczos:out_range=tv:out_color_matrix=bt709,setsar=1,format=yuv420p,{BT709}",
                   "-color_range", "tv", "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709",  # Remotion's frames are full range
                   *pe.video_args(s),
                   # Intensity and mid/side stereo off: they fold the quiet bed's two channels together and the track falls
                   # to about 240 kbps (_silence).
                   "-c:a", "aac", "-aac_coder", "fast", "-b:a", f"{s['audioKbps']}k", "-aac_is", "0", "-aac_ms", "0", "-ar", str(rate), "-ac", "2",
                   "-map_metadata", "-1", "-movflags", "+faststart", str(dest)]


def _render_file(name: str, pid: str) -> Path:
    """The encoding a queued render was given (POST /api/product/render keeps it here; build reads it)."""
    return HOME / name / "renders" / f"{pid}-encoding.json"


def encoding_for(name: str, pid: str, render: dict | None = None, kit: dict | None = None) -> dict:
    """The resolved encoding of one render (studio.product_encoding.resolve): the preset, the kit's hints, this
    project's defaults, then the render's own fields (given, or the ones kept when it was queued)."""
    kit = kit if kit is not None else load_kit(name)
    if render is None:
        try:
            render = json.loads(_render_file(name, pid).read_text(encoding="utf-8")).get("encoding") or {}
        except (OSError, ValueError):
            render = {}
    return pe.resolve(pid, kit=kit.get("encoding") or {}, render=render)


def _refuse(r: dict) -> None:
    if r["errors"]:
        raise KitError("The encoding does not fit: " + "; ".join(e["text"] for e in r["errors"]) + ".", "bad_encoding", 400, errors=r["errors"])


def prepare(req: dict) -> dict:
    """Before a render is queued: check its encoding against the preset and its store, check the timeline at its frame
    rate, and keep the encoding for build. Refused (400, each error with its field) when a required rule breaks."""
    name, pid = kit_name(str(req.get("name") or "")), str(req.get("preset") or "")
    preset(pid)
    kit = load_kit(name)
    render = req.get("encoding")
    r = encoding_for(name, pid, render or {}, kit)
    _refuse(r)
    pl = plan(kit, pid, r["settings"]["fps"])
    f = _render_file(name, pid)
    f.parent.mkdir(parents=True, exist_ok=True)
    f.write_text(json.dumps({"encoding": pe.check_layer(render, "encoding")[0] if render else {}}, ensure_ascii=False), encoding="utf-8")
    return {"settings": r["settings"], "warnings": r["warnings"], "sources": r["sources"],
            "plan": {"seconds": pl["seconds"], "scenes": len(pl["scenes"]), "warnings": pl["warnings"]}}


def check_encoding(req: dict) -> dict:
    """The page's Encoding panel: the settings these fields resolve to, with errors and warnings by field. A kit's name
    is optional (its hints are a layer)."""
    pid = str(req.get("preset") or "")
    preset(pid)
    kit = load_kit(str(req["name"])) if req.get("name") else {}
    return pe.resolve(pid, kit=kit.get("encoding") or {}, render=req.get("encoding") or {})


def save_encoding(req: dict) -> dict:
    """Save this project's default encoding for one preset (encoding: null clears it)."""
    pid = str(req.get("preset") or "")
    preset(pid)
    try:
        saved = pe.save_project(pid, req.get("encoding") or None)
    except ValueError as err:
        raise KitError(str(err), "bad_encoding", 400) from None
    return {"project": saved, **pe.resolve(pid, render={})}


def remember(kit: dict, d: dict) -> dict:
    """Keep the direction with the kit, so every shape of this take is one film."""
    if (kit.get("film") or {}).get("direction") == d:
        return kit
    kit = {**kit, "film": {**(kit.get("film") or {}), "direction": d}}
    _write_kit(kit)
    return kit


def said_lines(pl: dict) -> list[str]:
    """What a voice reads, in order."""
    return list(dict.fromkeys(s["say"] for s in pl["film"]["shots"] if s.get("say")))


def _say(kit: dict, pl: dict) -> tuple[dict, list[str]]:
    """The voice's lines, made or recorded: ({line: {"file", "seconds"}}, what went wrong in plain words)."""
    want = film_settings(kit)["sound"]["voice"]
    if want["kind"] == "off":
        return {}, []
    folder, lines, lang = HOME / kit["name"] / "voice", said_lines(pl), pl["film"]["lang"]
    if want["kind"] == "own":
        got = voice.own(folder, lines)
        gone = [x for x in lines if x not in got]
        return got, [f"No recording yet for: {'; '.join(gone[:3])}{' and more' if len(gone) > 3 else ''}. Those shots have no voice."] if gone else []
    who = voice.pick(lang, want["id"])
    if not who:
        return {}, [f"This computer has no {'Japanese' if lang == 'ja' else 'English'} voice, so the video has none. Record your own lines, or add a voice in the computer's speech settings."]
    why: list[str] = []
    got, gone = voice.speak(lines, who, float(want["speed"]), folder, want["say"], why)
    notes = [" ".join([f"{len(gone)} line(s) could not be read aloud and stay silent.", *why])] if gone else []
    if want["id"] and who["id"] != want["id"]:
        notes.append(f"The voice chosen for this video is not on this computer, or does not speak {'Japanese' if lang == 'ja' else 'English'}. {who['name']} reads it instead.")
    return got, notes


def voiced(kit: dict, pid: str, fps: float, pl: dict) -> tuple[dict, dict, list[str]]:
    """The plan with its shots waiting for the voice, the voice's lines, and what went wrong. The new plan can hold a line
    the first had no room for: that one is read too, never left silent."""
    voices, notes = _say(kit, pl)
    for _ in range(3):
        if not voices:
            break
        pl = plan(kit, pid, fps, {x: v["seconds"] for x, v in voices.items()})
        if set(said_lines(pl)) <= set(voices):
            break
        more, notes = _say(kit, pl)
        if set(more) <= set(voices):  # nothing new could be said: the rest stays silent, and the note says so
            break
        voices = {**voices, **more}
    return pl, voices, notes


def _sound(kit: dict, pl: dict, raw: Path, mixed: Path, voices: dict, chosen: dict | None) -> list[str]:
    """Music, effects and voice under the picture. If any part fails the video still comes out, without that part, and
    says so: a missing sound is never worth a lost render."""
    from studio import score, sound

    want, f, notes = film_settings(kit)["sound"], pl["film"], []
    work = mixed.parent
    music = None
    if chosen:
        music = {**chosen, "id": Path(chosen["file"]).name, "title": Path(chosen["file"]).stem, "creator": "", "license": "", "start": 0.0}
    elif want["music"] not in ("off", "auto"):
        track = next((t for t in sound.library() if t["kind"] == "music" and t["id"] == want["music"]), None)
        if track:
            music = {**track, "start": sound.lead_in(track), "volume": float(want["musicVolume"]) / 0.7}
        else:
            notes.append(f"The music {want['music']} is no longer in the audio library, so this film has its own music instead.")

    def part(what: str, make):
        """One part of the sound. A fault leaves out that part only: the others are still heard."""
        try:
            return make()
        except Exception as err:  # noqa: BLE001 - named in the result
            notes.append(f"The {what} could not be made ({type(err).__name__}: {str(err)[-160:]}), so this film has none. The rest of its sound is there.")
            return None

    try:
        if music is None and want["music"] != "off":
            music = part("music", lambda: {**score.compose(pl["direction"], f, work / f"{mixed.stem}.music.wav"), "volume": float(want["musicVolume"]) / 0.7})
        lines = [{"file": voices[s["say"]]["file"], "at": s["from"] / f["fps"] + 0.12, "to": s["from"] / f["fps"] + 0.12 + voices[s["say"]]["seconds"]} for s in f["shots"] if s.get("say") in voices]
        hits = f["sounds"]
        if lines:  # sound.mix dips the music far under a voice, so it starts louder; an effect under a word is softer
            if music:
                music["volume"] = music.get("volume", 1.0) * 1.5
            hits = [{**x, "gain": x["gain"] * (0.6 if any(ln["at"] - 0.1 < x["at"] < ln["to"] for ln in lines) else 1.0)} for x in hits]
        fx = []
        if want["effects"] != "off":
            track = part("sound effects", lambda: score.effects(hits, pl["seconds"], work / f"{mixed.stem}.fx.wav", f["seed"], 0.55 if want["effects"] == "soft" else 1.0))
            fx = [{"name": "effects", "file": str(track), "at": 0.0, "gain": 0.5}] if track else []
        if not music and not fx and not lines:
            return notes
        sound.mix(raw, mixed, pl["seconds"], music, fx, {"lines": lines, "gain": 1.6 * float(want["voice"]["volume"])} if lines else None)
        mixed.replace(raw)
    except Exception as err:  # noqa: BLE001 - any fault in the sound leaves a silent film, named in the result
        notes.append(f"The sound could not be made ({type(err).__name__}: {str(err)[-160:]}), so this file is silent. Make it again; the picture is fine.")
    finally:
        for x in work.glob(f"{mixed.stem}*"):
            x.unlink(missing_ok=True)
    return notes


def _encode(pid: str, raw: Path, final: Path, pl: dict, s: dict, music: dict | None) -> None:
    wav = final.with_suffix(".silence.wav")
    _silence(wav, pl["seconds"], s["audioRate"])
    try:
        r = subprocess.run(encode_args(pid, raw, wav, final, pl["seconds"], s, music, own=_has_sound(raw)), capture_output=True, text=True, encoding="utf-8", errors="replace", timeout=60 * 20)
    finally:
        wav.unlink(missing_ok=True)
    if r.returncode != 0 or not final.exists():
        raise KitError("Encoding failed: " + ((r.stderr or "").strip().splitlines() or ["ffmpeg failed"])[-1][:300], "render", 500)


def build(vid: str) -> dict:
    """Render one product video: plan, Remotion, encode, check the file. Prints STAGE/PROGRESS and RESULT."""
    from studio.remotion import _remotion

    parsed = parse_video_id(vid)
    if not parsed:
        raise KitError(f"Not a product video id: {vid} (pv-<kit name>--<preset>).", "bad_input")
    name, pid = parsed
    kit = load_kit(name)
    _stage(1, 4, "planning the product video")
    if (kit.get("mushi") or {}).get("voices"):  # someone may have chosen another voice in Mushi
        from studio import mushi_link

        mushi_link.before_build(name)
        kit = load_kit(name)
    enc = encoding_for(name, pid, kit=kit)
    _refuse(enc)
    s = enc["settings"]
    music = None
    if s["audioBed"].get("kind") == "music":
        track = pe._music(s["audioBed"])[0]
        music = {"file": track["file"], "volume": s["audioBed"]["volume"]} if track else None
    out = HOME / name / "renders"
    out.mkdir(parents=True, exist_ok=True)
    pl = plan(kit, pid, s["fps"])
    voices, notes, made_voice = {}, [], ""
    if pl.get("film"):
        kit = remember(kit, pl["direction"])
        try:
            pl, voices, notes = voiced(kit, pid, s["fps"], pl)
        finally:
            voice_models.quiet()  # its engine holds gigabytes the renderer needs
        spoke = film_settings(kit)["sound"]["voice"]
        who = voice.pick(pl["film"]["lang"], spoke["id"]) if voices and spoke["kind"] == "computer" else None
        if who and who.get("natural"):
            made_voice = who.get("label") or natural_voice.LABEL
    props = out / f"{pid}-props.json"
    props.write_text(json.dumps(pl, ensure_ascii=False), encoding="utf-8")
    raw = out / f"{pid}.raw.mp4"
    final = out / f"{pid}.mp4"
    _stage(2, 4, "rendering the product video")
    _link_kits()
    drawn = _remotion("ProductPreview", props, raw, "--crf=14", "--pixel-format=yuv420p")
    if not drawn:  # a browser that ran out of memory or time once usually manages the second time
        _stage(2, 4, "rendering the product video again after a problem")
        raw.unlink(missing_ok=True)
        drawn = _remotion("ProductPreview", props, raw, "--crf=14", "--pixel-format=yuv420p")
    if not drawn:
        log = raw.with_suffix(".log")
        tail = log.read_text(encoding="utf-8", errors="replace").strip().splitlines()[-3:] if log.exists() else []
        raise KitError("The render failed: " + (" | ".join(tail)[-400:] or "see the render log"), "render", 500)
    mode = {"cbr": "constrained CBR", "vbr": "VBR", "crf": "CRF"}[s["rateControl"]]
    if pl.get("film"):
        _stage(3, 4, "making the music and effects")
        notes += _sound(kit, pl, raw, out / f"{pid}.mix.mp4", voices, music)
        music = None
    _stage(3, 4, f"encoding to the {pl['preset']['label']} spec ({mode})")
    _shelve(HOME / name, pid)  # the video before this one stays, to compare
    _encode(pid, raw, final, pl, s, music)
    warnings = list(pl["warnings"]) + notes + [w["text"] for w in enc["warnings"]]
    # A floor under VBR or CRF: a picture too still to reach it is encoded again as constrained CBR at the floor.
    if s.get("minKbps") and s["rateControl"] != "cbr":
        got = pe.measure(_probe(final), final.stat().st_size).get("videoKbps")
        if got is not None and got < s["minKbps"] * 0.97:
            s = pe.floor_settings(s)
            print(f"STAGE 3/4 encoding again as constrained CBR at the {s['videoKbps']} kbps floor ({got:g} kbps was under it)", flush=True)
            _encode(pid, raw, final, pl, s, music)
            warnings.append(f"The picture was too still for {mode} to reach the {s['videoKbps']} kbps floor ({got:g} kbps), so it was encoded again as constrained CBR at the floor.")
    raw.unlink(missing_ok=True)
    _stage(4, 4, "checking the file against the spec")
    probe = _probe(final)
    size = final.stat().st_size
    rep = verify_report(pid, probe, size, s)
    problems = rep["errors"]
    v = next((x for x in probe.get("streams") or [] if x.get("codec_type") == "video"), {})
    res = {"id": vid, "kit": name, "preset": pid, "label": pl["preset"]["label"], "file": str(final), "bytes": size,
           "seconds": round(float(v.get("duration") or (probe.get("format") or {}).get("duration") or 0), 3), "width": v.get("width"), "height": v.get("height"),
           "fps": v.get("avg_frame_rate"), "profile": v.get("profile"), "level": v.get("level"), "ok": not problems, "problems": problems,
           "warnings": warnings + rep["warnings"], "encoding": {k: s[k] for k in s if k != "profile"}, "measured": rep["measured"],
           "store": pe.store_of(pid)["name"], "made": datetime.now().isoformat(timespec="seconds")}
    if pl.get("film"):
        want, d = film_settings(kit), pl["direction"]
        res["film"] = {"take": want["take"], "length": want["length"], "sound": want["sound"], "voiceLines": len(voices), "madeVoice": made_voice, "look": {k: d[k] for k in film.PARTS}}
    (out / f"{pid}.json").write_text(json.dumps(res, ensure_ascii=False, indent=2), encoding="utf-8")
    if problems:
        raise KitError("The file does not meet the spec: " + "; ".join(problems) + ".", "spec", 500)
    if (_had(HOME / name).get("mushi") or {}).get("auto"):  # as it is now: it may have been switched off during the render
        from studio import mushi_link

        print("STAGE 4/4 sending the video to Mushi", flush=True)
        if note := mushi_link.after_build(name, pid):
            res["warnings"] = res["warnings"] + note
            (out / f"{pid}.json").write_text(json.dumps(res, ensure_ascii=False, indent=2), encoding="utf-8")
    return res


BANNER = (1024, 500)  # Google Play's feature graphic, and the cover of its video


def banner(req: dict) -> dict:
    """Google Play's banner (feature graphic), in the look of the app's videos: {name, words, pieces: [{pic, at?}]}.
    No phone, no icon and no store badge, which Google asks for; the words keep clear of the edges it cuts off."""
    from PIL import Image

    from studio.remotion import render_cmd

    kit = load_kit(kit_name(req.get("name")))
    screens = {x["id"]: x for x in kit.get("screens", []) if x.get("after")}
    words, pieces = _text(req.get("words"), 40), req.get("pieces")
    if not words:
        raise KitError("Write the banner's words.", "bad_input")
    if not isinstance(pieces, list) or not 2 <= len(pieces) <= 4 or any(not isinstance(x, dict) or x.get("pic") not in screens for x in pieces):
        raise KitError("pieces: 2 to 4 parts of this app's pictures, each {pic, at}.", "bad_input")
    wrong: list[str] = []
    crops = [film_story._box(x.get("at"), f"pieces[{i}].at", wrong) or dict(film_story.WHOLE) for i, x in enumerate(pieces)]
    if wrong:
        raise KitError("; ".join(wrong) + ".", "bad_input")
    if PLAY_WORDS.search(words):
        raise KitError("Google Play asks for no prices, rankings or calls to download on a banner.", "bad_input")
    looks = _film_looks(kit)
    d, base, files = direction(kit, looks), f"product-kits/{kit['name']}/files", HOME / kit["name"] / "files"
    colors = _film_colors(kit, looks, list(screens.values()))
    kind, (_, faces) = film.LANG["type"][d["lang"]][d["type"]], fonts(kit, base)
    for fam in dict.fromkeys([kind["display"], kind["body"]]):
        if fam in BUNDLED and not any(x["family"] == fam for x in faces):
            faces += [{"family": fam, "src": f"fonts/{file}", "weight": w, "style": st} for file, w, st in BUNDLED[fam]]
    W, H = BANNER[0] * 2, BANNER[1] * 2  # drawn at twice the size, then made smaller: clean edges
    pics = [{"src": f"{base}/{screens[x['pic']]['after']['file']}", "w": screens[x["pic"]]["after"]["width"], "h": screens[x["pic"]]["after"]["height"], "crop": c} for x, c in zip(pieces, crops)]
    shot = {"id": "1-banner", "stage": "banner", "from": 0, "dur": 1, "paint": colors[0], "cut": {"how": "hard", "frames": 0, "way": 1}, "lines": film.wrap(words, 2, d["lang"], 7 if d["lang"] == "ja" else 11), "how": d["words"], "pics": pics}
    f = {"bpm": d["bpm"], "beat": 15.0, "fps": 30, "durationInFrames": 1, "lang": d["lang"], "seed": d["seed"], "pattern": d["pattern"], "texture": "none", "paints": colors[:6], "shots": [shot],
         "type": {k: kind.get(k) for k in ("display", "weight", "body", "track", "lead", "upper")}}
    pl = {"preset": {"id": "play-banner", "label": "Google Play banner", "width": W, "height": H, "fps": 30, "frame": "device", "orientation": "landscape", "store": "google-play"}, "durationInFrames": 1, "seconds": 0.034, "overlap": 0,
          "app": {"name": kit["app"]["name"], "tagline": "", "host": "", "version": "", "cta": "", "stores": []}, "brand": {**palette(kit), "family": "DM Sans"}, "fonts": faces, "logo": None,
          "labels": kit.get("labels") or {"before": "Before", "after": "Now", "news": "What's new"}, "scenes": [], "end": {"from": 0, "dur": 1, "kind": "card"}, "film": f}
    out = files.parent / "renders"
    out.mkdir(parents=True, exist_ok=True)
    props, big, final = out / "play-banner-props.json", out / "play-banner.big.png", out / "play-banner.png"
    props.write_text(json.dumps(pl, ensure_ascii=False), encoding="utf-8")
    _link_kits()
    cmd = render_cmd("ProductPreview", props, big)
    cmd[2] = "still"
    ran = subprocess.run(cmd, cwd=ROOT, capture_output=True, text=True, encoding="utf-8", errors="replace", timeout=300)
    if ran.returncode or not big.exists():
        raise KitError("The banner could not be drawn: " + ((ran.stderr or ran.stdout or "").strip().splitlines() or ["no answer"])[-1][:300], "render", 500)
    with Image.open(big) as im:
        im.convert("RGB").resize(BANNER, Image.Resampling.LANCZOS).save(final, optimize=True)  # 24-bit, no alpha: Google refuses the rest
    big.unlink(missing_ok=True)
    return {"name": kit["name"], "file": str(final), "width": BANNER[0], "height": BANNER[1], "bytes": final.stat().st_size}


# ---------- the AI reviewer (optional, inside the studio's AI limits) ----------

def _render_of(vid: str) -> tuple[str, str, Path, dict]:
    parsed = parse_video_id(vid)
    if not parsed:
        raise KitError(f"Not a product video id: {vid}.", "bad_input")
    name, pid = parsed
    mp4 = HOME / name / "renders" / f"{pid}.mp4"
    props = HOME / name / "renders" / f"{pid}-props.json"
    if not mp4.is_file() or not props.is_file():
        raise KitError(f"Render {vid} first: the reviewer watches the finished video.", "not_rendered", 409)
    return name, pid, mp4, json.loads(props.read_text(encoding="utf-8"))


def review_project(pl: dict) -> dict:
    """The timeline in the shape studio.ai's reviewer reads (shots with seconds, captions with times)."""
    fps = pl["preset"]["fps"]
    shots, beats = [], []
    if pl.get("film"):
        lang = pl["film"]["lang"]
        for i, s in enumerate(pl["film"]["shots"]):
            words = film.spoken(s["lines"], lang)
            if s["stage"] == "end":
                words = ". ".join(x for x in (words, pl["app"]["tagline"], pl["app"]["cta"]) if x)
            shots.append({"sec": s["dur"] / fps, "src": Path((s.get("pics") or [{"src": "words.png"}])[0]["src"]).name, "role": ("opening: " if i == 0 else "") + film.seen(s), "label": words or None})
            if words:
                beats.append({"kind": "line", "en": "" if lang == "ja" else words, "ja": words if lang == "ja" else "", "startSec": round(s["from"] / fps, 2), "endSec": round((s["from"] + s["dur"]) / fps, 2)})
        return {"shots": shots, "beats": beats}
    # A plain walk through the screens (App Store). A title and a news card are in videos made before 22 Dec 2026.
    if pl.get("title"):
        shots.append({"sec": pl["title"]["dur"] / fps, "src": "title.png", "role": "title card", "label": pl["app"]["name"]})
    for s in pl["scenes"]:
        shots.append({"sec": s["dur"] / fps, "src": Path(s["src"]).name, "role": s.get("surface") or s["id"], "label": s.get("caption") or None})
        if s.get("caption"):
            beats.append({"kind": "line", "en": s["caption"], "ja": "", "startSec": round(s["from"] / fps, 2), "endSec": round((s["from"] + s["dur"]) / fps, 2)})
    if pl.get("news"):
        shots.append({"sec": pl["news"]["dur"] / fps, "src": "news.png", "role": "what's new card", "label": None})
    shots.append({"sec": pl["end"]["dur"] / fps, "src": "end.png", "role": "end card", "label": pl["app"]["cta"]})
    return {"shots": shots, "beats": beats}


def estimate(req: dict) -> dict:
    """What one review of a rendered product video costs, against the AI limits. Spends nothing."""
    from studio import ai

    vid = str(req.get("slug") or "")
    _, _, mp4, pl = _render_of(vid)
    tools = req.get("tools") or ["review"]
    if any(t != "review" for t in tools):
        raise KitError("Product videos take only the review tool; the render itself uses no AI.", "bad_input")
    model = ai._review_model({})
    seconds = sum(s["sec"] for s in review_project(pl)["shots"])
    m = ai.model_prices(model)
    usd = 0.0 if ai.review_basis() == "frames" else round((seconds * 300 + 3500) * m["prompt"] + 1800 * m["completion"], 4)
    used = ai.spent(vid)
    why = ai.over_caps(vid, usd, used)
    return {"slug": vid, "tools": [{"tool": "review", "usd": usd, "model": model, "labelRequired": False, "items": [{"what": mp4.name}]}],
            "total": usd, "fits": why is None, "refusal": why, "caps": ai.caps(), "spent": used, "labelRequired": False,
            "summary": f"1 AI step for {vid}: ${usd:.4f}." + (f" Refused: {why}" if why else " Fits the limits.")}


def review(req: dict) -> dict:
    from studio import ai

    vid = str(req.get("slug") or "")
    _, _, mp4, pl = _render_of(vid)
    dest = HOME / parse_video_id(vid)[0] / "renders" / f"{parse_video_id(vid)[1]}.review.json"
    return ai.review_file(vid, mp4, review_project(pl), dest, fresh=bool(req.get("fresh")))


def last_review(req: dict) -> dict:
    vid = str(req.get("slug") or "")
    parsed = parse_video_id(vid)
    if not parsed:
        raise KitError(f"Not a product video id: {vid}.", "bad_input")
    f = HOME / parsed[0] / "renders" / f"{parsed[1]}.review.json"
    try:
        r = json.loads(f.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        r = None
    return {"slug": vid, "review": r}


# ---------- command line ----------

def _fps(v) -> int | None:
    """A frame rate from a request: one of the encoding's choices, else the preset's own (None)."""
    return int(v) if isinstance(v, (int, float)) and not isinstance(v, bool) and v in pe.FIELDS["fps"]["enum"] else None


def presets_view() -> dict:
    return {"presets": PRESETS, "schema": SCHEMA, "version": MAJOR}


def to_mushi(req: dict) -> dict:
    from studio import mushi_link

    return mushi_link.run(req)


def mushi_signin(req: dict) -> dict:
    from studio import mushi_signin as signin

    return signin.run(req)


ACTIONS = {
    "presets": lambda req: presets_view(),
    "fetch": lambda req: fetch(req),
    "add": lambda req: add_files(req),
    "edit": edit_kit,
    "kits": lambda req: {"kits": list_kits()},
    "kit": lambda req: kit_view(str(req.get("name") or "")),
    "plan": plan_view,
    "banner": banner,
    "voice": keep_voice,
    "drop-version": drop_version,
    "encoding": check_encoding,
    "encoding-info": lambda req: pe.view(),
    "encoding-save": save_encoding,
    "prepare": prepare,
    "estimate": estimate,
    "review": review,
    "last-review": last_review,
    "mushi": to_mushi,
    "mushi-signin": mushi_signin,
}


def main(argv: list[str] | None = None) -> int:
    argv = sys.argv[1:] if argv is None else argv
    action = argv[0] if argv else ""
    try:
        raw = sys.stdin.read() if not sys.stdin.isatty() else ""
        try:
            req = json.loads(raw or "{}")
        except ValueError:
            raise KitError("The request was not valid JSON.", "bad_input") from None
        if action not in ACTIONS:
            raise KitError(f"unknown product action {action}", "bad_input")
        if not isinstance(req, dict):
            raise KitError("the request must be a JSON object", "bad_input")
        out = {"ok": True, "data": ACTIONS[action](req)}
    except KitError as err:
        out = {"ok": False, "error": str(err), "code": err.code, "status": err.status, **({"errors": err.errors} if err.errors else {})}
    except Exception as err:  # the AI reviewer's own refusals (studio.ai.AiError) keep their words and status
        status = getattr(err, "status", None)
        if isinstance(status, int):
            out = {"ok": False, "error": str(err), "code": getattr(err, "code", "error"), "status": status}
        else:
            import traceback

            where = traceback.extract_tb(err.__traceback__)[-1]
            out = {"ok": False, "error": f"Product videos stopped on a problem in the studio: {type(err).__name__}: {err} ({Path(where.filename).name}:{where.lineno})",
                   "code": "bug", "status": 500}
    sys.stdout.write("RESULT " + json.dumps(out, ensure_ascii=False, default=str) + "\n")
    sys.stdout.flush()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
