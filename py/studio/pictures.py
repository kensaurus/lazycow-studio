"""
FILE: py/studio/pictures.py
PURPOSE: Look at an app's pictures the way an editor would, before a video is planned (studio.film): where the app's own
         screen is inside a finished store picture, what the headline says, which parts are worth a close-up on their
         own (a ticket, a button, a photo), and which colours the app really uses.
OVERVIEW: read(files): one record a picture, kept beside the picture (<name>.look.json) until the file changes:
            screen  {x, y, w, h} the app's screen (the whole picture for a plain screenshot), None when none is found
            words   the lines on the picture (Windows' own reader; [] where there is none)
            headline the words outside the screen, in reading order
            pieces  [{x, y, w, h, score}] boxes inside the screen that stand on their own, the strongest first
            focus   the liveliest places of the screen, for a close-up
            colors  the screen's strongest colours; light, vivid: 0..1
          All boxes are 0..1 of the whole picture.
DEPENDENCIES: OpenCV, NumPy; on Windows, powershell.exe for the words (py/studio/win/ocr.ps1). Nothing is downloaded or sent.
USAGE: from studio import pictures; look = pictures.read([Path("s-store-1-after.png")], "en")[0]
"""
from __future__ import annotations

import json
import re
import subprocess
import sys
import tempfile
from pathlib import Path

import cv2
import numpy as np

VERSION = 10
# A picture nobody could study: shown whole, with nothing guessed about it.
PLAIN = {"v": VERSION, "screen": {"x": 0.0, "y": 0.0, "w": 1.0, "h": 1.0, "cut": False}, "headline": [], "words": [], "pieces": [], "focus": [],
         "colors": [], "light": 0.5, "vivid": 0.2, "full": 0.5}
WORK = 640  # the width a picture is studied at


def _load(path: Path) -> tuple[np.ndarray, float]:
    raw = cv2.imdecode(np.fromfile(str(path), dtype=np.uint8), cv2.IMREAD_COLOR)
    if raw is None:
        raise ValueError(f"{path.name} is not a picture")
    k = WORK / raw.shape[1]
    return cv2.resize(raw, (WORK, max(8, round(raw.shape[0] * k))), interpolation=cv2.INTER_AREA), k


def _hex(bgr) -> str:
    return "#%02x%02x%02x" % tuple(int(np.clip(v, 0, 255)) for v in bgr[::-1])


