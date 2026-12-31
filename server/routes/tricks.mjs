/**
 * FILE: server/routes/tricks.mjs
 * PURPOSE: Films carried by one picture idea (py/studio/trick.py): ideas made from this library, the live rough of a script,
 *          and the drawing code that plays it in the page.
 * OVERVIEW: tricksRoutes(use) takes what the routes need from server/review.mjs and returns handle(req, res, url): true when it
 *           answered the request, false when the path is not one of these. Checking, saving and rendering are the explainers'
 *           own (server/routes/explainers.mjs): a trick film is an explainer script.
 * USAGE: an entry in ROUTES, server/review.mjs (after the host, origin and token rules: never call it before them)
 */
import { createRequire } from "node:module";
import { readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { sharedRead } from "../shared-reads.mjs";

/** The film's own drawing (src/trick/) as one script for the page, so the rough and the film cannot differ. Built when it
    is first asked for, and again when one of its files changes. */
const built = { at: 0, js: "" };
export async function trickScript() {
  const dir = fileURLToPath(new URL("../../src/trick", import.meta.url)), at = Math.max(...readdirSync(dir).map((f) => statSync(join(dir, f)).mtimeMs));
  if (built.at === at) return built.js;
  const esbuild = createRequire(createRequire(import.meta.url).resolve("@remotion/bundler"))("esbuild");  // the one the renders use
  const r = await esbuild.build({ entryPoints: [join(dir, "preview.tsx")], bundle: true, write: false, minify: true, format: "iife", globalName: "LazycowTrick", define: { "process.env.NODE_ENV": '"production"' }, logLevel: "silent" });
  Object.assign(built, { at, js: r.outputFiles[0].text });
  return built.js;
}

/** @param {Record<string, any>} use */
export function tricksRoutes(use) {
  const { ask, askWorker, send, body } = use;
  const plain = (/** @type {any} */ e) => String(e?.message || e).replace(/^(ValueError|KeyError|RuntimeError): /, "").replace(/ \([\w.]+:\d+\)$/, "");
  async function answer(/** @type {any} */ req, /** @type {any} */ res, /** @type {URL} */ url) {
    if (req.method === "GET" && url.pathname === "/api/tricks") {
      const lang = url.searchParams.get("lang") === "ja" ? "ja" : "en", turn = Math.max(0, Math.min(40, Math.floor(Number(url.searchParams.get("turn"))) || 0)), set = url.searchParams.get("set") || "";
      if (set && !/^[a-z]{1,20}$/.test(set)) return send(res, 400, { error: "set: the name of one set, as GET /api/tricks lists them" });
      // Looking through the whole library takes seconds the first time, so the second helper does it and no page waits; the answer is good for ten minutes or until something is written.
      try { return send(res, 200, await sharedRead(`tricks:${lang}:${turn}:${set}`, () => askWorker({ cmd: "tricks", action: "ideas", lang, turn, set }), Date.now, 600_000)); } catch (e) { return send(res, 500, { error: plain(e) }); }
    }
    if (req.method === "GET" && url.pathname === "/api/tricks/drawing.js") {
      try { return send(res, 200, await trickScript(), "text/javascript; charset=utf-8"); } catch (e) { return send(res, 500, { error: `the live rough could not be built: ${plain(e)}` }); }
    }
    if (req.method === "POST" && url.pathname === "/api/tricks/rough") {
      const b = await body(req);
      if (!b.script || typeof b.script !== "object" || Array.isArray(b.script)) return send(res, 400, { error: "script: the film's JSON object" });
      try { return send(res, 200, await ask({ cmd: "tricks", action: "rough", script: b.script })); } catch (e) { return send(res, 400, { error: plain(e) }); }
    }
    return false;
  }
  return async (/** @type {any} */ req, /** @type {any} */ res, /** @type {URL} */ url) => (await answer(req, res, url)) !== false;
}
