"""
FILE: py/studio/publish.py
PURPOSE: Post a reel from the studio itself to a network the person connected (Accounts page),
         instead of handing the file to that network's website.
OVERVIEW: `connections()` lists every connector with its status and the fields it asks for
          (never the stored secrets). `publish(slug, network, at, post_id)` picks the network's
          file and post text from the reel's drafts, then either posts now, lets the network
          hold the schedule (Facebook), or queues it for the studio to send at `at` (Bluesky).
          `run_due()` sends queued posts whose time has come; the server calls it every minute. A send that fails
          on a passing error (no connection, the network's 5xx, an upload that did not finish) is tried again twice,
          a few minutes apart, before it is kept as failed (BL-156; `passing`, RETRY_IN).
          Instagram reels ("instagram") go through the Facebook connection's Instagram account
          (studio.connectors.instagram_reel) only while it can publish there; until then connections() leaves
          Instagram out and it is posted by hand, as before.
          `unbook(post_id)` takes a Facebook booking back with nothing in its place (row "dropped").
DEPENDENCIES: studio.connectors (one module per network), studio.posting, studio.reels
USAGE: python -m studio publish SLUG NETWORK [--at 2026-11-15T19:00+09:00] [--id 12]
       python -m studio publish --due | --unbook POST_ID
NOTES: A post the network refuses is kept as "failed" with the reason, so it shows in Posting.
       Each run prints "RESULT {json}" for the server's task runner.
"""
from __future__ import annotations

import os
import re
import tempfile
import time
from contextlib import contextmanager
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import TYPE_CHECKING

from studio import networks, posting

if TYPE_CHECKING:
    from studio.connectors.contract import Connector, Job

# A time closer than this is "now": networks refuse schedules a few minutes out.
SOON = timedelta(minutes=10)


def _now() -> datetime:
    return datetime.now(timezone.utc).astimezone()


def _registry() -> dict[str, Connector]:
    """Every connector by network: the built-in ones and the plugins a person turned on."""
    from studio import plugins
    from studio.connectors import REGISTRY

    extra = plugins.active()
    return {**REGISTRY, **extra} if extra else REGISTRY


def connections(port: int = 4317) -> dict:
    out = {}
    for net, mod in _registry().items():
        try:
            st = mod.status()
        except Exception as err:  # a broken token must not hide the other networks
            st = {"connected": False, "account": None, "error": str(err)}
        if getattr(mod, "LISTED_ONLY_CONNECTED", False) is True and not st.get("connected"):
            # Instagram reels without instagram_content_publish: the network stays as it was (posted by hand), and the
            # Facebook card says why (igReels), instead of a red "connect Instagram" with nothing of its own to press.
            out.setdefault("_why", {})[net] = st.get("error")
            continue
        try:
            one = mod.signin(port) if hasattr(mod, "signin") else None
        except Exception:
            one = None
        out[net] = {"name": mod.NAME, "how": mod.HOW, "howJa": getattr(mod, "HOW_JA", ""), "fields": mod.FIELDS, "links": getattr(mod, "LINKS", []), "canSchedule": bool(mod.can_schedule),
                    "signin": one, **st}
        try:
            most = mod.text_limit() if hasattr(mod, "text_limit") else None  # what the account's own server takes
        except Exception:
            most = None
        if most:
            out[net]["textMax"] = most
    why = out.pop("_why", {})
    if "facebook" in out and "instagram" in why:
        out["facebook"]["igReels"] = {"connected": False, "error": why["instagram"]}
    return out


def start(net: str, fields: dict, port: int) -> dict:
    """One-click connect: {"url"} of the network's own sign-in page; it returns to /oauth/<net>."""
    mod = _module(net)
    if not hasattr(mod, "start_signin"):
        raise ValueError(f"{mod.NAME} has no sign-in button yet; use the other way")
    return mod.start_signin({k: str(v).strip() for k, v in (fields or {}).items()}, port)


