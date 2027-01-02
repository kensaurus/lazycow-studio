/**
 * FILE: server/render-line.mjs
 * PURPOSE: The order of the render line: which waiting video is made next, and why it stands where it stands. It was first
 *          come, first served: with 34 waiting, a film that went out in 3 days stood behind films booked in two months.
 * OVERVIEW: firstBooking(posts): the first moment each reel is needed for (what the studio still sends, a network's own
 *             booking that is still ahead, a planned reminder).
 *           inOrder(line, booked): 1. what a person put first (the last press on top); 2. what was being made already (a
 *             second try, a render the last stop interrupted); 3. the rest by the day it is needed. A video nobody booked counts
 *             as needed UNBOOKED_MS after it was asked for: it goes before a film booked for next month and never waits
 *             for ever behind new bookings. Equal ones keep their order.
 *           placeOf(job, booked): the reason, as a code and in words [en, ja].
 * NOTES: No timers and no files here. review.mjs keeps the line itself, sorts it after every change and writes it down.
 * USAGE: import { firstBooking, inOrder, placeOf } from "./render-line.mjs";
 */
import { netName } from "./networks.mjs";

const DAY = 86400e3;
export const UNBOOKED_MS = 7 * DAY;
/** A post the studio holds back waits this long for its reel; after that nobody is waiting for it any more. */
export const LATE_MS = 14 * DAY;
/** @typedef {{ slug: string, kind?: string, queued: number, front?: number, tries?: number, resumed?: boolean }} Waiting */
/** @typedef {{ at: string, t: number, network: string }} Booking */

const bare = (/** @type {any} */ slug) => String(slug || "").replace(/^story-/, "");
/** The reel a waiting job is for: "openings-<slug>" compares openings and is no part of the booked film.
 *  @param {Waiting} job */
const reelOf = (job) => (["build", "remix", undefined].includes(job.kind) ? job.slug : "");

/** @param {any} posts the posting log (/api/posts) @returns {Map<string, Booking>} */
export function firstBooking(posts, now = Date.now()) {
  const out = new Map();
  for (const p of Array.isArray(posts) ? posts : []) {
    const t = Date.parse(p?.at || "");
    // Booked on the network and past: it is out, with the video it had. Held by the studio and past: it still waits.
    if (!Number.isFinite(t) || p.network === "all" || !["scheduled", "queued", "planned"].includes(p.status) || t <= (p.status === "queued" ? now - LATE_MS : now)) continue;
    const slug = bare(p.slug), had = out.get(slug);
    if (!had || t < had.t) out.set(slug, { at: p.at, t, network: p.network });
  }
  return out;
}

/** The line to write while the one from before the start is not taken up (server/data-age.mjs): the old entries stay, behind what a
    person started now. A video started again is no longer an old entry. @param {any[]} mine @param {any[]} held changed in place */
export function withHeld(mine, held) {
  for (let i = held.length - 1; i >= 0; i--) if (mine.some((m) => m.slug === held[i]?.slug && m.kind === held[i]?.kind)) held.splice(i, 1);
  return [...mine, ...held];
}
/** @template {Waiting} J @param {J[]} line in the order it stands now @param {Map<string, Booking>} booked @returns {J[]} a new list */
export function inOrder(line, booked) {
  const needed = (/** @type {J} */ j) => booked.get(reelOf(j))?.t ?? (Number(j.queued) || 0) + UNBOOKED_MS;
  const rank = (/** @type {J} */ j) => (j.front ? 0 : j.tries || j.resumed ? 1 : 2);
  return line.map((j, i) => ({ j, i, r: rank(j), n: needed(j) }))
    .sort((a, b) => a.r - b.r || (a.r === 0 ? Number(b.j.front) - Number(a.j.front) : a.r === 1 ? 0 : a.n - b.n) || a.i - b.i).map((x) => x.j);
}

/** Why it stands there. why: asked (a person put it first) · again (a second try) · resumed (it was being made when the
 *  studio stopped) · booked (at, network) · line (in the order it was asked for).
 *  @param {Waiting} job @param {Map<string, Booking>} booked @param {string} [zone] the audience's time zone */
export function placeOf(job, booked, zone) {
  if (job.front) return { why: "asked", says: ["You put it first", "先に作るよう指定"] };
  if (job.resumed) return { why: "resumed", says: ["It was being made when the studio stopped", "スタジオが止まったときに作っていた動画"] };
  if (job.tries) return { why: "again", says: ["Trying again after a passing error", "一時的なエラーのため、もう一度作成"] };
  const b = booked.get(reelOf(job));
  if (!b) return { why: "line", says: ["In the order it was asked for", "頼まれた順"] };
  const day = (/** @type {string} */ lang) => new Date(b.t).toLocaleDateString(lang, { timeZone: zone || undefined, month: "short", day: "numeric", weekday: "short" });
  return { why: "booked", at: b.at, network: b.network, says: [`Goes out ${day("en-GB")} on ${netName(b.network)}`, `${day("ja-JP")}に${netName(b.network)}で公開`] };
}
