/**
 * FILE: test/undecide.test.mjs
 * PURPOSE: POST /api/undecide in a studio of its own: a yes and a no are taken back, a video a network has keeps its yes and the
 *          answer says what to do next, and posts and folders that do not exist are refused in plain words.
 * USAGE: npm test (skipped where the studio's Python is not installed)
 */
import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, test } from "node:test";
import { fileURLToPath } from "node:url";
import { freePort } from "./helpers/free-port.mjs";
import { started } from "./helpers/started.mjs";

const ROOT = fileURLToPath(new URL("..", import.meta.url)), PYTHON = process.env.STUDIO_PY || "python";
let env, child, port, box;
const py = (code) => spawnSync(PYTHON, ["-c", code], { env, cwd: join(ROOT, "py"), encoding: "utf8" });
const skip = spawnSync(PYTHON, ["-c", "import numpy, cv2, PIL"], { encoding: "utf8" }).status === 0 ? false : "the studio's Python is not installed";
async function call(path, body) {
  const r = await fetch(`http://127.0.0.1:${port}${path}`, { method: body ? "POST" : "GET", headers: { origin: `http://127.0.0.1:${port}`, "content-type": "application/json" }, body: body && JSON.stringify(body) });
  const text = await r.text();
  try { return { status: r.status, body: JSON.parse(text) }; } catch { return { status: r.status, body: text }; }
}
const statusOf = async (slug) => (await call("/api/drafts")).body.find((r) => r.slug === `story-${slug}`)?.status;

before(async () => {
  if (skip) return;
  box = mkdtempSync(join(tmpdir(), "lazycow-undecide-")); port = await freePort(); mkdirSync(join(box, "data"));
  env = { ...process.env, STUDIO_PORT: String(port), STUDIO_HOME: join(box, "home"), STUDIO_DATA: join(box, "data"), STUDIO_SOURCE: join(box, "data", "footage"), STUDIO_PROJECTS: join(box, "data", "projects"),
    STUDIO_READY: join(box, "ready"), STUDIO_PY: PYTHON, STUDIO_WATCH_MINUTES: "0", STUDIO_AUTO_DRAFTS: "0", STUDIO_QUIET: "1", STUDIO_TZ: "Asia/Tokyo", PLAYWRIGHT_MCP_EXTENSION_TOKEN: "" };
  const made = py(`
from studio.config import DATA
from studio.db import connect
f = DATA / "one.mp4"; f.write_bytes(b"x")
with connect() as con:
    for s in ("one", "two"):
        con.execute("INSERT INTO drafts (slug, status, faces, render_natural, created_at) VALUES (?, 'rendered', 0, ?, '2026-12-01')", ("story-" + s, str(f)))
    con.execute("INSERT INTO posts (slug, network, status, at) VALUES ('two', 'youtube', 'scheduled', '2099-01-01T10:00+09:00')")`);
  assert.equal(made.status, 0, made.stderr);
  child = spawn(process.execPath, [join(ROOT, "server", "review.mjs")], { stdio: ["ignore", "pipe", "pipe"], env });
  await started(child, port);
});
after(() => { child?.removeAllListeners("exit"); child?.kill(); if (box) try { rmSync(box, { recursive: true, force: true, maxRetries: 5 }); } catch { /* best effort */ } });

test("a yes and a no are taken back, and the video waits again", { skip }, async () => {
  for (const [path, was] of [["/api/approve", "approved"], ["/api/reject", "rejected"]]) {
    assert.equal((await call(path, { slug: "story-one" })).status, 200);
    assert.equal(await statusOf("one"), was);
    const r = await call("/api/undecide", { slug: "story-one" });
    assert.equal(r.status, 200, JSON.stringify(r.body)); assert.deepEqual(r.body, { ok: true, slug: "one", was, status: "rendered", waiting: [] });
    assert.equal(await statusOf("one"), "rendered");
  }
  const none = await call("/api/undecide", { slug: "one" });
  assert.equal(none.status, 409); assert.match(none.body.error, /Open it in Review/);
});

test("a video that a network has keeps its yes, and the answer says what to do", { skip }, async () => {
  assert.equal((await call("/api/approve", { slug: "two" })).status, 200);
  const r = await call("/api/undecide", { slug: "two" });
  assert.equal(r.status, 409); assert.equal(r.body.code, "used"); assert.match(r.body.error, /Take that booking off on the Posting page first/);
  assert.equal(await statusOf("two"), "approved");
  assert.equal((await call("/api/undecide", { slug: "nobody" })).status, 404);
  assert.equal((await call("/api/undecide", { slug: "--x" })).status, 400);
});

test("a post, a video or a folder that does not exist is said in plain words, and a bare time is the audience's", { skip }, async () => {
  const nope = await call("/api/posts/move", { id: 99, at: "2099-01-05T19:00" });
  assert.equal(nope.status, 404); assert.match(nope.body.error, /^There is no post with the number 99\./);
  assert.equal((await call("/api/posts/done", { id: 99 })).status, 404);
  const who = await call("/api/posts/plan", { slug: "nobody", network: "x", at: "2099-01-05T19:00" });
  assert.equal(who.status, 404); assert.match(who.body.error, /^There is no video named nobody\./);
  const { status, body } = await call("/api/posts/plan", { slug: "one", network: "x", at: "2099-01-05T19:00" });
  assert.equal(status, 200, JSON.stringify(body));
  const at = async () => (await call("/api/posts")).body.find((p) => p.id === body.id).at;
  assert.equal(await at(), "2099-01-05T19:00+09:00");
  assert.equal((await call("/api/posts/move", { id: body.id, at: "2099-01-06T08:30" })).status, 200);
  assert.equal(await at(), "2099-01-06T08:30+09:00");
  const gone = join(box, "not here"), dir = await call("/api/sources/add", { path: gone, mode: "trusted" });
  assert.equal(dir.status, 400); assert.equal(dir.body.error, `not a folder: ${gone}`); assert.match(dir.body.next, /^Check the path/);
});
