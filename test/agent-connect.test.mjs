/**
 * FILE: test/agent-connect.test.mjs
 * PURPOSE: An AI app or a script that cannot reach the studio is told which part is wrong: the port, another program, the
 *          token, the method, a missing value. And the check, the list of last calls and `lazycow doctor --mcp` say it too,
 *          without ever showing a token or what was sent.
 * OVERVIEW: The MCP server and the command-line tool run against small servers that answer like another program, like a
 *           studio with a token, and like one with many reels; then the real server (review.mjs) runs with a token, a
 *           throwaway STUDIO_HOME and STUDIO_DATA and no Python. The pure parts are checked by themselves.
 * USAGE: npm test
 */
import assert from "node:assert/strict";
import { execFile, spawn } from "node:child_process";
import { EventEmitter } from "node:events";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, test } from "node:test";
import { fileURLToPath } from "node:url";
import { judgeMcp, tryMcp } from "../server/agent-check.mjs";
import { createAgentLog } from "../server/agent-log.mjs";
import { methodsOf, sentence } from "../server/api-errors.mjs";
import { agentRoutes, cleanEnv } from "../server/routes/agent.mjs";

const at = (p) => fileURLToPath(new URL(`../${p}`, import.meta.url));
const MCP = at("server/mcp.mjs"), CLI = at("packages/lazycow/bin/lazycow.mjs"), SERVER = at("server/review.mjs");
const TOKEN = "test-token-0123456789abcdef";
const BASE_ENV = cleanEnv(process.env, { STUDIO_PORT: "", STUDIO_API_TOKEN: "", LAZYCOW_DIR: "" });
const dirs = [];
const temp = () => { const d = mkdtempSync(join(tmpdir(), "lazycow-agent-")); dirs.push(d); return d; };

/** A server that answers with `answer(req, path)` → [status, type, body]; keeps what it was asked. */
async function standIn(answer) {
  const seen = [];
  const server = createServer((req, res) => {
    const path = new URL(req.url, "http://x").pathname;
    seen.push({ method: req.method, path, headers: req.headers });
    const [status, type, body] = answer(req, path);
    res.writeHead(status, { "content-type": type }); res.end(typeof body === "string" ? body : JSON.stringify(body));
  });
  await new Promise((ok) => server.listen(0, "127.0.0.1", ok));
  server.unref();  // a test that fails leaves nothing that keeps this file running
  return { seen, port: server.address().port, close: () => server.close() };
}
const J = "application/json";
const studioLike = (extra = {}) => (_req, path) => (path in extra ? [200, J, extra[path]]
  : { "/api/health": [200, J, { ok: true, version: "9.9.9", queue: {} }], "/api/about": [200, J, { version: "9.9.9" }], "/api/config": [200, J, { workspace: "Cafe Kumo" }] }[path] || [404, J, { error: `no such reel in ${path}`, code: "not_found" }]);

/** Call tools on a fresh MCP server; resolves the results in order. */
function mcp(env, calls, client = "claude-code") {
  return new Promise((ok, fail) => {
    const child = spawn(process.execPath, [MCP], { env: { ...BASE_ENV, ...env }, stdio: ["pipe", "pipe", "ignore"] }), out = [];
    const t = setTimeout(() => { child.kill(); fail(new Error("no answer")); }, 15_000);
    let buf = "";
    const ask = (id, method, params) => child.stdin.write(JSON.stringify({ jsonrpc: "2.0", id, method, params }) + "\n");
    child.stdout.on("data", (c) => {
      buf += c;
      for (let i; (i = buf.indexOf("\n")) >= 0; buf = buf.slice(i + 1)) {
        const m = JSON.parse(buf.slice(0, i));
        if (m.id > 0) out.push(m.result);
        if (out.length === calls.length) { clearTimeout(t); child.stdin.end(); return ok(out); }
        ask(out.length + 1, "tools/call", { name: calls[out.length][0], arguments: calls[out.length][1] || {} });
      }
    });
    ask(0, "initialize", { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: client, version: "1" } });
  });
}
const says = (r) => r.content[0].text;
const cli = (args, env = {}) => new Promise((ok) => execFile(process.execPath, [CLI, ...args], { env: { ...BASE_ENV, ...env }, timeout: 40_000 }, (err, stdout, stderr) => ok({ code: err?.code ?? 0, out: stdout + stderr })));

