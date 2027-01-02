"""
FILE: py/studio/reels.py
PURPOSE: The three house reels, from footage verified at the ranch, with words
         taken from the website's SSOT lines, and a package per social channel.
OVERVIEW: REELS lists shots (source, in point, length, pan, speed) and beats
          (hook / line / end). build(slug) grades each shot for 9:16 and 16:9,
          renders Remotion Story at 9:16, 4:5 and 16:9, then writes one folder
          per channel into Drive drafts/ with the right file, a cover and the post.
DEPENDENCIES: studio.shot, studio.engines (render_story: Remotion or HyperFrames), studio.remotion (_loud), studio.verify, studio.guard
USAGE: python -m studio reels --plan | --build <slug> | --build all
NOTES: Sources come only from folders whose GPS is at the ranch (the house reels'
       own folders, in studio.reel_specs, part of the ranch overlay) or,
       for the pizza deck clip, the deck itself in frame. On-screen copy:
       REVERSAL_LINES 'view' and 'fire', CORE_LINE + SLEEP_LINE, POSITIONING_PILLARS.winter.
       Posts follow docs/marketing/SOCIAL_CHANNELS.md. Drafts are for a person to
       review; nothing here posts.
"""
from __future__ import annotations

import json
import os
import re
import shutil
import subprocess
import time
from pathlib import Path

from studio.config import DATA, RANCH, RANCH_BRAND, ROOT, SOURCE, ffmpeg_bin, on_network, own_dir, ranch_data, shelf, write_whole
from studio.guard import assert_copy
from studio.ingest import is_output
from studio.opening import SNAP as OPEN_SNAP
from studio.remotion import _loud
from studio.staging import mark_kind, number_lines, portrait_shots, shot_marks, staging
from studio.shot import BLUR_VERSION, glide_clip, is_360, render_shot
from studio.sphere import move_for
from studio.typekits import grade_filter, grade_lut, grade_natural
from studio.verify import verify_master

# Beside the renders, where the copies for each network are links and take no space; never on Google Drive (_place).
DRAFTS = Path(os.environ.get("STUDIO_DRAFTS") or str(DATA / "drafts"))
# Apps where the poster usually adds trending audio: they also get the picture with clip sound only.
NO_MUSIC_COPY = ("instagram", "tiktok")
# The ranch's house posts (shared/ranch/copy.json "reels", part of the ranch overlay): per house reel its post, prices,
# LinkedIn text and link path; its X and Xiaohongshu lines (Simplified Chinese drafts for a native speaker: RED forbids
# links, QR codes and other-platform IDs); its site and search words. A clone and any other project have none: their
# posts are their own words and studio.brand's link and hashtags (_own_post_text).
_RANCH: dict = ((ranch_data("copy", {}) or {}).get("reels") or {}) if RANCH else {}
SITE: str = _RANCH.get("site", "")
POSTS: dict = _RANCH.get("posts") or {}
SHORT: dict = _RANCH.get("short") or {}
ZH_TAGS: str = _RANCH.get("zhTags", "")

GRID = 0.5  # every cut on a half-second grid (120 BPM)
try:  # the ranch's house reels: part of the ranch overlay, so a public clone has none
    from studio.reel_specs import REELS  # noqa: E402
except ModuleNotFoundError:
    REELS = []

from studio.config import channel_who, project_file  # noqa: E402  (a project may switch networks off in its own copy)

def _channel_list() -> dict:
    """The channel list, with the channels of the plugins that are on (studio.plugins)."""
    from studio import plugins

    spec = json.loads(project_file("channels.json").read_text(encoding="utf-8"))
    spec["channels"] += plugins.channels()
    return spec


CHANNEL_SPEC = _channel_list()


# The networks most people post to (BL-116): a channel's "tier" in channels.json says common or more; one without a
# tier is common only if it is one of these (the same rule as server/uiprefs.mjs tierOf).
COMMON_NETWORKS = ("youtube-shorts", "tiktok", "instagram", "facebook", "x", "linkedin")


def tier_of(c: dict) -> str:
    """"common" or "more" for one channel of channels.json."""
    t = c.get("tier")
    return t if t in ("common", "more") else ("common" if c.get("id") in COMMON_NETWORKS else "more")


def _made_before() -> bool:
    """Has this project made anything: a reel (<projects>/<slug>.json), a photo post (a set in <data>/stills; "_"
    folders are working space), a long-video plan (<data>/vlog-plan.json) or any booked or posted row? The same test as
    server/uiprefs.mjs madeBefore + the server's posts check (keepNetworksOnUpgrade). Read only."""
    import re as _re
    import sqlite3

    from studio.config import PROJECTS

    def _any(folder, ok) -> bool:
        try:
            return any(ok(f.name) for f in folder.iterdir())
        except OSError:
            return False

    try:  # a level in ui.json before anything was made: the project began on 0.27 or later (server/uiprefs.mjs keepNetworksOnUpgrade)
        if json.loads((DATA / "ui.json").read_text(encoding="utf-8")).get("level"):
            return False
    except (OSError, ValueError, AttributeError):
        pass
    if _any(PROJECTS, lambda n: bool(_re.fullmatch(r"[a-z0-9-]+\.json", n))):
        return True
    if _any(DATA / "stills", lambda n: not n.startswith(("_", "."))) or (DATA / "vlog-plan.json").is_file():
        return True
    try:
        db = DATA / "catalog" / "catalog.sqlite"  # studio.db.catalog_path(), without creating folders
        if not db.is_file():
            return False
        con = sqlite3.connect(f"{db.as_uri()}?mode=ro", uri=True)
        try:
            return con.execute("SELECT 1 FROM posts WHERE network != 'all' LIMIT 1").fetchone() is not None
        finally:
            con.close()
    except (sqlite3.Error, OSError, ImportError):
        return False  # no posts table yet: nothing was booked


def _own_networks(spec: dict) -> dict:
    """This project's switches over the shared list: networks.json {"off": [...], "on": [...], "accounts": {id: "@handle"}}.
    A project that never chose (no networks.json) starts with the common networks on and the rest off; the ranch
    workspace keeps the shared list as it is (server/review.mjs channelsView applies the same rule). A project that
    already made something before 0.27 (_made_before) keeps the old rule (every channel not marked off) until the server
    writes its networks.json on start (server/uiprefs.mjs keepNetworksOnUpgrade), so a run without the server changes
    nothing."""
    own = DATA / "networks.json"
    if not own.is_file():
        if not RANCH and not _made_before():
            for c in spec["channels"]:
                if tier_of(c) == "common":
                    c.pop("off", None)
                else:
                    c["off"] = True
        return spec
    o = json.loads(own.read_text(encoding="utf-8"))
    for c in spec["channels"]:
        if c["id"] in o.get("off", []):
            c["off"] = True
        elif c["id"] in o.get("on", []):
            c.pop("off", None)
        if o.get("accounts", {}).get(c["id"]):
            c["account"] = str(o["accounts"][c["id"]])[:80]
    return spec


CHANNEL_SPEC = _own_networks(CHANNEL_SPEC)
CHANNELS = {c["id"]: c for c in CHANNEL_SPEC["channels"]}


def _switches() -> tuple:
    """When the files that say which networks are on were last written (server/review.mjs setNetwork, studio.plugins)."""
    from studio.plugins import HOME

    def stamp(p: Path) -> tuple | None:
        try:
            s = p.stat()
        except OSError:
            return None
        return s.st_mtime_ns, s.st_size

    return stamp(DATA / "networks.json"), stamp(HOME / "plugins.json")


_seen_switches = _switches()


def channels_now() -> None:
    """The running service asks this before each request: a network switched on a moment ago gets its files made now, not
    after the next restart (28 Dec 2026)."""
    global _seen_switches
    now = _switches()
    if now != _seen_switches:
        read_channels_again()
        _seen_switches = now


def read_channels_again() -> None:
    """The same objects, with the list as it is now (the running service keeps them)."""
    spec = _own_networks(_channel_list())
    CHANNEL_SPEC.clear()
    CHANNEL_SPEC.update(spec)
    CHANNELS.clear()
    CHANNELS.update({c["id"]: c for c in spec["channels"]})


from studio.shot import PHOTO_EXT  # noqa: E402  (every still the renderer can read)


def all_reels(look: bool = False) -> list[dict]:
    """House reels, with any editor project of the same slug taking its place, plus new projects. look: the caller only
    reads them (projects.kept_projects)."""
    from studio.projects import all_projects, kept_projects

    projects = {p["slug"]: p for p in (kept_projects() if look else all_projects())}
    house = REELS if RANCH else []  # the house reels are the ranch's own; a project made in the studio has none
    merged = [projects.pop(r["slug"], r) for r in house]
    return merged + list(projects.values())


def get_reel(slug: str) -> dict:
    for reel in all_reels():
        if reel["slug"] == slug:
            return reel
    raise KeyError(slug)


def post_of(reel: dict) -> dict:
    """Post text: the project's own, else the house text for that slug."""
    base = dict(POSTS.get(reel["slug"], {}))
    base.update(SHORT.get(reel["slug"], {}))
    base.update(reel.get("posts") or {})
    # A maker that writes only the day and a line (studio.happening, studio.daily): the home page, no price list. Until
    # 31 Dec 2026 a camera's film was rendered to the end and then stopped here, on the link it did not name.
    return {"path": "", "price_ja": "", "linkedin": base.get("ja", ""), **base}


def plan_json() -> Path:
    reels = all_reels()
    data = [{"slug": r["slug"], "beats": r["beats"]} for r in reels]
    from studio.config import PLAN as dest

    dest.parent.mkdir(parents=True, exist_ok=True)
    write_whole(dest, json.dumps(data, ensure_ascii=False, indent=2))
    for reel in reels:
        for beat in reel["beats"]:
            assert_copy(beat["ja"])
            assert_copy(beat["en"])
    return dest


def off_site(src: Path) -> bool:
    """True unless the file's GPS, its folder's, its event's, or its event's name places it at the ranch."""
    from studio.brand import home_place
    from studio.config import held, trusted_folder
    from studio.db import connect
    from studio.library import event_dir, event_of, place_from

    if held(src) and home_place() is not None:
        return True  # a Google Photos import nobody vouched for, whatever its folder says

    def gps(prefix: str, direct: bool) -> tuple[int, int]:
        sql = "SELECT SUM(near_ranch = 1) AS near, SUM(near_ranch = 0) AS far FROM assets WHERE lower(path) LIKE ?"
        args = [prefix.lower() + "\\%"]
        if direct:
            sql += " AND lower(path) NOT LIKE ?"
            args.append(prefix.lower() + "\\%\\%")
        r = con.execute(sql, args).fetchone()
        return (r["near"] or 0), (r["far"] or 0)

    with connect() as con:
        row = con.execute("SELECT kind, near_ranch, captured_at FROM assets WHERE path = ?", (str(src),)).fetchone()
        event = event_dir(src)
        place = place_from(
            row["near_ranch"] if row else None, gps(str(src.parent), True), gps(event, False), Path(event).name,
            captured=taken(row["captured_at"], row["kind"]) if row else None, event_date=event_of(src)[1],
        )
    if not place.startswith("ranch") and (row is None or row["near_ranch"] != 0):
        if trusted_folder(src):
            return False
    return not place.startswith("ranch")


from studio.media import VIDEO as VIDEO_EXT, only_footage, taken  # noqa: E402


_GONE: dict[Path, float] = {}  # files a walk did not find, and until when that answer holds
GONE_FOR = 120.0  # s


