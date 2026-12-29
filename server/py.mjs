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
 *           spares: how many Pythons wait ready (py/spare.py). Starting one and loading numpy and the like was 0.3 to
 *           0.4 s of every question (28 Dec 2026). They start after the first question, one takes one question, and they
 *           end when nothing was asked for spareIdleMs. No spare ready: the question starts its own, as always.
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

/** How many Pythons wait ready: STUDIO_SPARES, 0 to 8, else the usual number. */
export const spareCount = (value, usual = 2) => (/^[0-8]$/.test(String(value ?? "").trim()) ? Number(value) : usual);

export function pythonRunner({ py, cwd, env, kill, before = ["-m"], spares = 0, spareIdleMs = 10 * 60_000 }) {
  const ready = new Set();
  let quiet = null;
  const endSpares = () => { for (const c of ready) c.stdin.end(); ready.clear(); };  // an empty line: it ends by itself
  function refill() {
    if (!spares) return;
    clearTimeout(quiet); quiet = setTimeout(endSpares, spareIdleMs); quiet.unref();
    while (ready.size < spares) {
      const c = spawn(py, [...before, "spare"], { cwd, env, windowsHide: true });
      const gone = () => ready.delete(c);
      c.on("exit", gone); c.on("error", gone); c.stdin.on("error", gone);
      c.unref(); for (const s of [c.stdin, c.stdout, c.stderr]) /** @type {any} */ (s).unref?.();  // a waiting spare never keeps the studio from ending
      ready.add(c);
    }
  }
  /** A waiting Python that takes this question, or null. */
  function spare(args, own) {
    const c = [...ready].find((x) => x.exitCode === null && x.stdin.writable);
    if (!c) return null;
    ready.delete(c);
    c.ref(); for (const s of [c.stdin, c.stdout, c.stderr]) /** @type {any} */ (s).ref?.();
    c.stdin.write(JSON.stringify({ args, env: own }) + "\n");
    return c;
  }

  function run(args, { input = null, timeoutMs = 60_000, env: own = env } = {}) {
    return new Promise((done) => {
      const child = spare(args, own) || spawn(py, [...before, ...args], { cwd, env: own, windowsHide: true });
      let out = "", err = "", late = false;
      const timer = setTimeout(() => { late = true; kill(child); }, timeoutMs);
      let over = false;
      const end = (code, startError = null) => { if (over) return; over = true; clearTimeout(timer); refill(); done({ code, out, err, late, startError }); };
      child.stdout.setEncoding("utf8"); child.stderr.setEncoding("utf8");
      child.stdout.on("data", (c) => { out += c; });
      child.stderr.on("data", (c) => { err += c; });
      child.stdin.on("error", () => {});
      child.on("error", (e) => end(null, e));
      // The last words may still be in the pipe when the process has ended: "close" comes after them. A program it left
      // running can hold the pipe open, so not for longer than a second.
      child.on("close", (code) => end(code));
      child.on("exit", (code) => setTimeout(end, 1000, code));
      child.stdin.end(input ?? undefined);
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

  return { run, result, endSpares, get spares() { return ready.size; } };
}
