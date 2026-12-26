"""
FILE: py/studio/storyboard.py
PURPOSE: A reel's words beside its pictures: which line is read over which shot, and other pictures from the library
         for any shot. Most reels a person sent back had a line over a picture that does not show it (0.45.0).
OVERVIEW: board   each shot with its time, what the library sees in it, the lines read over it, and what the AI review said
                  about that moment, when there is a review of this very render.
          others  the clips that fit the line over one shot best: the same search a re-cut uses (studio.versions.pool),
                  so never one already in the reel, set aside, of another season, or with people the reel does not allow.
          swap    one shot's picture exchanged in the plan; the words, the lengths and the music stay. A reel that is
                  approved, booked or out is never changed, and a plan that would break a rule is not saved.
          say     the words on one shot, written by the person: on screen, in the title and in the post.
          slower  the shots under a line that is up too briefly to be read stay longer, half a second at a time, and all
                  that follows moves along. No word changes, and each clip starts where the last render started it.
          The match number orders the list; it does not say whether a picture is right. Measured on 605 reviewed
          lines (20 Dec 2026), it could not tell the good pairs from the bad ones, so a person (or an agent that looks) picks.
DEPENDENCIES: studio.projects, studio.versions, studio.library, studio.reels, studio.ai (the lock and the last review)
USAGE: handle({"action": "board" | "others" | "swap" | "say" | "slower" | "season", "slug": ..., "shot": 1, "id": 12}) from studio.service
"""
from __future__ import annotations

import json
import re
from pathlib import Path

OVERLAP = 0.25  # a line counts as read over a shot when they share at least this many seconds (or half the shot)
ROLE = re.compile(r"^(?:auto|recut|swap):\s*|\s*\(match [^)]*\)\s*$")


def _reel(slug: str, clips: bool = True) -> dict:
    from studio.projects import load

    reel = load(slug) if re.fullmatch(r"[a-z0-9][a-z0-9-]*", slug or "") else None
    if not reel:
        raise ValueError(f"There is no reel called {slug}.")
    if clips and not reel.get("shots"):
        raise ValueError(f"{slug} is an explainer: it is made of scenes, not of clips.")
    return reel


def _times(reel: dict) -> list[tuple[float, float]]:
    out, at = [], 0.0
    for s in reel["shots"]:
        out.append((at, at + float(s["sec"])))
        at += float(s["sec"])
    return out


def _lines(reel: dict, start: float, end: float) -> list[dict]:
    """The lines on screen for long enough during a shot to be read over it (the sign-off card is not a claim)."""
    out = []
    for b in reel.get("beats") or []:
        if b.get("kind") == "end":
            continue
        shared = min(end, float(b.get("endSec") or 0)) - max(start, float(b.get("startSec") or 0))
        if shared >= min(OVERLAP, (end - start) / 2):
            out.append({"kind": b.get("kind"), "ja": str(b.get("ja") or "").replace("\n", " "), "en": str(b.get("en") or "").replace("\n", " "), "sec": round(shared, 2)})
    return out


def _list(text: str | None) -> list:
    try:
        return json.loads(text or "[]")
    except ValueError:
        return []


def _seen(paths: list[str]) -> dict[str, dict]:
    """path (lower) -> {id, top, thumb}: what the library's search model saw in a file, and its small picture."""
    from studio.db import connect

    out = {}
    with connect() as con:
        for p in paths:
            r = con.execute("SELECT a.id, l.top, l.thumbs FROM assets a LEFT JOIN library l ON l.asset_id = a.id WHERE a.path = ? COLLATE NOCASE", (p,)).fetchone()
            if r:
                out[p.lower()] = {"id": r["id"], "top": [str(t) for t in _list(r["top"])][:3], "thumb": next(iter(_list(r["thumbs"])), None)}
    return out


def _file(src: str) -> tuple[str, bool]:
    """Where a shot's file is, and whether it is gone: one clip moved or deleted must not hide the whole storyboard, for
    that is when its shot needs another picture."""
    from studio.reels import resolve

    try:
        return str(resolve(src)), False
    except FileNotFoundError:
        return str(src), True


