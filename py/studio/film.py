"""
FILE: py/studio/film.py
PURPOSE: The director of app videos (studio.product): turns a kit's pictures, words and colours into a creative direction
         of its own, then into a storyboard on a beat grid. src/Film.tsx draws the storyboard; studio.score plays it.
OVERVIEW: direct(kit, looks): one direction for an app. Its traits (warm, energy, soft, retro, play) are measured from the
            pictures' colours and the app's own words; each choice (type, how words move, cuts, pattern, texture, opening,
            song) is drawn from shared/film-language.json among the ones close to those traits, away from the ones the last
            videos used. "Another take" (take + 1) draws again, away from this app's own earlier takes.
          storyboard(kit, looks, direction, preset, fps): shots as data: which part of which picture, how the camera moves over it, the
            words, the cut in. Lengths are whole or half beats, long enough to read (or to hear) the words.
          sounds(film): the effects that belong to what happens on screen.
DEPENDENCIES: studio.pictures (looks), shared/film-language.json. No network, no AI.
USAGE: from studio import film; d = film.direct(kit, looks); f = film.storyboard(kit, looks, d, preset, 30)
NOTES: Everything drawn at random comes from the app's name and take: the same take gives the same film.
       A direction is plain data: a person or an AI agent can set any part of it (check_direction names what is allowed).
"""
from __future__ import annotations

import colorsys
import hashlib
import itertools
import json
import math
import random
import re

from studio.config import ROOT

LANG = json.loads((ROOT / "shared" / "film-language.json").read_text(encoding="utf-8"))
SCALES = tuple(LANG["scales"])
LENGTHS = {"short": 16.0, "full": 34.0}
PARTS = ("type", "words", "pattern", "texture", "opening", "ending", "song")  # what a person can hold still between takes
CJK = re.compile(r"[\u3040-\u30ff\u3400-\u9fff]")


# ---------- colour ----------

def rgb(c: str) -> tuple[float, float, float]:
    return tuple(int(c[i:i + 2], 16) / 255 for i in (1, 3, 5))  # type: ignore[return-value]


def lum(c: str) -> float:
    lin = [v / 12.92 if v <= 0.03928 else ((v + 0.055) / 1.055) ** 2.4 for v in rgb(c)]
    return 0.2126 * lin[0] + 0.7152 * lin[1] + 0.0722 * lin[2]


def contrast(a: str, b: str) -> float:
    la, lb = sorted((lum(a), lum(b)), reverse=True)
    return (la + 0.05) / (lb + 0.05)


def apart(a: str, b: str) -> float:
    """How different two colours look, roughly 0..1 (redmean)."""
    x, y = [v * 255 for v in rgb(a)], [v * 255 for v in rgb(b)]
    r = (x[0] + y[0]) / 2
    return math.sqrt((2 + r / 256) * (x[0] - y[0]) ** 2 + 4 * (x[1] - y[1]) ** 2 + (2 + (255 - r) / 256) * (x[2] - y[2]) ** 2) / 765


def paints(brand: dict, looks: list[dict]) -> list[dict]:
    """The film's colours: the brand's own first (when it has any), then the strongest different ones the app itself uses. Each comes with
    an ink that reads on it (4.5:1) and a partner that stands out against it."""
    votes: dict[str, float] = {}
    for lk in looks:
        for i, c in enumerate(lk["colors"]):
            votes[c] = votes.get(c, 0) + 1 / (i + 1.5)

    def worth(c: str) -> float:
        _, l, s = colorsys.rgb_to_hls(*rgb(c))
        muddy = 0.25 if s < 0.45 and 0.2 < l < 0.75 else 1.0  # skin and shadow, not a colour anyone chose
        return votes[c] * (0.35 + s) * muddy

    ground = brand.get("background")
    if not ground:  # no brand colours given: the app's own strongest one, wherever the eye meets it first
        ground = max(votes, key=worth) if votes else "#16131c"
    found = [ground]
    for c in [brand.get("accent"), brand.get("primary"), *sorted(votes, key=worth, reverse=True)]:
        if c and all(apart(c, o) > 0.2 for o in found) and (c not in votes or worth(c) > 0.09):
            found.append(c)
        if len(found) >= 6:
            break
    deep, pale = min(found + ["#16131c"], key=lum), max(found + ["#fffaf0"], key=lum)
    if lum(deep) > 0.03:
        deep = "#16131c"
    if lum(pale) < 0.75:
        pale = "#fffaf0"
    for c in (deep, pale):  # a film needs a dark and a light ground to cut between
        if all(apart(c, o) > 0.12 for o in found):
            found.append(c)
    out = []
    for c in found:
        ink = max((deep, pale), key=lambda x: contrast(x, c))
        if contrast(ink, c) < 4.5:
            ink = "#ffffff" if contrast("#ffffff", c) > contrast("#0c0a10", c) else "#0c0a10"
        mates = sorted((o for o in found if o != c), key=lambda o: -(contrast(o, c) ** 0.5) * (0.5 + colorsys.rgb_to_hls(*rgb(o))[2]))
        mate = next((o for o in mates if contrast(o, c) > 1.7), ink)
        # A pattern on this ground: a colour before black or white, which turn to grey or glare at that size.
        wash = max((o for o in found if o != c and contrast(o, c) > 1.35), key=lambda o: colorsys.rgb_to_hls(*rgb(o))[2] * (1 - abs(colorsys.rgb_to_hls(*rgb(o))[1] - 0.5)), default=mate)
        out.append({"bg": c, "ink": ink, "mate": mate, "wash": wash, "onMate": max((deep, pale, "#ffffff"), key=lambda x: contrast(x, mate))})
    return out


# ---------- the app's character ----------

