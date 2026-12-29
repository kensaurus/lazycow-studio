/**
 * FILE: server/recovery.mjs
 * PURPOSE: The rules by which the studio helps itself: which failure is worth a second try, when to leave something
 *          alone for longer, and when there is nothing to do. No timers and no processes here, so each rule is tested alone.
 * OVERVIEW: passingFailure(code, lines): a render that failed on a passing trouble (the drawing program or ffmpeg ended,
 *             memory, a drive that did not answer) and not on a rule of the reel itself.
 *           resumable(entry): may a render the last stop interrupted be started again, or did it go down with the studio
 *             each time.
 *           dueGate(): is there anything new for a "send what is due" run, or would it find what the last one found.
 *           dueNow(posts, retryAfter): has the time of a post come, or did its sender stop half way.
 *           waitLonger(): a thing that keeps failing is tried after 1, 2, 4 ... hours instead of every hour.
 *           silentFor(job): how long nothing was heard from a running job.
 *           writeWhole(file, text): a file is replaced in one step, so a power cut leaves the old one, never half of one.
 *           shorterLog(file, drop): the job history without the lines that say nothing; they stay in a file beside it.
 * USAGE: import { dueGate, passingFailure, waitLonger } from "./recovery.mjs";
 */
import { appendFileSync, mkdirSync, readFileSync, renameSync, statSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";

const HOUR = 3600e3;

/* What was seen in the job history, 14 Nov to 28 Dec 2026: "rendering failed for ... see raw_9x16.log" (the same plan
   rendered on the next try), ffmpeg's TimeoutExpired on a file in Google Drive, and the usual words of a computer that is
   short of something for a moment. */
const PASSING = /rendering failed for|remotion failed for|TimeoutExpired|timed out|MemoryError|Cannot allocate memory|ENOMEM|EAGAIN|EBUSY|ECONNRESET|WinError (?:32|33|1450|1455)\b|Errno (?:5|11|12|16|35|1005\d|1006\d)\b|could not reach|temporarily unavailable|nothing was heard from it/i;
/* A rule of the reel, its words or the disk: the same again on every try, and a person has to change something. */
const LASTING = /ValueError|AssertionError|KeyError|TypeError|ShotError|FileNotFoundError|ModuleNotFoundError|SyntaxError|fact guard|No space left|ENOSPC|WinError 112|too many photos|outside \d+-\d+ s/i;

/** @param {number|null} code the exit code; null when a signal ended it @param {string[]} lines the last things it said */
export function passingFailure(code, lines = []) {
  const said = lines.slice(-6).join("\n");
  if (LASTING.test(said)) return false;
  // Ended from outside: a signal, or Windows' own crash codes (0xC0000005 and the like).
  return code === null || code === 137 || code === 139 || code > 0x7fffffff || PASSING.test(said);
}

/** Interrupted this many times while it ran: it may be what stops the studio, so a person decides. */
export const MOST_STARTS = 3;
/** @param {{ starts?: number }} entry a line of renders/queue.json */
export const resumable = (entry) => (Number(entry?.starts) || 0) < MOST_STARTS;

/**
 * "Send what is due" (python -m studio publish --due) looked at another project every 5 minutes and found nothing
 * 15,635 times in six weeks. A run is needed only when the catalog changed since the last one began, when something it
 * named has come due, or when the last look is an hour old (a changed clock, a rule that counts hours).
 */
export function dueGate({ mostMs = HOUR } = {}) {
  const last = new Map();
  return {
    /** @param {string} key @param {string|number} stamp what the catalog looks like now */
    needed(key, stamp, now = Date.now()) {
      const l = last.get(key);
      return !l || l.stamp !== stamp || now >= l.next || now - l.at >= mostMs || now < l.at;
    },
    /** After a run that began when the catalog was `stamp`: next = the time it named, or null when nothing waits. */
    ran(key, stamp, next, now = Date.now()) {
      const t = next ? Date.parse(next) : NaN;
      last.set(key, { stamp, at: now, next: Number.isFinite(t) ? t : Infinity });
    },
    forget(key) { last.delete(key); },
  };
}

/** A post being handed over says so in its note, "sending since ..." or "publishing since ..." (py/studio/posting.py
 *  SEND_NOTE): since when (ms), or NaN. After SEND_STALE_MS its sender must be gone. */
export const SEND_STALE_MS = 30 * 60e3;
export const sendingSince = (note) => Date.parse(/^(?:sending|publishing) since (\S+)$/.exec(String(note || ""))?.[1] ?? "");

/** Is there anything for "send what is due" among these posts: one whose time (or next try) has come, or one whose sender
 *  is gone. The second kind may be booked for next week, and a person has to look long before that. */
export function dueNow(rows, retryAfter, now = Date.now()) {
  return rows.some((r) => {
    if (r.status !== "queued") return false;
    const since = sendingSince(r.note);
    if (Number.isFinite(since)) return now - since >= SEND_STALE_MS;
    return Boolean(r.at) && Date.parse(r.at) <= now && !(retryAfter(r.note) > now);
  });
}

/** How a file looks from outside, "" when there is none: a change of size or time is a change. */
export function fileStamp(file) {
  try { const s = statSync(file); return `${s.size}-${s.mtimeMs}`; } catch { return ""; }
}

/** Tries of things that keep failing, by name: { [id]: { n, next } }. The first failure waits as long as before (firstMs). */
export function waitLonger(tries = {}, { firstMs = HOUR, mostMs = 24 * HOUR, slackMs = 5 * 60e3, most = 500 } = {}) {
  return {
    tries,
    ready: (id, now = Date.now()) => !tries[id] || now >= tries[id].next,
    failed(id, now = Date.now(), cap = mostMs) {
      const n = (tries[id]?.n || 0) + 1;
      delete tries[id];  // the newest stands last
      tries[id] = { n, next: now + Math.min(cap, firstMs * 2 ** Math.min(n - 1, 20)) - slackMs };
      const old = Object.keys(tries); for (const k of old.slice(0, Math.max(0, old.length - most))) delete tries[k];
    },
    worked: (id) => delete tries[id],
  };
}

/** ms since a running job said anything. */
export const silentFor = (job, now = Date.now()) => (job?.status === "running" ? now - (job.heard || job.started || now) : 0);

export function writeWhole(file, text) {
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(`${file}.part`, text);
  try { renameSync(`${file}.part`, file); } catch { writeFileSync(file, text); }  // Windows: another program reads it just now
}

/** Take the lines drop() names out of a log and add them to the file beside it (jobs.old.jsonl). Only when that is worth
 *  it (`worth` lines or more). Returns how many went. */
export function shorterLog(file, drop, worth = 1000) {
  try {
    const keep = [], gone = [];
    for (const l of readFileSync(file, "utf8").split(/\r?\n/)) {
      let row = null; try { row = JSON.parse(l); } catch { /* a broken line stays where it is */ }
      if (l) (row && drop(row) ? gone : keep).push(l);
    }
    if (gone.length < worth) return 0;
    appendFileSync(file.replace(/(\.\w+)?$/, ".old$1"), gone.join("\n") + "\n");
    writeWhole(file, keep.join("\n") + "\n");
    return gone.length;
  } catch { return 0; }  // no history yet, or it is held open: next start
}