def board(slug: str) -> dict:
    from studio.ai import last_review, locked
    from studio.versions import _at

    reel = _reel(slug)
    found = [_file(s["src"]) for s in reel["shots"]]
    files = [f for f, _ in found]
    seen = _seen(files)
    try:
        review = (last_review({"slug": slug}) or {}).get("review") or {}
    except Exception:  # noqa: BLE001 - no review, or no render to review
        review = {}
    wrong: dict[int, str] = {}
    for m in (review.get("mismatches") or []) if review.get("current") else []:
        try:
            wrong.setdefault(_at(reel, float(m.get("at", 0))), str(m.get("shows") or "")[:200])
        except (TypeError, ValueError):
            continue
    shots = []
    for k, (s, (start, end), f) in enumerate(zip(reel["shots"], _times(reel), files)):
        role = str(s.get("role") or "")
        said = ROLE.sub("", role).strip() if role.startswith("auto:") else ""
        got = seen.get(f.lower()) or {}
        shots.append({"shot": k + 1, "id": got.get("id"), "path": f, "thumb": got.get("thumb"), "file": re.split(r"[\\/]", f)[-1], "at": round(start, 2), "sec": round(end - start, 2),
                      "shows": said or ", ".join(got.get("top") or []), "lines": _lines(reel, start, end), "wrong": wrong.get(k), "missing": found[k][1]})
    return {"slug": slug, "locked": locked(slug), "reviewed": bool(review.get("current")), "shots": shots}


def _shot(reel: dict, n: object) -> int:
    if not isinstance(n, int) or isinstance(n, bool) or not 1 <= n <= len(reel["shots"]):
        raise ValueError(f"shot: a number from 1 to {len(reel['shots'])}")
    return n - 1


def others(slug: str, shot: int, words: str = "", limit: int = 3) -> dict:
    from studio.versions import _rank, pool

    reel = _reel(slug)
    k = _shot(reel, shot)
    start, end = _times(reel)[k]
    lines = _lines(reel, start, end)
    said = max(lines, key=lambda x: x["sec"], default={})
    query = (words or "").strip()[:200] or said.get("en") or said.get("ja") or ROLE.sub("", str(reel["shots"][k].get("role") or "")).strip()
    if not query:
        return {"slug": slug, "shot": shot, "for": "", "now": None, "others": []}
    used = {re.split(r"[\\/]", _file(s["src"])[0])[-1].lower() for s in [*reel["shots"], *(reel.get("layers") or [])] if s.get("src")}
    before, found = pool(reel, k, query, used=used)
    best = sorted(found, key=_rank, reverse=True)[:max(1, min(12, int(limit)))]
    return {"slug": slug, "shot": shot, "for": query, "now": round(before, 3) if before is not None else None,
            "others": [{"id": p["id"], "path": p["path"], "thumb": next(iter(p.get("thumbs") or []), None), "file": p["file"], "kind": p["kind"], "seconds": p.get("duration"), "shows": ", ".join(p.get("top") or []),
                        "match": p.get("match"), "usedIn": len(p.get("usedIn") or [])} for p in best]}


def swap(slug: str, shot: int, asset: int, words: str = "") -> dict:
    """The reel with one shot's picture exchanged, saved. The clip must be one the search would offer for this reel."""
    from studio import picks
    from studio.ai import locked
    from studio.assemble import _src
    from studio.projects import save
    from studio.reels import check_reel
    from studio.versions import swapped

    reel = _reel(slug)
    k = _shot(reel, shot)
    if locked(slug):
        raise ValueError(f"{slug} is approved, booked or already out, so its pictures stay. recut_reels (Review › Better versions) makes a new cut beside it.")
    found = others(slug, shot, words, limit=12)
    pick = next((p for p in found["others"] if p["id"] == asset), None)
    if not pick:
        raise ValueError(f"Clip {asset} is not one of the pictures offered for shot {shot}. Ask for the others again and choose one of them.")
    new = json.loads(json.dumps(reel))
    new["shots"][k] = swapped(new["shots"][k], _src(pick["path"]), f"swap: {found['for'][:80]} (match {pick['match']})")
    had = set(check_reel(reel))
    broken = [p for p in check_reel(new) if p not in had]
    if broken:
        raise ValueError(f"That picture does not work in shot {shot}: {'; '.join(broken)}.")
    if locked(slug):  # approved while the search ran
        raise ValueError(f"{slug} was approved a moment ago, so its pictures stay.")
    save(new)
    was = re.split(r"[\\/]", str(reel["shots"][k]["src"]))[-1]
    role = str(reel["shots"][k].get("role") or "")
    drawn = next((s for s in reel.get("trace") or [] if str(s.get("picked") or "").lower() == was.lower()), {})
    picks.note_swap(slug, shot, ROLE.sub("", role).strip() if role.startswith("auto:") else "", found["for"], was, pick["file"], drawn.get("p"))
    return {"slug": slug, "shot": shot, "from": was, "to": pick["file"]}


def _rows(words: str) -> str:
    """The words as they fit the screen: as the person broke them, or in two rows at the break nearest the middle."""
    from studio.wording import fits_screen

    text = "\n".join(" ".join(r.split()) for r in str(words or "").strip().splitlines() if r.strip())
    if not text or fits_screen(text) or "\n" in text:
        return text
    breaks = [m.end() for m in re.finditer(r" +|[、。！？]", text) if m.end() < len(text)]
    for at in sorted(breaks, key=lambda i: abs(i - len(text) / 2)):
        if fits_screen(two := f"{text[:at].rstrip()}\n{text[at:].lstrip()}"):
            return two
    return text


