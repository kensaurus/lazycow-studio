"""A reel's premise: what kind of reel it is, drawn per reel (7 Dec 2026).

Measured on 141 reels (docs/research/2026-12-07-reel-variety-formats.md): the look, grade, type, colours, motion and
track varied well, but 75% had no format (recipe), none used a long-take cut, 95% played a music track over everything,
and every one put a headline, two or three replacing captions and the end card on screen. Viewers notice the premise;
the skin reads as the same reel in another colour. Platforms say the same: YouTube names "templated storylines" with
"minimal variation across videos" as inauthentic; TikTok's feed avoids "the same kinds of videos over and over".

Four parts, drawn in ORDER (cut first, each among what the parts before it allow) against the last RECENT reels made
(recent(): a part used often there, or tried there and not carried, is drawn less):
- format: a word recipe that works on any theme's footage and words (FORMATS), or none. Recipes that need words or
  footage of their own (myth, quiz, route, altitude, packing) stay with the themes that carry them.
- cut: the short loop, the site walk (a few long calm shots) or one take (one or two held shots).
- sound: the music track, the clips' own sound only ("ambient"), or the clips' sound with the track far under it
  ("under"; quieter, simpler sound suits nature footage better: J. Hospitality & Tourism Research, 22 Jan 2026).
- text: captions (headline, lines, end card), single (one line held over the whole reel), stack (the lines stay on
  screen and build a list) or topline (one plain native-style line at the top, like a phone's text tool).

A drawn premise is then checked on the reel that was made (check()): a timeline needs shots from three times of day,
a field report one capture day, the clips' own sound needs clips that have sound. What fails falls back to the plain
part, and the reel says why (made.premise).
"""
from __future__ import annotations

import math
import random
from pathlib import Path

FORMATS = ("none", "countdown", "timeline", "pov", "report")
CUTS = ("short", "walk", "take")
SOUNDS = ("music", "ambient", "under")
TEXTS = ("captions", "single", "stack", "topline")
PARTS = {"format": FORMATS, "cut": CUTS, "sound": SOUNDS, "text": TEXTS}
# How often each is drawn before any is worn (log of these is the score; novelty's penalty is subtracted). One take
# needs long clips most footage does not have, so it is tried less; the plain parts stay the most likely when fresh.
PRIOR = {
    "format": {"none": 1.2, "countdown": 0.8, "timeline": 0.8, "pov": 0.8, "report": 0.7},
    "cut": {"short": 1.0, "walk": 0.6, "take": 0.35},
    "sound": {"music": 1.0, "ambient": 0.55, "under": 0.75},
    "text": {"captions": 1.0, "single": 0.6, "stack": 0.6, "topline": 0.55},
}
DRAW_TAU = 0.35
# 14 Dec 2026 review: on the ranch channel the camera's own time-lapse Shorts (one real moment, ~30 s, no message) got
# 6.4x the studio's Shorts over 30 days (Mann-Whitney p 0.001) and kept 32 % of viewers against 11 %. The studio's
# closest cuts are one take and the site walk. When the channel's other uploads beat the studio's for sure
# (studio.perf.outside_now: sure and at least LEAN_RATIO), an "auto" cut leans to them by LEAN; novelty still spreads them.
LEAN_RATIO = 2.0
LEAN = {"walk": 2.0, "take": 2.5}
ORDER = ("cut", "format", "sound", "text")  # drawn in this order: each part only among what the parts before it allow
WALK_FORMATS = ("none", "countdown", "timeline", "pov", "report")  # one take shows too little for any of them
LONG_TEXTS = ("captions", "single", "topline")  # a few long calm shots keep calm words (a stack needs a line per shot)
RECENT = 20  # what a part is drawn against: the last 20 reels made (this batch's own reels too)
UNDER_VOLUME = 0.35   # the track's level under the clips' own sound ("under"): about 9 dB down
SOUND_SHARE = 0.6     # ambient or under needs this share of the reel's seconds on video clips that have sound
LABELS = {
    "format": {"none": "no format", "countdown": "countdown", "timeline": "a day, morning to night", "pov": "POV",
               "report": "field report"},
    "cut": {"short": "short loop", "walk": "site walk", "take": "one take"},
    "sound": {"music": "music", "ambient": "the clips' own sound", "under": "clip sound, music under it"},
    "text": {"captions": "captions", "single": "one held line", "stack": "lines that stack", "topline": "one plain top line"},
}
LABELS_JA = {
    "format": {"none": "形式なし", "countdown": "カウントダウン", "timeline": "朝から夜までの一日", "pov": "POV", "report": "現地レポート"},
    "cut": {"short": "短いループ", "walk": "場内ウォーク", "take": "ワンテイク"},
    "sound": {"music": "音楽", "ambient": "現場の音だけ", "under": "現場の音と小さな音楽"},
    "text": {"captions": "テロップ", "single": "一行を通しで", "stack": "積み重なるリスト", "topline": "上に一行"},
}


