/**
 * FILE: test/second-studio.test.mjs
 * PURPOSE: A studio started for one project (STUDIO_PROJECT) takes a person who opens another project to it, in the main
 *          studio, and never answers with a setting's name. And what the page says when something goes wrong is a
 *          sentence with a next step (server/ui/js/59-errors.js).
 * OVERVIEW: The real server runs pinned, with a throwaway STUDIO_HOME; a small stand-in on the next port is the main studio.
 * USAGE: npm test
 */
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, test } from "node:test";
import { fileURLToPath } from "node:url";
import vm from "node:vm";
import { cleanEnv } from "../server/routes/agent.mjs";

const at = (p) => fileURLToPath(new URL(`../${p}`, import.meta.url));
const home = mkdtempSync(join(tmpdir(), "lazycow-second-")), data = join(home, "data");
let studio, port, main = null, log = "";
/** Two free ports next to each other, under the range the system hands out by itself (Windows 49152 up, Linux 32768 up):
    there the second one went to another test before the stand-in could take it. */
async function twoPorts() {
  for (let i = 0; i < 30; i++) {
    const open = (p) => new Promise((ok) => { const s = createServer(); s.once("error", () => ok(null)); s.listen(p, "127.0.0.1", () => ok(s)); });
    const p = 20_000 + Math.floor(Math.random() * 12_000), a = await open(p), b = await open(p + 1);
    a?.close(); b?.close();
    if (a && b) return p;
  }
  throw new Error("no two free ports");
}
/** The main studio: what it has open, and what it was asked. */
async function standIn({ running = "main", theirs = home, answer, token = false } = {}) {
  const asked = [];
  const state = { running };
  const server = createServer(async (req, res) => {
    let text = ""; for await (const c of req) text += c;
    const say = (code, body) => { res.writeHead(code, { "content-type": "application/json" }); res.end(JSON.stringify(body)); };
    if (token) return say(401, { error: "no token", code: "no_token" });
    if (req.url === "/api/workspaces") return say(200, { home: theirs, pinned: null, running: state.running, elsewhere: { own: "http://127.0.0.1:9/" } });
    if (req.url === "/api/workspaces/switch") { const b = JSON.parse(text); asked.push({ ...b, origin: req.headers.origin }); if (answer) return say(...answer); state.running = b.id; return say(200, { switching: b.id }); }
    return say(404, {});
  });
  await new Promise((ok) => server.listen(port + 1, "127.0.0.1", ok));
  main = server;
  return asked;
}
const close = () => new Promise((ok) => { if (!main) return ok(); main.closeAllConnections(); main.close(ok); main = null; });
const go = async (body) => { const r = await fetch(`http://127.0.0.1:${port}/api/workspaces/switch`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }); return { status: r.status, ...(await r.json()) }; };

before(async () => {
  for (const d of ["renders", "projects"]) mkdirSync(join(data, d), { recursive: true });
  const env = { STUDIO_DATA: data, STUDIO_PROJECTS: join(data, "projects"), STUDIO_SOURCE: join(data, "footage") };
  writeFileSync(join(home, "workspaces.json"), JSON.stringify({ active: "main", list: [{ id: "main", name: "Cafe Kumo" }, { id: "bakery", name: "Kumo Bean&Bread", color: "#2563eb", env }, { id: "own", name: "Kumo Tea", color: "#c2410c", env }] }));
  port = await twoPorts();
  studio = spawn(process.execPath, [at("server/review.mjs")], { stdio: ["ignore", "pipe", "pipe"], env: { ...cleanEnv(process.env, {}), STUDIO_PORT: String(port), STUDIO_PROJECT: "bakery", STUDIO_QUIET: "1", STUDIO_HOME: home, STUDIO_DATA: data,
    STUDIO_PROJECTS: join(data, "projects"), STUDIO_SOURCE: join(data, "footage"), STUDIO_PY: join(data, "no-python.exe"), STUDIO_TOOLS: join(data, "bin"), STUDIO_WATCH_MINUTES: "0", STUDIO_AUTO_DRAFTS: "0", STUDIO_API_TOKEN: "", PLAYWRIGHT_MCP_EXTENSION_TOKEN: "" } });
  await new Promise((ok, fail) => {
    const t = setTimeout(() => fail(new Error(`review.mjs did not start: ${log}`)), 20_000);
    studio.stdout.on("data", (c) => { log += c; if (log.includes(`127.0.0.1:${port}`)) { clearTimeout(t); ok(); } });
    studio.stderr.on("data", (c) => { log += c; });
  });
});
after(async () => { studio?.kill(); await close(); try { rmSync(home, { recursive: true, force: true }); } catch { /* best effort */ } });

test("opening another project from a studio with one project: the main studio opens it, and the answer is its address", async () => {
  const asked = await standIn(), url = `http://127.0.0.1:${port + 1}/`;
  assert.deepEqual(await go({ id: "main", there: true }), { status: 200, url }, "open there already: nothing is switched");
  assert.deepEqual(asked, []);
  assert.deepEqual(await go({ id: "own", there: true }), { status: 200, url: "http://127.0.0.1:9/" }, "a project with a studio of its own opens there");
  assert.equal((await go({ id: "nothing", there: true })).status, 404);
  const plain = await go({ id: "main" });
  assert.deepEqual([plain.status, plain.code, plain.url], [409, "pinned", url]); assert.match(plain.error, /only the project Kumo Bean&Bread.*Open Cafe Kumo in the main studio: http/);
  await close();
  const elsewhere = await standIn({ running: "own" });
  assert.deepEqual(await go({ id: "main", there: true }), { status: 200, url });
  assert.deepEqual(elsewhere, [{ id: "main", whenIdle: true, origin: url.slice(0, -1) }]);
  await close();
});

