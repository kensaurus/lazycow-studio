/**
 * FILE: scripts/post-stills.mjs
 * PURPOSE: Draw photo posts (src/Post.tsx) as stills: bundle once, then one still per set.
 * OVERVIEW: Called by py/studio/stills.py with a jobs file: {"publicDir": "...", "jobs": [{"props": {...}, "out": "x.png"}]}.
 *           The public folder is a small one stills.py fills with the fonts and this run's photos: Remotion copies the
 *           whole public folder into the bundle on Windows, and the studio's own public/ holds 100+ GB of footage.
 *           Prints "PROGRESS i/n label" lines (the studio's job board reads them) and one "RESULT {json}" line.
 *           Each still is drawn by a child process of this script (`--one`) under a wall-clock limit (STILL_LIMIT_MS,
 *           4 minutes): on 29 Nov 2026 a still hung inside its browser, out of reach of Remotion's own timeout and of
 *           browser.close(), and held two batches of 10 at 3/10 for an hour. A child past the limit is killed with its
 *           browser, the still is listed as failed, and the next one starts.
 * USAGE: node scripts/post-stills.mjs <jobs.json>
 */
import { spawn } from "node:child_process";
import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const SELF = fileURLToPath(import.meta.url);
const STILL_LIMIT_MS = Number(process.env.STILL_LIMIT_MS) || 240_000;

if (process.argv[2] === "--one") {
  // A child: draw jobs[i] of the jobs file from the bundle at serveUrl, then exit (0 drawn, 1 failed: the reason on stderr).
  const { renderStill, selectComposition } = await import("@remotion/renderer");
  const [, , , file, index, serveUrl] = process.argv;
  const job = JSON.parse(readFileSync(file, "utf8")).jobs[Number(index)];
  try {
    const composition = await selectComposition({ serveUrl, id: "Post", inputProps: job.props });
    await renderStill({ composition, serveUrl, output: job.out, inputProps: job.props, imageFormat: "png", timeoutInMilliseconds: 120_000, chromiumOptions: { gl: "angle" } });
    process.exit(0);
  } catch (e) {
    process.stderr.write(String(e.message || e).split(/\r?\n/)[0]);
    process.exit(1);
  }
}

/** Kill a child and everything it started (its browser). */
function killTree(child) {
  try {
    if (process.platform === "win32") spawn("taskkill", ["/pid", String(child.pid), "/T", "/F"], { windowsHide: true });
    else process.kill(-child.pid, "SIGKILL");  // the child leads its own process group (detached)
  } catch { /* already gone */ }
}

/** Draw one still in a child process: "" when drawn, else why not. */
function drawOne(file, i, serveUrl) {
  return new Promise((ok) => {
    const child = spawn(process.execPath, [SELF, "--one", file, String(i), serveUrl],
      { cwd: ROOT, env: process.env, windowsHide: true, detached: process.platform !== "win32", stdio: ["ignore", "ignore", "pipe"] });
    let err = "", over = false;
    child.stderr.on("data", (c) => { err = (err + c).slice(-2000); });
    const timer = setTimeout(() => { over = true; killTree(child); }, STILL_LIMIT_MS);
    child.on("error", (e) => { clearTimeout(timer); ok(`could not start: ${e.message}`); });
    child.on("exit", (code) => {
      clearTimeout(timer);
      ok(over ? `took over ${Math.round(STILL_LIMIT_MS / 1000)} s and was stopped` : code === 0 ? "" : err.trim() || `stopped with code ${code}`);
    });
  });
}

const file = process.argv[2];
const spec = JSON.parse(readFileSync(file, "utf8"));
const jobs = spec.jobs || [];
const done = [], failed = [];

console.log(`PROGRESS 0/${jobs.length} preparing the drawing (about half a minute)`);
const { bundle } = await import("@remotion/bundler");
const serveUrl = await bundle({ entryPoint: join(ROOT, "src", "index.ts"), publicDir: spec.publicDir, outDir: spec.bundleDir, enableCaching: !process.env.STUDIO_OWN_DIR });
for (const [i, job] of jobs.entries()) {
  console.log(`PROGRESS ${i}/${jobs.length} drawing ${job.label || job.out}`);
  const why = await drawOne(file, i, serveUrl);
  if (why) failed.push({ out: job.out, error: why });
  else done.push(job.out);
}
console.log(`PROGRESS ${jobs.length}/${jobs.length} drawn`);
console.log("RESULT " + JSON.stringify({ done, failed }));
process.exit(failed.length && !done.length ? 1 : 0);