def plain() -> dict:
    """The premise every reel had before 7 Dec 2026."""
    return {"format": "none", "cut": "short", "sound": "music", "text": "captions"}


def of(project: dict) -> dict:
    """The premise of a made reel, read from its fields (older reels read as the plain premise)."""
    variant = project.get("variant")
    cut = {"site-walk": "walk", "one-take": "take", "b-explainer": "long"}.get(variant or "", "short")
    # Read from the music itself, so a track a person switches on in the editor counts as music again.
    music = project.get("music")
    if music == "off":
        sound = "ambient"
    elif isinstance(music, dict) and music.get("id"):
        sound = "under" if float(music.get("volume", 1.0) or 1.0) < 0.9 else "music"
    else:
        sound = project["sound"] if project.get("sound") in SOUNDS else "music"
    text = project.get("textMode") if project.get("textMode") in TEXTS else "captions"
    return {"format": str(project.get("recipe") or "none"), "cut": cut, "sound": sound, "text": text}


def key(p: dict) -> str:
    """One string for the whole premise (novelty.uses()["premise"]): two reels with the same one read as the same kind."""
    return "/".join(str(p.get(k) or "") for k in PARTS)


# Formats whose own lines are the text, so they always play as captions.
CAPTIONED = ("countdown", "pov", "myth", "quiz", "packing", "altitude", "route")


def fits(p: dict, theme_recipe: str | None = None) -> dict:
    """The premise with its parts made to agree. A long cut keeps a calm format and text; a countdown or POV keeps its
    own captions (their numbers and typed headline are the text); a theme's own recipe is never replaced."""
    p = dict(p)
    if theme_recipe:
        p["format"] = theme_recipe
    if p["cut"] == "long":  # the long explainer is its proof lines: no drawn format, no held line
        p["format"], p["text"] = theme_recipe or "none", "captions"
    if p["cut"] in ("walk", "take"):
        if p["format"] not in WALK_FORMATS and not theme_recipe:
            p["format"] = "none"
        if p["text"] not in LONG_TEXTS:
            p["text"] = "single"
    if p["cut"] == "take" and not theme_recipe:
        p["format"] = "none"  # two held shots cannot show a day or count down
    if p["format"] in CAPTIONED:
        p["text"] = "captions"
    return p


def keeps_text(formats, text: str | None) -> list[str]:
    """The formats that leave a text style somebody named (a stack, a held line, a top line) as it is."""
    return [f for f in formats if text in (None, "auto", "captions") or f not in CAPTIONED]


def allowed(part: str, p: dict, theme_recipe: str | None = None) -> tuple[str, ...]:
    """The values of `part` that agree with the parts already drawn (ORDER), so a draw never lands on a value fits()
    would turn into another one: on 7 Dec a stack or top line drawn under a site walk all became one held line."""
    if part == "format":
        if theme_recipe:
            return (theme_recipe,)
        return {"walk": WALK_FORMATS, "take": ("none",), "long": ("none",)}.get(p.get("cut"), FORMATS)
    if part == "text":
        if p.get("format") in CAPTIONED or p.get("cut") == "long":
            return ("captions",)
        return LONG_TEXTS if p.get("cut") in ("walk", "take") else TEXTS
    return PARTS[part]


