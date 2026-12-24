/**
 * FILE: test/footage-count.test.mjs
 * PURPOSE: The footage count (5 s) never runs in the service every page asks: it has a process of its own, pages that ask
 *          at once share it, and only when that process fails does the service count itself.
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { footageRoutes } from "../server/routes/footage.mjs";

function studio({ kept = null, fails = false } = {}) {
  const asked = [], runs = [];
  const ask = async (req) => { asked.push(req); if (req.counted) return (kept = req.counted); if (req.peek) return kept && !req.fresh ? kept : { count: "3 1766599873123456789 0" }; return { by: "service" }; };
  const pyResult = async (args) => { runs.push(args.join(" ")); await new Promise((ok) => setTimeout(ok, 20)); if (fails) throw new Error("no Python"); return { by: "process" }; };
  const answer = footageRoutes({ ask, pyResult, jobs: new Map(), send: (_res, status, data) => ({ status, data }) });
  return { asked, runs, get: (q = "") => answer({ method: "GET" }, {}, new URL(`http://x/api/footage/health${q}`)) };
}

test("the count runs in a process of its own, once for pages that ask together, and is handed to the service", async () => {
  const s = studio();
  await Promise.all([s.get(), s.get(), s.get()]);
  assert.deepEqual(s.runs, ["footage health"]);
  assert.ok(s.asked.every((r) => r.peek || r.counted), "the service was asked to count");
  assert.deepEqual(s.asked.find((r) => r.counted), { cmd: "footage", counted: { by: "process" }, of: "3 1766599873123456789 0" });
  await s.get();
  assert.equal(s.runs.length, 1, "kept");
  await s.get("?fresh=1");
  assert.equal(s.runs.length, 2, "counted again when asked to");
});

test("when that process fails, the service counts itself", async () => {
  const s = studio({ fails: true });
  await s.get();
  assert.deepEqual(s.asked.at(-1), { cmd: "footage", fresh: false });
});
