"""
FILE: py/studio/replay.py
PURPOSE: After a change to the rule that says which words suit which picture (studio.wording.picture_fits), ask it again
         about every line that was already judged: a fix for one line must not break another that was right.
OVERVIEW: A case is one line of a reviewed reel with what the library knew of each shot under it that day, the verdict
          (bad: words over the wrong picture; good: they suit it), who said so and why.
          - The AI review flagged the line: bad. An approved reel's line that the same review looked at and did not flag:
            good. Only a review of the render and the words the reel has now counts.
          - judge() is a person's word, which wins, also for a line no review looked at. A reel sent back as a whole
            names no line, so it makes no case by itself.
          The rule's answer is kept with the case (`was`). run() asks the rule again and lists what turned: bad words
          that pass again, and good ones that are now refused. They stay on the list until the rule is right again or
          `accept` takes today's answers as meant. An answer that became right is kept at once, so undoing a fix shows.
          Where the rule and the verdict never agreed, the case is open: counted, and listed with --all.
DEPENDENCIES: studio.wording, studio.projects, studio.db, studio.lock, <data>/ai/reviews
USAGE: python -m studio replay [--all] [--json] ; python -m studio replay accept
       python -m studio replay judge REEL:LINE good|bad|skip --why "..."   (line 0 is the headline)
NOTES: Free: no video is made and no AI service is asked. The cases hold a project's own words and file names, so they
       stay in <data>/replay.json (it is in the backup) and never go into the repository.
       What the shots show is frozen in the case: this checks the rule, not the tags. Clip wear, repeats and a clip kept
       out of its theme (studio.novelty) depend on the day and have their own tests.
"""
from __future__ import annotations

import hashlib
import json
import os
import re
import subprocess
import sys
from contextlib import contextmanager, nullcontext
from datetime import datetime

from studio.config import DATA, ROOT
from studio.lock import only

FILE = DATA / "replay.json"
VERDICTS = ("good", "bad", "skip")
REVIEW_FULL = 8  # a review keeps this many mismatches at most (ai.parse_review): with a full list, an unflagged line proves nothing
LINE_REASONS = ("wrong-clip", "wrong-words")  # sent back for a line or a clip, without saying which


def _load() -> dict:
    try:
        kept = json.loads(FILE.read_text(encoding="utf-8"))
    except FileNotFoundError:
        return {"accepted": None, "cases": {}}
    except ValueError as err:  # never start again over a person's verdicts
        raise ValueError(f"{FILE} is damaged ({err}). Put it back from a backup, or move it away to start again.") from err
    return {"accepted": kept.get("accepted"), "cases": kept.get("cases") or {}}


def _save(kept: dict) -> None:
    FILE.parent.mkdir(parents=True, exist_ok=True)
    tmp = FILE.with_name(FILE.name + ".tmp")
    tmp.write_text(json.dumps(kept, ensure_ascii=False, indent=1), encoding="utf-8")
    os.replace(tmp, FILE)


@contextmanager
def _turn():
    """From reading the file to writing it, one program at a time: a verdict given while a run is going is not lost."""
    DATA.mkdir(parents=True, exist_ok=True)
    with only(DATA, "replay.lock", 60) as mine:
        if not mine:
            raise ValueError("another replay is running. Try again when it is done.")
        yield


def _now() -> str:
    return datetime.now().astimezone().isoformat(timespec="seconds")


def _code() -> str:
    """Which rule answered: the studio's version, and in a checkout its commit ("+" when wording.py has edits)."""
    version = str(json.loads((ROOT / "package.json").read_text(encoding="utf-8")).get("version") or "")

    def git(*args: str) -> str:
        try:
            r = subprocess.run(["git", "-C", str(ROOT), *args], capture_output=True, text=True, timeout=20)
        except (OSError, subprocess.SubprocessError):
            return ""
        return r.stdout.strip() if r.returncode == 0 else ""

    commit = git("rev-parse", "--short", "HEAD") if (ROOT / ".git").exists() else ""
    return f"{version} ({commit}{'+' if git('status', '--porcelain', '--', 'py/studio/wording.py') else ''})" if commit else version


def passes(case: dict) -> bool:
    """The rule's answer today for a case: may this line play over these shots?"""
    from studio import wording

    def facts(s: dict) -> dict | None:
        if not s["known"]:
            return None
        return {"season": s["season"], "tod": s["tod"], "tags": None if s["tags"] is None else set(s["tags"]),
                "built": None if s["built"] is None else s["built"] > wording.BUILT_MARGIN}

    return bool(wording.picture_fits(case["ja"], [facts(s) for s in case["shots"]]))


def _lines(project: dict) -> list[dict]:
    return [b for b in project.get("beats") or [] if b.get("kind") in ("hook", "line") and "startSec" in b and "endSec" in b]


