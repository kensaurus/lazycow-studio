/**
 * FILE: server/routes/projects.mjs
 * PURPOSE: A project as one file, and what moves between projects of this studio: export, import, merge, an app moved or
 *          copied to another project (or given its own), and a backup of any project now.
 * OVERVIEW: projectRoutes(use) returns handle(req, res, url): true when it answered. Each step is py/studio/bundle.py run
 *           with the folders of the project it is about: pack in the one it leaves, unpack in the one it goes to, and only
 *           then remove. One at a time, and never while a video of either project is being made.
 * DEPENDENCIES: server/review.mjs hands in its project list, environments and answers.
 * USAGE: const projects = projectRoutes({ ... }); if (await projects(req, res, url)) return;
 */
import { randomBytes } from "node:crypto";
import { createReadStream, createWriteStream, existsSync, mkdirSync, readdirSync, readFileSync, renameSync, statSync, unlinkSync } from "node:fs";
import { join } from "node:path";
import { pipeline } from "node:stream/promises";

const KEEP = 5, MAX = 6 * 1024 ** 3, FILE = /^[\p{L}\p{N}-]{1,60}-\d{8}-[0-9a-f]{4}\.lazycow\.zip$/u;
const fail = (/** @type {number} */ status, /** @type {string} */ message, /** @type {string} */ code) => Object.assign(new Error(message), { status, code });

