/**
 * FILE: server/shared-reads.mjs
 * PURPOSE: Share one answer between identical reads that arrive together (review.mjs: GET /api/overview, /api/posts).
 * USAGE: sharedRead(key, () => ask(...)); lastRead(key, ...) for a tab's first look; forgetSharedReads() on any write.
 */
/* The two reads every page makes on opening (the reel list and the posts list) go through the one footage helper, one
   request at a time, behind whatever else it is doing: on 2 Dec 2026 /api/overview took 7 to 31 s and Review, Posting
   and Results waited for it. The same read asked again while one is under way shares its answer, and an answer is
   reused for 3 s; any write (a POST, or a helper command that is not one of these reads) forgets them. */
export const SHARED_MS = 3000;
const sharedReads = new Map(), kept = new Map();  // kept: the last answer of each read, for a tab's first look
/** @param {string} key @param {() => Promise<any>} fn @param {() => number} [now] */
export function sharedRead(key, fn, now = Date.now) {
  const hit = sharedReads.get(key);
  if (hit && (!hit.at || now() - hit.at < SHARED_MS)) return hit.p;
  const entry = { at: 0, p: null };
  entry.p = fn().then((v) => { entry.at = now(); if (sharedReads.get(key) === entry) kept.set(key, { v, at: entry.at }); return v; }, (e) => { if (sharedReads.get(key) === entry) sharedReads.delete(key); throw e; });
  sharedReads.set(key, entry);
  return entry.p;
}
/* A tab's first look (?last=1): the last answer is good for up to 10 minutes, as long as nothing was written since, so a
   new tab does not wait 1 to 2 s for a list that has not changed. The page reads the real list a few seconds later. */
export const LAST_MS = 10 * 60e3;
export function lastRead(key, fn, now = Date.now) {
  const k = kept.get(key);
  return k && now() - k.at < LAST_MS ? Promise.resolve(k.v) : sharedRead(key, fn, now);  // also while a newer one is on its way
}
export function forgetSharedReads() { sharedReads.clear(); kept.clear(); }
/* A job (a render, a make, an upload, a version switch, stopping bookings) writes through its own Python, not the
   helper: when one ends the reels and posts it changed must be read again, or a page that polled just before the end
   would get the old list back on the job's "done" (completion judge, 2 Dec 2026). */
export function onJobEvent(job) {
  if (job && !["running", "queued"].includes(job.status)) forgetSharedReads();
}
