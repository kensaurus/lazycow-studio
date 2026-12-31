"""
FILE: py/studio/openings.py
PURPOSE: Three openings of one reel: three 9:16 files that differ only in the first shot or the headline, to compare side
         by side and to hand to YouTube's own video test on the day it opens. Only the one a person picks is posted.
OVERVIEW: make(slug) keeps the reel's own render as A when its opening passes studio.opening's check, and makes the rest:
            shot   another first shot of the same subject that moves in its first second (studio.versions.pool, liveliest)
            words  another approved headline over a shot it suits (studio.wording.draw)
          Each is checked on its own file; one that fails is made again from another clip or headline, TRIES times in all.
          What does not change is not drawn again: only the frames of the opening (and of a loop's last moment, which
          shows the opening again) are rendered, and ffmpeg joins them to the reel's own raw render. Where that cannot be
          (words that stand the whole way, the split look, another engine, no raw render left) the whole is rendered.
          They are kept as versions of the reel (data/versions/<slug>/vN, status "opening") with openings.json beside them.
          pick(slug, n): a reel nobody approved yet takes that opening and is made again in every size; an approved one
          goes through studio.versions.use, which is the person's approval and swaps its bookings.
DEPENDENCIES: studio.reels, studio.opening, studio.versions, studio.wording, ffmpeg
USAGE: python -m studio openings make --slug a ; listing(slug), pick(slug, n), bundle(slug)
NOTES: YOUTUBE is the one place that says what YouTube offers and when that was read.
"""
from __future__ import annotations

import hashlib
import json
import random
import shutil
import subprocess
import time
import zipfile
from pathlib import Path

from studio.config import DATA, ROOT, ffmpeg_bin, own_dir, shelf
from studio.versions import _dir, _next, _now, _write_meta, listing as versions_of, pool, swapped

COUNT = 3
TRIES = 6           # new openings made at most, for the two or three that are needed
CLIPS = 24          # clips looked at for another first shot
MARGIN = 6          # frames drawn after the opening is over, so the join is inside what both have in common
SUITS = 0.05         # a new headline matches the first shot at most this much worse than the shot of the reel it matches best
WORTH = 0.75        # over this share of the reel, joining saves nothing: the whole is drawn
FPS = 30
LETTERS = "ABC"
SHOT_FIXED = ("timeline", "report", "route", "quiz")        # the first shot carries its own mark or place in an order
WORDS_FIXED = ("quiz", "altitude", "route", "myth")         # the headline is part of the drawing
WHOLE = ("single", "topline", "stack")                      # words that stand over the whole reel
YOUTUBE = {"status": "coming soon", "read": "2026-12-28", "announced": "2026-09-23",
           "url": "https://blog.youtube/news-and-events/made-on-youtube-new-tools-power-creation-journey/"}


def _hook(reel: dict) -> dict:
    return next((b for b in reel.get("beats") or [] if b.get("kind") == "hook"), {})


def _opens(reel: dict) -> list:
    """What the opening is made of: two reels with the same answer open alike."""
    s = (reel.get("shots") or [{}])[0]
    return [s.get("src"), s.get("start"), _hook(reel).get("ja"), _hook(reel).get("en")]


def base(reel: dict) -> str:
    """The rest of the plan as one mark: the three belong to the reel for as long as it stays the same."""
    shots = [{k: s.get(k) for k in ("src", "sec", "start", "speed", "ramp", "reverse")} for s in reel.get("shots") or []]
    if shots:
        shots[0] = {"sec": shots[0]["sec"]}
    beats = [{k: b.get(k) for k in (("kind", "startSec", "endSec") if b.get("kind") == "hook" else ("kind", "ja", "en", "startSec", "endSec"))}
             for b in reel.get("beats") or []]
    rest = {k: reel.get(k) for k in ("look", "recipe", "style", "typeKit", "palette", "motion", "ending", "grade", "music", "loop", "textMode", "voice", "ask", "answer", "layers")}
    return hashlib.sha1(json.dumps([shots, beats, rest], sort_keys=True, ensure_ascii=False).encode()).hexdigest()[:12]


def _reel(slug: str) -> dict:
    from studio.projects import load

    reel = load(slug)
    if not reel:
        raise KeyError(f"{slug} has no project file")
    return reel


def _may(reel: dict) -> tuple[bool, bool]:
    """(may the first shot change, may the headline change)"""
    from studio.staging import staging

    recipe = staging(reel).get("recipe")
    return recipe not in SHOT_FIXED, recipe not in WORDS_FIXED and not reel.get("voice") and bool(_hook(reel).get("ja"))


