/**
 * FILE: server/agent-log.mjs
 * PURPOSE: The last calls AI apps and scripts made to the studio, so a person can see what arrived and what was refused.
 * OVERVIEW: createAgentLog() keeps the newest 200 in memory: when, who, which tool or address, the answer's status and
 *           code, and how long it took. note() is called once per request, before any rule can refuse it; the studio's own
 *           page (a browser says so with Sec-Fetch-Site) and the studios' own look-outs are left out. One tool call that
 *           needs several requests is one row.
 * USAGE: const log = createAgentLog(); log.note(req, res, url); log.view({ errors: true })  (server/review.mjs)
 * NOTES: Never kept: bodies, answers, headers, the part of an address after "?", tokens. The list ends with the program.
 */
const MAX = 200;
/** Asked by other copies of the studio and its starter, every few seconds: not somebody's call. */
const LOOKOUT = new Set(["/api/health", "/api/summary"]);
const text = (v, max) => String(Array.isArray(v) ? v[0] : v || "").replace(/[^\w .()/+-]/g, "").trim().slice(0, max);

export function createAgentLog({ max = MAX, now = () => Date.now() } = {}) {
  /** @type {any[]} */
  const rows = [];
  const byCall = new Map();
  let no = 0;
  function note(/** @type {any} */ req, /** @type {any} */ res, /** @type {URL} */ url) {
    const h = req.headers || {}, path = url.pathname;
    const page = h["sec-fetch-site"] || (/^Mozilla\//.test(h["user-agent"] || "") && !/PowerShell/.test(h["user-agent"]));
    if (!path.startsWith("/api/") || page) return;
    const agent = text(h["user-agent"], 80), named = text(h["x-lazycow-client"], 40);
    if (!named && LOOKOUT.has(path) && /^(node|undici)?$/i.test(agent.split("/")[0])) return;
    const mcp = agent.startsWith("lazycow-mcp/"), tool = mcp ? text(h["x-lazycow-tool"], 60) : "", call = mcp ? text(h["x-lazycow-call"], 40) : "";
    const at = now();
    res.once("close", () => {
      const status = res.writableFinished || res.headersSent ? res.statusCode : 0;  // 0: the caller went away first
      const bad = status === 0 || status >= 400, code = bad ? String(res.errorCode || "") : "";
      const old = tool && call ? byCall.get(call) : null;
      if (old) {
        old.n++; old.ms = Math.max(old.ms, now() - old.at);
        if (bad && !old.bad) Object.assign(old, { bad, status, code, method: req.method, path });
        return;
      }
      const row = { id: ++no, at, client: named || (/PowerShell/.test(agent) ? "PowerShell" : agent.split(/[ /]/)[0]) || "script", via: mcp ? "mcp" : "api", tool, call, method: req.method, path: path.slice(0, 120), status, code, bad, ms: now() - at, n: 1 };
      if (mcp) row.version = agent.slice(12);
      rows.unshift(row);
      if (tool && call) byCall.set(call, row);
      for (const gone of rows.splice(max)) byCall.delete(gone.call);
    });
  }
  /** What the page and GET /api/agent/calls show, newest first. */
  function view({ errors = false } = {}) {
    const list = [...rows].sort((a, b) => b.at - a.at || b.id - a.id).map(({ call: _call, ...r }) => r);
    // The last app that is not the studio's own test: the first light on Settings › Claude & API.
    const app = list.find((r) => r.via === "mcp" && r.client !== "Lazycow test");
    return { max, count: list.length, errors: list.filter((r) => r.bad).length, app: app ? { client: app.client, at: app.at, version: app.version } : null, calls: errors ? list.filter((r) => r.bad) : list };
  }
  return { note, view };
}