/** @param {Record<string, any>} use */
export function projectRoutes({ home, result, envOf, list, elsewhere, create, bring, forget, backup, body, send, turn, busy, color, path }) {
  const folder = join(home, "exports");
  const step = (/** @type {string} */ id, /** @type {string} */ action, /** @type {any} */ input) => result("studio.bundle", action, input,
    { timeoutMs: 20 * 60_000, start: "Projects", name: "studio.bundle", late: "That took longer than 20 minutes and was stopped. Nothing was removed.", env: envOf(id) });
  const project = (/** @type {any} */ id) => list().find((/** @type {any} */ x) => x.id === id) || (() => { throw fail(404, "There is no such project. GET /api/workspaces lists them.", "not_found"); })();
  /** A project whose videos are being made is left alone, also when another studio on this computer has it open. */
  async function free(/** @type {string[]} */ ...ids) {
    for (const id of ids) {
      const url = elsewhere()[id];
      const jobs = url ? await fetch(`${url}api/jobs`, { signal: AbortSignal.timeout(4000) }).then((r) => r.json(), () => ({})) : { jobs: busy(id) };
      const run = (jobs.jobs || []).filter((/** @type {any} */ j) => ["queued", "running"].includes(j.status));
      if (run.length) throw fail(409, `${project(id).name} is still making something (${run[0].slug}). Try again when it has finished.`, "busy");
    }
  }
  const tmp = () => { mkdirSync(folder, { recursive: true }); return join(folder, `.${randomBytes(6).toString("hex")}.part`); };
  const drop = (/** @type {string} */ f) => { try { unlinkSync(f); } catch { /* not there */ } };
  const pack = (/** @type {any} */ from, /** @type {any} */ more) => step(from.id, "pack", { name: from.name, color: from.color, ...more });
  /** Everything (or one app) of one project into another; the zip between them never leaves this computer and is removed. */
  async function carry(/** @type {any} */ from, /** @type {any} */ to, /** @type {string} */ app = "", leaves = false) {
    const out = tmp();
    try {
      const p = await pack(from, { out, near: true, ...(app ? { app, leaves } : {}) });
      return await step(to.id, "unpack", { file: out, plans: !app, keys: p.keys, footage: p.footage });
    } finally { drop(out); }
  }
  async function save(/** @type {any} */ b) {
    const from = project(b.id), out = tmp();
    const name = (from.name.normalize("NFKC").replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-|-$/g, "").slice(0, 40) || "project").toLowerCase();
    const file = `${name}-${new Date().toISOString().slice(0, 10).replaceAll("-", "")}-${randomBytes(2).toString("hex")}.lazycow.zip`;
    try {
      const made = await pack(from, { out, tz: from.tz || null, videos: b.videos !== false });
      renameSync(out, join(folder, file));
      const old = readdirSync(folder).filter((f) => FILE.test(f)).map((f) => ({ f, at: statSync(join(folder, f)).mtimeMs })).sort((x, y) => y.at - x.at);
      for (const x of old.slice(KEEP)) drop(join(folder, x.f));
      return { file: join(folder, file), url: `/api/workspaces/pack?file=${encodeURIComponent(file)}`, name: file, bytes: made.bytes, apps: made.apps, reels: made.reels };
    } finally { drop(out); }
  }
  async function take(/** @type {any} */ req, /** @type {URL} */ url) {
    if (/json/.test(req.headers["content-type"] || "")) {  // a file on this computer, by its path (a program, the MCP tool)
      const b = await body(req);
      if (!path(b.file) || !existsSync(b.file)) throw fail(404, "There is no file at that path.", "not_found");
      return add(b.file, b.name);
    }
    const file = tmp();
    if (Number(req.headers["content-length"] || 0) > MAX) throw fail(413, "That file is too large to be a project.", "too_big");
    try {
      let got = 0;
      await pipeline(req, async function* (/** @type {AsyncIterable<Buffer>} */ chunks) {
        for await (const c of chunks) { got += c.length; if (got > MAX) throw fail(413, "That file is too large to be a project.", "too_big"); yield c; }
      }, createWriteStream(file));
      return await add(file, url.searchParams.get("name"));
    } finally { drop(file); }
  }
  async function add(/** @type {string} */ file, /** @type {any} */ name) {
    const made = bring(await step("main", "look", { file }), typeof name === "string" ? name : "");
    try { return { ...made, ...await step(made.made, "unpack", { file, plans: "kept" }), reels: made.reels }; }
    catch (e) { forget(made.made); throw e; }
  }
  async function merge(/** @type {any} */ b) {
    const from = project(b.from), to = project(b.to);
    if (from.id === to.id) throw fail(400, "Pick two different projects.", "bad_input");
    await free(from.id, to.id);
    const kept = await backup(to.id);  // the project that changes, as it was
    return { ...await carry(from, to), from: from.name, to: to.name, backup: kept.error ? { error: kept.error } : { name: kept.name } };
  }
  /** An app by its kit's name (GET /api/product), or by the name people know it by when only one has it. */
  function kitOf(/** @type {any} */ from, /** @type {any} */ said) {
    const dir = join(from.data, "product"), all = existsSync(dir) ? readdirSync(dir).filter((k) => /^[a-z0-9][a-z0-9-]{0,39}$/.test(k) && existsSync(join(dir, k, "kit.json"))) : [];
    const like = all.includes(said) ? [said] : all.filter((k) => { try { return JSON.parse(readFileSync(join(dir, k, "kit.json"), "utf8")).app?.name === said; } catch { return false; } });
    if (like.length > 1) throw fail(400, `More than one app here is called ${said}: ${like.join(", ")}. Use one of these names.`, "bad_input");
    return like[0] || (() => { throw fail(404, `That app is not in ${from.name}.${all.length ? ` It has: ${all.join(", ")}.` : ""}`, "not_found"); })();
  }
  async function move(/** @type {any} */ b) {
    const from = project(b.from), fresh = !b.to, copy = b.copy === true;
    const app = kitOf(from, b.app);
    if (b.to === from.id) throw fail(400, "The app is in that project already.", "bad_input");
    await free(from.id, ...(b.to ? [project(b.to).id] : []));
    const to = fresh ? project(create({ name: b.name, color: color() }).id) : project(b.to);
    let got;
    try { got = await carry(from, to, app, !copy); if (!got.apps.length && !got.same) throw fail(500, "The app could not be copied, so nothing was changed.", "disk"); }
    catch (e) { if (fresh) forget(to.id); throw e; }
    const left = copy ? {} : await step(from.id, "remove", { app });
    return { ...got, ...left, copied: copy, from: from.name, to: to.name, id: to.id };
  }

  const POSTS = /** @type {Record<string, (b: any) => Promise<any>>} */ ({ "/api/workspaces/pack": save, "/api/workspaces/merge": merge, "/api/workspaces/move-app": move,
    "/api/workspaces/backup": async (b) => { const r = await backup(project(b.id).id); if (r.error) throw fail(409, r.error, "backup"); return r; } });
  return async function handle(/** @type {any} */ req, /** @type {any} */ res, /** @type {URL} */ url) {
    const at = url.pathname;
    if (req.method === "GET" && at === "/api/workspaces/pack") {
      const f = url.searchParams.get("file") || "", zip = join(folder, f);
      if (!FILE.test(f) || !existsSync(zip)) { send(res, 404, { error: "That file is no longer kept here. Make it again.", code: "not_found" }); return true; }
      res.writeHead(200, { "Content-Type": "application/zip", "Content-Length": statSync(zip).size, "Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent(f)}`, "Cache-Control": "no-store" });
      await pipeline(createReadStream(zip), res).catch(() => {});  // the download was stopped
      return true;
    }
    if (req.method !== "POST" || !(POSTS[at] || at === "/api/workspaces/unpack")) return false;
    try {
      const b = POSTS[at] ? await body(req) : null;
      send(res, 200, await turn(() => (b ? POSTS[at](b) : take(req, url))));
    } catch (/** @type {any} */ e) { if (!res.headersSent) send(res, e.status || 500, { error: e.message, code: e.code || "error" }); }
    return true;
  };
}
