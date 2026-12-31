import { test } from "node:test";
import assert from "node:assert/strict";
import { serverSource } from "./fixtures/server-source.mjs";

// 29 Nov 2026: Make reels' picks (1-2 min a theme) ran in the footage helper that answers every page, so the console
// stalled while reels were made. They run in a second service of their own.
const src = serverSource();

test("every autopilot pick goes to the picker service, never the footage helper", () => {
  assert.match(src, /async function askWorker\(req\)/);
  assert.equal((src.match(/\bask\(\{ cmd: "autopilot"/g) || []).length, 0);
  assert.ok((src.match(/askWorker\(\{ cmd: "autopilot"/g) || []).length >= 2, "Make reels and the drafts made by itself");
});

test("the picker stops after idle minutes and with the server", () => {
  assert.match(src, /const picker = pythonService\(\{[\s\S]{0,300}idleMs: 10 \* 60_000/);
  assert.match(src, /process\.on\("exit", \(\) => picker\.stop\(\)\)/);
});

// BL-191: what a page asks for and only reads, but takes long, goes there too; what writes or is kept for long does not.
test("counting what each theme would find goes to the picker; saving a theme and what it resets stay together", () => {
  const cmds = (fn) => new Set([...src.matchAll(new RegExp(`\\b${fn}\\(\\{ cmd: "([a-z_]+)"`, "g"))].map((m) => m[1]));
  const helper = cmds("ask"), picker = cmds("askWorker");
  assert.deepEqual([...picker].sort(), ["autopilot", "fit", "happening_make", "seen", "tricks"]);  // a new reel's own file, like Make reels
  assert.match(src, /askWorker\(daysLook\(|askWorker\(look\)/); assert.ok(!/\bask\((look|day)\)/.test(src), "By day (server/shared-reads.mjs daysLook) is the picker's too");
  assert.ok(!helper.has("fit") && !helper.has("happenings"));
  for (const c of ["theme_save", "theme_delete", "footage", "overview", "posts"]) assert.ok(helper.has(c), c);
});
