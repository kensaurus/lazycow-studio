/**
 * FILE: test/newer-data-server.test.mjs
 * PURPOSE: The real server on a project a newer Lazycow used last: it says so, starts nothing, and leaves the newer one's waiting
 *          videos where they are, also when it is closed or updated (they were wiped, found before 0.75.0 went out).
 * USAGE: npm test
 */
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { withHeld } from "../server/render-line.mjs";
import { cleanEnv } from "../server/routes/agent.mjs";
import { freePort } from "./helpers/free-port.mjs";

test("the old line stays behind what a person starts now, and a video started again is not in it twice", () => {
  const held = [{ slug: "a", kind: "build" }, { slug: "b", kind: "build" }];
  assert.deepEqual(withHeld([{ slug: "b", kind: "build", starts: 1 }], held).map((j) => j.slug), ["b", "a"]);
  assert.deepEqual(withHeld([], held).map((j) => j.slug), ["a"], "b was made: it does not come back");
});

test("an older Lazycow leaves the newer one's line alone, also when it is closed", async (t) => {
  const home = mkdtempSync(join(tmpdir(), "lazycow-newer-")), data = join(home, "data"), line = join(data, "renders", "queue.json");
  for (const d of ["renders", "catalog", "projects"]) mkdirSync(join(data, d), { recursive: true });
  const was = JSON.stringify([{ slug: "one", kind: "build", queued: 1, later: "a field this version does not know" }, { slug: "two", kind: "build", queued: 2 }]);
  writeFileSync(line, was); writeFileSync(join(data, "opened-by.json"), JSON.stringify({ version: "99.0.0", at: new Date().toISOString() }));
  const port = await freePort(), base = `http://127.0.0.1:${port}`;
  const studio = spawn(process.execPath, [fileURLToPath(new URL("../server/review.mjs", import.meta.url))], { stdio: "ignore", env: { ...cleanEnv(process.env), STUDIO_QUIET: "", STUDIO_PORT: String(port), STUDIO_HOST: "127.0.0.1", STUDIO_PROJECT: "", STUDIO_HOME: join(home, "home"), STUDIO_DATA: data, STUDIO_RENDERS: join(data, "renders"), STUDIO_PROJECTS: join(data, "projects"), STUDIO_SOURCE: join(data, "footage"), STUDIO_HELPER_BROWSER: "own" } });
  const gone = new Promise((ok) => studio.once("exit", ok));
  t.after(async () => { if (studio.exitCode === null) { studio.kill(); await gone; } rmSync(home, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); });
  const call = async (/** @type {string} */ path, /** @type {any} */ b) => { const r = await fetch(base + path, { method: b ? "POST" : "GET", headers: { "content-type": "application/json", origin: base, "sec-fetch-site": "same-origin" }, body: b && JSON.stringify(b) }); return { status: r.status, ...(await r.json().catch(() => ({}))) }; };
  let health = /** @type {any} */ (null);
  for (const until = Date.now() + 40_000; Date.now() < until && !health;) health = await call("/api/health").catch(() => null) || await new Promise((r) => setTimeout(r, 150));
  assert.equal(health?.newerData, "99.0.0");
  await new Promise((r) => setTimeout(r, 3000));  // the line of before the start is taken up after 2.5 s on a healthy project
  assert.equal(readFileSync(line, "utf8"), was);
  const setup = await call("/api/setup", { action: "set", id: "ui.lang", value: "en" });
  assert.doesNotMatch(String(setup.error || ""), /second studio/, "it is the only studio this person has");
  assert.equal((await call("/api/stop", {})).stopping, true);
  await gone;
  assert.deepEqual(JSON.parse(readFileSync(line, "utf8")), JSON.parse(was), "closing it, or updating, keeps the videos that wait");
});
