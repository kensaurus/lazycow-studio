/**
 * FILE: test/review-storyboard.test.mjs
 * PURPOSE: The storyboard's routes and the render queue, on the real server: a reel with a new picture that is not in its
 *          video cannot be approved; an approved reel is not rendered again, also when it was approved while it waited;
 *          a plan that changes under a running render is rendered once more.
 * OVERVIEW: Starts review.mjs on a free port with throwaway folders. Its Python is this computer's own with a stand-in
 *           for the studio's code (usercustomize.py in a throwaway user site folder), which answers from state.json and
 *           writes each render it is asked for to runs.log, so no catalog, footage or account is touched.
 * USAGE: npm test (skipped where no Python is on the PATH)
 */
import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, test } from "node:test";
import { fileURLToPath } from "node:url";

const SERVER = fileURLToPath(new URL("../server/review.mjs", import.meta.url));
const FAKE = `
import json, os, sys, time
args = sys.orig_argv[1:]
box = os.environ.get("LAZYCOW_FAKE")
if box and args[:2] == ["-m", "studio"]:
    state = lambda: json.load(open(os.path.join(box, "state.json"), encoding="utf-8"))
    def note(line):
        with open(os.path.join(box, "runs.log"), "a", encoding="utf-8") as f: f.write(line + "\\n")
    if args[2] == "service":
        print(json.dumps({"ready": True}), flush=True)
        for line in sys.stdin:
            q = json.loads(line); s = state(); cmd = q.get("cmd"); data = {}
            note("ask " + cmd) if s.get("slow") else None
            if cmd == s.get("slow"): time.sleep(1.5)
            if cmd == "overview": data = {"reels": s["reels"]}
            elif cmd == "posts": data = []
            elif cmd == "storyboard" and q["action"] in ("board", "locked"): data = {"slug": q["slug"], "locked": s["locked"], "shots": []}
            elif cmd == "storyboard" and q["action"] == "swap":
                while "start --build " + q["slug"] + " --unless-approved" not in open(os.path.join(box, "runs.log"), encoding="utf-8").read(): time.sleep(0.02)
                note("swap " + q["slug"]); data = {"slug": q["slug"], "shot": q["shot"], "from": "a.mp4", "to": "b.mp4"}
            print(json.dumps({"_rid": q.get("_rid"), "ok": True, "data": data}), flush=True)
    elif args[2] == "reels":
        note("start " + " ".join(args[3:]))
        while not os.path.exists(os.path.join(box, "go-" + args[4])): time.sleep(0.02)
        if "--unless-approved" in args and state()["locked"]: print("SKIPPED approved while this waited its turn: left as it is", flush=True)
        note("end")
    elif args[2] == "approve":
        note("approve " + args[3])
    sys.stdout.flush(); os._exit(0)
`;
const exeOf = (cmd) => { const r = spawnSync(cmd, ["-c", "import sys; print(sys.executable if sys.version_info >= (3, 10) and sys.prefix == sys.base_prefix else '')"], { encoding: "utf8" }); return r.status === 0 ? r.stdout.trim() : ""; };
const PYTHON = exeOf("python3") || exeOf("python");
const skip = PYTHON ? false : "no plain Python 3.10+ on the PATH";
let child, port, data, home, box;
const freePort = () => new Promise((ok) => { const s = createServer().listen(0, "127.0.0.1", () => { const p = s.address().port; s.close(() => ok(p)); }); });
const state = (s) => writeFileSync(join(box, "state.json"), JSON.stringify(s));
const runs = () => (existsSync(join(box, "runs.log")) ? readFileSync(join(box, "runs.log"), "utf8").trim().split(/\r?\n/) : []);
const reset = (s) => { rmSync(join(box, "runs.log"), { force: true }); state(s); };
const go = (slug) => writeFileSync(join(box, `go-${slug}`), "");  // lets that reel's render end
async function call(method, path, body) {
  const r = await fetch(`http://127.0.0.1:${port}${path}`, { method, headers: { origin: `http://127.0.0.1:${port}`, "content-type": "application/json" }, body: body && JSON.stringify(body) });
  const text = await r.text();
  try { return { status: r.status, body: JSON.parse(text) }; } catch { return { status: r.status, body: text }; }
}
const until = async (fn, what) => { for (let i = 0; i < 300; i++) { const v = await fn(); if (v) return v; await new Promise((r) => setTimeout(r, 50)); } throw new Error(`waited too long for ${what}: ${runs().join(" | ")}`); };
const job = async (slug) => (await call("GET", "/api/jobs")).body.jobs.find((j) => j.slug === slug);