def finish(net: str, params: dict, port: int) -> dict:
    return _module(net).finish_signin(params or {}, port)


def setup(net: str, fields: dict) -> dict:
    """One-time setup a sign-in button needs first (Facebook: the owner's Meta app)."""
    mod = _module(net)
    if not hasattr(mod, "setup"):
        raise ValueError(f"{mod.NAME} needs no setup")
    return mod.setup({k: str(v).strip() for k, v in (fields or {}).items()})


def connect(net: str, fields: dict) -> dict:
    mod = _module(net)
    return mod.connect({k: str(v).strip() for k, v in (fields or {}).items()})


def disconnect(net: str) -> None:
    _module(net).disconnect()


def _module(net: str):
    reg = _registry()
    if net not in reg:
        from studio import plugins

        for p in plugins.listing()["plugins"]:
            if p["id"] == net:
                raise ValueError(f"The plugin {p['name']} is off. {p['problem']} Settings › Accounts › Plugins".replace("  ", " "))
        raise ValueError(f"{net} cannot be posted from the studio yet; use its upload page")
    return reg[net]


# A network with no files of its own takes another channel's: an Instagram Story is the reel's 9:16 Instagram cut
# (else TikTok's or the Shorts'), and a story carries no caption.
BORROW = {"instagram-story": ("instagram", "tiktok", "youtube-shorts")}


def _borrowed(slug: str, have: list[str], chans: dict) -> str | None:
    """The first lender whose copy is of the current render. A network switched off after a reel was packaged keeps its
    old copy for good (15 Dec 2026: with the Instagram feed off, a reworded reel's Story would have gone out with the
    words of 29 Nov); when no copy is current, the newest one."""
    from studio.config import DATA

    def made(n: str) -> float:
        f = Path(chans[n]["dir"]) / chans[n]["videos"][0]["file"]
        return f.stat().st_mtime if f.exists() else 0.0

    master = DATA / "renders" / f"story-{slug}" / f"{slug}_9x16.mp4"
    since = master.stat().st_mtime - 60 if master.exists() else 0.0
    return next((n for n in have if made(n) >= since), None) or max(have, key=made, default=None)


def file_for(slug: str, net: str) -> tuple[Path, str]:
    """The network's video (the first full-size one; a lighter "_web" copy only when nothing else fits) and post text."""
    from studio.reels import CHANNELS, _channel_info

    if net in BORROW:
        chans = {c["name"]: c for c in _channel_info(slug)}
        src = _borrowed(slug, [n for n in BORROW[net] if chans.get(n, {}).get("videos")], chans)
        if not src:
            raise ValueError(f"{slug} has no 9:16 file for {net} yet: open the reel's post panel and press Prepare files")
        video, _ = file_for(slug, src) if chans[src]["post"].strip() else (Path(chans[src]["dir"]) / chans[src]["videos"][0]["file"], "")
        return video, ""
    ch = next((c for c in _channel_info(slug) if c["name"] == net), None)
    if not ch or not ch["videos"]:
        raise ValueError(f"{slug} has no {net} file yet: open the reel's post panel and press Prepare files")
    cap = float((CHANNELS.get(net) or {}).get("maxMb") or 0)
    full = [v for v in ch["videos"] if not v["file"].endswith("_web.mp4")]
    fits = [v for v in full + [v for v in ch["videos"] if v not in full] if not cap or v["mb"] <= cap]
    pick = (fits or full or ch["videos"])[0]
    text = (ch["post"] or "").strip()
    if not text:
        raise ValueError(f"{slug} has no {net} post text: Prepare files makes it")
    return Path(ch["dir"]) / pick["file"], text


def _when(at: str | None) -> datetime | None:
    if not at:
        return None
    t = datetime.fromisoformat(at)
    return t if t.tzinfo else t.astimezone()


