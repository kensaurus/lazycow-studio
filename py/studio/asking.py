"""
FILE: py/studio/asking.py
PURPOSE: Ask, then answer: a reel may end on a question with a one-word answer ("Will the mountain show?"), and a later
         reel answers it, names the series and shows the answer in its own footage. Off until a person chooses it for a
         reel or for a run.
OVERVIEW: The questions are approved words like the others: they live beside them in words.json ("asks"), pass the same
          copy rules, and an assistant can only suggest one. A question is
            {id, ja, en, answerJa, answerEn, seriesJa, seriesEn, shows, status, source, added}
          (ja = the project's first language, whatever it is). `shows` says in plain words what the picture under the
          answer has to show; a reel answers only over a shot that shows it (the library's picture search, SHOWS_MIN),
          so the answer is what the footage says and not a claim.
          On a reel:  reel["ask"]    = {id, ja, en, seriesJa, seriesEn}            asked on the end card
                      reel["answer"] = {id, of, ja, en, answerJa, answerEn, seriesJa, seriesEn, src}
                                       of = the reel that asked, src = the shot the answer stands on
          ledger() is worked out each time from the reels, their reviews and their bookings, so nothing has to be kept in
          step: a question whose reel was rejected is closed, one whose answer was rejected is owed again. Each question
          is asked once and answered once, the first one booked first.
          after_gone() takes the answer off a reel when the question's reel goes; follow_move() moves the studio's own
          booking of the answer when the question moves past it; must_follow() tells the planner which reel waits for which.
DEPENDENCIES: studio.wording (the file, the copy checks), studio.projects, studio.posting, studio.review_actions, studio.library
USAGE: listing(); give(slug, id); answer(slug, of); take_off(slug); for_run(slug); on_screen(reel, beats) -> (beats, series)
"""
from __future__ import annotations

import hashlib
import re
import time
from datetime import datetime, timedelta

from studio import networks
from studio.guard import assert_copy, problems

ANSWER_MAX = 8       # full-width characters of the one word
SERIES_MAX = 14      # one screen row
SHOWS_MAX = 120      # letters that say what the picture has to show
# How well a shot matches `shows` before the answer may stand on it (studio.library's own score). 28 Dec 2026, 22 phrases
# against 7 clips: what the clips show scored 0.23 to 0.31, most over 0.26; of 143 things they do not show one passed 0.25.
SHOWS_MIN = 0.25
ASK_SEC = 2.6        # s the question stays on screen at least
LEAD = 0.8           # s the question is seen again before its answer comes
HOLD = 1.2           # s the answer stays at least
MOVE_DAYS = 14       # how far ahead a day is looked for when an answer has to move after its question
FULL = ("timeline", "report", "route", "quiz", "packing")  # recipes whose own drawing fills the place of the answer
HELD = ("single", "topline", "stack")                      # and the ways of setting words that do
NEXT = ("答えは次の動画で", "The answer is in the next one")
STATUSES = ("approved", "suggested", "retired")
GOES = ("scheduled", "queued", "planned", "posted")


# ---------- the questions ----------
def questions() -> list[dict]:
    from studio.wording import _stored

    return [dict(q) for q in _stored().get("asks") or [] if isinstance(q, dict) and q.get("id")]


def _one(qid: str) -> dict:
    q = next((q for q in questions() if q["id"] == qid), None)
    if not q:
        raise KeyError(f"there is no question {qid}")
    return q


