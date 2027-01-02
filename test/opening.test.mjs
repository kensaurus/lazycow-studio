/**
 * FILE: test/opening.test.mjs
 * PURPOSE: Opening another project while videos are being made waits for the one video being made, never for the whole
 *          line, says how far it is, and leaves the rest for the way back. And a name belongs to one project.
 * OVERVIEW: server/opening.mjs directly, then the real server (throwaway STUDIO_HOME) for the same-name answers.
 * USAGE: npm test
 */
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, test } from "node:test";
import { fileURLToPath } from "node:url";
import { freeName, holdsLine, openingView, sameName, timeToOpen, waitsFor } from "../server/opening.mjs";
import { cleanEnv } from "../server/routes/agent.mjs";
import { freePort } from "./helpers/free-port.mjs";

const jobs = [{ slug: "old", status: "done" }, { slug: "latte", status: "running", label: "drawing" }, { slug: "beans", kind: "build", status: "queued" }, { slug: "cups", kind: "build", status: "queued" }];
const read = { pct: (j) => (j.status === "running" ? 31.4 : 0), eta: (j) => ({ latte: 120, beans: 300, cups: 480 })[j.slug] ?? null };

test("another project opens after the video being made; the line behind it stands still and is counted", () => {
  const o = { id: "bakery", since: "2026-12-29T00:00:00Z", after: "one" };
  assert.equal(holdsLine(o), true);
  assert.deepEqual(waitsFor(o, jobs).map((j) => j.slug), ["latte"]);
  const v = openingView(o, jobs, "Bakery", read);
  assert.deepEqual([v.busy, v.paused, v.pct, v.left, v.slug, v.after], [1, 2, 31, 120, "latte", "one"]);
});

test("all first: it waits for the whole line and says when the last one is done", () => {
  const o = { id: "bakery", after: "all" };
  assert.equal(holdsLine(o), false);
  const v = openingView(o, jobs, "Bakery", read);
  assert.deepEqual([v.busy, v.paused, v.left], [3, 0, 480]);
  assert.equal(waitsFor({ id: "bakery" }, jobs).length, 3, "a wait an older version wrote down keeps its promise: the whole line");
});

test("nothing runs any more: it opens now, also with videos in the line", () => {
  const rest = jobs.filter((j) => j.status !== "running"), v = openingView({ id: "b", after: "one" }, rest, "B", read);
  assert.deepEqual([v.busy, v.paused, v.pct, v.left, v.what], [0, 2, 100, null, ""]);
  assert.equal(holdsLine(null), false);
});

test("a studio that has just started opens nothing before its line of videos was read back", () => {
  const o = { id: "bakery", after: "one" }, rest = [{ slug: "beans", kind: "build", status: "queued" }];
  assert.equal(timeToOpen(o, [], false), false, "the line is still on the disk: opening now would lose it");
  assert.equal(timeToOpen(o, rest, true), true);
  assert.equal(timeToOpen({ ...o, after: "all" }, rest, true), false);
  assert.equal(timeToOpen(null, [], true), false);
});

test("a booking that waits for Chrome ends first: only renders are written down for the way back", () => {
  const o = { id: "bakery", after: "one" }, book = { slug: "helper-latte-x", kind: "helper", status: "queued" };
  const line = [{ slug: "beans", kind: "build", status: "queued" }, { slug: "openings-beans", kind: "openings", status: "queued" }];
  assert.equal(timeToOpen(o, line, true), true);
  assert.equal(timeToOpen(o, [...line, book], true), false, "opening now would lose the booking");
  const v = openingView(o, [...line, book], "Bakery", read);
  assert.deepEqual([v.busy, v.paused, v.slug], [1, 2, "helper-latte-x"]);
});

test("the same name is found in any letters, and the free one keeps to 40", () => {
  const list = [{ id: "a", name: "Cafe Kumo" }, { id: "b", name: "cafe kumo 2" }, { id: "c", name: "カフェ雲" }];
  assert.equal(sameName(list, " cafe KUMO ")?.id, "a");
  assert.equal(sameName(list, "Cafe Kumo", "a"), null, "its own name is not a clash");
  assert.equal(freeName(list, "Cafe Kumo"), "Cafe Kumo 3");
  assert.equal(freeName(list, "カフェ雲"), "カフェ雲 2");
  const long = "x".repeat(40), next = freeName([{ id: "l", name: long }], long);
  assert.ok(next.length <= 40 && next !== long, next);
});

