"""A reel's mood and story shape, and the treatments of its shots (7 Dec 2026).

Before, every short reel was cut to one rhythm (assemble.RHYTHM fitted to the beat): the same pace, the same build,
whatever the footage. Re-cutting the same clips in another mood and shape is what makes a new reel from old footage
read as new (docs/research/2026-12-07-recut-creativity.md: hook-first openings, a moderate cut density, an arc the
viewer can feel, a loop ending).

- mood (calm, steady, lively): the pace of the cuts and the tempo of the track (studio.sound.draw_track).
- arc (build, settle, pulse, even): how the shot lengths move through the reel. Every arc opens on a short hook shot
  and ends on a held shot the loop can return from.
- treatments (reverse, slow, fast, punch, ramp): at most MAX_TREATS shots a reel are played backwards, slowed, sped up,
  pushed in or eased from full speed into slow motion, and only on subjects where that still reads as true (a reversed
  sky, never a reversed dog or car).

Mood and arc are drawn like the reel's track: each choice scores 1, minus novelty's penalty for how often it was seen
around now, plus LEARNED_BONUS for the one studio.learn's posterior draw favours once enough posts are measured; one
Gumbel draw at DRAW_TAU picks. Both are kept on the project, so studio.learn can measure them.
"""
from __future__ import annotations

import random

MOODS: dict[str, dict] = {
    # pace: a multiple of the 2 s middle shot; bpm: the tempo band of tracks that suit it; hook: the opening shot, s
    "calm": {"pace": 1.3, "bpm": (60, 104), "hook": 2.0},
    "steady": {"pace": 1.0, "bpm": (88, 128), "hook": 1.5},
    "lively": {"pace": 0.75, "bpm": (112, 190), "hook": 1.0},
}
ARCS = ("build", "settle", "pulse", "even")
ARC_WORDS = {
    "build": "shots get shorter towards the end",
    "settle": "quick cuts first, then longer shots",
    "pulse": "short and long shots in turn",
    "even": "an even pace",
}
BASE_SHOT = 2.0       # s: the middle shot at a steady pace
SHOT_RANGE = (1.0, 3.5)
END_HOLD = 2.75       # s: the last shot at a steady pace, held for the loop back to the start
MAX_TOTAL = 22.0      # s: the targets are scaled down past this (studio.sound.fit_cuts allows 25 s)
DRAW_TAU = 0.15
LEARNED_BONUS = 0.2

# --- treatments ---
MAX_TREATS = 2
SLOW_FPS = 50         # slow motion only from footage filmed at 50 fps or more (half speed stays smooth)
TREATS = ("reverse", "slow", "fast", "punch", "ramp")
RAMP_TO = 0.5         # a speed ramp eases from 1x down to this (studio.shot.speed_filter)
RAMP_AVG = round((RAMP_TO - 1) / __import__("math").log(RAMP_TO), 4)  # its mean speed: source seconds = shot x this
PUNCH_PUSH = 0.14     # Remotion's push-in for a punch (a normal shot creeps in 0.04)
# Subjects that read the same played backwards or sped up: landscape and sky. Anything with a direction people know
# (a car, a walk, food going onto a grill, fire, falling snow) does not.
SKY_TAGS = {"aerial", "mountains", "sky", "sunset", "forest", "field", "clouds", "landscape", "view"}
NO_REVERSE = {"car", "road", "parking", "food", "pizza", "grill", "fire", "people", "working", "kitchen", "snow",
              "animal", "dog", "cat", "cow", "horse", "water", "river", "rain", "walking", "person"}
TREAT_FOR_MOOD = {"calm": ("slow", "ramp", "reverse"), "steady": ("reverse", "ramp", "slow", "punch", "fast"),
                  "lively": ("punch", "fast", "ramp", "reverse")}
TREATS_FOR_MOOD = {"calm": 1, "steady": 1, "lively": 2}
# How many shots a reel has, against its theme's slots (7 Dec 2026: 87 of 135 reels had exactly nine): a calm reel
# drops a few, a lively one films a slot twice (two clips of one idea). Never fewer than PLAN_MIN or more than PLAN_MAX.
SHOTS_FOR_MOOD = {"calm": (-3, -1), "steady": (-1, 1), "lively": (1, 3)}
PLAN_MIN, PLAN_MAX = 5, 12


