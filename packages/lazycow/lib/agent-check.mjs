// Generated from server/agent-check.mjs by scripts/build-packages.mjs. Edit that file, then run the script.
/**
 * FILE: server/agent-check.mjs
 * PURPOSE: Does an AI app's line to the studio work? Start the MCP server the way the app would, ask it three things and
 *          say which part answered and which did not.
 * OVERVIEW: tryMcp() starts one command, does the MCP handshake, lists the tools and calls studio_status. judgeMcp()
 *           turns what came back into four steps (server, studio, token, tools), each ok, bad or not reached, with a
 *           short reason a page can put in words. scripts/build-packages.mjs copies this file into the npm package for `npx lazycow doctor --mcp`.
 * DEPENDENCIES: node:child_process, node:readline
 * USAGE: import { tryMcp, judgeMcp } from "./agent-check.mjs"  (server/routes/agent.mjs)
 * NOTES: No token is ever returned: only whether one was accepted.
 */
import { spawn } from "node:child_process";
import { createInterface } from "node:readline";

/**
 * Start `command args`, talk MCP to it and stop it again. Never rejects.
 * @param {{command: string, args: string[], env?: Record<string, string|undefined>, cwd?: string, timeoutMs?: number, client?: string}} what
 * @returns {Promise<{started: boolean, ms: number, version: string, tools: number, status: null | {ok: boolean, code: string, text: string, version: string, project: string, ms: number}, error: string, note: string}>}
 */
export function tryMcp({ command, args, env = process.env, cwd, timeoutMs = 20_000, client = "Lazycow test" }) {
  return new Promise((done) => {
    const t0 = Date.now(), out = { started: false, ms: 0, version: "", tools: 0, status: null, error: "", note: "" };
    let over = false, note = "", next = 0;
    const waiting = new Map();
    const child = spawn(command, args, { env, cwd, stdio: ["pipe", "pipe", "pipe"], windowsHide: true });
    const end = (error = "") => {
      if (over) return;
      over = true;
      clearTimeout(timer);
      child.stdin.end();
      const stop = setTimeout(() => child.kill(), 1500);  // it leaves by itself once its input ends
      stop.unref?.();
      child.once("exit", () => clearTimeout(stop));
      done({ ...out, error, note: note.trim().split("\n").pop()?.slice(0, 300) || "", ms: Date.now() - t0 });
    };
    const timer = setTimeout(() => end("timeout"), timeoutMs);
    child.on("error", () => end("no_start"));
    child.on("close", () => end(out.started ? "ended" : "no_start"));  // not "exit": that can come before its last line is read
    child.stdin.on("error", () => {});
    child.stderr.on("data", (c) => { note = (note + c).slice(-2000); });
    createInterface({ input: child.stdout }).on("line", (line) => {
      let m;
      try { m = JSON.parse(line); } catch { return end("not_mcp"); }
      waiting.get(m?.id)?.(m); waiting.delete(m?.id);
    });
    const ask = (method, params) => new Promise((ok) => {
      const id = ++next;
      waiting.set(id, ok);
      child.stdin.write(JSON.stringify({ jsonrpc: "2.0", id, method, params }) + "\n");
    });
    (async () => {
      const hello = await ask("initialize", { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: client, version: "1" } });
      if (!hello.result?.serverInfo) return end("not_mcp");
      out.started = true;
      out.version = String(hello.result.serverInfo.version || "");
      child.stdin.write(JSON.stringify({ jsonrpc: "2.0", method: "notifications/initialized" }) + "\n");
      out.tools = (await ask("tools/list", {})).result?.tools?.length || 0;
      const t1 = Date.now(), r = (await ask("tools/call", { name: "studio_status", arguments: {} })).result || {};
      out.status = { ok: r.isError === false, code: String(r._meta?.["kensaur.us/code"] || (r.isError ? "other" : "")), text: String(r.content?.[0]?.text || "").slice(0, 600),
        version: String(r.structuredContent?.version || ""), project: String(r.structuredContent?.workspace || ""), ms: Date.now() - t1 };
      end();
    })().catch(() => end("not_mcp"));
  });
}

/**
 * What tryMcp() found, as the four steps between an AI app and its tools. `why` is a short id: no_start, not_mcp, timeout,
 * bad_port, not_running, other_program, no_token, wrong_token, other.
 * @param {Awaited<ReturnType<typeof tryMcp>>} r
 * @returns {{id: "server"|"studio"|"token"|"tools", state: "ok"|"bad"|"wait", why: string, n?: number, ms?: number}[]}
 */
export function judgeMcp(r) {
  const s = r.status, code = s?.code || "";
  const step = (id, state, why = "", more = {}) => ({ id, state, why, ...more });
  if (!r.started) return [step("server", "bad", r.error || "no_start"), step("studio", "wait"), step("token", "wait"), step("tools", "wait")];
  const server = step("server", "ok", "", { ms: r.ms });
  if (!s) return [server, step("studio", "bad", r.error || "timeout"), step("token", "wait"), step("tools", "wait")];
  const tools = r.tools ? step("tools", "ok", "", { n: r.tools, ms: s.ms }) : step("tools", "bad", "no_tools");
  if (s.ok) return [server, step("studio", "ok"), step("token", "ok"), tools];
  // A refused token is the studio's own answer: it is there.
  if (code === "no_token" || code === "wrong_token") return [server, step("studio", "ok"), step("token", "bad", code), step("tools", "wait")];
  return [server, step("studio", "bad", code || "other"), step("token", "wait"), step("tools", "wait")];
}