def _clean(fields: dict) -> dict:
    """The words of one question, checked: short enough to draw, clean by the project's copy rules, one word as the answer."""
    from studio.wording import _assert_no_tells, fits_screen, width

    q = {k: re.sub(r"[^\S\n]+", " ", str(fields.get(k) or "")).strip() for k in ("ja", "en", "answerJa", "answerEn", "seriesJa", "seriesEn", "shows")}
    if not q["ja"] or not re.search(r"[?？]\s*$", q["ja"]) or (q["en"] and not re.search(r"[?？]\s*$", q["en"])):
        raise ValueError("the question: one short question that ends with a question mark")
    if not fits_screen(q["ja"]) or len(q["ja"].split("\n")) > 2:
        raise ValueError("the question is too long for the screen: at most 2 rows of 14 characters (28 letters)")
    if not q["answerJa"] or len(q["answerJa"].split()) != 1 or width(q["answerJa"]) > ANSWER_MAX or len(q["answerEn"].split()) > 1:
        raise ValueError(f"the answer: one word, at most {ANSWER_MAX} characters ({ANSWER_MAX * 2} letters)")
    if not q["seriesJa"] or "\n" in q["seriesJa"] or width(q["seriesJa"]) > SERIES_MAX or len(q["seriesEn"]) > SERIES_MAX * 2:
        raise ValueError(f"the series needs a name of at most {SERIES_MAX} characters ({SERIES_MAX * 2} letters)")
    if not 3 <= len(q["shows"]) <= SHOWS_MAX:
        raise ValueError("say what the picture has to show when the answer comes, for example: a mountain in clear weather")
    for k in ("ja", "en", "answerJa", "answerEn", "seriesJa", "seriesEn"):
        if q[k]:
            assert_copy(q[k])
    _assert_no_tells(q["ja"], q["en"])
    return q


def _id(ja: str) -> str:
    return "q" + hashlib.sha1(ja.replace("\n", "").strip().encode()).hexdigest()[:9]


def save_question(fields: dict, status: str = "approved", source: str = "owner") -> dict:
    """Add a question, or change one (fields.id). A person's own words are approved by being saved."""
    from studio.wording import _stored, _write

    if status not in STATUSES:
        raise ValueError(f"status: one of {', '.join(STATUSES)}")
    q, data = _clean(fields), _stored()
    rows = data.setdefault("asks", [])
    qid = str(fields.get("id") or "") or _id(q["ja"])
    was = next((r for r in rows if r.get("id") == qid), None)
    if was and not fields.get("id"):
        raise ValueError("this question is there already")
    if was and any(r["id"] == qid for r in ledger()):
        raise ValueError("a reel asks this question already, so its words stay as they are: write a new one")
    row = {"id": qid, **q, "status": status, "source": (was or {}).get("source") or source, "added": (was or {}).get("added") or time.strftime("%Y-%m-%d")}
    data["asks"] = [row if r is was else r for r in rows] if was else [*rows, row]
    _write(data)
    return row


def propose(fields: dict, by: str = "assistant") -> dict:
    """A question an assistant wrote: kept as suggested, so no reel can use it before a person says yes. A number in it has
    to be in the project's approved copy, as for its other suggestions."""
    from studio.research import approved_copy

    said = " ".join(str(fields.get(k) or "") for k in ("ja", "en", "answerJa", "answerEn", "seriesJa", "seriesEn"))
    numbers = lambda text: {n.rstrip(".,").replace(",", "") for n in re.findall(r"\d[\d,.]*", text)}  # noqa: E731  whole numbers: 20 is not in 1200
    if loose := sorted(numbers(said) - numbers("\n".join(t for _, t in approved_copy() if t))):
        raise ValueError(f"a number that is not in the approved copy: {', '.join(loose)}")
    return save_question({k: v for k, v in fields.items() if k != "id"}, "suggested", f"{by[:40]} suggestion")


def set_status(qid: str, status: str) -> dict:
    from studio.wording import _stored, _write

    if status not in STATUSES:
        raise ValueError(f"status: one of {', '.join(STATUSES)}")
    q, data = _one(qid), _stored()
    if status == "approved":
        _clean(q)  # the copy rules of today
    data["asks"] = [{**r, "status": status} if r.get("id") == qid else r for r in data["asks"]]
    _write(data)
    return {**q, "status": status}


# ---------- the ledger ----------
def _hook_end(reel: dict) -> float:
    return max([float(b.get("endSec") or 0) for b in reel.get("beats") or [] if b.get("kind") == "hook"] or [0.0])


