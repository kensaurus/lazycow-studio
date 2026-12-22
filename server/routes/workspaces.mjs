/**
 * FILE: server/routes/workspaces.mjs
 * PURPOSE: The projects of this studio: the list and its numbers, a new one, the sample cafe, export and import of the settings,
 *          edit, take off the list (files stay) and switch. A project as one file, merge and move: projects.mjs.
 * OVERVIEW: workspacesRoutes(use) takes what the routes need from server/review.mjs and returns handle(req, res, url): true when it
 *           answered the request, false when the path is not one of these.
 * USAGE: an entry in ROUTES, server/review.mjs (after the host, origin and token rules: never call it before them)
 */
import { existsSync, mkdirSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";

/** @param {Record<string, any>} use */
export function workspacesRoutes(use) {
  const { QUIET, HOME_DIR, WS_COLORS, readWorkspaces, writeWorkspaces, PINNED, ACTIVE_WS, workspacesView, summaryView, projectsSummary, cleanName,
    setPending, createWorkspace, forgetWorkspace, sampleProject, exportProject, importProject, bigBody, jobs, diskGuard, folderArg, restartSelf,
    send, body } = use;
  async function answer(/** @type {any} */ req, /** @type {any} */ res, /** @type {URL} */ url) {
    /* ---------- projects (workspaces) ---------- */
    if (req.method === "GET" && url.pathname === "/api/summary") return send(res, 200, await summaryView());
    if (req.method === "GET" && url.pathname === "/api/projects/summary") return send(res, 200, await projectsSummary());
    if (req.method === "GET" && url.pathname === "/api/workspaces") {
      return send(res, 200, workspacesView());
    }
    if (req.method === "POST" && url.pathname === "/api/workspaces") {
      const b = await body(req);
      const made = createWorkspace(b, null, { back: true });
      return send(res, 200, { made: made.id, ...(made.back ? { back: true } : {}), ...workspacesView() });
    }
    /* The sample cafe: a project with footage in it, to try the studio before adding a folder of your own. Opening it is
       the caller's next step (/api/workspaces/switch); the studio then reads its clips and drafts one reel by itself. */
    if (req.method === "POST" && url.pathname === "/api/workspaces/sample") {
      if (PINNED) return send(res, 409, { error: `This studio is pinned to the project ${PINNED} (STUDIO_PROJECT); make the sample in the main studio.` });
      if (QUIET) return send(res, 409, { error: "This studio is for looking only (STUDIO_QUIET=1), so it would never make the sample's reel." });
      const b = await body(req);
      mkdirSync(HOME_DIR, { recursive: true });
      diskGuard(HOME_DIR);
      return send(res, 200, { ...await sampleProject(b.lang === "ja" ? "ja" : "en"), ...workspacesView() });
    }
    if (req.method === "GET" && url.pathname === "/api/workspaces/export") {
      const out = exportProject();
      const file = (out.name || "project").toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "project";
      res.writeHead(200, { "Content-Type": "application/json; charset=utf-8", "Content-Disposition": `attachment; filename="${file}.lazycow.json"`, "Cache-Control": "no-store" });
      return res.end(JSON.stringify(out, null, 1));
    }
    if (req.method === "POST" && url.pathname === "/api/workspaces/import") {
      try {
        const b = await bigBody(req, 20 * 1024 * 1024);
        return send(res, 200, { ...importProject(b.bundle, b.name), ...workspacesView() });
      } catch (e) { return send(res, e.status || 500, { error: e.message }); }
    }
    if (req.method === "POST" && url.pathname === "/api/workspaces/edit") {
      const b = await body(req);
      const w = readWorkspaces();
      let x = w.list.find((y) => y.id === b.id);
      if (!x && b.id === "main") { x = { id: "main", env: {} }; w.list.unshift(x); }
      if (!x) return send(res, 404, { error: "no such project" });
      if (b.name !== undefined) {
        const n = cleanName(b.name);
        if (!n) return send(res, 400, { error: "A project needs a name.", code: "no_name" });
        x.name = n; if (x.id !== "main") x.env.STUDIO_WORKSPACE = n;
      }
      if (b.source !== undefined) {
        if (x.id === "main") return send(res, 400, { error: "The first project's footage folder is set in .env (STUDIO_SOURCE).", code: "bad_input" });
        const at = folderArg(b.source);
        if (!at || !existsSync(at) || !statSync(at).isDirectory()) return send(res, 400, { error: `There is no folder at ${String(b.source).slice(0, 200)}.`, code: "bad_input" });
        x.env.STUDIO_SOURCE = at;  // used when the project is opened next: the page opens it again
      }
      if (WS_COLORS.includes(b.color)) x.color = b.color;
      // The person's word that everyone in this project's footage agreed to be filmed: no consent reminder on each
      // reel. Approving still records consent per reel (review_actions), so the record stays per reel.
      if (typeof b.consentAll === "boolean") x.consentAll = b.consentAll;
      writeWorkspaces(w);
      return send(res, 200, workspacesView());
    }
    if (req.method === "POST" && url.pathname === "/api/workspaces/forget") {
      const b = await body(req);
      if (b.id === "main" || b.id === (ACTIVE_WS?.id || "main")) return send(res, 400, { error: "switch to another project first; the main one stays" });
      forgetWorkspace(b.id);
      return send(res, 200, workspacesView());
    }
    /* Switch project. A render or upload in flight is never cut off: with jobs running the switch waits for them
       (whenIdle, the page's default) and happens by itself when the last one ends; {cancel: true} drops a waiting one. */
    if (req.method === "POST" && url.pathname === "/api/workspaces/switch") {
      const b = await body(req);
      if (PINNED) return send(res, 409, { error: `This studio is pinned to the project ${PINNED} (STUDIO_PROJECT); switch in the main studio.` });
      if (b.cancel === true) { setPending(null); return send(res, 200, workspacesView()); }
      const w = readWorkspaces();
      if (b.id !== "main" && !w.list.some((y) => y.id === b.id)) return send(res, 404, { error: "no such project" });
      const busy = [...jobs.values()].filter((j) => j.status === "queued" || j.status === "running");
      if (busy.length && b.whenIdle === true) {
        setPending({ id: b.id, since: new Date().toISOString() });
        return send(res, 202, { waiting: busy.length, first: `${busy[0].slug}: ${busy[0].label}`, ...workspacesView() });
      }
      if (busy.length) return send(res, 409, { error: `${busy.length} job${busy.length === 1 ? " is" : "s are"} still running (${busy[0].slug}: ${busy[0].label}). Switch when they finish, or stop them first.`, busy: busy.length });
      setPending(null);
      const fromName = w.list.find((y) => y.id === w.active)?.name || (w.active === "main" || !w.active ? "the main project" : w.active);
      w.active = b.id;
      writeWorkspaces(w);
      // Said on the other side of the restart (startup reads it): which project, when, and that bookings carry on.
      try { writeFileSync(join(HOME_DIR, "switched.json"), JSON.stringify({ from: fromName, to: b.id, at: new Date().toISOString() })); } catch { /* informational */ }
      send(res, 200, { switching: b.id });
      return restartSelf();
    }
    return false;
  }
  return async (/** @type {any} */ req, /** @type {any} */ res, /** @type {URL} */ url) => (await answer(req, res, url)) !== false;
}
