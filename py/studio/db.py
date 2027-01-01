"""
FILE: py/studio/db.py
PURPOSE: SQLite catalog of source media, shots, spend, and review drafts.
OVERVIEW: One file on the data disk. Sources are rows, never rewritten.
DEPENDENCIES: studio.config
USAGE: with connect() as con
NOTES: sha256 is stored once. Re-ingest skips a file whose size and mtime match. Tables live in SCHEMA, later columns in
       LATER_COLUMNS, anything else in MIGRATIONS (numbered, PRAGMA user_version).
       Not in WAL mode, on purpose (20 Dec 2026): SQLite 3.7.0 to 3.51.2 can corrupt a WAL database when two connections
       write or checkpoint at the same instant (sqlite.org/wal.html, the WAL-reset bug; fixed in 3.51.3, 3.50.7 and
       3.44.6). The studio writes from several processes and its pinned Python 3.13 carries SQLite 3.50.4. Look again
       when `python -c "import sqlite3; print(sqlite3.sqlite_version)"` prints a fixed one.
"""
from __future__ import annotations

import sqlite3
from contextlib import contextmanager

from studio.config import DATA, ensure_dirs

SCHEMA = """
CREATE TABLE IF NOT EXISTS assets (
  id INTEGER PRIMARY KEY,
  path TEXT UNIQUE NOT NULL,
  kind TEXT NOT NULL,
  size INTEGER,
  mtime REAL,
  sha256 TEXT,
  captured_at TEXT,
  lat REAL,
  lon REAL,
  near_ranch INTEGER,
  device TEXT,
  width INTEGER,
  height INTEGER,
  fps REAL,
  duration REAL,
  codec TEXT,
  proxy_path TEXT
);
CREATE TABLE IF NOT EXISTS telemetry (
  id INTEGER PRIMARY KEY,
  asset_id INTEGER NOT NULL,
  t REAL,
  lat REAL,
  lon REAL,
  rel_alt REAL
);
-- A flight log is read by its asset for every log on every ingest (gps.join_srt): 244 logs took 983 ms without this, 18 with it.
CREATE INDEX IF NOT EXISTS telemetry_asset ON telemetry(asset_id);
CREATE TABLE IF NOT EXISTS shots (
  id INTEGER PRIMARY KEY,
  asset_id INTEGER NOT NULL,
  start_s REAL NOT NULL,
  end_s REAL NOT NULL,
  sharpness REAL,
  motion REAL,
  exposure REAL,
  face INTEGER,
  embedding_path TEXT,
  tags_json TEXT,
  quality REAL,
  keyframes TEXT,
  UNIQUE(asset_id, start_s, end_s)
);
CREATE TABLE IF NOT EXISTS spend (
  id INTEGER PRIMARY KEY,
  ts TEXT NOT NULL,
  model TEXT,
  purpose TEXT,
  usd REAL NOT NULL,
  tokens_in INTEGER,
  tokens_out INTEGER,
  note TEXT
);
CREATE TABLE IF NOT EXISTS drafts (
  id INTEGER PRIMARY KEY,
  slug TEXT UNIQUE NOT NULL,
  recipe TEXT,
  edl_json TEXT,
  status TEXT NOT NULL,
  notes TEXT,
  cost REAL,
  faces INTEGER,
  consent INTEGER DEFAULT 0,
  render_natural TEXT,
  render_scored TEXT,
  cover TEXT,
  caption_txt TEXT,
  created_at TEXT
);
-- Why a person sent a reel back (review queue, 24 Nov): one row per rejection, kept when the draft is made again,
-- so Check can count reasons and learning can tell weak hooks from wrong clips (review_actions.REASONS).
CREATE TABLE IF NOT EXISTS rejections (
  id INTEGER PRIMARY KEY,
  slug TEXT NOT NULL,
  reason TEXT,
  note TEXT,
  look TEXT,
  at TEXT NOT NULL
);
-- Every booking and post, one row per reel and network (studio.posting). It was also created, with looser columns, by
-- studio.activity and studio.ai until 20 Dec 2026: on a new install whichever ran first decided the table.
CREATE TABLE IF NOT EXISTS posts (
  id INTEGER PRIMARY KEY,
  slug TEXT NOT NULL,
  network TEXT NOT NULL,
  status TEXT NOT NULL,          -- one of POST_STATUSES
  at TEXT,                       -- planned or scheduled time (ISO with its offset), or when it went out
  remote_id TEXT,
  url TEXT,
  note TEXT,
  created TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
  seen_at TEXT                   -- when the post was seen live on the network (studio.live); empty = not confirmed yet
);
CREATE INDEX IF NOT EXISTS posts_slug ON posts(slug, network);
"""

# Every state a post may have. The migration below makes the database refuse any other, so a typo is an error, not a new state.
POST_STATUSES = ("planned", "scheduled", "queued", "posted", "missing", "failed", "replaced", "dropped", "skipped")