def _quoting(text: str, was: str, now: str) -> str:
    """The text with the new words where it quoted the old ones. A full stop the new words lack stays between two sentences."""
    if was and was[-1] in "。！？.!?" and now[-1:] not in "。！？.!?…":
        text = re.sub(re.escape(was) + r"(?=[^\n｜|])", lambda _: now + was[-1], text)
    return text.replace(was, now) if was else text


def say(slug: str, shot: int, words: str) -> dict:
    """The reel with the line over one shot in the person's own words, saved. The title and the post that quote it follow;
    the old line's English goes out of the picture and of the post, for it says what the old words said."""
    from studio.ai import locked
    from studio.guard import problems
    from studio.onerow import one_row
    from studio.projects import save
    from studio.wording import fits_screen

    reel = _reel(slug)
    k = _shot(reel, shot)
    if locked(slug):
        raise ValueError(f"{slug} is approved, booked or already out, so its words stay. recut_reels (Review › Better versions) makes a new cut beside it.")
    if reel.get("voice"):
        raise ValueError("A voice reads this video. Press Open and change the words there, so that the voice says them too.")
    text = _rows(words)
    if not text:
        raise ValueError("Write a few words first.")
    if not fits_screen(text):
        raise ValueError("That is too long to read in a short video. Use at most two rows of about 28 letters (14 in Japanese).")
    # The project's own rules, before anything is saved: a line that breaks one would stop the next render of every reel.
    broken = problems(text)
    if "price" in broken:
        raise ValueError("This project keeps prices out of its videos. Leave the price out, or turn that rule off in Settings › General.")
    if broken:
        said = ", ".join(f"“{p.split(':', 1)[1]}”" for p in broken if p.startswith("banned:"))
        raise ValueError(f"This project never uses {said or 'this form of its name'}. Write it another way.")
    start, end = _times(reel)[k]
    over = [(min(end, float(b["endSec"])) - max(start, float(b["startSec"])), i) for i, b in enumerate(reel.get("beats") or []) if b.get("kind") != "end" and b.get("ja")]
    shared, at = max(over, default=(0, -1))
    if shared < min(OVERLAP, (end - start) / 2):
        raise ValueError(f"Picture {shot} has no words on it. Press Open to add some.")
    new = json.loads(json.dumps(reel))
    was, now, old = one_row(new["beats"][at]["ja"]), one_row(text), str(new["beats"][at].get("en") or "")
    new["beats"][at].update(ja=text, en="")  # the translation was of the old words
    for key in ("title_ja", "yt_title"):
        if isinstance(new.get(key), str):
            new[key] = _quoting(new[key], was, now)
    posts, cut = new.get("posts") or {}, False
    for key, value in posts.items():
        if isinstance(value, str) and key != "shape":
            value = _quoting(value, was, now)
            for line in dict.fromkeys((old, one_row(old))) if one_row(old) != was else ():
                if line and line in value:  # the post must not go on saying in English what the person took back
                    value, cut = re.sub(r"\n{3,}", "\n\n", re.sub(r" *\n *", "\n", value.replace(line, ""))).strip(), True
            posts[key] = value
    save(new)
    return {"slug": slug, "shot": shot, "from": was, "to": now, "englishLeftOut": cut}


def _most(shot: dict, happening: bool) -> float:
    """The longest a shot may stay, by the rules a render holds it to and by what its file has."""
    from studio.pick import _duration
    from studio.reels import GLIDE_MAX, PHOTO_EXT, resolve

    if shot.get("ai_clip") or shot.get("reverse") or shot.get("ramp"):  # made at this very length
        return float(shot["sec"])
    if Path(str(shot["src"])).suffix.lower() in PHOTO_EXT:
        return 4.0 if happening and shot.get("move") else GLIDE_MAX if happening else 2.0
    left = _duration(resolve(shot["src"])) - float(shot.get("start") or 0) - 0.3
    return min(4.0, left / float(shot.get("speed") or 1.0))


