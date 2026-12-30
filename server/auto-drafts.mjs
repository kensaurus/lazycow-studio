/**
 * FILE: server/auto-drafts.mjs
 * PURPOSE: The bookkeeping of drafts from new footage (server/review.mjs autoDrafts): whether this studio may draft at
 *          all, how many it may still make today, and the per-project file that keeps the day's count and the last run.
 * DEPENDENCIES: node:fs, node:path
 * USAGE: import { draftsFile, readDraftsState, draftsRoom, nextDraftsState, queueCoverage, queueFullWhy } from "./auto-drafts.mjs"
 *        (server/review.mjs).
 * NOTES: BL-142 (26 Nov). A look-only studio (STUDIO_QUIET=1) never drafts: a person pressing Look for new files or adding a
 *        folder there still catalogues the footage, but no reel is made or rendered by itself. The count lives in the
 *        project's own data folder (<data>/auto-drafts.json), so one project's drafts never use up another's day. The old
 *        shared STUDIO_HOME/auto-drafts.json is only read, never written or deleted: a project with no file of its own
 *        takes today's count from it (so the day it is upgraded, no project drafts more than the shared cap allowed);
 *        its total and last run belonged to whichever project ran, so they are not carried over.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { writeWhole } from "./recovery.mjs";

export const DRAFTS_NAME = "auto-drafts.json";

/** The project's own count file: <data>/auto-drafts.json. */
export const draftsFile = (dataDir) => join(dataDir, DRAFTS_NAME);

const readJson = (file) => { try { const v = JSON.parse(readFileSync(file, "utf8")); return v && typeof v === "object" && !Array.isArray(v) ? v : null; } catch { return null; } };

/**
 * The saved state for this project ({day, n, themeAt, last, lastWhy, lastMade, lastSteer, total}), {} when none.
 * `legacy` is the old shared file (STUDIO_HOME/auto-drafts.json): used only when the project has no file yet, and then
 * only its count for today.
 */
export function readDraftsState(file, { legacy = null, today = new Date().toISOString().slice(0, 10) } = {}) {
  const own = readJson(file);
  if (own) return own;
  const old = legacy ? readJson(legacy) : null;
  return old && old.day === today && Number.isFinite(+old.n) && +old.n > 0 ? { day: today, n: Math.floor(+old.n) } : {};
}

/** How many drafts may still be made today: 0 in a look-only studio, when drafting is off, or once the day's cap is used. */
export function draftsRoom({ quiet, perDay, state = {}, today = new Date().toISOString().slice(0, 10) }) {
  if (quiet || !(perDay > 0)) return 0;
  const used = state.day === today ? Math.max(0, Number(state.n) || 0) : 0;
  return Math.max(0, perDay - used);
}

/** The state after a run that made `made` (each {slug, steer?}) from `picked` themes out of `themeCount`.
    skipped (30 Nov 2026): themes the run left out, each {theme, skipped: why} (worn footage), kept as lastSkipped. */
export function nextDraftsState(state, { today, made, picked, themeCount, why, at = new Date().toISOString(), skipped }) {
  const s = state.day === today ? state : { ...state, day: today, n: 0 };
  return { ...s, day: today, n: (Number(s.n) || 0) + made.length, themeAt: themeCount ? ((Number(s.themeAt) || 0) + picked) % themeCount : 0,
    last: at, lastWhy: why, lastMade: made.map((m) => m.slug), lastSteer: made.map((m) => m.steer || null), total: (Number(s.total) || 0) + made.length,
    ...(skipped ? { lastSkipped: skipped.map((m) => ({ theme: m.theme, why: m.skipped })) } : {}) };
}

/* 30 Nov 2026: an outside review found the studio made far more reels than its footage supports (410 reels from 125
   usable videos). Drafts by themselves now stop while the queue already holds enough to post.
   Coverage, in days, kept simple on purpose:
     the distinct calendar days (in the audience's time zone) that have at least one booked post still to go out
     (scheduled, queued or planned, at a time after now, on a real network),
   + one day for each approved reel with no booking at all yet (posted, booked or missing).
   A day with three posts counts once: coverage is how many days of posting are already lined up. */
export const QUEUE_DAYS = 14;
const AHEAD = ["scheduled", "queued", "planned"];
const BOOKED = ["posted", "published", "scheduled", "queued", "planned", "missing"];

/** {days, bookedDays, approved}: how many days the approved and booked reels cover (the rule above). posts: booking rows
    ({slug, network, status, at}); approved: the slugs of approved reels (without "story-"). */
export function queueCoverage({ posts = [], approved = [], timeZone, now = Date.now() } = {}) {
  const days = new Set(), booked = new Set();
  for (const p of Array.isArray(posts) ? posts : []) {
    if (!p || p.network === "all") continue;
    if (BOOKED.includes(p.status)) booked.add(p.slug);
    const t = Date.parse(p.at);
    if (AHEAD.includes(p.status) && t > now) days.add(new Date(t).toLocaleDateString("sv", { timeZone }));
  }
  // A reel set aside (a Skip row on "all") or given up on never books: it covers no day (30 Nov 2026 review: 20 approved
  // and set-aside reels read as "already cover 20 days", and drafts would have held for good).
  const aside = new Set((Array.isArray(posts) ? posts : []).filter((p) => p?.network === "all" && ["skipped", "dropped"].includes(p.status)).map((p) => p.slug));
  const loose = [...new Set(approved)].filter((s) => s && !booked.has(s) && !aside.has(s) && !aside.has(`story-${s}`)).length;
  return { days: days.size + loose, bookedDays: days.size, approved: loose };
}

/** Why no draft is made because the queue is full, or null: coverage of queueDays days or more stops the run. */
export function queueFullWhy(coverage, queueDays = QUEUE_DAYS) {
  const want = Number(queueDays) > 0 ? Number(queueDays) : QUEUE_DAYS;
  return coverage && coverage.days >= want ? `approved and booked reels already cover ${coverage.days} days` : null;
}

/** Saves the state; best effort (a full or read-only disk only loses the count). */
export function writeDraftsState(file, state) {
  try { writeWhole(file, JSON.stringify(state)); return true; } catch { return false; }
}