def cannot(slug: str) -> str | None:
    """Why three openings cannot be made of this reel now, in words a person can act on; None when they can."""
    from studio.asking import mark
    from studio.wording import signature

    reel = _reel(slug)
    if not reel.get("shots"):
        return "This video is made of drawn scenes. Three openings need a reel made of footage."
    if not any(_may(reel)):
        return "Its first shot and its headline belong together in this kind of reel, so neither can change alone."
    out = DATA / "renders" / f"story-{slug}"
    try:
        man = json.loads((out / "manifest.json").read_text(encoding="utf-8"))
    except (OSError, ValueError):
        man = {}
    if not man or not (out / f"{slug}_9x16.mp4").exists():
        return "Make the reel first: the three are made from it."
    if (signature(man.get("beats") or []) != signature(reel["beats"]) or man.get("series") != mark(reel)
            or [Path(s.get("file") or "").name for s in man.get("shots") or []] != [Path(s["src"]).name for s in reel["shots"]]):
        return "The reel changed since it was made. Make it again first, then its three openings."
    return None


# ---------- another opening ----------
def _another_shot(reel: dict, plain: str, used: set[str]) -> dict | None:
    """The reel with another first shot: free, of its season, without faces where it keeps them out, moving, and one the
    headline suits."""
    from studio.assemble import _src, load_themes
    from studio.opening import liveliest
    from studio.pick import faces_at
    from studio.shot import is_360
    from studio.wording import picture_fits, shot_facts

    first, theme = reel["shots"][0], load_themes().get(reel.get("theme") or reel["slug"].split("-")[0])
    query = theme["slots"][0] if theme else _hook(reel).get("en") or plain
    sec = float(first["sec"]) * float(first.get("speed") or 1.0)
    found = [p for p in pool(reel, 0, query, opening=True)[1] if p["file"].lower() not in used][:CLIPS]
    found = [p for p in found if not is_360(Path(p["path"])) and picture_fits(plain, shot_facts([{"src": _src(p["path"])}]))]
    while found:
        hit = liveliest(found, sec, most=len(found))
        if not hit:
            return None
        clip = hit["clip"]
        if reel.get("allowFaces") or reel.get("blurFaces") or not faces_at(Path(clip["path"]), hit["start"], sec):
            shot = {k: v for k, v in swapped(first, _src(clip["path"]), f"another opening: {query[:80]}").items() if k not in ("ramp", "reverse", "glide", "label", "labelEn")}
            return {**reel, "shots": [{**shot, "start": hit["start"]}, *reel["shots"][1:]]}
        found = found[found.index(clip) + 1:]
    return None


def _suits(reel: dict, en: str) -> bool:
    """Does the first shot show what this headline says? Measured 28 Dec 2026: "Lunch beside the fire" over a shop front
    0.175, over the fire 0.268. A headline without English, or a clip the library has not read, is left to the person."""
    from studio.asking import shot_match

    seen = shot_match(reel, en) if en else []
    return not seen or seen[0] is None or seen[0] >= max(m for m in seen if m is not None) - SUITS


def _other_words(reel: dict, taken: set[str], rng: random.Random) -> dict | None:
    """The reel with another approved headline that suits its first shots and repeats no fact of its lines. The headline
    changes in the posts' own words too, wherever they say it."""
    from studio.assemble import THEMES, load_themes
    from studio.onerow import one_row
    from studio.wording import _key, beat_shots, draw, fact_words, shot_facts

    theme = reel.get("theme") or reel["slug"].split("-")[0]
    if theme not in load_themes() or theme not in THEMES:
        return None
    was, lines = _hook(reel), [b["ja"] for b in reel["beats"] if b["kind"] == "line"]
    under = beat_shots(reel["beats"], reel["shots"], shot_facts(reel["shots"]))[:1]
    refused: set[str] = set()
    for _ in range(12):
        got = draw(theme, [], rng, n_lines=0, skip_slug=reel["slug"], tries=1, avoid=taken | refused, under=under)
        ja, en = got["hook"]
        if got.get("hookFits") and _key(ja) not in taken | refused and not any(fact_words(ja) & fact_words(x) for x in lines) and _suits(reel, en):
            break
        refused.add(_key(ja))
    else:
        return None
    new = json.loads(json.dumps(reel))
    _hook(new).update(ja=ja, en=en)

    def said(text):
        for a, b in ((one_row(was["ja"]), one_row(ja)), (was.get("en"), en)):
            text = text.replace(a, b) if isinstance(text, str) and a and b else text
        return text

    new["posts"] = {k: said(v) for k, v in (reel.get("posts") or {}).items()}
    for k in ("title_ja", "title_en", "yt_title"):
        if k in new:
            new[k] = said(new[k])
    return new


