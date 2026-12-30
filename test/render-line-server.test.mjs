/**
 * FILE: test/render-line-server.test.mjs
 * PURPOSE: The real server keeps the render line in the order the videos are needed, also over a crash; puts one first when a
 *          person asks; and one press approves several reels, records who agreed to be filmed and swaps the old bookings.
 * OVERVIEW: Starts review.mjs on a free port with throwaway folders and the same stand-in for the studio's Python as
 *           test/review-storyboard.test.mjs (usercustomize.py in a throwaway user site folder): it answers from state.json
 *           and writes what it is asked to do to runs.log. Nothing is rendered, posted or sent.
 * USAGE: npm test (skipped where no Python is on the PATH)
 */
import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, test } from "node:test";
import { fileURLToPath } from "node:url";
import { freePort } from "./helpers/free-port.mjs";
import { started } from "./helpers/started.mjs";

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
            if cmd == "overview": data = {"reels": s["reels"]}
            elif cmd == "posts" and s.get("nolog"):
                print(json.dumps({"_rid": q.get("_rid"), "ok": False, "error": "the posting log is busy"}), flush=True); continue
            elif cmd == "posts": data = s["posts"]
            elif cmd == "review_list": data = s["drafts"]
            elif cmd == "storyboard": data = {"slug": q["slug"], "locked": False}
            print(json.dumps({"_rid": q.get("_rid"), "ok": True, "data": data}), flush=True)
    elif args[2] == "reels":
        note("start " + args[4])
        while not os.path.exists(os.path.join(box, "go-" + args[4])): time.sleep(0.02)
        note("end " + args[4])
    elif args[2] in ("approve", "consent"):
        s = state(); row = next(r for r in s["drafts"] if r["slug"] in (args[3], "story-" + args[3]))
        if args[2] == "approve" and row["faces"] and not row["consent"]:
            sys.stderr.write("faces on camera: tick consent before approve\\n"); sys.stderr.flush(); os._exit(1)
        row["consent" if args[2] == "consent" else "status"] = 1 if args[2] == "consent" else "approved"
        json.dump(s, open(os.path.join(box, "state.json"), "w", encoding="utf-8"))
        note(args[2] + " " + row["slug"])
    elif args[2:4] == ["publish", "--replace"]:
        note("replace " + args[4])
    sys.stdout.flush(); os._exit(0)
`;
const exeOf = (cmd) => { const r = spawnSync(cmd, ["-c", "import sys; print(sys.executable if sys.version_info >= (3, 10) and sys.prefix == sys.base_prefix else '')"], { encoding: "utf8" }); return r.status === 0 ? r.stdout.trim() : ""; };
const PYTHON = exeOf("python3") || exeOf("python");
const skip = PYTHON ? false : "no plain Python 3.10+ on the PATH";
const DAY = 86400e3, at = (days) => new Date(Date.now() + days * DAY).toISOString();
let child, port, data, home, box, env;
const state = (s) => writeFileSync(join(box, "state.json"), JSON.stringify({ reels: [], posts: [], drafts: [], ...s }));
const runs = () => (existsSync(join(box, "runs.log")) ? readFileSync(join(box, "runs.log"), "utf8").trim().split(/\r?\n/) : []);
const go = (slug) => writeFileSync(join(box, `go-${slug}`), "");  // lets that reel's render end
async function call(method, path, body) {
  const r = await fetch(`http://127.0.0.1:${port}${path}`, { method, headers: { origin: `http://127.0.0.1:${port}`, "content-type": "application/json" }, body: body && JSON.stringify(body) });
  const text = await r.text();
  try { return { status: r.status, body: JSON.parse(text) }; } catch { return { status: r.status, body: text }; }
}
const until = async (fn, what) => { for (let i = 0; i < 400; i++) { const v = await fn(); if (v) return v; await new Promise((r) => setTimeout(r, 50)); } throw new Error(`waited too long for ${what}: ${runs().join(" | ")}`); };
const line = async () => (await call("GET", "/api/jobs")).body;
const order = (want) => until(async () => (await line()).queue.join(" ") === want, `the line "${want}"`);
async function start() {
  child = spawn(process.execPath, [SERVER], { stdio: ["ignore", "pipe", "pipe"], env });
  await started(child, port);
}
async function crash() { const gone = new Promise((ok) => child.once("exit", ok)); child.removeAllListeners("exit"); child.once("exit", () => {}); const p = Promise.race([gone, new Promise((r) => setTimeout(r, 3000))]); child.kill("SIGKILL"); await p; }