def find_screen(im: np.ndarray) -> dict | None:
    """The app's screen inside a finished store picture: the largest upright area shut in by one dark (or light) frame
    colour, away from the picture's top edge. Two phones one over the other: the one in front (the whole one)."""
    h, w = im.shape[:2]
    small = im.reshape(-1, 3)
    # Frame colours to try: the picture's own common dark and light tones.
    q = (small // 12).astype(np.int32)
    keys, n = np.unique(q[:, 0] * 10000 + q[:, 1] * 100 + q[:, 2], return_counts=True)
    order = np.argsort(-n)[:40]
    tones = [np.array([k // 10000, (k // 100) % 100, k % 100]) * 12 + 6 for k in keys[order]]
    tones = [t for t in tones if t.max() < 90 or t.min() > 215][:8]
    best = None
    for t in tones:
        frame = (np.abs(im.astype(np.int16) - t).max(axis=2) <= 22).astype(np.uint8)
        # Close pin holes in the frame (soft edges, a shadow's fringe).
        frame = cv2.morphologyEx(frame, cv2.MORPH_CLOSE, np.ones((3, 3), np.uint8))
        count, lab, stats, _ = cv2.connectedComponentsWithStats(1 - frame, connectivity=4)
        top = set(np.unique(lab[0])) | set(np.unique(lab[: h // 2, 0])) | set(np.unique(lab[: h // 2, -1]))
        for i in range(1, count):
            x, y, bw, bh, area = stats[i]
            if i in top or bw * bh < 0.14 * w * h or bw < 0.3 * w or area < 0.45 * bw * bh:
                continue
            if y < 0.02 * h or bw > 0.985 * w or not 0.3 <= bw / bh <= 1.2:
                continue
            # A frame all round (its foot may run off the picture).
            ring = [frame[max(0, y - 3):y, x + bw // 5:x + bw * 4 // 5], frame[y + bh // 5:y + bh * 4 // 5, max(0, x - 3):x], frame[y + bh // 5:y + bh * 4 // 5, x + bw:x + bw + 3]]
            if any(r.size == 0 or r.mean() < 0.6 for r in ring):
                continue
            if best is None or bw * bh > best[2] * best[3]:
                best = (x, y, bw, bh, frame)
    if best is None:
        return None
    x, y, bw, bh, frame = best
    # A dark bar at the app's own foot looks like the frame: follow the frame's two sides down past it.
    left, right = max(0, x - 3), min(w - 1, x + bw + 2)
    foot = y + bh
    while foot < h and frame[foot, left] and frame[foot, right]:
        foot += 1
    if foot < h:
        foot = max(y + bh, foot - max(4, round(bw * 0.05)))
    bh = foot - y
    return {"x": (x + 1) / w, "y": (y + 1) / h, "w": (bw - 2) / w, "h": (min(bh, h - y) - 2) / h, "cut": bool(y + bh >= h - 3)}


def _band(im: np.ndarray) -> dict | None:
    """Words on a band of colour, the app's screen filling the rest: one straight edge right across the picture."""
    h, w = im.shape[:2]
    a = im.astype(np.int16)
    step = np.abs(a[4:] - a[:-4]).max(axis=2)
    across = (step > 14).mean(axis=1)
    rows = [y + 2 for y in range(len(across)) if across[y] > 0.94 and (0.03 * h < y < 0.48 * h or 0.55 * h < y < 0.92 * h)]
    if not rows:
        return None
    # The band's own edge is the first one met from the outside (with its shadow); a line further in belongs to the app.
    top = rows[0] < h / 2
    edge = rows if top else rows[::-1]
    y = edge[0]
    for r in edge[1:]:
        if abs(r - y) > 0.02 * h:
            break
        y = r
    return {"x": 0.0, "y": (y + 3) / h, "w": 1.0, "h": 1 - (y + 3) / h, "cut": True} if top else {"x": 0.0, "y": 0.0, "w": 1.0, "h": (y - 3) / h, "cut": False}


def _bare(im: np.ndarray) -> dict | None:
    """A screenshot with no phone round it, on one flat colour."""
    h, w = im.shape[:2]
    edge = np.concatenate([im[: h // 2, 2], im[: h // 2, w - 3], im[2]])
    ground = np.median(edge, axis=0)
    if (np.abs(edge - ground).max(axis=1) < 12).mean() < 0.8:
        return None
    off = (np.abs(im.astype(np.int16) - ground).max(axis=2) > 14).astype(np.uint8)
    off = cv2.morphologyEx(off, cv2.MORPH_CLOSE, np.ones((9, 9), np.uint8))
    count, _, stats, _ = cv2.connectedComponentsWithStats(off, connectivity=4)
    for i in np.argsort(-stats[1:, cv2.CC_STAT_AREA])[:2] + 1 if count > 1 else []:
        x, y, bw, bh, area = stats[i]
        if bw >= 0.5 * w and bh >= 0.4 * h and area > 0.88 * bw * bh and 0.35 <= bw / bh <= 1.2:
            m = 3
            return {"x": (x + m) / w, "y": (y + m) / h, "w": (bw - 2 * m) / w, "h": (min(bh, h - y) - 2 * m) / h, "cut": bool(y + bh >= h - 3)}
    return None


def screen_of(im: np.ndarray) -> dict | None:
    """The app's screen in a finished store picture, in the three ways people make them."""
    band = _band(im)
    if not band:
        return find_screen(im) or _bare(im)
    h = im.shape[0]
    y0, y1 = round(band["y"] * h), round((band["y"] + band["h"]) * h)
    inner = find_screen(im[y0:y1]) or _bare(im[y0:y1])  # under the band there may still be a screen with room round it
    return {**inner, "y": (y0 + inner["y"] * (y1 - y0)) / h, "h": inner["h"] * (y1 - y0) / h} if inner else band


def find_pieces(im: np.ndarray, most: int = 8) -> list[dict]:
    """Boxes in a screen that stand on their own: cards, buttons, photos. 0..1 of the screen."""
    h, w = im.shape[:2]
    gray = cv2.bilateralFilter(im, 7, 40, 40)
    edges = np.zeros((h, w), np.uint8)
    for c in cv2.split(cv2.cvtColor(gray, cv2.COLOR_BGR2LAB)):
        edges |= cv2.Canny(c, 24, 70)
    edges = cv2.dilate(edges, np.ones((3, 3), np.uint8))
    contours, _ = cv2.findContours(edges, cv2.RETR_TREE, cv2.CHAIN_APPROX_SIMPLE)
    hsv = cv2.cvtColor(im, cv2.COLOR_BGR2HSV)
    page = np.median(im.reshape(-1, 3), axis=0)
    out = []
    for c in contours:
        x, y, bw, bh = cv2.boundingRect(c)
        share = bw * bh / (w * h)
        if not 0.018 <= share <= 0.42 or bw < 0.22 * w or bh < 0.045 * h or bw / bh > 7.5 or bh / bw > 2.2:
            continue
        if cv2.contourArea(cv2.convexHull(c)) < 0.86 * bw * bh:
            continue
        if bw > 0.85 * w and bh < 0.13 * h and (y + bh > 0.95 * h or y < 0.03 * h):
            continue  # the app's tab bar or title bar: on every screen, about none of them
        part, inner = im[y:y + bh, x:x + bw], hsv[y:y + bh, x:x + bw]
        apart = float(np.abs(np.median(part.reshape(-1, 3), axis=0) - page).max()) / 255
        busy = float(cv2.Laplacian(cv2.cvtColor(part, cv2.COLOR_BGR2GRAY), cv2.CV_32F).std()) / 60
        vivid = float(inner[:, :, 1].mean()) / 255
        mx, my = max(3, bw // 16), max(3, bh // 16)
        if busy < 0.08 or (edges[y + my:y + bh - my, x + mx:x + bw - mx] > 0).mean() < 0.03:
            continue  # an empty field has nothing to show
        out.append({"x": x / w, "y": y / h, "w": bw / w, "h": bh / h,
                    "score": round(0.9 * min(1, apart * 1.6) + 0.8 * vivid + 0.6 * min(1, busy) + 1.2 * min(0.3, share), 3)})
    out.sort(key=lambda p: -p["score"])
    kept: list[dict] = []
    for p in out:
        def over(a: dict, b: dict) -> float:
            ix = max(0.0, min(a["x"] + a["w"], b["x"] + b["w"]) - max(a["x"], b["x"]))
            iy = max(0.0, min(a["y"] + a["h"], b["y"] + b["h"]) - max(a["y"], b["y"]))
            return ix * iy / min(a["w"] * a["h"], b["w"] * b["h"])
        if all(over(p, k) < 0.35 for k in kept):
            kept.append(p)
        if len(kept) >= most:
            break
    return kept


def find_focus(im: np.ndarray, most: int = 3) -> list[dict]:
    """Where a close-up is worth it: the liveliest places of a screen (colour and detail together), apart from each other.
    0..1 of the screen, each with how lively it is."""
    h, w = im.shape[:2]
    lab = cv2.cvtColor(im, cv2.COLOR_BGR2LAB).astype(np.float32)
    mean, sq = cv2.blur(lab, (15, 15)), cv2.blur(lab * lab, (15, 15))
    sharp = np.abs(cv2.Laplacian(cv2.cvtColor(im, cv2.COLOR_BGR2GRAY), cv2.CV_32F))  # what the photographer focused on, not the blur behind it
    live = 0.6 * np.sqrt(np.maximum(0, sq - mean * mean)).sum(axis=2) + 0.35 * cv2.cvtColor(im, cv2.COLOR_BGR2HSV)[:, :, 1] + 2.2 * np.minimum(sharp, 40)
    bw, bh = int(w * 0.62) | 1, int(min(h * 0.6, w * 0.7)) | 1
    heat = cv2.blur(live, (bw, bh), borderType=cv2.BORDER_REFLECT)
    out: list[dict] = []
    top = float(heat.max()) or 1.0
    x0, x1, y0, y1 = bw // 2, w - bw // 2, bh // 2, h - bh // 2
    field = np.full_like(heat, -1)
    field[y0:y1, x0:x1] = heat[y0:y1, x0:x1]
    while len(out) < most:
        _, best, _, (cx, cy) = cv2.minMaxLoc(field)
        if best <= 0 or best < 0.45 * top:
            break
        out.append({"x": (cx - bw / 2) / w, "y": (cy - bh / 2) / h, "w": bw / w, "h": bh / h, "score": round(best / 130, 3)})
        cv2.rectangle(field, (0, int(cy - bh * 0.8)), (w, int(cy + bh * 0.8)), -1, -1)
    return out


def find_colors(im: np.ndarray, most: int = 6) -> list[str]:
    """The screen's strongest colours that are really colours, by how much of the screen they fill and how vivid they are."""
    px = cv2.resize(im, (96, max(8, im.shape[0] * 96 // im.shape[1])), interpolation=cv2.INTER_AREA).reshape(-1, 3).astype(np.float32)
    cv2.setRNGSeed(7)
    _, lab, mid = cv2.kmeans(px, min(10, len(px)), None, (cv2.TERM_CRITERIA_EPS + cv2.TERM_CRITERIA_MAX_ITER, 20, 1.0), 2, cv2.KMEANS_PP_CENTERS)
    share = np.bincount(lab.ravel(), minlength=len(mid)) / len(px)
    sat = (mid.max(axis=1) - mid.min(axis=1)) / 255
    order = np.argsort(-(share ** 0.5) * (0.08 + sat))
    return [_hex(mid[i]) for i in order[:most] if share[i] > 0.012]


def colors_of(path: Path) -> dict:
    """An icon's colours, in the shape paints() reads."""
    try:
        return {"colors": find_colors(_load(path)[0], 3)}
    except (OSError, ValueError, cv2.error):
        return {"colors": []}


def words_in(paths: list[Path], lang: str = "en") -> dict[str, list[dict]]:
    """The lines on each picture, read by Windows itself. {} where the computer has no reader (then nothing is guessed)."""
    if sys.platform != "win32" or not paths:
        return {}
    tag = {"en": "en-US", "ja": "ja"}.get(lang, lang)
    with tempfile.TemporaryDirectory() as tmp:
        todo, out = Path(tmp) / "list.txt", Path(tmp) / "out.json"
        todo.write_text("".join(f"{tag}\t{p.resolve()}\n" for p in paths), encoding="utf-8")
        try:
            subprocess.run(["powershell.exe", "-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-File", str(Path(__file__).parent / "win" / "ocr.ps1"), str(todo), str(out)],
                           capture_output=True, timeout=90, creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0))
            got = json.loads(out.read_text(encoding="utf-8"))
        except (OSError, ValueError, subprocess.SubprocessError):
            return {}
    return {str(Path(r["path"])): r.get("lines") or [] for r in got}


CJK = r"\u3000-\u303f\u3040-\u30ff\u3400-\u9fff\uff00-\uffef"


def _tidy(text: str) -> str:
    """Windows puts a space round every Japanese character and mark."""
    text = re.sub(rf"(?<=[{CJK}])\s+|\s+(?=[{CJK}])", "", text)
    text = re.sub(r"\bAl\b", "AI", text)  # the reader cannot tell a capital I from a small L; apps say AI, not Al
    return re.sub(r"\s+", " ", text).strip()


def _size(ln: dict) -> float:
    """A line's letter size from the height of its box: a line with no tall or hanging letters has a low box."""
    t = ln["text"]
    if re.search(rf"[{CJK}]", t):
        return ln["h"]
    tall, hang = bool(re.search(r"[A-Zbdfhklt0-9]", t)), bool(re.search(r"[gjpqy,;]", t))
    return ln["h"] / (1.0 if tall and hang else 0.78 if tall or hang else 0.56)


def _unread(im: np.ndarray, ln: dict, k: float) -> bool:
    """Is there more writing on this row than the reader could read (another script, an emoji)? Then its words are wrong."""
    h, w = im.shape[:2]
    y0, y1 = max(0, round(ln["y"] * k)), min(h, round((ln["y"] + ln["h"]) * k))
    row = im[y0:y1].astype(np.int16)
    if row.size == 0:
        return False
    a, b = max(0, round(ln["x"] * k)), min(w, round((ln["x"] + ln["w"]) * k))
    page = np.median(row.reshape(-1, 3), axis=0)
    ink = (np.abs(row - page).max(axis=2) > 90).any(axis=0)
    near = 3 * (y1 - y0)
    side = np.concatenate([ink[max(0, a - near):max(0, a - 3)], ink[min(w, b + 3):min(w, b + near)]])
    return bool(side.sum() > 0.35 * (y1 - y0))


def headline(lines: list[dict], screen: dict | None, w: int, h: int, im: np.ndarray | None = None, k: float = 1.0) -> list[str]:
    """The picture's own headline: its biggest lines outside the screen, top first. [] when any of it could not be read: a
    wrong word in a video is worse than none."""
    if not screen:
        return []
    least = 0.007 if screen["w"] == 1.0 else 0.012
    big = [ln for ln in lines if ln["h"] >= least * h and not (screen["y"] * h - 4 < ln["y"] + ln["h"] / 2 < (screen["y"] + screen["h"]) * h
           and screen["x"] * w < ln["x"] + ln["w"] / 2 < (screen["x"] + screen["w"]) * w)]
    big = [ln for ln in big if re.search(rf"[A-Za-z]{{3}}|[{CJK}]{{2}}", _tidy(ln["text"]))]
    if not big:
        return []
    top = max(map(_size, big))
    big = sorted((ln for ln in big if _size(ln) >= 0.74 * top), key=lambda ln: ln["y"])
    first = max(range(len(big)), key=lambda i: _size(big[i]))
    a = b = first  # the lines that stand together with the biggest one; a title further off is the app's own
    while a and big[a]["y"] - (big[a - 1]["y"] + big[a - 1]["h"]) < 1.3 * top:
        a -= 1
    while b < len(big) - 1 and big[b + 1]["y"] - (big[b]["y"] + big[b]["h"]) < 1.3 * top:
        b += 1
    big = big[a:b + 1][:4]
    got = [_tidy(ln["text"]) for ln in big]
    if any(t.count('"') % 2 or re.search(r"[|~^_\\<>{}]", t) for t in got) or (im is not None and any(_unread(im, ln, k) for ln in big)):
        return []
    return got


def same(a: Path, b: Path) -> bool:
    """Do two pictures show the same thing?"""
    x, y = (cv2.resize(_load(p)[0], (48, 96), interpolation=cv2.INTER_AREA).astype(np.int16) for p in (a, b))
    return bool(np.abs(x - y).mean() < 3)


def look(path: Path, lines: list[dict], art: bool) -> dict:
    im, k = _load(path)
    h, w = im.shape[:2]
    screen = screen_of(im) if art else {"x": 0.0, "y": 0.0, "w": 1.0, "h": 1.0, "cut": False}
    s = screen or {"x": 0.0, "y": 0.0, "w": 1.0, "h": 1.0}
    crop = im[round(s["y"] * h):round((s["y"] + s["h"]) * h), round(s["x"] * w):round((s["x"] + s["w"]) * w)]
    def whole(boxes: list[dict]) -> list[dict]:
        return [{**p, "x": s["x"] + p["x"] * s["w"], "y": s["y"] + p["y"] * s["h"], "w": p["w"] * s["w"], "h": p["h"] * s["h"]} for p in boxes]

    pieces, focus = whole(find_pieces(crop)), whole(find_focus(crop))
    hsv = cv2.cvtColor(crop, cv2.COLOR_BGR2HSV)
    boxes = [{"text": _tidy(ln["text"]), "x": ln["x"] * k / w, "y": ln["y"] * k / h, "w": ln["w"] * k / w, "h": ln["h"] * k / h} for ln in lines]
    # How much of the screen shows anything at all: a page caught while it loads, or a dark one, tells nothing on a phone.
    gray = cv2.cvtColor(crop, cv2.COLOR_BGR2GRAY)
    near = cv2.dilate((np.abs(cv2.Laplacian(gray, cv2.CV_32F)) > 40).astype(np.uint8), np.ones((9, 9), np.uint8))
    return {"v": VERSION, "full": round(float(near.mean()), 3), "screen": screen, "headline": headline(lines, screen if art else None, round(w / k), round(h / k), im, k), "words": boxes[:60], "pieces": pieces, "focus": focus,
            "colors": find_colors(crop), "light": round(float(hsv[:, :, 2].mean()) / 255, 3), "vivid": round(float(hsv[:, :, 1].mean()) / 255, 3)}


def read(files: list[tuple[Path, bool]], lang: str = "en") -> list[dict]:
    """[(picture, is it finished store art)] -> their records, studied once a file."""
    out: dict[Path, dict] = {}
    todo = []
    for p, art in files:
        side = p.with_name(p.stem + ".look.json")
        st = p.stat()
        try:
            had = json.loads(side.read_text(encoding="utf-8"))
            if had.get("v") == VERSION and had.get("file") == [st.st_size, st.st_mtime_ns] and had.get("lang") == lang and had.get("art") == art:
                out[p] = had
                continue
        except (OSError, ValueError):
            pass
        todo.append((p, art, side, st))
    said = words_in([p for p, *_ in todo], lang)
    for p, art, side, st in todo:
        rec = {**look(p, said.get(str(p.resolve()), []), art), "file": [st.st_size, st.st_mtime_ns], "lang": lang, "art": art}
        side.write_text(json.dumps(rec, ensure_ascii=False), encoding="utf-8")
        out[p] = rec
    return [out[p] for p, _ in files]