def _clips_under(project: dict) -> list[list[str]]:
    """For the headline and each line, the files of the shots it plays over."""
    from studio.wording import beat_shots

    shots = project.get("shots") or []
    return beat_shots(_lines(project), shots, [s["src"] for s in shots])


def _case_id(slug: str, n: int, ja: str, clips: list[str]) -> str:
    """The reel, the line's place, and a mark of the words and clips: a reel made again with others is another case."""
    from studio.novelty import clip_key

    mark = hashlib.sha1("\n".join([ja, *(clip_key(c) for c in clips)]).encode("utf-8")).hexdigest()[:6]
    return f"{slug}:{n}:{mark}"


def _shots_as_kept(clips: list[str]) -> list[dict]:
    """What the library knows of each clip today, as it stays in the case. built is the score, not the answer: how much
    is enough (wording.BUILT_MARGIN) is part of the rule."""
    from studio.novelty import clip_key
    from studio.wording import shot_facts

    return [{"clip": clip_key(src), "known": f is not None, "season": (f or {}).get("season"), "tod": (f or {}).get("tod"),
             "tags": sorted(f["tags"]) if f and f.get("tags") is not None else None, "built": (f or {}).get("builtScore")}
            for src, f in zip(clips, shot_facts([{"src": c} for c in clips]))]


def _norm(text) -> str:
    return re.sub(r"[\W_]", "", str(text or "")).lower()


def _flagged(lines: list[dict], mismatches: list[dict]) -> tuple[dict[int, dict], bool]:
    """({line number: what the review said}, every mismatch found its line). A review quotes a line in Japanese, in
    English or both, sometimes only a part of it: the line that says just that, else one that holds it or is held by it,
    and of several the one on screen at that second. When it still could be more than one, none is blamed."""
    out: dict[int, dict] = {}
    placed = True
    for m in mismatches:
        said = _norm(m.get("line"))
        own = [[x for x in (_norm(b.get("ja")), _norm(b.get("en"))) if x] for b in lines]
        hit = [n for n, texts in enumerate(own) if said and said in texts] or \
              [n for n, texts in enumerate(own) if any(min(len(said), len(x)) >= 4 and (said in x or x in said) for x in texts)]
        if len(hit) > 1 and isinstance(m.get("at"), (int, float)):
            off = {n: max(0.0, lines[n]["startSec"] - m["at"], m["at"] - lines[n]["endSec"]) for n in hit}
            hit = [n for n in hit if off[n] == min(off.values()) <= 0.5]
        if len(hit) == 1:
            out.setdefault(hit[0], m)
        else:
            placed = False
    return out, placed


def _review(slug: str, project: dict) -> dict | None:
    """The reel's AI review, when it is of the render, the words and the pictures the reel has now."""
    from studio.ai import master, words_key
    from studio.service import pictures_pending

    try:
        r = json.loads((DATA / "ai" / "reviews" / f"{slug}.json").read_text(encoding="utf-8"))
        st = master(slug).stat()
    except (OSError, ValueError):
        return None
    try:
        made = json.loads(master(slug).with_name("manifest.json").read_text(encoding="utf-8"))
    except (OSError, ValueError):
        made = {}
    if pictures_pending(project, made):  # a picture swapped since: the review never saw it
        return None
    if not isinstance(r, dict) or r.get("stamp") != f"{st.st_size}-{int(st.st_mtime)}" or r.get("words") and r["words"] != words_key(project):
        return None
    return r


def _new_case(slug: str, project: dict, n: int, clips: list[str], verdict: str, by: str, why: str, status: str | None) -> dict:
    b = _lines(project)[n]
    case = {"slug": slug, "line": n, "ja": b.get("ja") or "", "en": b.get("en") or "",
            "shots": _shots_as_kept(clips), "verdict": verdict, "by": by, "why": why, "reel": status, "at": _now()}
    case["was"] = passes(case)
    return case


def _unknown(case: dict) -> list[str]:
    return [s["clip"] for s in case["shots"] if not s["known"]]


def _statuses() -> dict[str, str]:
    from studio.db import connect

    with connect() as con:
        return {r["slug"].removeprefix("story-"): r["status"] for r in con.execute("SELECT slug, status FROM drafts")}


DAMAGED = (ValueError, KeyError, TypeError, AttributeError)  # what a reel's file that is cut off or lacks a field raises