def _end_start(reel: dict) -> float:
    return min([float(b.get("startSec") or 0) for b in reel.get("beats") or [] if b.get("kind") == "end"] or [0.0])


def _state() -> tuple[dict[str, dict], dict[str, str], dict[str, dict[str, dict]], set[str]]:
    """(reels by slug, review status by slug, {slug: {network: its earliest live row}}, reels that are not posted at all)."""
    from studio.posting import aware, posts
    from studio.projects import kept_projects
    from studio.review_actions import list_drafts

    reels = {p["slug"]: p for p in kept_projects() if p.get("slug")}
    said = {r["slug"].removeprefix("story-"): r["status"] for r in list_drafts()}
    rows: dict[str, dict[str, dict]] = {}
    off = set()
    for r in posts():
        if r["network"] == "all":
            if r["status"] == "skipped":
                off.add(r["slug"])
            continue
        if r["status"] not in GOES or not (at := aware(r["at"])):
            continue
        mine = rows.setdefault(r["slug"], {})
        if r["network"] not in mine or at < mine[r["network"]]["when"]:
            mine[r["network"]] = {"when": at, "id": r["id"], "status": r["status"]}
    return reels, said, rows, off


def ledger() -> list[dict]:
    """Every question a reel asks, the first booked first: {slug, id, ja, en, …, asked, state, answer, answerState, early}.
    state: "open" (its reel still waits for a yes), "owed" (approved, booked or out, and no reel answers it),
    "answered", "closed" (its reel was rejected or is not posted). early: networks where the answer would come first."""
    reels, said, rows, off = _state()

    def out(slug: str) -> bool:
        return any(r["status"] == "posted" for r in rows.get(slug, {}).values())

    def gone(slug: str) -> bool:
        return slug not in reels or ((said.get(slug) == "rejected" or slug in off) and not out(slug))

    answers: dict[str, str] = {}
    for slug, p in sorted(reels.items(), key=lambda kv: (not out(kv[0]), kv[1].get("made_at") or "", kv[0])):
        a = p.get("answer") or {}
        if a.get("of") and not gone(slug):
            answers.setdefault(a["of"], slug)
    led = []
    for slug, p in reels.items():
        q = p.get("ask") or {}
        if not q.get("id"):
            continue
        mine, by = rows.get(slug, {}), answers.get(slug)
        theirs = rows.get(by, {}) if by else {}
        state = ("closed" if gone(slug) else "answered" if by
                 else "owed" if mine or said.get(slug) in ("approved", "scheduled", "posted") else "open")
        first = min((r["when"] for r in mine.values()), default=None)
        led.append({**{k: q.get(k, "") for k in ("id", "ja", "en", "seriesJa", "seriesEn")}, "slug": slug, "state": state,
                    "asked": first.isoformat(timespec="minutes") if first else None, "answer": by,
                    "answerState": (("posted" if out(by) else "booked" if theirs else said.get(by) or "draft") if by else None),
                    "early": sorted(n for n, r in theirs.items() if n in mine and r["when"] <= mine[n]["when"] and r["status"] != "posted") if state == "answered" else [],
                    "_made": p.get("made_at") or ""})
    led.sort(key=lambda r: (r["asked"] is None, datetime.fromisoformat(r["asked"]).timestamp() if r["asked"] else 0, r["_made"], r["slug"]))
    return [{k: v for k, v in r.items() if k != "_made"} for r in led]


def listing() -> dict:
    """What the Questions page and the tools show: the questions with where each is used, and the ledger."""
    led = ledger()
    used = {r["id"]: r["slug"] for r in led if r["state"] != "closed"}
    return {"questions": [{**q, "in": used.get(q["id"])} for q in questions()], "ledger": led,
            "owed": sum(r["state"] == "owed" for r in led), "free": len(free(led)), "next": {"ja": NEXT[0], "en": NEXT[1]}}