def _elsewhere(path: Path) -> Path | None:
    """Where a file that left its place is now: by the catalogue, else by a walk through its folder and all below. A
    footage folder on Google Drive takes over half a minute to walk, so a file that is nowhere is not looked for again
    for a while: a reel asks for each of its shots many times."""
    from studio.db import connect

    like = str(path.parent).lower().rstrip("\\/").replace("!", "!!").replace("%", "!%").replace("_", "!_") + "%"
    with connect() as con:
        known = [Path(r["path"]) for r in con.execute("SELECT path FROM assets WHERE lower(path) LIKE ? ESCAPE '!' ORDER BY path", (like,))]
    if hit := next((p for p in known if p.name.lower() == path.name.lower() and path.parent in p.parents and p.exists()), None):
        return hit
    if _GONE.get(path, 0.0) > time.monotonic() or not path.parent.exists():
        return None
    if (hit := next(iter(path.parent.rglob(path.name)), None)) is None:
        _GONE[path] = time.monotonic() + GONE_FOR
    return hit


def resolve(rel: str) -> Path:
    """A source path under the Drive media root; falls back to a search in its folder (_elsewhere)."""
    if on_network(rel):
        # A network share is never footage: only looking at \\host\share makes Windows sign in to that host with the
        # owner's account (security review 13 Nov; imported project files are filtered too, server/trust.mjs strayPath).
        raise FileNotFoundError(rel)
    path = SOURCE / rel
    # A way up out of the footage folder (either kind of slash) reads a file nobody chose; a full path is the owner's own.
    if ".." in re.split(r"[\\/]", str(rel)):
        raise FileNotFoundError(rel)
    if path.exists():
        return path
    if (hit := _elsewhere(path)) is None:
        raise FileNotFoundError(path)
    return hit


# Length per cut (shared/spec.json "variants"): the short loop stays 8-25 s; the long explainer for
# LinkedIn and Facebook is 30-60 s; the site walk (few long shots, like a camera time-lapse) 25-40 s.
LENGTH_RULE = {None: (8, 25), "b-explainer": (30, 60), "site-walk": (25, 40), "one-take": (20, 30)}
# The longest one shot may run per cut: 4 s on the short loop and the explainer, 9 s on a site walk.
SHOT_MAX = {None: 4.0, "b-explainer": 4.0, "site-walk": 9.0, "one-take": 14.0}
GLIDE_MAX = 3.0  # a photo the camera travels over (shot "glide", studio.happening): past 1.5 s only while a line on it is read (studio.storyboard.slower)


def open_on_words(beats: list[dict]) -> list[dict]:
    """The headline from the first frame: a hook that starts within the first half second (check_reel's rule) starts
    at 0.0, so the frame the feed shows first carries the words (27 Nov: 83 % of Shorts viewers swipe away; reels whose
    headline typed in from 0.1 s opened on a frame with no words). src/Story.tsx draws a hook at 0.0 whole, at once."""
    return [{**b, "startSec": 0.0} if b.get("kind") == "hook" and float(b.get("startSec") or 0) <= OPEN_SNAP else b for b in beats]


def _seconds_twice(shots: list[dict]) -> str | None:
    """A file two shots show at overlapping seconds (or at seconds nobody named), else None."""
    seen: dict[str, list] = {}
    for s in shots:
        name = Path(s["src"]).name
        a = s.get("start")
        span = (a, a + s["sec"] * float(s.get("speed") or 1)) if isinstance(a, (int, float)) and Path(name).suffix.lower() in VIDEO_EXT else None
        for other in seen.get(name.lower(), []):
            if not span or not other or (span[0] < other[1] and other[0] < span[1]):
                return name
        seen.setdefault(name.lower(), []).append(span)
    return None


def check_reel(reel: dict) -> list[str]:
    """Editorial rules the research set. Returns problems; empty means the reel may render."""
    problems = []
    names = [Path(s["src"]).name.lower() for s in reel["shots"]]
    if reel.get("happening"):  # one long video may tell it: other seconds of the same file, each place chosen by a person
        if twice := _seconds_twice(reel["shots"]):
            problems.append(f"the same seconds of a file twice: {twice}")
    elif len(set(names)) != len(names):
        problems.append("a source file is used twice")
    photos = [s for s in reel["shots"] if Path(s["src"]).suffix.lower() in PHOTO_EXT]
    if reel.get("happening"):  # one event told with its own pictures (studio.happening): every photo travels, none stands
        if still := [s for s in photos if not s.get("glide") and not s.get("move")]:
            problems.append(f"a photo that does not move: {still[0]['src']}")
        if long := next((s for s in photos if s.get("glide") and s["sec"] > GLIDE_MAX), None):
            problems.append(f"photo held too long: {long['src']} {long['sec']}")
    elif len(photos) > 0.3 * len(reel["shots"]):
        problems.append(f"too many photos: {len(photos)} of {len(reel['shots'])} (keep video the main track)")
    for shot in reel["shots"]:
        ext = Path(shot["src"]).suffix.lower()
        if ext not in VIDEO_EXT | PHOTO_EXT:
            problems.append(f"not video or photo: {shot['src']}")
        if ext in PHOTO_EXT and shot["sec"] > 2.0 and not (reel.get("happening") and (shot.get("move") or shot.get("glide"))):  # GLIDE_MAX, above
            problems.append(f"photo held too long: {shot['src']} {shot['sec']}")
        if abs(shot["sec"] / GRID - round(shot["sec"] / GRID)) > 1e-6:
            problems.append(f"off the {GRID}s grid: {shot['src']} {shot['sec']}")
        if shot["sec"] > SHOT_MAX.get(reel.get("variant"), SHOT_MAX[None]):
            problems.append(f"shot too long: {shot['src']} {shot['sec']}")
    total = sum(s["sec"] for s in reel["shots"])
    lo, hi = LENGTH_RULE.get(reel.get("variant"), LENGTH_RULE[None])
    if not lo <= total <= hi:
        problems.append(f"length {total}s outside {lo}-{hi} s")
    end = max(b["endSec"] for b in reel["beats"])
    if abs(end - total) > 0.05:
        problems.append(f"words end at {end}s but picture at {total}s")
    hook = next((b for b in reel["beats"] if b["kind"] == "hook"), None)
    if not hook or hook["startSec"] > OPEN_SNAP:
        problems.append("no hook in the first half second")
    from studio.layers import check as check_layers

    return problems + check_layers(reel)


def _shown_elsewhere(slug: str, src: Path, memo: dict | None = None) -> list[tuple[float, float]]:
    """The source seconds of `src` that other reels show (studio.novelty), for best_window's avoid; [] on any trouble.
    memo: one render's dict, so its shots share one ledger."""
    try:
        from studio import novelty

        memo = memo if memo is not None else {}
        if "led" not in memo:
            memo["led"] = novelty.ledger(skip=slug)
        return memo["led"].shown(novelty.clip_key(str(src)), counted=False, without=slug)
    except Exception:  # noqa: BLE001 - the window is still picked, just without knowing what others showed
        return []


def _pick_key(shot: dict) -> str:
    key = f"{shot['src']}|{shot['sec']}|{shot.get('start')}|fit"  # |fit: picked with the picture idea (an older pick did not look)
    if float(shot.get("speed", 1.0) or 1.0) != 1.0:  # 7 Dec 2026: a slowed or sped shot reads another stretch of source
        key += f"|x{float(shot['speed']):g}"
    if shot.get("moment"):  # 7 Dec 2026: picked for one moment of the clip (studio.moments)
        key += f"|m{shot['moment'][0]:g}-{shot['moment'][1]:g}"
    return key


def picked(slug: str, shot: dict) -> float | None:
    """The second the last render started this clip at, when the plan does not say; None for a photo or a new shot."""
    if shot.get("start") is not None or shot.get("ai_clip") or Path(str(shot["src"])).suffix.lower() in PHOTO_EXT:
        return None
    try:
        at = json.loads((own_dir(ROOT) / "public" / "mezz" / shelf(slug) / "picks.json").read_text(encoding="utf-8"))[_pick_key(shot)]["start"]
    except (OSError, ValueError, KeyError, TypeError):
        return None
    return float(at)


STILL_MAX = 3.0  # studio.pick.stir_of at or under this: nothing much moves in the picture


