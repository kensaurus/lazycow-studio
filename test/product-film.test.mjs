/**
 * FILE: test/product-film.test.mjs
 * PURPOSE: The app film's routes on the real server: the film's settings reach Python from /api/product/plan, kit and
 *          render (saved before the render is prepared, and a refused setting stops it), a recorded line arrives whole
 *          and leaves nothing behind, and an earlier video is deleted by its id.
 * OVERVIEW: Starts review.mjs on a free port with throwaway folders. Its Python is this computer's own with a stand-in
 *           for studio.product (usercustomize.py in a throwaway user site folder, as in review-storyboard.test.mjs): it
 *           writes what it was asked to runs.log and answers, so no kit is made and nothing is rendered.
 * USAGE: npm test (skipped where no Python is on the PATH)
 */
import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, test } from "node:test";
import { fileURLToPath } from "node:url";

const SERVER = fileURLToPath(new URL("../server/review.mjs", import.meta.url));
const FAKE = `
import json, os, sys
args = sys.orig_argv[1:]
box = os.environ.get("LAZYCOW_FAKE")
if box and args[:2] == ["-m", "studio.product"]:
    q = json.loads(sys.stdin.buffer.read() or b"{}")
    if q.get("file"): q["heard"] = open(q.pop("file"), "rb").read().decode("latin-1")
    with open(os.path.join(box, "runs.log"), "a", encoding="utf-8") as f: f.write(json.dumps([args[2], q]) + "\\n")
    loud = (q.get("film") or {}).get("effects") == "loud"
    said = {"ok": False, "error": "film.effects must be one of full, soft, off", "status": 400, "code": "bad_input"} if loud else \\
        {"ok": False, "error": "stopped here by the test", "status": 409, "code": "stop"} if args[2] == "prepare" else {"ok": True, "data": {"did": args[2]}}
    print("RESULT " + json.dumps(said), flush=True); os._exit(0)
if box and args[:2] == ["-m", "studio"]: os._exit(0)
`;
const exeOf = (cmd) => { const r = spawnSync(cmd, ["-c", "import sys; print(sys.executable if sys.version_info >= (3, 10) and sys.prefix == sys.base_prefix else '')"], { encoding: "utf8" }); return r.status === 0 ? r.stdout.trim() : ""; };
const PYTHON = exeOf("python3") || exeOf("python");
const skip = PYTHON ? false : "no plain Python 3.10+ on the PATH";
let child, port, data, home, box;
const freePort = () => new Promise((ok) => { const s = createServer().listen(0, "127.0.0.1", () => { const p = s.address().port; s.close(() => ok(p)); }); });
/** What Python was asked since the last look, without the list of busy kits. */
function asked() {
  const log = join(box, "runs.log"), lines = existsSync(log) ? readFileSync(log, "utf8").trim().split(/\r?\n/).map((l) => JSON.parse(l)) : [];
  rmSync(log, { force: true });
  return lines.map(([action, { busy: _, ...q }]) => [action, q]);
}
async function call(method, path, body) {
  const raw = Buffer.isBuffer(body);
  const r = await fetch(`http://127.0.0.1:${port}${path}`, { method, headers: { origin: `http://127.0.0.1:${port}`, "content-type": raw ? "audio/webm" : "application/json" }, body: raw ? body : body && JSON.stringify(body) });
  return { status: r.status, body: await r.json() };
}

before(async () => {
  if (skip) return;
  port = await freePort();
  home = mkdtempSync(join(tmpdir(), "lazycow-home-")); data = mkdtempSync(join(tmpdir(), "lazycow-data-")); box = mkdtempSync(join(tmpdir(), "lazycow-fake-"));
  const base = { PATH: process.env.PATH, SYSTEMROOT: process.env.SYSTEMROOT, TEMP: process.env.TEMP, TMP: process.env.TMP, HOME: home, PYTHONUSERBASE: join(box, "user") };
  const site = spawnSync(PYTHON, ["-c", "import site; print(site.getusersitepackages())"], { env: base, encoding: "utf8" }).stdout.trim();
  mkdirSync(site, { recursive: true }); writeFileSync(join(site, "usercustomize.py"), FAKE);
  child = spawn(process.execPath, [SERVER], { stdio: ["ignore", "pipe", "pipe"], env: { ...base, LAZYCOW_FAKE: box, STUDIO_PORT: String(port), STUDIO_HOME: home, STUDIO_DATA: data,
    STUDIO_SOURCE: join(data, "footage"), STUDIO_PY: PYTHON, STUDIO_TOOLS: join(data, "bin"), STUDIO_WATCH_MINUTES: "0", STUDIO_AUTO_DRAFTS: "0", STUDIO_QUIET: "1",
    STUDIO_PROJECTS: join(data, "projects"), PLAYWRIGHT_MCP_EXTENSION_TOKEN: "" } });
  let log = "";
  await new Promise((ok, fail) => {
    const t = setTimeout(() => fail(new Error(`review.mjs did not start: ${log}`)), 20_000);
    child.stdout.on("data", (c) => { log += c; if (log.includes(`127.0.0.1:${port}`)) { clearTimeout(t); ok(); } });
    child.stderr.on("data", (c) => { log += c; });
    child.on("exit", (code) => { clearTimeout(t); fail(new Error(`review.mjs exited ${code}: ${log}`)); });
  });
  asked();
});
after(() => {
  child?.removeAllListeners("exit"); child?.kill();
  for (const d of [home, data, box]) if (d) try { rmSync(d, { recursive: true, force: true, maxRetries: 5 }); } catch { /* best effort */ }
});