def draw(rng: random.Random, led=None, asked: dict | None = None, theme_recipe: str | None = None, kind: dict | None = None) -> dict:
    """One premise. asked: {part: "auto" | a value | None}; "auto" is drawn against what was seen around now (led:
    anything with penalty(part, value), such as recent() or studio.novelty.Ledger), a value is kept, None keeps the
    plain part. Parts are drawn in ORDER, each among the values the earlier ones allow. Returns {format, cut, sound,
    text, drawn, odds}: odds {part: {v, p}}, what was drawn and the chance it had.
    kind {part: {value: weight}} (studio.kinds.lean): the parts of a kind of video. Only its values are drawn, the heavier
    the likelier, and only there the long explainer is one of them. Where none of them is allowed, all are open again."""
    from studio.novelty import draw_share, gumbel_pick

    asked = asked or {}
    out, why, leaned, odds = {}, [], False, {}
    for part in ORDER:
        want = asked.get(part)
        if want in PARTS[part] or (part == "cut" and want == "long"):  # the long explainer is asked for, never drawn
            out[part] = want
            continue
        if want != "auto":
            out[part] = plain()[part]
            continue
        scored = []
        options = allowed(part, out, theme_recipe)
        if part == "format" and not theme_recipe:
            options = keeps_text(options, asked.get("text"))
        if part == "cut":  # only the cuts that can show a format or text somebody named (one take has no countdown)
            named = [k for k in ("format", "text") if asked.get(k) in PARTS[k] and not (k == "format" and theme_recipe)]
            options = [c for c in options if all(asked[k] in allowed(k, {"cut": c}) for k in named)]
        own = (kind or {}).get(part) or {}
        if part == "cut" and "long" in own and not (theme_recipe or any(asked.get(k) in PARTS[k] for k in ("format", "text"))):
            options = [*options, "long"]
        if fit := [o for o in options if own.get(o)]:
            options = fit
        lean = own if own else _lean() if part == "cut" else {}
        leaned = leaned or bool(lean and not own)
        for o in options:
            score = math.log(PRIOR[part].get(o, 1.0) * lean.get(o, 1.0))
            if led is not None:
                score -= led.penalty(part, o)
            scored.append((score, o))
        i = gumbel_pick(scored, rng, DRAW_TAU, k=len(scored)) if len(scored) > 1 else 0
        out[part] = scored[i][1]
        odds[part] = {"v": out[part], "p": draw_share(scored, i, DRAW_TAU, k=len(scored))}
        why.append(part)
    agreed = fits(out, theme_recipe)
    return {**agreed, "drawn": why, "odds": odds, **({"leaned": "cut"} if leaned else {})}


def _lean() -> dict:
    """LEAN when the channel's other uploads beat the studio's Shorts for sure (studio.perf.outside_now), else {}.
    Not when those uploads are time-lapses: their win is no evidence for a one-take or a site walk (15 Dec 2026)."""
    try:
        from studio.perf import outside_now

        o = outside_now()
    except Exception:  # noqa: BLE001 - a lean, never a stop
        return {}
    return LEAN if o and o.get("sure") and o.get("kind") != "timelapse" and (o.get("ratio") or 0) >= LEAN_RATIO else {}


class Recent:
    """How often each part value was used by the last RECENT reels made (a stand-in for studio.novelty.Ledger in
    draw()). Counted in reels, not by the ledger's exposure: the ledger weighs every reel of the last weeks, and on
    7 Dec its 93-110 plain reels against 0-9 of each new value made a batch of 12 draw the freshest value nearly every
    time (9 site walks, 11 held lines). A part that a reel tried and could not carry (made.premise "tried") counts
    too, so a field report the footage keeps failing is not drawn first again and again."""

    def __init__(self, counts: dict[tuple[str, str], float]):
        self.counts = counts

    def penalty(self, part: str, value: str) -> float:
        from studio.novelty import LAMBDA

        return LAMBDA.get(part, 0.5) * math.log1p(self.counts.get((part, value), 0.0))


def recent(projects: list[dict], n: int = RECENT, skip: str | None = None) -> Recent:
    """The Recent counts of the last n reels made (skip: a reel being made again)."""
    made = sorted((p for p in projects if p.get("made_at") and p.get("shots") and p.get("slug") != skip),
                  key=lambda p: str(p["made_at"]), reverse=True)[:n]
    counts: dict[tuple[str, str], float] = {}
    for p in made:
        for part, value in of(p).items():
            counts[(part, value)] = counts.get((part, value), 0.0) + 1
        for part, value in (((p.get("made") or {}).get("premise") or {}).get("tried") or {}).items():
            for v in [value] if isinstance(value, str) else value:  # every format that failed (one name until 9 Dec)
                counts[(part, v)] = counts.get((part, v), 0.0) + 1
    return Recent(counts)


def clip_has_sound(src: str) -> bool:
    """Whether a video file carries an audio stream (cached per file)."""
    p = Path(src)
    if p.suffix.lower() not in (".mp4", ".mov", ".m4v", ".mkv", ".webm", ".avi", ".mts"):
        return False
    hit = _SOUND.get(src)
    if hit is None:
        try:
            from studio.sound import _has_audio

            hit = p.exists() and _has_audio(p)
        except Exception:
            hit = False
        _SOUND[src] = hit
    return hit


_SOUND: dict[str, bool] = {}


