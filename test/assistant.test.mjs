/**
 * FILE: test/assistant.test.mjs
 * PURPOSE: Make › Assistant hands a job to the person's own Claude Code, and nothing it does there can approve, book, post,
 *          delete or pay; it never sees the studio's keys; and how a job ends is told truthfully.
 * OVERVIEW: The pure parts (brief, arguments, environment, stream events), then createAssistant() against a stand-in
 *           program that writes the same stream, and last the MCP server with a list of tools: only those are there.
 * USAGE: npm test
 */
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";
import { fileURLToPath } from "node:url";
import { brief, createAssistant, findProgram, JOBS, programArgs, programEnv, readEvent, whyBad } from "../server/assistant.mjs";

const MCP = fileURLToPath(new URL("../server/mcp.mjs", import.meta.url));
const dirs = [];
const temp = () => { const d = mkdtempSync(join(tmpdir(), "lazycow-as-")); dirs.push(d); return d; };
after(() => dirs.forEach((d) => rmSync(d, { recursive: true, force: true })));
const until = async (ok, ms = 8000) => { const end = Date.now() + ms; while (!(await ok())) { if (Date.now() > end) throw new Error("took too long"); await new Promise((r) => setTimeout(r, 25)); } };

test("no job may use a tool that approves, books, posts, deletes, pays or starts another assistant", () => {
  const code = readFileSync(MCP, "utf8");
  for (const [job, J] of Object.entries(JOBS)) for (const t of J.tools) {
    assert.match(code, new RegExp(`name: "${t}"`), `${job}: ${t} is a tool`);
    assert.doesNotMatch(t, /publish|schedule|plan_post|move|stop|cancel|delete|merge|import|export|switch|ai_run|suggest|research|assistant|recut|keep_live|account|alert|back_up|swap/, `${job} must not have ${t}`);
  }
});

test("the program gets one list of tools, none of its own, and never a way around permissions", () => {
  const a = programArgs({ job: "check", model: "haiku", config: "C:/x/mcp.json" });
  assert.equal(a[a.indexOf("--tools") + 1], "", "no shell, no files, no web");
  assert.equal(a[a.indexOf("--allowedTools") + 1], JOBS.check.tools.map((t) => `mcp__lazycow__${t}`).join(","));
  assert.ok(a.includes("--strict-mcp-config") && a.includes("--no-session-persistence") && a[a.indexOf("--permission-mode") + 1] === "dontAsk");
  assert.equal(a[a.indexOf("--model") + 1], "haiku");
  assert.ok(!a.some((x) => /dangerously|bypass|--bare/.test(x)));
  assert.ok(!programArgs({ job: "check", config: "x" }).includes("--model"));
});

test("it gets the system's names and its own, never the studio's keys", () => {
  const env = programEnv({ Path: "C:/bin", USERPROFILE: "C:/Users/me", OPENROUTER_API_KEY: "k", STUDIO_API_TOKEN: "t", YOUTUBE_CLIENT_SECRET: "s", ANTHROPIC_API_KEY: "mine", AWS_SECRET_ACCESS_KEY: "a", CLAUDECODE: "1" }, "D:/second");
  assert.deepEqual(Object.keys(env).sort(), ["ANTHROPIC_API_KEY", "CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC", "CLAUDE_CONFIG_DIR", "Path", "USERPROFILE"]);
  assert.equal(env.CLAUDE_CONFIG_DIR, "D:/second");
  assert.ok(programEnv({ CLAUDE_CODE_USE_BEDROCK: "1", AWS_PROFILE: "p" }).AWS_PROFILE, "Bedrock needs the cloud's own names");
});

test("the program is found where it is set, on the PATH, or where its installer puts it", () => {
  const at = (...have) => (p) => have.includes(p.replaceAll("\\", "/"));
  assert.equal(findProgram({ env: { CLAUDE_CODE_BIN: "/opt/claude" }, platform: "linux", home: "/h", exists: at("/opt/claude") }), "/opt/claude");
  assert.equal(findProgram({ env: { CLAUDE_CODE_BIN: "/gone", PATH: "/usr/bin" }, platform: "linux", home: "/h", exists: at("/usr/bin/claude") }), "", "a wrong setting is not papered over");
  assert.equal(findProgram({ env: { PATH: "/nowhere" }, platform: "linux", home: "/h", exists: at("/h/.local/bin/claude") }).replaceAll("\\", "/"), "/h/.local/bin/claude");
  assert.equal(findProgram({ env: {}, platform: "linux", home: "/h", exists: () => false }), "");
});