let studio, port, data, log = "";
before(async () => {
  data = temp();
  for (const d of ["renders", "projects"]) mkdirSync(join(data, d), { recursive: true });
  const probe = await standIn(() => [200, J, {}]); port = probe.port; probe.close();
  studio = spawn(process.execPath, [SERVER], { stdio: ["ignore", "pipe", "pipe"], env: { ...BASE_ENV, STUDIO_PORT: String(port), STUDIO_QUIET: "1", STUDIO_HOME: temp(), STUDIO_DATA: data, STUDIO_SOURCE: join(data, "footage"), STUDIO_PROJECTS: join(data, "projects"),
    STUDIO_PY: join(data, "no-python.exe"), STUDIO_TOOLS: join(data, "bin"), STUDIO_WATCH_MINUTES: "0", STUDIO_AUTO_DRAFTS: "0", PLAYWRIGHT_MCP_EXTENSION_TOKEN: "", STUDIO_API_TOKEN: TOKEN } });
  await new Promise((ok, fail) => {
    const t = setTimeout(() => fail(new Error(`review.mjs did not start: ${log}`)), 20_000);
    studio.stdout.on("data", (c) => { log += c; if (log.includes(`127.0.0.1:${port}`)) { clearTimeout(t); ok(); } });
    studio.stderr.on("data", (c) => { log += c; });
  });
});
after(() => { studio?.kill(); for (const d of dirs) try { rmSync(d, { recursive: true, force: true }); } catch { /* best effort */ } });
const real = async (method, path, { token = TOKEN, headers = {}, body } = {}) => {
  const r = await fetch(`http://127.0.0.1:${port}${path}`, { method, body, headers: { ...(token ? { authorization: `Bearer ${token}` } : {}), ...headers } });
  const text = await r.text();
  return { status: r.status, headers: r.headers, text, json: /json/.test(r.headers.get("content-type")) ? JSON.parse(text) : null };
};

/* ---------- the MCP server says which part is wrong ---------- */
test("another program on the port is not taken for the studio, whatever status its page has", async () => {
  for (const status of [200, 404]) {
    const other = await standIn(() => [status, "text/html; charset=utf-8", "<!doctype html><title>Some app</title>"]);
    for (const r of await mcp({ STUDIO_PORT: String(other.port) }, [["studio_status"], ["list_reels"], ["list_themes"]])) {
      assert.equal(r.isError, true, `${status}: ${says(r).slice(0, 80)}`);
      assert.match(says(r), /Something else answers at .*not Lazycow Studio/);
      assert.equal(r._meta["kensaur.us/code"], "other_program");
    }
    other.close();
  }
  const json = await standIn(() => [200, J, { hello: "world" }]);
  const [r] = await mcp({ STUDIO_PORT: String(json.port) }, [["studio_status"]]);
  assert.match(says(r), /Something else answers/, "a JSON service that is not the studio");
  json.close();
});

test("a mistyped STUDIO_PORT is said and nothing is asked at 4317; the ports the old rule refused work", async () => {
  for (const bad of ["43x2", "99999", "0"]) {
    const [r] = await mcp({ STUDIO_PORT: bad }, [["studio_status"]]);
    assert.equal(r.isError, true);
    assert.match(says(r), new RegExp(`STUDIO_PORT is "${bad}".*not a port`));
    assert.doesNotMatch(says(r), /http:\/\/127/);
  }
  const [r] = await mcp({ STUDIO_PORT: "980" }, [["studio_status"]]);
  assert.match(says(r), /127\.0\.0\.1:980/, "980 is a port: it is asked there, not at 4317");
});