test("the main studio is busy, not running, or belongs to somebody else: each says what happens or what to do", async () => {
  await standIn({ running: "own", answer: [202, { waiting: 2 }] });
  assert.deepEqual(await go({ id: "main", there: true }), { status: 200, url: `http://127.0.0.1:${port + 1}/`, waiting: 2 });
  await close();
  const other = await standIn({ running: "own", theirs: "C:/another/home" });
  for (const r of [await go({ id: "main", there: true }), await close().then(() => go({ id: "main", there: true }))]) {
    assert.deepEqual([r.status, r.code], [409, "no_main"]); assert.match(r.error, /Start the main studio, then open Cafe Kumo there/); assert.doesNotMatch(r.error, /STUDIO_|pinned/);
  }
  assert.deepEqual(other, [], "a studio with another home is never asked to switch");
});

test("a main studio with an API token is not called stopped: the answer is its address, and no token is sent to it", async () => {
  const asked = await standIn({ token: true }), r = await go({ id: "main", there: true });
  assert.deepEqual([r.status, r.code, r.url], [409, "pinned", `http://127.0.0.1:${port + 1}/`]); assert.deepEqual(asked, []);
  assert.match(r.error, /if that studio also shows one project, the main studio is not running: start it first/);
  await close();
});

test("what the page says when something goes wrong is a sentence with a next step", () => {
  const src = readFileSync(at("server/ui/js/59-errors.js"), "utf8"), i18n = readFileSync(at("server/ui/js/01-i18n.js"), "utf8");
  for (const lang of ["en", "ja"]) {
    const ctx = vm.createContext({ I18N: { en: { "sys.oldserver": /"sys\.oldserver": "([^"]*)"/.exec(i18n)[1], "sys.noserver": "not answering" }, ja: { "sys.oldserver": "再起動", "sys.noserver": "応答なし" } }, lang });
    vm.runInContext(`function tr(k, v = {}) { return I18N[lang][k].replace(/\\{(\\w+)\\}/g, (_, n) => v[n] ?? ""); }\n${src}`, ctx);
    const say = (m, s = 400) => ctx.plainError(m, s);
    assert.deepEqual(Object.keys(ctx.I18N.en).sort(), Object.keys(ctx.I18N.ja).sort());
    for (const m of ["slug is missing or not right: POST /api/x with {\"slug\": \"<the reel>\"} (GET /api/overview lists the reels)", "slug and network", "slug, network and time (YYYY-MM-DDTHH:MM)", "ids: 1 to 24 numbers with commas between, or reel: one slug"]) assert.equal(say(m), ctx.tr("er.reload"), m);
    assert.equal(say("KeyError: 'fps'", 500), ctx.tr("er.broke")); assert.equal(say("", 502), ctx.tr("er.broke"));
    assert.equal(say("ENOSPC: no space left on device, write", 500), ctx.tr("er.full")); assert.equal(say("no such booking", 404), ctx.tr("er.gone"));
    const lost = say("ENOENT: no such file or directory, open 'C:\\Users\\kumo\\clip 1.mp4'", 500);
    assert.match(lost, /clip 1\.mp4/); assert.doesNotMatch(lost, /ENOENT|Users/);
    assert.match(say("minutes: 3 to 15"), /3 to 15/); assert.doesNotMatch(say("kitUrl: the app's store link."), /kitUrl/);
    // What Python says: a mistake in what a person typed keeps its rule, a system code becomes its meaning.
    for (const [m, kept] of [["title: Morning rush already opens on these words. Say what happened this time.", /Morning rush already/], ["clips: these files hold less than 8 seconds together; choose more", /choose more/],
      ["place: latitude and longitude as numbers, e.g. 35.68, 139.76", /35\.68/], ["tags: hashtags without spaces, e.g. #lunch", /#lunch/], ["shots: at least 4 things to film, one per line", /at least 4/], ["text: at most 300 characters", /300/],
      ["key: paste the whole service account JSON file", /whole service account/], ["key: this is not a service account JSON key (it needs type, client_email and private_key)", /client_email/],
      ["wording: too long", /^Too long$/]]) { assert.match(say(m), kept, m); assert.notEqual(say(m), ctx.tr("er.reload")); }
    for (const m of ["on: true or false.", "networks: one or more of youtube, x", "folder path and mode", "script: the explainer's JSON object", "name: a kit's name from GET /api/product."]) assert.equal(say(m), ctx.tr("er.reload"), m);
    assert.equal(say("[Errno 28] No space left on device"), ctx.tr("er.full")); assert.equal(say("[WinError 32] The process cannot access the file"), ctx.tr("er.locked", { f: "" }));
    assert.match(say("[Errno 2] No such file or directory: 'C:\\\\clips\\\\a.mp4'"), /a\.mp4/); assert.equal(say("Expecting value: line 1 column 1 (char 0)"), ctx.tr("er.broke"));
    assert.equal(say("The voice could not start Python: spawn C:\\x\\python.exe ENOENT", 500), ctx.tr("er.tool")); assert.equal(say("Failed to fetch", 0), ctx.tr("sys.noserver"));
    assert.equal(say("KeyError: 'kumo-1 has no project file'", 500), "kumo-1 has no project file");
    // Sentences written for people stay as they are.
    for (const m of ["Pick a reel first.", "no such folder: D:/clips", "Sign in to X in the helper window, then press Stop again."]) assert.equal(say(m), m);
    assert.equal(say("studio.shot.ShotError: The clip came out short.", 500), "The clip came out short.");
  }
});