def words_of(kit: dict, looks: list[dict]) -> str:
    said = [kit["app"]["name"], kit["app"].get("tagline") or "", kit["app"].get("about") or ""]
    said += [s.get("caption") or "" for s in kit.get("screens", [])] + [ln["text"] for ln in kit.get("changelog", [])]
    said += [t for lk in looks for t in lk["headline"]]
    return " ".join(said).lower()


def language(kit: dict, looks: list[dict]) -> str:
    """The language of the video's words: the kit's own when it says, else what its words are written in."""
    said = " ".join([kit["app"].get("tagline") or "", *(s.get("caption") or "" for s in kit.get("screens", [])), *(t for lk in looks for t in lk["headline"])])
    return "ja" if len(CJK.findall(said)) > 0.2 * max(1, len(said.replace(" ", ""))) else "en"


def traits(kit: dict, looks: list[dict]) -> tuple[dict, list[str]]:
    """Five numbers, -1 to 1, from the pictures' colours and the app's words; and the topics the words belong to."""
    t = dict.fromkeys(SCALES, 0.0)
    colors = [c for lk in looks for c in lk["colors"][:4]] + [kit.get("brand", {}).get("colors", {}).get("background") or "#888888"] * 3
    warm = play = dark = 0.0
    for c in colors:
        h, l, s = colorsys.rgb_to_hls(*rgb(c))
        warm += s * math.cos((h - 0.07) * 2 * math.pi)
        play += s
        dark += 1 - l
    n = len(colors)
    t["warm"] = 2.2 * warm / n
    t["play"] = 1.6 * (play / n - 0.38)
    t["energy"] = 1.4 * (play / n - 0.35)
    t["soft"] = 1.2 * (0.55 - dark / n)
    said = words_of(kit, looks)
    topics = []
    for name, topic in LANG["topics"].items():
        hits = sum(1 for w in topic["words"] if (re.search(rf"\b{re.escape(w)}\b", said) if w.isascii() else w in said))
        if hits >= (1 if name == "past" else 2) or (hits and len(said) < 160):
            topics.append((hits, name))
            for k, v in topic["shift"].items():
                t[k] += v * min(1.4, 0.7 + 0.2 * hits)
    return {k: round(max(-1.0, min(1.0, v)), 3) for k, v in t.items()}, [n for _, n in sorted(topics, reverse=True)][:3]


def _draw(rng: random.Random, options: dict, t: dict, used: list, boost: dict | None = None, k: float = 1.5) -> str:
    """One option: near the traits is likely, far is unlikely, lately used is unlikely. Never a fixed rule."""
    names = list(options)
    weights = []
    for n in names:
        at = options[n]["at"]
        d = sum((t[s] - at.get(s, 0)) ** 2 for s in SCALES)
        w = math.exp(-k * d) + 0.004
        for i, u in enumerate(used):  # newest first
            if u == n:
                w *= 0.06 + 0.15 * min(i, 4)
        weights.append(w * (boost or {}).get(n, 1.0))
    return rng.choices(names, weights)[0]


def direct(kit: dict, looks: list[dict], take: int = 0, past: list[dict] | None = None, hold: dict | None = None) -> dict:
    """The direction of one take. past: directions used lately, newest first. hold: parts the person set themselves."""
    rng = random.Random(int(hashlib.sha256(f"{kit['app']['name'].lower()}|{take}".encode()).hexdigest()[:12], 16))
    t, topics = traits(kit, looks)
    # A later take also leans somewhere else: it is another idea, not the same one reshuffled.
    lean = {s: round(max(-1.0, min(1.0, t[s] + (rng.uniform(-0.55, 0.55) if take else rng.uniform(-0.12, 0.12)))), 3) for s in SCALES}
    past = (past or [])[:6]
    lang = language(kit, looks)
    n_pics = sum(1 for lk in looks if lk["screen"])
    openings = {n: o for n, o in LANG["openings"].items() if o["needs"] <= max(n_pics, 0) and (not o.get("photo") or any(photo(lk) >= 0.2 for lk in looks)) and sum(map(len, map(flying, looks))) >= o.get("pieces", 0)}
    d = {"take": take, "lang": lang, "traits": t, "topics": topics,
         "type": _draw(rng, LANG["type"][lang], lean, [p.get("type") for p in past]),
         "words": _draw(rng, LANG["words"], lean, [p.get("words") for p in past]),
         "pattern": _draw(rng, LANG["patterns"], lean, [p.get("pattern") for p in past]),
         "texture": _draw(rng, LANG["textures"], lean, [p.get("texture") for p in past]),
         "opening": _draw(rng, openings, lean, [p.get("opening") for p in past], k=0.8),
         "song": _draw(rng, LANG["songs"], lean, [p.get("song") for p in past])}
    boost: dict[str, float] = {}
    for name in topics:
        for c, v in LANG["topics"][name]["cuts"].items():
            boost[c] = max(boost.get(c, 1.0), v)
    used = [c for p in past[:2] for c in p.get("cuts", [])]
    everyday = {n: o for n, o in LANG["cuts"].items() if not o.get("rare")}
    first = _draw(rng, everyday, lean, used, boost)
    second = _draw(rng, {n: o for n, o in everyday.items() if n != first}, lean, used, boost)
    # The rare ones belong to a topic (a shutter for a camera app): without it, a plain third cut.
    rare = {n: o for n, o in LANG["cuts"].items() if o.get("rare") and boost.get(n, 1) > 1} or {n: o for n, o in everyday.items() if n not in (first, second)}
    d["cuts"] = [first, second, _draw(rng, rare, lean, used, boost)]
    song = LANG["songs"][d["song"]]
    d["bpm"] = rng.randint(*song["bpm"])
    d["key"] = rng.randint(0, 11)
    d["chords"] = rng.choice(song["chords"])
    d["seed"] = rng.randrange(1 << 30)
    icon = ((kit.get("brand") or {}).get("logo") or {}).get("width") or 0
    endings = {n: o for n, o in LANG["endings"].items() if o.get("needs", 0) <= n_pics and icon >= o.get("icon", 0) and sum(map(len, map(flying, looks))) >= o.get("pieces", 0)}
    d["ending"] = _draw(rng, endings, lean, [p.get("ending") for p in past], k=0.6)
    return held(d, hold or {})


