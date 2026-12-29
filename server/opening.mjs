/**
 * FILE: server/opening.mjs
 * PURPOSE: Opening another project while videos are being made: what it waits for, and what the page says meanwhile. And
 *          one name for one project: two of the same name cannot be told apart in the list.
 * OVERVIEW: With "one" (what the page and the API ask for) only what runs now is finished: the renders still in the line stay in renders/queue.json
 *           and go on when their project is open again. "all" finishes the whole line first. A waiting job that file does
 *           not hold (a booking made in Chrome, a video being mended) always ends first: nothing would bring it back.
 * DEPENDENCIES: none. USAGE: import { timeToOpen, holdsLine, openingView, KEPT, sameName, freeName } from "./opening.mjs";
 */
/** @typedef {{slug: string, status: string, kind?: string, label?: string}} Job */
/** @typedef {{id: string, since?: string, after?: string}} Opening */

/** The kinds of job renders/queue.json holds (review.mjs saveQueue): only these go on when their project is open again. */
export const KEPT = ["build", "remix", "product", "openings"];
/** The line stands still: another project opens as soon as the running one is done. A wait written down by an older version
 *  names no choice; it promised to finish the whole line, so it does. @param {Opening|null} o */
export const holdsLine = (o) => !!o && o.after === "one";
/** What has to end first. @param {Opening} o @param {Job[]} jobs */
export const waitsFor = (o, jobs) => jobs.filter((j) => j.status === "running" || (j.status === "queued" && !(holdsLine(o) && KEPT.includes(String(j.kind)))));
/** Time to open it: nothing runs that it waits for, and the line from before the last start was read back. Without that
 *  second half a studio that had just started opened the other project first and wrote an empty line over 13 videos.
 *  @param {Opening|null} o @param {Job[]} jobs @param {boolean} lineIsBack */
export const timeToOpen = (o, jobs, lineIsBack) => !!o && lineIsBack && !waitsFor(o, jobs).length;
/** For the page: how many it waits for, how far the first one is, how long it takes, and how many wait for the way back.
 *  @param {Opening} o @param {Job[]} jobs @param {string} name @param {{pct: (j: Job) => number|null, eta: (j: Job) => number|null}} read */
export function openingView(o, jobs, name, { pct, eta }) {
  const waits = waitsFor(o, jobs), now = waits.find((j) => j.status === "running") || waits[0];
  const ends = waits.map(eta).filter((s) => s != null);
  return { id: o.id, name, since: o.since, after: holdsLine(o) ? "one" : "all", busy: waits.length, paused: jobs.filter((j) => j.status === "queued").length - waits.filter((j) => j.status === "queued").length,
    what: now ? `${now.slug}: ${now.label || now.kind}`.slice(0, 120) : "", slug: now?.slug || "", label: now?.label || "", pct: now ? Math.round(pct(now) || 0) : 100,
    left: ends.length ? Math.max(...ends.map(Number)) : null };
}
const plain = (/** @type {string} */ s) => String(s || "").normalize("NFKC").trim().toLowerCase();
/** The other project that has this name already, large and small letters alike. @template {{id: string, name: string}} P @param {P[]} list @param {string} name @param {string} [but] its own id */
export const sameName = (list, name, but = "") => list.find((x) => x.id !== but && plain(x.name) === plain(name)) || null;
/** "Cafe Kumo" → "Cafe Kumo 2", the first that is free, at most 40 letters. @param {{id: string, name: string}[]} list @param {string} name */
export function freeName(list, name) {
  if (!sameName(list, name)) return name;
  const stem = name.replace(/\s+\d+$/, "");
  for (let n = 2; ; n++) { const s = `${stem.slice(0, 39 - String(n).length).trim()} ${n}`; if (!sameName(list, s)) return s; }
}
