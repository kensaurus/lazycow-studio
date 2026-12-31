/**
 * FILE: test/daily.test.mjs
 * PURPOSE: A Short a day from a camera: when a day is made by itself, when it is tried again and when it is not, and what
 *          the addresses let through. (Choosing and making the day: py/tests/test_daily.py.)
 * USAGE: npm test
 */
import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { dailyShorts } from "../server/daily.mjs";
import { MOST_STARTS } from "../server/recovery.mjs";
import { footageRoutes } from "../server/routes/footage.mjs";

const DAY = { camera: "garden", day: "2026-12-27" };

/** A studio with one day due; `end(job)` says how each try ends. */
function studio(t, end, more = {}) {
  const DATA = mkdtempSync(join(tmpdir(), "daily-")), did = [];
  t.after(() => rmSync(DATA, { recursive: true, force: true }));
  const use = {
    DATA, QUIET: false, ENV: {}, busy: () => false, diskGuard: () => {}, writeEvent: () => did.push("said"), ask: async () => [DAY],
    startRender: (slug, kind, o) => did.push(`render ${slug} ${kind} ${o.unlessApproved}`),
    startTask: (key, kind, args) => {
      did.push(args.join(" "));
      const job = { slug: key, kind, status: "running", lines: [], child: Object.assign(new EventEmitter(), { exitCode: 1 }) };
      setImmediate(() => { end(job); job.child.emit("exit"); });
      return job;
    }, ...more,
  };
  const tries = () => JSON.parse(readFileSync(join(DATA, "daily-tries.json"), "utf8"));
  // An hour goes by: what waited may be tried.
  const later = () => writeFileSync(join(DATA, "daily-tries.json"), JSON.stringify(Object.fromEntries(Object.entries(tries()).map(([k, v]) => [k, { ...v, next: 0 }]))));
  const daily = dailyShorts(use);
  return { did, later, daily, tick: async () => { const job = await daily.tick(); if (job) await new Promise((r) => job.child.on("exit", () => setImmediate(() => setImmediate(r)))); } };
}

test("a day that is due is made, rendered for Review, and never approved", async (t) => {
  const s = studio(t, (job) => Object.assign(job, { status: "done", result: { state: "made", slug: "day-garden-261227", day: DAY.day } }));
  await s.tick();
  assert.deepEqual(s.did, ["daily make garden --day=2026-12-27", "render day-garden-261227 build true", "said"]);
  assert.deepEqual(s.daily.retries(), {});
});

test("nothing starts while the computer renders, or when the studio is quiet", async (t) => {
  for (const more of [{ busy: () => true }, { QUIET: true }]) {
    const s = studio(t, () => {}, more);
    await s.tick();
    assert.deepEqual(s.did, []);
  }
});

test("a day with nothing to show waits, and is asked again later as often as it is due", async (t) => {
  const s = studio(t, (job) => Object.assign(job, { status: "done", result: { state: "nothing", code: "empty", day: DAY.day } }));
  await s.tick(); await s.tick();
  assert.equal(s.did.length, 1, "not again at the next look");
  for (let i = 0; i < 5; i++) { s.later(); await s.tick(); }
  assert.equal(s.did.length, 6);
  assert.equal(s.daily.retries()["garden 2026-12-27"].stopped, false);
});

test("a passing trouble is tried again a few times, then it waits for a person", async (t) => {
  const s = studio(t, (job) => Object.assign(job, { status: "error", lines: ["subprocess.TimeoutExpired: ffmpeg timed out after 120 seconds"] }));
  for (let i = 0; i < MOST_STARTS + 3; i++) { await s.tick(); s.later(); }
  assert.equal(s.did.length, MOST_STARTS);
  assert.equal(s.daily.retries()["garden 2026-12-27"].stopped, true);
});

test("a day that breaks a rule is not tried again by itself", async (t) => {
  const s = studio(t, (job) => Object.assign(job, { status: "error", lines: ["ValueError: the hook is too long"] }));
  await s.tick(); s.later(); await s.tick();
  assert.equal(s.did.length, 1);
});

test("a full disk or a helper that is starting ends the look, not the studio", async (t) => {
  for (const more of [{ diskGuard: () => { throw new Error("the disk is full"); } }, { ask: async () => { throw new Error("starting"); } }]) {
    const s = studio(t, () => {}, more), said = console.error;
    console.error = () => {};
    try { await s.tick(); } finally { console.error = said; }
    assert.deepEqual(s.did, []);
  }
});

