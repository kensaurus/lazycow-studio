/**
 * FILE: packages/lazycow/lib/mcp-check.mjs
 * PURPOSE: `npx lazycow doctor --mcp`: why does my agent not reach the studio? Checks the settings an AI app would use, then
 *          starts this package's MCP server with them and asks it for the studio, the token and the tools.
 * OVERVIEW: checkMcp() gathers the facts (lib/env.mjs says where each setting came from; ./agent-check.mjs is
 *           server/agent-check.mjs, the same test as the studio's own page). judgeLines() turns them into lines with one
 *           fix each; it is pure. The API token is never printed.
 * DEPENDENCIES: node:os, node:url, ./agent-check.mjs, ./env.mjs
 * Part of Lazycow Studio by kensaurus (https://kensaur.us). Apache-2.0.
 */
import { homedir } from "node:os";
import { fileURLToPath } from "node:url";
import { judgeMcp, tryMcp } from "./agent-check.mjs";
import { studioTarget } from "./env.mjs";

const TOKEN_WHERE = "copy STUDIO_API_TOKEN from the .env in the studio's folder";
/** why -> [what is wrong, what to do] */
const TROUBLE = {
  no_start: ["it does not start", "it needs Node 20 or newer: check `node --version`"],
  ended: ["it stopped before it answered", "run `npx -y lazycow@latest mcp` in a terminal and read what it prints"],
  not_mcp: ["something else answered", "use the command `npx -y lazycow mcp`"],
  timeout: ["no answer in time", "the studio may still be starting: try again in a minute"],
  not_running: ["not running", "start it (Start Lazycow, or `npm run review` in its folder). If it prints another port, set STUDIO_PORT to that one"],
  other_program: ["another program answers there", "set STUDIO_PORT to the port in the studio's own address"],
  no_token: ["the studio asks for one and none is set", TOKEN_WHERE],
  wrong_token: ["the one in use is not the studio's", TOKEN_WHERE],
  no_tools: ["none listed", "run `npx -y lazycow@latest mcp`"],
};

/** @returns {{ok: boolean, lines: {id: string, state: "ok"|"bad"|"note"|"wait", text: string, fix?: string}[]}} */
export function judgeLines({ target, run, version = "" }) {
  const { port, from, badPort, token, base } = target, lines = [];
  const add = (id, state, text, fix = "") => lines.push({ id, state, text, ...(fix ? { fix } : {}) });
  if (badPort) {
    add("settings", "bad", `STUDIO_PORT is "${badPort}" (from ${from.port}), which is not a port`, "write the number the studio's address ends with, such as 4317, or take the setting out");
    return { ok: false, lines };
  }
  add("settings", "ok", `port ${port} (${from.port === "the default" ? "" : "from "}${from.port}), ${token ? `token set (from ${from.token})` : "no token set"}`);
  const s = run.status, steps = Object.fromEntries(judgeMcp(run).map((x) => [x.id, x]));
  const say = (id, good) => {
    const x = steps[id], [wrong, fix] = TROUBLE[x.why] || [s?.text || "it answered with an error", ""];
    if (x.state === "ok") add(id, "ok", good);
    else if (x.state === "bad") add(id, "bad", id === "studio" ? `${wrong} (${base})` : wrong, fix);
    else add(id, "wait", "not reached");
  };
  say("server", `lazycow mcp ${run.version || version} starts`);
  say("studio", `${s?.version || "the studio"} answers at ${base}`);
  say("token", token ? "sent, and the studio answers" : "none needed");
  if (s?.version && run.version && s.version !== run.version) add("version", "note", `the MCP server is ${run.version} and the studio ${s.version}: restart your agent's app to bring them in step`);
  say("tools", `${steps.tools.n} listed, studio_status answered in ${steps.tools.ms} ms`);
  return { ok: !lines.some((l) => l.state === "bad"), lines };
}

const MARK = { ok: "✓", bad: "✗", note: "·", wait: "-" }, NAME = { settings: "Settings", server: "MCP", studio: "Studio", token: "Token", version: "Versions", tools: "Tools" };

/** Run the check and print it. Exit code: 0 all well, 1 something to fix. */
export async function checkMcp({ dir = "", json = false, out = process.stdout, version = "" } = {}) {
  const target = studioTarget(dir ? { dir } : {});
  // Without a usable port there is nothing to start.
  const run = target.badPort ? null : await tryMcp({ command: process.execPath, args: [fileURLToPath(new URL("./mcp.mjs", import.meta.url))],
    env: { ...process.env, ...(dir ? { LAZYCOW_DIR: dir } : {}) }, cwd: homedir() });
  const result = judgeLines({ target, run, version });
  out.write(json ? JSON.stringify({ ok: result.ok, port: target.badPort ? null : target.port, checks: result.lines }, null, 2) + "\n"
    : result.lines.map((l) => `${MARK[l.state]} ${NAME[l.id].padEnd(10)}${l.text}${l.fix ? `\n    → ${l.fix}` : ""}`).join("\n") + "\n");
  return { ...result, exitCode: result.ok ? 0 : 1 };
}