before(async () => {
  if (skip) return;
  port = await freePort();
  home = mkdtempSync(join(tmpdir(), "lazycow-home-")); data = mkdtempSync(join(tmpdir(), "lazycow-data-")); box = mkdtempSync(join(tmpdir(), "lazycow-fake-"));
  const base = { PATH: process.env.PATH, SYSTEMROOT: process.env.SYSTEMROOT, TEMP: process.env.TEMP, TMP: process.env.TMP, HOME: home, PYTHONUSERBASE: join(box, "user") };
  const site = spawnSync(PYTHON, ["-c", "import site; print(site.getusersitepackages())"], { env: base, encoding: "utf8" }).stdout.trim();
  mkdirSync(site, { recursive: true }); writeFileSync(join(site, "usercustomize.py"), FAKE);
  state({});
  env = { ...base, LAZYCOW_FAKE: box, STUDIO_PORT: String(port), STUDIO_HOME: home, STUDIO_DATA: data, STUDIO_SOURCE: join(data, "footage"), STUDIO_PY: PYTHON,
    STUDIO_TOOLS: join(data, "bin"), STUDIO_WATCH_MINUTES: "0", STUDIO_AUTO_DRAFTS: "0", STUDIO_PROJECTS: join(data, "projects"), STUDIO_SPARES: "0", PLAYWRIGHT_MCP_EXTENSION_TOKEN: "", STUDIO_API_TOKEN: "" };
  writeFileSync(join(home, "auto-replace.json"), JSON.stringify({ on: false }));
  await start();
});
after(async () => {
  if (box) for (const s of ["now", "spring", "snow", "mine"]) go(s);
  if (child) await crash();
  for (const d of [home, data, box]) if (d) try { rmSync(d, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); } catch { /* best effort */ }
});

test("the line follows the bookings, a person's choice goes first, and all of it is there again after a crash", { skip }, async () => {
  state({ posts: [{ id: 1, slug: "spring", network: "youtube", status: "scheduled", at: at(60) }, { id: 2, slug: "snow", network: "youtube", status: "scheduled", at: at(3) }] });
  assert.equal((await call("POST", "/api/render", { slug: "now" })).status, 200);
  await until(() => runs().includes("start now"), "the first render");  // before the others: until the line is read back, none begins
  for (const slug of ["spring", "mine", "snow"]) assert.equal((await call("POST", "/api/render", { slug })).status, 200, slug);
  await order("snow mine spring");
  const places = Object.fromEntries((await line()).jobs.filter((j) => j.place).map((j) => [j.slug, [j.position, j.place.why]]));
  assert.deepEqual(places, { snow: [1, "booked"], mine: [2, "line"], spring: [3, "booked"] });

  const first = await call("POST", "/api/job/first", { slug: "spring" });
  assert.deepEqual([first.status, first.body.place.why, first.body.queue], [200, "asked", ["spring", "snow", "mine"]]);
  const making = await call("POST", "/api/job/first", { slug: "now" });
  assert.deepEqual([making.status, making.body.code], [409, "busy"]);
  assert.equal((await call("POST", "/api/job/first", { slug: "nobody" })).status, 404);
  assert.equal((await call("POST", "/api/job/first", { slug: "spring", on: "yes" })).status, 400);

  await crash();  // no goodbye: only what was written down is left
  await start();
  await until(() => runs().includes("start spring"), "the one a person asked for");
  await order("now snow mine");
  assert.equal((await line()).jobs.find((j) => j.slug === "now").place.why, "resumed", "what the crash cut off comes before the others");
  assert.deepEqual((await call("POST", "/api/job/first", { slug: "mine" })).body.queue, ["mine", "now", "snow"]);
  assert.deepEqual((await call("POST", "/api/job/first", { slug: "mine", on: false })).body.queue, ["now", "snow", "mine"], "back in its own place");

  // Another day in the calendar: the line follows.
  state({ posts: [{ id: 1, slug: "mine", network: "youtube", status: "scheduled", at: at(1) }, { id: 2, slug: "snow", network: "youtube", status: "scheduled", at: at(3) }] });
  await call("POST", "/api/nothing", {});  // a write, by anybody
  await call("POST", "/api/job/first", { slug: "snow", on: false });
  await order("now mine snow");
  for (const s of ["now", "spring", "snow", "mine"]) go(s);
  await until(() => runs().includes("end snow"), "the whole line");
  assert.deepEqual(runs().filter((x) => x.startsWith("start")), ["start now", "start spring", "start now", "start mine", "start snow"]);
});

