/**
 * FILE: server/routes/reels.mjs
 * PURPOSE: Reading the reels: the list, one reel with its notes and review, why reels were sent back, a plan checked before it
 *          renders and how strict that is, a varied pick, and the review records (drafts).
 * OVERVIEW: reelsRoutes(use) takes what the routes need from server/review.mjs and returns handle(req, res, url): true when it
 *           answered the request, false when the path is not one of these.
 * USAGE: an entry in ROUTES, server/review.mjs (after the host, origin and token rules: never call it before them)
 */
import { SLUG_RX, staleWordsNote } from "../trust.mjs";
import { sharedRead } from "../shared-reads.mjs";

/** @param {Record<string, any>} use */
export function reelsRoutes(use) {
  const { HOUSE, planCheck, recutSearched, reviewAndStamp, wordsGate, madeOf, aiNotes, ask, manifests, reviewRows, send, body } = use;
  async function answer(/** @type {any} */ req, /** @type {any} */ res, /** @type {URL} */ url) {
    if (req.method === "GET" && url.pathname === "/api/reels") {
      return send(res, 200, manifests().map((m) => ({ slug: m.slug, title: m.title, durationSec: m.durationSec, house: HOUSE.includes(m.slug) })));
    }
    if (req.method === "GET" && url.pathname === "/api/reel") {
      const slug = url.searchParams.get("slug");
      if (!slug) return send(res, 400, { error: "slug is missing: /api/reel?slug=<the reel>" });
      const m = manifests().find((x) => x.slug === slug);
      if (!m) return send(res, 404, { error: "no such reel" });
      // AI notes from the project (py/studio/ai.py): aiLabel = some note needs the platform's AI label when posted.
      const notes = aiNotes(slug);
      // made: who made it (a person or the studio by itself) and why it looks this way (py/studio/service.py _autopilot).
      Object.assign(m, notes, { made: madeOf(slug), aiLabelNote: notes.aiLabel ? "This reel has AI-made content (an AI voice, AI music or an AI-moved photo). Tick the platform's AI label when you post; YouTube's is set on upload. No AI hashtags needed." : null });
      m.review = await ask({ cmd: "review", slug });
      const ids = await ask({ cmd: "ids", paths: m.shots.map((s) => s.path) });
      m.shots.forEach((s) => { s.assetId = ids[s.path]; });
      return send(res, 200, m);
    }
    /* Why reels were sent back in the last `days` (1-365, default 30): counts per one-tap reason, per look, and the
       newest five. Read only; the review queue shows it, and Results can (py/studio/review_actions.py reasons). */
    if (req.method === "GET" && url.pathname === "/api/review/reasons") {
      const days = Math.max(1, Math.min(365, Number(url.searchParams.get("days")) || 30));
      return send(res, 200, await ask({ cmd: "reject_reasons", days }));
    }
    /* A reel's plan before it renders (py/studio/plancheck.py, BL-243): lines too fast to read, repeated pictures, an even
       rhythm, machine-written words; and this project's level and thresholds. Reads only, except the settings. */
    if (req.method === "GET" && url.pathname === "/api/plan-check") {
      const slug = url.searchParams.get("slug") || "";
      if (!/^[a-z0-9-]+$/.test(slug)) return send(res, 400, { error: "slug: lowercase letters, digits and dashes", code: "bad_input" });
      try {
        // The words-and-picture finding Approve stops at (wordsGate), shown with the rest so Review says it first.
        const out = await planCheck("check", { slug }), why = wordsGate(slug);
        if (why && Array.isArray(out?.parts)) { out.parts.push({ id: "picture", verdict: "fix", items: [], says: why, recut: recutSearched(slug) ? "none" : "ok" }); out.verdict = "fix"; }
        const { review, stamp } = why ? {} : reviewAndStamp(slug), stale = why ? null : staleWordsNote(review, stamp);
        if (stale && Array.isArray(out?.parts)) { out.parts.push({ id: "picture", verdict: "look", items: [], says: stale }); if (out.verdict === "ok") out.verdict = "look"; }
        return send(res, 200, out);
      } catch (e) { return send(res, e.status || 500, { error: e.message, code: "bad_input" }); }
    }
    if (url.pathname === "/api/plan-check/settings" && (req.method === "GET" || req.method === "POST")) {
      try {
        if (req.method === "GET") return send(res, 200, await planCheck("settings"));
        const b = await body(req), keep = {};
        for (const k of ["level", "ja_cps", "latin_cps", "same_look", "same_fix", "even_cv"]) if (b[k] !== undefined) keep[k] = b[k];
        return send(res, 200, await planCheck("save", keep));
      } catch (e) { return send(res, e.status || 500, { error: e.message, code: "bad_input" }); }
    }
    /* BL-186: k reels picked by MMR (fresh first, then unlike each other: studio.novelty.pick_diverse) from the reels of
       one review status or the named slugs. ?k=10&status=approved | ?slugs=a,b,c; lam (0-1, default 0.7) = how much
       freshness counts against sameness. Reads only. */
    if (req.method === "GET" && url.pathname === "/api/reels/diverse") {
      const k = Math.max(1, Math.min(200, Number(url.searchParams.get("k")) || 10));
      const lam = Math.max(0, Math.min(1, Number(url.searchParams.get("lam") ?? 0.7)));
      const slugs = (url.searchParams.get("slugs") || "").split(",").map((x) => x.trim()).filter((x) => SLUG_RX.test(x.replace(/^story-/, ""))).slice(0, 500);
      const status = url.searchParams.get("status") || "";
      if (status && !["draft", "rendered", "approved", "rejected", "reroll", "posted"].includes(status)) return send(res, 400, { error: "bad status" });
      return send(res, 200, await sharedRead(`diverse ${JSON.stringify([k, lam, slugs, status])}`, () => ask({ cmd: "diverse", k, lam, slugs, status }), Date.now, 60_000));
    }
    if (req.method === "GET" && url.pathname === "/api/drafts") {
      return send(res, 200, (await reviewRows()));
    }
    return false;
  }
  return async (/** @type {any} */ req, /** @type {any} */ res, /** @type {URL} */ url) => (await answer(req, res, url)) !== false;
}
