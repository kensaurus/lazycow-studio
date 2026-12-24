/**
 * FILE: server/routes/results.mjs
 * PURPOSE: Results: the numbers of each post and what to try next (docs/perf-api.md), comments and their replies, research
 *          (docs/research-api.md), Bluesky posts worth a reply, and scoring every reel.
 * OVERVIEW: resultsRoutes(use) takes what the routes need from server/review.mjs and returns handle(req, res, url): true when it
 *           answered the request, false when the path is not one of these.
 * USAGE: an entry in ROUTES, server/review.mjs (after the host, origin and token rules: never call it before them)
 */
import { SLUG_RX } from "../trust.mjs";
import { sharedRead } from "../shared-reads.mjs";

/** @param {Record<string, any>} use */
export function resultsRoutes(use) {
  const { research, engage, researchInput, perf, perfInput, perfQuery, perfCache, perfCached, comments, ask, startScoreAll, jobView, send, body } = use;
  async function answer(/** @type {any} */ req, /** @type {any} */ res, /** @type {URL} */ url) {
    /* ---------- performance: how reels did, what worked, what to try next (docs/perf-api.md); nothing here posts ---------- */
    const perfGet = { "/api/perf": "get", "/api/perf/summary": "summary", "/api/perf/suggest": "suggest", "/api/perf/status": "status", "/api/perf/predictions": "predictions",
      "/api/perf/scores": "scores", "/api/perf/reach": "reach", "/api/perf/table": "table", "/api/perf/channel": "channel", "/api/perf/insights": "insights", "/api/perf/times": "times" }[url.pathname];
    if (req.method === "GET" && perfGet) {
      // Scores and predictions need the whole reel list: the warm studio service has it cached (0.4 s); a fresh
      // Python process rebuilt it cold every time (17 s, and past the time limit while a long render ran).
      if (perfGet === "scores" || perfGet === "predictions") {
        // 1.8 s of work for the same answer on every visit to Review: kept until something is written, or ten minutes
        // (what a terminal or a second studio changes shows after that).
        try { return send(res, 200, await sharedRead(`perf ${perfGet}`, () => ask({ cmd: "perf_read", action: perfGet }), Date.now, 10 * 60_000)); }
        catch (e) { return send(res, e.status || 500, { error: e.message, code: e.code || "error" }); }
      }
      // One reel's readings: the warm service too (Learn › Latest posts asks for six); a cold process if it is busy.
      if (perfGet === "get" && SLUG_RX.test(url.searchParams.get("slug") || "")) {
        try { return send(res, 200, await ask({ cmd: "perf_read", action: "get", slug: url.searchParams.get("slug") })); }
        catch { /* fall through to a fresh process, which says what is wrong in its own words */ }
      }
      try { return send(res, 200, await perfCached(perfGet, perfQuery(perfGet, url.searchParams))); }
      catch (e) { return send(res, e.status || 500, { error: e.message, code: e.code || "error" }); }
    }
    const perfPost = { "/api/perf/collect": "collect", "/api/perf/manual": "manual", "/api/perf/import": "import", "/api/perf/related": "related" }[url.pathname];
    if (req.method === "POST" && perfPost) {
      if (Number(req.headers["content-length"] || 0) > 2_500_000) return send(res, 413, { error: "csv: the file is over 2 MB; export a shorter date range", code: "too_big" });
      perfCache.clear();  // new numbers: Results reads them fresh
      try { const v = await perf(perfPost, perfInput(perfPost, await body(req))); perfCache.clear(); return send(res, 200, v); }
      catch (e) { return send(res, e.status || 500, { error: e.message, code: e.code || "error" }); }
    }
    /* ---------- comments: read them all in one place; a reply goes out only when a person sends it (or the owner's
       own saved answers, when they turned that on). docs/openapi.yaml #/paths/~1api~1comments ---------- */
    if (req.method === "GET" && url.pathname === "/api/comments") {
      try { return send(res, 200, await comments("view")); }
      catch (e) { return send(res, e.status || 500, { error: e.message, code: e.code || "error" }); }
    }
    const commentPost = { "/api/comments/check": "check", "/api/comments/reply": "reply", "/api/comments/skip": "skip",
      "/api/comments/answers": "save-answers", "/api/comments/settings": "settings" }[url.pathname];
    if (req.method === "POST" && commentPost) {
      const b = await body(req);
      const input = commentPost === "reply" ? { id: String(b.id || "").slice(0, 300), text: String(b.text || "").slice(0, 2000) }
        : commentPost === "skip" ? { id: String(b.id || "").slice(0, 300), on: b.on !== false }
        : commentPost === "settings" ? { ...(typeof b.auto === "boolean" ? { auto: b.auto } : {}), ...(b.cap !== undefined ? { cap: b.cap } : {}) }
        : commentPost === "save-answers" ? { topics: b.topics && typeof b.topics === "object" ? b.topics : {}, ...(typeof b.link === "string" ? { link: b.link.slice(0, 300) } : {}) }
        : { auto: b.auto !== false };  // check: {auto: false} only reads, also when saved answers are sent by themselves
      try {
        const v = await comments(commentPost, input);
        return send(res, 200, v);
      } catch (e) { return send(res, e.status || 500, { error: e.message, code: e.code || "error" }); }
    }
    /* ---------- research (Firecrawl): read-only suggestions for a person; nothing here posts ---------- */
    if (req.method === "GET" && url.pathname === "/api/research") {
      try { return send(res, 200, await research("status", url.searchParams.get("fresh") === "1" ? { fresh: true } : {})); }
      catch (e) { return send(res, e.status || 500, { error: e.message, code: e.code || "error" }); }
    }
    const researchAction = /^\/api\/research\/(ideas|site-check|page|events|links)$/.exec(url.pathname);
    if (req.method === "POST" && researchAction) {
      try { return send(res, 200, await research(researchAction[1], researchInput(researchAction[1], await body(req)))); }
      catch (e) { return send(res, e.status || 500, { error: e.message, code: e.code || "error" }); }
    }
    /* Reply to these today (BL-100): Bluesky posts worth a reply by hand and accounts to follow; read-only, cached 1 h. */
    if (req.method === "GET" && url.pathname === "/api/engage/bluesky") {
      try { return send(res, 200, await engage("bluesky", url.searchParams.get("fresh") === "1" ? { fresh: true } : {})); }
      catch (e) { return send(res, e.status || 500, { error: e.message, code: e.code || "error" }); }
    }
    /* Score every rendered reel that has no AI review yet, one after another, as one job the board shows (the AI
       reviewer is priced and checked against the limits for each reel; the first refusal stops the run). */
    if (req.method === "POST" && url.pathname === "/api/perf/score-all") {
      return send(res, 200, jobView(startScoreAll()));
    }
    return false;
  }
  return async (/** @type {any} */ req, /** @type {any} */ res, /** @type {URL} */ url) => (await answer(req, res, url)) !== false;
}