test("the brief says what was asked for, in the person's words", () => {
  const b = brief({ job: "reels", n: 2, where: "2026-10-31", wish: 'only the "evening"', lang: "ja" });
  assert.match(b, /Make 2 draft reels/); assert.match(b, /2026-10-31/); assert.match(b, /only the \\"evening\\"/); assert.match(b, /in Japanese/);
  assert.doesNotMatch(b, /\{lang\}|undefined/);
});

test("people stay out of the pictures until the person says everyone agreed to be shown", () => {
  assert.match(brief({ job: "reels", n: 1 }), /Files with people stay out[\s\S]*faces somebody could be recognised by/);
  const yes = brief({ job: "reels", n: 1, agreed: true });
  assert.match(yes, /agreed to be shown/); assert.doesNotMatch(yes, /stay out|recognised/);
  assert.match(brief({ job: "check", n: 1 }), /a face,/); assert.doesNotMatch(brief({ job: "check", n: 1, agreed: true }), /a face,/);
});

test("why a job ended badly", () => {
  assert.equal(whyBad("You've hit your weekly limit · resets Fri 1pm"), "limit");
  assert.equal(whyBad("Not logged in · Please run /login"), "signed_out");
  assert.equal(whyBad("error_max_turns"), "long");
  assert.equal(whyBad("boom"), "failed");
});

/* ---------- against a stand-in for the program ---------- */
const FAKE = `
const say = (o) => process.stdout.write(JSON.stringify(o) + "\\n"), a = process.argv.slice(2), how = process.env.CLAUDE_CONFIG_DIR ? require("node:fs").readFileSync(process.env.CLAUDE_CONFIG_DIR + "/how", "utf8") : "good";
if (a[0] === "auth") { say(how === "out" ? { loggedIn: false } : { loggedIn: true, authMethod: "claude.ai", email: "me@example.com", subscriptionType: "pro" }); process.exit(how === "out" ? 1 : 0); }
const mcp = JSON.parse(require("node:fs").readFileSync(a[a.indexOf("--mcp-config") + 1], "utf8")).mcpServers.lazycow;
let brief = ""; process.stdin.on("data", (c) => { brief += c; }); process.stdin.on("end", () => {
  const call = (id, name, input, text, bad) => { say({ type: "assistant", message: { content: [{ type: "tool_use", id, name: "mcp__lazycow__" + name, input }] } }); say({ type: "user", message: { content: [{ type: "tool_result", tool_use_id: id, is_error: bad, content: [{ type: "text", text }] }] } }); };
  say({ type: "system", subtype: "init", model: "stand-in", mcp_servers: [{ name: "lazycow", status: "connected" }] });
  say({ type: "rate_limit_event", rate_limit_info: { status: how === "limit" ? "rejected" : "allowed", resetsAt: 4102444800, unifiedWindows: { seven_day: { utilization: 0.31, resetsAt: 4102444800 } } } });
  if (how === "limit") { say({ type: "result", subtype: "success", is_error: true, result: "You've hit your weekly limit" }); process.exit(1); }
  if (how === "slow") return setInterval(() => {}, 1000);
  call("1", "find_happenings", { where: "2026-10-31" }, "9 files");
  call("2", "make_happening", { slug: "one" }, "Planned ev-one.");
  call("3", "make_happening", { slug: "two" }, "refused: ev-two has it already", true);
  say({ type: "result", subtype: "success", is_error: false, num_turns: 4, result: "x", structured_output: { summary: "One draft. " + mcp.env.LAZYCOW_MCP_TOOLS.split(",").length + " tools, " + brief.length + " letters.", items: [{ name: "ev-one", verdict: "made", points: ["Look at the end."] }] } });
});`;
function studio(how) {
  const dir = temp(), fake = join(dir, "fake.cjs"), folder = temp(), seen = [];
  writeFileSync(fake, FAKE);
  if (how) writeFileSync(join(folder, "how"), how);
  const run = /** @type {any} */ ((_bin, args, opts) => spawn(process.execPath, [fake, ...args], opts));
  const make = (more = {}) => createAssistant({ dir, command: () => ({ command: "node", args: [MCP], env: { STUDIO_PORT: "1", STUDIO_API_TOKEN: "secret-token" } }), find: () => "claude", run, changed: (r) => seen.push(r), ...more });
  return { dir, folder, seen, make };
}