test("booked but not approved: one press approves, says who agreed, and swaps the booking that holds the old video", { skip }, async () => {
  const old = "2026-01-01 10:00:00", made = Date.now() / 1000 - 60, reel = (slug, more = {}) => ({ slug, status: "rendered", rendered: true, updated: made, faces: 0, ...more });
  state({ reels: [reel("cup"), reel("team", { faces: 2 }), reel("roof", { picturesPending: true })],
    drafts: [{ slug: "story-cup", status: "rendered", faces: 0, consent: 0 }, { slug: "story-team", status: "rendered", faces: 1, consent: 0 }, { slug: "story-roof", status: "rendered", faces: 0, consent: 0 }],
    posts: [{ id: 11, slug: "cup", network: "youtube", status: "scheduled", at: at(3.5), created: old }, { id: 12, slug: "cup", network: "facebook", status: "queued", at: at(5), created: old },
      { id: 13, slug: "team", network: "linkedin", status: "scheduled", at: at(2.5), created: old }, { id: 14, slug: "roof", network: "youtube", status: "scheduled", at: at(9.5), created: old }] });
  await call("POST", "/api/nothing", {});
  const { list } = (await call("GET", "/api/posts/unapproved")).body;
  assert.deepEqual(list.map((x) => [x.slug, x.days, x.next, x.needs]), [["team", 2, "watch", ["consent"]], ["cup", 3, "watch", []], ["roof", 9, "make", []]]);
  assert.deepEqual(list[1].posts.map((p) => p.what), ["old", "waits"]);

  const one = await call("POST", "/api/reels/approve", { slugs: ["cup", "team", "roof"] });
  assert.equal(one.status, 200, JSON.stringify(one.body));
  assert.deepEqual(one.body.approved, ["cup"]);
  assert.deepEqual(one.body.refused.map((r) => [r.slug, r.code]), [["team", "faces"], ["roof", "pictures"]]);
  assert.deepEqual(one.body.swaps.map((s) => s.id), [11], "what the studio sends itself takes the new video anyway");
  assert.ok(!runs().includes("consent story-team"), "nobody said that they agreed");
  await until(() => runs().includes("replace 11"), "the swap, with the automatic one off");

  const two = await call("POST", "/api/reels/approve", { slugs: ["story-team"], consent: true });
  assert.deepEqual([two.status, two.body.approved, two.body.swaps, two.body.byHand.map((s) => s.id)], [200, ["team"], [], [13]]);
  assert.deepEqual(runs().filter((x) => /team/.test(x)), ["consent story-team", "approve story-team"]);
  state({ reels: [reel("soon")], drafts: [{ slug: "story-soon", status: "rendered", faces: 0, consent: 0 }], posts: [{ id: 21, slug: "soon", network: "youtube", status: "scheduled", at: at(20 / 1440), created: old }] }); await call("POST", "/api/nothing", {});
  const soon = await call("POST", "/api/reels/approve", { slugs: ["soon"] });
  assert.deepEqual([soon.body.approved, soon.body.swaps, soon.body.tooLate.map((s) => s.id)], [["soon"], [], [21]], "20 minutes before it goes out no swap is promised");
  state({ reels: [reel("roof", { picturesPending: true })], drafts: [{ slug: "story-roof", status: "rendered", faces: 0, consent: 0 }], posts: [{ id: 14, slug: "roof", network: "youtube", status: "scheduled", at: at(9.5), created: old }] }); await call("POST", "/api/nothing", {});
  const none = await call("POST", "/api/reels/approve", { slugs: ["roof"] });
  assert.deepEqual([none.status, none.body.code, none.body.approved], [409, "pictures", []]);
  assert.equal((await call("POST", "/api/reels/approve", { slugs: [] })).status, 400);
  assert.equal((await call("POST", "/api/reels/approve", { slugs: ["--all"] })).status, 400);
  assert.deepEqual((await call("GET", "/api/posts/unapproved")).body.list.map((x) => x.slug), ["roof"]);
});