def free(led: list[dict] | None = None) -> list[dict]:
    """Approved questions no reel asks: each is asked once."""
    used = {r["id"] for r in (ledger() if led is None else led) if r["state"] != "closed"}
    return [q for q in questions() if q.get("status") == "approved" and q["id"] not in used and not problems(q["ja"]) and not problems(q.get("en", ""))]


# ---------- on a reel ----------
def _reel(slug: str) -> dict:
    from studio.ai import locked
    from studio.projects import load

    reel = load(slug)
    if not reel:
        raise KeyError(f"{slug} has no project file")
    if not reel.get("shots"):
        raise ValueError(f"{slug} is made of drawn scenes: only a reel made of footage can ask or answer")
    if locked(slug):
        raise ValueError(f"{slug} is approved, booked or already out, so its words stay as they are")
    return reel


def shot_match(reel: dict, shows: str) -> list[float | None]:
    """How well each shot of the reel shows `shows` (None: the library does not know the clip)."""
    from studio.library import _base_items, text_embedding
    from studio.reels import resolve

    embs, want = {str(i["path"]).lower(): e for i, e in _base_items()}, text_embedding(shows)
    out = []
    for s in reel["shots"]:
        try:
            e = embs.get(str(resolve(s["src"])).lower())
        except FileNotFoundError:
            e = None
        out.append(round(float(e @ want), 3) if e is not None else None)
    return out


def places(reel: dict) -> list[tuple[int, float]]:
    """The shots an answer may stand on, as (shot, second it comes): after the headline, with the question seen for LEAD
    first, and HOLD left before the end card. Empty when the reel has no room for one."""
    from studio.staging import staging

    st = staging(reel)
    if st.get("recipe") in FULL or st.get("look") == "split" or reel.get("textMode") in HELD:
        return []
    lo, hi, t, out = _hook_end(reel) + LEAD, _end_start(reel) - HOLD, 0.0, []
    for k, s in enumerate(reel["shots"]):
        at, t = max(t, lo), t + float(s["sec"])
        if at <= hi and t - at >= HOLD / 2:
            out.append((k, round(at, 2)))
    return out


def give(slug: str, qid: str) -> dict:
    """The reel ends on this question."""
    from studio.projects import save

    reel, q = _reel(slug), _one(qid)
    if q["status"] != "approved":
        raise ValueError("this question still waits for a yes (Make › Words › Questions)")
    if (reel.get("ask") or {}).get("id") == qid:
        return reel["ask"]
    if qid not in {x["id"] for x in free()}:
        raise ValueError("another reel asks this question already: each is asked once")
    reel["ask"] = {k: q.get(k, "") for k in ("id", "ja", "en", "seriesJa", "seriesEn")}
    save(reel)
    return reel["ask"]


def answer(slug: str, of: str, anyway: bool = False) -> dict:
    """The reel answers the question `of` asks, over its shot that shows it. anyway: a person looked and says it does."""
    from studio.projects import save

    reel = _reel(slug)
    row = next((r for r in ledger() if r["slug"] == of and r["state"] != "closed"), None)
    if not row:
        raise ValueError(f"{of} asks no question that waits for an answer")
    if slug == of:
        raise ValueError("a reel does not answer its own question: another reel does")
    if row["answer"] not in (None, slug):
        raise ValueError(f"{row['answer']} answers that question already: each is answered once")
    room = places(reel)
    if not room:
        raise ValueError(f"{slug} has no room for an answer: its headline or its own drawing fills the screen the whole way")
    q = _one(row["id"])
    match = shot_match(reel, q["shows"])
    k, at = max(room, key=lambda p: match[p[0]] if match[p[0]] is not None else -1.0)
    if not anyway and (match[k] is None or match[k] < SHOWS_MIN):
        raise ValueError(f"no shot of {slug} seems to show \"{q['shows']}\". Watch it: if one does, use it anyway")
    reel["answer"] = {**{x: q.get(x, "") for x in ("id", "ja", "en", "answerJa", "answerEn", "seriesJa", "seriesEn")}, "of": of, "src": reel["shots"][k]["src"]}
    save(reel)
    return {**reel["answer"], "at": at, "match": match[k]}


