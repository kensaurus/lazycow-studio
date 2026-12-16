/**
 * FILE: test/health.test.mjs
 * PURPOSE: The system check says the right thing on weak, average and strong machines, and the ETA is sane.
 * USAGE: npm test
 */
import assert from "node:assert/strict";
import test from "node:test";
import { addJob, etaSeconds, guessBuildSeconds, judgeSystem, medianSeconds, recentJobs, REFERENCE_SECONDS } from "../server/health.mjs";

const strong = {
  threads: 32, cpuModel: "x", ramGb: 32, freeRamGb: 20, diskFreeGb: 400, reelGb: 0.5, dataDir: "E:\\studio",
  python: true, ffmpeg: true, dataWritable: true, mediaReachable: true, helper: "ready", hardware: ["AMD"],
  buildSeconds: 396, buildSecondsSource: "measured",
};

test("a strong desktop passes every check", () => {
  const r = judgeSystem(strong);
  assert.equal(r.verdict, "ok");
  assert.ok(r.checks.every((c) => c.level === "ok"), JSON.stringify(r.checks.filter((c) => c.level !== "ok")));
  assert.match(r.checks.find((c) => c.id === "disk").found, /room for about 800 more reels/);
});

test("a 4-thread, 8 GB laptop works but is told it is slow, with a fix for each", () => {
  const r = judgeSystem({ ...strong, threads: 4, ramGb: 8, freeRamGb: 2 });
  assert.equal(r.verdict, "slow");
  for (const id of ["cpu", "ram"]) {
    const c = r.checks.find((x) => x.id === id);
    assert.equal(c.level, "slow");
    assert.ok(c.fix.length > 10, `${id} needs advice`);
  }
});

test("a 2-thread machine, a full disk or a missing engine blocks rendering", () => {
  assert.equal(judgeSystem({ ...strong, threads: 2 }).verdict, "blocked");
  assert.equal(judgeSystem({ ...strong, diskFreeGb: 1.2 }).verdict, "blocked");
  assert.equal(judgeSystem({ ...strong, python: false }).verdict, "blocked");
  const down = judgeSystem({ ...strong, helper: "down", helperError: "boom" });
  assert.equal(down.checks.find((c) => c.id === "helper").found, "stopped: boom");
  assert.equal(down.verdict, "ok", "a stopped helper restarts by itself: it must not read as an underpowered computer");
  assert.equal(down.service, "slow");
});

test("an unplugged footage drive warns as a service problem, not a weak computer", () => {
  const r = judgeSystem({ ...strong, mediaReachable: false });
  assert.equal(r.verdict, "ok");
  assert.equal(r.service, "slow");
});

test("the hardware encoder line is information, never a failure", () => {
  assert.equal(judgeSystem({ ...strong, hardware: [] }).verdict, "ok");
});

test("median and ETA use real history and stay positive", () => {
  const rows = [300, 400, 500, 9999].map((s, i) => ({ kind: "build", status: i === 3 ? "error" : "done", seconds: s }));
  assert.equal(medianSeconds(rows, "build"), 400);
  assert.equal(medianSeconds(rows, "remix"), null);
  assert.equal(etaSeconds({ elapsed: 100, pct: 0, typical: 400 }), 300);
  assert.equal(etaSeconds({ elapsed: 200, pct: 50, typical: 400 }), 200);
  assert.ok(etaSeconds({ elapsed: 600, pct: 90, typical: 400 }) > 0, "past the typical time, progress decides");
  assert.equal(etaSeconds({ elapsed: 5, pct: 0, typical: null }), null);
});

test("a machine with no history gets a longer guess the fewer threads it has", () => {
  assert.ok(guessBuildSeconds(4) > guessBuildSeconds(16));
  assert.equal(guessBuildSeconds(32), REFERENCE_SECONDS, "the same reference as npx lazycow doctor");
});

test("hourly readings never push the real builds out of the history the typical time comes from", () => {
  const build = (seconds) => ({ kind: "build", status: "done", seconds }), read = { kind: "helper", status: "done", seconds: 20 };
  const rows = [...Array(120).fill(0).map(() => build(350)), ...Array(499).fill(read), build(580)];
  const kept = recentJobs(rows);
  assert.equal(medianSeconds(kept, "build"), 350, "not the 580 s of the one build left in the last 500");
  assert.equal(kept.filter((r) => r.kind === "build").length, 30);
  assert.equal(kept.at(-1), rows.at(-1), "oldest first, as before");
  assert.deepEqual(recentJobs(rows.slice(-10)), rows.slice(-10));
});

test("the renders stay in the history while the studio runs, not only when it starts", () => {
  const rows = [...Array(40).fill(0).map(() => ({ kind: "build", status: "done", seconds: 350 })), ...Array(500).fill(0).map(() => ({ kind: "post", status: "done", seconds: 2 }))];
  const history = recentJobs(rows);
  for (let i = 0; i < 1200; i++) addJob(history, { kind: "watch", status: "done", seconds: 5 });
  assert.equal(history.filter((r) => r.kind === "build").length, 30);
  assert.equal(history.length, 530, "and it does not grow");
  assert.equal(medianSeconds(history, "build"), 350);
  const run = { kind: "build", status: "done", seconds: 400 };
  addJob(history, run);
  assert.equal(history.at(-1), run);
  assert.equal(history.filter((r) => r.kind === "build").length, 30, "a new render replaces the oldest");
});
