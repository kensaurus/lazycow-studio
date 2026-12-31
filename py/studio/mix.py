"""
FILE: py/studio/mix.py
PURPOSE: One seeded mix of type, places and motion for each film (shared/mix.json), so films made by the same studio do not
         look like one template, while each of them still looks designed.
OVERVIEW: Randomness proposes, rules and taste decide (generate and test, as constraint-based layout tools do):
          1. propose  CANDIDATES combinations from a random.Random seeded by the film's name and its `turn`.
          2. refuse   what breaks a rule: a face that does not go with the page (skins), a wide face on English words, two
                      loud choices at once, pairs that clash, a title where something else stands.
          3. score    ln(taste) - AWAY x ln(1 + crowd). crowd sums, over the films people see around now (studio.novelty
                      weights them by nearness in time), likeness squared: one shared choice is fine, the same look is not.
          4. draw     the higher the score, the likelier (novelty.gumbel_pick), so the same film always gets the same mix.
          Inside the film, deal() is a shuffled bag: every scene's entrance and layout, never the same twice running.
          golden() places small tilts with the golden ratio sequence: always spread, never two alike side by side.
          calm() looks at the opening picture: the title goes where the picture has least going on.
          A script says "mix": "off", or {"turn": 3, "face": "dela"}: another draw, and choices a person has fixed. The mix
          is kept on the project; a film made before this keeps its look until somebody asks for a mix.
DEPENDENCIES: studio.novelty, shared/mix.json; drawn by src/Explainer.tsx and src/trick/
USAGE: mix.of(script, skin, old, led) -> {"face": "kaisei", "cover": "low", ..., "scenes": [{"enter", "low", "tilt"}]} or None
NOTES: 31 Dec 2026, owner: "typography, animation, layout, placement, formatting should be mixed up with a seed".
"""
from __future__ import annotations

import json
import math
import random
import re
from functools import lru_cache

from studio.config import ROOT

CANDIDATES = 240
AWAY = 1.6    # how hard a film is pushed away from the ones around it, against taste
CALM = 0.35   # a place on a picture this much busier than its calmest one is never used
FULL = 8      # strokes over one another at which the heaviest typeface closes up
TAU = 0.16    # how much luck there is against taste and distance
BEFORE = 6    # "another mix" keeps away from this many of the ones just shown
GOLDEN = (math.sqrt(5) - 1) / 2
LOUD_MOST = 1
TURNS = 99
JA = re.compile(r"[぀-ヿ㐀-鿿]")
# Pages whose drawing leaves the foot of the page free, so the words can stand under it.
LISTS = ("checklist", "steps", "nogo", "clock")  # rows that begin at the left edge: their headline does too
COUNTED = re.compile(r"^\s*\d+\s*/\s*\d+\s*$")
CAN_TURN = ("number", "tally", "checklist", "nogo", "card", "icons")


@lru_cache(maxsize=1)
def table() -> dict:
    return json.loads((ROOT / "shared" / "mix.json").read_text(encoding="utf-8"))


def axes(script: dict) -> dict[str, dict[str, float]]:
    """{axis: {value: taste}} for this kind of film."""
    if (name := script.get("trick")) is not None:
        return {k: {v: 1.0 for v in vs} for k, vs in (table()["tricks"].get(str(name)) or {}).items()}
    return {k: dict(v["values"]) for k, v in table()["axes"].items()}


def scenes_of(script: dict) -> list[dict]:
    """The scenes that can be read: the page asks while a script is still being written."""
    return [s for s in script["scenes"] if isinstance(s, dict)] if isinstance(script.get("scenes"), list) else []