test("a job: its steps, what it made, its report and the plan's use, kept for the next start", async () => {
  const s = studio(), as = s.make();
  assert.deepEqual(await as.view().then((v) => [v.state, v.plan, v.who, v.busy]), ["ready", "pro", "me@example.com", false]);
  const v = await as.start({ job: "reels", n: 2 });
  assert.ok(v.busy && existsSync(join(s.dir, "assistant", "mcp.json")));
  await assert.rejects(as.start({ job: "lines" }), (e) => e.code === "busy" && e.status === 409);
  await until(() => !as.busy());
  const r = (await as.view()).runs[0];
  assert.deepEqual([r.state, r.made, r.calls, r.turns, r.items[0].name], ["done", ["ev-one"], 3, 4, "ev-one"]);
  assert.match(r.said, new RegExp(`One draft\\. ${JOBS.reels.tools.length} tools, \\d{3,} letters`));
  assert.ok(!existsSync(join(s.dir, "assistant", "mcp.json")), "the file with the token is gone when the job ends");
  assert.ok(s.seen.some((x) => x.steps.some((y) => y.tool === "find_happenings" && y.about === "2026-10-31")), "each step is told as it happens");
  assert.ok(s.seen.some((x) => x.steps.some((y) => y.bad)));
  const kept = readFileSync(join(s.dir, "assistant.json"), "utf8");
  assert.doesNotMatch(kept, /secret-token|example\.com/);
  assert.deepEqual((await s.make().view()).limits, [{ window: "seven_day", used: 31, ends: 4102444800000 }]);
});

test("a limit that is reached, a sign-in that is gone, and a job that is stopped are told as what they are", async () => {
  const lim = studio("limit"), a = lim.make();
  await a.save({ folder: lim.folder });
  await a.start({ job: "check" });
  await until(() => !a.busy());
  const r = (await a.view()).runs[0];
  assert.deepEqual([r.state, r.why, r.ends], ["error", "limit", 4102444800000]);

  const out = studio("out"), b = out.make();
  await b.save({ folder: out.folder });
  await assert.rejects(b.start({ job: "check" }), (e) => e.code === "signed_out" && /claude auth login/.test(e.message));

  const slow = studio("slow"), c = slow.make();
  await c.save({ folder: slow.folder });
  await c.start({ job: "check" });
  await assert.rejects(async () => c.save({ model: "haiku" }), (e) => e.code === "busy");
  await c.stop();
  await until(() => !c.busy());
  assert.equal((await c.view()).runs[0].state, "stopped");
  await assert.rejects(async () => c.stop(), (e) => e.status === 409);
});

test("what cannot work is refused in plain words", async () => {
  const s = studio(), as = s.make();
  await assert.rejects(as.start({ job: "publish" }), /job: reels, pictures, lines, check/);
  await assert.rejects(as.start({ job: "toString" }), /job:/);
  await assert.rejects(as.start({ job: "reels", n: 99 }), /n: 1 to 5/);
  await assert.rejects(async () => as.save({ folder: "relative/one" }), /full path/);
  await assert.rejects(async () => as.save({ model: "gpt" }), /haiku, sonnet, opus/);
  await assert.rejects(s.make({ find: () => "" }).start({ job: "reels" }), (e) => e.code === "missing");
  await assert.rejects(s.make({ docker: true }).start({ job: "reels" }), (e) => e.code === "docker");
});

test("a tool of another name in the stream is not shown as a step of the studio", () => {
  const run = { steps: [], calls: 0, made: [], lines: 0 };
  readEvent(run, { type: "assistant", message: { content: [{ type: "tool_use", id: "9", name: "StructuredOutput", input: {} }] } });
  assert.deepEqual([run.calls, run.steps], [0, []]);
});

