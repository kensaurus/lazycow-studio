"""
FILE: py/studio/__main__.py
PURPOSE: Command line for the studio.
OVERVIEW: ingest, shots, tag, luts, reels (build / package / remix), explainer (check / add / build / sheet / list),
          product (build: a product video, studio.product), vlog, review, extras, verify,
          youtube (connect / upload / schedule / list), posts (posting log and reminders),
          gphotos (pick and import footage from Google Photos), media backfill-gps (positions from video tags,
          drone logs and time), places (offline place names: status / download),
          backup (now / status / settings / restore: studio.backup),
          replay (after a change to the words-and-picture rule: studio.replay).
DEPENDENCIES: the studio package
USAGE: python -m studio <command>
NOTES: Paid calls stay inside the daily budget. Gap-fill stays dry without --confirm.
"""
from __future__ import annotations

import argparse
import contextlib
import json
import sys
from pathlib import Path

from studio.config import ROOT, SOURCE, TAKEOUT_DRIVE, ensure_dirs
from studio.extras import beat_track, gap_fill, import_takeout, parallax, ridge_mask, upscale
from studio.ingest import ingest
from studio.looks import write_luts
from studio.review_actions import REASONS as REJECT_REASONS, approve, consent, list_drafts, set_note
from studio.shots import log_matching
from studio.tag import tag_shots
from studio.verify import verify_master


