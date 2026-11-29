import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// 29 Nov 2026: Make reels' picks (1-2 min a theme) ran in the footage helper that answers every page, so the console
// stalled while reels were made. They run in a second service of their own.
const src = readFileSync(new URL("../server/review.mjs", import.meta.url), "utf8").replace(/\r\n/g, "\n");

test("every autopilot pick goes to the picker service, never the footage helper", () => {
  assert.match(src, /async function askWorker\(req\)/);
  assert.equal((src.match(/\bask\(\{ cmd: "autopilot"/g) || []).length, 0);
  assert.ok((src.match(/askWorker\(\{ cmd: "autopilot"/g) || []).length >= 2, "Make reels and the drafts made by itself");
});

test("the picker stops after idle minutes and with the server", () => {
  assert.match(src, /workerIdle = setTimeout\([\s\S]{0,120}worker\.kill\(\)/);
  assert.match(src, /process\.on\("exit", \(\) => \{ try \{ worker\?\.kill\(\)/);
});