const home = mkdtempSync(join(tmpdir(), "lazycow-opening-")), data = join(home, "data");
let studio, base;
before(async () => {
  for (const d of ["renders", "projects", "footage"]) mkdirSync(join(data, d), { recursive: true });
  const port = await freePort();
  base = `http://127.0.0.1:${port}`;
  studio = spawn(process.execPath, [fileURLToPath(new URL("../server/review.mjs", import.meta.url))], { stdio: "ignore", env: { ...cleanEnv(process.env, {}), STUDIO_PORT: String(port), STUDIO_QUIET: "1", STUDIO_HOME: home, STUDIO_DATA: data,
    STUDIO_PROJECTS: join(data, "projects"), STUDIO_SOURCE: join(data, "footage"), STUDIO_PY: join(data, "no-python.exe"), STUDIO_TOOLS: join(data, "bin"), STUDIO_WATCH_MINUTES: "0", STUDIO_AUTO_DRAFTS: "0", STUDIO_API_TOKEN: "" } });
  for (const until = Date.now() + 40_000; Date.now() < until;) { if (await fetch(`${base}/api/health`).then((r) => r.ok, () => false)) return; await new Promise((r) => setTimeout(r, 150)); }
  throw new Error("the studio did not start");
});
after(async () => { if (studio && studio.exitCode === null) { studio.kill(); await new Promise((ok) => studio.once("exit", ok)); } rmSync(home, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); });
const post = async (path, b) => { const r = await fetch(base + path, { method: "POST", headers: { "content-type": "application/json", origin: base }, body: JSON.stringify(b) }); return { status: r.status, ...await r.json() }; };

test("a second project of the same name is refused, with the one that is there and a free name", async () => {
  const one = await post("/api/workspaces", { name: "Tester" });
  assert.equal(one.status, 200); assert.equal(one.made, "tester");
  const two = await post("/api/workspaces", { name: "tester " });
  assert.deepEqual([two.status, two.code, two.id, two.free], [409, "name_taken", "tester", "Tester 2"]);
  assert.match(two.error, /already a project called Tester/);
  const other = await post("/api/workspaces", { name: "Tester 2" });
  assert.equal(other.status, 200);
  const renamed = await post("/api/workspaces/edit", { id: other.made, name: "TESTER" });
  assert.deepEqual([renamed.status, renamed.code], [409, "name_taken"]);
  assert.equal((await post("/api/workspaces/edit", { id: "tester", name: "tester" })).status, 200, "its own name in other letters");
  // The first project counts too, by the name it shows: the one in .env where there is one, else the one given in Settings.
  writeFileSync(join(data, "brand.json"), JSON.stringify({ name: "Slow Rails" }));
  const main = (await (await fetch(`${base}/api/workspaces`)).json()).list.find((x) => x.id === "main").name;
  assert.notEqual(main, "Main");
  const first = await post("/api/workspaces", { name: main.toUpperCase() });
  assert.deepEqual([first.status, first.id, first.name], [409, "main", main]);
  // And the other way round: Settings cannot give the first project a name from the list. Where .env names it, that name stays on the list.
  if (main === "Slow Rails") {
    const said = await post("/api/brand", { name: "tester" });
    assert.deepEqual([said.status, said.code], [409, "name_taken"]);
    assert.notEqual((await post("/api/brand", { name: "slow rails", link: "https://example.com" })).status, 409, "its own name is no clash: the rest of the form still saves");
  }
});

test("leaving the sample for your own videos does not wait for the sample's video: it goes back in its line (2 Jan 2027)", async () => {
  const { workspacesRoutes } = await import("../server/routes/workspaces.mjs");
  const ask = async (/** @type {any[]} */ running, /** @type {any} */ asked, sample = true) => {
    const seen = { stopped: 0, pending: /** @type {any} */ (null), restarted: 0, code: 0, active: "sample", before: -1 }, w = { active: "sample", list: [{ id: "sample", name: "Sample" }] };
    const handle = workspacesRoutes(/** @type {any} */ ({ jobs: new Map(running.map((j) => [j.slug, j])), body: async () => asked, send: (/** @type {any} */ _r, /** @type {number} */ code) => { seen.code = code; },
      ACTIVE_WS: { id: "sample", sample }, readWorkspaces: () => w, writeWorkspaces: () => { seen.active = w.active; seen.before = seen.stopped; }, setPending: (/** @type {any} */ v) => { seen.pending = v; }, stopForNow: () => { seen.stopped++; }, pump: () => {}, dropMusic: () => {},
      workspacesView: () => ({ pending: { busy: 1, what: "" } }), restartSelf: () => { seen.restarted++; }, HOME_DIR: join(tmpdir(), "no-such-folder-lc") }));
    await handle({ method: "POST" }, {}, new URL("http://x/api/workspaces/switch"));
    return seen;
  };
  const render = { slug: "cafe", status: "running", kind: "build" }, booking = { slug: "post-due", status: "running", kind: "post" };
  const now = await ask([render], { id: "main", whenIdle: true, after: "now" });
  assert.deepEqual([now.stopped, now.restarted, now.pending, now.active, now.code], [1, 1, null, "main", 200]);
  assert.equal(now.before, 0, "the project list is written before the render is stopped");
  const own = await ask([render], { id: "main", whenIdle: true, after: "now" }, false);
  assert.deepEqual([own.stopped, own.restarted, own.code], [0, 0, 202], "only the sample is left at once: a render of a booked video is waited for");
  const held = await ask([render, booking], { id: "main", whenIdle: true, after: "now" });
  assert.deepEqual([held.stopped, held.restarted, held.code], [0, 0, 202], "a post that is going out is never cut off");
  const usual = await ask([render], { id: "main", whenIdle: true });
  assert.deepEqual([usual.stopped, usual.restarted, usual.pending.after], [0, 0, "one"], "every other switch waits as before");
});