def main() -> None:
    # Results carry text like "▶ Next: Part 2" and Japanese: in a Windows terminal (cp1252/cp932) printing them crashed
    # the command after its work was done (13 Nov, `vlog build`). The studio's server already asks for UTF-8.
    for stream in (sys.stdout, sys.stderr):
        try:
            stream.reconfigure(encoding="utf-8", errors="replace")
        except (AttributeError, ValueError):
            pass
    if sys.argv[1:2] == ["explainer"]:  # explainers have their own commands (studio.explainer main: check, add, build, sheet, list)
        from studio.explainer import main as explainer_main

        if sys.argv[2:3] in (["build"], ["add"]) and "--queue" not in sys.argv:
            from studio.priority import background_priority

            background_priority()  # a render: below the studio's own pages, as reels --build
        raise SystemExit(explainer_main(sys.argv[2:]))
    parser = argparse.ArgumentParser(prog="studio")
    sub = parser.add_subparsers(dest="cmd", required=True)
    sub.add_parser("explainer", help="explainers: check, add PATH [--render | --queue URL], build SLUG, sheet FILE|SLUG, list")

    ing = sub.add_parser("ingest")
    ing.add_argument("--proxy", action="store_true")
    ing.add_argument("--no-hash", action="store_true")
    ing.add_argument("--only", default=None)
    ing.add_argument("--limit", type=int, default=None)

    shots = sub.add_parser("shots")
    shots.add_argument("--like", required=True)
    shots.add_argument("--embed", action="store_true")
    shots.add_argument("--limit", type=int, default=None)

    tag = sub.add_parser("tag")
    tag.add_argument("--limit", type=int, default=12)
    tag.add_argument("--like", default=None)

    sub.add_parser("luts")
    lut = sub.add_parser("lut", help="colour presets (3D LUTs made here): list, or preview a picture through every one")
    lut.add_argument("action", choices=["list", "preview"])
    lut.add_argument("src", nargs="?", help="preview: a photo or video")
    lut.add_argument("--out", help="preview: the contact sheet (default: <src name>-luts.jpg in data/luts)")
    lut.add_argument("--strength", type=float, default=1.0, help="preview: 0..1")

    sub.add_parser("review-list")
    ok = sub.add_parser("approve")
    ok.add_argument("slug")
    ok.add_argument("--copy-later", action="store_true", help="approve now; `ready <slug>` copies the files")
    rdy = sub.add_parser("ready", help="copy an approved reel's files to the ready folder")
    rdy.add_argument("slug")
    no = sub.add_parser("reject")
    no.add_argument("slug")
    no.add_argument("note")
    no.add_argument("--reason", choices=list(REJECT_REASONS), help="one-tap reason (review queue)")
    no.add_argument("--look", help="the reel's look, kept with the reason for learning")
    rp = sub.add_parser("replay", help="after a change to the words-and-picture rule: which judged lines does it answer differently now (studio.replay)")
    rp.add_argument("action", nargs="?", default="run", choices=["run", "accept", "judge"])
    rp.add_argument("case", nargs="?", default=None, help="judge: the reel and its line, such as fire-1107:2 (0 is the headline)")
    rp.add_argument("verdict", nargs="?", default=None, choices=["good", "bad", "skip"], help="judge: good, bad, or skip (nobody can say)")
    rp.add_argument("--why", default="", help="judge: the reason, kept with the case")
    rp.add_argument("--by", default="person", help="judge: who said so")
    rp.add_argument("--all", action="store_true", help="also list the lines the rule and the verdict never agreed on")
    rp.add_argument("--json", action="store_true")
    yes = sub.add_parser("consent")
    yes.add_argument("slug")
    again = sub.add_parser("reroll")
    again.add_argument("slug")
    again.add_argument("note")


    sub.add_parser("service")
    vs = sub.add_parser("versions", help="versions of a reel: recut (a better cut beside the live one), list, use, discard, todo")
    vs.add_argument("action", choices=["recut", "list", "use", "discard", "todo"])
    vs.add_argument("--slug", help="comma-separated reels (use and discard: one)")
    vs.add_argument("--booked", action="store_true", help="recut: every approved reel with a booking still ahead whose review found problems")
    vs.add_argument("--n", type=int, help="use / discard: the version number")
    op = sub.add_parser("openings", help="three openings of one reel that differ only in the first shot or the headline (studio.openings)")
    op.add_argument("action", choices=["make", "list", "zip"])
    op.add_argument("--slug", required=True)
    lv = sub.add_parser("levels", help="sound level of finished reels: check, or fix in place by gain alone")
    lv.add_argument("action", choices=["check", "fix"])
    lv.add_argument("--slug", help="comma-separated reels")
    lv.add_argument("--booked", action="store_true", help="every approved reel with a booking still ahead")
    tlp = sub.add_parser("timeline", help="Google Maps Timeline: import an export, show it, name places, forget it")
    tlp.add_argument("action", choices=["import", "show", "choose", "forget"])
    tlp.add_argument("--file", help="import: the export (Timeline.json, location-history.json, a Takeout month file or a GPX)")
    tlp.add_argument("--from", dest="date_from", help="import: first day to keep (default: the footage's first day - 1)")
    tlp.add_argument("--to", dest="date_to", help="import: last day to keep (default: the footage's last day + 1)")
    tlp.add_argument("--json", help='choose: [{"day": "2025-04-03", "id": "v3", "name": "River Camp", "show": true}]')
    pv = sub.add_parser("product", help="product videos from an app's release kit (studio.product, docs/product-kit.md)")
    pv.add_argument("action", choices=["build"])
    pv.add_argument("id", help="the video id, pv-<kit name>--<preset>")
    vl = sub.add_parser("vlog", help="long YouTube vlogs from a trip: plan, build <n>, all")
    vl.add_argument("action", choices=["plan", "build", "all", "suggest", "places", "extend", "clocks"])
    vl.add_argument("n", nargs="?", type=int)
    vl.add_argument("--parts", type=int, default=4)
    vl.add_argument("--minutes", type=float, default=8.0)
    vl.add_argument("--name")
    vl.add_argument("--no-music", action="store_true")
    vl.add_argument("--style", choices=["calm", "lively", "photos", "documentary", "cinematic", "energetic", "journal", "retro", "fieldguide", "monochrome", "slow", "roadmovie"])
    vl.add_argument("--fresh", action="store_true", help="extend: videos from footage no video shows yet (as many as it holds) instead of new looks")
    vl.add_argument("--count", type=int, help="extend --fresh: how many videos (default: what the footage holds)")
    vl.add_argument("--more", action="store_true", help="plan: also add one film per extra look (extend) before naming")
    vl.add_argument("--looks", help='JSON: a look per part, e.g. ["energetic", "cinematic"]')
    vl.add_argument("--groups", help='JSON: [["2025-04-03", "2025-04-04"], ["2025-04-05"]] (a suggested plan\'s days)')
    vl.add_argument("--lengths", help="JSON: minutes per part, e.g. [12, 9.5]")
    vl.add_argument("--series", action="store_true", help="plan: a series of even episodes in story order, each day once, one look")
    vl.add_argument("--target", type=float, help="plan --series / suggest: minutes per episode, 5 to 15 (default: the trip notes' length, else 10)")
    vl.add_argument("--titles", help='plan --series: JSON, your own episode titles in order, e.g. ["A Leopard in a Tree", ...]')
    eng = sub.add_parser("engine", help="the render engine for reels (Settings › General › Render engine): status, install HyperFrames")
    eng.add_argument("action", choices=["status", "install"])
    nv = sub.add_parser("voice", help="the natural read-aloud voice (App videos, Voice): status, install, remove")
    nv.add_argument("action", choices=["status", "install", "remove"])
    nv.add_argument("--engine", default="", help="aivis or irodori (Japanese) or phonon (English); left out: the voice in 31 languages")
    sp = sub.add_parser("speech", help="what people say in the footage (local, free): scan")
    sp.add_argument("action", choices=["scan"])
    qu = sub.add_parser("quality", help="blurry pictures, shaky clips and wind, measured once per file: scan")
    qu.add_argument("action", choices=["scan"])
    bk = sub.add_parser("backup", help="the catalog, reel plans, words and settings in one zip: now, status, restore FILE (stop the studio first)")
    bk.add_argument("action", choices=["now", "status", "settings", "restore"])
    bk.add_argument("file", nargs="?", default=None)
    bk.add_argument("--project", default=None, help="restore into this project (its id) instead of the one the backup names")
    bk.add_argument("--inside", default=None, help=argparse.SUPPRESS)  # this process already has that project's folders
    bk.add_argument("--at-start", action="store_true", help=argparse.SUPPRESS)  # the studio is starting and waits for this
    lv = sub.add_parser("live", help="did booked posts go out: check, catch-up, tidy, health, settings, waiting")
    lv.add_argument("action", choices=["check", "catch-up", "tidy", "health", "settings", "waiting"])
    asm = sub.add_parser("assemble")
    asm.add_argument("theme")
    asm.add_argument("--slug", required=True)
    asm.add_argument("--faces", action="store_true")
    asm.add_argument("--since", default=None)

    lib = sub.add_parser("library")
    lib.add_argument("--scan", action="store_true")
    lib.add_argument("--reembed", action="store_true", help="recompute CLIP embeddings and tags from saved keyframes")
    lib.add_argument("--retag", action="store_true", help="tag again from saved embeddings with this project's word list")
    lib.add_argument("--force", action="store_true")
    lib.add_argument("--limit", type=int, default=None)
    lib.add_argument("--ingest", action="store_true", help="look for new files on Drive first")
    lib.add_argument("--search", default=None)
    lib.add_argument("--look", action="store_true", help="after tagging: a closer look on your own vision model, when on (studio.eyes)")
    lib.add_argument("--redo-360", action="store_true", help="re-tag 360 files from a level front view (then --scan)")

    story = sub.add_parser("reels")
    story.add_argument("--plan", action="store_true")
    story.add_argument("--build", default=None)
    story.add_argument("--unless-approved", action="store_true", help="with --build: leave a reel that was approved, booked or posted since it was asked for")
    story.add_argument("--package", default=None, help="slug or all; re-copies masters into Drive drafts")
    story.add_argument("--channels", default=None, help="comma list, e.g. x,tiktok,threads,xiaohongshu")
    story.add_argument("--remix", default=None, help="slug: re-mix music and effects only (no re-render)")

    snd = sub.add_parser("audio", help="free music and sound effects")
    snd.add_argument("--synth", action="store_true", help="make the house whoosh / riser / hit")
    snd.add_argument("--fetch", nargs=2, metavar=("KIND", "QUERY"), help="music|sfx and search words (CC0 / public domain)")
    snd.add_argument("--seed", action="store_true", help="fetch music for every theme mood")
    snd.add_argument("--list", action="store_true")

    check = sub.add_parser("verify")
    check.add_argument("path")

    yt = sub.add_parser("youtube", help="connect the channel, upload or schedule a Short, list the channel")
    yt.add_argument("action", choices=["status", "auth-url", "exchange", "upload", "list", "meta", "playlists", "sort",
                                       "app", "set-app", "forget-app", "disconnect", "accounts", "upload-vlog", "share-app", "unshare-app",
                                       "link-series", "series-comments", "move", "retitle"])
    yt.add_argument("--id", type=int, default=None, help="move: the posting-log row of the scheduled Short")
    yt.add_argument("--video", default=None, help="retitle: the YouTube video id")
    yt.add_argument("--extra", default="", help="auth-url: also ask for search (Search Console) and/or gbp (Business Profile), comma-separated")
    yt.add_argument("--title", default=None, help="retitle: the new title (checked against the copy rules)")
    yt.add_argument("--account", default=None, help="which of the project's YouTube accounts: main, a2, ...; auth-url also takes new")
    yt.add_argument("--part", type=int, default=None, help="upload-vlog: the long video's part number")
    yt.add_argument("--playlist-title", default=None, help="link-series: the series playlist's name (default: <trip> · the series)")
    yt.add_argument("--port", default=None, help="auth-url: the studio's port (Google returns there)")
    yt.add_argument("--hint", default=None, help="auth-url: the Google account (email) to preselect")
    yt.add_argument("--dry-run", action="store_true", help="sort, link-series, series-comments: show what would be done, change nothing")
    yt.add_argument("slug", nargs="?", default=None)
    yt.add_argument("--code", default=None)
    yt.add_argument("--state", default=None)
    yt.add_argument("--at", default=None, help="local time to go public, e.g. 2026-11-08T19:00")
    yt.add_argument("--privacy", default="private", choices=["private", "unlisted", "public"])
    yt.add_argument("--force", action="store_true", help="upload even if this reel is already on YouTube")

    src = sub.add_parser("sources", help="footage folders: browse, discover, add, watch for new files")
    src.add_argument("action", choices=["roots", "ls", "discover", "add", "remove", "list", "diff", "watch"])
    src.add_argument("path", nargs="?", default=None)
    src.add_argument("--mode", default="gps", choices=["gps", "trusted"])
    src.add_argument("--label", default=None)
    src.add_argument("--hidden", action="store_true", help="ls: list hidden folders too (dot folders, AppData...)")

    kp = sub.add_parser("keep", help="cameras that delete their films: folders the new ones are copied from (studio.keep)")
    kp.add_argument("action", choices=["list", "add", "remove", "run"])
    kp.add_argument("source", nargs="?", default="", help="add: a folder, or user@computer:folder; remove: the place's id")
    kp.add_argument("--label", default="")
    kp.add_argument("--match", default="", help="only these file names, such as *-vertical.mp4")
    kp.add_argument("--skip-start", default="0", help="seconds left out at the start of each video")
    kp.add_argument("--skip-end", default="0", help="seconds left out at the end")
    kp.add_argument("--local", action="store_true", help="add: refuse a folder on another computer")

    dy = sub.add_parser("daily", help="a camera's day as one upright time-lapse, waiting in Review (studio.daily)")
    dy.add_argument("action", choices=["list", "save", "remove", "make", "there", "days"])
    dy.add_argument("camera", nargs="?", default="", help="make, remove, there, days: the camera's id; save: its settings as JSON")
    dy.add_argument("--day", default=None, help="make: YYYY-MM-DD (left out: the last whole day)")
    dy.add_argument("--with", dest="what", default="{}", help='days: JSON {"from", "to", "seconds", "line", "dates", "open"} (studio.manydays)')
    dy.add_argument("--again", action="store_true", help="make: also when that day has a reel, or had nothing to show")

    fo = sub.add_parser("footage", help="footage left, cameras, reuse and what to film next")
    fo.add_argument("action", choices=["health", "cameras", "moments"])
    fo.add_argument("--force", action="store_true", help="moments: read every video again")
    fo.add_argument("--limit", type=int, default=5000)
    md = sub.add_parser("media", help="positions: backfill-gps fills empty ones from video tags and drone logs, then estimates the rest by time")
    md.add_argument("action", choices=["backfill-gps", "gps-report"])
    md.add_argument("--limit", type=int, default=None)
    pl = sub.add_parser("places", help="place names (GeoNames, offline): status, or download world | a country code such as JP")
    pl.add_argument("action", choices=["status", "download"])
    pl.add_argument("which", nargs="?", default="world")
    gp = sub.add_parser("gphotos", help="bring footage in from Google Photos (Picker API)")
    gp.add_argument("action", choices=["status", "auth-url", "exchange", "session", "poll", "import", "place"])
    gp.add_argument("--id", default=None)
    gp.add_argument("--folder", default="", help="place: the import (its folder name)")
    gp.add_argument("--answer", default="", choices=["", "here", "away", "ask"], help="place: were these taken at the home place?")
    gp.add_argument("--code", default=None)
    gp.add_argument("--state", default=None)
    gp.add_argument("--port", default=None, help="auth-url: the studio's port (the sign-in comes back to it)")

    pst = sub.add_parser("posts", help="the posting log: plans, reminders, what went out")
    pst.add_argument("action", choices=["list", "plan", "done", "drop", "ics", "skip", "unskip", "stop"])
    pst.add_argument("target", nargs="?", default=None, help="slug for plan, post id for done / drop / ics")
    pst.add_argument("network", nargs="?", default=None)
    pst.add_argument("--at", default=None)
    pst.add_argument("--url", default="")
    pst.add_argument("--from", dest="since", default=None, help="stop: every booking from this day on (YYYY-MM-DD)")
    pst.add_argument("--networks", default="", help="stop: only these networks, comma-separated")
    pst.add_argument("--slugs", default="", help="stop: only these reels' bookings, comma-separated")
    pst.add_argument("--dry-run", action="store_true", help="stop: only say what would happen")
    pst.add_argument("--over-cap", type=int, default=0, help="stop: only the bookings past this many a week on their network")

    pub = sub.add_parser("publish", help="post a reel to a connected network (Accounts page), or send queued posts that are due")
    pub.add_argument("slug", nargs="?", default=None)
    pub.add_argument("network", nargs="?", default=None)
    pub.add_argument("--at", default=None)
    pub.add_argument("--id", type=int, default=None)
    pub.add_argument("--three", choices=["on", "off"], default=None, help="an Instagram Story in three parts: the cover, the reel, its last picture")
    pub.add_argument("--due", action="store_true")
    pub.add_argument("--stories", action="store_true", help="queue an Instagram Story beside every booked YouTube reel")
    pub.add_argument("--replace", type=int, default=None, help="swap this booking for the reel's current render")
    pub.add_argument("--unbook", type=int, default=None, help="take this Facebook booking back, nothing in its place (row kept as dropped)")

    stl = sub.add_parser("stills", help="photo posts: carousels and a Story from the footage's photos, in the looks of shared/post-templates.json")
    stl.add_argument("action", choices=["make", "list", "delete", "approve", "story", "post", "schedule", "unschedule", "export"])
    stl.add_argument("id", nargs="?", default=None, help="delete: the set's id")
    stl.add_argument("--size", default="xiaohongshu", help="export: xiaohongshu (the slides at 3:4) or nap-camp (the set's plain photos at 3:2)")
    stl.add_argument("--n", type=int, default=10)
    stl.add_argument("--style", default=None)
    stl.add_argument("--theme", default=None)
    stl.add_argument("--seed", type=int, default=None)
    stl.add_argument("--format", default=None, help="make: a Story format of shared/story-formats.json (poll, quiz, sequence, ...) instead of a carousel")
    stl.add_argument("--at", default=None, help="schedule: when (ISO with offset); default the next free lunchtime")
    stl.add_argument("--to", default=None, choices=["facebook", "bluesky"], help="post, schedule, unschedule: one post with every slide there (without it, schedule books an Instagram Story)")
    stl.add_argument("--force", action="store_true", help="post, schedule: do it although a slide shows a face")

    extra = sub.add_parser("extras")
    extra.add_argument("name", choices=["mask", "parallax", "takeout", "upscale", "beats", "gap"])
    extra.add_argument("--src", default=None)
    extra.add_argument("--dest", default=None)
    extra.add_argument("--prompt", default="")
    extra.add_argument("--confirm", action="store_true")

    args = parser.parse_args()
    ensure_dirs()
    if args.cmd == "ingest":
        print(json.dumps(ingest(SOURCE, do_hash=not args.no_hash, do_proxy=args.proxy, only=args.only, limit=args.limit)))
    elif args.cmd == "shots":
        print(json.dumps({"shots": log_matching(args.like, embed=args.embed, limit=args.limit)}))
    elif args.cmd == "stills":
        from studio import stills

        if args.action == "make":
            stills.make(args.n, style=args.style, theme=args.theme, seed=args.seed, format_id=args.format)  # prints STAGE/PROGRESS and RESULT itself
        elif args.action == "list":
            sets = stills.list_sets()
            print("RESULT " + json.dumps({"sets": sets, "looks": stills.look_results(sets), "templates": {
                "styles": [[s["id"], s["en"], s["ja"]] for s in stills.styles()],
                "themes": [[t["id"], t["title"], t["titleJa"]] for t in stills.themes()],
                "formats": [[f["id"], f["en"], f["ja"], (f.get("sticker") or {}).get("kind")] for f in stills.story_formats()]}}, ensure_ascii=False))
        elif args.action == "approve":
            print("RESULT " + json.dumps(stills.approve(args.id or ""), ensure_ascii=False))
        elif args.action == "export":  # the same pictures in another size, to download
            try:
                out = stills.export(args.id or "", args.size)
            except (ValueError, FileNotFoundError) as err:
                out = {"error": str(err), "code": "refused"}
            print("RESULT " + json.dumps(out, ensure_ascii=False))
        elif args.action == "story":  # send the set to Instagram as a Story now (a short video of its slides)
            print("RESULT " + json.dumps(stills.post_story(args.id or ""), ensure_ascii=False))
        elif args.action in ("post", "schedule", "unschedule"):  # one post now; or book it (the studio sends it then), or take it back
            try:
                if args.action == "post":
                    out = stills.post_photos(args.id or "", args.to, force=args.force)
                elif args.to:
                    out = stills.schedule_post(args.id or "", args.to, args.at, args.force) if args.action == "schedule" else stills.unschedule_post(args.id or "", args.to)
                else:
                    out = stills.schedule_story(args.id or "", args.at, args.force) if args.action == "schedule" else stills.unschedule_story(args.id or "")
            except stills.FacesFound as err:
                out = {"error": str(err), "code": "faces"}
            except (ValueError, FileNotFoundError, RuntimeError) as err:
                out = {"error": str(err), "code": "refused"}
            print("RESULT " + json.dumps(out, ensure_ascii=False))
        else:
            print("RESULT " + json.dumps({"deleted": stills.delete(args.id or "")}))
    elif args.cmd == "tag":
        print(json.dumps(tag_shots(limit=args.limit, like=args.like)))
    elif args.cmd == "luts":
        print(json.dumps([str(p) for p in write_luts(ROOT / "shared" / "luts")]))
    elif args.cmd == "lut":
        from studio import lut as luts

        if args.action == "list":
            print(json.dumps(luts.presets(), ensure_ascii=False, indent=1))
        else:
            if not args.src:
                parser.error("lut preview needs a photo or video")
            src = Path(args.src)
            out = Path(args.out) if args.out else luts.CACHE / f"{src.stem}-luts.jpg"
            print(json.dumps({"sheet": str(luts.preview(src, out, strength=args.strength))}))
    elif args.cmd == "review-list":
        print(json.dumps(list_drafts(), ensure_ascii=False))
    elif args.cmd == "approve":
        print(approve(args.slug, copy=not args.copy_later))
    elif args.cmd == "ready":
        from studio.review_actions import copy_ready

        print(copy_ready(args.slug))
    elif args.cmd == "reject":
        from studio.review_actions import reject

        reject(args.slug, args.note, args.reason, args.look)
        print("rejected")
    elif args.cmd == "replay":
        from studio.replay import command

        raise SystemExit(command(args))
    elif args.cmd == "consent":
        consent(args.slug)
        print("consent")
    elif args.cmd == "reroll":
        set_note(args.slug, "reroll", args.note)
        print(f"noted for {args.slug}; change the reel in the editor (or its project file) and build it again")
    elif args.cmd == "reels":
        from studio import reels as story_reels

        if args.build or args.remix:  # a render: below the studio's own pages (studio.priority)
            from studio.priority import background_priority

            background_priority()

        if args.package:
            only = args.channels.split(",") if args.channels else None
            slugs = [r["slug"] for r in story_reels.REELS] if args.package == "all" else [args.package]
            for slug in slugs:
                print(slug, story_reels.package(slug, only))
        elif args.remix:
            print(json.dumps(story_reels.remix(args.remix), ensure_ascii=False))
        elif args.plan or not args.build:
            print(story_reels.plan_json())
        if args.build:
            slugs = [r["slug"] for r in story_reels.REELS] if args.build == "all" else [args.build]
            for slug in slugs:
                if args.unless_approved:
                    from studio.ai import locked

                    if locked(slug):
                        print("SKIPPED approved while this waited its turn: left as it is")
                        continue
                print(json.dumps(story_reels.build(slug), ensure_ascii=False))
    elif args.cmd == "audio":
        from studio import sound

        if args.synth:
            print(json.dumps(sound.synth()))
        if args.fetch:
            print(json.dumps(sound.fetch(args.fetch[0], args.fetch[1]), ensure_ascii=False))
        if args.seed:
            sound.seed_music(say=lambda line: print(line, flush=True))
        if args.list or not (args.synth or args.fetch or args.seed):
            for t in sound.library():
                print(f"{t['kind']:5} {t.get('license', ''):5} {t.get('duration', 0):6.1f}s {t.get('title', '')[:40]:40} {t.get('creator', '')}")
    elif args.cmd == "openings":
        from studio import openings

        print("RESULT " + json.dumps(openings.make(args.slug) if args.action == "make" else openings.handle({"slug": args.slug, "action": args.action}), ensure_ascii=False), flush=True)
    elif args.cmd == "versions":
        from studio import versions

        if args.action == "todo":
            print("RESULT " + json.dumps(versions.todo(), ensure_ascii=False), flush=True)
        elif args.action == "list":
            print("RESULT " + json.dumps({"versions": versions.listing(args.slug or "")}, ensure_ascii=False), flush=True)
        elif args.action in ("use", "discard"):
            fn = versions.use if args.action == "use" else versions.discard
            print("RESULT " + json.dumps(fn(args.slug or "", int(args.n or 0)), ensure_ascii=False, default=str), flush=True)
        else:
            slugs = [x["slug"] for x in versions.todo()["open"]] if args.booked else [s for s in (args.slug or "").split(",") if s]
            made, skipped, failed = [], [], []
            note = None
            for k, slug in enumerate(slugs, 1):
                print(f"PROGRESS {k}/{len(slugs)} {slug}", flush=True)
                note = versions.queue_note(slugs[k - 1:])
                try:
                    m = versions.make(slug)
                    (made if m else skipped).append({"slug": slug, **({"n": m["n"], "changes": len(m["changes"])} if m else {})})
                except Exception as err:  # one reel's failure never stops the others
                    failed.append({"slug": slug, "error": str(err)[:300]})
            if note:
                note.unlink(missing_ok=True)
            print("RESULT " + json.dumps({"made": made, "skipped": skipped, "failed": failed}, ensure_ascii=False), flush=True)
    elif args.cmd == "levels":
        from studio import levels

        slugs = levels.booked() if args.booked else [s for s in (args.slug or "").split(",") if s]
        if args.action == "check":
            print("RESULT " + json.dumps({"reels": levels.check(slugs)}, ensure_ascii=False), flush=True)
        else:
            todo = [r["slug"] for r in levels.check(slugs) if r["off"]]
            done = []
            for k, slug in enumerate(todo, 1):
                print(f"PROGRESS {k}/{len(todo)} {slug}", flush=True)
                done.append(levels.fix(slug))
            print("RESULT " + json.dumps({"checked": len(slugs), "fixed": done}, ensure_ascii=False), flush=True)
    elif args.cmd == "timeline":
        from studio import timeline

        if args.action == "import":
            window = (args.date_from, args.date_to) if args.date_from and args.date_to else timeline.footage_window()
            print("RESULT " + json.dumps(timeline.import_file(Path(args.file), window), ensure_ascii=False), flush=True)
        elif args.action == "show":
            print("RESULT " + json.dumps(timeline.summary(timeline.load()), ensure_ascii=False), flush=True)
        elif args.action == "choose":
            print("RESULT " + json.dumps(timeline.choose(json.loads(args.json or "[]")), ensure_ascii=False), flush=True)
        else:
            print("RESULT " + json.dumps({"forgot": timeline.forget()}), flush=True)
    elif args.cmd == "product":
        from studio import product

        try:
            res = product.build(args.id)
        except product.KitError as err:
            print(f"error: {err}", file=sys.stderr, flush=True)
            print(str(err), flush=True)  # the last line the render queue shows
            sys.exit(1)
        print("RESULT " + json.dumps(res, ensure_ascii=False), flush=True)
    elif args.cmd == "vlog":
        from studio import vlog

        if args.action == "places":
            print("RESULT " + json.dumps(vlog.place_hints(), ensure_ascii=False), flush=True)
        if args.action == "extend":  # more videos (one per extra look) on the plan there is; the built ones stay
            p = vlog.fresh(count=args.count) if args.fresh else vlog.extend(looks=json.loads(args.looks) if args.looks else None)
            if p["added"]:
                p = vlog.name_with_eyes(p, only=p["added"])
            print("RESULT " + json.dumps({"parts": p["parts"], "added": p.get("added", []), "videos": [{"n": v["n"], "title": v["title"], "look": v.get("look")} for v in p["videos"]]}, ensure_ascii=False), flush=True)
        if args.action == "suggest":
            print("RESULT " + json.dumps(vlog.suggest(args.style or "calm", name=args.name, target=args.target), ensure_ascii=False), flush=True)
        if args.action == "clocks":  # what each camera's clock was set to, measured from photos that match a video moment
            from studio.library import _base_items

            print("RESULT " + json.dumps({"clocks": vlog.clock_offsets(list(_base_items())), "set": vlog.trip()["clocks"]}), flush=True)
        if args.action in ("plan", "all"):
            if args.series:
                p = vlog.series(target=args.target, name=args.name, titles=json.loads(args.titles) if args.titles else None)
            else:
                p = vlog.plan(parts=args.parts, minutes=args.minutes, name=args.name, style=args.style,
                              groups=json.loads(args.groups) if args.groups else None, lengths=json.loads(args.lengths) if args.lengths else None,
                              looks=json.loads(args.looks) if args.looks else None)
            if args.more and not args.series:  # a series is one look: the extra looks stay separate films
                p = vlog.extend()
            p = vlog.name_with_eyes(p)
            print("RESULT " + json.dumps({"parts": p["parts"], "items": p["items"], "days": p["days"], "videos": [{"n": v["n"], "title": v["title"], "days": v["days"], "chapters": [[c["day"], c["title"], len(c["shots"])] for c in v["chapters"]]} for v in p["videos"]]}, ensure_ascii=False), flush=True)
        if args.action == "build":
            print("RESULT " + json.dumps(vlog.build(args.n, music=not args.no_music), ensure_ascii=False, default=str), flush=True)
        if args.action == "all":
            for v in json.loads(vlog.PLAN_FILE.read_text(encoding="utf-8"))["videos"]:
                print("RESULT " + json.dumps(vlog.build(v["n"], music=not args.no_music), ensure_ascii=False, default=str), flush=True)
    elif args.cmd == "quality":
        from studio import quality

        print(json.dumps(quality.scan(), indent=1))
    elif args.cmd == "engine":
        from studio import engines

        if args.action == "install":
            print("STAGE 1/1 installing HyperFrames and its browser (about 420 MB)", flush=True)
            out = engines.install(lambda line: print(f"PROGRESS 0/1 {line[:120]}", flush=True) if line.strip() else None)
        else:
            out = engines.status()
        print("RESULT " + json.dumps(out, ensure_ascii=False), flush=True)
    elif args.cmd == "voice":
        from studio import natural_voice as nat

        if args.engine:
            from studio import voice_models as vm

            one = next((s for s in vm.status() if s["id"] == args.engine), None)
            if args.action == "install":
                print(f"STAGE 1/1 downloading {one['name'] if one else 'the voice'} (about {one['megabytes'] if one else 0} MB)", flush=True)
                out = vm.install(args.engine, lambda done, of: print(f"PROGRESS {done}/{of} MB downloaded", flush=True))
            else:
                if args.action == "remove":
                    vm.remove(args.engine)
                out = next((s for s in vm.status() if s["id"] == args.engine), {"error": f"{args.engine} does not run on this computer"})
        elif args.action == "install":
            print(f"STAGE 1/1 downloading the voice (about {round(nat.BYTES / 1e6)} MB)", flush=True)
            out = nat.install(lambda done, of: print(f"PROGRESS {done}/{of} MB downloaded", flush=True))
        else:
            out = nat.remove() if args.action == "remove" else nat.status()
        print("RESULT " + json.dumps(out, ensure_ascii=False), flush=True)
    elif args.cmd == "speech":
        from studio import speech
        from studio.library import _base_items

        vids = [(Path(i["path"]), i.get("duration")) for i, _ in _base_items() if i.get("kind") == "video"]
        from studio.vlog import speech_hint

        print("RESULT " + json.dumps(speech.scan(vids, speech_hint())), flush=True)
    elif args.cmd == "backup":
        from studio import backup

        try:
            out = backup.command(args.action, args.file, args.project, args.inside, args.at_start)
        except backup.BackupError as err:
            out = {"error": str(err), "code": "backup_failed"}
        print("RESULT " + json.dumps(out, ensure_ascii=False))
    elif args.cmd == "live":
        from studio import live

        # RESULT line: the server reads it like a render's (server/review.mjs startTask).
        print("RESULT " + json.dumps(live.run(args.action), ensure_ascii=False, default=str))
    elif args.cmd == "service":
        from studio.service import main as service_main

        service_main()
    elif args.cmd == "assemble":
        from studio.assemble import THEMES, assemble
        from studio.genres import words_for

        project = assemble(THEMES[args.theme], args.slug, allow_faces=args.faces, since=args.since, words=words_for(args.theme))
        print(json.dumps([(s["src"], s["sec"]) for s in project["shots"]], ensure_ascii=False, indent=1))
    elif args.cmd == "library":
        from studio import eyes, library as lib_mod

        # The job's stages: finding and tagging (--ingest), then the closer look when it is on (BL-246).
        look_on = bool(args.look) and eyes.settings()["on"]
        n = (2 if args.ingest else 0) + (1 if look_on else 0)
        if args.ingest:
            from studio.config import extra_sources

            print(f"STAGE 1/{n} looking for new footage on Drive", flush=True)
            print(json.dumps(ingest(SOURCE, do_hash=False, do_proxy=False)), flush=True)
            for extra in extra_sources():
                if extra.exists():
                    print(json.dumps({"extra": str(extra), **ingest(extra, do_hash=False, do_proxy=False)}), flush=True)
            print(f"STAGE 2/{n} looking at the new videos and photos", flush=True)
        if args.redo_360:
            print(json.dumps({"redo360": lib_mod.redo_360()}), flush=True)
        if args.reembed:
            print(json.dumps(lib_mod.reembed()))
        if args.retag:
            print(json.dumps(lib_mod.retag(force=True)))
        if args.scan:
            print(json.dumps(lib_mod.scan(force=args.force, limit=args.limit)))
        if args.look:  # BL-246: opt-in, own model only; off is a no-op
            if look_on:
                print(f"STAGE {n}/{n} a closer look on your own vision model", flush=True)
            print(json.dumps({"look": eyes.run(limit=args.limit)}), flush=True)
        if args.search is not None:
            for item in lib_mod.items(args.search, limit=12):
                print(item.get("match"), item["kind"], item["file"], item["top"], item["place"], item["usedIn"])
    elif args.cmd == "verify":
        print(json.dumps(verify_master(Path(args.path))))
    elif args.cmd == "youtube":
        from studio import youtube

        if args.account and args.action != "auth-url":
            youtube.use(args.account)
        if args.action == "accounts":
            out = {"accounts": youtube.accounts()}
        elif args.action == "upload-vlog":
            out = youtube.upload_vlog(int(args.part or 0), privacy=args.privacy, at=args.at, force=args.force)
        elif args.action == "link-series":  # after every part is up: the series playlist, then each description's links
            out = youtube.link_series(title=args.playlist_title, dry_run=args.dry_run)
        elif args.action == "series-comments":  # "Part n of N. Next: ..." on each part, for the person to pin in Studio
            out = youtube.series_comments(dry_run=args.dry_run)
        elif args.action == "status":
            out = youtube.status()
        elif args.action == "auth-url":
            extra = tuple(e for e in (args.extra or "").split(",") if e in youtube.EXTRA_SCOPES)
            out = {"url": youtube.auth_url(args.port, args.hint, args.account or "main", extra)}
        elif args.action == "exchange":
            out = youtube.exchange(args.code or "", args.state or "")
        elif args.action == "app":
            out = youtube.app_info()
        elif args.action == "set-app":
            out = youtube.set_app(sys.stdin.read())  # the app file comes on stdin, never on the command line
        elif args.action in ("share-app", "unshare-app"):
            out = youtube.share_app(args.action == "share-app")
        elif args.action == "forget-app":
            out = youtube.forget_app()
        elif args.action == "disconnect":
            youtube.disconnect()
            out = youtube.status()
        elif args.action == "upload":
            out = youtube.upload(args.slug, at=args.at, privacy=args.privacy, force=args.force)
        elif args.action == "meta":
            meta = youtube.metadata(args.slug)
            out = {**meta, "video": str(meta["video"]) if meta["video"] else None}
        elif args.action == "playlists":
            out = youtube.playlists()
        elif args.action == "sort":
            out = youtube.sort_into_playlists(dry_run=args.dry_run)
        elif args.action == "move":  # a scheduled Short to another time: YouTube first, then its posting-log row
            out = youtube.move(int(args.id or 0), args.at or "")
        elif args.action == "retitle":
            out = youtube.retitle(args.video or "", args.title or "")
        else:
            out = youtube.list_videos()
        print("RESULT " + json.dumps(out, ensure_ascii=False))
    elif args.cmd == "sources":
        from studio import sources

        if args.action in ("ls", "discover", "add", "remove") and not args.path:
            raise SystemExit(f"sources {args.action} needs a folder")
        if args.action == "watch":
            # Diff every source; when something is new, catalog and tag just those sources.
            from studio import eyes

            n = 4 if eyes.settings()["on"] else 3  # the closer look, when on, follows the tagging (BL-246)
            print(f"STAGE 1/{n} checking every footage folder for new files", flush=True)
            from studio import keep

            kept = keep.run(lambda line: print(line, flush=True))  # films a camera will delete come here first
            state = sources.diff()
            if state["new"]:
                print(f"STAGE 2/{n} adding {state['new']} new files", flush=True)
                for s in state["sources"]:
                    if s["new"] and s["exists"]:
                        ingest(Path(s["path"]), do_hash=False, do_proxy=False)
                print(f"STAGE 3/{n} looking at the new videos and photos", flush=True)
                from studio import library as lib_mod

                state["tagged"] = lib_mod.scan()
                looked = eyes.after_tagging(f"4/{n}")
                state = {**sources.diff(), "added": state["new"], "tagged": state.get("tagged"),
                         **({"look": looked} if looked is not None else {})}
            else:  # an update can change the words and limits the clips are judged by: judge them again, once (20 Dec 2026)
                from studio import library as lib_mod

                if (left := lib_mod.waiting()):  # an earlier look was cut off between the catalog and the tags
                    print(f"STAGE 3/{n} looking at {left} files an earlier look did not finish", flush=True)
                    tagged = lib_mod.scan()
                    looked = eyes.after_tagging(f"4/{n}")
                    state = {**state, "tagged": tagged, "added": tagged["tagged"], **({"look": looked} if looked is not None else {})}
                else:
                    with contextlib.suppress(Exception):  # no model yet (offline): the next look tries again
                        if (again := lib_mod.retag()["retagged"]):
                            state["retagged"] = again
            out = {**state, **({"kept": kept} if kept["places"] else {})}
        else:
            out = {
                "roots": lambda: sources.roots(),
                "ls": lambda: sources.listdir(args.path, hidden=args.hidden),
                "discover": lambda: sources.discover(args.path),
                "add": lambda: sources.add(args.path, args.mode, args.label),
                "remove": lambda: sources.remove(args.path),
                "list": lambda: {"sources": sources.all_sources(), "last": sources.last_diff()},
                "diff": lambda: sources.diff(),
            }[args.action]()
        print("RESULT " + json.dumps(out, ensure_ascii=False, default=str))
    elif args.cmd == "keep":
        from studio import keep

        try:
            out = {"list": keep.view, "remove": lambda: keep.remove(args.source), "run": keep.run,
                   "add": lambda: keep.add(args.source, args.label, args.match, args.skip_start, args.skip_end, args.local)}[args.action]()
        except ValueError as e:
            raise SystemExit(str(e)) from None
        print("RESULT " + json.dumps(out, ensure_ascii=False))
    elif args.cmd == "daily":
        from studio import daily

        if args.action == "make":  # what breaks is said in full: server/daily.mjs reads from it whether another try helps
            out = daily.make(args.camera, args.day, args.again, lambda line: print(line, flush=True))
        elif args.action == "days":  # the same view over many days, as one film
            from studio import manydays

            out = manydays.make(args.camera, json.loads(args.what), lambda line: print(line, flush=True))
        elif args.action == "there":
            from studio import manydays

            out = manydays.there(args.camera)
        else:
            try:
                out = {"list": daily.view, "save": lambda: daily.save(json.loads(args.camera)), "remove": lambda: daily.remove(args.camera)}[args.action]()
            except ValueError as e:
                raise SystemExit(str(e)) from None
        print("RESULT " + json.dumps(out, ensure_ascii=False))
    elif args.cmd == "footage":
        from studio import footage

        if args.action == "moments":  # 7 Dec 2026: every video read once a second into moments (studio.moments)
            from studio import moments

            out = {**moments.build(limit=args.limit if args.limit != 5000 else None, force=args.force), "status": moments.status()}
        else:
            out = footage.report() if args.action == "health" else footage.backfill_cameras(args.limit)
        print("RESULT " + json.dumps(out, ensure_ascii=False, default=str))
    elif args.cmd == "media":
        from studio import gps
        from studio.db import connect

        if args.action == "backfill-gps":
            out = gps.backfill(args.limit)
        else:
            with connect() as con:
                out = gps.report(con)
        print("RESULT " + json.dumps(out, ensure_ascii=False, default=str))
    elif args.cmd == "places":
        from studio import places

        out = places.status() if args.action == "status" else places.download(args.which)
        print("RESULT " + json.dumps(out, ensure_ascii=False, default=str))
    elif args.cmd == "gphotos":
        from studio import gphotos

        out = {
            "status": lambda: gphotos.status(),
            "auth-url": lambda: {"url": gphotos.auth_url(args.port)},
            "exchange": lambda: gphotos.exchange(args.code or "", args.state or ""),
            "session": lambda: gphotos.session(),
            "poll": lambda: gphotos.poll(args.id),
            "import": lambda: gphotos.import_session(args.id),
            "place": lambda: gphotos.say_place(args.folder, args.answer),
        }[args.action]()
        print("RESULT " + json.dumps(out, ensure_ascii=False))
    elif args.cmd == "posts":
        from studio import posting

        if args.action == "plan":
            out = {"id": posting.plan(args.target, args.network, args.at)}
        elif args.action == "done":
            posting.done(int(args.target), args.url)
            out = {"ok": True}
        elif args.action == "drop":
            posting.drop(int(args.target))
            out = {"ok": True}
        elif args.action == "ics":
            print(posting.ics(int(args.target)), end="")
            return
        elif args.action in ("skip", "unskip"):
            posting.skip(args.target, args.action == "skip")
            out = {"ok": True}
        elif args.action == "stop":
            if not args.since:
                raise SystemExit("posts stop --from YYYY-MM-DD [--networks x,youtube] [--slugs a,b] [--over-cap 5] [--dry-run]")
            nets = [n.strip() for n in args.networks.split(",") if n.strip()] or None
            print("STAGE 1/2 taking the bookings back", flush=True)
            out = posting.stop_from(args.since, nets, dry_run=args.dry_run, slugs=[s.strip() for s in args.slugs.split(",") if s.strip()] or None,
                                    over_cap=args.over_cap or None,
                                    on_step=lambda i, n, label: print(f"PROGRESS {i}/{n} {label}", flush=True))
        else:
            out = posting.posts()
        print("RESULT " + json.dumps(out, ensure_ascii=False))
    elif args.cmd == "publish":
        from studio import posting, publish

        if args.due:
            out = {"results": publish.run_due(), "next": posting.next_look()}
        elif args.stories:
            out = publish.stories_from_schedule()
        elif args.replace:
            print(f"STAGE 1/2 replacing booking {args.replace}", flush=True)
            out = publish.replace(args.replace)
        elif args.unbook:
            out = publish.unbook(args.unbook)
        else:
            if not (args.slug and args.network):
                raise SystemExit("publish SLUG NETWORK [--at TIME] [--id POST_ID], or publish --due")
            print(f"STAGE 1/2 posting to {args.network}", flush=True)
            out = publish.publish(args.slug, args.network, args.at, args.id, None if args.three is None else args.three == "on")
        print("RESULT " + json.dumps(out, ensure_ascii=False), flush=True)
    elif args.cmd == "extras":
        src = Path(args.src) if args.src else None
        dest = Path(args.dest) if args.dest else Path("out")
        if args.name == "mask":
            print(json.dumps(ridge_mask(src, dest)))
        elif args.name == "parallax":
            print(json.dumps(parallax(src, dest)))
        elif args.name == "takeout":
            print(json.dumps(import_takeout(src or TAKEOUT_DRIVE)))
        elif args.name == "upscale":
            print(json.dumps(upscale(src, dest)))
        elif args.name == "beats":
            print(json.dumps(beat_track(src)))
        elif args.name == "gap":
            print(json.dumps(gap_fill(args.prompt, args.confirm)))


if __name__ == "__main__":
    main()