def _gumbel(scored: list[tuple[float, str]], rng: random.Random) -> tuple[str, float]:
    """(the drawn one, the chance it had)"""
    from studio.novelty import draw_share, gumbel_pick

    i = gumbel_pick(scored, rng, DRAW_TAU, k=len(scored))
    return scored[i][1], draw_share(scored, i, DRAW_TAU, k=len(scored))


def draw(rng: random.Random, led=None, learned: dict | None = None, mood: str | None = None, arc: str | None = None) -> dict:
    """{"mood", "arc", "why", "p"}: a given mood or arc is kept; the rest is drawn (see the module text), p the chance each had.
    learned: {"mood": level, "arc": level} favoured by studio.learn.pick_level, or None."""
    learned, p = learned or {}, {}

    def one(kind: str, choices, given):
        if given:
            if given not in choices:
                raise ValueError(f"unknown {kind} {given!r}: one of {', '.join(choices)}")
            return given, "chosen"
        scored = [(1.0 - (led.penalty(kind, c) if led else 0.0) + (LEARNED_BONUS if learned.get(kind) == c else 0.0), c) for c in choices]
        pick, p[kind] = _gumbel(scored, rng)
        return pick, "learned" if learned.get(kind) == pick else "least seen lately"

    m, why_m = one("mood", tuple(MOODS), mood)
    a, why_a = one("arc", ARCS, arc)
    return {"mood": m, "arc": a, "p": p, "why": f"{m} mood ({why_m}); {ARC_WORDS[a]} ({why_a})"}


def targets(n: int, mood: str = "steady", arc: str = "even", total: float | None = None) -> list[float]:
    """n shot lengths the cuts aim for (studio.sound.fit_cuts moves each onto the beat): a short hook shot, the
    middle shaped by the arc, a held last shot. On the 0.5 s grid's scale, not on it. total: the seconds the whole reel
    aims for (an explore turn that tries a length, studio.learn): the same shape, stretched or squeezed to it."""
    if n <= 0:
        return []
    m = MOODS.get(mood) or MOODS["steady"]
    pace = m["pace"]
    out = []
    mid = max(1, n - 2)
    for i in range(n):
        if i == 0 and n > 1:
            t = m["hook"]
        elif i == n - 1 and n > 2:
            t = END_HOLD * (pace ** 0.5)
        else:
            x = (i - 1) / max(1, mid - 1)  # 0 .. 1 through the middle shots
            shape = {"build": 1.3 - 0.55 * x, "settle": 0.75 + 0.55 * x, "pulse": 0.75 if i % 2 else 1.25}.get(arc, 1.0)
            t = BASE_SHOT * pace * shape
        out.append(min(SHOT_RANGE[1], max(SHOT_RANGE[0], t)))
    now = sum(out)
    if total:
        out = [min(SHOT_RANGE[1], max(SHOT_RANGE[0], t * total / now)) for t in out]
    elif now > MAX_TOTAL:
        out = [max(SHOT_RANGE[0], t * MAX_TOTAL / now) for t in out]
    return [round(t, 2) for t in out]


def shot_plan(n_slots: int, mood: str, rng: random.Random) -> list[int]:
    """The theme's slot numbers in the order the reel films them: the first and last slot always, the middle ones
    dropped or filmed twice (the second right after the first) to reach the mood's count. A theme of fewer than
    PLAN_MIN + 1 slots keeps its own."""
    plan = list(range(n_slots))
    if n_slots <= PLAN_MIN:
        return plan
    lo, hi = SHOTS_FOR_MOOD.get(mood, (0, 0))
    want = max(PLAN_MIN, min(PLAN_MAX, n_slots + rng.randint(lo, hi)))
    while len(plan) > want:
        plan.pop(rng.randrange(1, len(plan) - 1))
    while len(plan) < want:
        once = [k for k in range(1, len(plan) - 1) if plan.count(plan[k]) == 1]
        if not once:
            break
        k = rng.choice(once)
        plan.insert(k + 1, plan[k])
    return plan


