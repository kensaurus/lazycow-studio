/**
 * FILE: server/routes/agent.mjs
 * PURPOSE: The routes behind Settings › Claude & API: try the line an AI app would use, and list the last calls.
 * OVERVIEW: agentRoutes({ log, command, send, ... }) returns handle(req, res, url): true when it answered. The test starts
 *           one fixed command (this studio's own server/mcp.mjs) with the settings the page tells people to copy, and
 *           nothing from the request: no address, no arguments, no environment.
 * USAGE: import { agentRoutes } from "./routes/agent.mjs"  (server/review.mjs, after the host, origin and token rules)
 * NOTES: One test at a time, 20 seconds at most. The paths are written out so that test/openapi-routes.test.mjs finds them.
 */
import { homedir } from "node:os";
import { judgeMcp, tryMcp } from "../agent-check.mjs";

const SYSTEM = /^(path|pathext|systemroot|windir|comspec|systemdrive|programdata|programfiles.*|commonprogramfiles.*|userprofile|homedrive|homepath|username|appdata|localappdata|temp|tmp|tmpdir|home|user|logname|shell|lang|lc_.*|xdg_.*|number_of_processors|processor_.*|os)$/i;
/* What a freshly started app hands on: nothing of the studio's, so a setting only the studio has cannot make the test pass. */
/** The system's own variables out of `env`, plus the ones the app's config sets. */
export function cleanEnv(env = process.env, own = {}) {
  return { ...Object.fromEntries(Object.entries(env).filter(([k, v]) => SYSTEM.test(k) && v !== undefined)), ...own };
}

/** @param {{log: ReturnType<typeof import("../agent-log.mjs").createAgentLog>, command: () => {command: string, args: string[], env: Record<string, string>}, send: (res: any, code: number, data: any) => void, run?: typeof tryMcp}} use */
export function agentRoutes({ log, command, send, run = tryMcp }) {
  let busy = false;
  return async function handle(/** @type {any} */ req, /** @type {any} */ res, /** @type {URL} */ url) {
    if (req.method === "GET" && url.pathname === "/api/agent/calls") {
      send(res, 200, log.view({ errors: url.searchParams.get("errors") === "1" }));
      return true;
    }
    if (req.method === "POST" && url.pathname === "/api/agent/test") {
      req.resume?.();  // whatever was sent is not read
      if (busy) { send(res, 409, { error: "A test is already running. Its answer comes within 20 seconds.", code: "busy" }); return true; }
      busy = true;
      try {
        const c = command(), at = Date.now();
        // From the home folder, like an app that knows nothing of the studio's folder.
        const r = await run({ command: c.command, args: c.args, env: cleanEnv(process.env, c.env), cwd: homedir(), timeoutMs: 20_000 });
        const steps = judgeMcp(r);
        send(res, 200, { ok: steps.every((s) => s.state === "ok"), at, ms: r.ms, version: r.version, steps });
      } finally { busy = false; }
      return true;
    }
    return false;
  };
}