def catalog_path():
    ensure_dirs()
    return DATA / "catalog" / "catalog.sqlite"


# Columns added after a catalog was first made: (table, column, type). Added in place, never dropped.
LATER_COLUMNS = [("spend", "provider", "TEXT"), ("spend", "slug", "TEXT"), ("assets", "camera", "TEXT"),
                 # A paid AI call made by a backup service: the service first asked, and why it was passed over (ai.charge).
                 ("spend", "fell_back_from", "TEXT"), ("spend", "fallback_reason", "TEXT"),
                 # A position estimated from a GPS file filmed close in time (studio.gps.estimate); never a real one.
                 ("assets", "est_lat", "REAL"), ("assets", "est_lon", "REAL"), ("assets", "est_from", "INTEGER"),
                 ("assets", "est_gap_min", "INTEGER"),
                 ("posts", "seen_at", "TEXT"),
                 # 1 = a person chose this Story and its time. The note says so while it waits; a send writes over the note (posting.claim).
                 ("posts", "chosen", "INTEGER"),
                 # 3 = this Story goes out in three parts: teaser, reel, close (studio.story_three). Empty = the reel alone.
                 ("posts", "parts", "INTEGER")]


def _post_status_guard(con: sqlite3.Connection) -> None:
    """1: posts.status is one of POST_STATUSES. Triggers, not a CHECK: SQLite can only add a CHECK by rebuilding the table."""
    known = ", ".join(f"'{s}'" for s in POST_STATUSES)
    for name, when in (("posts_status_new", "INSERT"), ("posts_status_set", "UPDATE OF status")):
        con.execute(f"DROP TRIGGER IF EXISTS {name}")
        con.execute(f"CREATE TRIGGER {name} BEFORE {when} ON posts WHEN NEW.status NOT IN ({known}) "
                    "BEGIN SELECT RAISE(ABORT, 'posts.status: not a known state'); END")


def _photo_file_times(con: sqlite3.Connection) -> None:
    """2: a photo with no EXIF time from a Google Photos import got its file time, which is UTC, written like an EXIF time
    ("+00:00"). It says Z now, so media.taken can tell the two apart."""
    from datetime import datetime, timezone

    for row_id, at, mtime in con.execute("SELECT id, captured_at, mtime FROM assets WHERE kind = 'photo' AND captured_at LIKE '%+00:00'").fetchall():
        if mtime and at == datetime.fromtimestamp(mtime, timezone.utc).isoformat(timespec="seconds"):
            con.execute("UPDATE assets SET captured_at = ? WHERE id = ?", (at.removesuffix("+00:00") + "Z", row_id))


# Changes a new column cannot express, in order: (number, what to run). PRAGMA user_version holds the last one a catalog
# has had. Add to the end with the next number; never edit or renumber one that has shipped.
MIGRATIONS = [(1, _post_status_guard), (2, _photo_file_times)]


def _migrate(con: sqlite3.Connection) -> None:
    for table, column, kind in LATER_COLUMNS:
        have = {r[1] for r in con.execute(f"PRAGMA table_info({table})")}
        if column not in have:
            con.execute(f"ALTER TABLE {table} ADD COLUMN {column} {kind}")
            con.commit()
    if con.execute("PRAGMA user_version").fetchone()[0] >= MIGRATIONS[-1][0]:
        return
    # One process at a time, each change whole or not at all: the write lock is taken first, then the number is read again
    # (another process may have just done it).
    con.execute("BEGIN IMMEDIATE")
    try:
        have = con.execute("PRAGMA user_version").fetchone()[0]
        for number, change in MIGRATIONS:
            if number > have:
                change(con)
                con.execute(f"PRAGMA user_version = {number}")
        con.execute("COMMIT")
    except BaseException:
        con.execute("ROLLBACK")
        raise


@contextmanager
def connect():
    con = sqlite3.connect(catalog_path(), timeout=120)
    con.row_factory = sqlite3.Row
    con.executescript(SCHEMA)
    _migrate(con)
    try:
        yield con
        con.commit()
    finally:
        con.close()


@contextmanager
def connect_autocommit():
    """One statement at a time, so a long ingest does not lock review."""
    con = sqlite3.connect(catalog_path(), timeout=120, isolation_level=None)
    con.row_factory = sqlite3.Row
    con.executescript(SCHEMA)
    _migrate(con)
    try:
        yield con
    finally:
        con.close()


def spent_today(con: sqlite3.Connection) -> float:
    row = con.execute(
        "SELECT COALESCE(SUM(usd), 0) AS s FROM spend WHERE ts LIKE strftime('%Y-%m-%d', 'now', 'localtime') || '%'"
    ).fetchone()
    return float(row["s"])