/** One request to the footage routes. */
async function call(method, path, sent) {
  const did = [], out = {};
  const handler = footageRoutes({
    jobs: new Map(), send: (_, status, data) => { Object.assign(out, { status, data }); return true; }, body: async () => sent, jobView: (j) => j,
    ask: async (q) => { did.push(q); if (q.action === "save" && q.camera.hour > 23) throw new Error("hour: 0 to 23"); return { cameras: [{ id: "garden" }, { id: "sky", new: true }] }; },
    daily: { retries: () => ({}), make: (w) => { did.push(w); return { status: "running" }; } },
  });
  await (typeof handler === "function" ? handler : handler.answer)({ method, headers: {} }, {}, new URL(path, "http://127.0.0.1"));
  return { ...out, did };
}

test("the addresses take a camera's settings, and nothing that is not a folder of this computer", async () => {
  assert.equal((await call("GET", "/api/daily")).status, 200);
  assert.deepEqual((await call("POST", "/api/daily", { id: "garden", on: true, more: 1 })).did, [{ cmd: "daily", action: "save", camera: { id: "garden", on: true } }]);
  for (const from of ["", "-x", 5, "\\\\server\\share", "x".repeat(601)]) {
    const no = await call("POST", "/api/daily", { from });
    assert.deepEqual([no.status, no.did], [400, []], String(from));
  }
  assert.equal((await call("POST", "/api/daily", { id: "../x", on: true })).status, 400);
  const refused = await call("POST", "/api/daily", { id: "garden", hour: 99 });
  assert.deepEqual([refused.status, refused.data.error], [400, "hour: 0 to 23"]);
});

test("make one now: a camera that is set up, and a real day", async () => {
  const ok = await call("POST", "/api/daily/make", { id: "garden", day: "2026-12-27" });
  assert.deepEqual(ok.did.at(-1), { camera: "garden", day: "2026-12-27", again: false });
  assert.equal((await call("POST", "/api/daily/make", { id: "garden", day: "--again" })).status, 400);
  for (const id of ["sky", "nobody"]) assert.equal((await call("POST", "/api/daily/make", { id })).status, 404, id);
  assert.equal((await call("POST", "/api/daily/remove", { id: "--all" })).status, 400);
});

test("one film of many days: checked first, made under the same job, and rendered for Review", async (t) => {
  const asked = { from: "2026-12-10", to: "2026-12-30" };
  const ok = await call("POST", "/api/daily/make", { id: "garden", many: asked });
  assert.deepEqual(ok.did[0], { cmd: "daily", action: "check", many: asked });
  assert.equal(ok.did.at(-1).camera, "garden");
  assert.ok(ok.did.at(-1).many, "what the check gave back is what is made");
  for (const many of ["all", [], null]) assert.equal((await call("POST", "/api/daily/make", { id: "garden", many })).status, 400, String(many));
  assert.deepEqual((await call("GET", "/api/daily/days?id=garden")).did, [{ cmd: "daily", action: "there", id: "garden" }]);
  assert.equal((await call("GET", "/api/daily/days?id=../x")).status, 400);
  const s = studio(t, (job) => Object.assign(job, { status: "done", result: { state: "made", many: true, slug: "days-garden-261230", day: "2026-12-30", days: 19, left: {} } }));
  s.daily.make({ camera: "garden", many: asked });
  for (const end = Date.now() + 10_000; !s.did.includes("said") && Date.now() < end;) await new Promise((r) => setTimeout(r, 10));
  assert.deepEqual(s.did, [`daily days garden --with ${JSON.stringify(asked)}`, "render days-garden-261230 build true", "said"]);
});

test("a second film while one is being made is refused, not swallowed; the same one again is that one", async (t) => {
  let now = null;
  const s = studio(t, () => {}, { startTask: () => (now ||= { status: "running", lines: [], child: new EventEmitter() }) });
  const first = s.daily.make({ camera: "garden", many: { from: "2026-12-10" } });
  assert.equal(s.daily.make({ camera: "garden", many: { from: "2026-12-10" } }), first);
  for (const other of [{ camera: "garden", many: { from: "2026-12-11" } }, { camera: "garden" }]) assert.throws(() => s.daily.make(other), { status: 409 });
});