test("no token and a wrong token are told apart, and neither text holds the token", async () => {
  const [none] = await mcp({ STUDIO_PORT: String(port) }, [["studio_status"]]);
  const [wrong] = await mcp({ STUDIO_PORT: String(port), STUDIO_API_TOKEN: "an-old-token-9876543210" }, [["studio_status"]]);
  assert.match(says(none), /this MCP server has none/); assert.equal(none._meta["kensaur.us/code"], "no_token");
  assert.match(says(wrong), /refused the API token this MCP server sent/); assert.equal(wrong._meta["kensaur.us/code"], "wrong_token");
  assert.doesNotMatch(says(wrong), /an-old-token/);
  const [right] = await mcp({ STUDIO_PORT: String(port), STUDIO_API_TOKEN: TOKEN }, [["studio_status"]]);
  assert.equal(right.isError, false, says(right));
});

test("LAZYCOW_DIR: .env.local is read too, .env wins, and the text names the file a bad port is in", async () => {
  const dir = temp(), fake = await standIn(studioLike());
  writeFileSync(join(dir, ".env.local"), `STUDIO_PORT=${fake.port}\nSTUDIO_API_TOKEN=from-local\n`);
  const [r] = await mcp({ LAZYCOW_DIR: dir }, [["studio_status"]]);
  assert.equal(r.isError, false, says(r));
  assert.equal(fake.seen[0].headers.authorization, "Bearer from-local");
  writeFileSync(join(dir, ".env"), "STUDIO_PORT=\"43 17\"\n");
  assert.ok(says((await mcp({ LAZYCOW_DIR: dir }, [["studio_status"]]))[0]).includes(join(dir, ".env")));
  fake.close();
});