# ---------- drawing one ----------
def _grade(reel: dict, out: Path, target: dict | None) -> dict:
    """The new first shot, cut and graded to the colour the reel's other shots were matched to. -> what the manifest says"""
    from studio.pick import faces_at
    from studio.reels import resolve, shot_looks
    from studio.shot import color_correction, probe_window, render_shot
    from studio.typekits import grade_filter, grade_lut, grade_natural

    shot = reel["shots"][0]
    src, start, speed = resolve(shot["src"]), float(shot["start"]), float(shot.get("speed") or 1.0)
    _, trf, _, stab = shot_looks(reel, [{"i": 0, "shot": shot, "src": src, "pick": {"start": start}, "enh": None, "photo": False}])[0]
    fix = color_correction(probe_window(src, start, shot["sec"] * speed).get("color"), target)["filter"] if target else ""
    lut, strength = grade_lut(reel.get("grade")) or (None, 1.0)
    render_shot(src, start, shot["sec"], out, (1080, 1920), pan=shot.get("pan"), speed=speed, blur=bool(reel.get("blurFaces")),
                color=",".join(x for x in (fix, grade_filter(reel.get("grade"))) if x), stab=trf, lut=lut, lut_strength=strength, keep_audio=not shot.get("quiet"), natural=grade_natural(reel.get("grade")))
    return {"src": src, "start": start, "faces": faces_at(src, start, shot["sec"] * speed), "stab": stab}


def head_frames(props: dict) -> int:
    """How many frames from the start show the opening: its first shot (the next one's transition ends with it) or its
    headline, whichever stays longer."""
    hook = max([float(b.get("endSec") or 0) for b in props["beats"] if b.get("kind") == "hook"] or [0.0])
    return max(round(float(props["shots9x16"][0]["durationSec"]) * FPS), round(hook * FPS)) + MARGIN


def _join(head: Path, whole: Path, tail: Path | None, x: int, y: int, out: Path) -> None:
    """The new first x frames, the reel's own frames x to y, and the new last ones, with its sound, at the level and in
    the encoding every reel gets (studio.remotion._loud)."""
    from studio.remotion import SPEC, _has_audio

    parts = [(0, f"end_frame={x}", f"end={x / FPS:.5f}"), (1, f"start_frame={x}:end_frame={y}", f"start={x / FPS:.5f}:end={y / FPS:.5f}")]
    files = [head, whole]
    if tail:
        parts.append((2, "start_frame=0", "start=0"))
        files.append(tail)
    if not all(_has_audio(f) for f in files):
        raise RuntimeError("a part has no sound track")
    graph = "".join(f"[{i}:v]trim={v},setpts=PTS-STARTPTS[v{i}];[{i}:a]atrim={a},asetpts=PTS-STARTPTS[a{i}];" for i, v, a in parts)
    graph += "".join(f"[v{i}][a{i}]" for i, _, _ in parts) + f"concat=n={len(parts)}:v=1:a=1[v][j];[j]loudnorm=I={SPEC['loudnessLufs']}:TP=-1.5:LRA=11[a]"
    cmd = [str(ffmpeg_bin()), "-y", *[a for f in files for a in ("-i", str(f))], "-filter_complex", graph, "-map", "[v]", "-map", "[a]", "-r", str(FPS),
           "-c:v", "libx264", "-preset", "veryfast", "-crf", "18", "-c:a", "aac", "-aac_coder", "fast", "-ar", "48000", "-b:a", "192k", "-map_metadata", "-1", str(out)]
    subprocess.run(cmd, check=True, capture_output=True, timeout=60 * 15)


