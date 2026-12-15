"""
OVERVIEW: A closer look at each clip on your own vision model (BL-246, opt-in, off by default). CLIP tags say roughly
          what a clip shows; it cannot read a sign, tell what happens in it, or see dawn from dusk. When this project
          turns it on and has its own vision model (Settings › General & AI: STUDIO_LLM_BASE_URL + STUDIO_LLM_VISION_MODEL,
          e.g. Ollama), each clip's three keyframes go to that model once, after tagging, for: the words in the picture,
          what happens, and the time of day. Never to a paid service: no own model, no look. The answers feed the
          Library search (a clip whose sign says "rental" is found by "rental") and the time-of-day mark.
DEPENDENCIES: studio.ai (vision_json), studio.config (own_llm, DATA), studio.db (connect)
NAMED EXPORTS: settings, save_settings, status, look, run, after_tagging, seen_of, SCHEMA, main
PHASE: after every tagging of new footage: Make › Footage › scan (python -m studio library --look), the folder watch
       (sources watch) and Google Photos picks (studio.gphotos), through after_tagging; GET/POST /api/eyes, POST /api/eyes/run; MCP closer_look, closer_look_run
"""
from __future__ import annotations

import json
import sys
from datetime import datetime
from pathlib import Path

from studio.config import DATA, own_llm
from studio.db import connect

SETTINGS = DATA / "eyes.json"
DEFAULTS = {"on": False, "perRun": 40}
TODS = ("dawn", "day", "dusk", "night", "unknown")
TABLE = """
CREATE TABLE IF NOT EXISTS seen (
  asset_id INTEGER PRIMARY KEY,
  words TEXT,
  happens TEXT,
  tod TEXT,
  model TEXT,
  at TEXT,
  failed INTEGER DEFAULT 0
);
"""
TRIES = 2  # a clip the model gave no answer for twice is marked and left (a thinking model can talk past any limit)
# The reply's shape, sent to the model as a JSON Schema (openai_chat.json_formats: json_schema first).
SCHEMA = {"type": "object", "additionalProperties": False, "required": ["words", "happens", "time_of_day"], "properties": {
    "words": {"type": "string", "description": "Words readable in the pictures (signs, screens, labels), as written; empty if none."},
    "happens": {"type": "string", "description": "What happens in the pictures, one plain sentence of at most 20 words."},
    "time_of_day": {"type": "string", "enum": list(TODS)},
}}
SYSTEM = ("You describe a photo or a short video clip from its frames. Report only what is visible. Copy words "
          "exactly as written; do not translate or guess unreadable text. Describe what happens in one plain sentence, "
          "no adjectives about beauty or mood. Time of day from the light: dawn, day, dusk, night, or unknown.")


class EyesError(ValueError):
    pass


