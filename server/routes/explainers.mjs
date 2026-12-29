/**
 * FILE: server/routes/explainers.mjs
 * PURPOSE: Explainers (py/studio/explainer.py): the script library, one script, check and save, the preview sheet, the facts, and
 *          adding or queueing scripts from a folder.
 * OVERVIEW: explainersRoutes(use) takes what the routes need from server/review.mjs and returns handle(req, res, url): true when it
 *           answered the request, false when the path is not one of these.
 * USAGE: an entry in ROUTES, server/review.mjs (after the host, origin and token rules: never call it before them)
 */
import { createRequire } from "node:module";
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { isSlug } from "../trust.mjs";

/** The film's own drawing code (src/drawn.tsx) as one small script for the page, so the preview of a drawn scene and the
    film cannot differ. Built when it is first asked for, and again when the file changes. */
const drawn = { at: 0, js: "" };
export async function drawingScript() {
  const file = fileURLToPath(new URL("../../src/drawn.tsx", import.meta.url)), at = statSync(file).mtimeMs;
  if (drawn.at === at) return drawn.js;
  const esbuild = createRequire(createRequire(import.meta.url).resolve("@remotion/bundler"))("esbuild");  // the one the renders use
  const r = await esbuild.build({ entryPoints: [file], bundle: true, write: false, minify: true, format: "iife", globalName: "LazycowDrawn", define: { "process.env.NODE_ENV": '"production"' }, logLevel: "silent" });
  Object.assign(drawn, { at, js: r.outputFiles[0].text });
  return drawn.js;
}

/** Was this preview still made from an earlier script? Then its pictures show scenes that are not there any more. The
    script it was made from is kept beside it (tmp/); one just asked for (v in the address) is always shown. */
export function sheetIsOld(/** @type {string} */ dir, /** @type {string} */ slug) {
  const scenes = (/** @type {string} */ f) => { try { return JSON.stringify(JSON.parse(readFileSync(join(dir, f, `${slug}.json`), "utf8")).scenes); } catch { return null; } };
  const saved = scenes("scripts");
  return saved !== null && scenes("tmp") !== saved;
}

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
        // What a drawn scene can show, by name (shared/drawings.json): the page and an agent pick from the same list.
        return send(res, 200, { ...r, sheets, drawings: JSON.parse(readFileSync(new URL("../../shared/drawings.json", import.meta.url), "utf8")) });
      } catch (e) { return send(res, 500, { error: e.message }); }
    }
    if (req.method === "GET" && url.pathname === "/api/explainers/drawing.js") {
      try { return send(res, 200, await drawingScript(), "text/javascript; charset=utf-8"); } catch (e) { return send(res, 500, { error: `the drawing preview could not be built: ${e.message}` }); }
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
        // agent: an AI agent asks, so a video that has had its yes, or a place in the calendar, is never written over. replace false: nor any script there is.
        const r = await ask({ cmd: "explainer_save", script: b.script, agent: b.agent === true || Boolean(req.headers["x-lazycow-client"]), replace: b.replace !== false });
        if (r.refused) return send(res, 409, { ...r, error: r.errors[0], code: r.refused });
        if (!r.saved) return send(res, 422, r);
        const job = b.render === true ? jobView(startRender(r.slug)) : null;  // the render queue: one at a time
        return send(res, 200, { ...r, job });
      } catch (e) { return send(res, e.status || 500, { error: e.message }); }
    }
    /* A draft made by mistake, out of the list (29 Dec 2026: nothing in the console could remove one). Its files are kept in
       explainers/removed; one that is being made or was made is refused. */
    if (req.method === "POST" && url.pathname === "/api/explainers/discard") {
      const b = await body(req), slug = String(b.slug || "");
      if (!isSlug(slug)) return send(res, 400, { error: "slug" });
      if (["running", "queued"].includes(jobs.get(slug)?.status || "")) return send(res, 409, { error: "it is being made: stop the render first", code: "busy" });
      try { const r = await ask({ cmd: "explainer_discard", slug }); return send(res, r.removed ? 200 : 409, r); } catch (e) { return send(res, 500, { error: e.message }); }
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
      if (!Number(url.searchParams.get("v")) && sheetIsOld(join(DATA, "explainers"), slug)) return send(res, 404, "the script has changed since", "text/plain");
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
