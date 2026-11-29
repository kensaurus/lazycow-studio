import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// 29 Nov 2026: a still hung inside its browser, out of reach of Remotion's own timeout and of browser.close(), and held
// two batches of 10 photo posts at 3/10 for an hour (and the studio's restart with them).
const src = readFileSync(new URL("../scripts/post-stills.mjs", import.meta.url), "utf8").replace(/\r\n/g, "\n");

test("each still is drawn in a child process under a wall-clock limit, and a hung one is killed with its browser", () => {
  assert.match(src, /const STILL_LIMIT_MS = Number\(process\.env\.STILL_LIMIT_MS\) \|\| 240_000/);
  assert.match(src, /if \(process\.argv\[2\] === "--one"\)/, "a child mode that draws one still");
  const one = src.slice(src.indexOf("function drawOne"), src.indexOf("const file = process.argv[2]"));
  assert.match(one, /setTimeout\(\(\) => \{ over = true; killTree\(child\); \}, STILL_LIMIT_MS\)/);
  assert.match(src, /taskkill", \["\/pid", String\(child\.pid\), "\/T", "\/F"\]/, "Windows: the whole tree, browser included");
  assert.match(src, /process\.kill\(-child\.pid, "SIGKILL"\)/, "elsewhere: the child's process group");
  const loop = src.slice(src.indexOf("for (const [i, job] of jobs.entries())"));
  assert.match(loop, /if \(why\) failed\.push/);
  assert.doesNotMatch(src.slice(0, src.indexOf('if (process.argv[2] === "--one")')), /await browser/, "the parent never waits on a browser");
});