def tempo_fits(bpm: float | None, mood: str | None) -> bool:
    """A track's tempo suits the mood (half or double time counts: 70 bpm reads as 140 to a lively cut)."""
    if not bpm or mood not in MOODS:
        return False
    lo, hi = MOODS[mood]["bpm"]
    return any(lo <= b <= hi for b in (bpm, bpm * 2, bpm / 2)) if mood != "calm" else lo <= bpm <= hi


def _tags(cand: dict) -> set[str]:
    return {str(t).lower() for t in (cand.get("top") or [])} | {str(t).lower() for t in (cand.get("tags") or []) if isinstance(t, str)}


def can_treat(kind: str, cand: dict, sec: float) -> bool:
    """Whether a treatment reads as true on this clip (see SKY_TAGS) and the clip holds the source it needs."""
    if cand.get("kind") != "video" or cand.get("is360"):
        return False
    dur, tags = float(cand.get("duration") or 0), _tags(cand)
    if kind == "slow":
        return float(cand.get("fps") or 0) >= SLOW_FPS
    if kind == "ramp":  # slows to half speed at its end: footage that stays smooth there, and room for the source
        return float(cand.get("fps") or 0) >= SLOW_FPS and float(cand.get("duration") or 0) >= sec * RAMP_AVG + 1.0
    if kind == "punch":
        return sec <= 2.5
    if kind == "reverse":
        return bool(tags & SKY_TAGS) and not tags & NO_REVERSE
    if kind == "fast":
        return bool(tags & SKY_TAGS) and not tags & NO_REVERSE and dur >= 2 * sec + 1.0
    return False


def plan_treatments(chosen: list[dict], mood: str, rng: random.Random, led=None, allow=TREATS) -> list[tuple[int, str]]:
    """(shot index, treatment) for up to TREATS_FOR_MOOD[mood] shots: never the hook or the last shot (the opening
    must read at once; the loop joins the last shot to the first), never two treatments on one shot. A treatment seen
    often lately (novelty "treat") is drawn less. chosen: assemble's picks ({"cand", "sec"})."""
    want = min(MAX_TREATS, TREATS_FOR_MOOD.get(mood, 1))
    kinds = [k for k in TREAT_FOR_MOOD.get(mood, TREATS) if k in allow]
    done: list[tuple[int, str]] = []
    used_shots: set[int] = set()
    for _ in range(want):
        options = [(i, k) for k in kinds if k not in {d[1] for d in done}
                   for i in range(1, len(chosen) - 1) if i not in used_shots and can_treat(k, chosen[i]["cand"], chosen[i]["sec"])]
        if not options:
            break
        rank = {k: r for r, k in enumerate(kinds)}
        scored = [(1.0 - 0.1 * rank[k] - (led.penalty("treat", k) if led else 0.0) + rng.random() * 0.05, f"{i}|{k}") for i, k in options]
        i, k = _gumbel(scored, rng)[0].split("|")
        done.append((int(i), k))
        used_shots.add(int(i))
    return sorted(done)


def strip(project: dict) -> dict:
    """Take every treatment off a project's shots (a look chosen later, such as split, that must play as filmed)."""
    for s in project.get("shots") or []:
        if isinstance(s, dict) and s.pop("treat", None):
            for k in ("reverse", "speed", "push", "ramp"):
                s.pop(k, None)
    return project


def apply(shot: dict, kind: str) -> dict:
    """The fields a treatment sets on a project shot (studio.reels reads them when it renders)."""
    shot["treat"] = kind
    if kind == "reverse":
        shot["reverse"] = True
    elif kind == "slow":
        shot["speed"] = 0.5
    elif kind == "fast":
        shot["speed"] = 2.0
    elif kind == "punch":
        shot["push"] = PUNCH_PUSH
    elif kind == "ramp":
        shot["speed"], shot["ramp"] = RAMP_AVG, RAMP_TO
    return shot
