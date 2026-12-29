/**
 * FILE: server/counts.mjs
 * PURPOSE: What counts as still to go and as waiting for review, for the numbers the server gives
 *          (GET /api/summary, the bar of all projects).
 * OVERVIEW: The page has the same rules in server/ui/js/00-counts.js (a classic script, so it cannot import this file).
 *           test/counts.test.mjs runs both over the same posts and reels and fails when one changes alone. Before 20 Dec
 *           2026 each page had its own list of states, and two pages could show two numbers for one thing.
 * DEPENDENCIES: none (pure)
 * USAGE: import { stillToGo, waitsForReview } from "./counts.mjs"
 * NOTES: The catalog's nine post states are in py/studio/db.py POST_STATUSES.
 */
/** @typedef {{status: string, network?: string, at?: string|null}} Post */
const GOING = ["planned", "scheduled", "queued"];

/** Still to go: a reminder, a booking on the site, or one the studio sends itself. @param {Post} p @param {number} [now] */
export const stillToGo = (p, now = Date.now()) => p.network !== "all" && GOING.includes(p.status) && !!p.at && Date.parse(p.at) > now;
/** Out: posted, or booked on a site whose time has passed (until a check says otherwise). @param {Post} p @param {number} [now] */
export const wentOut = (p, now = Date.now()) => p.status === "posted" || (p.status === "scheduled" && !!p.at && Date.parse(p.at) <= now);
/** Don't post, and nothing booked ahead. A marked reel with a booking still needs its yes: the studio sends only approved ones
 *  (29 Dec 2026: such a reel waited where nobody saw it). `posts`: the reel's own. @param {Post[]} posts @param {number} [now] */
export const isShelved = (posts, now = Date.now()) => posts.some((p) => p.status === "skipped") && !posts.some((p) => stillToGo(p, now));
/** Waits for a person's yes or no. `busy`: it is being made again now; `shelved`: marked Don't post.
 *  @param {{rendered?: unknown, status?: string, house?: unknown, wordsPending?: unknown, picturesPending?: unknown}} r @param {{busy?: unknown, shelved?: unknown}} [is] */
export const waitsForReview = (r, { busy, shelved } = {}) => !!r.rendered && r.status === "rendered" && !r.house && !busy && !r.wordsPending && !r.picturesPending && !shelved;