def take_off(slug: str, what: str = "ask") -> dict:
    from studio.projects import save

    if what not in ("ask", "answer"):
        raise ValueError("what: ask or answer")
    reel = _reel(slug)
    if reel.pop(what, None):
        save(reel)
    return {"slug": slug, "off": what}


def for_run(slug: str) -> dict:
    """A new reel of a run that asks: it answers the first question that waits and that its footage shows, and ends on a
    question of its own that its footage does not already answer. Says what it did, or why it could do neither."""
    from studio.projects import load

    done: dict = {}
    for row in ledger():
        if row["state"] in ("open", "owed") and row["slug"] != slug:
            try:
                answer(slug, row["slug"])
                done["answers"] = row["slug"]
                break
            except (ValueError, KeyError):
                continue
    left = free()
    for q in left:
        seen = [m for m in shot_match(load(slug), q["shows"]) if m is not None]
        if not seen or max(seen) < SHOWS_MIN:
            give(slug, q["id"])
            done["asks"] = q["id"]
            break
    if "asks" not in done:
        done["why"] = "its footage already shows the answers" if left else "no approved question is left: add one in Make › Words › Questions"
    return done


def could_answer(of: str, most: int = 6) -> list[dict]:
    """The reels waiting in Review that show the answer to a question, the clearest first."""
    row = next((r for r in ledger() if r["slug"] == of and r["state"] in ("open", "owed")), None)
    if not row:
        return []
    shows, (reels, said, _, off), out = _one(row["id"])["shows"], _state(), []
    for slug, p in reels.items():
        if slug == of or said.get(slug, "draft") not in ("draft", "rendered") or slug in off or not p.get("shots") or p.get("answer"):
            continue
        room, match = places(p), shot_match(p, shows)
        best = max([match[k] for k, _ in room if match[k] is not None] or [0.0])
        if best >= SHOWS_MIN:
            out.append({"slug": slug, "match": best})
    return sorted(out, key=lambda x: -x["match"])[:most]


# ---------- in the video and under the post ----------
def mark(reel: dict) -> dict | None:
    """What a render says of a reel's question and answer, to tell whether the video holds the ones it has now."""
    q, a = reel.get("ask") or {}, reel.get("answer") or {}
    return {"ask": q.get("id"), "answer": [a["of"], a.get("answerJa"), a.get("src")] if a.get("of") else None} if q.get("id") or a.get("of") else None


def on_screen(reel: dict, beats: list[dict]) -> tuple[list[dict], dict | None]:
    """The beats, with the end card early enough to read the question, and what src/Story.tsx draws ("series")."""
    q, a = reel.get("ask") or {}, reel.get("answer") or {}
    series: dict = {}
    if a.get("of"):
        spot = next(((k, at) for k, at in places(reel) if reel["shots"][k]["src"] == a.get("src")), None)
        if not spot:
            raise RuntimeError(f"{reel['slug']}: the shot that shows the answer is not in the reel any more, or has no room. Choose the answer again, or take it off")
        series["answer"] = {**{k: a.get(k, "") for k in ("ja", "en", "seriesJa", "seriesEn", "answerJa", "answerEn")},
                            "from": round(_hook_end(reel), 2), "at": spot[1], "to": round(_end_start(reel), 2)}
    if q.get("id"):
        series["ask"] = {**{k: q.get(k, "") for k in ("ja", "en", "seriesJa", "seriesEn")}, "nextJa": NEXT[0], "nextEn": NEXT[1]}
        said = max([float(b["endSec"]) for b in beats if b.get("kind") != "end"] or [0.0])
        beats = [{**b, "startSec": round(max(min(float(b["startSec"]), float(b["endSec"]) - ASK_SEC), min(said, float(b["startSec"]))), 2)}
                 if b.get("kind") == "end" else b for b in beats]
    return beats, series or None