test("a yes is for the video that was on the page, and a posting log that cannot be read does not hide it", { skip }, async () => {
  const old = "2026-01-01 10:00:00", made = Date.now() / 1000 - 60, seen = { updated: made, status: "rendered" }, yes = (s = seen) => call("POST", "/api/reels/approve", { slugs: ["late"], seen: { late: s } });
  const now = async (status, updated = made, more = {}) => { state({ reels: [{ slug: "late", status, rendered: true, updated, faces: 0 }], drafts: [{ slug: "story-late", status, faces: 0, consent: 0 }], posts: [{ id: 31, slug: "late", network: "linkedin", status: "scheduled", at: at(4), created: old }], ...more }); await call("POST", "/api/nothing", {}); };
  await now("rejected"); let r = await yes();
  assert.deepEqual([r.status, r.body.code], [409, "changed"], "sent back in another tab since");
  assert.equal((await call("POST", "/api/approve", { slug: "story-late", seen })).status, 409);
  await now("rendered", made + 30); r = await yes(); assert.equal(r.body.code, "changed", "made again since");
  assert.ok(!runs().includes("approve story-late"));
  await now("rendered", made, { nolog: true }); r = await yes();
  assert.deepEqual([r.status, r.body.approved, r.body.swaps], [200, ["late"], []]); assert.match(r.body.swapError, /busy/);
  await now("approved"); r = await yes({ status: "approved" });
  assert.deepEqual([r.status, r.body.byHand.map((s) => s.id), r.body.swapError], [200, [31], undefined], "asked again: its booking is looked at");
});

test("a render line that cannot be read is not written over: read again when it can be, set aside when it is damaged", { skip }, async () => {
  const file = join(data, "renders", "queue.json"), away = `${file}.away`;
  await crash(); state({});
  writeFileSync(away, JSON.stringify([{ slug: "held", kind: "build", queued: 1 }])); rmSync(file, { force: true }); mkdirSync(file);  // a folder in its place: there, and every read of it fails
  await start(); await new Promise((r) => setTimeout(r, 3500));
  assert.ok(!runs().includes("start held")); rmSync(file, { recursive: true }); renameSync(away, file);
  await until(() => runs().includes("start held"), "the line, once it can be read");
  go("held"); await until(() => runs().includes("end held"), "the render"); await crash();
  writeFileSync(file, '[{ "slug": "to'); await start();
  await until(() => existsSync(`${file}.damaged`), "the damaged line set aside"); assert.match(readFileSync(`${file}.damaged`, "utf8"), /"to$/);
  await until(async () => (await call("GET", "/api/problems")).body.items?.some((p) => p.id === "line:lost"), "a word about it");
});

test("a list of projects that cannot be read is never taken for no projects, and a damaged one is kept beside it", { skip }, async () => {
  const file = join(home, "workspaces.json"), names = async () => (await call("GET", "/api/workspaces")).body.list.map((w) => w.id);
  writeFileSync(file, JSON.stringify({ active: "main", list: [{ id: "bakery", name: "Bakery", env: {} }] }));
  assert.ok((await names()).includes("bakery"));
  writeFileSync(file, '{ "active": "main", "li');
  assert.ok((await names()).includes("bakery"), "the list as it was read last");
  assert.match(readFileSync(`${file}.damaged`, "utf8"), /"li$/);
});
