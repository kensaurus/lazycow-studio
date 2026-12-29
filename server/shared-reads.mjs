/**
 * FILE: server/shared-reads.mjs
 * PURPOSE: Share one answer between identical reads that arrive together (review.mjs: GET /api/overview, /api/posts).
 * USAGE: sharedRead(key, () => ask(...)); lastRead(key, ...) for a tab's first look; forgetSharedReads() on any write;
 *        nextAsk(waiting) says which question the footage helper gets next;
 *        lastAnswers().get(key, () => slow(...)) for a look that takes seconds.
 */
/* The two reads every page makes on opening (the reel list and the posts list) go through the one footage helper, one
   request at a time, behind whatever else it is doing: on 2 Dec 2026 /api/overview took 7 to 31 s and Review, Posting
   and Results waited for it. The same read asked again while one is under way shares its answer, and an answer is
   reused for 3 s; any write (a POST, or a helper command that is not one of these reads) forgets them. */
export const SHARED_MS = 3000;
const sharedReads = new Map(), kept = new Map();  // kept: the last answer of each read, for a tab's first look
/** @param {string} key @param {() => Promise<any>} fn @param {() => number} [now] @param {number} [keepMs] how long the answer is good for when nothing is written */
export function sharedRead(key, fn, now = Date.now, keepMs = SHARED_MS) {
  const hit = sharedReads.get(key);
  if (hit && (!hit.at || now() - hit.at < keepMs)) return hit.p;
  const entry = { at: 0, p: null };
  entry.p = fn().then((v) => { entry.at = now(); if (sharedReads.get(key) === entry) kept.set(key, { v, at: entry.at }); return v; }, (e) => { if (sharedReads.get(key) === entry) sharedReads.delete(key); throw e; });
  sharedReads.set(key, entry);
  return entry.p;
}
/* The footage helper answers one question at a time. What somebody just opened (a reel, its timeline, a footage search) goes
   before the sums a page reads for its other parts: opening a reel in the editor waited up to 11 s behind the scores and the
   posts (25 Dec 2026). Nothing passes a question that may write, so an answer never misses a change asked for before it. */
const OPENED = new Set(["review", "ids", "asset", "project", "library"]);
/* Sums over every reel and post, a second or more: a question that takes a hundredth of a second (the accounts, the themes)
   does not wait behind one that has not begun (28 Dec 2026: Learn opened in 5.2 s, four of them waiting). */
const SUMS = new Set(["perf_read", "contents"]);
/** @param {{ cmd: string, reads: boolean }[]} waiting in the order they were asked @returns {number} the one to ask next */
export function nextAsk(waiting) {
  let quick = -1;
  for (let i = 0; i < waiting.length; i++) {
    if (OPENED.has(waiting[i].cmd)) return i;
    if (!waiting[i].reads) break;
    if (quick < 0 && !SUMS.has(waiting[i].cmd)) quick = i;
  }
  return Math.max(0, quick);
}
/* A tab's first look (?last=1): the last answer is good for up to 12 hours, as long as nothing was written since, so a
   new tab does not wait 1 to 2 s for a list that has not changed. The page reads the real list a few seconds later. */
export const LAST_MS = 12 * 3600e3;
export function lastRead(key, fn, now = Date.now) {
  const k = kept.get(key);
  return k && now() - k.at < LAST_MS ? Promise.resolve(k.v) : sharedRead(key, fn, now);  // also while a newer one is on its way
}
/* Looks that take seconds (24 Dec 2026, measured: Footage › By subject 6 s, Repeats 7 s, By day 2 to 16 s, at every
   visit). The last answer is given at once, marked `reading: true` when it is older than freshMs, and a new one is read
   behind it; the page asks again a little later. A read that failed keeps the last answer. At most `most` are kept. */
export function lastAnswers({ freshMs = 60e3, most = 20, now = Date.now } = {}) {
  const had = new Map(), going = new Map();
  const read = (key, fn) => {
    if (going.has(key)) return going.get(key);
    const p = Promise.resolve().then(fn).then((v) => { had.delete(key); had.set(key, { v, at: now() }); if (had.size > most) had.delete(had.keys().next().value); return v; })
      .finally(() => going.delete(key));
    going.set(key, p);
    return p;
  };
  return {
    get(key, fn) {
      const hit = had.get(key);
      if (!hit) return read(key, fn);
      if (now() - hit.at < freshMs) return Promise.resolve(hit.v);
      read(key, fn).catch(() => { /* keep the last answer; the next look tries again */ });
      return Promise.resolve({ ...hit.v, reading: true });
    },
    forget() { had.clear(); },
  };
}
/** Footage's slow looks, one keeper for their routes and for the reading ahead after a start (review.mjs warmFootage). */
export const footLooks = lastAnswers();
/** By day's question to the worker, as its page asks it. @param {URLSearchParams} q */
export const daysLook = (q) => ({ cmd: "happenings", limit: Number(q.get("limit") || 30), each: Number(q.get("each") || 40), people: q.get("people") === "1", where: String(q.get("where") || "").slice(0, 200) });
export function forgetSharedReads() { sharedReads.clear(); kept.clear(); }
/* A write drops the kept answers when it begins and again when its work is over: a page may have read in between. Over is
   when the answer is ended, also one that failed after saving a part, and one whose page has left (then "finish" never
   comes): with scores kept ten minutes, the old ones would stay that long (25 Dec 2026). */
/** @param {any} res @param {() => void} changed told after a write that went well */
export function forgetAroundWrite(res, changed) {
  forgetSharedReads();
  const end = res.end;
  res.end = function (/** @type {any[]} */ ...args) { forgetSharedReads(); if (res.statusCode < 400) changed(); return end.apply(res, args); };
}
/* A job (a render, a make, an upload, a version switch, stopping bookings) writes through its own Python, not the
   helper: when one ends the reels and posts it changed must be read again, or a page that polled just before the end
   would get the old list back on the job's "done" (completion judge, 2 Dec 2026). */
export function onJobEvent(job) {
  if (job && !job.idle && !["running", "queued"].includes(job.status)) forgetSharedReads();  // idle: a round that found nothing
}
