/**
 * FILE: test/project-files.test.mjs
 * PURPOSE: Merge, move, export and import between projects (server/routes/projects.mjs): the order of the steps, and that
 *          a step that fails removes nothing.
 * OVERVIEW: The routes with a stand-in for py/studio/bundle.py that writes down each step.
 * USAGE: npm test
 */
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, beforeEach, test } from "node:test";
import { projectRoutes } from "../server/routes/projects.mjs";

const home = mkdtempSync(join(tmpdir(), "lazycow-projects-"));
after(() => rmSync(home, { recursive: true, force: true }));
let steps, list, gone, jobs, broken;
beforeEach(() => {
  steps = []; gone = []; jobs = []; broken = "";
  list = ["one", "two"].map((id) => ({ id, name: id.toUpperCase(), data: join(home, id), color: "#2563eb" }));
  mkdirSync(join(home, "one", "product", "demo"), { recursive: true });
  writeFileSync(join(home, "one", "product", "demo", "kit.json"), JSON.stringify({ app: { name: "My Demo" } }));
});
const routes = projectRoutes({ home, envOf: (id) => id, list: () => list, elsewhere: () => ({}), path: (p) => p, color: () => "#2563eb", turn: (f) => f(), busy: () => jobs,
  create: ({ name }) => { const x = { id: "new", name, data: join(home, "new") }; list.push(x); return x; }, bring: (b) => { list.push({ id: "in", name: b.name, data: join(home, "in") }); return { made: "in", name: b.name, reels: 2 }; },
  forget: (id) => { gone.push(id); }, backup: async (id) => { steps.push(`backup ${id}`); return { name: "b.zip" }; },
  body: async (r) => r.said, send: (res, status, body) => Object.assign(res, { status, said: body }),
  result: async (module, action, input, { env }) => {
    steps.push(`${action} ${env}`);
    if (action === broken) throw Object.assign(new Error("the disk is full"), { status: 500 });
    if (action === "pack") { writeFileSync(input.out, "zip"); return { bytes: 3, apps: 1, reels: 2, keys: {}, footage: [] }; }
    return { look: { name: "ONE" }, unpack: { apps: [{ name: "demo" }], same: 0 }, remove: { stayed: 0 } }[action];
  } });
async function ask(path, said) {
  const res = {};
  assert.equal(await routes({ method: "POST", headers: { "content-type": "application/json" }, said }, res, new URL(`http://x${path}`)), true);
  assert.deepEqual(readdirSync(join(home, "exports"), { withFileTypes: false }).filter((f) => f.startsWith(".")), [], "nothing half made is left");
  return res;
}
mkdirSync(join(home, "exports"), { recursive: true });

test("a merge backs up the project that changes, then copies", async () => {
  const r = await ask("/api/workspaces/merge", { from: "one", to: "two" });
  assert.equal(r.status, 200);
  assert.deepEqual(steps, ["backup two", "pack one", "unpack two"]);
  assert.equal((await ask("/api/workspaces/merge", { from: "one", to: "one" })).status, 400);
  assert.equal((await ask("/api/workspaces/merge", { from: "one", to: "none" })).status, 404);
});

test("an app is removed only after it was copied, and stays when it is a copy or a step failed", async () => {
  const r = await ask("/api/workspaces/move-app", { from: "one", app: "My Demo", to: "two" });
  assert.deepEqual([r.status, steps], [200, ["pack one", "unpack two", "remove one"]]);
  steps = [];
  assert.equal((await ask("/api/workspaces/move-app", { from: "one", app: "demo", to: "two", copy: true })).said.copied, true);
  assert.deepEqual(steps, ["pack one", "unpack two"]);
  steps = []; broken = "unpack";
  const bad = await ask("/api/workspaces/move-app", { from: "one", app: "demo", name: "Demo" });
  assert.deepEqual([bad.status, bad.said.error, steps, gone], [500, "the disk is full", ["pack one", "unpack new"], ["new"]]);
  assert.match((await ask("/api/workspaces/move-app", { from: "one", app: "nope", to: "two" })).said.error, /It has: demo/);
});

test("a project that is making a video is left alone", async () => {
  jobs = [{ slug: "pv-demo--social-9x16", status: "running" }];
  const r = await ask("/api/workspaces/merge", { from: "one", to: "two" });
  assert.deepEqual([r.status, r.said.code, steps], [409, "busy", []]);
});

test("a saved project is a named file, the newest five are kept, and it comes back as a new project", async () => {
  let r;
  for (let i = 0; i < 7; i++) r = await ask("/api/workspaces/pack", { id: "one" });
  assert.match(r.said.name, /^one-\d{8}-[0-9a-f]{4}\.lazycow\.zip$/);
  assert.equal(readdirSync(join(home, "exports")).length, 5);
  steps = [];
  assert.equal((await ask("/api/workspaces/unpack", { file: r.said.file })).said.made, "in");
  assert.deepEqual(steps, ["look main", "unpack in"]);
  broken = "unpack";
  await ask("/api/workspaces/unpack", { file: r.said.file });
  assert.deepEqual(gone, ["in"]);
  assert.equal((await ask("/api/workspaces/unpack", { file: join(home, "none.zip") })).status, 404);
});