def _draw(props: dict, raw: Path | None, folder: Path, clean: Path) -> str:
    """The picture and the clips' own sound of one opening -> "part" or "whole", as it was drawn."""
    from studio.engines import render_story, settings
    from studio.remotion import _loud, _remotion

    path = folder / "props.json"
    path.write_text(json.dumps(props, ensure_ascii=False, indent=2), encoding="utf-8")
    total = sum(round(float(s["durationSec"]) * FPS) for s in props["shots9x16"])
    x, loops = head_frames(props), bool(props.get("loop")) and len(props["shots9x16"]) > 1
    y = total - 12 - MARGIN if loops else total  # shared/looks.mjs LOOP_FRAMES
    if raw and settings()["engine"] != "hyperframes" and props.get("look") != "split" and props.get("textMode") not in WHOLE and x < WORTH * total and x < y:
        head, tail = folder / "raw_head.mp4", folder / "raw_tail.mp4" if loops else None
        try:
            if _remotion("Story-9x16", path, head, f"--frames=0-{x - 1}") and (not tail or _remotion("Story-9x16", path, tail, f"--frames={y}-{total - 1}")):
                _join(head, raw, tail, x, y, clean)
                return "part"
        except (RuntimeError, subprocess.SubprocessError) as err:
            print(f"WARN the parts could not be joined ({err}): the whole is drawn instead", flush=True)
    whole = folder / "raw_9x16.mp4"
    if not render_story("9x16", path, whole):
        raise RuntimeError(f"rendering failed; see {whole.with_suffix('.log')}")
    _loud(whole, clean, None)
    return "whole"


def _parts(video: Path, beats: list[dict]) -> tuple[list[dict], float | None]:
    from studio.opening import judge, movement

    value = movement(video)
    return judge(beats, value), value


def _passes(parts: list[dict]) -> bool:
    return any(p["id"] == "moves" for p in parts) and all(p["verdict"] == "ok" for p in parts)