def _job(slug: str, net: str, post_id: int) -> Job:
    """What a connector with WANTS_JOB is told about the post (studio.connectors.contract.Job). `key` is the row's own:
    the same on every try, and never another post's, also when a dropped row's number is given out again."""
    import hashlib

    from studio.brand import brand
    from studio.config import DATA
    from studio.credit import KANA
    from studio.reels import DRAFTS, get_reel

    row = next((p for p in posting.posts() if int(p["id"]) == int(post_id)), {})
    said = f"{post_id}|{row.get('created')}|{slug}|{net}|{DATA}"
    reel = get_reel(slug)
    ex, words = reel.get("explainer") or {}, reel.get("posts") or {}
    title = str(ex.get("title") or reel.get("title_ja") or reel.get("title") or slug).split("\n")[0].strip()
    b = brand()
    cover = next(iter(sorted((DRAFTS / slug / net).glob("cover*.jpg"))), None)
    shots = reel.get("shots") or ex.get("scenes") or []
    return {"key": hashlib.sha256(said.encode("utf-8")).hexdigest()[:32], "slug": slug, "network": net, "title": title[:200],
            "language": "ja" if KANA.search(title + str(words.get("ja") or "")) else "en",
            "seconds": round(sum(float(s.get("sec") or 0) for s in shots if isinstance(s, dict)), 1),
            "link": str(b.get("link") or ""), "tags": [str(t) for t in reel.get("tags") or b.get("tags") or []][:10], "cover": cover}


class NotApproved(ValueError):
    """The reel's review status is not "approved": nothing is sent."""


def review_status(slug: str) -> str | None:
    from studio.db import connect

    with connect() as con:
        row = con.execute("SELECT status FROM drafts WHERE slug = ?", (f"story-{slug}",)).fetchone()
    return row[0] if row else None


def assert_approved(slug: str) -> None:
    """Only approved reels go out, whoever asks (the page, the MCP server, a queued post). Same words as the
    Chrome helper's refusal (server/helper.mjs scheduleRefusal)."""
    status = review_status(slug)
    if status is None:
        raise NotApproved(f"There is no review record for {slug}, so it cannot be confirmed as approved. Only approved reels are posted.")
    if status != "approved":
        raise NotApproved(f'{slug} is "{status}", not approved. Approve it in the studio first; only approved reels are posted.')


class AlreadySending(ValueError):
    """Somebody else is sending this row, or it is out already: nothing is sent."""


@contextmanager
def sending(post_id: int, name: str):
    """Around one send. The row says how far it is, so nothing goes out twice: not from two senders at once, and not after
    a studio that stopped in the middle (studio.posting SEND_NOTE)."""
    from studio.connectors import kit

    mine = posting.claim(post_id)
    if not mine:
        raise AlreadySending("this post is being sent right now, or it is out already")

    def tell():
        nonlocal mine
        now = posting.publishing(post_id, mine)
        if not now:
            raise AlreadySending("this send took so long that another one took over, or the booking was taken back: nothing was sent here")
        mine = now

    with kit.telling(tell) as send:
        try:
            yield
        except AlreadySending:
            raise
        except Exception as err:
            if not posting.still_mine(post_id, mine):  # the row says something newer than this failure
                raise AlreadySending(f"another send has this post now ({err})") from err
            if isinstance(err, kit.Unsure):
                raise
            # After the network's yes only a connector's own plain words are a refusal. A lost connection or an accident in its
            # code leaves the post where it is: sending it again would be a second one.
            if send.taken and (type(err) is not RuntimeError or kit.lost_line(err) or passing(err)):
                raise kit.Unsure(f"{name} took the post, then something went wrong ({str(err)[:160]}). Look there before you post it again.") from err
            if send.out and not isinstance(err, kit.Later) and kit.may_have_arrived(err):
                raise kit.lost(name) from err
            raise


