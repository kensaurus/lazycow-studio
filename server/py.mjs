/**
 * FILE: server/py.mjs
 * PURPOSE: One short Python process per call, for everything the server asks of the studio's Python (py/studio): start
 *          it, hand it the request on stdin, read its answer, and stop it when it takes too long.
 * OVERVIEW: pythonRunner({ py, cwd, env, kill }) -> { run, result }.
 *           run(args, { input, timeoutMs, env }) never rejects: { code, out, err, late, startError }.
 *           result(module, action, input, { timeoutMs, start, late, name }) is for the modules that end with
 *           `RESULT {"ok": true, "data": …}` or `RESULT {"ok": false, "error": …, "status", "code", "errors"}`: it gives
 *           the data, or throws an Error with the status and code the page and the API show.
 *           shareRuns() keeps the calls that are running: the same question asked twice shares one run.
 * DEPENDENCIES: node:child_process
 * USAGE: import { lastError, pythonRunner, resultOf, shareRuns } from "./py.mjs";
 * NOTES: A call never blocks the server. Secrets go on stdin, never on the command line.
 */
import { spawn } from "node:child_process";

/** The line of a Python traceback that says what went wrong, without warnings. */
export const lastError = (text) => text.split(/\r?\n/).filter((l) => l && !/Warning|warn\(|installation-guide|^\s/.test(l)).pop() || "";

/** The last `RESULT {json}` line of an output, parsed; undefined when there is none or it was cut off (null is an answer). */
export function resultOf(out) {
  const line = out.split(/\r?\n/).reverse().find((l) => l.startsWith("RESULT "));
  try { return line ? JSON.parse(line.slice(7)) : undefined; } catch { return undefined; }
}

/** (key, start) => the run already going for that key, else a new one; forgotten when it ends. */
export function shareRuns() {
  const runs = new Map();
  return (key, start) => {
    if (runs.has(key)) return runs.get(key);
    const run = start(), clear = () => runs.delete(key);
    runs.set(key, run);
    run.then(clear, clear);
    return run;
  };
}

const failure = (message, extra) => Object.assign(new Error(message), extra);

export function pythonRunner({ py, cwd, env, kill, before = ["-m"] }) {
  function run(args, { input = null, timeoutMs = 60_000, env: own = env } = {}) {
    return new Promise((done) => {
      const child = spawn(py, [...before, ...args], { cwd, env: own, windowsHide: true });
      let out = "", err = "", late = false;
      const timer = setTimeout(() => { late = true; kill(child); }, timeoutMs);
      const end = (code, startError = null) => { clearTimeout(timer); done({ code, out, err, late, startError }); };
      child.stdout.setEncoding("utf8"); child.stderr.setEncoding("utf8");
      child.stdout.on("data", (c) => { out += c; });
      child.stderr.on("data", (c) => { err += c; });
      child.stdin.on("error", () => {});
      child.on("error", (e) => end(null, e));
      child.on("exit", (code) => end(code));
      if (input != null) child.stdin.end(input);
    });
  }

  async function result(module, action, input, { timeoutMs, start, late, name, env: own = env }) {
    const r = await run([module, action], { input: JSON.stringify(input), timeoutMs, env: own });
    if (r.startError) throw failure(`${start} could not start Python: ${r.startError.message}`, { status: 500 });
    if (r.late) throw failure(late, { status: 504, code: "timeout" });
    const said = resultOf(r.out);
    if (!said) throw failure(lastError(r.err) || `${name} ${action} failed (exit ${r.code})`, { status: 500 });
    if (!said.ok) throw failure(said.error, { status: said.status || 500, code: said.code || "error", ...(Array.isArray(said.errors) ? { errors: said.errors } : {}) });
    return said.data;
  }

  return { run, result };
}