def held(d: dict, parts: dict) -> dict:
    """The same direction with some parts set by hand."""
    parts = {k: v for k, v in parts.items() if k != "type" or v in LANG["type"][d["lang"]]}  # a type pair may be the other language's
    d = {**d, **parts}
    if "song" in parts:
        song, rng = LANG["songs"][d["song"]], random.Random(d["seed"])
        d["bpm"], d["chords"] = rng.randint(*song["bpm"]), rng.choice(song["chords"])
    return d


def choices(lang: str = "en") -> dict:
    """What each part of a direction can be (the page and the MCP tool show these)."""
    return {"type": list(LANG["type"][lang]), "words": list(LANG["words"]), "pattern": list(LANG["patterns"]), "texture": list(LANG["textures"]),
            "opening": list(LANG["openings"]), "ending": list(LANG["endings"]), "song": list(LANG["songs"]), "cuts": list(LANG["cuts"])}


def check_direction(v) -> tuple[dict, list[str]]:
    """The parts of a direction someone set: (the good ones, what is wrong with the rest)."""
    if not isinstance(v, dict):
        return {}, ["look must be an object of parts: " + ", ".join(PARTS)]
    ok, bad = {}, []
    for k, x in v.items():
        allowed = [*LANG["type"]["en"], *LANG["type"]["ja"]] if k == "type" else choices().get(k) if k in PARTS else None
        if allowed is None:
            bad.append(f"look.{k} is not a part; the parts are {', '.join(PARTS)}")
        elif x in (None, "", "auto"):
            continue
        elif x not in allowed:
            bad.append(f"look.{k} must be one of {', '.join(dict.fromkeys(allowed))}")
        else:
            ok[k] = x
    return ok, bad


# ---------- words ----------

def wrap(text: str, most: int = 3, lang: str = "en", per: int = 0) -> list[str]:
    """A line of copy as 1 to most short lines that balance, about per letters each. A line break in the text is kept."""
    if "\n" in text:
        return [x.strip() for x in text.split("\n") if x.strip()][:most]
    per = per or (11 if lang == "ja" else 19)
    text = text.strip()
    if lang == "ja":
        if len(text) <= per:
            return [text] if text else []
        parts = [x for x in re.split(r"(?<=[。、！？!?])", text) if x]
        if len(parts) >= 2 and max(map(len, parts)) <= per + 4:
            return parts[:most]
        # A new word mostly starts where the writing changes from hiragana to kanji, katakana or letters, or after a mark.
        bits = [x for x in re.split(r"(?<=[\u3040-\u309f\u3001\u3002])(?=[^\u3040-\u309f\u3001\u3002])", text) if x]
        n = min(most, math.ceil(len(text) / per))
    else:
        bits = [w + " " for w in text.split()]
        n = min(most, max(1, math.ceil(len(text) / per)))
    if n == 1 or len(bits) < 2:
        return [text] if text else []
    best = None
    places = range(1, len(bits))
    for cuts in (c for k in range(1, n) for c in itertools.combinations(places, k)):
        at = (0, *cuts, len(bits))
        lines = ["".join(bits[a:b]).strip() for a, b in zip(at, at[1:])]
        score = 1.5 * max(map(len, lines)) + 0.3 * (max(map(len, lines)) - min(map(len, lines))) + 0.13 * per * len(lines)
        for x in lines[:-1]:
            score -= 7 if x[-1] in ".?!:。？！" else 2 if x[-1] in ",、" else 0  # a line that ends where the sentence does reads best
            score += 4 if x.split()[-1].lower() in SMALL else 0
        score += 9 * sum(bool(re.search(r"[.?!。？！]\s*\S", x)) for x in lines)
        if best is None or score < best[0]:
            best = (score, lines)
    return best[1] if best else [text]


def read_time(lines: list[str]) -> float:
    """Seconds it takes to read the words once, with the eye still finding them."""
    text = " ".join(lines)
    cjk = len(CJK.findall(text))
    return 0.55 + (cjk / 9 if cjk > 4 else len(text.split()) * 0.27)


def mend(lines: list[str], known: str) -> list[str]:
    """The reader's two habits put right: a full stop taken for a comma, and a small f inside a sentence taken for a capital."""
    out = []
    for i, ln in enumerate(lines):
        ln = re.sub(r"(?<=[a-z]),(?=\s+[A-Z][a-z])", ".", ln)
        ln = re.sub(r"(?<=[a-z,]\s)F(?=[a-z]+)", lambda m: "F" if re.search(rf"\b{re.escape(ln[m.start():].split()[0].strip('.,!?'))}\b", known) else "f", ln)
        out.append(re.sub(r",$", ".", ln) if i == len(lines) - 1 else ln)
    return out


def spoken(lines: list[str], lang: str) -> str:
    text = ("" if lang == "ja" else " ").join(lines)
    return text


# ---------- the storyboard ----------

def _rect(b: dict) -> dict:
    return {k: round(b[k], 5) for k in ("x", "y", "w", "h")}


def photo(lk: dict) -> float:
    """How much a picture is to look at (a photo, a drawing) and not to read (a screen of text), 0..1."""
    return lk["vivid"] * max(0.0, 1 - len(lk["words"]) / 26)


def _read_in(x: dict, lk: dict) -> bool:
    """Whether words large enough to read stand in this place."""
    return any(w["h"] > 0.04 * x["h"] and x["x"] <= w["x"] + w["w"] / 2 <= x["x"] + x["w"] and x["y"] <= w["y"] + w["h"] / 2 <= x["y"] + x["h"] for w in lk["words"])