def sound_share(project: dict, has_sound=clip_has_sound) -> float:
    """The share of a reel's seconds that play a video clip with its own sound (a photo, a sped-up or reversed shot has none)."""
    total = sum(float(s.get("sec") or 0) for s in project.get("shots") or [])
    if total <= 0:
        return 0.0
    heard = sum(float(s.get("sec") or 0) for s in project.get("shots") or []
                if s.get("src") and s.get("treat") not in ("fast", "reverse") and has_sound(str(s["src"])))
    return heard / total


def check(project: dict, p: dict, has_sound=clip_has_sound) -> list[str]:
    """What of premise p the made reel cannot carry, as {part}: why sentences (empty: it all holds)."""
    bad = []
    shots = project.get("shots") or []
    if p.get("format") == "timeline":
        marks = {(s.get("label") or "") for s in shots if s.get("label")}
        if len(marks) < 3:
            bad.append(f"format: a day needs shots from three times of day; this footage gave {len(marks)}")
    if p.get("format") == "report" and not project.get("captureDay"):
        bad.append("format: a field report needs every shot from one capture day")
    if p.get("format") == "countdown" and sum(1 for b in project.get("beats") or [] if b.get("kind") == "line") < 3:
        bad.append("format: a countdown needs three lines or more")  # "2/2" and "1/2" over two plain lines asked a beginner what was counted (2 Jan 2027)
    if p.get("sound") in ("ambient", "under"):
        share = sound_share(project, has_sound)
        if share < SOUND_SHARE:
            bad.append(f"sound: only {round(share * 100)}% of the reel plays clips with their own sound (needs {round(SOUND_SHARE * 100)}%)")
    return bad


def fallback(p: dict, bad: list[str]) -> dict:
    """The premise with each part that failed check() set back to the plain one."""
    out = dict(p)
    for line in bad:
        part = line.split(":", 1)[0]
        if part in PARTS:
            out[part] = plain()[part]
    return fits(out)


def next_format(p: dict, failed: set[str], rng: random.Random, led=None) -> dict:
    """The premise with another format drawn in place of one the footage could not carry. On 7 Dec a field report that
    failed went straight to no format, seven times in a batch of 12. "none" is kept for when every other one failed."""
    from studio.novelty import draw_share, gumbel_pick

    named = None if "text" in p.get("drawn", ()) else p.get("text")
    left = [f for f in keeps_text(allowed("format", p), named) if f != "none" and f not in failed]
    if not left:
        return fits({**p, "format": "none"})
    scored = [(math.log(PRIOR["format"][f]) - (led.penalty("format", f) if led is not None else 0.0), f) for f in left]
    i = gumbel_pick(scored, rng, DRAW_TAU, k=len(scored)) if len(scored) > 1 else 0
    odds = {**(p.get("odds") or {}), "format": {"v": left[i], "p": draw_share(scored, i, DRAW_TAU, k=len(scored))}}
    return fits({**p, "format": left[i], "odds": odds})


def words(p: dict, ja: bool = False) -> str:
    """One plain sentence for the reel's why: "One take, the clips' own sound, one held line" (ja: in Japanese)."""
    labels = LABELS_JA if ja else LABELS
    bits = [labels[k][p[k]] for k in ("cut", "format", "sound", "text") if p.get(k) in labels[k] and p[k] != plain()[k]]
    if ja:
        return "・".join(bits) if bits else "いつもの短いループ"
    return (", ".join(bits) if bits else "the plain short loop").capitalize()


def spread(projects: list[dict], n: int = 20) -> dict:
    """How varied the last n reels made were: how many kinds (premises), the effective number (2 to the entropy in bits:
    20 reels of 20 kinds gives 20, all one kind gives 1), the most common kind and the share of plain ones. Health shows it."""
    made = sorted((p for p in projects if p.get("made_at") and p.get("shots")), key=lambda p: str(p["made_at"]), reverse=True)[:n]
    if not made:
        return {"reels": 0, "kinds": 0, "effective": 0.0, "plainShare": 0.0, "top": None}
    counts: dict[str, int] = {}
    for p in made:
        counts[key(of(p))] = counts.get(key(of(p)), 0) + 1
    h = -sum(c / len(made) * math.log2(c / len(made)) for c in counts.values())
    top_key, top_n = max(counts.items(), key=lambda kv: kv[1])
    top = dict(zip(PARTS, top_key.split("/")))
    return {"reels": len(made), "kinds": len(counts), "effective": round(2 ** h, 1),
            "plainShare": round(counts.get(key(plain()), 0) / len(made), 2), "top": {"key": top_key, "words": words(top), "n": top_n}}