before(async () => {
  if (skip) return;
  port = await freePort();
  home = mkdtempSync(join(tmpdir(), "lazycow-home-")); data = mkdtempSync(join(tmpdir(), "lazycow-data-")); box = mkdtempSync(join(tmpdir(), "lazycow-fake-"));
  const base = { PATH: process.env.PATH, SYSTEMROOT: process.env.SYSTEMROOT, TEMP: process.env.TEMP, TMP: process.env.TMP, HOME: home, PYTHONUSERBASE: join(box, "user") };
  const site = spawnSync(PYTHON, ["-c", "import site; print(site.getusersitepackages())"], { env: base, encoding: "utf8" }).stdout.trim();
  mkdirSync(site, { recursive: true }); writeFileSync(join(site, "usercustomize.py"), FAKE);
  state({ reels: [], locked: false });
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
});
after(() => {
  if (box) for (const s of ["late-1", "busy-1", "wait-1"]) go(s);  // a render still waiting ends by itself
  child?.removeAllListeners("exit"); child?.kill();
  for (const d of [home, data, box]) if (d) try { rmSync(d, { recursive: true, force: true, maxRetries: 5 }); } catch { /* best effort */ }
});

test("a reel whose new picture is not in its video cannot be approved", { skip }, async () => {
  reset({ locked: false, reels: [{ slug: "pending-1", status: "rendered", rendered: true, picturesPending: true }, { slug: "ready-1", status: "rendered", rendered: true, picturesPending: false }] });
  await call("POST", "/api/nothing", {});  // a write: the kept reel list is read again
  const no = await call("POST", "/api/approve", { slug: "story-pending-1" });
  assert.equal(no.status, 409); assert.match(no.body.error, /new picture that is not in the video yet/); assert.equal(no.body.code, "conflict");
  assert.deepEqual(runs().filter((x) => x.startsWith("approve")), [], "nothing reached the catalog");
  assert.equal((await call("POST", "/api/approve", { slug: "story-ready-1" })).status, 200);
  assert.deepEqual(runs().filter((x) => x.startsWith("approve")), ["approve story-ready-1"]);
});

test("a timeline that is opened does not wait behind the sums of the page", { skip }, async () => {
  reset({ locked: false, reels: [], slow: "perf_read" });
  const all = [call("GET", "/api/perf/scores")];
  await until(() => runs().includes("ask perf_read"), "the slow sum to begin");
  all.push(call("GET", "/api/perf/predictions"), call("GET", "/api/posts")); await new Promise((r) => setTimeout(r, 200));
  all.push(call("GET", "/api/project?slug=late-1"));
  assert.deepEqual((await Promise.all(all)).map((r) => r.status), [200, 200, 200, 200], "everybody gets an answer");
  const order = runs().filter((x) => /^ask (perf_read|posts|project)$/.test(x));
  assert.deepEqual(order.slice(0, 2), ["ask perf_read", "ask project"], order.join(" | "));
});