def few_pushes(shots: list[dict]) -> list[float | None]:
    """The push-in of each shot of a reel planned with "pushes": "few" (BL-073: every shot creeping in is what a
    slideshow tool does): at most one moving camera in any three shots in a row, and one shot in three of the reel,
    given to the pictures that are still themselves, the stillest first. A 360 move, a travelling photo and a shot's own
    push (a punch-in) count as that camera. shots: [{"photo", "moving", "own": the shot's own push or None, "stir"}].
    None: the shot is left without one."""
    taken = [i for i, s in enumerate(shots) if s.get("moving") or (s.get("own") or 0) > 0]
    out: list[float | None] = [s["own"] if s.get("own") is not None else 0.0 if s.get("moving") else None for s in shots]
    for i in sorted((i for i, v in enumerate(out) if v is None and shots[i]["stir"] <= STILL_MAX), key=lambda i: (shots[i]["stir"], i)):
        if len(taken) < max(1, len(shots) // 3) and all(abs(i - j) >= 3 for j in taken):
            out[i] = 0.09 if shots[i].get("photo") else 0.04
            taken.append(i)
    return out


def _stir(pick: dict, mark: str, clip: Path) -> float:
    """How much moves in a shot as it is shown (its graded upright clip), measured once for each cut of it."""
    if (pick.get("stir") or [None])[0] != mark:
        from studio.pick import stir_of

        pick["stir"] = [mark, stir_of(clip)]
    return pick["stir"][1]


def _clip_step(n: int, done: int, label: str) -> None:
    """Stage 1 counts each clip three times: its best moment is found, then it is coloured upright and wide."""
    print(f"PROGRESS {done}/{n * 3} {label}", flush=True)


def _shots(reel: dict) -> tuple[list[dict], list[dict], list[dict]]:
    from studio.pick import best_window, faces_at

    problems = check_reel(reel)
    if problems:
        raise RuntimeError(f"{reel['slug']}: " + "; ".join(problems))
    tall, wide, meta, plans = [], [], [], []
    shown_memo: dict = {}  # one ledger for every shot's avoid (_shown_elsewhere)
    mezz = own_dir(ROOT) / "public" / "mezz" / shelf(reel["slug"])
    cache_path = mezz / "picks.json"
    cache = json.loads(cache_path.read_text(encoding="utf-8")) if cache_path.exists() else {}
    from studio.formats import verdict

    unusable = [f"shot {i + 1} ({resolve(s['src']).name}) {why}" for i, s in enumerate(reel["shots"])
                if not s.get("ai_clip") and (why := verdict(resolve(s["src"])))]
    if unusable:  # said before anything renders, every file at once
        raise RuntimeError(f"{reel['slug']}: " + "; ".join(unusable) + ". Swap these shots in the editor.")
    chain: dict = {"prev": None, "head": None}  # the cut before (its last frame and movement) and the reel's first frame
    n_shots = len(reel["shots"])
    for i, shot in enumerate(reel["shots"]):
        _clip_step(n_shots, i, "grading the best moment of each clip")
        src = resolve(shot["src"])
        if off_site(src):
            raise RuntimeError(f"location gate: nothing places {src} at the ranch (GPS, folder or event)")
        if is_output(src):
            raise RuntimeError(f"source gate: {src} is a finished edit, not footage")
        key = _pick_key(shot)
        is_photo = src.suffix.lower() in PHOTO_EXT
        if key not in cache:
            if is_photo:
                pick = {"start": 0.0, "score": None, "method": "photo"}
            elif shot.get("start") is not None:
                pick = {"start": shot["start"], "score": None, "method": "pinned"}
            else:
                # the shot's picture idea from its role ("auto: a wooden deck … (match 0.26)"): the window shows it
                idea = re.match(r"auto:\s*(.+?)\s*\(match", shot.get("role") or "")
                # 7 Dec 2026: the seconds other reels showed of this clip are left for last (novelty.Ledger.shown), so a
                # clip in its fourth reel shows a stretch nobody saw (before: the same best window every time).
                avoid = _shown_elsewhere(reel["slug"], src, shown_memo)
                prompt = idea.group(1) if idea else None
                fit = _moment_fit(src, prompt)
                # How the cut reads (studio.pick): the opening starts on movement, each cut carries on from the one
                # before, and a looping reel's last shot ends on a frame like its first.
                looping = i == n_shots - 1 and i > 0 and bool(reel.get("loop", True)) and chain["head"]
                pick = best_window(src, shot["sec"], shot.get("speed", 1.0), avoid=avoid, prompt=prompt, fit=fit,
                                   within=tuple(shot["moment"]) if shot.get("moment") else None,
                                   role="hook" if i == 0 else None, prev=None if shot.get("reverse") else chain["prev"],
                                   loop_to=chain["head"] if looping and not shot.get("reverse") else None,
                                   action=reel.get("pushes") == "few" and not shot.get("reverse"))  # a reel planned since 1 Jan 2027
                if fit:
                    pick["fitBy"] = "moments"
                if avoid:
                    pick["avoided"] = len(avoid)
            pick["faces"] = faces_at(src, pick["start"], shot["sec"] * float(shot.get("speed", 1.0) or 1.0))  # the source it shows
            cache[key] = pick
            mezz.mkdir(parents=True, exist_ok=True)
            cache_path.write_text(json.dumps(cache, ensure_ascii=False, indent=1), encoding="utf-8")
        pick = cache[key]
        chain["prev"] = _cut_end(pick, bool(shot.get("reverse")))
        if i == 0:
            chain["head"] = (pick.get("tail") if shot.get("reverse") else pick.get("head")) or None
        if "is360" not in pick:
            pick["is360"] = is_360(src)
            cache_path.write_text(json.dumps(cache, ensure_ascii=False, indent=1), encoding="utf-8")
        move = None
        if pick["is360"]:
            move = tuple(shot["move"]) if shot.get("move") else move_for(i, "photo" if is_photo else "video", len(reel["shots"]))
        # An AI-made clip of this shot (studio.ai: slow motion, sharpened, living photo) is graded in place of the
        # source window. The gates above still judge the original footage. Without one, nothing below changes.
        enh = shot.get("ai_clip") or None
        if enh and not Path(str(enh.get("file", ""))).exists():
            raise RuntimeError(f"{reel['slug']}: the AI clip for shot {i + 1} is missing ({enh.get('file')}); run the AI tool again or remove ai_clip from the project")
        plans.append({"i": i, "shot": shot, "src": src, "key": key, "pick": pick, "move": move, "enh": enh, "photo": is_photo})
    looks = shot_looks(reel, plans)
    natural = grade_natural(reel.get("grade"))
    grade = grade_filter(reel.get("grade"))  # the reel's grade, laid with its colour match before the house look
    lut_name, lut_strength = grade_lut(reel.get("grade")) or (None, 1.0)  # or a colour preset (studio.lut), laid after it
    few = reel.get("pushes") == "few"  # planned since 1 Jan 2027; an older reel keeps a push on every shot, as it was approved
    cams: list[dict] = []
    for plan, (color, trf, color_meta, stab_meta) in zip(plans, looks):
        color = ",".join(x for x in (color, grade) if x)
        i, shot, src, key, pick, move, enh, is_photo = (plan[k] for k in ("i", "shot", "src", "key", "pick", "move", "enh", "photo"))
        for size, bucket, tag in (((1080, 1920), tall, "t"), ((1920, 1080), wide, "w")):
            step = i * 2 + (0 if tag == "t" else 1) + 1
            _clip_step(n_shots, n_shots + step, f"grading {src.name}")
            out = mezz / f"{i:02d}_{tag}.mp4"
            stale = not out.exists() or out.stat().st_mtime < Path(__file__).with_name("shot.py").stat().st_mtime
            stamp = out.with_suffix(".key")
            mark = f"{key}|{pick['start']}|blur={BLUR_VERSION if reel.get('blurFaces') else 0}|move={move}"
            if shot.get("reverse"):
                mark += "|rev"
            if shot.get("ramp"):
                mark += f"|ramp{shot['ramp']}"
            glide = shot.get("glide") if is_photo and not move and not enh else None
            if glide:
                mark += f"|glide={glide['focus']}:{glide['from']}-{glide['to']}"
            if shot.get("quiet"):  # its own sound is left out (somebody talks in it)
                mark += "|quiet"
            if enh:
                mark += f"|ai={enh.get('tool')}:{enh['file']}:{enh.get('start', 0.0)}:{enh.get('speed', 1.0)}"
            if color:
                mark += f"|color={color}"
            if lut_name:
                mark += f"|lut={lut_name}:{lut_strength}"
            if natural:
                mark += "|natural"
            if trf:
                mark += f"|stab={trf.name}"
            if stale or not stamp.exists() or stamp.read_text(encoding="utf-8") != mark:
                if enh:
                    render_shot(Path(enh["file"]), float(enh.get("start", 0.0)), shot["sec"], out, size, pan=shot.get("pan"),
                                speed=float(enh.get("speed", 1.0)), blur=bool(reel.get("blurFaces")), move=None, color=color,
                                lut=lut_name, lut_strength=lut_strength, natural=natural)
                elif glide:
                    moving = glide_clip(src, size, shot["sec"], glide, out.with_name(f"{out.stem}_glide.mkv"))
                    try:
                        render_shot(moving, 0.0, shot["sec"], out, size, blur=bool(reel.get("blurFaces")), color=color,
                                    lut=lut_name, lut_strength=lut_strength, natural=natural)
                    finally:
                        moving.unlink(missing_ok=True)
                else:
                    render_shot(src, pick["start"], shot["sec"], out, size, pan=shot.get("pan"), speed=shot.get("speed", 1.0), blur=bool(reel.get("blurFaces")), move=move,
                                color=color, stab=trf, lut=lut_name, lut_strength=lut_strength, reverse=bool(shot.get("reverse")) and not move,
                                ramp=shot.get("ramp") if not move else None, keep_audio=not shot.get("quiet"), natural=natural)
                stamp.write_text(mark, encoding="utf-8")
            # A 360 shot already moves its own camera; Remotion's push-in would fight it. A living photo moves too.
            push = 0.0 if move or (is_photo and shot.get("glide") and not enh) else (0.09 if is_photo and not enh else 0.04)
            if not move and shot.get("push") is not None:  # a treatment's own push-in (studio.arcs: "punch")
                push = float(shot["push"])
            bucket.append({"src": f"mezz/{shelf(reel['slug'])}/{out.name}", "durationSec": shot["sec"], "push": push})
            if few and tag == "t":
                moving, own = bool(move or glide), shot.get("push")
                cams.append({"photo": is_photo and not enh, "moving": moving, "own": None if move or own is None else float(own),
                             "stir": 0.0 if moving or own is not None or (is_photo and not enh) else _stir(pick, mark, out)})
        meta.append({"i": i, "src": src, "rel": shot["src"], "sec": shot["sec"], "role": shot.get("role", ""), **pick, "color": color_meta, "stab": stab_meta,
                     "speed": float(shot.get("speed", 1.0) or 1.0), "treat": shot.get("treat")})
    if few:
        cache_path.write_text(json.dumps(cache, ensure_ascii=False, indent=1), encoding="utf-8")  # with what was measured (_stir)
        for k, push in enumerate(few_pushes(cams)):
            for bucket in (tall, wide):
                bucket[k]["push"] = push or 0.0
                if push is None:  # the looks tell a video left still from a photo by this (src/looks.tsx)
                    bucket[k]["plain"] = "photo" if cams[k]["photo"] else "video"
    drop_stale_shots(mezz, len(reel["shots"]))
    return tall, wide, meta


def _moment_fit(src: Path, prompt: str | None):
    """A video's per-second fit to the shot's picture idea from the moment index (studio.moments), None when the
    video is not indexed (best_window then reads its 16 frames itself)."""
    if not prompt:
        return None
    try:
        from studio import moments

        aid = moments.asset_id_of(str(src))
        return moments.fit_for(aid, prompt) if aid is not None else None
    except Exception:  # noqa: BLE001 - no index or no model: the window is picked as before
        return None


def _cut_end(pick: dict, reverse: bool) -> dict | None:
    """What the next cut continues from (studio.pick best_window prev): the last frame the viewer sees and its
    sideways movement; a reversed shot ends on its source's first frame, moving the other way. None for a photo."""
    if not pick.get("tail"):
        return None
    if reverse:
        return {"tail": pick.get("head"), "flowOut": -float(pick.get("flowIn") or 0.0)}
    return {"tail": pick["tail"], "flowOut": float(pick.get("flowOut") or 0.0)}


def _device(src: Path) -> str | None:
    """The catalog's device for a source (dji, phone, insta360, ...), None when it is not catalogued."""
    from studio.db import connect

    try:
        with connect() as con:
            row = con.execute("SELECT device FROM assets WHERE path = ?", (str(src),)).fetchone()
        return row["device"] if row else None
    except Exception:
        return None


def shot_looks(reel: dict, plans: list[dict]) -> list[tuple[str, Path | None, dict, dict]]:
    """Colour match and stabilisation for every shot of a reel, decided before any shot is rendered.

    Project fields:
      colorMatch  true (default) | false. On: each shot's window is measured (Lab a*/b* mean and spread, luma, from
                  3 frames), the reel's target is the median over its day, non-360 shots, and each such shot gets a
                  colorchannelmixer step before the look grade that moves its cast half way to the target (each
                  channel gain within +-8 %, luma within +-6 %). Night and 360 shots are left alone. false: the
                  filter chain is exactly the one before colour match existed.
      stabilize   "auto" (default) | "off" | "on". auto: a handheld clip whose measured shake (shot.shake_of) reaches
                  shot.SHAKE_AUTO gets two-pass vidstab; on: every eligible clip; off: none. Drone (DJI), 360,
                  photo and AI clips are never stabilised.

    Returns per shot (colour filter or "", vidstab transforms or None, manifest "color", manifest "stab")."""
    from concurrent.futures import ThreadPoolExecutor

    from studio.shot import (NIGHT_LUMA, SHAKE_AUTO, color_correction, has_vidstab, is_drone, match_target, probe_window, stab_decision,
                             stab_transforms)

    color_on = reel.get("colorMatch", True) is not False
    mode = str(reel.get("stabilize") or "auto").lower()
    mode = mode if mode in ("auto", "off", "on") else "auto"

    def window(p: dict) -> tuple[Path, float, float]:
        shot, enh = p["shot"], p["enh"]
        if enh:
            return Path(enh["file"]), float(enh.get("start", 0.0)), shot["sec"] * float(enh.get("speed", 1.0))
        if p["photo"]:
            return p["src"], 0.0, shot["sec"]
        return p["src"], float(p["pick"]["start"]), shot["sec"] * float(shot.get("speed", 1.0))

    vidstab = has_vidstab() if mode != "off" else True

    def eligible(p: dict) -> tuple[bool, str]:
        return stab_decision(mode if mode == "off" else "on", None, photo=p["photo"], is360=bool(p["pick"].get("is360")),
                             drone=is_drone(p["src"], _device(p["src"])), ai=bool(p["enh"]), vidstab=vidstab)

    gates = [eligible(p) for p in plans]
    need = [color_on or (mode == "auto" and ok) for p, (ok, _) in zip(plans, gates)]

    def probe(k: int) -> dict:
        if not need[k]:
            return {}
        src, start, length = window(plans[k])
        return probe_window(src, start, length, photo=plans[k]["photo"] and not plans[k]["enh"])

    with ThreadPoolExecutor(max_workers=4) as pool:
        probes = list(pool.map(probe, range(len(plans))))
    stats = [(pr or {}).get("color") for pr in probes]
    night = [bool(s) and s["luma"] < NIGHT_LUMA for s in stats]
    part = [color_on and bool(s) and not n and not p["pick"].get("is360") for p, s, n in zip(plans, stats, night)]
    target = match_target([s for s, ok in zip(stats, part) if ok]) if color_on else None
    out = []
    for k, p in enumerate(plans):
        pr = probes[k] or {}
        if not color_on:
            color_meta = {"on": False, "reason": "colorMatch off"}
            filt = ""
        elif not stats[k]:
            color_meta = {"on": False, "reason": "not measured" + (f": {pr['error']}" if pr.get("error") else "")}
            filt = ""
        elif p["pick"].get("is360") or night[k]:
            color_meta = {"on": False, "reason": "360" if p["pick"].get("is360") else "night", "stats": stats[k]}
            filt = ""
        else:
            corr = color_correction(stats[k], target)
            filt = corr["filter"]
            color_meta = {"on": bool(filt), "reason": "matched" if filt else "already at the target", "stats": stats[k], "target": target,
                          "gains": corr["gains"], "luma": corr["luma"], "filter": filt}
        ok, why = gates[k]
        shake = pr.get("shake")
        if ok and mode == "auto":
            ok, why = stab_decision("auto", shake)
        stab_meta = {"mode": mode, "shake": shake, "threshold": SHAKE_AUTO, "on": False, "reason": why}
        trf = None
        if ok:
            import time

            t0 = time.monotonic()
            try:
                trf = stab_transforms(*window(p))
                stab_meta.update(on=True, detectSec=round(time.monotonic() - t0, 2))
            except Exception as exc:  # stabilising never fails a render: the shot goes out as shot
                stab_meta["reason"] = f"vidstab failed, left as shot: {str(exc)[-200:]}"
        print(f"LOOK shot {k + 1}: colour {color_meta['reason']}{' ' + filt if filt else ''}; stabilise {stab_meta['on']} ({stab_meta['reason']})", flush=True)
        out.append((filt, trf, color_meta, stab_meta))
    return out


def drop_stale_shots(mezz: Path, shots: int) -> list[str]:
    """Remove numbered shot clips (NN_t.mp4 / NN_w.mp4) past the reel's last shot, left by a longer earlier cut. Other
    files in the folder (the V2 layer clips L00_t.mp4 from studio.layers, picks.json, .key stamps) are not shots and
    stay; a layer clip's name used to stop every re-render of a layered reel ("invalid literal for int(): 'L0'")."""
    gone = []
    for f in mezz.glob("*_[tw].mp4"):
        head = f.name.split("_", 1)[0]
        if head.isdigit() and int(head) >= shots:
            f.unlink()
            gone.append(f.name)
    return gone


def _bed(reel: dict, seconds: float) -> dict | None:
    bed = reel.get("bed")
    if not bed:
        return None
    src = resolve(bed["src"])
    dest = own_dir(ROOT) / "public" / "mezz" / shelf(reel["slug"]) / "bed.m4a"
    subprocess.run(
        [str(ffmpeg_bin()), "-y", "-ss", f"{bed['start']:.2f}", "-t", f"{seconds + 0.5:.2f}", *only_footage(src), "-i", str(src), "-vn",
         "-af", "afade=t=in:d=0.4,highpass=f=60,loudnorm=I=-24:TP=-3", "-ar", "48000", "-ac", "2", "-c:a", "aac", "-aac_coder", "fast", "-b:a", "160k", str(dest)],
        check=True, capture_output=True, timeout=180,
    )
    return {"src": f"mezz/{shelf(reel['slug'])}/bed.m4a", "volume": bed.get("volume", 0.5), "from": str(src)}


def x_length(text: str) -> int:
    """X's weighted length (twitter-text v3, the count X checks against 280): every URL is 23; a character in
    U+0000-U+10FF, U+2000-U+200D, U+2010-U+201F or U+2032-U+2037 is 1; anything else (Japanese, Chinese, emoji) is 2.
    BL-072: a len() check let a 200-character Japanese post through as 200 when X counts it as about 400."""
    from studio.connectors.x import URL

    rest, links = URL.subn("", text)
    return 23 * links + sum(1 if o <= 0x10FF or 0x2000 <= o <= 0x200D or 0x2010 <= o <= 0x201F or 0x2032 <= o <= 0x2037 else 2 for o in map(ord, rest))


def _fit(text: str, limit: int, measure=len) -> str:
    """Cut the first part short (never the link on the last line) until the text fits `limit` as `measure` counts it
    (len for Bluesky's characters, x_length for X)."""
    if measure(text) <= limit:
        return text
    *body, tail = text.split("\n")
    head = "\n".join(body)
    while head and measure(head.rstrip() + "…\n" + tail) > limit:
        head = head[:-1]
    if head.strip():
        return head.rstrip() + "…\n" + tail
    while tail and measure(tail) > limit:
        tail = tail[:-1]
    return tail


# Hashtags people search on YouTube for a place like the ranch (BL-057, PDCA 21 Nov, shared/ranch/copy.json): YouTube
# shows the first three above the title, so they come first; the brand tag (which nobody searches) goes last. A reel's
# own topic tags that people search come before the general ones that fill up to three.
YT_SEARCH_TAGS: tuple = tuple(_RANCH.get("ytSearchTags") or ())
YT_FILL_TAGS: tuple = tuple(_RANCH.get("ytFillTags") or ())
# One question for the comments (0 comments on all 29 Shorts by 21 Nov) and the way to the 24-hour live, which
# brought 4.9 subscribers per 1,000 views against the Shorts' 0.5.
YT_QUESTION: str = _RANCH.get("ytQuestion", "")


def yt_tags(tags: list[str], brand_tags: list[str] | tuple | None = None) -> list[str]:
    """The reel's hashtags in the order YouTube should see them: three searchable ones first (its own searchable topic
    tags, then YT_FILL_TAGS), its other tags, the brand tag(s) last (default: the ranch's, from its overlay). Nothing is
    dropped from the reel's own tags."""
    brand_set = set(RANCH_BRAND.get("tags") or () if brand_tags is None else brand_tags)
    own = [t for t in dict.fromkeys(tags or []) if t not in brand_set]
    first = [t for t in own if t in YT_SEARCH_TAGS]
    first += [t for t in YT_FILL_TAGS if t not in first and t not in own][: max(0, 3 - len(first))]
    rest = [t for t in own if t not in first]
    return first + rest + [t for t in dict.fromkeys(tags or []) if t in brand_set]


def _live_line() -> str:
    """'24時間ライブ配信中：<channel>/live' for the ranch's channel (its handle, as on the end card); '' elsewhere."""
    handle = _brand_handle() if RANCH else ""
    return f"24時間ライブ配信中：https://www.youtube.com/{handle}/live" if handle.startswith("@") else ""


# Words people type into TikTok search for the ranch (TikTok reads the caption for search); its overlay's.
SEARCH_WORDS_JA: str = _RANCH.get("searchWordsJa", "")


def _brand_handle() -> str:
    """The account handle under the name on the end card: the project's own (the ranch's from its overlay)."""
    from studio.brand import brand

    return brand()["handle"]


def file_prefix() -> str:
    """Delivered files start with whose they are: the ranch's prefix in the ranch workspace, else the project's name."""
    if RANCH and RANCH_BRAND.get("filePrefix"):
        return RANCH_BRAND["filePrefix"]
    import re
    import unicodedata

    from studio.brand import brand

    name = unicodedata.normalize("NFKD", brand()["name"]).encode("ascii", "ignore").decode().lower()
    return re.sub(r"[^a-z0-9]+", "-", name).strip("-")[:30] or "reel"


def _utm(channel: str, reel: dict) -> str:
    """A link's tags: the network (utm_source), social (utm_medium) and, since 30 Nov 2026, the reel (utm_campaign = its
    slug), so a site's analytics can count the visits each reel brings. The helper and the review server rewrite only
    utm_source=<letters and dashes> when a network borrows another's text, so the campaign stays as it is."""
    slug = re.sub(r"[^a-z0-9-]+", "-", str(reel.get("slug") or "").lower()).strip("-")
    return f"utm_source={channel}&utm_medium=social" + (f"&utm_campaign={slug}" if slug else "")


def _own_post_text(reel: dict, channel: str) -> str:
    """Post text for a project made in the studio: its own words, its link and hashtags, each network's shape.
    Nothing from the ranch (no prices, no ranch search line, no ranch link)."""
    from studio.brand import brand

    b = brand()
    post = dict(reel.get("posts") or {})
    ja = (post.get("ja") or reel.get("title_ja") or "").strip()
    en = (post.get("en") or "").strip()
    x = (post.get("x") or ja.split("\n")[0]).strip()
    link = f"{b['link']}{'&' if '?' in b['link'] else '?'}{_utm(channel, reel)}" if b["link"] else ""
    tags = reel.get("tags") or b["tags"]
    words = "\n\n".join(p for p in (ja, en) if p)

    def lines(*parts: str) -> str:
        return "\n\n".join(p for p in parts if p) + "\n"

    if channel == "xiaohongshu" and not post.get("zh"):
        return "【下書きなし】この動画の中国語の文はまだありません。ネイティブの方に書いてもらってください。\n"
    if channel in ("instagram", "facebook", "tiktok"):
        # Links in these captions do not open: the profile link or Book button carries it.
        # The name belongs there: "A warm fire is ready. #stay" on a guesthouse's Facebook said nowhere whose fire (2 Jan 2027).
        return lines(words, b["name"] if b["name"] and b["name"].lower() not in words.lower() else "", " ".join(tags[:5]))
    if channel == "threads":
        return lines(ja, en, *(["――― 最初の返信に貼るリンク / first reply ―――\n" + link] if link else []))
    if channel in ("line-voom", "line-oa", "gbp"):
        return lines(ja, link)
    if channel == "pinterest":
        return lines(f"TITLE: {reel.get('yt_title') or x}", f"DESCRIPTION:\n{words}", *([f"LINK: {link}"] if link else []))
    if channel in ("bluesky", "x"):
        if channel == "bluesky":
            return _fit("\n".join(p for p in (x, link) if p), 300) + "\n"
        return _fit("\n".join(p for p in (x, link) if p), 280, x_length) + "\n"  # X: CJK 2, a URL 23 (BL-072)
    if channel in ("youtube-shorts", "youtube"):
        return lines(f"TITLE: {reel.get('yt_title') or x}", f"DESCRIPTION:\n{ja}", link, " ".join(tags[:3]))
    if channel == "linkedin":
        return lines(post.get("linkedin") or words, link, " ".join(tags[:3]))
    return within(lines(words, link, " ".join(tags[:5])), channel)


def within(text: str, channel: str) -> str:
    """A post in the general shape, no longer than its network takes (studio.networks.text_max): the words are cut, the
    link and the hashtags at the end stay whole."""
    from studio.networks import text_max

    most = text_max(channel)
    text = text.strip()
    if not most or len(text) <= most:
        return text + "\n"
    parts = text.split("\n\n")
    tail: list[str] = []
    while len(parts) > 1 and re.match(r"https?://|#", parts[-1]):
        tail.insert(0, parts.pop())
    end = "".join("\n\n" + p for p in tail)
    if len(end) > most // 2:
        end = ""
    room = most - len(end)
    words = "\n\n".join(parts)
    return (words if len(words) <= room else words[: room - 1].rstrip() + "…") + end + "\n"


def _post_text(reel: dict, channel: str) -> str:
    if not RANCH or not _RANCH:  # the ranch's texts need its overlay's words; without them, the project's own
        return _own_post_text(reel, channel)
    text = _house_post_text(reel, channel)
    return text if post_of(reel)["price_ja"] else re.sub(r"\n{3,}", "\n\n", text)  # no gap where the prices would stand


def _house_post_text(reel: dict, channel: str) -> str:
    post = post_of(reel)
    SHORT_ = {reel["slug"]: {"x": post.get("x", post["ja"].split("\n")[0]), "zh": post.get("zh", "")}}
    link = f"{SITE}{post['path']}?{_utm(channel, reel)}"
    tags = " ".join(reel["tags"])
    if channel == "xiaohongshu" and not SHORT_[reel["slug"]]["zh"]:
        return "【下書きなし】この動画の中国語の文はまだありません。ネイティブの方に書いてもらってください。\n"
    SHORT = SHORT_  # noqa: N806  (local view of this reel's short lines)
    # Each network gets its own text (docs/research/2026-11-08-networks-variants.md §3):
    if channel == "instagram":
        return f"{post['ja']}\n\n{post['en']}\n\n{post['price_ja']}\nプロフィールのリンクから。\n\n{tags}\n"
    if channel == "tiktok":
        # A TikTok business account shows no bio link until it is registered or verified: send people to search.
        # TikTok is search-led: plain search words in the caption, 3-5 tags (shared/playbooks.json "tiktok").
        # About 150 characters, as the playbook says (idealChars): the reel's own lines, the search words, the tags.
        # No English block and no price list: 16 Nov, every TikTok post at 0 views carried ~400 characters that read
        # like an advert (JA + EN + prices). Prices stay on the site, Instagram, Facebook and Google Maps.
        return f"{post['ja']}\n{_RANCH['searchLine']}\n{SEARCH_WORDS_JA}\n\n{' '.join(reel['tags'][:5])}\n"
    if channel == "threads":
        # Threads ranks by replies: the text is the hook and ends on a question; the link goes in the first reply.
        # One topic tag per post is what Threads reads (shared/playbooks.json "threads").
        return (f"{post['ja']}\n\nこの景色のなかで、まず何をしますか？\n\n{post['en']}\n\n#キャンプ\n\n"
                f"――― 最初の返信に貼るリンク / first reply ―――\n{link}\n")
    if channel == "line-voom":
        # LINE VOOM: no other networks' IDs; the first URL in the text becomes one link card.
        return f"{post['ja']}\n\n{post['price_ja']}\n{link}\n"
    if channel == "line-oa":
        # A message to people who already follow the account: short, one link.
        return f"{post['ja']}\n\n{link}\n"
    if channel == "pinterest":
        # A Pin: a searchable title, a description, and the link the Pin opens.
        return f"TITLE: {reel['yt_title']}\n\nDESCRIPTION:\n{post['ja']}\n\n{post['en']}\n\nLINK: {link}\n"
    if channel == "bluesky":
        # Bluesky: 300 characters at most, link included, and two topic tags (shared/playbooks.json "bluesky": 0-2,
        # topic only). With none, a post reaches followers only: 17 Nov, 7 posts at 0 likes on a 2-follower account.
        topic = [t for t in reel["tags"] if t not in ("#キャンプ", f"#{_brand_handle().lstrip('@')}")][:1]
        tagline = " ".join(["#キャンプ", *topic])
        return _fit(f"{SHORT[reel['slug']]['x']}\n{link}", 300 - len(tagline) - 1) + "\n" + tagline + "\n"
    if channel == "gbp":
        # Google Business Profile post: short, the 予約 button carries the link.
        return f"{post['ja']}\n\n{post['price_ja']}\n\nボタン：予約 → {link}\n"
    if channel == "x":
        tagline = _RANCH["xTagline"]  # X counts CJK as 2 and a URL as 23 (x_length, BL-072), 280 in all
        return _fit(f"{SHORT[reel['slug']]['x']}\n{link}", 280 - x_length(tagline) - 1, x_length) + "\n" + tagline + "\n"
    if channel == "xiaohongshu":
        zh_title = SHORT[reel["slug"]]["zh"].split("\n")[0]  # rednote titles hold 20 characters
        return (
            "【下書き・投稿前にネイティブの確認が必要】リンク・QRコード・LINE/WeChat ID は入れないこと。\n"
            "画面の文字は日本語・英語のまま。\n\n"
            + (f"【タイトルが{len(zh_title)}字です。20字以内に縮めてください】\n" if len(zh_title) > 20 else "")
            + "TITLE: " + zh_title + "\n\n"
            + SHORT[reel["slug"]]["zh"] + "\n\n" + ZH_TAGS + "\n"
        )
    if channel == "facebook":
        # Meta: captions with no link and at most five hashtags do best; the Page's Book button carries the link.
        return f"{post['ja']}\n\n{post['en']}\n\n{post['price_ja']}\n{_RANCH['facebookBook']}\n\n{' '.join(reel['tags'][:5])}\n"
    if channel == "youtube-shorts":
        # YouTube shows the first three hashtags above the title; over 60 voids them all (playbook "youtube-shorts").
        # BL-057: searchable tags first and the brand tag last; a question for the comments and the way to the 24 h live.
        ordered = yt_tags(reel["tags"])
        brand_tag = (RANCH_BRAND.get("tags") or [""])[0]
        shown = [t for t in ordered[:3] if t != brand_tag] + [t for t in ordered if t == brand_tag]
        ask = "\n".join(p for p in (YT_QUESTION, _live_line()) if p)
        return (f"TITLE: {reel['yt_title']}\n\nDESCRIPTION:\n{post['ja']}\n\n{ask}\n\n{post['price_ja']}\n{link}\n\n"
                f"{' '.join(shown)}\n")
    if channel == "linkedin":
        return f"{post['linkedin']}\n\n{SITE}events?{_utm('linkedin', reel)}\n\n{_RANCH['linkedinTags']}\n"
    if channel == "kensaurus":
        return f"{post['en']}\n\n{_RANCH['kensaurusLine']}\n{SITE}?{_utm('kensaurus', reel)}\n"
    if channel == "zenn":
        return f"# {reel['title_ja']}{_RANCH['zennTitle']}\n\n" + _RANCH["zennBody"] + f"{SITE}?{_utm('zenn', reel)}\n"
    if channel == "note":
        return f"# {reel['title_ja']}\n\n下書きです。公開前に本人が確認します。\n\n{post['ja']}\n\n{post['price_ja']}\n{SITE}{post['path']}?{_utm('note', reel)}\n"
    return _own_post_text(reel, channel)  # a network with no house text of its own (Mastodon, a webhook, a plugin)


# The most of a picture's width a cover may lose. The words of a wide cut sit close to its sides.
COVER_SIDE_LOSS = 0.06


def cover_filter(src: tuple[int, int], size: tuple[int, int]) -> str:
    """How a frame becomes a cover: filled and cropped; or, when that would cut the sides of the picture (and the words
    that stand there), the whole frame over a blurred copy of itself. 15 Dec 2026: Google Maps covers (4:3 from the 16:9
    cut) lost the first or last characters of every headline set to one side."""
    (sw, sh), (w, h) = src, size
    if sw > 0 and sh > 0 and 1 - (w / h) / (sw / sh) > COVER_SIDE_LOSS:
        fill = f"scale={w}:{h}:force_original_aspect_ratio=increase,crop={w}:{h}"
        return f"split[a][b];[a]{fill},gblur=sigma={max(8, w // 40)},eq=brightness=-0.08[bg];[b]scale={w}:-2:flags=lanczos[fg];[bg][fg]overlay=(W-w)/2:(H-h)/2"
    return f"scale={w}:{h}:force_original_aspect_ratio=increase,crop={w}:{h}"


def still_at(video: Path, t: float, dest: Path, args: list[str]) -> Path:
    """One frame of a finished film as a picture. A moment after the film has ended gives its last frame: ffmpeg has no
    frame there and says it failed (1 Jan 2027: a film whose last shot was short asked for its end card 0.3 s after its
    end, and somebody's very first video stopped at the last step)."""
    dest.unlink(missing_ok=True)
    asked, why = max(0.0, t), ""
    for at in dict.fromkeys(round(x, 2) for x in (asked, *_before_end(video, asked))):
        r = subprocess.run([str(ffmpeg_bin()), "-y", "-v", "error", "-ss", f"{at:.2f}", "-i", str(video), "-frames:v", "1", *args, str(dest)],
                           capture_output=True, text=True, encoding="utf-8", errors="replace", timeout=120, stdin=subprocess.DEVNULL)
        if r.returncode == 0 and dest.exists() and dest.stat().st_size:
            return dest
        why = (r.stderr or "").strip() or why
    raise RuntimeError(f"no picture could be taken from {video.name} at {t:.2f} s: {why[-400:] or 'no frame there'}")


def _before_end(video: Path, asked: float):
    """Where to look when the asked second has no frame, read only then: just before the end, a little earlier, the start."""
    length = float(_probe(video).get("duration") or 0)
    yield from (x for x in (length - 0.15, length - 0.6, length / 2, 0.0) if 0 <= x < asked)


def _cover(video: Path, t: float, dest: Path, size: tuple[int, int] | None = None) -> Path:
    vf = []
    if size:
        info = _probe(video)
        vf = ["-vf", cover_filter((int(info.get("width") or 0), int(info.get("height") or 0)), size)]
    return still_at(video, t, dest, [*vf, "-update", "1", "-q:v", "2"])


def cover_at(reel: dict) -> float:
    """The second the cover is taken: the one chosen in the editor, else 2.4 s, and earlier when the headline is gone by
    then (25 Dec 2026: 17 reels with a headline of 1.3 to 2.3 s went out with a cover that had no words)."""
    if reel.get("coverAt") is not None:
        return float(reel["coverAt"])
    hook = next((b for b in reel.get("beats") or [] if b.get("kind") == "hook"), None)
    if not hook:
        return 2.4
    start, end = float(hook.get("startSec") or 0), float(hook.get("endSec") or 0)
    return round(min(2.4, max(start + (end - start) / 2, end - 0.6)), 2)


def set_cover(slug: str, t: float) -> dict:
    """Every network's cover from one moment of the reel, cut from that network's own master.
    The time is kept in the project, so the next render packages the same cover."""
    from studio.projects import load, save

    out = DATA / "renders" / f"story-{slug}"
    masters = {a: out / f"{slug}_{a}.mp4" for a in ("9x16", "4x5", "16x9")}
    length = float(json.loads((out / "manifest.json").read_text(encoding="utf-8")).get("durationSec", 0) or 0)
    if not 0 <= t <= max(0.0, length - 0.05):
        raise ValueError(f"cover time must be inside the reel (0 to {length:.1f} s)")
    made = []
    for channel, spec in CHANNELS.items():
        folder = DRAFTS / slug / channel
        src = masters.get(spec["files"][0]["aspect"])
        if src is None or not src.exists():  # an explainer is made tall only, and posts that file everywhere (explainer.package)
            src = masters["9x16"]
        if not folder.is_dir() or not src.exists():
            continue
        cw, ch = spec["cover"]
        for old in folder.glob("cover*.jpg"):
            old.unlink()
        _cover(src, t, folder / f"cover_{cw}x{ch}.jpg", (cw, ch))
        made.append(channel)
    _cover(masters["9x16"], t, out / "cover.jpg")
    _cover(masters["9x16"], t, out / "hook.jpg")  # the picture the studio shows of this reel
    project = load(slug)
    if project is not None:
        project["coverAt"] = round(t, 2)
        save(project)
    return {"slug": slug, "at": round(t, 2), "channels": made, "preview": str(out / "cover.jpg")}


def side_for(cx: float) -> str | None:
    """Words go where the picture is quiet: detail on the right puts the line on the left."""
    if cx > 0.56:
        return "left"
    if cx < 0.44:
        return "right"
    return None


def place_words(reel: dict) -> list[dict]:
    """Beats with a `side` for each line, measured on the graded 9:16 shot it sits on."""
    from studio.shot import measure

    mezz = own_dir(ROOT) / "public" / "mezz" / shelf(reel["slug"])
    starts, t = [], 0.0
    for s in reel["shots"]:
        starts.append(t)
        t += s["sec"]
    out = []
    for b in reel["beats"]:
        b = dict(b)
        b.pop("side", None)
        if b["kind"] == "line":
            at = b["startSec"] + 0.4
            i = max(k for k, st in enumerate(starts) if st <= at)
            clip = mezz / f"{i:02d}_t.mp4"
            if clip.exists():
                try:
                    side = side_for(measure(clip, min(at - starts[i], reel["shots"][i]["sec"] - 0.1)).cx)
                except RuntimeError:
                    side = None
                if side:
                    b["side"] = side
        out.append(b)
    return out


def stage(n: int, label: str) -> None:
    """Progress line the editor's dashboard reads: STAGE n/STAGES label."""
    print(f"STAGE {n}/{STAGES} {label}", flush=True)


STAGES = 7



def behind_layer(reel: dict, look: str | None) -> str | None:
    """The opening shot's cut-out (shots[0].ai_behind), copied into public/mezz for the render, when it still belongs to
    that shot (same source and length) and the look moves the shot the plain way. Otherwise None: no stale cut-out."""
    shots = reel.get("shots") or []
    b = (shots[0].get("ai_behind") if shots else None) or {}
    if not b.get("file") or look not in (None, "ember") or b.get("src") != shots[0].get("src") or float(b.get("sec", 0)) != float(shots[0]["sec"]):
        return None
    src = Path(b["file"])
    if not src.exists():
        return None
    shot = own_dir(ROOT) / "public" / "mezz" / shelf(reel["slug"]) / "00_t.mp4"
    if b.get("stamp"):
        try:
            now = f"{shot.stat().st_size}-{int(shot.stat().st_mtime)}"
        except OSError:
            now = "none"
        if now != b["stamp"]:
            return None  # the opening shot was rendered again differently: the cut-out would sit off the subject
    dest = own_dir(ROOT) / "public" / "mezz" / shelf(reel["slug"]) / "00_fg.webm"
    dest.parent.mkdir(parents=True, exist_ok=True)
    if not dest.exists() or dest.stat().st_size != src.stat().st_size:
        shutil.copyfile(src, dest)
    return f"mezz/{shelf(reel['slug'])}/00_fg.webm"


def foley_track(reel: dict, gain: float = 0.8) -> list[dict]:
    """The natural sound made for silent shots (shots[i].ai_foley), placed where each shot starts on the timeline."""
    out, at = [], 0.0
    for s in reel.get("shots", []):
        f = s.get("ai_foley")
        if f and f.get("file"):
            out.append({"file": f["file"], "at": round(at, 3), "seconds": float(min(float(f.get("seconds") or s["sec"]), float(s["sec"]))), "gain": gain})
        at += float(s["sec"])
    return out


def spoken_spans(beats: list[dict], voice: dict | None, on: bool = True) -> list[dict]:
    """Word-by-word captions: each hook or line the voice reads gets `spoken` {from, to} in seconds, the span its
    clip plays (src/Story.tsx lights the words up across it, shared/spoken.mjs). The voice reads the line as shown,
    so it is matched by its words; a line the voice does not read, or `on` False (the reel's "spokenWords"), has none."""
    lines = [v for v in ((voice or {}).get("lines") or []) if v.get("text")]
    if not on or not lines:
        return beats
    said = {str(v["text"]): v for v in lines}
    out = []
    for b in beats:
        v = said.get(str(b.get("ja", "")).replace("\n", "")) if b.get("kind") in ("hook", "line") else None
        if v:
            tempo = float(v.get("tempo") or 1.0) or 1.0
            start = float(v.get("at", b.get("startSec", 0.0)))
            b = {**b, "spoken": {"from": round(start, 3), "to": round(start + float(v.get("seconds") or 0.0) / tempo, 3)}}
        out.append(b)
    return out


def story_props(reel: dict, tall: list[dict], wide: list[dict], ltall: list[dict], lwide: list[dict], bed: dict | None) -> dict:
    """What src/Story.tsx draws of a reel whose shots are cut and graded (tall and wide get their marks here)."""
    from studio.asking import on_screen

    beats = open_on_words(spoken_spans(place_words(reel), reel.get("voice"), reel.get("spokenWords", True)))
    stage_ = staging(reel)  # look, recipe, kicker, loop (src/looks.tsx); the theme's when the project has none
    if stage_["recipe"] == "countdown" and not any(b.get("n") for b in beats):
        beats = number_lines(beats)
    beats, series = on_screen(reel, beats)
    for k, label in enumerate(shot_marks(reel, mark_kind(stage_))):
        if label:
            for bucket in (tall, wide):
                bucket[k]["label"], bucket[k]["labelEn"] = label
    if stage_["look"] == "split":
        for k, upright in enumerate(portrait_shots(reel)):
            if upright:
                tall[k]["portrait"] = wide[k]["portrait"] = True
    fg = behind_layer(reel, stage_.get("look"))
    if fg and tall:
        tall[0]["fg"] = fg  # the headline goes behind the opening shot's subject (src/Story.tsx Behind; tall sizes only)
    return {"shots9x16": tall, "shots16x9": wide, "layers9x16": ltall, "layers16x9": lwide, "beats": beats, "handle": _brand_handle(), "bed": bed, "style": reel.get("style", "column"), **stage_,
            **{k: reel[k] for k in ("typeKit", "palette", "motion", "ending") if reel.get(k)}, **({"natural": True} if grade_natural(reel.get("grade")) else {}),
            **({"textMode": reel["textMode"]} if reel.get("textMode") in ("single", "stack", "topline") else {}),  # studio.premise
            **({"series": series} if series else {})}


def build(slug: str, reel: dict | None = None, out: Path | None = None, candidate: bool = False) -> dict:
    """Render a reel. candidate (studio.versions): `reel` is a new cut of it, rendered into `out`, at 9:16 only (the size
    that is compared and reviewed; the others are made when a person chooses it); the live reel, its approval and its
    files for each network are not touched."""
    sizes = ("9x16",) if candidate else ("9x16", "4x5", "16x9")
    reel = reel or get_reel(slug)
    if reel.get("kind") == "explainer":  # a video type of its own (studio.explainer): its own composition, same outputs
        from studio.explainer import build as build_explainer

        return build_explainer(slug)
    from studio.engines import render_story
    from studio.plancheck import gate

    gate(reel)  # what makes a plan hard to watch, in the log; a project set to "refuse" stops a plan with a fix here
    from studio.asking import on_screen

    on_screen(reel, reel["beats"])  # its question and answer (studio.asking): an answer with no shot under it stops here, before the long work
    plan_json()
    stage(1, "grading the best moment of each clip")
    tall, wide, meta = _shots(reel)
    from studio.layers import render as render_layers

    # The second picture track (V2): cutaways and insets over the running shots (studio.layers).
    ltall, lwide, lmeta = render_layers(reel, own_dir(ROOT) / "public" / "mezz" / shelf(reel["slug"]), bool(reel.get("blurFaces")))
    total = sum(s["sec"] for s in reel["shots"])
    bed = _bed(reel, total)
    props = story_props(reel, tall, wide, ltall, lwide, bed)
    beats = props["beats"]
    out = out or DATA / "renders" / f"story-{slug}"
    out.mkdir(parents=True, exist_ok=True)
    props_path = out / "props.json"
    props_path.write_text(json.dumps(props, ensure_ascii=False, indent=2), encoding="utf-8")
    for k, aspect in enumerate(sizes):
        stage(2 + k, f"rendering words and picture at {aspect.replace('x', ':')}")
        raw = out / f"raw_{aspect}.mp4"
        if not render_story(aspect, props_path, raw):  # Remotion, HyperFrames or both (Settings › General › Render engine)
            raise RuntimeError(f"rendering failed for {slug} {aspect}; see {raw.with_suffix('.log')}")
        _loud(raw, out / f"{slug}_{aspect}_clean.mp4", None)
    stage(5, "mixing music and sound effects")
    masters, audio = _score(reel, out, total, sizes)
    report = verify_master(masters["9x16"])
    gate = _qa(masters, audio, [{"src": m["src"], "start": m["start"], "sec": m["sec"]} for m in meta], look=props.get("look"))
    if not candidate:
        stage(6, "cutting a copy for every network")
        package(slug)
    stage(7, "writing the review sheet")
    end_t = next(b for b in reel["beats"] if b["kind"] == "end")["startSec"] + 1.2
    _cover(masters["9x16"], end_t, out / "end.jpg")
    _cover(masters["9x16"], cover_at(reel), out / "hook.jpg")
    manifest = write_manifest({**reel, "beats": beats}, meta, masters, bed, report, audio, lmeta, qa=gate, out=out)
    if not candidate:
        _register(reel, masters, out, manifest)
    return {"slug": slug, **report, "faces": manifest["stats"]["faces"], "lufs": manifest["stats"]["lufs"], "drafts": str(DRAFTS / slug),
            "qa": {k: v["ok"] for k, v in gate.items()}}


def dark_by_nature(gate: dict, shots: list[dict], light=None) -> dict:
    """A black run that lies wholly inside shots whose source is that dark too (a star sky, a field at night) is the
    picture, not a fault: it becomes a warning that says so. shots: [{"src", "start", "sec"}] in timeline order.
    light(shot) -> the source's mean brightness 0..1 at the shot (studio.shot.measure), None when it cannot be read;
    a shot that cannot be read keeps the failure. The final check alone cannot tell a night sky from a lost picture
    (lookup-1113, Nov 2026: a star photo, 0.03 bright, failed the reel)."""
    import re

    from studio.formats import LIT

    if light is None:
        from studio.shot import measure

        def light(m):
            try:
                return measure(Path(m["src"]), float(m.get("start") or 0) + float(m["sec"]) / 2).mean
            except Exception:
                return None
    EDGE = 0.25
    starts, t = [], 0.0
    for m in shots:
        starts.append(t)
        t += float(m["sec"])
    seen: dict[int, float | None] = {}

    def lit_of(k):
        if k not in seen:
            seen[k] = light(shots[k])
        return seen[k]

    def natural(a, b):
        # a shot counts when it overlaps the run by more than EDGE: transitions move a cut a few frames off the plan
        # (nightfire-1113: the star photo was on screen from 1.35 s, its planned start 1.5 s, the run 1.4-2.0 s)
        over = [k for k, t0 in enumerate(starts) if min(b, t0 + float(shots[k]["sec"])) - max(a, t0) > EDGE]
        return bool(over) and all((v := lit_of(k)) is not None and v < LIT for k in over)

    for res in gate.values():
        for c in res.get("checks", []):
            if c.get("id") != "black" or c.get("level") != "bad":
                continue
            spans = [(float(a), float(b)) for a, b in re.findall(r"at ([\d.]+)-([\d.]+) s", c.get("found", ""))]
            if spans and all(natural(a, b) for a, b in spans):
                c["level"] = "warn"
                c["found"] += " (its source is that dark too: a night picture, not a fault)"
                c["fix"] = "Nothing to fix, unless you want a brighter shot there."
        res["ok"] = not any(c.get("level") == "bad" for c in res.get("checks", []))
    return gate


# s: src/looks.tsx LettersOpen, the headline in white over black (frames 0-62 at 30 fps) before the picture shows
LETTERS_OPEN = 62 / 30


def opens_on_letters(gate: dict) -> dict:
    """The Letters look opens on its headline in white over black (src/looks.tsx LettersOpen): a black run inside those
    first seconds is that opening, not a lost picture, and becomes a warning that says so. A run that reaches past the
    opening stays a failure (fire-1209-2, 9 Dec 2026: "black 1.2 s at 0.0-1.2 s" failed two of its three sizes)."""
    import re

    for res in gate.values():
        for c in res.get("checks", []):
            if c.get("id") != "black" or c.get("level") != "bad":
                continue
            spans = [(float(a), float(b)) for a, b in re.findall(r"at ([\d.]+)-([\d.]+) s", c.get("found", ""))]
            if spans and all(b <= LETTERS_OPEN + 0.05 for _, b in spans):
                c["level"] = "warn"
                c["found"] += " (the Letters look opens on its headline over black: by design)"
                c["fix"] = "Nothing to fix, unless you want the reel to open on a picture: pick another look."
        res["ok"] = not any(c.get("level") == "bad" for c in res.get("checks", []))
    return gate


def _qa(masters: dict[str, Path], audio: dict | None, shots: list[dict] | None = None, look: str | None = None) -> dict:
    """The quality gate (studio.verify.qa) on every aspect's master. It only flags: a "bad" check never stops or
    removes a render, and a failure of the gate itself is recorded, not raised."""
    from studio.verify import qa_all

    gate = qa_all(masters, music=bool((audio or {}).get("music")))
    if shots:
        gate = dark_by_nature(gate, shots)
    if look == "letters":
        gate = opens_on_letters(gate)
    for aspect, res in gate.items():
        flagged = [f"{c['id']} {c['level']}: {c['found']}" for c in res["checks"] if c["level"] != "ok"]
        print(f"QA {aspect} {'ok' if res['ok'] else 'BAD'}" + (" | " + " | ".join(flagged) if flagged else ""), flush=True)
    return gate


def _even_sound(reel: dict, clean: Path) -> list[dict]:
    """The clips' own sounds brought nearer to each other (studio.sound.even_levels), in a reel that asks for the place's
    sound."""
    if reel.get("ambience") is not True or staging(reel).get("look") == "split":  # split: two clips sound at once
        return []
    from studio.sound import even_levels
    from studio.staging import overlap_sec

    return even_levels(clean, [float(s["sec"]) for s in reel["shots"]], overlap_sec(staging(reel).get("look")))


def _place_sound(reel: dict, out: Path, total: float, clean: Path, music: bool, even: list[dict] | None = None) -> dict | None:
    """The quiet bed of the footage's own sound under a reel that asks for one ("ambience": true; studio.sound.ambience).
    Only clips that play as filmed are listened to, never one whose sound is left out because somebody talks in it.
    None when the reel has one picture only, or nothing worth hearing."""
    if reel.get("ambience") is not True or len(reel["shots"]) < 2:
        return None
    from studio.sound import ambience

    clips = []
    for s in reel["shots"]:
        if s.get("quiet") or s.get("reverse") or s.get("ramp") or s.get("ai_clip") or float(s.get("speed") or 1) != 1 or Path(str(s["src"])).suffix.lower() in PHOTO_EXT:
            continue
        at = s["start"] if s.get("start") is not None else picked(reel["slug"], s)
        if at is not None:
            clips.append({"src": resolve(s["src"]), "start": at, "sec": s["sec"]})
    try:
        return ambience(clips, total, clean, out, music, **({"even": even} if even else {}))
    except Exception as err:  # noqa: BLE001 - a reel without the bed is the reel as it always was
        print(f"NOTE the place's own sound was left out: {str(err)[-200:]}", flush=True)
        return None


def _score(reel: dict, out: Path, total: float, sizes: tuple = ("9x16", "4x5", "16x9")) -> tuple[dict[str, Path], dict]:
    """Scored masters (clip sound + music + effects) from the clean ones; records what was used."""
    from studio.sound import choose_music, made_music, mix, sfx_plan

    music = choose_music(reel, total) or made_music(reel, total, out)
    sfx = sfx_plan(reel)
    first = out / f"{reel['slug']}_{sizes[0]}_clean.mp4"
    even = _even_sound(reel, first)
    place = _place_sound(reel, out, total, first, bool(music), even)
    masters, audio = {}, {}
    for aspect in sizes:
        clean = out / f"{reel['slug']}_{aspect}_clean.mp4"
        final = out / f"{reel['slug']}_{aspect}.mp4"
        audio = mix(clean, final, total, music, sfx, voice=reel.get("voice"), foley=foley_track(reel), ambience=place, even=even)
        masters[aspect] = final
    audio["clean"] = {a: str(out / f"{reel['slug']}_{a}_clean.mp4") for a in sizes}
    (out / "audio.json").write_text(json.dumps(audio, ensure_ascii=False, indent=2), encoding="utf-8")
    return masters, audio


def remix(slug: str) -> dict:
    """New music or effects only: re-mix the rendered picture, re-package, refresh the manifest.
    Seconds, not minutes. A changed reel goes back to 'rendered' for a fresh approval."""
    reel = get_reel(slug)
    if reel.get("kind") == "explainer":  # its music is drawn into the picture: a new mix is a new render
        from studio.explainer import build as build_explainer

        return build_explainer(slug)
    out = DATA / "renders" / f"story-{slug}"
    total = sum(s["sec"] for s in reel["shots"])
    stage(5, "mixing music and sound effects")
    for aspect in ("9x16", "4x5", "16x9"):
        clean = out / f"{slug}_{aspect}_clean.mp4"
        if not clean.exists():
            raw = out / f"raw_{aspect}.mp4"
            if not raw.exists():
                raise FileNotFoundError(f"render {slug} first")
            _loud(raw, clean, None)
    masters, audio = _score(reel, out, total)
    stage(6, "cutting a copy for every network")
    package(slug)
    stage(7, "writing the review sheet")
    manifest_path = out / "manifest.json"
    manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
    manifest["audio"] = {"bed": manifest.get("audio", {}).get("bed"), "wave": str(_wave(masters["9x16"], out)), **audio}
    manifest["stats"]["lufs"] = _lufs(masters["9x16"])
    manifest["qa"] = _qa(masters, audio, [{"src": x["path"], "start": x.get("in") or 0, "sec": x["sec"]} for x in manifest.get("shots", []) if x.get("path")],
                         look=manifest.get("look"))
    manifest["channels"] = _channel_info(slug)
    manifest["outputs"] = {k: str(v) for k, v in masters.items()}
    manifest_path.write_text(json.dumps(manifest, ensure_ascii=False, indent=2), encoding="utf-8")
    _register(reel, masters, out, manifest)
    return {"slug": slug, "music": (audio.get("music") or {}).get("title"), "sfx": len(audio.get("sfx", [])), "lufs": manifest["stats"]["lufs"]}


def _register(reel: dict, masters: dict[str, Path], out: Path, manifest: dict) -> None:
    """A fresh render goes back to 'rendered': a person approves it again."""
    from datetime import datetime

    from studio.db import connect

    with connect() as con:
        con.execute(
            """INSERT INTO drafts (slug, recipe, edl_json, status, notes, cost, faces, consent, render_natural, render_scored, cover, caption_txt, created_at)
               VALUES (?, 'story', '{}', 'rendered', '', 0, ?, 0, ?, ?, ?, ?, ?)
               ON CONFLICT(slug) DO UPDATE SET status='rendered', faces=excluded.faces, consent=0,
                 render_natural=excluded.render_natural, render_scored=excluded.render_scored,
                 cover=excluded.cover, caption_txt=excluded.caption_txt""",
            (
                f"story-{reel['slug']}",
                int(manifest["stats"]["faces"] > 0 and not reel.get("blurFaces")),
                str(masters["9x16"]),
                str(masters["16x9"]),
                str(out / "hook.jpg"),
                str(DRAFTS / reel["slug"] / "instagram" / "post.txt"),
                datetime.now().isoformat(timespec="seconds"),
            ),
        )


def _probe(src: Path) -> dict:
    from studio.config import ffprobe_bin

    raw = subprocess.run(
        [str(ffprobe_bin()), "-v", "error", "-select_streams", "v:0", "-show_entries",
         "stream=codec_name,width,height,avg_frame_rate,color_transfer,pix_fmt:format=duration,size:format_tags=creation_time",
         "-of", "json", str(src)],
        capture_output=True, text=True, encoding="utf-8", errors="replace", timeout=60,
    ).stdout
    data = json.loads(raw or "{}")
    s = (data.get("streams") or [{}])[0]
    f = data.get("format") or {}
    num, _, den = (s.get("avg_frame_rate") or "0/1").partition("/")
    return {
        "codec": s.get("codec_name"),
        "width": s.get("width"),
        "height": s.get("height"),
        "fps": round(float(num) / float(den), 2) if den and float(den) else None,
        "hdr": s.get("color_transfer") in ("arib-std-b67", "smpte2084"),
        "bitDepth": 10 if "10" in (s.get("pix_fmt") or "") else 8,
        "duration": round(float(f.get("duration") or 0), 2),
        "mb": round(int(f.get("size") or 0) / 1_000_000, 1),
        "created": (f.get("tags") or {}).get("creation_time"),
    }


def _lufs(video: Path) -> float | None:
    proc = subprocess.run([str(ffmpeg_bin()), "-i", str(video), "-af", "ebur128", "-f", "null", "-"], capture_output=True, text=True, encoding="utf-8", errors="replace", timeout=300)
    for line in reversed((proc.stderr or "").splitlines()):
        line = line.strip()
        if line.startswith("I:") and "LUFS" in line:
            return float(line.split()[1])
    return None


def _wave(master: Path, out: Path) -> Path:
    wave = out / "wave.png"
    subprocess.run(
        [str(ffmpeg_bin()), "-y", "-i", str(master), "-filter_complex", "aformat=channel_layouts=mono,showwavespic=s=1600x90:colors=#9cb89f",
         "-frames:v", "1", "-update", "1", str(wave)],
        capture_output=True, timeout=120,
    )
    return wave


def _in_step(out: Path, slug: str) -> None:
    """The studio shows files and post text from the manifest: it is kept in step with what was just packaged."""
    manifest_path = out / "manifest.json"
    if manifest_path.exists():
        manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
        manifest["channels"] = _channel_info(slug)
        manifest_path.write_text(json.dumps(manifest, ensure_ascii=False, indent=2), encoding="utf-8")


def _channel_info(slug: str) -> list[dict]:
    channels = []
    for cid, spec in CHANNELS.items():
        ch = DRAFTS / slug / cid
        if not ch.is_dir():
            continue
        files = [p.name for p in sorted(ch.iterdir()) if p.name != "desktop.ini"]
        videos = []
        for p in sorted(ch.glob("*.mp4")):
            info = _probe(p)
            videos.append({"file": p.name, "w": info["width"], "h": info["height"], "fps": info["fps"], "sec": info["duration"], "mb": info["mb"]})
        post = next((p for p in ch.iterdir() if p.name in ("post.txt", "post.md")), None)
        channels.append({
            "name": cid, "label": spec["name"], "who": channel_who(spec), "note": spec["note"], "maxSec": spec["maxSec"],
            "dir": str(ch), "files": files, "videos": videos,
            "post": post.read_text(encoding="utf-8") if post else "",
        })
    return channels


def write_manifest(reel: dict, meta: list[dict], masters: dict[str, Path], bed: dict | None, report: dict, audio: dict | None = None,
                   layers_meta: list[dict] | None = None, qa: dict | None = None, out: Path | None = None) -> dict:
    """Everything the editor page shows: sources, windows, grade proof, words, audio, outputs.

    Quality fields:
      qa                {aspect: {"ok": bool, "checks": [{"id", "level": "ok"|"warn"|"bad", "found", "fix"}], "measured": {...}}}
                        from studio.verify.qa, one entry per aspect ("9x16", "4x5", "16x9"). "bad" only flags the render.
      colorMatch        {"on": bool, "target": {L, a, b, aStd, bStd, luma} | None}
      stabilize         "auto" | "off" | "on" (the project's setting)
      shots[].color     {"on", "reason", "stats", "target", "gains": [r, g, b], "luma", "filter"} (shot_looks)
      shots[].stab      {"mode", "shake", "threshold", "on", "reason", "detectSec"?}"""
    import statistics

    from studio.db import connect
    from studio.media import haversine_km
    from studio.asking import mark
    from studio.shot import before_after

    out = out or DATA / "renders" / f"story-{reel['slug']}"
    frames = out / "frames"
    frames.mkdir(parents=True, exist_ok=True)
    shots = []
    t = 0.0
    for m in meta:
        src: Path = m["src"]
        with connect() as con:
            row = con.execute("SELECT kind, device, captured_at, lat, lon, near_ranch FROM assets WHERE path = ?", (str(src),)).fetchone()
            folder = con.execute(
                "SELECT SUM(near_ranch = 1) AS near, SUM(near_ranch = 0) AS far, COUNT(*) AS n FROM assets WHERE path LIKE ?",
                (str(src.parent) + "%",),
            ).fetchone()
        info = _probe(src)
        mid = m["start"] + m["sec"] / 2
        thumb = frames / f"{m['i']:02d}_thumb.jpg"
        _cover(own_dir(ROOT) / "public" / "mezz" / shelf(reel["slug"]) / f"{m['i']:02d}_t.mp4", m["sec"] / 2, thumb, (180, 320))
        proof = frames / f"{m['i']:02d}_grade.jpg"
        try:
            before_after(src, mid, proof, (540, 960))
        except RuntimeError:
            proof = None
        lat = row["lat"] if row else None
        lon = row["lon"] if row else None
        shots.append({
            "i": m["i"],
            "file": src.name,
            "folder": str(src.parent.relative_to(SOURCE)) if src.is_relative_to(SOURCE) else str(src.parent),
            "path": str(src),
            "role": m["role"],
            "device": (row["device"] if row else None) or "unknown",
            "captured": (taken(row["captured_at"], row["kind"]) if row else None) or info["created"],
            "gps": {
                "lat": lat, "lon": lon,
                "km": round(haversine_km(lat, lon), 2) if lat is not None and lon is not None and abs(lat) > 0.01 else None,
                "file": {1: "at the ranch", 0: "away"}.get(row["near_ranch"] if row else None, "no GPS in file"),
                "folder": f"{folder['near'] or 0} at the ranch / {folder['far'] or 0} away / {folder['n']} files",
            },
            "source": info,
            "in": round(m["start"], 2),
            "out": round(m["start"] + m["sec"] * float(m.get("speed") or 1.0), 2),  # source seconds (sec x speed)
            "sec": m["sec"],
            "speed": float(m.get("speed") or 1.0),
            "treat": m.get("treat"),
            "timelineStart": round(t, 2),
            # 7 Dec 2026: and what chose the window: the moment it was kept in, its role, and the cut terms that won
            "pick": {"method": m.get("method"), "score": m.get("score"),
                     **{k: m[k] for k in ("within", "fitBy", "cut") if m.get(k)}},
            "faces": m.get("faces"),
            "thumb": str(thumb),
            "grade": str(proof) if proof else None,
            "color": m.get("color"),
            "stab": m.get("stab"),
        })
        t += m["sec"]
    lengths = [s["sec"] for s in shots]
    wave = _wave(masters["9x16"], out)
    channels = _channel_info(reel["slug"])
    manifest = {
        "slug": reel["slug"],
        "title": reel["title_ja"],
        "style": reel.get("style", "column"),
        **{k: v for k, v in staging(reel).items() if k in ("look", "recipe")},
        "season": reel.get("season"),
        "durationSec": round(t, 2),
        "outputs": {k: str(v) for k, v in masters.items()},
        "verify": report,
        "qa": qa,
        "colorMatch": {"on": reel.get("colorMatch", True) is not False,
                       "target": next((m["color"].get("target") for m in meta if (m.get("color") or {}).get("target")), None)},
        "stabilize": str(reel.get("stabilize") or "auto").lower(),
        "stats": {
            "shots": len(shots),
            "videoOnly": True,
            "uniqueSources": len({s["file"] for s in shots}) == len(shots),
            "avgShot": round(statistics.mean(lengths), 2),
            "shortest": min(lengths),
            "longest": max(lengths),
            "rhythmCv": round(statistics.pstdev(lengths) / statistics.mean(lengths), 2),
            "grid": f"{GRID}s (120 BPM)",
            "faces": max([(s["faces"] or 0) for s in shots] + [(x.get("faces") or 0) for x in layers_meta or []]),
            "layers": len(layers_meta or []),
            "blurFaces": bool(reel.get("blurFaces")),
            "lufs": _lufs(masters["9x16"]),
        },
        "beats": reel["beats"],
        "series": mark(reel),  # the question and answer this video holds (studio.asking)
        "audio": {"bed": bed, "wave": str(wave), **(audio or {})},
        "shots": shots,
        "layers": [{"file": x["src"].name, "path": str(x["src"]), "kind": (reel.get("layers") or [])[k]["kind"], "at": (reel.get("layers") or [])[k]["at"],
                    "sec": x["sec"], "in": round(x["start"], 2), "faces": x.get("faces"), "role": x.get("role")} for k, x in enumerate(layers_meta or [])],
        "channels": channels,
        "rules": check_reel(reel),
    }
    (out / "manifest.json").write_text(json.dumps(manifest, ensure_ascii=False, indent=2), encoding="utf-8")
    return manifest


def wants(reel: dict, spec: dict) -> bool:
    """Does this channel get files from this reel? Not when the owner switched it off, not for a channel
    that is filled by hand (stills, the long-form tour), and a long explainer only goes to the channels
    whose family is the explainer (LinkedIn, Facebook)."""
    if spec.get("off") or spec.get("manual") or spec.get("stillsOnly"):
        return False
    if reel.get("variant") == "b-explainer":
        return spec.get("variant") == "b-explainer"
    if spec.get("maxSec") and sum(s.get("sec", 0) for s in reel.get("shots", [])) > spec["maxSec"]:
        return False
    return True


def _held(fn, *args, tries: int = 6):
    """Drive for desktop (or a player showing the file) can hold a draft file for a few seconds while it syncs or reads
    it, and Windows then refuses to remove or replace it: try again, about 30 s in all (studio.held)."""
    from studio.held import held

    return held(fn, *args, tries=tries)


def _place(src: Path, dest: Path) -> None:
    """The same file for several networks: a hard link (no extra disk), a copy where links are not possible."""
    def put():
        try:
            os.link(src, dest)
        except PermissionError:
            raise
        except OSError:
            shutil.copy2(src, dest)

    _held(put)


def package(slug: str, only: list[str] | None = None) -> list[str]:
    """Copy the rendered masters into one Drive draft folder per channel, with cover and post."""
    reel = get_reel(slug)
    if reel.get("kind") == "explainer":  # 9:16 only, its own post texts (studio.explainer.package)
        from studio.explainer import package as package_explainer

        return package_explainer(slug, only)
    out = DATA / "renders" / f"story-{slug}"
    masters = {a: out / f"{slug}_{a}.mp4" for a in ("9x16", "4x5", "16x9")}
    missing = [str(p) for p in masters.values() if not p.exists()]
    if missing:
        raise FileNotFoundError(f"render first: {missing}")
    post = post_of(reel)
    for key in ("ja", "en", "x", "zh"):
        if post.get(key):
            assert_copy(post[key])
    audio_path = out / "audio.json"
    audio = json.loads(audio_path.read_text(encoding="utf-8")) if audio_path.exists() else {}
    hook_t = cover_at(reel)
    made = []
    master_size = {"9x16": (1080, 1920), "4x5": (1080, 1350), "16x9": (1920, 1080)}
    for channel, spec in CHANNELS.items():
        if only and channel not in only:
            continue
        if not wants(reel, spec):
            continue
        folder = DRAFTS / slug / channel
        folder.mkdir(parents=True, exist_ok=True)
        from studio.held import remove

        try:
            for old in [*folder.glob("*.mp4"), *folder.glob("cover*.jpg")]:
                remove(old)  # a copy a page plays or Drive syncs is moved aside, never fails the build
        except PermissionError as err:
            # Drive for desktop can lock one file for good (12 Nov: not even readable). That network keeps its earlier
            # copy and the others are made; its post then shows in Needs a look if it cannot read the file.
            print(f"NOTE {channel}: the earlier copy could not be replaced ({err.strerror or err}); the other networks were made", flush=True)
            continue
        for f in spec["files"]:
            src = masters[f["aspect"]]
            dest = folder / f"{file_prefix()}_{slug}_{f['w']}x{f['h']}.mp4"
            if (f["w"], f["h"]) == master_size[f["aspect"]]:
                _place(src, dest)
            else:
                subprocess.run(
                    [str(ffmpeg_bin()), "-y", "-i", str(src), "-vf", f"scale={f['w']}:{f['h']}:flags=lanczos,setsar=1",
                     "-c:v", "libx264", "-preset", "medium", "-crf", "17", "-r", str(CHANNEL_SPEC["fps"]), "-c:a", "copy", "-map_metadata", "-1", str(dest)],
                    check=True, capture_output=True, timeout=600,
                )
        clean = out / f"{slug}_9x16_clean.mp4"
        if channel in NO_MUSIC_COPY and clean.exists() and audio.get("music"):
            _place(clean, folder / f"{file_prefix()}_{slug}_1080x1920_no-music.mp4")
        cw, ch = spec["cover"]
        first = masters[spec["files"][0]["aspect"]]
        _cover(first, hook_t, folder / f"cover_{cw}x{ch}.jpg", (cw, ch))
        name = "post.md" if channel in ("zenn", "note") else "post.txt"
        from studio.shortlinks import shorten_text  # the project's own Shlink, when set up and on (BL-249)

        from studio.asking import with_question  # the question the reel ends on, where people can answer it
        from studio.credit import with_credit  # "Made with Lazycow", when the project turned it on

        words = with_question(shorten_text(_post_text(reel, channel), channel, slug), channel, reel)
        (folder / name).write_text(with_credit(words, channel), encoding="utf-8")
        if audio:
            from studio.sound import credits

            (folder / "credits.txt").write_text(credits(audio), encoding="utf-8")
        made.append(channel)
    if made:
        _in_step(out, slug)
    return made
