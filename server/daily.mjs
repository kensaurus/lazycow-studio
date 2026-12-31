/**
 * FILE: server/daily.mjs
 * PURPOSE: A camera's day as a Short, by itself: when the days that are due (py/studio/daily.py) are made, and when a day
 *          that went wrong is tried again.
 * OVERVIEW: dailyShorts(use) returns { tick, make, retries }.
 *           tick() every 10 minutes: one day at a time, never beside a render or a look for footage. A day that made
 *           nothing is looked at again after 1, 2, 4 ... hours while it is still due (films can come late; the look ends at
 *           once when there is nothing new). A day that failed on a passing trouble is tried again by the same clock, at most
 *           MOST_STARTS times; one that failed on a rule waits for a person (recovery.mjs).
 *           make({camera, day, again}) what a person or an agent asks for: now, whatever the clock says. With many
 *           ({from, to, seconds, line, dates, open}): one film of many days (py/studio/manydays.py), under the same job.
 *           The draft is rendered and waits in Review: nothing is approved or posted here.
 * USAGE: import { dailyShorts } from "./daily.mjs";
 */
import { join } from "node:path";
import { readFileSync } from "node:fs";
import { MOST_STARTS, passingFailure, waitLonger, writeWhole } from "./recovery.mjs";

export const DAILY_JOB = "daily";

/** @param {{ DATA: string, QUIET: boolean, ask: Function, startTask: Function, startRender: Function, diskGuard: Function,
 *  busy: () => boolean, writeEvent: Function, ENV: any }} use */
export function dailyShorts({ DATA, QUIET, ask, startTask, startRender, diskGuard, busy, writeEvent, ENV }) {
  const file = join(DATA, "daily-tries.json");
  const load = () => { try { return waitLonger(JSON.parse(readFileSync(file, "utf8"))); } catch { return waitLonger(); } };
  const name = (/** @type {{camera: string, day: string}} */ d) => `${d.camera} ${d.day}`;
  let ticking = false;

  /** @param {{camera: string, day?: string, again?: boolean, many?: any}} what @param {(job: any) => void} ended */
  function make({ camera, day, again = false, many = null }, ended = () => {}) {
    diskGuard();
    const job = startTask(DAILY_JOB, "daily", many ? ["daily", "days", camera, "--with", JSON.stringify(many)] : ["daily", "make", camera, ...(day ? [`--day=${day}`] : []), ...(again ? ["--again"] : [])], null, ENV,
      (/** @type {any} */ r) => Boolean(r?.same));
    const what = { camera, day: day || null, ...(many ? { many } : {}) };
    if (job.what) {  // one is being made: this one, or another that has to end first (nothing was started)
      if (JSON.stringify(job.what) === JSON.stringify(what)) return job;
      throw Object.assign(new Error("Another camera film is being made. Try again when it is finished."), { status: 409, plain: true });
    }
    Object.assign(job, { what });
    job.child?.on("exit", () => setImmediate(() => {  // after the job has said how it ended
      const r = job.result;
      if (job.status === "done" && r?.state === "made" && !r.same) {
        try { startRender(r.slug, "build", { unlessApproved: true }); }
        catch (/** @type {any} */ e) { job.lines.push(String(e.message || e)); }  // a full disk: the draft is there, Render makes it
        writeEvent("note", { text: `${r.many ? `One film of ${r.days} days` : `A camera's ${r.day}`} is being made (${r.slug}). It comes to Review when it is finished.` });
      }
      ended(job);
    }));
    return job;
  }

  /** How often this day broke, which failed() does not keep. */
  const badOf = (/** @type {any} */ tries, /** @type {string} */ id) => tries.tries[id]?.bad || 0;

  /** What came of one try, for the next: made: forgotten; nothing or a passing trouble: later; a rule: not by itself. */
  function settle(/** @type {{camera: string, day: string}} */ d, /** @type {any} */ job) {
    const tries = load(), id = name(d), bad = badOf(tries, id);
    if (job.status === "done" && job.result?.state === "made") tries.worked(id);
    else {
      tries.failed(id);
      const now = job.status !== "error" ? bad : passingFailure(job.child?.exitCode ?? null, job.lines) ? bad + 1 : MOST_STARTS;
      if (now) Object.assign(tries.tries[id], { bad: now });
    }
    try { writeWhole(file, JSON.stringify(tries.tries)); } catch { /* tried an hour sooner than it should */ }
  }

  async function tick() {
    if (QUIET || ticking || busy()) return null;
    ticking = true;
    try {
      const due = await ask({ cmd: "daily", action: "due" });
      const tries = load(), now = (Array.isArray(due) ? due : []).find((d) => tries.ready(name(d)) && badOf(tries, name(d)) < MOST_STARTS);
      return !now || busy() ? null : make(now, (job) => settle(now, job));
    } catch (/** @type {any} */ e) { console.error(`[daily] ${e.message || e}`); return null; }  // the helper is starting, or the disk is full: next time
    finally { ticking = false; }
  }

  /** The days that wait, for the page: { "<camera> <day>": { next, stopped } }. */
  const retries = () => Object.fromEntries(Object.entries(load().tries).map(([k, t]) => [k, { next: new Date(t.next).toISOString(), stopped: (/** @type {any} */ (t)).bad >= MOST_STARTS }]));
  return { tick, make, retries };
}