def keep_failed(post_id: int, err: Exception) -> None:
    """The reason a post failed, and whether it may be out all the same."""
    from studio.connectors.kit import Unsure

    posting.settle(post_id, "failed", note=((posting.MAYBE if isinstance(err, Unsure) else "") + str(err))[:400])


TWICE_MIN = 60  # minutes in which the same reel, asked for again on the same network, is the same request


def _refuse_twice(slug: str, net: str, when: datetime | None, post_id: int | None) -> None:
    """The caller did not hear the answer and asks again (a lost connection, a second press): the reel is not booked at the
    same moment, or posted within TWICE_MIN minutes, a second time. Nor is one the network may have already."""
    for r in posting.posts():
        if r["slug"] != slug or r["network"] != net:
            continue
        if posting.in_doubt(r) and (post_id is None or int(r["id"]) == int(post_id)):
            raise ValueError(f"{slug} may have reached {networks.name(net)} already (booking {r['id']}): look there first, it may be there. If it is not, say so on Posting and book it again.")
        if post_id is not None:
            continue
        at = posting.aware(r["at"])
        if when and at == when and r["status"] in ("queued", "scheduled") and net != "instagram-story":  # a Story has its own rule (_refuse_second)
            raise ValueError(f"{slug} is already booked on {networks.name(net)} at that time (booking {r['id']})")
        if not when and at and r["status"] == "posted" and timedelta(0) <= _now() - at < timedelta(minutes=TWICE_MIN):
            raise ValueError(f"{slug} went out on {networks.name(net)} {max(1, round((_now() - at).total_seconds() / 60))} minutes ago (booking {r['id']}): it is not posted twice")


def publish(slug: str, net: str, at: str | None = None, post_id: int | None = None, three: bool | None = None) -> dict:
    """three: an Instagram Story in three parts (studio.story_three); None = as its row says, off for a new one."""
    from studio import story_three

    if three and net != "instagram-story":
        raise ValueError("three parts are for an Instagram Story only")
    assert_approved(slug)
    mod = _module(net)
    st = mod.status()
    if not st.get("connected"):
        raise ValueError(f"{mod.NAME} is not connected: Accounts › {mod.NAME} › Connect")
    when = _when(at)
    later = bool(when and when - _now() > SOON)
    chosen = net == "instagram-story" and (later or not post_id)  # a person's own, not a waiting row whose time has come
    _refuse_twice(slug, net, when if later else None, post_id)
    video, text = file_for(slug, net)  # fail early, before anything is queued
    if three is None and net == "instagram-story" and post_id:
        three = any(r["id"] == int(post_id) and r["parts"] == 3 for r in posting.posts())
    if three:
        story_three.check(video)
    if later and not mod.can_schedule:
        if chosen:
            _refuse_second(slug, when, post_id)
        if post_id:
            posting.retire(post_id)  # a missed post stays as history; a planned or failed one is replaced
        pid = posting.queue(slug, net, when.isoformat(timespec="minutes"), note=posting.CHOSEN if chosen else "")
        if three:
            posting.set_parts(pid, True)
        back = _give_way(posting.posts()) if chosen else []
        return {"id": pid, "status": "queued", "at": when.isoformat(timespec="minutes"), "network": net, "slug": slug, **({"instead_of": back} if back else {})}
    if not post_id:
        post_id = posting.record(slug, net, "queued", (when if later else _now()).isoformat(timespec="minutes"), note=posting.CHOSEN if chosen else "")
    if net == "instagram-story":
        posting.set_parts(post_id, bool(three))
    from studio.connectors.kit import Unsure

    try:
        with sending(post_id, mod.NAME), tempfile.TemporaryDirectory(prefix="story-") as tmp:
            if three:
                video = story_three.build(video, Path(tmp) / f"{slug}_story.mp4")  # from the reel's files of this moment
            extra = {"job": _job(slug, net, post_id)} if getattr(mod, "WANTS_JOB", False) is True else {}
            out = mod.post(video, text, when if later else None, **extra)
    except AlreadySending:
        raise
    except Exception as err:
        keep_failed(post_id, err)
        if isinstance(err, Unsure):
            raise
        raise RuntimeError(f"{mod.NAME} refused the post: {err}") from err
    status = "scheduled" if later and out.get("scheduled") else "posted"
    posting.settle(post_id, status, out.get("url", ""), str(out.get("remote_id", "")))
    if status == "posted":
        posting.done(post_id, out.get("url", ""))  # stamps the time it actually went out
        if chosen:
            _give_way(posting.posts())
    return {"id": post_id, "status": status, "url": out.get("url", ""), "network": net, "slug": slug}