async function toolsWith(wanted) {
  const p = spawn(process.execPath, [MCP], { env: { ...process.env, LAZYCOW_MCP_TOOLS: wanted, STUDIO_PORT: "1" }, stdio: ["pipe", "pipe", "ignore"] });
  let out = "";
  p.stdout.on("data", (c) => { out += c; });
  const send = (id, method, params) => p.stdin.write(JSON.stringify({ jsonrpc: "2.0", id, method, params }) + "\n");
  send(1, "initialize", { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "t", version: "1" } });
  send(2, "tools/list", {});
  await until(() => out.split("\n").length > 2);
  p.kill();
  return out.trim().split("\n").map((l) => JSON.parse(l)).find((m) => m.id === 2).result.tools.map((t) => t.name).sort();
}

test("a list of tools never opens more than it names, however it is written", async () => {
  assert.deepEqual(await toolsWith("list_reels"), ["list_reels"], "one name is a list too");
  assert.deepEqual(await toolsWith("list_reels,"), ["list_reels"]);
  assert.deepEqual(await toolsWith("list_reels, Look_At_Pictures"), ["list_reels", "look_at_pictures"]);
  assert.deepEqual(await toolsWith("list_reels look_at_pictures"), ["list_reels", "look_at_pictures"]);
  assert.deepEqual(await toolsWith("list_reals"), [], "a mistyped name gives nothing, not everything");
  const usual = await toolsWith("");
  assert.ok(usual.includes("use_write_tool"));
  for (const same of ["core", "false", "${user_config.all_tools}"]) assert.deepEqual(await toolsWith(same), usual, same);
  assert.ok((await toolsWith("true")).length > usual.length);
});

test("the studio hands over CLAUDE_CODE_BIN from .env, which its own environment does not hold", () => {
  assert.match(readFileSync(new URL("../server/review.mjs", import.meta.url), "utf8"), /createAssistant\(\{[\s\S]{0,600}CLAUDE_CODE_BIN: pick\("CLAUDE_CODE_BIN"/);
});

test("the MCP server with a list of tools has only those, also when another is called by name", async () => {
  const p = spawn(process.execPath, [MCP], { env: { ...process.env, LAZYCOW_MCP_TOOLS: "list_reels, look_at_pictures", STUDIO_PORT: "1" }, stdio: ["pipe", "pipe", "ignore"] });
  let out = "";
  p.stdout.on("data", (c) => { out += c; });
  const send = (id, method, params) => p.stdin.write(JSON.stringify({ jsonrpc: "2.0", id, method, params }) + "\n");
  send(1, "initialize", { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "t", version: "1" } });
  send(2, "tools/list", {});
  send(3, "tools/call", { name: "publish_reel", arguments: { slug: "a" } });
  await until(() => out.split("\n").length > 3);
  p.kill();
  const by = Object.fromEntries(out.trim().split("\n").map((l) => JSON.parse(l)).map((m) => [m.id, m]));
  assert.deepEqual(by[2].result.tools.map((t) => t.name).sort(), ["list_reels", "look_at_pictures"]);
  assert.ok(by[3].error || by[3].result?.isError);
});

test("a picture film: the brief keeps the words honest, and the draft it kept is on the list", () => {
  const b = brief({ job: "pictures", n: 1, wish: "", lang: "ja" });
  assert.match(b, /Make 1 draft film,/); assert.match(b, /lang "ja"/); assert.match(b, /Claim nothing the pictures do not show/); assert.match(b, /Keep ask: true/);
  // Claude Code hands on the tool's data, other programs its sentence; one that was not kept is not on the list.
  const made = (text) => {
    const run = { steps: [], made: [], lines: 0, calls: 0 };
    readEvent(run, { type: "assistant", message: { content: [{ type: "tool_use", id: "1", name: "mcp__lazycow__save_script", input: { script: { slug: "tk-snow" }, render: true } }] } });
    readEvent(run, { type: "user", message: { content: [{ type: "tool_result", tool_use_id: "1", content: [{ type: "text", text }] }] } });
    return run.made;
  };
  assert.deepEqual(made("Kept as a draft: tk-snow. Its video: queued."), ["tk-snow"]);
  assert.deepEqual(made(JSON.stringify({ slug: "tk-snow", saved: true, script: { slug: "tk-snow" } })), ["tk-snow"]);
  assert.deepEqual(made(JSON.stringify({ slug: "tk-snow", saved: false, script: { slug: "tk-snow" } })), []);
});
