/**
 * FILE: server/service.mjs
 * PURPOSE: Look after one long-running Python helper (python -m studio service): ask it questions one at a time, and get
 *          it going again by itself when it dies or hangs.
 * OVERVIEW: pythonService({ start, ... }) -> { ask, start, stop, state, up }.
 *           One question is with the helper at a time; the rest wait here, so a helper that ends takes only the question
 *           it was on with it. That one is asked again once when it only reads (reads(req)); a question that may have
 *           written is never asked twice, and its caller is told. The waiting ones go to the new helper.
 *           A question over its time limit means the helper hangs: it is stopped and a new one started. Before this it
 *           was left as it was, and every later question waited behind the stuck one.
 *           A helper that ends before it is ready is started once more; after that everybody waiting is told why, and the
 *           next question tries again.
 * DEPENDENCIES: node:readline
 * USAGE: const helper = pythonService({ start: () => spawn(...), reads, next: nextAsk }); await helper.ask({ cmd: "overview" });
 * NOTES: Each reply carries `_rid`, the number of the question. start() may throw: its message is what the page shows.
 */
import { createInterface } from "node:readline";
import { lastError } from "./py.mjs";

/** A time limit in seconds from the environment, in ms: a number above 0, else the usual one. */
export function limitMs(value, usualSeconds) {
  const n = Number(value);
  return (value !== undefined && value !== "" && Number.isFinite(n) && n > 0 ? n : usualSeconds) * 1000;
}

/**
 * @param {object} o
 * @param {() => any} o.start starts the process (a ChildProcess); may throw with a plain sentence
 * @param {(child: any) => void} [o.kill] stops it with everything it started
 * @param {(req: any) => boolean} [o.reads] true when asking twice does no harm
 * @param {(waiting: any[]) => number} [o.next] which waiting question goes first
 * @param {(req: any) => number} [o.timeoutMs] how long one question may take once the helper has it
 * @param {number} [o.idleMs] stop the helper after this long without a question (0: keep it)
 * @param {number} [o.againMs] the pause before a helper that would not start is started once more
 * @param {(why: string) => string} [o.stopped] the sentence for a question lost with the helper
 * @param {string} [o.name] for the log
 * @param {(text: string) => void} [o.log]
 */
export function pythonService({ start, kill = (c) => c.kill(), reads = () => false, next = () => 0, timeoutMs = () => 600_000, idleMs = 0,
  againMs = 1000, stopped = (why) => `It stopped (${why}). Try again: it restarts by itself.`, name = "helper", log = (t) => console.error(t) }) {
  let child = null, ready = false, current = null, seq = 0, idle = null, failedStarts = 0, pause = null;
  const waiting = [], state = { at: "down", error: "", restarts: 0, lastStop: "" };

  function send() {
    if (current || !waiting.length || !child || !ready) return;
    current = waiting.splice(next(waiting), 1)[0];
    const q = current, proc = child, ms = timeoutMs(q.req);
    q.timer = setTimeout(() => {
      if (current !== q) return;
      q.late = true;
      log(`${name}: ${q.cmd} took longer than ${Math.round(ms / 1000)} s; starting again`);
      kill(proc);
      down(proc, `it took longer than ${Math.round(ms / 1000)} seconds`);
    }, ms);
    proc.stdin.write(q.line);
  }

  function settle(q, how, value) { clearTimeout(q.timer); q[how](value); }

  function down(proc, why) {
    if (proc !== child) return;  // an earlier helper that ends late says nothing about the one running now
    const wasReady = ready, lost = current;
    child = null; ready = false; current = null;
    state.at = "down"; state.error = why;
    if (lost) {
      clearTimeout(lost.timer);
      if (!lost.late && !lost.again && lost.reads) { lost.again = true; waiting.unshift(lost); }
      else settle(lost, "no", new Error(stopped(why)));
    }
    if (wasReady) { failedStarts = 0; state.restarts++; state.lastStop = new Date().toISOString(); log(`${name} stopped: ${why}`); }
    else failedStarts++;
    if (!waiting.length) return;
    if (failedStarts > 1) return giveUp(why);
    if (wasReady) return up();
    pause = setTimeout(() => { pause = null; if (waiting.length && !child) up(); }, againMs);
  }

  function giveUp(why) { failedStarts = 0; for (const q of waiting.splice(0)) settle(q, "no", new Error(stopped(why))); }

  function up() {
    if (child || pause) return;
    clearTimeout(idle);
    let proc;
    try { proc = start(); } catch (e) { state.at = "down"; state.error = e.message; for (const q of waiting.splice(0)) settle(q, "no", e); return; }
    child = proc; ready = false; state.at = "starting";
    let tail = "";
    createInterface({ input: proc.stdout }).on("line", (line) => {
      let msg; try { msg = JSON.parse(line); } catch { return; }
      if (proc !== child || !msg) return;
      if (msg.ready) { ready = true; failedStarts = 0; state.at = "ready"; state.error = ""; return send(); }
      if (!current || msg._rid !== current.id) return;
      const q = current; current = null;
      // A person's mistake (ValueError) is a 400 with the plain sentence; the technical place goes to the log.
      if (msg.ok) settle(q, "yes", msg.data);
      else { if (msg.detail) log(`${name}: ${msg.detail}: ${msg.error}`); settle(q, "no", Object.assign(new Error(msg.error), { status: msg.input ? 400 : 500 })); }
      send();
      if (idleMs && !current) { clearTimeout(idle); idle = setTimeout(stop, idleMs); idle.unref?.(); }
    });
    proc.stderr.on("data", (c) => { tail = (tail + c).slice(-4000); });
    proc.stdin.on("error", () => {});  // a write racing the helper's end must not crash the server
    proc.on("exit", (code) => down(proc, lastError(tail) || `exited with code ${code}`));
    proc.on("error", (e) => down(proc, e.message));
  }

  /** Stop it on purpose. Questions still open are told; the next one starts a new helper. */
  function stop() {
    clearTimeout(idle); clearTimeout(pause); pause = null;
    const proc = child, open = [...(current ? [current] : []), ...waiting.splice(0)];
    child = null; ready = false; current = null; state.at = "down";
    for (const q of open) settle(q, "no", new Error(stopped("the studio stopped it")));
    if (proc) try { kill(proc); } catch { /* gone */ }
  }

  return {
    state, stop,
    start: up,
    get up() { return !!child; },
    /** @param {any} req @returns {Promise<any>} */
    ask(req) {
      return new Promise((yes, no) => {
        clearTimeout(idle);
        const id = ++seq;
        // `_rid` matches the reply to this question; commands keep their own `id` (an asset id).
        waiting.push({ id, req, cmd: req.cmd, reads: !!reads(req), line: JSON.stringify({ ...req, _rid: id }) + "\n", yes, no });
        if (child) send(); else up();
      });
    },
  };
}
