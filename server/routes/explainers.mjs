/**
 * FILE: server/routes/explainers.mjs
 * PURPOSE: Explainers (py/studio/explainer.py): the script library, one script, check and save, the preview sheet, the facts, and
 *          adding or queueing scripts from a folder.
 * OVERVIEW: explainersRoutes(use) takes what the routes need from server/review.mjs and returns handle(req, res, url): true when it
 *           answered the request, false when the path is not one of these.
 * USAGE: an entry in ROUTES, server/review.mjs (after the host, origin and token rules: never call it before them)
 */
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { isSlug } from "../trust.mjs";

/** @param {Record<string, any>} use */
export function explainersRoutes(use) {
  const { DATA, ask, jobs, startRender, startTask, jobView, send, sendFile, body } = use;
  async function answer(/** @type {any} */ req, /** @type {any} */ res, /** @type {URL} */ url) {
    /* ---------- Explainers (py/studio/explainer.py): a video type that rides the reels' pipeline. A saved script is a
       draft project (kind "explainer"); its render goes through the same one-at-a-time queue (reels --build), so its
       review, the daily plan, posting and Results are the reels' own. Nothing here approves or posts. ---------- */
    if (req.method === "GET" && url.pathname === "/api/explainers") {
      try {
        const r = await ask({ cmd: "explainer_list" });
        const sheets = [...jobs.values()].filter((j) => j.kind === "explainer-sheet").map(jobView);
        return send(res, 200, { ...r, sheets });
      } catch (e) { return send(res, 500, { error: e.message }); }
    }
    if (req.method === "GET" && url.pathname === "/api/explainers/script") {
      const slug = url.searchParams.get("slug") || "";
      if (!isSlug(slug)) return send(res, 400, { error: "slug" });
      try { return send(res, 200, await ask({ cmd: "explainer_script", slug })); } catch (e) { return send(res, 500, { error: e.message }); }
    }
    if (req.method === "POST" && (url.pathname === "/api/explainers/check" || url.pathname === "/api/explainers/save")) {
      const b = await body(req);
      if (!b.script || typeof b.script !== "object" || Array.isArray(b.script)) return send(res, 400, { error: "script: the explainer's JSON object" });
      try {
        if (url.pathname === "/api/explainers/check") return send(res, 200, await ask({ cmd: "explainer_check", script: b.script }));
        const r = await ask({ cmd: "explainer_save", script: b.script });
        if (!r.saved) return send(res, 422, r);
        const job = b.render === true ? jobView(startRender(r.slug)) : null;  // the render queue: one at a time
        return send(res, 200, { ...r, job });
      } catch (e) { return send(res, e.status || 500, { error: e.message }); }
    }
    if (req.method === "POST" && url.pathname === "/api/explainers/preview") {
      // The preview still (every scene once, Explainer-Sheet): a job beside the render queue, its picture at /sheet.
      const b = await body(req);
      if (!b.script || typeof b.script !== "object") return send(res, 400, { error: "script: the explainer's JSON object" });
      try {
        const r = await ask({ cmd: "explainer_check", script: b.script });
        if (!r.ok) return send(res, 422, r);
        const slug = r.slug, key = `sheet-${slug}`;
        if (jobs.get(key)?.status === "running") return send(res, 200, jobView(jobs.get(key)));
        const dir = join(DATA, "explainers", "tmp");
        mkdirSync(dir, { recursive: true });
        const file = join(dir, `${slug}.json`);
        writeFileSync(file, JSON.stringify(b.script));
        return send(res, 200, jobView(startTask(key, "explainer-sheet", ["explainer", "sheet", file])));
      } catch (e) { return send(res, e.status || 500, { error: e.message }); }
    }
    if (req.method === "GET" && url.pathname === "/api/explainers/facts") {
      // The fact registry, read only (py/studio/facts.py): the editor's fact chips and its Facts & sources tab.
      try { return send(res, 200, await ask({ cmd: "explainer_facts" })); } catch (e) { return send(res, 500, { error: e.message }); }
    }
    if (req.method === "GET" && url.pathname === "/api/explainers/sheet") {
      const slug = url.searchParams.get("slug") || "";
      if (!isSlug(slug)) return send(res, 400, "slug", "text/plain");
      return sendFile(req, res, join(DATA, "explainers", "sheets", `${slug}.jpg`));
    }
    if (req.method === "POST" && (url.pathname === "/api/explainers/add" || url.pathname === "/api/explainers/queue")) {
      // add: a folder of scripts (or one file) on this computer becomes drafts, each render queued (one at a time).
      // queue: renders for drafts already made (`python -m studio explainer add PATH --queue URL` calls this).
      const b = await body(req);
      try {
        let made = [], out = {};
        if (url.pathname === "/api/explainers/add") {
          const path = String(b.path || "").trim();
          if (!path || /^(\\\\|\/\/)/.test(path) || !existsSync(path)) return send(res, 400, { error: "path: a folder of explainer scripts (*.json) on this computer" });
          out = await ask({ cmd: "explainer_add", path });
          made = out.made || [];
        } else {
          made = Array.isArray(b.slugs) ? b.slugs.filter((s) => isSlug(s)).slice(0, 200) : [];
          const listed = new Set(((await ask({ cmd: "explainer_list" })).scripts || []).filter((s) => s.made).map((s) => s.slug));
          const unknown = made.filter((s) => !listed.has(s));
          if (unknown.length) return send(res, 400, { error: `not explainer drafts: ${unknown.join(", ")}` });
        }
        const queued = b.render === false ? [] : made.map((s) => startRender(s).slug);
        return send(res, 200, { ...out, made, queued });
      } catch (e) { return send(res, e.status || 500, { error: e.message }); }
    }
    return false;
  }
  return async (/** @type {any} */ req, /** @type {any} */ res, /** @type {URL} */ url) => (await answer(req, res, url)) !== false;
}