def collect(cases: dict[str, dict]) -> dict:
    """Add the lines reviews have judged since last time. {"added": how many, "leftOut": how many have a clip under them
    the library does not know (its file is gone, or the footage drive is away), "damaged": reels whose file does not
    read}. A case that is there is never changed, so one with a clip missing would stay half blind for good."""
    from studio.projects import load

    added, left_out, damaged = 0, 0, []
    for slug, status in sorted(_statuses().items()):
        if status not in ("approved", "rejected"):
            continue
        try:
            project = load(slug)
            if project is None or not (project.get("shots") and (review := _review(slug, project))):
                continue
            lines, under = _lines(project), _clips_under(project)
        except DAMAGED:
            damaged.append(slug)
            continue
        mismatches = [m for m in review.get("mismatches") or [] if isinstance(m, dict)]
        flagged, placed = _flagged(lines, mismatches)
        # An unflagged line was looked at and found right only when the reel was approved, the review watched the whole
        # video, and each mismatch it named belongs to a line we know.
        vouched = status == "approved" and placed and not review.get("partial") and len(mismatches) < REVIEW_FULL
        for n, (b, clips) in enumerate(zip(lines, under)):
            m = flagged.get(n)
            if not b.get("ja") or not clips or not (m or vouched):
                continue
            cid = _case_id(slug, n, b["ja"], clips)
            if cid in cases:
                continue
            why = ". ".join(str(x).strip().rstrip(".") for x in (m.get("shows"), m.get("why")) if x) if m else ""
            case = _new_case(slug, project, n, clips, "bad" if m else "good", "ai-review", why, status)
            if _unknown(case):
                left_out += 1
            else:
                cases[cid] = case
                added += 1
    return {"added": added, "leftOut": left_out, "damaged": damaged}


def _unplaced(cases: dict[str, dict]) -> list[str]:
    """Reels sent back for a wrong clip or wrong words that have no bad line here: only a person can say which it was."""
    from studio.db import connect

    has = {c["slug"] for c in cases.values() if c["verdict"] == "bad"}
    with connect() as con:
        rows = con.execute("SELECT DISTINCT slug FROM rejections WHERE reason IN (?, ?)", LINE_REASONS).fetchall()
    return sorted({r["slug"].removeprefix("story-") for r in rows} - has)


def run(save: bool = True, accept: bool = False) -> dict:
    """Ask the rule about every case. back: bad words it refused before and lets through now. refused: good words it let
    through before and refuses now. better: cases it now gets right. open: it disagrees with the verdict, as before."""
    with _turn() if save else nullcontext():
        kept = _load()
        cases = kept["cases"]
        new = collect(cases)
        out: dict = {"at": _now(), "code": _code(), "accepted": kept["accepted"], "saved": save, "cases": 0, "bad": 0, "good": 0, "judged": 0,
                     **new, "back": [], "refused": [], "better": [], "open": {"bad": [], "good": []}}
        status = _statuses()
        for cid, c in cases.items():
            by_review, right = c["by"] == "ai-review", c["verdict"] == "good"
            if c["verdict"] == "skip" or by_review and right and status.get(c["slug"]) == "rejected":
                continue  # the approval was half of what made that line good
            now = passes(c)
            row = {"id": cid, "ja": c["ja"].replace("\n", ""), "en": c["en"].replace("\n", " "), **{k: c[k] for k in ("by", "why", "reel")},
                   "shots": [{"clip": s["clip"], "tags": s["tags"] or [], "tod": s["tod"], "season": s["season"]} for s in c["shots"]]}
            out["cases"] += 1
            out[c["verdict"]] += 1
            out["judged"] += not by_review
            if now == right:
                if c["was"] != now:
                    out["better"].append(row)
            elif c["was"] != now:
                out["refused" if right else "back"].append(row)
            else:
                out["open"][c["verdict"]].append(row)
            if accept or now == right:
                c["was"] = now
        out["unplaced"] = _unplaced(cases)
        if save:
            if accept or not kept["accepted"]:
                kept["accepted"] = {"at": out["at"], "code": out["code"]}
            _save(kept)
    return out


def judge(where: str, verdict: str, why: str = "", by: str = "person") -> dict:
    """A person's verdict on one line, by reel and line number ("fire-1107:2") or by a case's whole id. It wins over the
    AI review's. A line that is no case yet becomes one, from the reel as it is now."""
    if verdict not in VERDICTS:
        raise ValueError(f"verdict: one of {', '.join(VERDICTS)}")
    m = re.fullmatch(r"([a-z0-9-]+):(\d+)(:[0-9a-f]{6})?", where)
    if not m:
        raise ValueError('which line: the reel and the line\'s number, such as "fire-1107:2" (0 is the headline)')
    with _turn():
        kept = _load()
        cid = where if m[3] else _case_now(kept["cases"], m[1], int(m[2]), verdict, by, why)
        if cid not in kept["cases"]:
            raise ValueError(f"there is no case {cid}")
        case = kept["cases"][cid]
        case.update(verdict=verdict, by=by, why=why.strip() or case["why"], at=_now())
        _save(kept)
    return {"id": cid, "ja": case["ja"].replace("\n", ""), "verdict": verdict, "passes": passes(case)}