def errors(script: dict) -> list[str]:
    """What is wrong with a script's own "mix"."""
    want = script.get("mix")
    if want in (None, "auto", "off"):
        return []
    if not isinstance(want, dict):
        return ['mix: "auto", "off", or the choices to keep, such as {"turn": 2, "face": "kaisei"}']
    out, have = [], axes(script)
    for k, v in want.items():
        if k == "turn":
            if not isinstance(v, int) or isinstance(v, bool) or not 0 <= v <= TURNS:
                out.append(f"mix turn: a number from 0 to {TURNS}; each one is another draw")
        elif k not in have:
            out.append(f"mix: no choice called {k} in this film; there is {', '.join(['turn', *have])}")
        elif str(v) not in have[k]:
            out.append(f"mix {k}: one of {', '.join(have[k])}")
    return out


@lru_cache(maxsize=4096)
def strokes(ch: str) -> int:
    """How many lines of a letter lie one over the other where it is fullest: 霧 8, 雪 7, 月 4."""
    import numpy as np
    from PIL import Image, ImageDraw, ImageFont

    face = ImageFont.truetype(str(ROOT / "public" / "fonts" / "ZenKakuGothicNew-Medium.ttf"), 96)
    im = Image.new("L", (110, 130))
    ImageDraw.Draw(im).text((5, 0), ch, font=face, fill=255)
    down = (np.diff((np.asarray(im) > 110).astype(int), axis=0) == 1).sum(0)
    return int(np.sort(down)[-6])


def golden(seed: float, i: int) -> float:
    """The i-th number of the golden ratio sequence from `seed`, in [-1, 1]: spread evenly, never near the one before."""
    return round(2 * ((seed + i * GOLDEN) % 1.0) - 1, 3)


def deal(values: list, n: int, rng: random.Random) -> list:
    """n values from a shuffled bag that is filled again when empty: used equally often, never the same twice running."""
    out: list = []
    while len(out) < n and values:
        bag = list(values)
        rng.shuffle(bag)
        if out and len(bag) > 1 and bag[0] == out[-1]:
            bag[0], bag[-1] = bag[-1], bag[0]
        out.extend(bag)
    return out[:n]


def likeness(a: dict, b: dict) -> float:
    """0 to 1: how much of the look two mixes share, by how much of a film each choice is seen."""
    shared = [k for k in a if k in b]
    if not shared:
        return 0.0
    more = table()["seen"]
    seen = {k: float((table()["axes"].get(k) or {}).get("seen", more.get(k, 0.2))) for k in shared}
    return sum(seen[k] for k in shared if str(a[k]) == str(b[k])) / sum(seen.values())


def around(led, slug: str, trick: str | None) -> list[tuple[float, dict]]:
    """(weight, mix) of the other films of this kind people see around now (studio.novelty)."""
    out = []
    for other, u in getattr(led, "uses", {}).items():
        if other != slug and (got := u.get("mix")) and (u.get("trick") or [None])[0] == trick:
            out.append((float(led.weight.get(other, 0.0)), dict(x.split("=", 1) for x in got)))
    return out


def neighbours(led, slug: str, trick: str | None) -> set[str]:
    """The art styles (axis craft) a new film must not have: those of the two films of this kind made last, and of the one
    booked last, which it will follow. A film without a mix is drawn in the first of them."""
    plain = table()["tricks"][trick]["craft"][0]
    got = {o: next((x[6:] for x in u.get("mix") or [] if x.startswith("craft=")), plain) for o, u in getattr(led, "uses", {}).items() if o != slug and (u.get("trick") or [None])[0] == trick}
    if not got:
        return set()
    return {got[o] for o in [*sorted(got, key=lambda o: led.made[o])[-2:], *sorted(led.booked & set(got), key=lambda o: led.when[o])[-1:]]}