SWAP_ROOM = timedelta(minutes=20)  # YouTube takes a time 15 minutes ahead or more, and taking the old one off needs a moment


@contextmanager
def _still_booked(old: dict):
    """Around the new booking of a swap, once the old post is gone from the network. When it fails and left no row of its own,
    one is written ("failed", at the old time), so the day is not empty without a word."""
    try:
        yield
    except Exception as err:
        if not any(p["id"] > old["id"] and p["slug"] == old["slug"] and p["network"] == old["network"] and p["status"] in ("queued", "failed", "scheduled", "posted")
                   for p in posting.posts()):
            posting.record(old["slug"], old["network"], "failed", old["at"], note=f"taken off for the new version, which was then refused: {err}"[:400])
        raise


def replace(post_id: int) -> dict:
    """Swap one booking for the reel's current render, at the same time: delete it on the network, book the new
    file, and mark the old row "replaced". Only approved reels; only bookings that have not gone out yet."""
    row = next((p for p in posting.posts() if int(p["id"]) == int(post_id)), None)
    if not row:
        raise ValueError(f"no booking {post_id}")
    slug, net, at = row["slug"], row["network"], row["at"]
    assert_approved(slug)
    when = _when(at)
    if row["status"] not in ("scheduled", "queued") or not when or when - _now() < SWAP_ROOM:
        raise ValueError(f"booking {post_id} is {row['status']} at {at}: only a booking more than a few minutes away ({SWAP_ROOM.seconds // 60}) can be replaced")
    if row["status"] == "queued" and net in networks.sent_by("studio") and net != "youtube":
        # The studio sends these itself at the time, from the reel's current files: nothing to swap.
        name = networks.name(net)
        return {"id": post_id, "status": row["status"], "network": net, "slug": slug, "note": f"{name} sends the new render at its time"}
    if net == "facebook":
        from studio.connectors import facebook

        mod = _module(net)
        if not mod.status().get("connected"):  # asked before the old one goes
            raise ValueError(f"{mod.NAME} is not connected: Accounts › {mod.NAME} › Connect")
        file_for(slug, net)
        facebook.delete(row.get("remote_id") or "")
        posting.settle(post_id, "replaced", note="replaced by a new render")
        with _still_booked(row):
            out = publish(slug, net, when.isoformat(timespec="minutes"))
        return {**out, "replaced": post_id}
    if net == "youtube":
        from studio import youtube

        youtube.ready_to_upload(slug)
        youtube.delete_video(row.get("remote_id") or "")
        posting.settle(post_id, "replaced", note="replaced by a new render")
        # With its offset (BL-060): a bare local time was stored as it came (autumn-1108-3, "2026-11-27T18:00").
        with _still_booked(row):
            out = youtube.upload(slug, at=when.isoformat(timespec="minutes"), force=True)
        return {**out, "network": net, "slug": slug, "replaced": post_id}
    if net in networks.sent_by("studio"):
        raise ValueError(f"{networks.name(net)} holds this booking itself: take it off there, then book the new version")
    raise ValueError(f"{net} is booked in your Chrome: use Replace on the Posting page (the helper swaps it there)")


# Networks whose bookings the studio takes back itself by API, with no new post in their place.
UNBOOK_API = ("facebook",)


