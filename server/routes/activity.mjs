/**
 * FILE: server/routes/activity.mjs
 * PURPOSE: What happened: the activity log, finished jobs, the last lines of one render's log, and the Problems list with setting
 *          one aside (server/problems.mjs).
 * OVERVIEW: activityRoutes(use) takes what the routes need from server/review.mjs and returns handle(req, res, url): true when it
 *           answered the request, false when the path is not one of these.
 * USAGE: an entry in ROUTES, server/review.mjs (after the host, origin and token rules: never call it before them)
 */
import { readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { isSlug } from "../trust.mjs";
import { sharedRead } from "../shared-reads.mjs";

/** @param {Record<string, any>} use */
export function activityRoutes(use) {
  const { RENDERS, ask, PROBLEMS, tickProblems, writeEvent, send, body } = use;
  async function answer(/** @type {any} */ req, /** @type {any} */ res, /** @type {URL} */ url) {
    if (req.method === "GET" && url.pathname === "/api/log") {
      return send(res, 200, await sharedRead("log", () => ask({ cmd: "log" }), Date.now, 60_000));
    }
    /* Batch C, read only: the job swimlane on Today › History. Every finished job of the last `days` (1-30) from
       jobs.jsonl, oldest first; and one render's own log lines (renders/job-<slug>.log, the newest run of that reel). */
    if (req.method === "GET" && url.pathname === "/api/log/jobs") {
      const days = Math.max(1, Math.min(30, Number(url.searchParams.get("days")) || 1)), since = Date.now() - days * 864e5;
      let rows = [];
      try {
        rows = readFileSync(join(RENDERS, "jobs.jsonl"), "utf8").split(/\r?\n/).filter(Boolean)
          .map((l) => { try { return JSON.parse(l); } catch { return null; } })
          .filter((r) => r && Date.parse(r.ended) >= since).slice(-6000);
      } catch { /* no jobs yet */ }
      return send(res, 200, { now: Date.now(), days, rows });
    }
    if (req.method === "GET" && url.pathname === "/api/log/lines") {
      const slug = url.searchParams.get("slug") || "";
      if (!isSlug(slug)) return send(res, 400, { error: "slug" });
      try {
        const p = join(RENDERS, `job-${slug}.log`);
        return send(res, 200, { slug, at: new Date(statSync(p).mtimeMs).toISOString(), lines: readFileSync(p, "utf8").split(/\r?\n/).filter(Boolean).slice(-80) });
      } catch { return send(res, 200, { slug, at: null, lines: [] }); }
    }
    /* The Problems list (server/problems.mjs): what went wrong, kept until it is fixed. */
    if (req.method === "GET" && url.pathname === "/api/problems") {
      if (url.searchParams.get("fresh") === "1") await tickProblems();
      return send(res, 200, { items: PROBLEMS.open() });
    }
    if (req.method === "POST" && url.pathname === "/api/problems/dismiss") {
      const b = await body(req);
      if (typeof b.id !== "string" || b.id.length > 200) return send(res, 400, { error: "id" });
      const done = PROBLEMS.dismiss(b.id);
      if (done === "missing") return send(res, 404, { error: "No such problem (it may be fixed already)." });
      if (!done) return send(res, 409, { error: "This one can only be fixed, not dismissed: it is about something that has not happened yet." });
      writeEvent("problems", { count: PROBLEMS.open().length });
      return send(res, 200, { items: PROBLEMS.open() });
    }
    return false;
  }
  return async (/** @type {any} */ req, /** @type {any} */ res, /** @type {URL} */ url) => (await answer(req, res, url)) !== false;
}