def make(slug: str) -> dict:
    """Make the three. The last set is replaced once the new one is whole; the reel itself is not touched."""
    from studio.reels import _bed, _cover, _lufs, _qa, _score, _shots, cover_at, resolve, stage, story_props, verify_master
    from studio.layers import render as render_layers
    from studio.wording import _key

    if why := cannot(slug):
        raise ValueError(why)
    began, reel = time.monotonic(), _reel(slug)
    live, mezz = DATA / "renders" / f"story-{slug}", own_dir(ROOT) / "public" / "mezz" / shelf(slug)
    man = json.loads((live / "manifest.json").read_text(encoding="utf-8"))
    was = [m["n"] for m in versions_of(slug) if m["status"] == "opening"]
    stage(1, "looking at the opening the reel has")
    parts, moves = _parts(live / f"{slug}_9x16.mp4", man.get("beats") or [])
    if any(p["id"] == "words" and p["verdict"] != "ok" for p in parts):
        raise ValueError("The reel's first frame has no words yet. Make it again first: then they stand there from the start.")
    items, made = [], []

    def keep(plan: dict, changes: list[str], parts: list[dict], moves: float | None, how: str, took: float, manifest: dict, folder: Path) -> None:
        n, letter = int(folder.name[1:]), LETTERS[len(items)]
        (folder / "reel.json").write_text(json.dumps(plan, ensure_ascii=False, indent=1), encoding="utf-8")
        (folder / "manifest.json").write_text(json.dumps(manifest, ensure_ascii=False, indent=2), encoding="utf-8")
        _cover(folder / f"{slug}_9x16.mp4", cover_at(plan), folder / "hook.jpg")
        _write_meta(slug, n, {"n": n, "status": "opening", "made": _now(), "why": f"opening {letter} of three", "changes": []})
        items.append({"n": n, "letter": letter, "ja": _hook(plan).get("ja", ""), "en": _hook(plan).get("en", ""), "clip": Path(plan["shots"][0]["src"]).name,
                      "changes": changes, "parts": parts, "moves": moves, "drawn": how, "seconds": round(took, 1), "opens": _opens(plan)})

    def folder_for() -> Path:
        d = _dir(slug, _next(slug))
        d.mkdir(parents=True)
        made.append(d)
        _write_meta(slug, int(d.name[1:]), {"n": int(d.name[1:]), "status": "making", "made": _now(), "why": "one of three openings", "changes": []})
        return d

    scratch = mezz / "openings"
    try:
        if _passes(parts):
            d = folder_for()
            shutil.copy2(live / f"{slug}_9x16.mp4", d / f"{slug}_9x16.mp4")
            keep(reel, [], parts, moves, "as it is", time.monotonic() - began, man, d)
        stage(2, "grading the best moment of each clip")
        tall, wide, meta = _shots(reel)  # kept from the reel's own render, or cut again when another version used the folder
        ltall, lwide, _ = render_layers(reel, mezz, bool(reel.get("blurFaces")))
        own = story_props(reel, tall, wide, ltall, lwide, _bed(reel, sum(float(s["sec"]) for s in reel["shots"])))
        try:
            same = json.loads((live / "props.json").read_text(encoding="utf-8")) == json.loads(json.dumps(own))
        except (OSError, ValueError):
            same = False
        raw = live / "raw_9x16.mp4" if same and (live / "raw_9x16.mp4").exists() else None
        target = next((m["color"]["target"] for m in meta if (m.get("color") or {}).get("target")), None)
        track = (man.get("audio") or {}).get("music") or {}
        music = {"music": {k: track[k] for k in ("id", "start", "volume") if track.get(k) is not None}} if track.get("id") else {}
        used, taken, rng = {Path(s["src"]).name.lower() for s in reel["shots"]}, {_key(_hook(reel).get("ja", ""))}, random.Random(f"{slug}|{_now()}")
        shot_ok, words_ok = _may(reel)
        stands = _passes(parts) or moves is None  # may a new headline stand over the reel's own first shot?
        for turn in range(TRIES):
            if len(items) == COUNT:
                break
            began = time.monotonic()
            want_words = words_ok and (not shot_ok or not any("words" in i["changes"] for i in items) and len(items) == COUNT - 1)
            stage(3 + min(3, len(items)), f"opening {LETTERS[len(items)]}: looking for {'another headline' if want_words else 'another first shot'}")
            plan, changes = reel, []
            if want_words:
                plan = _other_words(reel, taken, rng)
                if plan:
                    taken.add(_key(_hook(plan)["ja"]))
                    changes.append("words")
                elif not shot_ok:
                    break
                else:
                    words_ok = False
                    continue
            if not want_words or not stands:
                if not shot_ok or not (plan := _another_shot(plan, _hook(plan).get("ja", ""), used)):
                    if want_words and shot_ok:
                        continue  # no shot suits that headline: another headline
                    shot_ok = False
                    if not words_ok:
                        break
                    continue
                used.add(Path(plan["shots"][0]["src"]).name.lower())
                changes.append("shot")
            d = folder_for()
            shots, info = [dict(t) for t in tall], None
            if "shot" in changes:
                scratch.mkdir(parents=True, exist_ok=True)
                clip = scratch / f"{d.name}_t.mp4"
                info = _grade(plan, clip, target)
                shots[0] = {**{k: v for k, v in shots[0].items() if k not in ("fg", "portrait")}, "src": f"mezz/{shelf(slug)}/openings/{clip.name}", "push": float(plan["shots"][0].get("push", 0.04))}
            beats = [{**b, "ja": _hook(plan)["ja"], "en": _hook(plan).get("en", "")} if b["kind"] == "hook" else b for b in own["beats"]]
            stage(3 + min(3, len(items)), f"opening {LETTERS[len(items)]}: rendering it")
            how = _draw({**own, "shots9x16": shots, "beats": beats}, raw, d, d / f"{slug}_9x16_clean.mp4")
            masters, audio = _score({**plan, **music}, d, sum(float(s["sec"]) for s in plan["shots"]), ("9x16",))
            parts, moves = _parts(masters["9x16"], beats)
            for f in (*d.glob("raw_*"), d / f"{slug}_9x16_clean.mp4", d / "props.json", d / "made-music.wav"):
                f.unlink(missing_ok=True)
            if not _passes(parts):
                print(f"WARN this opening does not pass its check ({moves}): another is tried", flush=True)
                shutil.rmtree(d)
                continue
            rows = json.loads(json.dumps(man["shots"]))
            if info:
                rows[0].update(file=info["src"].name, path=str(info["src"]), role=plan["shots"][0]["role"], faces=info["faces"], stab=info["stab"], grade=None, thumb=str(d / "hook.jpg"),
                               **{"in": round(info["start"], 2), "out": round(info["start"] + rows[0]["sec"] * rows[0].get("speed", 1.0), 2)})
            keep(plan, changes, parts, moves, how, time.monotonic() - began, {
                **man, "title": plan.get("title_ja"), "beats": beats, "shots": rows, "outputs": {"9x16": str(masters["9x16"])}, "verify": verify_master(masters["9x16"]),
                "qa": _qa(masters, audio, [{"src": resolve(s["src"]), "start": m["start"], "sec": s["sec"]} for s, m in zip(plan["shots"], [{**meta[0], **(info or {})}, *meta[1:]])], look=own.get("look")),
                "audio": {**(man.get("audio") or {}), **audio}, "channels": [],
                "stats": {**man["stats"], "faces": max([s.get("faces") or 0 for s in rows] + [x.get("faces") or 0 for x in man.get("layers") or []]), "lufs": _lufs(masters["9x16"])}}, d)
        if len(items) < COUNT:
            raise ValueError(f"Only {len(items)} of {COUNT} openings pass the check: no other free clip moves in its first second and suits this reel, "
                             "or no other approved headline fits. Add footage with movement in it, or approve more headlines in Make › Words.")
    except BaseException:
        for d in made:
            shutil.rmtree(d, ignore_errors=True)
        raise
    finally:
        shutil.rmtree(scratch, ignore_errors=True)
    data = {"at": _now(), "base": base(reel), "items": items, "seconds": round(sum(i["seconds"] for i in items), 1)}
    (_dir(slug) / "openings.json").write_text(json.dumps(data, ensure_ascii=False, indent=1), encoding="utf-8")
    for n in was:  # the set before: made here, and none of it is the reel (then its status would say so)
        shutil.rmtree(_dir(slug, n), ignore_errors=True)
    stage(7, "three openings to compare")
    return listing(slug)