def slower(slug: str) -> dict:
    """The reel with every line up long enough to be read, as far as its shots reach, saved."""
    from studio.ai import locked
    from studio.plancheck import check, needs, settings
    from studio.projects import save
    from studio.reels import GRID, LENGTH_RULE, _seconds_twice, check_reel, picked

    reel = _reel(slug)
    if locked(slug):
        raise ValueError(f"{slug} is approved, booked or already out, so its lines stay as they are.")
    if reel.get("voice"):
        raise ValueError("A voice reads this reel, and it would no longer match. Shorten the lines in the editor instead.")
    cfg, new = settings(), json.loads(json.dumps(reel))
    before = sum(float(s["sec"]) for s in new["shots"])
    longest = LENGTH_RULE.get(new.get("variant"), LENGTH_RULE[None])[1]
    # The render chose where each clip starts; a longer shot would make it choose again, so what was watched is written down.
    pins = {k: at for k, s in enumerate(new["shots"]) if (at := picked(slug, s)) is not None}
    for k, at in pins.items():
        new["shots"][k]["start"] = at
    room = {k: _most(s, bool(new.get("happening"))) for k, s in enumerate(new["shots"])}
    for b in [b for b in new.get("beats") or [] if b.get("kind") != "end"]:
        while float(b["endSec"]) - float(b["startSec"]) < needs(b, cfg) - 1e-6 and sum(float(s["sec"]) for s in new["shots"]) + GRID <= longest:
            under = [k for k, (x, y) in enumerate(_times(new)) if min(y, float(b["endSec"])) - max(x, float(b["startSec"])) >= OVERLAP and new["shots"][k]["sec"] + GRID <= room[k]]
            under = [k for k in under if not _seconds_twice([{**s, "sec": s["sec"] + GRID * (i == k)} for i, s in enumerate(new["shots"])])]  # not into seconds another shot shows
            if not under:
                break
            k = min(under, key=lambda i: new["shots"][i]["sec"])  # the shortest first: the pictures under a line stay even
            cut = _times(new)[k][1]
            new["shots"][k]["sec"] += GRID
            was = float(b["endSec"])
            b["endSec"] = round(was + GRID, 2)
            for o in new["beats"]:
                if o is not b and float(o["startSec"]) >= was - 1e-6:
                    o["startSec"], o["endSec"] = round(float(o["startSec"]) + GRID, 2), round(float(o["endSec"]) + GRID, 2)
            for x in new.get("layers") or []:
                if float(x.get("at") or 0) >= cut - 1e-6:
                    x["at"] = float(x["at"]) + GRID
    for k in pins:
        if new["shots"][k]["sec"] == reel["shots"][k]["sec"]:  # as long as before: nothing to hold on to
            new["shots"][k].pop("start")
    after = sum(float(s["sec"]) for s in new["shots"])
    left = next(p for p in [*check(new)["parts"], {"id": "reading", "items": []}] if p["id"] == "reading")["items"]
    if after == before:
        raise ValueError("These lines cannot stay longer: the pictures under them are at their longest. Shorten the words instead." if left else "Every line can be read in its time already.")
    broken = [p for p in check_reel(new) if p not in set(check_reel(reel))]
    if broken:
        raise ValueError(f"The longer reel would break a rule: {'; '.join(broken)}. Shorten the words instead.")
    save(new)
    return {"slug": slug, "from": before, "to": after, "stillFast": [i["text"] for i in left]}


def first_reel(slug: str) -> dict | None:
    """A project's first reel, with every line up long enough to be read, or None where nothing changed. A newcomer judges
    the studio by it, and its pace is compared with no other reel yet; later ones keep the pace that was drawn for them."""
    from studio.projects import load

    try:
        slower(slug)
    except Exception:  # noqa: BLE001 - each line has its time, or cannot have more: this never stops a first reel, it stays as it was made
        return None
    return load(slug)


def set_season(slug: str, name: str) -> dict:
    """The season a reel is posted in: one of the four, or "auto" (what its pictures show: studio.seen.season). An
    approved or booked reel may have it too: no picture and no word changes."""
    from studio.projects import save
    from studio.seen import SEASONS

    if name not in (*SEASONS, "auto"):
        raise ValueError("season: auto, " + ", ".join(SEASONS))
    reel = _reel(slug, clips=False)  # an explainer has a season too
    save({**reel, "season": "mixed" if name == "auto" else name})
    return {"slug": slug, "season": name}


def handle(req: dict) -> dict:
    act, slug = req.get("action"), str(req.get("slug") or "")
    if act == "board":
        return board(slug)
    if act == "locked":  # any video, an explainer too: may it be made again?
        from studio.ai import locked

        return {"slug": slug, "locked": locked(slug)}
    if act == "others":
        return others(slug, req.get("shot"), str(req.get("words") or ""), req.get("limit") or 3)
    if act == "swap":
        return swap(slug, req.get("shot"), req.get("id"), str(req.get("words") or ""))
    if act == "say":
        return say(slug, req.get("shot"), str(req.get("words") or "")[:200])
    if act == "slower":
        return slower(slug)
    if act == "season":
        return set_season(slug, str(req.get("season") or ""))
    raise ValueError(f"storyboard: unknown action {act}")