def calm(thumb: str | None) -> dict[str, float]:
    """How well a title stands at the top, in the middle and low on this picture: 1 where it has least going on."""
    import cv2
    import numpy as np

    try:
        img = cv2.imdecode(np.fromfile(thumb, np.uint8), cv2.IMREAD_GRAYSCALE) if thumb else None
    except OSError:
        img = None
    if img is None:
        return {}
    h, w = img.shape
    cw = min(w, round(h * 9 / 16))
    img = cv2.resize(img[:, (w - cw) // 2:(w + cw) // 2], (180, 320)).astype(np.float32)
    edges = np.hypot(cv2.Sobel(img, cv2.CV_32F, 1, 0), cv2.Sobel(img, cv2.CV_32F, 0, 1))
    busy = {k: float(edges[int(a * 320):int(b * 320)].mean()) for k, (a, b) in {"top": (0.06, 0.32), "middle": (0.36, 0.62), "low": (0.5, 0.74)}.items()}
    least, whole = min(busy.values()), float(edges.mean()) or 1.0
    return {k: math.exp(-2.2 * (v - least) / whole) for k, v in busy.items()}


def thumbs_of(scenes: list[dict]) -> list[str | None]:
    """The library's still of each scene's picture."""
    from studio.explainer import parse_lib
    from studio.trick import stills

    refs = [(parse_lib(s.get("src")) or {}).get("id") for s in scenes]
    have = stills({r for r in refs if isinstance(r, int)})
    return [(have.get(r) or {}).get("file") for r in refs]


def places(s: dict, spoken: bool) -> list[str]:
    """Where the title of a full-screen picture may stand: moved only when nothing else has a place on it."""
    if s.get("kind") != "cover" or not s.get("src") or any(s.get(k) for k in ("big", "mascot", "source", "screenshot")):
        return ["top"]
    return ["top", "middle"] if spoken else ["top", "middle", "low"]  # spoken words stand low


def allowed(script: dict, skin: str | None, still: dict[str, float] | None = None) -> dict[str, dict[str, float]]:
    """The values this film can have, with how right each one is: what does not fit its words or its page is gone."""
    have = axes(script)
    scenes = scenes_of(script)
    words = " ".join(str(s.get("ja") or "") for s in scenes)
    if "face" in have and len(have["face"]) > 1 and (not JA.search(words) or any(strokes(c) >= FULL for c in set(words) if "\u4e00" <= c <= "\u9fff")):
        have["face"].pop("dela", None)  # its Latin letters are wider than the page is measured for, and in it 霧 is a white square
    if script.get("trick") is not None:
        if still:  # words over the pictures themselves (through, board): where those pictures leave room
            on = {k: still.get({"high": "top", "middle": "middle"}.get(k, "low"), 1.0) for k in have.get("place") or {}}
            have["place"] = {k: v for k, v in on.items() if v >= CALM * max(on.values())}
        return have
    fits = table()["skins"].get(str(skin)) or list(have["face"])
    have["face"] = {k: v for k, v in have["face"].items() if k in fits} or have["face"]
    if any(s.get("kind") in LISTS for s in scenes):
        have["side"] = {"left": 1.0}
    if any(COUNTED.match(str(s.get("kicker") or "")) for s in scenes):
        have["bar"].pop("count", None)  # the script counts its own pages
    may = places(scenes[0] if scenes else {}, spoken(script))
    have["cover"] = {k: v * (still or {}).get(k, 1.0) for k, v in have["cover"].items() if k in may and ((still or {}).get(k, 1.0) >= CALM or may == ["top"])}
    have["cover"] = have["cover"] or {"top": 1.0}
    return have


def over(files: list) -> dict[str, float]:
    """calm() of several pictures that carry their words in the same place: each place's own worst picture counts half."""
    got = [c for f in files if f and (c := calm(f))]
    return {k: (min(c[k] for c in got) + sum(c[k] for c in got) / len(got)) / 2 for k in ("top", "middle", "low")} if got else {}


def spoken(script: dict) -> bool:
    return script.get("voice") not in (None, "off")


def fine(c: dict) -> bool:
    """No clash, and at most one loud choice: a film with two loud things has none."""
    said = {f"{k}:{v}" for k, v in c.items()}
    return not any(a in said and b in said for a, b in table()["clash"]) and sum(x in said for x in table()["loud"]) <= LOUD_MOST


def draw(slug: str, have: dict[str, dict[str, float]], others: list[tuple[float, dict]], turn: int = 0, but: dict | None = None) -> dict:
    """One value of every axis; never all the same as `but` while there is another."""
    from studio.novelty import gumbel_pick

    rng = random.Random(f"mix:{slug}:{turn}")
    seen, scored = set(), []
    for _ in range(CANDIDATES):
        c = {k: rng.choices(list(vs), weights=list(vs.values()))[0] for k, vs in have.items()}
        key = tuple(c.values())
        if key in seen or c == but or not fine(c):
            continue
        seen.add(key)
        taste = sum(math.log(max(1e-6, have[k].get(v, 1.0))) for k, v in c.items()) / max(1, len(c))
        scored.append((taste - AWAY * math.log1p(sum(w * likeness(c, m) ** 2 for w, m in others)), c))
    if not scored:
        return but or {k: next(iter(vs)) for k, vs in have.items()}
    return dict(scored[gumbel_pick(scored, rng, tau=TAU, k=len(scored))][1])


def again(slug: str, have: dict, others: list[tuple[float, dict]], turn: int, shown: dict | None = None, at: int | None = None) -> dict:
    """The draw of this turn, away from the turns just before it as well: a person who asks for another one sees another.
    shown, at: the mix that is kept and its turn, on the screen when the next turn is asked for."""
    seen: list[tuple[float, dict]] = []
    for t in range(turn + 1):
        seen.append((2.0, draw(slug, have, [*others, *seen[-BEFORE:]], t, shown if at == t - 1 else seen[-1][1] if seen else None)))
    return seen[-1][1]


def settle(drawn: dict, have: dict[str, dict[str, float]], own: dict) -> dict:
    """The draw with a person's choices laid over it: every other part stays as it was, but for one that has no place in
    the script as it reads now, and one that would clash with what the person chose."""
    c = {**drawn, **own}
    best = lambda k: sorted(have[k], key=lambda v: -have[k][v])
    for k in c:
        if c[k] not in have[k] and (k not in own or k == "cover"):  # a title over its own number is nobody's choice
            c[k] = best(k)[0]
    if own and not fine(c):
        for k in (k for k in c if k not in own):
            if v := next((v for v in best(k) if fine({**c, k: v})), None):
                return {**c, k: v}
    return c


def of(script: dict, skin: str | None = None, old: dict | None = None, led=None) -> dict | None:
    """The film's mix, or None for the plain look. old: its project as kept: the same request gets the same answer again."""
    want = script.get("mix")
    if want == "off" or script.get("film") or errors(script):
        return None
    ask = {k: v for k, v in want.items()} if isinstance(want, dict) else {}
    kept = (old or {}).get("mix")
    if old and not kept and want is None:
        return None  # made before films had a mix
    if want is None and (script.get("learn") or any(s.get("kind") == "draw" for s in scenes_of(script))):
        return None  # a lesson and a drawn film are set by hand
    turn, own = int(ask.get("turn") or 0), {k: str(v) for k, v in ask.items() if k != "turn"}
    slug, scenes, got = str(script.get("slug") or ""), scenes_of(script), []
    if not axes(script) or not scenes:
        return None
    stills = lambda: got or (got.extend(thumbs_of(scenes)), got)[1]
    # The pictures the words stand on: another one there, and the place is chosen again.
    on = [str(s.get("src") or "") for s in (scenes[:1] if script.get("trick") is None else scenes if script["trick"] in ("through", "board") else [])]
    room = lambda: allowed(script, skin, calm(stills()[0]) if script.get("trick") is None else over(stills()) if on else None)
    asked = {"turn": turn, "own": own, "skin": skin, "on": on}
    have, was = allowed(script, skin), kept if isinstance(kept, dict) else {}
    before = was.get("asked") or {}
    if before.get("turn") == turn and before.get("skin") == skin and set(was.get("drawn") or {}) == set(have):
        drawn = {k: str(v) for k, v in was["drawn"].items()}
        if before.get("on") != on:
            drawn = settle(drawn, room(), {})
    else:
        if led is None:
            from studio import novelty

            led = novelty.ledger(skip=slug)
        others = around(led, slug, script.get("trick"))
        if shown := {k: str(was[k]) for k in have if k in was}:
            others.append((2.0, shown))  # the one on the screen now: another one is not that one again
        free = room()
        if "craft" in free:
            worn = neighbours(led, slug, script.get("trick"))
            free["craft"] = {k: v for k, v in free["craft"].items() if k not in worn} or free["craft"]
        drawn = again(slug, free, others, turn, shown or None, before.get("turn"))
    choice = settle(drawn, have, own)
    rng = random.Random(f"scenes:{slug}:{turn}")
    seed = rng.random()
    out = {**choice, "asked": asked, "drawn": drawn, "tilts": [golden(seed, i) for i in range(len(scenes))]}
    if "enter" in choice:
        enters = deal(table()["enters"][choice["enter"]], len(scenes), rng)
        can = [i for i, s in enumerate(scenes) if turns(s) and not spoken(script)]
        low = dict(zip(can, deal([True, False], len(can), rng)))
        out["scenes"] = [{"enter": e, "low": low.get(i, False), "tilt": t} for i, (e, t) in enumerate(zip(enters, out["tilts"]))]
        was = choice["cover"]
        for i, s in enumerate(scenes[1:], 1):
            if (may := places(s, spoken(script))) == ["top"]:
                if s.get("kind") == "cover":
                    out["scenes"][i]["cover"] = "top"  # its own number, source or figure stands where the film's title went
                continue
            free = calm(stills()[i])  # the calmest place, and not the one before when another is nearly as good
            was = max(may, key=lambda p: free.get(p, 1.0) * (0.45 if p == was else 1.0) * (0.8 + 0.2 * rng.random()))
            out["scenes"][i]["cover"] = was
    return out


def turns(s: dict) -> bool:
    """A page that can stand the other way up: the drawing above, its words under it."""
    items, count = s.get("items") or [], s.get("count") or 0
    if s.get("kind") not in CAN_TURN or not isinstance(items, list) or not isinstance(count, (int, float)):
        return False
    return not s.get("note") and not s.get("label") and not s.get("src" if s.get("kind") != "card" else "-") and len(items) <= 3 and count <= 30


def said(mix: dict | None) -> list[str]:
    """The choices as studio.novelty counts them: ["face=dela", ...]."""
    return [f"{k}={v}" for k, v in (mix or {}).items() if isinstance(v, str)]


def view(script: dict) -> dict:
    """What a page and an agent need to offer the choices of one script: {mix: what it gets now or None, axes: {name:
    [values]}, turn, own, before: made when films had no mix, so it keeps its look until somebody asks}."""
    from studio import explainer as ex
    from studio.projects import load

    if bad := errors(script):
        raise ValueError(bad[0])
    old = load(str(script.get("slug") or "")) if script.get("slug") else None
    old = old if ex.is_explainer(old) else None
    trick = script.get("trick") is not None
    skin = None if trick else ex.skin_of(script, old)[0]
    got, want = of(script, skin, old), script.get("mix")
    have = {k: list(v) for k, v in allowed(script, skin).items()}
    ask = want if isinstance(want, dict) else {}
    return {"mix": {k: got[k] for k in have} if got else None, "axes": {k: v for k, v in have.items() if len(v) > 1}, "turn": int(ask.get("turn") or 0), "own": {k: str(v) for k, v in ask.items() if k != "turn"},
            "before": bool(old and not old.get("mix") and want is None)}
