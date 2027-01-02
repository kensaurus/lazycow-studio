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
import { freeName, KEPT, sameName } from "../opening.mjs";

/** @param {Record<string, any>} use */
export function workspacesRoutes(use) {
  const { mainStudio, QUIET, HOME_DIR, WS_COLORS, readWorkspaces, writeWorkspaces, PINNED, ACTIVE_WS, workspacesView, summaryView, contentsView, guideView, guideAsk, projectsSummary, cleanName,
    setPending, stopForNow, pump, createWorkspace, forgetWorkspace, sampleProject, exportProject, importProject, bigBody, jobs, dropMusic, diskGuard, folderArg, restartSelf,
    send, body } = use;
  const taken = (/** @type {{id: string, name: string}} */ x) => ({ error: `There is already a project called ${x.name}. Open it, or give this one another name.`, code: "name_taken", id: x.id, name: x.name, free: freeName(workspacesView().list, x.name) });
  const nameOf = (/** @type {string} */ id) => workspacesView().list.find((/** @type {any} */ x) => x.id === id)?.name || id;
  /** A studio started for one project never switches. With {there: true} it hands the wish to the main studio and answers
   *  when that one has the project open: {url}. Without it, the refusal says where to go. */
  async function openElsewhere(/** @type {any} */ b, /** @type {any} */ res) {
    if (!workspacesView().list.some((/** @type {any} */ x) => x.id === b.id)) return send(res, 404, { error: "no such project" });
    const only = `This studio shows only the project ${nameOf(PINNED)}`, main = await mainStudio();
    if (!main) return send(res, 409, { error: `${only}, and the main studio is not running. Start the main studio, then open ${nameOf(b.id)} there.`, code: "no_main" });
    if (b.there !== true || main.locked) return send(res, 409, { error: `${only}. Open ${nameOf(b.id)} in the main studio: ${main.url}${main.locked ? " (it asks for its token; if that studio also shows one project, the main studio is not running: start it first)" : ""}`, code: "pinned", url: main.url });
    if (main.running === b.id) return send(res, 200, { url: main.url });
    if (main.elsewhere[b.id]) return send(res, 200, { url: main.elsewhere[b.id] });
    const r = await fetch(`${main.url}api/workspaces/switch`, { method: "POST", headers: { "content-type": "application/json", origin: main.url.slice(0, -1) }, body: JSON.stringify({ id: b.id, whenIdle: true }), signal: AbortSignal.timeout(15_000) });
    const d = /** @type {any} */ (await r.json().catch(() => ({})));
    if (!r.ok) return send(res, r.status, { error: d.error || "The main studio did not open it. Try again there.", code: d.code });
    if (d.waiting) return send(res, 200, { url: main.url, waiting: d.waiting });
    for (const until = Date.now() + 45_000; Date.now() < until;) {  // it restarts on the other project
      await new Promise((ok) => setTimeout(ok, 700));
      if ((await mainStudio())?.running === b.id) return send(res, 200, { url: main.url });
    }
    return send(res, 504, { error: `The main studio did not come back within 45 seconds. Look at ${main.url}, or start it again.`, code: "timeout" });
  }
  async function answer(/** @type {any} */ req, /** @type {any} */ res, /** @type {URL} */ url) {
    /* ---------- projects (workspaces) ---------- */
    if (req.method === "GET" && url.pathname === "/api/summary") return send(res, 200, await summaryView());
    if (req.method === "GET" && url.pathname === "/api/contents") return send(res, 200, await contentsView());
    if (req.method === "GET" && url.pathname === "/api/guide") { const q = (url.searchParams.get("ask") || "").trim(); return send(res, 200, q ? { answer: await guideAsk(q) } : await guideView()); }
    if (req.method === "GET" && url.pathname === "/api/projects/summary") return send(res, 200, await projectsSummary());
    if (req.method === "GET" && url.pathname === "/api/workspaces") {
      return send(res, 200, workspacesView());
    }
    if (req.method === "POST" && url.pathname === "/api/workspaces") {
      const b = await body(req), clash = sameName(workspacesView().list, cleanName(b.name));
      if (clash) return send(res, 409, taken(clash));
      const made = createWorkspace(b, null, { back: true });
      return send(res, 200, { made: made.id, ...(made.back ? { back: true } : {}), ...workspacesView() });
    }
    /* The sample cafe: a project with footage in it, to try the studio before adding a folder of your own. Opening it is
       the caller's next step (/api/workspaces/switch); the studio then reads its clips and drafts one reel by itself. */
    if (req.method === "POST" && url.pathname === "/api/workspaces/sample") {
      if (PINNED) return send(res, 409, { error: `This window shows only the project ${nameOf(PINNED)}. Open the main studio and make the sample there.`, code: "pinned" });
      if (QUIET) return send(res, 409, { error: "This studio is for looking only, so it would never make the sample's reel. Start it without STUDIO_QUIET=1 to try the sample." });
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
        const clash = n === cleanName(workspacesView().list.find((/** @type {any} */ y) => y.id === b.id)?.name) ? null : sameName(workspacesView().list, n, b.id);
        if (clash) return send(res, 409, taken(clash));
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
    /* Switch project. A render or upload in flight is never cut off: with jobs running the switch waits (whenIdle, the
       page's default) and happens by itself. It waits for what runs now; the renders still in the line go on when this
       project is open again. {after: "all"} finishes the whole line first; {cancel: true} drops a waiting switch. */
    if (req.method === "POST" && url.pathname === "/api/workspaces/switch") {
      const b = await body(req);
      if (PINNED && b.cancel !== true) return openElsewhere(b, res);
      if (b.cancel === true) { setPending(null); pump(); return send(res, 200, workspacesView()); }
      const w = readWorkspaces();
      if (b.id !== "main" && !w.list.some((y) => y.id === b.id)) return send(res, 404, { error: "no such project" });
      dropMusic();
      const busy = [...jobs.values()].filter((j) => j.status === "queued" || j.status === "running");
      // "now": a render that starts again by itself is put back in its line, and the project opens at once (the sample's "Use my own
      // videos": half an hour of waiting for somebody else's coffee, 2 Jan 2027). Anything else that runs is waited for, as always.
      const now = busy.length > 0 && b.after === "now" && ACTIVE_WS?.sample && busy.every((j) => KEPT.includes(String(j.kind)));
      if (!now && busy.length && b.whenIdle === true) {
        setPending({ id: b.id, since: new Date().toISOString(), after: b.after === "all" ? "all" : "one" });
        pump();  // "all" after "one": the line moves again
        const v = workspacesView();
        return send(res, 202, { waiting: v.pending.busy, first: v.pending.what, ...v });
      }
      if (busy.length && !now) return send(res, 409, { error: `${busy.length} job${busy.length === 1 ? " is" : "s are"} still running (${busy[0].slug}: ${busy[0].label}). Switch when they finish, or stop them first.`, busy: busy.length });
      setPending(null);
      const fromName = w.list.find((y) => y.id === w.active)?.name || (w.active === "main" || !w.active ? "the main project" : w.active);
      w.active = b.id;
      writeWorkspaces(w);
      if (now) stopForNow(busy);  // after the file is written: a write that fails leaves the video and its line alone
      // Said on the other side of the restart (startup reads it): which project, when, and that bookings carry on.
      try { writeFileSync(join(HOME_DIR, "switched.json"), JSON.stringify({ from: fromName, to: b.id, at: new Date().toISOString() })); } catch { /* informational */ }
      send(res, 200, { switching: b.id });
      return restartSelf();
    }
    return false;
  }
  return async (/** @type {any} */ req, /** @type {any} */ res, /** @type {URL} */ url) => (await answer(req, res, url)) !== false;
}