def _case_now(cases: dict[str, dict], slug: str, n: int, verdict: str, by: str, why: str) -> str:
    """The id of the case for line n of the reel as it is now, made when there is none."""
    from studio.projects import load

    try:
        project = load(slug)
        lines, under = (_lines(project), _clips_under(project)) if project is not None else ([], [])
    except DAMAGED as err:
        raise ValueError(f"the file of {slug} is damaged ({type(err).__name__}: {err})") from err
    if project is None:
        raise ValueError(f"there is no reel {slug}")
    if n >= len(lines) or not under[n]:
        raise ValueError(f"{slug} has no line {n} over a shot: it has {len(lines)}, counted from 0 (the headline)")
    cid = _case_id(slug, n, lines[n].get("ja") or "", under[n])
    if cid not in cases:
        case = _new_case(slug, project, n, under[n], verdict, by, why, _statuses().get(slug))
        if gone := _unknown(case):
            raise ValueError(f"the library does not know {', '.join(gone)}, under that line. Is the footage folder there?")
        cases[cid] = case
    return cid


def text(v: dict, every: bool = False) -> str:
    """The answer as a person reads it in a terminal."""
    def rows(title: str, found: list[dict]) -> list[str]:
        out = ["", f"{title}: {len(found)}"]
        for r in found:
            under = " | ".join(f"{s['clip']} [{', '.join(s['tags']) or 'no tags'}{'; ' + s['tod'] if s['tod'] else ''}]" for s in r["shots"])
            out += [f"  {r['id']}  {r['ja']}" + (f"  ({r['en']})" if r["en"] else ""), f"      over {under}"]
            if r["why"]:
                out.append(f"      {r['by']}: {r['why']}")
        return out

    acc = v["accepted"]
    out = [f"{v['cases']} judged lines: {v['bad']} bad, {v['good']} good ({v['judged']} judged by hand). Rule: {v['code']}.",
           f"Compared with {acc['at'][:16].replace('T', ' ')}, rule {acc['code']}." if acc else "First run: today's answers are what the next run is compared with."]
    if v["added"] and acc:
        out.append(f"{v['added']} new since the last run, compared from the next one on.")
    if v["leftOut"]:
        out.append(f"{v['leftOut']} line{'' if v['leftOut'] == 1 else 's'} left out: the library does not know a clip under them. Is the footage folder there?")
    if v["damaged"]:
        out.append(f"Not read, the reel's file is damaged: {', '.join(v['damaged'])}.")
    out += rows("Bad words that pass again", v["back"]) + rows("Good words that are now refused", v["refused"])
    out += ["", f"Now right: {len(v['better'])}. Still open, as before: {len(v['open']['bad'])} bad that pass, {len(v['open']['good'])} good that are refused"
            + ("." if every else " (--all lists them).")]
    if every:
        out += rows("Now right", v["better"]) + rows("Open, bad words that pass", v["open"]["bad"]) + rows("Open, good words that are refused", v["open"]["good"])
    if v["unplaced"]:
        out += ["", f"Sent back for a wrong clip or wrong words, with no line named: {', '.join(v['unplaced'])}.",
                'Say which line it was: python -m studio replay judge REEL:LINE bad --why "..."']
    if v["back"] or v["refused"]:
        out += ["", "If this is what you meant the rule to do: python -m studio replay accept"]
    return "\n".join(out)


def command(args) -> int:
    """`python -m studio replay`: 1 when something turned for the worse, so a script can stop on it; 2 for a wrong ask."""
    try:
        if args.action == "judge":
            done = judge(args.case or "", args.verdict or "", args.why, args.by)
            print(json.dumps(done, ensure_ascii=False) if args.json else
                  f"{done['id']}: {done['verdict']}. The rule {'lets it pass' if done['passes'] else 'refuses it'}.  {done['ja']}")
            return 0
        v = run(accept=args.action == "accept")
    except ValueError as err:
        print(err, file=sys.stderr)
        return 2
    print(json.dumps(v, ensure_ascii=False) if args.json else text(v, args.all))
    if args.action == "accept":
        if not args.json:
            print("Accepted: the next run is compared with today's answers.")
        return 0
    return 1 if v["back"] or v["refused"] else 0


def main(argv: list[str]) -> int:
    """python -m studio.replay report: the same answer as one JSON line, nothing written (server/review.mjs pyJson)."""
    if argv[:1] != ["report"]:
        print(json.dumps({"error": f"replay: unknown action {argv[0] if argv else ''}"}))
        return 1
    try:
        print(json.dumps(run(save=False), ensure_ascii=False))
    except ValueError as err:
        print(json.dumps({"error": str(err)}, ensure_ascii=False))
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main(sys.argv[1:]))