def _count(x: dict, lk: dict) -> int:
    """Words inside a piece."""
    return sum(len(w["text"].split()) for w in lk["words"] if x["x"] <= w["x"] + w["w"] / 2 <= x["x"] + x["w"] and x["y"] <= w["y"] + w["h"] / 2 <= x["y"] + x["h"])


def flying(lk: dict) -> list[dict]:
    """The pieces of a screen that still read when they fly past: cards and buttons, not a hair line or the whole screen."""
    s = lk["screen"] or {"w": 1, "h": 1}
    return [x for x in lk["pieces"][:5] if x["score"] > 0.45 and x["w"] > 0.22 and x["h"] < 0.4 * s["h"] and _count(x, lk) < 40]


def _telling(x: dict, lk: dict, lines: list[str]) -> float:
    """How much a piece tells by itself: an empty box says nothing, one the headline speaks of says most."""
    inside = _count(x, lk)
    bare = 0.7 if x["w"] * x["h"] > 0.07 and 0 < inside < 9 and lk["vivid"] < 0.3 else 0.0
    return x["score"] + 0.6 * _speaks(x, lk["words"], lines) - bare


def _speaks(piece: dict, words: list[dict], lines: list[str]) -> float:
    """How much of the headline is about this piece: words they share, 0..1."""
    said = {w for w in re.findall(r"\w{3,}", " ".join(lines).lower())}
    inside = " ".join(w["text"].lower() for w in words if piece["x"] <= w["x"] + w["w"] / 2 <= piece["x"] + piece["w"] and piece["y"] - 0.02 <= w["y"] + w["h"] / 2 <= piece["y"] + piece["h"] + 0.04)
    return min(1.0, sum(w in inside for w in said) / 2)


def _nearer(it: dict, shape: float) -> dict:
    """A computer's or browser's screen, made for a big glass, in a small frame: the part of it (width / height = shape) with the most in it, large enough to read."""
    lk = it["look"]
    s = lk["screen"]
    if not s or it.get("clip") or s["w"] * it["w"] < 1.4 * shape * s["h"] * it["h"] or s["w"] * it["w"] < 1.2 * s["h"] * it["h"]:
        return it
    w = s["h"] * it["h"] * shape / it["w"]
    spots = [(x["score"] * (x["w"] * x["h"]) ** 0.5, x) for x in lk["pieces"]] + [(0.6 * x["score"] * (x["w"] * x["h"]) ** 0.5, x) for x in lk["focus"]]
    def worth(x0: float) -> float:
        return sum(v * max(0.0, min(x0 + w, q["x"] + q["w"]) - max(x0, q["x"])) / q["w"] for v, q in spots)
    left = max((s["x"] + (s["w"] - w) * k / 12 for k in range(13)), key=worth) if spots else s["x"] + (s["w"] - w) / 2
    keep = lambda boxes: [x for x in boxes if x["x"] >= left - 0.02 and x["x"] + x["w"] <= left + w + 0.02]  # noqa: E731
    return {**it, "look": {**lk, "screen": {**s, "x": left, "w": w}, "pieces": keep(lk["pieces"]) or lk["pieces"], "focus": keep(lk["focus"]) or lk["focus"]}}