def settings() -> dict:
    try:
        got = json.loads(SETTINGS.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        got = {}
    return {"on": bool(got.get("on", DEFAULTS["on"])), "perRun": int(got.get("perRun", DEFAULTS["perRun"]))}


def save_settings(change: dict) -> dict:
    cur = settings()
    if "on" in change:
        if not isinstance(change["on"], bool):
            raise EyesError("on: true or false")
        if change["on"] and not own_llm(vision=True):
            raise EyesError("Add your own vision model first (Settings › General & AI: your model server's address and a model that "
                            "reads pictures, e.g. Ollama with qwen2.5vl or gemma). This look never uses a paid service.")
        cur["on"] = change["on"]
    if "perRun" in change:
        try:
            n = int(change["perRun"])
        except (TypeError, ValueError):
            raise EyesError("perRun: clips per run, 1 to 500") from None
        if not 1 <= n <= 500:
            raise EyesError("perRun: clips per run, 1 to 500")
        cur["perRun"] = n
    SETTINGS.parent.mkdir(parents=True, exist_ok=True)
    SETTINGS.write_text(json.dumps(cur, indent=1), encoding="utf-8")
    return status()


def _todo(con, limit: int) -> list[dict]:
    """Catalogued clips with keyframes and no look yet, newest first."""
    con.executescript(TABLE)
    rows = con.execute(
        """SELECT a.id, a.path, l.thumbs FROM assets a JOIN library l ON l.asset_id = a.id
           WHERE l.thumbs IS NOT NULL AND a.id NOT IN (SELECT asset_id FROM seen WHERE failed = 0 OR failed >= ?)
           ORDER BY COALESCE(a.captured_at, l.event_date, '') DESC LIMIT ?""", (TRIES, limit)).fetchall()
    return [dict(r) for r in rows]


def status() -> dict:
    """{on, perRun, model (or None), looked, left}: the settings and how far the look has got."""
    s = settings()
    own = own_llm(vision=True)
    with connect() as con:
        con.executescript(TABLE)
        looked = con.execute("SELECT COUNT(*) FROM seen WHERE failed = 0").fetchone()[0]
        gave_up = con.execute("SELECT COUNT(*) FROM seen WHERE failed >= ?", (TRIES,)).fetchone()[0]
        try:
            total = con.execute("SELECT COUNT(*) FROM library WHERE thumbs IS NOT NULL").fetchone()[0]
        except Exception:  # noqa: BLE001 - no library table yet
            total = 0
    return {**s, "model": own["model"] if own else None, "looked": looked, "noAnswer": gave_up, "left": max(0, total - looked - gave_up)}


def look(frames: list[Path], asset_id: int) -> dict:
    """One clip's look: {words, happens, tod} from its keyframes, on the project's own vision model only."""
    from studio import ai

    if not own_llm(vision=True):
        raise EyesError("No own vision model is set: the look never uses a paid service.")
    pics = [Path(f) for f in frames if Path(f).exists()][:3]
    if not pics:
        raise EyesError(f"clip {asset_id} has no keyframes on disk")
    # The prompt says how many pictures there are: told "three frames" for one photo, a thinking model deliberated past
    # 3,000 tokens and never answered (gemma 4, 2 Dec); told "one photo", 787.
    ask = "One photo. Reply as JSON." if len(pics) == 1 else f"{len(pics)} frames of one video clip, in order. Reply as JSON."
    got = ai.vision_json(pics, SYSTEM, ask, f"asset-{asset_id}",
                         purpose="footage-look", max_tokens=3000, schema=SCHEMA)  # room for a thinking model (gemma 4 spends ~400 before it answers)
    tod = str(got.get("time_of_day") or "unknown").lower()
    return {"words": str(got.get("words") or "").strip()[:300], "happens": str(got.get("happens") or "").strip()[:300],
            "tod": tod if tod in TODS else "unknown"}


def run(limit: int | None = None, look_fn=look) -> dict:
    """Look at up to `limit` (the setting's perRun) clips not looked at yet; off or no own model: nothing. A clip whose
    look fails is skipped this run and tried again on the next. A dawn, dusk or night answer becomes the clip's
    time-of-day mark (it was darkness and tags only)."""
    s = settings()
    if not s["on"]:
        return {"looked": 0, "skipped": "off"}
    own = own_llm(vision=True)
    if not own:
        return {"looked": 0, "skipped": "no own vision model"}
    with connect() as con:
        todo = _todo(con, int(limit or s["perRun"]))
    done = failed = 0
    for i, row in enumerate(todo, 1):
        print(f"PROGRESS {i}/{len(todo)} looking at {Path(row['path']).name}", flush=True)
        try:
            seen = look_fn([Path(p) for p in json.loads(row["thumbs"] or "[]")], row["id"])
        except Exception as err:  # noqa: BLE001 - one clip's failure does not stop the run; it is tried once more later
            failed += 1
            print(f"look: {Path(row['path']).name}: {str(err)[:200]}", file=sys.stderr)
            with connect() as con:
                con.execute("""INSERT INTO seen (asset_id, model, at, failed) VALUES (?, ?, ?, 1)
                               ON CONFLICT(asset_id) DO UPDATE SET failed = failed + 1, at = excluded.at""",
                            (row["id"], own["model"], datetime.now().isoformat(timespec="seconds")))
            continue
        with connect() as con:
            con.execute("INSERT OR REPLACE INTO seen (asset_id, words, happens, tod, model, at, failed) VALUES (?, ?, ?, ?, ?, ?, 0)",
                        (row["id"], seen["words"], seen["happens"], seen["tod"], own["model"], datetime.now().isoformat(timespec="seconds")))
            if seen["tod"] in ("dawn", "dusk", "night"):
                con.execute("UPDATE library SET tod = ? WHERE asset_id = ?", (seen["tod"], row["id"]))
        done += 1
    return {"looked": done, "failed": failed, "left": status()["left"]}


def after_tagging(stage: str, look_fn=look) -> dict | None:
    """The closer look in the same job as the tagging, for every path that tags new footage (the folder watch, Google
    Photos picks). Off: nothing is called and nothing is printed; on: the job shows one more stage, `stage` ("4/4")."""
    if not settings()["on"]:
        return None
    print(f"STAGE {stage} a closer look on your own vision model", flush=True)
    return run(look_fn=look_fn)


def seen_of() -> dict[int, dict]:
    """Every look so far, by asset id (studio.library.items adds it to each clip)."""
    try:
        with connect() as con:
            con.executescript(TABLE)
            return {r["asset_id"]: {"words": r["words"] or "", "happens": r["happens"] or "", "tod": r["tod"]}
                    for r in con.execute("SELECT asset_id, words, happens, tod FROM seen WHERE failed = 0")}
    except Exception:  # noqa: BLE001 - no catalog yet
        return {}


def main(argv: list[str]) -> int:
    """python -m studio.eyes status|save, JSON on stdin for save (server/review.mjs pyJson)."""
    action = argv[0] if argv else "status"
    req = json.loads(sys.stdin.read() or "{}") if action == "save" else {}
    try:
        out = status() if action == "status" else save_settings(req) if action == "save" else None
        if out is None:
            raise EyesError(f"unknown action {action}")
    except EyesError as e:
        print(json.dumps({"error": str(e)}, ensure_ascii=False))
        return 1
    print(json.dumps(out, ensure_ascii=False))
    return 0


if __name__ == "__main__":
    raise SystemExit(main(sys.argv[1:]))