test("an approved reel is not rendered, also when it was approved while the job waited", { skip }, async () => {
  reset({ locked: true, reels: [] });
  const no = await call("POST", "/api/render", { slug: "done-1" });
  assert.equal(no.status, 409); assert.equal(no.body.code, "locked");
  reset({ locked: false, reels: [] });
  assert.equal((await call("POST", "/api/render", { slug: "late-1" })).status, 200);
  await until(() => runs().length, "the render to start");
  state({ locked: true, reels: [] }); go("late-1");
  const j = await until(async () => { const x = await job("late-1"); return x?.status === "done" && x; }, "the job to end");
  assert.match(j.label, /left as it is/, "never \"ready to review\" for a reel nothing was made of");
  assert.deepEqual(runs(), ["start --build late-1 --unless-approved", "end"]);
});

test("a reel that is being made again cannot be approved: that yes would be lost when the new version is ready", { skip }, async () => {
  reset({ locked: false, reels: [{ slug: "again-1", status: "rendered", rendered: true, picturesPending: false }] });
  await call("POST", "/api/render", { slug: "again-1" });
  await until(() => runs().length, "the render to start");
  const no = await call("POST", "/api/approve", { slug: "story-again-1" });
  assert.equal(no.status, 409); assert.match(no.body.error, /being made again right now/);
  assert.deepEqual(runs().filter((x) => x.startsWith("approve")), [], "nothing reached the catalog");
  go("again-1");
  await until(async () => (await job("again-1"))?.status === "done", "the job to end");
  assert.equal((await call("POST", "/api/approve", { slug: "story-again-1" })).status, 200);
});

test("a yes to a reel that waits its turn to be mixed again is refused too: it would be lost the same way", { skip }, async () => {
  reset({ locked: false, reels: [{ slug: "front-1", status: "rendered", rendered: true }, { slug: "line-1", status: "rendered", rendered: true, picturesPending: false }] });
  await call("POST", "/api/render", { slug: "front-1" });
  await until(() => runs().length, "the first render to start");
  assert.equal((await call("POST", "/api/remix", { slug: "line-1" })).status, 200);
  assert.equal((await job("line-1")).status, "queued");
  assert.equal((await call("POST", "/api/approve", { slug: "story-line-1" })).status, 409);
  go("front-1"); go("line-1");
  await until(async () => (await job("line-1"))?.status === "done", "the mix to end");
  assert.equal((await call("POST", "/api/approve", { slug: "story-line-1" })).status, 200);
});

test("a swap is refused while the reel is being made; one that lands under a render that just began is rendered after it", { skip }, async () => {
  reset({ locked: false, reels: [] });
  await call("POST", "/api/render", { slug: "busy-1" });
  await until(() => runs().length, "the first render to start");
  const no = await call("POST", "/api/storyboard/swap", { slug: "busy-1", shot: 1, id: 5 });
  assert.equal(no.status, 409); assert.equal(no.body.code, "busy");
  // wait-1 stands in the queue behind busy-1. Its swap is asked for now, and its render begins while the search still runs
  // (the stand-in answers the swap only then): that render may have read the old plan.
  await call("POST", "/api/render", { slug: "wait-1" });
  const asked = call("POST", "/api/storyboard/swap", { slug: "wait-1", shot: 1, id: 5 });
  await new Promise((r) => setTimeout(r, 300));  // the server has the question before the queue moves
  go("busy-1");
  assert.equal((await asked).status, 200);
  go("wait-1");
  await until(async () => ((await call("GET", "/api/jobs")).body.jobs || []).every((j) => !["queued", "running"].includes(j.status)), "the queue to empty");
  const wait = "start --build wait-1 --unless-approved";
  assert.deepEqual(runs(), ["start --build busy-1 --unless-approved", "end", wait, "swap wait-1", "end", wait, "end"], "made once more, with the new picture");
});

test("wrong input is a plain 400", { skip }, async () => {
  for (const [m, p, b] of [["GET", "/api/storyboard?slug=../x"], ["GET", "/api/storyboard/others?slug=A"], ["POST", "/api/storyboard/swap", { slug: "a-1", shot: 1, id: "5" }], ["POST", "/api/storyboard/slower", { slug: "../x" }], ["POST", "/api/render", { slug: "--help" }]]) {
    assert.equal((await call(m, p, b)).status, 400, p);
  }
});