class _Board:
    """Shots in the making: beats, colours and cuts are kept in step here."""

    def __init__(self, d: dict, colors: list[dict], fps: float, rng: random.Random):
        self.d, self.colors, self.fps, self.rng = d, colors, fps, rng
        self.beat = 60.0 / d["bpm"] * fps
        self.at = 0.0  # in beats
        self.shots: list[dict] = []
        self.spent: dict[str, int] = {}
        self.way = rng.choice((1, -1))

    def paint(self, avoid: str = "", want: str = "") -> dict:
        if want:
            return next((c for c in self.colors if c["bg"] == want), self.colors[0])
        last = [s["paint"]["bg"] for s in self.shots[-2:]] + [avoid]
        fresh = [c for c in self.colors[:6] if c["bg"] not in last] or self.colors
        return self.rng.choice(fresh[:3])

    def cut(self, big: bool = False) -> dict:
        if not self.shots:
            return {"how": "hard", "frames": 0, "way": 1}
        main, other, special = self.d["cuts"]
        name = special if big else self.rng.choices((main, other), (3, 1))[0]
        most = LANG["cuts"][name].get("most")
        if most and self.spent.get(name, 0) >= most:
            name = main
        self.spent[name] = self.spent.get(name, 0) + 1
        self.way = -self.way
        return {"how": name, "frames": round(LANG["cuts"][name]["frames"] * self.fps / 30), "way": self.way}

    def add(self, stage: str, beats: float, paint: dict, cut: dict | None = None, **more) -> dict:
        a, b = round(self.at * self.beat), round((self.at + beats) * self.beat)
        shot = {"id": f"{len(self.shots) + 1}-{stage}", "stage": stage, "from": a, "dur": b - a, "beats": beats, "paint": paint, "cut": cut or self.cut(),
                "lines": [], "how": self.d["words"], **more}
        shot["cut"]["frames"] = min(shot["cut"]["frames"], max(0, (b - a) // 2))
        self.shots.append(shot)
        self.at += beats
        return shot

    def reach(self, beats: float) -> None:
        """Hold the shots longer, a beat each from the longest on, until the film is this many beats. Quick ones stay quick."""
        slow = sorted((s for s in self.shots if s["beats"] >= 2), key=lambda s: -s["beats"]) or self.shots
        for i in range(max(0, math.ceil(beats - self.at))):
            slow[i % len(slow)]["beats"] += 1
        self.at = 0.0
        for s in self.shots:
            a, b = round(self.at * self.beat), round((self.at + s["beats"]) * self.beat)
            s["from"], s["dur"] = a, b - a
            self.at += s["beats"]

    def need(self, lines: list[str], least: float, say: float = 0.0) -> float:
        """Beats: enough to read the words (or to say them), in whole beats."""
        sec = max(read_time(lines) if lines else 0.0, say + 0.35 if say else 0.0)
        return max(least, math.ceil(sec * self.fps / self.beat - 0.12))


def storyboard(kit: dict, items: list[dict], d: dict, colors: list[dict], p: dict, fps: float, length: str = "short", end: dict | None = None,
               said: dict[str, float] | None = None, limit: float = 0.0) -> dict:
    """The film: {"bpm", "shots", ...}. items: the kit's pictures and recordings in order, each {"id", "src", "w", "h", "look", "lines", "clip"?, "before"?}.
    said: how long each line takes to say (seconds, by its words), when there is a voice. limit: the longest it may be."""
    rng = random.Random(d["seed"])
    b = _Board(d, colors, fps, rng)
    said = said or {}
    lang = d["lang"]
    say = lambda lines: said.get(spoken(lines, lang), 0.0)  # noqa: E731
    room = min(LENGTHS[length], limit or 999.0)
    if said and length == "short":
        room = min(limit or 999.0, 18.0)  # words take longer to say than to read, but "15 s" stays near its word
    seconds = lambda beats: beats * b.beat / fps  # noqa: E731
    brand = colors[0]

    def pic(it: dict, box: dict | None = None) -> dict:
        lk = it["look"]
        out = {"src": it["src"], "w": it["w"], "h": it["h"], "crop": _rect(box or lk["screen"] or {"x": 0, "y": 0, "w": 1, "h": 1})}
        if it.get("clip"):
            out["clip"] = max(1, math.floor(it["clip"] * fps))
        return out

    def close(it: dict, under: bool = False) -> list[dict]:
        """Places for a close-up in this picture: its liveliest spots, then its big pieces. `under` a headline, only places
        with no words of their own that can be read (none, when all have some): two texts on one spot are a muddle."""
        lk = it["look"]
        big = [x for x in lk["pieces"] if x["w"] * x["h"] > 0.05]
        places = lk["focus"][:2] + big[:2]
        if under:
            return [_rect(x) for x in places if not _read_in(x, lk)]
        return [_rect(x) for x in places] or [_rect(lk["screen"] or {"x": 0, "y": 0, "w": 1, "h": 1})]

    wide = p["width"] > 1.2 * p["height"]
    items = [_nearer(it, 0.86 if p["height"] > 1.2 * p["width"] else 1.15) for it in items]  # a whole desktop would be a stamp: go to the part that matters
    squash = lambda t: re.sub(r"[\W_]+", "", FIRM.sub("", t.strip())).lower()  # noqa: E731
    for it in items:
        it["lines"] = reflow(it["lines"], lang) if it["lines"] else []
        if squash("".join(it["lines"])) == squash(kit["app"]["name"]):
            it["lines"] = []  # the name comes at the end; it is not a reason to watch
        elif not wide and max(map(len, it["lines"]), default=0) > (9 if lang == "ja" else 16):  # one long line is small on a phone
            it["lines"] = wrap(spoken(it["lines"], lang), 3, lang, 8 if lang == "ja" else 14)
        elif wide and it["lines"]:  # beside the picture there is height, not width: more and shorter lines are bigger words
            it["lines"] = wrap(spoken(it["lines"], lang), 4, lang, 7 if lang == "ja" else 12)
    lead = next((i for i, it in enumerate(items) if it["lines"]), 0)
    rest = [*items[:lead], *items[lead + 1:]]

    def turns(left: list[dict], quiet: bool) -> list[dict]:
        """Two pictures with nothing to say do not follow each other while there is one that has. quiet: the one before them had none."""
        left, out = list(left), []
        while left:
            out.append(left.pop(next((i for i, it in enumerate(left) if it["lines"]), 0) if quiet else 0))
            quiet = not out[-1]["lines"]
        return out

    items = [items[lead], *turns(rest, not items[lead]["lines"])]  # the first words open the film over their own picture, and are not said twice
    shown = [it for it in items if it["look"]["screen"]] or items
    lively = sorted(shown, key=lambda it: -(it["look"]["vivid"] + (it["look"]["focus"][0]["score"] if it["look"]["focus"] else 0) - len(it["look"]["words"]) / 40))
    pieces = sorted(((x["score"], i, x, it) for it in shown for i, x in enumerate(it["look"]["pieces"][:4])), key=lambda q: (-q[0], q[1]))
    hook = next((it["lines"] for it in items if it["lines"]), None) or wrap(kit["app"].get("tagline") or kit["app"]["name"], 3, lang)
    how = d["opening"]
    # Openings that go close need something to see up close; a screen of text gets one that shows it whole.
    fly = sorted(((x["score"], i, x, it) for it in shown for i, x in enumerate(flying(it["look"]))), key=lambda q: (q[1], -q[0]))
    talk = [spoken(it["lines"], lang) for it in items if it["lines"] and it["lines"] != hook]
    if (how in ("window", "burst", "macro") and photo((lively[0] if how != "macro" else items[0])["look"]) < 0.2) or (how == "storm" and len(fly) < 5) or (how == "roll" and len(talk) < 2):
        how = rng.choice(["wall"] * (len(shown) >= 4) + ["pile"] * (len(shown) >= 3) + ["storm"] * (len(fly) >= 5) + ["roll"] * (len(talk) >= 2) or ["type"])

    if how in ("type", "roll", "storm"):  # the first picture comes after these, without its words
        items[1:] = turns(items[1:], True)

    # ----- the opening: words and movement in the first second -----
    if how == "burst" and len(shown) < 2:
        how = "macro"
    if how == "burst":
        text = " ".join(hook) if lang != "ja" else None
        bits = [x for x in (wrap("".join(hook), 3, "ja") if lang == "ja" else _chunks(text or "", 4))]
        for i, bit in enumerate(bits):
            it = lively[i % len(lively)] if i else items[0]
            c = close(it)[0]
            b.add("macro", max(1, round(0.42 * fps / b.beat)), b.paint(), {"how": "hard", "frames": 0, "way": 1} if i else None, pics=[pic(it)],
                  cam=[{"at": 0, "rect": c, "z": 1.0 + 0.12 * (i % 2)}], lines=[bit], how="slam", big=True, say=spoken(hook, lang) if i == 0 else "")
        spare = b.need([], 0, say(hook)) - b.at
        if spare > 0:  # the last punch holds until the voice is done
            b.at += spare
            b.shots[-1]["beats"] += spare
            b.shots[-1]["dur"] = round(b.at * b.beat) - b.shots[-1]["from"]
    elif how == "pile":
        cards = [pic(it, close(it)[0] if photo(it["look"]) >= 0.2 or not it["look"]["pieces"] else max(it["look"]["pieces"][:5], key=lambda q: min(1.0, _telling(q, it["look"], it["lines"])) + (q["w"] * q["h"]) ** 0.5)) for it in reversed(lively[:5])]  # the best one lands last and stays on top
        n = max(b.need(hook, 5, say(hook)), len(cards) + 1)
        b.add("pile", n, b.paint(), pics=cards, hits=[round(i * b.beat) for i in range(len(cards))], lines=hook, how="tabs", say=spoken(hook, lang))
    elif how == "window":
        it = lively[0]
        b.add("window", b.need(hook, 4, say(hook)), b.paint(), pics=[pic(it)], cam=[{"at": 0, "rect": close(it)[0], "z": 1.0}], lines=hook, how="slam", say=spoken(hook, lang))
    elif how == "storm":
        b.add("storm", b.need(hook, 5, say(hook)), b.paint(), pics=[pic(it, x) for _, _, x, it in fly[:9]], lines=hook, how="tabs", say=spoken(hook, lang))
    elif how == "roll":
        b.add("roll", b.need(hook, 5, say(hook)), b.paint(), roll=talk[:6], lines=hook, how=d["words"], hits=[round(b.beat * 2)], say=spoken(hook, lang))
    elif how == "wall":
        b.add("wall", b.need(hook, 4, say(hook)), b.paint(), pics=[pic(it) for it in shown[:8]], lines=hook, how="tabs", say=spoken(hook, lang))
    elif how == "type":
        big = wrap(spoken(hook, lang), 4, lang, 6 if lang == "ja" else 11)  # one idea filling the frame
        b.add("type", b.need(hook, 3, say(hook)), brand, lines=big, how="slam", big=True, flips=[c["bg"] for c in colors[1:4]], say=spoken(hook, lang))
        if items[0].get("before"):
            pass  # its before and after comes next
        elif photo(items[0]["look"]) >= 0.2:
            b.add("macro", 2, b.paint(), pics=[pic(items[0])], cam=_moves(rng, close(items[0]), 1, b))
        else:
            b.add("card", 2, b.paint(), pics=[pic(items[0])])
    else:
        n = b.need(hook, 4, say(hook))
        b.add("macro", n, b.paint(), pics=[pic(items[0])], cam=_moves(rng, close(items[0], True) or close(items[0]), n, b), lines=hook, how="tabs" if d["words"] == "tabs" else "mark", say=spoken(hook, lang))

    # ----- the middle: one idea a shot, never the same staging twice running -----
    n_end = b.need([kit["app"]["name"], kit["app"].get("tagline") or "", (end or {}).get("cta", "")], 5, say([(end or {}).get("say", "")]))
    if not said:
        n_end = min(n_end, max(5, math.ceil(4.2 * fps / b.beat)))  # a card that stands still is not watched
    counts: dict[str, int] = {}
    last = how
    rest = items if how in ("type", "roll", "storm") and (how != "type" or items[0].get("before")) else items[1:]
    if rest is items:  # its words are said; its picture has not been seen
        rest = [{**items[0], "lines": []}, *items[1:]]
    left = len(rest)
    for i, it in enumerate(rest):
        lines, lk = it["lines"], it["look"]
        options: dict[str, float] = {}
        if lk["screen"]:
            options["hero"] = 1.0
            # A close-up is for a photo or a drawing; words over a screen full of words are a muddle.
            options["macro"] = 1.6 * photo(lk) if photo(lk) > 0.15 and close(it, bool(lines)) else 0.0
            # Alone on the screen a piece must fill it: a thin button does not. One the words speak of comes first.
            shape = lambda x: x["w"] * it["w"] / (x["h"] * it["h"])  # noqa: E731
            strong = sorted((x for x in lk["pieces"] if x["score"] > 0.6 and shape(x) < 2.9 and x["w"] > 0.3 and _telling(x, lk, lines) > 0.5), key=lambda x: -_telling(x, lk, lines))
            if strong:
                options["piece"] = 0.55 + 0.35 * strong[0]["score"]
            if len(strong) >= 3:
                options["spread"] = 0.9
        else:
            options["card"] = 1.0
        if not lines and lk["screen"]:
            options = {"card": 1.0, "macro": options["macro"]}  # with nothing to say the picture has the whole frame
        if it.get("clip"):
            options = {"hero": 1.0}
        if it.get("before"):
            options = {"compare": 1.0}
        for k in options:
            options[k] *= (0.12 if k == last else 1.0) * 0.6 ** counts.get(k, 0)
        stage = rng.choices(list(options), list(options.values()))[0]
        n = b.need(lines, 3 if d["traits"]["energy"] > 0.35 and b.beat / fps > 0.5 else 4, say(lines))
        if it.get("clip"):
            n = max(n, min(math.ceil(it["clip"] * fps / b.beat), math.ceil(9 * fps / b.beat)))
        if not lines and not it.get("clip"):
            n = 2 if b.beat / fps > 0.5 else 3  # looked at, not read
        if stage == "compare":  # both screens have to be seen, with words or without
            n = max(n, math.ceil(4.2 * fps / b.beat))
        if i and seconds(b.at + n + n_end) > room and left > 0:
            break
        left -= 1
        common = {"lines": lines, "say": spoken(lines, lang) if lines else ""}
        paint = b.paint(avoid=lk["colors"][0] if lk["colors"] else "")
        if stage == "hero":
            pops = []
            if lk["pieces"] and not it.get("clip"):
                x = max(lk["pieces"][:5], key=lambda q: min(1.0, _telling(q, lk, lines)) + 2 * (q["w"] * q["h"]) ** 0.5)
                button = x["w"] * it["w"] > 3 * x["h"] * it["h"] and 0 < _count(x, lk) <= 3  # it is pressed, not only shown
                pops = [{"rect": _rect(x), "at": round(b.beat * min(2, n - 1)), "tilt": rng.uniform(-5, 5), **({"tap": round(b.beat * min(3, n - 0.75))} if button else {})}]
            b.add("hero", n, paint, b.cut(big=i == 0), pics=[pic(it)], pops=pops, side=rng.choice((1, -1)), clip=it.get("clip"), **common)
        elif stage == "compare":
            b.add("compare", n, paint, pics=[pic(it), {**pic(it), "src": it["before"]}], side=rng.choice((1, -1)), **common)
        elif stage == "piece":
            x = strong[0]
            b.add("piece", n, paint, b.cut(big=i == 0), pics=[pic(it, x)], tilt=rng.uniform(-6, 6), **common)
        elif stage == "spread":
            b.add("spread", n, paint, pics=[pic(it, x) for x in strong[:4]], hits=[round(k * b.beat * 0.5) for k in range(4)], tilt=rng.uniform(-7, 7), **common)
        elif stage == "card":
            b.add("card", n, paint, pics=[pic(it)], **common)
        else:
            b.add("macro", n, paint, b.cut(big=i == 0), pics=[pic(it)], cam=_moves(rng, close(it, bool(lines)), n, b), **{**common, "how": "tabs" if d["words"] == "tabs" else "mark"})
        counts[stage] = counts.get(stage, 0) + 1
        last = stage
    for text in (end or {}).get("news", [])[:3]:
        lines = wrap(text, 3, lang)
        n = b.need(lines, 3, say(lines))
        if seconds(b.at + n + n_end) > room:
            break
        b.add("type", n, b.paint(), lines=lines, how=d["words"], say=spoken(lines, lang))

    # ----- a last look back, when there is room and the app is lively -----
    n = 0.5 if b.beat / fps > 0.5 else 1
    if len(lively) >= 3 and d["traits"]["energy"] > 0 and seconds(b.at + 3 * n + n_end) <= room and how != "burst":
        for it in rng.sample(lively[:5], 3):
            cut = {"how": "hard", "frames": 0, "way": 1}
            if photo(it["look"]) >= 0.2:
                b.add("macro", n, b.paint(), cut, pics=[pic(it)], cam=[{"at": 0, "rect": close(it)[0], "z": 1.1}])
            else:
                b.add("card", n, b.paint(), cut, pics=[pic(it)], still=True)
    # ----- too short for its preset: parts not seen yet come before any shot is held longer -----
    least = (p.get("minSec") or 0) + 0.2  # YouTube and the stores have a shortest length too
    seen = [(q["src"], q["crop"]) for s in b.shots for q in s.get("pics") or []]
    unseen = [("card", it, x) for _, _, x, it in pieces if 0.06 < x["w"] * x["h"] < 0.8 and (it["src"], pic(it, x)["crop"]) not in seen]
    unseen += [("macro", it, x) for it in lively for x in it["look"]["focus"][:2]]
    for stage, it, x in (unseen[:6] if len(items) < 4 else []):
        if seconds(b.at + n_end) >= max(least, 9.0):
            break
        if stage == "card":
            b.add("card", 3, b.paint(), pics=[pic(it, x)])
        else:
            b.add("macro", 3, b.paint(), pics=[pic(it)], cam=[{"at": 0, "rect": _rect(x), "z": 1.0}, {"at": round(b.beat * 1.5), "rect": _rect(x), "z": 1.25}])
    if seconds(b.at + n_end) < least:
        b.reach((p["minSec"] + 0.2) * fps / b.beat - n_end)
    around = [pic(it, x) for _, _, x, it in pieces if 0.25 < x["w"] / x["h"] * (it["w"] / it["h"]) < 4.2][:4]
    ending = d.get("ending") or "pieces"
    if ending == "phone":  # the screen the film opened on, now in someone's hand
        around = [pic(items[0])] if items else []
    b.add("end", n_end, brand, b.cut(big=True), pics=[] if ending in ("icon", "name") else around, ending=ending, lines=[kit["app"]["name"]], how=d["words"], say=(end or {}).get("say", ""), hits=[round(b.beat * k) for k in range(3)])
    kinds = LANG["type"][lang][d["type"]]
    return {"bpm": d["bpm"], "beat": round(b.beat, 4), "shots": b.shots, "durationInFrames": b.shots[-1]["from"] + b.shots[-1]["dur"], "lang": lang, "seed": d["seed"],
            "type": {k: kinds.get(k) for k in ("display", "weight", "body", "track", "lead", "upper")}, "pattern": d["pattern"], "texture": d["texture"], "paints": colors[:6]}


def reflow(lines: list[str], lang: str) -> list[str]:
    """A headline read off a poster, broken for the video: the poster's own breaks unless one falls inside a sentence."""
    text = spoken(lines, lang)
    if len(lines) <= 3 and not any(re.search(r"[.?!。？！]\s*\S", x) for x in lines):
        return lines
    return wrap(text, 3, lang)


# "Demo LLC" on a page and "Demo合同会社" in a listing are one name.
FIRM = re.compile(r"[\s,]+(?:llc|inc|ltd|co|corp|gmbh|k\.k)\.?$|^(?:合同会社|株式会社|有限会社)\s*|\s*(?:合同会社|株式会社|有限会社)$", re.I)
SMALL = {"a", "an", "the", "to", "of", "in", "on", "for", "and", "or", "with", "your", "my", "is", "no", "one", "you", "at", "by"}


# Every kind of shot the storyboard makes (src/Film.tsx draws each), as someone watching would name it.
STAGES = {"macro": "close-up of the app's screen", "hero": "phone with the app's screen", "compare": "phone wiping from the old screen to the new one", "piece": "one piece of the app on its own",
          "card": "the app's screen on its own", "spread": "pieces of the app side by side", "pile": "pictures of the app thrown on a pile", "wall": "wall of the app's screens",
          "storm": "pieces of the app flying past the words", "roll": "lines running past like a wheel that stops on the words", "window": "words as a window onto the app's screen", "type": "words alone", "demo": "the app in use", "end": "end card"}


def seen(shot: dict) -> str:
    """What a shot shows, in plain words: the AI reviewer reads it beside the picture (studio.product.review_project)."""
    what, pics = STAGES[shot["stage"]], shot.get("pics") or []
    if pics and pics[0]["crop"]["w"] * pics[0]["w"] > pics[0]["crop"]["h"] * pics[0]["h"]:
        what = what.replace("phone", "computer screen", 1)
    if pics and pics[0].get("clip"):
        what += ", a recording playing"
    if shot.get("act"):
        what += ", a pointer types into it" if shot["act"]["kind"] == "type" else ", a pointer presses a button in it"
        what += " and the screen changes" if len(pics) > 1 else ""
    for x in (shot.get("pops") or [])[:1]:
        what += ", a piece lifting out of it" + (" and pressed" if x.get("tap") else "")
    return what


def _chunks(text: str, most: int) -> list[str]:
    """A headline as 2 to 4 punches, broken where it is balanced; little words stay with the word they lead to."""
    words = text.split()
    groups: list[str] = []
    for w in words:
        if groups and (groups[-1].split()[-1].lower() in SMALL or len(groups[-1]) + len(w) < 8):
            groups[-1] += " " + w
        else:
            groups.append(w)
    while len(groups) > most:
        i = min(range(len(groups) - 1), key=lambda k: len(groups[k]) + len(groups[k + 1]))
        groups[i:i + 2] = [groups[i] + " " + groups[i + 1]]
    return groups


def _moves(rng: random.Random, places: list[dict], beats: float, b: _Board) -> list[dict]:
    """The camera over one picture: arrive on one place, and on a later beat go to another (or in, or out)."""
    a = places[0]
    keys = [{"at": 0, "rect": a, "z": 1.0}]
    if beats >= 3:
        other = places[1] if len(places) > 1 and rng.random() < 0.65 else None
        keys.append({"at": round(b.beat * math.ceil(beats / 2)), "rect": other or a, "z": 1.0 if other else rng.choice((1.4, 0.8))})
    return keys


def sounds(film: dict, d: dict) -> list[dict]:
    """What happens on screen, as sounds: [{"name", "at" (s), "gain"}]. Names are studio.score's."""
    fps = film["fps"]
    land = next((LANG["topics"][t]["sounds"]["land"] for t in d["topics"] if LANG["topics"][t]["sounds"].get("land")), "pop")
    out: list[dict] = []

    def put(name: str, frame: float, gain: float) -> None:
        out.append({"name": name, "at": round(max(0.0, frame / fps), 3), "gain": round(gain, 2)})

    for i, s in enumerate(film["shots"]):
        cut = LANG["cuts"][s["cut"]["how"]]
        if i and (s["stage"] != "demo" or s.get("enter")):  # the next screen of the same app is not a cut
            put(cut["sound"], s["from"], 0.5 if s["cut"]["how"] != "hard" else 0.3)
        if s.get("was"):
            put("swish", s["from"], 0.3)
        if s.get("lift") and not ((s.get("pics") or [{}])[:1])[0].get("clip"):  # a recording is never lifted (src/Film.tsx)
            put("pop", s["from"] + s["lift"]["at"], 0.36)
        if s["stage"] in ("pile", "spread"):
            for k, h in enumerate(s.get("hits", [])[: len(s["pics"])]):
                put("paper" if s["stage"] == "pile" else "pop", s["from"] + h, 0.42 - 0.03 * k)
        for q in s.get("pops") or []:
            put("pop" if land in ("winder", "shutter") else land, s["from"] + q["at"], 0.42)
            if q.get("tap"):
                put("tap", s["from"] + q["tap"], 0.5)
        if s["stage"] in ("macro", "window") and len(s.get("cam") or []) > 1:
            put("swish", s["from"] + s["cam"][1]["at"], 0.26)
        if act := s.get("act"):
            put("tap", s["from"] + act["at"] + 2, 0.6)
            for k in range(6 if act["kind"] == "type" else 0):
                put("tick", s["from"] + act["at"] + 6 + act["len"] * k / 6, 0.32)
            if len(s["pics"]) > 1:
                put("pop" if land in ("winder", "shutter") else land, s["from"] + act["at"] + act["len"] + 10, 0.4)
        if s["stage"] == "storm":
            put("whoosh", s["from"], 0.45)
            put("thud", s["from"] + film["beat"], 0.4)
        if s["stage"] == "roll":
            for k in range(7):  # the ticks of a wheel that runs down
                put("tick", s["from"] + s["hits"][0] * (1 - (1 - k / 7) ** 1.9), 0.3)
            put("thud", s["from"] + s["hits"][0], 0.55)
        if s["stage"] == "type" and i == 0:
            for k in range(len(s["lines"])):
                put("thud", s["from"] + k * film["beat"], 0.5)
        if s["stage"] == "end":
            put("riser", s["from"] - 1.2 * fps, 0.3)
            put("hit", s["from"], 0.55)
            put(land, s["from"] + film["beat"], 0.45)
    return sorted(out, key=lambda x: x["at"])