def unbook(post_id: int, why: str = "") -> dict:
    """Take one booking back (fewer posts on that network, 21 Nov: Facebook every other day): delete it on the network,
    then mark the row "dropped" with when and why. The row is never deleted: it stays as history (editor.html isHistory),
    and the slot is free again. Only a scheduled booking more than a few minutes away; if the network refuses, the row
    stays scheduled. A planned or queued post is the studio's own and is removed with posting.drop instead."""
    row = next((p for p in posting.posts() if int(p["id"]) == int(post_id)), None)
    if not row:
        raise ValueError(f"no booking {post_id}")
    net, at = row["network"], row["at"]
    when = _when(at)
    if row["status"] != "scheduled" or not when or when - _now() < SOON:
        raise ValueError(f"booking {post_id} is {row['status']} at {at}: only a scheduled booking more than a few minutes away can be taken back")
    if net not in UNBOOK_API:
        raise ValueError(f"{net} bookings are taken back on {net} itself, not by the studio")
    from studio.connectors import facebook

    facebook.delete(row.get("remote_id") or "")
    note = (row.get("note") or "").strip()
    posting.settle(post_id, "dropped", note=(note + " · " if note else "") + f"taken off {facebook.NAME} {_now():%m/%d %H:%M}" + (f": {why}" if why else ""))
    return {"id": post_id, "status": "dropped", "network": net, "slug": row["slug"], "at": at}


STORY_AGAIN = timedelta(days=30)


def _stays(row: dict) -> bool:
    """Never taken back by the hourly run: a Story a person chose, one being sent, and one that waits for another try."""
    return posting.picked(row) or posting.sending_of(row["note"]) is not None or posting.retry_of(row["note"]) is not None


def _stories(rows: list[dict]) -> list[tuple[dict, datetime]]:
    """The Stories that wait or went out, each with its moment."""
    timed = [(r, posting.aware(r["at"])) for r in rows if r["network"] == "instagram-story" and r["status"] in ("queued", "posted")]
    return [(r, at) for r, at in timed if at]


def _give_way(rows: list[dict]) -> list[int]:
    """The automatic Stories that a chosen one replaces are taken back: the one waiting at its very time (one Story at a
    time), and the same reel's within STORY_AGAIN (it would go out twice)."""
    stories = _stories(rows)
    chosen = [(r, at) for r, at in stories if posting.picked(r)]
    back = [r["id"] for r, at in stories if r["status"] == "queued" and not _stays(r)
            and any((c["status"] == "queued" and at == t) or (c["slug"] == r["slug"] and abs(at - t) < STORY_AGAIN) for c, t in chosen)]
    for pid in back:
        posting.retire(pid)
    return back


def _refuse_second(slug: str, when: datetime, instead: int | None) -> None:
    """A person books a reel as a Story that they chose already for a day near it. `instead`: the row this booking replaces."""
    for r, at in _stories(posting.posts()):
        if r["slug"] == slug and r["id"] != instead and posting.picked(r) and abs(at - when) < STORY_AGAIN:
            day = f"{at:%Y-%m-%d %H:%M}"
            raise ValueError(f"{slug} went out as a Story on {day}. The same reel is a Story once in {STORY_AGAIN.days} days: pick a later day or another reel." if r["status"] == "posted"
                             else f"{slug} is booked as a Story on {day} already. The same reel is a Story once in {STORY_AGAIN.days} days: move that one, or remove it first.")


STORY_SOURCE = "youtube"  # the network whose daily bookings the stories follow (one reel a day at 19:00)