def with_question(text: str, channel: str, reel: dict) -> str:
    """The post with the reel's question at its end, where people can answer it ("question" in shared/channels.json or a
    plugin's plugin.json); unchanged elsewhere."""
    q = reel.get("ask") or {}
    if not q.get("id") or not text.strip() or q["ja"].replace("\n", "") in text:
        return text
    from studio.shotwords import has_ja

    return networks.with_line(text, channel, f"{q['ja'].replace(chr(10), '')}\n{NEXT[0 if has_ja(q['ja']) else 1]}", "question")


# ---------- when the question's reel goes or moves ----------
def after_gone(slug: str) -> list[str]:
    """The question's reel was rejected or is not posted: nobody will see the question, so its answer comes off the reel
    that has it. An approved one stays as it is (a person decides: Today says so). Returns the reels to make again."""
    from studio.ai import locked
    from studio.projects import kept_projects

    if not any(r["slug"] == slug and r["state"] == "closed" for r in ledger()):
        return []
    again = []
    for p in kept_projects():
        if (p.get("answer") or {}).get("of") == slug and not locked(p["slug"]):
            take_off(p["slug"], "answer")
            again.append(p["slug"])
    return again


def stray() -> list[dict]:
    """Approved or booked reels that answer a question nobody will see: {slug, of}."""
    closed = {r["slug"] for r in ledger() if r["state"] == "closed"}
    reels, said, _, off = _state()
    return [{"slug": s, "of": p["answer"]["of"]} for s, p in reels.items()
            if (p.get("answer") or {}).get("of") and (p["answer"]["of"] in closed or p["answer"]["of"] not in reels) and said.get(s) != "rejected" and s not in off]


def follow_move(post_id: int) -> dict | None:
    """The question's booking moved: where the answer would now come first on that network, the studio's own booking of it
    goes to the first free day after. A booking the network itself holds is left, and Today says so."""
    from studio import posting

    row = next((r for r in posting.posts() if r["id"] == post_id), None)
    pair = next((r for r in ledger() if row and r["slug"] == row["slug"] and row["network"] in r["early"]), None)
    if not pair:
        return None
    theirs = min((r for r in posting.posts() if r["slug"] == pair["answer"] and r["network"] == row["network"] and r["status"] in ("queued", "planned")),
                 key=lambda r: r["at"], default=None)
    if not theirs:
        return None
    asked, hour = posting.aware(row["at"]), posting.aware(theirs["at"])
    for day in range(1, MOVE_DAYS + 1):
        when = asked + timedelta(days=day)
        at = when.replace(hour=hour.astimezone(when.tzinfo).hour, minute=hour.astimezone(when.tzinfo).minute)
        try:
            return {"slug": pair["answer"], "network": row["network"], "at": posting.move(theirs["id"], at.isoformat(timespec="minutes"))}
        except ValueError:
            continue  # that day has a post already
    return None


def must_follow() -> dict[str, str]:
    """{the reel that answers: the reel that asks}, for the planner: the answer goes out after the question."""
    return {r["answer"]: r["slug"] for r in ledger() if r["state"] == "answered"}


def handle(req: dict) -> object:
    act = req.get("action")
    slug, of = str(req.get("slug") or ""), str(req.get("of") or "")
    if not act:
        return {**listing(), "stray": stray()}
    if act == "could":
        return {"of": of, "reels": could_answer(of)}
    if act == "save":
        return save_question(req.get("question") or {})
    if act == "propose":
        return propose(req.get("question") or {}, str(req.get("by") or "assistant"))
    if act == "status":
        return set_status(str(req.get("id") or ""), str(req.get("status") or ""))
    if act == "ask":
        return give(slug, str(req.get("id") or ""))
    if act == "answer":
        return answer(slug, of, bool(req.get("anyway")))
    if act == "off":
        return take_off(slug, str(req.get("what") or "ask"))
    if act == "gone":
        return {"again": after_gone(slug)}
    if act == "moved":
        return follow_move(int(req.get("id") or 0))
    raise ValueError(f"asks: unknown action {act}")
