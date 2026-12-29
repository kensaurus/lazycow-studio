/**
 * FILE: test/service.test.mjs
 * PURPOSE: The long-running Python helper gets going again by itself (server/service.mjs), checked with a small Node
 *          process in its place that really ends, hangs and answers.
 * USAGE: npm test
 */
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { limitMs, pythonService } from "../server/service.mjs";

const PROGRAM = `
const fs = require("fs"), log = process.argv[1], say = (o) => process.stdout.write(JSON.stringify(o) + "\\n");
fs.appendFileSync(log, "start\\n");
const starts = fs.readFileSync(log, "utf8").split("\\n").filter((l) => l === "start").length;
if (starts <= Number(process.argv[2] || 0)) { console.error("MemoryError: no room"); process.exit(3); }
say({ ready: true });
require("readline").createInterface({ input: process.stdin }).on("line", (l) => {
  const q = JSON.parse(l); fs.appendFileSync(log, q.cmd + "\\n");
  const first = fs.readFileSync(log, "utf8").split("\\n").filter((x) => x === q.cmd).length === 1;
  if (q.cmd.startsWith("dies") && (first || q.cmd === "dies-always")) process.exit(9);
  if (q.cmd === "hangs") { for (;;); }
  if (q.cmd === "wrong") return say({ _rid: q._rid, ok: false, error: "seconds: a number", input: true });
  say({ _rid: q._rid, ok: true, data: q.cmd });
});`;

function made(t, { badStarts = 0, ...o } = {}) {
  const dir = mkdtempSync(join(tmpdir(), "service-")), file = join(dir, "log"), said = [];
  const s = pythonService({ start: () => spawn(process.execPath, ["-e", PROGRAM, file, String(badStarts)]), reads: (q) => q.cmd !== "writes" && q.cmd !== "dies-writing",
    againMs: 20, log: (x) => said.push(x), ...o });
  t.after(async () => { s.stop(); await new Promise((r) => setTimeout(r, 50)); rmSync(dir, { recursive: true, force: true }); });
  return { s, said, seen: () => readFileSync(file, "utf8").trim().split("\n") };
}

test("a look the helper died on is asked again, and the ones behind it are answered too", async (t) => {
  const { s, seen } = made(t);
  assert.deepEqual(await Promise.all(["dies", "one", "two"].map((cmd) => s.ask({ cmd }))), ["dies", "one", "two"]);
  assert.deepEqual(seen(), ["start", "dies", "start", "dies", "one", "two"]);
  assert.equal(s.state.restarts, 1); assert.equal(s.state.at, "ready"); assert.equal(s.state.error, "");
});

test("work that may have been written is never done twice; what waited behind it still is", async (t) => {
  const { s, seen } = made(t);
  const [lost, next] = await Promise.allSettled([s.ask({ cmd: "dies-writing" }), s.ask({ cmd: "one" })]);
  assert.match(lost.reason.message, /restarts by itself/); assert.equal(next.value, "one");
  assert.equal(seen().filter((x) => x === "dies-writing").length, 1);
});

test("a look that ends the helper every time is asked twice, not for ever", async (t) => {
  const { s, seen } = made(t);
  await assert.rejects(s.ask({ cmd: "dies-always" }), /restarts by itself/);
  assert.equal(seen().filter((x) => x === "dies-always").length, 2);
  assert.equal(await s.ask({ cmd: "one" }), "one");
});

test("a helper that hangs is stopped and replaced, and nobody behind it is lost", async (t) => {
  const { s, said, seen } = made(t, { timeoutMs: (q) => (q.cmd === "hangs" ? 400 : 20_000) });
  const [stuck, next] = await Promise.allSettled([s.ask({ cmd: "hangs" }), s.ask({ cmd: "one" })]);
  assert.match(stuck.reason.message, /longer than/); assert.equal(next.value, "one");
  assert.equal(seen().filter((x) => x === "hangs").length, 1, "a question that hangs is not asked again");
  assert.ok(said.some((x) => /starting again/.test(x)));
});

test("a helper that does not start is started once more; then everybody is told why, and the next question tries again", async (t) => {
  const once = made(t, { badStarts: 1 });
  assert.equal(await once.s.ask({ cmd: "one" }), "one");
  const twice = made(t, { badStarts: 2 });
  const got = await Promise.allSettled([twice.s.ask({ cmd: "one" }), twice.s.ask({ cmd: "two" })]);
  for (const g of got) assert.match(g.reason.message, /MemoryError: no room/);
  assert.equal(await twice.s.ask({ cmd: "one" }), "one");
});

test("a start that cannot happen says its own sentence", async (t) => {
  const { s } = made(t, { start: () => { throw new Error("Python is not set up yet"); } });
  await assert.rejects(s.ask({ cmd: "one" }), /^Error: Python is not set up yet$/);
  assert.equal(s.state.at, "down");
});

test("a person's mistake is a 400, and start() twice is one helper", async (t) => {
  const { s, seen } = made(t);
  s.start(); s.start();
  await assert.rejects(s.ask({ cmd: "wrong" }), (e) => e.status === 400 && e.message === "seconds: a number");
  assert.equal(seen().filter((x) => x === "start").length, 1);
});

test("it stops after its idle time and starts again when asked", async (t) => {
  const { s, seen } = made(t, { idleMs: 60 });
  await s.ask({ cmd: "one" }); await new Promise((r) => setTimeout(r, 200));
  assert.equal(s.up, false);
  assert.equal(await s.ask({ cmd: "two" }), "two");
  assert.equal(seen().filter((x) => x === "start").length, 2);
});

test("a time limit from the settings: a number above 0, else the usual one", () => {
  assert.deepEqual([limitMs("5", 300), limitMs("", 300), limitMs(undefined, 300), limitMs("soon", 300), limitMs("-1", 300)], [5000, 300_000, 300_000, 300_000, 300_000]);
});