test("a plan can be looked at with other film settings, and settings that are not JSON are refused", { skip }, async () => {
  const film = { take: "next", look: { opening: "type" } };
  assert.equal((await call("GET", `/api/product/plan?name=demo&preset=social-9x16&film=${encodeURIComponent(JSON.stringify(film))}`)).status, 200);
  assert.deepEqual(asked(), [["plan", { name: "demo", preset: "social-9x16", film }]]);
  const no = await call("GET", "/api/product/plan?name=demo&preset=social-9x16&film=%7Btake");
  assert.equal(no.status, 400); assert.equal(no.body.error, "film: the settings as JSON.");
  assert.deepEqual(asked(), []);
});

test("the film's settings are saved with the kit, and Python's refusal is shown as it is", { skip }, async () => {
  assert.equal((await call("POST", "/api/product/kit", { name: "demo", film: { length: "full" } })).status, 200);
  assert.deepEqual(asked(), [["edit", { name: "demo", film: { length: "full" } }]]);
  const no = await call("POST", "/api/product/kit", { name: "demo", film: { effects: "loud" } });
  assert.equal(no.status, 400); assert.equal(no.body.error, "film.effects must be one of full, soft, off"); assert.equal(no.body.code, "bad_input");
  asked();
});

test("a render saves its film settings first, and a refused setting starts nothing", { skip }, async () => {
  await call("POST", "/api/product/render", { name: "demo", preset: "social-9x16", film: { take: "next" }, encoding: { fps: 24 } });
  assert.deepEqual(asked(), [["edit", { name: "demo", film: { take: "next" } }], ["prepare", { name: "demo", preset: "social-9x16", encoding: { fps: 24 } }]]);
  await call("POST", "/api/product/render", { name: "demo", preset: "social-9x16" });
  assert.deepEqual(asked().map(([action]) => action), ["prepare"], "nothing changed, nothing saved");
  const no = await call("POST", "/api/product/render", { name: "demo", preset: "social-9x16", film: { effects: "loud" } });
  assert.equal(no.status, 400); assert.match(no.body.error, /^film\.effects must be one of/);
  assert.deepEqual(asked().map(([action]) => action), ["edit"], "never prepared");
  assert.deepEqual((await call("GET", "/api/jobs")).body.jobs.filter((j) => j.slug.startsWith("pv-")), []);
});

test("a recorded line reaches Python whole, an empty one takes the recording away, and no copy is left", { skip }, async () => {
  const line = "Every guest gets a camera & more", at = (l) => `/api/product/voice?name=demo&line=${encodeURIComponent(l)}`;
  assert.equal((await call("POST", at(` ${line} `), Buffer.from([1, 2, 255, 0, 9]))).status, 200);
  assert.deepEqual(asked(), [["voice", { name: "demo", line, heard: "\x01\x02\xff\x00\x09" }]]);
  assert.equal((await call("POST", at(line), Buffer.alloc(0))).status, 200);
  assert.deepEqual(asked(), [["voice", { name: "demo", line }]]);
  assert.deepEqual(readdirSync(join(data, "product-inbox")), []);
});

test("a recording without its app or words, or a very large one, is refused before Python is asked", { skip }, async () => {
  for (const [path, words] of [["name=Bad%20Name&line=x", /^name:/], ["name=demo&line=%20", /^line:/], [`name=demo&line=${"x".repeat(401)}`, /^line:/]]) {
    const no = await call("POST", `/api/product/voice?${path}`, Buffer.from("x"));
    assert.equal(no.status, 400, path); assert.match(no.body.error, words);
  }
  const no = await call("POST", "/api/product/voice?name=demo&line=x", Buffer.alloc(20 * 1024 * 1024 + 1));
  assert.equal(no.status, 413); assert.match(no.body.error, /over 20 MB/);
  assert.deepEqual(asked(), []); assert.deepEqual(readdirSync(join(data, "product-inbox")), []);
});

test("an earlier video is deleted by its id", { skip }, async () => {
  assert.equal((await call("POST", "/api/product/version/delete", { name: "demo", version: "social-9x16~20261222101112" })).status, 200);
  assert.deepEqual(asked(), [["drop-version", { name: "demo", version: "social-9x16~20261222101112" }]]);
  for (const b of [{ name: "demo" }, { name: "../demo", version: "x" }, { version: "x" }]) assert.equal((await call("POST", "/api/product/version/delete", b)).status, 400);
  assert.deepEqual(asked(), []);
});

test("an earlier video and a recorded line are played by their ids only", { skip }, async () => {
  const dir = join(data, "product", "demo");
  for (const [folder, file, body] of [["versions", "social-9x16~20261222101112.mp4", "the video"], ["voice", "own-0123456789ab.wav", "the line"]]) { mkdirSync(join(dir, folder), { recursive: true }); writeFileSync(join(dir, folder, file), body); }
  const get = (q) => fetch(`http://127.0.0.1:${port}/api/product/file?name=demo&${q}`).then(async (r) => [r.status, await r.text()]);
  assert.deepEqual(await get("kind=version&version=social-9x16~20261222101112"), [200, "the video"]);
  assert.deepEqual(await get("kind=voice&file=0123456789ab"), [200, "the line"]);
  for (const q of ["kind=version&version=../kit", "kind=version&version=social-9x16", "kind=voice&file=../../kit", "kind=voice&file=own-0123456789ab"]) assert.equal((await get(q))[0], 400, q);
});
