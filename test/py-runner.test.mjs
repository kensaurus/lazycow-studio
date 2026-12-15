/**
 * FILE: test/py-runner.test.mjs
 * PURPOSE: What the server makes of each way a Python call can end (server/py.mjs): an answer, a refusal, a crash, a
 *          cut-off line, too slow, Python missing. A small Node script stands in for Python.
 * USAGE: npm test
 */
import assert from "node:assert/strict";
import test from "node:test";
import { lastError, pythonRunner, resultOf, shareRuns } from "../server/py.mjs";

const SAYS = { timeoutMs: 20_000, start: "Research", name: "research", late: "Research took too long." };
const runner = (code, py = process.execPath) => pythonRunner({ py, cwd: process.cwd(), env: process.env, kill: (c) => c.kill(), before: ["-e", code] });
const ask = (code, says = {}, py) => runner(code, py).result("studio.research", "ideas", { topic: "確認" }, { ...SAYS, ...says });

test("the request goes in on stdin and the data comes back", async () => {
  const got = await ask(`let s = ""; process.stdin.on("data", (c) => s += c).on("end", () => console.log("a log line\\nRESULT " + JSON.stringify({ ok: true, data: { sent: JSON.parse(s), args: process.argv.slice(1) } })))`);
  assert.deepEqual(got, { sent: { topic: "確認" }, args: ["studio.research", "ideas"] });
});

test("a refusal keeps its words, status and code; without them it is a 500", async () => {
  await assert.rejects(ask(`console.log('RESULT {"ok":false,"error":"No key yet","status":409,"code":"no_key"}')`), { message: "No key yet", status: 409, code: "no_key" });
  await assert.rejects(ask(`console.log('RESULT {"ok":false,"error":"No"}')`), { message: "No", status: 500, code: "error" });
});

test("a crash or a cut-off answer says Python's last line, never a half answer", async () => {
  await assert.rejects(ask(`console.error("Traceback\\n  File x\\nUserWarning: old\\nValueError: boom"); console.log('RESULT {"ok":tr')`), { message: "ValueError: boom", status: 500 });
  await assert.rejects(ask(`process.exitCode = 3`), { message: "research ideas failed (exit 3)", status: 500 });
});

test("too slow is a 504 with the caller's words, and Python missing says so", async () => {
  await assert.rejects(ask(`setTimeout(() => {}, 60000)`, { timeoutMs: 300 }), { message: "Research took too long.", status: 504, code: "timeout" });
  await assert.rejects(ask("", {}, "no-such-python"), (e) => e.status === 500 && e.message.startsWith("Research could not start Python: "));
});

test("the same question asked twice shares one run, and a later one starts again", async () => {
  const once = shareRuns(); let n = 0;
  const start = () => new Promise((ok) => setImmediate(() => ok(++n)));
  const [a, b] = [once("k", start), once("k", start)];
  assert.equal(a, b); assert.equal(await a, 1); assert.equal(await once("k", start), 2);
});

test("resultOf tells no answer from an answer of null; lastError skips warnings", () => {
  assert.equal(resultOf("x\nRESULT null\n"), null);
  assert.equal(resultOf("x\n"), undefined); assert.equal(resultOf('RESULT {"a"'), undefined);
  assert.equal(lastError("KeyError: 'x'\n  indented\nFutureWarning: y\n"), "KeyError: 'x'");
});