# ---------- showing, choosing, taking away ----------
def _kept(slug: str) -> dict:
    try:
        return json.loads((_dir(slug) / "openings.json").read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return {}


def listing(slug: str) -> dict:
    """{slug, items: [{n, letter, ja, en, clip, changes, parts, moves, seconds, current}], seconds, at, stale, cannot, locked, youtube}"""
    from studio.ai import locked

    kept, reel = _kept(slug), _reel(slug)
    now = _opens(reel)
    items = [{**{k: v for k, v in i.items() if k != "opens"}, "current": i["opens"] == now}
             for i in kept.get("items") or [] if (_dir(slug, i["n"]) / f"{slug}_9x16.mp4").exists()]
    return {"slug": slug, "items": items, "seconds": kept.get("seconds"), "at": kept.get("at"), "stale": bool(items) and kept.get("base") != base(reel),
            "cannot": cannot(slug), "locked": locked(slug), "youtube": YOUTUBE}


def pick(slug: str, n: int) -> dict:
    """The opening a person chose. {"same"} when the reel has it already, {"use"} when the reel is approved (the caller
    goes on with studio.versions.use), {"render"} when the plan took it and the reel has to be made again."""
    from studio.projects import save

    now = listing(slug)
    item = next((i for i in now["items"] if i["n"] == n), None)
    if not item:
        raise KeyError(f"{slug} has no opening {n}")
    if now["stale"]:
        raise ValueError("The reel changed since these were made. Make the three again.")
    if item["current"]:
        return {"slug": slug, "n": n, "same": True}
    if now["locked"]:
        return {"slug": slug, "n": n, "use": True}
    reel, plan = _reel(slug), json.loads((_dir(slug, n) / "reel.json").read_text(encoding="utf-8"))
    reel["shots"][0] = plan["shots"][0]
    _hook(reel).update({k: _hook(plan).get(k, "") for k in ("ja", "en")})
    for k in ("posts", "title_ja", "title_en", "yt_title"):
        if k in plan:
            reel[k] = plan[k]
    save(reel)
    return {"slug": slug, "n": n, "render": True}


def bundle(slug: str) -> Path:
    """The three files and a note on what differs, as one zip."""
    now = listing(slug)
    if len(now["items"]) < COUNT:
        raise ValueError("Make the three openings first.")
    out = _dir(slug) / f"{slug}-openings.zip"
    note = [f"{slug}: three openings. Everything after the opening is the same.", ""]
    for i in now["items"]:
        note += [f"{i['letter']}  {i['ja'].replace(chr(10), ' ')}" + (f" / {i['en']}" if i["en"] else ""), f"   first clip: {i['clip']}", ""]
    note.append(f"YouTube says a test of up to three cuts of one video is {YOUTUBE['status']} (read {YOUTUBE['read']}): {YOUTUBE['url']}")
    tmp = out.with_suffix(".part")
    with zipfile.ZipFile(tmp, "w", zipfile.ZIP_STORED) as z:
        for i in now["items"]:
            z.write(_dir(slug, i["n"]) / f"{slug}_9x16.mp4", f"{slug}-{i['letter']}.mp4")
        z.writestr("what-differs.txt", "\n".join(note) + "\n")
    tmp.replace(out)
    return out


def handle(req: dict) -> dict:
    slug, act = str(req.get("slug") or ""), req.get("action")
    if act == "pick":
        return pick(slug, int(req.get("n") or 0))
    if act == "zip":
        return {"file": str(bundle(slug))}
    return listing(slug)