test("each request names the app and the tool, plain characters only, and one call keeps one id", async () => {
  const fake = await standIn(studioLike());
  await mcp({ STUDIO_PORT: String(fake.port) }, [["studio_status"], ["use_read_tool", { name: "list_comments" }]], "Clïent\u0007 <x>");
  const status = fake.seen.filter((s) => s.headers["x-lazycow-tool"] === "studio_status");
  assert.equal(status.length, 4);
  assert.equal(new Set(status.map((s) => s.headers["x-lazycow-call"])).size, 1);
  assert.equal(status[0].headers["x-lazycow-client"], "Clent x");
  assert.match(status[0].headers["user-agent"], /^lazycow-mcp\//);
  assert.ok(fake.seen.some((s) => s.headers["x-lazycow-tool"] === "list_comments"), "the tool itself, not use_read_tool");
  fake.close();
});

test("list_reels finds a reel by a word anywhere on its screen, in any width or kana", async () => {
  const row = (slug, title, words) => ({ slug, title, words, theme: "morning", status: "approved", house: false, rendered: true, seconds: 14, clips: 7, job: { status: "none" } });
  const fake = await standIn(studioLike({ "/api/overview": { reels: [row("a", "Morning", "コーヒーの香り"), row("b", "Evening", "窓ぎわの席"), row("c", "Night cafe", "")] }, "/api/drafts": [] }));
  const got = await mcp({ STUDIO_PORT: String(fake.port), LAZYCOW_MCP_TOOLS: "all" }, [["list_reels", { search: "こーひー" }], ["list_reels", { search: "ＣＡＦＥ night" }], ["list_reels", { search: "席 morning" }], ["list_reels", { search: "nowhere" }]]);
  assert.deepEqual(got.map((g) => g.structuredContent.items.map((r) => r.slug)), [["a"], ["c"], ["b"], []]);
  fake.close();
});

test("list_reels: 20 unless more are asked for, and a third of the characters; an unknown reel points to it", async () => {
  const reels = Array.from({ length: 90 }, (_, i) => ({ slug: `morning-${i}`, title: `Morning at the cafe ${i}`, theme: "morning", status: "approved", house: false, rendered: true, seconds: 14, clips: 7, job: { status: "none" } }));
  const fake = await standIn(studioLike({ "/api/overview": { reels }, "/api/drafts": [] }));
  const [few, many, none] = await mcp({ STUDIO_PORT: String(fake.port), LAZYCOW_MCP_TOOLS: "all" }, [["list_reels"], ["list_reels", { limit: 90 }], ["reel_storyboard", { slug: "nope" }]]);
  assert.equal(few.structuredContent.items.length, 20);
  assert.equal(many.structuredContent.items.length, 90);
  assert.ok(says(few).length < 6000, `${says(few).length} characters`);
  assert.match(says(few), /90 reels match \(showing 20; a larger limit shows more\)/);
  assert.deepEqual(JSON.parse(says(few).slice(says(few).indexOf("\n\n["))), few.structuredContent.items, "the text is the same rows");
  assert.match(says(none), /list_reels names every reel/);
  fake.close();
});

/* ---------- the check ---------- */
test("tryMcp: a command that is missing, is not an MCP server, or never answers", async () => {
  const run = (args, more) => tryMcp({ command: process.execPath, args, env: BASE_ENV, timeoutMs: 4000, ...more });
  assert.equal((await run([], { command: "no-such-program-here" })).error, "no_start");
  assert.equal((await run(["-e", "console.log('hello')"])).error, "not_mcp");
  const slow = await run(["-e", "setInterval(() => {}, 1000)"], { timeoutMs: 400 });
  assert.equal(slow.error, "timeout"); assert.ok(slow.ms < 3000);
  assert.deepEqual(judgeMcp(slow).map((s) => s.state), ["bad", "wait", "wait", "wait"]);
});

test("judgeMcp: the first broken step is the only bad one", () => {
  const base = { started: true, ms: 100, version: "1", tools: 16, error: "", note: "" };
  const states = (status) => judgeMcp({ ...base, status }).map((s) => `${s.id}:${s.state}${s.why ? `:${s.why}` : ""}`);
  const st = (ok, code) => ({ ok, code, text: "", version: "", project: "", ms: 5 });
  assert.deepEqual(states(st(true, "")), ["server:ok", "studio:ok", "token:ok", "tools:ok"]);
  assert.deepEqual(states(st(false, "wrong_token")), ["server:ok", "studio:ok", "token:bad:wrong_token", "tools:wait"]);
  assert.deepEqual(states(st(false, "not_running")), ["server:ok", "studio:bad:not_running", "token:wait", "tools:wait"]);
});

test("POST /api/agent/test takes nothing from the caller, hides the studio's own settings and runs one at a time", async () => {
  const kept = { ...process.env };
  Object.assign(process.env, { STUDIO_API_TOKEN: "only-the-studio-has-it", OPENROUTER_API_KEY: "sk-secret", NODE_OPTIONS: "" });
  let asked, finish;
  const handle = agentRoutes({ log: createAgentLog(), command: () => ({ command: "node", args: ["mcp.mjs"], env: { STUDIO_PORT: "4318" } }), send: (res, code, body) => Object.assign(res, { code, body }),
    run: (what) => { asked = what; return new Promise((ok) => { finish = () => ok({ started: false, ms: 1, version: "", tools: 0, status: null, error: "no_start", note: "" }); }); } });
  const url = new URL("http://x/api/agent/test?command=calc"), first = {}, second = {};
  const going = handle({ method: "POST", resume() {}, body: { command: "calc" } }, first, url);
  await handle({ method: "POST" }, second, url);
  assert.equal(second.code, 409); assert.equal(second.body.code, "busy");
  finish(); await going;
  process.env = kept;
  assert.deepEqual([asked.command, asked.args], ["node", ["mcp.mjs"]]);
  assert.equal(asked.env.STUDIO_PORT, "4318");
  assert.ok(Object.keys(asked.env).some((k) => /^path$/i.test(k)));
  for (const k of ["STUDIO_API_TOKEN", "OPENROUTER_API_KEY", "NODE_OPTIONS"]) assert.ok(!(k in asked.env), k);
  assert.ok(asked.timeoutMs <= 20_000);
  assert.equal(first.body.steps[0].why, "no_start");
});

/* ---------- the list of last calls ---------- */
test("the call list: who, what and how it went; one row a tool call; never a query, a page or a look-out", () => {
  let t = 1000;
  const calls = createAgentLog({ max: 3, now: () => t });
  const ask = (path, headers, status = 200, code = "", method = "GET") => {
    const res = Object.assign(new EventEmitter(), { statusCode: status, writableFinished: true, errorCode: code });
    calls.note({ method, headers }, res, new URL(path, "http://x")); t += 10; res.emit("close");
  };
  const viaMcp = (call) => ({ "user-agent": "lazycow-mcp/0.53.0", "x-lazycow-client": "claude-code", "x-lazycow-tool": "list_reels", "x-lazycow-call": call, authorization: "Bearer secret-token" });
  ask("/api/overview", { "sec-fetch-site": "same-origin", "user-agent": "Mozilla/5.0" });
  ask("/api/health", { "user-agent": "node" }); ask("/api/summary", { "user-agent": "node" });
  ask("/file?p=C:/x", { "user-agent": "curl/8" }); ask("/share/abc/x.mp4", {});
  assert.equal(calls.view().count, 0);
  ask("/api/overview", viaMcp("a-1")); ask("/api/drafts", viaMcp("a-1"), 404, "not_found");
  ask("/api/job?slug=private-name", { "user-agent": "curl/8.9.1" }, 400, "bad_input");
  const v = calls.view();
  assert.equal(v.count, 2);
  assert.deepEqual({ ...v.calls[1], at: 0, ms: 0, id: 0 }, { id: 0, at: 0, client: "claude-code", via: "mcp", tool: "list_reels", method: "GET", path: "/api/drafts", status: 404, code: "not_found", bad: true, ms: 0, n: 2, version: "0.53.0" });
  assert.equal(v.calls[0].client, "curl");
  assert.equal(v.app.client, "claude-code");
  assert.doesNotMatch(JSON.stringify(v), /secret-token|private-name/);
  for (let i = 0; i < 5; i++) ask("/api/about", { "user-agent": "curl/8" });
  assert.equal(calls.view().count, 3, "only the newest are kept");
  assert.equal(calls.view({ errors: true }).calls.length, 0);
});

/* ---------- the API's own errors ---------- */
test("a one-word error becomes a sentence with the call to make; other sentences stay", () => {
  assert.equal(sentence("slug", "GET", "/api/versions"), "slug is missing or not right: /api/versions?slug=<the reel> (GET /api/overview lists the reels)");
  assert.match(sentence("network", "POST", "/api/connections/off"), /^network is missing or not right: POST \/api\/connections\/off with \{"network": "youtube"\}/);
  assert.equal(sentence("The reel is not approved yet."), "The reel is not approved yet.");
  assert.equal(sentence("constructor"), "constructor");
  const spec = () => readFileSync(at("docs/openapi.yaml"), "utf8");
  assert.deepEqual(methodsOf("/api/publish", spec), ["POST"]);
  assert.deepEqual(methodsOf("/api/nope", spec), []);
});

test("no route says a bare word: every short error in the routes has its sentence", () => {
  const files = ["activity", "chrome", "connections", "editor", "explainers", "footage", "posts", "reels", "settings", "versions", "vlogs", "words", "youtube"].map((f) => at(`server/routes/${f}.mjs`)).concat(SERVER);
  const words = files.flatMap((f) => [...readFileSync(f, "utf8").matchAll(/40[04], (?:\{ error: )?"([a-z]+(?: [a-z]+)?)"/g)].map((m) => m[1]));
  assert.ok(words.length > 15, `${words.length} found: has the shape moved?`);
  assert.deepEqual([...new Set(words)].filter((w) => w !== "no" && sentence(w, "GET", "/api/x") === w), []);
});

/* ---------- the real server ---------- */
test("the real API: 405 with the right method, 404 and 400 in one shape, 401 that says which", async () => {
  const wrong = await real("GET", "/api/publish");
  assert.deepEqual([wrong.status, wrong.json.code, wrong.headers.get("allow")], [405, "wrong_method", "POST"]);
  assert.match(wrong.json.error, /use POST/);
  assert.equal((await real("POST", "/api/about")).status, 405);
  const gone = await real("GET", "/api/v1/nope");
  assert.equal(gone.status, 404); assert.match(gone.json.error, /no such route/); assert.equal(gone.json.code, "not_found");
  const job = await real("GET", "/api/job");
  assert.deepEqual([job.status, job.json.code], [400, "bad_input"]); assert.match(job.json.error, /slug is missing/);
  const plain = await real("GET", "/api/ics");
  if (plain.status >= 400) assert.ok(plain.json?.code, `plain text no more: ${plain.text}`);
  const none = await real("GET", "/api/about", { token: "" }), bad = await real("GET", "/api/about", { token: "not-the-one-1234567890" });
  assert.deepEqual([none.status, none.json.code, bad.status, bad.json.code], [401, "no_token", 401, "no_token"]);
  assert.match(none.json.error, /asks for its API token/); assert.match(bad.json.error, /not this studio's API token/);
});

test("the real page's data: the settings to copy, the guide it links to, the test and the list, and no token anywhere", async () => {
  const { json: { connect } } = await real("GET", "/api/config");
  assert.deepEqual(connect.env, { STUDIO_PORT: String(port) });
  assert.equal(connect.tokenByHand, true, "this token is only in the environment, so the person has to fill it in");
  assert.match(connect.version, /^\d+\.\d+\.\d+$/);
  for (const d of ["mcp.md", "api.md"]) { const r = await real("GET", `/docs/${d}`); assert.equal(r.status, 200, d); assert.match(r.text, /^# /); }
  const { status, json: t } = await real("POST", "/api/agent/test", { body: JSON.stringify({ command: "calc" }) });
  assert.equal(status, 200);
  // The copied settings hold no token, so the test must say so, although the studio itself has it.
  assert.deepEqual(t.steps.map((s) => s.state), ["ok", "ok", "bad", "wait"]); assert.equal(t.steps[2].why, "no_token");
  const errs = (await real("GET", "/api/agent/calls?errors=1")).json;
  assert.ok(errs.calls.length && errs.calls.every((c) => c.bad));
  assert.ok(errs.calls.some((c) => c.client === "Lazycow test" && c.tool === "studio_status" && c.status === 401));
  const all = await real("GET", "/api/agent/calls");
  assert.doesNotMatch(all.text + JSON.stringify(connect) + JSON.stringify(t), new RegExp(`${TOKEN}|not-the-one`));
});

/* ---------- npx lazycow ---------- */
test("lazycow doctor --mcp: each step with its fix, the exit code, and never the token", async () => {
  const good = await cli(["doctor", "--mcp"], { STUDIO_PORT: String(port), STUDIO_API_TOKEN: TOKEN });
  assert.equal(good.code, 0, good.out); assert.match(good.out, /✓ Tools +\d+ listed/);
  const bad = await cli(["doctor", "--mcp", "--json"], { STUDIO_PORT: String(port), STUDIO_API_TOKEN: "an-old-token-9876543210" });
  assert.equal(bad.code, 1);
  const checks = JSON.parse(bad.out).checks;
  assert.deepEqual(checks.map((c) => `${c.id}:${c.state}`), ["settings:ok", "server:ok", "studio:ok", "token:bad", "tools:wait"]);
  assert.match(checks[3].fix, /copy STUDIO_API_TOKEN/);
  assert.doesNotMatch(good.out + bad.out, new RegExp(`${TOKEN}|an-old-token`));
  const typo = await cli(["doctor", "--mcp"], { STUDIO_PORT: "43x2" });
  assert.equal(typo.code, 1); assert.match(typo.out, /✗ Settings +STUDIO_PORT is "43x2"/);
});

test("lazycow status says a token is missing; lazycow api takes a path the way Git Bash hands it over", async () => {
  const s = await cli(["status"], { STUDIO_PORT: String(port) });
  assert.notEqual(s.code, 0); assert.match(s.out, /No token was sent/);
  const env = { STUDIO_PORT: String(port), STUDIO_API_TOKEN: TOKEN };
  assert.equal((await cli(["status"], env)).code, 0);
  for (const p of ["/api/about", "api/about", "C:/Program Files/Git/api/about", "D:/Git/api/about"]) {
    const r = await cli(["api", "GET", p], env);
    assert.equal(r.code, 0, `${p}: ${r.out}`); assert.match(r.out, /"version"/);
  }
});

test("the main project says how many reels it holds, like every other project", async () => {
  const main = async () => (await real("GET", "/api/workspaces")).json.list.find((w) => w.id === "main");
  const had = (await main()).reels, made = join(data, "projects", "kumo-count-1.json");
  writeFileSync(made, "{}");
  try { assert.deepEqual([had, (await main()).reels], [0, 1]); } finally { rmSync(made); }
});