def stories_from_schedule(now: datetime | None = None) -> dict:
    """Queue an Instagram Story beside every reel booked ahead on YouTube, at the same time, once. 16 Nov, the owner:
    "start the scheduled reels on instagram too ... as instagram story (that last a day)". Stories are queued (the API
    cannot hold a time) and sent by run_due; a reel sent back to review waits there, as every queued post does."""
    now = now or _now()
    st = _module("instagram-story").status()
    if not st.get("connected"):
        return {"queued": 0, "stories": [], "why": st.get("error") or "Instagram Stories are not connected"}
    rows = posting.posts()
    # Matched by the moment, not the text (BL-060): a bare "18:00" and "18:00+08:00" are the same booking.
    key = lambda r: (r["slug"], posting.aware(r["at"]) or r["at"])  # noqa: E731
    held = {key(r) for r in rows if r["network"] == STORY_SOURCE and r["status"] in ("scheduled", "queued", "planned", "posted")}
    # A story still waiting whose YouTube booking was moved or replaced is taken back: it follows the schedule.
    dropped = [r["id"] for r in rows if r["network"] == "instagram-story" and r["status"] == "queued" and key(r) not in held and not _stays(r)]
    for pid in dropped:
        posting.retire(pid)
    dropped += _give_way([r for r in rows if r["id"] not in dropped])
    rows = [r for r in rows if r["id"] not in dropped]
    have = {key(r) for r in rows if r["network"] == "instagram-story" and r["status"] not in ("replaced", "dropped")}
    stories = _stories(rows)
    taken = {at for r, at in stories if r["status"] == "queued" and _stays(r)}
    shown = [(r["slug"], at) for r, at in stories]
    added = []
    for r in rows:
        when = _when(r.get("at")) if r.get("at") else None
        if r["network"] != STORY_SOURCE or r["status"] not in ("scheduled", "queued", "planned") or not when or when - now < SOON:
            continue
        at = posting.aware(r["at"])
        if key(r) in have or at in taken or any(s == r["slug"] and at and abs(t - at) < STORY_AGAIN for s, t in shown):
            continue  # the same reel twice in a month is a repeat, not a second Story
        added.append({"id": posting.queue(r["slug"], "instagram-story", r["at"]), "slug": r["slug"], "at": r["at"]})
        have.add(key(r))
    return {"queued": len(added), "stories": added, "dropped": len(dropped)}


DUE_LOCK_STALE_S = posting.SEND_STALE.total_seconds()  # a run holds the lock for minutes; one this old was left by a run that crashed or was stopped


@contextmanager
def _due_lock():
    """One "publish --due" at a time per project. Two runs that read the same queued row both sent it: on 14 Nov one
    reel went to Bluesky twice in the same second (the open project's minute tick and the other-projects tick, around a
    project switch). Yields False when another run holds it."""
    from studio.config import DATA

    path = Path(DATA) / "post-due.lock"
    path.parent.mkdir(parents=True, exist_ok=True)
    try:
        if time.time() - path.stat().st_mtime > DUE_LOCK_STALE_S:
            path.unlink(missing_ok=True)
    except OSError:
        pass
    try:
        fd = os.open(path, os.O_CREAT | os.O_EXCL | os.O_WRONLY)
    except FileExistsError:
        yield False
        return
    try:
        os.write(fd, str(os.getpid()).encode())
        os.close(fd)
        yield True
    finally:
        path.unlink(missing_ok=True)


def run_due() -> list[dict]:
    """Send every queued post whose time has come; one failure does not stop the rest. First, a post that came due
    while the studio was not running and is more than the catch-up grace late is marked missed instead of being
    sent days late by surprise (studio.live.catch_up). Another run already sending for this project: nothing."""
    with _due_lock() as mine:
        return _run_due() if mine else []


# BL-156: on 25 Nov a Story failed with "could not reach Facebook ([Errno 10053] An established connection was aborted
# ...)" and on 26 Nov with "Instagram 400 (the upload did not finish)"; both stayed failed although a second try would
# have gone out. A queued send that fails on a passing error is tried again RETRY_IN minutes later (twice), as long as
# it is within RETRY_WINDOW of its time; a clear refusal (permission, an expired sign-in, the network's rules, a rate
# limit, a missing file) is never tried again. Nor is a post whose last step got no answer (kit.Unsure): it may be out.
RETRY_IN = (5, 10)                  # minutes before the 2nd and the 3rd try
RETRY_WINDOW = timedelta(hours=1)   # no retry for a post more than this late
_PASSING = re.compile(r"could not reach|timed out|time-?out|connection (?:was )?(?:aborted|reset|refused|closed)|Errno 1005\d|Errno 1006\d"
                      r"|temporarily unavailable|the upload did not finish|could not process the (?:video|reel)|still processing"
                      r"|(?:Facebook|Instagram|Bluesky|HTTP) 5\d\d", re.I)
_REFUSAL = re.compile(r"permission|not allowed|lacks|expired|revoked|not connected|connect (?:Facebook|Bluesky|again)|sign-?in"
                      r"|policy|spam|rate limit|limit of|too many|\(#(?:10|190|200|368)\)|OAuthException|is missing|render the reel"
                      r"|no \S+ (?:file|post text)|not approved|at most|larger", re.I)


def passing(err) -> bool:
    """Is this failure worth a second try a few minutes later? A passing network error is; a refusal is not."""
    from studio.connectors.kit import Unsure

    text = str(err)
    return not isinstance(err, Unsure) and bool(_PASSING.search(text)) and not _REFUSAL.search(text)


def _retry_or_fail(row: dict, err: Exception, now: datetime) -> dict:
    """After a failed send (already kept as failed): queue it again for another try, or leave it failed saying how many."""
    from studio.connectors.kit import Unsure

    pid, why = int(row["id"]), str(err)[:300]
    tries = (posting.retry_of(row.get("note")) or (0, None))[0]
    at = _when(row.get("at"))
    asked = timedelta(seconds=getattr(err, "retry_after", None) or getattr(err.__cause__, "retry_after", None) or 0)  # the pause the network's own answer asks for
    if passing(err) and tries < len(RETRY_IN) and (not at or now - at <= RETRY_WINDOW) and asked <= RETRY_WINDOW:
        after = now + max(timedelta(minutes=RETRY_IN[tries]), asked)
        posting.requeue(pid, tries + 1, len(RETRY_IN), after, why)
        return {"id": row["id"], "status": "retrying", "error": why, "retryAt": after.isoformat(timespec="minutes"),
                "network": row["network"], "slug": row["slug"]}
    if tries and not isinstance(err, Unsure):
        posting.settle(pid, "failed", note=f"{why} (tried {tries + 1} times)"[:400])
    return {"id": row["id"], "status": "failed", "error": why, "network": row["network"], "slug": row["slug"]}


def _run_due() -> list[dict]:
    from studio import live

    results = []
    now = _now()
    for r in posting.leave_to_person():
        results.append({"id": r["id"], "status": "failed", "error": r["why"], "network": r["network"], "slug": r["slug"]})
    for pid in live.catch_up()["missed"]:
        results.append({"id": pid, "status": "missing", "error": "missed while the studio was not running"})
    for row in posting.due():
        retry = posting.retry_of(row.get("note"))
        if retry and retry[1] and retry[1] > now:
            continue  # its next try is not yet due
        try:
            if networks.photo_of(row["network"]):  # a photo post (studio.stills), not a reel
                from studio import stills

                results.append(stills.send_due(row))
                continue
            results.append(publish(row["slug"], row["network"], None, int(row["id"])))
        except (NotApproved, AlreadySending) as err:
            # A reel sent back to review (new words, a new render) waits in the queue instead of failing:
            # it goes out on the next run after a person approves it again.
            results.append({"id": row["id"], "status": "held", "error": str(err), "network": row["network"], "slug": row["slug"]})
        except Exception as err:
            results.append(_retry_or_fail(row, err, now))
            if results[-1]["status"] == "failed":
                posting.refused_early(row, str(err))
    return results
